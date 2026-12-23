// Fox in the Henhouse art, drawn in code: hens (each in its player's scarf), foxes (in chicken
// suits, and the Boss Fox in a top hat), the Egg and Tunnel cards and their barn-door back, the
// role cards, eggs, tunnels, feathers and the little power icons. Shared by the TV renderer
// (public/tv/games/henhouse.js), the rules pictures (public/tv/games/rules/henhouse.js) and the
// phones (screens with art: 'henhouse'; see "Drawn art" in server/games/index.js).
// The look follows Tidewake's drawn style: ink outlines, soft gradients, cream-edged cards.

import { CREAM, INK, SERIF, SANS, cardBody, darken, lighten, outlined, roundRect, star } from './cards.js';

export const EGG = '#fbefd2';
export const STRAW = '#e8c56a';
export const BARN = '#a8322c';
export const EARTH = '#6b4226';
export const FOX = '#e8732e';
export const GRASS = '#5f9a3a';
export const ROLE_COLOR = { hen: '#17473a', fox: '#5c2a12', boss: '#7a1f3d' }; // deep tones, never a seat colour
export const POWER_LABEL = { peek: 'Peek', sniff: 'Sniff', pick: 'Pick', chase: 'Chase' };

function ink(g, w) {
  g.lineWidth = w;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = INK;
}

function ell(g, x, y, rx, ry, rot = 0) {
  g.beginPath();
  g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
}

// ---- Hens and foxes ---------------------------------------------------------------------------

/**
 * A hen, standing, centred on (x, y) (her feet near y + 0.5 s), about s tall. color = her scarf
 * (the player's colour). o: { blink, flip (face left), bob (0..1 head tilt), worried, dim, comb }.
 */
export function drawHen(g, x, y, s, color = '#ff5a5f', o = {}) {
  g.save();
  g.translate(x, y);
  if (o.flip) g.scale(-1, 1);
  const lw = Math.max(1.2, s * 0.03);
  ink(g, lw);
  // Shadow.
  g.fillStyle = 'rgba(0,0,0,.25)';
  ell(g, 0, s * 0.5, s * 0.32, s * 0.06);
  g.fill();
  // Legs.
  g.strokeStyle = '#e39b2d';
  g.lineWidth = lw * 1.4;
  for (const dx of [-0.08, 0.1]) {
    g.beginPath();
    g.moveTo(s * dx, s * 0.3);
    g.lineTo(s * dx, s * 0.48);
    g.moveTo(s * dx - s * 0.06, s * 0.49);
    g.lineTo(s * dx + s * 0.07, s * 0.49);
    g.stroke();
  }
  ink(g, lw);
  // Tail feathers.
  g.beginPath();
  g.moveTo(-s * 0.24, s * 0.05);
  g.quadraticCurveTo(-s * 0.46, -s * 0.18, -s * 0.38, -s * 0.3);
  g.quadraticCurveTo(-s * 0.3, -s * 0.12, -s * 0.2, -s * 0.1);
  g.closePath();
  g.fillStyle = '#efe2c4';
  g.fill();
  g.stroke();
  // Body: a plump teardrop.
  const body = g.createRadialGradient(-s * 0.05, -s * 0.02, s * 0.05, 0, s * 0.08, s * 0.4);
  body.addColorStop(0, '#fffaf0');
  body.addColorStop(1, '#e2d2ae');
  g.beginPath();
  g.moveTo(s * 0.06, -s * 0.2);
  g.bezierCurveTo(s * 0.36, -s * 0.18, s * 0.38, s * 0.3, s * 0.02, s * 0.34);
  g.bezierCurveTo(-s * 0.3, s * 0.36, -s * 0.36, s * 0.05, -s * 0.2, -s * 0.06);
  g.bezierCurveTo(-s * 0.1, -s * 0.15, -s * 0.02, -s * 0.2, s * 0.06, -s * 0.2);
  g.fillStyle = body;
  g.fill();
  g.stroke();
  // Wing.
  g.beginPath();
  g.moveTo(-s * 0.16, s * 0.04);
  g.quadraticCurveTo(s * 0.02, s * 0.0, s * 0.14, s * 0.12);
  g.quadraticCurveTo(s * 0.02, s * 0.28, -s * 0.14, s * 0.18);
  g.closePath();
  g.fillStyle = '#eadcbc';
  g.fill();
  g.stroke();
  g.lineWidth = lw * 0.6;
  for (const k of [0.3, 0.55]) {
    g.beginPath();
    g.moveTo(-s * 0.1 + s * 0.2 * k, s * 0.1 + s * 0.04 * k);
    g.lineTo(-s * 0.04 + s * 0.12 * k, s * 0.2);
    g.stroke();
  }
  ink(g, lw);
  // Head.
  const tilt = (o.bob ?? 0) * 0.18;
  g.save();
  g.translate(s * 0.12, -s * 0.24);
  g.rotate(tilt);
  // Comb.
  const comb = o.comb ?? '#e0352b';
  g.beginPath();
  g.moveTo(-s * 0.08, -s * 0.12);
  g.arc(-s * 0.06, -s * 0.16, s * 0.045, Math.PI * 0.9, Math.PI * 1.9);
  g.arc(s * 0.0, -s * 0.19, s * 0.05, Math.PI * 1.1, Math.PI * 1.95);
  g.arc(s * 0.07, -s * 0.15, s * 0.045, Math.PI * 1.2, Math.PI * 2.2);
  g.lineTo(s * 0.06, -s * 0.1);
  g.closePath();
  g.fillStyle = comb;
  g.fill();
  g.stroke();
  ell(g, 0, -s * 0.04, s * 0.13, s * 0.12);
  g.fillStyle = '#fffaf0';
  g.fill();
  g.stroke();
  // Beak and wattle.
  g.beginPath();
  g.moveTo(s * 0.11, -s * 0.07);
  g.lineTo(s * 0.21, -s * 0.03);
  g.lineTo(s * 0.11, s * 0.0);
  g.closePath();
  g.fillStyle = '#f5a623';
  g.fill();
  g.stroke();
  ell(g, s * 0.1, s * 0.05, s * 0.03, s * 0.05);
  g.fillStyle = comb;
  g.fill();
  g.stroke();
  // Eye.
  if (o.blink) {
    g.beginPath();
    g.moveTo(s * 0.015, -s * 0.06);
    g.lineTo(s * 0.065, -s * 0.06);
    g.stroke();
  } else {
    ell(g, s * 0.04, -s * 0.065, s * 0.028, s * 0.034);
    g.fillStyle = INK;
    g.fill();
    ell(g, s * 0.048, -s * 0.075, s * 0.009, s * 0.009);
    g.fillStyle = '#fff';
    g.fill();
  }
  if (o.worried) {
    g.lineWidth = lw * 0.7;
    g.beginPath();
    g.moveTo(s * 0.0, -s * 0.12);
    g.lineTo(s * 0.07, -s * 0.1);
    g.stroke();
  }
  g.restore();
  // Scarf in the player's colour.
  ink(g, lw);
  g.beginPath();
  g.moveTo(-s * 0.04, -s * 0.16);
  g.quadraticCurveTo(s * 0.12, -s * 0.09, s * 0.26, -s * 0.16);
  g.lineTo(s * 0.27, -s * 0.09);
  g.quadraticCurveTo(s * 0.12, -s * 0.01, -s * 0.05, -s * 0.09);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(-s * 0.02, -s * 0.11);
  g.lineTo(-s * 0.1, s * 0.04);
  g.lineTo(s * 0.0, s * 0.0);
  g.closePath();
  g.fillStyle = darken(color, 0.15);
  g.fill();
  g.stroke();
  g.restore();
}

/**
 * A fox sitting up, centred on (x, y), about s tall, in a scarf of the player's colour.
 * o: { boss (top hat), disguise (a fake comb and beak pushed up on the head), grin, flip, blink }.
 */
export function drawFox(g, x, y, s, color = '#ff5a5f', o = {}) {
  g.save();
  g.translate(x, y);
  if (o.flip) g.scale(-1, 1);
  const lw = Math.max(1.2, s * 0.03);
  ink(g, lw);
  g.fillStyle = 'rgba(0,0,0,.25)';
  ell(g, 0, s * 0.5, s * 0.34, s * 0.06);
  g.fill();
  // Tail curling round the front.
  g.beginPath();
  g.moveTo(-s * 0.18, s * 0.3);
  g.bezierCurveTo(-s * 0.55, s * 0.25, -s * 0.5, -s * 0.15, -s * 0.3, -s * 0.05);
  g.bezierCurveTo(-s * 0.38, s * 0.15, -s * 0.2, s * 0.32, s * 0.2, s * 0.44);
  g.bezierCurveTo(s * 0.05, s * 0.5, -s * 0.1, s * 0.4, -s * 0.18, s * 0.3);
  g.fillStyle = FOX;
  g.fill();
  g.stroke();
  // White tail tip.
  g.save();
  g.clip();
  g.fillStyle = '#fff7ea';
  ell(g, s * 0.15, s * 0.44, s * 0.14, s * 0.1);
  g.fill();
  g.restore();
  // Body.
  const body = g.createLinearGradient(0, -s * 0.2, 0, s * 0.45);
  body.addColorStop(0, lighten(FOX, 0.15));
  body.addColorStop(1, darken(FOX, 0.12));
  g.beginPath();
  g.moveTo(-s * 0.14, -s * 0.12);
  g.bezierCurveTo(-s * 0.3, s * 0.1, -s * 0.26, s * 0.42, -s * 0.04, s * 0.46);
  g.lineTo(s * 0.1, s * 0.46);
  g.bezierCurveTo(s * 0.28, s * 0.4, s * 0.26, s * 0.1, s * 0.14, -s * 0.12);
  g.closePath();
  g.fillStyle = body;
  g.fill();
  g.stroke();
  // Chest.
  g.beginPath();
  g.moveTo(-s * 0.09, -s * 0.08);
  g.quadraticCurveTo(0, s * 0.3, s * 0.09, -s * 0.08);
  g.closePath();
  g.fillStyle = '#fff7ea';
  g.fill();
  g.lineWidth = lw * 0.6;
  g.stroke();
  ink(g, lw);
  // Front paws.
  for (const dx of [-0.08, 0.08]) {
    ell(g, s * dx, s * 0.45, s * 0.06, s * 0.035);
    g.fillStyle = '#3a2418';
    g.fill();
    g.stroke();
  }
  // Head.
  g.save();
  g.translate(0, -s * 0.22);
  // Ears.
  for (const sx of [-1, 1]) {
    g.beginPath();
    g.moveTo(sx * s * 0.06, -s * 0.1);
    g.lineTo(sx * s * 0.17, -s * 0.28);
    g.lineTo(sx * s * 0.2, -s * 0.04);
    g.closePath();
    g.fillStyle = FOX;
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(sx * s * 0.1, -s * 0.09);
    g.lineTo(sx * s * 0.165, -s * 0.21);
    g.lineTo(sx * s * 0.17, -s * 0.07);
    g.closePath();
    g.fillStyle = '#3a2418';
    g.fill();
  }
  // Face.
  g.beginPath();
  g.moveTo(-s * 0.21, -s * 0.06);
  g.quadraticCurveTo(-s * 0.2, -s * 0.16, 0, -s * 0.16);
  g.quadraticCurveTo(s * 0.2, -s * 0.16, s * 0.21, -s * 0.06);
  g.quadraticCurveTo(s * 0.18, s * 0.04, s * 0.03, s * 0.12);
  g.lineTo(-s * 0.03, s * 0.12);
  g.quadraticCurveTo(-s * 0.18, s * 0.04, -s * 0.21, -s * 0.06);
  g.closePath();
  g.fillStyle = FOX;
  g.fill();
  g.stroke();
  // White cheeks.
  for (const sx of [-1, 1]) {
    g.beginPath();
    g.moveTo(sx * s * 0.2, -s * 0.04);
    g.quadraticCurveTo(sx * s * 0.12, s * 0.06, sx * s * 0.02, s * 0.11);
    g.quadraticCurveTo(sx * s * 0.08, -s * 0.02, sx * s * 0.2, -s * 0.04);
    g.fillStyle = '#fff7ea';
    g.fill();
  }
  // Nose.
  ell(g, 0, s * 0.1, s * 0.03, s * 0.022);
  g.fillStyle = INK;
  g.fill();
  // Eyes: sly half-closed.
  for (const sx of [-1, 1]) {
    if (o.blink) {
      g.beginPath();
      g.moveTo(sx * s * 0.05, -s * 0.05);
      g.lineTo(sx * s * 0.11, -s * 0.05);
      g.stroke();
      continue;
    }
    ell(g, sx * s * 0.08, -s * 0.05, s * 0.032, s * 0.026);
    g.fillStyle = '#ffd23f';
    g.fill();
    g.lineWidth = lw * 0.7;
    g.stroke();
    ell(g, sx * s * 0.08, -s * 0.05, s * 0.01, s * 0.022);
    g.fillStyle = INK;
    g.fill();
    // Lid.
    g.beginPath();
    g.moveTo(sx * s * 0.04, -s * 0.07);
    g.lineTo(sx * s * 0.12, -s * 0.06);
    g.lineWidth = lw;
    g.stroke();
  }
  // Grin.
  g.lineWidth = lw * 0.8;
  g.beginPath();
  g.moveTo(-s * 0.06, s * 0.05);
  g.quadraticCurveTo(0, s * (o.grin ? 0.1 : 0.07), s * 0.07, s * 0.04);
  g.stroke();
  ink(g, lw);
  if (o.disguise) {
    // A fake comb on a band, and a paper beak pushed up on the forehead.
    g.beginPath();
    g.moveTo(-s * 0.07, -s * 0.15);
    g.arc(-s * 0.05, -s * 0.19, s * 0.04, Math.PI * 0.9, Math.PI * 1.9);
    g.arc(s * 0.01, -s * 0.21, s * 0.045, Math.PI * 1.1, Math.PI * 1.95);
    g.arc(s * 0.07, -s * 0.18, s * 0.04, Math.PI * 1.2, Math.PI * 2.2);
    g.lineTo(s * 0.06, -s * 0.15);
    g.closePath();
    g.fillStyle = '#e0352b';
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(-s * 0.2, -s * 0.13);
    g.quadraticCurveTo(0, -s * 0.18, s * 0.2, -s * 0.13);
    g.strokeStyle = '#fff7ea';
    g.lineWidth = lw * 1.2;
    g.stroke();
    ink(g, lw);
    g.beginPath();
    g.moveTo(s * 0.14, s * 0.0);
    g.lineTo(s * 0.3, s * 0.05);
    g.lineTo(s * 0.15, s * 0.08);
    g.closePath();
    g.fillStyle = '#f5a623';
    g.fill();
    g.stroke();
  }
  if (o.boss) {
    // Top hat with a band.
    g.save();
    g.translate(s * 0.02, -s * 0.15);
    g.rotate(0.12);
    ell(g, 0, 0, s * 0.19, s * 0.045);
    g.fillStyle = '#231a24';
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(-s * 0.11, -s * 0.01);
    g.lineTo(-s * 0.1, -s * 0.22);
    g.lineTo(s * 0.1, -s * 0.22);
    g.lineTo(s * 0.11, -s * 0.01);
    g.closePath();
    g.fillStyle = '#2d2230';
    g.fill();
    g.stroke();
    g.fillStyle = '#b8323a';
    g.fillRect(-s * 0.105, -s * 0.07, s * 0.21, s * 0.045);
    g.restore();
  }
  g.restore();
  // Scarf.
  g.beginPath();
  g.moveTo(-s * 0.16, -s * 0.13);
  g.quadraticCurveTo(0, -s * 0.05, s * 0.16, -s * 0.13);
  g.lineTo(s * 0.16, -s * 0.06);
  g.quadraticCurveTo(0, s * 0.02, -s * 0.16, -s * 0.06);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(s * 0.08, -s * 0.06);
  g.lineTo(s * 0.16, s * 0.1);
  g.lineTo(s * 0.04, s * 0.06);
  g.closePath();
  g.fillStyle = darken(color, 0.15);
  g.fill();
  g.stroke();
  g.restore();
}

// ---- Eggs, tunnels and bits ---------------------------------------------------------------------

/** An egg, centred on (x, y), s tall. o: { gold, crack (0..1), shine } */
export function drawEgg(g, x, y, s, o = {}) {
  g.save();
  g.translate(x, y);
  ink(g, Math.max(1, s * 0.05));
  g.beginPath();
  g.moveTo(0, -s * 0.5);
  g.bezierCurveTo(s * 0.36, -s * 0.5, s * 0.42, s * 0.12, s * 0.36, s * 0.24);
  g.bezierCurveTo(s * 0.3, s * 0.44, s * 0.14, s * 0.5, 0, s * 0.5);
  g.bezierCurveTo(-s * 0.14, s * 0.5, -s * 0.3, s * 0.44, -s * 0.36, s * 0.24);
  g.bezierCurveTo(-s * 0.42, s * 0.12, -s * 0.36, -s * 0.5, 0, -s * 0.5);
  const grd = g.createRadialGradient(-s * 0.12, -s * 0.18, s * 0.04, 0, 0, s * 0.55);
  grd.addColorStop(0, o.gold ? '#fff3b0' : '#fffdf6');
  grd.addColorStop(1, o.gold ? '#e9b52c' : '#e9d3a6');
  g.fillStyle = grd;
  g.fill();
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,.8)';
  ell(g, -s * 0.13, -s * 0.2, s * 0.06, s * 0.11, -0.4);
  g.fill();
  // A few speckles.
  g.fillStyle = 'rgba(150,110,60,.35)';
  for (const [a, b] of [[0.12, 0.1], [-0.05, 0.28], [0.2, -0.12], [-0.18, 0.08]]) {
    ell(g, s * a, s * b, s * 0.025, s * 0.02);
    g.fill();
  }
  if (o.crack) {
    g.lineWidth = Math.max(1, s * 0.035);
    g.beginPath();
    g.moveTo(-s * 0.34, -s * 0.02);
    g.lineTo(-s * 0.18, -s * 0.1);
    g.lineTo(-s * 0.06, 0);
    g.lineTo(s * 0.08, -s * 0.1);
    g.lineTo(s * 0.2, 0);
    g.lineTo(s * 0.34, -s * 0.06);
    g.stroke();
  }
  g.restore();
}

/** A little nest of straw, w wide, centred on (x, y). */
export function drawNest(g, x, y, w, seed = 1) {
  g.save();
  g.translate(x, y);
  ink(g, Math.max(1, w * 0.025));
  ell(g, 0, 0, w * 0.5, w * 0.2);
  const grd = g.createLinearGradient(0, -w * 0.2, 0, w * 0.2);
  grd.addColorStop(0, '#f0d27c');
  grd.addColorStop(1, '#b8892f');
  g.fillStyle = grd;
  g.fill();
  g.stroke();
  ell(g, 0, -w * 0.04, w * 0.36, w * 0.1);
  g.fillStyle = '#7a5a22';
  g.fill();
  g.strokeStyle = 'rgba(255,240,190,.7)';
  g.lineWidth = Math.max(1, w * 0.018);
  let r = seed * 9301;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 14; i++) {
    const a = rnd() * Math.PI;
    const xx = (rnd() - 0.5) * w * 0.9;
    const yy = (rnd() - 0.2) * w * 0.25;
    g.beginPath();
    g.moveTo(xx - Math.cos(a) * w * 0.1, yy - Math.sin(a) * w * 0.03);
    g.lineTo(xx + Math.cos(a) * w * 0.1, yy + Math.sin(a) * w * 0.03);
    g.stroke();
  }
  g.restore();
}

/** A paw print, centred on (x, y), s across. */
export function drawPaw(g, x, y, s, color = '#3a2418', rot = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.fillStyle = color;
  ell(g, 0, s * 0.12, s * 0.24, s * 0.2);
  g.fill();
  for (const [a, b] of [[-0.3, -0.12], [-0.11, -0.3], [0.11, -0.3], [0.3, -0.12]]) {
    ell(g, s * a, s * b, s * 0.09, s * 0.12);
    g.fill();
  }
  g.restore();
}

/** A tunnel: a dark hole in a heap of dug earth, with paw prints. s across. */
export function drawTunnel(g, x, y, s, { fresh = 0 } = {}) {
  g.save();
  g.translate(x, y);
  ink(g, Math.max(1, s * 0.04));
  // Dirt heap.
  g.beginPath();
  g.moveTo(-s * 0.5, s * 0.18);
  g.quadraticCurveTo(-s * 0.45, -s * 0.2, -s * 0.1, -s * 0.24);
  g.quadraticCurveTo(s * 0.3, -s * 0.28, s * 0.5, s * 0.18);
  g.closePath();
  const grd = g.createLinearGradient(0, -s * 0.28, 0, s * 0.2);
  grd.addColorStop(0, '#9a6a3e');
  grd.addColorStop(1, '#5a361d');
  g.fillStyle = grd;
  g.fill();
  g.stroke();
  // Hole.
  ell(g, 0, s * 0.08, s * 0.3, s * 0.16);
  const hg = g.createRadialGradient(0, s * 0.12, s * 0.02, 0, s * 0.08, s * 0.3);
  hg.addColorStop(0, '#000000');
  hg.addColorStop(1, '#2a160c');
  g.fillStyle = hg;
  g.fill();
  g.stroke();
  // Pebbles.
  g.fillStyle = '#c99a6a';
  for (const [a, b, r] of [[-0.34, -0.06, 0.035], [0.3, -0.1, 0.03], [0.18, -0.2, 0.025], [-0.18, -0.18, 0.025]]) {
    ell(g, s * a, s * b, s * r, s * r * 0.8);
    g.fill();
  }
  // Two glinting eyes in the dark.
  if (fresh > 0) {
    g.globalAlpha = fresh;
    for (const dx of [-0.06, 0.06]) {
      ell(g, s * dx, s * 0.08, s * 0.03, s * 0.02);
      g.fillStyle = '#ffd23f';
      g.fill();
    }
  }
  g.restore();
}

/** A feather, s long, pointing up (rotate with rot). */
export function drawFeather(g, x, y, s, color = '#fffaf0', rot = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  ink(g, Math.max(1, s * 0.04));
  g.beginPath();
  g.moveTo(0, s * 0.5);
  g.quadraticCurveTo(-s * 0.26, s * 0.05, 0, -s * 0.5);
  g.quadraticCurveTo(s * 0.26, s * 0.05, 0, s * 0.5);
  g.fillStyle = color;
  g.fill();
  g.stroke();
  g.lineWidth = Math.max(1, s * 0.03);
  g.beginPath();
  g.moveTo(0, s * 0.55);
  g.lineTo(0, -s * 0.38);
  g.stroke();
  g.restore();
}

/** A sign on a stick: 'yes' (green, a tick) or 'no' (red, a cross). s tall. */
export function drawVoteSign(g, x, y, s, yes, rot = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  ink(g, Math.max(1.2, s * 0.04));
  g.fillStyle = '#a77b4f';
  g.fillRect(-s * 0.04, -s * 0.05, s * 0.08, s * 0.55);
  g.strokeRect(-s * 0.04, -s * 0.05, s * 0.08, s * 0.55);
  const col = yes ? '#3fa34d' : '#d6423a';
  g.fillStyle = col;
  roundRect(g, -s * 0.4, -s * 0.5, s * 0.8, s * 0.5, s * 0.08);
  g.fill();
  g.stroke();
  g.strokeStyle = CREAM;
  g.lineWidth = s * 0.09;
  g.beginPath();
  if (yes) {
    g.moveTo(-s * 0.16, -s * 0.26);
    g.lineTo(-s * 0.03, -s * 0.13);
    g.lineTo(s * 0.2, -s * 0.38);
  } else {
    g.moveTo(-s * 0.14, -s * 0.38);
    g.lineTo(s * 0.14, -s * 0.12);
    g.moveTo(s * 0.14, -s * 0.38);
    g.lineTo(-s * 0.14, -s * 0.12);
  }
  g.stroke();
  g.restore();
}

/** The Rooster's crown: a big red comb on a gold band. s across. */
export function drawCrown(g, x, y, s) {
  g.save();
  g.translate(x, y);
  ink(g, Math.max(1, s * 0.05));
  g.beginPath();
  g.moveTo(-s * 0.4, s * 0.1);
  g.arc(-s * 0.26, -s * 0.06, s * 0.16, Math.PI * 0.85, Math.PI * 1.9);
  g.arc(0, -s * 0.16, s * 0.18, Math.PI * 1.1, Math.PI * 1.9);
  g.arc(s * 0.26, -s * 0.06, s * 0.16, Math.PI * 1.1, Math.PI * 2.15);
  g.lineTo(s * 0.4, s * 0.1);
  g.closePath();
  g.fillStyle = '#e0352b';
  g.fill();
  g.stroke();
  g.fillStyle = '#f2c14e';
  roundRect(g, -s * 0.44, s * 0.06, s * 0.88, s * 0.2, s * 0.05);
  g.fill();
  g.stroke();
  for (const dx of [-0.25, 0, 0.25]) {
    ell(g, s * dx, s * 0.16, s * 0.04, s * 0.04);
    g.fillStyle = '#b8323a';
    g.fill();
  }
  g.restore();
}

/** The Keeper's big brass key. s long. */
export function drawKey(g, x, y, s, rot = -0.5) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  ink(g, Math.max(1, s * 0.05));
  g.fillStyle = '#e2b13c';
  // Bow.
  g.beginPath();
  g.arc(-s * 0.3, 0, s * 0.18, 0, Math.PI * 2);
  g.arc(-s * 0.3, 0, s * 0.08, 0, Math.PI * 2, true);
  g.fill('evenodd');
  g.stroke();
  g.beginPath();
  g.arc(-s * 0.3, 0, s * 0.08, 0, Math.PI * 2);
  g.stroke();
  // Shaft and bit.
  g.beginPath();
  g.rect(-s * 0.13, -s * 0.045, s * 0.6, s * 0.09);
  g.rect(s * 0.3, s * 0.045, s * 0.07, s * 0.12);
  g.rect(s * 0.4, s * 0.045, s * 0.07, s * 0.08);
  g.fill();
  g.stroke();
  g.restore();
}

/** A power's icon in a round badge: 'peek' | 'sniff' | 'pick' | 'chase' | 'bury' | 'boss'. s across. */
export function drawPower(g, kind, x, y, s, { plain = false } = {}) {
  g.save();
  g.translate(x, y);
  const lw = Math.max(1.2, s * 0.05);
  ink(g, lw);
  if (!plain) {
    ell(g, 0, 0, s * 0.5, s * 0.5);
    const grd = g.createRadialGradient(-s * 0.15, -s * 0.15, s * 0.05, 0, 0, s * 0.5);
    grd.addColorStop(0, '#fff3d6');
    grd.addColorStop(1, '#e6c98f');
    g.fillStyle = grd;
    g.fill();
    g.stroke();
  }
  if (kind === 'peek') {
    // A feed sack with an eye peeking over it.
    g.beginPath();
    g.moveTo(-s * 0.26, -s * 0.05);
    g.quadraticCurveTo(-s * 0.32, s * 0.36, 0, s * 0.36);
    g.quadraticCurveTo(s * 0.32, s * 0.36, s * 0.26, -s * 0.05);
    g.closePath();
    g.fillStyle = '#c9a66b';
    g.fill();
    g.stroke();
    ell(g, 0, -s * 0.16, s * 0.2, s * 0.12);
    g.fillStyle = '#fff';
    g.fill();
    g.stroke();
    ell(g, 0, -s * 0.16, s * 0.07, s * 0.07);
    g.fillStyle = INK;
    g.fill();
  } else if (kind === 'sniff') {
    // A fox nose and sniff lines.
    g.beginPath();
    g.moveTo(-s * 0.3, -s * 0.02);
    g.quadraticCurveTo(0, -s * 0.3, s * 0.12, -s * 0.06);
    g.lineTo(s * 0.12, s * 0.08);
    g.quadraticCurveTo(-s * 0.05, s * 0.22, -s * 0.3, s * 0.12);
    g.closePath();
    g.fillStyle = FOX;
    g.fill();
    g.stroke();
    ell(g, s * 0.12, s * 0.01, s * 0.06, s * 0.07);
    g.fillStyle = INK;
    g.fill();
    g.lineWidth = lw * 0.8;
    for (const k of [-1, 0, 1]) {
      g.beginPath();
      g.moveTo(s * 0.24, k * s * 0.12);
      g.quadraticCurveTo(s * 0.3, k * s * 0.12 - s * 0.05, s * 0.38, k * s * 0.12);
      g.stroke();
    }
  } else if (kind === 'pick') {
    // A weathervane rooster pointing the way.
    g.lineWidth = lw;
    g.beginPath();
    g.moveTo(0, s * 0.38);
    g.lineTo(0, -s * 0.06);
    g.moveTo(-s * 0.32, s * 0.18);
    g.lineTo(s * 0.32, s * 0.18);
    g.stroke();
    g.beginPath();
    g.moveTo(s * 0.32, s * 0.18);
    g.lineTo(s * 0.22, s * 0.1);
    g.lineTo(s * 0.22, s * 0.26);
    g.closePath();
    g.fillStyle = INK;
    g.fill();
    g.beginPath();
    g.moveTo(-s * 0.22, -s * 0.06);
    g.quadraticCurveTo(-s * 0.34, -s * 0.32, -s * 0.1, -s * 0.18);
    g.quadraticCurveTo(-s * 0.02, -s * 0.34, s * 0.14, -s * 0.28);
    g.lineTo(s * 0.26, -s * 0.24);
    g.lineTo(s * 0.14, -s * 0.18);
    g.quadraticCurveTo(s * 0.16, -s * 0.04, -s * 0.02, -s * 0.04);
    g.closePath();
    g.fillStyle = '#3a3a44';
    g.fill();
    g.stroke();
    ell(g, s * 0.08, -s * 0.36, s * 0.05, s * 0.05);
    g.fillStyle = '#e0352b';
    g.fill();
  } else if (kind === 'chase') {
    // A broom sweeping, with a lost feather.
    g.save();
    g.rotate(-0.6);
    g.fillStyle = '#a77b4f';
    g.fillRect(-s * 0.035, -s * 0.42, s * 0.07, s * 0.5);
    g.strokeRect(-s * 0.035, -s * 0.42, s * 0.07, s * 0.5);
    g.beginPath();
    g.moveTo(-s * 0.08, s * 0.06);
    g.lineTo(s * 0.08, s * 0.06);
    g.lineTo(s * 0.18, s * 0.36);
    g.lineTo(-s * 0.18, s * 0.36);
    g.closePath();
    g.fillStyle = STRAW;
    g.fill();
    g.stroke();
    g.restore();
    drawFeather(g, s * 0.22, -s * 0.12, s * 0.28, '#fffaf0', 0.8);
  } else if (kind === 'bury') {
    // A spade in a heap.
    g.fillStyle = '#7a4a2a';
    g.beginPath();
    g.moveTo(-s * 0.34, s * 0.32);
    g.quadraticCurveTo(0, s * 0.02, s * 0.34, s * 0.32);
    g.closePath();
    g.fill();
    g.stroke();
    g.save();
    g.rotate(0.3);
    g.fillStyle = '#a77b4f';
    g.fillRect(-s * 0.03, -s * 0.4, s * 0.06, s * 0.4);
    g.strokeRect(-s * 0.03, -s * 0.4, s * 0.06, s * 0.4);
    g.beginPath();
    g.moveTo(-s * 0.12, 0);
    g.lineTo(s * 0.12, 0);
    g.lineTo(s * 0.1, s * 0.18);
    g.lineTo(0, s * 0.26);
    g.lineTo(-s * 0.1, s * 0.18);
    g.closePath();
    g.fillStyle = '#c9ccd4';
    g.fill();
    g.stroke();
    g.restore();
  } else if (kind === 'boss') {
    g.save();
    g.translate(0, s * 0.05);
    ell(g, 0, s * 0.12, s * 0.34, s * 0.08);
    g.fillStyle = '#231a24';
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(-s * 0.2, s * 0.1);
    g.lineTo(-s * 0.18, -s * 0.3);
    g.lineTo(s * 0.18, -s * 0.3);
    g.lineTo(s * 0.2, s * 0.1);
    g.closePath();
    g.fillStyle = '#2d2230';
    g.fill();
    g.stroke();
    g.fillStyle = '#b8323a';
    g.fillRect(-s * 0.19, -s * 0.02, s * 0.38, s * 0.08);
    g.restore();
  }
  g.restore();
}

// ---- Cards ------------------------------------------------------------------------------------

/** An Egg or Tunnel card, w x h, centred on (x, y). */
export function drawCard(g, kind, x, y, w, h, { rot = 0, glow = null, shadow = true, lift = 0 } = {}) {
  const egg = kind === 'egg';
  g.save();
  g.translate(x, y - lift);
  if (rot) g.rotate(rot);
  cardBody(g, w, h, {
    top: egg ? '#ffe08a' : '#a0683c',
    bottom: egg ? '#e9a93a' : '#4a2a16',
    shadow,
    glow,
    inside(g2, iw, ih) {
      if (egg) {
        // Sun rays.
        g2.fillStyle = 'rgba(255,255,255,.22)';
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          g2.beginPath();
          g2.moveTo(0, -ih * 0.06);
          g2.lineTo(Math.cos(a) * ih, -ih * 0.06 + Math.sin(a) * ih);
          g2.lineTo(Math.cos(a + 0.18) * ih, -ih * 0.06 + Math.sin(a + 0.18) * ih);
          g2.fill();
        }
      } else {
        // Soil layers and pebbles.
        for (let i = 0; i < 5; i++) {
          g2.fillStyle = `rgba(0,0,0,${0.06 + i * 0.03})`;
          g2.fillRect(-iw / 2, -ih / 2 + (ih * i) / 5 + ih * 0.1, iw, ih * 0.08);
        }
        g2.fillStyle = 'rgba(230,190,140,.35)';
        for (const [a, b] of [[-0.3, -0.35], [0.28, -0.2], [-0.22, 0.2], [0.3, 0.32], [0, -0.42]]) {
          ell(g2, iw * a, ih * b, iw * 0.04, iw * 0.03);
          g2.fill();
        }
      }
    },
  });
  if (egg) {
    drawNest(g, 0, h * 0.04, w * 0.66, 3);
    drawEgg(g, 0, -h * 0.06, w * 0.38);
  } else {
    drawTunnel(g, 0, -h * 0.05, w * 0.72, { fresh: 1 });
    drawPaw(g, -w * 0.24, h * 0.16, w * 0.12, 'rgba(20,10,5,.7)', -0.3);
    drawPaw(g, w * 0.2, h * 0.21, w * 0.12, 'rgba(20,10,5,.7)', 0.2);
  }
  const ry = h * 0.36;
  g.fillStyle = egg ? '#8a5a12' : '#2a160c';
  roundRect(g, -w * 0.42, ry - h * 0.065, w * 0.84, h * 0.13, h * 0.03);
  g.fill();
  g.strokeStyle = CREAM;
  g.lineWidth = Math.max(1, w * 0.014);
  g.stroke();
  const label = egg ? 'EGG' : 'TUNNEL';
  outlined(g, label, 0, ry + h * 0.004, { size: Math.min(w * 0.17, (w * 0.78) / (label.length * 0.66)), color: CREAM, stroke: INK, font: SERIF, line: Math.max(2, w * 0.03) });
  g.restore();
}

/** The back of every card: a red barn door with white cross-braces. */
export function drawBack(g, x, y, w, h, { rot = 0, shadow = true } = {}) {
  g.save();
  g.translate(x, y);
  if (rot) g.rotate(rot);
  cardBody(g, w, h, {
    top: '#c0443a',
    bottom: '#6e1c18',
    shadow,
    inside(g2, iw, ih) {
      // Planks.
      g2.strokeStyle = 'rgba(0,0,0,.25)';
      g2.lineWidth = Math.max(1, iw * 0.015);
      for (let i = 1; i < 5; i++) {
        g2.beginPath();
        g2.moveTo(-iw / 2 + (iw * i) / 5, -ih / 2);
        g2.lineTo(-iw / 2 + (iw * i) / 5, ih / 2);
        g2.stroke();
      }
      // White frame and X brace.
      const m = iw * 0.1;
      g2.strokeStyle = '#f3ead6';
      g2.lineWidth = iw * 0.075;
      g2.strokeRect(-iw / 2 + m, -ih / 2 + m, iw - m * 2, ih - m * 2);
      g2.beginPath();
      g2.moveTo(-iw / 2 + m, -ih / 2 + m);
      g2.lineTo(iw / 2 - m, ih / 2 - m);
      g2.moveTo(iw / 2 - m, -ih / 2 + m);
      g2.lineTo(-iw / 2 + m, ih / 2 - m);
      g2.stroke();
    },
  });
  // A horseshoe medallion.
  g.beginPath();
  g.arc(0, 0, w * 0.2, 0, Math.PI * 2);
  g.fillStyle = '#f2c14e';
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1, w * 0.02);
  g.stroke();
  g.beginPath();
  g.arc(0, -w * 0.01, w * 0.11, Math.PI * 0.85, Math.PI * 2.15, false);
  g.strokeStyle = '#6e4a1e';
  g.lineWidth = w * 0.05;
  g.lineCap = 'round';
  g.stroke();
  g.restore();
}

/**
 * A role card: 'hen', 'fox', 'boss'; or a sniff-test card: 'team:hen', 'team:fox'. w x h, centred
 * on (x, y).
 */
export function drawRoleCard(g, role, x, y, w, h) {
  const team = role.startsWith('team:');
  const r = team ? role.slice(5) : role;
  const top = r === 'hen' ? '#ffe39a' : r === 'fox' ? '#ffb06a' : '#e86a5a';
  const bottom = r === 'hen' ? '#e9a93a' : r === 'fox' ? '#c2481e' : '#6e1c28';
  g.save();
  g.translate(x, y);
  cardBody(g, w, h, {
    top,
    bottom,
    inside(g2, iw, ih) {
      // A barn window behind: a sky, hills, the fence.
      g2.fillStyle = 'rgba(255,255,255,.18)';
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        g2.beginPath();
        g2.moveTo(0, -ih * 0.08);
        g2.lineTo(Math.cos(a) * ih, -ih * 0.08 + Math.sin(a) * ih);
        g2.lineTo(Math.cos(a + 0.15) * ih, -ih * 0.08 + Math.sin(a + 0.15) * ih);
        g2.fill();
      }
      g2.fillStyle = r === 'boss' ? 'rgba(40,10,20,.35)' : 'rgba(80,130,50,.55)';
      g2.beginPath();
      g2.moveTo(-iw / 2, ih * 0.22);
      g2.quadraticCurveTo(-iw * 0.1, ih * 0.08, iw / 2, ih * 0.2);
      g2.lineTo(iw / 2, ih / 2);
      g2.lineTo(-iw / 2, ih / 2);
      g2.fill();
      g2.strokeStyle = 'rgba(255,245,220,.55)';
      g2.lineWidth = iw * 0.025;
      for (let i = -3; i <= 3; i++) {
        g2.beginPath();
        g2.moveTo(i * iw * 0.16, ih * 0.13);
        g2.lineTo(i * iw * 0.16, ih * 0.3);
        g2.stroke();
      }
      g2.beginPath();
      g2.moveTo(-iw / 2, ih * 0.18);
      g2.lineTo(iw / 2, ih * 0.18);
      g2.moveTo(-iw / 2, ih * 0.25);
      g2.lineTo(iw / 2, ih * 0.25);
      g2.stroke();
    },
  });
  const sc = h * 0.55;
  if (r === 'hen') drawHen(g, -w * 0.02, -h * 0.04, sc, '#3fa7ff', {});
  else if (team) drawFox(g, 0, -h * 0.04, sc * 0.95, '#3a2418', { grin: true });
  else drawFox(g, 0, -h * 0.02, sc * 0.95, r === 'boss' ? '#f2c14e' : '#3fa7ff', { disguise: r === 'fox', boss: r === 'boss', grin: true });
  const label = team ? (r === 'hen' ? 'HEN TEAM' : 'FOX TEAM') : r === 'hen' ? 'HEN' : r === 'fox' ? 'FOX' : 'BOSS FOX';
  const ry = h * 0.36;
  g.fillStyle = darken(bottom, 0.35);
  roundRect(g, -w * 0.42, ry - h * 0.07, w * 0.84, h * 0.14, h * 0.03);
  g.fill();
  g.strokeStyle = CREAM;
  g.lineWidth = Math.max(1, w * 0.014);
  g.stroke();
  outlined(g, label, 0, ry + h * 0.004, { size: Math.min(w * 0.15, (w * 0.78) / (label.length * 0.62)), color: CREAM, stroke: INK, font: SERIF, line: Math.max(2, w * 0.03) });
  if (r === 'boss' && !team) star(g, w * 0.34, -h * 0.4, w * 0.07, '#f2c14e');
  g.restore();
}

// ---- For the phone's generic `art` support (see "Drawn art" in server/games/index.js) ----------

/** Phone hand card: c.art is 'egg' or 'tunnel'. */
export function drawHandCard(g, c, w, h) {
  drawCard(g, c.art, w / 2, h / 2, w - 4, h - 6, { shadow: false });
}

/** Icons for options and notes: yes, no, egg, tunnel, hen, fox, boss, a power, rooster, keeper. */
export function drawNamed(g, name, x, y, s, color) {
  if (name === 'yes' || name === 'no') return drawVoteSign(g, x, y + s * 0.12, s * 0.9, name === 'yes');
  if (name === 'egg') return drawEgg(g, x, y, s * 0.8);
  if (name === 'tunnel') return drawTunnel(g, x, y, s * 0.95);
  if (name === 'hen') return drawHen(g, x, y - s * 0.02, s * 0.95, color ?? '#3fa7ff');
  if (name === 'fox') return drawFox(g, x, y, s * 0.9, color ?? '#3a2418');
  if (name === 'boss') return drawFox(g, x, y + s * 0.04, s * 0.85, color ?? '#f2c14e', { boss: true });
  if (name === 'rooster') return drawCrown(g, x, y, s * 0.9);
  if (name === 'keeper') return drawKey(g, x, y, s * 0.9);
  drawPower(g, name, x, y, s * 0.95);
}

/** The phone's big card (screen.hero): 'role:<role>' or 'team:<hen|fox>'. */
export function drawHero(g, name, x, y, w, h) {
  drawRoleCard(g, String(name).replace(/^role:/, ''), x, y, w, h);
}
export function drawHeroBack(g, x, y, w, h) {
  drawBack(g, x, y, w, h);
}

export { SERIF, SANS };
