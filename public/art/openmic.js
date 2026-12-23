// Open Mic drawn art: a little basement comedy club. Brick wall, red velvet curtains, a marquee
// sign with bulbs, a microphone on a stand, index cue cards for the answers, rubber stamps and
// poker-chip vote tokens. Shared by the TV (public/tv/games/openmic.js) and the phone screens
// (drawNamed). Same hand-inked look as the other games: dark outlines, soft highlights, warm light.

import { INK, SERIF, SANS, roundRect, rng, mix, lighten, darken } from './cards.js';

export { INK, SERIF, SANS, rng, mix, lighten, darken, roundRect };

export const GOLD = '#ffd27a';
export const CREAM = '#fbf3e0';
export const VELVET = '#a3162b';
export const BRICK = '#8a3b2a';
// The letter on each answer's cue card (same as LETTERS / LETTER_COLORS in server/games/openmic.js).
export const LETTERS = 'ABCDEFGHIJ';
export const LETTER_COLORS = ['#3a7bd5', '#e0533d', '#2fa866', '#c98a12', '#8b5cf6', '#d9467f', '#1d9aa8', '#7a6a58', '#5d8a1c', '#b5532a'];

/** The club's back wall: rows of bricks with a little variety, darker toward the edges. */
export function drawBrickWall(g, w, h, seed = 7) {
  const r = rng(seed);
  g.fillStyle = '#3a1a14';
  g.fillRect(0, 0, w, h);
  const bh = 34;
  const bw = 92;
  for (let row = 0, y = 0; y < h; row++, y += bh) {
    const off = row % 2 ? -bw / 2 : 0;
    for (let x = off; x < w; x += bw) {
      const k = r();
      const base = k < 0.15 ? '#6e2c20' : k < 0.3 ? '#9a4632' : k < 0.36 ? '#7a4a3a' : BRICK;
      g.fillStyle = base;
      roundRect(g, x + 3, y + 3, bw - 6, bh - 6, 4);
      g.fill();
      // A worn top edge and a few chips.
      g.fillStyle = 'rgba(255,220,190,.08)';
      g.fillRect(x + 6, y + 5, bw - 12, 4);
      if (r() < 0.25) {
        g.fillStyle = 'rgba(0,0,0,.18)';
        g.beginPath();
        g.arc(x + 10 + r() * (bw - 20), y + 8 + r() * (bh - 16), 2 + r() * 3, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  // Vignette: the light falls off toward the corners.
  const v = g.createRadialGradient(w / 2, h * 0.45, h * 0.2, w / 2, h * 0.5, w * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(10,4,3,.82)');
  g.fillStyle = v;
  g.fillRect(0, 0, w, h);
}

/** A tied-back velvet curtain hanging from the top corner. side = -1 (left) or 1 (right). */
export function drawCurtain(g, x, w, h, side, sway = 0) {
  g.save();
  const folds = 5;
  const edge = side < 0 ? x + w : x;
  const outer = side < 0 ? x : x + w;
  // Silhouette: full width at the top, pulled in at the tie, then flaring to the floor.
  const tieY = h * 0.55;
  const inX = edge + side * w * (0.45 + 0.03 * Math.sin(sway)); // pulled in toward the wall
  g.beginPath();
  g.moveTo(outer, 0);
  g.lineTo(edge, 0);
  g.bezierCurveTo(edge, h * 0.25, inX, tieY * 0.8, inX, tieY);
  g.bezierCurveTo(inX, tieY + h * 0.12, edge + side * w * 0.1, h * 0.85, edge + side * w * 0.04, h);
  g.lineTo(outer, h);
  g.closePath();
  const grad = g.createLinearGradient(x, 0, x + w, 0);
  for (let i = 0; i <= folds * 2; i++) grad.addColorStop(i / (folds * 2), i % 2 ? '#c0213a' : '#6e0a1a');
  g.fillStyle = grad;
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = INK;
  g.stroke();
  // The gold tie-back.
  g.fillStyle = GOLD;
  g.strokeStyle = INK;
  g.lineWidth = 3;
  roundRect(g, Math.min(inX, outer) - 4, tieY - 9, Math.abs(outer - inX) + 8, 18, 9);
  g.fill();
  g.stroke();
  g.restore();
}

/** A cone of warm light from above. */
export function drawSpotlight(g, x, topY, bottomY, width, alpha = 1) {
  if (alpha <= 0) return;
  g.save();
  g.globalAlpha *= alpha;
  const grad = g.createLinearGradient(0, topY, 0, bottomY);
  grad.addColorStop(0, 'rgba(255,236,190,.34)');
  grad.addColorStop(1, 'rgba(255,236,190,.06)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(x - 30, topY);
  g.lineTo(x + 30, topY);
  g.lineTo(x + width / 2, bottomY);
  g.lineTo(x - width / 2, bottomY);
  g.closePath();
  g.fill();
  const pool = g.createRadialGradient(x, bottomY, 10, x, bottomY, width * 0.55);
  pool.addColorStop(0, 'rgba(255,236,190,.35)');
  pool.addColorStop(1, 'rgba(255,236,190,0)');
  g.fillStyle = pool;
  g.beginPath();
  g.ellipse(x, bottomY, width * 0.55, 40, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** A wooden stage floor along the bottom. */
export function drawStage(g, y, w, h) {
  const grad = g.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, '#6b3f22');
  grad.addColorStop(1, '#2a160b');
  g.fillStyle = grad;
  g.fillRect(0, y, w, h);
  g.strokeStyle = 'rgba(0,0,0,.35)';
  g.lineWidth = 2;
  for (let i = 1; i < 6; i++) {
    const yy = y + (h * i * i) / 36;
    g.beginPath();
    g.moveTo(0, yy);
    g.lineTo(w, yy);
    g.stroke();
  }
  g.fillStyle = '#8a5a34';
  g.fillRect(0, y, w, 8);
  g.fillStyle = INK;
  g.fillRect(0, y + 8, w, 3);
}

/** A microphone, head at (x, y). s = head height. With a stand when stand > 0 (its length). */
export function drawMic(g, x, y, s, { stand = 0, color = '#c9ced8', tilt = 0 } = {}) {
  g.save();
  g.translate(x, y);
  if (stand > 0) {
    g.strokeStyle = INK;
    g.lineWidth = s * 0.22;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, s * 0.5);
    g.lineTo(0, stand);
    g.stroke();
    g.strokeStyle = '#555b66';
    g.lineWidth = s * 0.12;
    g.stroke();
    // Base.
    g.fillStyle = '#2b2e35';
    g.strokeStyle = INK;
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(0, stand, s * 0.9, s * 0.2, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  g.rotate(tilt);
  // Handle.
  g.fillStyle = '#2b2e35';
  g.strokeStyle = INK;
  g.lineWidth = Math.max(2, s * 0.06);
  roundRect(g, -s * 0.17, s * 0.15, s * 0.34, s * 0.75, s * 0.12);
  g.fill();
  g.stroke();
  g.fillStyle = color;
  g.fillRect(-s * 0.17, s * 0.15, s * 0.34, s * 0.1);
  // Grille ball.
  const grad = g.createRadialGradient(-s * 0.12, -s * 0.15, s * 0.05, 0, 0, s * 0.36);
  grad.addColorStop(0, '#f4f6fa');
  grad.addColorStop(1, '#7d8592');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, s * 0.32, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.clip();
  g.strokeStyle = 'rgba(30,34,40,.45)';
  g.lineWidth = Math.max(1, s * 0.025);
  for (let i = -3; i <= 3; i++) {
    g.beginPath();
    g.moveTo(-s, i * s * 0.09);
    g.lineTo(s, i * s * 0.09);
    g.stroke();
    g.beginPath();
    g.moveTo(i * s * 0.09, -s);
    g.lineTo(i * s * 0.09, s);
    g.stroke();
  }
  g.restore();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(2, s * 0.06);
  g.beginPath();
  g.arc(0, 0, s * 0.32, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}

/** Lines of text that fit width, at the largest size from maxSize down to minSize. */
export function fitLines(g, str, width, maxLines, maxSize, minSize, font = SANS, weight = 800) {
  for (let size = maxSize; size >= minSize; size -= 2) {
    g.font = `${weight} ${size}px ${font}`;
    const lines = wrap(g, str, width);
    if (lines.length <= maxLines) return { lines, size };
  }
  g.font = `${weight} ${minSize}px ${font}`;
  const lines = wrap(g, str, width);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '…');
  }
  return { lines, size: minSize };
}
function wrap(g, str, width) {
  const words = String(str).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width <= width || !line) line = t;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Text centred in a box, wrapped and shrunk to fit. */
export function boxText(g, str, cx, cy, width, height, { maxSize = 48, minSize = 18, color = INK, font = SANS, weight = 800, maxLines = 4 } = {}) {
  const fit = fitLines(g, str, width, maxLines, maxSize, minSize, font, weight);
  let { lines, size } = fit;
  while (lines.length * size * 1.18 > height && size > minSize) {
    size -= 2;
    lines = fitLines(g, str, width, maxLines, size, minSize, font, weight).lines;
  }
  g.font = `${weight} ${size}px ${font}`;
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const lh = size * 1.18;
  lines.forEach((l, i) => g.fillText(l, cx, cy + (i - (lines.length - 1) / 2) * lh));
  return size;
}

/**
 * An index cue card (centred at x, y), ruled with a red top line and blue lines.
 * glow = a color to light it with (the winner); tilt in radians; letter = a corner tag.
 */
export function drawCueCard(g, x, y, w, h, { tilt = 0, glow = null, dim = 0, letter = null, letterColor = '#3a7bd5' } = {}) {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  if (glow) {
    g.shadowColor = glow;
    g.shadowBlur = 50;
  } else {
    g.shadowColor = 'rgba(0,0,0,.5)';
    g.shadowBlur = 24;
    g.shadowOffsetY = 10;
  }
  g.fillStyle = CREAM;
  roundRect(g, -w / 2, -h / 2, w, h, 10);
  g.fill();
  g.shadowColor = 'transparent';
  g.save();
  g.clip();
  g.strokeStyle = 'rgba(80,140,220,.28)';
  g.lineWidth = 2;
  for (let yy = -h / 2 + h * 0.3; yy < h / 2 - 6; yy += Math.max(22, h * 0.12)) {
    g.beginPath();
    g.moveTo(-w / 2, yy);
    g.lineTo(w / 2, yy);
    g.stroke();
  }
  g.strokeStyle = 'rgba(220,60,70,.5)';
  g.beginPath();
  g.moveTo(-w / 2, -h / 2 + h * 0.18);
  g.lineTo(w / 2, -h / 2 + h * 0.18);
  g.stroke();
  // A paper grain wash.
  const wash = g.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  wash.addColorStop(0, 'rgba(255,255,255,.25)');
  wash.addColorStop(1, 'rgba(150,110,60,.12)');
  g.fillStyle = wash;
  g.fillRect(-w / 2, -h / 2, w, h);
  g.restore();
  g.lineWidth = 4;
  g.strokeStyle = glow ?? INK;
  roundRect(g, -w / 2, -h / 2, w, h, 10);
  g.stroke();
  if (glow) {
    g.lineWidth = 2;
    g.strokeStyle = INK;
    roundRect(g, -w / 2 - 3, -h / 2 - 3, w + 6, h + 6, 12);
    g.stroke();
  }
  if (letter) drawToken(g, -w / 2 + 6, -h / 2 + 6, Math.max(18, Math.min(30, h * 0.12)), letterColor, letter);
  if (dim > 0) {
    g.fillStyle = `rgba(20,10,8,${0.55 * dim})`;
    roundRect(g, -w / 2, -h / 2, w, h, 10);
    g.fill();
  }
  g.restore();
}

/** A poker-chip token with a letter, the vote markers and seat badges. */
export function drawToken(g, x, y, r, color, letter = '') {
  g.save();
  g.fillStyle = 'rgba(0,0,0,.35)';
  g.beginPath();
  g.ellipse(x, y + r * 0.25, r, r * 0.95, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = INK;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r - 3, 0, Math.PI * 2);
  g.fill();
  // Chip edge marks.
  g.strokeStyle = 'rgba(255,255,255,.7)';
  g.lineWidth = Math.max(2, r * 0.16);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.beginPath();
    g.arc(x, y, r - 3 - g.lineWidth / 2, a - 0.15, a + 0.15);
    g.stroke();
  }
  g.fillStyle = 'rgba(255,255,255,.2)';
  g.beginPath();
  g.arc(x - r * 0.25, y - r * 0.3, r * 0.35, 0, Math.PI * 2);
  g.fill();
  if (letter) {
    g.fillStyle = '#fff';
    g.strokeStyle = INK;
    g.lineWidth = Math.max(2, r * 0.14);
    g.font = `900 ${Math.round(r * 1.05)}px ${SANS}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.strokeText(letter, x, y + r * 0.04);
    g.fillText(letter, x, y + r * 0.04);
  }
  g.restore();
}

/** The marquee sign: a dark board with a ring of bulbs that chase. */
export function drawMarquee(g, x, y, w, h, t = 0, { lit = 1 } = {}) {
  g.save();
  g.shadowColor = 'rgba(0,0,0,.5)';
  g.shadowBlur = 30;
  g.shadowOffsetY = 12;
  g.fillStyle = '#2a1410';
  roundRect(g, x, y, w, h, 18);
  g.fill();
  g.shadowColor = 'transparent';
  g.lineWidth = 6;
  g.strokeStyle = GOLD;
  roundRect(g, x + 6, y + 6, w - 12, h - 12, 14);
  g.stroke();
  g.lineWidth = 4;
  g.strokeStyle = INK;
  roundRect(g, x, y, w, h, 18);
  g.stroke();
  // Bulbs around the frame.
  const step = 38;
  const pts = [];
  for (let px = x + 22; px <= x + w - 22; px += step) pts.push([px, y + 20], [px, y + h - 20]);
  for (let py = y + 20 + step; py <= y + h - 20 - step / 2; py += step) pts.push([x + 20, py], [x + w - 20, py]);
  pts.forEach(([px, py], i) => {
    const on = lit * (0.45 + 0.55 * (Math.sin(t * 6 - i * 0.9) > 0 ? 1 : 0.2));
    g.fillStyle = `rgba(255,214,120,${0.25 * on})`;
    g.beginPath();
    g.arc(px, py, 12, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = on > 0.6 ? '#fff4cf' : '#8a6a3a';
    g.beginPath();
    g.arc(px, py, 5.5, 0, Math.PI * 2);
    g.fill();
  });
  g.restore();
}

/** An inked rubber stamp ("MIC DROP!", "ECHO!") at an angle, pressed in by k (0..1). */
export function drawStamp(g, str, x, y, size, color, rot = -0.18, k = 1) {
  if (k <= 0) return;
  const s = 1 + (1 - Math.min(1, k)) * 1.4;
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(s, s);
  g.globalAlpha *= Math.min(1, k * 1.5);
  g.font = `900 ${size}px ${SERIF}`;
  const w = g.measureText(str).width + size * 0.8;
  const h = size * 1.35;
  g.lineWidth = size * 0.09;
  g.strokeStyle = color;
  roundRect(g, -w / 2, -h / 2, w, h, size * 0.18);
  g.stroke();
  g.lineWidth = size * 0.035;
  roundRect(g, -w / 2 + size * 0.12, -h / 2 + size * 0.12, w - size * 0.24, h - size * 0.24, size * 0.12);
  g.stroke();
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(str, 0, size * 0.05);
  g.restore();
}

/** A bar stool (the empty seat of a player who hasn't answered, say). */
export function drawStool(g, x, y, s) {
  g.save();
  g.strokeStyle = INK;
  g.lineWidth = s * 0.08;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x - s * 0.3, y);
  g.lineTo(x - s * 0.4, y + s);
  g.moveTo(x + s * 0.3, y);
  g.lineTo(x + s * 0.4, y + s);
  g.moveTo(x - s * 0.35, y + s * 0.6);
  g.lineTo(x + s * 0.35, y + s * 0.6);
  g.stroke();
  g.fillStyle = VELVET;
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(x, y, s * 0.5, s * 0.16, 0, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.restore();
}

/** A pencil (writing in progress). */
export function drawPencil(g, x, y, s, rot = -0.7) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.lineWidth = Math.max(2, s * 0.08);
  g.strokeStyle = INK;
  g.fillStyle = '#ffc93c';
  g.fillRect(-s * 0.5, -s * 0.12, s * 0.75, s * 0.24);
  g.strokeRect(-s * 0.5, -s * 0.12, s * 0.75, s * 0.24);
  g.fillStyle = '#ff8fa3';
  g.fillRect(-s * 0.62, -s * 0.12, s * 0.12, s * 0.24);
  g.strokeRect(-s * 0.62, -s * 0.12, s * 0.12, s * 0.24);
  g.fillStyle = '#f3d6a8';
  g.beginPath();
  g.moveTo(s * 0.25, -s * 0.12);
  g.lineTo(s * 0.5, 0);
  g.lineTo(s * 0.25, s * 0.12);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(s * 0.42, -s * 0.04);
  g.lineTo(s * 0.5, 0);
  g.lineTo(s * 0.42, s * 0.04);
  g.fill();
  g.restore();
}

/** A tick in a circle (done). */
export function drawCheck(g, x, y, s, color = '#4cd97b') {
  g.save();
  g.fillStyle = INK;
  g.beginPath();
  g.arc(x, y, s / 2, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, s / 2 - 3, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#fff';
  g.lineWidth = s * 0.13;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(x - s * 0.2, y);
  g.lineTo(x - s * 0.05, y + s * 0.16);
  g.lineTo(x + s * 0.22, y - s * 0.16);
  g.stroke();
  g.restore();
}

/** Icons for phone screens: 'mic', 'prompt' (a cue card), or a single letter on a chip. */
export function drawNamed(g, name, x, y, s, color) {
  if (name === 'mic') return drawMic(g, x, y - s * 0.12, s * 0.75, { tilt: -0.35, color: color ?? GOLD });
  if (name === 'prompt') {
    drawCueCard(g, x, y, s * 0.92, s * 0.66, { tilt: -0.12 });
    g.save();
    g.fillStyle = VELVET;
    g.font = `900 ${Math.round(s * 0.42)}px ${SERIF}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('?', x, y + s * 0.04);
    g.restore();
    return;
  }
  if (name.length === 1) return drawToken(g, x, y, s * 0.42, color ?? '#3a7bd5', name);
}
