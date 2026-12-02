/*
 * main.js — wires the slides to the physics and the plots (CONTRACT.md §4).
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

  /* Wire a slider to its readout; blur after dragging so arrow keys go back to changing slides. */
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

  /* ---------- slide 1: decorative waveform ---------- */
  function setupTitleWave() {
    const cv = $('titleWave');
    const ctx = cv.getContext('2d');
    const comps = [...D.message, { A: 3, f: 1000, phase: 0 }];
    function draw() {
      const r = cv.getBoundingClientRect();
      const s = window.Deck.scale || 1;
      const w = r.width / s, h = r.height / s, dpr = (window.devicePixelRatio || 1) * s;
      if (w < 2) return;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const draw1 = (fn, color, width) => {
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
        for (let x = 0; x <= w; x += 2) {
          const t = (x / w) * 0.012;
          const y = h / 2 - (fn(t) / 5.5) * (h / 2);
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };
      draw1((t) => P.signalAt(comps, t), css('--key'), 4);
      draw1((t) => P.signalAt(D.message, t), css('--message'), 5);
    }
    new ResizeObserver(draw).observe(cv);
    window.addEventListener('ne-redraw', draw);
  }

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
    bindSlider('encAk', { format: (v) => `${v} V`, onInput: (v) => { Ak = v; redraw(); } });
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
    const sets = MK.choices.map((n) => P.multiKeySet(n));    // N = 1, 2, 3, 4, 50
    const audio = new window.CircuitAudio({ sets, voicePeak: MK.voicePeak, keysTotal: MK.keysTotal, outGain: MK.outGain });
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

    // Alon's LC branches for one key set (tuned to Yuval's keys, or 1% off with the wrong key)
    const branchesOf = (set) => P.multiNotchBranches(set.freqs, set.L, wrong ? MK.detune : 0);

    // tune every bank's notches: f0 and Q = sqrt(L/C)/R of each branch
    function tuneAudio() {
      sets.forEach((set, i) => audio.setNotches(i, branchesOf(set).map((b) => ({ f: b.f0, Q: P.qualityFactor(set.R, b.L, b.C) }))));
    }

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

      // |H(f)| of the exact N-branch circuit; stems show how much of each key tone gets through
      const curve = P.multiBodeCurve(R, branches, 100, 5000, dense ? 6000 : 1400);
      const hk = keys.map((f) => P.multiNotchResponse(f, R, branches).mag);
      plot.setMarkers(dense ? [] : keys.map((f) => ({ x: f, color: css('--key') })));
      plot.setStems(hk.map((h, i) => ({
        x: keys[i], y: Math.max(h, 0.012), color: css('--key'),
        label: dense || h < 0.01 ? '' : `${Math.round(h * 100)}%`,
      })));
      plot.setSeries([{ x: curve.f, y: curve.mag, color: css('--bob'), width: dense ? 2 : 4, name: '|H|' }]);

      // readouts
      const each = MK.keysTotal / N;
      const leftRatio = hk.reduce((s, h) => s + each * h, 0) / MK.keysTotal;
      $('nkeyNOut').textContent = `N = ${N}`;
      nButtons.forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.n) === N ? 'true' : 'false'));
      $('nkeyR').textContent = `R = ${R} Ω (notches ${P.notchBandwidth(R, set.L).toFixed(1)} Hz wide)`;
      $('nkeyFreqs').textContent = dense
        ? `${N} tones, ${Math.round(keys[0])}–${Math.round(keys[N - 1])} Hz, every ${Math.round(keys[1] - keys[0])} Hz`
        : `${keys.join(' · ')} Hz`;
      $('nkeyEach').textContent = `${each.toFixed(each < 0.1 ? 3 : 2)} V`;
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
    $('nkeyWrong').addEventListener('click', () => { wrong = !wrong; tuneAudio(); update(); });
    $('nkeyRepeat').addEventListener('click', (e) => {
      const on = !audio.loop;
      audio.setLoop(on);
      toggleChip(e.currentTarget, on);
    });
    $('nkeyStop').addEventListener('click', () => audio.stop());
    // number keys set N while this slide is showing: 1-4, and 5 for N = 50
    const slide = $('listenSlide');
    document.addEventListener('keydown', (e) => {
      if (!slide.classList.contains('active') || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = Number(e.key);
      if (k >= 1 && k <= 4) selectN(k);
      else if (k === 5) selectN(MK.dense.N);
    });
    window.addEventListener('ne-redraw', update); // re-colour on theme change
    tuneAudio();
    update();
    renderNodes({ node: 0 });
    return audio;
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

    // the listen slide: warm up the audio on arrival (so Alon's 1.6 Hz notches are settled before the
    // first click), stop it whenever we leave. Browsers only allow audio after a click or key press.
    let listenAudio = null;
    const listenSlide = $('listenSlide');
    Deck.init({ onEnter: () => {
      if (!listenAudio) return;
      if (!listenSlide.classList.contains('active')) listenAudio.stop();
      else if (!navigator.userActivation || navigator.userActivation.hasBeenActive) listenAudio.prepare();
    } });
    setupTitleWave();
    listenAudio = setupNKeySlide();
    setupEncryptSlide();
    setupKeySlide();
    setupDecryptSlide();
    setupSpectrumSlide();
    setupSpiceSlide();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
