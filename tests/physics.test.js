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

// ---- slide 11: secret-sharing multi-tone Morse + parallel band-pass bank ----
const MS = P.DEFAULTS.morseShare;
require('../data/morse_audio.js');          // sets window.MORSE_AUDIO (generated by voices/make_morse_tones.py)
const MA = global.window.MORSE_AUDIO;
const mFreqs = P.morseFreqs(MS.N, MS.fMin, MS.fMax);
assert.strictEqual(mFreqs.length, 50); passed++;
assert.strictEqual(mFreqs[0], 400); passed++;
assert.strictEqual(mFreqs[49], 3400); passed++;
assert.deepStrictEqual(MA.freqs, mFreqs, 'morse_audio.js tones match DEFAULTS.morseShare'); passed++;
assert.deepStrictEqual(MA.keys, Array.from(MS.keys), 'morse_audio.js key matches'); passed++;
assert.deepStrictEqual(MA.wrongKeys, Array.from(MS.wrongKeys), 'morse_audio.js wrong key matches'); passed++;
assert.ok(MA.L === MS.L && MA.RL === MS.RL && MA.dot === MS.dot && MA.decodedText === MS.text, 'morse_audio.js circuit + timing match'); passed++;

// Morse timing: LIMP = .-.. .. -- .--.  -> 39 elements + 2 x pad, 22 of them marks (L 6, I 2, M 6, P 8)
assert.strictEqual(MS.text, 'LIMP'); passed++;
assert.strictEqual(P.morseCode(MS.text), '.-.. .. -- .--.'); passed++;
assert.strictEqual(MA.morseAscii, P.morseCode(MS.text), 'morse_audio.js code matches'); passed++;
const units = P.morseUnits(MS.text, MS.pad);
assert.strictEqual(units.length, 39 + 2 * MS.pad); passed++;
assert.strictEqual(units.filter(Boolean).length, 22); passed++;
assert.strictEqual(units.map((u) => (u ? '1' : '0')).join(''), MA.units, 'element pattern matches the WAVs'); passed++;
assert.strictEqual(P.morseDecode(units), 'LIMP'); passed++;
assert.strictEqual(P.morseDecode(P.morseUnits('ACT HURT', 2)), 'ACT HURT'); passed++;
assert.strictEqual(P.morseDecode(P.morseUnits('KEY', 2)), 'KEY'); passed++;
assert.strictEqual(P.morseDecode(P.morseUnits('SOS NOW', 3)), 'SOS NOW'); passed++;
close(units.length * MS.dot, 6.45, 1e-9, 'clip length [s]');

// the encoding rules hold in every element of the generated schedule
const keySet = new Set(MS.keys);
MA.schedule.forEach((row, e) => {
  const on = Array.from(row).map((c, i) => (c === '1' ? i : -1)).filter((i) => i >= 0);
  const k = on.filter((i) => keySet.has(i)).length;
  assert.strictEqual(on.length, MS.tonesOn, `element ${e}: 25 tones on`);
  assert.ok(units[e] ? k === MS.keys.length : k <= 1, `element ${e}: ${units[e] ? 'all 4 keys' : 'at most 1 key'} (${k})`);
});
passed += 2;

// Alon's bank: series LC per key, the same L everywhere, so the same bandwidth R_L/(2 pi L) and tau = 2L/R_L; |H| = 1 on every key
const br = P.bpfBranches(MS.keys.map((i) => mFreqs[i]), MS.L);
const bw = MS.RL / (2 * Math.PI * MS.L), tau = (2 * MS.L) / MS.RL;
close(bw, 15.915, 1e-3, 'branch bandwidth [Hz]');
close(tau, 0.02, 1e-12, 'branch time constant [s]');
assert.ok(MS.dot >= 7 * tau, `T_dit = ${MS.dot} s >= 7 tau`); passed++;
assert.ok(bw < (mFreqs[1] - mFreqs[0]) / 3, 'bandwidth well under the tone spacing'); passed++;
br.forEach((b) => close(P.qualityFactor(MS.RL, b.L, b.C) / b.f0, 1 / bw, 1e-9, `branch Q_i = f_i / df at ${b.f0} Hz`));
br.forEach((b) => close(P.resonantFrequency(b.L, b.C), b.f0, 1e-6, `branch f0 ${b.f0} Hz`));
br.forEach((b) => close(P.bpfBankResponse(b.f0, MS.RL, br), 1, 1e-12, `|H| = 1 at key ${b.f0} Hz`));
// a single branch is the textbook series-RLC band-pass: |H| = 1/sqrt(1 + Q^2 (f/f0 - f0/f)^2)
const oneBpf = P.bpfBranches([1000], MS.L), Q1 = P.qualityFactor(MS.RL, oneBpf[0].L, oneBpf[0].C);
for (const f of [900, 980, 1100]) close(P.bpfBankResponse(f, MS.RL, oneBpf), 1 / Math.hypot(1, Q1 * (f / 1000 - 1000 / f)), 1e-12, `single BPF at ${f} Hz`);
// decoys are attenuated: every decoy below 0.2, most below 0.1 (bandwidth 15.9 Hz vs 61 Hz spacing)
const dec = mFreqs.filter((_, i) => !keySet.has(i)).map((f) => P.bpfBankResponse(f, MS.RL, br));
assert.ok(Math.max(...dec) < 0.2, `worst decoy |H| = ${Math.max(...dec).toFixed(3)}`); passed++;
assert.ok(dec.filter((h) => h < 0.1).length >= 35, "at least 35 of the 46 decoys below 0.1"); passed++;

// Alon's steady-state output power: every mark element above every space element (right key only)
const pw = P.morseElementPower(MA.schedule, mFreqs, MS.RL, br, 1);
const mk = pw.filter((_, e) => units[e]), sp = pw.filter((_, e) => !units[e]);
assert.ok(Math.min(...mk) > Math.max(...sp), `right key: marks ${Math.min(...mk).toFixed(2)} > spaces ${Math.max(...sp).toFixed(2)}`); passed++;
const brW = P.bpfBranches(MS.wrongKeys.map((i) => mFreqs[i]), MS.L);
const pwW = P.morseElementPower(MA.schedule, mFreqs, MS.RL, brW, 1);
const mkW = pwW.filter((_, e) => units[e]), spW = pwW.filter((_, e) => !units[e]);
assert.ok(Math.min(...mkW) < Math.max(...spW), 'wrong key: marks and spaces overlap'); passed++;
// the wrong key is 4 decoys far from every key tone, so no Morse leaks through the skirts
const wrongHz = MS.wrongKeys.map((i) => mFreqs[i]), keyHz = MS.keys.map((i) => mFreqs[i]);
assert.deepStrictEqual(wrongHz, [951, 1686, 1869, 2543]); passed++;
assert.ok(MS.wrongKeys.every((i) => !keySet.has(i)), 'wrong key uses decoys only'); passed++;
assert.ok(wrongHz.every((w) => keyHz.every((k) => Math.abs(w - k) >= 240)), 'every wrong tone >= 240 Hz from every key'); passed++;
assert.ok(keyHz.every((k) => P.bpfBankResponse(k, MS.RL, brW) < 0.05), 'wrong bank passes under 5 % of any key tone'); passed++;
// ... and on this schedule the 4 wrong tones never go silent together nor all sound together, uncorrelated with the Morse
const wrongCount = units.map((_, e) => MS.wrongKeys.filter((i) => MA.schedule[e][i] === '1').length);
assert.ok(wrongCount.every((c) => c >= 1 && c <= 3), 'wrong key: 1 to 3 of its tones on in every element'); passed++;
const pearson = (x, y) => { const n = x.length, mx = x.reduce((a, b) => a + b) / n, my = y.reduce((a, b) => a + b) / n;
  let sxy = 0, sxx = 0, syy = 0; for (let k = 0; k < n; k++) { sxy += (x[k] - mx) * (y[k] - my); sxx += (x[k] - mx) ** 2; syy += (y[k] - my) ** 2; }
  return sxy / Math.sqrt(sxx * syy); };
assert.ok(Math.abs(pearson(wrongCount, units.map(Number))) < 0.1, 'wrong key activity uncorrelated with LIMP'); passed++;
// the exact circuit simulation in the WAV agrees with the steady-state estimate (mean of each element's middle)
const fpe = MS.dot / MA.env.dt;
// mean power over the last 60 % of each element (it starts 60 ms = 3 tau in, once the branches have settled)
const simP = (env, e) => { const a = Math.round((e + 0.4) * fpe), b = Math.round((e + 1) * fpe) - 1; let s = 0; for (let k = a; k < b; k++) s += env[k] * env[k]; return s / (b - a); };
const ratio = pw.map((p, e) => simP(MA.env.correct, e) / p);
const meanRatio = ratio.reduce((x, y) => x + y, 0) / ratio.length;
close(meanRatio, 1, 0.1, 'WAV circuit simulation vs steady-state power');
// wrong key in the WAV: never a silent gap (every settled element above 0.5 V RMS), about as loud as the right key
assert.ok(units.every((_, e) => simP(MA.env.wrong, e) > 0.25), 'WAV wrong key: no silent element'); passed++;
const rmsAll = (env) => Math.sqrt(env.reduce((s, v) => s + v * v, 0) / env.length);
close(rmsAll(MA.env.wrong) / rmsAll(MA.env.correct), 1, 0.15, 'wrong key as loud as the right key');
// the exact simulation (with ring-up / ring-down) still decodes: every mark's middle above every space's (right key)
const simMk = units.map((u, e) => (u ? simP(MA.env.correct, e) : NaN)).filter((v) => v === v);
const simSp = units.map((u, e) => (u ? NaN : simP(MA.env.correct, e))).filter((v) => v === v);
assert.ok(Math.min(...simMk) > Math.max(...simSp), `WAV right key: marks ${Math.min(...simMk).toFixed(2)} > spaces ${Math.max(...simSp).toFixed(2)} V²`); passed++;
// the wire's loudness gives nothing away: 25 tones in every element
const wEnv = MA.env.wire.slice(2, -2);
assert.ok(Math.max(...wEnv) / Math.min(...wEnv) < 1.6, 'wire RMS is flat'); passed++;
// Bituach Leumi's long-term spectrum: key lines no taller than the decoys'
const duty = P.toneDuty(MA.schedule);
const kd = MS.keys.map((i) => duty[i]), dd = duty.filter((_, i) => !keySet.has(i));
assert.ok(Math.max(...kd) <= Math.max(...dd) && Math.min(...kd) >= Math.min(...dd), 'key lines hide among the decoy lines'); passed++;

// combinatorics
assert.strictEqual(P.binomial(50, 4), 230300n); passed++;
assert.strictEqual(P.binomial(50, 8), 536878650n); passed++;
assert.strictEqual(P.binomial(100, 12), 1050421051106700n); passed++;
assert.strictEqual(P.binomial(20, 1), 20n); passed++;
assert.strictEqual(P.binomial(4, 5), 0n); passed++;

console.log(`All ${passed} physics checks passed (max |Vout - Vm| = ${maxErr.toFixed(3)} V).`);
