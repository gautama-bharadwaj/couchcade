// How-to-play pictures for Wreckers (steps in server/games/wreckers.js), drawn with the game's own
// art (public/art/wreckers.js). The Wreckers renderer passes these on as its drawRules.

import { drawLantern, drawLighthouse, drawPlayCard, drawRock, drawRoleCard, drawSailor, drawSea, drawShip, LAMP, RED } from '../../../art/wreckers.js';
import { CREAM, SERIF, outlined } from '../../../art/cards.js';
import { arrow, button, ease, label, lerp, phone, seg } from './kit.js';

const COLORS = ['#ff5a5f', '#3fa7ff', '#ffc93c', '#4cd97b', '#b36bff'];

export default function drawRules(ctx, art, t, box) {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  ctx.save();
  ({ roles, crew, vote, lamp, win, lookout }[art] ?? (() => {}))(ctx, t, cx, cy, box);
  ctx.restore();
}

/** Five sailors in a row; o(i) returns extra options for sailor i. */
function row(ctx, cx, y, t, o = () => ({}), gap = 150, s = 110) {
  COLORS.forEach((c, i) => drawSailor(ctx, cx + (i - 2) * gap, y + Math.sin(t * 2 + i) * 1.5, s, c, { seed: i + 3, ...o(i) }));
}

function title(ctx, str, x, y, a, color = CREAM, size = 34) {
  if (a <= 0) return;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, a);
  outlined(ctx, str, x, y, { size, color, font: SERIF, line: 6 });
  ctx.restore();
}

// Everyone looks at their phone; two cards turn out red.
function roles(ctx, t, cx, cy) {
  const evil = [1, 3];
  COLORS.forEach((c, i) => {
    const x = cx + (i - 2) * 190;
    const at = 0.4 + i * 0.35;
    const k = ease(seg(t, at, at + 0.5));
    const role = evil.includes(i) ? 'wrecker' : i === 2 ? 'keeper' : 'keeper';
    ctx.save();
    ctx.translate(x, cy - 95);
    ctx.scale(Math.max(0.02, Math.abs(Math.cos(k * Math.PI))), 1);
    if (k < 0.5) drawPlayCard(ctx, 'back', 0, 0, 130, 184, { t });
    else drawRoleCard(ctx, role, 0, 0, 130, 184, { t });
    ctx.restore();
    drawSailor(ctx, x, cy + 205, 80, c, { seed: i + 3, hat: k >= 0.5 && evil.includes(i) && t > 3 ? 'hood' : 'cap', mood: evil.includes(i) && k >= 0.5 ? 'sly' : 'happy' });
  });
  if (t > 3.2) arrow(ctx, cx - 190, cy + 8, cx + 190, cy + 8, { bend: -30, color: '#ff8c80', k: seg(t, 3.2, 3.9) });
  label(ctx, 'Wreckers know each other', cx, cy + 75, seg(t, 3.6, 4), '#ff8c80', 26);
}

// The Captain taps sailors for the crew.
function crew(ctx, t, cx, cy) {
  const picks = [0, 2, 3];
  row(ctx, cx + 120, cy + 170, t, (i) => ({ hat: i === 0 ? 'captain' : 'cap' }), 150, 100);
  picks.forEach((i, k) => {
    const a = seg(t, 1.5 + k * 0.8, 1.9 + k * 0.8);
    if (a <= 0) return;
    const x = cx + 120 + (i - 2) * 150;
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.fillStyle = 'rgba(255,211,107,.4)';
    ctx.beginPath();
    ctx.ellipse(x, cy + 172, 54, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
  phone(ctx, cx - 380, cy - 20, 1.25, (g, w, h) => {
    outlined(g, 'Pick your crew', w / 2, 26, { size: 18, color: CREAM, font: SERIF, line: 4 });
    COLORS.forEach((c, i) => {
      const on = picks.includes(i) && t > 1.5 + picks.indexOf(i) * 0.8;
      const x = 14 + (i % 2) * ((w - 28) / 2);
      const y = 46 + Math.floor(i / 2) * 52;
      g.fillStyle = on ? c : '#2a2f3d';
      g.beginPath();
      g.roundRect(x, y, (w - 36) / 2, 44, 8);
      g.fill();
      if (on) {
        g.strokeStyle = '#fff';
        g.lineWidth = 2;
        g.stroke();
      }
    });
    if (t > 4) button(g, 'Send to a vote', w / 2, h - 34, w - 30, 38, { glow: seg(t, 4, 4.4), size: 15 });
  });
  label(ctx, 'Talk it over out loud', cx + 120, cy - 120, seg(t, 0.4, 0.9), '#ffe8c2', 30);
}

// Lanterns go up: lit for Aye, dark for Nay.
function vote(ctx, t, cx, cy) {
  const ayes = [true, false, true, true, false];
  row(ctx, cx, cy + 180, t, () => ({}), 170, 100);
  ayes.forEach((aye, i) => {
    const k = ease(seg(t, 0.8 + i * 0.3, 1.3 + i * 0.3));
    if (k <= 0) return;
    const x = cx + (i - 2) * 170;
    drawLantern(ctx, x, lerp(cy + 120, cy + 20, k), 70, aye ? 'lit' : 'dark', t);
    label(ctx, aye ? 'AYE' : 'NAY', x, cy - 34, k, aye ? LAMP : '#9aa4b8', 24);
  });
  title(ctx, '3 Aye, 2 Nay: the crew goes up!', cx, cy - 120, seg(t, 3, 3.4), '#8fe0a2');
  // five clouds: the storm
  const y = cy - 190;
  for (let i = 0; i < 5; i++) {
    const on = t > 5 && i < Math.min(5, Math.floor((t - 5) * 2));
    ctx.fillStyle = on ? '#5b6273' : 'rgba(201,212,232,.15)';
    for (const [dx, dy, r] of [[-12, 3, 13], [0, -6, 16], [13, 3, 13]]) {
      ctx.beginPath();
      ctx.arc(cx - 420 + i * 60 + dx, y + dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  label(ctx, 'Five turned down in a row: the Wreckers win', cx + 140, y + 10, seg(t, 5.5, 6), '#ff8c80', 22);
}

// Cards go face down, then turn over: all lit is safe, one douse wrecks it.
function lamp(ctx, t, cx, cy) {
  const sets = [
    { x: cx - 250, cards: ['light', 'light', 'light'], safe: true, at: 0.4 },
    { x: cx + 250, cards: ['light', 'douse', 'light'], safe: false, at: 3.2 },
  ];
  for (const set of sets) {
    set.cards.forEach((c, k) => {
      const q = seg(t, set.at + 0.6 + k * 0.45, set.at + 0.95 + k * 0.45);
      const a = seg(t, set.at, set.at + 0.3);
      if (a <= 0) return;
      ctx.save();
      ctx.globalAlpha *= a;
      ctx.translate(set.x + (k - 1) * 110, cy - 40);
      drawPlayCard(ctx, q >= 0.5 ? c : 'back', 0, 0, 96, 136, { flip: Math.cos(q * Math.PI), t, glow: q >= 0.5 && c === 'douse' ? '#4fa3ff' : null });
      ctx.restore();
    });
    const done = seg(t, set.at + 2.2, set.at + 2.6);
    title(ctx, set.safe ? 'All lit: safe!' : 'One douse: wrecked!', set.x, cy + 90, done, set.safe ? '#8fe0a2' : '#ff8c80', 32);
  }
  label(ctx, 'Nobody sees who played which card', cx, cy + 170, seg(t, 6, 6.4), '#ffe8c2', 26);
  label(ctx, 'Keepers can only light the lamp', cx, cy - 170, seg(t, 0.2, 0.6), '#ffe8c2', 26);
}

// Three ships home, or three on the rocks.
function win(ctx, t, cx, cy, box) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(box.x + 20, box.y + 10, box.w - 40, box.h - 20, 24);
  ctx.clip();
  const g = ctx.createLinearGradient(0, box.y, 0, cy + 60);
  g.addColorStop(0, '#0b1526');
  g.addColorStop(1, '#22395a');
  ctx.fillStyle = g;
  ctx.fillRect(box.x, box.y, box.w, box.h);
  drawSea(ctx, box.x, cy + 60, box.w, box.h, t);
  drawLighthouse(ctx, cx, cy + 70, 260, { lit: 1, beam: t * 0.7, t });
  for (let i = 0; i < 3; i++) {
    const k = ease(seg(t, 0.5 + i * 0.7, 1.2 + i * 0.7));
    drawShip(ctx, lerp(box.x + box.w + 80, cx - 200 - i * 90, k), cy + 120, 90, { dir: -1, t });
    const w = ease(seg(t, 3 + i * 0.7, 3.7 + i * 0.7));
    drawShip(ctx, lerp(box.x - 80, cx + 200 + i * 90, w), cy + 120 + w * 8, 90, { dir: 1, tilt: 0.45 * seg(t, 3.6 + i * 0.7, 3.8 + i * 0.7), broken: seg(t, 3.6 + i * 0.7, 3.8 + i * 0.7), t });
    drawRock(ctx, cx + 200 + i * 90, cy + 150, 80, i + 2);
  }
  ctx.restore();
  title(ctx, 'Three safe: Keepers win', cx - 260, cy - 120, seg(t, 2.4, 2.8), '#8fe0a2', 30);
  title(ctx, 'Three wrecked: Wreckers win', cx + 260, cy - 120, seg(t, 5, 5.4), '#ff8c80', 30);
}

// The Lookout sees the Wreckers; if the Keepers win, the Wreckers point at someone.
function lookout(ctx, t, cx, cy) {
  const evil = [1, 4];
  const look = 2;
  row(ctx, cx, cy + 160, t, (i) => ({ hat: evil.includes(i) && t > 1 ? 'hood' : 'cap', mood: evil.includes(i) ? 'sly' : 'happy' }), 170, 100);
  drawRoleCard(ctx, 'lookout', cx, cy - 90, 120, 170, { t });
  for (const i of evil) {
    const x = cx + (i - 2) * 170;
    arrow(ctx, cx + (i < look ? -40 : 40), cy - 20, x, cy + 40, { bend: 20, color: '#7fd0ff', k: seg(t, 0.8, 1.4) });
  }
  label(ctx, 'The Lookout knows the Wreckers', cx, cy - 190, seg(t, 0.3, 0.7), '#7fd0ff', 26);
  if (t > 4) {
    const k = seg(t, 4, 4.8);
    arrow(ctx, cx + 2 * 170 - 20, cy + 40, cx + 20, cy + 40, { bend: 60, color: RED, k });
    label(ctx, 'Name the Lookout and the Wreckers steal the win', cx, cy + 250 - 40, seg(t, 4.6, 5), '#ff8c80', 24);
  }
}

