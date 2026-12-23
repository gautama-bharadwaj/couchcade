// Shed!: the deck, hand points, the Swap card and the "Shed!" call.
import test from 'node:test';
import assert from 'node:assert/strict';
import shed, { makeDeck, handPoints } from '../server/games/shed.js';

const player = (id, bot = false) => ({ id, name: id, color: '#fff', connected: true, bot, input: { x: 0, y: 0, a: false, b: false } });
const newGame = (ids) => shed.create({ players: new Map(ids.map((id) => [id, player(id)])) });
const turnOf = (g, ids) => ids.find((p) => g.playerView(p).screen.title === 'Your turn!');
const handIds = (g, id) => g.playerView(id).screen.hand.cards.map((c) => c.id).sort();

test('the deck has 112 cards: four suits with a Swap each, 4 Wild and 4 Storm +4', () => {
  const deck = makeDeck();
  assert.equal(deck.length, 112);
  const count = (f) => deck.filter(f).length;
  for (const suit of ['sun', 'leaf', 'ember', 'moon']) {
    assert.equal(count((c) => c.color === suit), 26);
    assert.equal(count((c) => c.color === suit && c.kind === 'swap'), 1);
  }
  assert.equal(count((c) => c.kind === 'wild'), 4);
  assert.equal(count((c) => c.kind === 'storm'), 4);
  assert.equal(count((c) => c.kind === 'draw2'), 8);
});

test('hand points: numbers at face value, action cards 10, wilds 25', () => {
  const c = (kind, value = null) => ({ kind, value });
  assert.equal(handPoints([c('number', 7), c('number', 0)]), 7);
  assert.equal(handPoints([c('skip'), c('reverse'), c('draw2'), c('swap')]), 40);
  assert.equal(handPoints([c('wild'), c('storm')]), 50);
});

test('suit names show on the phone and the wild suit picker', () => {
  for (let i = 0; i < 500; i++) {
    const ids = ['p1', 'p2'];
    const g = newGame(ids);
    const id = turnOf(g, ids);
    const wild = g.playerView(id).screen.hand.cards.find((c) => (c.art === 'wild' || c.art === 'storm') && c.playable);
    if (!wild) continue;
    assert.match(g.playerView(id).screen.cards[0].label, /^Top card: (Sun|Leaf|Ember|Moon) \d$/);
    g.onAction(id, { key: 'play', value: wild.id });
    const s = g.playerView(id).screen;
    assert.deepEqual(s.choose.options.map((o) => o.label), ['Sun', 'Leaf', 'Ember', 'Moon']);
    return;
  }
  assert.fail('never dealt a playable wild');
});

// A fresh game whose current player holds a playable Swap.
function gameWithSwap(ids) {
  for (let i = 0; i < 3000; i++) {
    const g = newGame(ids);
    const id = turnOf(g, ids);
    if (!id) continue;
    const swap = g.playerView(id).screen.hand.cards.find((c) => c.art === 'swap' && c.playable);
    if (swap) return { g, id, swap };
  }
  throw new Error('never dealt a playable Swap');
}

test('a Swap asks who to trade with, then trades hands', () => {
  const ids = ['p1', 'p2', 'p3'];
  const { g, id, swap } = gameWithSwap(ids);
  g.onAction(id, { key: 'play', value: swap.id });
  const s = g.playerView(id).screen;
  assert.equal(s.title, 'Swap hands with…');
  assert.deepEqual(s.choose.options.map((o) => o.id).sort(), ids.filter((p) => p !== id).sort());
  assert.ok(s.actions.some((a) => a.key === 'back'));

  const target = s.choose.options[0].id;
  const mine = handIds(g, id).filter((c) => c !== swap.id);
  const theirs = handIds(g, target);
  g.onAction(id, { key: 'swap', value: target });
  assert.deepEqual(handIds(g, id), theirs);
  assert.deepEqual(handIds(g, target), mine);
  assert.equal(g.snapshot().top.kind, 'swap');
  assert.equal(g.snapshot().lastPlayed.swapWith, target);
  assert.match(g.snapshot().log.at(-1), /swapped hands with/);
});

test('Back puts the Swap back without playing it', () => {
  const ids = ['p1', 'p2'];
  const { g, id, swap } = gameWithSwap(ids);
  const before = handIds(g, id);
  g.onAction(id, { key: 'play', value: swap.id });
  g.onAction(id, { key: 'swap', value: id }); // can't swap with yourself
  assert.equal(g.playerView(id).screen.title, 'Swap hands with…');
  g.onAction(id, { key: 'back' });
  assert.equal(g.playerView(id).screen.title, 'Your turn!');
  assert.deepEqual(handIds(g, id), before);
});

test('only the player whose turn it is can pick a swap target', () => {
  const ids = ['p1', 'p2'];
  const { g, id, swap } = gameWithSwap(ids);
  const other = ids.find((p) => p !== id);
  const before = handIds(g, other);
  g.onAction(id, { key: 'play', value: swap.id });
  g.onAction(other, { key: 'swap', value: id });
  assert.deepEqual(handIds(g, other), before);
});

test('the call button says Shed!', () => {
  // Play a 2-player game with two bots until someone is down to one card, then look at their phone.
  for (let i = 0; i < 50; i++) {
    const g = shed.create({ players: new Map(['b1', 'b2'].map((id) => [id, player(id, true)])) });
    for (let t = 0; t < 20000 && !g.isOver(); t++) {
      g.update(0.05);
      for (const id of ['b1', 'b2']) {
        const a = g.playerView(id).screen.actions?.find((x) => x.key === 'last');
        if (a) return assert.equal(a.label, 'Shed!');
      }
    }
  }
  assert.fail('nobody got down to one card');
});

test('bots finish games with Swaps in the deck', () => {
  for (let i = 0; i < 20; i++) {
    const ids = ['b1', 'b2', 'b3', 'b4'];
    const g = shed.create({ players: new Map(ids.map((id) => [id, player(id, true)])) });
    let t = 0;
    for (; t < 200000 && !g.isOver(); t++) g.update(0.05);
    assert.ok(g.isOver(), 'game finished');
  }
});
