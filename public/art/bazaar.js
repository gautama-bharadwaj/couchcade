// Bazaar art, drawn in code: the goods cards, bullock carts, the card back, coins, bonus coins and
// trophies. Shared by the TV renderer (public/tv/games/bazaar.js), the rules pictures
// (public/tv/games/rules/bazaar.js) and the phones (screens with art: 'bazaar'; see "Drawn art" in
// server/games/index.js). The look is Bazaar's own: each good on a coloured card with a lattice
// pattern and a cream arched window, its name on a ribbon, and its current coin in the corner.

import { CREAM, INK, SERIF, SANS, cardBody, darken, lighten, outlined, roundRect, star } from './cards.js';

export const GOOD_COLORS = {
  // Deep tones (kit SEMANTIC suits), so no good looks like a player colour.
  saffron: '#8c2747', // wine
  pearl: '#4a5770', // slate
  indigo: '#27498c', // tide
  silk: '#663585', // plum
  tea: '#1f5c49', // moss
  pepper: '#7d6218', // brass
  cart: '#c99a52',
};
export const GOOD_LABELS = { saffron: 'Saffron', pearl: 'Pearls', indigo: 'Indigo', silk: 'Silk', tea: 'Tea', pepper: 'Pepper', cart: 'Cart' };
export const PRECIOUS = new Set(['saffron', 'pearl', 'indigo']);
export const GOLD = '#f2c14e';

function line(g, w) {
  g.lineWidth = w;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = INK;
}

function blob(g, x, y, r, fill) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  g.stroke();
}

/** A good's picture, centred on (x, y), about s across. */
export function drawGood(g, type, x, y, s) {
  g.save();
  g.translate(x, y);
  const lw = Math.max(1.2, s * 0.035);
  line(g, lw);
  if (type === 'saffron') {
    // A brass bowl heaped with red threads.
    g.beginPath();
    g.ellipse(0, -s * 0.02, s * 0.36, s * 0.2, 0, Math.PI, 0);
    g.fillStyle = '#c8321e';
    g.fill();
    g.stroke();
    g.strokeStyle = '#ff9b5e';
    g.lineWidth = lw * 0.8;
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * 0.9 + i * 0.22;
      g.beginPath();
      g.moveTo(Math.cos(a) * s * 0.1, -s * 0.04 + Math.sin(a) * s * 0.06);
      g.quadraticCurveTo(Math.cos(a) * s * 0.22, -s * 0.1 + Math.sin(a) * s * 0.12, Math.cos(a) * s * 0.3, -s * 0.04 + Math.sin(a) * s * 0.14);
      g.stroke();
    }
    line(g, lw);
    const grd = g.createLinearGradient(0, 0, 0, s * 0.3);
    grd.addColorStop(0, '#f3c763');
    grd.addColorStop(1, '#a8701e');
    g.beginPath();
    g.moveTo(-s * 0.4, -s * 0.02);
    g.quadraticCurveTo(-s * 0.36, s * 0.26, 0, s * 0.28);
    g.quadraticCurveTo(s * 0.36, s * 0.26, s * 0.4, -s * 0.02);
    g.closePath();
    g.fillStyle = grd;
    g.fill();
    g.stroke();
    g.beginPath();
    g.ellipse(0, s * 0.33, s * 0.14, s * 0.05, 0, 0, Math.PI * 2);
    g.fillStyle = '#b8801f';
    g.fill();
    g.stroke();
  } else if (type === 'pearl') {
    // An open shell with three pearls.
    g.beginPath();
    g.moveTo(-s * 0.42, s * 0.06);
    g.quadraticCurveTo(0, s * 0.5, s * 0.42, s * 0.06);
    g.closePath();
    g.fillStyle = '#e9d9c4';
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(-s * 0.4, s * 0.02);
    g.quadraticCurveTo(-s * 0.3, -s * 0.42, 0, -s * 0.4);
    g.quadraticCurveTo(s * 0.3, -s * 0.42, s * 0.4, s * 0.02);
    g.closePath();
    g.fillStyle = '#d7c2a6';
    g.fill();
    g.stroke();
    g.lineWidth = lw * 0.6;
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.moveTo(0, s * 0.0);
      g.lineTo(i * s * 0.15, -s * 0.36 + Math.abs(i) * s * 0.06);
      g.stroke();
    }
    g.lineWidth = lw;
    for (const [px, py, pr] of [[-s * 0.16, s * 0.12, 0.1], [s * 0.04, s * 0.15, 0.12], [s * 0.2, s * 0.1, 0.09]]) {
      const grd = g.createRadialGradient(px - pr * s * 0.4, py - pr * s * 0.4, 1, px, py, pr * s);
      grd.addColorStop(0, '#ffffff');
      grd.addColorStop(1, '#bfc6dc');
      blob(g, px, py, pr * s, grd);
    }
  } else if (type === 'indigo') {
    // Three cakes of indigo dye, stacked.
    const cube = (cx, cy, k) => {
      const a = s * 0.17 * k;
      g.beginPath();
      g.moveTo(cx, cy - a);
      g.lineTo(cx + a * 1.1, cy - a * 0.45);
      g.lineTo(cx, cy + a * 0.1);
      g.lineTo(cx - a * 1.1, cy - a * 0.45);
      g.closePath();
      g.fillStyle = '#7b88e6';
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(cx - a * 1.1, cy - a * 0.45);
      g.lineTo(cx, cy + a * 0.1);
      g.lineTo(cx, cy + a * 1.15);
      g.lineTo(cx - a * 1.1, cy + a * 0.6);
      g.closePath();
      g.fillStyle = '#2c3592';
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(cx + a * 1.1, cy - a * 0.45);
      g.lineTo(cx, cy + a * 0.1);
      g.lineTo(cx, cy + a * 1.15);
      g.lineTo(cx + a * 1.1, cy + a * 0.6);
      g.closePath();
      g.fillStyle = '#1d2470';
      g.fill();
      g.stroke();
    };
    cube(-s * 0.19, s * 0.12, 1);
    cube(s * 0.19, s * 0.12, 1);
    cube(0, -s * 0.12, 1);
  } else if (type === 'silk') {
    // A bolt of cloth with its end draped down.
    g.beginPath();
    g.moveTo(-s * 0.36, -s * 0.12);
    g.lineTo(s * 0.3, -s * 0.12);
    g.lineTo(s * 0.3, s * 0.12);
    g.lineTo(-s * 0.36, s * 0.12);
    g.closePath();
    g.fillStyle = '#e45a9b';
    g.fill();
    g.stroke();
    g.beginPath();
    g.ellipse(s * 0.3, 0, s * 0.07, s * 0.12, 0, 0, Math.PI * 2);
    g.fillStyle = '#f58cbc';
    g.fill();
    g.stroke();
    g.beginPath();
    g.ellipse(s * 0.3, 0, s * 0.025, s * 0.045, 0, 0, Math.PI * 2);
    g.fillStyle = INK;
    g.fill();
    g.beginPath();
    g.moveTo(-s * 0.36, -s * 0.12);
    g.quadraticCurveTo(-s * 0.46, s * 0.1, -s * 0.3, s * 0.4);
    g.lineTo(-s * 0.1, s * 0.36);
    g.quadraticCurveTo(-s * 0.26, s * 0.18, -s * 0.24, s * 0.12);
    g.lineTo(-s * 0.36, s * 0.12);
    g.closePath();
    g.fillStyle = '#c23a7c';
    g.fill();
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.55)';
    g.lineWidth = lw * 0.8;
    g.beginPath();
    g.moveTo(-s * 0.3, -s * 0.06);
    g.lineTo(s * 0.2, -s * 0.06);
    g.stroke();
  } else if (type === 'tea') {
    // Two leaves and a bud on a sprig.
    const leaf = (a, len, fill) => {
      g.save();
      g.rotate(a);
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(len * 0.5, -len * 0.32, len, 0);
      g.quadraticCurveTo(len * 0.5, len * 0.32, 0, 0);
      g.fillStyle = fill;
      g.fill();
      g.stroke();
      g.lineWidth = lw * 0.6;
      g.beginPath();
      g.moveTo(len * 0.1, 0);
      g.lineTo(len * 0.85, 0);
      g.stroke();
      g.restore();
    };
    g.translate(0, s * 0.32);
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(-s * 0.04, -s * 0.3, s * 0.02, -s * 0.56);
    g.stroke();
    g.save();
    g.translate(-s * 0.02, -s * 0.18);
    leaf(-Math.PI * 0.85, s * 0.4, '#5fae45');
    g.restore();
    g.save();
    g.translate(0, -s * 0.32);
    leaf(-Math.PI * 0.18, s * 0.38, '#4a9a36');
    g.restore();
    g.save();
    g.translate(s * 0.02, -s * 0.56);
    leaf(-Math.PI * 0.5, s * 0.18, '#9fd46b');
    g.restore();
  } else if (type === 'pepper') {
    // A burlap sack, open at the top, spilling peppercorns.
    g.beginPath();
    g.moveTo(-s * 0.22, -s * 0.2);
    g.quadraticCurveTo(-s * 0.42, s * 0.05, -s * 0.3, s * 0.34);
    g.quadraticCurveTo(0, s * 0.42, s * 0.3, s * 0.34);
    g.quadraticCurveTo(s * 0.42, s * 0.05, s * 0.22, -s * 0.2);
    g.closePath();
    g.fillStyle = '#c9a26b';
    g.fill();
    g.stroke();
    g.beginPath();
    g.ellipse(0, -s * 0.2, s * 0.24, s * 0.08, 0, 0, Math.PI * 2);
    g.fillStyle = '#2a1a10';
    g.fill();
    g.stroke();
    g.lineWidth = lw * 0.6;
    for (const [px, py] of [[-0.12, -0.24], [-0.02, -0.27], [0.09, -0.23], [0.03, -0.19], [-0.08, -0.18], [0.15, -0.19]]) blob(g, px * s, py * s, s * 0.045, '#4a2c1a');
    for (const [px, py] of [[0.34, 0.38], [0.42, 0.33], [0.27, 0.42]]) blob(g, px * s, py * s, s * 0.04, '#4a2c1a');
    g.strokeStyle = 'rgba(80,50,20,.5)';
    for (let i = -1; i <= 1; i++) {
      g.beginPath();
      g.moveTo(i * s * 0.12, -s * 0.08);
      g.lineTo(i * s * 0.14, s * 0.3);
      g.stroke();
    }
  } else if (type === 'cart') {
    drawCart(g, 0, s * 0.02, s * 1.05);
  }
  g.restore();
}

/** A bullock cart, side on, about s across, centred on (x, y): a humped ox pulling a two-wheeled
 *  cart with an arched hood. blink closes the ox's eye. */
export function drawCart(g, x, y, s, { fill = '#efe3cf', blink = false } = {}) {
  g.save();
  g.translate(x, y);
  const lw = Math.max(1.2, s * 0.028);
  // The shaft, from the cart to the yoke on the ox's neck.
  g.strokeStyle = INK;
  g.lineCap = 'round';
  g.lineWidth = Math.max(2.5, s * 0.05);
  g.beginPath();
  g.moveTo(-s * 0.1, -s * 0.0);
  g.lineTo(s * 0.33, -s * 0.09);
  g.stroke();
  g.strokeStyle = '#8a5a2b';
  g.lineWidth = Math.max(1.2, s * 0.025);
  g.stroke();
  line(g, lw);
  // Ox legs, then the body with its hump.
  g.fillStyle = darken(fill, 0.16);
  for (const lx of [0.07, 0.13, 0.27, 0.33]) {
    roundRect(g, lx * s - s * 0.027, s * 0.02, s * 0.054, s * 0.23, s * 0.015);
    g.fill();
    g.stroke();
  }
  g.beginPath();
  g.moveTo(s * 0.03, s * 0.07);
  g.quadraticCurveTo(-s * 0.0, -s * 0.06, s * 0.1, -s * 0.1);
  g.lineTo(s * 0.21, -s * 0.11);
  g.quadraticCurveTo(s * 0.26, -s * 0.24, s * 0.33, -s * 0.12);
  g.quadraticCurveTo(s * 0.37, -s * 0.09, s * 0.39, -s * 0.07);
  g.lineTo(s * 0.4, s * 0.01);
  g.quadraticCurveTo(s * 0.37, s * 0.12, s * 0.31, s * 0.09);
  g.quadraticCurveTo(s * 0.16, s * 0.11, s * 0.03, s * 0.07);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.stroke();
  // A red cloth with gold dots across its back.
  g.beginPath();
  g.moveTo(s * 0.11, -s * 0.1);
  g.lineTo(s * 0.21, -s * 0.11);
  g.lineTo(s * 0.22, s * 0.04);
  g.lineTo(s * 0.12, s * 0.04);
  g.closePath();
  g.fillStyle = '#b8323a';
  g.fill();
  g.stroke();
  g.fillStyle = GOLD;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.arc(s * (0.135 + i * 0.035), s * 0.04, s * 0.014, 0, Math.PI * 2);
    g.fill();
  }
  // Tail.
  g.beginPath();
  g.moveTo(s * 0.03, -s * 0.05);
  g.quadraticCurveTo(-s * 0.03, s * 0.03, s * 0.0, s * 0.13);
  g.stroke();
  // Horns, then the head, lowered and looking ahead.
  g.strokeStyle = INK;
  g.lineWidth = Math.max(2.5, s * 0.045);
  g.beginPath();
  g.moveTo(s * 0.41, -s * 0.08);
  g.quadraticCurveTo(s * 0.39, -s * 0.17, s * 0.44, -s * 0.22);
  g.stroke();
  g.strokeStyle = '#a5743a';
  g.lineWidth = Math.max(1.2, s * 0.022);
  g.stroke();
  line(g, lw);
  g.save();
  g.translate(s * 0.44, -s * 0.03);
  g.rotate(0.45);
  roundRect(g, -s * 0.05, -s * 0.07, s * 0.1, s * 0.15, s * 0.045);
  g.fillStyle = fill;
  g.fill();
  g.stroke();
  roundRect(g, -s * 0.045, s * 0.03, s * 0.09, s * 0.05, s * 0.025);
  g.fillStyle = '#e9b9a6';
  g.fill();
  g.stroke();
  g.restore();
  // Ear.
  g.beginPath();
  g.ellipse(s * 0.385, -s * 0.06, s * 0.035, s * 0.016, 0.3, 0, Math.PI * 2);
  g.fillStyle = darken(fill, 0.12);
  g.fill();
  g.stroke();
  g.fillStyle = INK;
  if (blink) {
    g.beginPath();
    g.moveTo(s * 0.43, -s * 0.05);
    g.lineTo(s * 0.46, -s * 0.045);
    g.stroke();
  } else {
    g.beginPath();
    g.arc(s * 0.445, -s * 0.05, s * 0.015, 0, Math.PI * 2);
    g.fill();
  }
  // The cart: an arched, striped hood on a wooden bed, and one big spoked wheel.
  g.save();
  g.beginPath();
  g.ellipse(-s * 0.3, -s * 0.03, s * 0.2, s * 0.25, 0, Math.PI, 0);
  g.closePath();
  g.fillStyle = '#d0703a';
  g.fill();
  g.clip();
  g.fillStyle = '#f2c14e';
  for (let i = -2; i <= 2; i++) g.fillRect(-s * 0.3 + i * s * 0.08 - s * 0.012, -s * 0.3, s * 0.024, s * 0.3);
  g.restore();
  g.beginPath();
  g.ellipse(-s * 0.3, -s * 0.03, s * 0.2, s * 0.25, 0, Math.PI, 0);
  g.stroke();
  g.fillStyle = '#b5793c';
  roundRect(g, -s * 0.52, -s * 0.05, s * 0.44, s * 0.07, s * 0.015);
  g.fill();
  g.stroke();
  const wx = -s * 0.3;
  const wy = s * 0.1;
  const wr = s * 0.15;
  g.beginPath();
  g.arc(wx, wy, wr, 0, Math.PI * 2);
  g.fillStyle = '#7a4a22';
  g.fill();
  g.stroke();
  g.beginPath();
  g.arc(wx, wy, wr * 0.76, 0, Math.PI * 2);
  g.fillStyle = 'rgba(0,0,0,.25)';
  g.fill();
  g.strokeStyle = '#e0b878';
  g.lineWidth = Math.max(1, s * 0.022);
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.moveTo(wx, wy);
    g.lineTo(wx + Math.cos(a) * wr * 0.76, wy + Math.sin(a) * wr * 0.76);
  }
  g.stroke();
  line(g, lw);
  g.beginPath();
  g.arc(wx, wy, wr * 0.22, 0, Math.PI * 2);
  g.fillStyle = GOLD;
  g.fill();
  g.stroke();
  g.restore();
}

/** A coin worth `value`, with a ring in the good's colour (color null for plain gold). */
export function drawCoin(g, x, y, r, value, color = null, { dim = false } = {}) {
  g.save();
  g.translate(x, y);
  if (dim) g.globalAlpha *= 0.35;
  g.fillStyle = 'rgba(0,0,0,.3)';
  g.beginPath();
  g.arc(r * 0.06, r * 0.12, r, 0, Math.PI * 2);
  g.fill();
  const grd = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  grd.addColorStop(0, '#fff1b8');
  grd.addColorStop(0.55, '#e2b13f');
  grd.addColorStop(1, '#9a6a12');
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fillStyle = grd;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1, r * 0.09);
  g.stroke();
  g.beginPath();
  g.arc(0, 0, r * 0.74, 0, Math.PI * 2);
  g.fillStyle = color ?? '#c99227';
  g.fill();
  g.strokeStyle = 'rgba(26,20,32,.6)';
  g.lineWidth = Math.max(1, r * 0.05);
  g.stroke();
  // Little dots round the rim.
  g.fillStyle = 'rgba(90,60,10,.6)';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.beginPath();
    g.arc(Math.cos(a) * r * 0.87, Math.sin(a) * r * 0.87, Math.max(0.6, r * 0.04), 0, Math.PI * 2);
    g.fill();
  }
  if (value != null) outlined(g, String(value), 0, r * 0.05, { size: r * 1.05, color: CREAM, stroke: INK, font: SERIF, line: Math.max(2, r * 0.16) });
  g.restore();
}

/** A bonus coin for a set of `size` (3, 4 or 5): purple and eight-sided, its value hidden until shown. */
export function drawBonus(g, x, y, r, size, value = null) {
  g.save();
  g.translate(x, y);
  g.fillStyle = 'rgba(0,0,0,.3)';
  oct(g, r * 0.06, r * 0.12, r);
  g.fill();
  const grd = g.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r);
  grd.addColorStop(0, '#9a6db0');
  grd.addColorStop(1, '#3a1a4a');
  oct(g, 0, 0, r);
  g.fillStyle = grd;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1, r * 0.09);
  g.stroke();
  oct(g, 0, 0, r * 0.76);
  g.strokeStyle = GOLD;
  g.lineWidth = Math.max(1, r * 0.06);
  g.stroke();
  if (value != null) outlined(g, String(value), 0, r * 0.05, { size: r * 1.05, color: GOLD, stroke: INK, font: SERIF, line: Math.max(2, r * 0.16) });
  else {
    // Pips for the set size.
    for (let i = 0; i < size; i++) {
      const a = -Math.PI / 2 + (i / size) * Math.PI * 2;
      star(g, Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42, r * 0.2, GOLD);
    }
  }
  g.restore();
}

function oct(g, x, y, r) {
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + (i / 8) * Math.PI * 2;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
}

/** A gold trophy cup (a round won), about 2r tall; empty = a faint ring where one could go. */
export function drawTrophy(g, x, y, r, filled = true) {
  if (!(r > 0.5)) return; // still popping in
  g.save();
  g.translate(x, y);
  if (!filled) {
    g.setLineDash([r * 0.3, r * 0.25]);
    g.strokeStyle = 'rgba(246,236,210,.4)';
    g.lineWidth = Math.max(1, r * 0.1);
    g.beginPath();
    g.arc(0, 0, r * 0.85, 0, Math.PI * 2);
    g.stroke();
    g.restore();
    return;
  }
  const lw = Math.max(1, r * 0.09);
  line(g, lw);
  // Handles.
  g.strokeStyle = INK;
  g.lineWidth = lw * 2.6;
  g.beginPath();
  g.arc(-r * 0.62, -r * 0.42, r * 0.3, Math.PI * 0.5, Math.PI * 1.5);
  g.moveTo(r * 0.62, -r * 0.72);
  g.arc(r * 0.62, -r * 0.42, r * 0.3, -Math.PI * 0.5, Math.PI * 0.5);
  g.stroke();
  g.strokeStyle = '#e0a52a';
  g.lineWidth = lw * 1.2;
  g.stroke();
  line(g, lw);
  const grd = g.createLinearGradient(-r * 0.7, 0, r * 0.7, 0);
  grd.addColorStop(0, '#fff1b8');
  grd.addColorStop(0.45, GOLD);
  grd.addColorStop(1, '#b07a18');
  g.fillStyle = grd;
  // Base and stem.
  roundRect(g, -r * 0.5, r * 0.62, r, r * 0.26, r * 0.06);
  g.fill();
  g.stroke();
  g.beginPath();
  g.moveTo(-r * 0.12, r * 0.1);
  g.lineTo(r * 0.12, r * 0.1);
  g.lineTo(r * 0.24, r * 0.62);
  g.lineTo(-r * 0.24, r * 0.62);
  g.closePath();
  g.fill();
  g.stroke();
  // Cup.
  g.beginPath();
  g.moveTo(-r * 0.68, -r * 0.8);
  g.lineTo(r * 0.68, -r * 0.8);
  g.quadraticCurveTo(r * 0.66, r * 0.16, 0, r * 0.18);
  g.quadraticCurveTo(-r * 0.66, r * 0.16, -r * 0.68, -r * 0.8);
  g.closePath();
  g.fill();
  g.stroke();
  star(g, 0, -r * 0.34, r * 0.26, '#fff6d8', 0.5);
  g.restore();
}

// ---- Cards --------------------------------------------------------------------------------------

/**
 * A goods (or cart) card, w x h, centred on (x, y). coin = the good's current top coin, shown
 * in the corner (null to leave it out).
 */
export function drawFace(g, type, x, y, w, h, { rot = 0, coin = null, glow = null, shadow = true, lift = 0 } = {}) {
  const col = GOOD_COLORS[type] ?? '#888888';
  g.save();
  g.translate(x, y - lift);
  if (rot) g.rotate(rot);
  cardBody(g, w, h, {
    top: lighten(col, 0.16),
    bottom: darken(col, 0.3),
    shadow,
    glow,
    inside(g2, iw, ih) {
      // A lattice of small diamonds, like a carved screen.
      g2.strokeStyle = 'rgba(255,255,255,.12)';
      g2.lineWidth = Math.max(1, iw * 0.02);
      const step = iw * 0.2;
      for (let i = -8; i <= 8; i++) {
        g2.beginPath();
        g2.moveTo(i * step - ih, -ih / 2);
        g2.lineTo(i * step + ih, ih * 1.5);
        g2.moveTo(i * step + ih, -ih / 2);
        g2.lineTo(i * step - ih, ih * 1.5);
        g2.stroke();
      }
    },
  });
  // The arched window, with the picture in it.
  const aw = w * 0.74;
  const ah = h * 0.6;
  const ax = -aw / 2;
  const ay = -h * 0.36;
  arch(g, ax, ay, aw, ah);
  const grd = g.createLinearGradient(0, ay, 0, ay + ah);
  grd.addColorStop(0, '#fff6df');
  grd.addColorStop(1, '#efdcb2');
  g.fillStyle = grd;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1, w * 0.02);
  g.stroke();
  arch(g, ax + w * 0.04, ay + w * 0.04, aw - w * 0.08, ah - w * 0.06);
  g.strokeStyle = lighten(col, 0.25);
  g.lineWidth = Math.max(1, w * 0.012);
  g.stroke();
  drawGood(g, type, 0, ay + ah * 0.6, w * 0.6);
  // Name ribbon.
  const ry = h * 0.34;
  g.fillStyle = darken(col, 0.45);
  roundRect(g, -w * 0.42, ry - h * 0.065, w * 0.84, h * 0.13, h * 0.03);
  g.fill();
  g.strokeStyle = CREAM;
  g.lineWidth = Math.max(1, w * 0.014);
  g.stroke();
  const label = (GOOD_LABELS[type] ?? '?').toUpperCase();
  outlined(g, label, 0, ry + h * 0.004, { size: Math.min(w * 0.17, (w * 0.78) / (label.length * 0.62)), color: CREAM, stroke: INK, font: SERIF, line: Math.max(2, w * 0.03) });
  if (coin != null) drawCoin(g, -w * 0.33, -h * 0.37, w * 0.15, coin, col);
  if (PRECIOUS.has(type)) {
    // "Sells in twos" mark: two small gems top right.
    for (const k of [0, 1]) gem(g, w * 0.27 + k * w * 0.1, -h * 0.4 + k * w * 0.02, w * 0.055);
  }
  g.restore();
}

function gem(g, x, y, r) {
  g.beginPath();
  g.moveTo(x, y - r);
  g.lineTo(x + r * 0.8, y - r * 0.2);
  g.lineTo(x, y + r);
  g.lineTo(x - r * 0.8, y - r * 0.2);
  g.closePath();
  g.fillStyle = '#ffe9a6';
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1, r * 0.25);
  g.stroke();
}

function arch(g, x, y, w, h) {
  const r = w / 2;
  g.beginPath();
  g.moveTo(x, y + h);
  g.lineTo(x, y + r * 0.9);
  // A pointed (ogee-ish) top.
  g.quadraticCurveTo(x, y + r * 0.15, x + w / 2, y);
  g.quadraticCurveTo(x + w, y + r * 0.15, x + w, y + r * 0.9);
  g.lineTo(x + w, y + h);
  g.closePath();
}

/** The back of a Bazaar card: deep teal tiles of eight-pointed stars and a gold medallion. */
export function drawBack(g, x, y, w, h, { rot = 0, shadow = true } = {}) {
  g.save();
  g.translate(x, y);
  if (rot) g.rotate(rot);
  cardBody(g, w, h, {
    top: '#226b70',
    bottom: '#0c2c33',
    shadow,
    inside(g2, iw, ih) {
      const step = iw * 0.34;
      g2.fillStyle = 'rgba(242,193,78,.16)';
      for (let i = -3; i <= 3; i++) {
        for (let j = -4; j <= 4; j++) {
          const cx = i * step + (j % 2 ? step / 2 : 0);
          const cy = j * step * 0.8;
          star8(g2, cx, cy, step * 0.28);
          g2.fill();
        }
      }
      g2.strokeStyle = 'rgba(246,236,210,.3)';
      g2.lineWidth = Math.max(1, iw * 0.015);
      roundRect(g2, -iw / 2 + iw * 0.08, -ih / 2 + iw * 0.08, iw * 0.84, ih - iw * 0.16, iw * 0.06);
      g2.stroke();
    },
  });
  g.beginPath();
  g.arc(0, 0, w * 0.3, 0, Math.PI * 2);
  g.fillStyle = GOLD;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1, w * 0.02);
  g.stroke();
  g.beginPath();
  g.arc(0, 0, w * 0.24, 0, Math.PI * 2);
  g.fillStyle = '#b8323a';
  g.fill();
  g.stroke();
  drawCart(g, 0, w * 0.02, w * 0.38, { fill: '#f6d79a' });
  g.restore();
}

function star8(g, x, y, r) {
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const rr = i % 2 ? r * 0.55 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
}

/** Your carts as one card: a cart and how many you have, and how many you're giving in a swap. */
export function drawCarts(g, x, y, w, h, count, give = 0) {
  g.save();
  g.translate(x, y);
  cardBody(g, w, h, {
    top: '#e9c88a',
    bottom: '#a8773a',
    shadow: false,
    inside(g2, iw, ih) {
      // A dusty road.
      g2.fillStyle = 'rgba(255,255,255,.16)';
      g2.beginPath();
      g2.moveTo(-iw / 2, ih * 0.25);
      g2.quadraticCurveTo(-iw * 0.1, ih * 0.05, iw / 2, ih * 0.3);
      g2.lineTo(iw / 2, ih / 2);
      g2.lineTo(-iw / 2, ih / 2);
      g2.fill();
    },
  });
  drawCart(g, 0, -h * 0.12, w * 0.78);
  outlined(g, `×${count}`, 0, h * 0.24, { size: w * 0.34, color: CREAM, stroke: INK, font: SERIF, line: Math.max(2, w * 0.05) });
  if (give > 0) {
    g.fillStyle = '#b8323a';
    roundRect(g, -w * 0.42, -h * 0.47, w * 0.84, h * 0.17, h * 0.05);
    g.fill();
    g.strokeStyle = CREAM;
    g.lineWidth = Math.max(1, w * 0.02);
    g.stroke();
    outlined(g, `give ${give}`, 0, -h * 0.385, { size: w * 0.18, color: CREAM, stroke: INK, font: SANS, line: Math.max(2, w * 0.03) });
  }
  g.restore();
}

// ---- For the phone's generic `art` support (see "Drawn art" in server/games/index.js) ----------

/** Phone hand card: c = { art: type | 'carts', coin?, count?, give? } from server/games/bazaar.js. */
export function drawHandCard(g, c, w, h) {
  if (c.art === 'carts') return drawCarts(g, w / 2, h / 2, w - 4, h - 6, c.count ?? 0, c.give ?? 0);
  drawFace(g, c.art, w / 2, h / 2, w - 4, h - 6, { coin: c.coin ?? null, shadow: false });
}

/** 'coin' (a gold coin), or a good's picture by its id. */
export function drawNamed(g, name, x, y, s, color) {
  if (name === 'coin') return drawCoin(g, x, y, s * 0.42, null, color ?? null);
  drawGood(g, name, x, y, s);
}
