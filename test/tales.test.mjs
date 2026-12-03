// Tall Tales: the fact bank is well formed, and fakes that give the truth away are caught.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FACTS } from '../server/games/tales-facts.js';
import { normalize, isTruth } from '../server/games/tales.js';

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
