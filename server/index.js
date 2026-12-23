import http from 'node:http';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import QRCode from 'qrcode';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { WebSocketServer } from 'ws';
import { log } from './log.js';
import { joinAddresses } from './address.js';
import { MAC_WINDOW, PACKAGED, SEA, openBrowser, showMacAlert, showMacWindow } from './runtime.js';
import { MAX_PLAYERS } from './lobby.js';
import { ARENA } from './arena.js';
import { Rooms, RateLimiter, cleanCode, pinMatches } from './rooms.js';
import { send, stats, resetStats } from './room.js';
import { clientIp, cleanPublicUrl, forwarded, publicBase } from './proxy.js';

// PORT set: use exactly that port (and stop if it's busy). Not set: 3000, or if another app
// already has it, the first free one of 3001-3010, so a double-click never just fails.
const PORT_SET = Boolean(process.env.PORT);
const PORT = Number(process.env.PORT) || 3000;
const PORT_TRIES = PORT_SET ? 1 : 11;
// The downloads open the TV page themselves (nobody reads a terminal after a double-click).
// From source only with --open / OPEN_BROWSER=1, so npm run dev doesn't pop a tab per restart.
const OPEN_BROWSER = process.env.OPEN_BROWSER === '1' || (PACKAGED && process.env.OPEN_BROWSER !== '0');
// 60 ticks a second: an input waits at most ~17 ms for the next tick (it was ~33 ms at 30).
// TICK_HZ=30 npm start halves the CPU work if a small machine struggles.
const TICK_HZ = Number(process.env.TICK_HZ) || 60;
const VIEW_HZ = 10; // phone status updates
// On a shared network (office, dorm) you may not want the log readable by everyone on it.
const LOG_API_OFF = process.env.DISABLE_LOG_API === '1';
// Online play (see rooms.js and proxy.js). PUBLIC_URL is the address the world reaches this
// server on, e.g. https://play.example.com through a Cloudflare Tunnel; setting it turns rooms on.
const PUBLIC_URL = cleanPublicUrl(process.env.PUBLIC_URL);
if (process.env.PUBLIC_URL && !PUBLIC_URL) log.warn('server', `PUBLIC_URL "${process.env.PUBLIC_URL}" isn't a web address (like https://play.example.com); ignoring it`);
const ROOMS_ON = process.env.ROOMS ? process.env.ROOMS === '1' : Boolean(PUBLIC_URL);
const HOST_PIN = ROOMS_ON ? String(process.env.HOST_PIN ?? '').trim() : '';
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
// Limits per visitor address, with rooms on. A whole household shares one address (10 phones and a
// TV behind one router, reconnecting after screen locks), so the socket limits are generous; the
// ones that matter against strangers are new rooms, wrong codes and wrong PINs.
const LIMITS = {
  socketsOpen: 40, // at once
  socketsPerMin: 120,
  roomsPer10Min: 10,
  wrongCodesPerMin: 20,
  wrongPinsPer10Min: 10,
  joinInfoPerMin: 60, // drawing a QR code costs a little CPU
};
const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

// Phones join at http://<LAN address>:<port>/. The address is worked out per request (see
// address.js), so reloading the TV after the machine changes networks shows the right code.
let port = PORT; // the port actually bound, once listening
const baseUrlFor = (address) => `http://${address}:${port}/`;
const withRoom = (base, code) => (code ? `${base}?room=${code}` : base);

const rooms = new Rooms({ multi: ROOMS_ON, maxRooms: Number(process.env.MAX_ROOMS) || 20, idleMs: (Number(process.env.ROOM_IDLE_MIN) || 10) * 60_000 });
const limiter = new RateLimiter();

// ---------------------------------------------------------------------------
// HTTP: static files + a tiny join-info API
//   /        -> phone controller (this is what the QR code points to)
//   /tv      -> TV screen
//   With rooms on (couchcade.app), / with no ?room= is the landing page (public/landing/): host on
//   this screen or type a room code. QR codes and shared links carry ?room=, so they skip it.
// ---------------------------------------------------------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

// Browsers keep a copy of each file and ask again with its ETag on the next visit; an unchanged file
// costs a tiny 304 instead of the whole download, and a new version is picked up at once. The fonts
// never change (a new font would get a new file name), so they are kept for a year without asking.
function cacheHeaders(rel, body) {
  const etag = `"${createHash('sha1').update(body).digest('base64url').slice(0, 22)}"`;
  const immutable = rel.startsWith('/kit/fonts/');
  return { ETag: etag, 'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache' };
}

// The TV page asks to be cross-origin isolated so the natural narrator voice (public/tv/voice/) can use
// several CPU cores. Browsers only allow that on https or localhost; elsewhere these headers do nothing.
// credentialless still lets the page load cross-origin files that send CORS headers (the voice's downloads).
const CROSS_ORIGIN_ISOLATED = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' };

const ROUTES = { '/': '/controller/index.html', '/tv': '/tv/index.html', '/tv/': '/tv/index.html' };

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');

    if (url.pathname === '/api/join-info') {
      if (rooms.multi && !limiter.take(`join-info:${clientIp(req, TRUST_PROXY)}`, LIMITS.joinInfoPerMin, 60_000)) return sendJson(res, { error: 'Too many requests' }, 429);
      // ?room= is the TV's room code (rooms on), which goes in the QR code.
      const code = cleanCode(url.searchParams.get('room'));
      if (rooms.multi && !code) return sendJson(res, { error: 'Which room?' }, 400);
      const common = { room: rooms.multi ? code : null, maxPlayers: MAX_PLAYERS, arena: ARENA, tickHz: TICK_HZ };
      const qr = (u) => QRCode.toString(u, { type: 'svg', margin: 1, color: { dark: '#000', light: '#fff' } });
      // Opened through the tunnel (or on PUBLIC_URL's host): phones use the public address.
      // This machine's LAN addresses are nobody's business out there, so no alternatives.
      const pub = publicBase(req, { publicUrl: PUBLIC_URL, trustAll: TRUST_PROXY });
      if (pub) {
        const joinUrl = withRoom(pub, common.room);
        return sendJson(res, { ...common, url: joinUrl, base: pub, address: new URL(pub).host, public: true, qrSvg: await qr(joinUrl), candidates: [] });
      }
      // ?ip= picks another of this machine's addresses (the TV's "Switch" control). Only real
      // candidates are accepted, so the TV can never be made to show a code for some other host.
      const { primary, candidates } = await joinAddresses();
      const ip = url.searchParams.get('ip');
      if (ip && !candidates.some((c) => c.address === ip)) return sendJson(res, { error: 'Not an address of this machine' }, 400);
      const address = ip || primary;
      const joinUrl = withRoom(baseUrlFor(address), common.room);
      return sendJson(res, {
        ...common,
        url: joinUrl,
        base: baseUrlFor(address),
        address,
        public: false,
        qrSvg: await qr(joinUrl),
        candidates: candidates.map((c) => ({ ...c, url: withRoom(baseUrlFor(c.address), common.room) })),
      });
    }
    if (url.pathname === '/api/server') {
      // What the phone page needs before joining: whether to ask for a room code.
      return sendJson(res, { rooms: rooms.multi, maxPlayers: MAX_PLAYERS });
    }
    // Never through a proxy: the log has player names and addresses, and through a tunnel
    // "anyone on the Wi-Fi" becomes anyone on the internet.
    if (url.pathname === '/api/logs' && !LOG_API_OFF && !forwarded(req)) {
      // Recent log lines plus live numbers, for debugging from any browser on the Wi-Fi.
      // Anyone on the network can read it (player names, addresses), hence DISABLE_LOG_API=1.
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(`${statsLine()}\n\nLog level: ${log.level} · file: ${log.file ?? 'off'}\n\n${log.recent()}`);
    }

    const landing = rooms.multi && url.pathname === '/' && !url.searchParams.has('room');
    const rel = landing ? '/landing/index.html' : ROUTES[url.pathname] ?? url.pathname;
    const body = SEA ? embeddedFile(rel) : await diskFile(rel);
    if (!body) return notFound(res);

    const cache = cacheHeaders(rel, body);
    const isolated = rel.startsWith('/tv/') ? CROSS_ORIGIN_ISOLATED : {};
    if (req.headers['if-none-match'] === cache.ETag) return res.writeHead(304, { ...cache, ...isolated }).end();
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(rel)] ?? 'application/octet-stream',
      ...cache,
      ...isolated,
    });
    res.end(body);
  } catch (err) {
    log.error('http', `${req.method} ${req.url} failed`, err);
    res.writeHead(500).end('Server error');
  }
});

/** A file under public/, or null. Never anything outside it, whatever the URL says. */
async function diskFile(rel) {
  const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) return null;
  const info = await stat(filePath).catch(() => null);
  return info?.isFile() ? readFile(filePath) : null;
}

/**
 * The same file from inside the packaged app, where public/ is embedded as assets keyed by
 * their path under public/ ("tv/tv.js"; see scripts/build-release.mjs). Only embedded files
 * exist there, but normalize anyway so "/a/../b" finds "b" like it would on disk.
 */
function embeddedFile(rel) {
  const key = path.posix.normalize(rel).replace(/^\/+/, '');
  if (!key || key.startsWith('../')) return null;
  try {
    return Buffer.from(SEA.getRawAsset(key)); // a view, not a copy; never written to
  } catch {
    return null; // getRawAsset throws for a key that isn't there
  }
}

function sendJson(res, obj, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function notFound(res) {
  // never cached: a file that's missing now may exist after an update (a cached 404 outlives it)
  res.writeHead(404, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }).end('Not found');
}

// ---------------------------------------------------------------------------
// WebSockets
//   client -> server  {t:'hello', role:'tv', room?, pin?}     room: the code it had (rooms on), pin: HOST_PIN
//                     {t:'hello', role:'player', name, token?, room?}
//                     {t:'input', x, y, a, b}               players, ~30/s
//                     {t:'act', key, value?}                players, screens games only
//                     {t:'select', gameId} {t:'start', countdown?} {t:'end'}   host phone or TV only
//                     {t:'cancel'}                          host phone or TV: stop the 3-2-1 before a start
//                     {t:'seat', id, play}                  host phone or TV: who plays when the game seats fewer than are here
//                     {t:'want', gameId|null}               any player, lobby: pin "I want this" on a game (TV shelf)
//                     {t:'wave'}                            any player, lobby: their pawn waves on the TV
//                     {t:'rename', name}                    any player, lobby: change their own name
//                     {t:'addBot'} {t:'removeBot'}                 host phone or TV, lobby only
//                     {t:'rules', do}                       host phone or TV: show | next | back | skip
//                     {t:'skipWait'}                        host phone or TV: stop waiting for a dropped phone
//                     {t:'ping', at, rtt?}                  rtt = player's last measured round trip
//                     {t:'clientError', message}            TV or phone script error, for the server log
//   server -> tv      {t:'room', code, pin} | {t:'needPin', wrong}   code null on a LAN (one room)
//   server -> player  {t:'welcome', id, token, name, color, seat, room} | {t:'full', max} | {t:'noRoom', room}
//                     {t:'renamed', name}                   their new name, cleaned (after 'rename')
//                     {t:'you', data}                       game's playerView, ~10/s, only when it changed
//   server -> all     {t:'phase', phase, gameId, games, controller, hostId, players, results, rules, intro, waiting}
//   server -> tv      {t:'state', gameId, data, pads}       game snapshot, up to TICK_HZ (unchanged ones are skipped,
//                                                           with a repeat every TV_KEEPALIVE_MS); pads = buttons held
//   server -> tv      {t:'wave', id}                        a player waved (lobby)
//   server -> tv      {t:'net', tickHz, tickMaxMs, players}  latency stats, 1/s (the TV's L overlay)
//   server -> any     {t:'pong', at} | {t:'error', message}
// ---------------------------------------------------------------------------
// Small, frequent messages: no compression (it costs CPU and adds delay). ws already turns off
// Nagle's algorithm (TCP_NODELAY) on every socket, so a press is never held back to batch it.
const wss = new WebSocketServer({ server, path: '/ws', perMessageDeflate: false, maxPayload: 16 * 1024 });
// ws re-emits the http server's errors (like EADDRINUSE while trying ports). Without a listener
// that would throw; start() and the server's own handler below already report them.
wss.on('error', () => {});
const socketsByIp = new Map(); // visitor address -> open sockets (rooms on)

wss.on('connection', (ws, req) => {
  ws.role = null;
  ws.room = null; // set by a successful hello
  ws.playerId = null;
  ws.isAlive = true;
  ws.lastView = null; // last 'you' JSON sent, so unchanged views aren't resent
  const addr = clientIp(req, TRUST_PROXY);
  if (rooms.multi) {
    const open = socketsByIp.get(addr) ?? 0;
    if (open >= LIMITS.socketsOpen || !limiter.take(`ws:${addr}`, LIMITS.socketsPerMin, 60_000)) {
      if (log.every(`ws-limit:${addr}`, 60_000)) log.warn('ws', `Too many connections from ${addr}; refusing for now`);
      return ws.close(4429, 'Too many connections');
    }
    socketsByIp.set(addr, open + 1);
    ws.on('close', () => {
      const n = (socketsByIp.get(addr) ?? 1) - 1;
      if (n > 0) socketsByIp.set(addr, n);
      else socketsByIp.delete(addr);
    });
  }
  ws.on('pong', () => (ws.isAlive = true));
  ws.on('error', (err) => log.warn('ws', `socket error from ${addr}`, err.message));

  ws.on('message', (raw) => {
    stats.msgsIn++;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      if (log.every('bad-json', 10_000)) log.warn('ws', `unreadable message from ${addr}`);
      return;
    }
    if (!msg || typeof msg !== 'object') return;
    try {
      onMessage(ws, msg, addr);
    } catch (err) {
      // A bug in a game's onAction or the lobby must not take the whole server down mid-party.
      const n = log.every(`msg-error:${msg.t}`, 5000);
      if (n) log.error('ws', `handling '${msg.t}' failed${n > 1 ? ` (${n - 1} more since last report)` : ''}`, err);
    }
  });

  ws.on('close', (code) => {
    const room = ws.room;
    if (!room) return;
    room.remove(ws);
    if (ws.role === 'tv') log.info('tv', `${room.tag}TV disconnected (${addr}, code ${code})`);
    // Only mark offline if no newer socket took over this player.
    if (ws.role === 'player' && ws.playerId && !room.otherSocketFor(ws)) {
      const p = room.lobby.players.get(ws.playerId);
      log.info('lobby', `${room.tag}Disconnected: ${p?.name ?? '?'} (#${ws.playerId}, code ${code})`);
      room.lobby.disconnect(ws.playerId);
      room.session.changed();
    }
  });
});

function onMessage(ws, msg, addr) {
  const room = ws.room;
  switch (msg.t) {
    case 'hello':
      if (ws.role) return; // one hello per socket; a second could leave a ghost player behind
      if (msg.role === 'tv') helloTv(ws, msg, addr);
      else if (msg.role === 'player') helloPlayer(ws, msg, addr);
      break;

    case 'input':
      if (ws.role === 'player') {
        room.lobby.setInput(ws.playerId, msg);
        noteInput(ws);
      }
      break;

    case 'act':
      if (log.debugOn) log.debug('act', `${room?.tag ?? ''}#${ws.playerId} ${String(msg.key).slice(0, 40)}`, msg.value === undefined ? undefined : String(msg.value).slice(0, 40));
      if (ws.role === 'player' && room.session.action(ws.playerId, msg)) room.queueViews();
      break;

    case 'want':
      if (ws.role === 'player' && room) room.session.want(ws.playerId, typeof msg.gameId === 'string' ? msg.gameId : null);
      break;

    case 'wave':
      // A wave is just for fun: at most two a second per phone, and only in the lobby.
      if (ws.role === 'player' && room?.session.phase === 'lobby' && Date.now() - (ws.lastWave ?? 0) > 500) {
        ws.lastWave = Date.now();
        room.broadcastTv({ t: 'wave', id: ws.playerId });
      }
      break;

    case 'rename': {
      // Only on the couch, so a game never sees a name change mid-round.
      if (ws.role !== 'player' || !room) return;
      if (room.session.phase !== 'lobby') return send(ws, { t: 'error', message: 'Change your name back in the lobby' });
      if (Date.now() - (ws.lastRename ?? 0) < 1000) return send(ws, { t: 'error', message: 'One moment, then try again' });
      ws.lastRename = Date.now();
      const old = room.lobby.players.get(ws.playerId)?.name;
      const r = room.lobby.rename(ws.playerId, typeof msg.name === 'string' ? msg.name : '');
      if (r.error) return send(ws, { t: 'error', message: r.error });
      send(ws, { t: 'renamed', name: r.player.name });
      room.session.changed();
      log.info('lobby', `${room.tag}Renamed: ${old} -> ${r.player.name} (#${ws.playerId})`);
      break;
    }

    case 'select':
    case 'start':
    case 'cancel':
    case 'seat':
    case 'end':
    case 'addBot':
    case 'removeBot':
    case 'rules':
    case 'skipWait': {
      if (!room) return;
      const session = room.session;
      const isHost = ws.role === 'tv' || (ws.role === 'player' && ws.playerId === room.lobby.hostId());
      if (!isHost) {
        log.debug('host', `refused '${msg.t}' from non-host #${ws.playerId ?? '?'}`);
        return send(ws, { t: 'error', message: 'Only the host can do that' });
      }
      const r =
        msg.t === 'select' ? session.select(msg.gameId)
        : msg.t === 'start' ? (msg.countdown ? session.countdown() : session.start())
        : msg.t === 'cancel' ? session.cancelCountdown()
        : msg.t === 'seat' ? session.setSeat(String(msg.id), !!msg.play)
        : msg.t === 'addBot' ? session.addBot()
        : msg.t === 'removeBot' ? session.removeBot()
        : msg.t === 'rules' ? session.rulesCmd(msg.do)
        : msg.t === 'skipWait' ? session.skipWait()
        : session.end();
      if (r?.error) send(ws, { t: 'error', message: r.error });
      else if (log.debugOn) log.debug('host', `${room.tag}${msg.t}${msg.t === 'select' ? ` ${msg.gameId}` : msg.t === 'rules' ? ` ${String(msg.do).slice(0, 10)}` : ''} by ${ws.role === 'tv' ? 'TV' : `#${ws.playerId}`}`);
      break;
    }

    case 'ping':
      send(ws, { t: 'pong', at: msg.at });
      if (ws.role === 'player' && Number.isFinite(msg.rtt)) noteRtt(ws, msg.rtt);
      break;

    case 'clientError': {
      // Script errors from the TV page or a phone. Sampled, so a page throwing every frame can't flood the log.
      const who = ws.role === 'tv' ? 'TV' : ws.role === 'player' ? `#${ws.playerId}` : addr;
      const n = log.every(`client-error:${who}`, 10_000);
      if (n) log.warn('client', `${who}: ${String(msg.message).slice(0, 500)}${n > 1 ? ` (${n - 1} more since last report)` : ''}`);
      break;
    }
  }
}

/**
 * A TV page. On a LAN it joins the one room. With rooms on it gets the room whose code it already
 * has (a reload, a second screen), or a new one; with HOST_PIN set, only if it knows the PIN.
 */
function helloTv(ws, msg, addr) {
  if (rooms.multi && HOST_PIN) {
    const key = `pin:${addr}`;
    if (limiter.isOver(key, LIMITS.wrongPinsPer10Min)) return send(ws, { t: 'error', message: 'Too many wrong PINs. Try again in a few minutes.' });
    if (!pinMatches(msg.pin, HOST_PIN)) {
      if (msg.pin) {
        limiter.take(key, LIMITS.wrongPinsPer10Min, 600_000);
        log.info('tv', `Wrong host PIN from ${addr}`);
      }
      return send(ws, { t: 'needPin', wrong: Boolean(msg.pin) });
    }
  }
  let room = rooms.find(msg.room);
  if (!room) {
    if (!limiter.take(`rooms:${addr}`, LIMITS.roomsPer10Min, 600_000)) return send(ws, { t: 'error', message: 'Too many new rooms from this address. Try again in a few minutes.' });
    const r = rooms.create(msg.room);
    if (r.error) {
      log.warn('room', `Refused a new room for ${addr}: ${rooms.size} open (MAX_ROOMS)`);
      return send(ws, { t: 'error', message: r.error });
    }
    room = r.room;
    log.info('room', `Room ${room.code} opened by a TV at ${addr} (${rooms.size} open)`);
  }
  ws.role = 'tv';
  ws.room = room;
  room.addTv(ws);
  send(ws, { t: 'room', code: room.code, pin: Boolean(HOST_PIN) });
  send(ws, room.session.phaseMessage());
  log.info('tv', `${room.tag}TV connected (${addr})`);
}

/** A phone: joins (or rejoins, by token) the room it names, or the one room on a LAN. */
function helloPlayer(ws, msg, addr) {
  const room = rooms.find(msg.room);
  if (!room) {
    const key = `code:${addr}`;
    if (limiter.isOver(key, LIMITS.wrongCodesPerMin)) return send(ws, { t: 'error', message: 'Too many tries. Wait a minute and check the code on the TV.' });
    if (msg.room) limiter.take(key, LIMITS.wrongCodesPerMin, 60_000);
    return send(ws, { t: 'noRoom', room: cleanCode(msg.room) });
  }
  const result = room.lobby.join(msg.name, msg.token);
  if (result.error) {
    log.info('lobby', `${room.tag}Turned away ${addr}: the game is full`);
    return send(ws, { t: 'full', max: MAX_PLAYERS });
  }
  const p = result.player;
  // If this player was connected on another socket (old tab), close it.
  for (const other of room.phones) {
    if (other !== ws && other.playerId === p.id) other.close(4000, 'replaced');
  }
  ws.role = 'player';
  ws.room = room;
  ws.playerId = p.id;
  room.phones.add(ws);
  send(ws, { t: 'welcome', id: p.id, token: p.token, name: p.name, color: p.color, seat: p.colorIndex, room: room.code });
  room.session.changed(); // everyone sees the new player list
  log.info('lobby', `${room.tag}${result.rejoined ? 'Rejoined' : 'Joined'}: ${p.name} (#${p.id}) from ${addr}`);
}

// ---------------------------------------------------------------------------
// Game loop: the server is the only source of truth.
// ---------------------------------------------------------------------------
let tick = 0;
let last = performance.now();
let tickMaxMs = 0; // longest gap between ticks this second: shows if the machine can't keep up
const VIEW_EVERY = Math.max(1, Math.round(TICK_HZ / VIEW_HZ));
setInterval(() => {
  const now = performance.now();
  const gap = now - last;
  tickMaxMs = Math.max(tickMaxMs, gap);
  stats.gapMax = Math.max(stats.gapMax, gap);
  const dt = Math.min(gap / 1000, 0.1);
  last = now;
  tick++;

  for (const room of rooms) room.tick(dt, tick, VIEW_EVERY);

  const work = performance.now() - now;
  stats.ticks++;
  stats.workSum += work;
  if (work > stats.workMax) stats.workMax = work;
  if (work > 8) {
    const n = log.every('slow-tick', 5000);
    if (n) log.warn('tick', `slow tick: ${work.toFixed(1)} ms of work (${playingSummary()})${n > 1 ? ` (${n - 1} more since last report)` : ''}`);
  }
}, 1000 / TICK_HZ);

/** 'shed, bumper' — what's being played right now, for the log. */
function playingSummary() {
  const ids = [...rooms].filter((r) => r.session.phase === 'playing').map((r) => `${r.tag}${r.session.selectedId}`);
  return ids.length ? ids.join(', ') : 'no game';
}

// ---------------------------------------------------------------------------
// Latency stats for the TV overlay (press L on the TV).
//   rtt:   phone -> server -> phone round trip, as the phone measured it (last + worst of ~10 s)
//   gap:   longest silence between input messages this second. Phones send at least 30/s, so
//          anything well above ~35 ms means Wi-Fi held packets back and then delivered them in a burst.
// ---------------------------------------------------------------------------
function netOf(ws) {
  return (ws.net ??= { rtts: [], lastInputAt: 0, gapMax: 0, inputs: 0 });
}
function noteInput(ws) {
  const n = netOf(ws);
  const now = performance.now();
  // Phones only send during action games, so a long pause is the lobby, not Wi-Fi.
  if (n.lastInputAt && now - n.lastInputAt < 1000) n.gapMax = Math.max(n.gapMax, now - n.lastInputAt);
  n.lastInputAt = now;
  n.inputs++;
}
function noteRtt(ws, rtt) {
  const n = netOf(ws);
  n.rtts.push(Math.max(0, Math.min(rtt, 10_000)));
  if (n.rtts.length > 10) n.rtts.shift();
}
setInterval(() => {
  for (const room of rooms) room.sendNet(TICK_HZ, Math.round(tickMaxMs));
  tickMaxMs = 0;
}, 1000);

// ---------------------------------------------------------------------------
// Server health, for the log and /api/logs. Plain counters: no work per message beyond an add.
// ---------------------------------------------------------------------------
const loopDelay = monitorEventLoopDelay({ resolution: 10 });
loopDelay.enable();

function statsLine() {
  const secs = Math.max(0.001, (performance.now() - stats.since) / 1000);
  let phones = 0, players = 0, bots = 0, tvCount = 0;
  for (const r of rooms) {
    phones += r.phones.size;
    tvCount += r.tvs.size;
    players += r.lobby.players.size;
    for (const p of r.lobby.players.values()) if (p.bot) bots++;
  }
  const where = rooms.multi ? `rooms ${rooms.size} (playing: ${playingSummary()})` : `${rooms.only.session.phase}${rooms.only.session.phase === 'lobby' ? '' : ` ${rooms.only.session.selectedId}`}`;
  return (
    `${where} · players ${players} (${phones} phones, ${bots} bots), TVs ${tvCount} · ` +
    `tick work avg ${(stats.workSum / Math.max(1, stats.ticks)).toFixed(2)} ms, max ${stats.workMax.toFixed(1)} ms, longest gap ${Math.round(stats.gapMax)} ms · ` +
    // The histogram samples every 10 ms and includes that interval, so subtract it to get the actual stall.
    `event loop stall p99 ${Math.max(0, loopDelay.percentile(99) / 1e6 - 10).toFixed(1)} ms · ` +
    `in ${Math.round(stats.msgsIn / secs)}/s, out ${Math.round(stats.msgsOut / secs)}/s (${(stats.bytesOut / secs / 1024).toFixed(1)} KB/s) · ` +
    `skipped TV frames ${stats.tvSkipped}, phone views ${stats.viewsSkipped} · ` +
    `memory ${Math.round(process.memoryUsage().rss / 1048576)} MB`
  );
}

// Every 10 s at debug level; at info level once a minute, and only while a game is on.
const STATS_EVERY_S = log.debugOn ? 10 : 60;
setInterval(() => {
  if (log.debugOn || [...rooms].some((r) => r.session.phase === 'playing')) log.info('stats', statsLine());
  resetStats();
  loopDelay.reset();
}, STATS_EVERY_S * 1000).unref();

// Housekeeping: drop long-gone players and rooms nobody is in, kill dead sockets.
setInterval(() => {
  for (const room of rooms) room.prune();
  for (const room of rooms.sweep()) log.info('room', `Room ${room.code} closed: nobody connected for ${Math.round(rooms.idleMs / 60_000)} min (${rooms.size} open)`);
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      log.info('ws', `${ws.room?.tag ?? ''}No answer to ping from ${ws.role ?? 'unknown'}${ws.playerId ? ` #${ws.playerId}` : ''}; closing`);
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 5000);

function listenOn(p) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(p, '0.0.0.0');
  });
}

async function start() {
  const { primary } = await joinAddresses();
  for (let i = 0; i < PORT_TRIES; i++) {
    try {
      await listenOn(PORT + i);
      port = PORT + i;
      break;
    } catch (err) {
      if (err.code === 'EADDRINUSE' && i < PORT_TRIES - 1) continue;
      const why =
        err.code !== 'EADDRINUSE' ? `can't listen on port ${PORT + i}: ${err.message}`
        : PORT_SET ? `port ${PORT} is already in use (is Couchcade already running?). Close that or pick another port, e.g. --port 3100.`
        : `ports ${PORT}-${PORT + PORT_TRIES - 1} are all in use (is Couchcade already running?). Close that or pick a port, e.g. --port 3100.`;
      log.error('server', why);
      return exitAfterStartupError(why);
    }
  }
  server.on('error', (err) => {
    log.error('server', `server error: ${err.message}`, err);
  });

  const joinUrl = baseUrlFor(primary);
  const tvUrl = `http://localhost:${port}/tv`;
  const lines = [
    '',
    '  Couchcade is running',
    '',
    `  TV screen:   ${tvUrl}${OPEN_BROWSER ? '   (opening it in your browser)' : ''}`,
    '               Open it on the computer connected to the TV, then press F for full screen.',
    `  Phones join: ${joinUrl}   (scan the QR code on the TV)`,
  ];
  if (PUBLIC_URL) lines.push(`  Online:      ${PUBLIC_URL}tv for a TV anywhere; its phones join through ${PUBLIC_URL}`);
  if (rooms.multi) {
    lines.push(`  Rooms:       on. Every TV page gets its own room code (up to ${rooms.maxRooms} rooms, ${MAX_PLAYERS} players each).`);
    lines.push(HOST_PIN ? '               A TV needs the host PIN (HOST_PIN) to open a room.' : '               Anyone who can reach this server can open a room. HOST_PIN=<pin> limits that to people you tell.');
  }
  if (port !== PORT) lines.push(`  Note:        port ${PORT} was busy, so this uses ${port}.`);
  // In a Docker bridge network the only address is the container's own (skipped, or 172.16-31.x),
  // which phones can't reach. With --network host it finds the real one and needs no warning.
  const dockerBridge = existsSync('/.dockerenv') && !process.env.HOST_IP && (primary === 'localhost' || /^172\.(1[6-9]|2\d|3[01])\./.test(primary));
  if (dockerBridge) {
    lines.push("  Warning:     in Docker the container's own address isn't reachable from phones.");
    lines.push("               Set HOST_IP to this computer's LAN address, or use --network host (Linux).");
  } else if (primary === 'localhost') {
    lines.push("  Warning:     no network address found, so phones can't join. Connect to Wi-Fi or set HOST_IP.");
  }
  lines.push(
    `  Logs:        ${log.file ?? 'terminal only'} (level ${log.level}; LOG_LEVEL=debug for more)${LOG_API_OFF ? '' : ` · http://localhost:${port}/api/logs`}`,
    MAC_WINDOW ? '  Quit:        click the game controller icon in the menu bar, then Quit Couchcade.' : '  Quit:        press Ctrl+C, or close this window.',
    '',
  );
  console.log(lines.join('\n'));
  log.info('server', `started on ${joinUrl} at ${TICK_HZ} ticks/s, node ${process.version}${PACKAGED ? ' (packaged)' : ''}${rooms.multi ? `, rooms on${PUBLIC_URL ? ` at ${PUBLIC_URL}` : ''}${HOST_PIN ? ' with a host PIN' : ''}` : ''}`);
  if (OPEN_BROWSER) openBrowser(tvUrl);
  if (MAC_WINDOW) showMacWindow({ tvUrl, joinUrl, onQuit: () => stop('Quit in the app window') });
}
start().catch((err) => {
  log.error('server', 'startup failed', err);
  exitAfterStartupError(`startup failed: ${err.message}`);
});

async function exitAfterStartupError(why) {
  log.flushSync();
  if (MAC_WINDOW) {
    await showMacAlert("Couchcade couldn't start", `${why[0].toUpperCase()}${why.slice(1)}\n\nLog: ${log.file ?? 'none'}`);
    process.exit(1);
  }
  // A double-clicked .exe closes its console window on exit, taking the reason with it.
  if (PACKAGED && process.stdin.isTTY) {
    console.log('\n  Press Enter to close this window.');
    process.stdin.once('data', () => process.exit(1));
    return;
  }
  process.exit(1);
}

process.on('uncaughtException', (err) => {
  log.error('server', 'uncaught exception; stopping', err);
  log.flushSync();
  process.exit(1);
});
process.on('unhandledRejection', (err) => {
  const n = log.every('unhandled-rejection', 10_000);
  if (n) log.error('server', 'unhandled promise rejection', err instanceof Error ? err : String(err));
});
function stop(why) {
  log.info('server', `stopping (${why})`);
  log.flushSync();
  process.exit(0);
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => stop(sig));
