// Rooms (online play): every TV gets its own room, phones only ever see the room they joined,
// and the limits hold. Starts the real server, like scripts/smoke.mjs, plus unit tests of the
// pieces (codes, idle cleanup, rate limits, the public address behind a proxy).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.LOG_FILE ??= 'off';
process.env.LOG_LEVEL ??= 'error';

const { Rooms, RateLimiter, cleanCode, pinMatches } = await import('../server/rooms.js');
const { publicBase, clientIp, cleanPublicUrl } = await import('../server/proxy.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const WS = globalThis.WebSocket ?? (await import('ws')).default; // Node 20 has no global WebSocket

// --- Unit tests ----------------------------------------------------------------------

test('room codes: four letters, typed any way, nothing ambiguous', () => {
  assert.equal(cleanCode(' bktw '), 'BKTW');
  assert.equal(cleanCode('BKT'), null);
  assert.equal(cleanCode('BOTW'), null, 'no vowels');
  assert.equal(cleanCode('B1TW'), null);
  assert.equal(cleanCode(undefined), null);
});

test('rooms: unique codes, a wanted code when free, a cap, and idle rooms are swept', () => {
  const rooms = new Rooms({ multi: true, maxRooms: 3, idleMs: 1000 });
  const a = rooms.create().room;
  const b = rooms.create('bktw').room;
  assert.equal(b.code, 'BKTW');
  assert.notEqual(a.code, b.code);
  const c = rooms.create('BKTW').room; // taken: gets another
  assert.notEqual(c.code, 'BKTW');
  assert.match(rooms.create().error, /full/);
  assert.equal(rooms.find('bktw'), b);
  assert.equal(rooms.find('ZZZZ'), undefined);
  b.tvs.add({});
  const later = Date.now() + 5000;
  const dropped = rooms.sweep(later);
  assert.deepEqual(dropped.map((r) => r.code).sort(), [a.code, c.code].sort(), 'only rooms with nobody connected go');
  assert.equal(rooms.size, 1);
});

test('rooms off: one room for everyone, whatever code is asked for', () => {
  const rooms = new Rooms({ multi: false });
  assert.equal(rooms.find('BKTW'), rooms.only);
  assert.equal(rooms.find(undefined), rooms.only);
  assert.equal(rooms.create().room, rooms.only);
  assert.equal(rooms.only.code, null);
  assert.deepEqual(rooms.sweep(Date.now() + 1e9), []);
});

test('rate limiter: max per window, then refused until the window ends', () => {
  const lim = new RateLimiter();
  const t = 1_000_000;
  assert.ok(lim.take('k', 2, 1000, t));
  assert.ok(lim.take('k', 2, 1000, t + 1));
  assert.ok(!lim.take('k', 2, 1000, t + 2));
  assert.ok(lim.isOver('k', 2, t + 3));
  assert.ok(lim.take('k', 2, 1000, t + 1000));
  assert.ok(lim.take('other', 2, 1000, t + 2));
});

test('host PIN check', () => {
  assert.ok(pinMatches('anything', ''));
  assert.ok(pinMatches('4321', '4321'));
  assert.ok(!pinMatches('1234', '4321'));
  assert.ok(!pinMatches(undefined, '4321'));
});

const fakeReq = (remote, headers) => ({ socket: { remoteAddress: remote }, headers });

test('public address: PUBLIC_URL through the tunnel, the LAN address otherwise', () => {
  const pub = cleanPublicUrl('https://play.example.com');
  assert.equal(pub, 'https://play.example.com/');
  assert.equal(cleanPublicUrl('not a url'), null);
  const tunnel = { host: 'play.example.com', 'x-forwarded-proto': 'https', 'cf-connecting-ip': '198.51.100.7', 'x-forwarded-for': '198.51.100.7' };
  assert.equal(publicBase(fakeReq('127.0.0.1', tunnel), { publicUrl: pub }), pub);
  // No PUBLIC_URL: the host and scheme the proxy reports.
  assert.equal(publicBase(fakeReq('127.0.0.1', tunnel)), 'https://play.example.com/');
  assert.equal(publicBase(fakeReq('::1', { host: 'localhost:3000', 'x-forwarded-host': 'games.example.org', 'x-forwarded-proto': 'https' })), 'https://games.example.org/');
  // On the LAN: null, so the caller uses the LAN address as before.
  assert.equal(publicBase(fakeReq('192.168.1.20', { host: '192.168.1.5:3000' }), { publicUrl: pub }), null);
  // Forwarded headers from a machine that isn't a trusted proxy are ignored...
  assert.equal(publicBase(fakeReq('192.168.1.20', { host: '192.168.1.5:3000', 'x-forwarded-host': 'evil.example', 'x-forwarded-proto': 'https' })), null);
  // ...unless TRUST_PROXY says the proxy lives elsewhere.
  assert.equal(publicBase(fakeReq('172.18.0.3', { host: 'play.example.com', 'x-forwarded-proto': 'https' }), { trustAll: true }), 'https://play.example.com/');
  // Opened on PUBLIC_URL's host name directly.
  assert.equal(publicBase(fakeReq('192.168.1.20', { host: 'play.example.com' }), { publicUrl: pub }), pub);
  // Junk in the host header never ends up in the QR code.
  assert.equal(publicBase(fakeReq('127.0.0.1', { host: 'a b/c', 'x-forwarded-proto': 'https' })), null);
});

test('visitor address: the proxy\'s word only when the proxy is trusted', () => {
  assert.equal(clientIp(fakeReq('127.0.0.1', { 'cf-connecting-ip': '198.51.100.7' })), '198.51.100.7');
  assert.equal(clientIp(fakeReq('127.0.0.1', { 'x-forwarded-for': '198.51.100.8, 10.0.0.1' })), '198.51.100.8');
  assert.equal(clientIp(fakeReq('192.168.1.20', { 'x-forwarded-for': '1.2.3.4' })), '192.168.1.20');
});

// --- The real server -------------------------------------------------------------------

function launch(env, port) {
  const child = spawn(process.execPath, [path.join(ROOT, 'bin', 'couchcade.js')], {
    cwd: ROOT,
    env: { ...process.env, LOG_FILE: 'off', OPEN_BROWSER: '0', PORT: String(port), ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (out += d));
  const ready = (async () => {
    for (let i = 0; i < 300; i++) {
      if (/TV screen:/.test(out)) return;
      if (child.exitCode !== null) break;
      await sleep(100);
    }
    throw new Error(`server didn't start:\n${out}`);
  })();
  return { child, ready, output: () => out };
}

function get(port, urlPath, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port, path: urlPath, headers }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (d) => (body += d));
      res.on('end', () => resolve({ status: res.statusCode, body, json: () => JSON.parse(body) }));
    });
    req.on('error', reject);
  });
}

/** A socket that records every message; next(type) waits for the next one of that type. */
async function client(port) {
  const ws = new WS(`ws://127.0.0.1:${port}/ws`);
  const seen = [];
  const waiting = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(String(ev.data));
    seen.push(msg);
    const i = waiting.findIndex((w) => w.type === msg.t);
    if (i !== -1) waiting.splice(i, 1)[0].resolve(msg);
  };
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error('websocket error'));
  });
  const c = {
    seen,
    send: (obj) => ws.send(JSON.stringify(obj)),
    next: (type, ms = 4000) =>
      new Promise((resolve, reject) => {
        const w = { type, resolve };
        waiting.push(w);
        setTimeout(() => waiting.includes(w) && reject(new Error(`no '${type}' within ${ms} ms`)), ms);
      }),
    /** The latest phase message, after letting messages settle. */
    phase: async () => {
      await sleep(150);
      return seen.filter((m) => m.t === 'phase').at(-1);
    },
    close: () => ws.close(),
  };
  return c;
}

async function tvIn(port, extra = {}) {
  const tv = await client(port);
  const room = tv.next('room');
  tv.send({ t: 'hello', role: 'tv', ...extra });
  return { tv, code: (await room).code };
}

async function phoneIn(port, name, room) {
  const phone = await client(port);
  const welcome = phone.next('welcome');
  phone.send({ t: 'hello', role: 'player', name, room });
  return { phone, welcome: await welcome };
}

test('rooms on: each TV gets its own room, and phones only see theirs', async (t) => {
  const port = 3131;
  const srv = launch({ ROOMS: '1' }, port);
  t.after(() => srv.child.kill());
  await srv.ready;
  assert.match(srv.output(), /Rooms:\s+on/);

  const a = await tvIn(port);
  const b = await tvIn(port);
  assert.ok(cleanCode(a.code) && cleanCode(b.code), 'TVs get room codes');
  assert.notEqual(a.code, b.code);

  const ann = await phoneIn(port, 'Ann', a.code.toLowerCase());
  assert.equal(ann.welcome.room, a.code);
  const bo = await phoneIn(port, 'Bo', b.code);
  assert.equal(bo.welcome.room, b.code);

  const pa = await a.tv.phase();
  const pb = await b.tv.phase();
  assert.deepEqual(pa.players.map((p) => p.name), ['Ann']);
  assert.deepEqual(pb.players.map((p) => p.name), ['Bo']);
  assert.equal(pa.hostId, ann.welcome.id);
  assert.ok(!ann.phone.seen.some((m) => m.t === 'phase' && m.players.some((p) => p.name === 'Bo')), "Ann's phone never hears about room B");

  // The host of room A picks a game: room B's lobby doesn't change.
  ann.phone.send({ t: 'select', gameId: 'fuse' });
  assert.equal((await a.tv.phase()).gameId, 'fuse');
  assert.notEqual((await b.tv.phase()).gameId, 'fuse');

  // A game runs in room A only; room B's TV gets no snapshots.
  a.tv.send({ t: 'select', gameId: 'bumper' });
  a.tv.send({ t: 'addBot' });
  a.tv.send({ t: 'start' });
  const state = await a.tv.next('state');
  assert.equal(state.gameId, 'bumper');
  await sleep(200);
  assert.ok(!b.tv.seen.some((m) => m.t === 'state'), 'room B sees none of room A\'s game');
  assert.equal((await b.tv.phase()).phase, 'lobby');
  // Only room A's host or TV can end it: Bo (host of B) has no say in A.
  a.tv.send({ t: 'end' });
  await sleep(200);

  // No code, or a wrong one: the phone is asked for the code.
  const lost = await client(port);
  let nr = lost.next('noRoom');
  lost.send({ t: 'hello', role: 'player', name: 'Lost' });
  assert.equal((await nr).room, null);
  nr = lost.next('noRoom');
  lost.send({ t: 'hello', role: 'player', name: 'Lost', room: 'ZZZZ' });
  assert.equal((await nr).room, 'ZZZZ');

  // A reload of TV A comes back to room A, with Ann still there.
  a.tv.close();
  const again = await tvIn(port, { room: a.code });
  assert.equal(again.code, a.code);
  assert.ok((await again.tv.phase()).players.some((p) => p.name === 'Ann'));

  // Ann's token from room A means nothing in room B.
  const sneak = await client(port);
  const w = sneak.next('welcome');
  sneak.send({ t: 'hello', role: 'player', name: 'Ann', token: ann.welcome.token, room: b.code });
  assert.notEqual((await w).token, ann.welcome.token);
  assert.equal((await b.tv.phase()).players.length, 2, 'a fresh seat in room B, not Ann\'s');

  // 10 players a room.
  for (let i = 0; i < 8; i++) b.tv.send({ t: 'addBot' });
  await sleep(200);
  assert.equal((await b.tv.phase()).players.length, 10);
  const eleventh = await client(port);
  const full = eleventh.next('full');
  eleventh.send({ t: 'hello', role: 'player', name: 'Eleventh', room: b.code });
  await full;

  // The QR code carries the room code; join info needs one.
  const info = (await get(port, `/api/join-info?room=${a.code}`)).json();
  assert.ok(info.url.endsWith(`/?room=${a.code}`), info.url);
  assert.equal(info.room, a.code);
  assert.equal((await get(port, '/api/join-info')).status, 400);
  assert.deepEqual((await get(port, '/api/server')).json().rooms, true);

  for (const c of [again.tv, b.tv, ann.phone, bo.phone, lost, sneak, eleventh]) c.close();
});

test('online: PUBLIC_URL in the QR code through the tunnel, host PIN, room cap, no logs', async (t) => {
  const port = 3132;
  const srv = launch({ PUBLIC_URL: 'https://play.example.com', HOST_PIN: '2468', MAX_ROOMS: '2' }, port);
  t.after(() => srv.child.kill());
  await srv.ready;
  assert.match(srv.output(), /Online:\s+https:\/\/play\.example\.com\/tv/);

  // A TV needs the PIN.
  const tv = await client(port);
  let np = tv.next('needPin');
  tv.send({ t: 'hello', role: 'tv' });
  assert.equal((await np).wrong, false);
  np = tv.next('needPin');
  tv.send({ t: 'hello', role: 'tv', pin: '1111' });
  assert.equal((await np).wrong, true);
  const room = tv.next('room');
  tv.send({ t: 'hello', role: 'tv', pin: '2468' });
  const { code, pin } = await room;
  assert.ok(cleanCode(code));
  assert.equal(pin, true);

  // Phones don't need the PIN, only the code.
  const { welcome } = await phoneIn(port, 'Cy', code);
  assert.equal(welcome.room, code);

  // Through Cloudflare (from this machine, with its headers) the QR code is the public address.
  const tunnel = { host: 'play.example.com', 'x-forwarded-proto': 'https', 'x-forwarded-for': '198.51.100.7', 'cf-connecting-ip': '198.51.100.7' };
  const info = (await get(port, `/api/join-info?room=${code}`, tunnel)).json();
  assert.equal(info.url, `https://play.example.com/?room=${code}`);
  assert.equal(info.public, true);
  assert.deepEqual(info.candidates, [], 'no LAN addresses handed out online');
  // On the LAN the same server still hands out its LAN address.
  assert.equal((await get(port, `/api/join-info?room=${code}`)).json().public, false);
  // The log isn't readable through the tunnel.
  assert.equal((await get(port, '/api/logs', tunnel)).status, 404);
  assert.equal((await get(port, '/api/logs')).status, 200);

  // MAX_ROOMS=2: the third TV is told the server is full.
  await tvIn(port, { pin: '2468' });
  const third = await client(port);
  const err = third.next('error');
  third.send({ t: 'hello', role: 'tv', pin: '2468' });
  assert.match((await err).message, /full/);

  // Too many wrong PINs from one address, and even the right one is refused for a while.
  const guesser = await client(port);
  for (let i = 0; i < 9; i++) {
    const n = guesser.next('needPin');
    guesser.send({ t: 'hello', role: 'tv', pin: `9${i}` });
    await n;
  }
  const locked = guesser.next('error');
  guesser.send({ t: 'hello', role: 'tv', pin: '2468' });
  assert.match((await locked).message, /Too many wrong PINs/);
  for (const c of [tv, third, guesser]) c.close();
});

test('rooms off (LAN): one room, phones need no code, the TV is told so', async (t) => {
  const port = 3133;
  const srv = launch({}, port);
  t.after(() => srv.child.kill());
  await srv.ready;
  const a = await tvIn(port);
  assert.equal(a.code, null);
  const b = await tvIn(port, { room: 'BKTW' });
  assert.equal(b.code, null);
  await phoneIn(port, 'Di');
  await phoneIn(port, 'Ed', 'ZZZZ'); // a stale code from an online game is ignored
  assert.deepEqual((await b.tv.phase()).players.map((p) => p.name), ['Di', 'Ed'], 'both TVs show the same lobby');
  const info = (await get(port, '/api/join-info')).json();
  assert.ok(!info.url.includes('room'), info.url);
  assert.deepEqual((await get(port, '/api/server')).json().rooms, false);
  a.tv.close();
  b.tv.close();
});
