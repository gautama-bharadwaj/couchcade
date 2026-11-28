// How-to-play pictures for Bazaar (steps in server/games/bazaar.js), drawn with the game's own
// cards and coins from public/art/bazaar.js.

import { GOOD_COLORS, drawBack, drawBonus, drawCamel, drawCoin, drawFace, drawSeal } from '../../../art/bazaar.js';
import { ease, label, lerp, pawn, seg } from './kit.js';

const W = 92;
const H = 131;

export default function drawRules(ctx, art, t, box) {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  ctx.save();
  ({ goal, take, swap, sell, bonus, end }[art] ?? (() => {}))(ctx, t, cx, cy);
  ctx.restore();
}

/** A card flying from a to b over [t0, t1] (with a hop), drawn face up. */
function fly(ctx, type, a, b, t, t0, t1, { k = 1, hop = 70, back = false, vanish = false } = {}) {
  const e = ease(seg(t, t0, t1));
  if (vanish && e >= 1) return; // landed in something drawn separately (a hand, a herd)
  const x = lerp(a.x, b.x, e);
  const y = lerp(a.y, b.y, e) - Math.sin(e * Math.PI) * hop;
  if (back) drawBack(ctx, x, y, W * k, H * k);
  else drawFace(ctx, type, x, y, W * k, H * k, { rot: (1 - e) * 0.15 * (e > 0 && e < 1 ? 1 : 0) });
}

const row = (cx, y, n, gap = 106) => Array.from({ length: n }, (_, i) => ({ x: cx + (i - (n - 1) / 2) * gap, y }));

// Two merchants either side of one market; coins go both ways, and the first to two seals wins.
function goal(ctx, t, cx, cy) {
  const market = ['saffron', 'camel', 'silk', 'tea', 'camel'];
  const slots = row(cx, cy - 30, 5);
  market.forEach((type, i) => {
    const k = ease(seg(t, 0.2 + i * 0.18, 0.6 + i * 0.18));
    if (k <= 0) return;
    fly(ctx, type, { x: cx, y: cy + 260 }, slots[i], t, 0.2 + i * 0.18, 0.6 + i * 0.18, { hop: 40 });
  });
  const L = { x: cx - 430, y: cy - 10 };
  const R = { x: cx + 430, y: cy - 10 };
  pawn(ctx, L.x, L.y, '#ff5a5f', { r: 44, crown: t > 5.2 });
  pawn(ctx, R.x, R.y, '#3fa7ff', { r: 44 });
  for (let i = 0; i < 4; i++) {
    const t0 = 2 + i * 0.5;
    const to = i % 2 ? R : L;
    const e = ease(seg(t, t0, t0 + 0.6));
    if (e > 0 && e < 1) drawCoin(ctx, lerp(slots[2].x, to.x, e), lerp(slots[2].y, to.y - 70, e) - Math.sin(e * Math.PI) * 90, 24, [5, 4, 3, 2][i], GOOD_COLORS.silk);
  }
  for (let i = 0; i < 2; i++) {
    const k = ease(seg(t, 4.2 + i * 0.5, 4.6 + i * 0.5));
    if (k > 0) drawSeal(ctx, L.x - 30 + i * 60, L.y + 90, 24 * k);
  }
  label(ctx, 'Two merchants', L.x, L.y - 80, seg(t, 0.5, 1), '#ffe8c2', 24);
  label(ctx, 'Win 2 rounds', L.x, L.y + 150, seg(t, 4.6, 5), '#f2c14e', 26);
}

// Take one good into your hand, and the deck fills the gap. Or take every camel at once.
function take(ctx, t, cx, cy) {
  const market = ['camel', 'tea', 'pearl', 'camel', 'camel'];
  const slots = row(cx + 40, cy - 90, 5);
  const deck = { x: cx - 420, y: cy - 90 };
  const hand = { x: cx - 140, y: cy + 105 };
  const herd = { x: cx + 380, y: cy + 105 };
  drawBack(ctx, deck.x, deck.y, W, H);
  // Part 1: the tea goes to the hand, a pepper deals in.
  const camelsGo = seg(t, 4.2, 5);
  market.forEach((type, i) => {
    if (i === 1) {
      if (t < 1.2) drawFace(ctx, type, slots[i].x, slots[i].y - 14 * seg(t, 0.6, 1.2), W, H, { glow: '#ffe8a0' });
      else fly(ctx, type, slots[i], { x: hand.x + 20, y: hand.y }, t, 1.2, 1.9, { vanish: true });
      if (t > 2) fly(ctx, 'pepper', deck, slots[i], t, 2, 2.6, { hop: 40 });
      return;
    }
    if (type === 'camel') {
      if (t < 3.6) drawFace(ctx, type, slots[i].x, slots[i].y, W, H);
      else if (t < 4.2) drawFace(ctx, type, slots[i].x, slots[i].y - 14, W, H, { glow: '#ffe8a0' });
      else fly(ctx, type, slots[i], herd, t, 4.2 + i * 0.08, 5 + i * 0.08, { k: 1 - 0.4 * camelsGo, vanish: true });
      return;
    }
    drawFace(ctx, type, slots[i].x, slots[i].y, W, H);
  });
  // The hand (and its limit) and the herd.
  if (t < 1.9) drawFace(ctx, 'silk', hand.x - 36, hand.y, W, H, { rot: -0.08 });
  else {
    drawFace(ctx, 'silk', hand.x - 36, hand.y, W, H, { rot: -0.08 });
    drawFace(ctx, 'tea', hand.x + 20, hand.y, W, H, { rot: 0.06 });
  }
  label(ctx, 'Your hand · 7 at most', hand.x, hand.y + 92, seg(t, 1.6, 2), '#ffe8c2', 22);
  drawCamel(ctx, herd.x, herd.y - 10, 120);
  label(ctx, t > 5 ? 'Herd ×3' : 'Herd', herd.x, herd.y + 64, 1, '#f6d79a', 24);
  label(ctx, 'Take one…', slots[1].x, slots[1].y - 95, seg(t, 0.4, 0.8), '#ffe8c2', 24);
  label(ctx, '…or all the camels', slots[3].x + 60, slots[3].y - 95, seg(t, 3.4, 3.8), '#f6d79a', 24);
}

// Swap: take two goods, give back two of your cards (a camel counts).
function swap(ctx, t, cx, cy) {
  const slots = row(cx, cy - 90, 5);
  const market = ['saffron', 'camel', 'pepper', 'silk', 'tea'];
  const hand = row(cx - 120, cy + 105, 2, 70);
  const herd = { x: cx + 330, y: cy + 105 };
  const pick = new Set([0, 3]);
  const lift = seg(t, 0.6, 1.2) * 16;
  const go = 1.8;
  market.forEach((type, i) => {
    if (!pick.has(i)) return drawFace(ctx, type, slots[i].x, slots[i].y, W, H);
    if (t < go) return drawFace(ctx, type, slots[i].x, slots[i].y - lift, W, H, { glow: '#ffe8a0' });
    fly(ctx, type, slots[i], i === 0 ? hand[0] : hand[1], t, go, go + 0.7);
  });
  // Pepper from the hand and a camel from the herd go into the gaps.
  if (t < go + 0.2) drawFace(ctx, 'pepper', hand[0].x, hand[0].y, W, H, { glow: t > 1 ? '#ffe8a0' : null });
  else fly(ctx, 'pepper', hand[0], slots[0], t, go + 0.2, go + 0.9);
  drawCamel(ctx, herd.x, herd.y - 10, 120);
  if (t >= go + 0.3) fly(ctx, 'camel', herd, slots[3], t, go + 0.3, go + 1, { k: lerp(0.6, 1, ease(seg(t, go + 0.3, go + 1))) });
  label(ctx, 'Take 2 or more…', cx - 330, cy - 190, seg(t, 0.5, 0.9), '#ffe8c2', 24);
  label(ctx, '…give back as many', cx + 120, cy + 190, seg(t, 1.4, 1.8), '#ffe8c2', 24);
  label(ctx, 'Camels count', herd.x, herd.y + 64, seg(t, 2.6, 3), '#f6d79a', 22);
}

// Sell four silk: the top four coins go to the seller, and the next silk sells for less.
function sell(ctx, t, cx, cy) {
  const stack = [5, 3, 3, 2, 2, 1, 1];
  const sx = cx + 200;
  const sy = cy - 140;
  const seller = { x: cx - 420, y: cy + 40 };
  pawn(ctx, seller.x, seller.y, '#ff5a5f', { r: 44 });
  const cards = row(cx - 130, cy + 110, 4, 64);
  cards.forEach((p, i) => {
    if (t < 1.4) drawFace(ctx, 'silk', p.x, p.y - seg(t, 0.6, 1) * 16, W, H, { glow: '#ffe8a0', rot: (i - 1.5) * 0.06 });
    else {
      const e = seg(t, 1.4 + i * 0.1, 2 + i * 0.1);
      if (e < 1) {
        ctx.save();
        ctx.globalAlpha = 1 - seg(e, 0.6, 1);
        fly(ctx, 'silk', p, { x: sx, y: sy + 40 }, t, 1.4 + i * 0.1, 2 + i * 0.1, { k: 0.7 });
        ctx.restore();
      }
    }
  });
  const sold = 4;
  // The stack (top coin drawn last, so it sits on top), then the coins flying to the seller.
  for (let i = stack.length - 1; i >= 0; i--) {
    if (i < sold && t >= 2.2 + i * 0.3) continue;
    drawCoin(ctx, sx, sy + i * 26, 30, stack[i], GOOD_COLORS.silk);
  }
  stack.slice(0, sold).forEach((v, i) => {
    const t0 = 2.2 + i * 0.3;
    const e = ease(seg(t, t0, t0 + 0.6));
    if (t >= t0 && e < 1) drawCoin(ctx, lerp(sx, seller.x + 70, e), lerp(sy + i * 26, seller.y - 40, e) - Math.sin(e * Math.PI) * 100, 30, v, GOOD_COLORS.silk);
  });
  if (t > 2.8) drawCoin(ctx, seller.x + 70, seller.y - 40, 30, stack.slice(0, sold).filter((_, i) => t > 2.8 + i * 0.3).reduce((a, b) => a + b, 0));
  label(ctx, '5 + 3 + 3 + 2 = 13', seller.x, seller.y + 90, seg(t, 3.6, 4), '#f2c14e', 28);
  label(ctx, 'Top coins pay most', sx + 170, sy + 10, seg(t, 0.4, 0.8), '#ffe8c2', 22);
  label(ctx, 'Next silk: only 2', sx + 170, sy + 120, seg(t, 4.6, 5), '#ffb38a', 22);
  if (t > 5.5) {
    // Precious goods sell in twos.
    drawFace(ctx, 'saffron', cx + 360, cy + 110, W * 0.7, H * 0.7, { rot: -0.08 });
    drawFace(ctx, 'saffron', cx + 400, cy + 110, W * 0.7, H * 0.7, { rot: 0.08 });
    label(ctx, '×2 or more', cx + 380, cy + 175, seg(t, 5.5, 5.9), '#ffe8c2', 22);
  }
}

// Big sales earn bonus coins; the bigger herd earns five.
function bonus(ctx, t, cx, cy) {
  [3, 4, 5].forEach((size, i) => {
    const x = cx - 330 + i * 200;
    const y = cy - 90;
    const k = ease(seg(t, 0.4 + i * 0.7, 0.9 + i * 0.7));
    for (let c = 0; c < size; c++) drawFace(ctx, 'tea', x - (size - 1) * 12 + c * 24, y, W * 0.62, H * 0.62, { rot: (c - (size - 1) / 2) * 0.08 });
    if (k > 0) drawBonus(ctx, x, y + 120 - k * 20, 34 * k, size);
    label(ctx, `sell ${size}${size === 5 ? '+' : ''}`, x, y + 190, seg(t, 0.4 + i * 0.7, 0.8 + i * 0.7), '#e2c9f5', 24);
  });
  // Herds.
  const hx = cx + 370;
  const a = seg(t, 2.8, 3.2);
  if (a > 0) {
    ctx.save();
    ctx.globalAlpha = a;
    for (let i = 0; i < 4; i++) drawCamel(ctx, hx - 60 + i * 34, cy - 120 + (i % 2) * 10, 70);
    for (let i = 0; i < 2; i++) drawCamel(ctx, hx - 30 + i * 34, cy + 40 + (i % 2) * 10, 70);
    label(ctx, '4 camels', hx, cy - 50, 1, '#f6d79a', 22);
    label(ctx, '2 camels', hx, cy + 105, 1, '#f6d79a', 22);
    ctx.restore();
    const k = ease(seg(t, 3.8, 4.3));
    if (k > 0) {
      drawCoin(ctx, hx + 130, cy - 120, 30 * k, 5);
      label(ctx, 'Bigger herd +5', hx, cy + 170, seg(t, 4, 4.4), '#f2c14e', 26);
    }
  }
}

// The round ends when three goods sell out (or the deck runs dry); the richer merchant takes a seal.
function end(ctx, t, cx, cy) {
  const types = ['saffron', 'pearl', 'indigo', 'silk', 'tea', 'pepper'];
  const out = [1, 3, 5];
  types.forEach((type, i) => {
    const x = cx - 380 + i * 110;
    const y = cy - 120;
    const goneAt = 0.6 + out.indexOf(i) * 0.8;
    const gone = out.includes(i) && t > goneAt;
    if (!gone) for (let k = 2; k >= 0; k--) drawCoin(ctx, x, y + k * 18, 30, [5, 3, 2][k], GOOD_COLORS[type]);
    else {
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = 'rgba(233,220,192,.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      label(ctx, 'sold out', x, y + 70, seg(t, goneAt, goneAt + 0.3), '#ffb38a', 20);
    }
  });
  label(ctx, 'Three sold out…', cx - 105, cy - 200, seg(t, 0.3, 0.6), '#ffe8c2', 26);
  const k = seg(t, 3.2, 3.6);
  if (k > 0) {
    ctx.save();
    ctx.globalAlpha = k;
    drawBack(ctx, cx + 390, cy - 90, W * 0.8, H * 0.8);
    label(ctx, '…or the deck runs dry', cx + 390, cy + 10, 1, '#ffe8c2', 22);
    ctx.restore();
  }
  const L = { x: cx - 180, y: cy + 130 };
  const R = { x: cx + 180, y: cy + 130 };
  const s = seg(t, 4.2, 4.6);
  if (s > 0) {
    ctx.save();
    ctx.globalAlpha = s;
    pawn(ctx, L.x, L.y, '#ff5a5f', { r: 38 });
    pawn(ctx, R.x, R.y, '#3fa7ff', { r: 38, sad: t > 5.2 });
    drawCoin(ctx, L.x + 80, L.y, 30, 71);
    drawCoin(ctx, R.x + 80, R.y, 30, 64);
    ctx.restore();
    const st = ease(seg(t, 5, 5.4));
    if (st > 0) drawSeal(ctx, L.x, L.y - 70, 30 * (1 + (1 - st) * 0.8));
  }
}
