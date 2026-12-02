/*
 * audio.js — live audio for the "N keys, N notches" demo (Web Audio API).
 *
 *   node 1  V_m    Yuval's recorded voice (played through the same x15 listening gain as node 3,
 *                  so 1 and 3 can be compared at equal loudness)
 *   node 2  V_ch   the wire: voice (peak 0.06) + N synthesized key tones (amplitudes sum to 0.90)
 *   node 3  V_out  the wire through N cascaded notches (one per LC branch), then a linear x15 gain
 *
 * The key tones are OscillatorNodes, so changing N changes the audio at once (no tone files).
 * All three nodes run at the same time from the same sources; a click only picks which one is
 * audible, so you can jump between nodes without losing the playback position.
 *
 * Notch i is Web Audio's 'notch' biquad: the bilinear transform (pre-warped at f0) of
 * (s^2 + w0^2)/(s^2 + (w0/Q)s + w0^2), i.e. branch i's own H(s) with w0 = 1/sqrt(L C_i), Q = sqrt(L/C_i)/R.
 * With narrow notches far apart, the cascade matches the parallel-branch circuit closely
 * (main.js reports the worst-case difference on the slide's |H| plot frequencies).
 *
 * Everything is linear (gains, sums, filters), with one exception that is NOT part of the model:
 * a speaker-protection soft limiter after node 3. It is exactly linear below 0.92 of full scale,
 * so the recovered voice passes untouched; it only acts when a wrong key lets the tones through x15.
 */
(function (root) {
  'use strict';

  const RAMP = 0.015;       // s, click-free switching between nodes
  const KEY_RAMP = 1.0;     // s, linear key-tone fades when N changes. A notch passes amplitude changes
                            // roughly as (slope x its 20 ms settling time), so slow linear ramps keep the
                            // x15 output from bursting while N changes.
  const SETTLE_MS = 250;    // let the notches lock onto the tones before the first sound
  const BYPASS_MS = 2500;   // keep a removed key's notch until its tone has faded out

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
    /* cfg: { freqs, voicePeak, keysTotal, outGain } */
    constructor(cfg) {
      this.cfg = cfg;
      this.ctx = null;
      this.node = 0;            // 0 = stopped, else 1..3
      this.loop = false;
      this.N = 1;
      this.notches = cfg.freqs.map((f) => ({ f, Q: 30 })); // Alon's tuning, set by setNotches()
      this.voice = null;
      this.onState = null;
      this._loading = null;
      this._bypassTimers = [];
    }

    _emit(extra) { if (this.onState) this.onState(Object.assign({ node: this.node }, extra)); }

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
        const { voicePeak, outGain, freqs } = this.cfg;

        const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
        this.vm = gain(voicePeak / peak);           // V_m, peak 0.06
        this.wire = gain(1);                        // V_ch = V_m + sum of key tones (KVL)
        this.vm.connect(this.wire);

        // Yuval's key sources: always running, N of them audible
        this.keyGains = freqs.map((f) => {
          const osc = ctx.createOscillator();
          osc.frequency.value = f;
          const g = gain(0);
          osc.connect(g); g.connect(this.wire);
          osc.start();
          return g;
        });

        // Alon: N cascaded notches -> x15 -> speaker protection
        this.filters = freqs.map((f, i) => {
          const bq = ctx.createBiquadFilter();
          bq.frequency.value = this.notches[i].f;
          bq.Q.value = this.notches[i].Q;
          bq.gain.value = 0;
          bq.type = 'peaking';                      // 'peaking' with 0 dB gain is exactly H = 1 (branch absent)
          return bq;
        });
        this.filters.reduce((prev, bq) => { prev.connect(bq); return bq; }, this.wire);
        const out = gain(outGain);
        this.filters[this.filters.length - 1].connect(out);
        const span = 16;
        const pre = gain(1 / span), shaper = ctx.createWaveShaper();
        shaper.curve = protectionCurve(span, 0.92);
        out.connect(pre); pre.connect(shaper);

        const monitor = gain(outGain);              // node 1 listening gain
        this.vm.connect(monitor);

        this.paths = [gain(0), gain(0), gain(0)];
        monitor.connect(this.paths[0]);
        this.wire.connect(this.paths[1]);
        shaper.connect(this.paths[2]);
        this.paths.forEach((p) => p.connect(ctx.destination));

        this._applyN(true);
        await new Promise((r) => setTimeout(r, SETTLE_MS));
      })();
      return this._loading;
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

    /* Key tones: N active, each keysTotal / N. A branch's notch is switched in before its tone fades in,
       and switched out only after its tone has faded out. */
    _applyN(instant) {
      if (!this.ctx) return;
      const now = this.ctx.currentTime, N = this.N, each = this.cfg.keysTotal / N;
      this.keyGains.forEach((g, i) => {
        const on = i < N;
        clearTimeout(this._bypassTimers[i]);
        if (on) this.filters[i].type = 'notch';
        g.gain.cancelScheduledValues(now);
        if (instant) g.gain.setValueAtTime(on ? each : 0, now);
        else { g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(on ? each : 0, now + KEY_RAMP); }
        if (!on) this._bypassTimers[i] = setTimeout(() => { if (i >= this.N) this.filters[i].type = 'peaking'; }, instant ? 0 : BYPASS_MS);
      });
    }

    setN(N) { this.N = N; this._applyN(false); }

    /* Alon's notch tuning, one {f, Q} per key (right key or detuned). */
    setNotches(list) {
      this.notches = list;
      if (!this.filters) return;
      const now = this.ctx.currentTime;
      list.forEach((n, i) => {
        this.filters[i].frequency.setTargetAtTime(n.f, now, 0.03);
        this.filters[i].Q.setTargetAtTime(n.Q, now, 0.03);
      });
    }

    async toggle(node) {
      if (this.node === node) { this.stop(); return; }
      try {
        if (!this.ctx) this._emit({ loading: true });
        await this._init();
        if (this.ctx.state === 'suspended') await this.ctx.resume();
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
