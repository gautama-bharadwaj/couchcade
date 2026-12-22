// Bazaar TV: the market. Five cards on a rug in the middle with the deck beside them, the coin
// stacks of each good on a brass tray below (top coin first, so everyone sees what a sale pays),
// the bonus-coin pouches, and the two merchants along the bottom: their hand size, carts, coins,
// bonus coins and trophies. Hands stay on the phones. Rules are in server/games/bazaar.js; the cards
// and coins are drawn by public/art/bazaar.js.
//
// Moves get a little show: taken cards fly to the merchant, new cards deal in from the deck, swaps
// fly both ways, sold cards fly off and their coins (and any bonus coin) fly to the seller, and
// each round ends with a ledger of who earned what.

import { GOOD_COLORS, GOOD_LABELS, GOLD, drawBack, drawBonus, drawCart, drawCoin, drawFace, drawGood, drawTrophy } from '../../art/bazaar.js';
import { CREAM, INK, SERIF, clamp01, darken, ease, easeBack, lighten, outlined, particles, ribbon, rng, roundRect } from '../../art/cards.js';
import { INK as K_INK, CREAM as K_CREAM } from '../../kit/palette.js';
import { slab, label } from '../../kit/fx.js';
import { turnPill, waveBand, seated, panel } from './look.js';
import { drawPawn, drawMark } from '../../kit/pawn.js';

let wave = null; // the turn wave in progress

const CW = 156;
const CH = 222;
const DECK = { x: 330, y: 320 };
const slotPos = (i) => ({ x: 600 + i * 184, y: 320 });
const STACK_X = (i) => 250 + i * 140;
const STACK_Y = 532;
const COIN_R = 26;
const COIN_STEP = 15;
const POUCH = { 3: { x: 1110, y: 590 }, 4: { x: 1250, y: 590 }, 5: { x: 1390, y: 590 } };
const SEATS = [{ x: 80, y: 712, w: 610, h: 140 }, { x: 910, y: 712, w: 610, h: 140 }];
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
  return { x: b.x + 175, y: b.y + 90 };
};
const seatCoin = (s, id) => {
  const b = seatOf(s, id);
  return { x: b.x + 395, y: b.y + 96 };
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

const nameIn = (s, id) => s.players.find((p) => p.id === id)?.name ?? '?';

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
    tray(ctx, s, now);
    s.players.forEach((p, i) => seat(ctx, s, p, SEATS[i], now, dt));
    drawFlights(ctx, now);
    fx.draw(ctx, dt);
    drawBanner(ctx, now);
    // The turn wave in the merchant's colour, across the market, when the turn passes to a person.
    const tp = s.phase === 'play' ? s.players.find((p) => p.id === s.turn) : null;
    if (tp && wave?.turn !== s.turn) wave = { turn: s.turn, at: tp.bot ? null : now, p: seated(tp) };
    if (!tp) wave = null;
    if (wave && wave.at != null && !waveBand(ctx, W, 200, 300, now / 1000, wave.at / 1000, wave.p, { dur: 1.3 })) wave.at = null;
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
    const grd = g.createRadialGradient(W * 0.5, H * 0.42, 100, W * 0.5, H * 0.45, W * 0.78);
    grd.addColorStop(0, '#7c3226');
    grd.addColorStop(0.6, '#55201b');
    grd.addColorStop(1, '#260c0b');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    const R = rng(11);
    for (let i = 0; i < 3500; i++) {
      g.fillStyle = R() < 0.5 ? `rgba(0,0,0,${0.04 + R() * 0.05})` : `rgba(255,220,180,${0.02 + R() * 0.03})`;
      g.fillRect(R() * W, R() * H, 1 + R() * 2, 1 + R() * 2);
    }
    // The rug under the market: a dark field with a gold border and little diamonds.
    rug(g, 200, 180, 1260, 290);
    // The brass tray for the coins.
    const ty = 478;
    const tg = g.createLinearGradient(0, ty, 0, ty + 222);
    tg.addColorStop(0, '#5a3a1c');
    tg.addColorStop(1, '#2e1c0c');
    g.fillStyle = tg;
    roundRect(g, 170, ty, 1290, 222, 26);
    g.fill();
    g.strokeStyle = '#b8863a';
    g.lineWidth = 4;
    g.stroke();
    g.strokeStyle = 'rgba(242,193,78,.25)';
    g.lineWidth = 2;
    roundRect(g, 182, ty + 12, 1266, 198, 20);
    g.stroke();
    // An awning along the very top.
    for (let i = 0; i < 17; i++) {
      const x = i * 100 - 20;
      g.fillStyle = i % 2 ? '#e9dcc0' : '#7a1f3d'; // wine, not a player colour
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 100, 0);
      g.lineTo(x + 100, 22);
      g.arc(x + 50, 22, 50, 0, Math.PI);
      g.closePath();
      g.fill();
    }
    g.fillStyle = 'rgba(0,0,0,.25)';
    g.fillRect(0, 22, W, 6);
    bgCache = c;
  }
  ctx.drawImage(bgCache, 0, 0);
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

// Top: whose turn (and the clock) on the left, the title and round on the right.
function header(ctx, s, now) {
  const p = s.players.find((q) => q.id === s.turn);
  if (p && s.phase === 'play') {
    const P = seated(p);
    const line = (s.log.at(-1) ?? '').replace(/ \(bot\)/g, '');
    // The clock shows only in the last 15 s, so the room isn't staring at it.
    turnPill(ctx, 440, 84, P, `${P.name}\u2019s turn`, { left: s.left <= 15 ? s.left : null, limit: 15, t: now / 1000, sub: line || null, w: 520 });
  } else {
    panel(ctx, 180, 50, 520, 70);
    label(ctx, s.phase === 'over' ? 'The bazaar is closed' : `End of round ${s.summary?.round ?? s.round}`, 440, 86, { size: 34, font: 'display', color: K_CREAM });
  }
  panel(ctx, 1150, 40, 370, 136);
  label(ctx, 'Bazaar', 1300, 82, { size: 50, font: 'display', color: K_CREAM });
  drawCart(ctx, 1460, 80, 62, { blink: Math.floor(now / 3000) % 4 === 0 && now % 3000 < 160 });
  const empty = Object.values(s.tokens).filter((t) => !t.length).length;
  label(ctx, `Round ${s.round} · first to ${s.trophiesToWin} trophies`, 1335, 126, { size: 20, color: K_CREAM, maxW: 340 });
  label(ctx, `Sold out: ${empty} of 3 ends the round`, 1335, 154, { size: 20, color: empty >= 2 ? K_CREAM : 'rgba(255,246,234,.72)', weight: empty >= 2 ? 700 : 400, maxW: 340 });
}

function fit(ctx, str, w) {
  if (ctx.measureText(str).width <= w) return str;
  let t = str;
  while (t.length > 4 && ctx.measureText(`${t}…`).width > w) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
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
  const carts = s.market.filter((c) => c.type === 'cart').length;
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
  if (carts >= 3 && s.phase === 'play') {
    // A convoy waiting in the market: a little nudge so nobody misses it.
    const bob = Math.sin(now / 300) * 3;
    outlined(ctx, `${carts} carts waiting`, 970, 162 + bob, { size: 20, color: '#f6d79a', stroke: 'rgba(0,0,0,.6)', weight: 800 });
  }
}

// The coin stacks, one per good: the top coin (what the next sale pays) at the top, the rest
// tucked under it. Empty stacks show a dashed ring; the round ends when three are empty.
function tray(ctx, s, now) {
  const empty = GOOD_ORDER.filter((g) => !s.tokens[g]?.length).length;
  GOOD_ORDER.forEach((type, i) => {
    const x = STACK_X(i);
    const coins = s.tokens[type] ?? [];
    drawGood(ctx, type, x - 52, STACK_Y - 8, 50);
    const col = GOOD_COLORS[type];
    if (!coins.length) {
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = 'rgba(233,220,192,.4)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, STACK_Y, COIN_R, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      outlined(ctx, 'sold out', x, STACK_Y + 46, { size: 16, color: K_CREAM, stroke: 'rgba(0,0,0,.5)', weight: 800 });
    }
    for (let k = coins.length - 1; k >= 0; k--) drawCoin(ctx, x, STACK_Y + k * COIN_STEP, k === 0 ? COIN_R : COIN_R * 0.86, coins[k], col);
    void now;
  });
  for (const size of [3, 4, 5]) {
    const { x, y } = POUCH[size];
    const n = s.bonusLeft?.[size] ?? 0;
    for (let k = Math.min(4, n) - 1; k >= 0; k--) drawBonus(ctx, x + k * 3, y - k * 5, 38, size);
    if (!n) drawBonus(ctx, x, y, 38, size);
    outlined(ctx, `sell ${size}${size === 5 ? '+' : ''}`, x, y + 62, { size: 18, color: n ? '#e2c9f5' : '#7a6688', stroke: 'rgba(0,0,0,.5)', weight: 800 });
  }
  outlined(ctx, 'BONUS COINS', POUCH[4].x, 516, { size: 18, color: '#e2c9f5', stroke: 'rgba(0,0,0,.5)', weight: 900 });
}

// A merchant: crest and name, hand size, carts, coins, bonus coins and trophies.
function seat(ctx, s, p, b, now, dt) {
  const isTurn = s.turn === p.id;
  const won = s.winner === p.id;
  const shown = shownCoins.get(p.id) ?? p.coins;
  const next = shown + (p.coins - shown) * Math.min(1, dt * 4);
  shownCoins.set(p.id, Math.abs(p.coins - next) < 0.5 ? p.coins : next);
  ctx.save();
  ctx.globalAlpha = p.connected ? 1 : 0.55;
  if (isTurn || won) {
    ctx.save();
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 30 + 10 * Math.sin(now / 300);
    ctx.fillStyle = p.color;
    roundRect(ctx, b.x, b.y, b.w, b.h, 22);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(26,10,8,.88)';
  roundRect(ctx, b.x, b.y, b.w, b.h, 22);
  ctx.fill();
  ctx.strokeStyle = isTurn || won ? p.color : 'rgba(233,220,192,.25)';
  ctx.lineWidth = isTurn || won ? 6 : 2;
  ctx.stroke();

  // The merchant: pawn on a stand under a striped awning in their colour, with mark and name.
  const P = seated(p);
  const cx = b.x + 62;
  awning(ctx, b.x + 6, b.y - 26, 112, P);
  drawPawn(ctx, cx, b.y + 98, 78, P, { t: now / 1000 + b.x, pose: won || isTurn ? 'cheer' : 'idle', plate: true, shadow: false });
  drawMark(ctx, P.mark, b.x + 22, b.y + 120, 8, P.color, K_INK);
  label(ctx, P.name, b.x + 34, b.y + 121, { size: 22, font: 'display', color: K_CREAM, align: 'left', maxW: 100 });

  // Hand: a fan of card backs.
  const hx = b.x + 175;
  const hy = b.y + 78;
  const n = Math.min(p.hand, 7);
  for (let i = 0; i < n; i++) {
    ctx.save();
    ctx.translate(hx, hy + 30);
    ctx.rotate((i - (n - 1) / 2) * 0.14);
    drawBack(ctx, 0, -34, 42, 60, { shadow: i === 0 });
    ctx.restore();
  }
  outlined(ctx, `${p.hand}/7`, hx, b.y + 124, { size: 20, color: p.hand >= 7 ? K_CREAM : '#e9dcc0', stroke: 'rgba(0,0,0,.6)', weight: 800 });

  // Carts.
  const kx = b.x + 280;
  drawCart(ctx, kx, b.y + 64, 74);
  outlined(ctx, `×${p.carts}`, kx, b.y + 124, { size: 22, color: '#f6d79a', stroke: 'rgba(0,0,0,.6)', weight: 900 });

  // Coins, counting up as they land.
  const coin = seatCoin(s, p.id);
  drawCoin(ctx, coin.x, coin.y - 20, 34, Math.round(shownCoins.get(p.id)));
  outlined(ctx, 'coins', coin.x, b.y + 124, { size: 18, color: '#e9c9a8', stroke: 'rgba(0,0,0,.6)', weight: 700 });

  // Bonus coins (face down until the round ends).
  const bx = b.x + 470;
  if (p.bonus.length) {
    p.bonus.slice(0, 6).forEach((size, i) => drawBonus(ctx, bx + (i % 3) * 30, b.y + 52 + Math.floor(i / 3) * 34, 16, size));
  } else outlined(ctx, '—', bx + 30, b.y + 60, { size: 22, color: '#8c7f86', stroke: 'rgba(0,0,0,0)', line: 0 });
  outlined(ctx, 'bonus', bx + 30, b.y + 124, { size: 18, color: '#e9c9a8', stroke: 'rgba(0,0,0,.6)', weight: 700 });

  // Trophies.
  for (let i = 0; i < (s.trophiesToWin ?? 2); i++) drawTrophy(ctx, b.x + b.w - 34, b.y + 40 + i * 52, 20, i < p.trophies);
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
  ctx.translate(900, 200);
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
  const gone = clamp01((now - winAt) / 400); // the ledger makes way for the champion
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
