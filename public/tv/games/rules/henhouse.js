// How-to-play pictures for Fox in the Henhouse (steps in server/games/henhouse.js), drawn with the
// game's own hens, foxes and cards from public/art/henhouse.js.

import { drawCard, drawCrown, drawEgg, drawFox, drawHen, drawKey, drawNest, drawPower, drawTunnel, drawVoteSign } from '../../../art/henhouse.js';
import { ease, label, lerp, seg } from './kit.js';

const COLORS = ['#ff5a5f', '#3fa7ff', '#4cd97b', '#ffc93c', '#b36bff', '#ff8c42'];

export default function drawRules(ctx, art, t, box) {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  ctx.save();
  ({ teams, elect, cards, tracks, powers, boss }[art] ?? (() => {}))(ctx, t, cx, cy);
  ctx.restore();
}

const row = (cx, n, gap) => Array.from({ length: n }, (_, i) => cx + (i - (n - 1) / 2) * gap);

// Six hens; two of them turn out to be foxes in chicken suits (one in a top hat), and wink.
function teams(ctx, t, cx, cy) {
  const xs = row(cx, 6, 150);
  const foxes = { 1: 'fox', 4: 'boss' };
  xs.forEach((x, i) => {
    const role = foxes[i];
    const k = seg(t, 1.6 + (role === 'boss' ? 0.6 : 0), 2.1 + (role === 'boss' ? 0.6 : 0));
    const y = cy + 20;
    if (role && k > 0.5) drawFox(ctx, x, y, 140, COLORS[i], { disguise: role === 'fox', boss: role === 'boss', grin: true, blink: t > 3.4 && t < 3.6 });
    else drawHen(ctx, x, y - (role ? Math.sin(k * Math.PI) * 20 : 0), 140, COLORS[i], { blink: (t * 1000 + i * 700) % 3000 < 150, flip: i >= 3 });
  });
  label(ctx, 'Hens', xs[0], cy - 110, seg(t, 0.4, 0.9), '#fff1b8', 26);
  label(ctx, 'Fox', xs[1], cy - 110, seg(t, 2, 2.4), '#ffb38a', 26);
  label(ctx, 'Boss Fox', xs[4], cy - 110, seg(t, 2.6, 3), '#ff8c7a', 26);
  // The foxes know each other: a dotted line between them.
  const k = seg(t, 3.4, 4.2);
  if (k > 0) {
    ctx.save();
    ctx.setLineDash([10, 10]);
    ctx.strokeStyle = '#ffb38a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(xs[1], cy - 70);
    ctx.quadraticCurveTo(cx, cy - 170, lerp(xs[1], xs[4], k), cy - 70 - Math.sin(k * Math.PI) * 50);
    ctx.stroke();
    ctx.restore();
  }
}

// A crowned Rooster picks a Keeper; votes go up on signs: yes wins.
function elect(ctx, t, cx, cy) {
  const xs = row(cx, 5, 190);
  const votes = [true, true, false, true, false];
  xs.forEach((x, i) => {
    drawHen(ctx, x, cy + 60, 130, COLORS[i], { flip: i > 2, blink: (t * 1000 + i * 900) % 3200 < 150 });
    const k = ease(seg(t, 3 + i * 0.15, 3.4 + i * 0.15));
    if (k > 0) {
      ctx.save();
      ctx.translate(x + (i > 2 ? -50 : 50), cy + 20);
      ctx.scale(k, k);
      drawVoteSign(ctx, 0, 0, 72, votes[i], i > 2 ? 0.1 : -0.1);
      ctx.restore();
    }
  });
  drawCrown(ctx, xs[0], cy - 30 + Math.sin(t * 3) * 3, 56);
  label(ctx, 'Rooster', xs[0], cy - 80, seg(t, 0.3, 0.8), '#fff1b8', 24);
  const kk = ease(seg(t, 1, 1.8));
  if (kk > 0) {
    drawKey(ctx, lerp(xs[0], xs[2], kk), cy - 30 - Math.sin(kk * Math.PI) * 80, 60, -0.35);
    label(ctx, 'Keeper?', xs[2], cy - 80, seg(t, 1.8, 2.2), '#fff1b8', 24);
  }
  label(ctx, '3 yes, 2 no: voted in!', cx, cy + 175, seg(t, 4.4, 4.9), '#7ee08a', 30);
}

// Three cards to the Rooster; one is tossed; two to the Keeper; one played.
function cards(ctx, t, cx, cy) {
  const R = { x: cx - 330, y: cy + 70 };
  const K = { x: cx + 330, y: cy + 70 };
  drawHen(ctx, R.x, R.y, 150, COLORS[0]);
  drawCrown(ctx, R.x, R.y - 108, 50);
  drawHen(ctx, K.x, K.y, 150, COLORS[1], { flip: true });
  drawKey(ctx, K.x, K.y - 104, 56, -0.35);
  const hand = ['egg', 'tunnel', 'tunnel'];
  const W = 88;
  const H = 125;
  const at = (i, n, x) => x + (i - (n - 1) / 2) * 96;
  // Stage 1 (0–2 s): three face up above the Rooster. Stage 2: one tossed down. Stage 3: two fly over.
  hand.forEach((c, i) => {
    const toss = i === 0;
    const pass = !toss;
    let x = at(i, 3, cx - 160);
    let y = cy - 80;
    let alpha = seg(t, 0.2 + i * 0.2, 0.5 + i * 0.2);
    if (toss) {
      const k = ease(seg(t, 2.2, 2.8));
      y += k * 260;
      alpha *= 1 - seg(t, 2.6, 2.9);
    }
    if (pass) {
      const k = ease(seg(t, 3.2, 3.9));
      x = lerp(x, at(i - 1, 2, cx + 160), k);
      y -= Math.sin(k * Math.PI) * 60;
      if (i === 2 && t > 5) {
        const k2 = ease(seg(t, 5, 5.6));
        y = lerp(y, cy + 10, k2);
        x = lerp(x, cx + 160, k2);
      }
      if (i === 1 && t > 5) alpha *= 1 - seg(t, 5, 5.4);
    }
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    drawCard(ctx, c, x, y, W * (i === 2 && t > 5.6 ? 1.25 : 1), H * (i === 2 && t > 5.6 ? 1.25 : 1));
    ctx.restore();
  });
  label(ctx, 'Draw 3, toss 1', cx - 160, cy - 165, seg(t, 0.4, 0.8), '#fff1b8', 24);
  label(ctx, 'Pass 2', cx + 160, cy - 165, seg(t, 3.4, 3.8), '#fff1b8', 24);
  label(ctx, 'Play 1', cx + 160, cy + 120, seg(t, 5.4, 5.8), '#ffb38a', 26);
}

// Eggs fill the nest; tunnels fill the fence.
function tracks(ctx, t, cx, cy) {
  for (let i = 0; i < 5; i++) {
    const x = cx - 470 + 30 + i * 86;
    const y = cy - 40;
    drawNest(ctx, x, y + 26, 80, i + 1);
    const k = ease(seg(t, 0.5 + i * 0.35, 0.8 + i * 0.35));
    if (k > 0) drawEgg(ctx, x, y - (1 - k) * 120, 52);
  }
  label(ctx, '5 eggs: hens win', cx - 270, cy + 80, seg(t, 2.2, 2.6), '#fff1b8', 28);
  for (let i = 0; i < 6; i++) {
    const x = cx + 90 + i * 80;
    const y = cy - 30;
    const k = seg(t, 3 + i * 0.3, 3.3 + i * 0.3);
    if (k > 0) drawTunnel(ctx, x, y, 76 * (0.6 + 0.4 * ease(k)), { fresh: k });
    else {
      ctx.save();
      ctx.globalAlpha = 0.3;
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = '#e9d6ac';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x, y + 6, 28, 14, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
  label(ctx, '6 tunnels: foxes win', cx + 290, cy + 80, seg(t, 5, 5.4), '#ffb38a', 28);
}

// The four powers, one after another.
function powers(ctx, t, cx, cy) {
  const list = [['peek', 'Peek at the next 3 cards'], ['sniff', 'Sniff out a team'], ['pick', 'Pick the next Rooster'], ['chase', 'Chase someone off']];
  list.forEach(([kind, text], i) => {
    const x = cx + (i - 1.5) * 240;
    const k = ease(seg(t, 0.4 + i * 0.9, 0.8 + i * 0.9));
    if (k <= 0) return;
    drawTunnel(ctx, x, cy + 70, 110);
    ctx.save();
    ctx.translate(x, cy - 30 - (1 - k) * 40);
    ctx.globalAlpha = k;
    drawPower(ctx, kind, 0, 0, 110);
    ctx.restore();
    label(ctx, text, x, cy + 150, k, '#fff1b8', 22);
  });
}

// The Boss Fox: chased off, hens win; voted Keeper after 3 tunnels, foxes win.
function boss(ctx, t, cx, cy) {
  const L = cx - 250;
  const Rr = cx + 250;
  // Left: chased off.
  const run = ease(seg(t, 1, 2.2));
  drawFox(ctx, L - run * 160, cy + 30 - Math.abs(Math.sin(run * 12)) * 20 * (run < 1 ? 1 : 0), 150, '#f2c14e', { boss: true });
  drawPower(ctx, 'chase', L + 120, cy - 20, 80);
  label(ctx, 'Chased off: hens win', L, cy + 170, seg(t, 2.2, 2.6), '#7ee08a', 26);
  // Right: three tunnels, then the key.
  for (let i = 0; i < 3; i++) drawTunnel(ctx, Rr - 90 + i * 90, cy - 140, 70);
  drawFox(ctx, Rr, cy + 30, 150, '#f2c14e', { boss: true, grin: t > 4.6 });
  const k = ease(seg(t, 3.4, 4.2));
  if (k > 0) drawKey(ctx, lerp(Rr + 200, Rr + 50, k), cy - 20 - Math.sin(k * Math.PI) * 60, 64, -0.35);
  label(ctx, '3 tunnels + Keeper: foxes win', Rr, cy + 170, seg(t, 4.4, 4.8), '#ffb38a', 26);
}
