// Games for 9 or 10 players: the lobby holds 10, and the games that allow that many keep their
// length down (Tint & Tell and Tune In stop after 8 turns, Doodle Post books stop at 8 pages).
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

test('the six party games allow 10', () => {
  for (const id of ['openmic', 'tales', 'hoard', 'tunein', 'tint', 'doodle']) assert.equal(gamesById.get(id).maxPlayers, 10, id);
});

for (const [id, key] of [['tint', 'turns'], ['tunein', 'turns'], ['doodle', 'steps']]) {
  test(`${id}: 8 ${key} with 9 or 10 players, everyone at 8`, () => {
    const def = gamesById.get(id);
    for (const [n, want] of [[8, 8], [9, 8], [10, 8]]) {
      const game = def.create({ players: table(n) });
      assert.equal(game.snapshot()[key], want, `${n} players`);
    }
  });
}
