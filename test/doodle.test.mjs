// Doodle Post: the ink format, guess matching, bot doodles, and how the books go round.
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.LOG_FILE ??= 'off';
process.env.LOG_LEVEL ??= 'error';

const { encodeInk, decodeInk, MAX_CHARS } = await import('../public/art/ink.js');
const { default: doodle, sameWords } = await import('../server/games/doodle.js');
const { DOODLE_NAMES, drawDoodle, doodleFor, botGuess } = await import('../server/games/doodle-bots.js');
const { Lobby } = await import('../server/lobby.js');
const { Session } = await import('../server/session.js');

test('ink survives the trip from phone to TV', () => {
  const strokes = [{ pen: 3, width: 2, pts: [0, 0, 500.4, 999.6, 1000, 12] }, { pen: 10, width: 0, pts: [42, 42] }];
  const back = decodeInk(encodeInk(strokes));
  assert.deepEqual(back, [{ pen: 3, width: 2, pts: [0, 0, 500, 1000, 1000, 12] }, { pen: 10, width: 0, pts: [42, 42] }]);
  assert.deepEqual(decodeInk(''), []);
  for (const bad of ['hello world', 'A', 'AAAA', 'AAAAA.', 'zAAAA', 'AAA!A', 'x'.repeat(MAX_CHARS + 1), null, 42]) assert.equal(decodeInk(bad), null, String(bad).slice(0, 20));
});

test('guesses match with case, articles, plurals and one typo', () => {
  assert.ok(sameWords('A Banana', 'banana'));
  assert.ok(sameWords('the hot dogs', 'hot dog'));
  assert.ok(sameWords('hotdog', 'hot dog'));
  assert.ok(sameWords('pinapple', 'pineapple'));
  assert.ok(sameWords('butterflies', 'butterfly'));
  assert.ok(!sameWords('cat', 'car'));
  assert.ok(!sameWords('', 'cat'));
  assert.ok(!sameWords('haunted house', 'haunted toaster'));
});

test('a guess that spells a different real word is not a typo', () => {
  for (const [guess, word] of [['house', 'horse'], ['mouse', 'house'], ['brain', 'train'], ['clown', 'crown'], ['moose', 'mouse'], ['plant', 'planet'], ['money', 'monkey'], ['haunted hose', 'haunted house']]) {
    assert.ok(!sameWords(guess, word), `${guess} for ${word}`);
  }
  assert.ok(sameWords('horce', 'horse'));
  assert.ok(sameWords('munkey', 'monkey'));
  assert.ok(sameWords('girafe', 'giraffe'));
});

test('no two words in the list count as the same guess', async () => {
  const { ALL } = await import('../server/games/doodle-words.js');
  for (const a of ALL) for (const b of ALL) if (a !== b) assert.ok(!sameWords(a, b), `${a} matches ${b}`);
});

test('other names and accents still match', () => {
  assert.ok(sameWords('Bunny', 'rabbit'));
  assert.ok(sameWords('a plane', 'airplane'));
  assert.ok(sameWords('aeroplane', 'airplane'));
  assert.ok(sameWords('TV', 'television'));
  assert.ok(sameWords('UFO', 'flying saucer'));
  assert.ok(sameWords('café', 'cafe'));
});

test('every bot doodle is a valid drawing', () => {
  for (const name of DOODLE_NAMES) {
    const ink = drawDoodle(name);
    const strokes = decodeInk(ink);
    assert.ok(strokes?.length, name);
    assert.ok(ink.length < MAX_CHARS / 2, `${name} is ${ink.length} characters`);
  }
  assert.equal(doodleFor('shark in a bathtub', () => 0), 'fish');
  assert.equal(typeof botGuess('fish', 'fish'), 'string');
  assert.equal(typeof botGuess(null, 'anything'), 'string');
});

test('a drawing longer than 200 characters reaches the game', () => {
  let now = 1e12;
  const realNow = Date.now;
  Date.now = () => now;
  try {
    const lobby = new Lobby();
    const me = lobby.join('Sam').player.id;
    while (lobby.players.size < 4) lobby.addBot();
    const session = new Session(lobby, () => {});
    session.select('doodle');
    session.start();
    session.rulesCmd('skip');
    const words = session.playerView(me).screen.choose.options;
    session.action(me, { key: 'word', value: words[0].id });
    for (let i = 0; i < 40 * 20 && session.playerView(me)?.screen.sketch?.locked !== false; i++) {
      now += 50;
      session.tick(0.05);
    }
    const pad = session.playerView(me).screen.sketch;
    assert.equal(pad.key, 'sketch');
    const ink = encodeInk([{ pen: 0, width: 1, pts: Array.from({ length: 400 }, (_, i) => (i * 37) % 1000) }]);
    assert.ok(ink.length > 200);
    session.action(me, { t: 'act', key: 'sketch', value: ink });
    assert.equal(session.playerView(me).screen.sketch.strokes, ink);
  } finally {
    Date.now = realNow;
  }
});

test('books go round: every other seat once, draw and guess in turn, never the owner', () => {
  for (let n = 4; n <= 10; n++) {
    const players = new Map(Array.from({ length: n }, (_, i) => [String(i + 1), { id: String(i + 1), name: `P${i + 1}`, color: '#fff', connected: true, bot: true }]));
    const game = doodle.create({ players });
    // Play through the passing rounds; the show starts after them.
    for (let i = 0; i < 20 * 60 * 20 && game.snapshot().phase !== 'show'; i++) game.update(0.05);
    const s = game.snapshot();
    assert.equal(s.phase, 'show', `n=${n}`);
    // Peek at each book by flipping through the show.
    const seen = new Map();
    for (let i = 0; i < 20 * 60 * 40 && !game.isOver(); i++) {
      const snap = game.snapshot();
      if (snap.phase === 'vote') seen.set(snap.show.book, snap.show.pages);
      game.update(0.05);
    }
    assert.equal(seen.size, n, `n=${n} showed every book`);
    for (const [, pages] of seen) {
      assert.equal(pages[0].kind, 'word');
      const rest = pages.slice(1);
      assert.equal(rest.length, Math.min(n - 1, 8), `n=${n} pages`);
      rest.forEach((p, i) => assert.equal(p.kind, i % 2 ? 'guess' : 'draw'));
      assert.equal(pages.at(-1).kind, rest.length % 2 ? 'draw' : 'guess');
      // Nobody gets the same book twice, and the owner only writes the word.
      const by = rest.map((p) => p.by);
      assert.equal(new Set(by).size, by.length);
      assert.ok(!by.includes(pages[0].by), `n=${n} owner never draws or guesses in their own book`);
    }
    assert.ok(game.results().standings.length === n);
  }
});

test('the table waits only for players still picking, drawing or guessing', () => {
  const players = new Map(['a', 'b', 'c', 'd'].map((id) => [id, { id, name: id, color: '#fff', connected: true }]));
  const game = doodle.create({ players });
  assert.deepEqual(new Set(game.waitingOn()), new Set(['a', 'b', 'c', 'd']));
  game.onAction('a', { key: 'word', value: game.playerView('a').screen.choose.options[0].id });
  assert.ok(!game.waitingOn().includes('a'));
  // Someone whose phone never came back has their page handed in for them.
  for (const id of ['b', 'c', 'd']) players.get(id).gone = true;
  game.update(0.05);
  assert.equal(game.snapshot().phase, 'draw');
  game.update(0.05);
  assert.ok(game.waitingOn().every((id) => id === 'a'));
});
