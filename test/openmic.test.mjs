import test from 'node:test';
import assert from 'node:assert/strict';
import openmic, { norm, scoreDuel, MAX_ANSWER } from '../server/games/openmic.js';
import { PROMPTS, SPARES } from '../server/games/openmic-prompts.js';

test('prompts: plenty, no repeats, no stray placeholders', () => {
  assert.ok(PROMPTS.length >= 500, `only ${PROMPTS.length} prompts`);
  const seen = new Set();
  for (const p of PROMPTS) {
    const k = p.toLowerCase();
    assert.ok(!seen.has(k), `repeated prompt: ${p}`);
    seen.add(k);
    assert.ok(!/\{(?!name\})/.test(p), `unknown placeholder in: ${p}`);
    assert.ok(p.length <= 90, `prompt too long to read aloud: ${p}`);
  }
  for (const s of SPARES) assert.ok(s.length <= MAX_ANSWER, `spare joke too long: ${s}`);
});

test('echo compares words, not case or punctuation', () => {
  assert.equal(norm('The Pizza!'), norm('pizza'));
  assert.equal(norm('A big   hat.'), norm('big hat'));
  assert.notEqual(norm('pizza'), norm('pizzas'));
});

test('duel scoring', () => {
  const a = { spare: false };
  // 3 votes to 1 in round 1: 300 + 100 win vs 100.
  assert.deepEqual(scoreDuel([a, a], [3, 1], 4, 1).pts, [400, 100]);
  // A clean sweep is a Mic Drop: 400 + 100 + 200, doubled in round 2.
  const sweep = scoreDuel([a, a], [0, 4], 4, 2);
  assert.equal(sweep.micDrop, true);
  assert.deepEqual(sweep.pts, [0, 1400]);
  // One voter can't make a Mic Drop.
  assert.equal(scoreDuel([a, a], [1, 0], 1, 1).micDrop, false);
  // A tie: no win bonus.
  assert.deepEqual(scoreDuel([a, a], [2, 2], 4, 1), { type: 'duel', pts: [200, 200], winner: null, micDrop: false });
  // A spare joke scores half.
  assert.deepEqual(scoreDuel([{ spare: true }, a], [2, 1], 3, 1).pts, [150, 100]);
  // Forfeit, Echo and crickets.
  assert.deepEqual(scoreDuel([null, a], [0, 0], 3, 1), { type: 'forfeit', pts: [0, 100], winner: 1, micDrop: false });
  assert.equal(scoreDuel([a, a], [0, 0], 3, 1, true).type, 'echo');
  assert.equal(scoreDuel([null, null], [0, 0], 3, 1).type, 'crickets');
});

/** A table of fake players: ids p0…, all human unless listed in bots. */
function table(n, bots = []) {
  return new Map(Array.from({ length: n }, (_, i) => [`p${i}`, { id: `p${i}`, name: `P${i}`, color: '#fff', connected: true, bot: bots.includes(i) }]));
}
const run = (game, secs) => {
  for (let s = 0; s < secs * 10; s++) game.update(0.1);
};

test('everyone writes two answers; each prompt goes to exactly two players', () => {
  const players = table(5);
  const g = openmic.create({ players });
  assert.equal(g.snapshot().phase, 'write');
  for (const id of players.keys()) {
    const first = g.playerView(id).screen;
    assert.equal(first.title, 'Prompt 1 of 2');
    g.onAction(id, { key: 'answer', value: `first from ${id}` });
    assert.equal(g.playerView(id).screen.title, 'Prompt 2 of 2');
    g.onAction(id, { key: 'spare' });
    assert.equal(g.playerView(id).screen.title, 'All in!');
  }
  run(g, 0.2);
  const s = g.snapshot();
  assert.equal(s.phase, 'show');
  assert.equal(s.duel.of, 5);
  assert.equal(s.duel.by, null, 'writers stay secret until the reveal');
});

test('authors cannot vote on their own duel; voters can; the reveal scores it', () => {
  const players = table(4);
  const g = openmic.create({ players });
  for (const id of players.keys()) {
    g.onAction(id, { key: 'answer', value: `alpha ${id}` });
    g.onAction(id, { key: 'answer', value: `beta ${id}` });
  }
  run(g, 0.2);
  run(g, 8); // the show
  const s = g.snapshot();
  assert.equal(s.phase, 'vote');
  const voters = s.duel.voters;
  assert.equal(voters.length, 2);
  const author = [...players.keys()].find((id) => !voters.includes(id));
  g.onAction(author, { key: 'vote', value: '0' });
  assert.equal(g.snapshot().voted.length, 0, 'an author cannot vote');
  for (const v of voters) g.onAction(v, { key: 'vote', value: '1' });
  run(g, 0.2);
  const r = g.snapshot();
  assert.equal(r.phase, 'reveal');
  assert.equal(r.duel.result.micDrop, true);
  assert.equal(r.players.find((p) => p.id === r.duel.by[1]).score, 500); // 2 votes + win + Mic Drop
});

test('the same answer twice is an Echo, with no vote', () => {
  const players = table(3);
  const g = openmic.create({ players });
  for (const id of players.keys()) {
    g.onAction(id, { key: 'answer', value: 'The Pizza' });
    g.onAction(id, { key: 'answer', value: 'pizza!' });
  }
  run(g, 0.2);
  assert.equal(g.snapshot().duel.noVote, true);
  run(g, 8);
  const s = g.snapshot();
  assert.equal(s.phase, 'reveal');
  assert.equal(s.duel.result.type, 'echo');
  assert.ok(s.players.every((p) => p.score === 0));
});

test('the final: everyone answers one prompt and votes for someone else', () => {
  const players = table(4, [1, 2, 3]);
  const g = openmic.create({ players });
  let guard = 0;
  while (g.snapshot().phase !== 'finalWrite' && guard++ < 20000) {
    const s = g.snapshot();
    if (s.phase === 'write') {
      g.onAction('p0', { key: 'answer', value: 'mine' });
    }
    g.update(0.1);
  }
  assert.equal(g.snapshot().phase, 'finalWrite');
  g.onAction('p0', { key: 'answer', value: 'My final answer' });
  for (let i = 0; i < 800 && g.snapshot().phase === 'finalWrite'; i++) g.update(0.1); // until the bots have answered
  const s = g.snapshot();
  assert.equal(s.phase, 'finalVote');
  const screen = g.playerView('p0').screen;
  assert.ok(!screen.choose.options.some((o) => o.label === 'My final answer'), 'your own answer is not on your ballot');
  const own = s.final.answers.findIndex((a) => a.text === 'My final answer');
  g.onAction('p0', { key: 'vote', value: String(own) });
  assert.ok(!g.snapshot().voted.includes('p0'), 'cannot vote for yourself');
  run(g, 40);
  assert.equal(g.snapshot().phase, 'finalReveal');
  run(g, 20);
  assert.equal(g.isOver(), true);
  assert.equal(g.results().standings.length, 4);
});

test('answers are trimmed and capped', () => {
  const players = table(3);
  const g = openmic.create({ players });
  g.onAction('p0', { key: 'answer', value: '   ' });
  assert.equal(g.playerView('p0').screen.title, 'Prompt 1 of 2', 'a blank answer is ignored');
  g.onAction('p0', { key: 'answer', value: `  ${'x'.repeat(200)}  ` });
  g.onAction('p0', { key: 'answer', value: { not: 'text' } });
  assert.equal(g.playerView('p0').screen.title, 'Prompt 2 of 2');
});

test('waits for unfinished writers, not for voters', () => {
  const players = table(3);
  const g = openmic.create({ players });
  assert.deepEqual(new Set(g.waitingOn()), new Set(['p0', 'p1', 'p2']));
  for (const id of ['p0', 'p1']) {
    g.onAction(id, { key: 'answer', value: `one ${id}` });
    g.onAction(id, { key: 'answer', value: `two ${id}` });
  }
  assert.deepEqual(g.waitingOn(), ['p2']);
  g.onAction('p2', { key: 'spare' });
  g.onAction('p2', { key: 'spare' });
  run(g, 9);
  assert.equal(g.snapshot().phase, 'vote');
  assert.deepEqual(g.waitingOn(), []);
});
