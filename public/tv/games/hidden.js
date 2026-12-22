// Shared pieces of the new look for the hidden-role games' TV screens (Midnight Gala, Fox in the
// Henhouse, Wreckers): the HUD card top left (phase, big title, timer ring), a status card top right,
// the pawn lineup along the bottom with its badges (done ticks, vote chips, role cards, hats), the
// stamp that lands on a result, and the big title that lands and tucks away when a phase starts.
// Everything draws on the 1600x900 canvas with the kit (public/kit/).

import { drawPawn, drawMark } from '../../kit/pawn.js';
import { INK, CREAM, SEMANTIC, rgba } from '../../kit/palette.js';
import { slab, label, ringArc, textW, ease, seg, clamp } from '../../kit/fx.js';
import { seated, plain } from './look.js';

export { seated, plain };

export const HUD = { x: 70, y: 40, w: 360, h: 156 };

/**
 * The HUD card: a small kicker line ("Night 3 of 5"), a big title in the display font ("Pick a room"),
 * a sub line ("0 of 8 done"), and a clock ring on the right when left != null.
 */
export function hudCard(c, { kicker = '', title = '', sub = '', left = null, limit = 30, w = HUD.w, alpha = 1 } = {}) {
  const { x, y } = HUD;
  const ring = left != null;
  const tw = w - 36 - (ring ? 84 : 0);
  const size = Math.min(40, fitDisplay(c, title, tw, 40));
  const lines = wrap(c, title, tw, size);
  const subLines = sub ? wrapText(c, sub, tw + (ring ? 60 : 0), 20) : [];
  const h = 58 + lines.length * (size + 4) + subLines.length * 26 + (sub ? 6 : 0);
  c.save();
  c.globalAlpha *= alpha;
  slab(c, x, y, w, h, 20, 'rgba(16,10,22,.86)', { lip: 5, stroke: 'rgba(255,246,234,.16)', lw: 2 });
  label(c, kicker, x + 20, y + 26, { size: 19, color: 'rgba(255,246,234,.82)', align: 'left', maxW: tw });
  lines.forEach((ln, i) => label(c, ln, x + 20, y + 52 + i * (size + 4) + size / 2, { size, font: 'display', color: CREAM, align: 'left', maxW: tw }));
  subLines.forEach((ln, i) => label(c, ln, x + 20, y + h - 22 - (subLines.length - 1 - i) * 26, { size: 20, color: 'rgba(255,246,234,.86)', align: 'left', maxW: tw + (ring ? 60 : 0) }));
  if (ring) clockRing(c, x + w - 56, y + h / 2, 34, left, limit);
  c.restore();
  return { x, y, w, h };
}

/** A clock ring: cream disc, ink arc for the time left and the seconds in the middle (ink disc in the last 10 s). */
export function clockRing(c, x, y, r, left, limit) {
  const low = left <= 10;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = low ? INK : 'rgba(16,10,22,.9)';
  c.fill();
  ringArc(c, x, y, r - 4, clamp(Math.max(0, left) / Math.max(1, limit)), CREAM, { lw: 6, track: 'rgba(255,246,234,.18)' });
  label(c, String(Math.max(0, Math.ceil(left))), x, y + 2, { size: r * 0.9, font: 'display', color: CREAM });
}

/** A status card (top right by default): a title and a body drawn by the caller in (x, y, w, h). */
export function statusCard(c, title, body, { x = 1170, y = 40, w = 360, h = 130 } = {}) {
  slab(c, x, y, w, h, 20, 'rgba(16,10,22,.86)', { lip: 5, stroke: 'rgba(255,246,234,.16)', lw: 2 });
  label(c, title, x + 20, y + 26, { size: 19, color: 'rgba(255,246,234,.82)', align: 'left' });
  body(x, y, w, h);
}

/** Where pawn i of n stands on the lineup (centre of its feet). */
export function lineupPos(n, i, { x0 = 150, x1 = 1450, y = 836 } = {}) {
  const step = (x1 - x0) / Math.max(1, n);
  return { x: x0 + step * (i + 0.5), y, step };
}

export function lineupSize(n) {
  return n >= 10 ? 74 : n >= 9 ? 78 : n >= 7 ? 84 : 92;
}

/**
 * The pawn lineup: a dark stage band with every player's pawn on its plate and a name tag.
 * each(p, i, pos) may return { pose, dim, lift, ring, badge, tag, hat, alpha } for that player:
 *   badge: 'done' | 'yes' | 'no' | 'sealed' | 'novote' | null, drawn over the head
 *   tag: a small chip over the badge row ("Rooster", "Captain", a role)
 *   hat: (c, x, y, k) draws something on the head
 * Returns the positions, for flights.
 */
export function lineup(c, players, t, each = () => ({}), { band = true, x0 = 150, x1 = 1450, y = 836, size = null } = {}) {
  const n = players.length;
  const ps = size || lineupSize(n);
  if (band) slab(c, x0 - 40, y - ps - 52, x1 - x0 + 80, ps + 104, 30, 'rgba(16,10,22,.62)', { lip: 0, cast: false });
  const out = [];
  players.forEach((raw, i) => {
    const p = seated(raw);
    const pos = lineupPos(n, i, { x0, x1, y });
    const o = each(raw, i, pos) || {};
    const fx = pos.x;
    const fy = y - (o.lift || 0);
    c.save();
    if (o.alpha != null) c.globalAlpha *= o.alpha;
    if (o.ring) {
      c.save();
      c.fillStyle = rgba(CREAM, 0.16);
      c.beginPath();
      c.ellipse(fx, fy + 4, ps * 0.55, ps * 0.16, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    drawPawn(c, fx, fy, ps, p, { t: t + i * 0.37, pose: o.pose || 'idle', plate: true, dim: o.dim ? 0.55 : 0, host: false });
    if (o.hat) o.hat(c, fx, fy - ps * 1.02, ps / 80);
    nameTag(c, p, fx, y + 22, Math.min(pos.step - 6, 150), o.dim);
    if (o.badge) badge(c, o.badge, fx, fy - ps - 26, 17);
    if (o.tag) chipTag(c, o.tag, fx, fy - ps - (o.badge ? 62 : 28), o.tagInk);
    c.restore();
    out.push({ id: raw.id, x: fx, y: fy, head: fy - ps * 0.8, size: ps });
  });
  return out;
}

function nameTag(c, p, x, y, maxW, dim) {
  const w = Math.min(maxW, textW(c, p.name, 22, 'display') + 40);
  c.save();
  if (dim) c.globalAlpha *= 0.6;
  slab(c, x - w / 2, y - 16, w, 32, 16, 'rgba(16,10,22,.92)', { lip: 0, cast: false });
  drawMark(c, p.mark, x - w / 2 + 16, y, 7, p.color, INK);
  label(c, p.name, x + 8, y + 1, { size: 22, font: 'display', color: CREAM, maxW: w - 34 });
  c.restore();
}

/** A small chip: cream on ink by default ("Rooster", "Keeper?", "Captain"). */
export function chipTag(c, text, x, y, ink = false) {
  const w = textW(c, text, 18) + 24;
  slab(c, x - w / 2, y - 15, w, 30, 15, ink ? INK : CREAM, { lip: 0, cast: false, stroke: ink ? CREAM : INK, lw: 2 });
  label(c, text, x, y + 1, { size: 18, color: ink ? CREAM : INK });
}

/** A badge over a pawn: done (ink disc ✓), yes (cream round ✓), no (ink square ✗), sealed (face down), novote (⊘). */
export function badge(c, kind, x, y, r = 17) {
  c.save();
  c.lineWidth = 3;
  if (kind === 'no') {
    c.fillStyle = INK;
    c.strokeStyle = CREAM;
    c.beginPath();
    c.roundRect(x - r, y - r, r * 2, r * 2, 4);
    c.fill();
    c.stroke();
    cross(c, x, y, r * 0.5, CREAM);
  } else if (kind === 'yes' || kind === 'done') {
    c.fillStyle = kind === 'yes' ? CREAM : INK;
    c.strokeStyle = kind === 'yes' ? INK : CREAM;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    tick(c, x, y, r * 0.55, kind === 'yes' ? INK : CREAM);
  } else if (kind === 'sealed') {
    c.fillStyle = '#5a3a2a';
    c.strokeStyle = CREAM;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = rgba(CREAM, 0.5);
    c.beginPath();
    c.ellipse(x, y, r * 0.3, r * 0.6, 0.5, 0, Math.PI * 2);
    c.fill();
  } else if (kind === 'novote') {
    c.fillStyle = 'rgba(16,10,22,.9)';
    c.strokeStyle = rgba(CREAM, 0.7);
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.arc(x, y, r * 0.5, 0, Math.PI * 2);
    c.moveTo(x - r * 0.36, y + r * 0.36);
    c.lineTo(x + r * 0.36, y - r * 0.36);
    c.stroke();
  }
  c.restore();
}

export function tick(c, x, y, k, col) {
  c.save();
  c.strokeStyle = col;
  c.lineWidth = Math.max(3, k * 0.45);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(x - k, y);
  c.lineTo(x - k * 0.25, y + k * 0.75);
  c.lineTo(x + k, y - k * 0.7);
  c.stroke();
  c.restore();
}

export function cross(c, x, y, k, col) {
  c.save();
  c.strokeStyle = col;
  c.lineWidth = Math.max(3, k * 0.45);
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x - k, y - k);
  c.lineTo(x + k, y + k);
  c.moveTo(x + k, y - k);
  c.lineTo(x - k, y + k);
  c.stroke();
  c.restore();
}

/** A vote counter: "4 yes" on a cream round tile, "1 no" on an ink square tile. */
export function voteCount(c, x, y, n, yes, word = null) {
  const v = yes ? SEMANTIC.vote.yes : SEMANTIC.vote.no;
  const text = `${n} ${word || v.word.toLowerCase()}`;
  const w = textW(c, text, 34, 'display') + 40;
  slab(c, x - w / 2, y - 28, w, 56, yes ? 28 : 8, v.bg, { lip: 4, stroke: yes ? INK : CREAM, lw: 3 });
  label(c, text, x, y + 2, { size: 34, font: 'display', color: v.ink });
}

/**
 * A stamp that lands on a result ("A gem is gone!", "Voted in!"): cream slab, ink display text,
 * slight tilt, drops in from big over 0.25 s at t0 (seconds).
 */
export function stamp(c, text, x, y, t, t0, { size = 52, dark = false, rot = -0.05 } = {}) {
  const q = seg(t, t0, t0 + 0.25);
  if (q <= 0) return;
  const k = 1 + (1 - ease.out(q)) * 0.8;
  const w = textW(c, text, size, 'display') + 60;
  c.save();
  c.globalAlpha *= q;
  c.translate(x, y);
  c.rotate(rot);
  c.scale(k, k);
  slab(c, -w / 2, -size * 0.75, w, size * 1.5, 14, dark ? INK : CREAM, { lip: 6, stroke: dark ? CREAM : INK, lw: 4 });
  label(c, text, 0, 3, { size, font: 'display', color: dark ? CREAM : INK });
  c.restore();
}

/**
 * The big title that lands when a phase starts ("Night 3"), holds about 1.5 s and fades away.
 * since = seconds since the phase began. Returns false once it's gone.
 */
export function landTitle(c, title, sub, since, { x = 800, y = 360, size = 110 } = {}) {
  if (since > 2.4) return false;
  const q = ease.out(seg(since, 0, 0.35));
  const out = seg(since, 1.9, 2.4);
  c.save();
  c.globalAlpha *= q * (1 - out);
  const k = (0.7 + 0.3 * q) * (1 - out * 0.35);
  c.translate(x - out * 500, y - out * 280);
  c.scale(k, k);
  label(c, title, 0, 0, { size, font: 'display', color: CREAM, stroke: INK, lw: 14 });
  if (sub) {
    const w = textW(c, sub, 30) + 50;
    slab(c, -w / 2, size * 0.5, w, 52, 14, 'rgba(16,10,22,.9)', { lip: 0, cast: false });
    label(c, sub, 0, size * 0.5 + 27, { size: 30, color: CREAM });
  }
  c.restore();
  return true;
}

/** A dark rounded banner across the middle with a display line (and a smaller one under it). */
export function banner(c, text, sub = null, { x = 800, y = 140, maxW = 1000 } = {}) {
  const w = Math.min(maxW, Math.max(textW(c, text, 34, 'display'), sub ? textW(c, sub, 22) : 0) + 70);
  const h = sub ? 90 : 60;
  slab(c, x - w / 2, y - h / 2, w, h, 18, 'rgba(16,10,22,.9)', { lip: 5, stroke: 'rgba(255,246,234,.2)', lw: 2 });
  label(c, text, x, y - (sub ? 14 : 0) + 2, { size: 34, font: 'display', color: CREAM, maxW: w - 40 });
  if (sub) label(c, sub, x, y + 24, { size: 22, color: 'rgba(255,246,234,.85)', maxW: w - 40 });
}

function fitDisplay(c, text, maxW, size) {
  // Shrink a single word that is wider than the card; longer titles wrap instead.
  const longest = String(text).split(' ').reduce((a, b) => (b.length > a.length ? b : a), '');
  const w = textW(c, longest, size, 'display');
  return w > maxW ? Math.floor((size * maxW) / w) : size;
}

function wrap(c, text, maxW, size) {
  const words = String(text).split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && textW(c, next, size, 'display') > maxW) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}

function wrapText(c, text, maxW, size) {
  const words = String(text).split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && textW(c, next, size) > maxW) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 3);
}
