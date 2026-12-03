// Bazaar: the rules hold, the phone's tap-to-select flow makes each kind of move, and bots finish a game.
import test from 'node:test';
import assert from 'node:assert/strict';
import bazaar from '../server/games/bazaar.js';

const player = (id, bot = false) => ({ id, name: id, color: '#fff', connected: true, bot, input: { x: 0, y: 0, a: false, b: false } });
const make = (bots = false) => bazaar.create({ players: new Map(['p1', 'p2'].map((id) => [id, player(id, bots)])) });

function run(g, seconds) {
  for (let t = 0; t < seconds * 10; t++) {
    g.update(0.1);
    if (g.isOver()) return;
  }
}

/** Every card in play is somewhere, exactly once, and the hand limit holds. */
function checkCards(g) {
  const { R, order } = g._debug;
  const all = [...R.deck, ...R.market, ...order.flatMap((id) => [...R.hands.get(id), ...R.herds.get(id)])];
  const sold = R.sold;
  assert.equal(new Set(all.map((c) => c.id)).size, all.length, 'no card is in two places');
  assert.ok(all.length + sold === 55, 'cards add up');
  for (const id of order) assert.ok(R.hands.get(id).length <= 7, 'hand limit');
  assert.ok(R.market.length <= 5);
}

test('a new round deals 5 to the market and 5 to each merchant', () => {
  const g = make();
  const { R, order } = g._debug;
  assert.equal(R.market.length, 5);
  assert.ok(R.market.filter((c) => c.type === 'camel').length >= 3);
  for (const id of order) assert.equal(R.hands.get(id).length + R.herds.get(id).length, 5);
  checkCards(g);
});

test('tapping a good and Take moves it into the hand', () => {
  // The market can start as five camels; deal again until it has a good to take.
  let g = make();
  while (g._debug.R.market.every((c) => c.type === 'camel')) g = make();
  const { R, st, order } = g._debug;
  const id = order[st.turn];
  // The deal can leave five camels in the market (both random cards camels, about 1 game in 40):
  // trade one for a good from the deck so there's something to take.
  if (R.market.every((c) => c.type === 'camel')) {
    const i = R.deck.findIndex((c) => c.type !== 'camel');
    [R.market[0], R.deck[i]] = [R.deck[i], R.market[0]];
  }
  const good = R.market.find((c) => c.type !== 'camel');
  g.onAction(id, { key: 'm', value: good.id });
  const s = g.playerView(id).screen;
  assert.equal(s.actions[0].key, 'take');
  g.onAction(id, { key: 'take' });
  assert.ok(R.hands.get(id).some((c) => c.id === good.id));
  assert.equal(R.market.length, 5);
  assert.notEqual(order[st.turn], id, 'turn passes');
  checkCards(g);
});

test('tapping a camel selects all camels and takes them together', () => {
  const g = make();
  const { R, st, order } = g._debug;
  const id = order[st.turn];
  const n = R.market.filter((c) => c.type === 'camel').length;
  const herd = R.herds.get(id).length;
  g.onAction(id, { key: 'm', value: R.market.find((c) => c.type === 'camel').id });
  assert.equal(g.playerView(id).screen.actions[0].key, 'camels');
  g.onAction(id, { key: 'camels' });
  assert.equal(R.herds.get(id).length, herd + n);
  checkCards(g);
});

test('the other merchant cannot act', () => {
  const g = make();
  const { R, st, order } = g._debug;
  const waiting = order[1 - st.turn];
  const before = JSON.stringify(R.market);
  g.onAction(waiting, { key: 'm', value: R.market[0].id });
  g.onAction(waiting, { key: 'camels' });
  assert.equal(JSON.stringify(R.market), before);
});

test('selling pays the top coins, precious goods need two, and big sets earn a bonus', () => {
  const g = make();
  const { R, st, order } = g._debug;
  const id = order[st.turn];
  const hand = R.hands.get(id);
  hand.splice(0, hand.length, { id: 'x1', type: 'saffron' }, { id: 'x2', type: 'silk' }, { id: 'x3', type: 'silk' }, { id: 'x4', type: 'silk' });
  g.onAction(id, { key: 'h', value: 'x1' });
  assert.ok(g.playerView(id).screen.actions[0].disabled, 'one saffron cannot be sold');
  g.onAction(id, { key: 'clear' });
  for (const k of ['x2', 'x3', 'x4']) g.onAction(id, { key: 'h', value: k });
  g.onAction(id, { key: 'sell' });
  const e = R.earned.get(id);
  assert.deepEqual(e.goods.map((t) => t.value), [5, 3, 3]);
  assert.equal(e.bonus.length, 1);
  assert.equal(e.bonus[0].size, 3);
  assert.deepEqual(R.tokens.get('silk'), [2, 2, 1, 1]);
});

test('a swap gives back as many cards as it takes, never the same good', () => {
  const g = make();
  const { R, st, order } = g._debug;
  const id = order[st.turn];
  R.market.splice(0, 5, { id: 'm1', type: 'tea' }, { id: 'm2', type: 'pepper' }, { id: 'm3', type: 'camel' }, { id: 'm4', type: 'silk' }, { id: 'm5', type: 'silk' });
  const hand = R.hands.get(id);
  hand.splice(0, hand.length, { id: 'h1', type: 'tea' }, { id: 'h2', type: 'indigo' });
  R.herds.get(id).splice(0, 9, { id: 'c1', type: 'camel' });
  g.onAction(id, { key: 'm', value: 'm1' });
  g.onAction(id, { key: 'm', value: 'm2' });
  g.onAction(id, { key: 'h', value: 'h1' });
  g.onAction(id, { key: 'h', value: 'herd' });
  let a = g.playerView(id).screen.actions[0];
  assert.equal(a.key, 'swap');
  assert.ok(a.disabled, 'cannot give tea for tea');
  g.onAction(id, { key: 'h', value: 'h1' });
  g.onAction(id, { key: 'h', value: 'h2' });
  a = g.playerView(id).screen.actions[0];
  assert.ok(!a.disabled, a.label);
  g.onAction(id, { key: 'swap' });
  assert.deepEqual(R.hands.get(id).map((c) => c.type).sort(), ['pepper', 'tea', 'tea']);
  assert.equal(R.herds.get(id).length, 0);
  assert.deepEqual(R.market.map((c) => c.id), ['h2', 'c1', 'm3', 'm4', 'm5']);
});

test('two bots play a whole game to the end', () => {
  for (let k = 0; k < 20; k++) {
    const g = make(true);
    for (let t = 0; t < 20000 && !g.isOver(); t++) {
      g.update(0.1);
      if (g._debug.st.phase === 'play') checkCards(g);
    }
    assert.ok(g.isOver(), 'game finished');
    const r = g.results();
    assert.match(r.title, /wins the bazaar/);
    assert.ok(Math.max(...g._debug.order.map((id) => g._debug.seals.get(id))) === 2);
  }
});

test('a merchant who runs out of time still moves', () => {
  const g = make();
  const { st, order } = g._debug;
  const id = order[st.turn];
  run(g, 61);
  assert.notEqual(order[st.turn], id);
});
