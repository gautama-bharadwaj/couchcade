// Every game, played start to finish by bots through the real Session, the way the server runs it:
// lobby → start → (rules skipped) → ticks → results → back to the lobby.
//
// Catches a game that throws (in update, snapshot or a phone view), a turn that never moves on, and
// a game that never ends. Each game runs at its smallest, a middle and its largest player count:
//   - all bots;
//   - one human who never touches their phone, with bots (turn timers must move them along;
//     smallest count only, where they hold up the most turns);
//   - one human who taps at random on whatever their phone offers, with bots (actions must be
//     checked, never trusted);
//   - one human who leaves partway through (largest count): a turn-based game waits for them once
//     (the TV's reconnect countdown), then plays on without them;
//   - one human whose phone drops just as the game needs their move, and comes back before the
//     countdown ends: the game must stay frozen (no bot or automatic move) until they're back.
// Time is simulated (Date.now is faked), so a 20-minute game takes well under a second.
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.LOG_FILE ??= 'off';
process.env.LOG_LEVEL ??= 'error';

let now = Date.now();
Date.now = () => now;

const { Lobby, MAX_PLAYERS } = await import('../server/lobby.js');
const { Session, RECONNECT_WAIT_MS } = await import('../server/session.js');
const { GAMES } = await import('../server/games/index.js');
const { encodeInk } = await import('../public/art/ink.js');

const DT = 1 / 20; // the server ticks at 60 Hz (dt capped at 0.1 s); 20 Hz keeps the test quick
// Longest a game may run in simulated time before it counts as stuck. Generous: a human who never
// taps uses up every turn timer (2½ minutes a turn in Tidewake).
const MAX_GAME_S = 4 * 3600;
const RESULTS_S = 10; // the results screen goes back to the lobby after 8 s
const WAIT_S = RECONNECT_WAIT_MS / 1000;
const BACK_AFTER_S = WAIT_S * 0.6; // the 'reconnects' human comes back this far into the countdown

// A sandbox to try the controller in, not a game: it never ends.
const ENDLESS = new Set(['sandbox']);

const pick = (list) => list[Math.floor(Math.random() * list.length)];

/** Everything a phone screen (see "Phone screens" in server/games/index.js) lets a player tap. */
function tapsOn(screen) {
  if (!screen) return [];
  const out = [];
  const each = (key, items, ok = () => true) => items?.forEach((o) => ok(o) && out.push({ key, value: String(o.id) }));
  if (screen.choose && !screen.choose.locked) each(screen.choose.key, screen.choose.options, (o) => !o.disabled);
  if (screen.hand) each(screen.hand.key, screen.hand.cards, (c) => c.playable !== false);
  screen.hands?.forEach((h) => each(h.key, h.cards, (c) => c.playable !== false));
  if (screen.grid && !screen.grid.locked) each(screen.grid.key, screen.grid.cells, (c) => !c.disabled);
  if (screen.hexmap && !screen.hexmap.locked) each(screen.hexmap.key, screen.hexmap.spots);
  if (screen.netmap && !screen.netmap.locked) screen.netmap.spots?.forEach((id) => out.push({ key: screen.netmap.key, value: String(id) }));
  if (screen.wheel && !screen.wheel.locked) out.push({ key: screen.wheel.key, value: String(Math.floor(Math.random() * screen.wheel.colors.length)) });
  if (screen.dial && !screen.dial.locked) out.push({ key: screen.dial.key, value: String(Math.floor(Math.random() * 101)) });
  if (screen.sketch && !screen.sketch.locked) out.push({ key: screen.sketch.key, value: pick([scribble(), scribble(), 'not ink!', '']) });
  if (screen.input) out.push({ key: screen.input.key, value: pick(['ocean 2', 'fire', 'moon 0', 'x 9', '', 'two words 1']) });
  if (screen.tally && !screen.tally.locked) {
    for (const g of screen.tally.groups) for (const r of g.rows) out.push({ key: screen.tally.key, value: `${g.id}:${r.id}:${pick(['+', '-'])}` });
  }
  screen.actions?.forEach((a) => !a.disabled && out.push({ key: a.key }));
  if (screen.buzzer && !screen.buzzer.locked) out.push({ key: screen.buzzer.key });
  return out;
}

/** A random drawing, as a phone's sketch pad sends it. */
function scribble() {
  const strokes = Array.from({ length: 1 + Math.floor(Math.random() * 5) }, () => ({
    pen: Math.floor(Math.random() * 11), width: Math.floor(Math.random() * 4), pts: Array.from({ length: 2 * (1 + Math.floor(Math.random() * 30)) }, () => Math.random() * 1000),
  }));
  return encodeInk(strokes);
}

/**
 * Plays one game. human: null (bots only), 'idle', 'random', 'leaves' or 'reconnects'.
 * Returns how many simulated seconds the game took.
 */
function play(def, n, human) {
  const lobby = new Lobby();
  const joined = human ? lobby.join('Human').player : null;
  const humanId = joined?.id ?? null;
  while (lobby.players.size < n) assert.ok(!lobby.addBot().error);
  const session = new Session(lobby, () => {});
  assert.deepEqual(session.select(def.id), {});
  assert.deepEqual(session.start(), {});
  assert.equal(session.phase, 'playing');
  session.rulesCmd('skip');

  const screens = def.controller?.type === 'screens';
  const leaveAt = 20 + Math.random() * 120;
  const label = `${def.id} with ${n} players${human ? ` (human ${human})` : ''}`;
  let t = 0;
  let waitedS = 0; // how long the session has paused the game for the human's dropped phone
  let dropped = false; // 'reconnects': their phone has dropped once
  let frozen = null; // the TV snapshot while the game waits for them: nothing may change
  for (let step = 1; session.phase === 'playing'; step++) {
    assert.ok(t < MAX_GAME_S, `${label} was still going after ${MAX_GAME_S / 60} minutes`);
    now += DT * 1000;
    t += DT;
    const me = humanId && lobby.players.get(humanId);
    if (human === 'leaves' && t > leaveAt && me?.connected) lobby.disconnect(humanId);
    // Drop just as the game needs their move (or after a while, for a game that never waits).
    let droppedOnMove = false;
    if (human === 'reconnects' && !dropped && t > 5 && (session.game?.waitingOn?.().includes(humanId) || t > leaveAt)) {
      droppedOnMove = session.game?.waitingOn?.().includes(humanId);
      lobby.disconnect(humanId);
      dropped = true;
    }
    if (human === 'reconnects' && dropped && !me.connected && (waitedS >= BACK_AFTER_S || (!session.wait && t > leaveAt + 600))) {
      assert.ok(!lobby.join('Human', joined.token).error);
    }
    if ((human === 'random' || human === 'leaves' || human === 'reconnects') && me?.connected) {
      if (screens && step % 10 === 0) {
        const taps = tapsOn(session.playerView(humanId)?.screen);
        if (taps.length) session.action(humanId, pick(taps));
      } else if (!screens && step % 5 === 0) {
        lobby.setInput(humanId, { x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, a: Math.random() < 0.3, b: Math.random() < 0.3 });
      }
    }
    const state = session.tick(DT);
    const waiting = session.wait?.ids.includes(humanId);
    if (droppedOnMove) assert.ok(waiting, `${label}: didn't wait for a phone that dropped on that player's move`);
    if (waiting) {
      waitedS += DT;
      assert.ok(!me.connected, `${label}: waiting for a player who is connected`);
      // Paused: no timer, bot or automatic move changes anything until they're back.
      const json = JSON.stringify(state.data);
      if (frozen !== null) assert.equal(json, frozen, `${label}: the game moved on while waiting for a dropped phone`);
      frozen = json;
      assert.ok(session.phaseMessage().waiting.msLeft <= RECONNECT_WAIT_MS);
    } else frozen = null;
    if (human === 'reconnects') assert.ok(!me.gone, `${label}: gave up on a player who came back in time`);
    // Someone who left is waited for once, then the game plays on without them.
    if (human === 'leaves') assert.ok(waitedS <= WAIT_S + 2 * DT, `${label}: waited ${waitedS.toFixed(1)} s for a player who left`);
    // What the server sends ~10 times a second: the TV snapshot and every phone's view.
    if (step % 3 === 0) {
      if (state) JSON.stringify(state.data);
      for (const id of lobby.players.keys()) JSON.stringify(session.playerView(id));
    }
  }

  assert.equal(session.phase, 'results');
  assert.ok(!session.wait, `${label}: still waiting after the game ended`);
  const { results } = session;
  assert.equal(typeof results?.title, 'string');
  assert.ok(!/aborted|crash/i.test(results.title), results.title);
  assert.ok(Array.isArray(results.standings));
  for (const s of results.standings) assert.ok(lobby.players.has(s.id), `standing for unknown player ${s.id}`);

  // The results screen hands back to the lobby by itself.
  for (let s = 0; s < RESULTS_S; s += 0.5) {
    now += 500;
    session.tick(0.1);
  }
  assert.equal(session.phase, 'lobby');
  return t;
}

const counts = (def) => [...new Set([def.minPlayers, Math.round((def.minPlayers + def.maxPlayers) / 2), def.maxPlayers])];

test('every game fits the lobby', () => {
  for (const def of GAMES) {
    assert.ok(def.minPlayers >= 1, `${def.id} minPlayers`);
    assert.ok(def.maxPlayers >= def.minPlayers, `${def.id} maxPlayers`);
    assert.ok(def.maxPlayers <= MAX_PLAYERS, `${def.id} says up to ${def.maxPlayers} players, but the lobby holds ${MAX_PLAYERS}`);
  }
});

for (const def of GAMES.filter((g) => !ENDLESS.has(g.id))) {
  test(`bots play ${def.title} to the end`, async (t) => {
    const ns = counts(def);
    const least = Math.max(2, def.minPlayers);
    for (const n of ns) await t.test(`${n} bots`, () => play(def, n, null));
    if (def.maxPlayers < 2) return;
    // A game with no turn timer (noTurnTimer) waits for a person as long as it takes, so it can't end around one who never taps.
    if (!def.noTurnTimer) await t.test(`${least} players, one human who never taps`, () => play(def, least, 'idle'));
    for (const n of ns.filter((n) => n >= 2)) await t.test(`${n} players, one human tapping at random`, () => play(def, n, 'random'));
    await t.test(`${def.maxPlayers} players, one human who leaves`, () => play(def, def.maxPlayers, 'leaves'));
    for (const n of ns.filter((n) => n >= 2)) await t.test(`${n} players, one human whose phone drops and comes back`, () => play(def, n, 'reconnects'));
  });
}
