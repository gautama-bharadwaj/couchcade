// Dive Log's sea, seen side-on and flat: a sunny sky, the surface with two dive boats, the water
// darkening with depth, light shafts, bubbles and each site's own sea floor. The floating crate in
// the middle is the sea (the draw pile). Cards themselves are drawn by ./deepdive.js.
import { INK, CREAM, shade, rgba } from '../kit/palette.js';
import { rng, reducedMotion } from '../kit/fx.js';
import { drawPawn, drawMark } from '../kit/pawn.js';
import { siteIcon } from './deepdive.js';

const rr = (c, x, y, w, h, r) => {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
};
const RM = reducedMotion();

export const SEA = { SURF: 162, COL0: 80, COLW: 288 };
export const BOAT_X = [262, 1338];
export const SEA_AT = { x: 800, y: 126 };
const colX = (i) => SEA.COL0 + i * SEA.COLW;

/** Sky, surface, water columns, light shafts, bubbles and sea floors. `zones` are the snapshot's sites. */
export function drawSea(c, zones, t, { calm = false } = {}) {
  const W = 1600;
  const H = 900;
  const S = SEA.SURF;
  let g = c.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, '#7fd0e6');
  g.addColorStop(1, '#d8f4f0');
  c.fillStyle = g;
  c.fillRect(0, 0, W, S + 10);
  // Sun and a couple of slow clouds.
  c.fillStyle = 'rgba(255,246,200,.85)';
  c.beginPath();
  c.arc(1010, 46, 26, 0, 7);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,.7)';
  for (const [x, y, s] of [[560, 50, 1], [1170, 40, 0.8]]) {
    const xx = x + (RM ? 0 : (t * 6) % 80);
    c.beginPath();
    c.ellipse(xx, y, 46 * s, 14 * s, 0, 0, 7);
    c.ellipse(xx + 26 * s, y - 8 * s, 30 * s, 14 * s, 0, 0, 7);
    c.fill();
  }
  // The water.
  g = c.createLinearGradient(0, S, 0, H);
  g.addColorStop(0, '#2bb3c8');
  g.addColorStop(0.35, '#1478a0');
  g.addColorStop(0.75, '#0b3e66');
  g.addColorStop(1, '#071d3a');
  c.fillStyle = g;
  c.fillRect(0, S, W, H - S);
  // Each site's column: a faint tint of its colour, the abyss darker, a seam between columns.
  zones.forEach((z, i) => {
    const x = colX(i);
    const tg = c.createLinearGradient(0, S, 0, H);
    tg.addColorStop(0, rgba(z.hex, 0.06));
    tg.addColorStop(1, rgba(z.hex, z.id === 'abyss' ? 0.02 : 0.16));
    c.fillStyle = tg;
    c.fillRect(x + 4, S + 6, SEA.COLW - 8, H - S);
    if (z.id === 'abyss') {
      const ag = c.createLinearGradient(0, S + 200, 0, H);
      ag.addColorStop(0, 'rgba(10,0,30,0)');
      ag.addColorStop(1, 'rgba(10,0,30,.5)');
      c.fillStyle = ag;
      c.fillRect(x + 4, S + 200, SEA.COLW - 8, H - S - 200);
    }
  });
  c.fillStyle = 'rgba(4,20,40,.32)';
  for (let i = 0; i <= zones.length; i++) c.fillRect(colX(i) - 3, S + 6, 6, H - S);
  // Light shafts from the surface.
  if (!calm) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 7; k++) {
      const x0 = 140 + k * 220 + Math.sin(t * 0.4 + k) * 30;
      const a = 0.05 + 0.03 * Math.sin(t * 0.9 + k * 2);
      const lg = c.createLinearGradient(0, S, 0, S + 520);
      lg.addColorStop(0, `rgba(200,255,250,${a})`);
      lg.addColorStop(1, 'rgba(200,255,250,0)');
      c.fillStyle = lg;
      c.beginPath();
      c.moveTo(x0, S);
      c.lineTo(x0 + 70, S);
      c.lineTo(x0 + 190, S + 520);
      c.lineTo(x0 + 60, S + 520);
      c.closePath();
      c.fill();
    }
    c.restore();
  }
  drawFloors(c, zones, t);
  // Drifting bubbles.
  const R = rng(11);
  c.fillStyle = 'rgba(220,248,255,.35)';
  for (let k = 0; k < 40; k++) {
    const x = R() * W;
    const sp = 20 + R() * 30;
    const y0 = R() * (H - S);
    const y = H - ((y0 + (RM ? 0 : t) * sp) % (H - S));
    c.beginPath();
    c.arc(x + Math.sin(t * 2 + k) * 4, y, 2 + R() * 4, 0, 7);
    c.fill();
  }
  // The surface: a lively band of waves.
  c.fillStyle = 'rgba(255,255,255,.55)';
  c.beginPath();
  c.moveTo(0, S);
  for (let x = 0; x <= W; x += 20) c.lineTo(x, S + Math.sin(x / 50 + t * 1.6) * 4 + Math.sin(x / 23 - t * 2.2) * 2);
  c.lineTo(W, S + 10);
  c.lineTo(0, S + 10);
  c.closePath();
  c.fill();
}

function drawFloors(c, zones, t) {
  const H = 900;
  zones.forEach((z, i) => {
    const x = colX(i);
    const w = SEA.COLW;
    c.save();
    c.beginPath();
    c.rect(x + 4, 700, w - 8, 200);
    c.clip();
    const sand = z.id === 'abyss' ? '#130a2a' : z.id === 'ice' ? '#bfe6f2' : '#c9a66b';
    c.fillStyle = shade(sand, -0.35);
    c.beginPath();
    c.moveTo(x, H);
    for (let k = 0; k <= 8; k++) c.lineTo(x + (w * k) / 8, 862 + Math.sin(k * 1.7 + i) * 8);
    c.lineTo(x + w, H);
    c.closePath();
    c.fill();
    c.globalAlpha = 0.55;
    if (z.id === 'reef') for (let k = 0; k < 5; k++) siteIcon(c, 'reef', x + 30 + k * 58, 846, 52 + (k % 2) * 16, k % 2 ? '#c0607e' : '#9a3d5a');
    if (z.id === 'kelp') {
      c.strokeStyle = '#2a8a4a';
      c.lineWidth = 8;
      c.lineCap = 'round';
      for (let k = 0; k < 6; k++) {
        const bx = x + 24 + k * 48;
        c.beginPath();
        c.moveTo(bx, H);
        c.bezierCurveTo(bx + Math.sin(t + k) * 14, 820, bx - Math.sin(t * 0.8 + k) * 14, 770, bx + Math.sin(t * 1.1 + k) * 10, 720 + (k % 2) * 30);
        c.stroke();
      }
    }
    if (z.id === 'wreck') {
      c.fillStyle = '#3a2a1a';
      c.beginPath();
      c.moveTo(x + 30, 880);
      c.lineTo(x + 60, 830);
      c.lineTo(x + 220, 812);
      c.lineTo(x + 262, 860);
      c.lineTo(x + 250, 890);
      c.closePath();
      c.fill();
      c.fillStyle = '#2a1e12';
      c.fillRect(x + 150, 760, 10, 60);
      c.translate(x + 155, 760);
      c.rotate(-0.4);
      c.fillRect(-40, -4, 80, 8);
    }
    if (z.id === 'ice') {
      c.fillStyle = '#e6f7ff';
      for (let k = 0; k < 7; k++) {
        const bx = x + 10 + k * 40;
        c.beginPath();
        c.moveTo(bx, 900);
        c.lineTo(bx + 18, 820 + (k % 3) * 20);
        c.lineTo(bx + 36, 900);
        c.fill();
      }
    }
    if (z.id === 'abyss') {
      c.globalAlpha = 1;
      for (const [ex, ey, s] of [[x + 70, 828, 1], [x + 210, 846, 0.8]]) {
        const a = 0.5 + 0.5 * Math.sin(t * 1.3 + ex);
        c.fillStyle = `rgba(190,255,120,${0.35 + 0.4 * a})`;
        c.beginPath();
        c.arc(ex, ey, 7 * s, 0, 7);
        c.arc(ex + 22 * s, ey, 7 * s, 0, 7);
        c.fill();
      }
    }
    c.restore();
  });
}

/**
 * A dive boat on the surface with its diver on deck. `p` is a seated player (colour, mark).
 * active: lit by a sunbeam, bobbing, dive flag up; idle (the other diver's turn): greyed, flag down.
 * Returns where the boat's hull sits this frame, for the name and points painted on it.
 */
export function drawBoat(c, pi, p, t, { active = false, idle = false, pose = 'idle', dip = 0 } = {}) {
  const cx = BOAT_X[pi];
  const S = SEA.SURF - 10;
  const dir = pi === 0 ? 1 : -1;
  const bob = (RM ? 0 : Math.sin(t * (active ? 3.2 : 1.7) + pi) * (active ? 6 : 3)) + dip;
  if (active) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    const a = 0.22 + (RM ? 0 : 0.06 * Math.sin(t * 2.4));
    const g = c.createLinearGradient(0, 0, 0, S + 60);
    g.addColorStop(0, `rgba(255,246,200,${a})`);
    g.addColorStop(1, 'rgba(255,246,200,0)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(cx - 70, 0);
    c.lineTo(cx + 70, 0);
    c.lineTo(cx + 200, S + 60);
    c.lineTo(cx - 200, S + 60);
    c.closePath();
    c.fill();
    c.restore();
  }
  c.save();
  c.translate(cx, S + bob);
  if (idle) c.globalAlpha = 0.8;
  if (active) {
    c.save();
    c.globalAlpha = 0.5 + 0.2 * Math.sin(t * 4);
    c.fillStyle = CREAM;
    c.beginPath();
    c.ellipse(0, 8, 190, 20, 0, 0, 7);
    c.fill();
    c.restore();
  }
  // Hull.
  c.beginPath();
  c.moveTo(-160, -40);
  c.lineTo(160, -40);
  c.lineTo(130, 12);
  c.quadraticCurveTo(0, 24, -130, 12);
  c.closePath();
  c.fillStyle = idle ? shade(p.color, -0.45) : shade(p.color, -0.15);
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = INK;
  c.stroke();
  c.fillStyle = CREAM;
  c.fillRect(-156, -40, 312, 10);
  c.strokeRect(-156, -40, 312, 10);
  // Cabin at the stern.
  const cab = dir > 0 ? -150 : 80;
  rr(c, cab, -92, 70, 52, 10);
  c.fillStyle = CREAM;
  c.fill();
  c.stroke();
  rr(c, cab + 14, -80, 42, 22, 6);
  c.fillStyle = '#7fd0e6';
  c.fill();
  // Mast; the dive flag (the diver's colour and mark) flies only on the active boat.
  c.strokeStyle = INK;
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(dir * 120, -40);
  c.lineTo(dir * 120, active ? -128 : -84);
  c.stroke();
  if (active) {
    const fy = -128;
    c.fillStyle = p.color;
    c.beginPath();
    c.moveTo(dir * 120, fy);
    c.lineTo(dir * 170, fy + 4 + Math.sin(t * 6) * 3);
    c.lineTo(dir * 120, fy + 34);
    c.closePath();
    c.fill();
    c.lineWidth = 3;
    c.stroke();
    drawMark(c, p.mark, dir * 136, fy + 15, 7, INK, INK);
  }
  c.restore();
  // The diver, on a plate so a light seat never melts into the hull.
  drawPawn(c, cx + dir * 30, S - 40 + bob, 66, p, { pose, t, plate: true, shadow: false });
  return { x: cx, y: S + bob, dir };
}

/** The sea (draw pile): a low crate of face-down cards floating at the surface, fewer as it empties. */
export function drawSeaPile(c, n, t, { alarm = false } = {}) {
  const { x, y } = SEA_AT;
  const bob = RM ? 0 : Math.sin(t * 1.5) * 2;
  c.save();
  c.translate(x, y + bob);
  const layers = Math.max(0, Math.min(5, Math.ceil(n / 8)));
  if (n > 0) {
    for (let k = 0; k < layers * 2; k++) {
      const xx = -170 + k * 34;
      rr(c, xx, -20 - (k % 3) * 3, 20, 24, 4);
      c.fillStyle = '#0b4a66';
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = INK;
      c.stroke();
      c.fillStyle = 'rgba(255,255,255,.3)';
      c.fillRect(xx + 3, -16 - (k % 3) * 3, 14, 3);
    }
  }
  rr(c, -182, 4, 364, 44, 10);
  c.fillStyle = 'rgba(0,10,25,.3)';
  c.fill();
  rr(c, -184, -2, 368, 44, 10);
  c.fillStyle = '#d9b27a';
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = INK;
  c.stroke();
  c.fillStyle = 'rgba(122,74,30,.35)';
  c.fillRect(-178, 8, 356, 4);
  c.fillRect(-178, 28, 356, 4);
  if (alarm) {
    c.globalAlpha = 0.6 + 0.4 * Math.sin(t * 10);
    c.strokeStyle = INK;
    c.lineWidth = 6;
    c.setLineDash([12, 8]);
    rr(c, -192, -10, 384, 60, 14);
    c.stroke();
  }
  c.restore();
}
