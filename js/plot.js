/*
 * plot.js — small dependency-free canvas plotter (CONTRACT.md D6).
 * Features: linear/log x axis, nice ticks, line series, stems (spectrum lines),
 * vertical markers, hover crosshair with readout, HiDPI, auto-resize, theme-aware.
 */
(function (root) {
  'use strict';

  const allPlots = new Set();

  function cssVar(name, fallback) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }

  function niceStep(span, target) {
    const raw = span / Math.max(1, target);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / mag;
    const nice = n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10;
    return nice * mag;
  }

  function linearTicks(min, max, target) {
    const step = niceStep(max - min, target);
    const ticks = [];
    const start = Math.ceil(min / step - 1e-9) * step;
    for (let v = start; v <= max + step * 1e-9; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    return ticks;
  }

  function logTicks(min, max) {
    const ticks = [];
    for (let e = Math.floor(Math.log10(min)); e <= Math.ceil(Math.log10(max)); e++) {
      const v = Math.pow(10, e);
      if (v >= min * 0.999 && v <= max * 1.001) ticks.push(v);
    }
    return ticks;
  }

  function fmt(v) {
    const a = Math.abs(v);
    if (a === 0) return '0';
    if (a >= 1000) return (v / 1000).toFixed(a >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k';
    if (a >= 10) return v.toFixed(0);
    if (a >= 1) return v.toFixed(1).replace(/\.0$/, '');
    return v.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  }

  class Plot {
    constructor(canvas, options) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.opts = Object.assign({ hover: true, xFormat: fmt, yFormat: fmt, xUnit: '', yUnit: '' }, options);
      this.opts.x = Object.assign({ min: 0, max: 1, log: false, label: '' }, options.x);
      this.opts.y = Object.assign({ min: -1, max: 1, label: '' }, options.y);
      this.series = [];
      this.stems = [];
      this.markers = [];
      this.hoverX = null;
      this.pad = { l: 92, r: 24, t: 20, b: 72 };
      allPlots.add(this);

      if (this.opts.hover) {
        canvas.addEventListener('mousemove', (e) => {
          const r = canvas.getBoundingClientRect();
          const px = (e.clientX - r.left) * (this.w / r.width);
          this.hoverX = px >= this.pad.l && px <= this.w - this.pad.r ? px : null;
          this.draw();
        });
        canvas.addEventListener('mouseleave', () => { this.hoverX = null; this.draw(); });
      }
      new ResizeObserver(() => this.resize()).observe(canvas);
      this.resize();
    }

    resize() {
      const r = this.canvas.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      // Draw at the stage's design resolution so text keeps its size when the stage is scaled.
      const scale = root.Deck && root.Deck.scale ? root.Deck.scale : 1;
      this.w = r.width / scale;
      this.h = r.height / scale;
      const dpr = (window.devicePixelRatio || 1) * scale;
      this.canvas.width = Math.round(this.w * dpr);
      this.canvas.height = Math.round(this.h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.draw();
    }

    setSeries(list) { this.series = list; this.draw(); }
    setStems(list) { this.stems = list; this.draw(); }
    setMarkers(list) { this.markers = list; this.draw(); }
    addMarker(x, label) { this.markers.push({ x, label }); this.draw(); }
    setAxes(partial) {
      if (partial.x) Object.assign(this.opts.x, partial.x);
      if (partial.y) Object.assign(this.opts.y, partial.y);
      this.draw();
    }

    xToPx(x) {
      const { min, max, log } = this.opts.x;
      const a = log ? Math.log10(min) : min, b = log ? Math.log10(max) : max;
      const v = log ? Math.log10(Math.max(x, 1e-12)) : x;
      return this.pad.l + ((v - a) / (b - a)) * (this.w - this.pad.l - this.pad.r);
    }
    pxToX(px) {
      const { min, max, log } = this.opts.x;
      const a = log ? Math.log10(min) : min, b = log ? Math.log10(max) : max;
      const v = a + ((px - this.pad.l) / (this.w - this.pad.l - this.pad.r)) * (b - a);
      return log ? Math.pow(10, v) : v;
    }
    yToPx(y) {
      const { min, max } = this.opts.y;
      return this.pad.t + (1 - (y - min) / (max - min)) * (this.h - this.pad.t - this.pad.b);
    }

    draw() {
      if (!this.w) return;
      const ctx = this.ctx, W = this.w, H = this.h, p = this.pad;
      const ink = cssVar('--ink', '#111'), muted = cssVar('--muted', '#777'), grid = cssVar('--grid', '#e5e5e5');
      const font = cssVar('--font-ui', 'system-ui, sans-serif');
      ctx.clearRect(0, 0, W, H);

      const { x, y } = this.opts;
      const xt = x.log ? logTicks(x.min, x.max) : linearTicks(x.min, x.max, 8);
      const yt = linearTicks(y.min, y.max, 5);

      ctx.lineWidth = 1;
      ctx.strokeStyle = grid;
      ctx.fillStyle = muted;
      ctx.font = `22px ${font}`;
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      for (const v of yt) {
        const py = this.yToPx(v);
        ctx.beginPath(); ctx.moveTo(p.l, py); ctx.lineTo(W - p.r, py); ctx.stroke();
        ctx.fillText(this.opts.yFormat(v), p.l - 12, py);
      }
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      for (const v of xt) {
        const px = this.xToPx(v);
        if (x.log) { ctx.beginPath(); ctx.moveTo(px, p.t); ctx.lineTo(px, H - p.b); ctx.stroke(); }
        ctx.fillText(this.opts.xFormat(v), px, H - p.b + 10);
      }
      if (x.log) { // minor log grid
        ctx.globalAlpha = 0.45;
        for (let e = Math.floor(Math.log10(x.min)); e < Math.ceil(Math.log10(x.max)); e++) {
          for (let k = 2; k < 10; k++) {
            const v = k * Math.pow(10, e);
            if (v <= x.min || v >= x.max) continue;
            const px = this.xToPx(v);
            ctx.beginPath(); ctx.moveTo(px, p.t); ctx.lineTo(px, H - p.b); ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      }
      // zero line
      if (y.min < 0 && y.max > 0) {
        ctx.strokeStyle = muted; ctx.globalAlpha = 0.5;
        ctx.beginPath(); ctx.moveTo(p.l, this.yToPx(0)); ctx.lineTo(W - p.r, this.yToPx(0)); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // axis labels
      ctx.fillStyle = muted; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillText(x.label, p.l + (W - p.l - p.r) / 2, H - 4);
      ctx.save(); ctx.translate(22, p.t + (H - p.t - p.b) / 2); ctx.rotate(-Math.PI / 2);
      ctx.textBaseline = 'middle'; ctx.fillText(y.label, 0, 0); ctx.restore();

      // clip to plotting area
      ctx.save();
      ctx.beginPath(); ctx.rect(p.l, p.t, W - p.l - p.r, H - p.t - p.b); ctx.clip();

      for (const m of this.markers) {
        const px = this.xToPx(m.x);
        ctx.strokeStyle = m.color || muted; ctx.setLineDash([6, 6]); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(px, p.t); ctx.lineTo(px, H - p.b); ctx.stroke();
        ctx.setLineDash([]);
      }
      for (const s of this.stems) {
        const px = this.xToPx(s.x), y0 = this.yToPx(Math.max(y.min, 0)), y1 = this.yToPx(Math.min(s.y, y.max));
        ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineWidth = s.width || 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(px, y0); ctx.lineTo(px, y1); ctx.stroke();
        ctx.beginPath(); ctx.arc(px, y1, s.r || 9, 0, 2 * Math.PI); ctx.fill();
      }
      for (const s of this.series) {
        ctx.strokeStyle = s.color; ctx.lineWidth = s.width || 3;
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.setLineDash(s.dash || []);
        ctx.globalAlpha = s.alpha == null ? 1 : s.alpha;
        ctx.beginPath();
        for (let i = 0; i < s.x.length; i++) {
          const px = this.xToPx(s.x[i]), py = this.yToPx(s.y[i]);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        if (!s.markersOnly) ctx.stroke();
        ctx.setLineDash([]); ctx.globalAlpha = 1;
        if (s.markers) { // draw every n-th sample as a dot (e.g. simulator data points)
          ctx.fillStyle = s.color;
          for (let i = 0; i < s.x.length; i += s.markers) {
            ctx.beginPath(); ctx.arc(this.xToPx(s.x[i]), this.yToPx(s.y[i]), s.markerSize || 5, 0, 2 * Math.PI); ctx.fill();
          }
        }
      }
      ctx.restore();

      // stem labels (outside clip so they can sit above)
      ctx.font = `600 22px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      for (const s of this.stems) {
        if (!s.label) continue;
        ctx.fillStyle = ink;
        ctx.fillText(s.label, this.xToPx(s.x), Math.max(p.t + 22, this.yToPx(Math.min(s.y, y.max)) - 14));
      }
      for (const m of this.markers) {
        if (!m.label) continue;
        ctx.fillStyle = m.color || muted; ctx.font = `22px ${font}`; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        ctx.fillText(m.label, this.xToPx(m.x) + 8, p.t + 6);
      }

      this.drawHover(ink, muted, font);
    }

    drawHover(ink, muted, font) {
      if (this.hoverX == null || !this.series.length) return;
      const ctx = this.ctx, p = this.pad;
      const xv = this.pxToX(this.hoverX);
      ctx.strokeStyle = muted; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(this.hoverX, p.t); ctx.lineTo(this.hoverX, this.h - p.b); ctx.stroke();

      const lines = [`${this.opts.xName || 'x'} = ${this.opts.hoverX ? this.opts.hoverX(xv) : fmt(xv)}`];
      for (const s of this.series) {
        if (!s.name) continue;
        let lo = 0, hi = s.x.length - 1; // binary search nearest sample
        while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (s.x[mid] < xv) lo = mid; else hi = mid; }
        const i = Math.abs(s.x[lo] - xv) < Math.abs(s.x[hi] - xv) ? lo : hi;
        const yv = s.y[i];
        ctx.fillStyle = s.color;
        ctx.beginPath(); ctx.arc(this.xToPx(s.x[i]), this.yToPx(yv), 6, 0, 2 * Math.PI); ctx.fill();
        lines.push({ text: `${s.name}: ${this.opts.hoverY ? this.opts.hoverY(yv) : yv.toFixed(2)}`, color: s.color });
      }
      ctx.font = `22px ${font}`;
      const widths = lines.map((l) => ctx.measureText(typeof l === 'string' ? l : l.text).width);
      const bw = Math.max(...widths) + 28, bh = lines.length * 30 + 14;
      let bx = this.hoverX + 16;
      if (bx + bw > this.w - p.r) bx = this.hoverX - 16 - bw;
      const by = p.t + 8;
      ctx.fillStyle = cssVar('--panel', '#fff'); ctx.strokeStyle = cssVar('--grid', '#ddd');
      ctx.globalAlpha = 0.95;
      ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 10); ctx.fill(); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      lines.forEach((l, k) => {
        ctx.fillStyle = typeof l === 'string' ? muted : l.color;
        ctx.fillText(typeof l === 'string' ? l : l.text, bx + 14, by + 10 + k * 30);
      });
    }
  }

  Plot.redrawAll = function () { for (const p of allPlots) p.resize(); };
  Plot.format = fmt;
  root.Plot = Plot;
})(window);
