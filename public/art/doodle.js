// Doodle Post art, in the drawn look of the other games (public/art/cards.js): a post room with
// sketchbook pages, envelopes in each player's colour, pencils, paper slips for guesses, a rubber
// stamp for a match and gold stars for votes. The TV renderer (public/tv/games/doodle.js), its
// rules pictures and the phones (drawNamed) all use it. Drawings themselves are in ./ink.js.

import { CREAM, INK, SERIF, darken, lighten, mix, outlined, rng, roundRect, star } from './cards.js';
import { PAPER, decodeInk, drawInk } from './ink.js';

export { CREAM, INK, SERIF, rng, star, outlined };
export const WALL = '#1b2a33';
export const GOLD = '#ffd27a';

/** The post room wall: deep blue-green with a faint diamond paper, a shelf of pigeonholes, a counter. */
export function drawWall(g, W, H) {
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#20323d');
  grd.addColorStop(1, '#141f26');
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,.035)';
  g.lineWidth = 2;
  for (let x = -H; x < W + H; x += 64) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + H, H);
    g.moveTo(x + H, 0);
    g.lineTo(x, H);
    g.stroke();
  }
  // Scattered doodles on the wall, very faint.
  const r = rng(11);
  g.save();
  g.globalAlpha = 0.06;
  g.strokeStyle = '#fff';
  g.lineWidth = 3;
  g.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const x = r() * W;
    const y = r() * H;
    const s = 18 + r() * 26;
    g.beginPath();
    const k = Math.floor(r() * 4);
    if (k === 0) g.arc(x, y, s / 2, 0, Math.PI * 2);
    else if (k === 1) {
      for (let j = 0; j <= 10; j++) {
        const a = -Math.PI / 2 + (j * Math.PI) / 5;
        g.lineTo(x + Math.cos(a) * (j % 2 ? s / 4 : s / 2), y + Math.sin(a) * (j % 2 ? s / 4 : s / 2));
      }
    } else if (k === 2) {
      g.moveTo(x - s / 2, y);
      for (let j = 0; j <= 8; j++) g.lineTo(x - s / 2 + (j * s) / 8, y + Math.sin(j) * s * 0.2);
    } else {
      g.moveTo(x - s / 2, y + s / 3);
      g.lineTo(x, y - s / 2);
      g.lineTo(x + s / 2, y + s / 3);
      g.closePath();
    }
    g.stroke();
  }
  g.restore();
  // Counter along the bottom.
  const cy = H - 70;
  const wood = g.createLinearGradient(0, cy, 0, H);
  wood.addColorStop(0, '#8a5a34');
  wood.addColorStop(0.15, '#6e4426');
  wood.addColorStop(1, '#3d2514');
  g.fillStyle = wood;
  g.fillRect(0, cy, W, H - cy);
  g.fillStyle = 'rgba(255,230,190,.25)';
  g.fillRect(0, cy, W, 4);
  g.strokeStyle = 'rgba(0,0,0,.2)';
  g.lineWidth = 2;
  for (let x = 140; x < W; x += 260) {
    g.beginPath();
    g.moveTo(x, cy + 8);
    g.lineTo(x, H);
    g.stroke();
  }
}

/**
 * A sketchbook page with its spiral at the top, square, top-left at (x, y), size s.
 * Returns the drawing area { x, y, s } inside the margin.
 */
export function drawPage(g, x, y, s, { tilt = 0, glow = null, shadow = true } = {}) {
  const cx = x + s / 2;
  const cy = y + s / 2;
  g.save();
  g.translate(cx, cy);
  g.rotate(tilt);
  if (glow) {
    g.shadowColor = glow;
    g.shadowBlur = s * 0.12;
  }
  if (shadow) {
    g.fillStyle = 'rgba(0,0,0,.35)';
    roundRect(g, -s / 2 + s * 0.02, -s / 2 + s * 0.035, s, s, s * 0.03);
    g.fill();
  }
  g.shadowBlur = 0;
  g.fillStyle = PAPER;
  roundRect(g, -s / 2, -s / 2, s, s, s * 0.03);
  g.fill();
  // A soft fold of shade at the bottom.
  const sh = g.createLinearGradient(0, s * 0.3, 0, s / 2);
  sh.addColorStop(0, 'rgba(120,90,40,0)');
  sh.addColorStop(1, 'rgba(120,90,40,.12)');
  g.fillStyle = sh;
  g.fillRect(-s / 2, s * 0.3, s, s * 0.2);
  g.strokeStyle = 'rgba(80,60,30,.35)';
  g.lineWidth = Math.max(1, s * 0.006);
  roundRect(g, -s / 2, -s / 2, s, s, s * 0.03);
  g.stroke();
  // Spiral rings.
  const rings = Math.max(5, Math.round(s / 42));
  for (let i = 0; i < rings; i++) {
    const rx = -s / 2 + (s * (i + 0.5)) / rings;
    g.fillStyle = 'rgba(40,30,20,.55)';
    g.beginPath();
    g.arc(rx, -s / 2 + s * 0.035, s * 0.011, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#c9ccd4';
    g.lineWidth = Math.max(1.5, s * 0.01);
    g.beginPath();
    g.ellipse(rx, -s / 2 + s * 0.005, s * 0.012, s * 0.04, 0, Math.PI * 0.95, Math.PI * 2.05);
    g.stroke();
  }
  g.restore();
  const m = s * 0.06;
  return { x: x + m, y: y + m * 1.2, s: s - m * 2 };
}

/** A page with a drawing on it (upTo = how many points to draw, for a drawing that draws itself). */
export function drawSketch(g, strokes, x, y, s, { tilt = 0, upTo = Infinity, glow = null } = {}) {
  const inner = drawPage(g, x, y, s, { tilt, glow });
  g.save();
  g.translate(x + s / 2, y + s / 2);
  g.rotate(tilt);
  g.translate(-(x + s / 2), -(y + s / 2));
  drawInk(g, strokes, inner.x, inner.y, inner.s, upTo);
  g.restore();
  return inner;
}

/** Text that fits a width: the size to use (down to min). */
export function fitSize(g, str, maxW, size, min = 14, weight = 900, font = SERIF) {
  let sz = size;
  for (; sz > min; sz -= 2) {
    g.font = `${weight} ${sz}px ${font}`;
    if (g.measureText(str).width <= maxW) break;
  }
  return sz;
}

/** Up to `max` lines of words that fit maxW at the current font. */
export function wrapText(g, str, maxW, max = 3) {
  const lines = [];
  let line = '';
  for (const word of String(str).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > maxW) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines.slice(0, max);
}

/**
 * A written page: a guess (or the secret word) in big letters on a sketchbook page, with a
 * caption underneath (who wrote it). Square, top-left (x, y), size s.
 */
export function drawWritten(g, text, x, y, s, { tilt = 0, caption = '', color = INK, glow = null, word = false } = {}) {
  drawPage(g, x, y, s, { tilt, glow });
  g.save();
  g.translate(x + s / 2, y + s / 2);
  g.rotate(tilt);
  // Faint ruled lines.
  g.strokeStyle = 'rgba(70,120,170,.18)';
  g.lineWidth = Math.max(1, s * 0.004);
  for (let ly = -s * 0.3; ly < s * 0.45; ly += s * 0.1) {
    g.beginPath();
    g.moveTo(-s * 0.42, ly);
    g.lineTo(s * 0.42, ly);
    g.stroke();
  }
  const str = text ? `“${text}”` : '…no guess…';
  let size = Math.round(s * (word ? 0.13 : 0.12));
  g.font = `italic 900 ${size}px ${SERIF}`;
  let lines = wrapText(g, str, s * 0.8, 3);
  while (lines.length > 2 && size > s * 0.07) {
    size -= 2;
    g.font = `italic 900 ${size}px ${SERIF}`;
    lines = wrapText(g, str, s * 0.8, 3);
  }
  g.fillStyle = text ? '#1f1a2e' : '#9a8f7a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const lh = size * 1.12;
  lines.forEach((l, i) => g.fillText(l, 0, -s * 0.04 + (i - (lines.length - 1) / 2) * lh));
  if (caption) {
    g.font = `800 ${Math.round(s * 0.055)}px system-ui, -apple-system, sans-serif`;
    g.fillStyle = color;
    g.fillText(caption, 0, s * 0.36);
  }
  if (word) {
    // A little "secret word" postage stamp in the corner.
    drawPostage(g, s * 0.33, -s * 0.3, s * 0.16, color);
  }
  g.restore();
}

/** A postage stamp with a pencil on it (the game's emblem), centred. */
export function drawPostage(g, x, y, s, color = '#e0413b') {
  g.save();
  g.translate(x, y);
  g.rotate(0.12);
  // A wavy-edged stamp: a scalloped white border around a coloured picture.
  g.fillStyle = '#fffdf6';
  const teeth = 6;
  for (let i = 0; i <= teeth; i++) {
    const k = -s / 2 + (i * s) / teeth;
    for (const [px, py] of [[k, -s / 2], [k, s / 2], [-s / 2, k], [s / 2, k]]) {
      g.beginPath();
      g.arc(px, py, s / teeth / 2.4, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.fillRect(-s / 2, -s / 2, s, s);
  g.fillStyle = color;
  g.fillRect(-s * 0.36, -s * 0.36, s * 0.72, s * 0.72);
  drawPencil(g, 0, 0, s * 0.6, -0.8, '#ffd23f');
  g.restore();
}

/** A pencil centred at (x, y), length s, turned by rot. */
export function drawPencil(g, x, y, s, rot = 0, color = '#ffd23f') {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  const w = s * 0.16;
  // Body
  g.fillStyle = color;
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1, s * 0.03);
  g.beginPath();
  g.rect(-s / 2 + s * 0.12, -w / 2, s * 0.62, w);
  g.fill();
  g.stroke();
  g.fillStyle = 'rgba(0,0,0,.15)';
  g.fillRect(-s / 2 + s * 0.12, w * 0.12, s * 0.62, w * 0.38);
  // Eraser and band
  g.fillStyle = '#f49ab4';
  g.beginPath();
  g.roundRect(-s / 2, -w / 2, s * 0.09, w, [w * 0.4, 0, 0, w * 0.4]);
  g.fill();
  g.stroke();
  g.fillStyle = '#c9ccd4';
  g.fillRect(-s / 2 + s * 0.08, -w / 2, s * 0.05, w);
  g.strokeRect(-s / 2 + s * 0.08, -w / 2, s * 0.05, w);
  // Wood tip and lead
  g.fillStyle = '#f2d6a2';
  g.beginPath();
  g.moveTo(s * 0.24, -w / 2);
  g.lineTo(s / 2, 0);
  g.lineTo(s * 0.24, w / 2);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(s * 0.42, -w * 0.15);
  g.lineTo(s / 2, 0);
  g.lineTo(s * 0.42, w * 0.15);
  g.closePath();
  g.fill();
  g.restore();
}

/** An envelope in a player's colour, centred, s wide. seal = a wax seal (done); open = flap up. */
export function drawEnvelope(g, x, y, s, color, { seal = false, open = 0, letter = '' } = {}) {
  const w = s;
  const h = s * 0.66;
  g.save();
  g.translate(x, y);
  g.fillStyle = 'rgba(0,0,0,.3)';
  roundRect(g, -w / 2 + s * 0.03, -h / 2 + s * 0.04, w, h, s * 0.05);
  g.fill();
  const paper = mix(color, CREAM, 0.55);
  if (open > 0) {
    // Flap folded up behind, with a page peeking out.
    g.fillStyle = darken(paper, 0.12);
    g.beginPath();
    g.moveTo(-w / 2, -h / 2);
    g.lineTo(0, -h / 2 - h * 0.55 * open);
    g.lineTo(w / 2, -h / 2);
    g.closePath();
    g.fill();
    g.fillStyle = PAPER;
    g.fillRect(-w * 0.38, -h / 2 - h * 0.25 * open, w * 0.76, h * 0.6);
  }
  g.fillStyle = paper;
  roundRect(g, -w / 2, -h / 2, w, h, s * 0.05);
  g.fill();
  g.strokeStyle = darken(color, 0.45);
  g.lineWidth = Math.max(1.5, s * 0.025);
  g.stroke();
  // Side folds.
  g.strokeStyle = darken(paper, 0.2);
  g.lineWidth = Math.max(1, s * 0.015);
  g.beginPath();
  g.moveTo(-w / 2, h / 2);
  g.lineTo(0, 0);
  g.lineTo(w / 2, h / 2);
  g.stroke();
  if (open <= 0) {
    g.fillStyle = lighten(paper, 0.08);
    g.beginPath();
    g.moveTo(-w / 2, -h / 2);
    g.lineTo(0, h * 0.12);
    g.lineTo(w / 2, -h / 2);
    g.closePath();
    g.fill();
    g.strokeStyle = darken(color, 0.45);
    g.lineWidth = Math.max(1.5, s * 0.025);
    g.stroke();
  }
  // A colour band and the owner's letter on the stamp.
  g.fillStyle = color;
  g.fillRect(w * 0.22, -h * 0.4, w * 0.2, h * 0.3);
  g.strokeStyle = darken(color, 0.45);
  g.lineWidth = Math.max(1, s * 0.012);
  g.strokeRect(w * 0.22, -h * 0.4, w * 0.2, h * 0.3);
  if (letter) outlined(g, letter, w * 0.32, -h * 0.25, { size: s * 0.15, color: '#fff', stroke: darken(color, 0.5) });
  if (seal) {
    g.fillStyle = '#c0392b';
    g.beginPath();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const r = s * (i % 2 ? 0.1 : 0.115);
      g.lineTo(Math.cos(a) * r, h * 0.12 + Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
    g.strokeStyle = '#7d1f15';
    g.lineWidth = Math.max(1, s * 0.012);
    g.stroke();
    g.strokeStyle = '#ffd9c9';
    g.lineWidth = Math.max(1.5, s * 0.02);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-s * 0.04, h * 0.12);
    g.lineTo(-s * 0.005, h * 0.12 + s * 0.035);
    g.lineTo(s * 0.05, h * 0.12 - s * 0.035);
    g.stroke();
  }
  g.restore();
}

/** A round rubber-stamp mark (a match), centred, s across, a little turned. */
export function drawStamp(g, x, y, s, label = 'SPOT ON', color = '#2f9e57', rot = -0.2, alpha = 1) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.globalAlpha *= alpha;
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = s * 0.05;
  g.beginPath();
  g.arc(0, 0, s / 2, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = s * 0.02;
  g.beginPath();
  g.arc(0, 0, s * 0.4, 0, Math.PI * 2);
  g.stroke();
  g.font = `900 ${Math.round(s * 0.2)}px system-ui, -apple-system, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(label, 0, 0);
  // Little stars around the ring.
  for (const a of [-Math.PI / 2, Math.PI / 2]) star(g, Math.cos(a) * s * 0.29, Math.sin(a) * s * 0.29, s * 0.06, color);
  g.restore();
}

/** A gold star with an optional number in it. */
export function drawGoldStar(g, x, y, r, n = null) {
  g.save();
  g.shadowColor = 'rgba(0,0,0,.4)';
  g.shadowBlur = r * 0.4;
  star(g, x, y + r * 0.08, r, '#b57d12', 0.5);
  g.shadowBlur = 0;
  star(g, x, y, r, '#ffd23f', 0.5);
  star(g, x - r * 0.08, y - r * 0.1, r * 0.55, '#ffe991', 0.5);
  g.restore();
  if (n != null) outlined(g, String(n), x, y + r * 0.08, { size: r * 0.8, color: '#fff', stroke: '#8a5a00' });
}

/** A drawing in a little wooden frame: 'ink:<ink text>' (a page on the phone's vote list). */
function drawFramed(g, ink, x, y, s) {
  g.save();
  g.translate(x, y);
  g.fillStyle = '#8a5a34';
  roundRect(g, -s / 2, -s / 2, s, s, s * 0.08);
  g.fill();
  g.fillStyle = PAPER;
  g.fillRect(-s * 0.42, -s * 0.42, s * 0.84, s * 0.84);
  drawInk(g, decodeInk(ink) ?? [], -s * 0.42, -s * 0.42, s * 0.84);
  g.restore();
}

/** A small picture frame with a squiggle (a drawing, when there's no ink to show). */
function drawFrame(g, x, y, s, color) {
  g.save();
  g.translate(x, y);
  g.fillStyle = '#8a5a34';
  roundRect(g, -s / 2, -s / 2, s, s, s * 0.08);
  g.fill();
  g.fillStyle = PAPER;
  g.fillRect(-s * 0.36, -s * 0.36, s * 0.72, s * 0.72);
  g.strokeStyle = color;
  g.lineWidth = s * 0.07;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-s * 0.25, s * 0.15);
  g.quadraticCurveTo(-s * 0.05, -s * 0.35, s * 0.05, s * 0.05);
  g.quadraticCurveTo(s * 0.12, s * 0.25, s * 0.25, -s * 0.15);
  g.stroke();
  g.restore();
}

/** Phone icons (see "Drawn art" in server/games/index.js). */
export function drawNamed(g, name, x, y, s, color = '#ff5a5f') {
  if (name === 'envelope') return drawEnvelope(g, x, y, s * 0.92, color);
  if (name === 'pencil') return drawPencil(g, x, y, s * 1.05, -0.75, color);
  if (name === 'frame') return drawFrame(g, x, y, s * 0.86, color);
  if (name.startsWith('ink:')) return drawFramed(g, name.slice(4), x, y, s);
  if (name === 'star') return drawGoldStar(g, x, y, s * 0.45);
}
