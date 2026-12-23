// Bazaar TV: a spice market at dusk. Each merchant has a stall down one side (awning in their
// colour, pawn, coins, hand size, carts and trophies), and the market rug lies between them: the
// deck and five cards, with the brass coin tray below (top coin first, so everyone sees what a sale
// pays) and the bonus-coin pouches. A garland with lanterns hangs along the top; the active
// merchant's lanterns burn brighter. Hands stay on the phones. Rules are in server/games/bazaar.js; the cards
// and coins are drawn by public/art/bazaar.js.
//
// Moves get a little show: taken cards fly to the merchant, new cards deal in from the deck, swaps
// fly both ways, sold cards fly off and their coins (and any bonus coin) fly to the seller, and
// each round ends with a ledger of who earned what.

import { GOOD_COLORS, GOOD_LABELS, GOLD, drawBack, drawBonus, drawCart, drawCoin, drawFace, drawTrophy } from '../../art/bazaar.js';
import { CREAM, INK, SERIF, clamp01, darken, ease, easeBack, lighten, outlined, particles, ribbon, rng, roundRect } from '../../art/cards.js';
import { INK as K_INK, CREAM as K_CREAM } from '../../kit/palette.js';
import { slab, label, textW } from '../../kit/fx.js';
import { turnPill, waveBand, seated, panel } from './look.js';
import { drawPawn, drawMark } from '../../kit/pawn.js';

let wave = null; // the turn wave in progress

const CW = 128;
const CH = 182;
const RUG = { x: 342, y: 150, w: 916, h: 372 };
const DECK = { x: 440, y: 346 };
const slotPos = (i) => ({ x: 594 + i * 144, y: 346 });
const STACK_X = (i) => 420 + i * 108;
const STACK_Y = 628;
const COIN_R = 30;
const COIN_STEP = 5;
const POUCH = { 3: { x: 1052, y: 618 }, 4: { x: 1124, y: 618 }, 5: { x: 1196, y: 618 } };
const SEATS = [{ x: 46, y: 160, w: 260, h: 690 }, { x: 1294, y: 160, w: 260, h: 690 }];
const GOOD_ORDER = ['saffron', 'pearl', 'indigo', 'silk', 'tea', 'pepper'];

// ---- Effects state (TV-local) -------------------------------------------------------------
const fx = particles();
let movers = new Map(); // market card id -> { from, to, at, dur, hiddenUntil }
let flights = []; // { kind: 'card' | 'back' | 'coin' | 'bonus', type?, value?, size?, from, to, at, dur, fade?, onLand? }
let banner = null;
let seen = null;
let lastNow = 0;
let bgCache = null;
let shownCoins = new Map(); // player id -> the coin total as drawn (counts up)
let roundAt = -1e9;
let winAt = -1e9;
let lastRound = -1;

const rnd = (a, b) => a + Math.random() * (b - a);
const seatOf = (s, id) => SEATS[Math.max(0, s.players.findIndex((p) => p.id === id))];
const seatCard = (s, id) => {
  const b = seatOf(s, id);
  return { x: b.x + b.w / 2, y: b.y + 420 };
};
const seatCoin = (s, id) => {
  const b = seatOf(s, id);
  return { x: b.x + 92, y: b.y + 300 };
};

function say(text, color, sub, dur = 2200) {
  banner = { text, sub, color, at: performance.now(), dur };
}

function moverPos(m, now) {
  const t = clamp01((now - m.at) / m.dur);
  const e = ease(t);
  return { x: m.from.x + (m.to.x - m.from.x) * e, y: m.from.y + (m.to.y - m.from.y) * e - Math.sin(t * Math.PI) * (m.arc ?? 0), t };
}

/** Keep every market card heading for its slot; new ones come from `from` (the deck, a seat…). */
function placeMarket(s, now, origins = new Map()) {
  const next = new Map();
  s.market.forEach((c, i) => {
    const to = slotPos(i);
    const old = movers.get(c.id);
    if (old && !origins.has(c.id)) {
      const at = moverPos(old, now);
      next.set(c.id, old.to.x === to.x ? old : { from: { x: at.x, y: at.y }, to, at: now, dur: 380, arc: 0 });
    } else {
      const o = origins.get(c.id);
      next.set(c.id, o ? { from: o.from, to, at: now + (o.delay ?? 0), dur: o.dur ?? 520, arc: o.arc ?? 90 } : { from: to, to, at: now, dur: 1 });
    }
  });
  movers = next;
}

function onChange(prev, s, now) {
  const move = s.last && s.last.seq !== prev.last?.seq ? s.last : null;
  if (!move) return placeMarket(s, now);
  const by = move.by;
  const origins = new Map();
  const prevPos = new Map(prev.market.map((c, i) => [c.id, movers.get(c.id) ? moverPos(movers.get(c.id), now) : slotPos(i)]));
  (move.refill ?? []).forEach((id, k) => origins.set(id, { from: DECK, delay: 520 + k * 140 }));

  if (move.kind === 'take' || move.kind === 'carts' || move.kind === 'swap') {
    (move.took ?? []).forEach((c, k) => {
      const from = prevPos.get(c.id) ?? slotPos(2);
      flights.push({ kind: 'card', type: c.type, from, to: seatCard(s, by), at: now + k * 90, dur: 520, shrink: true });
    });
  }
  if (move.kind === 'swap') {
    (move.gave ?? []).forEach((c, k) => origins.set(c.id, { from: seatCard(s, by), delay: 260 + k * 110, dur: 560 }));
    say('Swap!', '#2f7f8a', `${nameIn(s, by)}: ${move.gave.length} for ${move.took.length}`);
  }
  if (move.kind === 'carts' && move.took.length >= 3) say(`${move.took.length} carts!`, '#a8773a', `${nameIn(s, by)} takes the whole convoy`);
  if (move.kind === 'sell') {
    const { type, cards, coins, bonus } = move.sold;
    const gi = GOOD_ORDER.indexOf(type);
    const sx = STACK_X(gi);
    const fromSeat = seatCard(s, by);
    cards.forEach((c, k) => flights.push({ kind: 'card', type, from: fromSeat, to: { x: sx, y: STACK_Y - 80 }, at: now + k * 110, dur: 480, fade: true }));
    coins.forEach((v, k) => flights.push({ kind: 'coin', value: v, type, from: { x: sx, y: STACK_Y }, to: seatCoin(s, by), at: now + 500 + k * 160, dur: 620, onLand: () => fx.burst(seatCoin(s, by).x, seatCoin(s, by).y, 10, { colors: [GOLD, '#fff1b8'], kind: 'spark', speed: [120, 380], life: [0.3, 0.6], size: [3, 6] }) }));
    if (bonus) flights.push({ kind: 'bonus', size: bonus, from: POUCH[bonus], to: { x: seatCoin(s, by).x + 80, y: seatCoin(s, by).y }, at: now + 600 + coins.length * 160, dur: 700 });
    const sum = coins.reduce((a, b) => a + b, 0);
    say(`+${sum}`, darken(GOOD_COLORS[type], 0.1), `${nameIn(s, by)} sells ${cards.length} ${GOOD_LABELS[type]}${bonus ? ' and earns a bonus coin' : ''}`);
    setTimeout(() => fx.burst(sx, STACK_Y - 60, 26, { colors: [lighten(GOOD_COLORS[type], 0.3), GOOD_COLORS[type], CREAM], speed: [100, 380], life: [0.4, 0.9], gravity: 300 }), 480);
  }
  if (move.kind === 'deal') {
    movers = new Map();
    s.market.forEach((c, k) => origins.set(c.id, { from: DECK, delay: 200 + k * 160 }));
  }
  placeMarket(s, now, origins);
}

const nameIn = (s, id) => (s.players.find((p) => p.id === id)?.name ?? '?').replace(/ \(bot\)$/, '');

export default {
  onSnapshot(prev, s, audio) {
    const { sfx, say: speak, pick } = audio;
    const names = s.players.map((p) => p.name);
    if (!prev) {
      sfx.shuffle(6);
      speak(pick([`Welcome to the bazaar, ${names.join(' and ')}. May the sharpest merchant win.`, `The market is open! ${names.join(' versus ')}.`]), { delay: 0.8 });
      return;
    }
    const move = s.last && s.last.seq !== prev.last?.seq ? s.last : null;
    if (move) {
      const who = nameIn(s, move.by);
      if (move.refill?.length) setTimeout(() => sfx.shuffle(move.refill.length), 500);
      if (move.kind === 'take') sfx.swish();
      if (move.kind === 'carts') {
        sfx.hop();
        setTimeout(sfx.hop, 140);
        if (move.took.length >= 3) speak(`${who} takes ${move.took.length} bullock carts.`);
      }
      if (move.kind === 'swap') {
        sfx.whoosh();
        speak(`${who} swaps ${move.gave.length} for ${move.took.length}.`);
      }
      if (move.kind === 'sell') {
        const { type, cards, coins, bonus } = move.sold;
        const sum = coins.reduce((a, b) => a + b, 0);
        sfx.jingle();
        coins.forEach((_, k) => setTimeout(sfx.ding, 520 + k * 160));
        if (bonus) setTimeout(sfx.chime, 700 + coins.length * 160);
        speak(`${who} sells ${cards.length} ${GOOD_LABELS[type].toLowerCase()} for ${sum}${bonus ? ', plus a bonus coin' : ''}.`);
      }
      if (move.kind === 'deal' && s.round > 1) {
        sfx.shuffle(6);
        speak(`Round ${s.round}. ${nameIn(s, s.turn)} goes first.`, { delay: 0.6 });
      }
      if (move.kind === 'roundEnd' && s.summary) {
        const sum = s.summary;
        const w = sum.rows.find((r) => r.id === sum.winner);
        const l = sum.rows.find((r) => r.id !== sum.winner);
        sfx.drumroll(1.4);
        setTimeout(() => (s.phase === 'over' ? sfx.fanfare() : sfx.jingle()), 1500);
        const cart = sum.cartWinner ? ` The cart bonus goes to ${nameIn(s, sum.cartWinner)}.` : '';
        const line = w ? `${w.name} wins round ${sum.round}, ${w.total} coins to ${l.total}.` : `Round ${sum.round} is a dead heat!`;
        speak(`${line}${cart}${s.phase === 'over' ? ` ${nameIn(s, s.winner)} wins the bazaar!` : ''}`, { delay: 1.6, interrupt: true });
      }
    }
    if (s.turn && s.turn !== prev.turn) sfx.click();
    if (s.phase === 'play' && s.left !== prev.left && s.left <= 5 && s.left > 0) sfx.tick();
  },

  draw(ctx, { cur: s, arena, now }) {
    const W = arena.w;
    const H = arena.h;
    const dt = Math.min(0.05, (now - (lastNow || now)) / 1000);
    lastNow = now;

    // A new game (or a fresh TV) resets the table; then each snapshot's changes play out.
    if (!seen || s.round < lastRound || (seen.last?.seq ?? 0) > (s.last?.seq ?? 0)) {
      movers = new Map();
      flights = [];
      banner = null;
      fx.clear();
      shownCoins = new Map(s.players.map((p) => [p.id, p.coins]));
      // A fresh deal comes in from the deck; otherwise the cards are just there.
      placeMarket(s, now, s.last?.kind === 'deal' ? new Map(s.market.map((c, k) => [c.id, { from: DECK, delay: 300 + k * 160 }])) : undefined);
      winAt = s.phase === 'over' ? now : -1e9;
      roundAt = s.phase !== 'play' ? now : -1e9;
    } else if (seen !== s) {
      onChange(seen, s, now);
      if (s.phase !== 'play' && seen.phase === 'play') roundAt = now;
      if (s.phase === 'over' && seen.phase !== 'over') winAt = now + 2600;
    }
    seen = s;
    lastRound = s.round;

    background(ctx, W, H);
    header(ctx, s, now);
    deck(ctx, s);
    market(ctx, s, now);
    tray(ctx, s);
    s.players.forEach((p, i) => seat(ctx, s, p, SEATS[i], now, dt));
    drawFlights(ctx, now);
    fx.draw(ctx, dt);
    drawBanner(ctx, now);
    // The turn wave in the merchant's colour, across the market, when the turn passes to a person.
    const tp = s.phase === 'play' ? s.players.find((p) => p.id === s.turn) : null;
    if (tp && wave?.turn !== s.turn) wave = { turn: s.turn, at: tp.bot ? null : now, p: seated(tp) };
    if (!tp) wave = null;
    if (wave && wave.at != null && !waveBand(ctx, W, 220, 260, now / 1000, wave.at / 1000, wave.p, { dur: 1.3 })) wave.at = null;
    if (s.phase !== 'play' && s.summary) ledger(ctx, s, now);
    if (s.phase === 'over') champion(ctx, s, now);
  },
};

// ---- The stall ------------------------------------------------------------------------------

function background(ctx, W, H) {
  if (!bgCache) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    // Dusk sky fading into the market's stone wall.
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#3a1730');
    grd.addColorStop(0.5, '#4a2028');
    grd.addColorStop(1, '#2a1216');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    // Irregular flagstones, with a few petals and spice specks.
    const R = rng(11);
    g.strokeStyle = 'rgba(0,0,0,.22)';
    g.lineWidth = 3;
    for (let row = 0, y = 60; y < H; row++, y += 46 + R() * 10) {
      for (let x = (row % 2) * -40; x < W; x += 70 + R() * 50) {
        g.fillStyle = `rgba(255,220,190,${0.02 + R() * 0.04})`;
        roundRect(g, x + 3, y + 3, 60 + R() * 40, 38, 8);
        g.fill();
        g.stroke();
      }
    }
    for (let i = 0; i < 160; i++) {
      g.fillStyle = R() < 0.5 ? 'rgba(200,120,40,.25)' : 'rgba(150,40,40,.22)';
      g.beginPath();
      g.ellipse(R() * W, 140 + R() * (H - 140), 2 + R() * 3, 1 + R() * 2, R() * 3, 0, Math.PI * 2);
      g.fill();
    }
    // The rug under the market, and the brass tray for the coins.
    rug(g, RUG.x, RUG.y, RUG.w, RUG.h);
    const ty = 560;
    const tg = g.createLinearGradient(0, ty, 0, ty + 150);
    tg.addColorStop(0, '#c8963e');
    tg.addColorStop(1, '#7a5420');
    g.fillStyle = 'rgba(0,0,0,.35)';
    roundRect(g, RUG.x + 6, ty + 10, RUG.w, 150, 75);
    g.fill();
    g.fillStyle = tg;
    roundRect(g, RUG.x, ty, RUG.w, 150, 75);
    g.fill();
    g.strokeStyle = K_INK;
    g.lineWidth = 4;
    g.stroke();
    g.strokeStyle = 'rgba(255,240,200,.35)';
    g.lineWidth = 2;
    roundRect(g, RUG.x + 12, ty + 10, RUG.w - 24, 130, 65);
    g.stroke();
    // The garland along the very top: a rope with marigold-like flowers.
    g.strokeStyle = '#6b3a12';
    g.lineWidth = 4;
    g.beginPath();
    for (let x = 0; x <= W; x += 10) g.lineTo(x, 14 + Math.abs(Math.sin((x / W) * Math.PI * 4)) * 22);
    g.stroke();
    for (let x = 8; x <= W; x += 22) {
      const y = 14 + Math.abs(Math.sin((x / W) * Math.PI * 4)) * 22;
      g.fillStyle = (x / 22) % 2 < 1 ? '#d98a1c' : '#e6b23a';
      g.beginPath();
      g.arc(x, y, 8, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(120,50,0,.5)';
      g.beginPath();
      g.arc(x, y, 3, 0, Math.PI * 2);
      g.fill();
    }
    bgCache = c;
  }
  ctx.drawImage(bgCache, 0, 0);
}

// A hanging lantern: brighter (with a warm pool of light) for the merchant whose turn it is.
function lantern(ctx, x, y, lit, now) {
  const sway = Math.sin(now / 900 + x) * 0.06;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(sway);
  if (lit) {
    const g = ctx.createRadialGradient(0, 30, 4, 0, 30, 120);
    g.addColorStop(0, 'rgba(255,214,120,.45)');
    g.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-120, -90, 240, 240);
  }
  ctx.strokeStyle = K_INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(0, 0);
  ctx.stroke();
  ctx.fillStyle = lit ? '#ffd27a' : '#a8743a';
  ctx.beginPath();
  ctx.ellipse(0, 22, 13, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#6b3a12';
  ctx.fillRect(-9, -2, 18, 6);
  ctx.fillRect(-7, 40, 14, 5);
  ctx.restore();
}

function rug(g, x, y, w, h) {
  g.fillStyle = '#2b0f1c';
  roundRect(g, x, y, w, h, 10);
  g.fill();
  g.strokeStyle = GOLD;
  g.lineWidth = 5;
  roundRect(g, x + 12, y + 12, w - 24, h - 24, 6);
  g.stroke();
  g.strokeStyle = '#1d5c63';
  g.lineWidth = 3;
  roundRect(g, x + 22, y + 22, w - 44, h - 44, 4);
  g.stroke();
  g.fillStyle = 'rgba(242,193,78,.5)';
  for (let i = 0; i < Math.floor((w - 40) / 26); i++) {
    for (const yy of [y + 6, y + h - 6]) {
      const xx = x + 26 + i * 26;
      g.beginPath();
      g.moveTo(xx, yy - 5);
      g.lineTo(xx + 5, yy);
      g.lineTo(xx, yy + 5);
      g.lineTo(xx - 5, yy);
      g.fill();
    }
  }
  // Fringe on the short sides.
  g.strokeStyle = 'rgba(233,220,192,.6)';
  g.lineWidth = 2;
  for (let j = 0; j < h; j += 7) {
    for (const [x1, x2] of [[x, x - 14], [x + w, x + w + 14]]) {
      g.beginPath();
      g.moveTo(x1, y + j);
      g.lineTo(x2, y + j + 2);
      g.stroke();
    }
  }
}

// Top: the title and round on the left, whose turn (and the clock) in the middle, how close the
// round is to ending on the right, and the last move along the bottom.
function header(ctx, s, now) {
  const p = s.players.find((q) => q.id === s.turn);
  panel(ctx, 46, 52, 260, 92);
  label(ctx, 'Bazaar', 176, 86, { size: 40, font: 'display', color: K_CREAM });
  label(ctx, `Round ${s.round} \u00b7 ${s.trophiesToWin} trophies win`, 176, 124, { size: 19, color: K_CREAM, maxW: 236 });
  if (p && s.phase === 'play') {
    const P = seated(p);
    // The clock shows only in the last 15 s, so the room isn't staring at it.
    turnPill(ctx, 800, 92, P, `${P.name}\u2019s turn`, { left: s.left <= 15 ? s.left : null, limit: 15, t: now / 1000 });
  } else {
    panel(ctx, 560, 60, 480, 64);
    label(ctx, s.phase === 'over' ? 'The bazaar is closed' : `End of round ${s.summary?.round ?? s.round}`, 800, 94, { size: 32, font: 'display', color: K_CREAM });
  }
  // Empty stacks: three rings that fill as goods sell out.
  const empty = Object.values(s.tokens).filter((t) => !t.length).length;
  panel(ctx, 1294, 52, 260, 92);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(1330 + i * 40, 86, 14, 0, Math.PI * 2);
    ctx.fillStyle = i < empty ? K_CREAM : 'rgba(255,246,234,.08)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,246,234,.6)';
    ctx.stroke();
  }
  label(ctx, `${empty}/3`, 1488, 88, { size: 34, font: 'display', color: K_CREAM });
  label(ctx, 'empty stacks end it', 1424, 124, { size: 19, color: empty >= 2 ? K_CREAM : 'rgba(255,246,234,.75)', weight: empty >= 2 ? 700 : 400 });
  // The last move, on a dark pill under the tray.
  const line = s.phase === 'play' ? (s.log.at(-1) ?? '').replace(/ \(bot\)/g, '') : '';
  if (line) {
    const w = Math.min(880, textW(ctx, line, 24) + 48);
    panel(ctx, 800 - w / 2, 748, w, 48, { r: 24 });
    label(ctx, line, 800, 773, { size: 24, color: K_CREAM, maxW: w - 30 });
  }
  const carts = s.market.filter((c) => c.type === 'cart').length;
  if (carts >= 3 && s.phase === 'play') {
    // A convoy waiting in the market: a little nudge so nobody misses it.
    const bob = Math.sin(now / 300) * 3;
    label(ctx, `${carts} carts waiting`, 850, 484 + bob, { size: 20, font: 'display', color: '#f6d79a', stroke: K_INK, lw: 5 });
  }
}

function deck(ctx, s) {
  const layers = Math.min(6, Math.ceil(s.deck / 8));
  if (s.deck > 0) for (let i = layers; i >= 0; i--) drawBack(ctx, DECK.x + i * 2.5, DECK.y - i * 2.5, CW, CH, { shadow: i === layers });
  else {
    ctx.save();
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = 'rgba(233,220,192,.35)';
    ctx.lineWidth = 3;
    roundRect(ctx, DECK.x - CW / 2, DECK.y - CH / 2, CW, CH, 16);
    ctx.stroke();
    ctx.restore();
  }
  // How many are left, on a tag pinned to the deck.
  const low = s.deck <= 5;
  ctx.save();
  ctx.fillStyle = low ? '#8e1720' : 'rgba(26,10,8,.85)';
  roundRect(ctx, DECK.x - 54, DECK.y + CH / 2 - 30, 108, 34, 17);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  outlined(ctx, `${s.deck} left`, DECK.x, DECK.y + CH / 2 - 12, { size: 20, color: low ? '#ffd2c2' : '#e9dcc0', stroke: 'rgba(0,0,0,.5)', weight: 800 });
}

function market(ctx, s, now) {
  // Draw the cards that have arrived, then the ones still flying, so those sit on top.
  const entries = s.market.map((c) => ({ c, m: movers.get(c.id) }));
  entries.sort((a, b) => (a.m ? moverPos(a.m, now).t : 1) - (b.m ? moverPos(b.m, now).t : 1)).reverse();
  for (const { c, m } of entries) {
    if (m && now < m.at) {
      continue; // not dealt yet
    }
    const pos = m ? moverPos(m, now) : slotPos(s.market.indexOf(c));
    const flying = pos.t < 1;
    const k = flying && m.from === DECK ? 0.75 + 0.25 * ease(pos.t) : 1;
    if (flying && m.from === DECK && pos.t < 0.5) drawBack(ctx, pos.x, pos.y, CW * k, CH * k, { rot: (1 - pos.t) * 0.3 });
    else drawFace(ctx, c.type, pos.x, pos.y, CW * k, CH * k, { coin: c.type === 'cart' ? null : s.tokens[c.type]?.[0] ?? null, rot: flying ? (1 - pos.t) * 0.2 : 0 });
  }
}

// The coin stacks on the brass tray, one per good: the top coin (what the next sale pays) in
// front, the rest peeking out behind it, and the good's name under it. Empty stacks show a dashed
// ring; the round ends when three are empty. Then the bonus pouches, with how many are left.
function tray(ctx, s) {
  GOOD_ORDER.forEach((type, i) => {
    const x = STACK_X(i);
    const coins = s.tokens[type] ?? [];
    const col = GOOD_COLORS[type];
    if (!coins.length) {
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = 'rgba(29,16,32,.6)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, STACK_Y, COIN_R, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    for (let k = Math.min(coins.length, 8) - 1; k >= 0; k--) drawCoin(ctx, x, STACK_Y - k * COIN_STEP, k === 0 ? COIN_R : COIN_R * 0.92, k === 0 ? coins[0] : null, col);
    const name = coins.length ? GOOD_LABELS[type] : 'sold out';
    const w = textW(ctx, name, 18) + 18;
    slab(ctx, x - w / 2, STACK_Y + 30, w, 26, 13, col, { lip: 0, cast: false, stroke: K_INK, lw: 2 });
    label(ctx, name, x, STACK_Y + 44, { size: 18, color: K_CREAM, maxW: 100 });
  });
  for (const size of [3, 4, 5]) {
    const { x, y } = POUCH[size];
    const n = s.bonusLeft?.[size] ?? 0;
    ctx.save();
    if (!n) ctx.globalAlpha = 0.4;
    for (let k = Math.min(3, Math.max(1, n)) - 1; k >= 0; k--) drawBonus(ctx, x, y - k * 5, 26, size);
    ctx.restore();
    label(ctx, `sell ${size}${size === 5 ? '+' : ''}`, x, y + 38, { size: 15, color: K_INK, weight: 800, maxW: 68 });
    label(ctx, `${n} left`, x, y + 56, { size: 15, color: K_INK, maxW: 68 });
  }
}

// A merchant's stall down one side: awning in their colour with a lantern each side, the pawn and
// name, their coins (counting up as they land), hand size, carts, bonus coins and trophies.
function seat(ctx, s, p, b, now, dt) {
  const isTurn = s.turn === p.id && s.phase === 'play';
  const won = s.winner === p.id;
  const shown = shownCoins.get(p.id) ?? p.coins;
  const next = shown + (p.coins - shown) * Math.min(1, dt * 4);
  shownCoins.set(p.id, Math.abs(p.coins - next) < 0.5 ? p.coins : next);
  const P = seated(p);
  const cx = b.x + b.w / 2;
  ctx.save();
  ctx.globalAlpha = p.connected ? 1 : 0.55;
  // The stall: a dark wooden booth, tinted with the merchant's colour when it's their turn.
  slab(ctx, b.x, b.y + 40, b.w, b.h - 40, 22, 'rgba(30,14,16,.9)', { lip: 6, stroke: isTurn || won ? P.color : 'rgba(255,246,234,.18)', lw: isTurn || won ? 5 : 2 });
  if (isTurn || won) {
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = P.color;
    roundRect(ctx, b.x + 4, b.y + 44, b.w - 8, b.h - 48, 20);
    ctx.fill();
    ctx.restore();
  }
  awning(ctx, b.x - 6, b.y, b.w + 12, P);
  lantern(ctx, b.x + 30, b.y + 66, isTurn || won, now);
  lantern(ctx, b.x + b.w - 30, b.y + 66, isTurn || won, now);
  // Pawn and name.
  drawPawn(ctx, cx, b.y + 178, 96, P, { t: now / 1000 + b.x, pose: won || isTurn ? 'cheer' : 'idle', plate: true, shadow: false });
  const nw = Math.min(b.w - 30, textW(ctx, P.name, 28, 'display') + 30);
  drawMark(ctx, P.mark, cx - nw / 2 + 4, b.y + 212, 8, P.color, K_INK);
  label(ctx, P.name, cx + 10, b.y + 212, { size: 28, font: 'display', color: K_CREAM, maxW: b.w - 60 });

  // Coins, counting up as they land.
  const coin = seatCoin(s, p.id);
  panel(ctx, b.x + 16, b.y + 250, b.w - 32, 100, { fill: 'rgba(0,0,0,.3)', r: 16 });
  drawCoin(ctx, coin.x - 10, coin.y, 34, null);
  drawCoin(ctx, coin.x + 2, coin.y - 6, 34, null);
  label(ctx, String(Math.round(shownCoins.get(p.id))), b.x + 176, coin.y - 10, { size: 40, font: 'display', color: K_CREAM });
  label(ctx, 'coins', b.x + 176, coin.y + 26, { size: 18, color: 'rgba(255,246,234,.8)' });

  // Hand: a fan of card backs and n/7.
  const hand = seatCard(s, p.id);
  const n = Math.min(p.hand, 7);
  for (let i = 0; i < n; i++) {
    ctx.save();
    ctx.translate(hand.x - 50, hand.y + 30);
    ctx.rotate((i - (n - 1) / 2) * 0.14);
    drawBack(ctx, 0, -34, 42, 60, { shadow: i === 0 });
    ctx.restore();
  }
  label(ctx, `${p.hand}/7`, hand.x + 58, hand.y - 8, { size: 34, font: 'display', color: K_CREAM });
  label(ctx, 'in hand', hand.x + 58, hand.y + 22, { size: 18, color: p.hand >= 7 ? K_CREAM : 'rgba(255,246,234,.8)', weight: p.hand >= 7 ? 800 : 700 });

  // Carts: a little convoy, and how many.
  const shownCarts = Math.min(p.carts, 3);
  for (let i = 0; i < shownCarts; i++) drawCart(ctx, cx - (shownCarts - 1) * 36 + i * 72, b.y + 516, 70);
  if (!p.carts) label(ctx, '\u2014', cx, b.y + 520, { size: 24, color: 'rgba(255,246,234,.5)' });
  label(ctx, p.carts === 1 ? '1 cart' : `${p.carts} carts`, cx, b.y + 562, { size: 22, color: K_CREAM });

  // Bonus coins (face down until the round ends).
  if (p.bonus.length) p.bonus.slice(0, 7).forEach((size, i) => drawBonus(ctx, cx - (Math.min(7, p.bonus.length) - 1) * 14 + i * 28, b.y + 600, 13, size));

  // Trophies.
  const tn = s.trophiesToWin ?? 2;
  for (let i = 0; i < tn; i++) drawTrophy(ctx, cx - (tn - 1) * 30 + i * 60, b.y + 648, 22, i < p.trophies);
  ctx.restore();
}

function awning(ctx, x, y, w, P) {
  const h = 30;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? K_CREAM : P.color;
    ctx.fillRect(x + (i * w) / 8, y, w / 8 + 1, h);
  }
  ctx.restore();
  // Scalloped edge.
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    ctx.arc(x + (i + 0.5) * (w / 8), y + h, w / 16, 0, Math.PI);
    ctx.fillStyle = i % 2 ? K_CREAM : P.color;
    ctx.fill();
  }
  ctx.strokeStyle = K_INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
}

// ---- Shows ------------------------------------------------------------------------------------

function drawFlights(ctx, now) {
  const done = [];
  for (const f of flights) {
    const t = (now - f.at) / f.dur;
    if (t < 0) continue;
    if (t >= 1) {
      done.push(f);
      continue;
    }
    const e = ease(t);
    const x = f.from.x + (f.to.x - f.from.x) * e;
    const y = f.from.y + (f.to.y - f.from.y) * e - Math.sin(t * Math.PI) * (f.kind === 'card' ? 110 : 160);
    ctx.save();
    if (f.fade) ctx.globalAlpha = 1 - seg01(t, 0.6, 1);
    if (f.kind === 'card') {
      const k = f.shrink ? 1 - 0.65 * e : f.fade ? 0.55 : 1;
      drawFace(ctx, f.type, x, y, CW * k, CH * k, { rot: (1 - e) * 0.4 });
    } else if (f.kind === 'coin') {
      drawCoin(ctx, x, y, COIN_R * (1 + 0.3 * Math.sin(t * Math.PI)), f.value, GOOD_COLORS[f.type]);
    } else if (f.kind === 'bonus') {
      drawBonus(ctx, x, y, 30 * (1 + 0.4 * Math.sin(t * Math.PI)), f.size);
    }
    ctx.restore();
  }
  for (const f of done) f.onLand?.();
  flights = flights.filter((f) => !done.includes(f));
}

const seg01 = (t, a, b) => clamp01((t - a) / (b - a));

function drawBanner(ctx, now) {
  if (!banner) return;
  const t = (now - banner.at) / banner.dur;
  if (t >= 1) return void (banner = null);
  const pop = easeBack(clamp01((now - banner.at) / 260));
  ctx.save();
  ctx.globalAlpha = t > 0.85 ? (1 - t) / 0.15 : 1;
  ctx.translate(800, 440);
  ctx.scale(pop, pop);
  ctx.font = `900 50px ${SERIF}`;
  const w = Math.max(320, ctx.measureText(banner.text).width + 90);
  ribbon(ctx, 0, 0, w, 78, banner.color);
  outlined(ctx, banner.text, 0, 2, { size: 50, color: CREAM, stroke: INK, font: SERIF, line: 8 });
  if (banner.sub) {
    // On a dark pill, so it reads over the cards.
    ctx.font = '800 26px system-ui, -apple-system, sans-serif';
    const sw = ctx.measureText(banner.sub).width + 40;
    ctx.fillStyle = 'rgba(26,10,8,.85)';
    roundRect(ctx, -sw / 2, 50, sw, 42, 21);
    ctx.fill();
    outlined(ctx, banner.sub, 0, 72, { size: 26, color: '#ffffff', stroke: INK, weight: 800, line: 5 });
  }
  ctx.restore();
}

// End of a round: a parchment ledger of who earned what, the hidden bonus coins turned over.
function ledger(ctx, s, now) {
  const sum = s.summary;
  const t = (now - roundAt) / 1000;
  const k = easeBack(clamp01(t / 0.45));
  // Between rounds the ledger stays up; after the last round it makes way for the champion.
  const gone = s.phase === 'over' ? clamp01((now - winAt) / 400) : 0;
  if (gone >= 1) return;
  ctx.save();
  ctx.globalAlpha = 1 - gone;
  ctx.fillStyle = `rgba(10,4,4,${0.6 * clamp01(t * 3)})`;
  ctx.fillRect(0, 0, 1600, 900);
  ctx.translate(800, 450);
  ctx.scale(k, k);
  const w = 980;
  const h = 560;
  ctx.fillStyle = 'rgba(0,0,0,.4)';
  roundRect(ctx, -w / 2 + 10, -h / 2 + 16, w, h, 26);
  ctx.fill();
  const pg = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  pg.addColorStop(0, '#f7ead0');
  pg.addColorStop(1, '#e2cc9f');
  ctx.fillStyle = pg;
  roundRect(ctx, -w / 2, -h / 2, w, h, 26);
  ctx.fill();
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(138,90,43,.4)';
  ctx.lineWidth = 2;
  roundRect(ctx, -w / 2 + 16, -h / 2 + 16, w - 32, h - 32, 18);
  ctx.stroke();

  const win = sum.rows.find((r) => r.id === sum.winner);
  const title = win ? `${win.name} wins round ${sum.round}!` : `Round ${sum.round}: a dead heat`;
  outlined(ctx, title, 0, -h / 2 + 62, { size: 48, color: win ? lighten(win.color, 0.1) : GOLD, stroke: INK, font: SERIF, line: 8 });
  const why = sum.why === 'deck' ? 'The deck ran dry.' : 'Three goods sold out.';
  outlined(ctx, why, 0, -h / 2 + 108, { size: 22, color: '#6b4a2b', stroke: 'rgba(0,0,0,0)', weight: 700, line: 0 });

  const cols = [-150, 250];
  const rowsY = [-60, 10, 80, 160];
  const labels = ['Goods coins', 'Bonus coins', 'Cart bonus', 'Total'];
  labels.forEach((l, i) => outlined(ctx, l, -w / 2 + 60, rowsY[i], { size: i === 3 ? 30 : 26, color: '#4a2c1a', stroke: 'rgba(0,0,0,0)', align: 'left', weight: i === 3 ? 900 : 800, line: 0 }));
  ctx.strokeStyle = 'rgba(74,44,26,.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 50, 120);
  ctx.lineTo(w / 2 - 50, 120);
  ctx.stroke();
  sum.rows.forEach((r, i) => {
    const x = cols[i];
    const reveal = (k2) => clamp01((t - 0.6 - k2 * 0.5) * 3);
    ctx.beginPath();
    ctx.arc(x - 70, -h / 2 + 168, 16, 0, Math.PI * 2);
    ctx.fillStyle = r.color;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.stroke();
    outlined(ctx, r.name, x - 46, -h / 2 + 168, { size: 30, color: '#2a1a10', stroke: 'rgba(0,0,0,0)', align: 'left', weight: 900, line: 0 });
    ctx.globalAlpha = (1 - gone) * reveal(0);
    drawCoin(ctx, x - 40, rowsY[0], 22, null);
    outlined(ctx, String(r.goods), x + 10, rowsY[0], { size: 32, color: '#2a1a10', stroke: 'rgba(0,0,0,0)', align: 'left', weight: 900, line: 0 });
    ctx.globalAlpha = (1 - gone) * reveal(1);
    if (r.bonusCoins.length) r.bonusCoins.slice(0, 6).forEach((v, j) => drawBonus(ctx, x - 60 + j * 40, rowsY[1], 18, 3, v));
    else outlined(ctx, '—', x - 40, rowsY[1], { size: 30, color: '#6b4a2b', stroke: 'rgba(0,0,0,0)', line: 0 });
    outlined(ctx, `= ${r.bonus}`, x + 190, rowsY[1], { size: 28, color: '#2a1a10', stroke: 'rgba(0,0,0,0)', align: 'right', weight: 900, line: 0 });
    ctx.globalAlpha = (1 - gone) * reveal(2);
    drawCart(ctx, x - 40, rowsY[2] + 2, 46);
    outlined(ctx, `${r.carts} → ${r.cart ? `+${r.cart}` : '0'}`, x + 10, rowsY[2], { size: 28, color: r.cart ? '#8e1720' : '#6b4a2b', stroke: 'rgba(0,0,0,0)', align: 'left', weight: 900, line: 0 });
    ctx.globalAlpha = (1 - gone) * reveal(3);
    outlined(ctx, String(r.total), x + 10, rowsY[3], { size: 48, color: r.id === sum.winner ? '#8e1720' : '#2a1a10', stroke: 'rgba(0,0,0,0)', align: 'left', font: SERIF, weight: 900, line: 0 });
    if (r.id === sum.winner) drawTrophy(ctx, x - 40, rowsY[3], 26 * easeBack(clamp01((t - 2.6) * 2.5)));
    ctx.globalAlpha = 1 - gone;
  });
  if (s.phase === 'roundEnd') {
    const ready = s.players.filter((p) => p.ready).length;
    outlined(ctx, `Next round in ${Math.max(0, s.phaseLeft)}s${ready ? ` · ${ready}/2 ready` : ''} · tap Next round on your phone`, 0, h / 2 - 40, { size: 22, color: '#6b4a2b', stroke: 'rgba(0,0,0,0)', weight: 700, line: 0 });
  }
  ctx.restore();
  if (t > 2.6 && t < 2.7 && win) fx.burst(800 + (sum.rows.indexOf(win) ? 250 : -150) - 40, 450 + 160, 30, { colors: ['#f0636b', GOLD, CREAM], speed: [150, 420], life: [0.4, 0.8] });
}

function champion(ctx, s, now) {
  if (now < winAt) return;
  const p = s.players.find((q) => q.id === s.winner);
  if (!p) return;
  const t = (now - winAt) / 1000;
  const k = easeBack(clamp01(t / 0.4));
  if (Math.random() < 0.35) fx.burst(rnd(100, 1500), -20, 6, { colors: [GOLD, '#b8323a', '#1d5c63', CREAM, p.color], kind: 'confetti', speed: [40, 160], angle: Math.PI / 2, spread: 1, life: [2.5, 4], size: [5, 9], gravity: 120, drag: 0.97 });
  ctx.save();
  ctx.fillStyle = `rgba(10,4,4,${0.7 * clamp01(t * 2)})`;
  ctx.fillRect(0, 0, 1600, 900);
  ctx.translate(800, 420);
  ctx.scale(k, k);
  ctx.font = `900 72px ${SERIF}`;
  const str = `${p.name} wins the bazaar!`;
  const w = Math.max(560, ctx.measureText(str).width + 140);
  ribbon(ctx, 0, 0, w, 116, '#8e1720');
  outlined(ctx, str, 0, 4, { size: 72, color: CREAM, stroke: INK, font: SERIF, line: 10 });
  for (let i = 0; i < p.trophies; i++) drawTrophy(ctx, (i - (p.trophies - 1) / 2) * 90, 130, 36);
  ctx.restore();
}
