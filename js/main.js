/*
 * main.js — wires the stations to the physics and the plots (CONTRACT.md §4).
 */
(function () {
  'use strict';
  const P = window.Physics;
  const D = P.DEFAULTS;
  const $ = (id) => document.getElementById(id);
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  const T_END = 0.010;                 // 10 ms window
  const tArr = P.linspace(0, T_END, 1600);
  const tMs = tArr.map((t) => t * 1000);
  const msOpts = { xName: 't', hoverX: (v) => `${v.toFixed(2)} ms`, hoverY: (v) => `${v.toFixed(2)} V` };

  function fmtHz(f) { return f >= 1000 ? `${(f / 1000).toFixed(f >= 10000 ? 1 : 2)} kHz` : `${f.toFixed(0)} Hz`; }
  function fmtW(f) { return `${Math.round(2 * Math.PI * f).toLocaleString('en-US')} rad/s`; }
  function fmtV(v) { return v < 0.01 ? '0 V' : v < 1 ? `${v.toFixed(2)} V` : `${v.toFixed(1)} V`; }

  /* Wire a slider to its readout; blur after dragging so arrow keys go back to moving the camera. */
  function bindSlider(id, { format, onInput }) {
    const el = $(id), out = $(id + 'Out');
    const update = () => {
      const v = Number(el.value);
      if (out && format) out.textContent = format(v);
      onInput(v);
    };
    el.addEventListener('input', update);
    el.addEventListener('change', () => el.blur());
    el.addEventListener('pointerup', () => el.blur());
    update();
    return el;
  }

  function toggleChip(btn, on) { btn.classList.toggle('on', on); }

  /* ---------- slide 5: encryption ---------- */
  function setupEncryptSlide() {
    const plot = new Plot($('encPlot'), Object.assign({
      x: { min: 0, max: 10, label: 'Time (ms)' }, y: { min: -12.5, max: 12.5, label: 'Voltage (V)' },
    }, msOpts));
    const msg = P.channelWave(D.message, tArr);
    let showMsg = true, Ak = D.key.A;
    function redraw() {
      const ch = P.channelWave([...D.message, { A: Ak, f: D.key.f, phase: 0 }], tArr);
      const series = [{ x: tMs, y: ch, color: css('--key'), width: 3, name: 'V_ch' }];
      if (showMsg) series.push({ x: tMs, y: msg, color: css('--message'), width: 4, dash: [14, 10], name: 'V_m' });
      plot.setAxes({ y: { min: -(Ak + 2.5), max: Ak + 2.5 } });
      plot.setSeries(series);
      $('encRatio').textContent = `${Ak} : 1`;
      $('encDb').textContent = `${(20 * Math.log10(Ak)).toFixed(0)} dB`;
      $('encLegendMsg').style.opacity = showMsg ? 1 : 0.35;
    }
    bindSlider('encAk', { format: (v) => `${v}`, onInput: (v) => { Ak = v; redraw(); } });
    $('encShowMsg').addEventListener('click', (e) => { showMsg = !showMsg; toggleChip(e.currentTarget, showMsg); redraw(); });
    window.addEventListener('ne-redraw', redraw);
  }

  /* ---------- slide 6: the key (Bode) ---------- */
  function logMap(min, max) {
    return {
      toVal: (s) => min * Math.pow(max / min, s / 1000),
      toSlider: (v) => Math.round((1000 * Math.log(v / min)) / Math.log(max / min)),
    };
  }
  function setupKeySlide() {
    const mapL = logMap(1e-3, 100e-3), mapC = logMap(0.25e-6, 25e-6), mapR = logMap(1, 200);
    const circuit = Object.assign({}, D.circuit);
    const plot = new Plot($('bodePlot'), {
      x: { min: 50, max: 20000, log: true, label: 'Frequency f (Hz, log scale)   ·   ω = 2πf' },
      y: { min: 0, max: 1.1, label: '|H(f)|' },
      xName: 'f', hoverX: (f) => `${fmtHz(f)}  (ω ≈ ${fmtW(f)})`, hoverY: (v) => v.toFixed(3), yFormat: (v) => v.toFixed(1).replace(/\.0$/, ''),
    });
    function redraw() {
      const b = P.bodeCurve(circuit, 50, 20000, 900);
      plot.setMarkers([
        { x: 200, color: css('--message') },
        { x: 2000, color: css('--message') },
        { x: D.key.f, color: css('--key'), label: 'key' },
      ]);
      plot.setSeries([{ x: b.f, y: b.mag, color: css('--ink'), width: 4, name: '|H|' }]);
      const f0 = P.resonantFrequency(circuit.L, circuit.C);
      $('keyW0').textContent = fmtW(f0);
      $('keyF0').textContent = `f₀ = ${fmtHz(f0)}`;
      $('keyQ').textContent = P.qualityFactor(circuit.R, circuit.L, circuit.C).toFixed(2);
      $('keyBw').textContent = fmtHz(P.notchBandwidth(circuit.R, circuit.L));
      const leak = P.leakage(D.key.A, D.key.f, circuit);
      const el = $('keyLeak');
      el.textContent = fmtV(leak);
      el.style.color = leak < 0.1 ? css('--good') : css('--bad');
    }
    const sL = bindSlider('keyL', { format: (s) => `${(mapL.toVal(s) * 1e3).toFixed(1)} mH`, onInput: (s) => { circuit.L = mapL.toVal(s); redraw(); } });
    const sC = bindSlider('keyC', { format: (s) => `${(mapC.toVal(s) * 1e6).toFixed(2)} µF`, onInput: (s) => { circuit.C = mapC.toVal(s); redraw(); } });
    const sR = bindSlider('keyR', { format: (s) => `${mapR.toVal(s).toFixed(1)} Ω`, onInput: (s) => { circuit.R = mapR.toVal(s); redraw(); } });
    function reset() {
      sL.value = mapL.toSlider(D.circuit.L); sC.value = mapC.toSlider(D.circuit.C); sR.value = mapR.toSlider(D.circuit.R);
      Object.assign(circuit, D.circuit); // exact design values, not the slider-rounded ones
      $('keyLOut').textContent = `${(D.circuit.L * 1e3).toFixed(1)} mH`;
      $('keyCOut').textContent = `${(D.circuit.C * 1e6).toFixed(2)} µF`;
      $('keyROut').textContent = `${D.circuit.R.toFixed(1)} Ω`;
      redraw();
    }
    $('keyReset').addEventListener('click', reset);
    reset();
    window.addEventListener('ne-redraw', redraw);
  }

  /* ---------- slide 7: decryption + wrong key ---------- */
  function setupDecryptSlide() {
    const plot = new Plot($('decPlot'), Object.assign({
      x: { min: 0, max: 10, label: 'Time (ms)' }, y: { min: -2.5, max: 2.5, label: 'Voltage (V)' },
    }, msOpts));
    const msg = P.channelWave(D.message, tArr);
    const c = D.circuit;
    const f0 = P.resonantFrequency(c.L, c.C);
    const Q = P.qualityFactor(c.R, c.L, c.C);
    let fk = D.key.f;
    function redraw() {
      const out = P.bobWave([...D.message, { A: D.key.A, f: fk, phase: 0 }], c, tArr);
      const h = P.notchResponse(fk, c.R, c.L, c.C).mag;
      const leak = D.key.A * h;
      const ym = Math.max(2.5, 2.3 + leak);
      plot.setAxes({ y: { min: -ym, max: ym } });
      plot.setSeries([
        { x: tMs, y: out, color: css('--bob'), width: 4, name: 'V_out' },
        { x: tMs, y: msg, color: css('--message'), width: 4, dash: [14, 10], name: 'V_m' },
      ]);
      const delta = (fk - f0) / f0;
      $('decWk').textContent = `ωₖ = 2π·${fk} ≈ ${fmtW(fk)}`;
      $('decDelta').textContent = `${(Math.abs(delta) < 5e-4 ? 0 : delta * 100).toFixed(1)} %`;
      $('decH').textContent = h.toFixed(3);
      $('decLeak').textContent = fmtV(leak);
      $('decEst').textContent = Math.min(1, 2 * Q * Math.abs(delta)).toFixed(3);
      const ok = leak < 0.1;
      const st = $('decStatus');
      st.className = 'status ' + (ok ? 'good' : 'bad');
      st.textContent = ok ? 'Key matches: message recovered' : 'Wrong key: the tone leaks through';
    }
    const s = bindSlider('decFk', { format: (v) => `${v} Hz`, onInput: (v) => { fk = v; redraw(); } });
    $('decReset').addEventListener('click', () => { s.value = D.key.f; s.dispatchEvent(new Event('input')); });
    window.addEventListener('ne-redraw', redraw);
  }

  /* ---------- slide 11: secret-sharing multi-tone Morse ---------- */
  function setupMorseSlide() {
    const M = D.morseShare, A = window.MORSE_AUDIO;
    if (!A) return null;
    const freqs = P.morseFreqs(M.N, M.fMin, M.fMax);
    const right = P.bpfBranches(M.keys.map((i) => freqs[i]), M.L);
    const curve = P.bpfBankCurve(M.RL, right, 300, 3500, 1600);
    const duty = P.toneDuty(A.schedule);
    const units = Array.from(A.units).map((c) => c === '1');
    const tEnv = A.env.wire.map((_, k) => (k + 0.5) * A.env.dt);
    const plot = new Plot($('morsePlot'), { x: { min: 300, max: 3500 }, y: { min: 0, max: 1 }, xName: 'f' });
    let view = 'spec';

    function redraw() {
      if (view === 'spec') {
        plot.setAxes({ x: { min: 300, max: 3500, label: 'Frequency f (Hz)' }, y: { min: 0, max: 1.1, label: 'Level (× tone amplitude)  ·  |H|' } });
        plot.opts.xName = 'f'; plot.opts.hoverX = fmtHz; plot.opts.hoverY = (v) => v.toFixed(2);
        plot.setMarkers([]);
        plot.setStems(freqs.map((f, i) => ({ x: f, y: duty[i], color: css('--eve'), width: 4, r: 5 })));
        plot.setSeries([{ x: curve.f, y: curve.mag, color: css('--bob'), width: 3, name: "Alon's |H|" }]);
      } else {
        const T = units.length * M.dot;
        const morse = [], mt = [];
        units.forEach((u, e) => { mt.push(e * M.dot, (e + 1) * M.dot); morse.push(u ? 2.65 : 2.1, u ? 2.65 : 2.1); });   // own lane between Alon and the wire
        plot.setAxes({ x: { min: 0, max: T, label: 'Time (s)' }, y: { min: 0, max: 4.2, label: `RMS in ${Math.round(A.env.dt * 1000)} ms (V)` } });
        plot.opts.xName = 't'; plot.opts.hoverX = (v) => `${v.toFixed(2)} s`; plot.opts.hoverY = (v) => `${v.toFixed(2)} V`;
        plot.setStems([]);
        plot.setMarkers([]);
        plot.setSeries([
          { x: tEnv, y: A.env.wire, color: css('--eve'), width: 3, name: 'wire' },
          { x: tEnv, y: A.env.wrong, color: css('--muted'), width: 3, dash: [10, 8], name: `wrong key (${A.wrongKeys.map((i) => freqs[i]).join(', ')} Hz)` },
          { x: tEnv, y: A.env.correct, color: css('--bob'), width: 4, name: 'Alon' },
          { x: mt, y: morse, color: css('--key'), width: 4, name: 'Morse' },
        ]);
      }
    }
    const viewBtns = Array.from($('morseView').querySelectorAll('button'));
    viewBtns.forEach((btn) => btn.addEventListener('click', () => {
      view = btn.dataset.view;
      viewBtns.forEach((x) => x.setAttribute('aria-pressed', x === btn ? 'true' : 'false'));
      document.querySelectorAll('.morse-legend > span').forEach((sp) => { sp.hidden = sp.dataset.view !== view; });
      btn.blur();
      redraw();
    }));

    // combinatorics: C(N, K) and what it does (and does not) protect
    let N = M.N, K = M.keys.length;
    const nBtns = Array.from($('morseNSeg').querySelectorAll('button'));
    function fmtTime(sec) {
      const r = (v, u) => `${Number(v.toPrecision(2)).toLocaleString('en-US')} ${u}`;
      if (sec < 1e-3) return r(sec * 1e6, 'µs');
      if (sec < 1) return r(sec * 1e3, 'ms');
      if (sec < 120) return r(sec, 's');
      if (sec < 7200) return r(sec / 60, 'min');
      if (sec < 172800) return r(sec / 3600, 'hours');
      if (sec < 3.156e7 * 2) return r(sec / 86400, 'days');
      return r(sec / 3.156e7, 'years');
    }
    function count() {
      const c = P.binomial(N, K);
      const countEl = $('morseCount');
      countEl.textContent = c.toLocaleString('en-US');
      countEl.classList.toggle('long', countEl.textContent.length > 13);   // e.g. C(100, 12) has 16 digits
      const spacePct = Math.round((100 * M.pSpaceKey * Math.min(1, K - 1)) / K);
      $('morseNote').textContent = `Brute force at 10⁹ keys/s: ${fmtTime(Number(c) / M.guessesPerSecond)}. `
        + `Honestly, no search is needed: a key tone is on in every mark (and ${spacePct}% of spaces), decoys at random.`;
    }
    nBtns.forEach((btn) => btn.addEventListener('click', () => {
      N = Number(btn.dataset.n);
      nBtns.forEach((x) => x.setAttribute('aria-pressed', x === btn ? 'true' : 'false'));
      btn.blur();
      count();
    }));
    bindSlider('morseK', { format: (v) => `${v}`, onInput: (v) => { K = v; count(); } });

    // decoder: the Morse groups are always shown; the English letter under each group and the word appear on click
    const dec = $('morseDecode'), out = $('morseOut'), codeEl = $('morseCode');
    codeEl.innerHTML = A.letters.map((l) => (l.letter === ' '
      ? '<span class="mg gap"><span class="c">/</span><span class="l"></span></span>'
      : `<span class="mg"><span class="c">${l.code}</span><span class="l">${l.letter}</span></span>`)).join('');
    out.innerHTML = `<span class="word">${A.decodedText}</span>`;
    dec.addEventListener('click', () => {
      const on = out.hidden;
      out.hidden = !on;
      codeEl.classList.toggle('decoded', on);
      dec.setAttribute('aria-pressed', on ? 'true' : 'false');
      toggleChip(dec, on);
      dec.textContent = on ? 'Hide the English' : 'Decode Morse → English';
      dec.blur();
    });

    // audio: the three pre-rendered WAVs, decoded from base64 (works on file://)
    const playBtns = Array.from(document.querySelectorAll('#morseSlide .node-play'));
    let ctx = null, bufs = null, src = null, playing = null;
    function mark(name) {
      playing = name;
      playBtns.forEach((b) => { const on = b.dataset.clip === name; b.classList.toggle('playing', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    }
    function stop() {
      if (src) { src.onended = null; try { src.stop(); } catch (e) { /* already stopped */ } src = null; }
      mark(null);
    }
    async function play(name) {
      if (playing === name) { stop(); return; }
      stop();
      try {
        if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state === 'suspended') await ctx.resume();
        if (!bufs) {
          const dec64 = (b64) => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
          bufs = {};
          for (const k of ['wire', 'correct', 'wrong']) bufs[k] = await ctx.decodeAudioData(dec64(A[k]));
        }
        src = ctx.createBufferSource();
        src.buffer = bufs[name];
        src.connect(ctx.destination);
        src.onended = () => { src = null; mark(null); };
        src.start();
        mark(name);
        $('morseMsg').textContent = '';
      } catch (e) {
        $('morseMsg').textContent = 'Audio is not available in this browser.';
      }
    }
    playBtns.forEach((b) => b.addEventListener('click', () => { play(b.dataset.clip); b.blur(); }));

    count();
    redraw();
    window.addEventListener('ne-redraw', redraw);
    return { stop };
  }

  /* ---------- slide 9: spectrum ---------- */
  function setupSpectrumSlide() {
    const plot = new Plot($('specPlot'), {
      x: { min: 0, max: 2500, label: 'Frequency (Hz)' }, y: { min: 0, max: 12, label: 'Amplitude (V)' }, hover: false,
    });
    let view = 'eve';
    function redraw() {
      const c = D.circuit;
      const gain = (f) => (view === 'eve' ? 1 : P.notchResponse(f, c.R, c.L, c.C).mag);
      const stems = [...D.message, D.key].map((s) => {
        const amp = s.A * gain(s.f);
        return { x: s.f, y: Math.max(amp, 0.02), color: s === D.key ? css('--key') : css('--message'), label: fmtV(amp) };
      });
      plot.setStems(stems);
      toggleChip($('specEve'), view === 'eve');
      toggleChip($('specBob'), view === 'bob');
    }
    $('specEve').addEventListener('click', () => { view = 'eve'; redraw(); });
    $('specBob').addEventListener('click', () => { view = 'bob'; redraw(); });
    redraw();
    window.addEventListener('ne-redraw', redraw);
  }

  /* ---------- slide 8: real ngspice results ---------- */
  function setupSpiceSlide() {
    const d = window.NGSPICE;
    if (!d) return;
    const tr = d.tran, ac = d.ac;
    const tran = new Plot($('spiceTran'), Object.assign({
      x: { min: 0, max: 20, label: 'Time since switch-on (ms)' }, y: { min: -11, max: 11, label: 'V' },
    }, msOpts));
    const acPlot = new Plot($('spiceAc'), {
      x: { min: 50, max: 20000, log: true, label: 'Frequency f (Hz, log scale)' }, y: { min: 0, max: 1.1, label: '|H|' },
      xName: 'f', hoverX: fmtHz, hoverY: (v) => v.toFixed(4), yFormat: (v) => v.toFixed(1).replace(/\.0$/, ''),
    });
    const formula = P.bodeCurve(D.circuit, 50, 20000, 900);
    function redraw() {
      tran.setMarkers([{ x: 10, color: css('--muted'), label: '≈ 5τ: settled' }]);
      tran.setSeries([
        { x: tr.t_ms, y: tr.out, color: css('--bob'), width: 3, name: 'V_out (ngspice)' },
        { x: tr.t_ms, y: tr.msg, color: css('--message'), width: 3, dash: [12, 9], name: 'V_m' },
      ]);
      acPlot.setSeries([
        { x: formula.f, y: formula.mag, color: css('--ink'), width: 4, name: 'formula' },
        { x: ac.f, y: ac.mag, color: css('--eve'), markers: 4, markerSize: 5, markersOnly: true, name: 'ngspice' },
      ]);
    }
    let err0 = 0, err = 0;
    for (let i = 0; i < tr.t_ms.length; i++) {
      const e = Math.abs(tr.out[i] - tr.msg[i]);
      if (tr.t_ms[i] < 10) err0 = Math.max(err0, e); else err = Math.max(err, e);
    }
    let acErr = 0, minMag = 1;
    ac.f.forEach((f, i) => {
      acErr = Math.max(acErr, Math.abs(P.notchResponse(f, D.circuit.R, D.circuit.L, D.circuit.C).mag - ac.mag[i]));
      minMag = Math.min(minMag, ac.mag[i]);
    });
    $('spiceErr0').textContent = `${err0.toFixed(1)} V`;
    $('spiceErr').textContent = `${err.toFixed(2)} V`;
    const exp = Math.floor(Math.log10(acErr)), mant = acErr / Math.pow(10, exp);
    $('spiceAcErr').textContent = `${mant.toFixed(0)}×10${String(exp).replace('-', '⁻').replace(/\d/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c])}`;
    $('spiceDepth').textContent = `${(20 * Math.log10(minMag)).toFixed(0)} dB`;
    redraw();
    window.addEventListener('ne-redraw', redraw);
  }

  /* ---------- slide 10: N keys, N notches (live audio) ---------- */
  function setupNKeySlide() {
    const wrap = $('listenWrap'), svg = $('nkeySvg');
    if (!wrap || !svg || !window.CircuitAudio || !window.NKeySchematic) return null;
    const MK = D.multiKey;
    // Alon's LC branches for each key set (Q = 10 each): tuned to Yuval's keys, or 1% off (wrong key)
    const sets = MK.choices.map((n) => {                     // N = 1, 2, 3, 4, 50
      const set = P.multiKeySet(n);
      return Object.assign(set, {
        right: P.multiNotchBranches(set.freqs, set.R, set.Q, 0),
        wrong: P.multiNotchBranches(set.freqs, set.R, set.Q, MK.detune),
      });
    });
    const audio = new window.CircuitAudio({ sets, voicePeak: MK.voicePeak, outGain: MK.outGain, ceiling: MK.ceiling });
    const buttons = Array.from(wrap.querySelectorAll('.node-play'));
    const nButtons = Array.from($('nkeyNSeg').querySelectorAll('button'));
    const plot = new Plot($('nkeyPlot'), {
      x: { min: 100, max: 5000, log: true, label: 'Frequency f (Hz, log scale)' },
      y: { min: 0, max: 1.15, label: '|H(f)|' },
      xName: 'f', hoverX: fmtHz, hoverY: (v) => v.toFixed(3), yFormat: (v) => v.toFixed(1).replace(/\.0$/, ''),
    });
    let si = 0, wrong = false;                                // si = index into sets

    function renderNodes(state) {
      const node = state.node;
      wrap.classList.toggle('playing', node > 0);
      [1, 2, 3].forEach((n) => wrap.classList.toggle(`playing-${n}`, node === n));
      buttons.forEach((b) => {
        const on = Number(b.dataset.node) === node;
        b.classList.toggle('playing', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      $('nkeyMsg').textContent = state.error ? `Audio error: ${state.error}` : state.loading ? 'Loading audio…' : '';
    }

    const branchesOf = (set) => (wrong ? set.wrong : set.right);

    function update() {
      const set = sets[si], { N, freqs: keys, R } = set;
      const dense = N > 4;
      const branches = branchesOf(set);

      // schematic + play buttons on its nodes
      const a = window.NKeySchematic.render(svg, { N, freqs: keys, tuned: branches.map((b) => b.f0), wrong });
      [a.n1, a.n2, a.n3].forEach((p, i) => {
        buttons[i].style.left = `${(100 * p.x) / a.size.w}%`;
        buttons[i].style.top = `${(100 * p.y) / a.size.h}%`;
      });

      // |H(f)| of the exact N-branch circuit (the audio plays this same circuit); stems show how much
      // of each key tone gets through
      const curve = P.multiBodeCurve(R, branches, 100, 5000, dense ? 6000 : 1400);
      const hk = keys.map((f) => P.multiNotchResponse(f, R, branches).mag);
      plot.setMarkers(dense ? [] : keys.map((f) => ({ x: f, color: css('--key') })));
      plot.setStems(hk.map((h, i) => ({
        x: keys[i], y: Math.max(h, 0.012), color: css('--key'),
        label: dense || h < 0.01 ? '' : `${Math.round(h * 100)}%`,
      })));
      plot.setSeries([{ x: curve.f, y: curve.mag, color: css('--bob'), width: dense ? 2 : 4, name: '|H|' }]);

      // readouts; "key left" compares the key's RMS after Alon's notches with its RMS on the wire
      const each = set.amp;
      const leftRatio = Math.sqrt(hk.reduce((s, h) => s + h * h, 0) / N);
      $('nkeyNOut').textContent = `N = ${N}`;
      nButtons.forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.n) === N ? 'true' : 'false'));
      $('nkeyFreqs').textContent = dense
        ? `${N} tones, ${keys[0]}–${keys[N - 1]} Hz, every ~${Math.round((keys[N - 1] - keys[0]) / (N - 1))} Hz`
        : `${keys.join(' · ')} Hz`;
      $('nkeyEach').textContent = `${each.toFixed(2)} V`;
      const leak = $('nkeyLeak');
      leak.textContent = leftRatio < 0.001 ? '0 %' : `${(leftRatio * 100).toFixed(leftRatio < 0.1 ? 1 : 0)} %`;
      const ok = leftRatio < 0.01;
      leak.style.color = ok ? css('--good') : css('--bad');
      const st = $('nkeyStatus');
      st.className = 'status ' + (ok ? 'good' : 'bad');
      st.textContent = ok ? 'Right key: the voice is recovered' : 'Wrong key: the tones leak back';
      const wb = $('nkeyWrong');
      toggleChip(wb, wrong);
      wb.setAttribute('aria-pressed', wrong ? 'true' : 'false');
    }

    function selectN(n) {
      const i = sets.findIndex((s) => s.N === n);
      if (i < 0 || i === si) return;
      si = i;
      audio.setActive(si);     // crossfade to that bank (its notches are already settled)
      update();
    }

    audio.onState = renderNodes;
    buttons.forEach((b) => b.addEventListener('click', () => audio.toggle(Number(b.dataset.node))));
    nButtons.forEach((b) => b.addEventListener('click', () => { selectN(Number(b.dataset.n)); b.blur(); }));
    $('nkeyWrong').addEventListener('click', () => { wrong = !wrong; audio.setWrong(wrong); update(); });
    $('nkeyRepeat').addEventListener('click', (e) => {
      const on = !audio.loop;
      audio.setLoop(on);
      toggleChip(e.currentTarget, on);
    });
    $('nkeyStop').addEventListener('click', () => audio.stop());
    window.addEventListener('ne-redraw', update); // re-colour on theme change
    update();
    renderNodes({ node: 0 });
    return audio;
  }

  /* ---------- station 3: the wire, as Bituach Leumi records it (follows Yuval's A_k slider) ---------- */
  function setupWirePlot() {
    const plot = new Plot($('wirePlot'), Object.assign({
      x: { min: 0, max: 10, label: 'Time (ms)' }, y: { min: -12.5, max: 12.5, label: 'Voltage (V)' },
    }, msOpts));
    const slider = $('encAk');
    function redraw() {
      const Ak = Number(slider.value);
      const ch = P.channelWave([...D.message, { A: Ak, f: D.key.f, phase: 0 }], tArr);
      plot.setAxes({ y: { min: -(Ak + 2.5), max: Ak + 2.5 } });
      plot.setSeries([{ x: tMs, y: ch, color: css('--eve'), width: 3, name: 'V_ch' }]);
    }
    slider.addEventListener('input', redraw);
    redraw();
    window.addEventListener('ne-redraw', redraw);
  }

  /* ---------- station 4: Bode / wrong key / ngspice views share one card ---------- */
  function setupAlonViews() {
    const card = $('alonView').closest('.station');
    const buttons = Array.from($('alonView').querySelectorAll('button'));
    function show(view) {
      card.querySelectorAll('[data-view]').forEach((el) => {
        if (el.tagName === 'BUTTON') el.setAttribute('aria-pressed', String(el.dataset.view === view));
        else el.hidden = el.dataset.view !== view;
      });
      // a canvas that was display:none gets its size from its own ResizeObserver: only that plot redraws
    }
    buttons.forEach((b) => b.addEventListener('click', () => { show(b.dataset.view); b.blur(); }));
    show('bode');
  }

  /* ---------- station 6: Alon's recovered output ---------- */
  function setupOutputStation() {
    const plot = new Plot($('outPlot'), Object.assign({
      x: { min: 0, max: 10, label: 'Time (ms)' }, y: { min: -2.5, max: 2.5, label: 'Voltage (V)' },
    }, msOpts));
    const msg = P.channelWave(D.message, tArr);
    const out = P.bobWave([...D.message, D.key], D.circuit, tArr);
    function redraw() {
      plot.setSeries([
        { x: tMs, y: out, color: css('--bob'), width: 4, name: 'V_out' },
        { x: tMs, y: msg, color: css('--message'), width: 4, dash: [14, 10], name: 'V_m' },
      ]);
    }
    redraw();
    window.addEventListener('ne-redraw', redraw);
  }

  /* ---------- boot ---------- */
  function boot() {
    if (window.renderMathInElement) {
      renderMathInElement(document.body, {
        delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }],
        throwOnError: false,
      });
    }
    if (location.search.indexOf('presenter') !== -1) { Deck.initPresenter(); return; }

    // re-colour plots when the theme changes
    const origRedraw = Plot.redrawAll;
    Plot.redrawAll = function () { origRedraw(); window.dispatchEvent(new Event('ne-redraw')); };

    // the N-notches station: warm up the audio after arrival (so Alon's 1.6 Hz notches are settled before
    // the first click), stop it whenever we leave. Browsers only allow audio after a click or key press.
    // Building the banks blocks the page for about a second, so it waits until the camera has landed and
    // the panel is open, and is cancelled if the presenter has already moved on.
    let listenAudio = null, morseAudio = null, warmTimer = null;
    const WARM_DELAY_MS = 1100;
    const listenSlide = $('listenSlide'), morseSlide = $('morseSlide');
    Deck.init({ onEnter: () => {
      if (morseAudio && !morseSlide.classList.contains('active')) morseAudio.stop();
      clearTimeout(warmTimer);
      if (!listenAudio) return;
      if (!listenSlide.classList.contains('active')) { listenAudio.stop(); return; }
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      warmTimer = setTimeout(() => { if (listenSlide.classList.contains('active')) listenAudio.prepare(); }, WARM_DELAY_MS);
    } });
    listenAudio = setupNKeySlide();
    setupEncryptSlide();
    setupWirePlot();
    setupKeySlide();
    setupDecryptSlide();
    setupSpectrumSlide();
    setupSpiceSlide();
    setupAlonViews();
    setupOutputStation();
    morseAudio = setupMorseSlide();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
