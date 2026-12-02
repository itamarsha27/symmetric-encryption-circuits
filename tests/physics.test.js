// Run with:  node tests/physics.test.js
// Reference values come from ngspice running simulation/notch_encryption.cir.
'use strict';
const assert = require('assert');
const P = require('../js/physics.js');

const { R, L, C } = P.DEFAULTS.circuit;
let passed = 0;
function close(actual, expected, tol, label) {
  assert.ok(Math.abs(actual - expected) <= tol, `${label}: got ${actual}, expected ${expected} ± ${tol}`);
  passed++;
}

close(P.resonantFrequency(L, C), 1000.0, 0.1, 'f0');
close(P.qualityFactor(R, L, C), 6.283, 0.01, 'Q');
close(P.notchBandwidth(R, L), 159.15, 0.05, 'bandwidth');
close(P.notchResponse(200, R, L, C).mag, 0.99945, 1e-3, '|H(200 Hz)|');
close(P.notchResponse(2000, R, L, C).mag, 0.99442, 1e-3, '|H(2 kHz)|');
close(P.notchResponse(P.resonantFrequency(L, C), R, L, C).mag, 0, 1e-3, '|H(f0)|');
close(P.notchResponse(200, R, L, C).phase * 180 / Math.PI, -1.899, 0.01, 'angle H(200 Hz) [deg]');
close(P.notchResponse(2000, R, L, C).phase * 180 / Math.PI, 6.057, 0.01, 'angle H(2 kHz) [deg]');
close(P.leakage(10, 980, { R, L, C }), 2.46, 0.02, 'leakage at 980 Hz');

// Steady-state output tracks the message within the phase-shift error (ngspice: |err| < 0.18 V)
const t = P.linspace(0.010, 0.020, 2001);
const all = [...P.DEFAULTS.message, P.DEFAULTS.key];
const out = P.bobWave(all, { R, L, C }, t);
const msg = P.channelWave(P.DEFAULTS.message, t);
let maxErr = 0;
for (let i = 0; i < t.length; i++) maxErr = Math.max(maxErr, Math.abs(out[i] - msg[i]));
assert.ok(maxErr < 0.18, `max |Vout - Vm| = ${maxErr}`); passed++;

// Channel is the KVL sum
const ch = P.channelWave(all, t);
close(ch[0], msg[0] + 10 * Math.sin(2 * Math.PI * 1000 * t[0]), 1e-9, 'KVL sum');

// Formula vs. the exported ngspice AC sweep (data/ngspice_results.js)
global.window = {};
require('../data/ngspice_results.js');
const ac = global.window.NGSPICE.ac;
let acErr = 0;
ac.f.forEach((f, i) => { acErr = Math.max(acErr, Math.abs(P.notchResponse(f, R, L, C).mag - ac.mag[i])); });
assert.ok(acErr < 1e-4, `formula vs ngspice |H| differs by ${acErr}`); passed++;

// N parallel series-LC branches (audio demo slide)
const MK = P.DEFAULTS.multiKey;
const set4 = P.multiKeySet(4);
const branches = P.multiNotchBranches(set4.freqs, set4.R, set4.Q, 0);
branches.forEach((b) => close(P.qualityFactor(set4.R, b.L, b.C), MK.Q, 1e-9, `Q of branch ${b.f0} Hz`));
set4.freqs.forEach((f) => close(P.multiNotchResponse(f, set4.R, branches).mag, 0, 1e-3, `|H(${f} Hz)|, 4 branches`));
const one = P.multiNotchBranches([1000], R, P.qualityFactor(R, L, C), 0)[0];
close(P.multiNotchResponse(200, R, [one]).mag, P.notchResponse(200, R, one.L, one.C).mag, 1e-12, 'one branch = single notch');
let peakBetween = 0; // Foster: between two zeros of a lossless reactance there is a pole, so |H| reaches 1
for (let f = 355; f < 745; f += 0.01) peakBetween = Math.max(peakBetween, P.multiNotchResponse(f, set4.R, branches.slice(0, 2)).mag);
close(peakBetween, 1, 1e-3, 'parallel resonance between notches');
const off = P.multiNotchBranches(set4.freqs, set4.R, set4.Q, MK.detune);
assert.ok(P.multiNotchResponse(750, set4.R, off).mag > 0.1, 'wrong key (1% off) lets the 750 Hz tone through'); passed++;
// key amplitudes scale as 1/sqrt(N): the key's RMS on the wire is the same for every N
MK.choices.forEach((n) => { const k = P.multiKeySet(n); close(k.amp * Math.sqrt(k.N / 2), MK.keyPeak / Math.SQRT2, 1e-12, `key RMS, N = ${n}`); });

// N = 50: keys every ~60 Hz from 250 to 3200 Hz (whole Hz), Q = 10 notches that overlap at the top
const set50 = P.multiKeySet(50);
assert.strictEqual(set50.freqs.length, 50); passed++;
close(set50.freqs[0], 250, 0, 'N = 50: first key');
close(set50.freqs[49], 3200, 0, 'N = 50: last key');
assert.ok(set50.freqs.every((f) => Number.isInteger(f)), 'N = 50: whole-Hz keys (the audio loops a 1 s buffer)'); passed++;
const br50 = P.multiNotchBranches(set50.freqs, set50.R, set50.Q, 0);
set50.freqs.forEach((f) => close(P.multiNotchResponse(f, set50.R, br50).mag, 0, 1e-3, `|H(${f.toFixed(1)} Hz)|, 50 branches`));
for (const i of [0, 24, 48]) { // parallel resonance: |H| climbs back to 1 between every two notches
  let pk = 0;
  for (let f = set50.freqs[i] + 0.5; f < set50.freqs[i + 1] - 0.5; f += 0.001) pk = Math.max(pk, P.multiNotchResponse(f, set50.R, br50).mag);
  close(pk, 1, 2e-3, `N = 50: parallel resonance between notches ${i + 1} and ${i + 2}`);
}

// the audio demo plays this exact circuit as digital second-order sections
for (const fs of [44100, 48000]) {
  for (const n of [1, 4, 50]) {
    const k = P.multiKeySet(n), brk = P.multiNotchBranches(k.freqs, k.R, k.Q, 0);
    const sec = P.multiNotchSections(k.R, brk, fs);
    assert.strictEqual(sec.length, n); passed++;
    assert.ok(sec.every((x) => x.a[2] < 1 && x.a[2] > 0), `sections stable (N = ${n}, fs = ${fs})`); passed++;
    k.freqs.forEach((f) => assert.ok(P.sectionsResponse(sec, f, fs) < 1e-9, `section zero on ${f} Hz`));
    passed++;
    let md = 0;
    for (let f = 100; f < 4000; f *= 1.002) md = Math.max(md, Math.abs(P.sectionsResponse(sec, f, fs) - P.multiNotchResponse(f, k.R, brk).mag));
    assert.ok(md < 0.05, `digital sections match the circuit (N = ${n}, fs = ${fs}): max diff ${md}`); passed++;
  }
}
const off50 = P.multiNotchBranches(set50.freqs, set50.R, set50.Q, MK.detune);
const leak50 = set50.freqs.reduce((s, f) => s + P.multiNotchResponse(f, set50.R, off50).mag, 0) / 50;
assert.ok(leak50 > 0.1, `N = 50: wrong key lets the tones through (mean |H| = ${leak50.toFixed(2)})`); passed++;

console.log(`All ${passed} physics checks passed (max |Vout - Vm| = ${maxErr.toFixed(3)} V).`);
