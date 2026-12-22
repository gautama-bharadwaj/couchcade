// Tidewake TV: the island in the middle (illustrated tiles that move a little, number tokens with
// their dots, harbor boats, everyone's trails, huts and lighthouses, the Ash Cloud), framed in rope,
// with the crews' slim cards down both sides (pawn, name, points, cards, bottles), the round on the
// top left, the last roll on the top right and the two award plaques in the bottom corners. Hands
// and building costs stay on the phones.
//
// The island is as tall as the screen allows (height is the limit on a 16:9 TV), and the number
// tokens are big, so the numbers and their dots read from the couch even with the 30-tile island for
// 5–6 players. Rules are in server/games/tidewake.js; tiles and pieces are drawn by
// public/art/tidewake.js, pawns, colours and fonts come from the shared kit (public/kit/).
//
// Things that happen get a little show: a turn wave in the player's colour, harvested resources fly
// from the tiles to their owner's card, a seven shakes the island and throws lava, the Ash Cloud
// drifts across, traded cards slide between cards, and the piece being placed shows as a ghost
// first. Day turns to dusk and night every few rounds, and the lighthouses sweep their beams.

import {
  drawAsh, drawBoat, drawBottle, drawCrest, drawDie, drawHut, drawIcon, drawLighthouse,
  drawNumberToken, drawSmoke, drawTile, drawTileLife, drawTrail, hexPath,
} from '../../art/tidewake.js';
import { drawPawn, drawMark } from '../../kit/pawn.js';
import { withSeat, INK, CREAM, SEMANTIC, canvasFont, shade, rgba } from '../../kit/palette.js';
import { turnWave, slab, label, textW } from '../../kit/fx.js';

const ORDER = ['wood', 'coco', 'fish', 'shell', 'stone'];
// The island's box, between the two columns of crew cards.
const BOARD = { x: 330, y: 18, w: 940, h: 864 };
const COL_W = 250;
const COL_X = [60, 1290]; // left and right columns of crew cards
const CARDS_TOP = 168;
const CARDS_BOTTOM = 692;
const HARBOR_OUT = 0.32; // boats sit this far off the coast (the server's spot is 0.55; closer = bigger island)
const SIGN = 1.35; // harbor signs, relative to the boat
const NIGHT = [0, 0.35, 0.85, 0.35]; // darkness by round, repeating: day, dusk, night, dawn
const GOLD = SEMANTIC.gold;
const COSTS = [
  ['trail', 'Trail', '', ['wood', 'coco']],
  ['hut', 'Hut', '+1', ['wood', 'coco', 'fish', 'shell']],
  ['light', 'Lighthouse', '+2', ['stone', 'stone', 'stone', 'shell', 'shell']],
  ['bottle', 'Bottle', '', ['fish', 'shell', 'stone']],
];
const MODE_WORD = { build: 'building', calm: 'free Trails', trade: 'trading', offer: 'trading', bank: 'bank', bottles: 'bottles', current: 'bottles', monkey: 'bottles' };

// Animation state (TV only; the server knows nothing of it).
let lastSeq = 0;
let lastRoll = 0;
let rollAt = -1e9;
let shakeUntil = 0;
let flashAt = -1e9;
let eruptAt = -1e9;
let banner = null; // { text, color, at, long }
let flights = []; // things flying across the screen: { kind, sx, sy, ex, ey, at, dur, color, fade, lift }
let floats = []; // "+2" labels over the rows: { res, n, x, y, at, color }
let parts = []; // particles: { x, y, vx, vy, at, life, color, size, grav }
let built = new Map(); // 'v12' / 'e40' -> when it was built, for the drop-in
let ashAnim = null; // { from: [x, y], to: [x, y], at }
let dark = 0;
let lastNow = 0;
let tileCache = null; // { key, canvas }
let wave = null; // { id, at, sub } the turn wave, started when the turn changes
let waveKey = '';

/** Crew cards: the first half of the crews down the left, the rest down the right. */
function cardRect(n, i) {
  const left = Math.ceil(n / 2);
  const side = i < left ? 0 : 1;
  const m = side ? n - left : left;
  const j = side ? i - left : i;
  const gap = 34; // room for the turn tab above a card
  const h = Math.min(170, (CARDS_BOTTOM - CARDS_TOP - gap * (m - 1)) / m);
  const top = CARDS_TOP + (CARDS_BOTTOM - CARDS_TOP - (m * h + (m - 1) * gap)) / 2;
  return { x: COL_X[side], y: top + j * (h + gap), w: COL_W, h, side };
}
// Where harvested tokens land: the card's "cards" line.
const rowTarget = (n, i) => {
  const r = cardRect(n, i);
  return [r.x + r.w * 0.62, r.y + r.h * 0.62];
};
/** A name without the " (bot)" suffix: the pawn's antenna says it. */
const plain = (name) => String(name ?? '').replace(/ \(bot\)$/, '');
const ease = (q) => 1 - (1 - q) ** 3;
const clamp01 = (q) => Math.max(0, Math.min(1, q));

/**
 * Tile units to screen. The island is centred on the origin; the scale is the largest that fits
 * the tiles and the harbor boats (mast above, sign below) in BOARD, measured both ways from the
 * centre.
 */
let layoutCache = null;
function layout(s) {
  const key = s.tiles.length + ':' + s.harbors.map((h) => h.e).join(',');
  if (layoutCache?.key !== key) {
    let ex = 0;
    let ey = 0;
    for (const t of s.tiles) {
      ex = Math.max(ex, Math.abs(t.x) + 0.87);
      ey = Math.max(ey, Math.abs(t.y) + 1);
    }
    const boats = s.harbors.map((h) => harborSpot(s, h));
    for (const [x, y] of boats) {
      ex = Math.max(ex, Math.abs(x) + 0.42);
      ey = Math.max(ey, -(y - 0.15 - 0.42 * 0.9), y - 0.15 + 0.42 * (0.5 + 0.55 * SIGN) + 0.04);
    }
    const k = Math.min(BOARD.w / (2 * ex), BOARD.h / (2 * ey));
    const cx = BOARD.x + BOARD.w / 2;
    const cy = BOARD.y + BOARD.h / 2;
    layoutCache = { key, k, boats, cx, cy };
  }
  const { k, boats, cx, cy } = layoutCache;
  return { k, boats, X: (x) => cx + x * k, Y: (y) => cy + y * k };
}

/** A harbor boat's spot in tile units: off the middle of its coast edge, a little closer in than the server's. */
function harborSpot(s, h) {
  const [a, b] = s.edges[h.e];
  const mx = (s.verts[a][0] + s.verts[b][0]) / 2;
  const my = (s.verts[a][1] + s.verts[b][1]) / 2;
  const d = Math.hypot(h.x - mx, h.y - my) || 1;
  return [mx + ((h.x - mx) / d) * HARBOR_OUT, my + ((h.y - my) / d) * HARBOR_OUT];
}

const vxy = (s, L, v) => [L.X(s.verts[v][0]), L.Y(s.verts[v][1])];
function exy(s, L, e) {
  const [a, b] = s.edges[e];
  return [...vxy(s, L, a), ...vxy(s, L, b)];
}

/** Corners of each tile (a tile's corners are exactly 1 unit from its centre). */
function tileCorners(s) {
  return s.tiles.map((t) => s.verts.map((v, i) => [i, Math.hypot(v[0] - t.x, v[1] - t.y)]).filter(([, d]) => Math.abs(d - 1) < 0.06).map(([i]) => i));
}

function serif(ctx, str, x, y, size, color, align = 'left') {
  ctx.font = canvasFont('display', size);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function burst(x, y, n, color, { speed = 4, up = 2, life = 700, size = 4, grav = 0.25 } = {}) {
  const at = performance.now();
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random());
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, at, life: life * (0.6 + Math.random() * 0.6), color, size: size * (0.6 + Math.random() * 0.8), grav });
  }
}

/** The tiles' still art, drawn once per island into an offscreen canvas at screen resolution. */
function tileLayer(ctx, s, L) {
  const px = Math.max(1, Math.min(2.5, Math.abs(ctx.getTransform().a) || 1));
  const key = `${s.tiles.map((t) => `${t.x},${t.y},${t.res}`).join('|')}@${px.toFixed(2)}`;
  if (tileCache?.key === key) return tileCache.canvas;
  const c = document.createElement('canvas');
  c.width = Math.ceil(1600 * px);
  c.height = Math.ceil(900 * px);
  const g = c.getContext('2d');
  g.scale(px, px);
  const { k, X, Y } = L;
  for (const t of s.tiles) {
    hexPath(g, X(t.x), Y(t.y), k * 1.04);
    g.fillStyle = '#ead6a2';
    g.fill();
  }
  s.tiles.forEach((t, i) => {
    drawTile(g, t.res, X(t.x), Y(t.y), k * 0.965, i + 1);
    hexPath(g, X(t.x), Y(t.y), k * 0.965);
    g.strokeStyle = 'rgba(40,25,10,.35)';
    g.lineWidth = 2;
    g.stroke();
  });
  tileCache = { key, canvas: c };
  return c;
}

/** A small card back (hands in the panel, stolen and lost cards). */
function cardBack(ctx, x, y, s, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = '#f6ecd2';
  ctx.strokeStyle = '#6b5636';
  ctx.lineWidth = Math.max(1, s * 0.09);
  ctx.beginPath();
  ctx.roundRect(-s * 0.5, -s * 0.7, s, s * 1.4, s * 0.2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(107,86,54,.5)';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.25, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** A token in flight: a parchment disc with the resource on it (or a card back). */
function token(ctx, kind, x, y, s, color) {
  if (kind === 'back') return cardBack(ctx, x, y, s * 0.8);
  ctx.fillStyle = 'rgba(255,250,235,.95)';
  ctx.beginPath();
  ctx.arc(x, y, s * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = color ?? '#8a6a3c';
  ctx.lineWidth = Math.max(2, s * 0.08);
  ctx.stroke();
  drawIcon(ctx, kind, x, y, s * 0.6);
}

function bez(f, q) {
  const cx = (f.sx + f.ex) / 2;
  const cy = Math.min(f.sy, f.ey) - (f.lift ?? 200);
  return [(1 - q) ** 2 * f.sx + 2 * (1 - q) * q * cx + q * q * f.ex, (1 - q) ** 2 * f.sy + 2 * (1 - q) * q * cy + q * q * f.ey];
}

export default {
  drawRules,

  onSnapshot(prev, s, audio) {
    const { sfx, say, pick } = audio;
    const nameOf = (id) => s.players.find((p) => p.id === id)?.name ?? 'Someone';
    const idx = (id) => s.players.findIndex((p) => p.id === id);
    const n = s.players.length;
    const now = performance.now();
    if (!prev) {
      say(pick(['Welcome to Tidewake. Claim your corner of the island.', 'A new island rises from the sea. Time to settle it.']), { delay: 0.4 });
      lastSeq = s.event?.seq ?? 0;
      lastRoll = s.rollSeq;
      dark = NIGHT[(s.round ?? 0) % 4];
      return;
    }
    const L = layout(s);
    if (s.rollSeq !== lastRoll) {
      lastRoll = s.rollSeq;
      rollAt = now;
      sfx.shuffle(5);
    }
    if (s.turn !== prev.turn && s.turn && s.phase === 'roll') {
      sfx.click();
      say(`${nameOf(s.turn)}'s turn.`, { delay: 0.2 });
    }
    if ((s.round ?? 0) !== (prev.round ?? 0) && s.phase !== 'setup') {
      const d = NIGHT[s.round % 4];
      if (d > 0.7) say(pick(['Night falls on the island.', 'The lighthouses come on. Night again.']), { delay: 1.2 });
      else if (d < 0.1) say(pick(['Morning! A new day on the island.', 'The sun is up.']), { delay: 1.2 });
    }
    if (s.phase === 'setup' && (s.turn !== prev.turn || s.step !== prev.step) && s.step === 'hut' && s.turn) sfx.ding();
    if (s.highlight && JSON.stringify(s.highlight) !== JSON.stringify(prev.highlight)) sfx.tick();
    if (s.ash !== prev.ash && prev.tiles?.[prev.ash]) {
      const a = prev.tiles[prev.ash];
      const b = s.tiles[s.ash];
      ashAnim = { from: [L.X(a.x), L.Y(a.y)], to: [L.X(b.x), L.Y(b.y)], at: now };
    }

    const e = s.event;
    if (!e || e.seq === lastSeq) return;
    lastSeq = e.seq;
    const col = s.players.find((p) => p.id === e.by)?.color ?? '#fff';
    switch (e.kind) {
      case 'build': {
        const key = (e.what === 'trail' ? 'e' : 'v') + e.spot;
        built.set(key, now);
        if (e.what === 'trail') {
          const [x1, y1, x2, y2] = exy(s, L, e.spot);
          setTimeout(() => burst((x1 + x2) / 2, (y1 + y2) / 2, 10, '#d9c08a', { speed: 2.5, up: 1, size: 4 }), 250);
          sfx.thud(0.3);
        } else {
          const [x, y] = vxy(s, L, e.spot);
          setTimeout(() => {
            burst(x, y + L.k * 0.15, 16, '#e6d3a0', { speed: 3, up: 1.5, size: 5 });
            burst(x, y - L.k * 0.2, 10, col, { speed: 4, up: 3, size: 4 });
          }, 380);
          sfx.thud(0.6);
          sfx.pickup();
        }
        if (e.what === 'light') say(`${nameOf(e.by)} raised a Lighthouse!`, { delay: 0.2 });
        break;
      }
      case 'roll': {
        setTimeout(() => {
          if (e.blocked) sfx.buzz();
          else sfx.ding();
          say(String(e.sum), { interrupt: true });
        }, 700);
        // Harvest: one token per resource, from each building's corner to its owner's row.
        const corners = tileCorners(s);
        const left = Object.fromEntries(Object.entries(s.gains ?? {}).map(([pid, g]) => [pid, Object.values(g).reduce((a, b) => a + b, 0)]));
        let order = 0;
        s.tiles.forEach((t, ti) => {
          if (t.num !== e.sum || !t.res || ti === s.ash) return;
          for (const v of corners[ti]) {
            const b = s.buildings.find((q) => q.v === v);
            if (!b) continue;
            const i = idx(b.owner);
            const [sx, sy] = vxy(s, L, v);
            const [ex, ey] = rowTarget(n, i);
            const color = s.players[i]?.color;
            for (let c = 0; c < (b.kind === 'light' ? 2 : 1) && (left[b.owner] ?? 0) > 0; c++) {
              left[b.owner]--;
              flights.push({ kind: t.res, sx, sy, ex, ey, at: now + 850 + order++ * 110, dur: 950, color, land: b.owner });
            }
          }
        });
        if (order) setTimeout(() => sfx.whoosh(), 900);
        // "+N" over each row once its tokens have landed.
        Object.entries(s.gains ?? {}).forEach(([pid, g]) => {
          const i = idx(pid);
          const [x, y] = rowTarget(n, i);
          Object.entries(g).forEach(([res, k], j) => floats.push({ res, n: k, x: x - 20 - j * 66, y, at: now + 1900 + j * 120, color: s.players[i]?.color }));
        });
        break;
      }
      case 'erupt':
        setTimeout(() => {
          sfx.boom();
          shakeUntil = performance.now() + 1000;
          flashAt = performance.now();
          eruptAt = performance.now();
          banner = { text: 'ERUPTION!', color: '#ff7a4c', at: performance.now() };
          say(pick(['Seven! The volcano erupts!', 'Eruption! Hold on to your coconuts.', 'Seven. Here comes the ash!']), { interrupt: true });
          s.tiles.forEach((t) => {
            if (t.res) return;
            const x = L.X(t.x);
            const y = L.Y(t.y) - L.k * 0.28;
            burst(x, y, 50, '#ff8a2c', { speed: 7, up: 7, life: 1400, size: 6, grav: 0.35 });
            burst(x, y, 30, '#ffd36a', { speed: 5, up: 6, life: 1100, size: 4, grav: 0.3 });
          });
          // Lost cards blow off the rows into the sea.
          Object.entries(e.lost ?? {}).forEach(([pid, k]) => {
            const i = idx(pid);
            const [sx, sy] = rowTarget(n, i);
            for (let c = 0; c < Math.min(k, 8); c++) flights.push({ kind: 'back', sx: sx - 60, sy, ex: 700 + Math.random() * 400, ey: 900, at: performance.now() + 300 + c * 90, dur: 1300, fade: true, lift: 120 });
            floats.push({ text: `−${k}`, x: sx, y: sy, at: performance.now() + 300, color: '#ff8c8c' });
          });
        }, 700);
        break;
      case 'ash':
        sfx.whoosh();
        break;
      case 'steal': {
        sfx.swish();
        say(`${nameOf(e.by)} steals from ${nameOf(e.from)}.`);
        const [sx, sy] = rowTarget(n, idx(e.from));
        const [ex, ey] = rowTarget(n, idx(e.by));
        flights.push({ kind: 'back', sx: sx - 60, sy, ex: ex - 60, ey, at: now + 200, dur: 900, lift: 60 });
        break;
      }
      case 'offer':
        sfx.swish();
        break;
      case 'deal': {
        sfx.jingle();
        banner = { text: `${nameOf(e.by)} and ${nameOf(e.with)} made a deal`, color: '#3ddc84', at: now };
        const a = rowTarget(n, idx(e.by));
        const b = rowTarget(n, idx(e.with));
        const send = (from, to, h, color) => {
          let c = 0;
          for (const r of ORDER) for (let q = 0; q < (h?.[r] ?? 0) && c < 6; q++, c++) flights.push({ kind: r, sx: from[0] - 80, sy: from[1], ex: to[0] - 80, ey: to[1], at: now + 300 + c * 120, dur: 900, color, lift: 40 });
        };
        send(a, b, e.give, col);
        send(b, a, e.get, s.players[idx(e.with)]?.color);
        break;
      }
      case 'bank':
        sfx.click();
        break;
      case 'buyBottle':
        sfx.pickup();
        break;
      case 'bottle':
        sfx.chime();
        break;
      case 'monkey':
        sfx.evil();
        say(`Monkey business! ${nameOf(e.by)} grabs ${e.got}.`);
        break;
      case 'award':
        sfx.fanfare();
        banner = { text: e.award === 'explorer' ? `${nameOf(e.by)} is the Explorer · +2` : `${nameOf(e.by)} is the Trader · +1`, color: col, at: now };
        say(e.award === 'explorer' ? `${nameOf(e.by)} is the Explorer.` : `${nameOf(e.by)} is the island's top Trader.`, { delay: 0.3 });
        break;
      case 'setupDone':
        sfx.chime();
        say('The island is settled. Let the harvest begin!', { delay: 0.5 });
        break;
      case 'win': {
        sfx.fanfare();
        banner = { text: `${nameOf(e.by)} rules the island!`, color: col, at: now, long: true };
        say(`${nameOf(e.by)} rules the island!`, { delay: 0.5, interrupt: true });
        // Fireworks over the winner's buildings.
        const mine = s.buildings.filter((b) => b.owner === e.by);
        mine.forEach((b, i) => setTimeout(() => {
          const [x, y] = vxy(s, L, b.v);
          burst(x, y - 80, 40, i % 2 ? '#ffd27a' : col, { speed: 6, up: 2, life: 1300, size: 5, grav: 0.12 });
        }, 300 + i * 350));
        break;
      }
    }
  },

  draw(ctx, { cur: s, arena, now }) {
    const W = arena.w;
    const H = arena.h;
    const t = now / 1000;
    const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;
    const target = s.phase === 'setup' ? 0 : NIGHT[(s.round ?? 0) % 4];
    dark += (target - dark) * Math.min(1, dt * 0.6);
    const heat = clamp01(1 - (now - eruptAt) / 5000);

    // Sea.
    const sea = ctx.createRadialGradient(800, 450, 100, 800, 450, 1000);
    sea.addColorStop(0, '#2a8fb8');
    sea.addColorStop(1, '#0b2d48');
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 90; i++) {
      const wx = (i * 337) % 1600;
      const wy = (i * 571) % 900;
      const ph = Math.sin(t * 1.1 + i);
      ctx.strokeStyle = `rgba(255,255,255,${0.06 + 0.05 * ph})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(wx + Math.sin(t * 0.4 + i) * 6, wy, 14, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }

    ctx.save();
    if (now < shakeUntil) {
      const a = (shakeUntil - now) / 1000;
      ctx.translate((Math.random() - 0.5) * 18 * a, (Math.random() - 0.5) * 18 * a);
    }
    const L = layout(s);
    const { k, X, Y } = L;
    const settled = s.dice && now - rollAt > 700;
    const rolled = settled ? s.dice[0] + s.dice[1] : null;
    const playerById = new Map(s.players.map((p) => [p.id, p]));

    // Shallow water, foam, then the island.
    for (const [rr, c] of [[1.42, 'rgba(90,210,230,.35)'], [1.22, 'rgba(160,235,240,.45)']]) {
      for (const tl of s.tiles) {
        hexPath(ctx, X(tl.x), Y(tl.y), k * rr);
        ctx.fillStyle = c;
        ctx.fill();
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    for (const tl of s.tiles) {
      hexPath(ctx, X(tl.x), Y(tl.y), k * (1.1 + Math.sin(t * 1.25) * 0.015));
      ctx.fill();
    }
    ctx.drawImage(tileLayer(ctx, s, L), 0, 0, 1600, 900);
    s.tiles.forEach((tl, i) => drawTileLife(ctx, tl.res, X(tl.x), Y(tl.y), k * 0.965, t, i + 1));

    // The rolled number glows, brightest just after the roll.
    if (rolled && rolled !== 7) {
      const fresh = clamp01(1 - (now - rollAt - 700) / 4000);
      s.tiles.forEach((tl, i) => {
        if (tl.num !== rolled || i === s.ash) return;
        hexPath(ctx, X(tl.x), Y(tl.y), k * 0.93);
        ctx.strokeStyle = `rgba(255,236,150,${0.35 + 0.4 * fresh + 0.25 * Math.sin(now / 150) * fresh})`;
        ctx.lineWidth = 3 + 4 * fresh;
        ctx.stroke();
        ctx.fillStyle = `rgba(255,236,150,${0.06 + 0.14 * fresh})`;
        ctx.fill();
      });
    }
    // Number tokens go above the night shade so they stay bright; the one under the Ash Cloud goes below it.
    const tokens = (ash) => s.tiles.forEach((tl, i) => {
      if (tl.num && (i === s.ash) === ash) drawNumberToken(ctx, X(tl.x), Y(tl.y) + k * 0.17, k * 0.4, tl.num);
    });
    tokens(true);

    // Ash Cloud (drifting when it moves), smoke from the volcanoes.
    {
      const tl = s.tiles[s.ash];
      let [x, y] = [X(tl.x), Y(tl.y)];
      if (ashAnim) {
        const q = clamp01((now - ashAnim.at) / 1100);
        if (q >= 1) ashAnim = null;
        else {
          const e = ease(q);
          x = ashAnim.from[0] + (ashAnim.to[0] - ashAnim.from[0]) * e;
          y = ashAnim.from[1] + (ashAnim.to[1] - ashAnim.from[1]) * e - Math.sin(q * Math.PI) * k * 0.8;
        }
      }
      drawAsh(ctx, x, y, k, t);
    }
    for (const tl of s.tiles) if (!tl.res) drawSmoke(ctx, X(tl.x), Y(tl.y), k, t, heat);

    // Dusk and night.
    if (dark > 0.01) {
      ctx.fillStyle = `rgba(10,20,52,${0.55 * dark})`;
      ctx.fillRect(-40, -40, W + 80, H + 80);
      for (const tl of s.tiles) {
        if (tl.res) continue;
        const g = ctx.createRadialGradient(X(tl.x), Y(tl.y) - k * 0.28, 2, X(tl.x), Y(tl.y) - k * 0.28, k * 1.2);
        g.addColorStop(0, `rgba(255,120,40,${0.35 * dark})`);
        g.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = g;
        ctx.fillRect(X(tl.x) - k * 1.3, Y(tl.y) - k * 1.5, k * 2.6, k * 2.6);
      }
    }

    tokens(false);

    // Harbors: a jetty to both corners and a boat with its rate.
    s.harbors.forEach((h, i) => {
      const [a, b] = s.edges[h.e];
      const [hx, hy] = L.boats[i];
      ctx.strokeStyle = '#8a6a44';
      ctx.lineWidth = Math.max(3, k * 0.06);
      for (const v of [a, b]) {
        ctx.beginPath();
        ctx.moveTo(X(hx), Y(hy));
        ctx.lineTo(...vxy(s, L, v));
        ctx.stroke();
      }
      drawBoat(ctx, X(hx), Y(hy) - k * 0.15, k * 0.42, h.kind, t, SIGN);
    });

    // Trails, then buildings (dropping in when new).
    for (const tr of s.trails) {
      const [x1, y1, x2, y2] = exy(s, L, tr.e);
      const q = ease(clamp01((now - (built.get(`e${tr.e}`) ?? -1e9)) / 450));
      drawTrail(ctx, x1, y1, x1 + (x2 - x1) * q, y1 + (y2 - y1) * q, playerById.get(tr.owner)?.color ?? '#fff', k);
    }
    const lit = clamp01((dark - 0.2) / 0.45);
    for (const b of s.buildings) {
      const [x, y] = vxy(s, L, b.v);
      const owner = playerById.get(b.owner);
      const c = owner?.color ?? '#fff';
      const q = clamp01((now - (built.get(`v${b.v}`) ?? -1e9)) / 420);
      const dy = -((1 - q) ** 2) * 90;
      ctx.globalAlpha = Math.min(1, 0.2 + q * 1.5);
      if (b.kind === 'light') drawLighthouse(ctx, x, y - k * 0.05 + dy, k * 0.38, c, t, lit);
      else {
        drawHut(ctx, x, y + dy, k * 0.34, c);
        if (lit > 0) {
          ctx.fillStyle = `rgba(255,205,100,${lit})`;
          ctx.fillRect(x - k * 0.34 * 0.12, y + dy + k * 0.34 * 0.15, k * 0.34 * 0.24, k * 0.34 * 0.38);
        }
      }
      // The owner's mark, so a piece never depends on colour alone.
      if (owner) drawMark(ctx, withSeat(owner).mark, x, y + dy - k * (b.kind === 'light' ? 0.42 : 0.12), k * 0.085, c, INK, Math.max(1.5, k * 0.025));
      ctx.globalAlpha = 1;
    }

    // A ghost of what the current player is about to place.
    if (s.highlight && s.turn) {
      const c = playerById.get(s.turn)?.color ?? '#fff';
      const h = s.highlight;
      const a = 0.45 + 0.25 * Math.sin(now / 200);
      ctx.save();
      ctx.setLineDash([k * 0.1, k * 0.08]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fff';
      if (h.kind === 'tile') {
        const tl = s.tiles[h.id];
        ctx.globalAlpha = a;
        drawAsh(ctx, X(tl.x), Y(tl.y), k, t);
        ctx.globalAlpha = 1;
        hexPath(ctx, X(tl.x), Y(tl.y), k * 0.9);
        ctx.strokeStyle = c;
        ctx.lineWidth = 5;
        ctx.stroke();
      } else if (h.kind === 'edge') {
        const [x1, y1, x2, y2] = exy(s, L, h.id);
        ctx.globalAlpha = a + 0.15;
        drawTrail(ctx, x1, y1, x2, y2, c, k);
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.ellipse((x1 + x2) / 2, (y1 + y2) / 2, k * 0.55, k * 0.22, Math.atan2(y2 - y1, x2 - x1), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const [x, y] = vxy(s, L, h.id);
        ctx.globalAlpha = a + 0.1;
        if (h.what === 'light') drawLighthouse(ctx, x, y - k * 0.05, k * 0.38, c, t, 0);
        else drawHut(ctx, x, y, k * 0.34, c);
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(x, y, k * 0.36, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Particles (dust, lava, fireworks).
    parts = parts.filter((p) => now - p.at < p.life);
    for (const p of parts) {
      const age = (now - p.at) / 16.7;
      const x = p.x + p.vx * age;
      const y = p.y + p.vy * age + 0.5 * p.grav * age * age;
      ctx.globalAlpha = 1 - (now - p.at) / p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(x, y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    if (heat > 0) {
      ctx.fillStyle = `rgba(255,90,30,${0.12 * heat})`;
      ctx.fillRect(0, 0, W, H);
    }

    drawRope(ctx, W, H);
    drawRound(ctx, s);
    drawDice(ctx, s, now);
    // A trade offer covers the offerer's corner widget (costs or awards) while it's open.
    const offerSide = s.offer ? cardRect(s.players.length, s.players.findIndex((p) => p.id === s.offer.from)).side : -1;
    if (offerSide !== 0) drawCosts(ctx, s);
    if (offerSide !== 1) drawAwards(ctx, s);
    if (s.offer) drawOffer(ctx, s);
    drawCards(ctx, s, now);

    // Flying tokens and cards, over everything but the banner.
    flights = flights.filter((f) => now < f.at + f.dur);
    for (const f of flights) {
      if (now < f.at) continue;
      const q = ease((now - f.at) / f.dur);
      for (let j = 1; j < 6 && f.kind !== 'back'; j++) {
        const [qx, qy] = bez(f, Math.max(0, q - j * 0.025));
        ctx.fillStyle = `rgba(255,240,180,${0.5 - j * 0.08})`;
        ctx.beginPath();
        ctx.arc(qx, qy, 7 - j, 0, Math.PI * 2);
        ctx.fill();
      }
      const [x, y] = bez(f, q);
      ctx.globalAlpha = f.fade ? 1 - q : 1;
      token(ctx, f.kind, x, y, f.kind === 'back' ? 26 : 50 - 14 * q, f.color);
      ctx.globalAlpha = 1;
    }
    floats = floats.filter((f) => now < f.at + 2000);
    for (const f of floats) {
      if (now < f.at) continue;
      const q = (now - f.at) / 2000;
      ctx.globalAlpha = 1 - q * q;
      const y = f.y - q * 36;
      if (f.res) {
        ctx.font = '900 26px system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(10,14,22,.8)';
        ctx.strokeText(`+${f.n}`, f.x - 4, y);
        ctx.fillStyle = '#7dffb0';
        ctx.fillText(`+${f.n}`, f.x - 4, y);
        drawIcon(ctx, f.res, f.x + 18, y, 26);
      } else label(ctx, f.text, f.x, y, { size: 30, font: 'display', color: f.color ?? CREAM, align: 'right', stroke: INK, lw: 6 });
      ctx.globalAlpha = 1;
    }

    if (now - flashAt < 500) {
      ctx.fillStyle = `rgba(255,90,40,${0.35 * (1 - (now - flashAt) / 500)})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (banner) {
      const age = now - banner.at;
      const dur = banner.long ? 9000 : 2600;
      if (age > dur) banner = null;
      else {
        const a = Math.min(1, age / 200, (dur - age) / 300);
        ctx.globalAlpha = a;
        const bw = Math.min(900, textW(ctx, banner.text, 50, 'display') + 90);
        slab(ctx, 800 - bw / 2, 390, bw, 110, 24, CREAM, { lip: 8, stroke: INK, lw: 4 });
        ctx.fillStyle = banner.color;
        ctx.beginPath();
        ctx.roundRect(800 - bw / 2 + 16, 404, 12, 82, 6);
        ctx.fill();
        label(ctx, banner.text, 800 + 8, 447, { size: 50, font: 'display', color: INK, maxW: bw - 70 });
        ctx.globalAlpha = 1;
      }
    }

    // The turn wave: the player's colour sweeps the TV with their pawn when a new tide starts.
    const key = s.phase === 'end' ? '' : `${s.turn}:${s.phase === 'setup' ? `${s.setupIdx ?? ''}${s.step}` : s.round}`;
    if (key !== waveKey) {
      waveKey = key;
      const p = s.players.find((q) => q.id === s.turn);
      const starts = s.phase === 'roll' || (s.phase === 'setup' && s.step === 'hut');
      if (p && starts) wave = { id: p.id, at: now, sub: s.phase === 'setup' ? 'Place a Hut' : `Round ${Math.max(1, s.round ?? 1)} · roll the dice` };
    }
    if (wave) {
      const p = s.players.find((q) => q.id === wave.id);
      if (!p || !turnWave(ctx, W, H, t, wave.at / 1000, withSeat(p), { title: `${plain(p.name)}\u2019s tide`, sub: wave.sub, drawPawn })) wave = null;
    }
  },
};

/** A rounded dark plaque on the sea (round, last roll, awards). */
function plaque(ctx, x, y, w, h) {
  slab(ctx, x, y, w, h, 18, 'rgba(18,10,24,.82)', { lip: 4, lipCol: 'rgba(0,0,0,.35)' });
}

/** Top left: the round and the goal. */
function drawRound(ctx, s) {
  const [x, y, w, h] = [COL_X[0], 44, COL_W, 92];
  plaque(ctx, x, y, w, h);
  const title = s.phase === 'setup' ? 'Settling' : s.phase === 'end' ? 'Game over' : `Round ${Math.max(1, s.round ?? 1)}`;
  label(ctx, title, x + 20, y + 34, { size: 34, font: 'display', align: 'left', color: CREAM });
  label(ctx, `First to ${s.goal} points`, x + 20, y + 70, { size: 21, align: 'left', color: '#e9dcc8' });
}

/** Top right: the dice tumble in, then sit beside the last roll. */
function drawDice(ctx, s, now) {
  const [x, y, w, h] = [COL_X[1], 44, COL_W, 92];
  plaque(ctx, x, y, w, h);
  if (!s.dice) {
    label(ctx, 'No roll yet', x + w / 2, y + h / 2, { size: 22, color: '#e9dcc8' });
    return;
  }
  const q = clamp01((now - rollAt) / 700);
  const rolling = q < 1;
  const [a, b] = rolling ? [1 + Math.floor((now / 70) % 6), 1 + Math.floor((now / 90 + 3) % 6)] : s.dice;
  const spin = (1 - ease(q)) * 6;
  const hop = rolling ? -Math.abs(Math.sin(q * Math.PI * 2.5)) * 24 * (1 - q) : 0;
  drawDie(ctx, x + 46, y + h / 2 + hop, 54, a, -0.2 + spin);
  drawDie(ctx, x + 108, y + h / 2 + 4 + hop * 0.7, 54, b, 0.15 - spin);
  if (!rolling) {
    const sum = s.dice[0] + s.dice[1];
    label(ctx, 'last', x + 158, y + 34, { size: 18, align: 'left', color: '#e9dcc8' });
    label(ctx, 'roll', x + 158, y + 58, { size: 18, align: 'left', color: '#e9dcc8' });
    label(ctx, String(sum), x + w - 18, y + h / 2 + 4, { size: 54, font: 'display', align: 'right', color: sum === 7 ? SEMANTIC.danger.ember : CREAM });
  }
}

/** A gold medal coin with a little picture: the Explorer's flag or the Trader's scales. */
function medal(ctx, x, y, r, kind) {
  const g = ctx.createLinearGradient(x, y - r, x, y + r);
  g.addColorStop(0, GOLD.hi);
  g.addColorStop(0.55, GOLD.mid);
  g.addColorStop(1, GOLD.lo);
  ctx.save();
  ctx.fillStyle = g;
  ctx.strokeStyle = GOLD.rim;
  ctx.lineWidth = Math.max(1.5, r * 0.12);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = Math.max(1.5, r * 0.11);
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (kind === 'explorer') {
    ctx.moveTo(x - r * 0.3, y + r * 0.55);
    ctx.lineTo(x - r * 0.3, y - r * 0.55);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - r * 0.3, y - r * 0.55);
    ctx.lineTo(x + r * 0.45, y - r * 0.28);
    ctx.lineTo(x - r * 0.3, y);
    ctx.fill();
  } else {
    ctx.moveTo(x, y - r * 0.55);
    ctx.lineTo(x, y + r * 0.5);
    ctx.moveTo(x - r * 0.3, y + r * 0.5);
    ctx.lineTo(x + r * 0.3, y + r * 0.5);
    ctx.moveTo(x - r * 0.55, y - r * 0.35);
    ctx.lineTo(x + r * 0.55, y - r * 0.35);
    ctx.stroke();
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(x + sx * r * 0.5, y - r * 0.05, r * 0.22, 0, Math.PI);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Bottom right: who holds Explorer (+2) and Trader (+1), or what it takes, one plaque each. */
function drawAwards(ctx, s) {
  [['explorer', 712, 'Explorer +2', s.explorer, 'Trail of 5+ wins it'], ['trader', 790, 'Trader +1', s.trader, '3+ deals wins it']].forEach(([kind, y, title, holder, hint]) => {
    const [x, w, h] = [COL_X[1], COL_W, 74];
    plaque(ctx, x, y, w, h);
    medal(ctx, x + 38, y + h / 2, 24, kind);
    label(ctx, title, x + 72, y + 26, { size: 24, font: 'display', align: 'left', color: CREAM });
    const i = s.players.findIndex((p) => p.id === holder);
    if (i < 0) return void label(ctx, hint, x + 72, y + 54, { size: 18, align: 'left', color: '#e9dcc8', maxW: w - 84 });
    const p = withSeat({ ...s.players[i], name: plain(s.players[i].name) });
    drawMark(ctx, p.mark, x + 80, y + 53, 8, p.color, INK, 2);
    const what = kind === 'explorer' ? `Trail of ${p.longest}` : `${p.deals} deals`;
    label(ctx, `${p.name} · ${what}`, x + 94, y + 54, { size: 18, align: 'left', color: CREAM, maxW: w - 104 });
  });
}

/** Bottom left: what each piece costs (and what it's worth), drawn in the colour of whoever's tide it is. */
function drawCosts(ctx, s) {
  const [x, y, w, h] = [COL_X[0], 712, COL_W, 152];
  plaque(ctx, x, y, w, h);
  const pc = s.players.find((p) => p.id === s.turn)?.color ?? '#e9dcc8';
  COSTS.forEach(([piece, name, pts, res], i) => {
    const cy = y + 24 + i * 35;
    const px = x + 22;
    if (piece === 'trail') drawTrail(ctx, px - 12, cy + 8, px + 12, cy - 8, pc, 24);
    else if (piece === 'hut') drawHut(ctx, px, cy + 2, 14, pc);
    else if (piece === 'light') drawLighthouse(ctx, px, cy + 5, 12, pc);
    else drawBottle(ctx, px, cy, 24);
    label(ctx, name, x + 40, cy + 1, { size: 17, align: 'left', color: CREAM });
    if (pts) label(ctx, pts, x + 43 + textW(ctx, name, 17), cy + 1, { size: 17, font: 'display', align: 'left', color: GOLD.hi });
    res.forEach((r, j) => drawIcon(ctx, r, x + w - 14 - (res.length - 1 - j) * 18, cy, 19));
  });
}

/** The crews' slim cards down both sides. The one whose tide it is fills with their colour. */
function drawCards(ctx, s, now) {
  const n = s.players.length;
  const of = s.offer;
  const t = now / 1000;
  s.players.forEach((raw, i) => {
    const p = withSeat({ ...raw, name: plain(raw.name) });
    const r = cardRect(n, i);
    const turn = p.id === s.turn && s.phase !== 'end';
    const won = s.phase === 'end' && p.id === s.winner;
    const lit = turn || won;
    const ink = lit ? INK : CREAM;
    const fill = lit ? p.color : shade(p.color, -0.62);
    slab(ctx, r.x, r.y, r.w, r.h, 18, fill, { lip: 6, stroke: lit ? INK : rgba(p.color, 0.85), lw: lit ? 4 : 3 });
    if (!p.connected) {
      ctx.fillStyle = 'rgba(10,6,14,.45)';
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 18);
      ctx.fill();
    }
    // The tab above the card: whose tide it is and what they're doing.
    if (lit) {
      const word = won ? 'WINNER' : `${p.name.toUpperCase()}\u2019S TIDE${s.phase === 'setup' ? ' · SETTLING' : s.phase === 'roll' ? ' · ROLL' : s.phase === 'ash' || s.phase === 'steal' ? ' · ASH' : MODE_WORD[s.mode] ? ` · ${MODE_WORD[s.mode].toUpperCase()}` : ''}`;
      const tw = Math.min(r.w + 20, textW(ctx, word, 19, 'text', 700) + 26);
      const tx = r.side ? r.x + r.w - tw : r.x;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.roundRect(tx, r.y - 30, tw, 34, [10, 10, 0, 0]);
      ctx.fill();
      label(ctx, word, tx + tw / 2, r.y - 13, { size: 19, color: INK, maxW: tw - 16 });
    }
    // Name with the seat's mark, and the points box.
    const pad = 14;
    const nameY = r.y + 34;
    drawMark(ctx, p.mark, r.x + pad + 9, nameY, 9, lit ? INK : p.color, lit ? p.color : INK, 2);
    let badgeX = r.x + r.w - 96;
    const awards = [s.explorer === p.id && 'explorer', s.trader === p.id && 'trader'].filter(Boolean);
    awards.forEach((a, j) => medal(ctx, badgeX - 16 - j * 30, nameY, 13, a));
    badgeX -= awards.length * 30;
    label(ctx, p.name, r.x + pad + 26, nameY + 2, { size: 28, font: 'display', align: 'left', color: ink, maxW: badgeX - (r.x + pad + 26) - 4 });
    const bw = 70;
    const bh = Math.min(76, r.h - 30);
    const bx = r.x + r.w - bw - 10;
    const by = r.y + 12;
    ctx.fillStyle = CREAM;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 12);
    ctx.fill();
    ctx.stroke();
    label(ctx, String(p.vp), bx + bw / 2, by + bh * 0.42, { size: Math.min(46, bh * 0.62), font: 'display', color: INK });
    label(ctx, p.vp === 1 ? 'point' : 'points', bx + bw / 2, by + bh - 12, { size: 15, color: shade(p.color, -0.55) });
    // Pawn on its plate, bottom left.
    const pawnSize = Math.min(78, r.h * 0.5);
    drawPawn(ctx, r.x + pad + pawnSize * 0.42, r.y + r.h - 12, pawnSize, p, { pose: turn ? 'cheer' : won ? 'cheer' : 'idle', t, plate: true, dim: p.connected ? 0 : 0.6 });
    // Cards and bottles.
    const lx = r.x + pad + pawnSize * 0.9 + 8;
    const ly1 = r.y + r.h - 50;
    const ly2 = r.y + r.h - 22;
    const risk = p.cards > 7;
    cardBack(ctx, lx + 7, ly1, 14);
    if (risk) {
      const txt = `${p.cards} at risk`;
      const w = textW(ctx, txt, 19, 'text', 700) + 16;
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.roundRect(lx + 20, ly1 - 14, w, 28, 14);
      ctx.fill();
      label(ctx, txt, lx + 28, ly1 + 1, { size: 19, align: 'left', color: CREAM });
    } else label(ctx, `${p.cards} card${p.cards === 1 ? '' : 's'}`, lx + 24, ly1 + 1, { size: 20, align: 'left', color: ink });
    drawBottle(ctx, lx + 7, ly2, 22);
    label(ctx, `${p.bottles} bottle${p.bottles === 1 ? '' : 's'}`, lx + 24, ly2 + 1, { size: 20, align: 'left', color: ink });
    if (!p.connected) label(ctx, 'away', r.x + r.w - 46, r.y + r.h - 24, { size: 17, color: CREAM });
    // Answers to a trade offer, as vote chips on the card's corner (shape first: ✓ round, ✗ square).
    if (of && p.id !== of.from) {
      const rep = of.replies[p.id];
      const cy = r.y; // straddles the card's top edge, left of the points box
      const v = rep === 'yes' ? SEMANTIC.vote.yes : rep === 'no' ? SEMANTIC.vote.no : null;
      const txt = v ? `${v.glyph} ${v.word}` : rep === 'counter' ? '⇄ Counter' : '…';
      const w = textW(ctx, txt, 18, 'text', 700) + 22;
      const x0 = r.x + r.w - 90 - w;
      ctx.fillStyle = v ? v.bg : rep === 'counter' ? CREAM : 'rgba(20,12,26,.9)';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(x0, cy - 16, w, 32, v?.shape === 'square' ? 4 : 16);
      ctx.fill();
      ctx.stroke();
      label(ctx, txt, x0 + w / 2, cy, { size: 18, color: v ? v.ink : rep === 'counter' ? INK : CREAM });
    }
    // The turn timer, a thin bar along the card's bottom.
    if (turn && s.limit && s.left >= 0) {
      const f = clamp01(s.left / s.limit);
      ctx.fillStyle = 'rgba(29,16,32,.25)';
      ctx.fillRect(r.x + 14, r.y + r.h - 7, r.w - 28, 4);
      ctx.fillStyle = f < 0.2 ? INK : rgba(INK, 0.7);
      ctx.fillRect(r.x + 14, r.y + r.h - 7, (r.w - 28) * f, 4);
    }
  });
}

/** The open trade offer, in the offerer's column where their award plaque usually sits. */
function drawOffer(ctx, s) {
  const of = s.offer;
  const i = s.players.findIndex((p) => p.id === of.from);
  if (i < 0) return -1;
  const p = withSeat({ ...s.players[i], name: plain(s.players[i].name) });
  const side = cardRect(s.players.length, i).side;
  const [x, y, w, h] = [COL_X[side], 740, COL_W, 110];
  slab(ctx, x, y, w, h, 16, CREAM, { lip: 5, stroke: p.color, lw: 4 });
  label(ctx, `${p.name} offers`, x + 14, y + 20, { size: 19, align: 'left', color: INK, maxW: w - 28 });
  const row = (hand, x0, dir) => {
    const list = ORDER.flatMap((r) => Array(Math.min(hand?.[r] ?? 0, 4)).fill(r)).slice(0, 4);
    if (!list.length) return label(ctx, '–', x0 + dir * 14, y + 58, { size: 24, color: INK });
    list.forEach((r, j) => drawIcon(ctx, r, x0 + dir * (14 + j * 25), y + 56, 26));
  };
  row(of.give, x + 6, 1);
  row(of.want, x + w - 6, -1);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + w / 2 - 12, y + 50);
  ctx.lineTo(x + w / 2 + 12, y + 50);
  ctx.lineTo(x + w / 2 + 5, y + 44);
  ctx.moveTo(x + w / 2 + 12, y + 62);
  ctx.lineTo(x + w / 2 - 12, y + 62);
  ctx.lineTo(x + w / 2 - 5, y + 68);
  ctx.stroke();
  label(ctx, 'gives', x + 14, y + 80, { size: 14, align: 'left', color: shade(p.color, -0.55) });
  label(ctx, 'wants', x + w - 14, y + 80, { size: 14, align: 'right', color: shade(p.color, -0.55) });
  return side;
}

/** A rope frame round the whole table. */
function drawRope(ctx, W, H) {
  const m = 12;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#6e4f2a';
  ctx.lineWidth = 16;
  ctx.strokeRect(m, m, W - 2 * m, H - 2 * m);
  ctx.strokeStyle = '#c9a36a';
  ctx.lineWidth = 11;
  ctx.strokeRect(m, m, W - 2 * m, H - 2 * m);
  ctx.strokeStyle = '#8a6838';
  ctx.lineWidth = 3;
  ctx.beginPath();
  const twist = (x1, y1, x2, y2) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / len;
    const uy = (y2 - y1) / len;
    for (let d = 0; d < len; d += 11) {
      const x = x1 + ux * d;
      const y = y1 + uy * d;
      ctx.moveTo(x - uy * 5 - ux * 3, y + ux * 5 - uy * 3);
      ctx.lineTo(x + uy * 5 + ux * 3, y - ux * 5 + uy * 3);
    }
  };
  twist(m, m, W - m, m);
  twist(W - m, m, W - m, H - m);
  twist(W - m, H - m, m, H - m);
  twist(m, H - m, m, m);
  ctx.stroke();
  ctx.fillStyle = '#c9a36a';
  ctx.strokeStyle = '#6e4f2a';
  ctx.lineWidth = 3;
  for (const [x, y] of [[m, m], [W - m, m], [W - m, H - m], [m, H - m]]) {
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

// ---- How-to-play pictures (art keys in server/games/tidewake.js rules) ------------------------

function drawRules(ctx, art, t, box, now) {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const T = now / 1000;
  ctx.save();
  if (art === 'goal') {
    drawTile(ctx, 'coco', cx - 170, cy + 40, 120, 3);
    drawTile(ctx, 'stone', cx + 170, cy + 40, 120, 5);
    drawHut(ctx, cx - 170, cy + 10, 70, '#ff5a5f');
    drawLighthouse(ctx, cx + 170, cy + 20, 70, '#3fa7ff', T, 0.6);
    serif(ctx, '1 point', cx - 170, cy + 150, 34, '#ffd27a', 'center');
    serif(ctx, '2 points', cx + 170, cy + 150, 34, '#ffd27a', 'center');
  } else if (art === 'harvest') {
    drawTile(ctx, 'fish', cx - 120, cy + 30, 130, 2);
    drawTileLife(ctx, 'fish', cx - 120, cy + 30, 130, T, 2);
    drawNumberToken(ctx, cx - 120, cy + 80, 36, 8);
    drawHut(ctx, cx - 120, cy - 100, 46, '#ff5a5f');
    drawDie(ctx, cx - 380, cy - 40, 80, 5, -0.2 + Math.sin(T * 2) * 0.05);
    drawDie(ctx, cx - 290, cy - 20, 80, 3, 0.2);
    const q = (t * 0.6) % 1;
    const f = { sx: cx - 120, sy: cy - 100, ex: cx + 300, ey: cy, lift: 120 };
    const [x, y] = bez(f, ease(q));
    token(ctx, 'fish', x, y, 64);
    drawCrest(ctx, cx + 360, cy - 5, 40, '#ff5a5f', 'anchor');
  } else if (art === 'build') {
    drawTile(ctx, 'wood', cx - 104, cy + 20, 120, 4);
    drawTile(ctx, 'shell', cx + 104, cy + 20, 120, 6);
    const vx = cx;
    const vy = cy + 20 - 60;
    drawTrail(ctx, vx, vy + 120, vx, vy, '#4cd97b', 120);
    ctx.globalAlpha = 0.5 + 0.3 * Math.sin(T * 5);
    drawHut(ctx, vx, vy, 50, '#4cd97b');
    ctx.globalAlpha = 1;
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(vx, vy, 50, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (art === 'trade') {
    drawCrest(ctx, cx - 300, cy, 50, '#ff5a5f', 'anchor');
    drawCrest(ctx, cx + 300, cy, 50, '#3fa7ff', 'wave');
    const q = ease((t * 0.5) % 1);
    for (const [kind, dir, dy] of [['wood', 1, -40], ['stone', -1, 50]]) {
      const x0 = cx - dir * 220;
      token(ctx, kind, x0 + dir * 440 * q, cy + dy - Math.sin(q * Math.PI) * 50, 80);
    }
  } else if (art === 'erupt') {
    drawTile(ctx, null, cx - 140, cy + 30, 140, 1);
    drawTileLife(ctx, null, cx - 140, cy + 30, 140, T, 1);
    drawSmoke(ctx, cx - 140, cy + 30, 140, T, 0.6);
    drawTile(ctx, 'coco', cx + 150, cy + 30, 120, 7);
    const q = Math.min(1, (t % 3) / 1.2);
    drawAsh(ctx, cx - 140 + 290 * ease(q), cy + 30 - Math.sin(q * Math.PI) * 80, 120, T);
  } else if (art === 'bottles') {
    ctx.save();
    ctx.translate(cx - 200, cy + 10);
    ctx.rotate(Math.sin(T * 1.5) * 0.15);
    drawBottle(ctx, 0, 0, 180);
    ctx.restore();
    pill(ctx, cx + 330, cy - 20, 'Explorer · +2', '#ffd27a', '#0d0f14', 34);
    pill(ctx, cx + 330, cy + 60, 'Trader · +1', '#8fd3ff', '#0d0f14', 34);
  }
  ctx.restore();
}
