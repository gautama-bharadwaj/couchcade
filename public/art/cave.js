// Dragon Hoard art: all drawn in code. Flat, top-down cave floor; depth from lips, cast shadows and torchlight.
import { shade, rgba } from '../kit/palette.js';
import { rng, clamp, lerp, ease, seg } from '../kit/fx.js';
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const poly = (c, pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };

// v2.2: team colours are DEEP (garnet, sapphire), never a player hue. Teams read from crest + gem cut + fabric;
// every phone keeps its player's own seat colour.
export const TEAM = {
  ember: { key: 'ember', name: 'Ember', color: '#8e2a3a', deep: '#4a0f1e', trim: '#7a1f3d', glow: '#ffb08a', light: '#e7a3ab', fabric: 'zigzag', ink: '#1d1020' },
  frost: { key: 'frost', name: 'Frost', color: '#2c5aa0', deep: '#14284f', trim: '#1f3b73', glow: '#cfe0ff', light: '#b9cdf0', fabric: 'stars', ink: '#1d1020' },
};
/** kit-style team objects (crest + fabric) for kit podium / fabric drawing */
export const KIT_TEAM = {
  ember: { id: 'ember', name: 'Ember', crest: 'sun', fabric: 'zigzag', base: '#7a1f3d', thread: '#efe2c8' },
  frost: { id: 'frost', name: 'Frost', crest: 'wave', fabric: 'stars', base: '#1f3b73', thread: '#efe2c8' },
};
export const DUST = '#8c8579';
export const DRAGON = '#241a1c';
const TAU = Math.PI * 2;
const TXT = "'Atkinson Hyperlegible', system-ui, sans-serif";
const DSP = "'Bagel Fat One', 'Trebuchet MS', sans-serif";

// ---------- gems: two different cuts so the teams never rely on colour ----------
export function drawGem(g, x, y, r, team, { glow = 0 } = {}) {
  const T = TEAM[team];
  g.save(); g.translate(x, y);
  if (glow) { g.shadowColor = T.glow; g.shadowBlur = 24 * glow; }
  const pts = team === 'ember'
    ? [[0, -r], [0.66 * r, -0.12 * r], [0.48 * r, 0.62 * r], [0, r], [-0.48 * r, 0.62 * r], [-0.66 * r, -0.12 * r]] // flame cut: pointed crown
    : [[0, -r], [0.42 * r, -0.5 * r], [0.42 * r, 0.5 * r], [0, r], [-0.42 * r, 0.5 * r], [-0.42 * r, -0.5 * r]]; // frost cut: long shard
  poly(g, pts);
  const gr = g.createLinearGradient(-r, -r, r, r); gr.addColorStop(0, T.light); gr.addColorStop(0.45, T.color); gr.addColorStop(1, T.deep);
  g.fillStyle = gr; g.fill(); g.shadowBlur = 0;
  g.lineWidth = Math.max(2, r * 0.1); g.strokeStyle = shade(T.deep, -0.45); g.lineJoin = 'round'; g.stroke();
  // facets
  g.strokeStyle = rgba('#ffffff', 0.55); g.lineWidth = Math.max(1, r * 0.06); g.beginPath();
  if (team === 'ember') { g.moveTo(-0.66 * r, -0.12 * r); g.lineTo(0, 0.1 * r); g.lineTo(0.66 * r, -0.12 * r); g.moveTo(0, 0.1 * r); g.lineTo(0, r); g.moveTo(0, -r); g.lineTo(0, 0.1 * r); }
  else { g.moveTo(-0.42 * r, -0.5 * r); g.lineTo(0, -0.2 * r); g.lineTo(0.42 * r, -0.5 * r); g.moveTo(0, -0.2 * r); g.lineTo(0, 0.7 * r); g.moveTo(-0.42 * r, 0.5 * r); g.lineTo(0, 0.7 * r); g.lineTo(0.42 * r, 0.5 * r); }
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(-0.22 * r, -0.45 * r, 0.12 * r, 0.22 * r, 0.5, 0, TAU); g.fill();
  g.restore();
}
export function drawGemSlot(g, x, y, r, team) {
  g.save(); g.translate(x, y); g.globalAlpha = 0.5;
  const pts = team === 'ember' ? [[0, -r], [0.66 * r, -0.12 * r], [0.48 * r, 0.62 * r], [0, r], [-0.48 * r, 0.62 * r], [-0.66 * r, -0.12 * r]] : [[0, -r], [0.42 * r, -0.5 * r], [0.42 * r, 0.5 * r], [0, r], [-0.42 * r, 0.5 * r], [-0.42 * r, -0.5 * r]];
  poly(g, pts); g.fillStyle = 'rgba(0,0,0,.35)'; g.fill(); g.setLineDash([3, 3]); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.55)'; g.stroke();
  g.restore();
}

// ---------- team crests: flame vs snowflake on a shield ----------
export function drawCrest(g, x, y, s, team) {
  const T = TEAM[team];
  g.save(); g.translate(x, y); g.scale(s / 100, s / 100);
  g.beginPath(); g.moveTo(-40, -44); g.lineTo(40, -44); g.lineTo(40, 6); g.quadraticCurveTo(40, 36, 0, 50); g.quadraticCurveTo(-40, 36, -40, 6); g.closePath();
  g.fillStyle = 'rgba(0,0,0,.35)'; g.save(); g.translate(0, 7); g.fill(); g.restore();
  const gr = g.createLinearGradient(0, -44, 0, 50); gr.addColorStop(0, shade(T.color, 0.2)); gr.addColorStop(1, T.deep);
  g.fillStyle = gr; g.fill(); g.lineWidth = 6; g.strokeStyle = '#1d1020'; g.stroke();
  g.fillStyle = '#fff6ea'; g.strokeStyle = '#1d1020'; g.lineWidth = 4;
  if (team === 'ember') {
    g.beginPath(); g.moveTo(0, -30); g.bezierCurveTo(22, -8, 24, 10, 16, 22); g.quadraticCurveTo(0, 36, -16, 22); g.bezierCurveTo(-24, 8, -12, -2, -6, -12); g.quadraticCurveTo(-4, 0, 2, 2); g.quadraticCurveTo(10, -10, 0, -30); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = T.color; g.beginPath(); g.moveTo(0, 2); g.quadraticCurveTo(10, 12, 6, 22); g.quadraticCurveTo(0, 26, -6, 22); g.quadraticCurveTo(-8, 12, 0, 2); g.fill();
  } else {
    g.lineCap = 'round'; g.lineWidth = 7; g.strokeStyle = '#1d1020';
    const arm = () => { g.beginPath(); g.moveTo(0, -2); g.lineTo(0, -30); g.moveTo(0, -20); g.lineTo(-8, -27); g.moveTo(0, -20); g.lineTo(8, -27); g.stroke(); };
    for (let i = 0; i < 6; i++) { g.save(); g.translate(0, 2); g.rotate((i * TAU) / 6); arm(); g.restore(); }
    g.lineWidth = 3.5; g.strokeStyle = '#fff6ea';
    for (let i = 0; i < 6; i++) { g.save(); g.translate(0, 2); g.rotate((i * TAU) / 6); arm(); g.restore(); }
  }
  g.restore();
}

// ---------- the cave floor with torches ----------
export function drawFloor(g, W, H, t, { warm = 1, red = 0 } = {}) {
  const bg = g.createRadialGradient(W / 2, H * 0.45, 80, W / 2, H / 2, W * 0.75);
  bg.addColorStop(0, '#3a2a26'); bg.addColorStop(0.6, '#221815'); bg.addColorStop(1, '#120c0b');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // flagstones (flat, top-down), drawn as irregular rounded slabs
  const R = rng(11);
  g.save(); g.globalAlpha = 0.5;
  for (let y = -20; y < H; y += 74) for (let x = (y / 74) % 2 ? -60 : -10; x < W; x += 118) {
    const w = 104 + R() * 20, h = 64 + R() * 8;
    rr(g, x + R() * 6, y + R() * 6, w, h, 14); g.fillStyle = `rgba(${60 + R() * 20},${44 + R() * 12},${38 + R() * 10},.55)`; g.fill();
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; g.stroke();
  }
  g.restore();
  // torch light pools in the corners, flickering
  for (const [tx, ty, ph] of [[40, 40, 0], [W - 40, 40, 1.3], [40, H - 40, 2.1], [W - 40, H - 40, 3.4]]) {
    const f = 1 + 0.06 * Math.sin(t * 9 + ph) + 0.04 * Math.sin(t * 23 + ph * 2);
    const lg = g.createRadialGradient(tx, ty, 10, tx, ty, 420 * f * warm);
    lg.addColorStop(0, `rgba(255,170,80,${0.42 * warm})`); lg.addColorStop(1, 'rgba(255,140,60,0)');
    g.fillStyle = lg; g.fillRect(0, 0, W, H);
  }
  if (red) { g.fillStyle = `rgba(36,26,28,${0.55 * red})`; g.fillRect(0, 0, W, H); } // danger = ash, never a red wash
}
export function drawTorch(g, x, y, t, ph = 0) {
  g.save(); g.translate(x, y);
  g.fillStyle = '#5b3a22'; rr(g, -7, -4, 14, 44, 5); g.fill(); g.strokeStyle = '#1d1020'; g.lineWidth = 3; g.stroke();
  const f = Math.sin(t * 13 + ph) * 3, f2 = Math.sin(t * 7 + ph) * 2;
  g.fillStyle = '#ff7a1a'; g.beginPath(); g.moveTo(-14, 0); g.quadraticCurveTo(-16 + f2, -26, 0 + f, -46); g.quadraticCurveTo(16 + f2, -26, 14, 0); g.closePath(); g.fill();
  g.fillStyle = '#ffd34d'; g.beginPath(); g.moveTo(-7, 0); g.quadraticCurveTo(-8, -16, f * 0.6, -30); g.quadraticCurveTo(8, -16, 7, 0); g.closePath(); g.fill();
  g.restore();
}

// ---------- word stones: carved rock slabs, each one its own shape ----------
function fitFont(g, text, max, min, w, family = TXT, weight = 700) {
  let s = max; do { g.font = `${weight} ${s}px ${family}`; if (g.measureText(text).width <= w) break; s -= 1; } while (s > min);
  return s;
}
const SHAPES = new Map();
/** A stone's outline: an irregular rounded slab, seeded by its index so it never changes. */
export function stoneShape(i, w, h) {
  const key = i + ':' + w + ':' + h; if (SHAPES.has(key)) return SHAPES.get(key);
  const R = rng(97 + i * 13); const pts = []; const n = 10;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + R() * 0.25;
    // squircle-ish base so the word has room, with a chipped, uneven edge
    const c = Math.cos(a), s = Math.sin(a);
    const rx = w / 2 * (0.93 + R() * 0.07), ry = h / 2 * (0.9 + R() * 0.1);
    const p = 4; const d = Math.pow(Math.pow(Math.abs(c), p) + Math.pow(Math.abs(s), p), -1 / p);
    pts.push([w / 2 + c * d * rx, h / 2 + s * d * ry]);
  }
  const shp = { pts, tone: R(), crack: R(), cx: 0.2 + R() * 0.6 };
  SHAPES.set(key, shp); return shp;
}
function slabPath(g, pts) {
  g.beginPath();
  for (let k = 0; k < pts.length; k++) {
    const p0 = pts[k], p1 = pts[(k + 1) % pts.length];
    const mx = (p0[0] + p1[0]) / 2, my = (p0[1] + p1[1]) / 2;
    if (k === 0) g.moveTo(mx, my); else g.quadraticCurveTo(p0[0], p0[1], mx, my);
  }
  const p0 = pts[0], p1 = pts[1]; g.quadraticCurveTo(p0[0], p0[1], (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2);
  g.closePath();
}
/** chiselled text: ink cut into the rock with a light lower edge */
function chisel(g, text, x, y, ink = '#1b2019', light = 'rgba(255,255,240,.45)') {
  g.fillStyle = light; g.fillText(text, x, y + 2);
  g.fillStyle = ink; g.fillText(text, x, y);
}
/** A heap of grey dust on a stone (no colour meaning: shape is the cue). */
function dustHeap(g, x, y, w, t) {
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(2, 6, w * 0.55, w * 0.16, 0, 0, TAU); g.fill();
  for (const [dx, dy, r, c] of [[-w * 0.28, 0, w * 0.22, '#7d776d'], [w * 0.26, 2, w * 0.2, '#837c71'], [0, -4, w * 0.3, '#a49c8e'], [-w * 0.08, -10, w * 0.16, '#bdb5a6']]) {
    g.fillStyle = c; g.beginPath(); g.ellipse(dx, dy, r, r * 0.62, 0, Math.PI, 0); g.lineTo(dx + r, dy + r * 0.18); g.lineTo(dx - r, dy + r * 0.18); g.closePath(); g.fill();
  }
  g.fillStyle = 'rgba(236,228,210,.7)'; for (let k = 0; k < 6; k++) { const q = ((t * 0.4 + k / 6) % 1); g.globalAlpha = (1 - q) * 0.6; g.beginPath(); g.arc(-w * 0.3 + k * w * 0.12, -10 - q * 26, 2 + q * 2, 0, TAU); g.fill(); }
  g.restore();
}
/**
 * A word stone, top-left at (x, y). tile: { i, word, owner, revealed }. opts: flip 0..1 (turns over), rot (radians),
 * key (show owner small, as the Keeper would), hot (glow 0..1), dim
 * Revealed: the stone stays rock. An own gem SITS on it (cut = team), dust is a grey heap, the dragon is a
 * scorched slab with an open eye. Colour is never the only cue.
 */
export function drawStone(g, x, y, w, h, tile, t, o = {}) {
  const flip = o.flip ?? (tile.revealed ? 1 : 0);
  const showFace = flip >= 0.5;
  const sy = Math.abs(Math.cos(flip * Math.PI));
  const lift = Math.sin(flip * Math.PI) * 14;
  const shp = stoneShape(tile.i ?? 0, w, h);
  g.save();
  g.translate(x + w / 2, y + h / 2); g.rotate(o.rot || 0); g.translate(-w / 2, -h / 2);
  // cast shadow on the floor (grows as the stone lifts during a flip)
  g.save(); g.translate(5 + lift * 0.4, 10 + lift * 0.6); slabPath(g, shp.pts); g.fillStyle = 'rgba(0,0,0,.5)'; g.fill(); g.restore();
  g.translate(w / 2, h / 2 - lift); g.scale(1 + lift * 0.004, Math.max(0.04, sy) * (1 + lift * 0.004)); g.translate(-w / 2, -h / 2);
  const own = showFace && tile.revealed ? tile.owner : null;
  const tn = shp.tone * 0.12 - 0.06;
  let top = shade('#a6b09a', tn), bot = shade('#7c8873', tn), lip = '#39402f', ink = '#1b2019';
  if (own === 'dust') { top = '#7d7c74'; bot = '#5d5c55'; lip = '#2c2b27'; ink = '#e7e1d4'; }
  else if (own === 'dragon') { top = '#3a3034'; bot = '#1a1416'; lip = '#0b0809'; ink = '#efe2c8'; }
  else if (own) { top = shade('#8f9a85', tn); bot = shade('#68745f', tn); }
  // lip (thickness) then face
  g.save(); g.translate(0, 7); slabPath(g, shp.pts); g.fillStyle = lip; g.fill(); g.restore();
  slabPath(g, shp.pts); const gr = g.createLinearGradient(0, 0, w * 0.3, h); gr.addColorStop(0, top); gr.addColorStop(1, bot); g.fillStyle = gr; g.fill();
  g.lineWidth = 3; g.strokeStyle = 'rgba(15,18,12,.6)'; g.stroke();
  g.save(); slabPath(g, shp.pts); g.clip();
  // grain: speckles and one hairline crack
  const R = rng(31 + (tile.i ?? 0) * 7);
  for (let k = 0; k < 22; k++) { g.fillStyle = R() < 0.5 ? 'rgba(255,255,240,.12)' : 'rgba(0,0,0,.12)'; g.beginPath(); g.arc(R() * w, R() * h, 1 + R() * 2.2, 0, TAU); g.fill(); }
  g.strokeStyle = 'rgba(20,24,16,.35)'; g.lineWidth = 1.6; g.beginPath(); const cx = w * shp.cx; g.moveTo(cx, -2); g.lineTo(cx + 8, h * 0.22); g.lineTo(cx - 4, h * 0.36); g.stroke();
  // top-left light, lower-right shade (flat top-down; depth from light)
  const lg = g.createLinearGradient(0, 0, w, h); lg.addColorStop(0, 'rgba(255,250,230,.22)'); lg.addColorStop(0.4, 'rgba(255,250,230,0)'); lg.addColorStop(1, 'rgba(0,0,0,.18)'); g.fillStyle = lg; g.fillRect(0, 0, w, h);
  if (own === 'dragon') { const sg = g.createRadialGradient(w / 2, h * 0.6, 4, w / 2, h * 0.6, w * 0.6); sg.addColorStop(0, 'rgba(255,154,82,.35)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sg; g.fillRect(0, 0, w, h); }
  g.restore();
  if (own && own !== 'dust' && own !== 'dragon') { // a lit rim in the team's deep colour + its fabric, so the find reads from across the room
    g.save(); slabPath(g, shp.pts); g.lineWidth = 6; g.strokeStyle = TEAM[own].trim; g.stroke(); g.lineWidth = 2; g.strokeStyle = 'rgba(255,246,234,.7)'; g.stroke(); g.restore();
  }
  // key view (end of game / Keeper's eye): a small owner glyph in the corner
  if (!own && o.key) {
    const k = o.key;
    if (o.compact) { if (k === 'ember' || k === 'frost') drawGem(g, w - 13, 12, 9, k); else if (k === 'dragon') dragonEyeIcon(g, w - 15, 12, 18, t); else dustHeap(g, w - 14, 16, 16, t); }
    else if (k === 'ember' || k === 'frost') drawGem(g, w - 22, 22, 14, k); else if (k === 'dragon') dragonEyeIcon(g, w - 24, 22, 30, t); else dustHeap(g, w - 24, 28, 30, t);
  }
  if (o.hot) { slabPath(g, shp.pts); g.strokeStyle = rgba('#fff6ea', 0.6 * o.hot); g.lineWidth = 5; g.stroke(); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (o.compact) { // phone cell: the word is drawn by the phone; a revealed stone shows its find small in the corner
    if (own === 'ember' || own === 'frost') drawGem(g, w - 14, 13, 10, own);
    else if (own === 'dragon') dragonEyeIcon(g, w - 16, 13, 20, t);
    else if (own === 'dust') { g.strokeStyle = 'rgba(231,225,212,.8)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(w * 0.18, h / 2 + 1); g.lineTo(w * 0.82, h / 2 + 1); g.stroke(); }
  } else if (!own) {
    fitFont(g, tile.word, 30, 22, w - 28); chisel(g, tile.word, w / 2, h / 2 + 1);
  } else {
    fitFont(g, tile.word, 24, 22, w - 26);
    if (own === 'dust') { g.globalAlpha = 0.85; chisel(g, tile.word, w / 2, 24, ink, 'rgba(0,0,0,.4)'); g.globalAlpha = 1; dustHeap(g, w / 2, h - 18, 60, t); const tw = g.measureText(tile.word).width; g.strokeStyle = 'rgba(231,225,212,.8)'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2 - tw / 2 - 4, 25); g.lineTo(w / 2 + tw / 2 + 4, 25); g.stroke(); }
    else if (own === 'dragon') { chisel(g, tile.word, w / 2, 24, ink, 'rgba(0,0,0,.6)'); dragonEyeIcon(g, w / 2, h - 30, 44, t); }
    else { chisel(g, tile.word, w / 2, 24); g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(w / 2 + 3, h - 12, 22, 7, 0, 0, TAU); g.fill(); drawGem(g, w / 2, h - 33, 24, own, { glow: 0.5 }); }
  }
  if (o.dim) { slabPath(g, shp.pts); g.fillStyle = `rgba(10,6,8,${0.5 * o.dim})`; g.fill(); }
  g.restore();
}
function dustSwirl(g, x, y, r, t) {
  g.save(); g.translate(x, y); g.strokeStyle = 'rgba(236,228,210,.75)'; g.lineWidth = 3; g.lineCap = 'round';
  for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(-r * 0.6 + i * r * 0.6, Math.sin(i * 2) * 2, r * 0.28, Math.PI * 0.9, Math.PI * 2.4); g.stroke(); }
  g.restore();
}
export function dragonEyeIcon(g, x, y, w, t, open = 1) {
  g.save(); g.translate(x, y);
  g.beginPath(); g.moveTo(-w / 2, 0); g.quadraticCurveTo(0, -w * 0.42 * open, w / 2, 0); g.quadraticCurveTo(0, w * 0.42 * open, -w / 2, 0); g.closePath();
  const gr = g.createRadialGradient(0, 0, 2, 0, 0, w / 2); gr.addColorStop(0, '#fff2a8'); gr.addColorStop(0.6, '#ffb627'); gr.addColorStop(1, '#c2410c');
  g.fillStyle = gr; g.fill(); g.lineWidth = 3; g.strokeStyle = '#1a0508'; g.stroke();
  g.fillStyle = '#1a0508'; g.beginPath(); g.ellipse(0, 0, w * 0.06, w * 0.2 * open, 0, 0, TAU); g.fill();
  g.restore();
}

// ---------- the dragon, asleep along the bottom of the hoard ----------
// wake 0..1 lifts the head toward the board; eye 0..1 opens; fire 0..1 is the breath sweep.
const SPINE = (q) => { // body centreline from the tail (q=0, right) to the neck (q=1, left)
  const x = lerp(1225, 560, q);
  const y = 808 + Math.sin(q * Math.PI * 2.2) * 18 - q * 6;
  return [x, y];
};
export function drawCoins(g, t, seed = 5) {
  const R = rng(seed);
  for (let i = 0; i < 110; i++) {
    const x = 345 + R() * 910, y = 770 + R() * 120, r = 9 + R() * 6;
    g.fillStyle = '#7a5300'; g.beginPath(); g.ellipse(x, y + 3, r, r * 0.8, 0, 0, TAU); g.fill();
    g.fillStyle = R() < 0.5 ? '#ffd34d' : '#f2b62a'; g.beginPath(); g.ellipse(x, y, r, r * 0.8, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(122,83,0,.8)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x, y, r * 0.6, r * 0.45, 0, 0, TAU); g.stroke();
    if (R() < 0.08) { const s = (Math.sin(t * 3 + i) + 1) / 2; g.fillStyle = `rgba(255,255,255,${s})`; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, 2.5, 0, TAU); g.fill(); }
  }
}
export function drawDragon(g, t, { wake = 0, eye = 0, breath = 1, stir = 0 } = {}) {
  const BODY = '#6b1d2a', BELLY = '#e08a4a', SPIKE = '#f3e2c0', DARK = '#2a070d';
  const N = 46;
  const br = 1 + Math.sin(t * 1.6) * 0.03 * breath; // breathing
  // body segments, tail first, so the neck sits on top
  for (let i = 0; i <= N; i++) {
    const q = i / N; const [x, y] = SPINE(q);
    const r = (12 + 28 * Math.sin(Math.min(1, q * 1.25) * Math.PI * 0.55)) * br;
    g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(x + 6, y + 12, r, r * 0.8, 0, 0, TAU); g.fill();
    g.fillStyle = BODY; g.strokeStyle = DARK; g.lineWidth = 4; g.beginPath(); g.ellipse(x, y, r, r * 0.8, 0, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.ellipse(x - r * 0.3, y - r * 0.35, r * 0.45, r * 0.25, 0, 0, TAU); g.fill();
  }
  // spine plates
  for (let i = 2; i < N; i += 3) {
    const q = i / N; const [x, y] = SPINE(q); const r = 7 + 11 * Math.sin(Math.min(1, q * 1.25) * Math.PI * 0.55);
    g.fillStyle = SPIKE; g.strokeStyle = DARK; g.lineWidth = 3; g.beginPath(); g.moveTo(x - r * 0.6, y - r * 0.9); g.lineTo(x, y - r * 2.2); g.lineTo(x + r * 0.6, y - r * 0.9); g.closePath(); g.fill(); g.stroke();
  }
  // folded wing
  g.save(); g.translate(900, 786); g.fillStyle = '#4a111c'; g.strokeStyle = DARK; g.lineWidth = 4;
  g.beginPath(); g.moveTo(-120, 0); g.quadraticCurveTo(-40, -70, 140, -40); g.lineTo(90, -6); g.lineTo(50, -26); g.lineTo(10, 2); g.lineTo(-30, -18); g.lineTo(-70, 8); g.closePath(); g.fill(); g.stroke();
  g.restore();
  // tail tip
  { const [x, y] = SPINE(0); g.fillStyle = SPIKE; g.strokeStyle = DARK; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 4, y - 14); g.lineTo(x + 42, y - 4); g.lineTo(x + 4, y + 12); g.closePath(); g.fill(); g.stroke(); }
  // neck + head: lifts up and toward the board as it wakes
  const [nx, ny] = SPINE(1);
  const w = ease.out(clamp(wake));
  const hx = lerp(nx - 110, 520, w) + Math.sin(t * 1.2) * 4 * (1 - w) + stir * Math.sin(t * 30) * 3;
  const hy = lerp(ny - 10, 640, w);
  const hs = lerp(1, 1.55, w);
  // neck
  g.lineCap = 'round';
  g.strokeStyle = DARK; g.lineWidth = 62 * hs; g.beginPath(); g.moveTo(nx, ny); g.quadraticCurveTo(lerp(nx - 40, 380, w), lerp(ny, 760, w), hx + 30, hy + 6); g.stroke();
  g.strokeStyle = BODY; g.lineWidth = 54 * hs; g.stroke();
  g.strokeStyle = BELLY; g.lineWidth = 16 * hs; g.globalAlpha = 0.5; g.stroke(); g.globalAlpha = 1;
  // head (faces right, toward the board)
  g.save(); g.translate(hx, hy); g.scale(hs, hs); g.rotate(lerp(0.12, -0.35, w));
  // shadow grows with lift: depth without perspective
  g.fillStyle = `rgba(0,0,0,${0.35 + 0.2 * w})`; g.beginPath(); g.ellipse(10 + 30 * w, 22 + 50 * w, 74, 40, 0, 0, TAU); g.fill();
  // horns
  g.fillStyle = SPIKE; g.strokeStyle = DARK; g.lineWidth = 4;
  g.beginPath(); g.moveTo(-30, -30); g.quadraticCurveTo(-74, -58, -92, -40); g.quadraticCurveTo(-64, -40, -40, -14); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-26, 26); g.quadraticCurveTo(-70, 50, -88, 36); g.quadraticCurveTo(-60, 30, -38, 10); g.closePath(); g.fill(); g.stroke();
  // skull + snout
  g.fillStyle = BODY; g.beginPath(); g.moveTo(-50, -34); g.quadraticCurveTo(10, -46, 50, -22); g.quadraticCurveTo(84, -14, 86, 2); g.quadraticCurveTo(84, 18, 50, 24); g.quadraticCurveTo(10, 44, -50, 34); g.quadraticCurveTo(-70, 0, -50, -34); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.1)'; g.beginPath(); g.ellipse(-6, -20, 36, 10, -0.1, 0, TAU); g.fill();
  // nostrils
  g.fillStyle = DARK; g.beginPath(); g.ellipse(74, -7, 4, 3, 0, 0, TAU); g.ellipse(74, 9, 4, 3, 0, 0, TAU); g.fill();
  // mouth line opens with the fire
  // eye: a slit when asleep, a burning eye when awake
  if (eye < 0.05) { g.strokeStyle = DARK; g.lineWidth = 4; g.beginPath(); g.moveTo(-14, -18); g.quadraticCurveTo(0, -12, 14, -18); g.stroke(); }
  else { dragonEyeIcon(g, 0, -16, 40, t, eye); g.save(); g.globalAlpha = eye * 0.6; g.shadowColor = '#ffb627'; g.shadowBlur = 30; dragonEyeIcon(g, 0, -16, 40, t, eye); g.restore(); }
  g.restore();
  return { hx, hy, hs, mouth: [hx + 86 * hs * Math.cos(lerp(0.12, -0.35, w)), hy + 86 * hs * Math.sin(lerp(0.12, -0.35, w))] };
}
/** Sleep smoke rings drifting from the nostrils. */
export function drawSmoke(g, x, y, t, amt = 1) {
  for (let i = 0; i < 4; i++) {
    const q = ((t * 0.35 + i / 4) % 1);
    g.strokeStyle = `rgba(220,210,200,${(1 - q) * 0.45 * amt})`; g.lineWidth = 5 - q * 3;
    g.beginPath(); g.ellipse(x + q * 90, y - q * 120, 10 + q * 26, 6 + q * 14, 0, 0, TAU); g.stroke();
  }
}
/** The fire breath: a flame cone from the mouth sweeping across the board. sweep 0..1 */
export function drawFire(g, mx, my, sweep, t, amt = 1) {
  if (amt <= 0) return;
  const ang = lerp(-0.95, -0.2, ease.inOut(sweep));
  const len = 1250 * amt;
  g.save(); g.translate(mx, my); g.rotate(ang);
  for (const [w, c, a] of [[260, '#c2410c', 0.55], [170, '#ff7a1a', 0.75], [90, '#ffd34d', 0.9], [34, '#fff6ea', 0.9]]) {
    g.beginPath(); g.moveTo(0, -12);
    for (let i = 0; i <= 20; i++) { const q = i / 20; g.lineTo(q * len, -(12 + q * w) - Math.sin(q * 20 + t * 30) * 12 * q); }
    for (let i = 20; i >= 0; i--) { const q = i / 20; g.lineTo(q * len, (12 + q * w) + Math.sin(q * 17 + t * 27) * 12 * q); }
    g.closePath(); g.globalAlpha = a * amt; g.fillStyle = c; g.fill();
  }
  g.restore(); g.globalAlpha = 1;
}
