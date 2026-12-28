// Games for 9 or 10 players: the lobby holds 10, and the games that allow that many keep their
// length down (Doodle Post books stop at 8 pages; everyone still draws or guesses on every page).
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.LOG_FILE ??= 'off';
process.env.LOG_LEVEL ??= 'error';

const { Lobby, MAX_PLAYERS, COLORS } = await import('../server/lobby.js');
const { gamesById } = await import('../server/games/index.js');

function table(n) {
  const lobby = new Lobby();
  for (let i = 0; i < n; i++) lobby.addBot();
  return lobby.players;
}

test('the lobby holds 10 players, each with their own colour', () => {
  assert.equal(MAX_PLAYERS, 10);
  assert.equal(new Set(COLORS).size, 10);
  const lobby = new Lobby();
  for (let i = 0; i < 10; i++) assert.ok(lobby.addBot().player);
  assert.ok(lobby.addBot().error);
  assert.equal(new Set([...lobby.players.values()].map((p) => p.name)).size, 10);
});

test('the party games and the hidden-team games allow 10', () => {
  for (const id of ['openmic', 'tales', 'crasher', 'hoard', 'tunein', 'tint', 'doodle', 'henhouse', 'wreckers']) assert.equal(gamesById.get(id).maxPlayers, 10, id);
});

test('tint and tunein: everyone gets a turn with 9 or 10 players', () => {
  for (const id of ['tint', 'tunein']) {
    for (const n of [9, 10]) assert.equal(gamesById.get(id).create({ players: table(n) }).snapshot().turns, n, `${id}, ${n} players`);
  }
});

test('doodle: books stop at 8 pages with 9 or 10 players (everyone still plays every page)', () => {
  for (const [n, want] of [[8, 8], [9, 8], [10, 8]]) assert.equal(gamesById.get('doodle').create({ players: table(n) }).snapshot().steps, want, `${n} players`);
});
