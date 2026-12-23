// Tall Tales: the fact bank is well formed, and fakes that give the truth away are caught.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FACTS } from '../server/games/tales-facts.js';
import tales, { normalize, isTruth } from '../server/games/tales.js';

test('every fact has one blank, an answer and at least four house fakes', () => {
  assert.ok(FACTS.length >= 300, `only ${FACTS.length} facts`);
  for (const f of FACTS) {
    assert.equal(f.text.split('___').length, 2, `one blank: ${f.text}`);
    assert.ok(f.answer && f.answer.length <= 40, `answer: ${f.text}`);
    assert.ok(f.house.length >= 4, `house fakes: ${f.text}`);
    assert.equal(new Set(f.house.map(normalize)).size, f.house.length, `repeated house fake: ${f.text}`);
  }
});

test('no fact appears twice', () => {
  const seen = new Set();
  for (const f of FACTS) {
    const key = normalize(f.text);
    assert.ok(!seen.has(key), `twice: ${f.text}`);
    seen.add(key);
  }
});

test('no house fake counts as the truth', () => {
  for (const f of FACTS) for (const h of f.house) assert.ok(!isTruth(h, f), `“${h}” gives away: ${f.text}`);
});

test('every accepted answer counts as the truth', () => {
  for (const f of FACTS) for (const a of f.accept) assert.ok(isTruth(a, f), `“${a}” for: ${f.text}`);
});

test('the truth is caught in its common disguises', () => {
  const fact = (answer, ...more) => ({ text: '___', answer, accept: [answer, ...more], house: [] });
  assert.ok(isTruth('Flamboyance', fact('flamboyance')));
  assert.ok(isTruth('  a flamboyance!! ', fact('flamboyance')));
  assert.ok(isTruth('flamboyence', fact('flamboyance'))); // a typo
  assert.ok(isTruth('a big flamboyance', fact('flamboyance')));
  assert.ok(isTruth('cube', fact('cubes')));
  assert.ok(isTruth('Thirty-eight', fact('38')));
  assert.ok(isTruth('3,800', fact('3800')));
  assert.ok(isTruth('Beyoncé', fact('Beyonce')));
  assert.ok(isTruth('the Moon', fact('Moon')));
  assert.ok(isTruth('St Louis', fact('St. Louis')));
  assert.ok(isTruth('pigs', fact('pig', 'hog'))); // short answers still match exactly
  assert.ok(!isTruth('fig', fact('pig')));
  assert.ok(!isTruth('parade', fact('flamboyance')));
  assert.ok(!isTruth('', fact('flamboyance')));
});

test("phones don't show this fact's points until the TV reveals the truth", () => {
  const players = new Map(['a', 'b', 'c'].map((id) => [id, { id, name: id, color: '#fff', connected: true }]));
  const g = tales.create({ players });
  const footer = (id) => g.playerView(id).screen.footer;
  for (let k = 0; k < 20 && g.snapshot().phase !== 'write'; k++) g.update(1);
  for (const id of players.keys()) g.onAction(id, { key: 'auto' });
  g.update(0.01);
  assert.equal(g.snapshot().phase, 'pick');
  g.onAction('a', { key: 'pick', value: 'truth' });
  // b and c each fall for a fake that isn't their own.
  for (const id of ['b', 'c']) g.onAction(id, { key: 'pick', value: g.playerView(id).screen.choose.options.find((o) => o.id !== 'truth' && !o.disabled).id });
  g.update(0.01);
  assert.equal(g.snapshot().phase, 'reveal');
  assert.match(footer('a'), /Your score 0$/);
  for (let k = 0; k < 200 && !g.snapshot().reveal[g.snapshot().step]?.truth; k++) g.update(0.5);
  assert.ok(g.snapshot().reveal[g.snapshot().step]?.truth);
  const total = g.snapshot().players.find((p) => p.id === 'a').score;
  assert.ok(total >= 1000);
  assert.ok(footer('a').endsWith(`Your score ${total.toLocaleString('en-US')}`));
});
