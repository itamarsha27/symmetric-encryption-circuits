/*
 * physics.js — circuit math for the notch-filter encryption demo.
 * Single source of truth for circuit values (CONTRACT.md, rule 8).
 *
 * Circuit: Alice = key source + message sources in series (KVL adds them).
 *          Bob   = R in series, output taken across a series L–C branch.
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

  const Physics = {
    DEFAULTS, TWO_PI,
    resonantFrequency, qualityFactor, notchBandwidth, notchResponse,
    signalAt, channelWave, bobWave, bodeCurve, leakage, linspace, logspace,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Physics;
  else root.Physics = Physics;
})(typeof window !== 'undefined' ? window : globalThis);
