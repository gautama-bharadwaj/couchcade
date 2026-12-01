// How-to-play pictures for Doodle Post (steps in server/games/doodle.js), drawn with the game's
// own pieces (public/art/doodle.js): envelopes, sketchbook pages, a phone that draws, the stamp.

import { drawEnvelope, drawGoldStar, drawPencil, drawSketch, drawStamp, drawWritten, GOLD } from '../../../art/doodle.js';
import { inkPoints } from '../../../art/ink.js';
import { easeBack } from '../../../art/cards.js';
import { arrow, ease, label, lerp, pawn, phone, seg } from './kit.js';

// Two little doodles (1000 x 1000 pages): a banana, and a crescent moon that looks a lot like it.
const curve = (pts) => pts;
const BANANA = [
  { pen: 3, width: 3, pts: curve([200, 360, 300, 600, 500, 720, 720, 680, 840, 560, 700, 600, 520, 600, 360, 500, 260, 360]) },
  { pen: 7, width: 2, pts: [200, 360, 170, 300] },
  { pen: 0, width: 1, pts: [210, 380, 320, 610, 510, 730, 730, 690, 850, 560] },
];
const MOON = [
  { pen: 5, width: 3, pts: [620, 200, 420, 260, 330, 480, 420, 700, 640, 780, 520, 650, 500, 480, 540, 320, 620, 200] },
  { pen: 3, width: 2, pts: [760, 300] },
  { pen: 3, width: 2, pts: [820, 560] },
  { pen: 3, width: 1, pts: [700, 760] },
];
const COLORS = ['#ff5a5f', '#3fa7ff', '#4cd97b', '#ffc93c'];

export default function drawRules(ctx, art, t, box) {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  ctx.save();
  ({ word, draw, pass, reveal, score }[art] ?? (() => {}))(ctx, t, cx, cy, box);
  ctx.restore();
}

// Three secret words; one is picked and goes into its envelope.
function word(ctx, t, cx, cy) {
  const words = ['rocket', 'banana', 'ghost'];
  words.forEach((w, i) => {
    const x = cx + (i - 1) * 300;
    const pickedK = i === 1 ? ease(seg(t, 2, 2.8)) : 0;
    const a = ease(seg(t, 0.2 + i * 0.25, 0.7 + i * 0.25));
    ctx.save();
    ctx.globalAlpha = a * (i === 1 || t < 2 ? 1 : 1 - 0.6 * seg(t, 2, 2.5));
    drawEnvelope(ctx, x, cy + 90, 170, COLORS[i], { open: i === 1 ? 1 - pickedK : 1, seal: i === 1 && t > 2.9 });
    if (i !== 1 || pickedK < 1) {
      const y = cy - 70 + pickedK * 130;
      drawWritten(ctx, w, x - 95, y - 95, 190, { tilt: (i - 1) * 0.06, word: false });
    }
    ctx.restore();
  });
  if (t > 2.9) drawStamp(ctx, cx + 70, cy + 40, 80 * easeBack(seg(t, 2.9, 3.2)), 'SECRET', '#c0392b', -0.3);
  label(ctx, 'Pick one: only you see it', cx, cy + 200, seg(t, 1, 1.5));
}

// A phone draws a banana, line by line.
function draw(ctx, t, cx, cy) {
  const k = seg(t, 0.4, 3.4);
  const total = inkPoints(BANANA);
  phone(ctx, cx - 120, cy, 1.35, (g, w, h) => {
    g.fillStyle = '#e9ecf2';
    g.font = '800 15px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('Draw: “Banana”', w / 2, 26);
    drawSketch(g, BANANA, 8, 44, w - 16, { upTo: Math.ceil(total * k), shadow: false });
  });
  // The pencil following the line.
  const s = BANANA[0].pts;
  const i = Math.min(s.length / 2 - 1, Math.floor((s.length / 2) * k));
  const px = cx - 120 - 92 + ((s[i * 2] ?? 500) / 1000) * 184;
  const py = cy - 130 + 30 + ((s[i * 2 + 1] ?? 500) / 1000) * 184;
  if (k < 1) drawPencil(ctx, px + 38, py - 30, 90, -0.9, '#ffd23f');
  // No letters.
  const a = seg(t, 1.5, 2);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.font = '900 64px Georgia, serif';
  ctx.fillStyle = '#f2ead8';
  ctx.textAlign = 'center';
  ctx.fillText('ABC', cx + 260, cy + 10);
  ctx.strokeStyle = '#ff5a5f';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + 180, cy + 20);
  ctx.lineTo(cx + 180 + 160 * seg(t, 2, 2.4), cy - 40 * seg(t, 2, 2.4));
  ctx.stroke();
  ctx.restore();
  label(ctx, 'Pictures only', cx + 260, cy + 80, seg(t, 2.4, 2.8));
}

// Four players in a row; the book's pages appear above them in turn.
function pass(ctx, t, cx, cy) {
  const S = 160;
  const pages = [
    (x, y) => drawWritten(ctx, 'banana', x, y, S, { word: true, color: COLORS[0] }),
    (x, y, a) => drawSketch(ctx, BANANA, x, y, S, { upTo: Math.ceil(inkPoints(BANANA) * a) }),
    (x, y) => drawWritten(ctx, 'moon', x, y, S, { color: COLORS[2] }),
    (x, y, a) => drawSketch(ctx, MOON, x, y, S, { upTo: Math.ceil(inkPoints(MOON) * a) }),
  ];
  for (let i = 0; i < 4; i++) {
    const x = cx + (i - 1.5) * 240;
    pawn(ctx, x, cy + 150, COLORS[i], { r: 30 });
    const at = 0.3 + i * 1.1;
    const a = ease(seg(t, at, at + 0.5));
    if (a <= 0) continue;
    ctx.save();
    ctx.globalAlpha = a;
    pages[i](x - S / 2, cy - 140 + (1 - a) * 60, seg(t, at, at + 1));
    ctx.restore();
    if (i) arrow(ctx, x - 240 + 90, cy - 70, x - 90, cy - 70, { bend: 30, k: seg(t, at - 0.3, at), color: GOLD });
  }
  label(ctx, 'You only see the page before yours', cx, cy + 210, seg(t, 4, 4.5));
}

// The TV opens a book: the pages slide in one after another.
function reveal(ctx, t, cx, cy) {
  ctx.fillStyle = '#10181d';
  ctx.strokeStyle = '#3a4a52';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(cx - 420, cy - 190, 840, 340, 18);
  ctx.fill();
  ctx.stroke();
  const S = 140;
  const draws = [
    (x, y) => drawWritten(ctx, 'banana', x, y, S, { word: true, color: COLORS[0] }),
    (x, y) => drawSketch(ctx, BANANA, x, y, S),
    (x, y) => drawWritten(ctx, 'moon', x, y, S, { color: COLORS[2] }),
    (x, y) => drawSketch(ctx, MOON, x, y, S),
    (x, y) => drawWritten(ctx, 'night sky', x, y, S, { color: COLORS[0] }),
  ];
  draws.forEach((d, i) => {
    const at = 0.3 + i * 0.8;
    const a = easeBack(seg(t, at, at + 0.45));
    if (a <= 0) return;
    d(cx - 400 + i * 160 + (1 - a) * 300, cy - 110);
  });
  pawn(ctx, cx + 330, cy + 220, COLORS[0], { r: 26 });
  label(ctx, 'Your book: you turn the pages', cx, cy + 215, seg(t, 1, 1.5));
}

// A match gets stamped; votes land as gold stars.
function score(ctx, t, cx, cy) {
  const S = 220;
  drawSketch(ctx, BANANA, cx - 380, cy - 150, S);
  drawWritten(ctx, 'a banana', cx - 120, cy - 150, S, { color: COLORS[2] });
  const sk = easeBack(seg(t, 0.8, 1.1));
  if (sk > 0) drawStamp(ctx, cx + 50, cy + 20, 130 * (2 - sk), 'SPOT ON', '#2f9e57', -0.25, Math.min(1, sk * 1.2));
  label(ctx, '+1 guesser, +1 artist', cx - 160, cy + 130, seg(t, 1.3, 1.8));
  drawSketch(ctx, MOON, cx + 200, cy - 150, S);
  for (let i = 0; i < 3; i++) {
    const k = easeBack(seg(t, 2.4 + i * 0.4, 2.8 + i * 0.4));
    if (k > 0) drawGoldStar(ctx, cx + 230 + i * 70, cy - 150, 32 * k);
  }
  label(ctx, 'A gold star per vote', cx + 310, cy + 130, seg(t, 2.6, 3.1));
}
