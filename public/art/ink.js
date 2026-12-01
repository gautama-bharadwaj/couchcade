// Ink: how a phone drawing travels and is drawn again. Shared by the phone's sketch pad
// (public/controller/sketch.js), the TV and the server (which checks drawings and draws for bots).
//
// A drawing is a square page, 1000 x 1000 units, made of strokes. Each stroke has a pen (one of
// PENS, a colour; the last is the eraser) and a width (one of WIDTHS), and a list of points.
// As text, so it fits in a phone's { key, value } action:
//   strokes joined by '.'; a stroke is one header character (pen * 4 + width), then 4 characters
//   per point (x and y, 2 characters each, 0–1023), all from the URL-safe base64 alphabet.
// A stroke with one point is a dot.

export const SIZE = 1000;
export const PAPER = '#fbf5e6';
// Pens: ink, red, orange, yellow, green, blue, purple, brown, pink, grey, then the eraser (paper).
export const PENS = ['#1d1a2b', '#e0413b', '#f08a24', '#f2c230', '#3aa655', '#2f7fd6', '#8a4fc9', '#8b5a2b', '#f49ab4', '#8a919e', PAPER];
export const ERASER = PENS.length - 1;
export const WIDTHS = [7, 16, 32, 70];
export const MAX_CHARS = 9000; // about 2,200 points; a sketch pad keeps a drawing under this
export const MAX_STROKES = 500;

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const VAL = new Map([...B64].map((c, i) => [c, i]));

/** [{ pen, width, pts: [x0, y0, x1, y1, …] }] → text. Points are clamped to the page. */
export function encodeInk(strokes) {
  const out = [];
  for (const s of strokes) {
    if (!s?.pts?.length) continue;
    let str = B64[((s.pen & 15) << 2) | (s.width & 3)];
    for (let i = 0; i + 1 < s.pts.length; i += 2) str += pair(s.pts[i]) + pair(s.pts[i + 1]);
    out.push(str);
  }
  return out.join('.');
}
const pair = (v) => {
  const n = Math.max(0, Math.min(1023, Math.round(v)));
  return B64[n >> 6] + B64[n & 63];
};

/** Text → strokes, or null if it isn't a drawing (anything malformed or too big). '' is an empty page. */
export function decodeInk(text) {
  if (typeof text !== 'string' || text.length > MAX_CHARS) return null;
  if (!text) return [];
  const parts = text.split('.');
  if (parts.length > MAX_STROKES) return null;
  const strokes = [];
  for (const p of parts) {
    if (p.length < 5 || (p.length - 1) % 4) return null;
    const head = VAL.get(p[0]);
    if (head == null || head >> 2 >= PENS.length) return null;
    const pts = [];
    for (let i = 1; i < p.length; i += 2) {
      const a = VAL.get(p[i]);
      const b = VAL.get(p[i + 1]);
      if (a == null || b == null) return null;
      pts.push(Math.min(SIZE, (a << 6) | b));
    }
    strokes.push({ pen: head >> 2, width: head & 3, pts });
  }
  return strokes;
}

/** How many points a drawing has (for drawing it a bit at a time). */
export const inkPoints = (strokes) => strokes.reduce((n, s) => n + s.pts.length / 2, 0);

/**
 * Draws strokes into the square (x, y, size). Leaves the paper to the caller.
 * upTo = how many points to draw (for a drawing that draws itself); default all.
 */
export function drawInk(g, strokes, x, y, size, upTo = Infinity) {
  if (!strokes?.length) return;
  const k = size / SIZE;
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  let left = upTo;
  for (const s of strokes) {
    if (left <= 0) break;
    const n = Math.min(s.pts.length / 2, left);
    left -= n;
    const w = Math.max(0.8, WIDTHS[s.width] * k);
    g.strokeStyle = g.fillStyle = PENS[s.pen] ?? PENS[0];
    if (n === 1) {
      g.beginPath();
      g.arc(x + s.pts[0] * k, y + s.pts[1] * k, w / 2, 0, Math.PI * 2);
      g.fill();
      continue;
    }
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x + s.pts[0] * k, y + s.pts[1] * k);
    // Smooth through the midpoints, so a few points still make a round line.
    for (let i = 1; i < n - 1; i++) {
      const cx = x + s.pts[i * 2] * k;
      const cy = y + s.pts[i * 2 + 1] * k;
      g.quadraticCurveTo(cx, cy, (cx + x + s.pts[i * 2 + 2] * k) / 2, (cy + y + s.pts[i * 2 + 3] * k) / 2);
    }
    g.lineTo(x + s.pts[(n - 1) * 2] * k, y + s.pts[(n - 1) * 2 + 1] * k);
    g.stroke();
  }
  g.restore();
}
