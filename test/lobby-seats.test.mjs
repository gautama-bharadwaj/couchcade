// The lobby's choices: who plays when the room holds more than a game seats, "I want this" pins, and the 3-2-1 start.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Session, COUNTDOWN_MS } from '../server/session.js';

const player = (id, bot = false) => ({ id, name: id, color: '#fff', connected: true, bot, input: { x: 0, y: 0, a: false, b: false } });
function setup(ids, bots = []) {
  const players = new Map([...ids.map((id) => [id, player(id)]), ...bots.map((id) => [id, player(id, true)])]);
  const lobby = { players, connectedCount: () => [...players.values()].filter((p) => p.connected).length, summary: () => [...players.values()], hostId: () => ids[0], afterTick() {} };
  const msgs = [];
  return { players, session: new Session(lobby, (m) => msgs.push(m)), msgs };
}

test('bots sit out before people, and the host can swap who plays', () => {
  const { session } = setup(['a', 'b', 'c'], ['bot1']);
  session.select('bazaar'); // seats 2
  assert.deepEqual(session.playingIds(), ['a', 'b']);
  session.setSeat('b', false);
  session.setSeat('c', true);
  assert.deepEqual(session.playingIds(), ['a', 'c']);
  assert.deepEqual(session.phaseMessage().seats, ['a', 'c']);
  session.setSeat('bot1', true);
  assert.match(session.start().error, /Choose who plays/);
  session.setSeat('bot1', false);
  assert.deepEqual(session.start(), {});
  assert.deepEqual(session.watching, ['b', 'bot1']);
  assert.equal(session.action('b', { key: 'x' }), false, 'a watcher cannot act in the game');
});

test('picking another game resets who plays', () => {
  const { session } = setup(['a', 'b', 'c']);
  session.select('bazaar');
  session.setSeat('a', false);
  session.select('deepdive');
  assert.deepEqual(session.playingIds(), ['a', 'b']);
  session.select('shed');
  assert.deepEqual(session.playingIds(), ['a', 'b', 'c']);
});

test('"I want this" pins toggle and clear when a game starts', () => {
  const { session } = setup(['a', 'b']);
  session.want('b', 'tunein');
  assert.deepEqual(session.phaseMessage().wants, { b: 'tunein' });
  session.want('b', 'tunein');
  assert.deepEqual(session.phaseMessage().wants, {});
  session.want('a', 'shed');
  session.select('shed');
  session.start();
  assert.deepEqual(session.phaseMessage().wants, {});
});

test('the countdown starts the game when it runs out, and can be cancelled', () => {
  const { session } = setup(['a', 'b']);
  session.select('shed');
  assert.deepEqual(session.countdown(), {});
  assert.ok(session.phaseMessage().countdown.msLeft > COUNTDOWN_MS - 100);
  assert.match(session.select('fuse').error, /starting/);
  session.cancelCountdown();
  assert.equal(session.phaseMessage().countdown, null);
  session.countdown();
  session.countdownUntil = Date.now() - 1;
  session.tick(1 / 60);
  assert.equal(session.phase, 'playing');
});

test('a countdown that can no longer start stays in the lobby', () => {
  const { session, players } = setup(['a', 'b']);
  session.select('bazaar');
  session.countdown();
  players.get('b').connected = false;
  session.countdownUntil = Date.now() - 1;
  session.tick(1 / 60);
  assert.equal(session.phase, 'lobby');
  assert.equal(session.countdownUntil, 0);
});
