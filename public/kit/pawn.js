// The player pawn: one chunky code-drawn piece per player, the same in every game, on the TV and phones.
//
//   drawPawn(ctx, x, y, size, player, opts)    x, y = centre of the base (where it stands); size = height in px
//   drawBadge(ctx, x, y, size, player, opts)   round head-and-shoulders badge with the seat mark (chips, docks)
//   drawMark(ctx, mark, x, y, r, fill, stroke) a seat's colour-blind mark (circle, triangle, square, star, ...)
//
// player is a player from the server ({ name, color, seat?, host?, bot? }); the mark comes from its seat.
// Poses (opts.pose): idle, hop, cheer, wave, sad, thinking, away. Each is a loop driven by opts.t (seconds),
// so the same call animates when you pass now / 1000. opts.face overrides the expression:
// smile, grin, sad, oh, think, sleep, focus. Host = crown, bot = antenna.
import { INK, CREAM, seatOf, shade, rgba, canvasFont } from './palette.js';

const TAU = Math.PI * 2;
const colOf = (p) => (typeof p === 'string' ? p : p.color);
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function drawMark(c, mark, x, y, r, fill, stroke, lw = r * 0.22) {
  c.save(); c.translate(x, y); c.beginPath();
  const star = (n, ri, ro, rot = -Math.PI / 2) => { for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, rad = i % 2 ? ri : ro; i ? c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad) : c.moveTo(Math.cos(a) * rad, Math.sin(a) * rad); } c.closePath(); };
  switch (mark) {
    case 'circle': c.arc(0, 0, r * 0.85, 0, TAU); break;
    case 'triangle': c.moveTo(0, -r); c.lineTo(r * 0.95, r * 0.72); c.lineTo(-r * 0.95, r * 0.72); c.closePath(); break;
    case 'square': c.roundRect(-r * 0.78, -r * 0.78, r * 1.56, r * 1.56, r * 0.18); break;
    case 'star': star(5, r * 0.45, r * 1.02); break;
    case 'diamond': c.moveTo(0, -r); c.lineTo(r * 0.78, 0); c.lineTo(0, r); c.lineTo(-r * 0.78, 0); c.closePath(); break;
    case 'heart': c.moveTo(0, r * 0.85); c.bezierCurveTo(-r * 1.25, -r * 0.05, -r * 0.6, -r * 1.05, 0, -r * 0.4); c.bezierCurveTo(r * 0.6, -r * 1.05, r * 1.25, -r * 0.05, 0, r * 0.85); c.closePath(); break;
    case 'plus': { const a = r * 0.34, b = r * 0.95; c.moveTo(-a, -b); c.lineTo(a, -b); c.lineTo(a, -a); c.lineTo(b, -a); c.lineTo(b, a); c.lineTo(a, a); c.lineTo(a, b); c.lineTo(-a, b); c.lineTo(-a, a); c.lineTo(-b, a); c.lineTo(-b, -a); c.lineTo(-a, -a); c.closePath(); break; }
    case 'hexagon': for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; k ? c.lineTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92) : c.moveTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92); } c.closePath(); break;
    case 'moon': c.arc(0, 0, r * 0.92, Math.PI * 0.3, Math.PI * 1.7); c.arc(r * 0.42, -r * 0.05, r * 0.66, Math.PI * 1.55, Math.PI * 0.45, true); c.closePath(); break;
    case 'bolt': c.moveTo(r * 0.25, -r); c.lineTo(-r * 0.62, r * 0.12); c.lineTo(-r * 0.02, r * 0.12); c.lineTo(-r * 0.25, r); c.lineTo(r * 0.62, -r * 0.14); c.lineTo(r * 0.02, -r * 0.14); c.closePath(); break;
  }
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.lineJoin = 'round'; c.lineWidth = lw; c.strokeStyle = stroke; c.stroke(); }
  c.restore();
}

/** Pose → animated offsets. Pure function of t so stills are reproducible. */
function poseState(pose, t, rm) {
  const s = { lift: 0, sq: 0, tilt: 0, armL: null, armR: null, face: 'smile', look: [0, 0], blink: 1, bubble: 0, zz: 0, droop: 0 };
  const blinkCycle = (t + 0.37) % 3.3; if (blinkCycle < 0.12) s.blink = 0.12;
  const breathe = Math.sin(t * 2.4) * 0.012;
  s.sq = rm ? 0 : -breathe;
  if (pose === 'hop' || pose === 'cheer') {
    const P = pose === 'cheer' ? 0.62 : 1.1; const q = (t % P) / P;
    // anticipation (crouch) → air → land squash
    if (q < 0.15) s.sq = 0.5 * Math.sin((q / 0.15) * Math.PI) * 0.35;
    else if (q < 0.72) { const a = (q - 0.15) / 0.57; s.lift = Math.sin(a * Math.PI) * (pose === 'cheer' ? 22 : 30); s.sq = -0.12 * Math.sin(a * Math.PI); }
    else { const a = (q - 0.72) / 0.28; s.sq = Math.sin(a * Math.PI) * (1 - a) * 0.5; }
    if (rm) { s.lift = 0; s.sq = 0; }
    s.face = pose === 'cheer' ? 'grin' : 'smile';
    if (pose === 'cheer') { const w = rm ? 0 : Math.sin(t * 14) * 0.28; s.armL = -0.8 + w; s.armR = -0.8 - w; }
  } else if (pose === 'wave') {
    s.armR = -1.15 + Math.sin(t * 11) * (rm ? 0.12 : 0.42); s.armL = 1.1; s.face = 'grin'; s.tilt = rm ? 0 : Math.sin(t * 5.5) * 0.04;
  } else if (pose === 'sad') {
    s.face = 'sad'; s.droop = 1; s.sq = 0.06; s.tilt = -0.06; s.look = [0, 1.5]; s.armL = 1.35; s.armR = 1.35;
  } else if (pose === 'thinking') {
    s.face = 'think'; s.look = [2.5, -2.5]; s.tilt = 0.05; s.bubble = 1; s.armR = -2.35; // hand to chin, roughly
  } else if (pose === 'away') {
    s.face = 'sleep'; s.zz = 1; s.tilt = 0.08; s.sq = 0.04; s.blink = 1;
  }
  return s;
}

/**
 * Draw a pawn standing at (x, y).
 * opts: pose, t, face, host, bot (default from player), shadow (true), mark (true), dim (0..1),
 *       squash (extra, e.g. from squashAt), lift (extra px), ring (true = draw an active-turn ring under it),
 *       plate (cream base plate with a seat-colour ring; use on every board),
 *       sash (a function (ctx) that draws a team sash in the pawn's own 100-unit space)
 */
export function drawPawn(c, x, y, size, p, o = {}) {
  const col = colOf(p);
  const dark = shade(col, -0.5);
  const t = o.t ?? performance.now() / 1000;
  const rm = o.reducedMotion ?? reducedMotion();
  const st = poseState(o.pose || 'idle', t, rm);
  const host = o.host ?? p.host, bot = o.bot ?? p.bot;
  const mark = p.mark ?? seatOf(p).mark;
  const face = o.face || st.face;
  const k = size / 100;
  const sq = st.sq + (o.squash || 0);
  const lift = st.lift + (o.lift || 0);
  c.save();
  c.translate(x, y);
  if (o.ring) {
    c.save(); c.scale(k, k);
    c.strokeStyle = col; c.lineWidth = 5; c.globalAlpha = 0.9; c.beginPath(); c.ellipse(0, 2, 48, 13, 0, 0, TAU); c.stroke();
    c.globalAlpha = 0.35; c.lineWidth = 10; c.beginPath(); c.ellipse(0, 2, 56, 16, 0, 0, TAU); c.stroke(); c.restore();
  }
  if (o.plate) { // cream base plate + seat ring, so a pawn reads on any board (warm floors, felt, sea)
    c.save(); c.scale(k, k);
    c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(0, 7, 46, 14, 0, 0, TAU); c.fill();
    c.fillStyle = '#fff6ea'; c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.ellipse(0, 2, 44, 13, 0, 0, TAU); c.fill(); c.stroke();
    c.strokeStyle = col; c.lineWidth = 5; c.beginPath(); c.ellipse(0, 2, 34, 9, 0, 0, TAU); c.stroke(); c.restore();
  }
  if (o.shadow !== false) {
    const sh = 1 - Math.min(0.5, lift / 80);
    c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(0, 2 * k, 34 * k * sh, 8 * k * sh, 0, 0, TAU); c.fill();
  }
  c.translate(0, -lift * k);
  c.scale(k * (1 + sq * 0.28), k * (1 - sq * 0.28));
  c.rotate(st.tilt);
  if (o.dim) c.globalAlpha = 1 - o.dim * 0.55;
  c.lineJoin = 'round'; c.lineCap = 'round';

  // arms sit behind the body so they read as nubs, not limbs. Angle: 0 = straight out, negative = up.
  const armAt = (side, ang) => {
    if (ang == null) return;
    const sx = side * 16, sy = -38, len = 24;
    const ex = sx + side * Math.cos(ang) * len, ey = sy + Math.sin(ang) * len;
    c.strokeStyle = dark; c.lineWidth = 15; c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke();
    c.strokeStyle = col; c.lineWidth = 8.5; c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke();
  };
  armAt(-1, st.armL);
  armAt(1, st.armR);

  // body
  c.lineWidth = 5; c.strokeStyle = dark; c.fillStyle = col;
  c.beginPath(); c.moveTo(-32, 0); c.quadraticCurveTo(-35, -15, -20, -19); c.quadraticCurveTo(-13, -38, -17, -50); c.lineTo(17, -50); c.quadraticCurveTo(13, -38, 20, -19); c.quadraticCurveTo(35, -15, 32, 0); c.closePath(); c.fill(); c.stroke();
  // base band shading (lower third darker: weight + ground contact)
  c.save(); c.clip(); c.fillStyle = rgba('#000000', 0.12); c.fillRect(-40, -12, 80, 14); c.restore();
  // mark on the belly
  if (o.mark !== false && mark) drawMark(c, mark, 0, -26, 8.5, shade(col, -0.45), null);
  // team games draw a sash over this (o.sash(c) gets the pawn's 100-unit space), never a new colour
  if (typeof o.sash === 'function') o.sash(c);
  // head
  const hy = -71 + st.droop * 3;
  c.fillStyle = col; c.strokeStyle = dark; c.lineWidth = 5;
  c.beginPath(); c.arc(0, hy, 25, 0, TAU); c.fill(); c.stroke();
  rr(c, -23, -56, 46, 10, 5); c.fill(); c.stroke();
  // key light: top-left
  c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.ellipse(-10, hy - 9, 6, 9, -0.5, 0, TAU); c.fill();
  c.beginPath(); c.ellipse(-19, -12, 4, 8, -0.2, 0, TAU); c.fill();
  // face
  const [lx, ly] = o.look || st.look;
  c.fillStyle = INK; c.strokeStyle = INK;
  const blink = face === 'sleep' ? 0 : st.blink;
  for (const ex of [-9, 9]) {
    c.save(); c.translate(ex + lx, hy - 1 + ly);
    if (face === 'sleep' || blink < 0.2) { c.lineWidth = 3; c.beginPath(); c.arc(0, -1, 4, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
    else if (face === 'grin') { c.lineWidth = 3.4; c.beginPath(); c.arc(0, 2, 4.4, 1.15 * Math.PI, 1.85 * Math.PI); c.stroke(); }
    else { c.scale(1, blink); c.beginPath(); c.arc(0, 0, face === 'oh' ? 4.6 : 3.9, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(-1.2, -1.4, 1.2, 0, TAU); c.fill(); c.fillStyle = INK; }
    c.restore();
  }
  if (face === 'sad') { c.lineWidth = 2.6; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 13, hy - 11); c.lineTo(s * 5, hy - 8.5); c.stroke(); } }
  if (face === 'focus') { c.lineWidth = 2.6; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 14, hy - 10); c.lineTo(s * 5, hy - 7); c.stroke(); } }
  c.lineWidth = 3.6; c.beginPath();
  const my = hy + 7;
  if (face === 'grin') { c.moveTo(-8, my - 1); c.quadraticCurveTo(0, my + 12, 8, my - 1); c.closePath(); c.fillStyle = '#7a1d2e'; c.fill(); c.stroke(); }
  else if (face === 'sad') { c.arc(0, my + 9, 7, 1.2 * Math.PI, 1.8 * Math.PI); c.stroke(); }
  else if (face === 'oh') { c.ellipse(0, my + 2, 4, 5, 0, 0, TAU); c.fillStyle = '#7a1d2e'; c.fill(); c.stroke(); }
  else if (face === 'think') { c.moveTo(-5, my + 2); c.lineTo(5, my); c.stroke(); }
  else if (face === 'sleep') { c.arc(0, my + 2, 3.5, 0, TAU); c.stroke(); }
  else if (face === 'focus') { c.moveTo(-6, my + 2); c.lineTo(6, my + 2); c.stroke(); }
  else { c.arc(0, my - 3, 8, 0.18 * Math.PI, 0.82 * Math.PI); c.stroke(); }
  if (face === 'grin' || face === 'smile') { c.fillStyle = 'rgba(255,120,140,.45)'; c.beginPath(); c.arc(-16, my - 4, 4, 0, TAU); c.arc(16, my - 4, 4, 0, TAU); c.fill(); }
  if (face === 'sad' && !rm) { const q = (t % 1.6) / 1.6; c.fillStyle = 'rgba(140,210,255,' + (1 - q) + ')'; c.beginPath(); c.ellipse(-11, hy + 4 + q * 14, 2.4, 3.4, 0, 0, TAU); c.fill(); }
  // bot antenna (blinks) / host crown
  if (bot) {
    c.strokeStyle = dark; c.lineWidth = 4; c.beginPath(); c.moveTo(0, hy - 25); c.lineTo(0, hy - 40); c.stroke();
    const on = rm || Math.sin(t * 4) > -0.3;
    c.fillStyle = on ? '#fff6ea' : shade(col, 0.3); c.beginPath(); c.arc(0, hy - 43, 6, 0, TAU); c.fill(); c.stroke();
  }
  if (host) {
    const cy = hy - 19 - (bot ? 6 : 0);
    c.fillStyle = '#ffd34d'; c.strokeStyle = '#8a5a00'; c.lineWidth = 3.5;
    c.beginPath(); c.moveTo(-17, cy); c.lineTo(-19, cy - 20); c.lineTo(-9, cy - 10); c.lineTo(0, cy - 24); c.lineTo(9, cy - 10); c.lineTo(19, cy - 20); c.lineTo(17, cy); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#ff5d8f'; c.beginPath(); c.arc(0, cy - 6, 3, 0, TAU); c.fill();
  }
  c.restore();
  // overlays that should not squash: thought bubble, zz
  if (st.bubble) {
    // sits up and to the right, clear of the crown/antenna; the dots are always drawn (never an empty pill)
    const bx = x + 36 * k, by = y - (118 + lift) * k;
    c.save(); c.fillStyle = '#fff6ea'; c.strokeStyle = INK; c.lineWidth = 2.5 * k;
    c.beginPath(); c.arc(x + 24 * k, y - (96 + lift) * k, 3.5 * k, 0, TAU); c.fill(); c.stroke();
    rr(c, bx - 4 * k, by - 14 * k, 40 * k, 24 * k, 12 * k); c.fill(); c.stroke();
    c.fillStyle = INK; for (let i = 0; i < 3; i++) { const on = rm ? 1 : (Math.floor(t * 3) % 4) > i; c.globalAlpha = on ? 1 : 0.3; c.beginPath(); c.arc(bx + (6 + i * 10) * k, by - 2 * k, 3 * k, 0, TAU); c.fill(); }
    c.globalAlpha = 1;
    c.restore();
  }
  if (st.zz) {
    c.save(); c.fillStyle = '#fff6ea'; c.font = canvasFont('text', Math.round(26 * k)); c.strokeStyle = INK; c.lineWidth = 4 * k;
    for (let i = 0; i < 2; i++) { const q = rm ? 0.5 : ((t * 0.5 + i * 0.5) % 1); c.globalAlpha = Math.sin(q * Math.PI); const zx = x + (22 + q * 14 + i * 6) * k, zy = y - (100 + q * 30) * k; c.strokeText('z', zx, zy); c.fillText('z', zx, zy); }
    c.restore();
  }
}

/** Round badge with the pawn's head and shoulders, centred at (x, y), size px across. opts.markBadge: false hides the mark. */
export function drawBadge(c, x, y, size, p, o = {}) {
  const col = colOf(p);
  const mark = p.mark ?? seatOf(p).mark;
  const r = size / 2;
  c.save();
  c.translate(x - r, y - r);
  c.save();
  c.beginPath();
  c.arc(r, r, r - 1, 0, TAU);
  c.fillStyle = shade(col, -0.28);
  c.fill();
  c.clip();
  drawPawn(c, r, size * 1.62, size * 1.5, p, { shadow: false, mark: false, t: o.t ?? 0.5, ...o });
  c.restore();
  c.lineWidth = Math.max(2, size * 0.05);
  c.strokeStyle = shade(col, -0.5);
  c.beginPath();
  c.arc(r, r, r - c.lineWidth / 2, 0, TAU);
  c.stroke();
  if (o.markBadge !== false && mark) {
    const mr = size * 0.17;
    const bx = size - mr - 1;
    const by = size - mr - 1;
    c.fillStyle = CREAM;
    c.beginPath();
    c.arc(bx, by, mr, 0, TAU);
    c.fill();
    c.lineWidth = Math.max(1.5, size * 0.03);
    c.strokeStyle = INK;
    c.stroke();
    drawMark(c, mark, bx, by, mr * 0.58, INK, null);
  }
  c.restore();
}
