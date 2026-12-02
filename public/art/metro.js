// Drawn art for Peak Hour (server/games/metro.js), in the hand-drawn look Tidewake started: the map
// of Bengaluru (land, lakes, parks, landmarks), the routes and metro cars, stations and their
// names, the line cards and Autos, and trip tickets. The TV renderer (public/tv/games/metro.js)
// and the phones (the `netmap`, cards and hand in public/controller/controller.js) both use it.
//
// Every line also has its own little symbol (a flower, a leaf, a star…), drawn on its cards and
// on its routes' empty slots, so colours never have to be told apart by hue alone.

import { CREAM, INK, SERIF, cardBody, darken, lighten, mix, outlined, rng, roundRect, star } from './cards.js';

export const LINE_COLORS = {
  violet: '#8f5bd8',
  neem: '#3c9a4a',
  champa: '#f0b21c',
  lotus: '#e9679f',
  lake: '#2f84d6',
  gulmohar: '#e0512b',
};
export const LINE_LABELS = { violet: 'Jacaranda', neem: 'Neem', champa: 'Champa', lotus: 'Lotus', lake: 'Lake', gulmohar: 'Gulmohar', auto: 'Auto' };
export const GREY = '#b3a98f';
const AUTO_YELLOW = '#f5c518';
const AUTO_GREEN = '#2f8a3c';
const LAND = '#efe3c2';
const WATER = '#7fc1d9';
const PARK = '#a9cf7e';

// ---- Line symbols ---------------------------------------------------------------------------

/** A line's symbol, centred at x, y in a box of size s, in `ink` (white on the cards). */
export function drawSymbol(g, line, x, y, s, ink = '#fff') {
  g.save();
  g.translate(x, y);
  g.fillStyle = ink;
  g.strokeStyle = ink;
  const r = s / 2;
  if (line === 'violet') {
    // Jacaranda: five round petals.
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      g.beginPath();
      g.arc(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48, r * 0.36, 0, Math.PI * 2);
      g.fill();
    }
  } else if (line === 'neem') {
    // Neem: a pointed leaf with a vein.
    g.rotate(-Math.PI / 4);
    g.beginPath();
    g.moveTo(0, -r);
    g.quadraticCurveTo(r * 0.75, 0, 0, r);
    g.quadraticCurveTo(-r * 0.75, 0, 0, -r);
    g.fill();
  } else if (line === 'champa') {
    star(g, 0, r * 0.06, r, ink, 0.42);
  } else if (line === 'lotus') {
    // Lotus: three upright petals.
    for (const [a, h] of [[-0.55, 0.8], [0, 1], [0.55, 0.8]]) {
      g.save();
      g.translate(0, r * 0.65);
      g.rotate(a);
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(r * 0.45, -r * h * 0.8, 0, -r * h * 1.55);
      g.quadraticCurveTo(-r * 0.45, -r * h * 0.8, 0, 0);
      g.fill();
      g.restore();
    }
  } else if (line === 'lake') {
    // Lake: two waves.
    g.lineWidth = Math.max(1.2, r * 0.26);
    g.lineCap = 'round';
    for (const dy of [-0.32, 0.32]) {
      g.beginPath();
      for (let i = 0; i <= 12; i++) {
        const px = -r + (i / 12) * 2 * r;
        const py = dy * r + Math.sin((i / 12) * Math.PI * 2) * r * 0.22;
        i ? g.lineTo(px, py) : g.moveTo(px, py);
      }
      g.stroke();
    }
  } else if (line === 'gulmohar') {
    // Gulmohar: a round blossom with rays.
    g.beginPath();
    g.arc(0, 0, r * 0.42, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = Math.max(1, r * 0.18);
    g.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      g.beginPath();
      g.moveTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62);
      g.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
      g.stroke();
    }
  }
  g.restore();
}

/** An auto-rickshaw seen from the side, centred at x, y, about s wide. */
export function drawAuto(g, x, y, s, tilt = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  const u = s / 100;
  g.lineJoin = 'round';
  g.lineWidth = Math.max(1.2, 3 * u);
  g.strokeStyle = INK;
  // Canopy (black), body (green below, yellow above).
  g.fillStyle = '#20232a';
  g.beginPath();
  g.moveTo(-40 * u, -6 * u);
  g.lineTo(-36 * u, -36 * u);
  g.quadraticCurveTo(-30 * u, -44 * u, 0, -44 * u);
  g.lineTo(22 * u, -42 * u);
  g.quadraticCurveTo(34 * u, -38 * u, 38 * u, -10 * u);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = AUTO_YELLOW;
  roundRect(g, -44 * u, -12 * u, 88 * u, 22 * u, 8 * u);
  g.fill();
  g.stroke();
  g.fillStyle = AUTO_GREEN;
  roundRect(g, -44 * u, 2 * u, 88 * u, 14 * u, 6 * u);
  g.fill();
  g.stroke();
  // Windscreen and an open side.
  g.fillStyle = '#bfe3f2';
  g.beginPath();
  g.moveTo(22 * u, -38 * u);
  g.lineTo(33 * u, -12 * u);
  g.lineTo(20 * u, -12 * u);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#3a3f4a';
  roundRect(g, -30 * u, -34 * u, 40 * u, 22 * u, 4 * u);
  g.fill();
  // Wheels.
  for (const wx of [-28, 30]) {
    g.fillStyle = INK;
    g.beginPath();
    g.arc(wx * u, 18 * u, 9 * u, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#9aa0aa';
    g.beginPath();
    g.arc(wx * u, 18 * u, 3.5 * u, 0, Math.PI * 2);
    g.fill();
  }
  // Headlight.
  g.fillStyle = '#fff6c0';
  g.beginPath();
  g.arc(42 * u, -4 * u, 4 * u, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** A metro car seen from the side, centred at x, y, w x h, rotated by a, in a player's colour. */
export function drawCar(g, x, y, w, h, a, color) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = 'rgba(0,0,0,.28)';
  roundRect(g, -w / 2 + 1.5, -h / 2 + 2, w, h, h * 0.35);
  g.fill();
  const grd = g.createLinearGradient(0, -h / 2, 0, h / 2);
  grd.addColorStop(0, lighten(color, 0.25));
  grd.addColorStop(1, darken(color, 0.15));
  g.fillStyle = grd;
  roundRect(g, -w / 2, -h / 2, w, h, h * 0.35);
  g.fill();
  g.lineWidth = Math.max(1, h * 0.12);
  g.strokeStyle = INK;
  g.stroke();
  // A row of windows and a stripe.
  const n = Math.max(1, Math.round(w / (h * 0.9)));
  const ww = (w - h * 0.5) / n;
  g.fillStyle = 'rgba(235,248,255,.9)';
  for (let i = 0; i < n; i++) {
    roundRect(g, -w / 2 + h * 0.25 + i * ww + ww * 0.15, -h * 0.28, ww * 0.7, h * 0.3, h * 0.08);
    g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,.55)';
  g.fillRect(-w / 2 + h * 0.2, h * 0.14, w - h * 0.4, Math.max(1, h * 0.08));
  g.restore();
}

// ---- Cards --------------------------------------------------------------------------------

const cardColors = (name) =>
  name === 'auto' ? [AUTO_YELLOW, '#d99a0c'] : name === 'back' ? ['#2c3550', '#151a2a'] : [lighten(LINE_COLORS[name] ?? GREY, 0.12), darken(LINE_COLORS[name] ?? GREY, 0.18)];

/** A line card (or Auto, or the deck's back) centred at x, y, w x h. */
export function drawLineCard(g, name, x, y, w, h, { glow = null, dim = false } = {}) {
  const [top, bottom] = cardColors(name);
  g.save();
  g.translate(x, y);
  if (dim) g.globalAlpha *= 0.4;
  cardBody(g, w, h, {
    top,
    bottom,
    glow,
    inside: (c, iw, ih) => {
      if (name === 'back') {
        // The deck: a little metro map pattern.
        c.strokeStyle = 'rgba(255,255,255,.18)';
        c.lineWidth = Math.max(1.5, w * 0.05);
        const R = rng(7);
        for (let i = 0; i < 4; i++) {
          c.beginPath();
          c.moveTo(-iw / 2, (R() - 0.5) * ih);
          c.lineTo((R() - 0.5) * iw * 0.6, (R() - 0.5) * ih * 0.6);
          c.lineTo(iw / 2, (R() - 0.5) * ih);
          c.stroke();
        }
        outlined(c, 'M', 0, 0, { size: w * 0.5, color: CREAM, font: SERIF });
        return;
      }
      if (name === 'auto') {
        // Black-and-yellow checks along the top and bottom, the auto in the middle.
        c.fillStyle = '#1d1f24';
        const sq = iw / 6;
        for (let i = 0; i < 6; i++) {
          if (i % 2) continue;
          c.fillRect(-iw / 2 + i * sq, -ih / 2, sq, sq * 0.6);
          c.fillRect(-iw / 2 + (i + 1) * sq, ih / 2 - sq * 0.6, sq, sq * 0.6);
        }
        drawAuto(c, 0, -ih * 0.04, iw * 0.92);
        return;
      }
      // A line card: its symbol big, with a track running across.
      c.strokeStyle = 'rgba(255,255,255,.28)';
      c.lineWidth = Math.max(2, w * 0.06);
      c.beginPath();
      c.moveTo(-iw / 2, ih * 0.28);
      c.lineTo(iw / 2, ih * 0.28);
      c.stroke();
      c.lineWidth = Math.max(1, w * 0.025);
      for (let i = -3; i <= 3; i++) {
        c.beginPath();
        c.moveTo(i * iw * 0.16, ih * 0.22);
        c.lineTo(i * iw * 0.16, ih * 0.34);
        c.stroke();
      }
      drawSymbol(c, name, 0, -ih * 0.1, iw * 0.55, 'rgba(255,255,255,.95)');
    },
  });
  // The name along the bottom.
  if (name !== 'back' && h >= 60) {
    outlined(g, LINE_LABELS[name] ?? name, 0, h * 0.36, { size: Math.max(8, w * 0.17), color: '#fff', stroke: 'rgba(0,0,0,.55)', weight: 800 });
  }
  g.restore();
}

/** Tally cards on the phone (your hand): a card with a count badge. */
export function drawCard(g, name, x, y, w, h, count) {
  drawLineCard(g, name, x, y, w, h, { dim: !count });
  if (count) {
    const r = w * 0.24;
    g.fillStyle = CREAM;
    g.beginPath();
    g.arc(x + w / 2 - r * 0.7, y - h / 2 + r * 0.7, r, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = INK;
    g.stroke();
    outlined(g, String(count), x + w / 2 - r * 0.7, y - h / 2 + r * 0.75, { size: r * 1.25, color: INK, stroke: CREAM, line: 1, font: SERIF });
  }
}

/** Phone hand cards (the card stand and the deck). */
export function drawHandCard(g, card, w, h) {
  drawLineCard(g, card.art, w / 2, h / 2, w - 4, h - 4);
}

/** A trip ticket, centred at x, y, w x h: from, to and points. */
export function drawTicket(g, x, y, w, h, from, to, points, { done = false, back = false } = {}) {
  g.save();
  g.translate(x, y);
  cardBody(g, w, h, {
    top: back ? '#3a2d5a' : '#fbf1d6',
    bottom: back ? '#211836' : '#ecd9a8',
    edge: back ? '#c9b8ff' : CREAM,
    inside: (c, iw, ih) => {
      if (back) {
        c.strokeStyle = 'rgba(255,255,255,.15)';
        c.lineWidth = 2;
        c.strokeRect(-iw / 2 + 6, -ih / 2 + 6, iw - 12, ih - 12);
        outlined(c, 'TRIP', 0, 0, { size: w * 0.16, color: CREAM, font: SERIF });
        return;
      }
      // Punched holes and a dashed tear line.
      c.fillStyle = 'rgba(0,0,0,.08)';
      c.fillRect(-iw / 2, -ih / 2, iw, ih * 0.24);
      c.setLineDash([4, 4]);
      c.strokeStyle = 'rgba(80,60,30,.35)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(iw * 0.28, -ih / 2);
      c.lineTo(iw * 0.28, ih / 2);
      c.stroke();
      c.setLineDash([]);
    },
  });
  if (!back) {
    const sz = Math.max(9, h * 0.15);
    g.font = `800 ${sz}px ${SERIF}`;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = '#4a3418';
    g.fillText(fit(g, from, w * 0.66), -w * 0.44, -h * 0.14);
    g.fillText(fit(g, `→ ${to}`, w * 0.66), -w * 0.44, h * 0.18);
    g.font = `900 ${Math.max(8, h * 0.11)}px system-ui, sans-serif`;
    g.fillStyle = 'rgba(74,52,24,.6)';
    g.fillText('TRIP', -w * 0.44, -h * 0.38);
    const cx = w * 0.36;
    g.fillStyle = done ? '#3c9a4a' : '#b8331c';
    g.beginPath();
    g.arc(cx, 0, h * 0.22, 0, Math.PI * 2);
    g.fill();
    outlined(g, String(points), cx, h * 0.015, { size: h * 0.24, color: '#fff', stroke: 'rgba(0,0,0,.4)', font: SERIF });
    if (done) outlined(g, '✓', -w * 0.44 + w * 0.6, -h * 0.38, { size: h * 0.2, color: '#3c9a4a', stroke: CREAM, line: 2 });
  }
  g.restore();
}

function fit(g, str, w) {
  if (g.measureText(str).width <= w) return str;
  let s = str;
  while (s.length > 3 && g.measureText(`${s}…`).width > w) s = s.slice(0, -1);
  return `${s}…`;
}

/** Icons for phone lists and cards: a line, an Auto, or a trip ticket. */
export function drawNamed(g, name, x, y, s) {
  if (name === 'trip' || name === 'tripKeep' || name === 'tripDone') {
    g.save();
    g.translate(x, y);
    g.rotate(-0.12);
    g.fillStyle = name === 'trip' ? '#f6e7bd' : name === 'tripKeep' ? '#fff3c9' : '#d8f3cf';
    roundRect(g, -s * 0.46, -s * 0.3, s * 0.92, s * 0.6, s * 0.08);
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = INK;
    g.stroke();
    g.setLineDash([3, 3]);
    g.beginPath();
    g.moveTo(s * 0.16, -s * 0.3);
    g.lineTo(s * 0.16, s * 0.3);
    g.strokeStyle = 'rgba(0,0,0,.4)';
    g.stroke();
    g.setLineDash([]);
    if (name === 'trip') {
      g.fillStyle = '#b8331c';
      g.beginPath();
      g.arc(-s * 0.15, 0, s * 0.12, 0, Math.PI * 2);
      g.fill();
    } else outlined(g, '✓', -s * 0.14, s * 0.02, { size: s * 0.42, color: name === 'tripDone' ? '#3c9a4a' : '#d6302a', stroke: '#fff', line: 2 });
    g.restore();
    return;
  }
  drawLineCard(g, name, x, y, s * 0.66, s * 0.94);
}

// ---- The map --------------------------------------------------------------------------------
// Everything below takes map units (see server/games/metro-map.js) through X(), Y() and a scale k
// (screen pixels per map unit), so the TV (k ≈ 1) and a phone (k ≈ 0.3) draw the same city.

// Lakes and parks, in map units: [x, y, rx, ry, angle].
const LAKES = [
  [575, 200, 26, 14, 0.3], // Hebbal
  [480, 318, 14, 9, 0], // Sankey Tank
  [752, 392, 18, 12, 0.5], // Ulsoor
  [705, 625, 20, 12, -0.2], // Madiwala
  [770, 607, 13, 9, 0], // Agara
  [905, 618, 46, 20, -0.25], // Bellandur
  [1000, 545, 28, 13, 0.4], // Varthur
  [395, 600, 14, 9, 0.2], // Yediyur
  [710, 160, 16, 10, 0], // Jakkur
];
const PARKS = [
  [618, 445, 30, 22, 0.2], // Cubbon Park
  [592, 560, 26, 20, -0.3], // Lalbagh
  [560, 852, 120, 34, 0], // Bannerghatta forest
  [125, 640, 46, 26, 0.2], // Turahalli woods
  [410, 160, 34, 18, 0.1], // Jalahalli greens
];
// Landmarks drawn by a station on the TV (picture key -> station, offset in map units).
export const LANDMARKS = [
  ['plane', 'airport', -70, 10],
  ['dome', 'cubbon', -10, 46],
  ['glass', 'lalbagh', 22, 40],
  ['bull', 'basavanagudi', -24, 36],
  ['clock', 'majestic', -50, -32],
  ['towers', 'whitefield', -2, -44],
  ['towers', 'ecity', -60, -30],
  ['towers', 'manyata', 34, -34],
  ['tree', 'bannerghatta', 70, 24],
  ['jam', 'silkboard', -40, 30],
];

/** The land, water and green of the city (no stations or routes). W, H: the area to fill, in pixels. */
export function drawBackdrop(g, X, Y, k, W, H) {
  g.save();
  const grd = g.createRadialGradient(W * 0.5, H * 0.45, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
  grd.addColorStop(0, '#f4ead0');
  grd.addColorStop(1, '#dcc99b');
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  // Faint paper speckle.
  const R = rng(11);
  g.fillStyle = 'rgba(120,90,40,.07)';
  for (let i = 0; i < 260; i++) {
    g.beginPath();
    g.arc(R() * W, R() * H, 0.6 + R() * 1.8 * Math.max(0.5, k), 0, Math.PI * 2);
    g.fill();
  }
  // The ring roads, as faint dashed loops.
  g.setLineDash([10 * k, 8 * k]);
  g.strokeStyle = 'rgba(150,120,70,.28)';
  g.lineWidth = Math.max(1, 5 * k);
  g.beginPath();
  g.ellipse(X(600), Y(470), 330 * k, 250 * k, -0.08, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.ellipse(X(580), Y(440), 520 * k, 380 * k, -0.05, 0, Math.PI * 2);
  g.stroke();
  g.setLineDash([]);
  // A river along the west and south (the Vrishabhavathi, loosely).
  g.strokeStyle = WATER;
  g.lineWidth = Math.max(1.5, 6 * k);
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(X(250), Y(120));
  g.bezierCurveTo(X(280), Y(330), X(200), Y(420), X(240), Y(560));
  g.bezierCurveTo(X(270), Y(680), X(170), Y(760), X(120), Y(850));
  g.stroke();
  for (const [x, y, rx, ry, a] of PARKS) blob(g, X(x), Y(y), rx * k, ry * k, a, PARK, darken(PARK, 0.2), k, true);
  for (const [x, y, rx, ry, a] of LAKES) blob(g, X(x), Y(y), rx * k, ry * k, a, WATER, darken(WATER, 0.25), k);
  g.restore();
}

function blob(g, x, y, rx, ry, a, fill, edge, k, trees = false) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.beginPath();
  for (let i = 0; i <= 24; i++) {
    const t = (i / 24) * Math.PI * 2;
    const w = 1 + 0.08 * Math.sin(t * 3 + rx) + 0.05 * Math.cos(t * 5);
    const px = Math.cos(t) * rx * w;
    const py = Math.sin(t) * ry * w;
    i ? g.lineTo(px, py) : g.moveTo(px, py);
  }
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = Math.max(1, 2 * k);
  g.strokeStyle = edge;
  g.stroke();
  if (trees && k > 0.6) {
    const R = rng(Math.round(rx * 13 + ry));
    g.fillStyle = darken(fill, 0.18);
    for (let i = 0; i < Math.round((rx * ry) / 260); i++) {
      const t = R() * Math.PI * 2;
      const d = Math.sqrt(R()) * 0.75;
      g.beginPath();
      g.arc(Math.cos(t) * rx * d, Math.sin(t) * ry * d, 4 * k, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
}

/** A landmark picture, centred at x, y, size s (pixels). */
export function drawLandmark(g, kind, x, y, s) {
  g.save();
  g.translate(x, y);
  g.lineJoin = 'round';
  g.lineWidth = Math.max(1, s * 0.05);
  g.strokeStyle = 'rgba(60,40,20,.75)';
  const fillStroke = (c) => {
    g.fillStyle = c;
    g.fill();
    g.stroke();
  };
  const u = s / 40;
  if (kind === 'plane') {
    g.rotate(-0.5);
    g.beginPath();
    g.moveTo(-18 * u, 0);
    g.quadraticCurveTo(-18 * u, -3 * u, -12 * u, -3 * u);
    g.lineTo(16 * u, -3 * u);
    g.quadraticCurveTo(22 * u, 0, 16 * u, 3 * u);
    g.lineTo(-12 * u, 3 * u);
    g.quadraticCurveTo(-18 * u, 3 * u, -18 * u, 0);
    fillStroke('#f4f6fa');
    g.beginPath();
    g.moveTo(-2 * u, -2 * u);
    g.lineTo(-10 * u, -16 * u);
    g.lineTo(-4 * u, -16 * u);
    g.lineTo(8 * u, -2 * u);
    g.moveTo(-2 * u, 2 * u);
    g.lineTo(-10 * u, 16 * u);
    g.lineTo(-4 * u, 16 * u);
    g.lineTo(8 * u, 2 * u);
    fillStroke('#cfd6e3');
  } else if (kind === 'dome') {
    // A grand domed hall with columns.
    g.beginPath();
    g.rect(-18 * u, -2 * u, 36 * u, 14 * u);
    fillStroke('#e9dcc0');
    g.beginPath();
    g.arc(0, -2 * u, 9 * u, Math.PI, 0);
    fillStroke('#d8c39a');
    g.beginPath();
    g.rect(-1 * u, -16 * u, 2 * u, 5 * u);
    fillStroke('#c79a3a');
    g.strokeStyle = 'rgba(60,40,20,.5)';
    for (let i = -3; i <= 3; i++) {
      g.beginPath();
      g.moveTo(i * 4.5 * u, 1 * u);
      g.lineTo(i * 4.5 * u, 11 * u);
      g.stroke();
    }
  } else if (kind === 'glass') {
    // A glasshouse.
    g.beginPath();
    g.moveTo(-18 * u, 10 * u);
    g.lineTo(-18 * u, 0);
    g.quadraticCurveTo(0, -18 * u, 18 * u, 0);
    g.lineTo(18 * u, 10 * u);
    g.closePath();
    fillStroke('rgba(200,236,246,.9)');
    g.strokeStyle = 'rgba(60,40,20,.4)';
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.moveTo(i * 7 * u, 10 * u);
      g.lineTo(i * 5 * u, -6 * u + Math.abs(i) * 2 * u);
      g.stroke();
    }
  } else if (kind === 'bull') {
    // A resting stone bull.
    g.beginPath();
    g.ellipse(2 * u, 4 * u, 15 * u, 8 * u, 0, 0, Math.PI * 2);
    fillStroke('#8d8a86');
    g.beginPath();
    g.ellipse(-13 * u, -3 * u, 6 * u, 5 * u, -0.3, 0, Math.PI * 2);
    fillStroke('#8d8a86');
    g.beginPath();
    g.ellipse(-2 * u, -4 * u, 6 * u, 4 * u, 0, 0, Math.PI * 2);
    fillStroke('#9c9894');
    g.beginPath();
    g.moveTo(-16 * u, -7 * u);
    g.lineTo(-19 * u, -12 * u);
    g.moveTo(-11 * u, -8 * u);
    g.lineTo(-10 * u, -13 * u);
    g.stroke();
  } else if (kind === 'clock') {
    // A station clock tower.
    g.beginPath();
    g.rect(-6 * u, -16 * u, 12 * u, 28 * u);
    fillStroke('#c9785a');
    g.beginPath();
    g.moveTo(-8 * u, -16 * u);
    g.lineTo(0, -24 * u);
    g.lineTo(8 * u, -16 * u);
    g.closePath();
    fillStroke('#8a4a34');
    g.beginPath();
    g.arc(0, -8 * u, 4 * u, 0, Math.PI * 2);
    fillStroke('#fff8e6');
    g.beginPath();
    g.moveTo(0, -8 * u);
    g.lineTo(0, -11 * u);
    g.moveTo(0, -8 * u);
    g.lineTo(2 * u, -8 * u);
    g.stroke();
  } else if (kind === 'towers') {
    // Glass office towers.
    for (const [bx, bw, bh, c] of [[-14, 9, 22, '#8fb7d8'], [-4, 10, 30, '#a6c8e4'], [7, 9, 18, '#7aa6cc']]) {
      g.beginPath();
      g.rect(bx * u, (12 - bh) * u, bw * u, bh * u);
      fillStroke(c);
      g.fillStyle = 'rgba(255,255,255,.5)';
      for (let yy = 14 - bh; yy < 10; yy += 5) g.fillRect((bx + 2) * u, yy * u, (bw - 4) * u, 1.5 * u);
    }
  } else if (kind === 'tree') {
    g.beginPath();
    g.rect(-2 * u, 2 * u, 4 * u, 12 * u);
    fillStroke('#7a5532');
    for (const [tx, ty, r] of [[-7, -2, 8], [7, -2, 8], [0, -10, 9]]) {
      g.beginPath();
      g.arc(tx * u, ty * u, r * u, 0, Math.PI * 2);
      fillStroke('#5c9e45');
    }
  } else if (kind === 'jam') {
    // A little knot of traffic.
    const cars = [[-12, -4, '#e04b3a'], [2, -6, '#2f84d6'], [-4, 6, '#f0b21c'], [12, 4, '#3c9a4a']];
    for (const [cx, cy, c] of cars) {
      g.beginPath();
      g.roundRect((cx - 6) * u, (cy - 3.5) * u, 12 * u, 7 * u, 2 * u);
      fillStroke(c);
    }
  }
  g.restore();
}

/**
 * A route between two stations (pixel ends), with `len` slots. opts: line (id or 'grey'),
 * owner (a player colour: metro cars fill the slots), hot (you can build it now), selected,
 * lane (-1/0/1: a double route's side), dim, grow (0..1: how many cars have arrived, for the TV).
 */
export function drawRoute(g, x1, y1, x2, y2, len, k, opts = {}) {
  const { line = 'grey', owner = null, hot = false, selected = false, lane = 0, dim = false, grow = 1, symbols = true } = opts;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d;
  const uy = dy / d;
  const off = lane * 9.5 * k;
  const ox = -uy * off;
  const oy = ux * off;
  const inset = 17 * k;
  const ax = x1 + ux * inset + ox;
  const ay = y1 + uy * inset + oy;
  const span = d - inset * 2;
  const step = span / len;
  const gap = Math.min(4 * k, step * 0.12);
  const thick = (lane ? 13 : 15) * k;
  const a = Math.atan2(dy, dx);
  const fill = line === 'grey' ? GREY : LINE_COLORS[line] ?? GREY;
  g.save();
  if (dim) g.globalAlpha *= 0.35;
  if (hot && !selected) {
    // A dark rim round the glow, so it shows on the pale map.
    g.strokeStyle = 'rgba(40,28,14,.75)';
    g.lineWidth = thick + 14 * Math.max(0.6, k);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(ax + ux * span, ay + uy * span);
    g.stroke();
  }
  if (selected || hot) {
    g.strokeStyle = selected ? '#fff36b' : 'rgba(255,255,255,.9)';
    g.lineWidth = thick + (selected ? 20 : 9) * Math.max(0.6, k);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(ax + ux * span, ay + uy * span);
    if (selected) {
      g.shadowColor = '#fff36b';
      g.shadowBlur = 10;
    }
    g.stroke();
    g.shadowBlur = 0;
    if (selected) {
      g.strokeStyle = INK;
      g.lineWidth = thick + 4 * Math.max(0.5, k);
      g.stroke();
    }
  }
  // A built route sits on a dark track bed with sleepers, so cars never look like empty slots.
  if (owner) {
    g.save();
    g.lineCap = 'round';
    g.strokeStyle = '#2a2420';
    g.lineWidth = thick * 1.55;
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(ax + ux * span, ay + uy * span);
    g.stroke();
    g.strokeStyle = 'rgba(200,190,170,.55)';
    g.lineWidth = Math.max(1, 2 * k);
    for (let q = 0; q <= span; q += 9 * k + 2) {
      g.beginPath();
      g.moveTo(ax + ux * q - uy * thick * 0.7, ay + uy * q + ux * thick * 0.7);
      g.lineTo(ax + ux * q + uy * thick * 0.7, ay + uy * q - ux * thick * 0.7);
      g.stroke();
    }
    g.restore();
  }
  for (let i = 0; i < len; i++) {
    const cx = ax + ux * (step * (i + 0.5));
    const cy = ay + uy * (step * (i + 0.5));
    const w = step - gap;
    if (owner) {
      const arrive = Math.max(0, Math.min(1, grow * len - i));
      if (arrive <= 0) {
        slot(g, cx, cy, w, thick, a, fill, line, k, symbols);
        continue;
      }
      const drop = (1 - arrive) * 26 * k;
      g.save();
      g.globalAlpha *= Math.min(1, arrive * 1.5);
      drawCar(g, cx, cy - drop, w, thick * 1.2, a, owner);
      g.restore();
    } else slot(g, cx, cy, w, thick, a, fill, line, k, symbols);
  }
  g.restore();
}

function slot(g, cx, cy, w, h, a, fill, line, k, symbols) {
  g.save();
  g.translate(cx, cy);
  g.rotate(a);
  g.fillStyle = 'rgba(0,0,0,.22)';
  roundRect(g, -w / 2 + 1, -h / 2 + 1.5, w, h, h * 0.3);
  g.fill();
  g.fillStyle = mix(fill, LAND, 0.22);
  roundRect(g, -w / 2, -h / 2, w, h, h * 0.3);
  g.fill();
  g.lineWidth = Math.max(1, 1.5 * k);
  g.strokeStyle = darken(fill, 0.35);
  g.stroke();
  if (symbols && line !== 'grey' && h > 8) {
    g.rotate(-a);
    drawSymbol(g, line, 0, 0, h * 0.62, 'rgba(255,255,255,.85)');
  }
  g.restore();
}

/** A station: a cream disc with a dark ring; `ring` adds a coloured halo (your trip's stations). */
export function drawStation(g, x, y, k, { ring = null, big = false, pulse = 0 } = {}) {
  const r = (big ? 15 : 12) * k;
  g.save();
  if (ring) {
    g.fillStyle = ring;
    g.globalAlpha = 0.35 + 0.25 * pulse;
    g.beginPath();
    g.arc(x, y, r * 1.9, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
    g.lineWidth = Math.max(1.5, 3 * k);
    g.strokeStyle = ring;
    g.beginPath();
    g.arc(x, y, r * 1.55, 0, Math.PI * 2);
    g.stroke();
  }
  g.fillStyle = 'rgba(0,0,0,.25)';
  g.beginPath();
  g.arc(x + 1.5 * k, y + 2.5 * k, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = CREAM;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = Math.max(1.5, 4 * k);
  g.strokeStyle = INK;
  g.stroke();
  g.fillStyle = INK;
  g.beginPath();
  g.arc(x, y, r * 0.38, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** A station's name beside it (side: 'r', 'l', 't', 'b'), in a soft pill so it reads over tracks. */
export function drawStationName(g, x, y, name, side, k, size) {
  const px = size ?? Math.max(8, 19 * k);
  g.save();
  g.font = `800 ${px}px ${SERIF}`;
  const w = g.measureText(name).width;
  const gap = 18 * k + px * 0.2;
  let cx = x;
  let cy = y;
  if (side === 'r') cx = x + gap + w / 2;
  else if (side === 'l') cx = x - gap - w / 2;
  else if (side === 't') cy = y - gap - px * 0.35;
  else cy = y + gap + px * 0.35;
  // Keep the name on the canvas (a phone's map is tight at the edges).
  const room = g.canvas.width / (Math.abs(g.getTransform().a) || 1);
  cx = Math.max(w / 2 + px * 0.4, Math.min(room - w / 2 - px * 0.4, cx));
  g.fillStyle = 'rgba(251,244,224,.88)';
  roundRect(g, cx - w / 2 - px * 0.3, cy - px * 0.62, w + px * 0.6, px * 1.24, px * 0.4);
  g.fill();
  g.lineWidth = Math.max(0.8, px * 0.06);
  g.strokeStyle = 'rgba(90,64,32,.45)';
  g.stroke();
  g.fillStyle = '#2b1d0e';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(name, cx, cy + px * 0.04);
  g.restore();
}

// ---- Phone map hooks (see "netmap" in server/games/index.js) ---------------------------------
export const netBackdrop = (g, X, Y, k, W, H) => drawBackdrop(g, X, Y, k, W, H);
export const netLink = (g, x1, y1, x2, y2, link, k, selected) =>
  drawRoute(g, x1, y1, x2, y2, link.len, k, { line: link.line, owner: link.owner, hot: link.hot, selected, lane: link.lane, symbols: false });
export const netNode = (g, x, y, node, k) => drawStation(g, x, y, k, { ring: node.ring, big: node.id === 'majestic' });
export const netLabel = (g, x, y, node, k) => drawStationName(g, x, y, node.label, node.side, k, Math.max(8, 19 * k));
