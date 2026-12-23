// Shed! art, drawn in code: card faces, the card back and little symbols. Shared by the TV
// renderer (public/tv/games/shed.js) and the phones (screens with art: 'shed'; see "Drawn art" in
// server/games/index.js). The face is Shed!'s own seed-packet card: a band across the top in one of
// four suits (Sun, Leaf, Ember, Moon), each with its symbol and its own pattern, a crimped edge, and
// the number or a drawn action symbol big on the cream below (a hop for Skip, a loop for Reverse,
// two cards trading places for Swap). Wilds band all four suits; Storm +4 is a dark card with a
// storm cloud. The back is a moss-green garden trellis.

import { CREAM, INK, SERIF, darken, lighten, outlined, roundRect } from './cards.js';
import { canvasFont } from '../kit/palette.js';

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
  if (PATTERN[suit]) pattern(g, PATTERN[suit], x - s / 2 + 2, y - s / 2 + 2, s - 4, s - 4, 'rgba(255,246,234,.18)', Math.max(0.3, s / 120));
  g.restore();
  suitIcon(g, suit, x, y, s * 0.62, CREAM);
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

// The seed-packet face: a cream card whose top is a band in the suit's colour (with the suit's own
// pattern and symbol, so colour is never the only cue) and a crimped edge, and the number or action
// drawn big on the cream below. Wilds band all four suits; Storm +4 is a dark card with a storm cloud.
const PATTERN = { sun: 'checks', leaf: 'dots', ember: 'stripes', moon: 'zigzag' };
const PAPER = '#fff6ea';
const STORM_BG = '#2a2236';
const NAME = { skip: 'Skip', reverse: 'Reverse', draw2: 'Draw two', swap: 'Swap', wild: 'Wild', storm: 'Storm' };
const INDEX = { draw2: '+2', storm: '+4' };

/** A suit's pattern over (x, y, w, h), in ink (faint cream on the band). */
function pattern(g, kind, x, y, w, h, ink, k) {
  const s = 14 * k;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.strokeStyle = ink;
  g.fillStyle = ink;
  if (kind === 'checks') {
    for (let yy = y, r = 0; yy < y + h; yy += s, r++) for (let xx = x + (r % 2) * s; xx < x + w; xx += s * 2) g.fillRect(xx, yy, s, s);
  } else if (kind === 'dots') {
    for (let yy = y + s * 0.5, r = 0; yy < y + h + s; yy += s, r++) {
      for (let xx = x + (r % 2 ? s : s * 0.5); xx < x + w + s; xx += s) {
        g.beginPath();
        g.arc(xx, yy, 2.2 * k, 0, Math.PI * 2);
        g.fill();
      }
    }
  } else if (kind === 'stripes') {
    g.lineWidth = 4 * k;
    for (let d = -h; d < w + h; d += s) {
      g.beginPath();
      g.moveTo(x + d, y);
      g.lineTo(x + d + h, y + h);
      g.stroke();
    }
  } else if (kind === 'zigzag') {
    g.lineWidth = 2.4 * k;
    for (let yy = y + s * 0.5; yy < y + h + s; yy += s) {
      g.beginPath();
      for (let xx = x - s, i = 0; xx <= x + w + s; xx += s * 0.5, i++) g.lineTo(xx, yy + (i % 2 ? -s * 0.25 : s * 0.25));
      g.stroke();
    }
  }
  g.restore();
}

/** Display-font text with an ink outline. */
function bold(g, str, x, y, size, fill, line) {
  g.save();
  g.font = canvasFont('display', Math.round(size));
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  if (line) {
    g.strokeStyle = INK;
    g.lineWidth = line;
    g.strokeText(str, x, y);
  }
  g.fillStyle = fill;
  g.fillText(str, x, y);
  g.restore();
}

function goldStar(g, x, y, r, line) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fillStyle = '#c98f1c';
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = line;
  g.lineJoin = 'round';
  g.stroke();
}

function stormCloud(g, x, y, s) {
  g.save();
  g.translate(x, y);
  g.fillStyle = '#c9c3d8';
  g.beginPath();
  g.arc(-s * 0.55, 0, s * 0.45, 0, Math.PI * 2);
  g.arc(0, -s * 0.25, s * 0.6, 0, Math.PI * 2);
  g.arc(s * 0.6, 0, s * 0.45, 0, Math.PI * 2);
  g.fill();
  g.fillRect(-s * 0.95, 0, s * 1.9, s * 0.42);
  g.fillStyle = '#ffe7a0';
  g.beginPath();
  g.moveTo(s * 0.05, s * 0.3);
  g.lineTo(-s * 0.3, s * 1.0);
  g.lineTo(0, s * 0.95);
  g.lineTo(-s * 0.15, s * 1.5);
  g.lineTo(s * 0.35, s * 0.75);
  g.lineTo(s * 0.05, s * 0.8);
  g.lineTo(s * 0.2, s * 0.3);
  g.closePath();
  g.fill();
  g.restore();
}

/**
 * A Shed! card face, w x h, centred on (x, y). card = { kind, value, color? } and hex = its suit
 * colour (null for a Wild). chosen = the suit colour a played Wild was given (a ring round it).
 * t animates the Reverse loop.
 */
export function drawFace(g, card, hex, x, y, w, h, { chosen = null, t = 0, rot = 0, glow = null, shadow = true } = {}) {
  const kind = card?.kind ?? 'number';
  const wild = isWildKind(kind);
  const col = wild ? INK : hex ?? '#888888';
  const suit = wild ? null : suitOf(card?.color) ?? suitOf(hex);
  const r = w * 0.12;
  const band = h * 0.4;
  const paper = kind === 'storm' ? STORM_BG : PAPER;
  const big = h >= 120;
  g.save();
  g.translate(x, y);
  if (rot) g.rotate(rot);
  if (glow) {
    g.save();
    g.shadowColor = glow;
    g.shadowBlur = w * 0.35;
    g.fillStyle = glow;
    roundRect(g, -w / 2, -h / 2, w, h, r);
    g.fill();
    g.restore();
  }
  if (shadow) {
    g.fillStyle = 'rgba(0,0,0,.3)';
    roundRect(g, -w / 2 + w * 0.02, -h / 2 + w * 0.05, w, h, r);
    g.fill();
  }
  roundRect(g, -w / 2, -h / 2, w, h, r);
  g.fillStyle = paper;
  g.fill();
  g.save();
  roundRect(g, -w / 2, -h / 2, w, h, r);
  g.clip();
  // The band: one suit with its pattern, or all four for a Wild.
  if (wild) {
    SUIT_ORDER.forEach((k, i) => {
      g.fillStyle = SUITS[k];
      g.fillRect(-w / 2 + (w / 4) * i, -h / 2, w / 4 + 0.5, band);
    });
  } else {
    g.fillStyle = col;
    g.fillRect(-w / 2, -h / 2, w, band);
    if (suit) pattern(g, PATTERN[suit], -w / 2, -h / 2, w, band, 'rgba(255,246,234,.2)', Math.max(0.3, w / 140));
  }
  g.fillStyle = 'rgba(0,0,0,.14)';
  g.fillRect(-w / 2, -h / 2 + band - h * 0.025, w, h * 0.025);
  // The crimped edge, like a seed packet's.
  g.fillStyle = paper;
  const n = 7;
  for (let i = 0; i < n; i++) {
    g.beginPath();
    g.arc(-w / 2 + (w / n) * (i + 0.5), -h / 2 + band, w / n / 2, Math.PI, Math.PI * 2);
    g.fill();
  }
  // A darker foot along the bottom edge.
  g.fillStyle = 'rgba(0,0,0,.1)';
  g.fillRect(-w / 2, h / 2 - h * 0.035, w, h * 0.035);
  g.restore();
  // Suit symbols on the band, and the corner index.
  if (wild) SUIT_ORDER.forEach((k, i) => suitIcon(g, k, -w / 2 + (w / 4) * (i + 0.5), -h / 2 + band * 0.48, w * 0.2, PAPER, 'rgba(0,0,0,.3)'));
  else if (suit) suitIcon(g, suit, 0, -h / 2 + band * 0.5, w * 0.36, PAPER, 'rgba(0,0,0,.3)');
  if (w >= 56 && !wild) {
    const idx = kind === 'number' ? String(card.value) : INDEX[kind];
    const cx = -w / 2 + w * 0.15;
    const cy = -h / 2 + h * 0.085;
    if (idx) bold(g, idx, cx, cy, w * (idx.length > 1 ? 0.15 : 0.18), PAPER, null);
    else drawSymbol(g, kind, null, cx, cy, w * 0.2, PAPER, { small: true });
  }
  // The big mark on the cream (or the storm's dark) below.
  const my = -h / 2 + band + (h - band) * (big && kind !== 'number' ? 0.42 : 0.5);
  const line = Math.max(2, w * 0.045);
  if (kind === 'number') {
    const str = String(card?.value ?? '?');
    bold(g, str, 0, my + h * 0.02, h * 0.42, col, line);
    if (str === '6' || str === '9') {
      // An underline, so a 6 and a 9 can't be mixed up upside down.
      g.fillStyle = col;
      g.strokeStyle = INK;
      g.lineWidth = Math.max(1, w * 0.02);
      roundRect(g, -w * 0.13, my + h * 0.22, w * 0.26, h * 0.04, h * 0.02);
      g.fill();
      g.stroke();
    }
  } else if (kind === 'draw2') {
    bold(g, '+2', 0, my + h * 0.02, h * 0.32, col, line);
  } else if (kind === 'storm') {
    stormCloud(g, 0, my - h * 0.08, w * 0.24);
  } else if (kind === 'wild') {
    goldStar(g, 0, my, w * 0.3, Math.max(1.5, w * 0.035));
  } else {
    drawSymbol(g, kind, null, 0, my, w * 0.66, col, { t });
  }
  if (big && NAME[kind]) {
    g.save();
    g.font = canvasFont('text', Math.max(18, Math.round(w * 0.14)), 700);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = kind === 'storm' ? '#ffe7a0' : wild ? INK : darken(col, 0.25);
    g.fillText(kind === 'storm' ? 'Storm +4' : NAME[kind], 0, h / 2 - h * 0.09, w * 0.86);
    g.restore();
  } else if (kind === 'storm') {
    bold(g, '+4', 0, h / 2 - h * 0.14, h * 0.2, '#ffe7a0', Math.max(2, w * 0.04));
  }
  // The keyline, then the chosen suit of a played Wild as a ring.
  roundRect(g, -w / 2, -h / 2, w, h, r);
  g.strokeStyle = 'rgba(29,16,32,.55)';
  g.lineWidth = Math.max(1.2, w * 0.018);
  g.stroke();
  if (chosen && wild) {
    roundRect(g, -w / 2 - 5, -h / 2 - 5, w + 10, h + 10, r + 5);
    g.strokeStyle = INK;
    g.lineWidth = Math.max(4, w * 0.07);
    g.stroke();
    g.strokeStyle = lighten(chosen, 0.35);
    g.lineWidth = Math.max(2, w * 0.04);
    g.stroke();
  }
  g.restore();
}

/** The back of a Shed! card: moss green with a cream garden trellis and a sprout on a round badge. */
export function drawBack(g, x, y, w, h, { rot = 0, shadow = true } = {}) {
  const r = w * 0.12;
  g.save();
  g.translate(x, y);
  if (rot) g.rotate(rot);
  if (shadow) {
    g.fillStyle = 'rgba(0,0,0,.3)';
    roundRect(g, -w / 2 + w * 0.02, -h / 2 + w * 0.05, w, h, r);
    g.fill();
  }
  roundRect(g, -w / 2, -h / 2, w, h, r);
  g.fillStyle = '#1f5a3f';
  g.fill();
  const m = w * 0.08;
  g.save();
  roundRect(g, -w / 2 + m, -h / 2 + m, w - m * 2, h - m * 2, r * 0.6);
  g.clip();
  g.fillStyle = '#287052';
  g.fillRect(-w / 2, -h / 2, w, h);
  g.strokeStyle = 'rgba(255,246,234,.45)';
  g.lineWidth = Math.max(1, w * 0.025);
  const step = w * 0.22;
  for (let k = -6; k <= 6; k++) {
    g.beginPath();
    g.moveTo(-w / 2 + k * step, -h / 2);
    g.lineTo(-w / 2 + k * step + h, h / 2);
    g.moveTo(w / 2 - k * step, -h / 2);
    g.lineTo(w / 2 - k * step - h, h / 2);
    g.stroke();
  }
  g.restore();
  g.beginPath();
  g.arc(0, 0, w * 0.25, 0, Math.PI * 2);
  g.fillStyle = PAPER;
  g.fill();
  g.strokeStyle = '#1f5a3f';
  g.lineWidth = Math.max(1, w * 0.03);
  g.stroke();
  g.strokeStyle = '#2f8a5a';
  g.fillStyle = '#2f8a5a';
  g.lineWidth = Math.max(1.2, w * 0.04);
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(0, w * 0.15);
  g.lineTo(0, -w * 0.04);
  g.stroke();
  g.beginPath();
  g.ellipse(-w * 0.07, -w * 0.07, w * 0.08, w * 0.04, -0.6, 0, Math.PI * 2);
  g.ellipse(w * 0.07, -w * 0.09, w * 0.08, w * 0.04, 0.6, 0, Math.PI * 2);
  g.fill();
  roundRect(g, -w / 2, -h / 2, w, h, r);
  g.strokeStyle = 'rgba(29,16,32,.55)';
  g.lineWidth = Math.max(1.2, w * 0.018);
  g.stroke();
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
