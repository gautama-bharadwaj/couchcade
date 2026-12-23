// Shared TV pieces for the arcade games (Bumper Arena, Sumo Spin, Hot Potato Pileup, Stickup, Pillow Fort).
//
//   piece(c, x, y, p, o)       a pawn standing on a ring in its seat colour, with a name flag above
//   tag(c, x, y, p, o)         the name flag: seat-colour pill, mark + name, ink text
//   pow(c, x, y, word, age)    a comic burst with a word (BONK!, WHAM!), cream with an ink edge
//   countdown(c, word, age)    3-2-1-GO in big display type
//   chip(c, x, y, w, h, p, o)  a roster chip: badge, mark + name, round pips or a number
//   roster(c, list, o)         chips in a column (left / right) or a row
//   hud(c, x, y, title, sub)   a big display title with a line under it
//   board(c, o)                the round summary board (who won the round, everyone's tally)
//
// Players come from the snapshot with their seat (look.js seated()), so marks and colours match the lobby.
import { INK, CREAM, canvasFont } from '../../kit/palette.js';
import { drawPawn, drawBadge, drawMark } from '../../kit/pawn.js';
import { ease, clamp, lerp, seg, rgba, shade } from '../../kit/fx.js';
import { seated, plain } from './look.js';

export { seated, plain, rgba, shade, clamp, lerp, seg, ease, INK, CREAM, drawPawn, drawBadge, drawMark };

export const TAU = Math.PI * 2;
export const GOLD = '#ffe7a0';
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

/** Text in the kit fonts. font: 'display' (Bagel) or 'text' (Atkinson). */
export function say(c, txt, x, y, { size = 24, font = 'text', weight = 700, color = CREAM, stroke = null, lw = 6, align = 'center', base = 'middle', maxW = null, alpha = 1 } = {}) {
  c.save();
  c.globalAlpha *= alpha;
  c.font = canvasFont(font, size, weight);
  c.textAlign = align;
  c.textBaseline = base;
  c.lineJoin = 'round';
  if (maxW) { const w = c.measureText(txt).width; if (w > maxW) { c.translate(x, y); c.scale(maxW / w, 1); c.translate(-x, -y); } }
  if (stroke) { c.lineWidth = lw; c.strokeStyle = stroke; c.strokeText(txt, x, y); }
  c.fillStyle = color;
  c.fillText(txt, x, y);
  c.restore();
}

export function star(c, x, y, r, fill) {
  c.save(); c.translate(x, y); c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
  c.closePath(); c.fillStyle = fill; c.fill(); c.lineWidth = 2; c.strokeStyle = INK; c.stroke(); c.restore();
}

/** Name flag. y is the flag's bottom tip (above the head), or its top when below. */
export function tag(c, x, y, p, { below = false, alpha = 1, text = null, size = 20 } = {}) {
  if (alpha <= 0.02) return;
  c.save();
  c.globalAlpha *= clamp(alpha);
  c.font = canvasFont('text', size, 700);
  const label = text ?? plain(p.name);
  const w = c.measureText(label).width + size * 2, h = size + 12;
  const bx = x - w / 2, by = below ? y : y - h - 7;
  c.fillStyle = 'rgba(0,0,0,.35)'; rr(c, bx, by + 3, w, h, h / 2); c.fill();
  c.fillStyle = p.color; rr(c, bx, by, w, h, h / 2); c.fill();
  c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
  if (!below) { c.fillStyle = p.color; c.beginPath(); c.moveTo(x - 7, by + h - 1); c.lineTo(x + 7, by + h - 1); c.lineTo(x, by + h + 7); c.closePath(); c.fill(); }
  drawMark(c, p.mark, bx + size * 0.8, by + h / 2, size * 0.36, INK, null);
  c.fillStyle = INK; c.textBaseline = 'middle'; c.textAlign = 'left';
  c.fillText(label, bx + size * 1.45, by + h / 2 + 1);
  c.restore();
}

/**
 * A pawn on its ground ring. o: size, t, pose, face, alpha, scale, rot, lift, squash, dim,
 * ring (false hides it), glow (colour), charge (0..1 cream arc), dizzy, trail [[x, y]...], flag (false hides),
 * flagText, hot (white/ink hazard ring for the holder of a bomb), shield (dashed spawn ring).
 */
export function piece(c, x, y, p, o = {}) {
  const size = o.size || 66, t = o.t ?? performance.now() / 1000;
  const sc = o.scale ?? 1;
  c.save();
  c.translate(x, y);
  if (o.alpha != null) c.globalAlpha *= clamp(o.alpha);
  if (o.trail && o.trail.length > 1) {
    o.trail.forEach(([tx, ty], i) => {
      const q = (i + 1) / o.trail.length;
      c.fillStyle = rgba(p.color, 0.1 + q * 0.25);
      c.beginPath(); c.ellipse(tx - x, ty - y, 28 * q * sc, (10 * q + 4) * sc, 0, 0, TAU); c.fill();
    });
  }
  c.scale(sc, sc);
  if (o.rot) c.rotate(o.rot);
  const r = size * 0.56;
  if (o.ring !== false) {
    if (o.glow) { c.fillStyle = rgba(o.glow, 0.35); c.beginPath(); c.ellipse(0, 2, r * 1.55, r * 0.62, 0, 0, TAU); c.fill(); }
    c.lineWidth = 9; c.strokeStyle = INK; c.beginPath(); c.ellipse(0, 2, r, r * 0.4, 0, 0, TAU); c.stroke();
    c.lineWidth = 5.5; c.strokeStyle = p.color; c.stroke();
    if (o.charge) {
      c.lineWidth = 7; c.strokeStyle = CREAM; c.beginPath();
      c.ellipse(0, 2, r + 10, r * 0.4 + 6, 0, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(o.charge)); c.stroke();
      if (o.charge >= 1) { c.strokeStyle = rgba(GOLD, 0.6 + 0.4 * Math.sin(t * 30)); c.lineWidth = 4; c.beginPath(); c.ellipse(0, 2, r + 18, r * 0.4 + 12, 0, 0, TAU); c.stroke(); }
    }
    if (o.hot) {
      c.lineWidth = 10; c.strokeStyle = INK; c.beginPath(); c.ellipse(0, 2, r + 16, r * 0.4 + 10, 0, 0, TAU); c.stroke();
      c.setLineDash([12, 10]); c.lineDashOffset = -t * 40; c.strokeStyle = CREAM; c.lineWidth = 6; c.stroke(); c.setLineDash([]);
    }
  }
  if (o.shield) {
    c.save(); c.setLineDash([8, 8]); c.lineDashOffset = -t * 30; c.lineWidth = 3; c.strokeStyle = rgba(CREAM, 0.85);
    c.beginPath(); c.arc(0, -size * 0.5, size * 0.78, 0, TAU); c.stroke(); c.restore();
  }
  drawPawn(c, 0, 0, size, p, { pose: o.pose || 'idle', t: t + (p.seat || 0) * 0.37, face: o.face, lift: o.lift, squash: o.squash, dim: o.dim, shadow: o.ring === false });
  if (o.dizzy) for (let i = 0; i < 3; i++) { const a = t * 6 + (i * TAU) / 3; star(c, Math.cos(a) * 26, -size * 1.18 + Math.sin(a) * 7, 8, GOLD); }
  c.restore();
  if (o.flag !== false && (o.alpha == null || o.alpha > 0.3)) {
    const top = y - (size * 1.12 + (p.host ? 14 : 0) + (p.bot ? 12 : 0) + (o.lift || 0) * size / 100) * sc;
    tag(c, x, top, p, { alpha: o.alpha ?? 1, text: o.flagText, size: o.flagSize ?? 20 });
  }
}

/** Comic burst with a word. age in seconds since it fired. */
export function pow(c, x, y, word, age, { color = CREAM, size = 48, rot = -0.12, life = 0.7, ink = INK } = {}) {
  if (age < 0 || age > life) return;
  const q = age / life;
  const s = age < 0.12 ? ease.back(age / 0.12) : 1;
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s); c.globalAlpha *= q > 0.75 ? 1 - (q - 0.75) / 0.25 : 1;
  c.font = canvasFont('display', size);
  const w = c.measureText(word).width;
  const R = Math.max(w * 0.62, size * 0.9);
  c.beginPath();
  for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU, r = i % 2 ? R * 0.78 : R * (1.02 + (i % 4 === 0 ? 0.1 : 0)); c.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.62); }
  c.closePath(); c.fillStyle = color; c.fill(); c.lineWidth = 5; c.strokeStyle = ink; c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.fillStyle = ink; c.fillText(word, 0, 4);
  c.restore();
}

/** One beat of the 3-2-1-GO countdown; age = seconds since this word appeared. */
export function countdown(c, word, age, { x = 800, y = 450, size = 220 } = {}) {
  const s = age < 0.18 ? lerp(2.2, 1, ease.out(age / 0.18)) : 1;
  const go = !/^\d+$/.test(word);
  const a = go ? 1 - seg(age, 0.5, 0.9) : 1;
  if (a <= 0) return;
  c.save(); c.translate(x, y); c.scale(s, s); c.globalAlpha *= a;
  c.font = canvasFont('display', go ? size * 1.1 : size); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.lineWidth = size * 0.12; c.strokeStyle = INK; c.strokeText(word, 0, 10);
  c.fillStyle = go ? CREAM : GOLD; c.fillText(word, 0, 10);
  c.restore();
}

/** Round pips: cream filled with an ink ring, empty = hollow. */
export function pips(c, x, y, n, of, { r = 7, gap = 19, light = false } = {}) {
  for (let i = 0; i < of; i++) {
    c.beginPath(); c.arc(x + i * gap, y, r, 0, TAU);
    if (i < n) { c.fillStyle = CREAM; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke(); }
    else { c.lineWidth = 2.5; c.strokeStyle = light ? rgba(INK, 0.45) : rgba(CREAM, 0.45); c.stroke(); }
  }
}

/**
 * Roster chip (dark slab): badge, mark + name, then pips (o.pips + o.of) or a number (o.num) and o.sub.
 * o.out dims it and shows o.place over the badge; o.active draws a cream ring; o.note = small tag above ("has it!").
 * o.align 'right' mirrors it (badge on the right).
 */
export function chip(c, x, y, w, h, p, o = {}) {
  const right = o.align === 'right';
  c.save();
  if (o.out) c.globalAlpha *= 0.5;
  c.fillStyle = 'rgba(0,0,0,.28)'; rr(c, x, y + 4, w, h, h / 2); c.fill();
  c.fillStyle = o.fill ?? 'rgba(18,14,30,.86)'; rr(c, x, y, w, h, h / 2); c.fill();
  if (o.active) { c.lineWidth = 4; c.strokeStyle = CREAM; c.stroke(); }
  const bs = h - 10, bx = right ? x + w - h / 2 : x + h / 2;
  drawBadge(c, bx, y + h / 2, bs, p, { dim: o.out ? 0.4 : 0 });
  const tx = right ? x + w - h - 4 : x + h + 4;
  const ty = o.pips != null || o.sub ? y + h * 0.36 : y + h / 2;
  c.font = canvasFont('text', Math.round(h * 0.36), 700);
  c.textBaseline = 'middle'; c.textAlign = right ? 'right' : 'left';
  const name = plain(p.name);
  const mw = h * 0.36;
  const nw = c.measureText(name).width;
  const maxNameW = w - h - 20 - (o.num != null ? h * 0.8 : 0) - mw;
  const mx = right ? tx - Math.min(nw, maxNameW) - mw * 0.7 : tx + mw * 0.45;
  drawMark(c, p.mark, right ? tx - mw * 0.45 : mx, ty, mw * 0.42, CREAM, null);
  c.fillStyle = CREAM;
  const nameX = right ? tx - mw : tx + mw;
  c.save();
  if (nw > maxNameW) { c.translate(nameX, ty); c.scale(maxNameW / nw, 1); c.fillText(name, 0, ty - ty); } else c.fillText(name, nameX, ty);
  c.restore();
  if (o.pips != null) {
    const of = o.of ?? 3, g = Math.min(19, (w - h - 24) / of);
    pips(c, right ? tx - (of - 1) * g - 6 : tx + 6, y + h * 0.7, o.pips, of, { r: Math.min(7, g * 0.36), gap: g });
  } else if (o.sub) {
    c.font = canvasFont('text', Math.round(h * 0.26), 700); c.fillStyle = rgba(CREAM, 0.75);
    c.fillText(o.sub, tx, y + h * 0.7);
  }
  if (o.num != null) {
    const nx = right ? x + h * 0.55 : x + w - h * 0.55;
    c.beginPath(); c.arc(nx, y + h / 2, h * 0.36, 0, TAU); c.fillStyle = CREAM; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
    c.font = canvasFont('display', Math.round(h * 0.38)); c.fillStyle = INK; c.textAlign = 'center';
    c.fillText(String(o.num), nx, y + h / 2 + 2);
  }
  c.restore();
  if (o.out && o.place) say(c, o.place, bx, y + h / 2, { size: Math.round(h * 0.34), font: 'display', color: CREAM, stroke: INK, lw: 5 });
  if (o.note) {
    c.save(); c.font = canvasFont('text', 16, 700);
    const nw2 = c.measureText(o.note).width + 18;
    const nx = right ? x + w - h / 2 : x + h / 2;
    c.fillStyle = CREAM; rr(c, nx - nw2 / 2, y - 14, nw2, 24, 12); c.fill(); c.lineWidth = 2; c.strokeStyle = INK; c.stroke();
    c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(o.note, nx, y - 2);
    c.restore();
  }
}

/** Chips for a list. layout 'left' / 'right' column (x is the column's left edge) or 'row' (x0..x1 at y). */
export function roster(c, list, { layout = 'left', x = 70, y = 120, w = 250, h = 54, gap = 10, x0 = 70, x1 = 1530, each = () => ({}) } = {}) {
  if (layout === 'row') {
    const n = list.length;
    const cw = Math.min(w, (x1 - x0 - gap * (n - 1)) / Math.max(1, n));
    list.forEach((p, i) => chip(c, x0 + i * (cw + gap), y, cw, h, p, each(p, i)));
    return;
  }
  list.forEach((p, i) => chip(c, x, y + i * (h + gap), w, h, p, { align: layout === 'right' ? 'right' : 'left', ...each(p, i) }));
}

/** A big title with a sub line (top corners of the TV). */
export function hud(c, x, y, title, sub = '', { align = 'left', size = 52, color = CREAM } = {}) {
  say(c, title, x, y, { size, font: 'display', color, stroke: INK, lw: 8, align, base: 'alphabetic' });
  if (sub) say(c, sub, x, y + 34, { size: 22, color: rgba(CREAM, 0.85), align, base: 'alphabetic' });
}

/** A centred slab banner (LAST TWO, SUDDEN DEATH, SIEGE!). */
export function banner(c, title, sub = '', { x = 800, y = 200, age = 1, size = 64, dark = true } = {}) {
  const s = age < 0.2 ? ease.back(clamp(age / 0.2)) : 1;
  c.save(); c.translate(x, y); c.scale(s, s);
  c.font = canvasFont('display', size);
  const w = Math.max(c.measureText(title).width, sub ? textW(c, sub, 24) : 0) + 80;
  const h = size + (sub ? 56 : 30);
  c.fillStyle = 'rgba(0,0,0,.35)'; rr(c, -w / 2, -h / 2 + 6, w, h, 18); c.fill();
  c.fillStyle = dark ? '#1b1424' : CREAM; rr(c, -w / 2, -h / 2, w, h, 18); c.fill();
  c.lineWidth = 4; c.strokeStyle = dark ? CREAM : INK; c.stroke();
  say(c, title, 0, sub ? -14 : 4, { size, font: 'display', color: dark ? CREAM : INK });
  if (sub) say(c, sub, 0, size / 2 + 8, { size: 24, color: dark ? GOLD : INK });
  c.restore();
}

function textW(c, txt, size) { c.save(); c.font = canvasFont('text', size, 700); const w = c.measureText(txt).width; c.restore(); return w; }

/**
 * Round summary board, hung over the world. rows: [{ p, n, sub, plus }] in standing order; first gets the ring.
 * o: kicker ('First to 3'), title ('Mira takes round 3'), sub (right side line), of (max for the bars),
 *    skin: { fill, edge, ink } (default slate with a brass edge).
 */
export function board(c, { kicker = '', title = '', sub = '', rows = [], of = 3, age = 1, skin = {} } = {}) {
  const fill = skin.fill ?? '#26303a', edge = skin.edge ?? '#8a6a3a', ink = skin.ink ?? CREAM;
  const W = 880, cols = rows.length > 5 ? 2 : 1, per = Math.ceil(rows.length / cols);
  const rowH = 62, H = 140 + per * rowH;
  const x = 800 - W / 2, y = Math.max(70, 450 - H / 2);
  const k = age < 0.3 ? ease.back(clamp(age / 0.3)) : 1;
  c.save();
  c.translate(800, y + H / 2); c.scale(k, k); c.translate(-800, -(y + H / 2));
  c.fillStyle = 'rgba(0,0,0,.4)'; rr(c, x, y + 10, W, H, 26); c.fill();
  c.fillStyle = edge; rr(c, x - 10, y - 10, W + 20, H + 20, 32); c.fill();
  c.fillStyle = fill; rr(c, x, y, W, H, 24); c.fill();
  // kicker chip + title
  let tx = x + 34;
  if (kicker) {
    c.font = canvasFont('text', 18, 700);
    const kw = c.measureText(kicker).width + 24;
    c.fillStyle = edge; rr(c, tx, y + 34, kw, 32, 10); c.fill();
    say(c, kicker, tx + kw / 2, y + 51, { size: 18, color: CREAM });
    tx += kw + 16;
  }
  say(c, title, tx, y + 52, { size: 40, font: 'display', color: ink, align: 'left', maxW: W - (tx - x) - 40 - (sub ? 260 : 0) });
  if (sub) say(c, sub, x + W - 34, y + 52, { size: 18, color: rgba(ink, 0.8), align: 'right', maxW: 250 });
  const cw = (W - 68 - (cols - 1) * 24) / cols;
  rows.forEach((r, i) => {
    const col = Math.floor(i / per), row = i % per;
    const rx = x + 34 + col * (cw + 24), ry = y + 96 + row * rowH;
    c.fillStyle = rgba(ink === CREAM ? '#000000' : INK, 0.12); rr(c, rx, ry, cw, rowH - 10, 14); c.fill();
    if (i === 0) { c.lineWidth = 3.5; c.strokeStyle = r.p.color; c.stroke(); }
    say(c, String(i + 1), rx + 18, ry + 26, { size: 22, color: ink });
    drawBadge(c, rx + 58, ry + 26, 40, r.p);
    drawMark(c, r.p.mark, rx + 90, ry + 16, 7, ink, null);
    say(c, plain(r.p.name), rx + 102, ry + 16, { size: 20, color: ink, align: 'left', maxW: cw - 200 });
    if (r.sub) say(c, r.sub, rx + 84, ry + 40, { size: 15, color: rgba(ink, 0.75), align: 'left', maxW: cw - 180 });
    else {
      const bw = cw - 180;
      c.fillStyle = rgba(ink === CREAM ? '#ffffff' : INK, 0.14); rr(c, rx + 84, ry + 34, bw, 8, 4); c.fill();
      c.fillStyle = r.p.color; rr(c, rx + 84, ry + 34, bw * clamp(r.n / Math.max(1, of)), 8, 4); c.fill();
    }
    if (r.plus) {
      c.fillStyle = CREAM; rr(c, rx + cw - 104, ry + 12, 46, 28, 14); c.fill(); c.lineWidth = 2; c.strokeStyle = INK; c.stroke();
      say(c, r.plus, rx + cw - 81, ry + 27, { size: 18, color: INK });
    }
    say(c, String(r.n), rx + cw - 26, ry + 27, { size: 30, font: 'display', color: ink });
  });
  c.restore();
}

/** A ring of chase lights / bulbs along a circle. */
export function bulbs(c, cx, cy, r, n, t, { size = 5, on = GOLD, off = '#5a4a30', speed = 6 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const lit = Math.floor(t * speed + i) % 3 === 0;
    c.beginPath(); c.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, size, 0, TAU);
    c.fillStyle = lit ? on : off; c.fill();
  }
}
