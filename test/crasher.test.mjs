// Gatecrasher: the party list is well formed, clues that give the secret away are refused, and
// nothing on the TV or in the phones' colours tells who the gatecrasher is before the reveal.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PARTIES } from '../server/games/crasher-parties.js';
import crasher, { clueProblem, oneWord, keyWords } from '../server/games/crasher.js';
import { normalize } from '../server/games/tales.js';

test('every party has a theme and twelve different prompts that fit on a card', () => {
  assert.ok(PARTIES.length >= 30, `only ${PARTIES.length} parties`);
  const themes = new Set();
  const seen = new Set();
  for (const p of PARTIES) {
    assert.ok(p.theme && !themes.has(p.theme), `theme: ${p.theme}`);
    themes.add(p.theme);
    assert.equal(p.prompts.length, 12, p.theme);
    for (const q of p.prompts) {
      assert.ok(q.text.length <= 40, `too long for a card: ${q.text}`);
      assert.ok(keyWords(q.text).length, `no key words: ${q.text}`);
      assert.ok(!seen.has(normalize(q.text)), `twice: ${q.text}`);
      seen.add(normalize(q.text));
    }
  }
});

test("bots' clues are single words that don't give their own secret away", () => {
  for (const p of PARTIES) {
    for (const q of p.prompts) {
      assert.ok(q.clues.length >= 2, `bot clues: ${q.text}`);
      for (const c of q.clues) {
        assert.equal(oneWord(c), c, `not one word: ${c}`);
        assert.equal(clueProblem(c, q.text), null, `“${c}” is in: ${q.text}`);
      }
    }
  }
});

test('clues from the secret itself are refused, others are fine', () => {
  const secret = 'Rain on hot pavement';
  assert.ok(clueProblem('rain', secret));
  assert.ok(clueProblem('Pavements', secret));
  assert.ok(clueProblem('raindrops', secret));
  assert.equal(clueProblem('petrichor', secret), null);
  assert.equal(clueProblem('on', secret), null); // little words don't count
  assert.equal(oneWord('two words'), null);
  assert.equal(oneWord('  steam  '), 'steam');
  assert.equal(oneWord('ice-cream'), 'ice-cream');
  assert.equal(oneWord('!!'), null);
});

function game(n = 5) {
  const players = new Map(Array.from({ length: n }, (_, i) => [`p${i}`, { id: `p${i}`, name: `P${i}`, color: '#fff', colorIndex: i, connected: true }]));
  return { g: crasher.create({ players }), players };
}
const run = (g, s) => { for (let k = 0; k < s * 10; k++) g.update(0.1); };

test('the TV and phone colours keep the gatecrasher secret until the reveal', () => {
  const { g, players } = game(6);
  const ids = [...players.keys()];
  for (let step = 0; step < 400 && !['reveal'].includes(g.snapshot().phase); step++) {
    const s = g.snapshot();
    assert.equal(s.crasher, null);
    assert.equal(s.secret, null);
    assert.ok(!JSON.stringify(s).includes('crasher":"p'));
    // Every phone gets the same colour and the same kind of screen; only the hidden card differs.
    const views = ids.map((id) => g.playerView(id).screen);
    if (s.phase === 'invite') assert.equal(new Set(views.map((v) => v.mode)).size, 1);
    if (s.phase === 'clue') for (const [i, v] of views.entries()) assert.equal(v.mode, ids[i] === s.giver ? 'turn' : 'wait');
    for (const v of views) assert.equal(v.secret?.label ?? 'none', s.phase === 'clue' || s.phase === 'invite' || s.phase === 'vote' ? 'Your invitation' : 'none');
    if (s.phase === 'clue') g.onAction(s.giver, { key: 'clue', value: `word${step}` });
    run(g, 1);
  }
  assert.equal(g.snapshot().phase, 'reveal');
});

test('the gatecrasher never gives the first clue, and one guest is the gatecrasher', () => {
  for (let k = 0; k < 30; k++) {
    const { g, players } = game(4);
    const ids = [...players.keys()];
    const crashers = ids.filter((id) => /gatecrasher/.test(g.playerView(id).screen.secret.title));
    const guests = ids.filter((id) => /invited/.test(g.playerView(id).screen.secret.title));
    assert.equal(crashers.length, 1);
    assert.equal(guests.length, 3);
    run(g, 10);
    assert.equal(g.snapshot().phase, 'clue');
    assert.notEqual(g.snapshot().giver, crashers[0]);
  }
});

test('votes and guesses score as the rules say', () => {
  const { g, players } = game(4);
  const ids = [...players.keys()];
  const crash = ids.find((id) => /gatecrasher/.test(g.playerView(id).screen.secret.title));
  const guests = ids.filter((id) => id !== crash);
  run(g, 10);
  for (let k = 0; k < 4; k++) {
    const s = g.snapshot();
    g.onAction(s.giver, { key: 'clue', value: `zz${k}q` });
  }
  assert.equal(g.snapshot().phase, 'vote');
  // Everyone but one guest votes for the gatecrasher; the gatecrasher votes for a guest.
  g.onAction(crash, { key: 'vote', value: guests[0] });
  g.onAction(guests[0], { key: 'vote', value: crash });
  g.onAction(guests[1], { key: 'vote', value: crash });
  g.onAction(guests[2], { key: 'vote', value: guests[1] });
  g.onAction(guests[2], { key: 'vote', value: guests[2] }); // can't vote for yourself: ignored
  run(g, 0.2);
  assert.equal(g.snapshot().phase, 'reveal');
  assert.equal(g.snapshot().caught, true);
  run(g, 9);
  assert.equal(g.snapshot().phase, 'guess');
  g.onAction(guests[0], { key: 'guess', value: '0' }); // only the gatecrasher guesses
  assert.equal(g.snapshot().phase, 'guess');
  g.onAction(crash, { key: 'guess', value: '99' }); // not on the list: ignored
  assert.equal(g.snapshot().phase, 'guess');
  g.onAction(crash, { key: 'guess', value: '0' });
  const r = g.snapshot();
  assert.equal(r.phase, 'result');
  const right = r.guess === r.secret;
  assert.equal(r.gained[crash] ?? 0, right ? 2 : 0);
  assert.equal(r.gained[guests[0]] ?? 0, 1 + (right ? 0 : 1));
  assert.equal(r.gained[guests[1]] ?? 0, 1 + (right ? 0 : 1));
  assert.equal(r.gained[guests[2]] ?? 0, right ? 0 : 1);
});

test('a gatecrasher who ties for the most votes gets away with it', () => {
  const { g, players } = game(4);
  const ids = [...players.keys()];
  const crash = ids.find((id) => /gatecrasher/.test(g.playerView(id).screen.secret.title));
  const guests = ids.filter((id) => id !== crash);
  run(g, 10);
  for (let k = 0; k < 4; k++) g.onAction(g.snapshot().giver, { key: 'clue', value: `zz${k}q` });
  g.onAction(crash, { key: 'vote', value: guests[0] });
  g.onAction(guests[0], { key: 'vote', value: crash });
  g.onAction(guests[1], { key: 'vote', value: guests[0] });
  g.onAction(guests[2], { key: 'vote', value: crash });
  run(g, 0.2);
  assert.equal(g.snapshot().caught, false); // 2 against 2
  run(g, 9);
  const r = g.snapshot();
  assert.equal(r.phase, 'result');
  assert.equal(r.gained[crash], 3);
  assert.equal(r.gained[guests[0]], 1);
});
