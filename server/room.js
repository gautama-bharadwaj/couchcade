// A room: one lobby, one game, the TVs that show it and the phones that play it.
//
// On a LAN the server has a single room, which every TV and phone shares, as it always did.
// With rooms on (see rooms.js), every TV page gets its own room and code, so several groups can
// play at once on one server without seeing each other. Nothing in here knows which: a room only
// ever talks to its own sockets.

import { log } from './log.js';
import { Lobby } from './lobby.js';
import { Session } from './session.js';

// A TV that falls this far behind (a frozen or throttled tab) skips frames instead of queueing
// them, so it catches up to the present the moment it recovers. Same idea for phones, smaller.
const TV_BACKLOG_BYTES = 64 * 1024;
const PHONE_BACKLOG_BYTES = 16 * 1024;
// Turn-based games often don't change for many ticks; the TV then gets a repeat at least this often.
const TV_KEEPALIVE_MS = 1000;

/** Server-wide counters for the log and /api/logs, shared by every room. */
export const stats = { since: performance.now(), msgsIn: 0, msgsOut: 0, bytesOut: 0, ticks: 0, workSum: 0, workMax: 0, gapMax: 0, tvSkipped: 0, viewsSkipped: 0 };
export function resetStats() {
  Object.assign(stats, { since: performance.now(), msgsIn: 0, msgsOut: 0, bytesOut: 0, ticks: 0, workSum: 0, workMax: 0, gapMax: 0, tvSkipped: 0, viewsSkipped: 0 });
}

export function rawSend(ws, data) {
  ws.send(data);
  stats.msgsOut++;
  stats.bytesOut += data.length;
}

export function send(ws, obj) {
  if (ws.readyState === ws.OPEN) rawSend(ws, JSON.stringify(obj));
}

export class Room {
  /** @param {string|null} code  null for the LAN's single room */
  constructor(code) {
    this.code = code;
    this.tag = code ? `[${code}] ` : '';
    this.tvs = new Set();
    this.phones = new Set();
    this.lobby = new Lobby();
    this.session = new Session(this.lobby, (msg) => {
      // A phase change can swap the phone's screen; make sure every phone gets a fresh view after it.
      for (const c of this.phones) c.lastView = null;
      this.broadcastAll(msg);
      if (msg.phase === 'playing') this.queueViews();
    });
    this.session.tag = this.tag;
    this.lastTvData = '';
    this.lastTvSentAt = 0;
    this.viewsQueued = false;
    this.createdAt = Date.now();
    this.emptySince = Date.now(); // when its last socket left (rooms.js drops rooms empty for long)
  }

  get sockets() {
    return this.tvs.size + this.phones.size;
  }

  addTv(ws) {
    this.tvs.add(ws);
    this.lastTvSentAt = 0; // the new TV needs a snapshot now, even if the game hasn't changed
  }

  remove(ws) {
    this.tvs.delete(ws);
    this.phones.delete(ws);
    if (!this.sockets) this.emptySince = Date.now();
  }

  /** Is this player connected on a socket other than `ws`? */
  otherSocketFor(ws) {
    for (const c of this.phones) if (c !== ws && c.playerId === ws.playerId) return c;
    return null;
  }

  broadcastTv(obj) {
    const data = JSON.stringify(obj);
    for (const tv of this.tvs) if (tv.readyState === tv.OPEN) rawSend(tv, data);
  }

  broadcastAll(obj) {
    const data = JSON.stringify(obj);
    for (const set of [this.tvs, this.phones]) for (const c of set) if (c.readyState === c.OPEN) rawSend(c, data);
  }

  /**
   * One server tick. Returns how long it took (ms). A game bug ends that game (back to the
   * lobby) instead of crashing the server for everyone.
   */
  tick(dt, tick, viewEvery) {
    let state = null;
    try {
      state = this.session.tick(dt);
    } catch (err) {
      log.error('game', `${this.tag}${this.session.selectedId} crashed during a tick; ending it`, err);
      this.session.abort('Game stopped after an error');
      return;
    }
    if (state) this.sendTvState(state, tick);
    // Per-player phone updates at ~10/s.
    if (state && tick % viewEvery === 0) this.pushViews();
  }

  // TV snapshots. Card games change a few times a second at most, so most ticks would resend the
  // same JSON; skip those (with a repeat now and then, in case anything was missed).
  sendTvState(state, tick) {
    if (!this.tvs.size) return;
    const body = JSON.stringify(state.data);
    const now = performance.now();
    if (body === this.lastTvData && now - this.lastTvSentAt < TV_KEEPALIVE_MS) return;
    this.lastTvData = body;
    this.lastTvSentAt = now;
    // Built by hand so the snapshot is stringified once, not once for the check and again to send.
    const data = `{"t":"state","gameId":${JSON.stringify(state.gameId)},"tick":${tick},"pads":${JSON.stringify(this.pads())},"data":${body}}`;
    for (const tv of this.tvs) {
      if (tv.readyState !== tv.OPEN) continue;
      if (tv.bufferedAmount > TV_BACKLOG_BYTES) {
        stats.tvSkipped++;
        continue;
      }
      rawSend(tv, data);
    }
  }

  /** Which buttons each phone holds right now, e.g. { '1': 'a', '2': '' }. Drives the overlay's press lights. */
  pads() {
    const out = {};
    for (const p of this.lobby.players.values()) if (!p.bot) out[p.id] = (p.input.a ? 'a' : '') + (p.input.b ? 'b' : '');
    return out;
  }

  // Phone views. Only changed views go out: in card games most phones' screens don't change
  // between updates, and every message costs Wi-Fi airtime that the other phones' presses need.
  pushViews() {
    this.viewsQueued = false;
    for (const c of this.phones) {
      if (c.readyState !== c.OPEN) continue;
      let data;
      try {
        data = this.session.playerView(c.playerId);
      } catch (err) {
        const n = log.every(`view-error:${this.code}`, 5000);
        if (n) log.error('game', `${this.tag}${this.session.selectedId} playerView failed`, err);
        continue;
      }
      if (!data) continue;
      const json = JSON.stringify({ t: 'you', data });
      if (json === c.lastView) continue;
      // Wi-Fi is stalled for this phone: leave lastView alone so the newest view goes out once it drains.
      if (c.bufferedAmount > PHONE_BACKLOG_BYTES) {
        stats.viewsSkipped++;
        continue;
      }
      c.lastView = json;
      rawSend(c, json);
    }
  }

  // After a tap, everyone's view is refreshed right away, but taps that arrive together (bots
  // acting in the same tick, several phones at once) share one refresh.
  queueViews() {
    if (this.viewsQueued) return;
    this.viewsQueued = true;
    setImmediate(() => this.pushViews());
  }

  /** The TV's latency overlay (L), once a second. */
  sendNet(tickHz, tickMaxMs) {
    if (!this.tvs.size) return;
    const players = [];
    for (const c of this.phones) {
      if (!c.net) continue;
      const n = c.net;
      const p = this.lobby.players.get(c.playerId);
      players.push({
        id: c.playerId,
        name: p?.name ?? '?',
        color: p?.color ?? '#888',
        rtt: n.rtts.at(-1) ?? null,
        rttMax: n.rtts.length ? Math.max(...n.rtts) : null,
        gapMax: Math.round(n.gapMax),
        rate: n.inputs,
      });
      n.gapMax = 0;
      n.inputs = 0;
    }
    this.broadcastTv({ t: 'net', tickHz, tickMaxMs, players });
  }

  /** Drop long-gone players. Mid-game, keep everyone's seat (long turn-based games), so only outside games. */
  prune() {
    if (this.session.phase === 'playing') return;
    const gone = this.lobby.prune();
    if (gone.length) {
      log.info('lobby', `${this.tag}Removed after a minute away: #${gone.join(', #')}`);
      this.session.changed();
    }
  }
}
