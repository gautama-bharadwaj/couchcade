// Canvas effects for TV renderers (and phone canvases): flights, bursts, shakes, flashes, labels.
// Everything is a pure function of time, so a renderer calls these from draw() with now / 1000 and the
// time an event started (for example when a snapshot first showed a new card). Under
// prefers-reduced-motion, travel becomes a fade and shakes, punches and particles are skipped.
//
// Big moments use SEMANTIC tones (ash for danger, gold metal for wins), never a player's colour.
import { canvasFont, rgba, shade, INK, CREAM } from './palette.js';

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, q) => a + (b - a) * q;
/** 0..1 progress of t through [a, b] */
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const ease = {
  out: (q) => 1 - Math.pow(1 - q, 3), // arrivals
  outExpo: (q) => (q >= 1 ? 1 : 1 - Math.pow(2, -10 * q)), // confident settles
  in: (q) => q * q * q, // drops, anticipation
  inOut: (q) => (q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2),
  back: (q) => {
    const c = 1.7;
    return 1 + (c + 1) * Math.pow(q - 1, 3) + c * Math.pow(q - 1, 2);
  }, // pops
};
/** Squash amount for a landing that started at t0 (0 before, peaks, then settles). Pass to drawPawn's squash. */
export const squashAt = (t, t0, dur = 0.35) => {
  const q = seg(t, t0, t0 + dur);
  return q <= 0 || q >= 1 ? 0 : Math.sin(q * Math.PI) * (1 - q) * 1.6;
};
/** 0 → 1 → 0 pulse for something that happened at t0. */
export const pulse = (t, t0, d = 0.6) => {
  const q = seg(t, t0, t0 + d);
  return q <= 0 || q >= 1 ? 0 : q < 0.15 ? q / 0.15 : 1 - (q - 0.15) / 0.85;
};
/** A number counting from a to b between t0 and t1. */
export const countAt = (t, a, b, t0, t1) => Math.round(a + (b - a) * ease.out(seg(t, t0, t1)));
/** Seeded random, stable per seed (so particles don't flicker between frames). */
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}
export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const RM = reducedMotion;
const rr = (c, x, y, w, h, r) => {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
};

/** canvas arcAt: position along an arc from a to b ({x, y}) at q. lift = arc height. Returns {x, y, e}. */
export function arcAt(a, b, q, lift = 140) {
  const e = ease.inOut(clamp(q));
  return { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e) - Math.sin(Math.PI * e) * lift, e };
}
/** canvas fly: draw(c, x, y, rot, scale, alpha) travelling a → b over [t0, t0 + dur]. Returns progress or -1. */
export function fly(c, t, t0, dur, a, b, draw, { lift = 140, spin = 0, s0 = 1, s1 = 1, hold = false, trail = null } = {}) {
  if (t < t0) return -1;
  const q = clamp((t - t0) / dur);
  if (q >= 1 && !hold) return 1;
  if (RM()) { draw(c, b.x, b.y, 0, s1, q); return q; }
  if (trail && q < 1) for (let i = 1; i <= 4; i++) { if (q - i * 0.045 < 0) break; const p = arcAt(a, b, q - i * 0.045, lift); c.save(); c.globalAlpha = 0.18 * (1 - i / 5); c.fillStyle = trail; c.beginPath(); c.arc(p.x, p.y, 16 - i * 2, 0, TAU); c.fill(); c.restore(); }
  const p = arcAt(a, b, q, lift);
  draw(c, p.x, p.y, spin * (1 - p.e), lerp(s0, s1, p.e) * (1 + Math.sin(Math.PI * p.e) * 0.12), 1);
  return q;
}
/** Screen-shake offset [dx, dy] for a hit at t0. Zero under reduced motion. */
export function shake(t, t0, dur = 0.5, mag = 14) {
  if (RM() || t < t0 || t > t0 + dur) return [0, 0];
  const k = (1 - (t - t0) / dur) * mag;
  return [Math.sin(t * 93.1) * k, Math.cos(t * 71.7) * k];
}
/** canvas punch: a quick zoom-in scale for a hit at t0 (1 = none). */
export function punch(t, t0, amt = 0.035, dur = 0.35) {
  if (RM() || t < t0 || t > t0 + dur) return 1;
  const q = (t - t0) / dur; return 1 + amt * Math.sin(q * Math.PI) * (1 - q * 0.5);
}
/** canvas vignette in a colour at alpha a. use SEMANTIC tones (ash for danger, gold for wins), never a player hue. */
export function vignette(c, W, H, col, a, inner = 0.35) {
  if (a <= 0) return;
  const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * inner, W / 2, H / 2, Math.hypot(W, H) * 0.56);
  g.addColorStop(0, rgba(col, 0)); g.addColorStop(1, rgba(col, a));
  c.fillStyle = g; c.fillRect(0, 0, W, H);
}
export function flash(c, W, H, a, col = '#ffffff') { if (a <= 0) return; c.save(); c.globalAlpha = clamp(a) * 0.6; c.fillStyle = col; c.fillRect(0, 0, W, H); c.restore(); } // capped at 60 % (photosensitivity)
export const flashAt = (t, t0, dur = 0.4) => (t < t0 || t > t0 + dur ? 0 : 1 - (t - t0) / dur);
/** canvas burst: deterministic particles from t. shape 'dot' | 'rect' | 'spark' | 'drop' | fn(c, size, colour). */
export function burst(c, t, t0, x, y, { n = 30, seed = 3, colors = ['#fff'], speed = [160, 520], life = [0.5, 1.1], size = [4, 10], grav = 600, up = 0, shape = 'dot', spread = TAU, dir = -Math.PI / 2 } = {}) {
  const dt = t - t0; if (dt < 0 || RM()) return;
  const R = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = dir + (R() - 0.5) * spread, sp = lerp(speed[0], speed[1], R()), lf = lerp(life[0], life[1], R()), sz = lerp(size[0], size[1], R()), col = colors[Math.floor(R() * colors.length)], rot0 = R() * TAU;
    if (dt > lf) continue;
    const q = dt / lf;
    const px = x + Math.cos(a) * sp * dt, py = y + Math.sin(a) * sp * dt - up * dt + 0.5 * grav * dt * dt;
    c.save(); c.globalAlpha = 1 - q * q; c.translate(px, py); c.rotate(rot0 + dt * 6); c.fillStyle = col;
    if (shape === 'rect') c.fillRect(-sz / 2, -sz / 4, sz, sz / 2);
    else if (shape === 'spark') { c.strokeStyle = col; c.lineWidth = sz / 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(-Math.cos(a) * sz * 2, -Math.sin(a) * sz * 2); c.stroke(); }
    else if (shape === 'drop') { c.beginPath(); c.ellipse(0, 0, sz / 3, sz / 1.6, 0, 0, TAU); c.fill(); }
    else if (typeof shape === 'function') shape(c, sz, col);
    else { c.beginPath(); c.arc(0, 0, sz / 2, 0, TAU); c.fill(); }
    c.restore();
  }
}
/** Expanding shock ring. */
export function shock(c, t, t0, x, y, { r0 = 20, r1 = 320, dur = 0.6, col = '#fff6ea', lw = 12 } = {}) {
  const q = (t - t0) / dur; if (q < 0 || q > 1) return;
  c.save(); c.globalAlpha = (1 - q) * 0.9; c.strokeStyle = col; c.lineWidth = lw * (1 - q) + 1;
  c.beginPath(); c.arc(x, y, lerp(r0, r1, ease.out(q)), 0, TAU); c.stroke(); c.restore();
}
/** Canvas text with an optional outline. font 'display' | 'text'. maxW shrinks it to fit. */
export function label(c, txt, x, y, { size = 24, font = 'text', weight = 700, color = '#fff6ea', stroke = null, lw = 6, align = 'center', base = 'middle', maxW = null, alpha = 1 } = {}) {
  c.save(); c.globalAlpha *= alpha;
  c.font = font === 'display' ? canvasFont('display', size) : canvasFont('text', size, weight);
  c.textAlign = align; c.textBaseline = base;
  let s = 1; if (maxW) { const w = c.measureText(txt).width; if (w > maxW) s = maxW / w; }
  c.translate(x, y); if (s !== 1) c.scale(s, s);
  if (stroke) { c.lineJoin = 'round'; c.strokeStyle = stroke; c.lineWidth = lw; c.strokeText(txt, 0, 0); }
  c.fillStyle = color; c.fillText(txt, 0, 0); c.restore();
}
export function textW(c, txt, size, font = 'text', weight = 700) { c.save(); c.font = font === 'display' ? canvasFont('display', size) : canvasFont('text', size, weight); const w = c.measureText(txt).width; c.restore(); return w; }
/** A rounded slab with a lip and a cast shadow (pieces are physical). */
export function slab(c, x, y, w, h, r, fill, { lip = 6, cast = true, stroke = null, lw = 3, lipCol = 'rgba(0,0,0,.3)' } = {}) {
  c.save(); if (cast) { c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 26; c.shadowOffsetY = 14; }
  rr(c, x, y + lip, w, h, r); c.fillStyle = lipCol; c.fill(); c.restore();
  c.save(); rr(c, x, y, w, h, r); c.fillStyle = fill; c.fill(); if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); } c.restore();
}
/** Countdown ring (q = remaining 0..1) around (x, y). */
export function ringArc(c, x, y, r, q, col, { lw = 8, track = 'rgba(0,0,0,.25)' } = {}) {
  c.save(); c.lineCap = 'round'; c.lineWidth = lw; c.strokeStyle = track; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
  c.strokeStyle = col; c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(q)); c.stroke(); c.restore();
}
/** Spotlight: darken everything except a soft circle at (x, y). Canvas: spotlight(c, W, H, x, y, r, a).
 */
export function spotlight(c, W, H, x, y, r, a = 0.45) {
  if (a <= 0) return;
  const g = c.createRadialGradient(x, y, r * 0.35, x, y, r * 1.6);
  g.addColorStop(0, 'rgba(10,6,4,0)'); g.addColorStop(1, `rgba(10,6,4,${a})`);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
}

/**
 * The turn wave: the player's colour sweeps across the TV, their pawn hops in and the title lands.
 * Draw it on top of the board for ~1.6 s after a turn starts (t0 = when the snapshot showed the new turn).
 * opts: title (default "<name>'s turn"), sub, dur, drawPawn (pass kit/pawn.js drawPawn to show the pawn).
 * Returns false once it has finished, so the caller can stop calling it.
 */
export function turnWave(c, W, H, t, t0, p, { title = `${p.name}\u2019s turn`, sub = '', dur = 1.6, drawPawn = null } = {}) {
  const q = (t - t0) / dur;
  if (q < 0 || q >= 1) return false;
  const inQ = seg(q, 0, 0.28);
  const outQ = seg(q, 0.78, 1);
  c.save();
  if (RM()) c.globalAlpha = Math.min(inQ * 2, 1 - outQ);
  const x0 = RM() ? 0 : -W * 0.2 + (W * 1.2) * ease.out(inQ);
  const x1 = RM() ? W : W * 1.2 * ease.in(outQ) - W * 0.2;
  const left = RM() ? 0 : Math.min(x1, x0);
  const right = RM() ? W : x0;
  c.fillStyle = p.color;
  c.beginPath();
  c.moveTo(left, 0);
  c.lineTo(right + 120, 0);
  c.lineTo(right, H);
  c.lineTo(left - 120, H);
  c.closePath();
  c.fill();
  const show = Math.min(seg(q, 0.12, 0.3), 1 - outQ);
  if (show > 0) {
    c.globalAlpha *= show;
    const cx = W * 0.5;
    if (drawPawn) drawPawn(c, cx - 300, H * 0.62, 190, p, { pose: 'cheer', t, shadow: false });
    label(c, title, cx - 160, H * 0.5, { size: 84, font: 'display', color: INK, align: 'left', maxW: W * 0.55 });
    if (sub) label(c, sub, cx - 160, H * 0.5 + 70, { size: 34, color: INK, align: 'left', maxW: W * 0.55 });
  }
  c.restore();
  return true;
}

/** A "+2" / "−1" that rises and fades from (x, y), started at t0. Gains are cream, losses ash; both ink-outlined. */
export function floatText(c, t, t0, x, y, text, { loss = false, size = 44, dur = 1.2 } = {}) {
  const q = (t - t0) / dur;
  if (q < 0 || q >= 1) return;
  const rise = RM() ? 0 : ease.out(q) * 70;
  label(c, text, x, y - rise, { size, font: 'display', color: loss ? '#b9a9b4' : CREAM, stroke: INK, lw: 8, alpha: 1 - seg(q, 0.6, 1) });
}

/** Confetti from the top of the screen in the seat colours of the players given (or cream and gold). */
export function confetti(c, W, t, t0, colors = [CREAM, '#ffe7a0'], { n = 140, seed = 7, dur = 3.5 } = {}) {
  const dt = t - t0;
  if (dt < 0 || dt > dur || RM()) return;
  const R = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = R() * W;
    const delay = R() * 0.8;
    const fall = 220 + R() * 260;
    const sz = 8 + R() * 10;
    const col = colors[Math.floor(R() * colors.length)];
    const rot = R() * TAU;
    const tt = dt - delay;
    if (tt < 0) continue;
    const y = -20 + fall * tt;
    c.save();
    c.globalAlpha = 1 - seg(dt, dur - 0.8, dur);
    c.translate(x + Math.sin(tt * 3 + rot) * 30, y);
    c.rotate(rot + tt * 5);
    c.scale(1, Math.cos(tt * 7 + rot));
    c.fillStyle = col;
    c.fillRect(-sz / 2, -sz / 4, sz, sz / 2);
    c.restore();
  }
}

export { shade, rgba };
