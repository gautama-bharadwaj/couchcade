// Players can change their name on the couch; the remembered name is only a starting point.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Lobby } from '../server/lobby.js';

test('a player can rename themselves, and the name is cleaned the same way as on joining', () => {
  const lobby = new Lobby();
  const { player } = lobby.join('Gautam');
  assert.equal(lobby.rename(player.id, '  GB <3  ').player.name, 'GB 3');
  assert.equal(lobby.players.get(player.id).name, 'GB 3');
  assert.equal(lobby.rename(player.id, 'A very long name indeed').player.name.length, 16);
});

test('empty names, bots and unknown players are refused', () => {
  const lobby = new Lobby();
  const { player } = lobby.join('Gautam');
  assert.ok(lobby.rename(player.id, '   ').error);
  assert.ok(lobby.rename(player.id, '!!!').error);
  assert.equal(lobby.players.get(player.id).name, 'Gautam');
  const { player: bot } = lobby.addBot();
  assert.ok(lobby.rename(bot.id, 'Sneaky').error);
  assert.ok(lobby.rename('nope', 'X').error);
});

test('rejoining with a token keeps the new name when the phone sends it', () => {
  const lobby = new Lobby();
  const { player } = lobby.join('Gautam');
  lobby.rename(player.id, 'GB');
  lobby.disconnect(player.id);
  assert.equal(lobby.join('GB', player.token).player.name, 'GB');
});
