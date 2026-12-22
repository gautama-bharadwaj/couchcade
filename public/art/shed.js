// Shed! art, drawn in code: card faces, the card back and little symbols. Shared by the TV
// renderer (public/tv/games/shed.js) and the phones (screens with art: 'shed'; see "Drawn art" in
// server/games/index.js). The face is Shed!'s own: a card in one of four suits (Sun, Leaf, Ember,
// Moon), each with its symbol in the corners and a faint watermark of it top and bottom, a
// scalloped cream seal in the middle, and drawn symbols for the action cards (a hop for Skip, a
// loop for Reverse, a fanned pair for +2, two cards trading places for Swap). The Wilds have a
// light cream face showing all four suit symbols, a four-colour pinwheel (Wild) or a fan of four
// cards (Storm +4) on a dark seal.

import { CREAM, INK, SERIF, cardBody, darken, lighten, outlined, roundRect, star } from './cards.js';

/** Suit colours, the same as COLORS in server/games/shed.js. */
export const SUITS = { sun: '#8a6512', leaf: '#1f5f4a', ember: '#8c2440', moon: '#5e2f7a' }; // deep tones, never a player colour
const SUIT_ORDER = ['sun', 'leaf', 'ember', 'moon'];
export const WILD = SUIT_ORDER.map((k) => SUITS[k]);
const isWildKind = (kind) => kind === 'wild' || kind === 'storm';
/** A suit id from a card's `color` (already an id) or a suit colour. */
function suitOf(color) {
  if (!color) return null;
  if (SUITS[color]) return color;
  const hex = color.toLowerCase();
  return SUIT_ORDER.find((k) => SUITS[k] === hex) ?? null;
}

/** A suit's symbol, about s across, centred on (x, y): a sunburst, a leaf, a flame or a crescent. */
export function suitIcon(g, suit, x, y, s, fill, stroke = INK) {
  g.save();
  g.translate(x, y);
  g.fillStyle = fill;
  g.strokeStyle = stroke;
  g.lineWidth = Math.max(1, s * 0.09);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.beginPath();
  if (suit === 'sun') {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = i % 2 ? s * 0.32 : s * 0.5;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
    g.stroke();
  } else if (suit === 'leaf') {
    g.moveTo(0, -s * 0.5);
    g.quadraticCurveTo(s * 0.5, -s * 0.1, 0, s * 0.45);
    g.quadraticCurveTo(-s * 0.5, -s * 0.1, 0, -s * 0.5);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(0, -s * 0.35);
    g.lineTo(0, s * 0.5);
    g.stroke();
  } else if (suit === 'ember') {
    g.moveTo(0, -s * 0.52);
    g.bezierCurveTo(s * 0.15, -s * 0.2, s * 0.42, -s * 0.05, s * 0.36, s * 0.2);
    g.bezierCurveTo(s * 0.3, s * 0.48, -s * 0.3, s * 0.48, -s * 0.36, s * 0.2);
    g.bezierCurveTo(-s * 0.42, -s * 0.02, -s * 0.12, -s * 0.12, 0, -s * 0.52);
    g.fill();
    g.stroke();
  } else if (suit === 'moon') {
    g.arc(0, 0, s * 0.45, Math.PI * 0.35, Math.PI * 1.65);
    g.arc(s * 0.2, -s * 0.02, s * 0.34, Math.PI * 1.5, Math.PI * 0.5, true);
    g.closePath();
    g.fill();
    g.stroke();
  }
  g.restore();
}

/** A suit tile (the phone's suit choice for a Wild): the symbol on a rounded square of its colour. */
export function drawSuitTile(g, suit, x, y, s) {
  const c = SUITS[suit] ?? '#888888';
  g.save();
  g.fillStyle = INK;
  roundRect(g, x - s / 2, y - s / 2, s, s, s * 0.18);
  g.fill();
  g.fillStyle = c;
  roundRect(g, x - s / 2 + 2, y - s / 2 + 2, s - 4, s - 4, s * 0.16);
  g.fill();
  g.restore();
  suitIcon(g, suit, x, y, s * 0.62, CREAM);
}

/** A scalloped seal (a circle with bumps), centred on (x, y). */
function seal(g, x, y, r, fill, stroke) {
  g.beginPath();
  const n = 14;
  for (let i = 0; i <= n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.9 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = Math.max(1, r * 0.05);
    g.stroke();
  }
}

function arrowHead(g, x, y, a, s, fill) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.beginPath();
  g.moveTo(s, 0);
  g.lineTo(-s * 0.6, -s * 0.8);
  g.lineTo(-s * 0.6, s * 0.8);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.restore();
}

/** The four-colour pinwheel of the Wild cards, radius r, turned by `spin` radians. */
export function pinwheel(g, x, y, r, spin = 0, colors = WILD) {
  g.save();
  g.translate(x, y);
  g.rotate(spin);
  for (let i = 0; i < 4; i++) {
    g.save();
    g.rotate((i * Math.PI) / 2);
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(r * 0.15, -r * 0.95, r * 0.75, -r * 0.75);
    g.quadraticCurveTo(r * 0.55, -r * 0.2, 0, 0);
    g.closePath();
    g.fillStyle = colors[i % colors.length];
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = Math.max(1, r * 0.07);
    g.lineJoin = 'round';
    g.stroke();
    g.restore();
  }
  g.beginPath();
  g.arc(0, 0, r * 0.16, 0, Math.PI * 2);
  g.fillStyle = CREAM;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1, r * 0.06);
  g.stroke();
  g.restore();
}

/**
 * A card's symbol centred on (x, y), about s across, in `ink` (the card's colour).
 * kind: number | skip | reverse | draw2 | swap | wild | storm; value: the number.
 */
export function drawSymbol(g, kind, value, x, y, s, ink, { t = 0, small = false } = {}) {
  g.save();
  g.translate(x, y);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const line = Math.max(1.2, s * 0.06);
  if (kind === 'number') {
    const str = String(value ?? '?');
    outlined(g, str, 0, s * 0.04, { size: s * 0.82, color: ink, stroke: INK, font: SERIF, weight: 900, line: Math.max(2, s * 0.08) });
    if (str === '6' || str === '9') {
      g.fillStyle = ink;
      g.strokeStyle = INK;
      g.lineWidth = Math.max(1, s * 0.03);
      roundRect(g, -s * 0.16, s * 0.36, s * 0.32, s * 0.07, s * 0.03);
      g.fill();
      g.stroke();
    }
  } else if (kind === 'skip') {
    // A little pawn, and an arrow hopping right over its head.
    g.fillStyle = ink;
    g.strokeStyle = INK;
    g.lineWidth = line * 0.7;
    g.beginPath();
    g.arc(0, s * 0.02, s * 0.12, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(-s * 0.17, s * 0.38);
    g.quadraticCurveTo(-s * 0.15, s * 0.12, 0, s * 0.12);
    g.quadraticCurveTo(s * 0.15, s * 0.12, s * 0.17, s * 0.38);
    g.closePath();
    g.fill();
    g.stroke();
    g.strokeStyle = INK;
    g.lineWidth = line * 2.2;
    g.beginPath();
    g.moveTo(-s * 0.38, s * 0.3);
    g.quadraticCurveTo(-s * 0.3, -s * 0.48, s * 0.26, -s * 0.12);
    g.stroke();
    g.strokeStyle = ink;
    g.lineWidth = line * 1.3;
    g.stroke();
    arrowHead(g, s * 0.3, -s * 0.07, 0.7, s * 0.13, INK);
    arrowHead(g, s * 0.29, -s * 0.08, 0.7, s * 0.09, ink);
  } else if (kind === 'reverse') {
    // Two arrows chasing each other round a loop.
    g.rotate(-0.5 + t);
    for (const k of [0, Math.PI]) {
      g.save();
      g.rotate(k);
      g.strokeStyle = INK;
      g.lineWidth = line * 2.4;
      g.beginPath();
      g.arc(0, 0, s * 0.3, Math.PI * 0.1, Math.PI * 0.82);
      g.stroke();
      g.strokeStyle = ink;
      g.lineWidth = line * 1.4;
      g.stroke();
      const a = Math.PI * 0.1;
      arrowHead(g, Math.cos(a) * s * 0.3, Math.sin(a) * s * 0.3, a - Math.PI / 2, s * 0.15, INK);
      arrowHead(g, Math.cos(a) * s * 0.3, Math.sin(a) * s * 0.3, a - Math.PI / 2, s * 0.1, ink);
      g.restore();
    }
  } else if (kind === 'swap') {
    // Two cards trading places, with arrows chasing round them.
    for (const k of [-1, 1]) {
      g.save();
      g.translate(k * s * 0.17, k * s * 0.05);
      g.rotate(k * 0.25);
      g.fillStyle = CREAM;
      roundRect(g, -s * 0.15, -s * 0.22, s * 0.3, s * 0.44, s * 0.05);
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = Math.max(1, s * 0.03);
      g.stroke();
      g.fillStyle = ink;
      roundRect(g, -s * 0.11, -s * 0.18, s * 0.22, s * 0.36, s * 0.03);
      g.fill();
      g.restore();
    }
    if (!small) {
      for (const [a0, a1] of [[-2.6, -0.6], [0.55, 2.55]]) {
        g.strokeStyle = INK;
        g.lineWidth = s * 0.11;
        g.beginPath();
        g.arc(0, 0, s * 0.38, a0, a1);
        g.stroke();
        g.strokeStyle = CREAM;
        g.lineWidth = s * 0.055;
        g.stroke();
        arrowHead(g, Math.cos(a1) * s * 0.38, Math.sin(a1) * s * 0.38, a1 + Math.PI / 2, s * 0.1, INK);
      }
    }
  } else if (kind === 'draw2' || kind === 'storm') {
    // A small fan of cards: two in the card's colour, or four in all suit colours for Storm +4.
    const cols = kind === 'storm' ? WILD : [ink, ink];
    const n = cols.length;
    cols.forEach((c, i) => {
      g.save();
      const k = n === 1 ? 0 : i / (n - 1) - 0.5;
      g.translate(k * s * (n > 2 ? 0.5 : 0.34), -s * 0.04 + Math.abs(k) * s * 0.08);
      g.rotate(k * (n > 2 ? 0.9 : 0.6));
      g.fillStyle = CREAM;
      roundRect(g, -s * 0.17, -s * 0.25, s * 0.34, s * 0.5, s * 0.05);
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = Math.max(1, s * 0.03);
      g.stroke();
      g.fillStyle = c;
      roundRect(g, -s * 0.13, -s * 0.21, s * 0.26, s * 0.42, s * 0.035);
      g.fill();
      g.restore();
    });
    if (!small) outlined(g, kind === 'storm' ? '+4' : '+2', 0, s * 0.3, { size: s * 0.36, color: CREAM, stroke: INK, line: Math.max(2, s * 0.07) });
  } else if (kind === 'wild') {
    pinwheel(g, 0, 0, s * 0.42, t);
  }
  g.restore();
}

const SHORT = { skip: null, reverse: null, draw2: '+2', swap: null, wild: null, storm: '+4' };

/**
 * A Shed! card face, w x h, centred on (x, y). card = { kind, value, color? } and hex = its suit
 * colour (null for a Wild). chosen = the suit colour a played Wild was given. t animates the
 * pinwheel / loop.
 */
export function drawFace(g, card, hex, x, y, w, h, { chosen = null, t = 0, rot = 0, glow = null, shadow = true } = {}) {
  const kind = card?.kind ?? 'number';
  const wild = isWildKind(kind);
  const ink = wild ? INK : hex ?? '#888888';
  const suit = wild ? null : suitOf(card?.color) ?? suitOf(hex);
  g.save();
  g.translate(x, y);
  if (rot) g.rotate(rot);
  cardBody(g, w, h, {
    top: wild ? '#fffaf0' : lighten(ink, 0.12),
    bottom: wild ? '#eadfc6' : darken(ink, 0.28),
    shadow,
    glow,
    inside(g2, iw, ih) {
      // Faint diagonal stripes.
      g2.strokeStyle = wild ? 'rgba(120,100,60,.08)' : 'rgba(255,255,255,.1)';
      g2.lineWidth = iw * 0.07;
      for (let i = -6; i <= 6; i++) {
        g2.beginPath();
        g2.moveTo(i * iw * 0.22 - ih, -ih);
        g2.lineTo(i * iw * 0.22 + ih, ih);
        g2.stroke();
      }
      if (wild) {
        // All four suit symbols: two by the top corner mark, two by the bottom one.
        const at = [[0.12, -0.4], [0.34, -0.4], [-0.34, 0.4], [-0.12, 0.4]];
        SUIT_ORDER.forEach((k, i) => suitIcon(g2, k, at[i][0] * iw, at[i][1] * ih, iw * 0.17, SUITS[k]));
      } else if (suit) {
        // A faint watermark of the suit, above and below the seal.
        g2.globalAlpha = 0.18;
        suitIcon(g2, suit, 0, ih * 0.36, iw * 0.3, '#ffffff', 'rgba(0,0,0,0)');
        suitIcon(g2, suit, 0, -ih * 0.36, iw * 0.3, '#ffffff', 'rgba(0,0,0,0)');
        g2.globalAlpha = 1;
      }
    },
  });
  // The seal in the middle.
  const r = w * 0.36;
  seal(g, 0, 0, r, wild ? (chosen ? lighten(chosen, 0.1) : '#2a2638') : CREAM, INK);
  if (chosen && wild) {
    g.beginPath();
    g.arc(0, 0, r * 0.78, 0, Math.PI * 2);
    g.fillStyle = '#211d2e';
    g.fill();
  } else if (!wild) {
    g.beginPath();
    g.arc(0, 0, r * 0.8, 0, Math.PI * 2);
    g.strokeStyle = lighten(ink, 0.35);
    g.lineWidth = Math.max(1, w * 0.012);
    g.stroke();
  }
  drawSymbol(g, kind, card?.value, 0, 0, w * 0.58, wild ? CREAM : ink, { t });
  // Corner marks, top left and (upside down) bottom right.
  for (const flip of [0, Math.PI]) {
    g.save();
    g.rotate(flip);
    const cx = -w / 2 + w * 0.17;
    const cy = -h / 2 + w * 0.19;
    if (kind === 'number') outlined(g, String(card.value), cx, cy, { size: w * 0.2, color: CREAM, stroke: INK, font: SERIF, line: Math.max(2, w * 0.035) });
    else if (SHORT[kind]) outlined(g, SHORT[kind], cx + w * 0.02, cy, { size: w * 0.16, color: wild ? '#fff7dc' : CREAM, stroke: INK, line: Math.max(2, w * 0.03) });
    else if (kind === 'wild') pinwheel(g, cx, cy, w * 0.09);
    else drawSymbol(g, kind, null, cx, cy, w * 0.24, kind === 'swap' ? ink : CREAM, { small: true });
    if (suit) suitIcon(g, suit, cx, cy + w * 0.2, w * 0.13, CREAM);
    g.restore();
  }
  g.restore();
}

/** The back of a Shed! card: deep blue, a sunburst and the name on a gold seal. */
export function drawBack(g, x, y, w, h, { rot = 0, shadow = true } = {}) {
  g.save();
  g.translate(x, y);
  if (rot) g.rotate(rot);
  cardBody(g, w, h, {
    top: '#2b3f73',
    bottom: '#121a36',
    shadow,
    inside(g2, iw, ih) {
      g2.fillStyle = 'rgba(255,255,255,.06)';
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        g2.beginPath();
        g2.moveTo(0, 0);
        g2.arc(0, 0, ih, a, a + Math.PI / 16);
        g2.closePath();
        g2.fill();
      }
      g2.strokeStyle = 'rgba(246,236,210,.25)';
      g2.lineWidth = Math.max(1, iw * 0.015);
      roundRect(g2, -iw / 2 + iw * 0.08, -ih / 2 + iw * 0.08, iw * 0.84, ih - iw * 0.16, iw * 0.06);
      g2.stroke();
    },
  });
  seal(g, 0, 0, w * 0.34, '#f2c14e', INK);
  g.beginPath();
  g.arc(0, 0, w * 0.27, 0, Math.PI * 2);
  g.fillStyle = '#e8484d';
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1, w * 0.015);
  g.stroke();
  g.save();
  g.rotate(-0.22);
  outlined(g, 'SHED!', 0, w * 0.01, { size: w * 0.19, color: CREAM, stroke: INK, font: SERIF, line: Math.max(2, w * 0.035) });
  g.restore();
  star(g, -w * 0.3, -h * 0.34, w * 0.05, '#f2c14e');
  star(g, w * 0.3, h * 0.34, w * 0.05, '#f2c14e');
  g.restore();
}

/** A splat of paint in colour c (the phone's colour choice for a Wild). */
export function drawPaint(g, x, y, s, c) {
  g.save();
  g.translate(x, y);
  const blobs = [[0, 0, 0.3], [0.27, -0.14, 0.12], [-0.25, 0.18, 0.11], [0.12, 0.3, 0.09], [-0.3, -0.2, 0.08], [0.38, 0.2, 0.06], [-0.05, -0.38, 0.07]];
  g.fillStyle = INK;
  for (const [bx, by, br] of blobs) {
    g.beginPath();
    g.arc(bx * s, by * s, br * s + Math.max(1, s * 0.04), 0, Math.PI * 2);
    g.fill();
  }
  const grd = g.createRadialGradient(-s * 0.1, -s * 0.12, s * 0.02, 0, 0, s * 0.45);
  grd.addColorStop(0, lighten(c, 0.3));
  grd.addColorStop(1, darken(c, 0.12));
  g.fillStyle = grd;
  for (const [bx, by, br] of blobs) {
    g.beginPath();
    g.arc(bx * s, by * s, br * s, 0, Math.PI * 2);
    g.fill();
  }
  g.beginPath();
  g.ellipse(-s * 0.1, -s * 0.12, s * 0.1, s * 0.05, -0.6, 0, Math.PI * 2);
  g.fillStyle = 'rgba(255,255,255,.55)';
  g.fill();
  g.restore();
}

// ---- For the phone's generic `art` support (see "Drawn art" in server/games/index.js) ----------

/** Phone hand card: c = { art: kind, label, color } from server/games/shed.js. */
export function drawHandCard(g, c, w, h) {
  drawFace(g, { kind: c.art, value: c.label }, c.color, w / 2, h / 2, w - 4, h - 6, { shadow: false });
}

/**
 * 'paint' (a colour splat), 'suit:<id>' (a suit choice), or a mini card named 'kind' or
 * 'kind:value' (the top card).
 */
export function drawNamed(g, name, x, y, s, c) {
  if (name === 'paint') return drawPaint(g, x, y, s, c ?? '#888888');
  if (name.startsWith('suit:')) return drawSuitTile(g, name.slice(5), x, y, s * 0.9);
  const [kind, value] = name.split(':');
  const wild = isWildKind(kind);
  drawFace(g, { kind, value }, wild ? null : c, x, y, s * 0.68, s * 0.97, { chosen: wild ? c : null, shadow: false });
}
