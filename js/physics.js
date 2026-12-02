/*
 * physics.js — circuit math for the notch-filter encryption demo.
 * Single source of truth for circuit values (CONTRACT.md, rule 8).
 *
 * Circuit: Yuval (sender)   = key source + message sources in series (KVL adds them).
 *          Alon  (receiver) = R in series, output taken across a series L–C branch.
 *          Bituach Leumi (eavesdropper) probes the channel between them.
 *          H(s)  = (s^2 LC + 1) / (s^2 LC + s RC + 1)
 */
(function (root) {
  'use strict';

  const TWO_PI = 2 * Math.PI;

  const DEFAULTS = Object.freeze({
    circuit: Object.freeze({ R: 10, L: 10e-3, C: 2.533e-6 }),
    message: Object.freeze([
      Object.freeze({ A: 1, f: 200, phase: 0 }),
      Object.freeze({ A: 1, f: 2000, phase: 0 }),
    ]),
    key: Object.freeze({ A: 10, f: 1000, phase: 0 }),
    /* Audio demo (second-to-last slide): N key tones, N parallel series-LC branches after R.
       Use multiKeySet(N) to get the frequencies and R for a given N. */
    multiKey: Object.freeze({
      choices: Object.freeze([1, 2, 3, 4, 50]),
      lowFreqs: Object.freeze([350, 750, 1350, 2200]), // Hz, keys k1..k4 for N = 1..4 (first N used)
      R: 10,            // ohm, Alon's series resistor (shared by all branches)
      Q: 10,            // every branch: Q = w_i L_i / R = 10, close to the slide-6 circuit (Q = 6.28).
                        // So L_i = Q R / w_i and C_i = 1/(Q R w_i): branch i's zero sits on key i and each
                        // notch is f_i/10 wide. At N = 50 neighbouring notches overlap and start to eat into
                        // the voice band (the trade-off the demo lets you hear).
      // N = 50: keys evenly spaced over the speech band 250..3200 Hz (~60 Hz apart, whole Hz)
      dense: Object.freeze({ N: 50, fMin: 250, fMax: 3200 }),
      voicePeak: 0.012, // voice amplitude on the wire (-38 dB below the key)
      keyPeak: 0.9,     // key amplitude for N = 1; each of N tones gets 0.9/sqrt(N), so the key's RMS
                        // on the wire is the same for every N (more tones = same loudness, wider cover)
      outGain: 65,      // Alon's linear gain stage after the notches (0.012 x 65 = 0.78 peak voice)
      ceiling: 0.95,    // speaker-protection soft limiter on the played nodes (not part of the circuit)
      detune: 0.01,     // "wrong key": Alon's notches 1% off Yuval's frequencies
    }),
  });

  function resonantFrequency(L, C) {
    return 1 / (TWO_PI * Math.sqrt(L * C));
  }

  function qualityFactor(R, L, C) {
    return Math.sqrt(L / C) / R;
  }

  function notchBandwidth(R, L) {
    return R / (TWO_PI * L);
  }

  /* H(j*2*pi*f) = jX / (R + jX), with X = wL - 1/(wC) the LC branch reactance. */
  function notchResponse(f, R, L, C) {
    if (f <= 0) return { mag: 1, phase: 0 }; // DC: capacitor is open, branch blocks, H = 1
    const w = TWO_PI * f;
    const X = w * L - 1 / (w * C);
    const mag = Math.abs(X) / Math.hypot(R, X);
    // angle(jX) - angle(R + jX)
    const numAngle = X === 0 ? 0 : (X > 0 ? Math.PI / 2 : -Math.PI / 2);
    const phase = X === 0 ? 0 : numAngle - Math.atan2(X, R);
    return { mag, phase };
  }

  function signalAt(components, t) {
    let v = 0;
    for (const c of components) v += c.A * Math.sin(TWO_PI * c.f * t + (c.phase || 0)); // sine, like SPICE SIN()
    return v;
  }

  function channelWave(components, tArr) {
    const out = new Float64Array(tArr.length);
    for (let i = 0; i < tArr.length; i++) out[i] = signalAt(components, tArr[i]);
    return out;
  }

  /* Steady-state output: each cosine is scaled by |H| and shifted by angle(H). */
  function bobWave(components, circuit, tArr) {
    const shaped = components.map((c) => {
      const h = notchResponse(c.f, circuit.R, circuit.L, circuit.C);
      return { A: c.A * h.mag, f: c.f, phase: (c.phase || 0) + h.phase };
    });
    return channelWave(shaped, tArr);
  }

  function linspace(a, b, n) {
    const out = new Float64Array(n);
    const step = n > 1 ? (b - a) / (n - 1) : 0;
    for (let i = 0; i < n; i++) out[i] = a + i * step;
    return out;
  }

  function logspace(a, b, n) {
    const la = Math.log10(a), lb = Math.log10(b);
    const out = linspace(la, lb, n);
    for (let i = 0; i < n; i++) out[i] = Math.pow(10, out[i]);
    return out;
  }

  function bodeCurve(circuit, fMin, fMax, n) {
    const f = logspace(fMin, fMax, n);
    // make sure the exact notch frequency is sampled so the dip is drawn to the bottom
    const f0 = resonantFrequency(circuit.L, circuit.C);
    if (f0 > fMin && f0 < fMax) {
      let k = 0;
      while (k < n && f[k] < f0) k++;
      if (k < n) f[k] = f0;
    }
    const mag = new Float64Array(n), magDb = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const m = notchResponse(f[i], circuit.R, circuit.L, circuit.C).mag;
      mag[i] = m;
      magDb[i] = 20 * Math.log10(Math.max(m, 1e-6));
    }
    return { f, mag, magDb };
  }

  function leakage(Ak, fk, circuit) {
    return Ak * notchResponse(fk, circuit.R, circuit.L, circuit.C).mag;
  }

  /* ---------- N parallel LC branches (audio demo) ----------
   * Alon: R in series, then N series-LC branches in parallel from the output node to ground.
   * Branch i has reactance X_i = wL_i - 1/(wC_i); in parallel, 1/Z_p = sum 1/(jX_i), so Z_p = jX_p
   * with X_p = 1 / sum(1/X_i). H = jX_p / (R + jX_p). Each branch shorts the output at its own
   * resonance, so H has a zero at every f_i. Still only R, L, C: a linear circuit. */

  /* Key set for a given N: { N, freqs [Hz], amp [V per tone], R [ohm], Q }. */
  function multiKeySet(N) {
    const MK = DEFAULTS.multiKey;
    const amp = MK.keyPeak / Math.sqrt(N);
    const freqs = N === MK.dense.N
      // whole Hz (60 or 61 Hz apart): the audio demo loops a 1-second buffer of the key, seamless for whole-Hz tones
      ? Array.from(linspace(MK.dense.fMin, MK.dense.fMax, N), Math.round)
      : MK.lowFreqs.slice(0, N);
    return { N, freqs, amp, R: MK.R, Q: MK.Q };
  }

  /* Branches tuned to the given key frequencies, each with quality factor Q = w0 L / R:
     L = Q R / w0, C = 1 / (Q R w0). detune > 0 mistunes every branch by that fraction (the wrong key). */
  function multiNotchBranches(freqs, R, Q, detune) {
    return freqs.map((f) => {
      const f0 = f * (1 + (detune || 0)), w0 = TWO_PI * f0;
      return { L: (Q * R) / w0, C: 1 / (Q * R * w0), f0 };
    });
  }

  function multiNotchResponse(f, R, branches) {
    if (f <= 0 || !branches.length) return { mag: 1, phase: 0 };
    const w = TWO_PI * f;
    let S = 0;
    for (const b of branches) {
      const X = w * b.L - 1 / (w * b.C);
      if (X === 0) return { mag: 0, phase: 0 }; // this branch is a short circuit
      S += 1 / X;
    }
    if (S === 0) return { mag: 1, phase: 0 };   // parallel resonance: branches look open
    const Xp = 1 / S;
    const mag = Math.abs(Xp) / Math.hypot(R, Xp);
    const phase = (Xp > 0 ? Math.PI / 2 : -Math.PI / 2) - Math.atan2(Xp, R);
    return { mag, phase };
  }

  function multiBodeCurve(R, branches, fMin, fMax, n) {
    const f = logspace(fMin, fMax, n);
    for (const b of branches) { // sample each notch frequency exactly so every dip reaches 0
      if (b.f0 <= fMin || b.f0 >= fMax) continue;
      let k = 0;
      while (k < n && f[k] < b.f0) k++;
      if (k < n) f[k] = b.f0;
    }
    const mag = new Float64Array(n);
    for (let i = 0; i < n; i++) mag[i] = multiNotchResponse(f[i], R, branches).mag;
    return { f, mag };
  }

  /* ---------- the same circuit as a digital filter (for the audio demo) ----------
   * H(s) = Z_p / (R + Z_p) = 1 / (1 + R * sum Y_i(s)), with branch admittance Y_i = s C_i / (s^2 L_i C_i + 1).
   * Zeros: +-j w_i (each branch shorts the output at its resonance). Poles: the 2N roots of
   * g(s) = 1 + sum a_i(s), a_i = R Y_i = (s / (Q_i w_i)) / (1 + s^2 / w_i^2). H(inf) = 1, so
   *   H(s) = prod_i (s^2 + w_i^2) / ((s - p_i)(s - conj p_i)),
   * one second-order section per branch: branch i's zero pair with the pole pair found next to it.
   * The poles are found with the Aberth–Ehrlich method (all roots refined together). Each section is mapped to z with the bilinear transform, after pre-warping every
   * branch frequency (w_i -> 2 fs tan(w_i / 2 fs)) so the digital zeros land exactly on the key tones.
   * Returns [{ b: [b0, b1, b2], a: [1, a1, a2] }], ready for IIRFilterNode, cascaded in any order.
   * Unlike a chain of independent notches, this keeps the circuit's parallel resonances: between
   * two notches |H| always climbs back to 1. */
  function multiNotchSections(R, branches, fs) {
    const K = 2 * fs, N = branches.length;
    const W = branches.map((b) => K * Math.tan(TWO_PI * b.f0 / K));           // pre-warped w_i [rad/s]
    const Ws = Math.max(...W);                                                 // work in units of Ws
    const w = W.map((x) => x / Ws);
    const c = branches.map((b, i) => w[i] / qualityFactor(R, b.L, b.C));      // a_i = c_i z / (z^2 + w_i^2)
    // complex numbers as [re, im]
    const add = (x, y) => [x[0] + y[0], x[1] + y[1]];
    const sub = (x, y) => [x[0] - y[0], x[1] - y[1]];
    const mul = (x, y) => [x[0] * y[0] - x[1] * y[1], x[0] * y[1] + x[1] * y[0]];
    const div = (x, y) => { const d = y[0] * y[0] + y[1] * y[1]; return [(x[0] * y[0] + x[1] * y[1]) / d, (x[1] * y[0] - x[0] * y[1]) / d]; };
    const abs = (x) => Math.hypot(x[0], x[1]);
    /* The poles are the 2N roots of the monic polynomial P(z) = g(z) * prod (z^2 + w_i^2).
       Newton ratio P'/P = g'/g + sum 2z / (z^2 + w_i^2), evaluated without ever forming P. */
    function logDeriv(z) {
      let g = [1, 0], dg = [0, 0], ex = [0, 0];
      const z2 = mul(z, z);
      for (let i = 0; i < N; i++) {
        const den = add(z2, [w[i] * w[i], 0]);
        g = add(g, div([c[i] * z[0], c[i] * z[1]], den));
        dg = add(dg, div([c[i] * (w[i] * w[i] - z2[0]), -c[i] * z2[1]], mul(den, den)));
        ex = add(ex, div([2 * z[0], 2 * z[1]], den));
      }
      return add(div(dg, g), ex);
    }
    // Aberth–Ehrlich: refine all 2N roots together, each one repelled by the others. Start from every
    // branch's own pole pair (slightly perturbed so a pair can also split into two real roots).
    let z = [];
    branches.forEach((b, i) => {
      const d = c[i] / (2 * w[i]), im = w[i] * Math.sqrt(Math.max(1 - d * d, 1e-4)), re = -w[i] * d;
      z.push([re * (1 + 1e-3 * (i % 5)), im * (1 + 2e-3)], [re * (1 - 1e-3 * (i % 3)), -im * (1 - 1e-3)]);
    });
    for (let it = 0; it < 500; it++) {
      let worst = 0;
      z = z.map((zk, k) => {
        const n = div([1, 0], logDeriv(zk));                                   // Newton step P/P'
        let s = [0, 0];
        z.forEach((zj, j) => { if (j !== k) s = add(s, div([1, 0], sub(zk, zj))); });
        const step = div(n, sub([1, 0], mul(n, s)));
        worst = Math.max(worst, abs(step) / Math.max(abs(zk), 1e-12));
        return sub(zk, step);
      });
      if (worst < 1e-14) break;
    }
    // group the roots into N real quadratics s^2 + al s + be (complex pairs, or two real roots)
    const tol = 1e-9;
    const upper = z.filter((r) => r[1] > tol * abs(r)), lower = z.filter((r) => r[1] < -tol * abs(r));
    const real = z.filter((r) => Math.abs(r[1]) <= tol * abs(r)).map((r) => r[0]).sort((a, b) => a - b);
    if (upper.length !== lower.length || real.length % 2) throw new Error('multiNotchSections: pole search failed');
    const quads = upper.map((r) => ({ al: -2 * r[0] * Ws, be: (r[0] * r[0] + r[1] * r[1]) * Ws * Ws }));
    for (let i = 0; i < real.length; i += 2) quads.push({ al: -(real[i] + real[i + 1]) * Ws, be: real[i] * real[i + 1] * Ws * Ws });
    if (quads.some((qd) => !(qd.al > 0 && qd.be > 0))) throw new Error('multiNotchSections: unstable pole');
    // pair zeros and poles by frequency (any pairing gives the same product; nearby keeps sections tame)
    quads.sort((x, y) => x.be - y.be);
    const order = W.map((x, i) => i).sort((i, j) => W[i] - W[j]);
    return order.map((i, k) => {
      const wi = W[i], { al, be } = quads[k], a0 = K * K + al * K + be;
      return {
        b: [(K * K + wi * wi) / a0, 2 * (wi * wi - K * K) / a0, (K * K + wi * wi) / a0],
        a: [1, 2 * (be - K * K) / a0, (K * K - al * K + be) / a0],
      };
    });
  }

  /* |H| of second-order digital sections at frequency f (for checks). */
  function sectionsResponse(sections, f, fs) {
    const w = TWO_PI * f / fs, c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
    let m = 1;
    for (const { b, a } of sections) {
      const nr = b[0] + b[1] * c1 + b[2] * c2, ni = -(b[1] * s1 + b[2] * s2);
      const dr = a[0] + a[1] * c1 + a[2] * c2, di = -(a[1] * s1 + a[2] * s2);
      m *= Math.hypot(nr, ni) / Math.hypot(dr, di);
    }
    return m;
  }

  const Physics = {
    DEFAULTS, TWO_PI,
    resonantFrequency, qualityFactor, notchBandwidth, notchResponse,
    signalAt, channelWave, bobWave, bodeCurve, leakage, linspace, logspace,
    multiKeySet, multiNotchBranches, multiNotchResponse, multiBodeCurve, multiNotchSections, sectionsResponse,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Physics;
  else root.Physics = Physics;
})(typeof window !== 'undefined' ? window : globalThis);
