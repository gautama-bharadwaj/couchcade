// Tall Tales art, drawn in code: a newsroom corkboard. The fact is a newspaper clipping pinned to
// the cork, every answer is a typed paper slip with a push pin, and the reveal comes down with
// rubber stamps (red FAKE, green TRUE). Shared by the TV renderer (public/tv/games/tales.js) and
// the phones (screens with art: 'tales'; see "Drawn art" in server/games/index.js).
// Everything takes a canvas context and leaves it as it found it.

import { CREAM, INK, SERIF, darken, lighten, rng, roundRect } from './cards.js';

export const PAPER = '#f3e9d2';
export const NEWS = '#ece3cc';
export const RED_INK = '#c8323a';
export const GREEN_INK = '#2f8f4e';
export const TYPE = '"Courier New", Courier, monospace';
export { SERIF, INK, CREAM };

/** Split text into lines no wider than maxW at the context's current font. */
export function wrap(g, str, maxW) {
  const words = String(str).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && g.measureText(next).width > maxW) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

// ---- Cork and paper -------------------------------------------------------------------------------

/** A cork board filling x, y, w, h, framed in wood. */
export function drawCork(g, x, y, w, h, seed = 5) {
  g.save();
  const grd = g.createLinearGradient(x, y, x, y + h);
  grd.addColorStop(0, '#b98552');
  grd.addColorStop(1, '#9a6a3d');
  g.fillStyle = grd;
  g.fillRect(x, y, w, h);
  const R = rng(seed);
  const n = Math.floor((w * h) / 90);
  for (let i = 0; i < n; i++) {
    const v = R();
    g.fillStyle = v < 0.45 ? `rgba(70,38,14,${0.18 + R() * 0.25})` : v < 0.8 ? `rgba(240,200,150,${0.12 + R() * 0.2})` : `rgba(40,20,6,${0.3 + R() * 0.3})`;
    const s = 1 + R() * 3;
    g.beginPath();
    g.ellipse(x + R() * w, y + R() * h, s, s * (0.5 + R() * 0.6), R() * 3, 0, Math.PI * 2);
    g.fill();
  }
  // Soft vignette.
  const v = g.createRadialGradient(x + w / 2, y + h / 2, Math.min(w, h) * 0.3, x + w / 2, y + h / 2, Math.max(w, h) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(30,12,0,.45)');
  g.fillStyle = v;
  g.fillRect(x, y, w, h);
  g.restore();
}

/** A sheet of paper, centred on (0, 0) in the current transform, with a soft shadow and a little grain. */
export function paperSheet(g, w, h, { color = PAPER, seed = 1, shadow = true, torn = false, lines = false } = {}) {
  g.save();
  const R = rng(seed);
  const edge = () => {
    g.beginPath();
    if (!torn) return g.rect(-w / 2, -h / 2, w, h);
    // A ragged bottom edge, like a clipping cut out by hand.
    g.moveTo(-w / 2, -h / 2);
    g.lineTo(w / 2, -h / 2);
    g.lineTo(w / 2, h / 2);
    const steps = Math.max(6, Math.floor(w / 18));
    for (let i = 1; i < steps; i++) g.lineTo(w / 2 - (w * i) / steps, h / 2 - R() * 7);
    g.lineTo(-w / 2, h / 2);
    g.closePath();
  };
  if (shadow) {
    g.save();
    g.translate(w * 0.012 + 3, 6);
    g.fillStyle = 'rgba(25,10,0,.32)';
    edge();
    g.fill();
    g.restore();
  }
  const grd = g.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  grd.addColorStop(0, lighten(color, 0.25));
  grd.addColorStop(1, darken(color, 0.06));
  g.fillStyle = grd;
  edge();
  g.fill();
  g.save();
  g.clip();
  for (let i = 0; i < (w * h) / 260; i++) {
    g.fillStyle = `rgba(90,60,20,${0.03 + R() * 0.06})`;
    g.fillRect(-w / 2 + R() * w, -h / 2 + R() * h, 1 + R() * 1.5, 1 + R() * 1.5);
  }
  if (lines) {
    g.strokeStyle = 'rgba(60,110,170,.18)';
    g.lineWidth = 1.5;
    for (let yy = -h / 2 + 18; yy < h / 2; yy += 18) {
      g.beginPath();
      g.moveTo(-w / 2, yy);
      g.lineTo(w / 2, yy);
      g.stroke();
    }
  }
  g.restore();
  g.restore();
}

/** A round push pin seen from above, at (x, y). */
export function drawPin(g, x, y, r, color = RED_INK) {
  g.save();
  g.fillStyle = 'rgba(20,8,0,.35)';
  g.beginPath();
  g.ellipse(x + r * 0.35, y + r * 0.5, r, r * 0.8, 0, 0, Math.PI * 2);
  g.fill();
  const grd = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  grd.addColorStop(0, lighten(color, 0.5));
  grd.addColorStop(0.5, color);
  grd.addColorStop(1, darken(color, 0.45));
  g.fillStyle = grd;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = darken(color, 0.6);
  g.lineWidth = Math.max(1, r * 0.12);
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,.7)';
  g.beginPath();
  g.arc(x - r * 0.35, y - r * 0.35, r * 0.22, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/**
 * A typed answer slip centred at (x, y), pinned at the top. opts: rot, pin (color), size (font),
 * dim, glow (a color), ink.
 */
export function drawSlip(g, x, y, w, h, str, { rot = 0, pin = RED_INK, size = 34, dim = 0, glow = null, ink = '#2a2118', seed = 1, color = PAPER } = {}) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  if (glow) {
    g.save();
    g.shadowColor = glow;
    g.shadowBlur = 34;
    g.fillStyle = glow;
    g.fillRect(-w / 2, -h / 2, w, h);
    g.restore();
  }
  paperSheet(g, w, h, { color, seed });
  g.font = `700 ${size}px ${TYPE}`;
  let fs = size;
  let lines = wrap(g, str, w - 40);
  // Smaller until it fits: two lines at most, and both inside the slip (short slips with 9–10 players).
  const tooBig = () => lines.length > 2 || lines.some((l) => g.measureText(l).width > w - 30) || lines.length * fs * 1.1 + 18 > h;
  while (tooBig() && fs > 14) {
    fs -= 2;
    g.font = `700 ${fs}px ${TYPE}`;
    lines = wrap(g, str, w - 40);
  }
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const lh = fs * 1.1;
  // A little below the middle, clear of the pin.
  lines.forEach((l, i) => g.fillText(l, 0, (lines.length > 1 ? 10 : 6) + (i - (lines.length - 1) / 2) * lh));
  if (pin) drawPin(g, 0, -h / 2 + 12, Math.max(7, h * 0.11), pin);
  if (dim > 0) {
    g.fillStyle = `rgba(40,20,5,${0.55 * dim})`;
    g.fillRect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 4);
  }
  g.restore();
}

/**
 * A rubber stamp centred at (x, y): a double-ruled box with the word, slightly uneven ink.
 * k = 0..1 as it slams down (big and faint → its size).
 */
export function drawStamp(g, x, y, label, color, { size = 64, rot = -0.14, k = 1, seed = 3 } = {}) {
  if (k <= 0) return;
  const s = 1 + (1 - k) * 1.6;
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(s, s);
  g.globalAlpha *= Math.min(1, k * 1.6) * 0.92;
  g.font = `900 ${size}px ${SERIF}`;
  const tw = g.measureText(label).width;
  const w = tw + size * 0.9;
  const h = size * 1.35;
  g.strokeStyle = color;
  g.lineWidth = size * 0.09;
  roundRect(g, -w / 2, -h / 2, w, h, size * 0.12);
  g.stroke();
  g.lineWidth = size * 0.035;
  roundRect(g, -w / 2 + size * 0.14, -h / 2 + size * 0.14, w - size * 0.28, h - size * 0.28, size * 0.06);
  g.stroke();
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(label, 0, size * 0.05);
  // Worn patches where the ink didn't take.
  g.globalCompositeOperation = 'destination-out';
  const R = rng(seed);
  for (let i = 0; i < 24; i++) {
    g.globalAlpha = 0.15 + R() * 0.35;
    g.beginPath();
    g.arc(-w / 2 + R() * w, -h / 2 + R() * h, 1 + R() * size * 0.035, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/** A yellow pencil, point at (x, y), lying at angle rot. */
export function drawPencil(g, x, y, s, rot = -0.7, color = '#f2c14e') {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  const L = s;
  const W = s * 0.16;
  g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1.5, s * 0.03);
  // Tip
  g.fillStyle = '#e8c9a0';
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(L * 0.2, -W / 2);
  g.lineTo(L * 0.2, W / 2);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = INK;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(L * 0.07, -W * 0.17);
  g.lineTo(L * 0.07, W * 0.17);
  g.closePath();
  g.fill();
  // Body
  g.fillStyle = color;
  g.fillRect(L * 0.2, -W / 2, L * 0.62, W);
  g.strokeRect(L * 0.2, -W / 2, L * 0.62, W);
  g.fillStyle = darken(color, 0.2);
  g.fillRect(L * 0.2, W * 0.12, L * 0.62, W * 0.2);
  // Ferrule and eraser
  g.fillStyle = '#b9b9c0';
  g.fillRect(L * 0.82, -W / 2, L * 0.07, W);
  g.strokeRect(L * 0.82, -W / 2, L * 0.07, W);
  g.fillStyle = '#e98a9a';
  roundRect(g, L * 0.89, -W / 2, L * 0.11, W, W * 0.3);
  g.fill();
  g.stroke();
  g.restore();
}

/** A magnifying glass, lens centred at (x, y). */
export function drawMagnifier(g, x, y, r, rot = 0.75) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.lineCap = 'round';
  g.strokeStyle = INK;
  g.lineWidth = r * 0.5;
  g.beginPath();
  g.moveTo(r * 1.05, 0);
  g.lineTo(r * 2.1, 0);
  g.stroke();
  g.strokeStyle = '#6b3d1f';
  g.lineWidth = r * 0.34;
  g.stroke();
  g.fillStyle = 'rgba(190,225,255,.25)';
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = r * 0.3;
  g.stroke();
  g.strokeStyle = '#d9b15a';
  g.lineWidth = r * 0.16;
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.7)';
  g.lineWidth = r * 0.1;
  g.beginPath();
  g.arc(0, 0, r * 0.65, Math.PI * 1.1, Math.PI * 1.45);
  g.stroke();
  g.restore();
}

/**
 * The fact as a newspaper clipping, centred on (x, y): a small masthead, then the fact in a big
 * serif with the blank as a ruled gap. answer (or null) fills the blank in red ink; fill = 0..1
 * how much of it is written so far.
 */
export function drawClipping(g, x, y, w, h, fact, { answer = null, fill = 1, kicker = 'STRANGE BUT TRUE', seed = 7, rot = -0.008 } = {}) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  paperSheet(g, w, h, { color: NEWS, seed, torn: true });
  // Masthead rule
  g.fillStyle = '#2a2118';
  g.font = `italic 700 22px ${SERIF}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(kicker, 0, -h / 2 + 30);
  g.fillRect(-w / 2 + 40, -h / 2 + 48, w - 80, 3);
  g.fillRect(-w / 2 + 40, -h / 2 + 54, w - 80, 1);

  // The fact, with the blank as its own word.
  const [before, after] = String(fact).split('___');
  const words = [...before.split(/\s+/).filter(Boolean).map((t) => ({ t })), { blank: true, glue: after.startsWith(' ') ? '' : 'after' }, ...after.split(/\s+/).filter(Boolean).map((t) => ({ t }))];
  // A blank right before punctuation ("___.") keeps the punctuation attached to it.
  const bi = words.findIndex((wd) => wd.blank);
  if (!after.startsWith(' ') && words[bi + 1]) {
    words[bi].tail = words[bi + 1].t;
    words.splice(bi + 1, 1);
  }
  const areaW = w - 110;
  const areaH = h - 100;
  let size = 58;
  let layout;
  for (; size >= 24; size -= 2) {
    layout = layoutWords(g, words, areaW, size, answer);
    if (layout.lines.length * size * 1.22 <= areaH) break;
  }
  const lh = size * 1.22;
  const top = -h / 2 + 64 + (areaH - layout.lines.length * lh) / 2 + lh / 2;
  g.font = `800 ${size}px ${SERIF}`;
  layout.lines.forEach((line, i) => {
    let cx = -line.width / 2;
    const cy = top + i * lh;
    for (const item of line.items) {
      if (item.blank) {
        g.fillStyle = '#2a2118';
        g.fillRect(cx, cy + size * 0.42, item.bw, Math.max(3, size * 0.07));
        if (answer) {
          const shown = answer.slice(0, Math.ceil(answer.length * Math.max(0, Math.min(1, fill))));
          g.save();
          g.font = `italic 900 ${size}px ${SERIF}`;
          g.fillStyle = RED_INK;
          g.textAlign = 'center';
          g.fillText(shown, cx + item.bw / 2, cy);
          g.restore();
        }
        cx += item.bw;
        if (item.tail) {
          g.fillStyle = '#2a2118';
          g.textAlign = 'left';
          g.fillText(item.tail, cx, cy);
          cx += g.measureText(item.tail).width;
        }
      } else {
        g.fillStyle = '#2a2118';
        g.textAlign = 'left';
        g.fillText(item.t, cx, cy);
        cx += item.w;
      }
      cx += item.space;
    }
  });
  g.restore();
}

function layoutWords(g, words, maxW, size, answer) {
  g.font = `800 ${size}px ${SERIF}`;
  const space = g.measureText(' ').width;
  let bw = size * 3.4;
  if (answer) {
    g.font = `italic 900 ${size}px ${SERIF}`;
    bw = Math.max(bw, g.measureText(answer).width + size * 0.6);
    g.font = `800 ${size}px ${SERIF}`;
  }
  const lines = [];
  let cur = { items: [], width: 0 };
  for (const wd of words) {
    const item = wd.blank ? { blank: true, bw, tail: wd.tail, w: bw + (wd.tail ? g.measureText(wd.tail).width : 0) } : { t: wd.t, w: g.measureText(wd.t).width };
    item.space = space;
    const add = (cur.items.length ? space : 0) + item.w;
    if (cur.items.length && cur.width + add > maxW) {
      lines.push(cur);
      cur = { items: [], width: 0 };
    }
    cur.width += (cur.items.length ? space : 0) + item.w;
    cur.items.push(item);
  }
  if (cur.items.length) lines.push(cur);
  for (const l of lines) l.items[l.items.length - 1].space = 0;
  return { lines };
}

// ---- Phone icons (screen art) ---------------------------------------------------------------------

export function drawNamed(g, name, x, y, s, color = RED_INK) {
  g.save();
  if (name === 'pencil') drawPencil(g, x - s * 0.42, y + s * 0.3, s * 0.95, -0.6);
  else if (name === 'pin') drawPin(g, x, y, s * 0.32, color);
  else if (name === 'glass') drawMagnifier(g, x - s * 0.12, y - s * 0.12, s * 0.26);
  else if (name === 'true' || name === 'fake') {
    g.translate(x, y);
    drawStamp(g, 0, 0, name === 'true' ? 'TRUE' : 'FAKE', name === 'true' ? GREEN_INK : RED_INK, { size: s * 0.26, rot: -0.2 });
  } else if (name === 'slip') {
    g.translate(x, y);
    paperSheet(g, s * 0.9, s * 0.5, { seed: 2, shadow: false });
    drawPin(g, 0, -s * 0.18, s * 0.08, color);
  }
  g.restore();
}
