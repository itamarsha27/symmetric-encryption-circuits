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
      lowFreqs: Object.freeze([180, 320, 520, 780]), // Hz, keys k1..k4 for N = 1..4 (first N used)
      R: 10,            // ohm, Alon's series resistor for N = 1..4: notch width R/(2 pi L) = 16 Hz
      L: 100e-3,        // H, every branch; C_i = 1/(w_i^2 L) puts branch i's zero on key i
      // N = 50: keys evenly spaced 120..950 Hz (~17 Hz apart). R = 1 ohm makes each notch 1.6 Hz wide,
      // so 50 notches don't overlap and Alon's voice survives.
      dense: Object.freeze({ N: 50, fMin: 120, fMax: 950, R: 1 }),
      voicePeak: 0.06,  // voice amplitude on the wire
      keysTotal: 0.9,   // sum of the N key-tone amplitudes on the wire (each = 0.9 / N)
      outGain: 15,      // Alon's linear gain stage after the notches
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

  /* Key set for a given N: { N, freqs [Hz], R [ohm], L [H] }. */
  function multiKeySet(N) {
    const MK = DEFAULTS.multiKey;
    if (N === MK.dense.N) {
      return { N, freqs: Array.from(linspace(MK.dense.fMin, MK.dense.fMax, N)), R: MK.dense.R, L: MK.L };
    }
    return { N, freqs: MK.lowFreqs.slice(0, N), R: MK.R, L: MK.L };
  }

  /* Branches tuned to the given key frequencies; detune > 0 mistunes every branch by that fraction. */
  function multiNotchBranches(freqs, L, detune) {
    return freqs.map((f) => {
      const f0 = f * (1 + (detune || 0));
      return { L, C: 1 / (Math.pow(TWO_PI * f0, 2) * L), f0 };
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

  const Physics = {
    DEFAULTS, TWO_PI,
    resonantFrequency, qualityFactor, notchBandwidth, notchResponse,
    signalAt, channelWave, bobWave, bodeCurve, leakage, linspace, logspace,
    multiKeySet, multiNotchBranches, multiNotchResponse, multiBodeCurve,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Physics;
  else root.Physics = Physics;
})(typeof window !== 'undefined' ? window : globalThis);
