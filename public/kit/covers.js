// Game box covers, drawn on canvas: drawCover(ctx, id, w, h, t, { radius, scene }). Used by the lobby shelf on
// the TV and the game picker on phones. One bold motif on a two-tone ground, no text, readable at 56 px.
// scene: true adds a floor and one of the cast reacting to the motif (use it at 96 px and up).
// A game with no motif here (a new one) gets a plain ground; add its motif and colours when you add the game.
import { shade, SEATS } from './palette.js';
import { drawPawn } from './pawn.js';

const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const poly = (c, pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
const FALLBACK_BG = ['#7d4a86', '#45184f'];
export const COVER_BG = {
  tidewake: ['#0e6f7a', '#0a4d63'],
  doodle: ['#ffd9a0', '#f2a65a'],
  hoard: ['#2f7d55', '#174a33'],
  openmic: ['#e2435a', '#8f1d3c'],
  tales: ['#6a4bc4', '#3a2577'],
  finish: ['#1f7a8c', '#0e4552'],
  tint: ['#f6efe4', '#e2d5c3'],
  tunein: ['#2b2f5e', '#171a3a'],
  fuse: ['#8a5a3c', '#4e3020'],
  gala: ['#4a3f9e', '#221c55'],
  henhouse: ['#f3c25a', '#c98a2a'],
  shed: ['#2d8a6a', '#145240'],
  wreckers: ['#26425e', '#121f2e'],
  rajdhani: ['#e8b04a', '#b8742a'],
  bazaar: ['#d8573a', '#8e2f1e'],
  deepdive: ['#1d8fb0', '#0b4a66'],
  bumper: ['#ff8a3d', '#c4461a'],
  sumo: ['#f4d9a8', '#d9a85c'],
  potato: ['#7c4ad1', '#45218a'],
  pillowfort: ['#9fd3f5', '#5a9ed0'],
  stickup: ['#ffcf3f', '#e09b12'],
};

const INK = '#1d1020', CARD = '#fff6ea';
const TAU = Math.PI * 2;
function blob(c, x, y, r, fill, stroke = INK, lw = 0.035) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = fill; c.fill(); if (stroke) { c.lineWidth = lw; c.strokeStyle = stroke; c.stroke(); } }
function line(c, pts, col, lw) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); }
function hexAt(c, x, y, r) { c.beginPath(); for (let k = 0; k < 6; k++) { const a = (-90 + 60 * k) * Math.PI / 180; k ? c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); }

// Motifs are drawn in a unit box: (0,0) centre, ±0.5 edges. lineWidth values are in those units.
const MOTIF = {
  tidewake(c, t) {
    // an organic volcanic island (no hex grid): sand ring, jungle, a smoking cone and a lighthouse on the point
    const R = (a) => 0.36 + 0.05 * Math.sin(a * 3 + 0.6) + 0.035 * Math.sin(a * 5 + 2);
    const shape = (k, dy = 0) => { c.beginPath(); for (let i = 0; i <= 48; i++) { const a = i / 48 * TAU; const r = R(a) * k; const x = Math.cos(a) * r * 1.15, y = Math.sin(a) * r * 0.82 + dy; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath(); };
    const sw = 0.5 + 0.5 * Math.sin(t * 2);
    shape(1.12 + 0.03 * sw, 0.02); c.fillStyle = 'rgba(255,255,255,.22)'; c.fill();
    shape(1.0, 0.02); c.fillStyle = '#f3d79c'; c.fill(); c.lineWidth = 0.014; c.strokeStyle = 'rgba(0,0,0,.25)'; c.stroke();
    shape(0.8, 0.0); c.fillStyle = '#4fae54'; c.fill();
    c.fillStyle = '#3a8f44'; for (const [x, y] of [[-0.25, 0.06], [-0.16, 0.14], [0.2, 0.12], [0.27, 0.0]]) { c.beginPath(); c.arc(x, y, 0.045, 0, TAU); c.fill(); }
    poly(c, [[-0.17, 0.04], [-0.02, -0.2], [0.05, -0.2], [0.18, 0.04]]); c.fillStyle = '#6b4a3c'; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.016; c.stroke();
    poly(c, [[-0.03, -0.19], [0.06, -0.19], [0.04, -0.15], [-0.02, -0.15]]); c.fillStyle = '#ff5a1f'; c.fill();
    const p = (t * 0.6) % 1; c.globalAlpha = 1 - p; blob(c, 0.02 + p * 0.04, -0.25 - p * 0.16, 0.04 + p * 0.05, '#e2d8d4', null); c.globalAlpha = 1;
    // lighthouse on the east point, with a beam
    c.save(); c.translate(0.36, -0.02); const bm = Math.sin(t * 1.4) * 0.3; poly(c, [[0, -0.12], [0.4, -0.22 + bm], [0.4, -0.04 + bm]]); c.fillStyle = 'rgba(255,240,170,.35)'; c.fill();
    poly(c, [[-0.03, 0.04], [-0.018, -0.1], [0.018, -0.1], [0.03, 0.04]]); c.fillStyle = CARD; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.012; c.stroke(); c.fillStyle = '#e8432f'; c.fillRect(-0.024, -0.04, 0.048, 0.025); blob(c, 0, -0.115, 0.022, '#ffd34d', INK, 0.01); c.restore();
  },
  doodle(c, t) {
    c.save(); c.rotate(-0.08); rr(c, -0.34, -0.22, 0.68, 0.46, 0.04); c.fillStyle = CARD; c.fill(); c.lineWidth = 0.025; c.strokeStyle = INK; c.stroke();
    line(c, [[-0.34, -0.22], [0, 0.04], [0.34, -0.22]], INK, 0.025);
    const q = (t * 0.5) % 1; line(c, [[-0.2, 0.15], [-0.1, 0.08], [0, 0.16], [0.1, 0.07], [0.18, 0.14]].slice(0, 2 + Math.floor(q * 4)), '#e8432f', 0.03); c.restore();
    c.save(); c.translate(0.26, -0.3); c.rotate(0.7); rr(c, -0.04, -0.2, 0.08, 0.3, 0.02); c.fillStyle = '#ffcf3f'; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.02; c.stroke(); poly(c, [[-0.04, 0.1], [0.04, 0.1], [0, 0.18]]); c.fillStyle = '#f2d2b0'; c.fill(); c.stroke(); c.restore();
  },
  hoard(c, t) {
    const g = ['#ff5d8f', '#4cb3ff', '#ffc23a', '#2ed3a0', '#b07cff'];
    for (let i = 0; i < 9; i++) { const x = -0.3 + (i % 5) * 0.15 + (i > 4 ? 0.075 : 0), y = 0.22 - (i > 4 ? 0.1 : 0); c.save(); c.translate(x, y); poly(c, [[0, -0.07], [0.07, 0], [0, 0.07], [-0.07, 0]]); c.fillStyle = g[i % 5]; c.fill(); c.lineWidth = 0.015; c.strokeStyle = INK; c.stroke(); c.restore(); }
    const o = 0.5 + 0.5 * Math.sin(t * 1.3); c.beginPath(); c.ellipse(0, -0.1, 0.26, 0.04 + 0.1 * o, 0, 0, TAU); c.fillStyle = '#ffd34d'; c.fill(); c.lineWidth = 0.025; c.strokeStyle = INK; c.stroke();
    c.beginPath(); c.ellipse(0, -0.1, 0.03, 0.03 + 0.08 * o, 0, 0, TAU); c.fillStyle = INK; c.fill();
  },
  openmic(c, t) {
    c.save(); c.rotate(-0.35 + Math.sin(t * 2) * 0.05);
    rr(c, -0.05, -0.02, 0.1, 0.36, 0.04); c.fillStyle = '#3a3340'; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.02; c.stroke();
    blob(c, 0, -0.14, 0.14, '#c7c9d6', INK, 0.025); for (let i = -2; i <= 2; i++) line(c, [[i * 0.045, -0.25], [i * 0.045, -0.03]], 'rgba(0,0,0,.25)', 0.012);
    c.restore(); for (let i = 0; i < 3; i++) { c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 4 + i); c.beginPath(); c.arc(0.05, -0.2, 0.22 + i * 0.08, -0.7, -0.1); c.strokeStyle = CARD; c.lineWidth = 0.025; c.stroke(); } c.globalAlpha = 1;
  },
  tales(c, t) {
    rr(c, -0.34, -0.3, 0.68, 0.42, 0.12); c.fillStyle = CARD; c.fill(); c.lineWidth = 0.025; c.strokeStyle = INK; c.stroke();
    poly(c, [[-0.1, 0.1], [-0.2, 0.26], [0.04, 0.11]]); c.fill(); c.stroke();
    rr(c, -0.24, -0.16, 0.2, 0.05, 0.02); c.fillStyle = INK; c.fill(); rr(c, 0.06, -0.16, 0.18, 0.05, 0.02); c.fill();
    c.setLineDash([0.04, 0.03]); line(c, [[-0.24, -0.03], [0.24, -0.03]], '#6a4bc4', 0.035); c.setLineDash([]);
    const n = 0.04 + 0.03 * Math.sin(t * 2); c.save(); c.translate(0.26, 0.26); blob(c, 0, 0, 0.09, '#ffb3a0', INK, 0.02); line(c, [[0.06, 0], [0.16 + n, -0.02]], '#e08a7a', 0.05); c.restore();
  },
  tint(c, t) {
    for (let i = 0; i < 12; i++) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 0.38, (i / 12) * TAU + t * 0.2, ((i + 1) / 12) * TAU + t * 0.2); c.closePath(); c.fillStyle = `hsl(${i * 30},80%,60%)`; c.fill(); }
    blob(c, 0, 0, 0.12, CARD, INK, 0.02); c.beginPath(); c.arc(0, 0, 0.38, 0, TAU); c.strokeStyle = INK; c.lineWidth = 0.025; c.stroke();
    c.save(); c.translate(0.18, -0.16); poly(c, [[0, 0], [0.07, -0.16], [-0.07, -0.16]]); c.fillStyle = '#e8432f'; c.fill(); c.stroke(); blob(c, 0, -0.18, 0.07, '#e8432f', INK, 0.02); c.restore();
  },
  tunein(c, t) {
    blob(c, 0, 0.02, 0.36, '#e9dccd', INK, 0.03); c.beginPath(); c.arc(0, 0.02, 0.36, Math.PI * 1.15, Math.PI * 1.85); c.lineTo(0, 0.02); c.closePath(); c.fillStyle = '#ff7ac8'; c.fill();
    for (let i = 0; i <= 10; i++) { const a = Math.PI + (i / 10) * Math.PI; line(c, [[Math.cos(a) * 0.3, 0.02 + Math.sin(a) * 0.3], [Math.cos(a) * 0.34, 0.02 + Math.sin(a) * 0.34]], INK, 0.015); }
    const a = Math.PI * 1.5 + Math.sin(t * 0.9) * 0.6; line(c, [[0, 0.02], [Math.cos(a) * 0.3, 0.02 + Math.sin(a) * 0.3]], '#e8432f', 0.03); blob(c, 0, 0.02, 0.05, INK, null);
  },
  fuse(c, t) {
    blob(c, 0, 0.06, 0.28, '#2a2530', INK, 0.025); blob(c, -0.1, -0.04, 0.06, 'rgba(255,255,255,.3)', null);
    rr(c, -0.07, -0.27, 0.14, 0.08, 0.02); c.fillStyle = '#5d5a66'; c.fill(); c.stroke();
    line(c, [[0, -0.27], [0.08, -0.36], [0.18, -0.34]], '#c9a27a', 0.025);
    const f = 0.5 + 0.5 * Math.sin(t * 20); blob(c, 0.19, -0.35, 0.04 + 0.02 * f, '#ffcf3f', null); blob(c, 0.19, -0.35, 0.02, '#fff', null);
  },
  gala(c, t) {
    c.save(); c.translate(0, -0.02); poly(c, [[-0.26, -0.1], [-0.14, -0.24], [0.14, -0.24], [0.26, -0.1], [0, 0.3]]); c.fillStyle = '#8fd3ff'; c.fill(); c.lineWidth = 0.025; c.strokeStyle = INK; c.stroke();
    line(c, [[-0.26, -0.1], [0.26, -0.1]], INK, 0.018); line(c, [[-0.08, -0.1], [0, 0.3], [0.08, -0.1]], 'rgba(0,0,0,.3)', 0.014); poly(c, [[-0.14, -0.24], [-0.08, -0.1], [0, -0.24], [0.08, -0.1], [0.14, -0.24]]); c.fillStyle = '#d6f0ff'; c.fill();
    const s = (t * 0.7) % 1; c.globalAlpha = Math.sin(s * Math.PI); c.translate(0.18, -0.24); c.rotate(s); poly(c, [[0, -0.07], [0.02, -0.02], [0.07, 0], [0.02, 0.02], [0, 0.07], [-0.02, 0.02], [-0.07, 0], [-0.02, -0.02]]); c.fillStyle = CARD; c.fill(); c.restore();
  },
  henhouse(c, t) {
    c.beginPath(); c.ellipse(0, 0.2, 0.36, 0.12, 0, 0, TAU); c.fillStyle = '#a8763a'; c.fill(); c.lineWidth = 0.02; c.strokeStyle = INK; c.stroke();
    for (const x of [-0.12, 0.02, 0.14]) { c.beginPath(); c.ellipse(x, 0.12, 0.07, 0.09, 0, 0, TAU); c.fillStyle = CARD; c.fill(); c.stroke(); }
    const p = Math.max(0, Math.sin(t * 1.2)); c.save(); c.translate(0, -0.18 + (1 - p) * 0.08);
    poly(c, [[-0.2, -0.1], [-0.12, -0.3], [-0.04, -0.12], [0.04, -0.12], [0.12, -0.3], [0.2, -0.1], [0, 0.08]]); c.fillStyle = '#ff8a3d'; c.fill(); c.stroke();
    blob(c, -0.07, -0.06, 0.025, INK, null); blob(c, 0.07, -0.06, 0.025, INK, null); c.restore();
  },
  shed(c, t) {
    const cols = ['#e8432f', INK, '#e8432f'];
    [-0.35, 0, 0.35].forEach((a, i) => { c.save(); c.rotate(a + Math.sin(t + i) * 0.03); c.translate(0, 0.04); rr(c, -0.14, -0.3, 0.28, 0.4, 0.04); c.fillStyle = CARD; c.fill(); c.lineWidth = 0.02; c.strokeStyle = INK; c.stroke(); blob(c, 0, -0.1, 0.06, cols[i], null); c.restore(); });
  },
  wreckers(c, t) {
    c.save(); c.translate(0, 0.08);
    const a = Math.sin(t * 0.8) * 0.8; c.save(); c.translate(0, -0.26); c.rotate(a); const g = c.createLinearGradient(0, 0, 0.45, 0); g.addColorStop(0, 'rgba(255,230,140,.8)'); g.addColorStop(1, 'rgba(255,230,140,0)'); poly(c, [[0, 0], [0.5, -0.1], [0.5, 0.1]]); c.fillStyle = g; c.fill(); c.restore();
    poly(c, [[-0.08, 0.2], [-0.05, -0.2], [0.05, -0.2], [0.08, 0.2]]); c.fillStyle = CARD; c.fill(); c.lineWidth = 0.02; c.strokeStyle = INK; c.stroke();
    c.fillStyle = '#e8432f'; c.fillRect(-0.065, -0.05, 0.13, 0.06); rr(c, -0.06, -0.3, 0.12, 0.1, 0.02); c.fillStyle = '#ffe58a'; c.fill(); c.stroke();
    poly(c, [[-0.4, 0.3], [-0.25, 0.14], [-0.12, 0.3]]); c.fillStyle = '#3d4452'; c.fill(); poly(c, [[0.1, 0.3], [0.28, 0.12], [0.42, 0.3]]); c.fill(); c.restore();
  },
  rajdhani(c, t) {
    c.save(); c.rotate(-0.3); for (let i = -4; i <= 4; i++) { rr(c, i * 0.09 - 0.015, -0.12, 0.03, 0.24, 0.01); c.fillStyle = '#7a4a24'; c.fill(); }
    line(c, [[-0.45, -0.07], [0.45, -0.07]], '#3d3540', 0.025); line(c, [[-0.45, 0.07], [0.45, 0.07]], '#3d3540', 0.025);
    const x = ((t * 0.15) % 1.2) - 0.6; rr(c, x - 0.12, -0.12, 0.24, 0.2, 0.05); c.fillStyle = '#d8573a'; c.fill(); c.lineWidth = 0.02; c.strokeStyle = INK; c.stroke(); rr(c, x + 0.02, -0.09, 0.07, 0.06, 0.01); c.fillStyle = '#ffe58a'; c.fill(); c.restore();
  },
  bazaar(c, t) {
    c.beginPath(); c.moveTo(-0.3, 0.25); c.quadraticCurveTo(-0.25, -0.1, 0, -0.2); c.quadraticCurveTo(0.25, -0.1, 0.3, 0.25); c.closePath(); c.fillStyle = '#e8b04a'; c.fill(); c.lineWidth = 0.025; c.strokeStyle = INK; c.stroke();
    for (const [x, y, col] of [[-0.12, 0.08, '#d8573a'], [0.1, 0.04, '#7a2a6a'], [0, 0.18, '#4fae54']]) { c.beginPath(); c.moveTo(x - 0.1, y + 0.06); c.quadraticCurveTo(x, y - 0.1, x + 0.1, y + 0.06); c.closePath(); c.fillStyle = col; c.fill(); }
    const b = Math.sin(t * 3) * 0.01; blob(c, 0.28, -0.22 + b, 0.07, '#ffd34d', INK, 0.02); blob(c, 0.18, -0.3 - b, 0.06, '#ffd34d', INK, 0.02);
  },
  deepdive(c, t) {
    rr(c, -0.3, -0.16, 0.6, 0.28, 0.12); c.fillStyle = '#ffcf3f'; c.fill(); c.lineWidth = 0.03; c.strokeStyle = INK; c.stroke();
    rr(c, -0.24, -0.11, 0.21, 0.18, 0.07); c.fillStyle = '#8fd3ff'; c.fill(); c.stroke(); rr(c, 0.03, -0.11, 0.21, 0.18, 0.07); c.fill(); c.stroke();
    for (let i = 0; i < 4; i++) { const q = (t * 0.5 + i * 0.25) % 1; c.globalAlpha = 1 - q; c.beginPath(); c.arc(0.3 + Math.sin(q * 6 + i) * 0.03, 0.1 - q * 0.5, 0.03 + i * 0.008, 0, TAU); c.strokeStyle = CARD; c.lineWidth = 0.015; c.stroke(); } c.globalAlpha = 1;
  },
  bumper(c, t) {
    c.beginPath(); c.ellipse(0, 0.12, 0.42, 0.18, 0, 0, TAU); c.fillStyle = '#5a2a14'; c.fill();
    const k = Math.sin(t * 3) * 0.04; for (const [x, col] of [[-0.15 - k, '#4cb3ff'], [0.15 + k, '#ffc23a']]) { rr(c, x - 0.12, -0.04, 0.24, 0.16, 0.07); c.fillStyle = col; c.fill(); c.lineWidth = 0.02; c.strokeStyle = INK; c.stroke(); blob(c, x, -0.04, 0.05, shade(col, -0.3), INK, 0.015); }
  },
  sumo(c, t) {
    c.save(); c.rotate(t * 0.8); blob(c, 0, 0, 0.38, '#e0b46c', INK, 0.025); c.beginPath(); c.arc(0, 0, 0.3, 0, TAU); c.strokeStyle = CARD; c.lineWidth = 0.025; c.stroke(); line(c, [[-0.08, -0.05], [-0.08, 0.05]], INK, 0.025); line(c, [[0.08, -0.05], [0.08, 0.05]], INK, 0.025); c.restore();
    blob(c, -0.14, -0.06, 0.08, '#ff5d5d', INK, 0.02); blob(c, 0.14, 0.06, 0.08, '#2ed3a0', INK, 0.02);
  },
  potato(c, t) {
    const w = Math.sin(t * 12) * 0.03; c.save(); c.rotate(w); c.beginPath(); c.ellipse(0, 0.04, 0.3, 0.22, -0.3, 0, TAU); c.fillStyle = '#c99a5b'; c.fill(); c.lineWidth = 0.025; c.strokeStyle = INK; c.stroke();
    for (const [x, y] of [[-0.12, 0], [0.06, 0.1], [0.12, -0.06]]) blob(c, x, y, 0.02, '#8a6232', null);
    line(c, [[0.2, -0.12], [0.3, -0.28]], '#c9a27a', 0.025); const f = 0.5 + 0.5 * Math.sin(t * 20); blob(c, 0.3, -0.29, 0.035 + 0.02 * f, '#ffcf3f', null); c.restore();
  },
  finish(c, t) {
    // a big round buzzer being slapped, and a shout bubble bursting out of it
    const press = Math.max(0, Math.sin(t * 5)) ** 6 * 0.035;
    c.beginPath(); c.ellipse(0.06, 0.24, 0.26, 0.08, 0, 0, TAU); c.fillStyle = '#3a3340'; c.fill(); c.lineWidth = 0.02; c.strokeStyle = INK; c.stroke();
    rr(c, -0.2, 0.12, 0.52, 0.12, 0.02); c.fillStyle = '#3a3340'; c.fill(); c.stroke();
    c.beginPath(); c.ellipse(0.06, 0.12 + press, 0.2, 0.07, 0, 0, TAU); c.fillStyle = '#e8432f'; c.fill(); c.stroke();
    c.beginPath(); c.ellipse(0.06, 0.08 + press, 0.2, 0.07, 0, 0, TAU); c.fillStyle = '#ff6a4a'; c.fill(); c.stroke();
    c.save(); c.translate(-0.12, -0.2); c.rotate(-0.12);
    rr(c, -0.2, -0.13, 0.4, 0.22, 0.08); c.fillStyle = CARD; c.fill(); c.lineWidth = 0.022; c.strokeStyle = INK; c.stroke();
    poly(c, [[0.02, 0.09], [0.12, 0.19], [0.1, 0.09]]); c.fill(); c.stroke();
    rr(c, -0.02, -0.09, 0.04, 0.1, 0.02); c.fillStyle = INK; c.fill(); blob(c, 0, 0.05, 0.022, INK, null);
    c.restore();
    const k = 0.6 + 0.4 * Math.sin(t * 5);
    c.globalAlpha = k; for (const a of [-0.5, -0.15, 0.2]) line(c, [[0.18 + Math.cos(a) * 0.12, -0.24 + Math.sin(a) * 0.12], [0.18 + Math.cos(a) * 0.2, -0.24 + Math.sin(a) * 0.2]], CARD, 0.025); c.globalAlpha = 1;
  },
  pillowfort(c, t) {
    for (const [x, y, col] of [[-0.2, 0.18, '#fff6ea'], [0.06, 0.18, '#ff9fbf'], [-0.07, 0.02, '#ffe58a'], [0.2, 0.02, '#fff6ea']]) { rr(c, x - 0.13, y - 0.08, 0.26, 0.15, 0.06); c.fillStyle = col; c.fill(); c.lineWidth = 0.02; c.strokeStyle = INK; c.stroke(); }
    const q = (t * 0.6) % 1; c.save(); c.translate(-0.3 + q * 0.6, -0.3 + Math.sin(q * Math.PI) * -0.08); c.rotate(q * 6); rr(c, -0.07, -0.05, 0.14, 0.1, 0.04); c.fillStyle = '#a77bff'; c.fill(); c.stroke(); c.restore();
  },
  stickup(c, t) {
    const s = Math.sin(t * 6) * 0.15;
    for (const [x, d, col] of [[-0.16, 1, INK], [0.16, -1, '#e8432f']]) { c.save(); c.translate(x, 0); blob(c, 0, -0.2, 0.07, CARD, col, 0.025); line(c, [[0, -0.13], [0, 0.08], [-0.08, 0.26]], col, 0.03); line(c, [[0, 0.08], [0.08, 0.26]], col, 0.03); line(c, [[0, -0.06], [d * 0.12, -0.12 + s * d]], col, 0.03); c.restore(); }
    line(c, [[-0.04, -0.12 + s], [0.12, -0.3 + s]], '#8a5a3c', 0.03);
  },
};

// scene covers: which cast member stars on each box, and how they react (pawn-in-scene, not a pictogram)
const STAR = { tidewake: [3, 'wave'], doodle: [4, 'thinking'], hoard: [1, 'hop'], openmic: [5, 'cheer'], tales: [6, 'thinking'], finish: [2, 'cheer'], tint: [8, 'wave'], tunein: [2, 'idle'], fuse: [7, 'sad'], gala: [4, 'thinking'], henhouse: [3, 'hop'], shed: [0, 'cheer'], wreckers: [9, 'thinking'], rajdhani: [7, 'wave'], bazaar: [9, 'cheer'], deepdive: [1, 'wave'], bumper: [0, 'hop'], sumo: [2, 'cheer'], potato: [5, 'sad'], pillowfort: [6, 'cheer'], stickup: [3, 'hop'] };

/** Paint game `id`'s cover into (0,0,w,h) of ctx. t = seconds (motifs idle-animate).
 *  scene: true (v2.1) turns the motif into a small scene: a floor, the motif as the set piece and one of
 *  the cast reacting to it. Use it at 96 px and up (picker tiles, TV preview); keep plain covers for tiny chips. */
export function drawCover(c, id, w, h, t = 0, { radius = 0, scene = false } = {}) {
  if (scene) return drawCoverScene(c, id, w, h, t, { radius });
  const g = COVER_BG[id] ? { bg: COVER_BG[id] } : { bg: FALLBACK_BG };
  c.save();
  if (radius) { rr(c, 0, 0, w, h, radius); c.clip(); }
  const gr = c.createLinearGradient(0, 0, w * 0.4, h);
  gr.addColorStop(0, g.bg[0]); gr.addColorStop(1, g.bg[1]);
  c.fillStyle = gr; c.fillRect(0, 0, w, h);
  // soft key light top-left
  const rg = c.createRadialGradient(w * 0.25, h * 0.15, 0, w * 0.25, h * 0.15, Math.max(w, h) * 0.8);
  rg.addColorStop(0, 'rgba(255,255,255,.22)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = rg; c.fillRect(0, 0, w, h);
  const s = Math.min(w, h) * 0.92;
  c.translate(w / 2, h / 2); c.scale(s, s);
  MOTIF[id]?.(c, t);
  c.restore();
}

function drawCoverScene(c, id, w, h, t, { radius = 0 } = {}) {
  const g = COVER_BG[id] ? { bg: COVER_BG[id] } : { bg: FALLBACK_BG };
  c.save();
  if (radius) { rr(c, 0, 0, w, h, radius); c.clip(); }
  const gr = c.createLinearGradient(0, 0, w * 0.4, h); gr.addColorStop(0, g.bg[0]); gr.addColorStop(1, g.bg[1]); c.fillStyle = gr; c.fillRect(0, 0, w, h);
  const rg = c.createRadialGradient(w * 0.4, h * 0.3, 0, w * 0.4, h * 0.3, Math.max(w, h) * 0.75); rg.addColorStop(0, 'rgba(255,255,255,.28)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = rg; c.fillRect(0, 0, w, h);
  // the floor the scene stands on
  const fy = h * 0.8; c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(0, fy, w, h - fy); c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(0, fy, w, Math.max(1, h * 0.012));
  // set piece: the motif, a little left of centre, with its own shadow on the floor
  const s = Math.min(w, h) * 0.82, mx = w * 0.42, my = h * 0.44;
  c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(mx, fy + h * 0.02, s * 0.32, h * 0.035, 0, 0, Math.PI * 2); c.fill();
  c.save(); c.translate(mx, my); c.scale(s, s); MOTIF[id]?.(c, t); c.restore();
  // the star of the box: a cast pawn reacting at the right
  const [seat, pose] = STAR[id] || [0, 'idle'];
  drawPawn(c, w * (pose === 'thinking' ? 0.74 : 0.8), fy + h * 0.04, h * 0.42, SEATS[seat], { pose, t: t + seat, host: false, bot: false });
  c.restore();
}
