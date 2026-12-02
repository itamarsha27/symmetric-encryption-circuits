/*
 * schematic.js — draws the N-key circuit for the audio demo slide as SVG (global NKeySchematic).
 *
 *   Yuval:  N key sources V_k1..V_kN and the voice V_m in series (KVL adds them) -> the wire
 *   Bituach Leumi: probes the wire (V_ch)
 *   Alon:   series R, then N series-LC branches in parallel to ground; output V_out across them
 *
 * For large N it uses textbook ellipsis notation: V_k1, V_k2, V_k3, ⋮, V_kN on Yuval's side and
 * branches 1, 2, 3, ⋯, N on Alon's side.
 *
 * render(svg, opts) redraws everything and returns the play-button anchor points in viewBox units.
 */
(function (root) {
  'use strict';

  const W = 900, H = 300;
  const Y_TOP = 52, Y_GND = 262, SRC_X = 70, PROBE_X = 350, R_X = 420, OUT_X = 850;
  const MAX_DRAWN = 4;  // draw every branch up to this N, ellipsis notation above it

  const sub = (main, s) => `${main}<tspan baseline-shift="sub" font-size="12">${s}</tspan>`;
  const fmtF = (f, precise) => (f >= 1000 ? `${(f / 1000).toFixed(precise ? 3 : 2)}k` : f.toFixed(precise ? 1 : 0));

  function source(cx, cy, r, cls, voice) {
    const wave = voice
      ? `M${cx - r * 0.65} ${cy} l${r * 0.18} ${-r * 0.35} l${r * 0.18} ${r * 0.6} l${r * 0.18} ${-r * 0.75} l${r * 0.18} ${r * 0.8} l${r * 0.18} ${-r * 0.5} l${r * 0.18} ${r * 0.3}`
      : `M${cx - r * 0.55} ${cy} q${r * 0.27} ${-r * 0.5} ${r * 0.55} 0 q${r * 0.27} ${r * 0.5} ${r * 0.55} 0`;
    return `<circle class="wire ${cls}" cx="${cx}" cy="${cy}" r="${r}"/><path class="wire ${cls}" d="${wave}"/>`;
  }

  function ground(x, y) {
    return `<path class="wire" d="M${x - 12} ${y} H${x + 12} M${x - 8} ${y + 5} H${x + 8} M${x - 3} ${y + 10} H${x + 3}"/>`;
  }

  /* opts: { N, freqs (Yuval's keys, Hz), tuned (Alon's branch f0s, Hz), wrong (bool) } */
  function render(svg, opts) {
    const { N, freqs, tuned, wrong } = opts;
    const compact = N > MAX_DRAWN;
    // which keys get drawn; null marks the ellipsis
    const shown = compact ? [0, 1, 2, null, N - 1] : Array.from({ length: N }, (_, i) => i);
    const hidden = N - (shown.length - 1);

    // ---- Yuval: slots for the drawn key sources (and the ellipsis), then the voice
    const M = shown.length + 1;
    const top = Y_TOP + 22, bot = Y_GND - 16;
    const pitch = Math.min(66, (bot - top) / M);
    const r = Math.min(17, pitch * 0.4);
    const yc = (top + bot) / 2;
    const ys = Array.from({ length: M }, (_, i) => yc + (i - (M - 1) / 2) * pitch);
    const yVoice = ys[M - 1];

    // ---- Alon: branch x positions (null = ellipsis)
    const dx = compact ? 58 : 68, x0 = compact ? 505 : 515;
    const brX = shown.map((k, i) => (k === null ? null : x0 + i * dx));
    if (compact) brX[4] = x0 + 3 * dx + 36;            // leave room for the ⋯
    const realX = brX.filter((x) => x !== null);
    let s = '';

    // glow behind the playing node
    s += `<circle class="hl hl-1" cx="${SRC_X}" cy="${yVoice}" r="${r + 8}"/>`;
    s += `<path class="hl hl-2" d="M${SRC_X} ${Y_GND} V${Y_TOP} H${R_X} M${PROBE_X} ${Y_TOP} V${H - 12}"/>`;
    s += `<path class="hl hl-3" d="M${R_X} ${Y_TOP} H${OUT_X} ${realX.map((x) => `M${x} ${Y_TOP} V172`).join(' ')}"/>`;

    // boxes
    s += `<rect class="box" x="10" y="14" width="290" height="276" rx="12"/>`;
    s += `<text class="boxtitle" x="24" y="38">Yuval (sender)</text>`;
    s += `<rect class="box" x="390" y="14" width="500" height="276" rx="12"/>`;
    s += `<text class="boxtitle" x="878" y="280" text-anchor="end">Alon (receiver)</text>`;
    s += `<text x="402" y="280" class="note">R, L, C only: still a linear circuit</text>`;

    // Yuval: chain of sources from the top wire down to ground
    const slotTop = (i) => (shown[i] === null ? ys[i] - 6 : ys[i] - r);
    const slotBot = (i) => (shown[i] === null ? ys[i] + 6 : ys[i] + r);
    let solid = `M${SRC_X} ${Y_TOP} V${slotTop(0)}`, dashed = '';
    for (let i = 0; i < M - 1; i++) {
      const seg = ` M${SRC_X} ${slotBot(i)} V${slotTop(i + 1)}`;
      if (shown[i] === null || shown[i + 1] === null) dashed += seg; else solid += seg;
    }
    solid += ` M${SRC_X} ${yVoice + r} V${Y_GND}`;
    s += `<g class="seg seg-2"><path class="wire" d="${solid}"/>`;
    if (dashed) s += `<path class="wire gap" d="${dashed}"/>`;
    s += ground(SRC_X, Y_GND);
    s += `<text x="${SRC_X - r - 6}" y="${ys[0] - r + 4}" class="lbl" text-anchor="end">+</text>`;
    shown.forEach((k, i) => {
      if (k === null) {
        s += `<text x="${SRC_X}" y="${ys[i] + 7}" class="ellipsis" text-anchor="middle" style="fill:var(--key)">⋮</text>`;
        s += `<text x="${SRC_X + 22}" y="${ys[i] + 6}" class="note">${hidden} more key sources</text>`;
        return;
      }
      s += source(SRC_X, ys[i], r, 'src-key', false);
      s += `<text x="${SRC_X + r + 10}" y="${ys[i] + 6}" class="lbl src-lbl" style="fill:var(--key)">${sub('V', 'k' + (k + 1))}<tspan dx="8" class="src-f">${Math.round(freqs[k])} Hz</tspan></text>`;
    });
    s += `</g>`;
    s += `<g class="seg seg-1 seg-2">${source(SRC_X, yVoice, r, 'src-msg', true)}`;
    s += `<text x="${SRC_X + r + 10}" y="${yVoice + 6}" class="lbl src-lbl" style="fill:var(--message)">${sub('V', 'm')}<tspan dx="8" class="src-f">voice</tspan></text></g>`;

    // the wire + Bituach Leumi's probe
    s += `<g class="seg seg-2"><path class="wire" d="M${SRC_X} ${Y_TOP} H${R_X}"/>`;
    s += `<circle cx="${PROBE_X}" cy="${Y_TOP}" r="4" class="eve"/><line x1="${PROBE_X}" y1="${Y_TOP + 6}" x2="${PROBE_X}" y2="${H - 12}" class="eve-line"/>`;
    s += `<text x="${PROBE_X + 8}" y="${Y_TOP - 10}" class="lbl" style="fill:var(--eve)">${sub('V', 'ch')}</text></g>`;

    // Alon: R, output wire, parallel LC branches
    s += `<g class="seg seg-3">`;
    s += `<path class="wire" d="M${R_X} ${Y_TOP} l5 -7 l10 14 l10 -14 l10 14 l10 -14 l5 7 H${OUT_X - 5}"/>`;
    s += `<text x="${R_X + 25}" y="${Y_TOP - 14}" class="lbl" text-anchor="middle">R</text>`;
    s += `<circle class="wire" cx="${OUT_X}" cy="${Y_TOP}" r="5"/>`;
    s += `<text x="${OUT_X}" y="${Y_TOP - 14}" class="lbl" text-anchor="middle" style="fill:var(--bob)">${sub('V', 'out')}</text>`;
    shown.forEach((k, i) => {
      const x = brX[i];
      if (k === null) {
        // fading "ghost" branches and a ⋯ for the ones not drawn
        const xe = (brX[i - 1] + brX[i + 1]) / 2;
        [-14, 0, 14].forEach((d, j) => {
          s += `<path class="wire gap" d="M${xe + d} ${Y_TOP} V150" style="opacity:${0.5 - j * 0.15}"/>`;
        });
        s += `<text x="${xe}" y="${Y_TOP + 70}" class="ellipsis" text-anchor="middle">⋯</text>`;
        s += `<text x="${xe}" y="${Y_TOP + 118}" class="note" text-anchor="middle">${hidden} more</text>`;
        return;
      }
      const n = k + 1;
      s += `<circle cx="${x}" cy="${Y_TOP}" r="3.5" fill="currentColor"/>`;
      s += `<path class="wire" d="M${x} ${Y_TOP} V74 a6 6 0 0 1 0 12 a6 6 0 0 1 0 12 a6 6 0 0 1 0 12 a6 6 0 0 1 0 12 V140"/>`;
      s += `<path class="wire" d="M${x - 14} 140 H${x + 14} M${x - 14} 149 H${x + 14}" style="stroke-width:3"/>`;
      s += `<path class="wire" d="M${x} 149 V166"/>${ground(x, 166)}`;
      s += `<text x="${x - 10}" y="104" class="lbl" text-anchor="end">${sub('L', n)}</text>`;
      s += `<text x="${x - 18}" y="135" class="lbl" text-anchor="end">${sub('C', n)}</text>`;
      s += `<text x="${x}" y="200" text-anchor="middle" class="br-f${wrong ? ' off' : ''}">${fmtF(tuned[k], wrong)}</text>`;
    });
    s += `<text x="${x0 - 16}" y="222" class="note">notch at (Hz)</text>`;
    s += `</g>`;

    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = s;

    return {
      size: { w: W, h: H },
      n1: { x: 212, y: Math.max(yVoice + 44, 246) },   // under the voice source's label
      n2: { x: PROBE_X, y: 128 },                      // on the probe line
      n3: { x: OUT_X - 30, y: 112 },                   // under V_out
    };
  }

  root.NKeySchematic = { render };
})(window);
