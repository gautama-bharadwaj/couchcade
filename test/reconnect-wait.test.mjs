// The session pauses a game whose move belongs to a player with a dropped phone, counts down
// RECONNECT_WAIT_MS on the TV, and only then lets the game move them along (player.gone).
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.LOG_FILE ??= 'off';
process.env.LOG_LEVEL ??= 'error';

let now = Date.now();
Date.now = () => now;

const { Lobby } = await import('../server/lobby.js');
const { Session, RECONNECT_WAIT_MS } = await import('../server/session.js');

/** A session mid-game with two humans and a bot, running a stand-in game whose turn is `turn`. */
function setup() {
  const lobby = new Lobby();
  const ann = lobby.join('Ann').player;
  const bo = lobby.join('Bo').player;
  const bot = lobby.addBot().player;
  const session = new Session(lobby, () => {});
  session.select('shed');
  assert.deepEqual(session.start(), {});
  session.rulesCmd('skip');
  const game = { turn: ann.id, updates: 0, update() { this.updates++; }, snapshot: () => ({}), isOver: () => false, results: () => ({ title: '', standings: [] }), waitingOn() { return [this.turn]; } };
  session.game = game;
  const tick = (s = 0.05) => {
    now += s * 1000;
    return session.tick(s);
  };
  return { lobby, session, game, ann, bo, bot, tick };
}

test('plays on as normal while the player whose move it is stays connected', () => {
  const { session, game, tick } = setup();
  tick();
  assert.equal(game.updates, 1);
  assert.equal(session.wait, null);
  assert.equal(session.phaseMessage().waiting, null);
});

test('a dropped phone pauses the game, and coming back in time resumes it with nobody gone', () => {
  const { lobby, session, game, ann, tick } = setup();
  lobby.disconnect(ann.id);
  const state = tick();
  assert.ok(state, 'the TV still gets the board while paused');
  assert.equal(game.updates, 0);
  assert.deepEqual(session.phaseMessage().waiting, { players: [ann.id], msLeft: RECONNECT_WAIT_MS });
  tick(RECONNECT_WAIT_MS / 2000);
  assert.equal(game.updates, 0);
  assert.equal(session.phaseMessage().waiting.msLeft, RECONNECT_WAIT_MS / 2);
  lobby.join('Ann', ann.token);
  tick();
  assert.equal(game.updates, 1);
  assert.equal(session.wait, null);
  assert.ok(!ann.gone);
  // A later drop gets a fresh countdown.
  lobby.disconnect(ann.id);
  tick();
  assert.equal(session.phaseMessage().waiting.msLeft, RECONNECT_WAIT_MS);
});

test('when the countdown runs out the player is gone and the game moves them along, once', () => {
  const { lobby, session, game, ann, bo, tick } = setup();
  lobby.disconnect(ann.id);
  tick();
  tick(RECONNECT_WAIT_MS / 1000 - 0.1);
  assert.equal(game.updates, 0);
  assert.ok(!ann.gone);
  tick(0.2);
  assert.ok(ann.gone);
  assert.equal(game.updates, 1);
  assert.equal(session.wait, null);
  // Their next turn doesn't wait again while they're still away.
  game.turn = bo.id;
  tick();
  game.turn = ann.id;
  tick();
  assert.equal(game.updates, 3);
  // Back: no longer gone, and the game waits for them again next time.
  lobby.join('Ann', ann.token);
  assert.ok(!ann.gone);
  lobby.disconnect(ann.id);
  tick();
  assert.deepEqual(session.wait?.ids, [ann.id]);
});

test('the host can play on without them', () => {
  const { lobby, session, game, ann, tick } = setup();
  lobby.disconnect(ann.id);
  tick();
  assert.equal(game.updates, 0);
  assert.deepEqual(session.skipWait(), {});
  assert.ok(ann.gone);
  tick();
  assert.equal(game.updates, 1);
});

test('never waits for bots or players the game does not need', () => {
  const { lobby, session, game, bo, bot, tick } = setup();
  lobby.disconnect(bo.id); // not their move
  tick();
  assert.equal(game.updates, 1);
  game.turn = bot.id;
  tick();
  assert.equal(game.updates, 2);
  assert.equal(session.wait, null);
});

test('taps from other phones still arrive while paused, and the game ending clears the wait', () => {
  const { lobby, session, game, ann, bo, tick } = setup();
  const taps = [];
  game.onAction = (id, a) => taps.push([id, a.key]);
  lobby.disconnect(ann.id);
  tick();
  assert.ok(session.action(bo.id, { key: 'sel' }));
  assert.deepEqual(taps, [[bo.id, 'sel']]);
  session.end();
  assert.equal(session.phase, 'lobby');
  assert.equal(session.wait, null);
  assert.equal(session.phaseMessage().waiting, null);
});
