// Peak Hour TV: the map of Bengaluru on the left (lakes, parks, landmarks, every station and route,
// everyone's metro cars), and on the right the card stand, whose turn it is and each player's
// row: points, cards, cars left and trips. Hands and trips stay on the phones.
//
// The map is drawn at one TV pixel per map unit, as big as the screen allows beside the panel, so
// station names (19 px serif on a pill) and the line symbols on empty slots read from the couch.
// Rules are in server/games/metro.js; the drawing of cards, routes and stations is in
// public/art/metro.js.
//
// Moves get a little show: taken cards fly from the stand to the player's row and new ones deal in
// from the deck, a built route fills car by car with a puff at both stations and the paid cards fly
// off, drawn trips fly to the row as tickets, and the last round and the end get a ribbon. An auto
// potters round the ring road the whole time.

import { CREAM, INK, SERIF, clamp01, darken, ease, easeBack, lighten, outlined, particles, ribbon, roundRect } from '../../art/cards.js';
import {
  LANDMARKS, drawAuto, drawBackdrop, drawCar, drawLandmark, drawLineCard, drawRoute, drawStation,
  drawStationName, drawTicket,
} from '../../art/metro.js';

const MAP = { x: 22, y: 18, w: 1136, h: 864 };
const OX = 38; // map units -> TV: x + OX, y + OY
const OY = 26;
const PANEL_X = 1180;
const PANEL_R = 1556;
const CARD_W = 54;
const CARD_H = 78;
const standPos = (i) => ({ x: PANEL_X + 30 + i * 61, y: 148 });
const DECK_POS = { x: PANEL_X + 30 + 5 * 61 + 6, y: 148 };
const ROWS_TOP = 214;
const rowH = (n) => Math.min(118, Math.floor(600 / n));

const fx = particles();
let seen = null;
let lastNow = 0;
let bgCache = null;
let builtAt = new Map(); // route id -> when it was built (performance.now), for the cars arriving
let flights = []; // { kind: 'card' | 'back' | 'ticket', card?, from, to, at, dur, fade? }
let standAnim = new Map(); // stand index -> { card, from, at, dur }
let banner = null; // { text, sub, color, at, dur }
let overAt = -1e9;
let shown = new Map(); // player id -> points as drawn (counts up)

const X = (x) => x + OX;
const Y = (y) => y + OY;
const nameIn = (s, id) => s.players.find((p) => p.id === id)?.name ?? '?';
const colorIn = (s, id) => s.players.find((p) => p.id === id)?.color ?? '#888';
const rowIndex = (s, id) => Math.max(0, s.players.findIndex((p) => p.id === id));
const rowCenter = (s, id) => ({ x: PANEL_X + 120, y: ROWS_TOP + rowIndex(s, id) * rowH(s.players.length) + rowH(s.players.length) / 2 });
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
    if (move.trips) setTimeout(() => say('Trip complete!', '#3c9a4a', `${nameIn(s, by)} joins a trip's stations`, 2400), 1500);
  }
  if (move.kind === 'tripsDraw') {
    for (let k = 0; k < move.n; k++) flights.push({ kind: 'ticket', from: { x: DECK_POS.x, y: DECK_POS.y + 60 }, to: rowCenter(s, by), at: now + k * 120, dur: 640 });
  }
  if (move.lastRound) setTimeout(() => say('Last round!', '#c23b22', `${nameIn(s, by)} has ${s.players.find((p) => p.id === by)?.cars} cars left. One more turn each.`, 3600), 900);
  if (move.kind === 'over') overAt = now + 1200;
}

export default {
  onSnapshot(prev, s, audio) {
    const { sfx, say: speak, pick } = audio;
    if (!prev) {
      sfx.chime();
      speak(pick(['Welcome to Peak Hour! Bengaluru needs a metro, and you are building it. Pick your trips.', 'Peak Hour! The city is waiting for its metro. Choose your trips.']), { delay: 0.8 });
      return;
    }
    const move = s.last && s.last.seq !== prev.last?.seq ? s.last : null;
    if (!move) return;
    const who = nameIn(s, move.by);
    if (move.kind === 'start') speak(`Everyone has their trips. ${who} goes first.`);
    if (move.kind === 'take') sfx.swish();
    if (move.kind === 'take' && move.card === 'auto' && !move.second && move.from !== 'deck') speak(pick([`${who} grabs an auto.`, `${who} hails an auto.`]));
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
      if (r.a === 'silkboard' || r.b === 'silkboard') speak(pick([`${who} builds ${a} to ${b}. Finally, a way past Silk Board.`, `${who} builds through Silk Board. The traffic thanks you.`]));
      else if (r.a === 'airport' || r.b === 'airport') speak(`${who} builds ${a} to ${b}. Next stop, the airport.`);
      else if (r.len >= 5) speak(`${r.len} cars! ${who} runs a line from ${a} to ${b}.`);
      else speak(pick([`${who} builds ${a} to ${b}.`, `${a} to ${b}, for ${who}.`]));
      if (move.trips) setTimeout(() => sfx.chime(), 1500);
    }
    if (move.lastRound) {
      setTimeout(() => sfx.alarm(), 900);
      speak(`${who} is down to ${s.players.find((p) => p.id === move.by)?.cars} cars. Last round, everyone!`, { delay: 1.5 });
    }
    if (move.kind === 'over') {
      sfx.fanfare();
      const f = s.final;
      const top = f.rows[0];
      speak(f.winner ? `The metro is open! ${nameIn(s, f.winner)} wins with ${top.total} points.` : `The metro is open, and it's a tie at ${top.total} points!`, { interrupt: true, delay: 0.5 });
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

    ctx.fillStyle = '#17131f';
    ctx.fillRect(0, 0, W, H);
    board(ctx, s, now);
    panel(ctx, s, now, dt);
    drawFlights(ctx, now);
    fx.draw(ctx, dt);
    drawBanner(ctx, now);
    if (s.phase === 'pick') picking(ctx, s, now);
    if (s.phase === 'over') finale(ctx, s, now);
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

  // The auto on the ring road.
  const t = now / 1000;
  const ang = t * 0.05;
  const ax = X(600) + Math.cos(ang) * 330;
  const ay = Y(470) + Math.sin(ang) * 250;
  ctx.save();
  ctx.translate(ax, ay);
  if (-Math.sin(ang) < 0) ctx.scale(-1, 1);
  drawAuto(ctx, 0, Math.sin(t * 9) * 0.8, 30);
  ctx.restore();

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
      drawRoute(ctx, x1, y1, x2, y2, r.len, 1, { line: r.line, owner: r.owner ? colorIn(s, r.owner) : null, lane: r.lane, grow });
    }
  }
  for (const st of s.stations) drawStation(ctx, X(st.x), Y(st.y), 1, { big: st.id === 'majestic' });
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

// ---- The panel ------------------------------------------------------------------------------

function panel(ctx, s, now, dt) {
  ctx.save();
  outlined(ctx, 'PEAK HOUR', PANEL_X + 8, 62, { size: 30, color: '#ffd166', font: SERIF, align: 'left' });
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillStyle = '#a99fbf';
  ctx.textAlign = 'right';
  ctx.fillText(`${s.deck} cards · ${s.trips} trips left`, PANEL_R, 60);
  ctx.textAlign = 'left';
  ctx.fillText('CARD STAND', PANEL_X + 8, 98);

  // The stand and the deck.
  for (let i = 0; i < 5; i++) {
    const p = standPos(i);
    ctx.fillStyle = 'rgba(255,255,255,.06)';
    roundRect(ctx, p.x - CARD_W / 2, p.y - CARD_H / 2, CARD_W, CARD_H, 7);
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
  }

  // Players.
  const n = s.players.length;
  const h = rowH(n);
  s.players.forEach((p, i) => {
    const y = ROWS_TOP + i * h;
    const mine = s.turn === p.id;
    const target = s.phase === 'over' ? s.final?.rows.find((r) => r.id === p.id)?.total ?? p.points : p.points;
    const was = shown.get(p.id) ?? target;
    const next = was === target ? target : was + Math.sign(target - was) * Math.max(dt * 12, Math.abs(target - was) * dt * 3);
    shown.set(p.id, Math.abs(next - target) < 0.5 ? target : next);
    ctx.save();
    if (mine) {
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 18 + 6 * Math.sin(now / 250);
    }
    ctx.fillStyle = mine ? '#2e2640' : '#221c2e';
    roundRect(ctx, PANEL_X, y + 4, PANEL_R - PANEL_X, h - 10, 14);
    ctx.fill();
    ctx.restore();
    if (mine) {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3;
      roundRect(ctx, PANEL_X, y + 4, PANEL_R - PANEL_X, h - 10, 14);
      ctx.stroke();
    }
    ctx.fillStyle = p.color;
    roundRect(ctx, PANEL_X, y + 4, 10, h - 10, 5);
    ctx.fill();
    const big = h >= 100;
    drawCar(ctx, PANEL_X + 44, y + (big ? 34 : 30), 46, 18, 0, p.color);
    ctx.font = `800 ${big ? 26 : 22}px system-ui, sans-serif`;
    ctx.fillStyle = p.connected ? '#f2f4f8' : '#7d7890';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    let nm = p.name;
    while (ctx.measureText(nm).width > 200 && nm.length > 3) nm = nm.slice(0, -1);
    ctx.fillText(nm + (nm !== p.name ? '…' : ''), PANEL_X + 76, y + (big ? 44 : 38));
    outlined(ctx, String(Math.round(shown.get(p.id))), PANEL_R - 16, y + (big ? 38 : 34), { size: big ? 40 : 32, color: '#ffd166', font: SERIF, align: 'right' });
    // Cards, cars, trips.
    const iy = y + (big ? 80 : 70);
    let x = PANEL_X + 26;
    drawLineCard(ctx, 'back', x, iy, 18, 26);
    x = stat(ctx, String(p.cards), x + 16, iy);
    drawCar(ctx, x + 16, iy, 26, 11, 0, p.color);
    x = stat(ctx, `${p.cars}`, x + 34, iy, p.cars <= 5 ? '#ff7a6b' : undefined);
    drawTicket(ctx, x + 18, iy, 34, 22, '', '', '', { back: true });
    x = stat(ctx, p.trips ? `${p.done}/${p.trips}` : '–', x + 40, iy);
    if (p.picking) stat(ctx, 'picking trips…', x + 6, iy, '#a99fbf');
    else if (mine && s.phase === 'play') {
      const tleft = Math.max(0, s.left);
      stat(ctx, s.step === 'second' ? 'one more card' : s.step === 'trips' ? 'choosing trips' : `${tleft}s`, x + 6, iy, tleft <= 10 ? '#ff7a6b' : '#c9c1dd');
    }
  });

  // What routes score, under the rows when there's room.
  if (ROWS_TOP + n * h < 700) {
    const ky = 730;
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillStyle = '#a99fbf';
    ctx.textAlign = 'left';
    ctx.fillText('ROUTE POINTS', PANEL_X + 8, ky);
    [1, 2, 3, 4, 5, 6].forEach((len, i) => {
      const x = PANEL_X + 8 + i * 62;
      for (let c = 0; c < len; c++) drawCar(ctx, x + 6 + c * 8, ky + 22, 7, 9, 0, '#8c84a3');
      outlined(ctx, String([1, 2, 4, 7, 10, 15][i]), x + 24, ky + 54, { size: 24, color: '#ffd166', font: SERIF });
    });
  }

  // The latest line of the log, and the last-round warning.
  if (s.lastTurns != null && s.phase === 'play') {
    ctx.fillStyle = '#c23b22';
    roundRect(ctx, PANEL_X, 812, PANEL_R - PANEL_X, 40, 12);
    ctx.fill();
    outlined(ctx, `LAST ROUND · ${s.lastTurns} turn${s.lastTurns === 1 ? '' : 's'} left`, (PANEL_X + PANEL_R) / 2, 833, { size: 20, color: '#fff', stroke: '#7a1f10' });
  } else if (s.log.length) {
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillStyle = '#a99fbf';
    ctx.textAlign = 'left';
    let line = s.log[s.log.length - 1];
    while (ctx.measureText(line).width > PANEL_R - PANEL_X - 10 && line.length > 4) line = line.slice(0, -2);
    ctx.fillText(line, PANEL_X + 6, 840);
  }
  ctx.restore();
}

function stat(ctx, str, x, y, color = '#e6e1f0') {
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y + 1);
  const w = ctx.measureText(str).width;
  ctx.textBaseline = 'alphabetic';
  return x + w + 12;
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
  ctx.fillStyle = 'rgba(23,19,31,.88)';
  roundRect(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.stroke();
  outlined(ctx, 'Pick your trips', x + w / 2, y + 48, { size: 38, color: '#ffd166', font: SERIF });
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillStyle = '#c9c1dd';
  ctx.textAlign = 'center';
  ctx.fillText('Keep at least two of the four on your phone', x + w / 2, y + 92);
  s.players.forEach((p, i) => {
    const ry = y + 130 + i * 44;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(x + 150, ry, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillStyle = '#f2f4f8';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.name, x + 175, ry);
    const dots = '.'.repeat(1 + (Math.floor(now / 400) % 3));
    ctx.fillStyle = p.picking ? '#a99fbf' : '#4cd97b';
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
  outlined(ctx, f.winner ? `${nameIn(s, f.winner)} wins!` : 'A tie!', x + w / 2, y + 58, { size: 50, color: '#ffd166', stroke: INK, font: SERIF, line: 8 });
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
    drawCar(ctx, x + 84, ry + 40, 56, 22, 0, r.color);
    ctx.font = '800 28px system-ui, sans-serif';
    ctx.fillStyle = '#2b1d0e';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(r.name, x + 128, ry + 32);
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = '#6b5230';
    ctx.fillText(`${r.tripsDone.length} trip${r.tripsDone.length === 1 ? '' : 's'} done${r.tripsMissed.length ? `, ${r.tripsMissed.length} missed` : ''}`, x + 128, ry + 60);
    ctx.textAlign = 'center';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillStyle = '#2b1d0e';
    ctx.fillText(String(r.routes), x + 470, ry + 40);
    ctx.fillStyle = r.tripPoints < 0 ? '#c23b22' : '#2f7a3a';
    ctx.fillText(`${r.tripPoints >= 0 ? '+' : ''}${r.tripPoints}`, x + 620, ry + 40);
    ctx.fillStyle = r.bonus ? '#2f7a3a' : '#2b1d0e';
    ctx.fillText(r.bonus ? `${r.longest} (+${r.bonus})` : String(r.longest), x + 790, ry + 40);
    outlined(ctx, String(r.total), x + 940, ry + 40, { size: 40, color: i === 0 ? '#ffd166' : '#fff', stroke: INK, font: SERIF, line: 7 });
    ctx.restore();
  });
  ctx.restore();
  if (t > 0.6 && t < 0.7 && fx.count < 50) {
    const c = colorIn(s, f.winner ?? rows[0].id);
    fx.burst(800, y + 60, 90, { colors: [c, '#ffd166', CREAM, lighten(c, 0.4)], kind: 'confetti', speed: [200, 700], life: [1, 2.2], size: [4, 9], gravity: 380 });
  }
}

