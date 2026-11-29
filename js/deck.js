/*
 * deck.js — slide navigation for a 16:9 stage (CONTRACT.md rule 6).
 * Keys: → Space PageDown = next · ← PageUp = previous · Home/End · F fullscreen
 *       N speaker notes · P presenter window · D dark/light theme
 */
(function (root) {
  'use strict';

  const STAGE_W = 1920, STAGE_H = 1080;
  const Deck = { index: 0, slides: [], scale: 1, onEnter: null };
  let channel = null;

  function fitStage() {
    const stage = document.querySelector('.stage');
    const s = Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
    Deck.scale = s;
    stage.style.transform = `translate(-50%, -50%) scale(${s})`;
    if (root.Plot) root.Plot.redrawAll();
  }

  function notesOf(i) {
    const n = Deck.slides[i] && Deck.slides[i].querySelector('.notes');
    return n ? n.innerHTML : '';
  }
  function titleOf(i) {
    const s = Deck.slides[i];
    if (!s) return '(end)';
    return s.dataset.title || (s.querySelector('h1, h2') || {}).textContent || `Slide ${i + 1}`;
  }

  function render() {
    Deck.slides.forEach((s, k) => {
      s.classList.toggle('active', k === Deck.index);
      s.classList.toggle('past', k < Deck.index);
      s.setAttribute('aria-hidden', k === Deck.index ? 'false' : 'true');
    });
    const n = Deck.slides.length;
    document.querySelector('.progress-bar').style.width = `${((Deck.index + 1) / n) * 100}%`;
    document.querySelector('.slide-count').textContent = `${Deck.index + 1} / ${n}`;
    document.querySelector('.notes-panel .notes-body').innerHTML = notesOf(Deck.index);
    if (history.replaceState) history.replaceState(null, '', `#${Deck.index + 1}`);
    if (Deck.onEnter) Deck.onEnter(Deck.index);
    if (channel) channel.postMessage({ type: 'slide', index: Deck.index });
  }

  Deck.go = function (i) {
    Deck.index = Math.max(0, Math.min(Deck.slides.length - 1, i));
    render();
  };
  Deck.next = () => Deck.go(Deck.index + 1);
  Deck.prev = () => Deck.go(Deck.index - 1);

  function toggleTheme() {
    const html = document.documentElement;
    const dark = html.dataset.theme !== 'dark';
    html.dataset.theme = dark ? 'dark' : 'light';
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
    return t && (t.tagName === 'INPUT' && t.type !== 'range' || t.tagName === 'TEXTAREA');
  }

  Deck.init = function (opts) {
    Deck.onEnter = opts && opts.onEnter;
    Deck.slides = Array.from(document.querySelectorAll('.slide'));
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

    document.addEventListener('keydown', (e) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const onSlider = e.target && e.target.type === 'range';
      switch (e.key) {
        case 'ArrowRight': case 'PageDown': if (onSlider && e.key === 'ArrowRight') return; Deck.next(); break;
        case ' ': if (onSlider) e.target.blur(); Deck.next(); break;
        case 'ArrowLeft': case 'PageUp': if (onSlider && e.key === 'ArrowLeft') return; Deck.prev(); break;
        case 'Home': Deck.go(0); break;
        case 'End': Deck.go(Deck.slides.length - 1); break;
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

    window.addEventListener('resize', fitStage);
    window.addEventListener('hashchange', () => {
      const h = parseInt(location.hash.slice(1), 10);
      if (!isNaN(h) && h - 1 !== Deck.index) Deck.go(h - 1);
    });
    fitStage();
    const h = parseInt(location.hash.slice(1), 10);
    Deck.go(isNaN(h) ? 0 : h - 1);
  };

  /* ---------- presenter window (opened with P) ---------- */
  Deck.initPresenter = function () {
    document.body.classList.add('presenter-mode');
    const slides = Array.from(document.querySelectorAll('.slide'));
    Deck.slides = slides;
    const box = document.querySelector('.presenter');
    const ch = (() => { try { return new BroadcastChannel('notch-encryption-deck'); } catch (e) { return null; } })();
    const start = Date.now();
    let idx = 0;
    function show() {
      box.querySelector('.p-now').textContent = `${idx + 1} / ${slides.length} · ${titleOf(idx)}`;
      box.querySelector('.p-next').textContent = `Next: ${titleOf(idx + 1)}`;
      box.querySelector('.p-target').textContent = slides[idx].dataset.time ? `Target for this slide: ${slides[idx].dataset.time}` : '';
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
    box.querySelector('.p-prev').addEventListener('click', () => ch && ch.postMessage({ type: 'goto', index: Math.max(0, idx - 1) }));
    box.querySelector('.p-nextbtn').addEventListener('click', () => ch && ch.postMessage({ type: 'goto', index: Math.min(slides.length - 1, idx + 1) }));
    document.addEventListener('keydown', (e) => {
      if (!ch) return;
      if (['ArrowRight', 'PageDown', ' '].includes(e.key)) ch.postMessage({ type: 'goto', index: Math.min(slides.length - 1, idx + 1) });
      if (['ArrowLeft', 'PageUp'].includes(e.key)) ch.postMessage({ type: 'goto', index: Math.max(0, idx - 1) });
    });
    show(); tick(); setInterval(tick, 500);
  };

  root.Deck = Deck;
})(window);
