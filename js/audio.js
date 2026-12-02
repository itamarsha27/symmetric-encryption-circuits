/*
 * audio.js — live audio for the "N keys, N notches" demo (Web Audio API).
 *
 *   node 1  V_m    Yuval's recorded voice (played through the same x15 listening gain as node 3,
 *                  so 1 and 3 can be compared at equal loudness)
 *   node 2  V_ch   the wire: voice (peak 0.06) + N synthesized key tones (amplitudes sum to 0.90)
 *   node 3  V_out  the wire through N cascaded notches (one per LC branch), then a linear x15 gain
 *
 * One "bank" per choice of N (1, 2, 3, 4, 50): its own key oscillators, its own wire and its own chain
 * of notches. All banks run all the time, so every notch is already locked onto its tones; picking N
 * crossfades between banks. (Retuning one bank live would not work for N = 50: those notches are
 * 1.6 Hz wide and need about a second to settle, and the x15 gain would make the settling audible.)
 * All three nodes also run at once; a click only picks which one is audible, so you can jump between
 * nodes without losing the playback position.
 *
 * Notch i is Web Audio's 'notch' biquad: the bilinear transform (pre-warped at f0) of
 * (s^2 + w0^2)/(s^2 + (w0/Q)s + w0^2), i.e. branch i's own H(s) with w0 = 1/sqrt(L C_i), Q = sqrt(L/C_i)/R.
 * With narrow notches that don't overlap, the cascade matches the parallel-branch circuit closely.
 *
 * Everything is linear (gains, sums, filters), with one exception that is NOT part of the model:
 * a speaker-protection soft limiter after node 3. It is exactly linear below 0.92 of full scale,
 * so the recovered voice passes untouched; it only acts when a wrong key lets the tones through x15.
 */
(function (root) {
  'use strict';

  const RAMP = 0.015;       // s, click-free switching between nodes
  const XFADE = 0.25;       // s, crossfade between banks when N changes
  const SETTLE = 1.5;       // s of audio time before the first sound: > 6 x the slowest notch settling (0.2 s)
  const GOLDEN = 0.6180339887;

  function b64ToArrayBuffer(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  /* Soft limiter curve: identity for |x| <= knee, smooth approach to 1 above it. Input pre-scaled by 1/span. */
  function protectionCurve(span, knee) {
    const n = 8193, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = span * (2 * i / (n - 1) - 1), a = Math.abs(x);
      const y = a <= knee ? a : knee + (1 - knee) * Math.tanh((a - knee) / (1 - knee));
      curve[i] = Math.sign(x) * y;
    }
    return curve;
  }

  class CircuitAudio {
    /* cfg: { sets: [{ N, freqs }], voicePeak, keysTotal, outGain }
       tuning: one [{f, Q}] list per set (Alon's notches), from setNotches(). */
    constructor(cfg) {
      this.cfg = cfg;
      this.ctx = null;
      this.node = 0;            // 0 = stopped, else 1..3
      this.loop = false;
      this.active = 0;          // index into cfg.sets
      this.tuning = cfg.sets.map((s) => s.freqs.map((f) => ({ f, Q: 30 })));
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
        const { voicePeak, keysTotal, outGain, sets } = this.cfg;

        const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
        this.vm = gain(voicePeak / peak);           // V_m, peak 0.06
        const monitor = gain(outGain);              // node 1 listening gain
        this.vm.connect(monitor);
        const bus2 = gain(1), bus3 = gain(1);
        const span = 16, pre = gain(1 / span), shaper = ctx.createWaveShaper();
        shaper.curve = protectionCurve(span, 0.92);
        bus3.connect(pre); pre.connect(shaper);

        const t0 = ctx.currentTime + 0.05;
        this.banks = sets.map((set, si) => {
          const wire = gain(1);                     // V_ch = V_m + sum of key tones (KVL)
          this.vm.connect(wire);
          const each = keysTotal / set.N;
          set.freqs.forEach((f, i) => {
            const osc = ctx.createOscillator();
            osc.frequency.value = f;
            const g = gain(each);
            osc.connect(g); g.connect(wire);
            // spread the start phases (golden-ratio sequence) so 50 equally spaced tones sound like a
            // dense hum instead of adding up to a sharp pulse 17 times a second
            osc.start(t0 + (((i + 1) * GOLDEN) % 1) / f);
          });
          const filters = this.tuning[si].map((n) => {
            const bq = ctx.createBiquadFilter();
            bq.type = 'notch';
            bq.frequency.value = n.f;
            bq.Q.value = n.Q;
            return bq;
          });
          filters.reduce((prev, bq) => { prev.connect(bq); return bq; }, wire);
          const out = gain(outGain);                // Alon's linear x15
          filters[filters.length - 1].connect(out);
          const tap2 = gain(si === this.active ? 1 : 0), tap3 = gain(si === this.active ? 1 : 0);
          wire.connect(tap2); tap2.connect(bus2);
          out.connect(tap3); tap3.connect(bus3);
          return { filters, tap2, tap3 };
        });

        this.paths = [gain(0), gain(0), gain(0)];
        monitor.connect(this.paths[0]);
        bus2.connect(this.paths[1]);
        shaper.connect(this.paths[2]);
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

    /* Switch to key set `index` (crossfade wire and output to that bank). */
    setActive(index) {
      this.active = index;
      if (!this.banks) return;
      const now = this.ctx.currentTime;
      this.banks.forEach((b, i) => {
        [b.tap2, b.tap3].forEach((t) => {
          t.gain.cancelScheduledValues(now);
          t.gain.setValueAtTime(t.gain.value, now);
          t.gain.linearRampToValueAtTime(i === index ? 1 : 0, now + XFADE);
        });
      });
    }

    /* Alon's notch tuning for set `index`: [{f, Q}] (right key or detuned). */
    setNotches(index, list) {
      this.tuning[index] = list;
      if (!this.banks) return;
      const now = this.ctx.currentTime;
      list.forEach((n, i) => {
        const bq = this.banks[index].filters[i];
        bq.frequency.setTargetAtTime(n.f, now, 0.03);
        bq.Q.setTargetAtTime(n.Q, now, 0.03);
      });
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
