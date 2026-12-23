// Shared pieces of the new look for the card games' TV screens (Shed!, Live Wire, Bazaar, Dive Log):
// player plates with pawns, the turn pill with its clock ring, and the turn wave clipped to a band.
// Everything draws on the 1600x900 canvas from the kit (public/kit/).

import { drawPawn, drawMark } from '../../kit/pawn.js';
import { withSeat, INK, CREAM, rgba, shade, canvasFont } from '../../kit/palette.js';
import { turnWave, slab, label, ringArc, textW } from '../../kit/fx.js';

/** A name without the " (bot)" suffix (the pawn's antenna says it). */
export const plain = (name) => String(name ?? '').replace(/ \(bot\)$/, '');

/** A snapshot player ready for the kit: seat colour, mark and dash filled in, plain name. */
export const seated = (p) => withSeat({ ...p, name: plain(p.name) });

/** Light seats (lemon, snow, spring…) take ink text on their flood; the rest too: the kit floods are all light enough. */
export const inkOn = () => INK;

/**
 * A player's plate: a slab with the pawn on its stand, mark + name, and a big number on a cream token.
 * active = it's their turn (the plate floods in their colour and lifts); dim = out, away or lost.
 * Returns the pawn's head position, for bubbles and flights.
 */
export function plate(c, x, y, w, h, p, { active = false, dim = false, t = 0, num = null, sub = null, pose = null, won = false, tag = null, compact = false } = {}) {
  if (compact) return chip(c, x, y, w, h, p, { active, dim, t, num, pose, won, tag });
  const lift = active ? -8 : 0;
  y += lift;
  c.save();
  if (dim) c.globalAlpha *= 0.5;
  slab(c, x, y, w, h, 18, active ? p.flood || p.color : 'rgba(22,16,26,.88)', { lip: 6, stroke: active ? INK : rgba(p.color, 0.9), lw: active ? 4 : 3 });
  // A seat-colour edge (with the seat's dash) on idle plates, so colour isn't the only cue.
  if (!active) {
    c.save();
    c.strokeStyle = p.color;
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.setLineDash((p.dash || []).map((d) => d * 6));
    c.beginPath();
    c.moveTo(x + 7, y + 14);
    c.lineTo(x + 7, y + h - 14);
    c.stroke();
    c.restore();
  }
  const ps = Math.min(h * 0.92, 74);
  drawPawn(c, x + 14 + ps * 0.42, y + h - 8, ps, p, { t, pose: pose || (won ? 'cheer' : active ? 'cheer' : 'idle'), plate: true, shadow: false, dim });
  const ink = active ? INK : CREAM;
  const nx = x + 24 + ps * 0.84;
  const right = num != null ? 62 : 14;
  const markR = 9;
  drawMark(c, p.mark, nx + markR, y + h / 2 - (sub ? 13 : 0), markR, active ? INK : p.color, active ? null : INK);
  label(c, p.name, nx + markR * 2 + 8, y + h / 2 - (sub ? 13 : 0), { size: 26, font: 'display', color: ink, align: 'left', maxW: w - (nx - x) - right - markR * 2 - 10 });
  if (sub) label(c, sub, nx, y + h / 2 + 18, { size: 19, color: active ? INK : 'rgba(255,246,234,.78)', align: 'left', maxW: w - (nx - x) - right });
  if (num != null) {
    const cx = x + w - 36;
    const cy = y + h / 2;
    c.beginPath();
    c.arc(cx, cy, 26, 0, Math.PI * 2);
    c.fillStyle = CREAM;
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = INK;
    c.stroke();
    label(c, String(num), cx, cy + 2, { size: String(num).length > 2 ? 22 : 30, font: 'display', color: INK, maxW: 46 });
  }
  if (tag) {
    const tw = textW(c, tag, 17) + 20;
    slab(c, x + w - tw - 6, y - 16, tw, 28, 14, INK, { lip: 0, cast: false, stroke: CREAM, lw: 2 });
    label(c, tag, x + w - tw / 2 - 6, y - 2, { size: 17, color: CREAM });
  }
  c.restore();
  return { x: x + 14 + ps * 0.42, y: y - ps * 0.2 };
}

/** A narrow plate for crowded rows (7–8 players): pawn on the left, mark + name on top, the number big under it. */
function chip(c, x, y, w, h, p, { active, dim, t, num, pose, won, tag }) {
  const lift = active ? -10 : 0;
  y += lift;
  c.save();
  if (dim) c.globalAlpha *= 0.5;
  slab(c, x, y, w, h, 16, active ? p.flood || p.color : 'rgba(22,16,26,.88)', { lip: 6, stroke: active ? INK : p.color, lw: active ? 4 : 3 });
  const ps = Math.min(h * 0.86, 66);
  drawPawn(c, x + 8 + ps * 0.4, y + h - 6, ps, p, { t, pose: pose || (won || active ? 'cheer' : 'idle'), plate: true, shadow: false, dim });
  const nx = x + 14 + ps * 0.8;
  const ink = active ? INK : CREAM;
  drawMark(c, p.mark, nx + 7, y + 24, 7, active ? INK : p.color, active ? null : INK);
  label(c, p.name, nx + 18, y + 25, { size: 21, font: 'display', color: ink, align: 'left', maxW: w - (nx - x) - 24 });
  if (num != null) label(c, String(num), nx + 2, y + h - 26, { size: 34, font: 'display', color: ink, align: 'left', maxW: w - (nx - x) - 10 });
  if (tag) {
    const tw = Math.min(w - 8, textW(c, tag, 16) + 18);
    slab(c, x + w / 2 - tw / 2, y - 16, tw, 26, 13, INK, { lip: 0, cast: false, stroke: CREAM, lw: 2 });
    label(c, tag, x + w / 2, y - 3, { size: 16, color: CREAM, maxW: tw - 10 });
  }
  c.restore();
  return { x: x + 8 + ps * 0.4, y: y - ps * 0.2 };
}

/**
 * The turn pill: a rounded pill in the player's colour with their pawn, "<text>" in the display font,
 * and a clock ring on the right (left / limit seconds; ink, cream-on-ink in the last 5 s).
 */
export function turnPill(c, cx, cy, p, text, { left = null, limit = 30, t = 0, sub = null, w = null } = {}) {
  const tw = Math.min(560, textW(c, text, 34, 'display'));
  const ww = w || tw + 90 + (left != null ? 70 : 0);
  const h = 64;
  const x = cx - ww / 2;
  const y = cy - h / 2;
  slab(c, x, y, ww, h, h / 2, p.flood || p.color, { lip: 6, stroke: INK, lw: 4 });
  drawPawn(c, x + 36, y + h - 6, 52, p, { t, pose: 'idle', shadow: false });
  label(c, text, x + 70, cy + 2, { size: 34, font: 'display', color: INK, align: 'left', maxW: ww - 90 - (left != null ? 70 : 0) });
  if (left != null) {
    const low = left <= 5;
    const rx = x + ww - 38;
    c.beginPath();
    c.arc(rx, cy, 23, 0, Math.PI * 2);
    c.fillStyle = low ? INK : CREAM;
    c.fill();
    ringArc(c, rx, cy, 23, Math.max(0, left) / limit, low ? CREAM : INK, { lw: 5, track: 'rgba(0,0,0,.18)' });
    label(c, String(Math.max(0, Math.ceil(left))), rx, cy + 2, { size: 22, font: 'display', color: low ? CREAM : INK });
  }
  if (sub) {
    const sw = Math.min(ww + 120, textW(c, sub, 22) + 36);
    slab(c, cx - sw / 2, y + h + 10, sw, 38, 19, 'rgba(22,16,26,.86)', { lip: 0, cast: false });
    label(c, sub, cx, y + h + 30, { size: 22, color: CREAM, maxW: sw - 24 });
  }
}

/** The kit turn wave, clipped to a horizontal band (top y, height h) so it never floods the whole TV. */
export function waveBand(c, W, y, h, t, t0, p, opts = {}) {
  c.save();
  c.beginPath();
  c.rect(0, y, W, h);
  c.clip();
  c.translate(0, y);
  const small = (cc, x, yy, size, pp, o) => drawPawn(cc, x + 60, h * 0.5 + size * 0.35, Math.min(size, h * 0.8), pp, o);
  const live = turnWave(c, W, h, t, t0, p, { ...opts, drawPawn: small });
  c.restore();
  return live;
}

/** A dark rounded panel (scoreboards, legends). */
export function panel(c, x, y, w, h, { fill = 'rgba(22,16,26,.86)', r = 20, stroke = null } = {}) {
  slab(c, x, y, w, h, r, fill, { lip: 5, stroke, lw: 2 });
}

/** A cream speech bubble with ink text, its tail pointing down-left to (x, y). */
export function bubble(c, x, y, text, { k = 1, size = 22, ink = INK, fill = CREAM } = {}) {
  const w = textW(c, text, size, 'display') + 30;
  const h = size + 22;
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  c.fillStyle = fill;
  c.strokeStyle = INK;
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(10, -16);
  c.lineTo(26, -16);
  c.closePath();
  c.fill();
  c.stroke();
  slab(c, 0, -16 - h, w, h, 14, fill, { lip: 0, cast: false, stroke: INK, lw: 3 });
  label(c, text, w / 2, -16 - h / 2 + 2, { size, font: 'display', color: ink });
  c.restore();
}

export { shade, rgba };

/** Where seat i of n sits in a pawn row across the bottom of the TV. */
export function seatX(n, i, span = Math.min(1320, n * 150)) {
  return 800 - span / 2 + (span / n) * (i + 0.5);
}

/**
 * A row of pawns standing along the bottom (the party games' seats): a cream score badge over each
 * head, the name under the feet, an optional tick/pencil chip. each(p, i) returns
 * { score, tick: '✓' | '✎' | null, done, pose, ring, dim }.
 */
export function pawnRow(c, players, t, each = () => ({}), { y = 858, size = 58, table = true } = {}) {
  const n = players.length;
  players.forEach((p0, i) => {
    const p = seated(p0);
    const o = each(p0, i) ?? {};
    const x = seatX(n, i);
    c.save();
    if (p.connected === false || o.dim) c.globalAlpha = 0.45;
    if (table) {
      c.fillStyle = 'rgba(0,0,0,.35)';
      c.beginPath(); c.ellipse(x, y + 6, size, 13, 0, 0, Math.PI * 2); c.fill();
    }
    if (o.ring) {
      c.save(); c.globalAlpha *= 0.55 + 0.45 * Math.sin(t * 6);
      c.fillStyle = o.ring; c.beginPath(); c.ellipse(x, y + 2, size * 0.75, 14, 0, 0, Math.PI * 2); c.fill(); c.restore();
    }
    drawPawn(c, x, y + 2, size, p, { t, pose: o.pose ?? 'idle', dim: p.connected === false });
    if (o.score != null) {
      const str = String(o.score);
      c.font = canvasFont('display', 22);
      const w = Math.max(44, c.measureText(str).width + 22);
      c.fillStyle = CREAM;
      c.beginPath(); c.roundRect(x + 4, y - 88, w, 30, 15); c.fill();
      c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
      label(c, str, x + 4 + w / 2, y - 72, { size: 22, font: 'display', color: INK });
    }
    if (o.tick) {
      c.fillStyle = o.done ? CREAM : 'rgba(20,12,16,.9)';
      c.beginPath(); c.arc(x - 16, y - 73, 15, 0, Math.PI * 2); c.fill();
      label(c, o.tick, x - 16, y - 72, { size: 18, color: o.done ? INK : CREAM, weight: 700 });
    }
    label(c, p.name, x, y + 26, { size: 20, font: 'display', color: CREAM, stroke: INK, lw: 5, maxW: Math.min(140, 1320 / n - 6) });
    c.restore();
  });
}
