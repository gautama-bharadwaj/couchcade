// Rajdhani TV: a station master's map of India on a teak desk (sea, coast, rivers, the Himalaya,
// landmarks, every city and route, everyone's coaches with their seat mark), the card stand on a tray
// in the Bay of Bengal, and on the right the station board: whose turn it is, then one seat chip per
// player with points, coaches, cards and trips. Hands and trips stay on the phones.
//
// The map is drawn at one TV pixel per map unit, as big as the screen allows beside the panel, so
// city names (19 px serif on a pill) and the line symbols on empty slots read from the couch.
// Rules are in server/games/rajdhani.js; the drawing of cards, routes and cities is in
// public/art/rajdhani.js.
//
// Moves get a little show: taken cards fly from the stand to the player's row and new ones deal in
// from the deck, a built route fills coach by coach with a puff at both cities and the paid cards
// fly off, drawn trips fly to the row as tickets, and the last round and the end get a ribbon.

import { drawBadge, drawMark } from '../../kit/pawn.js';
import { withSeat, canvasFont } from '../../kit/palette.js';
import { turnWave, label as kitLabel } from '../../kit/fx.js';
import { CREAM, INK, SERIF, clamp01, darken, ease, easeBack, lighten, outlined, particles, ribbon, roundRect } from '../../art/cards.js';
import {
  LANDMARKS, drawBackdrop, drawCar, drawLandmark, drawLineCard, drawRoute, drawStation,
  drawStationName, drawTicket,
} from '../../art/rajdhani.js';

const MAP = { x: 22, y: 18, w: 1136, h: 864 };
const OX = 38; // map units -> TV: x + OX, y + OY
const OY = 26;
const PANEL_X = 1180;
const PANEL_R = 1556;
const CARD_W = 62;
const CARD_H = 88;
// The card stand: a tray on the Bay of Bengal (empty sea for most of the game).
const TRAY = { x: 742, y: 726, w: 404, h: 146 };
const standPos = (i) => ({ x: TRAY.x + 42 + i * 66, y: TRAY.y + 88 });
const DECK_POS = { x: TRAY.x + 42 + 5 * 66 + 4, y: TRAY.y + 88 };
const ROWS_TOP = 186;
const rowH = (n) => Math.min(104, Math.floor(540 / n));
let waveAt = -1e9;
let waveFor = null;

const fx = particles();
let seen = null;
let lastNow = 0;
let bgCache = null;
let builtAt = new Map(); // route id -> when it was built (performance.now), for the coaches arriving
let flights = []; // { kind: 'card' | 'back' | 'ticket', card?, from, to, at, dur, fade? }
let standAnim = new Map(); // stand index -> { card, from, at, dur }
let banner = null; // { text, sub, color, at, dur }
let overAt = -1e9;
let shown = new Map(); // player id -> points as drawn (counts up)

const X = (x) => x + OX;
const Y = (y) => y + OY;
const nameIn = (s, id) => plainName(s.players.find((p) => p.id === id)?.name ?? '?');
const colorIn = (s, id) => s.players.find((p) => p.id === id)?.color ?? '#888';
const rowIndex = (s, id) => Math.max(0, s.players.findIndex((p) => p.id === id));
const rowCenter = (s, id) => ({ x: PANEL_X + 60, y: ROWS_TOP + rowIndex(s, id) * rowH(s.players.length) + rowH(s.players.length) / 2 });
const station = (s, id) => s.stations.find((t) => t.id === id);

function say(text, color, sub, dur = 2600) {
  banner = { text, sub, color, at: performance.now(), dur };
}

/** A route's middle on the TV, and its ends. */
function routeEnds(s, r) {
  const a = station(s, r.a);
  const b = station(s, r.b);
  return [X(a.x), Y(a.y), X(b.x), Y(b.y)];
}

function onChange(prev, s, now) {
  // The stand: any slot whose card changed deals in from the deck.
  s.stand.forEach((c, i) => {
    if (prev.stand[i] !== c) standAnim.set(i, { card: c, from: DECK_POS, at: now + 280 + i * 60, dur: 420 });
  });
  const move = s.last && s.last.seq !== prev.last?.seq ? s.last : null;
  if (!move) return;
  const by = move.by;
  if (move.kind === 'take') {
    const to = rowCenter(s, by);
    if (move.from === 'deck') flights.push({ kind: 'back', from: DECK_POS, to, at: now, dur: 560 });
    else flights.push({ kind: 'card', card: move.card, from: standPos(move.from), to, at: now, dur: 560 });
  }
  if (move.kind === 'build') {
    const r = s.routes.find((x) => x.id === move.route);
    builtAt.set(r.id, now);
    const [x1, y1, x2, y2] = routeEnds(s, r);
    const c = colorIn(s, by);
    const from = rowCenter(s, by);
    move.paid.forEach((card, k) => flights.push({ kind: 'card', card, from, to: { x: (x1 + x2) / 2, y: (y1 + y2) / 2 }, at: now + k * 70, dur: 520, fade: true }));
    const land = 300 + r.len * 230;
    setTimeout(() => {
      for (const [x, y] of [[x1, y1], [x2, y2]]) fx.burst(x, y, 16, { colors: [c, lighten(c, 0.4), CREAM], kind: 'confetti', speed: [80, 260], life: [0.5, 1], size: [3, 6], gravity: 200 });
    }, land);
    const big = r.len >= 4;
    say(`+${move.points}`, darken(c, 0.05), `${nameIn(s, by)} builds ${station(s, r.a).name} – ${station(s, r.b).name}${big ? '!' : ''}`, big ? 3200 : 2400);
    if (move.trips) setTimeout(() => say('Trip done!', '#8a5a00', `${nameIn(s, by)} joins a trip's cities`, 2400), 1500);
  }
  if (move.kind === 'tripsDraw') {
    for (let k = 0; k < move.n; k++) flights.push({ kind: 'ticket', from: { x: DECK_POS.x, y: DECK_POS.y }, to: rowCenter(s, by), at: now + k * 120, dur: 640 });
  }
  if (move.lastRound) setTimeout(() => say('Last round!', INK, `${nameIn(s, by)} has ${coaches(s.players.find((p) => p.id === by)?.cars ?? 0)} left. One more turn each.`, 3600), 900);
  if (move.kind === 'over') overAt = now + 1200;
}

export default {
  onSnapshot(prev, s, audio) {
    const { sfx, say: speak, pick } = audio;
    if (!prev) {
      sfx.chime();
      speak(pick(['Welcome to Rajdhani! India needs its railways, and you are laying the track. Pick your trips.', 'Rajdhani! From Srinagar to Kanyakumari, the country is waiting for its trains. Choose your trips.']), { delay: 0.8 });
      return;
    }
    const move = s.last && s.last.seq !== prev.last?.seq ? s.last : null;
    if (!move) return;
    const who = nameIn(s, move.by);
    if (move.kind === 'start') speak(`Everyone has their trips. ${who} goes first.`);
    if (move.kind === 'take') sfx.swish();
    if (move.kind === 'take' && move.card === 'tatkal' && !move.second && move.from !== 'deck') speak(pick([`${who} grabs a Tatkal ticket.`, `${who} books Tatkal. Lucky!`]));
    if (move.kind === 'tripsDraw') {
      sfx.shuffle(3);
      speak(pick([`${who} takes on new trips.`, `${who} looks for more trips.`]));
    }
    if (move.kind === 'build') {
      const r = s.routes.find((x) => x.id === move.route);
      const a = station(s, r.a).name;
      const b = station(s, r.b).name;
      for (let i = 0; i < r.len; i++) setTimeout(() => sfx.tick(), 300 + i * 230);
      setTimeout(() => (r.len >= 4 ? sfx.jingle() : sfx.ding()), 300 + r.len * 230);
      const has = (id) => r.a === id || r.b === id;
      if (has('kanyakumari')) speak(`${who} builds ${a} to ${b}, all the way down to the tip of India.`);
      else if (has('srinagar')) speak(`${who} builds ${a} to ${b}, up into the mountains.`);
      else if (has('darjeeling')) speak(pick([`${who} builds ${a} to ${b}. Toy train country.`, `${a} to ${b}, for ${who}. Tea, anyone?`]));
      else if (has('mumbai') && has('pune')) speak(`${who} builds Mumbai to Pune, over the ghats.`);
      else if (r.len >= 5) speak(`${r.len} coaches! ${who} runs a line from ${a} to ${b}.`);
      else speak(pick([`${who} builds ${a} to ${b}.`, `${a} to ${b}, for ${who}.`]));
      if (move.trips) setTimeout(() => sfx.chime(), 1500);
    }
    if (move.lastRound) {
      setTimeout(() => sfx.alarm(), 900);
      speak(`${who} is down to ${coaches(s.players.find((p) => p.id === move.by)?.cars ?? 0)}. Last round, everyone!`, { delay: 1.5 });
    }
    if (move.kind === 'over') {
      sfx.fanfare();
      const f = s.final;
      const top = f.rows[0];
      speak(f.winner ? `All aboard! ${nameIn(s, f.winner)} wins with ${top.total} points.` : `All aboard, and it's a tie at ${top.total} points!`, { interrupt: true, delay: 0.5 });
    }
  },

  draw(ctx, { cur: s, arena, now }) {
    const W = arena.w;
    const H = arena.h;
    const dt = Math.min(0.05, (now - (lastNow || now)) / 1000);
    lastNow = now;

    if (!seen || (seen.last?.seq ?? 0) > (s.last?.seq ?? 0)) {
      // A new game (or a fresh TV): everything is just there.
      builtAt = new Map();
      flights = [];
      standAnim = new Map();
      banner = null;
      fx.clear();
      shown = new Map(s.players.map((p) => [p.id, p.points]));
      overAt = s.phase === 'over' ? now : -1e9;
    } else if (seen !== s) onChange(seen, s, now);
    seen = s;

    desk(ctx, W, H);
    board(ctx, s, now);
    if (s.lastTurns != null && s.phase === 'play') hazardFrame(ctx, now);
    tray(ctx, s, now);
    panel(ctx, s, now, dt);
    drawFlights(ctx, now);
    fx.draw(ctx, dt);
    drawBanner(ctx, now);
    if (s.phase === 'pick') picking(ctx, s, now);
    if (s.phase === 'over') finale(ctx, s, now);
    // Turn wave in the player's colour, only when the turn passes to a person (bots play too fast).
    if (s.phase === 'play' && s.turn !== waveFor) {
      waveFor = s.turn;
      const p = s.players.find((q) => q.id === s.turn);
      if (p && !p.bot && seen) waveAt = now;
    }
    if (now - waveAt < 1000) {
      const p = withSeat(s.players.find((q) => q.id === waveFor) ?? s.players[0]);
      ctx.save();
      ctx.beginPath(); ctx.rect(MAP.x, MAP.y, MAP.w, MAP.h); ctx.clip();
      ctx.translate(MAP.x, MAP.y);
      turnWave(ctx, MAP.w, MAP.h, now / 1000, waveAt / 1000, { ...p, name: plainName(p.name) }, { dur: 1.0, sub: s.lastTurns != null ? 'Last turn · make it count' : 'Take 2 cards, build or draw trips' });
      ctx.restore();
    }
  },
};

// ---- The map --------------------------------------------------------------------------------

function background() {
  if (bgCache) return bgCache;
  const px = 2;
  const c = document.createElement('canvas');
  c.width = MAP.w * px;
  c.height = MAP.h * px;
  const g = c.getContext('2d');
  g.scale(px, px);
  g.translate(-MAP.x, -MAP.y);
  roundRect(g, MAP.x, MAP.y, MAP.w, MAP.h, 26);
  g.clip();
  drawBackdrop(g, X, Y, 1, MAP.x + MAP.w, MAP.y + MAP.h);
  bgCache = c;
  return c;
}

function board(ctx, s, now) {
  ctx.save();
  // A wooden frame round the map.
  ctx.fillStyle = '#4a3220';
  roundRect(ctx, MAP.x - 8, MAP.y - 8, MAP.w + 16, MAP.h + 16, 32);
  ctx.fill();
  ctx.drawImage(background(), MAP.x, MAP.y, MAP.w, MAP.h);
  ctx.strokeStyle = '#2c1d12';
  ctx.lineWidth = 3;
  roundRect(ctx, MAP.x, MAP.y, MAP.w, MAP.h, 26);
  ctx.stroke();

  for (const [kind, sid, dx, dy] of LANDMARKS) {
    const st = station(s, sid);
    if (st) drawLandmark(ctx, kind, X(st.x + dx), Y(st.y + dy), 40);
  }

  // Routes: built ones over empty ones.
  for (const pass of [false, true]) {
    for (const r of s.routes) {
      if (!!r.owner !== pass) continue;
      const [x1, y1, x2, y2] = routeEnds(s, r);
      const at = builtAt.get(r.id);
      const grow = at == null ? 1 : clamp01((now - at - 300) / (r.len * 230));
      drawRoute(ctx, x1, y1, x2, y2, r.len, 1, { line: r.line, owner: r.owner ? colorIn(s, r.owner) : null, ownerSeat: r.owner ? s.players.find((p) => p.id === r.owner)?.seat : null, lane: r.lane, grow });
    }
  }
  for (const st of s.stations) drawStation(ctx, X(st.x), Y(st.y), 1, { big: st.id === 'delhi' });
  for (const st of s.stations) drawStationName(ctx, X(st.x), Y(st.y), st.name, st.label, 1, 19);

  // The compass and a key in the corners.
  compass(ctx, MAP.x + 62, MAP.y + MAP.h - 66);
  ctx.restore();
}

function compass(ctx, x, y) {
  ctx.save();
  ctx.globalAlpha = 0.75;
  ctx.strokeStyle = '#6b5230';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 30, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#8a3b22';
  ctx.beginPath();
  ctx.moveTo(x, y - 26);
  ctx.lineTo(x + 8, y);
  ctx.lineTo(x - 8, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6b5230';
  ctx.beginPath();
  ctx.moveTo(x, y + 26);
  ctx.lineTo(x + 8, y);
  ctx.lineTo(x - 8, y);
  ctx.closePath();
  ctx.fill();
  outlined(ctx, 'N', x, y - 42, { size: 18, color: '#6b5230', stroke: '#f4ead0', font: SERIF, line: 3 });
  ctx.restore();
}

// ---- The desk, the tray and the station board ------------------------------------------------

const plainName = (n) => String(n ?? '').replace(/ \(bot\)$/, '');
const coaches = (n) => `${n} ${n === 1 ? 'coach' : 'coaches'}`;

/**
 * In the last round, where a seat stands: 'now' (playing their last turn), 'next' (still to
 * play) or 'done'. `lastTurns` counts the current turn, so the current seat and the next
 * lastTurns - 1 seats in order are still to play.
 */
function lastTurnState(s, i) {
  const cur = s.players.findIndex((p) => p.id === s.turn);
  if (cur < 0) return 'done';
  const ahead = (i - cur + s.players.length) % s.players.length;
  return ahead === 0 ? 'now' : ahead < s.lastTurns ? 'next' : 'done';
}

function desk(ctx, W, H) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#4a2c18');
  g.addColorStop(0.5, '#5c3720');
  g.addColorStop(1, '#3a2213');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(20,10,4,.18)';
  ctx.lineWidth = 2;
  for (let y = 12; y < H; y += 26) { ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(W * 0.3, y + 8, W * 0.6, y - 8, W, y + 4); ctx.stroke(); }
  // Lamp light over the board.
  const l = ctx.createRadialGradient(1370, 120, 20, 1370, 120, 520);
  l.addColorStop(0, 'rgba(255,214,150,.16)');
  l.addColorStop(1, 'rgba(255,214,150,0)');
  ctx.fillStyle = l;
  ctx.fillRect(PANEL_X - 20, 0, W - PANEL_X + 20, H);
}

/** Last round: an ink-and-cream hazard frame round the map. */
function hazardFrame(ctx, now) {
  ctx.save();
  ctx.beginPath();
  // Both outlines in one path (the roundRect helper starts a new path), so only the rim is striped.
  ctx.roundRect(MAP.x - 12, MAP.y - 12, MAP.w + 24, MAP.h + 24, 34);
  ctx.roundRect(MAP.x + 2, MAP.y + 2, MAP.w - 4, MAP.h - 4, 24);
  ctx.clip('evenodd');
  const off = (now / 40) % 40;
  for (let x = -MAP.h - 40; x < MAP.w + MAP.h + 80; x += 40) {
    ctx.fillStyle = '#e9dcc8';
    ctx.beginPath();
    ctx.moveTo(MAP.x + x + off, MAP.y - 20);
    ctx.lineTo(MAP.x + x + off + 20, MAP.y - 20);
    ctx.lineTo(MAP.x + x + off + 20 - MAP.h - 40, MAP.y + MAP.h + 20);
    ctx.lineTo(MAP.x + x + off - MAP.h - 40, MAP.y + MAP.h + 20);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function tray(ctx, s, now) {
  const { x, y, w, h } = TRAY;
  ctx.save();
  ctx.fillStyle = 'rgba(20,12,6,.35)';
  roundRect(ctx, x + 4, y + 8, w, h, 18);
  ctx.fill();
  ctx.fillStyle = '#4a2c18';
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = '#2a170b';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Tab: deck and trip counts.
  const tab = `Card stand · ${s.deck} cards · ${s.trips} trips`;
  ctx.font = canvasFont('text', 17, 700);
  const tw = ctx.measureText(tab).width + 28;
  ctx.fillStyle = '#2a170b';
  roundRect(ctx, x + 16, y - 18, tw, 32, 10);
  ctx.fill();
  kitLabel(ctx, tab, x + 16 + tw / 2, y - 2, { size: 17, color: CREAM });
  for (let i = 0; i < 5; i++) {
    const p = standPos(i);
    ctx.fillStyle = 'rgba(255,255,255,.07)';
    roundRect(ctx, p.x - CARD_W / 2, p.y - CARD_H / 2, CARD_W, CARD_H, 8);
    ctx.fill();
    const card = s.stand[i];
    if (!card) continue;
    const a = standAnim.get(i);
    if (a && now < a.at + a.dur) {
      if (now < a.at) continue;
      const e = ease((now - a.at) / a.dur);
      drawLineCard(ctx, card, a.from.x + (p.x - a.from.x) * e, a.from.y + (p.y - a.from.y) * e, CARD_W, CARD_H);
    } else drawLineCard(ctx, card, p.x, p.y, CARD_W, CARD_H);
  }
  if (s.deck) {
    for (let k = Math.min(3, Math.ceil(s.deck / 20)); k >= 0; k--) drawLineCard(ctx, 'back', DECK_POS.x + k * 1.5, DECK_POS.y - k * 1.5, CARD_W, CARD_H);
    kitLabel(ctx, String(s.deck), DECK_POS.x + 4, DECK_POS.y + CARD_H / 2 - 12, { size: 18, font: 'display', color: CREAM, stroke: INK, lw: 5 });
  }
  ctx.restore();
}

function clockRing(ctx, x, y, r, left, limit) {
  ctx.save();
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(29,16,32,.25)';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp01(left / limit)); ctx.stroke();
  kitLabel(ctx, String(Math.max(0, left)), x, y + 1, { size: 20, font: 'display', color: INK });
  ctx.restore();
}

function panel(ctx, s, now, dt) {
  ctx.save();
  const W = PANEL_R - PANEL_X;
  // Board backing.
  ctx.fillStyle = 'rgba(20,12,6,.35)';
  roundRect(ctx, PANEL_X - 8, 24, W + 16, 852, 22);
  ctx.fill();
  ctx.fillStyle = '#2a1d14';
  roundRect(ctx, PANEL_X - 12, 18, W + 16, 852, 22);
  ctx.fill();
  // Turn card in the active seat's colour.
  const cur = s.players.find((p) => p.id === s.turn);
  if (cur && s.phase === 'play') {
    const p = withSeat(cur);
    ctx.fillStyle = p.color;
    roundRect(ctx, PANEL_X, 34, W - 8, 130, 18);
    ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    drawBadge(ctx, PANEL_X + 42, 82, 56, p);
    kitLabel(ctx, `${plainName(p.name)}'s turn`, PANEL_X + 80, 74, { size: 28, font: 'display', color: INK, align: 'left', maxW: W - 170 });
    const what = s.step === 'second' ? 'Take one more card' : s.step === 'trips' ? 'Choosing new trips' : s.lastTurns != null ? 'Last turn · make it count' : 'Take 2 cards, build or draw trips';
    kitLabel(ctx, what, PANEL_X + 80, 106, { size: 17, color: INK, align: 'left', maxW: W - 170 });
    kitLabel(ctx, `${coaches(p.cars)} left`, PANEL_X + 80, 136, { size: 15, color: INK, align: 'left', alpha: 0.8 });
    clockRing(ctx, PANEL_R - 50, 99, 28, Math.max(0, s.left), 75);
  } else {
    kitLabel(ctx, 'Rajdhani', PANEL_X + (W - 8) / 2, 80, { size: 40, font: 'display', color: CREAM });
    kitLabel(ctx, s.phase === 'pick' ? 'Everyone picks their trips' : 'All aboard!', PANEL_X + (W - 8) / 2, 124, { size: 18, color: '#e9dcc8' });
  }

  // Seat chips.
  const n = s.players.length;
  const h = rowH(n);
  s.players.forEach((q, i) => {
    const p = withSeat(q);
    const y = ROWS_TOP + i * h;
    const mine = s.turn === p.id && s.phase === 'play';
    const target = s.phase === 'over' ? s.final?.rows.find((r) => r.id === p.id)?.total ?? p.points : p.points;
    const was = shown.get(p.id) ?? target;
    const next = was === target ? target : was + Math.sign(target - was) * Math.max(dt * 12, Math.abs(target - was) * dt * 3);
    shown.set(p.id, Math.abs(next - target) < 0.5 ? target : next);
    const ch = h - 12;
    ctx.fillStyle = mine ? '#3d2c20' : '#1e140e';
    roundRect(ctx, PANEL_X, y + 4, W - 8, ch, ch / 2.4);
    ctx.fill();
    if (mine) { ctx.lineWidth = 4; ctx.strokeStyle = p.color; ctx.stroke(); }
    const bs = Math.min(58, ch - 14);
    drawBadge(ctx, PANEL_X + 12 + bs / 2, y + 4 + ch / 2, bs, p, { dim: p.connected ? 0 : 0.5 });
    const tx = PANEL_X + 24 + bs;
    drawMark(ctx, p.mark, tx + 8, y + 4 + ch * 0.36, 8, CREAM, null);
    kitLabel(ctx, plainName(p.name), tx + 22, y + 4 + ch * 0.36, { size: ch > 70 ? 24 : 20, color: p.connected ? CREAM : '#9a8f86', align: 'left', maxW: W - bs - 120 });
    const info = p.picking ? 'picking trips…' : `${coaches(p.cars)} · ${p.cards} cards · trips ${p.trips ? `${p.done}/${p.trips}` : '–'}`;
    kitLabel(ctx, info, tx, y + 4 + ch * 0.7, { size: 15, color: p.cars <= 5 && !p.picking ? CREAM : '#cdbfae', align: 'left', maxW: W - bs - 110 });
    // Points token.
    const px = PANEL_R - 48, py = y + 4 + ch / 2;
    ctx.beginPath(); ctx.arc(px, py, Math.min(26, ch * 0.36), 0, Math.PI * 2); ctx.fillStyle = CREAM; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
    kitLabel(ctx, String(Math.round(shown.get(p.id))), px, py + 2, { size: 24, font: 'display', color: INK });
    if (s.lastTurns != null && s.phase === 'play') {
      ctx.font = canvasFont('text', 13, 700);
      const flag = { now: 'last turn', next: '1 more turn', done: '✓ done' }[lastTurnState(s, i)];
      const fw = ctx.measureText(flag).width + 14;
      ctx.fillStyle = INK;
      roundRect(ctx, PANEL_X + W - 92 - fw, y - 2, fw, 20, 6);
      ctx.fill();
      ctx.strokeStyle = '#e9dcc8'; ctx.lineWidth = 1.5; ctx.stroke();
      kitLabel(ctx, flag, PANEL_X + W - 92 - fw / 2, y + 8, { size: 13, color: '#e9dcc8' });
    }
  });

  // What routes score, under the rows when there's room.
  if (ROWS_TOP + n * h < 690) {
    const ky = 724;
    kitLabel(ctx, 'ROUTE POINTS', PANEL_X + 8, ky, { size: 15, color: '#cdbfae', align: 'left' });
    [1, 2, 3, 4, 5, 6].forEach((len, i) => {
      const x = PANEL_X + 8 + i * 60;
      for (let c = 0; c < len; c++) drawCar(ctx, x + 6 + c * 8, ky + 24, 7, 9, 0, '#8c7f86');
      kitLabel(ctx, String([1, 2, 4, 7, 11, 16][i]), x + 24, ky + 54, { size: 24, font: 'display', color: CREAM });
    });
  }

  // The last round, or the latest line of the log.
  if (s.lastTurns != null && s.phase === 'play') {
    ctx.fillStyle = INK;
    roundRect(ctx, PANEL_X, 808, W - 8, 46, 12);
    ctx.fill();
    ctx.strokeStyle = '#e9dcc8'; ctx.lineWidth = 3; ctx.stroke();
    kitLabel(ctx, `LAST ROUND · ${s.lastTurns} turn${s.lastTurns === 1 ? '' : 's'} left`, PANEL_X + (W - 8) / 2, 832, { size: 20, font: 'display', color: '#e9dcc8' });
  } else if (s.log.length) {
    kitLabel(ctx, s.log[s.log.length - 1], PANEL_X + 8, 834, { size: 16, color: '#cdbfae', align: 'left', maxW: W - 20 });
  }
  ctx.restore();
}

// ---- Effects --------------------------------------------------------------------------------

function drawFlights(ctx, now) {
  flights = flights.filter((f) => now < f.at + f.dur);
  for (const f of flights) {
    if (now < f.at) continue;
    const t = clamp01((now - f.at) / f.dur);
    const e = ease(t);
    const x = f.from.x + (f.to.x - f.from.x) * e;
    const y = f.from.y + (f.to.y - f.from.y) * e - Math.sin(t * Math.PI) * 70;
    ctx.save();
    if (f.fade) ctx.globalAlpha = 1 - t * t;
    const sc = 1 - 0.35 * e;
    if (f.kind === 'ticket') drawTicket(ctx, x, y, 90 * sc, 56 * sc, '', '', '', { back: true });
    else drawLineCard(ctx, f.kind === 'back' ? 'back' : f.card, x, y, CARD_W * sc, CARD_H * sc);
    ctx.restore();
  }
}

function drawBanner(ctx, now) {
  if (!banner) return;
  const t = (now - banner.at) / banner.dur;
  if (t >= 1) {
    banner = null;
    return;
  }
  const inn = easeBack(clamp01(t * 6));
  const out = clamp01((1 - t) * 6);
  ctx.save();
  ctx.globalAlpha = Math.min(1, out);
  const cx = MAP.x + MAP.w / 2;
  const cy = 90;
  ctx.translate(cx, cy);
  ctx.scale(inn, inn);
  ctx.font = `900 40px ${SERIF}`;
  const w = Math.max(240, ctx.measureText(banner.text).width + 80);
  ribbon(ctx, 0, 0, w, 64, banner.color);
  outlined(ctx, banner.text, 0, 2, { size: 40, color: '#fff', font: SERIF });
  if (banner.sub) {
    ctx.font = '700 22px system-ui, sans-serif';
    const sw = ctx.measureText(banner.sub).width + 30;
    ctx.fillStyle = 'rgba(20,14,28,.85)';
    roundRect(ctx, -sw / 2, 44, sw, 36, 18);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(banner.sub, 0, 63);
  }
  ctx.restore();
}

/** While everyone picks their first trips: a card in the middle of the map with who's done. */
function picking(ctx, s, now) {
  const w = 560;
  const h = 150 + s.players.length * 44;
  const x = MAP.x + MAP.w / 2 - w / 2;
  const y = MAP.y + MAP.h / 2 - h / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(30,20,14,.92)';
  roundRect(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.strokeStyle = '#e9dcc8';
  ctx.lineWidth = 3;
  ctx.stroke();
  kitLabel(ctx, 'Pick your trips', x + w / 2, y + 48, { size: 38, font: 'display', color: CREAM });
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillStyle = '#c9c1dd';
  ctx.textAlign = 'center';
  ctx.fillText('Keep at least two of the four on your phone', x + w / 2, y + 92);
  s.players.forEach((p, i) => {
    const ry = y + 130 + i * 44;
    drawBadge(ctx, x + 150, ry, 36, withSeat(p));
    ctx.font = canvasFont('text', 24, 700);
    ctx.fillStyle = '#f2f4f8';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(plainName(p.name), x + 178, ry);
    const dots = '.'.repeat(1 + (Math.floor(now / 400) % 3));
    ctx.fillStyle = p.picking ? '#a99fbf' : CREAM;
    ctx.textAlign = 'right';
    ctx.fillText(p.picking ? `choosing${dots}` : '✓ ready', x + w - 100, ry);
  });
  ctx.textBaseline = 'alphabetic';
  ctx.restore();
}

/** The final scores: routes, trips, longest line and total, row by row. */
function finale(ctx, s, now) {
  const f = s.final;
  if (!f) return;
  const t = (now - overAt) / 1000;
  if (t < 0) return;
  const rows = f.rows;
  const w = 1000;
  const rh = 92;
  const h = 190 + rows.length * rh;
  const x = (1600 - w) / 2;
  const y = (900 - h) / 2;
  ctx.save();
  ctx.globalAlpha = clamp01(t * 3);
  ctx.fillStyle = 'rgba(10,8,14,.6)';
  ctx.fillRect(0, 0, 1600, 900);
  ctx.fillStyle = '#f4ead0';
  roundRect(ctx, x, y, w, h, 26);
  ctx.fill();
  ctx.strokeStyle = '#4a3220';
  ctx.lineWidth = 6;
  ctx.stroke();
  kitLabel(ctx, f.winner ? `${plainName(nameIn(s, f.winner))} wins!` : 'A tie!', x + w / 2, y + 58, { size: 50, font: 'display', color: CREAM, stroke: INK, lw: 8 });
  const cols = [['Routes', 470], ['Trips', 620], ['Longest line', 790], ['Total', 940]];
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.fillStyle = '#6b5230';
  ctx.textAlign = 'center';
  for (const [label, cx] of cols) ctx.fillText(label.toUpperCase(), x + cx, y + 126);
  rows.forEach((r, i) => {
    const show = clamp01((t - 0.6 - i * 0.35) * 3);
    if (show <= 0) return;
    const ry = y + 150 + i * rh;
    ctx.save();
    ctx.globalAlpha *= show;
    ctx.translate((1 - show) * 40, 0);
    ctx.fillStyle = i === 0 ? 'rgba(255,209,102,.35)' : 'rgba(74,50,32,.07)';
    roundRect(ctx, x + 30, ry, w - 60, rh - 12, 14);
    ctx.fill();
    drawBadge(ctx, x + 84, ry + 40, 52, withSeat({ ...r, seat: s.players.find((q) => q.id === r.id)?.seat }));
    ctx.font = '800 28px system-ui, sans-serif';
    ctx.fillStyle = '#2b1d0e';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(plainName(r.name), x + 128, ry + 32);
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = '#6b5230';
    ctx.fillText(`${r.tripsDone.length} trip${r.tripsDone.length === 1 ? '' : 's'} done${r.tripsMissed.length ? `, ${r.tripsMissed.length} missed` : ''}`, x + 128, ry + 60);
    ctx.textAlign = 'center';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillStyle = '#2b1d0e';
    ctx.fillText(String(r.routes), x + 470, ry + 40);
    ctx.fillStyle = '#2b1d0e';
    ctx.fillText(`${r.tripPoints >= 0 ? '+' : ''}${r.tripPoints}`, x + 620, ry + 40);
    ctx.fillStyle = '#2b1d0e';
    ctx.fillText(r.bonus ? `${r.longest} (+${r.bonus})` : String(r.longest), x + 790, ry + 40);
    kitLabel(ctx, String(r.total), x + 940, ry + 40, { size: 40, font: 'display', color: CREAM, stroke: INK, lw: 7 });
    ctx.restore();
  });
  ctx.restore();
  if (t > 0.6 && t < 0.7 && fx.count < 50) {
    const c = colorIn(s, f.winner ?? rows[0].id);
    fx.burst(800, y + 60, 90, { colors: [c, '#ffd166', CREAM, lighten(c, 0.4)], kind: 'confetti', speed: [200, 700], life: [1, 2.2], size: [4, 9], gravity: 380 });
  }
}

