// Let Me Finish: the tap lock, the holder rule, the hidden buzzer and challenges.
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.LOG_FILE ??= 'off';
process.env.LOG_LEVEL ??= 'error';

const { Lobby } = await import('../server/lobby.js');
const { default: finish, LOCK_S, targetFor } = await import('../server/games/finish.js');
const { CATEGORIES } = await import('../server/games/finish-prompts.js');

/** n human players (no bots, so nothing taps by itself). */
function table(n) {
  const lobby = new Lobby();
  const ids = [];
  for (let i = 0; i < n; i++) ids.push(lobby.join(`P${i}`).player.id);
  return { players: lobby.players, ids };
}
const run = (g, s, dt = 0.05) => { for (let t = 0; t < s; t += dt) g.update(dt); };
const toLive = (g) => { run(g, 4.1); assert.equal(g.snapshot().phase, 'live'); };
/** Ticks until the game reaches `phase` (at most a minute). */
function until(g, phase) {
  for (let t = 0; t < 60; t += 0.05) {
    if (g.snapshot().phase === phase) return;
    g.update(0.05);
  }
  assert.fail(`never reached ${phase}`);
}

test('prompts: never Q, X or Z, and every category has letters', () => {
  assert.ok(CATEGORIES.length >= 100);
  for (const [name, letters] of CATEGORIES) {
    assert.ok(letters.length >= 3, name);
    assert.ok(!/[QXZ]/.test(letters), name);
    assert.ok(/^[A-Z]+$/.test(letters), name);
  }
});

test('seats 3 to 10, fewer points to win with more people', () => {
  assert.equal(finish.minPlayers, 3);
  assert.equal(finish.maxPlayers, 10);
  assert.ok(targetFor(10) < targetFor(3));
});

test('a tap takes the word, locks every button for LOCK_S, and the holder must wait to be beaten', () => {
  const { players, ids: [a, b, c] } = table(3);
  const g = finish.create({ players });
  g.onAction(a, { key: 'tap' });
  assert.equal(g.snapshot().holder, null, 'no tapping before the round starts');
  toLive(g);
  g.onAction(a, { key: 'tap' });
  assert.equal(g.snapshot().holder, a);
  g.onAction(b, { key: 'tap' });
  assert.equal(g.snapshot().holder, a, 'locked right after a tap');
  assert.equal(g.playerView(b).screen.buzzer.locked, true);
  run(g, LOCK_S + 0.05);
  g.onAction(a, { key: 'tap' });
  assert.equal(g.snapshot().holder, a);
  assert.equal(g.snapshot().taps, 1, 'the holder cannot tap again');
  assert.equal(g.playerView(a).screen.buzzer.locked, true);
  assert.equal(g.playerView(c).screen.buzzer.locked, false);
  g.onAction(c, { key: 'tap' });
  assert.equal(g.snapshot().holder, c);
  assert.equal(g.snapshot().prev, a);
});

test('the buzzer time is never sent, and the holder scores when nobody challenges', () => {
  const { players, ids: [a] } = table(3);
  const g = finish.create({ players });
  toLive(g);
  g.onAction(a, { key: 'tap' });
  const snap = JSON.stringify(g.snapshot());
  assert.ok(!/buzzAt/.test(snap));
  assert.equal(g.snapshot().left, null);
  until(g, 'challenge');
  run(g, 5.1);
  const s = g.snapshot();
  assert.equal(s.phase, 'point');
  assert.equal(s.verdict.winner, a);
  assert.equal(s.players.find((p) => p.id === a).score, 1);
});

test('a challenge the room upholds gives the point to whoever had it before', () => {
  const { players, ids: [a, b, c, d] } = table(4);
  const g = finish.create({ players });
  toLive(g);
  g.onAction(a, { key: 'tap' });
  run(g, LOCK_S + 0.05);
  g.onAction(b, { key: 'tap' });
  until(g, 'challenge');
  g.onAction(b, { key: 'challenge' });
  assert.equal(g.snapshot().phase, 'challenge', 'the holder cannot challenge');
  g.onAction(c, { key: 'challenge' });
  assert.equal(g.snapshot().phase, 'vote');
  g.onAction(b, { key: 'vote', value: 'yes' }); // ignored: their own word
  g.onAction(a, { key: 'vote', value: 'no' });
  g.onAction(d, { key: 'vote', value: 'yes' });
  run(g, 0.1);
  const s = g.snapshot();
  assert.equal(s.phase, 'point');
  assert.equal(s.verdict.overturned, true);
  assert.equal(s.verdict.winner, a);
});

test('nobody tapping scores nobody; a tied vote lets the word stand; an overturned first tap scores nobody', () => {
  const { players, ids: [a, b, c, d] } = table(4);
  const g = finish.create({ players });
  toLive(g);
  until(g, 'point');
  assert.equal(g.snapshot().verdict.winner, null);
  until(g, 'ready');
  toLive(g);
  g.onAction(a, { key: 'tap' });
  until(g, 'challenge');
  g.onAction(b, { key: 'challenge' });
  g.onAction(c, { key: 'vote', value: 'yes' }); // b (no) vs c (yes), d never votes: a tie when time runs out
  until(g, 'point');
  assert.equal(g.snapshot().verdict.overturned, false);
  assert.equal(g.snapshot().verdict.winner, a);
  until(g, 'ready');
  toLive(g);
  g.onAction(a, { key: 'tap' });
  until(g, 'challenge');
  g.onAction(b, { key: 'challenge' });
  g.onAction(c, { key: 'vote', value: 'no' });
  g.onAction(d, { key: 'vote', value: 'no' });
  run(g, 0.1);
  assert.equal(g.snapshot().verdict.overturned, true);
  assert.equal(g.snapshot().verdict.winner, null, 'nobody had it before, so nobody scores');
});

test('the game ends when someone reaches the target', () => {
  const { players, ids: [a] } = table(3);
  const g = finish.create({ players });
  for (let r = 0; r < targetFor(3); r++) {
    toLive(g);
    g.onAction(a, { key: 'tap' });
    until(g, 'point');
    run(g, 4.1);
  }
  assert.equal(g.isOver(), true);
  assert.equal(g.results().standings[0].id, a);
});
