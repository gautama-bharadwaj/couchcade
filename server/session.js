// Session = the flow every game shares:
//
//   lobby ──start──▶ playing ──game.isOver()──▶ results ──(8 s or host)──▶ lobby
//     ▲                 │
//     └──── host ends ──┘
//
// Games never deal with joining, picking or starting. They only implement the contract in games/index.js.
//
// How-to-play intro: a game with `rules` (see games/index.js) opens with them. The game is
// created but paused (no update(), no taps) while the TV plays the steps; the host or TV can
// skip, step back and forth, or replay them later in the game.
//
// Waiting for a dropped phone: when a game is waiting on a human (see `waitingOn` in
// games/index.js) whose phone has disconnected, the game is paused the same way and the TV counts
// down RECONNECT_WAIT_MS for them to come back. If they do, they carry on with their own move. If
// the time runs out (or the host chooses to play on), they are marked `gone` and the game moves
// them along as it always has: a bot-style move, a skipped turn. They stay `gone`, so the table
// doesn't wait again on every one of their turns, until their phone reconnects.

import { ARENA } from './arena.js';
import { GAMES, TABS, gamesById, gameList } from './games/index.js';
import { log } from './log.js';
import { MAX_PLAYERS } from './lobby.js';

const RESULTS_MS = 8000;
// Hold to start: everyone sees 3-2-1 on the TV and their phones before the game opens; the host can cancel.
export const COUNTDOWN_MS = 3000;
// Long enough to unlock a phone, rejoin the Wi-Fi or reload the page (and scan the code again);
// short enough that a table whose player really left isn't stuck for long.
export const RECONNECT_WAIT_MS = 45_000;
// How long a rules step stays up when it doesn't say: about the time the narrator takes to read
// the text, plus a beat to look at the picture.
const playerRange = (g) => (g.minPlayers === g.maxPlayers ? `${g.minPlayers}` : `${g.minPlayers}–${g.maxPlayers}`);
const stepMs = (step) => 1000 * (step.seconds ?? Math.min(14, 2.5 + 0.4 * String(step.text).split(/\s+/).length));

export class Session {
  /**
   * @param {import('./lobby.js').Lobby} lobby
   * @param {(msg: object) => void} onPhaseChange  called with the public phase message whenever it changes
   */
  constructor(lobby, onPhaseChange) {
    this.lobby = lobby;
    this.onPhaseChange = onPhaseChange;
    this.phase = 'lobby';
    this.selectedId = GAMES[0].id;
    this.game = null; // running instance
    this.results = null;
    this.resultsUntil = 0;
    this.intro = null; // { step, stepAt } while the rules play; the game is paused meanwhile
    this.waitFrom = new Map(); // id -> when the game first waited on this player since their phone dropped
    this.wait = null; // { ids, until } while the game is paused for dropped phones
    this.waitKey = '';
    this.tag = ''; // '[ABCD] ' in the log when the server runs several rooms
    this.wants = new Map(); // player id -> game id they tapped "I want this" on (lobby only; the host still decides)
    this.picks = null; // Set of player ids the host chose to play, when more are in the room than the game seats
    this.countdownUntil = 0; // while the 3-2-1 runs before a start
    this.watching = []; // ids sitting this game out (the host chose others), for their phones and the TV
  }

  get def() {
    return gamesById.get(this.selectedId);
  }

  /** Message every client gets on connect and on any change. */
  phaseMessage() {
    return {
      t: 'phase',
      phase: this.phase,
      gameId: this.selectedId,
      games: gameList(),
      tabs: TABS,
      controller: this.def.controller,
      hostId: this.lobby.hostId(),
      players: this.lobby.summary(),
      maxPlayers: MAX_PLAYERS,
      wants: Object.fromEntries([...this.wants].filter(([id]) => this.lobby.players.has(id))),
      // Who plays the selected game: everyone connected, unless the game seats fewer (then the host chooses).
      seats: this.phase === 'lobby' ? this.playingIds() : null,
      watching: this.phase === 'playing' ? this.watching : [],
      countdown: this.countdownUntil ? { msLeft: Math.max(0, this.countdownUntil - Date.now()) } : null,
      results: this.results,
      rules: this.phase === 'playing' ? this.def.rules ?? null : null,
      rulesVoice: this.def.rulesVoice !== false, // false: the TV shows the rules without reading them out
      // In the lobby, the selected game's first rules line, so the TV's narrator can make it before the start.
      firstRule: this.phase === 'lobby' && this.def.rulesVoice !== false ? this.def.rules?.[0]?.text ?? null : null,
      // msLeft is for this step, as of sending; the TV counts down from when it arrives.
      // Paused for phones that dropped: who, and ms left (as of sending) before the game plays on.
      waiting: this.wait ? { players: this.wait.ids, msLeft: Math.max(0, this.wait.until - Date.now()) } : null,
      intro: this.intro ? { step: this.intro.step, id: this.intro.stepAt, msLeft: Math.max(0, Math.round(this.intro.stepAt + stepMs(this.def.rules[this.intro.step]) - Date.now())) } : null,
    };
  }

  changed() {
    this.onPhaseChange(this.phaseMessage());
  }

  select(gameId) {
    if (this.phase !== 'lobby' || !gamesById.has(gameId)) return { error: 'cannot select now' };
    if (this.countdownUntil) return { error: 'The game is starting' };
    if (gameId !== this.selectedId) this.picks = null;
    this.selectedId = gameId;
    this.changed();
    return {};
  }

  /**
   * Who would play the selected game: every connected player, or when the room holds more than the game
   * seats, the host's picks (by default the humans who joined first, then bots, up to the game's limit).
   */
  playingIds() {
    const here = [...this.lobby.players.values()].filter((p) => p.connected);
    const max = this.def.maxPlayers;
    if (here.length <= max) return here.map((p) => p.id);
    if (this.picks) return here.filter((p) => this.picks.has(p.id)).map((p) => p.id);
    return [...here.filter((p) => !p.bot), ...here.filter((p) => p.bot)].slice(0, max).map((p) => p.id);
  }

  /** Host: tick or untick a player for the selected game (only matters when more are here than it seats). */
  setSeat(id, play) {
    if (this.phase !== 'lobby' || this.countdownUntil) return { error: 'Choose who plays in the lobby' };
    if (!this.lobby.players.has(id)) return {};
    this.picks = new Set(this.playingIds());
    if (play) this.picks.add(id);
    else this.picks.delete(id);
    this.changed();
    return {};
  }

  /** Any player: pin (or with null, unpin) the game they'd like to play next. Shown on the TV shelf. */
  want(id, gameId) {
    if (this.phase !== 'lobby' || !this.lobby.players.has(id)) return {};
    if (gameId && gamesById.has(gameId) && this.wants.get(id) !== gameId) this.wants.set(id, gameId);
    else this.wants.delete(id);
    this.changed();
    return {};
  }

  /** Checks the selected game can start with who would play. Returns an error message or null. */
  startProblem() {
    const n = this.playingIds().length;
    const here = this.lobby.connectedCount();
    if (n < this.def.minPlayers) {
      return here > this.def.maxPlayers ? `Choose who plays: ${this.def.title} seats ${playerRange(this.def)}` : `${this.def.title} needs at least ${this.def.minPlayers} player(s)`;
    }
    if (n > this.def.maxPlayers) return `Choose who plays: ${this.def.title} seats ${playerRange(this.def)}`;
    return null;
  }

  /** Host: start with a 3-2-1 everyone sees. tick() starts the game when it runs out; cancelCountdown() stops it. */
  countdown() {
    if (this.phase !== 'lobby') return { error: 'already playing' };
    if (this.countdownUntil) return {};
    const problem = this.startProblem();
    if (problem) return { error: problem };
    this.countdownUntil = Date.now() + COUNTDOWN_MS;
    this.changed();
    return {};
  }

  cancelCountdown() {
    if (!this.countdownUntil) return {};
    this.countdownUntil = 0;
    this.changed();
    return {};
  }

  start() {
    if (this.phase !== 'lobby') return { error: 'already playing' };
    this.countdownUntil = 0;
    const problem = this.startProblem();
    if (problem) return { error: problem };
    const ids = new Set(this.playingIds());
    const n = ids.size;
    for (const p of this.lobby.players.values()) delete p.gone;
    this.clearWait();
    // Everyone plays: games get the lobby's own map (as always). Some watch: only the chosen players.
    this.watching = [...this.lobby.players.values()].filter((p) => p.connected && !ids.has(p.id)).map((p) => p.id);
    const players = this.watching.length ? new Map([...this.lobby.players].filter(([id]) => ids.has(id))) : this.lobby.players;
    this.wants.clear();
    this.game = this.def.create({ players, arena: ARENA });
    this.results = null;
    this.phase = 'playing';
    this.startedAt = Date.now();
    this.intro = this.def.rules?.length ? { step: 0, stepAt: Date.now() } : null;
    log.info('session', `${this.tag}${this.def.title} started with ${n} players${this.watching.length ? ` (${this.watching.length} watching)` : ''}`, this.lobby.summary().filter((p) => !this.watching.includes(p.id)).map((p) => `${p.name}${p.connected ? '' : ' (away)'}`));
    this.changed();
    return {};
  }

  addBot() {
    if (this.phase !== 'lobby') return { error: 'Add bots in the lobby' };
    const r = this.lobby.addBot();
    if (!r.error) this.changed();
    return r;
  }

  removeBot() {
    if (this.phase !== 'lobby') return { error: 'Remove bots in the lobby' };
    const r = this.lobby.removeBot();
    if (!r.error) this.changed();
    return r;
  }

  /**
   * Host or TV controls for the rules: 'show' (replay from the start, mid-game), 'next', 'back',
   * 'skip'. Next on the last step, or skip, unpauses the game.
   */
  rulesCmd(what) {
    const steps = this.def.rules;
    if (this.phase !== 'playing' || !steps?.length) return { error: 'No rules to show now' };
    if (what === 'show') this.intro = { step: 0, stepAt: Date.now() };
    else if (!this.intro) return {};
    else if (what === 'skip') this.intro = null;
    else if (what === 'next') this.goStep(this.intro.step + 1);
    else if (what === 'back') this.goStep(Math.max(0, this.intro.step - 1));
    else return { error: 'unknown rules command' };
    this.changed();
    return {};
  }

  /** Host or TV: stop waiting for the players whose phones dropped, and play on without them. */
  skipWait() {
    if (this.phase !== 'playing' || !this.wait) return {};
    for (const id of this.wait.ids) this.markGone(id, 'the host played on');
    this.updateWait();
    return {};
  }

  markGone(id, why) {
    const p = this.lobby.players.get(id);
    if (!p || p.gone) return;
    p.gone = true;
    log.info('session', `${this.tag}Playing on without ${p.name} (#${id}): ${why}`);
  }

  clearWait() {
    this.waitFrom.clear();
    this.wait = null;
    this.waitKey = '';
  }

  /**
   * Who the game is waiting on whose phone has dropped (and hasn't run out of time). Sets
   * this.wait, and tells everyone when that changes. Returns true while the game should pause.
   */
  updateWait() {
    const now = Date.now();
    const players = this.lobby.players;
    for (const id of this.waitFrom.keys()) if (players.get(id)?.connected) this.waitFrom.delete(id); // back: a fresh wait next time
    const ids = [];
    let until = 0;
    for (const id of new Set(this.game.waitingOn?.() ?? [])) {
      const p = players.get(id);
      if (!p || p.bot || p.connected || p.gone) continue;
      // A fresh countdown for each drop (lastSeen is when the phone dropped), even one between two ticks.
      if (!(this.waitFrom.get(id) >= p.lastSeen)) this.waitFrom.set(id, now);
      const end = this.waitFrom.get(id) + RECONNECT_WAIT_MS;
      if (now >= end) {
        this.markGone(id, `no phone for ${RECONNECT_WAIT_MS / 1000} s`);
        continue;
      }
      ids.push(id);
      until = Math.max(until, end);
    }
    const key = ids.length ? `${ids.join(',')}@${until}` : '';
    if (key !== this.waitKey) {
      this.waitKey = key;
      this.wait = ids.length ? { ids, until } : null;
      this.changed();
    }
    return ids.length > 0;
  }

  goStep(i) {
    if (i >= this.def.rules.length) this.intro = null;
    else this.intro = { step: i, stepAt: Date.now() };
  }

  /** Host ends the current game early, or skips the results screen. */
  end() {
    if (this.phase === 'playing') {
      this.results = this.game.results();
      this.game = null;
      this.clearWait();
      log.info('session', `${this.tag}${this.def.title} ended early by the host after ${this.minutes()}`);
      this.toLobby();
    } else if (this.phase === 'results') {
      this.toLobby();
    }
  }

  /** A game threw. Drop it and go back to the lobby so everyone can keep playing something. */
  abort(title) {
    if (this.phase !== 'playing') return;
    let standings = [];
    try {
      standings = this.game?.results()?.standings ?? [];
    } catch {}
    this.results = { title, standings };
    log.warn('session', `${this.tag}${this.def.title} aborted after ${this.minutes()}`);
    this.game = null;
    this.intro = null;
    this.clearWait();
    this.phase = 'results'; // show what happened, then back to the lobby as usual
    this.resultsUntil = Date.now() + RESULTS_MS;
    this.changed();
  }

  minutes() {
    const s = Math.round((Date.now() - (this.startedAt ?? Date.now())) / 1000);
    return s < 90 ? `${s} s` : `${Math.round(s / 60)} min`;
  }

  toLobby() {
    this.phase = 'lobby';
    this.watching = [];
    this.game = null;
    this.intro = null;
    this.clearWait();
    for (const p of this.lobby.players.values()) delete p.gone;
    this.changed();
  }

  /** Called every server tick. Returns the TV state message, or null. */
  tick(dt) {
    if (this.countdownUntil && Date.now() >= this.countdownUntil) {
      const r = this.start(); // checks again: someone may have left during the count
      if (r.error) this.changed();
    }
    if (this.phase === 'playing' && this.intro) {
      // Paused for the rules: the TV still gets the board (drawn under the rules), nothing moves.
      if (Date.now() >= this.intro.stepAt + stepMs(this.def.rules[this.intro.step])) {
        this.goStep(this.intro.step + 1);
        this.changed();
      }
      return { t: 'state', gameId: this.selectedId, data: this.game.snapshot() };
    }
    if (this.phase === 'playing' && this.updateWait()) {
      // Paused for a dropped phone: nothing moves (no timers, no bots), but phones can still tap.
      return { t: 'state', gameId: this.selectedId, data: this.game.snapshot() };
    }
    if (this.phase === 'playing') {
      this.game.update(dt);
      this.lobby.afterTick();
      if (this.game.isOver()) {
        this.results = this.game.results();
        this.phase = 'results';
        log.info('session', `${this.tag}${this.def.title} finished after ${this.minutes()}: ${this.results?.title ?? ''}`);
        this.resultsUntil = Date.now() + RESULTS_MS;
        this.game = null;
        this.clearWait();
        this.changed();
        return null;
      }
      return { t: 'state', gameId: this.selectedId, data: this.game.snapshot() };
    }
    if (this.phase === 'results' && Date.now() > this.resultsUntil) this.toLobby();
    return null;
  }

  /** A tap from a phone on a screens game. Returns true if the game took it. */
  action(id, action) {
    if (this.phase !== 'playing' || this.intro || !this.game?.onAction) return false;
    const player = this.lobby.players.get(id);
    if (!player || typeof action?.key !== 'string' || this.watching.includes(id)) return false;
    const max = this.def.maxActionValue ?? 200; // a game that takes drawings allows more (see games/index.js)
    this.game.onAction(id, { key: action.key.slice(0, 40), value: typeof action.value === 'string' ? action.value.slice(0, max) : undefined });
    return true;
  }

  playerView(id) {
    return this.phase === 'playing' && !this.intro && this.game?.playerView ? this.game.playerView(id) : null;
  }
}
