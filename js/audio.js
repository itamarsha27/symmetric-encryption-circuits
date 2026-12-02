/*
 * audio.js — live audio for the "N keys, N notches" demo (Web Audio API).
 *
 *   node 1  V_m    Yuval's recorded voice (played through the same x65 listening gain as node 3,
 *                  so 1 and 3 can be compared at equal loudness)
 *   node 2  V_ch   the wire: voice (peak 0.012) + N synthesized key tones (0.9/sqrt(N) each, random
 *                  phases), with NO notches
 *   node 3  V_out  exactly that same wire through Alon's circuit (R, then N parallel LC branches with
 *                  Q = 10), then a linear x65 gain
 *
 * Alon's circuit is played exactly, not approximated by independent notches: Physics.multiNotchSections
 * finds the poles of the parallel-branch H(s) and splits it into N second-order sections, one zero pair
 * on each key tone (see physics.js). That matters at N = 50: the Q = 10 notches overlap, and a chain of
 * independent notches would wipe out most of the speech band, while the real circuit climbs back to
 * |H| = 1 between every two notches (a comb). What you hear is the |H(f)| curve on the slide.
 *
 * One "bank" per choice of N (1, 2, 3, 4, 50): its own key tones, its own wire and two filter chains
 * (Alon with the right key, and Alon with the wrong key). All banks and chains run all the time, so every
 * filter is already settled; picking N or toggling the wrong key just crossfades, with no transient for
 * the x65 gain to amplify. All three nodes also run at once; a click only picks which one is audible, so
 * you can jump between nodes without losing the playback position.
 *
 * Precision matters here: the key is ~50 dB louder than the voice and Alon amplifies x65, so the circuit
 * must cancel the key to about -100 dB. Two things make that possible:
 *  - the key tones are exact sines computed here in double precision (random phases) and looped from a
 *    1-second buffer; the frequencies are whole Hz, so the loop is seamless. (OscillatorNode's
 *    table-based sines leave a residue the notches can't remove.)
 *  - each section is an IIRFilterNode (double precision). (Chained BiquadFilterNodes leave a rounding
 *    residue that x65 makes audible.)
 *
 * Everything is linear (gains, sums, filters), with one exception that is NOT part of the model:
 * a speaker-protection soft limiter (ceiling 0.95) on what nodes 2 and 3 send to the speakers. It sits
 * after the circuit, never on the wire Alon receives: clipping the wire itself would create new
 * frequencies that no notch could remove. It is exactly linear below 0.85, so the recovered voice
 * (peak 0.78) passes untouched; it acts on the loud wire (node 2) and on a wrong key at node 3.
 */
(function (root) {
  'use strict';

  const RAMP = 0.015;       // s, click-free switching between nodes
  const XFADE = 0.25;       // s, crossfade between banks when N changes
  const SETTLE = 1.5;       // s of audio time before the first sound: > 10 x the slowest pole's settling (0.15 s)
  const KNEE = 0.85;        // speaker protection: linear below this, smooth approach to the ceiling above
  const PHASE_SEED = 20261202;

  /* Small seeded random generator (mulberry32): random-looking key phases, but the same every run. */
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function b64ToArrayBuffer(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  /* Soft limiter curve: identity for |x| <= knee, smooth approach to `ceil` above it. Input pre-scaled by 1/span. */
  function protectionCurve(span, knee, ceil) {
    const n = 65537, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = span * (2 * i / (n - 1) - 1), a = Math.abs(x);
      const y = a <= knee ? a : knee + (ceil - knee) * Math.tanh((a - knee) / (ceil - knee));
      curve[i] = Math.sign(x) * y;
    }
    return curve;
  }

  class CircuitAudio {
    /* cfg: { sets: [{ N, freqs, amp, R, right, wrong }], voicePeak, outGain, ceiling }
         freqs: whole Hz; amp: each key tone's amplitude; R: Alon's resistor;
         right / wrong: Alon's LC branches [{L, C, f0}] (tuned to the key, or 1% off) */
    constructor(cfg) {
      this.cfg = cfg;
      this.ctx = null;
      this.node = 0;            // 0 = stopped, else 1..3
      this.loop = false;
      this.active = 0;          // index into cfg.sets
      this.wrong = false;
      this.voice = null;
      this.onState = null;
      this._loading = null;
    }

    _emit(extra) { if (this.onState) this.onState(Object.assign({ node: this.node }, extra)); }

    /* Build the graph. Call from a click or key press: browsers only start audio after a user gesture. */
    _init() {
      if (this._loading) return this._loading;
      this._loading = (async () => {
        const clips = root.AUDIO_CLIPS;
        if (!clips || !clips.voice) throw new Error('data/audio_clips.js is missing: run python voices/make_key_tone.py');
        const Ctx = root.AudioContext || root.webkitAudioContext;
        if (!Ctx) throw new Error('This browser has no Web Audio support');
        const ctx = new Ctx();
        this.ctx = ctx;
        this.voiceBuf = await ctx.decodeAudioData(b64ToArrayBuffer(clips.voice));
        const data = this.voiceBuf.getChannelData(0);
        let peak = 0;
        for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
        const { voicePeak, outGain, ceiling, sets } = this.cfg;

        const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
        this.vm = gain(voicePeak / peak);           // V_m, peak 0.012
        const monitor = gain(outGain);              // node 1 listening gain
        this.vm.connect(monitor);
        // speaker protection (after the circuit, see the header): node 2's wire and node 3's output
        const limiter = (span) => {
          const pre = gain(1 / span), shaper = ctx.createWaveShaper();
          shaper.curve = protectionCurve(span, KNEE, ceiling);
          pre.connect(shaper);
          return { input: pre, output: shaper };
        };
        const bus2 = gain(1), bus3 = gain(1);
        const lim2 = limiter(8), lim3 = limiter(512);
        bus2.connect(lim2.input); bus3.connect(lim3.input);

        const sr = ctx.sampleRate;
        // Alon's exact circuit as N double-precision second-order sections
        const chain = (input, R, branches) => root.Physics.multiNotchSections(R, branches, sr)
          .map((sec) => ctx.createIIRFilter(sec.b, sec.a))
          .reduce((prev, f) => { prev.connect(f); return f; }, input);

        const t0 = ctx.currentTime + 0.05;
        const rand = rng(PHASE_SEED);
        this.banks = sets.map((set, si) => {
          // Yuval's N key tones: exact sines with random phases (so they never line up into a spike and
          // sound like a dense, smooth hum), one second long, looped (whole-Hz frequencies loop seamlessly)
          const keyBuf = ctx.createBuffer(1, sr, sr), k = keyBuf.getChannelData(0);
          const acc = new Float64Array(sr);
          set.freqs.forEach((f) => {
            const w = 2 * Math.PI * f / sr, ph = 2 * Math.PI * rand();
            for (let n = 0; n < sr; n++) acc[n] += set.amp * Math.sin(w * n + ph);
          });
          k.set(acc);
          const keys = ctx.createBufferSource();
          keys.buffer = keyBuf; keys.loop = true; keys.start(t0);
          const wire = gain(1);                     // V_ch = V_m + sum of key tones (KVL)
          this.vm.connect(wire); keys.connect(wire);
          // Alon: his circuit then x65; one chain tuned to the right key, one 1% off (the wrong key)
          const right = gain(this.wrong ? 0 : 1), wrong = gain(this.wrong ? 1 : 0);
          chain(wire, set.R, set.right).connect(right);
          chain(wire, set.R, set.wrong).connect(wrong);
          const out = gain(outGain);                // Alon's linear x65
          right.connect(out); wrong.connect(out);
          const tap2 = gain(si === this.active ? 1 : 0), tap3 = gain(si === this.active ? 1 : 0);
          wire.connect(tap2); tap2.connect(bus2);
          out.connect(tap3); tap3.connect(bus3);
          return { right, wrong, tap2, tap3 };
        });

        this.paths = [gain(0), gain(0), gain(0)];
        monitor.connect(this.paths[0]);
        lim2.output.connect(this.paths[1]);         // node 2: the raw wire, no notches
        lim3.output.connect(this.paths[2]);         // node 3: the same wire after the notches and x65
        this.paths.forEach((p) => p.connect(ctx.destination));
      })();
      return this._loading;
    }

    /* Start the graph early (e.g. when the slide opens) so the notches are settled before the first click. */
    prepare() {
      this._init().then(() => { if (this.ctx.state === 'suspended' && this.node === 0) return this.ctx.resume(); })
        .catch(() => { /* reported on the first click */ });
    }

    _startVoice() {
      const v = this.ctx.createBufferSource();
      v.buffer = this.voiceBuf;
      v.loop = this.loop;
      v.connect(this.vm);
      v.start(this.ctx.currentTime + 0.03);
      v.onended = () => { if (this.voice === v) { this.voice = null; this._select(0); } };
      this.voice = v;
    }

    _select(node) {
      this.node = node;
      if (this.paths) {
        const now = this.ctx.currentTime;
        this.paths.forEach((p, i) => p.gain.setTargetAtTime(i + 1 === node ? 1 : 0, now, RAMP));
      }
      this._emit({});
    }

    _fade(param, to) {
      const now = this.ctx.currentTime;
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
      param.linearRampToValueAtTime(to, now + XFADE);
    }

    /* Switch to key set `index` (crossfade wire and output to that bank). */
    setActive(index) {
      this.active = index;
      if (!this.banks) return;
      this.banks.forEach((b, i) => { this._fade(b.tap2.gain, i === index ? 1 : 0); this._fade(b.tap3.gain, i === index ? 1 : 0); });
    }

    /* Alon uses the right key (false) or the wrong, 1%-off key (true). */
    setWrong(on) {
      this.wrong = on;
      if (!this.banks) return;
      this.banks.forEach((b) => { this._fade(b.right.gain, on ? 0 : 1); this._fade(b.wrong.gain, on ? 1 : 0); });
    }

    async toggle(node) {
      if (this.node === node) { this.stop(); return; }
      try {
        if (!this.ctx) this._emit({ loading: true });
        await this._init();
        if (this.ctx.state === 'suspended') await this.ctx.resume();
        const wait = SETTLE - this.ctx.currentTime;   // first time only: let Alon's notches lock on
        if (wait > 0) {
          this._emit({ loading: true });
          await new Promise((r) => setTimeout(r, wait * 1000));
        }
        if (!this.voice) this._startVoice();
        this._select(node);
      } catch (err) {
        this._emit({ error: err.message || String(err) });
      }
    }

    stop() {
      if (this.voice) {
        const v = this.voice;
        this.voice = null;
        try { v.stop(this.ctx.currentTime + 4 * RAMP); } catch (e) { /* already stopped */ }
      }
      if (this.node !== 0) this._select(0);
      // pause the whole graph while idle (the filters keep their state, so resuming has no transient)
      setTimeout(() => { if (this.node === 0 && this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }, 200);
    }

    setLoop(on) {
      this.loop = on;
      if (this.voice) this.voice.loop = on;
    }
  }

  root.CircuitAudio = CircuitAudio;
})(window);
