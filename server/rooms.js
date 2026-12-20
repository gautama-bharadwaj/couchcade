// Rooms, for a server that strangers can reach (a home server behind a tunnel, a cloud host).
//
// Off (the default on a LAN): one room for everybody, exactly like before. Phones at / join it,
// and a second TV page shows the same game.
//
// On (ROOMS=1 or --rooms, and on by default when PUBLIC_URL is set): every TV page that connects
// gets its own room with a short code, like BKTW. The TV keeps the code in its address (/tv?room=BKTW),
// so a reload or a second screen lands in the same room. The QR code carries it (/?room=BKTW), and
// a phone that opens the bare address types it in. A room is dropped once nobody has been
// connected to it for ROOM_IDLE_MIN minutes.
//
// Limits, so a server on the internet can't be filled up or guessed at: at most MAX_ROOMS rooms
// and 10 players a room, per-address rate limits (sockets, new rooms, wrong codes and PINs), and
// an optional HOST_PIN that a TV must know to open or take over a room.

import { createHash, timingSafeEqual } from 'node:crypto';
import { Room } from './room.js';

// No vowels (no accidental words) and nothing that looks like a digit: 20^4 = 160,000 codes.
export const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
export const CODE_LENGTH = 4;
const CODE_RE = new RegExp(`^[${CODE_LETTERS}]{${CODE_LENGTH}}$`);

/** 'bktw ' -> 'BKTW'; anything that can't be a code -> null. */
export function cleanCode(code) {
  const c = String(code ?? '').trim().toUpperCase();
  return CODE_RE.test(c) ? c : null;
}

function randomCode() {
  let s = '';
  for (let i = 0; i < CODE_LENGTH; i++) s += CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)];
  return s;
}

export class Rooms {
  /**
   * @param {{ multi?: boolean, maxRooms?: number, idleMs?: number }} opts
   */
  constructor({ multi = false, maxRooms = 20, idleMs = 10 * 60_000 } = {}) {
    this.multi = multi;
    this.maxRooms = maxRooms;
    this.idleMs = idleMs;
    /** @type {Map<string, Room>} code ('' for the single room) -> room */
    this.map = new Map();
    if (!multi) this.map.set('', new Room(null));
  }

  /** The LAN's single room (rooms off). */
  get only() {
    return this.map.get('');
  }

  get size() {
    return this.map.size;
  }

  [Symbol.iterator]() {
    return this.map.values();
  }

  /** The room a socket asked for: always the single room with rooms off, else by code (or undefined). */
  find(code) {
    if (!this.multi) return this.only;
    const c = cleanCode(code);
    return c ? this.map.get(c) : undefined;
  }

  /**
   * A new room. `wanted` is the code a TV had before (its page was open across a server restart,
   * or it was bookmarked): it gets that code back if it's free, so the TV's address stays right.
   * Returns { room } or { error }.
   */
  create(wanted) {
    if (!this.multi) return { room: this.only };
    if (this.map.size >= this.maxRooms) return { error: `This server is full (${this.maxRooms} rooms are open). Try again in a few minutes.` };
    let code = cleanCode(wanted);
    if (!code || this.map.has(code)) {
      do code = randomCode();
      while (this.map.has(code));
    }
    const room = new Room(code);
    this.map.set(code, room);
    return { room };
  }

  /** Drop rooms nobody has been connected to for idleMs. Returns the dropped rooms. */
  sweep(now = Date.now()) {
    const dropped = [];
    if (!this.multi) return dropped;
    for (const [code, room] of this.map) {
      if (room.sockets === 0 && now - room.emptySince > this.idleMs) {
        this.map.delete(code);
        dropped.push(room);
      }
    }
    return dropped;
  }
}

/**
 * Fixed-window counters per key: take('pin:1.2.3.4', 5, 60_000) is true the first 5 times a
 * minute. Old windows are swept now and then, so the map can't grow without end.
 */
export class RateLimiter {
  constructor() {
    this.windows = new Map();
    this.lastSweep = Date.now();
  }

  take(key, max, windowMs, now = Date.now()) {
    if (now - this.lastSweep > 60_000) this.sweep(now);
    let w = this.windows.get(key);
    if (!w || now >= w.until) {
      w = { count: 0, until: now + windowMs };
      this.windows.set(key, w);
    }
    if (w.count >= max) return false;
    w.count++;
    return true;
  }

  /** Has `key` used up its `max` in the current window? (Doesn't count as a try.) */
  isOver(key, max, now = Date.now()) {
    const w = this.windows.get(key);
    return Boolean(w && now < w.until && w.count >= max);
  }

  sweep(now = Date.now()) {
    this.lastSweep = now;
    for (const [k, w] of this.windows) if (now >= w.until) this.windows.delete(k);
  }
}

/** Constant-time PIN check (hashing first makes both sides the same length). */
export function pinMatches(given, pin) {
  if (!pin) return true;
  const h = (s) => createHash('sha256').update(String(s ?? '')).digest();
  return timingSafeEqual(h(given), h(pin));
}
