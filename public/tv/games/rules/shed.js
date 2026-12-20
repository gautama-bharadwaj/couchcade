// How-to-play pictures for Shed! (steps in server/games/shed.js).

import { INK, button, ease, label, lerp, phone, seg, text } from './kit.js';
import { SUITS, drawBack, drawFace } from '../../../art/shed.js';

const HEX = SUITS;
const KIND = { '⦸': 'skip', '⇄': 'reverse', '+2': 'draw2', '⇆': 'swap', '★': 'wild', '+4': 'storm' };

export default function drawRules(ctx, art, t, box) {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  ctx.save();
  ({ match, draw, specials, swap, stack, last }[art] ?? (() => {}))(ctx, t, cx, cy);
  ctx.restore();
}

// A card as on the table (public/art/shed.js). labelStr: a number or one of the KIND symbols;
// color: a suit id, or null for a wild.
function card(ctx, x, y, s, labelStr, color, { rot = 0, dim = false, glow = false } = {}) {
  const kind = KIND[labelStr] ?? 'number';
  ctx.save();
  ctx.globalAlpha *= dim ? 0.4 : 1;
  drawFace(ctx, { kind, value: labelStr, color }, color ? HEX[color] : null, x, y, 150 * s, 214 * s, { rot, shadow: !dim, glow: glow ? '#ffe8a0' : null });
  ctx.restore();
}

function back(ctx, x, y, s, rot = 0) {
  drawBack(ctx, x, y, 150 * s, 214 * s, { rot });
}

// The top card is an Ember 7. The Moon 7 and the Ember 2 fit; the Leaf 4 doesn't. Moon 7 goes down.
function match(ctx, t, cx, cy) {
  const pile = { x: cx + 250, y: cy - 10 };
  card(ctx, pile.x, pile.y, 0.85, '7', 'ember', { rot: -0.05 });
  label(ctx, 'Top card', pile.x, pile.y + 140, 1, '#8a93a8', 24);
  const hand = [
    ['4', 'leaf'],
    ['7', 'moon'],
    ['2', 'ember'],
    ['★', null],
  ];
  const fits = seg(t, 1, 1.4);
  const play = ease(seg(t, 3.2, 4.1));
  hand.forEach(([l, c], i) => {
    const hx = cx - 420 + i * 120;
    const hy = cy + 20 + Math.abs(i - 1.5) * 12;
    const ok = c !== 'leaf';
    if (i === 1) {
      const x = lerp(hx, pile.x + 14, play);
      const y = lerp(hy, pile.y + 6, play) - Math.sin(play * Math.PI) * 110;
      card(ctx, x, y, 0.8, l, c, { rot: lerp((i - 1.5) * 0.12, 0.06, play), glow: fits > 0 && play < 1 });
    } else card(ctx, hx, hy, 0.8, l, c, { rot: (i - 1.5) * 0.12, dim: fits > 0.5 && !ok, glow: fits > 0.5 && ok });
  });
  label(ctx, 'Same suit, same number, or a Wild', cx - 240, cy + 175, seg(t, 1, 1.5));
  if (t > 4.4) label(ctx, 'Now Moon is on top', pile.x, pile.y - 140, seg(t, 4.4, 4.8), HEX.moon, 26);
}

// Nothing fits, so draw one. It fits! Play it, or keep it and pass.
function draw(ctx, t, cx, cy) {
  const deckAt = { x: cx - 330, y: cy - 10 };
  const pile = { x: cx + 330, y: cy - 10 };
  for (let i = 3; i >= 0; i--) back(ctx, deckAt.x + i * 4, deckAt.y - i * 4, 0.8);
  card(ctx, pile.x, pile.y, 0.8, '5', 'sun');
  const d = ease(seg(t, 0.6, 1.5));
  const flip = seg(t, 1.5, 2.0);
  const go = ease(seg(t, 3.4, 4.2));
  const x = t < 3.4 ? lerp(deckAt.x, cx, d) : lerp(cx, pile.x + 12, go);
  const y = (t < 3.4 ? lerp(deckAt.y, cy + 10, d) : lerp(cy + 10, pile.y + 6, go)) - Math.sin((t < 3.4 ? d : go) * Math.PI) * 80;
  if (t > 0.6) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(Math.max(0.03, Math.abs(Math.cos(flip * Math.PI))), 1);
    if (flip < 0.5) back(ctx, 0, 0, 0.8);
    else card(ctx, 0, 0, 0.8, '5', 'leaf', { glow: t > 2 && t < 3.4 });
    ctx.restore();
  }
  label(ctx, '1. Draw one', deckAt.x, cy + 170, seg(t, 0.3, 0.7));
  label(ctx, '2. It fits? Play it', cx, cy + 170, seg(t, 2.2, 2.6));
  label(ctx, 'If not, keep it and pass', pile.x, cy + 170, seg(t, 4.6, 5.0), '#8a93a8', 24);
}

// Skip, Reverse and +2, one after another.
function specials(ctx, t, cx, cy) {
  const items = [
    ['⦸', 'ember', 'Skip', 'Next player is skipped'],
    ['⇄', 'leaf', 'Reverse', 'Play turns around'],
    ['+2', 'moon', '+2', 'Next draws 2, is skipped'],
  ];
  items.forEach(([l, c, , what], i) => {
    const a = seg(t, 0.4 + i * 1.6, 0.9 + i * 1.6);
    if (a <= 0) return;
    const x = cx + (i - 1) * 330;
    ctx.save();
    ctx.globalAlpha = a;
    card(ctx, x, cy - 30 + (1 - ease(a)) * 40, 0.9, l, c);
    ctx.restore();
    label(ctx, what, x, cy + 150, seg(t, 0.8 + i * 1.6, 1.2 + i * 1.6), '#d5d9e4', 26);
  });
}

// +2 lands, then another +2, then a +4: the total grows and passes on.
function stack(ctx, t, cx, cy) {
  const plays = [
    ['+2', 'ember', 0.4, 2],
    ['+2', 'sun', 1.8, 4],
    ['+4', null, 3.2, 8],
  ];
  let total = 0;
  plays.forEach(([l, c, at, sum], i) => {
    const k = ease(seg(t, at, at + 0.6));
    if (k <= 0) return;
    const fromX = cx - 520 + i * 40;
    card(ctx, lerp(fromX, cx - 120 + i * 18, k), lerp(cy + 200, cy - 10 + i * 4, k), 0.85, l, c, { rot: (i - 1) * 0.12 * k });
    if (k >= 1) total = sum;
  });
  if (total) {
    const pop = 1 + 0.25 * Math.max(0, 1 - (t - plays.find((p) => p[3] === total)[2] - 0.6) * 3);
    ctx.save();
    ctx.translate(cx + 260, cy - 10);
    ctx.scale(pop, pop);
    text(ctx, `+${total}`, 0, 30, { size: 110, weight: 900, color: total >= 8 ? '#ff6b5e' : '#ffc93c' });
    ctx.restore();
    label(ctx, 'and growing…', cx + 260, cy + 80, 1, '#8a93a8', 24);
  }
  label(ctx, '+2 or +4 on a +2 · +4 on a +4', cx - 100, cy + 175, seg(t, 4.2, 4.6));
}

// A Swap goes down: your big hand and the leader's two cards trade places.
function swap(ctx, t, cx, cy) {
  const pile = { x: cx, y: cy - 40 };
  const play = ease(seg(t, 0.5, 1.2));
  card(ctx, pile.x, pile.y, 0.7, '4', 'leaf', { rot: -0.06 });
  if (t > 0.5) card(ctx, lerp(cx - 330, pile.x + 10, play), lerp(cy + 40, pile.y + 4, play) - Math.sin(play * Math.PI) * 90, 0.7, '⇆', 'leaf', { rot: 0.05 * play });
  // The two hands slide across each other.
  const k = ease(seg(t, 1.8, 3.0));
  const you = { x: lerp(cx - 330, cx + 330, k), y: cy + 40 - Math.sin(k * Math.PI) * 50 };
  const them = { x: lerp(cx + 330, cx - 330, k), y: cy + 40 + Math.sin(k * Math.PI) * 50 };
  const big = [['3', 'sun'], ['8', 'moon'], ['★', null], ['5', 'ember'], ['1', 'leaf']];
  big.forEach(([l, c], i) => card(ctx, you.x + (i - 2) * 34, you.y + Math.abs(i - 2) * 6, 0.5, l, c, { rot: (i - 2) * 0.12 }));
  [['6', 'moon'], ['2', 'sun']].forEach(([l, c], i) => card(ctx, them.x + (i - 0.5) * 40, them.y, 0.5, l, c, { rot: (i - 0.5) * 0.16 }));
  label(ctx, 'You', lerp(cx - 330, cx + 330, k), cy + 150, seg(t, 0.2, 0.6), '#d5d9e4', 26);
  label(ctx, 'Leader', lerp(cx + 330, cx - 330, k), cy + 150, seg(t, 0.2, 0.6), '#d5d9e4', 26);
  label(ctx, 'Pick anyone to trade hands with', cx, cy + 195, seg(t, 3.2, 3.6), '#ffc93c', 28);
}

// One card left: the phone's "Shed!" button pulses and gets tapped.
function last(ctx, t, cx, cy) {
  const tap = t > 2.2;
  phone(ctx, cx - 220, cy, 1.15, (g, w, h) => {
    text(g, 'Your hand', w / 2, 36, { size: 18, weight: 800, color: '#8a93a8' });
    card(g, w / 2, 120, 0.55, '9', 'leaf');
    const pulse = tap ? 0 : 0.5 + 0.5 * Math.sin(t * 6);
    button(g, tap ? 'Said it!' : 'Shed!', w / 2, h - 50, w - 30, 46, { color: tap ? '#4cd97b' : '#ffc93c', glow: pulse });
  });
  // A finger taps the button.
  const f = ease(seg(t, 1.4, 2.2));
  ctx.save();
  ctx.globalAlpha = seg(t, 1.2, 1.5) * (1 - seg(t, 3, 3.4));
  ctx.fillStyle = '#f0c8a0';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(lerp(cx - 90, cx - 210, f), lerp(cy + 220, cy + 130, f), 22, 30, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  label(ctx, 'Tap it in time…', cx + 230, cy - 40, seg(t, 0.4, 0.8), '#ffc93c', 32);
  label(ctx, '…or anyone can catch you:', cx + 230, cy + 20, seg(t, 3.4, 3.8), '#d5d9e4', 26);
  label(ctx, 'draw 2', cx + 230, cy + 70, seg(t, 3.8, 4.2), '#ff6b5e', 40);
}
