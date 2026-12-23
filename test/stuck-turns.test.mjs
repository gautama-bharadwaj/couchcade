// Games that used to get stuck: Shed!'s 2-player redraw loop, Dragon Hoard votes after a phone
// drops, and Live Wire turn clocks that could be reset.
import test from 'node:test';
import assert from 'node:assert/strict';
import shed from '../server/games/shed.js';
import hoard from '../server/games/hoard.js';
import fuse from '../server/games/fuse.js';

const player = (id, bot = false) => ({ id, name: id, color: '#fff', connected: true, bot, input: { x: 0, y: 0, a: false, b: false } });

// Small seeded random, so a game plays out the same way every run.
function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function withSeed(seed, fn) {
  const random = Math.random;
  Math.random = seeded(seed);
  try {
    return fn();
  } finally {
    Math.random = random;
  }
}

test('Shed!: a 2-player game with an idle phone ends even when the bot redraws its own Skip and Reverse', () => {
  // With this seed the idle player hoards the deck and the bot used to replay the same two
  // cards forever (each draw reshuffled just one card back), so the game never ended.
  withSeed(602, () => {
    const g = shed.create({ players: new Map([['H', player('H')], ['B', player('B', true)]]) });
    let t = 0;
    while (!g.isOver() && t < 4 * 3600) {
      g.update(0.5);
      t += 0.5;
    }
    assert.ok(g.isOver(), 'game should end');
  });
});

test('Dragon Hoard: a vote that is enough after a Seeker drops turns the word over', () => {
  // Co-op with three people: one Keeper and two Seekers, so a word needs both Seekers' votes.
  for (const clue of ['zebra 1', 'quartz 1', 'plum 1']) {
    const ps = new Map(['a', 'b', 'c'].map((id) => [id, player(id)]));
    const g = hoard.create({ players: ps });
    const ids = [...ps.keys()];
    for (const id of ids) g.onAction(id, { key: 'ready' });
    g.update(0.1);
    const keeper = g.snapshot().teams[0].keeper;
    g.onAction(keeper, { key: 'clue', value: clue });
    g.update(0.1);
    if (g.snapshot().phase !== 'guess') continue; // clue too close to a board word
    const seekers = ids.filter((id) => id !== keeper);
    assert.equal(g.snapshot().need, 2);
    const tile = g.snapshot().tiles.findIndex((x) => !x.revealed);
    g.onAction(seekers[0], { key: 'tile', value: tile });
    assert.equal(g.snapshot().tiles[tile].revealed, false, 'one vote of two is not enough');
    ps.get(seekers[1]).connected = false;
    g.update(0.1);
    assert.equal(g.snapshot().tiles[tile].revealed, true, 'the remaining vote is now enough');
    return;
  }
  assert.fail('never reached a co-op vote');
});

// A Live Wire game whose current player holds a playable card of one of these kinds.
function fuseWith(kinds) {
  for (let i = 0; i < 2000; i++) {
    const ps = new Map(['a', 'b', 'c'].map((id) => [id, player(id)]));
    const g = fuse.create({ players: ps });
    const id = g.snapshot().turn;
    const card = g.playerView(id).screen.hand?.cards?.find((c) => kinds.includes(c.art) && !c.dim);
    if (card) return { g, id, card };
  }
  throw new Error(`never dealt ${kinds.join(' or ')}`);
}

test('Live Wire: picking a Swipe or X-Ray target and cancelling does not reset the turn clock', () => {
  const { g, id, card } = fuseWith(['swipe', 'xray']);
  for (let i = 0; i < 27; i++) g.update(1);
  assert.equal(g.snapshot().left, 3);
  for (let round = 0; round < 3; round++) {
    g.onAction(id, { key: 'play', value: card.id });
    if (g.snapshot().phase !== 'target') break; // clock ran out and the turn moved on
    g.update(1);
    g.onAction(id, { key: 'cancel' });
    assert.ok(g.snapshot().left <= 2 - round, `left ${g.snapshot().left} after ${round + 1} cancels`);
  }
  for (let i = 0; i < 3; i++) g.update(1);
  const s = g.snapshot();
  assert.ok(!(s.turn === id && s.phase === 'play'), 'the turn timed out and the player had to draw');
});

test('Live Wire: a Nudge left to time out keeps the card on top and does not start a fresh 30 s turn', () => {
  const { g, id, card } = fuseWith(['nudge']);
  g.onAction(id, { key: 'play', value: card.id });
  assert.equal(g.snapshot().phase, 'nudge');
  for (let i = 0; i < 15; i++) g.update(1);
  const s = g.snapshot();
  assert.equal(s.turn, id);
  assert.equal(s.phase, 'play');
  assert.ok(s.left <= 12, `left ${s.left}`);
});
