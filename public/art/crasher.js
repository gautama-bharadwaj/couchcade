// Gatecrasher art, drawn in code: a house party at night. The guest list is a row of cream
// invitation cards with a deckled gold edge; every phone's secret is a sealed envelope that looks the
// same for guests and the gatecrasher. Shared by the TV renderer (public/tv/games/crasher.js) and the
// phones (screens with art: 'crasher'; see "Drawn art" in server/games/index.js).
// Everything takes a canvas context and leaves it as it found it.

import { CREAM, INK, SEMANTIC, canvasFont } from '../kit/palette.js';

export const WINE = '#5a1838';
export const WINE_HI = '#8e2c57';
export const GOLD = SEMANTIC.gold;
export { CREAM, INK };

/** Split text into lines no wider than maxW at the context's current font. */
export function wrap(g, str, maxW) {
  const words = String(str).split(/[ \t\n]+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && g.measureText(next).width > maxW) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

/**
 * An invitation card centred at (x, y): cream stock, a thin gold frame, the text in up to two lines.
 * o: num (small corner number), glow (gold halo: the secret), dim (faded), cross (an ink ✗: a wrong guess),
 *    size (text px), rot.
 */
export function drawInvite(g, x, y, w, h, text, o = {}) {
  const { num = null, glow = false, dim = false, cross = false, size = 26, rot = 0 } = o;
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  if (dim) g.globalAlpha *= 0.38;
  if (glow) {
    g.save();
    g.shadowColor = GOLD.hi;
    g.shadowBlur = 40;
    g.fillStyle = GOLD.mid;
    g.beginPath();
    g.roundRect(-w / 2 - 8, -h / 2 - 8, w + 16, h + 16, 16);
    g.fill();
    g.restore();
  }
  // shadow, card, gold frame
  g.fillStyle = 'rgba(0,0,0,.35)';
  g.beginPath();
  g.roundRect(-w / 2 + 4, -h / 2 + 7, w, h, 10);
  g.fill();
  g.fillStyle = CREAM;
  g.beginPath();
  g.roundRect(-w / 2, -h / 2, w, h, 10);
  g.fill();
  g.strokeStyle = glow ? GOLD.lo : GOLD.mid;
  g.lineWidth = glow ? 4 : 2;
  g.beginPath();
  g.roundRect(-w / 2 + 7, -h / 2 + 7, w - 14, h - 14, 6);
  g.stroke();
  // little corner flourishes
  g.fillStyle = GOLD.mid;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    g.beginPath();
    g.arc(sx * (w / 2 - 7), sy * (h / 2 - 7), 3.5, 0, Math.PI * 2);
    g.fill();
  }
  if (num != null) {
    g.font = canvasFont('display', 16);
    g.fillStyle = GOLD.lo;
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(String(num), -w / 2 + 14, -h / 2 + 11);
  }
  // the text: shrink until it fits in two lines
  g.fillStyle = INK;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let px = size;
  let lines;
  for (;;) {
    g.font = canvasFont('text', px, 700);
    lines = wrap(g, text, w - 44);
    if ((lines.length <= 2 && lines.every((l) => g.measureText(l).width <= w - 36)) || px <= 14) break;
    px -= 1;
  }
  lines = lines.slice(0, 3);
  const lh = px * 1.15;
  lines.forEach((l, i) => g.fillText(l, 0, (i - (lines.length - 1) / 2) * lh + 1));
  if (cross) {
    g.strokeStyle = INK;
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.translate(w / 2 - h * 0.42, -h * 0.12);
    const k = h * 0.2;
    g.beginPath();
    g.moveTo(-k, -k);
    g.lineTo(k, k);
    g.moveTo(k, -k);
    g.lineTo(-k, k);
    g.stroke();
  }
  g.restore();
}

/** A sealed envelope centred at (x, y): wine paper, a cream flap edge and a gold wax seal. */
export function drawEnvelope(g, x, y, w, h, { open = 0 } = {}) {
  g.save();
  g.translate(x, y);
  g.fillStyle = 'rgba(0,0,0,.3)';
  g.beginPath();
  g.roundRect(-w / 2 + 3, -h / 2 + 5, w, h, Math.min(w, h) * 0.08);
  g.fill();
  g.fillStyle = WINE;
  g.beginPath();
  g.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * 0.08);
  g.fill();
  // the flap (opens upwards as open goes 0 → 1)
  const tip = -h / 2 + h * 0.55 * (1 - 2 * open);
  g.fillStyle = WINE_HI;
  g.strokeStyle = CREAM;
  g.lineWidth = Math.max(1.5, w * 0.02);
  g.beginPath();
  g.moveTo(-w / 2, -h / 2);
  g.lineTo(0, tip);
  g.lineTo(w / 2, -h / 2);
  g.closePath();
  g.fill();
  g.stroke();
  if (open < 0.3) {
    const r = Math.min(w, h) * 0.13;
    g.fillStyle = GOLD.mid;
    g.beginPath();
    g.arc(0, tip - r * 0.2, r, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = GOLD.lo;
    g.lineWidth = Math.max(1, r * 0.18);
    g.stroke();
    g.fillStyle = GOLD.hi;
    g.beginPath();
    g.arc(-r * 0.3, tip - r * 0.5, r * 0.25, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

// ---- Phone hooks (see "Drawn art" in server/games/index.js) -----------------------------------

/** The back of the hold-to-peek card: the same sealed envelope on every phone. */
export function drawHeroBack(g, x, y, w, h) {
  drawEnvelope(g, x, y, w * 0.95, h * 0.62);
}
