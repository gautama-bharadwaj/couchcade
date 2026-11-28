// How-to-play pictures for Deep Dive (steps in server/games/deepdive.js), drawn with the game's
// own cards (public/art/deepdive.js).

import { drawBack, drawFace, drawSlot } from '../../../art/deepdive.js';
import { CREAM, INK, SERIF, outlined } from '../../../art/cards.js';
import { arrow, ease, label, lerp, phone, seg } from './kit.js';

const W = 104;
const H = 146;
const c = (zone, value) => ({ zone, value });

export default function drawRules(ctx, art, t, box) {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  ctx.save();
  ({ deeper, cost, maps, turn, end }[art] ?? (() => {}))(ctx, t, cx, cy, box);
  ctx.restore();
}

/** Cards dealt one by one down a dive, starting at `top`, each landing at its start time. */
function dive(ctx, cards, x, top, t, times, { step = 44, from = { x: x - 300, y: top + 300 } } = {}) {
  cards.forEach((card, k) => {
    const at = times[k] ?? 0;
    const e = ease(seg(t, at, at + 0.55));
    if (e <= 0) return;
    const y = top + H / 2 + k * step;
    drawFace(ctx, card, lerp(from.x, x, e), lerp(from.y, y, e) - Math.sin(e * Math.PI) * 60, W, H, { rot: (1 - e) * 0.5 });
  });
}

function tally(ctx, str, x, y, a, color = CREAM, size = 44) {
  if (a <= 0) return;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, a);
  outlined(ctx, str, x, y, { size, color, stroke: INK, font: SERIF, line: 7 });
  ctx.restore();
}

// Reef cards go down in rising order; a lower card bounces off.
function deeper(ctx, t, cx, cy) {
  const x = cx - 120;
  const top = cy - 200;
  drawSlot(ctx, 'reef', x, top + H / 2, W, H);
  dive(ctx, [c('reef', 3), c('reef', 5), c('reef', 8)], x, top, t, [0.3, 1.3, 2.3]);
  label(ctx, '3, then 5, then 8: always higher', cx + 230, cy - 60, seg(t, 2.6, 3), '#ffe8c2', 28);
  // A 4 tries to go on the 8, and bounces back with a red cross.
  const k = seg(t, 3.6, 4.6);
  if (k > 0) {
    const go = k < 0.5 ? ease(k * 2) : 1 - ease((k - 0.5) * 2) * 0.6;
    const y = lerp(cy + 160, top + H / 2 + 3 * 44, go);
    drawFace(ctx, c('reef', 4), lerp(cx + 260, x + 20, go), y, W, H, { rot: 0.1 });
    if (k > 0.45) tally(ctx, '✕', lerp(cx + 260, x + 20, go) + 54, y - 60, seg(t, 4.1, 4.3), '#ff6b5e', 60);
  }
  label(ctx, 'Too low: it can only be discarded', cx + 230, cy + 10, seg(t, 4.6, 5), '#ff8c7e', 26);
}

// 4 + 6 + 9 = 19, minus 20 is −1. Add a 10: +9.
function cost(ctx, t, cx, cy) {
  const x = cx - 250;
  const top = cy - 200;
  dive(ctx, [c('kelp', 4), c('kelp', 6), c('kelp', 9), c('kelp', 10)], x, top, t, [0.2, 0.8, 1.4, 3.6]);
  tally(ctx, '4 + 6 + 9 = 19', cx + 170, cy - 110, seg(t, 1.9, 2.3), CREAM, 46);
  tally(ctx, '19 − 20 = −1', cx + 170, cy - 40, seg(t, 2.6, 3), '#ff7a6e', 46);
  tally(ctx, '+ 10 → 29 − 20 = +9', cx + 170, cy + 60, seg(t, 4.2, 4.6), '#5be08a', 46);
  label(ctx, 'Dives you never start cost nothing', cx + 170, cy + 150, seg(t, 5.2, 5.6), '#bcd6e6', 26);
}

// A map doubles a good dive, and a bad one.
function maps(ctx, t, cx, cy) {
  const top = cy - 200;
  const good = cx - 330;
  const bad = cx + 120;
  dive(ctx, [c('wreck', 0), c('wreck', 7), c('wreck', 9), c('wreck', 10)], good, top, t, [0.2, 0.8, 1.2, 1.6], { from: { x: good, y: cy + 320 } });
  tally(ctx, '26 − 20 = 6', good + 150, cy + 80, seg(t, 2.2, 2.6), CREAM, 34);
  tally(ctx, '× 2 = +12', good + 150, cy + 130, seg(t, 2.8, 3.2), '#5be08a', 40);
  dive(ctx, [c('abyss', 0), c('abyss', 0), c('abyss', 5)], bad, top, t, [3.6, 4.0, 4.4], { from: { x: bad, y: cy + 320 } });
  tally(ctx, '5 − 20 = −15', bad + 170, cy + 80, seg(t, 4.9, 5.3), CREAM, 34);
  tally(ctx, '× 3 = −45', bad + 170, cy + 130, seg(t, 5.5, 5.9), '#ff7a6e', 40);
  label(ctx, 'Maps first, before any numbers', cx, cy + 205, seg(t, 0.8, 1.2), '#ffe08a', 26);
}

// Your phone: play a card on your dive, or onto its pile. Then draw from the sea or a pile.
function turn(ctx, t, cx, cy) {
  const ph = { x: cx - 360, y: cy };
  phone(ctx, ph.x, ph.y, 1.25, (g, w) => {
    outlined(g, 'Your turn', w / 2, 30, { size: 18, color: CREAM, stroke: 'rgba(0,0,0,0)', line: 0 });
    [c('ice', 3), c('ice', 7), c('reef', 6), c('kelp', 0)].forEach((card, i) => {
      const lift = i === 1 && t > 0.6 && t < 1.8 ? -12 : 0;
      if (i === 1 && t >= 1.8) return;
      drawFace(g, card, 30 + (i % 2) * 70 + 10, 100 + Math.floor(i / 2) * 100 + lift, 58, 82, { shadow: false });
    });
  });
  const dive = { x: cx - 30, y: cy - 80 };
  const pile = { x: cx + 160, y: cy - 80 };
  drawFace(ctx, c('ice', 4), dive.x, dive.y - 30, W, H);
  drawFace(ctx, c('reef', 9), pile.x, pile.y, W, H, { rot: 0.05 });
  label(ctx, 'your dive', dive.x, dive.y + 120, 1, '#bcd6e6', 22);
  label(ctx, 'a pile', pile.x, pile.y + 120, 1, '#bcd6e6', 22);
  const go = ease(seg(t, 1.8, 2.5));
  if (go > 0) drawFace(ctx, c('ice', 7), lerp(ph.x + 30, dive.x, go), lerp(ph.y - 30, dive.y + 14, go) - Math.sin(go * Math.PI) * 80, W, H);
  arrow(ctx, ph.x + 120, ph.y - 120, dive.x - 40, dive.y - 120, { k: seg(t, 0.8, 1.5), bend: 60 });
  arrow(ctx, ph.x + 120, ph.y - 100, pile.x - 30, pile.y - 110, { k: seg(t, 1.1, 1.8), bend: 120, color: '#8aa4b8' });
  label(ctx, '1. Play or discard', cx - 120, cy + 120, seg(t, 0.6, 1), '#ffe8c2', 30);
  // Then draw.
  const sea = { x: cx + 380, y: cy - 80 };
  for (let i = 3; i >= 0; i--) drawBack(ctx, sea.x + i * 3, sea.y - i * 3, W, H, { shadow: i === 3 });
  label(ctx, 'the sea', sea.x, sea.y + 120, 1, '#bcd6e6', 22);
  label(ctx, '2. Draw from the sea, or take a pile’s top card', cx + 160, cy + 180, seg(t, 3.2, 3.6), '#ffe8c2', 30);
  const back = ease(seg(t, 4, 4.8));
  if (back > 0 && back < 1) drawBack(ctx, lerp(sea.x, ph.x, back), lerp(sea.y, ph.y, back) - Math.sin(back * Math.PI) * 100, W * (1 - back * 0.4), H * (1 - back * 0.4));
}

// The sea runs down to its last card; eight cards earn 20; three rounds.
function end(ctx, t, cx, cy) {
  const sea = { x: cx - 330, y: cy - 40 };
  const left = Math.max(0, 5 - Math.floor(seg(t, 0.3, 2.3) * 5));
  for (let i = left; i > 0; i--) drawBack(ctx, sea.x + i * 3, sea.y - i * 3, W, H, { shadow: i === left });
  tally(ctx, left ? `${left}` : 'Empty!', sea.x, sea.y + 120, 1, left ? CREAM : '#ff8c7e', 40);
  label(ctx, 'Last card from the sea ends the round', sea.x, cy + 200, seg(t, 1.6, 2), '#ffe8c2', 26);
  // Eight cards on one dive.
  const x = cx + 20;
  const fan = [0, 2, 3, 4, 5, 6, 8, 9].map((v) => c('ice', v));
  fan.forEach((card, i) => {
    const e = ease(seg(t, 2.6 + i * 0.12, 3 + i * 0.12));
    if (e <= 0) return;
    drawFace(ctx, card, x + (i - 3.5) * 34, cy - 40 - Math.sin(((i - 3.5) / 7) * Math.PI) * 4 + (1 - e) * 60, W * 0.9, H * 0.9, { rot: (i - 3.5) * 0.07 });
  });
  tally(ctx, '8 cards: +20', x, cy + 120, seg(t, 3.8, 4.2), '#5be08a', 44);
  tally(ctx, '3 rounds', cx + 390, cy - 40, seg(t, 4.8, 5.2), '#ffe08a', 46);
  label(ctx, 'highest total wins', cx + 390, cy + 10, seg(t, 5.2, 5.6), '#bcd6e6', 26);
}
