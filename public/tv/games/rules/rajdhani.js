// How-to-play pictures for Rajdhani (steps in server/games/rajdhani.js), drawn with the game's own
// cards, routes and stations (public/art/rajdhani.js).

import { CREAM, INK, SERIF, outlined, ribbon } from '../../../art/cards.js';
import { drawLineCard, drawRoute, drawStation, drawStationName, drawTicket } from '../../../art/rajdhani.js';
import { ease, label, lerp, seg } from './kit.js';

const RED = '#ff5a5f';
const BLUE = '#3fa7ff';
const CW = 78;
const CH = 112;

export default function drawRules(ctx, art, t, box) {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  ctx.save();
  ({ goal, draw, build, trips, end }[art] ?? (() => {}))(ctx, t, cx, cy, box);
  ctx.restore();
}

/** A little patch of parchment for a map to sit on. */
function paper(ctx, x, y, w, h) {
  ctx.fillStyle = '#efe3c2';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 22);
  ctx.fill();
  ctx.strokeStyle = '#4a3220';
  ctx.lineWidth = 5;
  ctx.stroke();
}

function stations(ctx, list, k = 1.3) {
  for (const [x, y] of list) drawStation(ctx, x, y, k);
  for (const [x, y, name, side] of list) if (name) drawStationName(ctx, x, y, name, side, k, 22);
}

// A small map where routes fill with two players' coaches.
function goal(ctx, t, cx, cy) {
  paper(ctx, cx - 430, cy - 200, 860, 400);
  const S = { maj: [cx - 290, cy + 10], cub: [cx - 90, cy - 70], mg: [cx + 100, cy - 40], ind: [cx + 290, cy - 90], kor: [cx + 120, cy + 120], lal: [cx - 120, cy + 110] };
  const R = [['maj', 'cub', 3, 'turmeric', RED, 0.5], ['cub', 'mg', 2, 'grey', RED, 1.6], ['mg', 'ind', 3, 'indigo', BLUE, 2.4], ['maj', 'lal', 2, 'cardamom', BLUE, 3.4], ['lal', 'kor', 3, 'grey', null], ['mg', 'kor', 2, 'rose', null]];
  for (const [a, b, len, line, owner, at] of R) {
    drawRoute(ctx, ...S[a], ...S[b], len, 1.3, { line, owner: owner && t > at ? owner : null, grow: owner ? seg(t, at, at + 0.8) : 1 });
  }
  stations(ctx, [[...S.maj, 'Jaipur', 'l'], [...S.cub, 'Delhi', 't'], [...S.mg, 'Lucknow', 't'], [...S.ind, 'Patna', 't'], [...S.kor, 'Varanasi', 'r'], [...S.lal, 'Agra', 'l']]);
}

// Five cards at the stand; two fly to your hand. Then a face-up Tatkal card is a whole turn.
function draw(ctx, t, cx, cy) {
  const stand = ['indigo', 'turmeric', 'tatkal', 'jamun', 'cardamom'];
  const sx = (i) => cx - 330 + i * 96;
  const handAt = { x: cx + 300, y: cy + 40 };
  label(ctx, 'Card stand', cx - 140, cy - 140, 1, '#ffe8c2', 26);
  drawLineCard(ctx, 'back', cx + 150, cy - 50, CW, CH);
  label(ctx, 'Deck', cx + 150, cy + 40, 1, '#c9c1dd', 22);
  const took = [[1, 0.8], [-1, 2.0]]; // champa from the stand, then the deck
  stand.forEach((c, i) => {
    const gone = i === 1 && t > 0.8;
    const autoPick = i === 2 && t > 4.2;
    if (!gone && !autoPick) drawLineCard(ctx, c, sx(i), cy - 50, CW, CH, { glow: i === 2 && t > 3.4 ? '#ffd166' : null });
  });
  took.forEach(([i, at], k) => {
    const e = ease(seg(t, at, at + 0.7));
    if (e <= 0) return;
    const from = i >= 0 ? { x: sx(i), y: cy - 50 } : { x: cx + 150, y: cy - 50 };
    const to = { x: handAt.x + k * 40, y: handAt.y + 60 };
    drawLineCard(ctx, i >= 0 ? stand[i] : 'indigo', lerp(from.x, to.x, e), lerp(from.y, to.y, e) - Math.sin(e * Math.PI) * 80, CW, CH);
  });
  label(ctx, 'Take two', handAt.x + 20, cy - 60, seg(t, 2.6, 3), '#ffe8c2', 30);
  if (t > 3.4) {
    const e = ease(seg(t, 4.2, 4.9));
    if (e > 0) drawLineCard(ctx, 'tatkal', lerp(sx(2), cx - 140, e), lerp(cy - 50, cy + 120, e), CW, CH);
    label(ctx, 'A face-up Tatkal card counts as both', cx - 140, cy + 200, seg(t, 4.6, 5), '#ffd166', 26);
  }
}

// Three Turmeric cards pay for a three-coach Turmeric route; it fills and scores 4.
function build(ctx, t, cx, cy) {
  paper(ctx, cx - 420, cy - 190, 840, 260);
  const a = [cx - 300, cy - 60];
  const b = [cx + 300, cy - 60];
  const filled = t > 2.2;
  drawRoute(ctx, ...a, ...b, 3, 1.6, { line: 'turmeric', owner: filled ? RED : null, grow: seg(t, 2.2, 3.2) });
  stations(ctx, [[...a, 'Ahmedabad', 'b'], [...b, 'Mumbai', 'b']], 1.6);
  for (let i = 0; i < 3; i++) {
    const at = 0.5 + i * 0.4;
    const e = ease(seg(t, at, at + 0.8));
    const fade = 1 - seg(t, 1.6 + i * 0.2, 2.2 + i * 0.2);
    if (fade <= 0) continue;
    ctx.save();
    ctx.globalAlpha = fade;
    drawLineCard(ctx, 'turmeric', lerp(cx - 120 + i * 110, cx - 150 + i * 150, e), lerp(cy + 170, cy - 60, e), CW, CH);
    ctx.restore();
  }
  if (t > 3.2) outlined(ctx, '+4', cx, cy - 140 - seg(t, 3.2, 3.8) * 20, { size: 64, color: '#ffd166', stroke: INK, font: SERIF, line: 8 });
  label(ctx, '1 coach: 1 · 2: 2 · 3: 4 · 4: 7 · 5: 10 · 6: 15', cx, cy + 180, seg(t, 3.8, 4.3), '#ffe8c2', 28);
}

// A trip ticket, and the routes that join its two cities lighting up.
function trips(ctx, t, cx, cy) {
  drawTicket(ctx, cx - 300, cy - 40, 260, 160, 'Delhi', 'Kolkata', 11, { done: t > 3.6 });
  paper(ctx, cx - 120, cy - 180, 560, 300);
  const S = [[cx - 60, cy + 20, 'Delhi', 'b'], [cx + 110, cy - 90, 'Lucknow', 't'], [cx + 250, cy + 40, 'Patna', 'b'], [cx + 380, cy - 90, 'Kolkata', 't']];
  const steps = [[0, 1, 'jamun', 1.0], [1, 2, 'grey', 1.9], [2, 3, 'indigo', 2.8]];
  for (const [i, j, line, at] of steps) drawRoute(ctx, S[i][0], S[i][1], S[j][0], S[j][1], 2, 1.2, { line, owner: t > at ? RED : null, grow: seg(t, at, at + 0.6) });
  for (const [x, y] of [S[0], S[3]]) {
    ctx.fillStyle = 'rgba(214,48,42,.35)';
    ctx.beginPath();
    ctx.arc(x, y, 30, 0, Math.PI * 2);
    ctx.fill();
  }
  stations(ctx, S, 1.2);
  label(ctx, t > 3.6 ? 'Joined: +11 at the end' : 'Missed trips cost their points', cx, cy + 190, seg(t, 0.4, 0.8), t > 3.6 ? '#8ef0a8' : '#ffe8c2', 30);
}

// Two coaches left: last round. Then the longest line gets +10.
function end(ctx, t, cx, cy) {
  const n = t < 1.2 ? 4 : t < 2 ? 3 : 2;
  outlined(ctx, `${n} coaches left`, cx - 220, cy - 110, { size: 54, color: n <= 2 ? '#ff7a6b' : CREAM, stroke: INK, font: SERIF, line: 8 });
  if (t > 2.2) {
    const e = ease(seg(t, 2.2, 2.7));
    ctx.save();
    ctx.translate(cx + 220, cy - 120);
    ctx.scale(e, e);
    ribbon(ctx, 0, 0, 340, 64, '#c23b22');
    outlined(ctx, 'Last round!', 0, 2, { size: 38, color: '#fff', font: SERIF });
    ctx.restore();
  }
  paper(ctx, cx - 420, cy - 30, 840, 200);
  const pts = [[cx - 360, cy + 70], [cx - 180, cy + 10], [cx, cy + 90], [cx + 180, cy + 20], [cx + 360, cy + 80]];
  for (let i = 0; i < 4; i++) drawRoute(ctx, ...pts[i], ...pts[i + 1], 2, 1.1, { line: 'grey', owner: BLUE });
  if (t > 3.4) {
    ctx.save();
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 6);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 10;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    ctx.restore();
  }
  stations(ctx, pts.map(([x, y]) => [x, y]), 1.1);
  if (t > 3.6) outlined(ctx, 'Longest line +10', cx, cy + 200, { size: 40, color: '#ffd166', stroke: INK, font: SERIF, line: 7 });
}
