/*
 * deck.js — camera navigation over the hero image (CONTRACT.md rule 6, D17).
 *
 * The stage shows assets/hero_stage.png: Yuval (left, phone), Bituach Leumi (centre, red phone on the
 * tapped line), Alon (right, earpiece). Each station zooms the camera onto that person's device and opens
 * a screen-space panel out of it. Only one layer (.camera: the image + a wire overlay) ever moves, using a
 * plain CSS transition on transform (translate3d + scale3d); panels are 1:1, so text and plots stay crisp,
 * and nothing is redrawn during a move.
 *
 * Moving between two different devices: pull back toward the full picture (320 ms), then dive (530 ms).
 * Moving within Alon's receiver (stations 4–7) or to / from the overview: one 850 ms move.
 *
 * Keys: → ↓ Space PageDown = next · ← ↑ PageUp = previous · Home/End · 1–7 jump to a station
 *       F fullscreen · N speaker notes · P presenter window · D dark/light theme
 * Mouse wheel / trackpad: one gesture = one step.
 */
(function (root) {
  'use strict';

  const STAGE_W = 1920, STAGE_H = 1080;
  const IMG = { left: -8, w: 1936, h: 1080 };     // where the 2752 × 1536 hero image sits on the stage
  const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
  const MOVE_MS = 850, PULL_MS = 320, DIVE_MS = 530;

  /* One camera per station: the device point in the image (fractions of its width and height), the zoom,
     and where that point lands on the 1920 × 1080 screen (beside or below the station's panel). */
  const CAMS = {
    1: { dev: 'all',   scale: 1 },
    2: { dev: 'yuval', px: 0.112, py: 0.32, scale: 2.4, ax: 165, ay: 440, ring: 'var(--key)' },  // Yuval's phone
    3: { dev: 'tap',   px: 0.50,  py: 0.72, scale: 1.9, ax: 960, ay: 880, ring: 'var(--eve)' },  // Bituach Leumi's red phone + tapped line
    4: { dev: 'alon',  px: 0.923, py: 0.30, scale: 2.4, ax: 1755, ay: 430, ring: 'var(--bob)' }, // Alon's earpiece
    5: { dev: 'alon',  px: 0.80,  py: 0.46, scale: 2.2, ax: 1770, ay: 470, ring: 'var(--bob)' }, // Alon's receiver circuit
    6: { dev: 'alon',  px: 0.80,  py: 0.46, scale: 2.7, ax: 1770, ay: 520, ring: 'var(--bob)' },
    7: { dev: 'alon',  px: 0.923, py: 0.30, scale: 1.45, ax: 1710, ay: 380, ring: 'var(--bob)' },
  };
  const PILL_COLOR = { 1: 'var(--ink)', 2: 'var(--key)', 3: 'var(--eve)', 4: 'var(--bob)', 5: 'var(--message)', 6: 'var(--key)', 7: 'var(--bob)' };

  const Deck = { index: 0, slides: [], scale: 1, onEnter: null };
  let channel = null, camera = null, ring = null, stage = null, timer = null, ringTimer = null, prevStation = null;

  function fitStage() {
    const s = Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
    Deck.scale = s;
    stage.style.transform = `translate(-50%, -50%) scale(${s})`;
    if (root.Plot) root.Plot.redrawAll();
  }

  /* ---------- camera ---------- */
  const devPoint = (c) => ({ x: IMG.left + c.px * IMG.w, y: c.py * IMG.h });
  function clampCam(t) {          // keep the image covering the whole stage
    const s = t.s;
    t.x = Math.min(-IMG.left * s, Math.max(STAGE_W - (IMG.left + IMG.w) * s, t.x));
    t.y = Math.min(0, Math.max(STAGE_H - IMG.h * s, t.y));
    return t;
  }
  function camFor(st) {
    const c = CAMS[st];
    if (c.dev === 'all') return { x: 0, y: 0, s: 1 };
    const d = devPoint(c);
    return clampCam({ x: c.ax - c.scale * d.x, y: c.ay - c.scale * d.y, s: c.scale });
  }
  function pullBack(a, b) {       // most of the picture, centred between the two devices
    const da = devPoint(CAMS[a]), db = devPoint(CAMS[b]), s = 1.08;
    return clampCam({ x: STAGE_W / 2 - s * (da.x + db.x) / 2, y: STAGE_H / 2 - s * (da.y + db.y) / 2, s });
  }
  const css = (t) => `translate3d(${t.x.toFixed(1)}px, ${t.y.toFixed(1)}px, 0px) scale3d(${t.s}, ${t.s}, 1)`;
  function move(t, ms, ease) {
    camera.style.transition = ms ? `transform ${ms}ms ${ease}` : 'none';
    camera.style.transform = css(t);
  }

  /* Fly to station `to`; returns when (ms from now) its panel should start opening. */
  function flyTo(to, instant) {
    clearTimeout(timer);
    const from = prevStation;
    prevStation = to;
    const reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (instant || from === null || reduce) { move(camFor(to), 0); return 0; }
    if (from === to) return 0;
    const a = CAMS[from], b = CAMS[to];
    if (from !== 1 && to !== 1 && a.dev !== b.dev) {
      move(pullBack(from, to), PULL_MS, 'cubic-bezier(0.45, 0, 0.55, 1)');
      timer = setTimeout(() => move(camFor(to), DIVE_MS, EASE), PULL_MS);
      return PULL_MS + DIVE_MS - 300;
    }
    move(camFor(to), MOVE_MS, EASE);
    return to === 1 ? 300 : MOVE_MS - 330;
  }

  function placeRing(st, openAt) {
    clearTimeout(ringTimer);
    ring.classList.remove('on');
    const c = CAMS[st];
    if (c.dev === 'all') return;
    ring.style.left = `${c.ax}px`;
    ring.style.top = `${c.ay}px`;
    ring.style.setProperty('--ring', c.ring);
    ringTimer = setTimeout(() => ring.classList.add('on'), Math.max(0, openAt));
  }

  /* ---------- stations, labels ---------- */
  const stationOf = (i) => Number(Deck.slides[i].dataset.station);
  const firstStopOf = (st) => Deck.slides.findIndex((s) => Number(s.dataset.station) === st);
  function indexOfHash(h) {
    const m = /^(\d+)$/.exec(h);
    if (!m) return null;
    const i = firstStopOf(Number(m[1]));
    return i < 0 ? null : i;
  }
  function notesOf(i) {
    const s = Deck.slides[i];
    const n = s && s.querySelector('.notes');
    return n ? n.innerHTML : '';
  }
  function titleOf(i) {
    const s = Deck.slides[i];
    if (!s) return '(end)';
    return s.dataset.title || (s.querySelector('h1, h2') || {}).textContent || `Station ${i + 1}`;
  }

  function buildPills() {
    const box = document.getElementById('pills');
    box.innerHTML = '';
    Deck.slides.forEach((s, k) => {
      const st = Number(s.dataset.station);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pill';
      b.dataset.station = st;
      b.style.setProperty('--pc', PILL_COLOR[st] || 'var(--ink)');
      b.title = `${s.dataset.title} (key ${st})`;
      b.innerHTML = `<b>${st}.</b> ${s.dataset.pill || ''}`;
      b.addEventListener('click', () => { Deck.go(k); b.blur(); });
      box.appendChild(b);
    });
  }

  function render(instant) {
    const i = Deck.index, cur = Deck.slides[i], st = stationOf(i);
    const openAt = flyTo(st, instant);
    Array.from(stage.classList).forEach((c) => { if (/^at-\d$/.test(c)) stage.classList.remove(c); });
    stage.classList.add(`at-${st}`);
    Deck.slides.forEach((s, k) => {
      const on = k === i;
      if (on) s.style.setProperty('--open-delay', `${Math.max(0, openAt)}ms`);
      s.classList.toggle('active', on);
      s.setAttribute('aria-hidden', on ? 'false' : 'true');
    });
    placeRing(st, openAt);
    document.querySelectorAll('.pill').forEach((p) => {
      const ps = Number(p.dataset.station);
      p.classList.toggle('active', ps === st);
      p.classList.toggle('done', ps < st);
      p.setAttribute('aria-current', ps === st ? 'step' : 'false');
    });
    document.querySelector('.progress-bar').style.width = `${((i + 1) / Deck.slides.length) * 100}%`;
    const target = cur.dataset.time ? `<p class="notes-target">Station ${st} · target ${cur.dataset.time}</p>` : '';
    document.querySelector('.notes-panel .notes-body').innerHTML = target + notesOf(i);
    if (history.replaceState) history.replaceState(null, '', `#${st}`);
    if (Deck.onEnter) Deck.onEnter(i);
    if (channel) channel.postMessage({ type: 'slide', index: i });
  }

  Deck.go = function (i) {
    const n = Math.max(0, Math.min(Deck.slides.length - 1, i));
    if (n === Deck.index && prevStation !== null) return;
    Deck.index = n;
    render(false);
  };
  Deck.next = () => Deck.go(Deck.index + 1);
  Deck.prev = () => Deck.go(Deck.index - 1);
  Deck.station = (st) => { const i = firstStopOf(st); if (i >= 0) Deck.go(i); };

  function toggleTheme() {
    const html = document.documentElement;
    html.dataset.theme = html.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('ne-theme', html.dataset.theme); } catch (e) { /* storage unavailable */ }
    if (root.Plot) root.Plot.redrawAll();
  }
  function toggleFullscreen() {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen();
  }
  function openPresenter() {
    const url = location.href.split('#')[0].split('?')[0] + '?presenter';
    window.open(url, 'ne-presenter', 'width=1100,height=760');
  }
  function isTyping(e) {
    const t = e.target;
    return t && ((t.tagName === 'INPUT' && t.type !== 'range') || t.tagName === 'TEXTAREA');
  }

  /* One wheel gesture (events less than 200 ms apart, trackpad inertia included) moves one station. */
  function bindWheel() {
    let armed = true, acc = 0, quiet = null;
    window.addEventListener('wheel', (e) => {
      e.preventDefault();
      clearTimeout(quiet);
      quiet = setTimeout(() => { armed = true; acc = 0; }, 200);
      if (!armed) return;
      acc += Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(acc) >= 40) {
        armed = false;
        if (acc > 0) Deck.next(); else Deck.prev();
        acc = 0;
      }
    }, { passive: false });
  }

  function setPanelOrigins() {   // each panel opens out of its device: clip-path centre = the ring position
    Deck.slides.forEach((s) => {
      const c = CAMS[Number(s.dataset.station)];
      if (!c || c.dev === 'all') return;
      s.style.setProperty('--ox', `${c.ax - s.offsetLeft}px`);
      s.style.setProperty('--oy', `${c.ay - s.offsetTop}px`);
    });
  }

  Deck.init = function (opts) {
    Deck.onEnter = opts && opts.onEnter;
    Deck.slides = Array.from(document.querySelectorAll('.station'));
    stage = document.querySelector('.stage');
    camera = document.getElementById('camera');
    ring = document.getElementById('deviceRing');
    try {
      const saved = localStorage.getItem('ne-theme');
      if (saved) document.documentElement.dataset.theme = saved;
    } catch (e) { /* storage unavailable */ }
    try { channel = new BroadcastChannel('notch-encryption-deck'); } catch (e) { channel = null; }
    if (channel) {
      channel.onmessage = (m) => {
        if (m.data && m.data.type === 'goto') Deck.go(m.data.index);
        if (m.data && m.data.type === 'hello') channel.postMessage({ type: 'slide', index: Deck.index });
      };
    }
    buildPills();
    setPanelOrigins();

    document.addEventListener('keydown', (e) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const onSlider = e.target && e.target.type === 'range';
      if (onSlider && ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;   // a focused slider keeps its arrows
      switch (e.key) {
        case 'ArrowRight': case 'ArrowDown': case 'PageDown': Deck.next(); break;
        case ' ': if (onSlider) e.target.blur(); Deck.next(); break;
        case 'ArrowLeft': case 'ArrowUp': case 'PageUp': Deck.prev(); break;
        case 'Home': Deck.go(0); break;
        case 'End': Deck.go(Deck.slides.length - 1); break;
        case '1': case '2': case '3': case '4': case '5': case '6': case '7': Deck.station(Number(e.key)); break;
        case 'f': case 'F': toggleFullscreen(); break;
        case 'n': case 'N': document.body.classList.toggle('show-notes'); break;
        case 'p': case 'P': openPresenter(); break;
        case 'd': case 'D': toggleTheme(); break;
        case 'Escape': if (onSlider) e.target.blur(); break;
        default: return;
      }
      e.preventDefault();
    });
    document.querySelector('.nav-prev').addEventListener('click', Deck.prev);
    document.querySelector('.nav-next').addEventListener('click', Deck.next);
    document.querySelector('.nav-theme').addEventListener('click', toggleTheme);
    document.querySelector('.nav-full').addEventListener('click', toggleFullscreen);
    document.querySelector('.nav-notes').addEventListener('click', () => document.body.classList.toggle('show-notes'));
    bindWheel();

    window.addEventListener('resize', fitStage);
    window.addEventListener('hashchange', () => {
      const i = indexOfHash(location.hash.slice(1));
      if (i !== null && i !== Deck.index) Deck.go(i);
    });
    fitStage();
    const start = indexOfHash(location.hash.slice(1));
    Deck.index = start === null ? 0 : start;
    render(true);
  };

  /* ---------- presenter window (opened with P) ---------- */
  Deck.initPresenter = function () {
    document.body.classList.add('presenter-mode');
    const slides = Array.from(document.querySelectorAll('.station'));
    Deck.slides = slides;
    const box = document.querySelector('.presenter');
    const ch = (() => { try { return new BroadcastChannel('notch-encryption-deck'); } catch (e) { return null; } })();
    const start = Date.now();
    let idx = 0;
    const goto = (i) => ch && ch.postMessage({ type: 'goto', index: Math.max(0, Math.min(slides.length - 1, i)) });
    function show() {
      box.querySelector('.p-now').textContent = `Station ${idx + 1} / ${slides.length} · ${titleOf(idx)}`;
      box.querySelector('.p-next').textContent = `Next: ${titleOf(idx + 1)}`;
      box.querySelector('.p-target').textContent = slides[idx].dataset.time ? `Target for this station: ${slides[idx].dataset.time}` : '';
      box.querySelector('.p-notes').innerHTML = notesOf(idx);
    }
    function tick() {
      const s = Math.floor((Date.now() - start) / 1000);
      const el = box.querySelector('.p-timer');
      el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} / 4:00`;
      el.classList.toggle('over', s > 240);
    }
    if (ch) {
      ch.onmessage = (m) => { if (m.data && m.data.type === 'slide') { idx = m.data.index; show(); } };
      ch.postMessage({ type: 'hello' });
    } else {
      box.querySelector('.p-notes').textContent = 'Presenter sync is not available in this browser. Use N in the main window instead.';
    }
    box.querySelector('.p-prev').addEventListener('click', () => goto(idx - 1));
    box.querySelector('.p-nextbtn').addEventListener('click', () => goto(idx + 1));
    document.addEventListener('keydown', (e) => {
      if (!ch) return;
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) goto(idx + 1);
      if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) goto(idx - 1);
      if (/^[1-7]$/.test(e.key)) goto(slides.findIndex((s) => s.dataset.station === e.key));
    });
    show(); tick(); setInterval(tick, 500);
  };

  root.Deck = Deck;
})(window);
