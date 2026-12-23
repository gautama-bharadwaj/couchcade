// Wreckers art, drawn in code on a 2D canvas: the lighthouse and its beam, ships, rocks, sailors in
// knit caps, hand lanterns (the votes), the Light and Douse cards, and the four role cards. Shared by
// the TV renderer (public/tv/games/wreckers.js), its rules pictures, and the phones (the controller
// loads it for `art` fields; see "Drawn art" in server/games/index.js). Everything takes a canvas
// context and a centre + size, and leaves the context as it found it.

import { CREAM, INK, SERIF, cardBody, darken, lighten, outlined, rng, roundRect, star } from './cards.js';

export const LAMP = '#ffd36b';
export const NAVY = '#13223a';
export const SEA = '#16405e';
export const RED = '#ff5a4f';
export const ROLE_COLOR = { keeper: '#1f3b73', lookout: '#17473a', wrecker: '#5c2a12', ringleader: '#7a1f3d' }; // deep tones, never a seat colour
export const ROLE_LABEL = { keeper: 'Keeper', lookout: 'Lookout', wrecker: 'Wrecker', ringleader: 'Ringleader' };
const SKINS = ['#f1c8a5', '#e0a878', '#c68652', '#8d5a36', '#5e3a22', '#f6d9c0'];

function seedOf(str) {
  let h = 2166136261;
  for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}

function ink(g, s, k = 0.035) {
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1.2, s * k);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.stroke();
}

function ell(g, x, y, rx, ry, rot = 0) {
  g.beginPath();
  g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
}

function glow(g, x, y, r, color, a) {
  if (a <= 0) return;
  const grd = g.createRadialGradient(x, y, 0, x, y, r);
  grd.addColorStop(0, rgba(color, a));
  grd.addColorStop(1, rgba(color, 0));
  g.fillStyle = grd;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

export function rgba(hex, a) {
  const n = parseInt(String(hex).slice(1, 7), 16) || 0;
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

// ---- Lanterns and flames ------------------------------------------------------------------------

/** A little flame, about s tall, its base at (x, y). */
export function drawFlame(g, x, y, s, t = 0, color = '#ff9b2f') {
  const w = Math.sin(t * 9) * s * 0.06;
  g.save();
  g.translate(x, y);
  for (const [k, c] of [[1, color], [0.6, '#ffd36b'], [0.3, '#fff6d0']]) {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(-s * 0.34 * k, -s * 0.1 * k, -s * 0.22 * k, -s * 0.55 * k, w * k, -s * k);
    g.bezierCurveTo(s * 0.22 * k, -s * 0.55 * k, s * 0.34 * k, -s * 0.1 * k, 0, 0);
    g.fill();
  }
  g.restore();
}

/**
 * A hand lantern, about s tall, centred on (x, y). state: 'lit' (warm, an Aye), 'dark' (a Nay),
 * 'red' (a Wrecker's false light) or 'unknown' (a shut lantern, a vote not shown yet).
 */
export function drawLantern(g, x, y, s, state = 'lit', t = 0) {
  g.save();
  g.translate(x, y);
  const w = s * 0.56;
  const h = s * 0.62;
  const lit = state === 'lit' || state === 'red';
  const glass = state === 'red' ? '#ff6a55' : state === 'lit' ? '#ffe7a0' : state === 'unknown' ? '#4a5570' : '#2b3242';
  if (lit) glow(g, 0, s * 0.05, s * 1.1, state === 'red' ? '#ff4a3a' : '#ffd36b', 0.45 + 0.08 * Math.sin(t * 5));
  // handle
  g.beginPath();
  g.arc(0, -h * 0.62, s * 0.16, Math.PI, 0);
  g.lineWidth = Math.max(1.5, s * 0.06);
  g.strokeStyle = '#2a2018';
  g.stroke();
  // cap
  g.fillStyle = '#3b2f26';
  g.beginPath();
  g.moveTo(-w * 0.62, -h * 0.4);
  g.lineTo(0, -h * 0.72);
  g.lineTo(w * 0.62, -h * 0.4);
  g.closePath();
  g.fill();
  ink(g, s);
  // glass
  roundRect(g, -w / 2, -h * 0.4, w, h * 0.8, s * 0.06);
  g.fillStyle = glass;
  g.fill();
  if (lit) drawFlame(g, 0, h * 0.25, s * 0.42, t, state === 'red' ? '#ff3b2f' : '#ff9b2f');
  if (state === 'unknown') outlined(g, '?', 0, s * 0.02, { size: s * 0.38, color: '#c9d2e6', stroke: '#1b2130', font: SERIF });
  if (state === 'dark') {
    g.strokeStyle = 'rgba(255,255,255,.18)';
    g.lineWidth = Math.max(1, s * 0.04);
    g.beginPath();
    g.moveTo(-w * 0.25, -h * 0.25);
    g.lineTo(-w * 0.05, h * 0.2);
    g.stroke();
  }
  roundRect(g, -w / 2, -h * 0.4, w, h * 0.8, s * 0.06);
  ink(g, s);
  // bars
  g.strokeStyle = '#3b2f26';
  g.lineWidth = Math.max(1, s * 0.05);
  g.beginPath();
  g.moveTo(0, -h * 0.4);
  g.lineTo(0, h * 0.4);
  g.stroke();
  // base
  g.fillStyle = '#3b2f26';
  roundRect(g, -w * 0.62, h * 0.38, w * 1.24, h * 0.18, s * 0.04);
  g.fill();
  ink(g, s);
  g.restore();
}

// ---- Lighthouse, sea and ships ------------------------------------------------------------------

/**
 * The lighthouse on (x, baseY), s tall (tower only). lit 0..1 lights the lamp; red 0..1 tints it
 * a Wrecker red (a wreck night). beam = angle of the sweeping beam, or null for none.
 */
export function drawLighthouse(g, x, baseY, s, { lit = 1, red = 0, beam = null, t = 0 } = {}) {
  g.save();
  g.translate(x, baseY);
  const bw = s * 0.36; // half width at the base
  const tw = s * 0.22; // half width at the top
  const top = -s * 0.78;
  const lampY = top - s * 0.11;
  const lampColor = red > 0.5 ? '#ff5a4f' : LAMP;
  if (beam != null && lit > 0) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const side of [0, Math.PI]) {
      const a = beam + side;
      const len = s * 4.2;
      const grd = g.createRadialGradient(0, lampY, s * 0.05, 0, lampY, len);
      grd.addColorStop(0, rgba(lampColor, 0.5 * lit));
      grd.addColorStop(1, rgba(lampColor, 0));
      g.fillStyle = grd;
      g.beginPath();
      g.moveTo(0, lampY);
      g.arc(0, lampY, len, a - 0.12, a + 0.12);
      g.closePath();
      g.fill();
    }
    g.restore();
  }
  glow(g, 0, lampY, s * 0.5, lampColor, 0.55 * lit);
  // tower
  const body = () => {
    g.beginPath();
    g.moveTo(-bw, 0);
    g.lineTo(bw, 0);
    g.lineTo(tw, top);
    g.lineTo(-tw, top);
    g.closePath();
  };
  body();
  const grd = g.createLinearGradient(-bw, 0, bw, 0);
  grd.addColorStop(0, '#d9d2c4');
  grd.addColorStop(0.45, '#fbf6ea');
  grd.addColorStop(1, '#b9b1a2');
  g.fillStyle = grd;
  g.fill();
  g.save();
  g.clip();
  for (let i = 0; i < 3; i++) {
    const y0 = -s * (0.12 + i * 0.24);
    const sg = g.createLinearGradient(-bw, 0, bw, 0);
    sg.addColorStop(0, '#9c2a22');
    sg.addColorStop(0.45, '#d9443a');
    sg.addColorStop(1, '#7d1f19');
    g.fillStyle = sg;
    g.fillRect(-bw, y0 - s * 0.1, bw * 2, s * 0.1);
  }
  // window and door
  g.fillStyle = '#26303f';
  roundRect(g, -s * 0.05, -s * 0.5, s * 0.1, s * 0.12, s * 0.05);
  g.fill();
  g.fillStyle = '#4a2f1d';
  roundRect(g, -s * 0.08, -s * 0.14, s * 0.16, s * 0.14, s * 0.06);
  g.fill();
  g.restore();
  body();
  ink(g, s, 0.016);
  // gallery
  g.fillStyle = '#2a2f3a';
  roundRect(g, -tw * 1.45, top - s * 0.02, tw * 2.9, s * 0.04, s * 0.01);
  g.fill();
  ink(g, s, 0.012);
  g.strokeStyle = '#2a2f3a';
  g.lineWidth = Math.max(1, s * 0.008);
  for (let i = -3; i <= 3; i++) {
    g.beginPath();
    g.moveTo((i / 3) * tw * 1.35, top - s * 0.02);
    g.lineTo((i / 3) * tw * 1.35, top - s * 0.07);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(-tw * 1.4, top - s * 0.07);
  g.lineTo(tw * 1.4, top - s * 0.07);
  g.stroke();
  // lamp room
  const lw = tw * 0.8;
  roundRect(g, -lw, lampY - s * 0.07, lw * 2, s * 0.14, s * 0.02);
  g.fillStyle = lit > 0 ? mixHex('#3a4150', lampColor === LAMP ? '#fff2b8' : '#ff8a7a', lit) : '#3a4150';
  g.fill();
  ink(g, s, 0.012);
  if (lit > 0) glow(g, 0, lampY, s * 0.12, '#ffffff', 0.7 * lit);
  g.strokeStyle = '#2a2f3a';
  g.lineWidth = Math.max(1, s * 0.01);
  for (const dx of [-0.4, 0.4]) {
    g.beginPath();
    g.moveTo(dx * lw, lampY - s * 0.07);
    g.lineTo(dx * lw, lampY + s * 0.07);
    g.stroke();
  }
  // roof
  g.fillStyle = '#9c2a22';
  g.beginPath();
  g.moveTo(-lw * 1.25, lampY - s * 0.07);
  g.quadraticCurveTo(0, lampY - s * 0.26, lw * 1.25, lampY - s * 0.07);
  g.closePath();
  g.fill();
  ink(g, s, 0.012);
  g.fillStyle = '#2a2f3a';
  ell(g, 0, lampY - s * 0.2, s * 0.02, s * 0.02);
  g.fill();
  g.restore();
}

function mixHex(a, b, t) {
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const pa = rgb(a);
  const pb = rgb(b);
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(',')})`;
}

/** A jagged rock sticking out of the sea, base centred on (x, y), about s wide. */
export function drawRock(g, x, y, s, seed = 1) {
  const r = rng(seed * 977 + 3);
  g.save();
  g.translate(x, y);
  const pts = [];
  const k = 7;
  for (let i = 0; i <= k; i++) {
    const u = i / k;
    const peak = Math.sin(u * Math.PI);
    pts.push([(u - 0.5) * s, -peak * s * (0.45 + r() * 0.35)]);
  }
  g.beginPath();
  g.moveTo(-s / 2, 0);
  for (const [px, py] of pts) g.lineTo(px, py);
  g.lineTo(s / 2, 0);
  g.closePath();
  const grd = g.createLinearGradient(-s / 2, -s * 0.6, s / 2, 0);
  grd.addColorStop(0, '#6d7584');
  grd.addColorStop(1, '#2e333d');
  g.fillStyle = grd;
  g.fill();
  ink(g, s, 0.03);
  g.strokeStyle = 'rgba(255,255,255,.18)';
  g.lineWidth = Math.max(1, s * 0.03);
  g.beginPath();
  g.moveTo(pts[1][0], pts[1][1] * 0.9);
  g.lineTo(pts[3][0], pts[3][1] * 0.85);
  g.stroke();
  // foam
  g.fillStyle = 'rgba(235,245,255,.8)';
  for (let i = 0; i < 5; i++) {
    ell(g, (r() - 0.5) * s, -s * 0.02, s * (0.06 + r() * 0.08), s * 0.03);
    g.fill();
  }
  g.restore();
}

/**
 * A two-masted ship, about s long, waterline centred on (x, y), sailing left (dir -1) or right (1).
 * tilt in radians; broken 0..1 snaps the front mast and tears the sails (a wreck).
 */
export function drawShip(g, x, y, s, { dir = -1, tilt = 0, broken = 0, t = 0, flag = '#4cc3ff' } = {}) {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.scale(-dir, 1); // drawn facing left (bow at -x) when dir = -1... flipped otherwise
  const L = s / 2;
  // masts and sails
  const mast = (mx, h, snap) => {
    g.save();
    g.translate(mx, -s * 0.12);
    if (snap) g.rotate(snap * 1.1);
    g.strokeStyle = '#4a2f1d';
    g.lineWidth = Math.max(1.5, s * 0.025);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -h);
    g.stroke();
    for (const [y0, w0, hh] of [[-h * 0.92, h * 0.34, h * 0.36], [-h * 0.5, h * 0.44, h * 0.4]]) {
      g.beginPath();
      g.moveTo(-w0, y0);
      g.quadraticCurveTo(-w0 * 0.3 - s * 0.04 * Math.sin(t * 2), y0 + hh * 0.5, -w0 * 0.9, y0 + hh);
      g.lineTo(w0 * 0.9, y0 + hh);
      g.quadraticCurveTo(w0 * 0.3 - s * 0.04 * Math.sin(t * 2), y0 + hh * 0.5, w0, y0);
      g.closePath();
      g.fillStyle = snap ? '#cdbf9e' : CREAM;
      g.fill();
      ink(g, s, 0.012);
    }
    g.restore();
  };
  mast(L * 0.35, s * 0.62, 0);
  mast(-L * 0.25, s * 0.72, broken);
  // flag
  g.fillStyle = flag;
  g.beginPath();
  g.moveTo(L * 0.35, -s * 0.74);
  g.lineTo(L * 0.35 + s * 0.12, -s * 0.71 + Math.sin(t * 6) * s * 0.01);
  g.lineTo(L * 0.35, -s * 0.68);
  g.closePath();
  g.fill();
  // hull
  g.beginPath();
  g.moveTo(-L * 1.05, -s * 0.16);
  g.lineTo(L * 0.95, -s * 0.18);
  g.quadraticCurveTo(L * 0.9, s * 0.05, L * 0.55, s * 0.08);
  g.lineTo(-L * 0.6, s * 0.08);
  g.quadraticCurveTo(-L * 0.95, s * 0.02, -L * 1.05, -s * 0.16);
  g.closePath();
  const hg = g.createLinearGradient(0, -s * 0.18, 0, s * 0.08);
  hg.addColorStop(0, '#9a5f33');
  hg.addColorStop(1, '#4f2c15');
  g.fillStyle = hg;
  g.fill();
  ink(g, s, 0.018);
  g.fillStyle = LAMP;
  for (let i = 0; i < 4; i++) {
    ell(g, -L * 0.45 + i * L * 0.35, -s * 0.07, s * 0.018, s * 0.018);
    g.fill();
  }
  if (broken > 0) {
    g.strokeStyle = INK;
    g.lineWidth = Math.max(1.5, s * 0.02);
    g.beginPath();
    g.moveTo(-L * 0.7, -s * 0.15);
    g.lineTo(-L * 0.55, -s * 0.05);
    g.lineTo(-L * 0.68, s * 0.02);
    g.stroke();
  }
  g.restore();
}

/** Wavy sea from y down to the bottom of a w-wide area starting at x. */
export function drawSea(g, x, y, w, h, t = 0) {
  g.save();
  const grd = g.createLinearGradient(0, y, 0, y + h);
  grd.addColorStop(0, '#1d4a6b');
  grd.addColorStop(1, '#0b2236');
  g.fillStyle = grd;
  g.fillRect(x, y, w, h);
  g.strokeStyle = 'rgba(190,225,255,.16)';
  g.lineWidth = 3;
  for (let row = 0; row < 7; row++) {
    const yy = y + 14 + row * row * 9 + row * 12;
    if (yy > y + h) break;
    const amp = 3 + row;
    const len = 60 + row * 20;
    g.beginPath();
    for (let xx = x; xx <= x + w; xx += 8) {
      const v = yy + Math.sin(xx / len * Math.PI * 2 + t * (1.2 - row * 0.08) + row) * amp;
      xx === x ? g.moveTo(xx, v) : g.lineTo(xx, v);
    }
    g.stroke();
  }
  g.restore();
}

// ---- Sailors -------------------------------------------------------------------------------------

/**
 * A sailor in a pea coat in their player colour, about s tall, standing with feet at (x, y).
 * o.hat: 'cap' (knit cap) | 'captain' (peaked cap) | 'hood' (a Wrecker's red hood, at the end)
 * o.mood: 'happy' | 'sad' | 'sly'; o.dim fades them (an empty seat); o.seed varies the face.
 */
export function drawSailor(g, x, y, s, color, o = {}) {
  const seed = o.seed ?? 1;
  const r = rng(typeof seed === 'number' ? seed : seedOf(seed));
  const skin = SKINS[Math.floor(r() * SKINS.length)];
  const hat = o.hat ?? 'cap';
  g.save();
  g.translate(x, y);
  if (o.dim) g.globalAlpha *= 0.4;
  // shadow
  g.fillStyle = 'rgba(0,0,0,.35)';
  ell(g, 0, 0, s * 0.3, s * 0.06);
  g.fill();
  // coat
  g.beginPath();
  g.moveTo(-s * 0.3, 0);
  g.lineTo(-s * 0.32, -s * 0.36);
  g.quadraticCurveTo(-s * 0.3, -s * 0.56, -s * 0.1, -s * 0.58);
  g.lineTo(s * 0.1, -s * 0.58);
  g.quadraticCurveTo(s * 0.3, -s * 0.56, s * 0.32, -s * 0.36);
  g.lineTo(s * 0.3, 0);
  g.closePath();
  const cg = g.createLinearGradient(-s * 0.3, 0, s * 0.3, 0);
  cg.addColorStop(0, lighten(color, 0.1));
  cg.addColorStop(1, darken(color, 0.3));
  g.fillStyle = cg;
  g.fill();
  ink(g, s);
  // lapels and buttons
  g.strokeStyle = darken(color, 0.45);
  g.lineWidth = Math.max(1, s * 0.02);
  g.beginPath();
  g.moveTo(0, -s * 0.56);
  g.lineTo(0, -s * 0.04);
  g.stroke();
  g.fillStyle = LAMP;
  for (const by of [-0.42, -0.28, -0.14]) {
    ell(g, -s * 0.07, by * s, s * 0.022, s * 0.022);
    g.fill();
    ell(g, s * 0.07, by * s, s * 0.022, s * 0.022);
    g.fill();
  }
  // scarf
  g.fillStyle = hat === 'hood' ? '#3a0d12' : '#f4efe2';
  roundRect(g, -s * 0.16, -s * 0.62, s * 0.32, s * 0.08, s * 0.04);
  g.fill();
  ink(g, s, 0.02);
  // head
  const hy = -s * 0.78;
  const hr = s * 0.19;
  if (hat === 'hood') {
    g.fillStyle = '#7a1520';
    g.beginPath();
    g.moveTo(-hr * 1.35, -s * 0.56);
    g.quadraticCurveTo(-hr * 1.5, hy - hr * 1.6, 0, hy - hr * 1.55);
    g.quadraticCurveTo(hr * 1.5, hy - hr * 1.6, hr * 1.35, -s * 0.56);
    g.closePath();
    g.fill();
    ink(g, s);
  }
  ell(g, 0, hy, hr, hr * 1.02);
  g.fillStyle = skin;
  g.fill();
  ink(g, s);
  // face
  const mood = o.mood ?? 'happy';
  g.fillStyle = INK;
  for (const dx of [-0.3, 0.3]) {
    ell(g, dx * hr, hy + hr * 0.02, hr * 0.1, hr * (mood === 'sly' ? 0.06 : 0.12));
    g.fill();
  }
  g.fillStyle = 'rgba(255,120,110,.35)';
  for (const dx of [-0.55, 0.55]) {
    ell(g, dx * hr, hy + hr * 0.3, hr * 0.15, hr * 0.09);
    g.fill();
  }
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1, s * 0.022);
  g.beginPath();
  if (mood === 'sad') g.arc(0, hy + hr * 0.62, hr * 0.26, Math.PI * 1.2, Math.PI * 1.8);
  else if (mood === 'sly') {
    g.moveTo(-hr * 0.25, hy + hr * 0.45);
    g.quadraticCurveTo(hr * 0.05, hy + hr * 0.55, hr * 0.32, hy + hr * 0.32);
  } else g.arc(0, hy + hr * 0.28, hr * 0.26, Math.PI * 0.15, Math.PI * 0.85);
  g.stroke();
  // beard, sometimes
  if (r() < 0.3 && hat !== 'hood') {
    g.fillStyle = r() < 0.5 ? '#5a3a22' : '#d9d2c4';
    g.beginPath();
    g.moveTo(-hr * 0.85, hy + hr * 0.2);
    g.quadraticCurveTo(0, hy + hr * 1.5, hr * 0.85, hy + hr * 0.2);
    g.quadraticCurveTo(0, hy + hr * 0.85, -hr * 0.85, hy + hr * 0.2);
    g.fill();
  }
  // hat
  if (hat === 'captain') {
    g.fillStyle = '#1b2433';
    g.beginPath();
    g.moveTo(-hr * 1.05, hy - hr * 0.45);
    g.quadraticCurveTo(-hr * 1.15, hy - hr * 1.35, 0, hy - hr * 1.4);
    g.quadraticCurveTo(hr * 1.15, hy - hr * 1.35, hr * 1.05, hy - hr * 0.45);
    g.closePath();
    g.fill();
    ink(g, s);
    g.fillStyle = '#f4efe2';
    roundRect(g, -hr * 1.1, hy - hr * 0.62, hr * 2.2, hr * 0.28, hr * 0.1);
    g.fill();
    ink(g, s, 0.02);
    g.fillStyle = '#10151f';
    g.beginPath();
    g.ellipse(0, hy - hr * 0.36, hr * 1.15, hr * 0.2, 0, 0, Math.PI);
    g.fill();
    star(g, 0, hy - hr * 0.95, hr * 0.28, LAMP);
  } else if (hat === 'cap') {
    const capC = darken(color, 0.35);
    g.fillStyle = capC;
    g.beginPath();
    g.moveTo(-hr * 1.02, hy - hr * 0.3);
    g.quadraticCurveTo(-hr * 1.05, hy - hr * 1.35, 0, hy - hr * 1.32);
    g.quadraticCurveTo(hr * 1.05, hy - hr * 1.35, hr * 1.02, hy - hr * 0.3);
    g.closePath();
    g.fill();
    ink(g, s);
    g.fillStyle = darken(color, 0.5);
    roundRect(g, -hr * 1.08, hy - hr * 0.55, hr * 2.16, hr * 0.34, hr * 0.12);
    g.fill();
    ink(g, s, 0.02);
    g.fillStyle = '#f4efe2';
    ell(g, 0, hy - hr * 1.38, hr * 0.22, hr * 0.22);
    g.fill();
    ink(g, s, 0.02);
  }
  g.restore();
}

// ---- Cards ---------------------------------------------------------------------------------------

const CARD_COLORS = {
  light: ['#ffcf5a', '#e3891d'],
  douse: ['#4f7fa6', '#1d3550'],
  back: ['#24416a', '#101d33'],
};

/** A bucket of sea water tipping over, centred on (x, y), about s across. */
export function drawBucket(g, x, y, s, t = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(-0.5);
  g.beginPath();
  g.moveTo(-s * 0.3, -s * 0.3);
  g.lineTo(s * 0.3, -s * 0.3);
  g.lineTo(s * 0.22, s * 0.3);
  g.lineTo(-s * 0.22, s * 0.3);
  g.closePath();
  const grd = g.createLinearGradient(-s * 0.3, 0, s * 0.3, 0);
  grd.addColorStop(0, '#b07a45');
  grd.addColorStop(1, '#6b4422');
  g.fillStyle = grd;
  g.fill();
  ink(g, s, 0.04);
  g.strokeStyle = '#3a3f4a';
  g.lineWidth = Math.max(1.5, s * 0.05);
  for (const yy of [-0.15, 0.15]) {
    g.beginPath();
    g.moveTo(-s * 0.28, yy * s);
    g.lineTo(s * 0.28, yy * s);
    g.stroke();
  }
  g.beginPath();
  g.arc(0, -s * 0.3, s * 0.3, Math.PI, 0);
  g.lineWidth = Math.max(1, s * 0.03);
  g.stroke();
  g.restore();
  // the splash
  g.save();
  g.translate(x, y);
  g.fillStyle = '#bfe6ff';
  for (let i = 0; i < 6; i++) {
    const a = -2.6 + i * 0.22;
    const d = s * (0.45 + (i % 2) * 0.12) + Math.sin(t * 4 + i) * s * 0.02;
    g.beginPath();
    g.arc(Math.cos(a) * d - s * 0.05, Math.sin(a) * d + s * 0.15, s * (0.06 + (i % 3) * 0.02), 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/** The Wreckers' crest for card backs: a lighthouse in a ring of rope. */
function crest(g, x, y, s, t = 0) {
  g.save();
  g.translate(x, y);
  g.strokeStyle = '#c9a25a';
  g.lineWidth = Math.max(1.5, s * 0.06);
  g.setLineDash([s * 0.08, s * 0.05]);
  g.beginPath();
  g.arc(0, 0, s * 0.48, 0, Math.PI * 2);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = '#0d1828';
  g.beginPath();
  g.arc(0, 0, s * 0.42, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(0, 0, s * 0.42, 0, Math.PI * 2);
  g.clip();
  drawSea(g, -s / 2, s * 0.12, s, s * 0.4, t);
  drawLighthouse(g, 0, s * 0.2, s * 0.58, { lit: 1, beam: 0.25 + Math.sin(t) * 0.2, t });
  g.restore();
}

/**
 * A play card w x h centred on (x, y). kind: 'light' | 'douse' | 'back'.
 * o.rot rotates it, o.glow outlines it in light, o.flip 0..1 squashes it (for turning over).
 */
export function drawPlayCard(g, kind, x, y, w, h, o = {}) {
  const [top, bottom] = CARD_COLORS[kind] ?? CARD_COLORS.back;
  g.save();
  g.translate(x, y);
  if (o.rot) g.rotate(o.rot);
  if (o.flip != null) g.scale(Math.max(0.02, Math.abs(o.flip)), 1);
  cardBody(g, w, h, {
    top,
    bottom,
    glow: o.glow ?? null,
    shadow: o.shadow !== false,
    inside: (c, iw, ih) => {
      const t = o.t ?? 0;
      if (kind === 'back') {
        crest(c, 0, -ih * 0.04, iw * 0.82, t);
        return;
      }
      // rays
      c.fillStyle = 'rgba(255,255,255,.08)';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        c.beginPath();
        c.moveTo(0, -ih * 0.1);
        c.arc(0, -ih * 0.1, ih, a, a + Math.PI / 12);
        c.closePath();
        c.fill();
      }
      if (kind === 'light') drawLantern(c, 0, -ih * 0.1, iw * 0.78, 'lit', t);
      else drawBucket(c, iw * 0.04, -ih * 0.08, iw * 0.62, t);
      outlined(c, kind === 'light' ? 'LIGHT' : 'DOUSE', 0, ih * 0.36, { size: iw * 0.2, color: CREAM, font: SERIF, line: Math.max(2, iw * 0.05) });
    },
  });
  g.restore();
}

// ---- Role cards ----------------------------------------------------------------------------------

/** A spyglass across an open eye, for the Lookout. */
function drawSpyglass(g, x, y, s) {
  g.save();
  g.translate(x, y);
  g.rotate(-0.5);
  const segs = [[-0.5, 0.17, '#8a5a2b'], [-0.12, 0.14, '#c9a25a'], [0.2, 0.11, '#8a5a2b']];
  for (const [x0, r, c] of segs) {
    roundRect(g, x0 * s, -r * s, s * 0.4, r * 2 * s, s * 0.03);
    g.fillStyle = c;
    g.fill();
    ink(g, s, 0.03);
  }
  g.fillStyle = '#9fd8ff';
  ell(g, -s * 0.5, 0, s * 0.05, s * 0.15);
  g.fill();
  ink(g, s, 0.03);
  g.restore();
}

function drawEye(g, x, y, s, color) {
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.moveTo(-s / 2, 0);
  g.quadraticCurveTo(0, -s * 0.45, s / 2, 0);
  g.quadraticCurveTo(0, s * 0.45, -s / 2, 0);
  g.closePath();
  g.fillStyle = '#f4efe2';
  g.fill();
  ink(g, s, 0.04);
  ell(g, 0, 0, s * 0.16, s * 0.16);
  g.fillStyle = color;
  g.fill();
  ell(g, 0, 0, s * 0.07, s * 0.07);
  g.fillStyle = INK;
  g.fill();
  g.restore();
}

/** The face of a role card, w x h, centred on (x, y). */
export function drawRoleCard(g, role, x, y, w, h, { t = 0 } = {}) {
  const color = ROLE_COLOR[role] ?? ROLE_COLOR.keeper;
  const evil = role === 'wrecker' || role === 'ringleader';
  g.save();
  g.translate(x, y);
  cardBody(g, w, h, {
    top: evil ? '#5a1620' : '#24416a',
    bottom: evil ? '#1d0a10' : '#0e1a2b',
    inside: (c, iw, ih) => {
      // night sky, sea and a picture for the role
      c.fillStyle = 'rgba(255,255,255,.7)';
      const r = rng(evil ? 7 : 3);
      for (let i = 0; i < 18; i++) {
        c.beginPath();
        c.arc((r() - 0.5) * iw, -ih / 2 + r() * ih * 0.45, 0.6 + r() * iw * 0.008, 0, Math.PI * 2);
        c.fill();
      }
      const seaY = ih * 0.08;
      drawSea(c, -iw / 2, seaY, iw, ih / 2, t);
      if (role === 'keeper') {
        drawLighthouse(c, -iw * 0.22, seaY + ih * 0.02, ih * 0.55, { lit: 1, beam: -0.3, t });
        drawSailor(c, iw * 0.2, seaY + ih * 0.16, ih * 0.36, color, { seed: 5 });
        drawLantern(c, iw * 0.36, seaY - ih * 0.03, ih * 0.14, 'lit', t);
      } else if (role === 'lookout') {
        drawLighthouse(c, -iw * 0.26, seaY + ih * 0.02, ih * 0.5, { lit: 1, beam: 0.2, t });
        drawEye(c, iw * 0.15, -ih * 0.24, iw * 0.38, color);
        drawSpyglass(c, iw * 0.15, -ih * 0.02, iw * 0.5);
        drawShip(c, iw * 0.25, seaY + ih * 0.12, iw * 0.32, { dir: -1, t });
      } else {
        drawRock(c, -iw * 0.15, seaY + ih * 0.12, iw * 0.42, 2);
        drawRock(c, iw * 0.28, seaY + ih * 0.14, iw * 0.3, 5);
        drawShip(c, -iw * 0.05, seaY + ih * 0.1, iw * 0.4, { dir: -1, tilt: -0.35, broken: 1, t });
        drawSailor(c, iw * 0.24, seaY - ih * 0.02, ih * 0.34, color, { seed: 9, hat: 'hood', mood: 'sly' });
        drawLantern(c, iw * 0.05, -ih * 0.24, ih * 0.16, 'red', t);
        if (role === 'ringleader') {
          // a little crown of rope and a gold hook badge
          star(c, iw * 0.24, seaY - ih * 0.36, iw * 0.06, LAMP);
        }
      }
    },
  });
  // name ribbon
  const ry = h * 0.36;
  g.fillStyle = darken(color, 0.25);
  g.beginPath();
  g.moveTo(-w * 0.46, ry - h * 0.055);
  g.lineTo(w * 0.46, ry - h * 0.055);
  g.lineTo(w * 0.4, ry);
  g.lineTo(w * 0.46, ry + h * 0.055);
  g.lineTo(-w * 0.46, ry + h * 0.055);
  g.lineTo(-w * 0.4, ry);
  g.closePath();
  g.fill();
  ink(g, w, 0.012);
  const label = (ROLE_LABEL[role] ?? role).toUpperCase();
  let fs = w * 0.12;
  g.font = `900 ${fs}px ${SERIF}`;
  const tw = g.measureText(label).width;
  if (tw > w * 0.74) fs *= (w * 0.74) / tw;
  outlined(g, label, 0, ry + fs * 0.04, { size: fs, color: CREAM, font: SERIF, line: Math.max(2, fs * 0.18) });
  g.restore();
}

/** The phone's big card (screen.hero): a role card. name = 'role:<role>'. */
export function drawHero(g, name, x, y, w, h) {
  drawRoleCard(g, String(name).replace(/^role:/, ''), x, y, w, h);
}
export function drawHeroBack(g, x, y, w, h) {
  drawPlayCard(g, 'back', x, y, w, h);
}

// ---- Icons ---------------------------------------------------------------------------------------

/** A small coil of rope, for "the crew". */
function drawRope(g, x, y, s) {
  g.save();
  g.translate(x, y);
  g.strokeStyle = '#c9a25a';
  g.lineWidth = Math.max(2, s * 0.1);
  for (const r of [0.38, 0.26, 0.14]) {
    g.beginPath();
    g.arc(0, 0, r * s, 0, Math.PI * 2);
    g.stroke();
  }
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1, s * 0.03);
  g.beginPath();
  g.arc(0, 0, s * 0.44, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.moveTo(s * 0.38, 0);
  g.quadraticCurveTo(s * 0.55, s * 0.3, s * 0.3, s * 0.45);
  g.strokeStyle = '#c9a25a';
  g.lineWidth = Math.max(2, s * 0.1);
  g.stroke();
  g.restore();
}

/** An icon centred in an s x s square: for phone options and cards. */
export function drawNamed(g, name, x, y, s, color) {
  const t = 0;
  switch (name) {
    case 'aye':
      return drawLantern(g, x, y + s * 0.06, s * 0.95, 'lit', t);
    case 'nay':
      drawLantern(g, x, y + s * 0.06, s * 0.95, 'dark', t);
      g.save();
      g.strokeStyle = RED;
      g.lineWidth = Math.max(2, s * 0.1);
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x + s * 0.12, y + s * 0.12);
      g.lineTo(x + s * 0.42, y + s * 0.42);
      g.moveTo(x + s * 0.42, y + s * 0.12);
      g.lineTo(x + s * 0.12, y + s * 0.42);
      g.stroke();
      g.restore();
      return;
    case 'light':
      return drawLantern(g, x, y + s * 0.06, s * 0.95, 'lit', t);
    case 'douse':
      return drawBucket(g, x + s * 0.05, y + s * 0.05, s * 0.75, t);
    case 'safe':
      g.save();
      g.beginPath();
      g.rect(x - s / 2, y - s / 2, s, s);
      g.clip();
      drawSea(g, x - s / 2, y + s * 0.15, s, s * 0.4, 0);
      drawShip(g, x, y + s * 0.2, s * 0.9, { dir: -1 });
      g.restore();
      return;
    case 'wreck':
      drawRock(g, x - s * 0.15, y + s * 0.38, s * 0.6, 2);
      drawShip(g, x + s * 0.05, y + s * 0.3, s * 0.8, { dir: -1, tilt: -0.45, broken: 1 });
      return;
    case 'crew':
      return drawRope(g, x, y, s * 0.9);
    case 'sailor':
      return drawSailor(g, x, y + s * 0.5, s * 0.95, color ?? '#4cc3ff', { seed: seedOf(String(color)) });
    case 'aboard':
      g.save();
      g.fillStyle = rgba(LAMP, 0.35);
      ell(g, x, y + s * 0.44, s * 0.45, s * 0.1);
      g.fill();
      g.restore();
      drawSailor(g, x, y + s * 0.5, s * 0.95, color ?? '#4cc3ff', { seed: seedOf(String(color)) });
      return drawRope(g, x + s * 0.3, y - s * 0.3, s * 0.36);
    case 'captain':
      return drawSailor(g, x, y + s * 0.5, s * 0.95, color ?? '#4cc3ff', { hat: 'captain' });
    case 'keeper':
    case 'lookout':
    case 'wrecker':
    case 'ringleader':
      return drawSailor(g, x, y + s * 0.5, s * 0.95, color ?? ROLE_COLOR[name], { hat: name === 'wrecker' || name === 'ringleader' ? 'hood' : 'cap', mood: name === 'wrecker' || name === 'ringleader' ? 'sly' : 'happy', seed: seedOf(String(color)) });
    default:
      return undefined;
  }
}
