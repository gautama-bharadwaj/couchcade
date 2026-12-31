// Phone controller. Screens follow the server's phase:
//   join → lobby (host picks + starts) → pad (joystick + the game's buttons) → results → lobby
// Turn-based games (controller.type 'screens') show the game's own screen instead of the pad;
// see "Phone screens" in server/games/index.js.
// Keeps a token in localStorage so a locked phone rejoins as the same player.
// On a server with rooms (online play), the room code comes from the QR code (/?room=BKTW) or is
// typed in, and is remembered too, so a reload lands back in the same room.
//
// Desktop testing: open http://localhost:3000 and use WASD / arrows to move,
// Space = A, Shift = B. Use different browsers/private windows for more players.

import * as keepAwake from './keepawake.js';
import { buildSketch, sketchBusy } from './sketch.js';
import { holdButton, buildTray, buildFan, buildSteppers } from './parts.js';
import { drawBadge } from '../kit/pawn.js';
import { withSeat } from '../kit/palette.js';
import { renderPhoneLobby, renderCountdown, renderWatching, closeNameSheet, nameSheetOpen } from './lobby.js';

const $ = (id) => document.getElementById(id);
const HEARTBEAT_HZ = 30; // resend the current input at least this often (keeps Wi-Fi awake too)
const STICK_MIN_MS = 15; // joystick moves are sent at most ~60/s; button changes go out at once
const PING_MS = 1000;
const STICK_RADIUS = 60; // px of knob travel for full deflection

const state = { x: 0, y: 0, a: false, b: false };
const keys = new Set();
let ws = null;
let joined = false;
let me = null; // {id, name, color}
let phase = null; // latest phase message

const cleanRoom = (v) => String(v ?? '').replace(/[^a-z]/gi, '').toUpperCase().slice(0, 4);
const urlRoom = cleanRoom(new URLSearchParams(location.search).get('room'));
if (urlRoom) localStorage.setItem('cc.room', urlRoom);
let room = urlRoom || localStorage.getItem('cc.room') || '';

$('name').value = localStorage.getItem('cc.name') ?? '';
$('room').value = room;
$('joinBtn').addEventListener('click', join);
$('name').addEventListener('keydown', (e) => e.key === 'Enter' && join());
$('room').addEventListener('keydown', (e) => e.key === 'Enter' && join());
$('room').addEventListener('input', () => ($('room').value = cleanRoom($('room').value)));
if (localStorage.getItem('cc.token')) join(); // auto-rejoin after reload
// A server with rooms asks for the code up front when the link didn't carry one.
fetch('/api/server')
  .then((r) => r.json())
  .then((info) => info.rooms && !room && askForRoom(''))
  .catch(() => {});

function askForRoom(message) {
  $('room').hidden = false;
  $('joinMsg').textContent = message;
}

function join() {
  localStorage.setItem('cc.name', $('name').value.trim());
  if (!$('room').hidden) {
    room = cleanRoom($('room').value);
    if (room.length !== 4) return void ($('joinMsg').textContent = 'Type the 4-letter room code shown on the TV.');
    localStorage.setItem('cc.room', room);
  }
  $('joinMsg').textContent = '';
  joined = true;
  connect();
}

function connect() {
  if (ws && ws.readyState === WebSocket.CONNECTING) return; // already on its way
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  $('conn').textContent = 'connecting…';
  setOffline(true);

  ws.onopen = () => {
    $('conn').textContent = '';
    setOffline(false);
    ws.send(JSON.stringify({ t: 'hello', role: 'player', name: localStorage.getItem('cc.name') ?? '', token: localStorage.getItem('cc.token'), room }));
    rtt = null;
  };

  ws.onmessage = (ev) => {
    lastHeardAt = performance.now();
    const msg = JSON.parse(ev.data);
    switch (msg.t) {
      case 'welcome':
        me = msg;
        localStorage.setItem('cc.token', msg.token);
        if (msg.room) localStorage.setItem('cc.room', msg.room);
        document.documentElement.style.setProperty('--accent', msg.color);
        // the seat colour for the turn flood (public/kit/kit.css); snow (seat 8) gets a frost gradient
        document.documentElement.style.setProperty('--pc', msg.color);
        document.documentElement.style.setProperty('--pf', msg.seat === 8 ? 'linear-gradient(160deg, #f6f8ff 0%, #dfe6f5 55%, #c9d3ea 100%)' : msg.color);
        $('who').textContent = msg.name;
        if (phase) render();
        break;
      case 'renamed':
        me.name = msg.name;
        localStorage.setItem('cc.name', msg.name);
        $('who').textContent = msg.name;
        closeNameSheet();
        break;
      case 'phase':
        phase = msg;
        if (msg.phase === 'lobby') keepAwake.stop();
        if (me) render();
        showWaiting();
        break;
      case 'you':
        $('hudStatus').textContent = msg.data.status ?? '';
        if (msg.data.screen !== undefined) renderScreen(msg.data.screen);
        for (const el of document.querySelectorAll('.btn[data-key="a"]')) el.classList.toggle('dim', msg.data.dashReady === false);
        // Arcade pads: out of the round goes night blue, holding the bomb goes charcoal (public/kit/kit.css).
        document.body.classList.toggle('k-out', !!msg.data.out);
        document.body.classList.toggle('k-hot', !!msg.data.hot);
        break;
      case 'pong':
        rtt = Math.round(performance.now() - msg.at);
        break;
      case 'noRoom':
        // A wrong code, or the room closed (nobody was in it for a while, or the server restarted).
        joined = false;
        me = null;
        room = '';
        localStorage.removeItem('cc.room');
        ws.close();
        setOffline(false);
        $('conn').textContent = '';
        show('join');
        $('room').value = '';
        askForRoom(msg.room ? `There's no room ${msg.room} right now. Check the code on the TV.` : 'Type the room code shown on the TV.');
        break;
      case 'error':
        if (!me) {
          // Refused before joining (too many tries): say why on the join screen and stop retrying.
          joined = false;
          ws.close();
          setOffline(false);
          show('join');
          $('joinMsg').textContent = msg.message;
          break;
        }
        if (nameSheetOpen()) return void ($('nameMsg').textContent = msg.message);
        $('lobbyMsg').textContent = msg.message;
        setTimeout(() => ($('lobbyMsg').textContent = ''), 3000);
        break;
      case 'full':
        $('joinMsg').textContent = `The game is full (${msg.max ?? 'all'} players). Try again later.`;
        joined = false;
        ws.close();
        break;
    }
  };

  ws.onclose = (ev) => {
    if (ev.code === 4000) return void ($('conn').textContent = 'opened on another tab/phone');
    if (!joined) return;
    $('conn').textContent = 'reconnecting…';
    setOffline(true);
    setTimeout(connect, 800);
  };
}

// While the connection is down, the screen is greyed out under a "Reconnecting…" banner, so taps
// aren't wasted on buttons that can't reach the server.
function setOffline(off) {
  document.body.classList.toggle('offline', off && joined);
}

// Back from a locked screen or another app. The old connection may still say "open" although it
// died while the phone slept (iPhones especially), and taps would vanish until the server's
// 5-second check noticed. So ask the server right away, and start a new connection if it
// doesn't answer quickly. The server gives the same seat back (the token), mid-game too.
let lastHeardAt = 0;
const WAKE_CHECK_MS = 1500;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !joined) return;
  if (ws?.readyState !== WebSocket.OPEN) return connect();
  const sock = ws;
  const askedAt = performance.now();
  sock.send(JSON.stringify({ t: 'ping', at: askedAt, rtt }));
  setTimeout(() => {
    if (ws !== sock || lastHeardAt >= askedAt) return; // it answered (or was replaced already)
    sock.onclose = sock.onmessage = null; // a dead socket can take long to report its close
    try {
      sock.close();
    } catch {}
    $('conn').textContent = 'reconnecting…';
    connect();
  }, WAKE_CHECK_MS);
});

// Every tap during a game keeps the screen awake (browsers only allow starting that from a tap),
// and in action games a tap also asks for full screen on Android (also tap-only).
document.addEventListener('pointerdown', () => {
  if (!joined || !phase || phase.phase === 'lobby') return;
  keepAwake.start();
  if (document.body.classList.contains('playing') && !document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {}); // iPhone has no page full screen; Add to Home Screen instead
  }
}, { capture: true, passive: true });

// Script errors go to the server log (a few per minute at most) so phone problems can be debugged
// without plugging the phone into a computer.
let errorsSent = 0;
setInterval(() => (errorsSent = 0), 60_000);
function reportError(message) {
  if (errorsSent++ >= 5) return;
  cmd({ t: 'clientError', message: `${String(message).slice(0, 400)} (${navigator.userAgent.slice(0, 80)})` });
}
window.addEventListener('error', (e) => reportError(`${e.message} at ${e.filename?.split('/').pop()}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => reportError(`unhandled rejection: ${e.reason?.stack ?? e.reason}`));

function cmd(obj) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
}

// --- Screens -------------------------------------------------------------------
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('active', s.id === id);
  document.body.classList.toggle('playing', id === 'pad');
  document.body.classList.toggle('screens', id === 'screen');
  if (id !== 'screen') document.body.classList.remove('k-turn', 'k-wait');
  if (id !== 'pad') document.body.classList.remove('k-out', 'k-hot');
}

function render() {
  const isHost = phase.hostId === me.id;
  document.body.classList.toggle('host', isHost);
  document.body.classList.toggle('hasRules', phase.phase === 'playing' && !!phase.rules?.length);
  if (phase.phase !== 'playing' || phase.intro) $('rulesSheet').classList.remove('show');

  renderCountdown({ phase, me, cmd });
  if (phase.phase !== 'lobby') {
    $('gameSheet').classList.remove('show');
    closeNameSheet();
  }
  const mine = phase.players.find((p) => p.id === me.id);
  if (mine) $('who').textContent = mine.name;
  if (phase.phase === 'lobby') {
    show('lobby');
    renderPhoneLobby({ phase, me, cmd });
  } else if (phase.phase === 'playing' && phase.watching?.includes(me.id)) {
    renderWatching({ phase });
    show('watch');
  } else if (phase.phase === 'playing' && phase.intro && phase.rules) {
    renderIntro(isHost);
    show('intro');
  } else if (phase.phase === 'playing' && phase.controller?.type === 'screens') {
    $('hudStatus').textContent = '';
    if (!document.getElementById('screen').classList.contains('active')) {
      lastScreen = null;
      $('screenBody').textContent = 'Starting…';
      $('screenFooter').textContent = '';
    }
    show('screen');
  } else if (phase.phase === 'playing') {
    buildButtons(phase.controller);
    $('hudStatus').textContent = '';
    show('pad');
  } else if (phase.phase === 'results') {
    renderResults(phase.results);
    show('results');
  }
}


function renderResults(results) {
  if (!results) return;
  $('resTitle').textContent = results.title;
  const list = $('resList');
  list.innerHTML = '';
  for (const s of results.standings) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="dot" style="background:${s.color}"></span><span></span><b>${s.score}</b>`;
    li.children[1].textContent = s.id === me.id ? `${s.name} (you)` : s.name;
    list.append(li);
  }
}

$('addBotBtn').addEventListener('click', () => cmd({ t: 'addBot' }));
$('removeBotBtn').addEventListener('click', () => cmd({ t: 'removeBot' }));
// Ending is for everyone and can't be undone (a long board game would be lost), so it takes a
// second tap: the first turns the button into a red "End for everyone?" for a few seconds.
let endArmedTimer = 0;
$('endBtn').addEventListener('click', () => {
  const btn = $('endBtn');
  if (!btn.classList.contains('armed')) {
    btn.classList.add('armed');
    btn.textContent = 'End for everyone?';
    clearTimeout(endArmedTimer);
    endArmedTimer = setTimeout(disarmEnd, 4000);
    return;
  }
  disarmEnd();
  cmd({ t: 'end' });
});
function disarmEnd() {
  clearTimeout(endArmedTimer);
  $('endBtn').classList.remove('armed');
  $('endBtn').textContent = 'End game';
}

// --- How to play ------------------------------------------------------------------
// The game is paused because a player's phone dropped (they may be reading this after rejoining).
// Everyone sees who and the countdown; the host can play on without them.
let waitUntil = 0;
let waitTimer = 0;
function showWaiting() {
  const w = phase?.phase === 'playing' && !phase.intro ? phase.waiting : null;
  const names = (w?.players ?? []).filter((id) => id !== me?.id).map((id) => phase.players.find((p) => p.id === id)?.name).filter(Boolean);
  $('waitBar').classList.toggle('show', names.length > 0);
  document.body.classList.toggle('waiting', names.length > 0);
  clearInterval(waitTimer);
  if (!names.length) return;
  waitUntil = performance.now() + w.msLeft;
  const who = names.length < 2 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  const tick = () => {
    const s = Math.max(0, Math.ceil((waitUntil - performance.now()) / 1000));
    $('waitText').innerHTML = `Waiting for <span></span> to reconnect · <b>${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</b>`;
    $('waitText').querySelector('span').textContent = who;
  };
  tick();
  waitTimer = setInterval(tick, 250);
}
$('waitSkip').addEventListener('click', () => cmd({ t: 'skipWait' }));

// While the TV plays a game's rules, every phone shows the same step; the host can step or skip.
function gameTitle() {
  return phase.games.find((g) => g.id === phase.gameId)?.title ?? '';
}

function renderIntro(isHost) {
  const { step } = phase.intro;
  const steps = phase.rules;
  const host = phase.players.find((p) => p.id === phase.hostId);
  $('introKicker').textContent = `How to play ${gameTitle()} · ${step + 1} of ${steps.length}`;
  $('introDots').innerHTML = steps.map((_, i) => `<i class="${i === step ? 'on' : i < step ? 'done' : ''}"></i>`).join('');
  $('introTitle').textContent = steps[step].title;
  $('introText').textContent = steps[step].text;
  $('introGuest').textContent = isHost ? '' : `Watch the TV. ${host?.name ?? 'The host'} can skip ahead.`;
  $('introHost').style.display = isHost ? '' : 'none';
  $('introBack').disabled = step === 0;
  $('introNext').textContent = step === steps.length - 1 ? 'Done ›' : 'Next ›';
}
$('introBack').addEventListener('click', () => cmd({ t: 'rules', do: 'back' }));
$('introNext').addEventListener('click', () => cmd({ t: 'rules', do: 'next' }));
$('introSkip').addEventListener('click', () => cmd({ t: 'rules', do: 'skip' }));

// Anyone can read the rules again mid-game on their own phone; the host can replay them on the TV.
$('rulesBtn').addEventListener('click', () => {
  if (!phase?.rules) return;
  $('rulesSheetTitle').textContent = `How to play ${gameTitle()}`;
  const list = $('rulesList');
  list.innerHTML = '';
  for (const r of phase.rules) {
    const li = document.createElement('li');
    li.append(Object.assign(document.createElement('b'), { textContent: r.title }), Object.assign(document.createElement('span'), { textContent: r.text }));
    list.append(li);
  }
  $('rulesSheet').classList.add('show');
});
$('rulesClose').addEventListener('click', () => $('rulesSheet').classList.remove('show'));
$('rulesTvBtn').addEventListener('click', () => cmd({ t: 'rules', do: 'show' }));

// --- Game screens (turn-based games) ---------------------------------------------
// Rebuilt only when the screen JSON changes, so a half-typed message survives the 10/s updates.
let lastScreen = null;
let lastRest = null;
let currentScreen = null;

// Drawn art (see "Drawn art" in server/games/index.js): a screen can name a module in public/art/
// (`screen.art`) that draws its icons, cards and map pieces on small canvases. Until it has loaded,
// or if it can't, the plain labels show instead.
const artMods = new Map(); // name -> module, null (failed) or a Promise (loading)
function artModule(name) {
  if (!name || !/^[a-z0-9-]+$/.test(name)) return null;
  const m = artMods.get(name);
  if (m === undefined) {
    artMods.set(name, import(`/art/${name}.js`).then(
      (mod) => {
        artMods.set(name, mod);
        lastScreen = null; // draw the screen again, now with pictures
        renderScreen(currentScreen);
      },
      (err) => {
        artMods.set(name, null);
        console.error('art failed to load', err);
      },
    ));
    return null;
  }
  return m instanceof Promise ? null : m;
}

/** A small canvas, w x h CSS pixels, drawn by fn(g) at the screen's pixel density. */
function artCanvas(w, h, fn, cls = 'art') {
  const c = document.createElement('canvas');
  const dpr = window.devicePixelRatio || 1;
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  c.style.width = `${w}px`;
  c.style.height = `${h}px`;
  c.className = cls;
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  try {
    fn(g);
  } catch (err) {
    console.error('art failed to draw', err);
  }
  return c;
}

/** A row of small icons (e.g. a cost), or null when there's no art for it. */
function iconStrip(art, names, size = 22, color) {
  if (!art?.drawNamed || !names?.length) return null;
  return artCanvas(names.length * (size + 4), size + 2, (g) => names.forEach((n, i) => art.drawNamed(g, n, size / 2 + 1 + i * (size + 4), size / 2 + 1, size, color)), 'art strip');
}
// The your-turn countdown (screen.timer = { left, limit }). It updates in place every second like the
// footer, warns in the last quarter (5–15 s), and goes red and pulses in the last 5 s, with a buzz
// at each step on phones that can vibrate.
let timerState = '';
function renderTimer(t) {
  const box = $('screenTimer');
  if (!t || !(t.limit > 0)) {
    box.hidden = true;
    timerState = '';
    return;
  }
  const left = Math.max(0, Math.ceil(t.left));
  const warnAt = Math.max(5, Math.min(15, Math.round(t.limit / 4)));
  const state = left <= 5 ? 'urgent' : left <= warnAt ? 'warn' : 'ok';
  if (state !== timerState && timerState) {
    if (state === 'warn') navigator.vibrate?.([60, 80, 60]);
    if (state === 'urgent') navigator.vibrate?.([120, 80, 120, 80, 120]);
  }
  timerState = state;
  box.hidden = false;
  box.className = state === 'ok' ? '' : state;
  box.querySelector('.t').textContent = left >= 60 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : `${left}s`;
  box.querySelector('.bar i').style.transform = `scaleX(${Math.min(1, left / t.limit)})`;
}

let dialDragging = false;
let pendingScreen;
/** A screen held back while a finger was down: show it now. */
function applyPendingScreen() {
  if (pendingScreen === undefined) return;
  const next = pendingScreen;
  pendingScreen = undefined;
  renderScreen(next);
}
let lastTitle = null;
function renderScreen(screen) {
  // The footer (often a countdown) updates in place, so ticking timers don't rebuild the
  // buttons under someone's thumb.
  $('screenFooter').textContent = screen?.footer ?? '';
  renderTimer(screen?.timer);
  const json = JSON.stringify(screen ? { ...screen, footer: undefined, timer: undefined } : null);
  currentScreen = screen;
  if (peeking) {
    if (screen?.secret) fillPeek();
    else endPeek();
  }
  // screen.mode: 'turn' floods the phone in your colour, 'wait' goes night blue (public/kit/kit.css)
  document.body.classList.toggle('k-turn', screen?.mode === 'turn');
  document.body.classList.toggle('k-wait', screen?.mode === 'wait');
  if (json === lastScreen) return;
  // A dial that's the only thing that changed (someone else moved, or the server echoed our own
  // needle) is redrawn in place, so a drag in progress isn't interrupted.
  const rest = JSON.stringify(screen ? { ...screen, footer: undefined, timer: undefined, dial: screen.dial ? { ...screen.dial, value: 0, crowd: 0, pins: 0 } : undefined } : null);
  if (screen?.dial && dialUpdate && rest === lastRest) {
    lastScreen = json;
    return dialUpdate(screen.dial);
  }
  // Never rebuild under a finger that's dragging a dial or drawing: wait until it lifts.
  if (dialDragging || sketchBusy()) return void (pendingScreen = screen);
  pendingScreen = undefined;
  lastScreen = json;
  lastRest = rest;
  // A gentle buzz when a new screen appears (your turn, a new night…). Android only.
  if (screen?.title && screen.title !== lastTitle) navigator.vibrate?.(35);
  lastTitle = screen?.title;
  const body = $('screenBody');
  const typed = body.querySelector('input')?.value ?? '';
  const typedKey = body.querySelector('input')?.dataset.key;
  body.innerHTML = '';
  $('screenFan').innerHTML = '';
  if (!screen) return;
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const art = artModule(screen.art);
  const wrap = el('div');
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:12px';
  body.append(wrap);

  if (screen.title) wrap.append(el('h2', '', screen.title));
  if (screen.tag) {
    const t = el('span', 'tag', screen.tag.label);
    if (screen.tag.color) t.style.background = screen.tag.color;
    wrap.append(t);
  }
  if (screen.secret) wrap.append(buildSecret(screen.secret, el, art));
  if (screen.swatch && art?.drawSwatch) {
    const w = Math.min(420, (body.clientWidth || 340) - 4);
    wrap.append(artCanvas(w, 104, (g) => art.drawSwatch(g, w, 104, screen.swatch.color, screen.swatch.label), 'art'));
  } else if (screen.swatch) {
    const sw = el('div', 'swatch');
    sw.style.background = screen.swatch.color;
    if (screen.swatch.label) sw.append(el('span', '', screen.swatch.label));
    wrap.append(sw);
  }
  if (screen.hero && art?.drawHero) wrap.append(buildHero(screen.hero, el, art)); // after tag/swatch
  for (const line of screen.lines ?? []) wrap.append(el('p', '', line));
  if (screen.strip?.length) {
    // A row of small read-only tiles: purses, or your dives by site.
    const strip = el('div', 'strip');
    strip.style.gridTemplateColumns = `repeat(${screen.strip.length}, 1fr)`;
    for (const it of screen.strip) {
      const tile = el('div', `stile${it.color ? ' tinted' : ''}${it.dim ? ' dim' : ''}`);
      if (it.color) tile.style.setProperty('--tile', it.color);
      const top = el('div', 'st');
      if (it.seat != null) top.append(artCanvas(20, 20, (g) => drawBadge(g, 10, 10, 19, withSeat({ seat: it.seat, color: it.seatColor }))));
      else if (it.art && art?.drawNamed) top.append(artCanvas(20, 20, (g) => art.drawNamed(g, it.art, 10, 10, 18, it.artColor)));
      top.append(el('span', '', it.label));
      tile.append(top);
      if (it.value != null) tile.append(el('div', 'sv', String(it.value)));
      if (it.sub) tile.append(el('div', 'ss', it.sub));
      strip.append(tile);
    }
    wrap.append(strip);
  }
  const parts = { act, art, artCanvas, width: (body.clientWidth || 340) + 32 };
  if (screen.tally) wrap.append(screen.tally.look === 'steppers' ? buildSteppers(screen.tally, parts) : buildTally(screen.tally, el, art));
  if (screen.tray) wrap.append(buildTray(screen.tray, parts));

  if (screen.cards?.length) wrap.append(buildCards(screen.cards, el, art));

  if (screen.sketch) {
    const width = (body.clientWidth || 340) - 4;
    wrap.append(buildSketch(screen.sketch, { el, width, send: (key, value) => cmd({ t: 'act', key, value }), release: applyPendingScreen }));
  }

  if (screen.dial) wrap.append(buildDial(screen.dial, el, art));
  else dialUpdate = dialNudge = null;

  if (screen.choose) {
    const { key, options = [], selected, locked, cols, big } = screen.choose;
    const opts = el('div', `opts${cols === 2 ? ' cols2' : ''}${big ? ' big' : ''}`);
    for (const o of options) {
      const b = el('button', `opt${o.id === selected ? ' sel' : ''}${locked ? ' locked' : ''}`);
      b.disabled = !!o.disabled;
      if (big && o.color) b.style.setProperty('--tile', o.color);
      if (o.seat != null) b.append(artCanvas(36, 36, (g) => drawBadge(g, 18, 18, 34, withSeat({ seat: o.seat, color: o.seatColor }))));
      else if (art?.drawNamed && o.art) b.append(artCanvas(big ? 56 : 44, big ? 56 : 44, (g) => art.drawNamed(g, o.art, big ? 28 : 22, big ? 28 : 22, big ? 52 : 40, o.artColor)));
      else if (o.color) b.append(Object.assign(el('span', 'dot'), { style: `background:${o.color}` }));
      const txt = el('div');
      txt.append(el('div', 't', o.label));
      const strip = iconStrip(art, o.costs, 22);
      if (strip) txt.append(strip);
      if (o.sub) txt.append(el('div', 'd', o.sub));
      b.append(txt);
      if (!locked) b.addEventListener('click', () => act(key, o.id));
      opts.append(b);
    }
    wrap.append(opts);
  }

  // One hand, or several titled rows of them (a market and your own cards, say).
  for (const h of screen.hands ?? (screen.hand ? [screen.hand] : [])) {
    const { key, cards = [] } = h;
    if (h.title) {
      const t = el('div', 'htitle', h.title);
      if (h.note) t.append(el('span', '', h.note));
      wrap.append(t);
    }
    const hand = el('div', `hand${h.cols ? ' cols' : ''}${h.locked ? ' locked' : ''}${h.lift ? ' lift' : ''}`);
    // cols = a fixed grid: the cards grow to fill the width (up to 96 px wide).
    let cw = 64;
    let ch = 92;
    if (h.cols) {
      hand.style.gridTemplateColumns = `repeat(${h.cols}, 1fr)`;
      cw = Math.min(96, Math.floor(((body.clientWidth || 340) - 20 - 8 * (h.cols - 1)) / h.cols));
      ch = Math.round(cw * 1.44);
    }
    for (const c of cards) {
      const drawn = !!(art?.drawHandCard && c.art);
      const b = el('button', `pcard${drawn ? ' drawn' : c.color ? '' : ' wild'}${c.dim ? ' dim' : ''}${c.selected ? ' sel' : ''}`);
      if (drawn) {
        // An illustrated card from the art module; the label stays for screen readers.
        b.setAttribute('aria-label', c.small ? `${c.label} ${c.small}` : c.label);
        if (h.cols) b.style.cssText = `width:${cw}px;height:${ch}px`;
        b.append(artCanvas(cw, ch, (g) => art.drawHandCard(g, c, cw, ch)));
      } else {
        if (c.color) b.style.setProperty('--card', c.color);
        b.append(document.createTextNode(c.label));
        if (c.small) b.append(el('small', '', c.small));
      }
      b.disabled = c.playable === false;
      b.addEventListener('click', () => act(key, c.id));
      hand.append(b);
    }
    wrap.append(hand);
  }

  if (screen.input) {
    const { key, placeholder = '', maxLength = 80, submitLabel = 'Send' } = screen.input;
    const row = el('div', 'row');
    const input = el('input');
    input.dataset.key = key;
    input.placeholder = placeholder;
    input.maxLength = maxLength;
    if (typedKey === key) input.value = typed;
    const go = el('button', 'primary', submitLabel);
    const submit = () => {
      const v = input.value.trim();
      if (!v) return;
      act(key, v);
      input.value = '';
    };
    go.addEventListener('click', submit);
    input.addEventListener('keydown', (e) => e.key === 'Enter' && submit());
    row.append(input, go);
    wrap.append(row);
  }

  if (screen.hexmap) wrap.append(buildHexmap(screen.hexmap, el, art));
  if (screen.netmap) wrap.append(buildNetmap(screen.netmap, el, art));
  if (screen.grid) {
    const { key, cols = 5, cells = [], locked } = screen.grid;
    const grid = el('div', `grid${locked ? ' locked' : ''}`);
    const cellArts = [];
    grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
    for (const c of cells) {
      const b = el('button', `gcell${c.dim ? ' dim' : ''}${c.ring ? ' ring' : ''}`);
      b.style.background = c.color ?? '';
      if (c.ink) b.style.color = c.ink;
      if (c.ring) b.style.outlineColor = c.ring;
      if (c.art && art?.drawCell) {
        // drawn tile behind the word, sized once the grid is laid out
        b.classList.add('drawn');
        const cv = el('canvas', 'cellArt');
        cellArts.push([cv, c]);
        b.append(cv);
      }
      const label = el('span', 'w', c.label);
      if (c.label?.length > 6) label.style.fontSize = `${Math.max(0.46, 0.78 - (c.label.length - 6) * 0.06)}rem`;
      b.append(label);
      if (c.mark) b.append(el('span', 'm', c.mark));
      if (c.dots?.length) {
        const dots = el('span', 'dots');
        for (const color of c.dots) dots.append(Object.assign(el('i'), { style: `background:${color}` }));
        b.append(dots);
      }
      b.disabled = !!c.disabled;
      if (!locked && !c.disabled) b.addEventListener('click', () => act(key, c.id));
      grid.append(b);
    }
    wrap.append(grid);
    if (cellArts.length) {
      requestAnimationFrame(() => {
        const dpr = window.devicePixelRatio || 1;
        for (const [cv, c] of cellArts) {
          const w = cv.parentElement?.clientWidth || 60;
          const h = cv.parentElement?.clientHeight || 54;
          cv.width = Math.round(w * dpr);
          cv.height = Math.round(h * dpr);
          const g = cv.getContext('2d');
          g.scale(dpr, dpr);
          try {
            art.drawCell(g, c.art, w, h, c);
          } catch (err) {
            console.error('art failed to draw', err);
          }
        }
      });
    }
  }

  if (screen.wheel) wrap.append(buildWheel(screen.wheel, el, art));
  else wheelNudge = null;

  if (screen.buzzer) wrap.append(buildBuzzer(screen.buzzer, el));

  if (screen.hint) wrap.append(el('div', 'hint', screen.hint));
  if (screen.banner) wrap.append(el('div', `k-banner${screen.banner.hot ? ' hot' : ''}`, screen.banner.label));
  if (screen.actions?.length) {
    const acts = el('div', `acts${screen.actionsRow && screen.actions.length > 1 ? ' row2' : ''}`);
    for (const a of screen.actions) {
      if (a.hold) {
        const seconds = typeof a.hold === 'number' ? a.hold : 0.8;
        acts.append(holdButton(a.label, { sub: a.sub, seconds, disabled: a.disabled, onConfirm: () => act(a.key), buzz: () => navigator.vibrate?.(30) }));
        continue;
      }
      const b = el('button', a.style === 'secondary' ? 'secondaryBtn' : 'primary', a.label);
      b.disabled = !!a.disabled;
      b.addEventListener('click', () => act(a.key));
      acts.append(b);
    }
    wrap.append(acts);
  }

  // The hand fan sits along the bottom edge, under everything else (even the footer), and stays
  // there while a long screen scrolls.
  if (screen.fan) $('screenFan').append(buildFan(screen.fan, parts));
}

// One giant round button (screen.buzzer) for games that are a race to tap. It fires the moment a
// finger lands (pointerdown), not on release like other buttons, and Space presses it too.
function buildBuzzer(bz, el) {
  const b = el('button', 'k-buzzer');
  b.append(el('span', 'l', bz.label ?? 'Tap!'));
  if (bz.sub) b.append(el('small', '', bz.sub));
  b.disabled = !!bz.locked;
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (b.disabled) return;
    b.classList.add('hit');
    act(bz.key);
  });
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  return b;
}

// Read-only info tiles (screen.cards, and the notes inside a secret).
function buildCards(list, el, art) {
  const cards = el('div', 'cards');
  for (const c of list) {
    const card = el('div', 'card');
    if (c.color) card.style.borderLeftColor = c.color;
    const body = el('div');
    body.append(el('div', 't', c.label));
    const strip = iconStrip(art, c.icons, 24);
    if (strip) body.append(strip);
    if (c.sub) body.append(el('div', 'd', c.sub));
    if (art?.drawNamed && c.art) {
      card.classList.add('withArt');
      card.append(artCanvas(40, 40, (g) => art.drawNamed(g, c.art, 20, 20, 36, c.artColor)));
    }
    card.append(body);
    cards.append(card);
  }
  return cards;
}

// Hold to peek (screen.secret): a face-down card that looks the same on every phone. While a finger
// (or the H key) holds it, a sheet over the whole screen shows what's inside (a role card, what you
// know, private notes); letting go hides it again. Hidden-role games put everything private here, so
// a glance at a neighbour's phone never gives a role away.
let peeking = false;
let peekShown = null;
const mkEl = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
function fillPeek() {
  const sheet = $('peek');
  const secret = peeking ? currentScreen?.secret : null;
  const art = secret ? artModule(currentScreen.art) : null;
  const json = secret ? JSON.stringify(secret) + !!art : null; // redraw once the art has loaded
  if (json === peekShown) return;
  peekShown = json;
  sheet.innerHTML = '';
  sheet.hidden = !secret;
  if (!secret) return;
  const lines = secret.lines ?? [];
  const cards = secret.cards ?? [];
  if (secret.title) sheet.append(mkEl('h2', '', secret.title));
  if (secret.hero && art?.drawHero) sheet.append(buildHero({ ...secret.hero, flip: false, small: lines.length + cards.length > 3 }, mkEl, art));
  for (const line of lines) sheet.append(mkEl('p', '', line));
  if (cards.length) sheet.append(buildCards(cards, mkEl, art));
  sheet.append(mkEl('div', 'peekHint', 'Let go to hide it'));
}
function startPeek() {
  if (peeking || !currentScreen?.secret) return;
  peeking = true;
  navigator.vibrate?.(20);
  fillPeek();
}
function endPeek() {
  if (!peeking) return;
  peeking = false;
  fillPeek();
}
for (const ev of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(ev, endPeek);
document.addEventListener('visibilitychange', endPeek);

function buildSecret(secret, el, art) {
  const box = el('button', 'secret');
  box.type = 'button';
  box.setAttribute('aria-label', `${secret.label ?? 'Your secret'}: press and hold to peek`);
  if (art?.drawHeroBack) box.append(artCanvas(48, 68, (g) => art.drawHeroBack(g, 24, 34, 44, 64), 'art back'));
  const txt = el('div');
  txt.append(el('div', 't', secret.hold ?? 'Hold to peek'));
  txt.append(el('div', 'd', secret.label ?? 'Your secret card'));
  box.append(txt);
  box.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    startPeek();
  });
  box.addEventListener('contextmenu', (e) => e.preventDefault());
  return box;
}

// A big illustrated card (see "hero" in server/games/index.js), e.g. a secret role. With `flip` it
// turns over from its back the first time it shows (not again when the screen redraws).
const heroesSeen = new Set();
function buildHero(h, el, art) {
  const small = !!h.small;
  const w = small ? 120 : 210;
  const ht = Math.round(w * 1.42);
  const box = el('div', `hero${small ? ' small' : ''}`);
  box.style.width = `${w}px`;
  box.style.height = `${ht}px`;
  const front = artCanvas(w, ht, (g) => art.drawHero(g, h.art, w / 2, ht / 2, w - 6, ht - 6), 'art face');
  box.append(front);
  const seenKey = h.key ?? h.art;
  if (h.flip && art.drawHeroBack && !heroesSeen.has(seenKey)) {
    const back = artCanvas(w, ht, (g) => art.drawHeroBack(g, w / 2, ht / 2, w - 6, ht - 6), 'art back');
    box.append(back);
    box.classList.add('flipping');
    navigator.vibrate?.([30, 60, 30]);
  }
  heroesSeen.add(seenKey);
  return box;
}

// Counters (see "tally" in server/games/index.js): groups of resource-style chips, each with
// − and + buttons unless locked. Sends { key, value: 'group:row:+' } (or '-').
// With drawn art, a row's `art` draws its icon, and a locked tally shows illustrated cards.
function buildTally(t, el, art) {
  const { key, groups = [], locked = false } = t;
  const box = el('div', 'tally');
  for (const g of groups) {
    if (g.title) box.append(el('div', 'tt', g.title));
    const row = el('div', 'trow');
    for (const r of g.rows ?? []) {
      if (locked && r.art && art?.drawCard) {
        const cell = el('div', `tcard${r.value ? '' : ' zero'}`);
        cell.append(artCanvas(60, 84, (c) => art.drawCard(c, r.art, 30, 42, 54, 78, r.value ?? 0)));
        if (r.sub) cell.append(el('small', '', r.sub));
        row.append(cell);
        continue;
      }
      const cell = el('div', `tcell${r.value ? '' : ' zero'}`);
      if (r.color) cell.style.setProperty('--c', r.color);
      const mk = (dir, label, disabled) => {
        const b = el('button', 'tbtn', label);
        b.disabled = disabled;
        b.addEventListener('click', () => act(key, `${g.id}:${r.id}:${dir}`));
        return b;
      };
      if (!locked) cell.append(mk('+', '+', r.max != null && r.value >= r.max));
      const face = el('div', 'tface');
      if (r.art && art?.drawNamed) face.append(artCanvas(32, 32, (c) => art.drawNamed(c, r.art, 16, 16, 30)), el('b', '', String(r.value ?? 0)));
      else face.append(el('span', 'ti', r.label), el('b', '', String(r.value ?? 0)));
      if (r.sub) face.append(el('small', '', r.sub));
      cell.append(face);
      if (!locked) cell.append(mk('-', '−', !r.value));
      row.append(cell);
    }
    box.append(row);
  }
  return box;
}

// Hex map (see "hexmap" in server/games/index.js): pointy-top hexes of radius 1 in map units,
// fitted to the screen width. Tap near a glowing spot to pick it; the pick is drawn at once and
// sent as { key, value: spot.id }, and the server echoes it back as `selected`.
// With drawn art (tiles carrying `art`, and an art module with map hooks) the island is pictures.
function buildHexmap(m, el, art) {
  const { key, tiles = [], roads = [], buildings = [], harbors = [], spots = [], locked = false } = m;
  let sel = m.selected ?? null;
  const box = el('div', 'hexmap');
  const canvas = el('canvas');
  const xs = [...tiles.map((t) => t.x), ...harbors.map((h) => h.x)];
  const ys = [...tiles.map((t) => t.y), ...harbors.map((h) => h.y)];
  const minX = Math.min(...xs) - 1.05, maxX = Math.max(...xs) + 1.05;
  const minY = Math.min(...ys) - 1.1, maxY = Math.max(...ys) + 1.1;
  const W = Math.min(520, (document.getElementById('screenBody').clientWidth || 340) - 2);
  const k = W / (maxX - minX);
  const H = Math.round((maxY - minY) * k);
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  const X = (x) => (x - minX) * k;
  const Y = (y) => (y - minY) * k;
  const g = canvas.getContext('2d');
  const font = (px, w = 800) => `${w} ${Math.round(px)}px system-ui, sans-serif`;
  const pics = !!(art?.mapTile && tiles.some((t) => t.art));
  // The tiles' pictures don't change while this map is up: draw them once.
  let tileLayer = null;
  if (pics) {
    tileLayer = document.createElement('canvas');
    tileLayer.width = canvas.width;
    tileLayer.height = canvas.height;
    const tg = tileLayer.getContext('2d');
    tg.scale(dpr, dpr);
    tiles.forEach((t, i) => {
      try {
        art.mapTile(tg, t.art, X(t.x), Y(t.y), k * 0.97, i + 1);
      } catch (err) {
        console.error('map art failed', err);
      }
    });
  }

  function hex(x, y, r) {
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = ((-90 + 60 * i) * Math.PI) / 180;
      const px = X(x) + Math.cos(a) * r * k;
      const py = Y(y) + Math.sin(a) * r * k;
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.closePath();
  }
  // A number disc; with `dots`, the number moves up and a row of dots sits under it.
  function numberToken(x, y, r, t, ink, hotInk, weight, family) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = '#fbf3df';
    g.fill();
    g.lineWidth = Math.max(1.5, r * 0.1);
    g.strokeStyle = '#5a4020';
    g.stroke();
    const dots = Math.min(5, t.dots ?? 0);
    g.fillStyle = t.hot ? hotInk : ink;
    g.font = `${weight} ${Math.round(r * (dots ? 1.02 : 1.15))}px ${family}`;
    g.fillText(String(t.num), x, y + 1 - (dots ? r * 0.2 : 0));
    const dr = Math.max(1.3, r * 0.12);
    const step = Math.max(dr * 2.4, r * 0.29);
    for (let d = 0; d < dots; d++) {
      g.beginPath();
      g.arc(x + (d - (dots - 1) / 2) * step, y + r * 0.58, dr, 0, Math.PI * 2);
      g.fill();
    }
  }
  function draw() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#123b5c';
    g.fillRect(0, 0, W, H);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const h of harbors) {
      if (pics && h.art && art.mapHarbor) {
        art.mapHarbor(g, X(h.x), Y(h.y), k, h.art);
        continue;
      }
      g.fillStyle = '#e8eef8';
      g.font = font(k * 0.3);
      g.fillText(h.label, X(h.x), Y(h.y));
    }
    if (pics) {
      g.drawImage(tileLayer, 0, 0, W, H);
      for (const t of tiles) {
        if (t.num && art.mapNumber) art.mapNumber(g, X(t.x), Y(t.y) + k * 0.3, k * 0.34, t);
        else if (t.num) numberToken(X(t.x), Y(t.y) + k * 0.3, k * 0.34, t, '#2a1d10', '#c8261f', '900', 'Georgia, serif');
        if (t.dim) {
          if (art.mapCover) art.mapCover(g, X(t.x), Y(t.y), k);
          else {
            hex(t.x, t.y, 0.98);
            g.fillStyle = 'rgba(40,40,48,.72)';
            g.fill();
          }
        }
      }
    }
    for (const t of pics ? [] : tiles) {
      hex(t.x, t.y, 0.98);
      g.fillStyle = t.color;
      g.fill();
      g.font = font(k * 0.42, 400);
      g.globalAlpha = t.num ? 0.9 : 1;
      g.fillText(t.label ?? '', X(t.x), Y(t.y) - (t.num ? k * 0.28 : 0));
      g.globalAlpha = 1;
      if (t.num) numberToken(X(t.x), Y(t.y) + k * 0.25, k * 0.3, t, '#1b1f2a', '#d6302a', '800', 'system-ui, sans-serif');
      if (t.dim) {
        hex(t.x, t.y, 0.98);
        g.fillStyle = 'rgba(40,40,48,.72)';
        g.fill();
        g.font = font(k * 0.5, 400);
        g.fillText('☁️', X(t.x), Y(t.y));
      }
    }
    g.lineCap = 'round';
    for (const r of roads) {
      if (pics && art.mapRoad) {
        art.mapRoad(g, X(r.x1), Y(r.y1), X(r.x2), Y(r.y2), r.color, k);
        continue;
      }
      g.beginPath();
      g.moveTo(X(r.x1), Y(r.y1));
      g.lineTo(X(r.x2), Y(r.y2));
      g.lineWidth = Math.max(4, k * 0.16);
      g.strokeStyle = '#0d0f14';
      g.stroke();
      g.lineWidth = Math.max(2.5, k * 0.1);
      g.strokeStyle = r.color;
      g.stroke();
    }
    for (const b of buildings) {
      if (pics && b.art && art.mapPiece) {
        art.mapPiece(g, b.art, X(b.x), Y(b.y), k, b.color);
        continue;
      }
      const r = k * (b.kind === 'tower' ? 0.26 : 0.19);
      g.beginPath();
      if (b.kind === 'tower') g.rect(X(b.x) - r * 0.7, Y(b.y) - r, r * 1.4, r * 2);
      else g.arc(X(b.x), Y(b.y), r, 0, Math.PI * 2);
      g.fillStyle = b.color;
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = '#0d0f14';
      g.stroke();
    }
    // Choices glow soft white; your pick is solid white with a dark outline (never a player colour).
    for (const s of spots) {
      const on = s.id === sel;
      if (s.tile) {
        hex(s.x, s.y, 0.86);
        g.lineWidth = on ? 6 : 2;
        g.strokeStyle = on ? '#fff' : 'rgba(255,255,255,.75)';
        g.stroke();
      } else if (s.x1 != null) {
        g.beginPath();
        g.moveTo(X(s.x1 + (s.x2 - s.x1) * 0.2), Y(s.y1 + (s.y2 - s.y1) * 0.2));
        g.lineTo(X(s.x1 + (s.x2 - s.x1) * 0.8), Y(s.y1 + (s.y2 - s.y1) * 0.8));
        if (on || pics) {
          g.lineWidth = on ? k * 0.26 : k * 0.17;
          g.strokeStyle = on ? '#0d0f14' : 'rgba(13,15,20,.55)';
          g.stroke();
        }
        g.lineWidth = on ? k * 0.16 : k * 0.1;
        g.strokeStyle = on ? '#fff' : pics ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.6)';
        g.stroke();
      } else {
        g.beginPath();
        g.arc(X(s.x), Y(s.y), k * (on ? 0.24 : 0.15), 0, Math.PI * 2);
        g.fillStyle = on ? '#fff' : 'rgba(255,255,255,.3)';
        g.fill();
        g.lineWidth = on ? 4 : 2;
        g.strokeStyle = on ? '#0d0f14' : 'rgba(255,255,255,.95)';
        g.stroke();
      }
    }
  }
  if (!locked && spots.length) {
    canvas.addEventListener('pointerdown', (e) => {
      const b = canvas.getBoundingClientRect();
      const x = (e.clientX - b.left) / k + minX;
      const y = (e.clientY - b.top) / k + minY;
      let best = null;
      let bd = 0.75;
      for (const s of spots) {
        const d = Math.hypot(s.x - x, s.y - y);
        if (d < bd) [best, bd] = [s, d];
      }
      if (!best || best.id === sel) return;
      sel = best.id;
      draw();
      act(key, best.id);
    });
  }
  draw();
  box.append(canvas);
  return box;
}

// Network map (see "netmap" in server/games/index.js): stations joined by routes, fitted to the
// screen width. Tap near a route to pick it; the pick is drawn at once and sent as
// { key, value: link.id }, and the server echoes it back as `selected`. With an art module that
// has the net* hooks, the map is pictures; otherwise plain lines and dots.
function buildNetmap(m, el, art) {
  const { key, nodes = [], links = [], spots = [], locked = false } = m;
  let sel = m.selected ?? null;
  const box = el('div', 'netmap');
  const canvas = el('canvas');
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const pad = 46;
  const minX = Math.min(...nodes.map((n) => n.x)) - pad, maxX = Math.max(...nodes.map((n) => n.x)) + pad;
  const minY = Math.min(...nodes.map((n) => n.y)) - pad * 0.8, maxY = Math.max(...nodes.map((n) => n.y)) + pad * 0.8;
  const W = Math.min(560, (document.getElementById('screenBody').clientWidth || 340) - 2);
  const k = W / (maxX - minX);
  const H = Math.round((maxY - minY) * k);
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  const X = (x) => (x - minX) * k;
  const Y = (y) => (y - minY) * k;
  const g = canvas.getContext('2d');
  const pics = !!(art?.netLink && art?.netNode);
  const tappable = new Set(locked ? [] : spots);
  const ends = (l) => {
    const a = byId.get(l.a);
    const b = byId.get(l.b);
    return a && b ? [X(a.x), Y(a.y), X(b.x), Y(b.y)] : null;
  };
  // The backdrop doesn't change while this map is up: draw it once.
  let back = null;
  if (pics && art.netBackdrop) {
    back = document.createElement('canvas');
    back.width = canvas.width;
    back.height = canvas.height;
    const bg = back.getContext('2d');
    bg.scale(dpr, dpr);
    try {
      art.netBackdrop(bg, X, Y, k, W, H);
    } catch (err) {
      console.error('map art failed', err);
    }
  }
  function draw() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (back) g.drawImage(back, 0, 0, W, H);
    else {
      g.fillStyle = '#1b2233';
      g.fillRect(0, 0, W, H);
    }
    for (const l of links) {
      const e = ends(l);
      if (!e) continue;
      const on = l.id === sel;
      if (pics) {
        try {
          art.netLink(g, ...e, l, k, on);
        } catch (err) {
          console.error('map art failed', err);
        }
        continue;
      }
      const [x1, y1, x2, y2] = e;
      const off = (l.lane ?? 0) * 3;
      const d = Math.hypot(x2 - x1, y2 - y1) || 1;
      const ox = (-(y2 - y1) / d) * off;
      const oy = ((x2 - x1) / d) * off;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x1 + ox, y1 + oy);
      g.lineTo(x2 + ox, y2 + oy);
      if (on || l.hot) {
        g.lineWidth = on ? 9 : 6;
        g.strokeStyle = on ? '#fff' : 'rgba(255,255,255,.6)';
        g.stroke();
      }
      g.lineWidth = l.owner ? 5 : 3;
      g.setLineDash(l.owner ? [] : [Math.max(3, d / Math.max(1, l.len) - 3), 3]);
      g.strokeStyle = l.owner ?? l.color ?? '#9a9a9a';
      g.stroke();
      g.setLineDash([]);
    }
    for (const n of nodes) {
      if (pics) art.netNode(g, X(n.x), Y(n.y), n, k);
      else {
        if (n.ring) {
          g.beginPath();
          g.arc(X(n.x), Y(n.y), 7, 0, Math.PI * 2);
          g.strokeStyle = n.ring;
          g.lineWidth = 2;
          g.stroke();
        }
        g.beginPath();
        g.arc(X(n.x), Y(n.y), 3.5, 0, Math.PI * 2);
        g.fillStyle = '#f2f4f8';
        g.fill();
      }
    }
    for (const n of nodes) {
      if (pics && art.netLabel) art.netLabel(g, X(n.x), Y(n.y), n, k);
      else {
        g.font = '700 9px system-ui, sans-serif';
        g.fillStyle = '#d5d9e4';
        g.textAlign = 'center';
        g.textBaseline = 'top';
        g.fillText(n.label ?? '', X(n.x), Y(n.y) + 5);
      }
    }
  }
  if (tappable.size) {
    canvas.addEventListener('pointerdown', (e) => {
      const b = canvas.getBoundingClientRect();
      const px = e.clientX - b.left;
      const py = e.clientY - b.top;
      // The nearest tappable route (distance to its middle stretch), within a finger's width.
      let best = null;
      let bd = 22;
      for (const l of links) {
        if (!tappable.has(l.id)) continue;
        const [x1, y1, x2, y2] = ends(l) ?? [];
        if (x1 == null) continue;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len2 = dx * dx + dy * dy || 1;
        const t = Math.max(0.1, Math.min(0.9, ((px - x1) * dx + (py - y1) * dy) / len2));
        const off = (l.lane ?? 0) * 9.5 * k;
        const d = Math.hypot(x1 + dx * t - (dy / Math.sqrt(len2)) * off - px, y1 + dy * t + (dx / Math.sqrt(len2)) * off - py);
        if (d < bd) [best, bd] = [l, d];
      }
      if (!best || best.id === sel) return;
      sel = best.id;
      draw();
      act(key, best.id);
    });
  }
  draw();
  box.append(canvas);
  return box;
}

// Color wheel (see "wheel" in server/games/index.js): rings from the middle out, hue spokes
// clockwise from the top. Tap a swatch or nudge with the buttons / arrow keys; the pick is drawn
// at once and sent to the server, which echoes it back as `selected`.
let wheelNudge = null; // (dHue, dRing) for the arrow keys, while a wheel can be picked from
function buildWheel(w, el, art) {
  const { key, hues, rings, colors, pins = [], target = null, first = null, locked = false, small = false } = w;
  let sel = w.selected ?? null;
  const box = el('div', 'wheel');
  const canvas = el('canvas');
  const size = Math.min(small ? 200 : 380, (document.getElementById('screenBody').clientWidth || 340) - 4);
  const dpr = window.devicePixelRatio || 1;
  canvas.width = canvas.height = Math.round(size * dpr);
  canvas.style.width = canvas.style.height = `${size}px`;
  // With drawn art, a frame goes around the wheel (art.wheelRim draws about R * 0.075 outside R).
  const R = art?.wheelRim ? (size / 2 - 3) / 1.075 : size / 2 - 3;
  const r0 = R * 0.24;
  const band = (R - r0) / rings;
  const step = (Math.PI * 2) / hues;
  const angleOf = (h) => -Math.PI / 2 + h * step; // centre of a spoke
  const centre = (c) => {
    const h = c % hues;
    const r = Math.floor(c / hues);
    const rad = r0 + band * (r + 0.5);
    return [size / 2 + Math.cos(angleOf(h)) * rad, size / 2 + Math.sin(angleOf(h)) * rad];
  };
  const g = canvas.getContext('2d');

  function cellPath(c) {
    const h = c % hues;
    const r = Math.floor(c / hues);
    const a0 = angleOf(h) - step / 2;
    const a1 = angleOf(h) + step / 2;
    g.beginPath();
    g.arc(size / 2, size / 2, r0 + band * (r + 1), a0, a1);
    g.arc(size / 2, size / 2, r0 + band * r, a1, a0, true);
    g.closePath();
  }

  function draw() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size, size);
    if (art?.wheelRim) art.wheelRim(g, size / 2, size / 2, R);
    for (let c = 0; c < hues * rings; c++) {
      cellPath(c);
      g.fillStyle = colors[c];
      g.fill();
      g.lineWidth = 1;
      g.strokeStyle = '#0d0f14';
      g.stroke();
    }
    // The middle previews the swatch you picked (or the secret one), big enough to judge.
    const preview = sel ?? target;
    if (art?.wheelMiddle) art.wheelMiddle(g, size / 2, size / 2, r0 - 4, preview != null ? colors[preview] : null);
    else {
      g.beginPath();
      g.arc(size / 2, size / 2, r0 - 4, 0, Math.PI * 2);
      g.fillStyle = preview != null ? colors[preview] : '#141824';
      g.fill();
      if (preview == null) {
        g.fillStyle = '#8a93a8';
        g.font = `800 ${Math.round(r0 * 0.5)}px system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('?', size / 2, size / 2);
      }
    }
    if (first != null && first !== sel) ring(first, '#f2f4f8', [4, 3]);
    for (const p of pins) {
      const [x, y] = centre(p.cell);
      if (art?.wheelPin) {
        art.wheelPin(g, x, y, Math.max(8, band * 0.62), p.color);
        continue;
      }
      g.beginPath();
      g.arc(x, y, Math.max(4, band * 0.28), 0, Math.PI * 2);
      g.fillStyle = p.color;
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = '#fff';
      g.stroke();
    }
    if (target != null) ring(target, '#fff', null, 4, '#0d0f14');
    if (sel != null) ring(sel, '#fff', null, 4, '#0d0f14');
  }
  function ring(c, color, dash, width = 3, under) {
    if (under) {
      cellPath(c);
      g.lineWidth = width + 3;
      g.strokeStyle = under;
      g.stroke();
    }
    cellPath(c);
    g.setLineDash(dash ?? []);
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
    g.setLineDash([]);
  }

  function choose(c) {
    if (c == null || c === sel) return;
    sel = c;
    draw();
    act(key, String(c));
  }
  if (!locked) {
    canvas.addEventListener('pointerdown', (e) => {
      const b = canvas.getBoundingClientRect();
      const x = e.clientX - b.left - size / 2;
      const y = e.clientY - b.top - size / 2;
      const d = Math.hypot(x, y);
      if (d < r0 || d > R + 6) return;
      const r = Math.min(rings - 1, Math.floor((d - r0) / band));
      const h = Math.round((Math.atan2(y, x) + Math.PI / 2) / step + hues) % hues;
      choose(r * hues + h);
    });
    wheelNudge = (dh, dr) => {
      if (sel == null) return choose(Math.floor(rings / 2) * hues);
      const h = (((sel % hues) + dh) % hues + hues) % hues;
      const r = Math.max(0, Math.min(rings - 1, Math.floor(sel / hues) + dr));
      choose(r * hues + h);
    };
  } else wheelNudge = null;

  draw();
  box.append(canvas);
  if (!locked) {
    const nudges = el('div', 'nudges');
    for (const [label, dh, dr] of [['⟲', -1, 0], ['Lighter', 0, -1], ['Darker', 0, 1], ['⟳', 1, 0]]) {
      const b = el('button', 'secondaryBtn', label);
      b.addEventListener('click', () => wheelNudge?.(dh, dr));
      nudges.append(b);
    }
    box.append(nudges);
  }
  return box;
}

// Dial (see "dial" in server/games/index.js): a band from 0 (left idea) to 100 (right idea).
// Drag anywhere on it or use the nudge buttons; while dragging, moves go out ~12 times a second
// and the server's echo of our own needle is ignored until the finger lifts.
let dialUpdate = null; // (dial) redraws in place with new pins / crowd / value
let dialNudge = null; // (delta) for the arrow keys, while the dial can be moved
const DIAL_SEND_MS = 80;
function buildDial(d0, el, art) {
  let d = d0;
  let val = d.value ?? null;
  let dragging = false;
  let lastSent = 0;
  let sendTimer = null;
  const box = el('div', 'dial');
  const canvas = el('canvas');
  const W = Math.min(420, (document.getElementById('screenBody').clientWidth || 340) - 4);
  const H = d.small ? 70 : art?.dialZones ? 170 : 140;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  const g = canvas.getContext('2d');
  const PAD = 14;
  const bandTop = d.small ? 10 : 26;
  const bandH = H - bandTop - (d.small ? 10 : 22);
  const xOf = (v) => PAD + ((W - PAD * 2) * v) / 100;
  const ZONES = [[13, '#b98420'], [8, '#e0b04a'], [3, '#ffe7a0']]; // gold steps, like the TV: crackly, clear, crystal clear

  function draw() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    // The band: cool on the left, warm on the right (or the art's own face).
    if (art?.dialFace) art.dialFace(g, PAD - 8, bandTop, W - PAD * 2 + 16, bandH, xOf);
    else {
      const grad = g.createLinearGradient(PAD, 0, W - PAD, 0);
      grad.addColorStop(0, '#2c6e8f');
      grad.addColorStop(0.5, '#3b3f4f');
      grad.addColorStop(1, '#a0522d');
      g.fillStyle = grad;
      g.beginPath();
      g.roundRect(PAD - 8, bandTop, W - PAD * 2 + 16, bandH, 10);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,.35)';
      g.lineWidth = 1;
      for (let v = 0; v <= 100; v += 5) {
        const x = xOf(v);
        const long = v % 25 === 0;
        g.beginPath();
        g.moveTo(x, bandTop + bandH - (long ? 16 : 8));
        g.lineTo(x, bandTop + bandH);
        g.stroke();
      }
    }
    if (d.target != null && art?.dialZones) art.dialZones(g, xOf, d.target, bandTop, bandH);
    else if (d.target != null) {
      for (const [w, c] of ZONES) {
        g.fillStyle = c;
        const x0 = xOf(Math.max(0, d.target - w));
        g.fillRect(x0, bandTop, xOf(Math.min(100, d.target + w)) - x0, bandH);
      }
      g.fillStyle = '#fff';
      g.fillRect(xOf(d.target) - 1.5, bandTop - 4, 3, bandH + 8);
    }
    for (const p of d.pins ?? []) {
      if (art?.dialPin) {
        art.dialPin(g, xOf(p.value), bandTop, p.color, p);
        continue;
      }
      g.beginPath();
      g.arc(xOf(p.value), bandTop - 9, 6, 0, Math.PI * 2);
      g.fillStyle = p.color;
      g.fill();
    }
    if (d.crowd != null && art?.dialNeedle) art.dialNeedle(g, xOf(d.crowd), bandTop, bandH);
    else if (d.crowd != null) {
      const x = xOf(d.crowd);
      g.fillStyle = '#ff3b3b';
      g.fillRect(x - 2, bandTop - 2, 4, bandH + 4);
      g.beginPath();
      g.moveTo(x - 8, bandTop + bandH + 12);
      g.lineTo(x + 8, bandTop + bandH + 12);
      g.lineTo(x, bandTop + bandH + 2);
      g.fill();
    }
    if (val != null) {
      const x = xOf(val);
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#fff';
      if (art?.dialMine) return art.dialMine(g, x, bandTop, bandH, accent);
      g.lineWidth = 3;
      g.strokeStyle = '#0d0f14';
      g.fillStyle = accent;
      g.beginPath();
      g.roundRect(x - 9, bandTop + 4, 18, bandH - 8, 7);
      g.fill();
      g.stroke();
    }
  }

  function send(force) {
    clearTimeout(sendTimer);
    const wait = DIAL_SEND_MS - (performance.now() - lastSent);
    if (!force && wait > 0) return void (sendTimer = setTimeout(() => send(true), wait));
    lastSent = performance.now();
    cmd({ t: 'act', key: d.key, value: String(val) });
  }
  function setVal(v, force) {
    v = Math.max(0, Math.min(100, Math.round(v)));
    if (v === val && !force) return;
    val = v;
    draw();
    send(force);
  }
  const valAt = (e) => {
    const b = canvas.getBoundingClientRect();
    return ((e.clientX - b.left - PAD) / (W - PAD * 2)) * 100;
  };
  if (!d.locked) {
    canvas.addEventListener('pointerdown', (e) => {
      dragging = dialDragging = true;
      canvas.setPointerCapture(e.pointerId);
      navigator.vibrate?.(10);
      setVal(valAt(e));
    });
    canvas.addEventListener('pointermove', (e) => dragging && setVal(valAt(e)));
    const up = () => {
      if (!dragging) return;
      dragging = dialDragging = false;
      send(true);
      applyPendingScreen();
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    dialNudge = (delta) => setVal((val ?? 50) + delta, true);
  } else dialNudge = null;

  dialUpdate = (nd) => {
    d = nd;
    if (!dragging && nd.value != null && performance.now() - lastSent > 400) val = nd.value;
    draw();
  };

  const labels = el('div', 'dialLabels');
  labels.append(el('span', 'l', `◀ ${d.left}`), el('span', 'r', `${d.right} ▶`));
  box.append(canvas, labels);
  draw();
  if (!d.locked) {
    const nudges = el('div', 'nudges');
    for (const [label, delta] of [['◀◀', -5], ['◀', -1], ['▶', 1], ['▶▶', 5]]) {
      const b = el('button', 'secondaryBtn', label);
      b.addEventListener('click', () => dialNudge?.(delta));
      nudges.append(b);
    }
    box.append(nudges);
  }
  return box;
}

function act(key, value) {
  navigator.vibrate?.(15);
  cmd(value === undefined ? { t: 'act', key } : { t: 'act', key, value });
}

// --- Buttons from the game's controller spec ------------------------------------
let builtFor = null;
function buildButtons(controller) {
  const spec = JSON.stringify(controller);
  if (spec === builtFor) return;
  builtFor = spec;
  const wrap = $('buttons');
  wrap.innerHTML = '';
  // Secondary (b) first so the primary (a) sits under the right thumb.
  const buttons = [...(controller?.buttons ?? [])].sort((x, y) => (x.id === 'a') - (y.id === 'a'));
  for (const { id, label } of buttons) {
    const el = document.createElement('button');
    el.className = `btn${id === 'a' ? '' : ' secondary'}`;
    el.dataset.key = id;
    el.textContent = label;
    const press = (down) => (e) => {
      e.preventDefault();
      el.classList.toggle('down', down);
      if (state[id] === down) return;
      state[id] = down;
      sendInput(); // a press goes out now, not on the next heartbeat
      if (down) navigator.vibrate?.(15); // Android only
    };
    el.addEventListener('touchstart', press(true), { passive: false });
    el.addEventListener('touchend', press(false));
    el.addEventListener('touchcancel', press(false));
    el.addEventListener('mousedown', press(true));
    el.addEventListener('mouseup', press(false));
    el.addEventListener('mouseleave', press(false));
    wrap.append(el);
  }
}

// --- Floating joystick -----------------------------------------------------------
const zone = $('stickZone');
const base = $('stickBase');
const knob = $('stickKnob');
const hint = $('stickHint');
let stickTouchId = null;
let origin = null;

zone.addEventListener('touchstart', (e) => {
  e.preventDefault();
  if (stickTouchId !== null) return;
  const t = e.changedTouches[0];
  stickTouchId = t.identifier;
  origin = { x: t.clientX, y: t.clientY };
  placeStick(origin.x, origin.y, origin.x, origin.y);
  base.style.display = knob.style.display = 'block';
  hint.style.display = 'none';
}, { passive: false });

zone.addEventListener('touchmove', (e) => {
  e.preventDefault();
  const t = [...e.changedTouches].find((t) => t.identifier === stickTouchId);
  if (!t) return;
  let dx = t.clientX - origin.x;
  let dy = t.clientY - origin.y;
  const dist = Math.hypot(dx, dy);
  if (dist > STICK_RADIUS) {
    dx = (dx / dist) * STICK_RADIUS;
    dy = (dy / dist) * STICK_RADIUS;
  }
  state.x = dx / STICK_RADIUS;
  state.y = dy / STICK_RADIUS;
  placeStick(origin.x, origin.y, origin.x + dx, origin.y + dy);
  sendStickSoon();
}, { passive: false });

const endStick = (e) => {
  if (![...e.changedTouches].some((t) => t.identifier === stickTouchId)) return;
  stickTouchId = null;
  state.x = state.y = 0;
  sendInput();
  base.style.display = knob.style.display = 'none';
  hint.style.display = '';
};
zone.addEventListener('touchend', endStick);
zone.addEventListener('touchcancel', endStick);

function placeStick(bx, by, kx, ky) {
  const r = zone.getBoundingClientRect();
  base.style.left = `${bx - r.left}px`;
  base.style.top = `${by - r.top}px`;
  knob.style.left = `${kx - r.left}px`;
  knob.style.top = `${ky - r.top}px`;
}

document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

// --- Keyboard (desktop testing) -----------------------------------------------------
window.addEventListener('keydown', (e) => {
  if (document.activeElement?.tagName === 'INPUT') return;
  const nudge = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code];
  if (nudge && wheelNudge && phase?.controller?.type === 'screens') {
    e.preventDefault();
    return wheelNudge(...nudge);
  }
  if (nudge && dialNudge && phase?.controller?.type === 'screens') {
    e.preventDefault();
    return dialNudge(nudge[0] || -nudge[1] * 5);
  }
  if (e.code === 'KeyH' && currentScreen?.secret && phase?.controller?.type === 'screens') return void startPeek();
  if (e.repeat) return;
  if (e.code === 'Space' && currentScreen?.buzzer && phase?.controller?.type === 'screens') {
    e.preventDefault();
    if (!currentScreen.buzzer.locked) act(currentScreen.buzzer.key);
    return;
  }
  keys.add(e.code);
  sendInput();
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'KeyH') endPeek();
  keys.delete(e.code);
  sendInput();
});
window.addEventListener('blur', () => keys.clear());

function keyboardInput() {
  const x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const y = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
  const len = Math.hypot(x, y) || 1;
  return { x: x / len, y: y / len, a: keys.has('Space'), b: keys.has('ShiftLeft') || keys.has('ShiftRight') };
}

// --- Sending input ---------------------------------------------------------------------
// Button presses and releases are sent the moment they happen. Joystick moves are sent as they
// happen too, at most once per STICK_MIN_MS. A heartbeat resends the current state so the server
// always has fresh input, and so the phone's Wi-Fi radio doesn't doze off between presses.
let lastSentAt = 0;
let stickTimer = 0;
let rtt = null;

function sendInput() {
  clearTimeout(stickTimer);
  stickTimer = 0;
  if (ws?.readyState !== WebSocket.OPEN || phase?.phase !== 'playing' || phase.controller?.type === 'screens') return;
  const k = keyboardInput();
  const out = k.x || k.y || k.a || k.b ? k : state;
  ws.send(JSON.stringify({ t: 'input', x: +out.x.toFixed(3), y: +out.y.toFixed(3), a: out.a, b: out.b }));
  lastSentAt = performance.now();
}

function sendStickSoon() {
  const wait = STICK_MIN_MS - (performance.now() - lastSentAt);
  if (wait <= 0) sendInput();
  else if (!stickTimer) stickTimer = setTimeout(sendInput, wait);
}

setInterval(() => {
  if (performance.now() - lastSentAt >= 1000 / HEARTBEAT_HZ - 2) sendInput();
}, 1000 / HEARTBEAT_HZ / 2);

// Round-trip time to the server. The last one rides along so the TV's latency overlay (L) can show it.
setInterval(() => {
  if (ws?.readyState === WebSocket.OPEN && me) ws.send(JSON.stringify({ t: 'ping', at: performance.now(), rtt }));
}, PING_MS);
