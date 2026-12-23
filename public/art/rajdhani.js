// Drawn art for Rajdhani (server/games/rajdhani.js), in the hand-drawn look Tidewake started: the map
// of India (sea, coast, rivers, the Himalaya, landmarks), the routes and train coaches, cities and
// their names, the line cards and Tatkal cards, and trip tickets. The TV renderer
// (public/tv/games/rajdhani.js) and the phones (the `netmap`, cards and hand in
// public/controller/controller.js) both use it.
//
// Every line also has its own little symbol (berries, a pod, a star…), drawn on its cards and
// on its routes' empty slots, so colours never have to be told apart by hue alone.

import { drawMark } from '../kit/pawn.js';
import { seatOf } from '../kit/palette.js';
import { CREAM, INK, SERIF, cardBody, darken, lighten, mix, outlined, rng, roundRect, star } from './cards.js';

export const LINE_COLORS = {
  // Deep kit suit tones, never a player colour (server/games/rajdhani.js LINES match).
  jamun: '#55286a',
  cardamom: '#17473a',
  turmeric: '#8a6a1e',
  rose: '#7a1f3d',
  indigo: '#1f3b73',
  chilli: '#3f4a5c',
};
export const LINE_LABELS = { jamun: 'Jamun', cardamom: 'Cardamom', turmeric: 'Turmeric', rose: 'Rose', indigo: 'Indigo', chilli: 'Chilli', tatkal: 'Tatkal' };
export const GREY = '#b3a98f';
const GOLD = '#f2c14e';
const LAND = '#efe3c2';

// ---- Line symbols ---------------------------------------------------------------------------

/** A line's symbol, centred at x, y in a box of size s, in `ink` (white on the cards). */
export function drawSymbol(g, line, x, y, s, ink = '#fff') {
  g.save();
  g.translate(x, y);
  g.fillStyle = ink;
  g.strokeStyle = ink;
  const r = s / 2;
  if (line === 'jamun') {
    // Jamun: a cluster of berries.
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
      g.beginPath();
      g.arc(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48, r * 0.36, 0, Math.PI * 2);
      g.fill();
    }
  } else if (line === 'cardamom') {
    // Cardamom: a pointed pod.
    g.rotate(-Math.PI / 4);
    g.beginPath();
    g.moveTo(0, -r);
    g.quadraticCurveTo(r * 0.75, 0, 0, r);
    g.quadraticCurveTo(-r * 0.75, 0, 0, -r);
    g.fill();
  } else if (line === 'turmeric') {
    star(g, 0, r * 0.06, r, ink, 0.42);
  } else if (line === 'rose') {
    // Rose: three upright petals.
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
  } else if (line === 'indigo') {
    // Indigo: two ripples in the dye vat.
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
  } else if (line === 'chilli') {
    // Chilli: a hot little sun.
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

/** The Tatkal card's picture: an alarm clock with a lightning bolt, centred at x, y, about s wide. */
export function drawClock(g, x, y, s) {
  g.save();
  g.translate(x, y);
  const r = s * 0.36;
  g.lineWidth = Math.max(1.2, s * 0.04);
  g.strokeStyle = INK;
  // Bells and feet.
  g.fillStyle = '#c23b22';
  for (const sx of [-1, 1]) {
    g.beginPath();
    g.arc(sx * r * 0.7, -r * 0.95, r * 0.32, Math.PI, 0);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(sx * r * 0.6, r * 0.8);
    g.lineTo(sx * r * 0.85, r * 1.15);
    g.stroke();
  }
  g.fillStyle = '#fff8e6';
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    g.beginPath();
    g.moveTo(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78);
    g.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
    g.stroke();
  }
  // Hands at almost ten o'clock (the booking window opens!).
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(-r * 0.45, -r * 0.25);
  g.moveTo(0, 0);
  g.lineTo(r * 0.05, -r * 0.65);
  g.stroke();
  // The bolt.
  g.fillStyle = '#ffd23f';
  g.beginPath();
  g.moveTo(r * 0.75, -r * 0.2);
  g.lineTo(r * 0.3, r * 0.5);
  g.lineTo(r * 0.62, r * 0.45);
  g.lineTo(r * 0.38, r * 1.05);
  g.lineTo(r * 1.0, r * 0.25);
  g.lineTo(r * 0.68, r * 0.3);
  g.lineTo(r * 0.95, -r * 0.2);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

/** A train coach seen from the side, centred at x, y, w x h, rotated by a, in a player's colour. */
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
  name === 'tatkal' ? ['#3a2e40', INK] : name === 'back' ? ['#2c3550', '#151a2a'] : [lighten(LINE_COLORS[name] ?? GREY, 0.12), darken(LINE_COLORS[name] ?? GREY, 0.18)];

/** A line card (or a Tatkal card, or the deck's back) centred at x, y, w x h. */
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
        // The deck: a little rail map pattern.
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
        outlined(c, 'R', 0, 0, { size: w * 0.5, color: CREAM, font: SERIF });
        return;
      }
      if (name === 'tatkal') {
        // A gold card with a dashed ticket edge and the clock.
        c.setLineDash([3, 3]);
        c.strokeStyle = 'rgba(233,220,200,.6)';
        c.lineWidth = Math.max(1, w * 0.03);
        c.strokeRect(-iw / 2 + iw * 0.08, -ih / 2 + iw * 0.08, iw * 0.84, ih - iw * 0.16);
        c.setLineDash([]);
        drawClock(c, 0, -ih * 0.06, iw * 0.95);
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

/** Icons for phone lists and cards: a line, a Tatkal card, or a trip ticket. */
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
// Everything below takes map units (see server/games/rajdhani-map.js) through X(), Y() and a scale k
// (screen pixels per map unit), so the TV (k ≈ 1) and a phone (k ≈ 0.3) draw the same country.
// Coastlines, borders and rivers are kept as [longitude, latitude] and put through the same
// projection the cities were placed with.

const SEA = '#86bfd6';
const NEIGHBOUR = '#d8ceb2';
/** [lon, lat] -> map units (the projection server/games/rajdhani-map.js was laid out with). */
const proj = ([lon, lat]) => [530 + ((lon - 68) * 29.3 + 125 - 530) * 1.2, (35.2 - lat) * 30.5];

// India's outline, roughly, from Kashmir round clockwise.
const INDIA = [
  [73.5, 34.6], [75.0, 35.6], [77.8, 35.5], [78.8, 34.3], [79.0, 32.6], [78.5, 32.0], [79.5, 30.9], [80.3, 30.2], [81.1, 30.0], [83.0, 29.0],
  [84.2, 27.5], [86.0, 27.0], [88.0, 26.7], [88.2, 27.9], [88.8, 27.3], [89.8, 26.8], [92.0, 26.9], [93.8, 27.6], [95.4, 28.3], [96.6, 28.6],
  [97.3, 27.9], [96.1, 27.1], [95.2, 26.6], [94.6, 25.2], [94.2, 23.9], [93.4, 23.0], [92.6, 22.0], [92.3, 23.7], [91.7, 23.0], [91.2, 23.6],
  [91.9, 24.3], [92.4, 25.0], [90.6, 25.2], [89.9, 25.3], [89.8, 26.0], [88.6, 26.4], [88.2, 25.2], [88.8, 24.3], [88.9, 22.9], [89.0, 21.8],
  [88.2, 21.6], [87.0, 21.4], [86.5, 20.5], [85.0, 19.4], [84.1, 18.3], [82.3, 17.0], [81.3, 16.3], [80.3, 15.8], [80.1, 13.5], [79.9, 12.0],
  [79.8, 10.3], [79.2, 10.3], [78.4, 9.2], [77.5, 8.0], [76.6, 8.9], [76.1, 10.3], [75.6, 11.7], [74.8, 12.9], [74.4, 14.6], [73.4, 16.5],
  [72.8, 18.9], [72.8, 20.4], [72.6, 21.4], [72.1, 21.2], [70.8, 20.7], [69.2, 22.3], [70.0, 22.9], [68.8, 23.2], [68.3, 23.6], [68.7, 24.3],
  [70.0, 24.4], [71.0, 24.5], [70.6, 25.7], [70.2, 26.5], [69.5, 27.0], [70.6, 28.0], [71.9, 28.0], [73.4, 29.9], [74.6, 30.9], [74.6, 31.7],
  [75.3, 32.3], [74.6, 32.8], [73.9, 33.4], [73.8, 34.2],
];
// The rest of the mainland around it (drawn plainer): north of the map edge down to the coasts of
// Pakistan in the west and Bangladesh and Myanmar in the east.
const MAINLAND = [
  [55, 45], [105, 45], [105, 14], [97.6, 16.2], [97.2, 17], [94.6, 16], [94.4, 18.5], [93.2, 20.5], [92.3, 21.5], [91.5, 22.6], [90.4, 22.1], [89.0, 21.8],
  [89.0, 21.8], [88.9, 22.9], [88.8, 24.3], [88.2, 25.2], [88.6, 26.4], [89.8, 26.0], [89.9, 25.3], [90.6, 25.2], [92.4, 25.0],
  [91.9, 24.3], [91.2, 23.6], [91.7, 23.0], [92.3, 23.7], [92.6, 22.0], [93.4, 23.0], [94.2, 23.9], [94.6, 25.2], [95.2, 26.6], [96.1, 27.1], [97.3, 27.9],
  [96.6, 28.6], [95.4, 28.3], [93.8, 27.6], [92.0, 26.9], [89.8, 26.8], [88.8, 27.3], [88.2, 27.9], [88.0, 26.7], [86.0, 27.0], [84.2, 27.5], [83.0, 29.0],
  [81.1, 30.0], [80.3, 30.2], [79.5, 30.9], [78.5, 32.0], [79.0, 32.6], [78.8, 34.3], [77.8, 35.5], [75.0, 35.6], [73.5, 34.6], [73.8, 34.2], [73.9, 33.4],
  [74.6, 32.8], [75.3, 32.3], [74.6, 31.7], [74.6, 30.9], [73.4, 29.9], [71.9, 28.0], [70.6, 28.0], [69.5, 27.0], [70.2, 26.5], [70.6, 25.7], [71.0, 24.5],
  [70.0, 24.4], [68.7, 24.3], [68.3, 23.6], [67.0, 24.8], [66.0, 25.4], [55, 25.4],
];
const LANKA = [[79.8, 9.8], [80.3, 9.8], [81.4, 8.5], [81.8, 7.5], [81.3, 6.2], [80.6, 5.9], [80.0, 6.4], [79.8, 7.6], [79.8, 8.8]];
// Rivers, source to sea.
const RIVERS = [
  [[78.2, 30.1], [79.6, 28.0], [80.4, 26.4], [81.9, 25.4], [83.0, 25.3], [85.1, 25.6], [87.3, 25.2], [88.1, 24.4], [88.3, 22.8], [88.1, 21.8]], // Ganga
  [[77.1, 30.6], [77.3, 28.6], [77.9, 27.2], [79.1, 26.2], [81.9, 25.4]], // Yamuna
  [[95.5, 27.8], [94.2, 26.8], [92.7, 26.6], [91.7, 26.2], [90.2, 25.9], [89.8, 25.3]], // Brahmaputra
  [[81.7, 22.7], [80.0, 23.0], [77.8, 22.6], [75.8, 22.2], [73.6, 21.8], [72.7, 21.7]], // Narmada
  [[73.6, 19.9], [75.6, 19.5], [78.2, 18.9], [80.2, 18.0], [81.7, 17.0], [82.3, 16.6]], // Godavari
  [[73.7, 17.9], [75.0, 16.6], [77.4, 16.2], [79.5, 16.4], [80.6, 16.5], [81.1, 15.9]], // Krishna
  [[75.7, 12.4], [76.6, 12.4], [77.6, 11.9], [78.7, 10.9], [79.8, 11.0]], // Kaveri
  [[84.4, 21.5], [82.5, 21.8], [83.9, 21.0], [85.4, 20.5], [86.6, 20.3]], // Mahanadi
];
// The Himalaya: peaks along the northern border; the Thar desert's dunes in the west.
const RANGE = [[74.5, 34.0], [76.5, 33.4], [78.0, 31.6], [80.0, 30.4], [82.0, 29.6], [84.0, 28.6], [86.5, 27.9], [89.0, 27.8], [92.0, 27.5], [94.5, 28.0], [96.2, 28.4]];
const DUNES = [[70.3, 26.3], [71.4, 27.4], [72.2, 26.0], [71.0, 25.3], [72.6, 27.4], [73.3, 28.4]];
// Landmarks drawn by a city on the TV (picture key -> city, offset in map units).
export const LANDMARKS = [
  ['taj', 'agra', 42, 50],
  ['arch', 'mumbai', -50, 30],
  ['bridge', 'kolkata', 6, 44],
  ['minar', 'hyderabad', -10, 44],
  ['palace', 'jaipur', -50, 36],
  ['camel', 'jaisalmer', -16, 40],
  ['gopuram', 'madurai', 46, 6],
  ['boat', 'kochi', -48, 26],
  ['tea', 'darjeeling', -48, 24],
  ['temple', 'amritsar', -44, 22],
];

function poly(g, pts, X, Y) {
  g.beginPath();
  pts.forEach((p, i) => {
    const [x, y] = proj(p);
    i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y));
  });
  g.closePath();
}

/** The sea, the land and its rivers, hills and desert (no cities or routes). W, H: the area to fill, in pixels. */
export function drawBackdrop(g, X, Y, k, W, H) {
  g.save();
  const sea = g.createRadialGradient(W * 0.45, H * 0.6, 40, W * 0.45, H * 0.6, Math.max(W, H) * 0.8);
  sea.addColorStop(0, lighten(SEA, 0.12));
  sea.addColorStop(1, darken(SEA, 0.12));
  g.fillStyle = sea;
  g.fillRect(0, 0, W, H);
  // Little wave marks on the sea.
  const R = rng(11);
  g.strokeStyle = 'rgba(255,255,255,.25)';
  g.lineWidth = Math.max(1, 2 * k);
  for (let i = 0; i < 70; i++) {
    const x = R() * W;
    const y = R() * H;
    g.beginPath();
    g.arc(x, y, 7 * k, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
  }
  // Neighbouring land, then India itself on top with a paper look and a dashed border.
  poly(g, MAINLAND, X, Y);
  g.fillStyle = NEIGHBOUR;
  g.fill();
  poly(g, LANKA, X, Y);
  g.fill();
  g.lineWidth = Math.max(1, 2 * k);
  g.strokeStyle = darken(NEIGHBOUR, 0.25);
  g.stroke();
  poly(g, INDIA, X, Y);
  const land = g.createRadialGradient(X(450), Y(400), 40, X(450), Y(400), 600 * k);
  land.addColorStop(0, '#f6ecd0');
  land.addColorStop(1, '#e6d4a4');
  g.fillStyle = land;
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = 'rgba(120,90,40,.07)';
  for (let i = 0; i < 260; i++) {
    g.beginPath();
    g.arc(R() * W, R() * H, 0.6 + R() * 1.8 * Math.max(0.5, k), 0, Math.PI * 2);
    g.fill();
  }
  // The Thar: soft dune arcs.
  g.strokeStyle = 'rgba(190,140,60,.45)';
  g.lineWidth = Math.max(1, 2.5 * k);
  for (const p of DUNES) {
    const [x, y] = proj(p);
    for (const dx of [-14, 0, 14]) {
      g.beginPath();
      g.arc(X(x + dx), Y(y) + 6 * k, 9 * k, Math.PI * 1.1, Math.PI * 1.9);
      g.stroke();
    }
  }
  g.restore();
  g.lineWidth = Math.max(1.2, 3 * k);
  g.strokeStyle = 'rgba(90,64,32,.65)';
  g.stroke();
  // Rivers.
  g.strokeStyle = darken(SEA, 0.05);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  RIVERS.forEach((r, i) => {
    g.lineWidth = Math.max(1, (i < 3 ? 5 : 3.5) * k);
    g.beginPath();
    r.forEach((p, j) => {
      const [x, y] = proj(p);
      j ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y));
    });
    g.stroke();
  });
  // The Himalaya.
  for (let i = 0; i < RANGE.length - 1; i++) {
    const [x1, y1] = proj(RANGE[i]);
    const [x2, y2] = proj(RANGE[i + 1]);
    for (let q = 0; q < 1; q += 0.34) {
      const x = X(x1 + (x2 - x1) * q);
      const y = Y(y1 + (y2 - y1) * q) + (q === 0.34 ? 5 * k : 0);
      peak(g, x, y, 16 * k);
    }
  }
  // Sea names.
  if (k > 0.6) {
    g.font = `italic 700 ${Math.round(22 * k)}px ${SERIF}`;
    g.fillStyle = 'rgba(255,255,255,.6)';
    g.textAlign = 'center';
    g.fillText('Arabian Sea', X(150), Y(640));
    g.fillText('Bay of Bengal', X(760), Y(640));
    g.font = `italic 700 ${Math.round(18 * k)}px ${SERIF}`;
    g.fillText('Indian Ocean', X(640), Y(840));
  }
  g.restore();
}

function peak(g, x, y, s) {
  g.beginPath();
  g.moveTo(x - s, y + s * 0.6);
  g.lineTo(x, y - s * 0.7);
  g.lineTo(x + s, y + s * 0.6);
  g.closePath();
  g.fillStyle = '#b9a98a';
  g.fill();
  g.beginPath();
  g.moveTo(x - s * 0.35, y - s * 0.15);
  g.lineTo(x, y - s * 0.7);
  g.lineTo(x + s * 0.35, y - s * 0.15);
  g.closePath();
  g.fillStyle = '#ffffff';
  g.fill();
  g.beginPath();
  g.moveTo(x - s, y + s * 0.6);
  g.lineTo(x, y - s * 0.7);
  g.lineTo(x + s, y + s * 0.6);
  g.strokeStyle = 'rgba(80,60,40,.5)';
  g.lineWidth = Math.max(0.8, s * 0.08);
  g.stroke();
}

/** A landmark picture, centred at x, y, size s (pixels). */
export function drawLandmark(g, kind, x, y, s) {
  g.save();
  g.translate(x, y);
  g.lineJoin = 'round';
  g.lineWidth = Math.max(1, s * 0.05);
  g.strokeStyle = 'rgba(60,40,20,.75)';
  const u = s / 40;
  const shape = (fill, draw) => {
    g.beginPath();
    draw();
    g.fillStyle = fill;
    g.fill();
    g.stroke();
  };
  const rect = (x0, y0, w, h, fill) => shape(fill, () => g.rect(x0 * u, y0 * u, w * u, h * u));
  const dome = (cx, cy, r, fill) => shape(fill, () => {
    g.moveTo((cx - r) * u, cy * u);
    g.quadraticCurveTo((cx - r) * u, (cy - r * 1.3) * u, cx * u, (cy - r * 1.7) * u);
    g.quadraticCurveTo((cx + r) * u, (cy - r * 1.3) * u, (cx + r) * u, cy * u);
    g.closePath();
  });
  if (kind === 'taj') {
    // A white domed tomb with four minarets.
    for (const mx of [-17, 15]) rect(mx, -12, 3, 22, '#f4f1ea');
    rect(-11, -2, 22, 12, '#f4f1ea');
    dome(0, -2, 8, '#fbf8f1');
    shape('#e3dccd', () => g.rect(-3 * u, 2 * u, 6 * u, 8 * u));
  } else if (kind === 'arch') {
    // A grand gateway arch by the sea.
    shape('#d9b98a', () => {
      g.rect(-16 * u, -8 * u, 32 * u, 20 * u);
    });
    shape('#86bfd6', () => {
      g.moveTo(-6 * u, 12 * u);
      g.lineTo(-6 * u, 0);
      g.arc(0, 0, 6 * u, Math.PI, 0);
      g.lineTo(6 * u, 12 * u);
      g.closePath();
    });
    for (const tx of [-14, 11]) rect(tx, -16, 3, 8, '#d9b98a');
    rect(-16, -10, 32, 3, '#c9a874');
  } else if (kind === 'bridge') {
    // A steel cantilever bridge over a river.
    g.fillStyle = '#86bfd6';
    g.fillRect(-22 * u, 6 * u, 44 * u, 6 * u);
    g.strokeStyle = '#5c6670';
    g.lineWidth = Math.max(1, 2 * u);
    g.beginPath();
    g.moveTo(-22 * u, 4 * u);
    g.lineTo(22 * u, 4 * u);
    for (const tx of [-10, 10]) {
      g.moveTo(tx * u, 4 * u);
      g.lineTo(tx * u, -12 * u);
      g.moveTo((tx - 10) * u, 4 * u);
      g.lineTo(tx * u, -12 * u);
      g.lineTo((tx + 10) * u, 4 * u);
    }
    g.stroke();
  } else if (kind === 'minar') {
    // A square arch with four tall minarets.
    rect(-12, -6, 24, 16, '#e2cfa6');
    for (const mx of [-14, 11]) {
      rect(mx, -18, 3, 28, '#e2cfa6');
      dome(mx + 1.5, -18, 2.5, '#d4bb88');
    }
    shape('#9c7b4a', () => {
      g.moveTo(-5 * u, 10 * u);
      g.lineTo(-5 * u, 2 * u);
      g.arc(0, 2 * u, 5 * u, Math.PI, 0);
      g.lineTo(5 * u, 10 * u);
      g.closePath();
    });
  } else if (kind === 'palace') {
    // A pink honeycomb palace front.
    shape('#e79a8c', () => {
      g.moveTo(-16 * u, 12 * u);
      g.lineTo(-16 * u, -2 * u);
      g.lineTo(-8 * u, -10 * u);
      g.lineTo(0, -16 * u);
      g.lineTo(8 * u, -10 * u);
      g.lineTo(16 * u, -2 * u);
      g.lineTo(16 * u, 12 * u);
      g.closePath();
    });
    g.fillStyle = 'rgba(255,255,255,.7)';
    for (let r = 0; r < 4; r++) for (let c = -3; c <= 3; c++) if (Math.abs(c) <= 1 + r) g.fillRect((c * 4 - 1) * u, (-9 + r * 5) * u, 2 * u, 3 * u);
  } else if (kind === 'camel') {
    shape('#c89a5a', () => {
      g.ellipse(0, 0, 12 * u, 6 * u, 0, 0, Math.PI * 2);
    });
    shape('#c89a5a', () => g.ellipse(-2 * u, -6 * u, 6 * u, 5 * u, 0, Math.PI, 0));
    g.strokeStyle = '#8a6430';
    g.lineWidth = Math.max(1, 2.5 * u);
    g.beginPath();
    g.moveTo(10 * u, -2 * u);
    g.lineTo(15 * u, -12 * u);
    g.lineTo(19 * u, -11 * u);
    for (const lx of [-8, -3, 4, 8]) {
      g.moveTo(lx * u, 4 * u);
      g.lineTo(lx * u, 14 * u);
    }
    g.stroke();
  } else if (kind === 'gopuram') {
    // A stepped temple tower.
    for (let i = 0; i < 5; i++) rect(-14 + i * 2.5, 10 - i * 6, 28 - i * 5, 6, i % 2 ? '#e0a95a' : '#d4924a');
    dome(0, -20, 3, '#c97a30');
  } else if (kind === 'boat') {
    // A houseboat on the backwaters.
    g.fillStyle = '#86bfd6';
    g.fillRect(-20 * u, 6 * u, 40 * u, 4 * u);
    shape('#7a5230', () => {
      g.moveTo(-20 * u, 2 * u);
      g.quadraticCurveTo(0, 12 * u, 20 * u, 2 * u);
      g.closePath();
    });
    shape('#d8b46a', () => {
      g.moveTo(-12 * u, 2 * u);
      g.quadraticCurveTo(0, -14 * u, 12 * u, 2 * u);
      g.closePath();
    });
  } else if (kind === 'tea') {
    // Tea bushes in rows on a hill.
    shape('#8fbf6a', () => {
      g.moveTo(-20 * u, 10 * u);
      g.quadraticCurveTo(0, -18 * u, 20 * u, 10 * u);
      g.closePath();
    });
    g.fillStyle = '#4f8f3a';
    for (const [tx, ty] of [[-10, 4], [-3, 0], [4, -2], [11, 3], [-6, 7], [2, 6], [9, 8]]) {
      g.beginPath();
      g.arc(tx * u, ty * u, 2.6 * u, 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === 'temple') {
    // A golden temple in a pool.
    g.fillStyle = '#86bfd6';
    g.fillRect(-20 * u, 6 * u, 40 * u, 6 * u);
    rect(-12, -4, 24, 10, '#f0c64a');
    dome(0, -4, 7, '#f5d35c');
    for (const mx of [-10, 10]) dome(mx, -4, 2.5, '#f5d35c');
  }
  g.restore();
}

/**
 * A route between two stations (pixel ends), with `len` slots. opts: line (id or 'grey'),
 * owner (a player colour: train coaches fill the slots), hot (you can build it now), selected,
 * lane (-1/0/1: a double route's side), dim, grow (0..1: how many coaches have arrived, for the TV).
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
  // A built route sits on a dark track bed with sleepers, so coaches never look like empty slots.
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
      if (i % 2 === 0 && k >= 0.8) drawMark(g, seatOf(opts.ownerSeat != null ? { seat: opts.ownerSeat } : owner).mark, cx, cy - drop, thick * 0.34, INK, null);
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
  // Unbuilt slots are hollow: a pale bed, an outline and the symbol in the line's colour (owned coaches are solid).
  g.fillStyle = line === 'grey' ? mix(fill, LAND, 0.35) : mix(fill, LAND, 0.78);
  roundRect(g, -w / 2, -h / 2, w, h, h * 0.3);
  g.fill();
  g.lineWidth = Math.max(1.5, 2.4 * k);
  g.strokeStyle = line === 'grey' ? darken(fill, 0.35) : fill;
  g.stroke();
  if (symbols && line !== 'grey' && h > 8) {
    g.rotate(-a);
    drawSymbol(g, line, 0, 0, h * 0.62, fill);
  }
  g.restore();
}

/** A city: a cream disc with a dark ring; `ring` adds a coloured halo (your trips' cities). */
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

/** A city's name beside it (side: 'r', 'l', 't', 'b'), in a soft pill so it reads over tracks. */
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
export const netNode = (g, x, y, node, k) => drawStation(g, x, y, k, { ring: node.ring, big: node.id === 'delhi' });
export const netLabel = (g, x, y, node, k) => drawStationName(g, x, y, node.label, node.side, k, Math.max(8, 19 * k));
