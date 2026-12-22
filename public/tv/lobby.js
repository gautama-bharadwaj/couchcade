// The TV lobby: the couch, the game shelf and the join ticket.
//
// Everything sits on a 1600x900 screen (like the games), scaled to fit the TV, with HUD items about 5% in
// from the edges for overscan. The text parts are DOM (index.html, #lobbyScreen); the room, couch and pawns
// are drawn on a canvas behind them every frame, so arrivals, waves and the countdown can move.
//
//   Couch      the first five players sit on the couch; six to ten get floor cushions in front.
//   Shelf      the open tab's games (Board & Card or Arcade) as box covers. The selected one is big at the
//              top. Pins under a cover are the players who tapped "I want this" on their phones.
//   Who plays  when more are here than the selected game seats, the ones the host left out are dimmed
//              and tagged "watching".
//   Countdown  the host holds Start: 3-2-1 on the TV and every phone, then the game opens.

import { drawPawn, drawMark } from '../kit/pawn.js';
import { withSeat, INK, CREAM, PLATFORM, canvasFont, shade, rgba } from '../kit/palette.js';
import { drawCover } from '../kit/covers.js';
import { ease, seg, clamp } from '../kit/fx.js';

const W = 1600;
const H = 900;
const MAX_RES = Number(new URLSearchParams(location.search).get('res')) || 1.6;
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

const screenEl = $('lobbyScreen');
const room = $('lobbyRoom');
const rctx = room.getContext('2d');
const bigCover = $('lobbyCover');
const bctx = bigCover.getContext('2d');

let phase = null;
let send = () => {};
let audio = null;
const arrived = new Map(); // player id -> performance.now() when their pawn dropped onto the couch
const waved = new Map(); // player id -> when they last waved
let countdown = null; // { until } performance.now() time the game opens
let lastCount = 0;
const lastPick = {}; // tab id -> game id last selected there

export const playerRange = (g) => (g.minPlayers === g.maxPlayers ? `${g.minPlayers}` : `${g.minPlayers}–${g.maxPlayers}`);
const tabGames = (msg, tab) => msg.games.filter((g) => g.tab === tab);
const openTab = (msg) => msg.games.find((g) => g.id === msg.gameId)?.tab ?? msg.tabs[0]?.id;

export function initLobby(opts) {
  send = opts.send;
  audio = opts.audio;
  window.addEventListener('resize', fit);
  fit();
}

/** Scale the 1600x900 screen to the window, and size the room canvas for it (capped like the game canvas). */
function fit() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  screenEl.style.transform = `translate(-50%, -50%) scale(${scale})`;
  const px = Math.min(scale * (window.devicePixelRatio || 1), MAX_RES);
  room.width = Math.round(W * px);
  room.height = Math.round(H * px);
  rctx.setTransform(px, 0, 0, px, 0, 0);
  const cpx = Math.min(2, scale * (window.devicePixelRatio || 1)) * 210;
  bigCover.width = bigCover.height = Math.round(cpx);
}

// --- Messages ------------------------------------------------------------------------
export function onLobbyPhase(msg, prev) {
  phase = msg;
  const now = performance.now();
  const known = new Set(prev?.players.map((p) => p.id) ?? []);
  for (const p of msg.players) {
    if (!arrived.has(p.id)) arrived.set(p.id, prev ? now : now - 5000); // pawns already here on load don't drop in
    if (prev && !known.has(p.id) && msg.phase === 'lobby') audio?.cue('join', p.seat ?? 0);
  }
  if (msg.countdown && msg.phase === 'lobby') {
    if (!countdown) lastCount = 0;
    countdown = { until: now + msg.countdown.msLeft };
  } else countdown = null;
  if (msg.phase !== 'lobby') return;
  renderPick(msg);
  renderShelf(msg);
}

export function onWave(id) {
  waved.set(id, performance.now());
  const p = phase?.players.find((q) => q.id === id);
  if (p) audio?.cue('pop', p.seat ?? 0);
}

// --- Keys ---------------------------------------------------------------------------------
/** ←/→ move along the shelf; ↑/↓ or Tab switch Board & Card / Arcade. Returns true if it used the key. */
export function lobbyKey(key, shift) {
  if (!phase || phase.phase !== 'lobby') return false;
  if (countdown) {
    if (key === 'escape' || key === 'enter') send({ t: 'cancel' });
    return key === 'escape' || key === 'enter';
  }
  if (key === 'arrowleft' || key === 'arrowright') {
    const games = tabGames(phase, openTab(phase));
    const i = games.findIndex((g) => g.id === phase.gameId);
    const next = games[(i + (key === 'arrowright' ? 1 : -1) + games.length) % games.length];
    if (next && next.id !== phase.gameId) send({ t: 'select', gameId: next.id });
    return true;
  }
  if (key === 'arrowup' || key === 'arrowdown' || key === 'tab') {
    cycleTab(key === 'arrowup' || (key === 'tab' && shift) ? -1 : 1);
    return true;
  }
  if (key === 'enter') {
    send({ t: 'start', countdown: true });
    return true;
  }
  return false;
}

function selectTab(tab) {
  const games = tabGames(phase, tab);
  const id = games.some((g) => g.id === lastPick[tab]) ? lastPick[tab] : games[0]?.id;
  if (id && id !== phase.gameId) send({ t: 'select', gameId: id });
}

function cycleTab(dir) {
  const tabs = phase.tabs.filter((t) => tabGames(phase, t.id).length);
  const i = tabs.findIndex((t) => t.id === openTab(phase));
  selectTab(tabs[(i + dir + tabs.length) % tabs.length].id);
}

// --- The pick: big cover, title, fit, description ------------------------------------
const here = (msg) => msg.players.filter((p) => p.connected);

/** How the selected game fits the room: { text, kind: 'ok' | 'watch' | 'short' }. */
export function fitOf(g, msg) {
  const n = here(msg).length;
  if (n < g.minPlayers) return { text: `Needs ${g.minPlayers - n} more`, kind: 'short' };
  if (n > g.maxPlayers) return { text: `Seats ${g.maxPlayers} · ${n - g.maxPlayers} watch`, kind: 'watch' };
  return { text: n ? `Fits all ${n}` : `${playerRange(g)} players`, kind: 'ok' };
}

function renderPick(msg) {
  const g = msg.games.find((x) => x.id === msg.gameId);
  if (!g) return;
  const host = msg.players.find((p) => p.id === msg.hostId);
  const tab = msg.tabs.find((t) => t.id === g.tab)?.label ?? '';
  $('lobbyEyebrow').textContent = host ? `${tab} · ${host.name} is choosing` : `${tab} · Scan the code to join`;
  $('lobbyTitle').textContent = g.title;
  const chips = $('lobbyChips');
  chips.textContent = '';
  chips.append(el('span', 'chip', `${playerRange(g)} players`));
  const f = fitOf(g, msg);
  chips.append(el('span', `chip ${f.kind}`, `${f.kind === 'ok' ? '✓ ' : ''}${f.text}`));
  $('lobbyDesc').textContent = g.description;

  // Who wants it, and the line that says what happens next.
  const wanters = msg.players.filter((p) => msg.wants?.[p.id] === g.id);
  const wants = $('lobbyWants');
  wants.textContent = '';
  if (wanters.length) {
    for (const p of wanters) wants.append(pin(p));
    wants.append(el('span', '', ` ${listNames(wanters.map((p) => p.name))} ${wanters.length === 1 ? 'wants' : 'want'} this`));
  }
  const n = here(msg).length;
  let note = '';
  if (!host && !n) note = 'Grab your phone and scan the code to join.';
  else if (f.kind === 'short') note = `${g.title} needs ${g.minPlayers}+ players. Add a bot or get more friends on the couch.`;
  else if (f.kind === 'watch') note = `${g.title} seats ${g.maxPlayers}. ${host?.name ?? 'The host'} chooses who plays; the rest watch this one.`;
  else if (host) note = `${host.name} holds Start on their phone. Everyone else: browse on your phone and tap “I want this”.`;
  $('lobbyNote').textContent = note;
  $('lobbyNote').classList.toggle('warn', f.kind !== 'ok');

  const ticket = $('lobbyCount');
  const max = msg.maxPlayers ?? 10;
  ticket.textContent = msg.players.length >= max ? `Couch full · ${max} of ${max}` : `${msg.players.length} of ${max} on the couch`;
}

function pin(p) {
  const s = el('span', 'pin', withSeat(p).glyph);
  s.style.background = p.color;
  s.title = p.name;
  return s;
}

const listNames = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

// --- The shelf: tabs and a row of covers ---------------------------------------------------
const tiles = new Map(); // game id -> { li, canvas, pins, drawn }
let shelfTab = null;

function renderShelf(msg) {
  const open = openTab(msg);
  lastPick[open] = msg.gameId;
  const tabs = $('lobbyTabs');
  tabs.textContent = '';
  for (const t of msg.tabs) {
    const n = tabGames(msg, t.id).length;
    if (!n) continue;
    const b = el('button', t.id === open ? 'on' : '');
    b.append(el('span', '', t.label), el('small', '', ` ${n}`));
    b.addEventListener('click', () => selectTab(t.id));
    tabs.append(b);
  }

  const row = $('lobbyRow');
  const games = tabGames(msg, open);
  if (shelfTab !== open) {
    row.textContent = '';
    tiles.clear();
    shelfTab = open;
    for (const g of games) {
      const li = el('li');
      const c = el('canvas');
      c.width = c.height = 192;
      const t = el('div', 't', g.title);
      const m = el('div', 'm');
      const pins = el('div', 'pins');
      li.append(c, pins, t, m);
      li.addEventListener('click', () => send({ t: 'select', gameId: g.id }));
      row.append(li);
      drawCover(c.getContext('2d'), g.id, 192, 192, 0.6, { radius: 26, scene: true });
      tiles.set(g.id, { li, pins, m });
    }
  }
  const n = here(msg).length;
  games.forEach((g) => {
    const tile = tiles.get(g.id);
    if (!tile) return;
    tile.li.classList.toggle('sel', g.id === msg.gameId);
    const short = n > 0 && n < g.minPlayers;
    tile.m.textContent = short ? `needs ${g.minPlayers}+` : n > g.maxPlayers ? `seats ${g.maxPlayers}` : `${playerRange(g)}`;
    tile.m.classList.toggle('short', short);
    tile.pins.textContent = '';
    for (const p of msg.players.filter((q) => msg.wants?.[q.id] === g.id)) tile.pins.append(pin(p));
  });
  // Keep the selected cover in view: slide the row so it sits near the middle.
  const i = games.findIndex((g) => g.id === msg.gameId);
  const TILE = 104;
  const visible = Math.floor(1140 / TILE);
  const first = clamp(i - Math.floor(visible / 2), 0, Math.max(0, games.length - visible));
  row.style.transform = `translateX(${-first * TILE}px)`;
  $('lobbyShelf').classList.toggle('moreLeft', first > 0);
  $('lobbyShelf').classList.toggle('moreRight', first + visible < games.length);
}

// --- Drawing: the room, the couch, the pawns and the countdown --------------------------
const COUCH = { x: 330, w: 940, backY: 548, seatY: 655, arm: 46 };
const SEAT_W = (COUCH.w - COUCH.arm * 2) / 5;
const couchX = (i) => COUCH.x + COUCH.arm + SEAT_W * (i + 0.5);
const FLOOR_Y = 798;

let wallpaper = null;
function drawRoom(c) {
  // Wall: deep plum with a faint diamond paper; floor below with a rug.
  const g = c.createLinearGradient(0, 0, 0, 560);
  g.addColorStop(0, PLATFORM.plum800);
  g.addColorStop(1, PLATFORM.plum700);
  c.fillStyle = g;
  c.fillRect(0, 0, W, 560);
  if (!wallpaper) {
    const p = document.createElement('canvas');
    p.width = p.height = 64;
    const pc = p.getContext('2d');
    pc.strokeStyle = 'rgba(255,255,255,.035)';
    pc.lineWidth = 2;
    pc.beginPath();
    pc.moveTo(32, 0); pc.lineTo(64, 32); pc.lineTo(32, 64); pc.lineTo(0, 32); pc.closePath();
    pc.stroke();
    wallpaper = c.createPattern(p, 'repeat');
  }
  c.fillStyle = wallpaper;
  c.fillRect(0, 0, W, 560);
  c.fillStyle = PLATFORM.plum900;
  c.fillRect(0, 560, W, H - 560);
  c.fillStyle = 'rgba(0,0,0,.25)';
  c.fillRect(0, 556, W, 8);
  // rug
  c.save();
  c.beginPath();
  c.ellipse(800, 770, 690, 110, 0, 0, Math.PI * 2);
  c.fillStyle = PLATFORM.plum800;
  c.fill();
  c.setLineDash([16, 12]);
  c.lineWidth = 3;
  c.strokeStyle = rgba(PLATFORM.plum300, 0.35);
  c.beginPath();
  c.ellipse(800, 770, 650, 92, 0, 0, Math.PI * 2);
  c.stroke();
  c.restore();
}

const SOFA = '#d99a3a';
function drawCouch(c) {
  const { x, w, backY, seatY, arm } = COUCH;
  c.save();
  c.fillStyle = 'rgba(0,0,0,.3)';
  c.beginPath();
  c.ellipse(x + w / 2, seatY + 76, w / 2 + 20, 18, 0, 0, Math.PI * 2);
  c.fill();
  // back
  c.fillStyle = shade(SOFA, -0.12);
  c.beginPath();
  c.roundRect(x + arm - 10, backY, w - arm * 2 + 20, seatY - backY + 20, 26);
  c.fill();
  for (let i = 0; i < 5; i++) {
    c.fillStyle = SOFA;
    c.beginPath();
    c.roundRect(x + arm + SEAT_W * i + 6, backY + 10, SEAT_W - 12, seatY - backY - 6, 20);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,.12)';
    c.beginPath();
    c.roundRect(x + arm + SEAT_W * i + 14, backY + 16, SEAT_W - 28, 12, 6);
    c.fill();
  }
  // seat
  c.fillStyle = shade(SOFA, 0.08);
  c.beginPath();
  c.roundRect(x + arm - 4, seatY, w - arm * 2 + 8, 44, 14);
  c.fill();
  c.fillStyle = shade(SOFA, -0.25);
  c.beginPath();
  c.roundRect(x + arm - 4, seatY + 40, w - arm * 2 + 8, 30, 10);
  c.fill();
  // arms
  for (const ax of [x, x + w - arm]) {
    c.fillStyle = shade(SOFA, -0.05);
    c.beginPath();
    c.roundRect(ax, seatY - 50, arm, 120, 18);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,.14)';
    c.beginPath();
    c.roundRect(ax + 6, seatY - 44, arm - 12, 12, 6);
    c.fill();
  }
  // legs
  c.fillStyle = shade(SOFA, -0.6);
  for (const lx of [x + 20, x + w - 34]) c.fillRect(lx, seatY + 70, 14, 14);
  c.restore();
}

function cushion(c, x, y, col) {
  c.save();
  c.fillStyle = 'rgba(0,0,0,.3)';
  c.beginPath();
  c.ellipse(x, y + 10, 74, 16, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = shade(col, -0.35);
  c.beginPath();
  c.ellipse(x, y + 2, 70, 20, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = shade(col, -0.15);
  c.beginPath();
  c.ellipse(x, y - 6, 66, 18, 0, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** Bots are named "Ada (bot)"; on the couch the antenna says so, so the tag keeps just the name. */
export const shortName = (p, max = 10) => {
  const n = p.name.replace(/\s*\(bot\)$/, '');
  return n.length > max ? `${n.slice(0, max - 1)}…` : n;
};

/** Name tag: a pill in the seat colour with the mark and the name; a role word (watching, away) in a small chip by it. */
function tag(c, p, x, y, { role = '', dim = false, below = false } = {}) {
  const sp = withSeat(p);
  c.save();
  c.font = canvasFont('text', 22, 700);
  const name = shortName(p);
  const nw = c.measureText(name).width;
  const w = 12 + 22 + 6 + nw + 14;
  const h = 32;
  c.fillStyle = dim ? shade(p.color, -0.45) : p.color;
  c.beginPath();
  c.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = rgba(INK, 0.6);
  c.stroke();
  const ink = dim ? CREAM : INK;
  drawMark(c, sp.mark, x - w / 2 + 12 + 11, y, 8, ink, null);
  c.fillStyle = ink;
  c.textBaseline = 'middle';
  c.fillText(name, x - w / 2 + 12 + 22 + 6, y + 1);
  if (role) {
    c.font = canvasFont('text', 17, 700);
    const rw = c.measureText(role).width + 16;
    const ry = below ? y - h / 2 - 16 : y + h / 2 + 14;
    c.fillStyle = rgba(INK, 0.85);
    c.beginPath();
    c.roundRect(x - rw / 2, ry - 12, rw, 24, 12);
    c.fill();
    c.fillStyle = CREAM;
    c.textAlign = 'center';
    c.fillText(role, x, ry + 1);
  }
  c.restore();
}

export function drawLobby(now) {
  if (!phase || phase.phase !== 'lobby') return;
  const c = rctx;
  const t = now / 1000;
  drawRoom(c);
  drawCouch(c);
  const players = phase.players;
  const seats = phase.seats ? new Set(phase.seats) : null;
  const n = here(phase).length;
  const choosing = seats && seats.size < n;
  const counting = countdown && countdown.until > now;
  const spots = players.map((p, i) => (i < 5 ? { x: couchX(i), y: COUCH.seatY + 8, size: 112, row: 0 } : { x: couchX(i - 5), y: FLOOR_Y, size: 108, row: 1 }));
  // Floor cushions first (behind floor pawns), then couch pawns, then floor pawns in front.
  players.forEach((p, i) => spots[i].row === 1 && cushion(c, spots[i].x, spots[i].y, p.color));
  for (const row of [0, 1]) {
    players.forEach((p, i) => {
      const s = spots[i];
      if (s.row !== row) return;
      const since = (now - (arrived.get(p.id) ?? 0)) / 1000;
      const drop = since < 0.6 ? (1 - ease.out(seg(since, 0, 0.6))) * -260 : 0;
      const wav = (now - (waved.get(p.id) ?? -1e9)) / 1000;
      const watching = choosing && p.connected && !seats.has(p.id);
      let pose = 'idle';
      if (!p.connected) pose = 'away';
      else if (counting) pose = 'hop';
      else if (wav < 2) pose = 'wave';
      else if (since < 1.4) pose = 'hop';
      else if (phase.wants?.[p.id] === phase.gameId) pose = 'cheer';
      drawPawn(c, s.x, s.y + drop, s.size, withSeat(p), { pose, t: t + i * 0.37, host: p.id === phase.hostId, bot: p.bot, dim: watching || !p.connected ? 0.55 : 0, lift: 0 });
      const role = !p.connected ? 'away' : watching ? 'watching' : ''; // host has the crown, bots the antenna
      tag(c, p, s.x, row === 0 ? s.y - s.size - 30 : s.y + 32, { role, dim: watching || !p.connected, below: row === 1 });
    });
  }
  if (!players.length) {
    c.save();
    c.font = canvasFont('display', 44);
    c.fillStyle = rgba(CREAM, 0.55 + 0.25 * Math.sin(t * 2));
    c.textAlign = 'center';
    c.fillText('The couch is free. Scan to sit down!', 800, COUCH.seatY - 20);
    c.restore();
  }
  // Big cover, gently animated.
  if (phase.gameId) {
    const s = bigCover.width;
    bctx.clearRect(0, 0, s, s);
    drawCover(bctx, phase.gameId, s, s, t, { radius: s * 0.12, scene: true });
  }
  drawCountdown(now);
}

function drawCountdown(now) {
  const box = $('lobbyCountdown');
  if (!countdown) {
    box.classList.remove('show');
    return;
  }
  const left = Math.max(0, countdown.until - now);
  const nShow = Math.ceil(left / 1000);
  box.classList.add('show');
  const num = box.querySelector('b');
  if (String(nShow || 'Go!') !== num.textContent) {
    num.textContent = nShow || 'Go!';
    num.classList.remove('pop');
    void num.offsetWidth; // restart the pop animation
    num.classList.add('pop');
  }
  if (nShow !== lastCount && nShow > 0) {
    audio?.cue('countdown', nShow);
    lastCount = nShow;
  }
}
