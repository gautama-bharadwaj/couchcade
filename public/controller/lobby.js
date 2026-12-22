// The phone lobby: your pawn (tap to wave on the TV), the game shelf everyone can browse, "I want this"
// pins, and for the host: picking, who plays (when the game seats fewer than are here), bots and
// hold to start. Also the 3-2-1 every phone shows before a game, and the screen for players who watch.
//
// The host's taps pick the game (the TV follows). Everyone else's taps pin "I want this" on a game,
// which shows on the TV shelf; the host still decides.

import { holdButton } from './parts.js';
import { drawPawn, drawBadge } from '../kit/pawn.js';
import { withSeat } from '../kit/palette.js';
import { drawCover } from '../kit/covers.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const playerRange = (g) => (g.minPlayers === g.maxPlayers ? `${g.minPlayers}` : `${g.minPlayers}–${g.maxPlayers}`);
const here = (phase) => phase.players.filter((p) => p.connected);
const dpr = () => Math.min(2, window.devicePixelRatio || 1);

let browseTab = null; // a guest's own open tab (the host's follows the pick)
let tilesFor = ''; // which tab the tile grid was built for
const tiles = new Map();
let lastStartKey = '';

function canvasOf(w, h, cls) {
  const c = el('canvas', cls);
  c.width = Math.round(w * dpr());
  c.height = Math.round(h * dpr());
  c.style.width = `${w}px`;
  c.style.height = `${h}px`;
  const ctx = c.getContext('2d');
  ctx.scale(dpr(), dpr());
  return [c, ctx];
}

export function badge(p, size = 44) {
  const [c, ctx] = canvasOf(size, size, 'badge');
  drawBadge(ctx, size / 2, size / 2, size, withSeat(p), { host: p.host, bot: p.bot });
  return c;
}

function pin(p) {
  const s = el('span', 'pin', withSeat(p).glyph);
  s.style.background = p.color;
  return s;
}

/** How a game fits the room, in a few words. */
function fitText(g, n) {
  if (n < g.minPlayers) return `needs ${g.minPlayers}+`;
  if (n > g.maxPlayers) return `seats ${g.maxPlayers} · ${n - g.maxPlayers} watch`;
  return `fits all ${n}`;
}

// --- The big pawn: tap to wave -----------------------------------------------------------
let pawnCanvas = null;
let pawnCtx = null;
let waveAt = -1e9;
let pawnRaf = 0;
let pawnMe = null;

function animatePawn() {
  pawnRaf = 0;
  if (!pawnCanvas?.isConnected || !pawnMe) return;
  const t = performance.now() / 1000;
  const w = 150;
  const h = 150;
  pawnCtx.clearRect(0, 0, w, h);
  const waving = performance.now() - waveAt < 1600;
  drawPawn(pawnCtx, w / 2, h - 12, 118, pawnMe, { pose: waving ? 'wave' : 'idle', t, host: pawnMe.host, bot: false });
  pawnRaf = requestAnimationFrame(animatePawn);
}

// --- Lobby ---------------------------------------------------------------------------
export function renderPhoneLobby({ phase, me, cmd }) {
  const isHost = phase.hostId === me.id;
  const mine = phase.players.find((p) => p.id === me.id) ?? me;
  const self = withSeat({ ...mine, host: isHost });
  const host = phase.players.find((p) => p.id === phase.hostId);
  const n = here(phase).length;
  const sel = phase.games.find((g) => g.id === phase.gameId);

  // Header and pawn
  const head = $('lbHead');
  head.textContent = '';
  const who = el('div', 'who');
  who.append(el('b', '', mine.name), el('small', '', isHost ? 'You’re the host' : 'On the couch'));
  head.append(badge(self, 48), who);
  if (!pawnCanvas) {
    [pawnCanvas, pawnCtx] = canvasOf(150, 150, 'bigPawn');
    pawnCanvas.addEventListener('click', () => {
      waveAt = performance.now();
      cmd({ t: 'wave' });
      navigator.vibrate?.(30);
    });
    $('lbPawn').prepend(pawnCanvas);
  }
  pawnMe = self;
  if (!pawnRaf) pawnRaf = requestAnimationFrame(animatePawn);
  $('lbCouch').textContent = `${n} on the couch${host && !isHost ? ` · ${host.name} picks the game` : ''}`;

  // Up next: the pick everyone sees, and (for guests) "I want this" on it.
  const next = $('lbNext');
  next.textContent = '';
  if (sel) {
    const [c, ctx] = canvasOf(64, 64, 'cover');
    drawCover(ctx, sel.id, 64, 64, 0.6, { radius: 12, scene: false });
    const txt = el('div', 'txt');
    txt.append(el('small', '', isHost ? 'Your pick' : `${host?.name ?? 'The host'} is looking at`), el('b', '', sel.title), el('span', '', `${playerRange(sel)} players · ${fitText(sel, n)}`));
    next.append(c, txt);
    if (!isHost) {
      const wanted = phase.wants?.[me.id] === sel.id;
      const b = el('button', `want${wanted ? ' on' : ''}`, wanted ? '✓ I want this' : 'I want this');
      b.addEventListener('click', () => cmd({ t: 'want', gameId: sel.id }));
      next.append(b);
    }
  }

  renderShelf({ phase, me, cmd, isHost, n });
  renderWhoPlays({ phase, cmd, isHost, n, sel });

  // Host tools
  $('botRow').style.display = isHost ? 'flex' : 'none';
  $('removeBotBtn').disabled = !phase.players.some((p) => p.bot);
  $('addBotBtn').disabled = phase.players.length >= (phase.maxPlayers ?? 10);
  $('addBotBtn').textContent = phase.players.length >= (phase.maxPlayers ?? 10) ? 'Couch full' : '+ Add bot';

  // Hold to start (rebuilt only when what it says changes, so a hold in progress isn't cut off)
  const foot = $('lbStart');
  foot.style.display = isHost ? '' : 'none';
  if (isHost && sel) {
    const seats = phase.seats?.length ?? n;
    const problem = seats < sel.minPlayers ? (n > sel.maxPlayers ? `Choose who plays (seats ${playerRange(sel)})` : `Needs ${sel.minPlayers}+ players`) : seats > sel.maxPlayers ? `Choose who plays (seats ${playerRange(sel)})` : '';
    const key = `${sel.id}|${problem}|${seats}`;
    if (key !== lastStartKey || !foot.firstChild) {
      lastStartKey = key;
      foot.textContent = '';
      foot.append(holdButton('Hold to start', { sub: problem || `${sel.title} · ${seats < n ? `${seats} play, ${n - seats} watch` : `${seats} playing`}`, seconds: 1, disabled: !!problem, buzz: () => navigator.vibrate?.(40), onConfirm: () => cmd({ t: 'start', countdown: true }) }));
    }
  }
}

function renderShelf({ phase, cmd, isHost, me, n }) {
  const games = phase.games;
  const selTab = games.find((g) => g.id === phase.gameId)?.tab ?? phase.tabs[0]?.id;
  if (isHost || !browseTab) browseTab = selTab;
  const open = browseTab;

  const tabs = $('tabs');
  tabs.textContent = '';
  for (const t of phase.tabs) {
    const inTab = games.filter((g) => g.tab === t.id);
    if (!inTab.length) continue;
    const b = el('button', t.id === open ? 'on' : '');
    b.append(el('span', '', t.label), el('small', '', ` ${inTab.length}`));
    b.addEventListener('click', () => {
      if (isHost) {
        const id = inTab.some((g) => g.id === phase.gameId) ? phase.gameId : inTab[0].id;
        if (id !== phase.gameId) cmd({ t: 'select', gameId: id });
      } else {
        browseTab = t.id;
        renderShelf({ phase, cmd, isHost, me, n });
      }
    });
    tabs.append(b);
  }

  const list = $('gameList');
  if (tilesFor !== open) {
    tilesFor = open;
    list.textContent = '';
    tiles.clear();
    for (const g of games.filter((x) => x.tab === open)) {
      const b = el('button', 'tile');
      const [c, ctx] = canvasOf(150, 96, 'cover');
      drawCover(ctx, g.id, 150, 96, 0.6, { radius: 12, scene: true });
      const pins = el('div', 'pins');
      const t = el('div', 't', g.title);
      const m = el('div', 'm');
      b.append(c, pins, t, m);
      b.addEventListener('click', () => (b.dataset.host === '1' ? cmd({ t: 'select', gameId: g.id }) : cmd({ t: 'want', gameId: g.id })));
      list.append(b);
      tiles.set(g.id, { b, pins, m });
    }
  }
  for (const [id, tile] of tiles) {
    const g = games.find((x) => x.id === id);
    tile.b.dataset.host = isHost ? '1' : '0';
    tile.b.classList.toggle('sel', id === phase.gameId);
    tile.b.classList.toggle('wanted', phase.wants?.[me.id] === id);
    const short = n < g.minPlayers;
    tile.m.textContent = `${playerRange(g)} players · ${fitText(g, n)}`;
    tile.m.classList.toggle('short', short);
    tile.pins.textContent = '';
    for (const p of phase.players.filter((q) => phase.wants?.[q.id] === id)) tile.pins.append(pin(p));
  }
  $('lbShelfHint').textContent = isHost ? 'Tap a game to show it on the TV.' : 'Tap a game you’d like to play. Your pin shows on the TV.';
}

function renderWhoPlays({ phase, cmd, isHost, n, sel }) {
  const box = $('lbWho');
  const seats = new Set(phase.seats ?? []);
  if (!isHost || !sel || n <= sel.maxPlayers) {
    box.style.display = 'none';
    return;
  }
  const fresh = box.style.display === 'none' || box.dataset.game !== sel.id;
  box.style.display = '';
  box.dataset.game = sel.id;
  box.textContent = '';
  const h = el('div', 'h');
  h.append(el('b', '', 'Who plays?'), el('span', seats.size === sel.maxPlayers ? 'ok' : 'warn', `${seats.size} of ${sel.maxPlayers} picked`));
  box.append(h, el('p', '', `${sel.title} seats up to ${sel.maxPlayers}. Everyone else watches this one.`));
  const grid = el('div', 'grid');
  for (const p of here(phase)) {
    const on = seats.has(p.id);
    const b = el('button', on ? 'on' : '');
    b.append(badge(withSeat({ ...p, host: p.id === phase.hostId }), 30), el('span', 'n', p.name), el('span', 'tick', on ? '✓' : ''));
    b.addEventListener('click', () => cmd({ t: 'seat', id: p.id, play: !on }));
    grid.append(b);
  }
  box.append(grid);
  if (fresh) requestAnimationFrame(() => box.scrollIntoView({ block: 'center', behavior: 'smooth' })); // it sits under the shelf
}

// --- Countdown: the whole phone in your colour, counting down ---------------------------
let lastN = 0;
export function renderCountdown({ phase, me, cmd }) {
  const box = $('countdown');
  const cd = phase.phase === 'lobby' ? phase.countdown : null;
  if (!cd) {
    box.classList.remove('show');
    clearInterval(box._timer);
    box._timer = 0;
    lastN = 0;
    return;
  }
  const until = performance.now() + cd.msLeft;
  const sel = phase.games.find((g) => g.id === phase.gameId);
  const isHost = phase.hostId === me.id;
  const seats = phase.seats ?? [];
  const watching = seats.length && !seats.includes(me.id);
  box.classList.add('show');
  $('cdTitle').textContent = watching ? `${sel?.title ?? 'The game'} is starting. You’re watching this one.` : `${sel?.title ?? 'The game'} is starting`;
  $('cdCancel').style.display = isHost ? '' : 'none';
  $('cdCancel').onclick = () => cmd({ t: 'cancel' });
  const tick = () => {
    const left = Math.max(0, until - performance.now());
    const k = Math.ceil(left / 1000);
    $('cdNum').textContent = k || 'Go!';
    if (k !== lastN && k > 0) {
      lastN = k;
      navigator.vibrate?.(k === 1 ? 80 : 30);
    }
  };
  tick();
  clearInterval(box._timer);
  box._timer = setInterval(tick, 100);
}

// --- Watching a game the host left you out of ----------------------------------------
export function renderWatching({ phase }) {
  const sel = phase.games.find((g) => g.id === phase.gameId);
  $('watchTitle').textContent = `You’re watching ${sel?.title ?? 'this game'}`;
  const list = $('watchList');
  list.textContent = '';
  for (const p of phase.players.filter((q) => q.connected && !phase.watching.includes(q.id))) {
    const li = el('li');
    li.append(badge(withSeat({ ...p, host: p.id === phase.hostId }), 30), el('span', '', `${p.name} plays`));
    list.append(li);
  }
}
