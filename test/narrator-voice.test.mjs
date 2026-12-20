// The natural narrator voice (public/tv/voice/): the name list only uses sounds the model knows,
// and the lobby tells the TV the selected game's first rules line so it can be made before the start.
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.LOG_FILE ??= 'off';
process.env.LOG_LEVEL ??= 'error';

const { NAMES } = await import('../public/tv/voice/names.js');
const { VOCAB } = await import('../public/tv/voice/vocab.js');
const { Lobby } = await import('../server/lobby.js');
const { Session } = await import('../server/session.js');
const { GAMES } = await import('../server/games/index.js');

test('every name is upper case, stressed, and spelled with sounds Kokoro knows', () => {
  for (const [name, ph] of Object.entries(NAMES)) {
    assert.match(name, /^[A-Z]+$/, name);
    assert.ok(ph.includes('ˈ'), `${name} has a stressed syllable`);
    for (const c of ph) assert.ok(VOCAB[c] != null, `${name}: "${c}" is not a Kokoro sound`);
  }
});

test('the lobby sends the selected game first rules line, and only in the lobby', () => {
  const lobby = new Lobby();
  lobby.join('Priya');
  lobby.addBot();
  const session = new Session(lobby, () => {});
  const def = GAMES.find((g) => g.rules?.length && g.rulesVoice !== false && g.minPlayers <= 2);
  assert.deepEqual(session.select(def.id), {});
  assert.equal(session.phaseMessage().firstRule, def.rules[0].text);
  assert.deepEqual(session.start(), {});
  assert.equal(session.phaseMessage().firstRule, null);
});
