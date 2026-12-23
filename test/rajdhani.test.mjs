// Tatkal: the map, paying for routes, double tracks, drawing, trips, the last round and scoring.
import test from 'node:test';
import assert from 'node:assert/strict';
import rajdhani from '../server/games/rajdhani.js';
import { LONG_TRIPS, ROUTES, SHORT_TRIPS, STATIONS } from '../server/games/rajdhani-map.js';

const player = (id, bot = false) => ({ id, name: id, color: '#fff', connected: true, bot, input: { x: 0, y: 0, a: false, b: false } });
const game = (n = 2) => rajdhani.create({ players: new Map(Array.from({ length: n }, (_, i) => [`p${i}`, player(`p${i}`)])) });

/** Everyone keeps their first two offered trips, so the game moves on to play. */
function pickAll(g) {
  for (const id of g._debug.order) {
    const o = g._debug.P.get(id).offer;
    o.keep.clear();
    g.onAction(id, { key: 'keep', value: o.trips[0].id });
    g.onAction(id, { key: 'keep', value: o.trips[1].id });
    g.onAction(id, { key: 'keepDone' });
  }
}
const route = (g, a, b, line) => g._debug.routes.find((r) => r.a === a && r.b === b && (!line || r.line === line));
const setHand = (g, id, hand) => Object.assign(g._debug.P.get(id).hand, { jamun: 0, cardamom: 0, turmeric: 0, rose: 0, indigo: 0, chilli: 0, tatkal: 0 }, hand);

test('the map: every route joins two known stations, every station is reachable, trips name real stations', () => {
  const ids = new Set(STATIONS.map((s) => s.id));
  for (const [a, b, len] of ROUTES) {
    assert.ok(ids.has(a) && ids.has(b), `${a}–${b}`);
    assert.ok(len >= 1 && len <= 6);
  }
  const seen = new Set(['delhi']);
  for (let grew = true; grew; ) {
    grew = false;
    for (const [a, b] of ROUTES) if (seen.has(a) !== seen.has(b)) grew = !!seen.add(seen.has(a) ? b : a);
  }
  assert.equal(seen.size, ids.size);
  for (const [a, b] of [...LONG_TRIPS, ...SHORT_TRIPS]) assert.ok(ids.has(a) && ids.has(b) && a !== b);
});

test('deals four cards and four trips (one long) each; play starts once everyone keeps two', () => {
  const g = game(3);
  const s = g.snapshot();
  assert.equal(s.phase, 'pick');
  assert.equal(s.stand.length, 5);
  for (const id of g._debug.order) {
    const me = g._debug.P.get(id);
    assert.equal(Object.values(me.hand).reduce((a, b) => a + b, 0), 4);
    assert.equal(me.offer.trips.length, 4);
    assert.equal(me.offer.trips.filter((t) => t.long).length, 1);
  }
  const id = g._debug.order[0];
  g.onAction(id, { key: 'keep', value: g._debug.P.get(id).offer.trips[0].id });
  g.onAction(id, { key: 'keepDone' }); // one isn't enough
  assert.ok(g._debug.P.get(id).offer);
  pickAll(g);
  assert.equal(g.snapshot().phase, 'play');
  assert.ok(g._debug.order.every((p) => g._debug.P.get(p).trips.length === 2));
});

test('paying: a line route takes its line (Tatkal cards fill in), a grey route any one line', () => {
  const g = game();
  pickAll(g);
  const id = g.snapshot().turn;
  const turmeric = route(g, 'delhi', 'jaipur', 'turmeric'); // 2 coaches
  setHand(g, id, { turmeric: 1, indigo: 3 });
  assert.equal(g._debug.payments(id, turmeric).length, 0);
  setHand(g, id, { turmeric: 1, tatkal: 1 });
  assert.deepEqual(g._debug.payments(id, turmeric).map((p) => [p.line, p.n, p.autos]), [['turmeric', 1, 1]]);
  const grey = route(g, 'delhi', 'jaipur', 'grey');
  setHand(g, id, { indigo: 2, jamun: 1, tatkal: 2 });
  assert.deepEqual(g._debug.payments(id, grey).map((p) => [p.line, p.autos]), [['indigo', 0], ['jamun', 1], [null, 2]]);

  g.onAction(id, { key: 'route', value: grey.id });
  g.onAction(id, { key: 'pay', value: 'jamun' });
  g.onAction(id, { key: 'build' });
  assert.equal(grey.owner, id);
  const me = g._debug.P.get(id);
  assert.deepEqual([me.hand.indigo, me.hand.jamun, me.hand.tatkal], [2, 0, 1]);
  assert.equal(me.cars, 28);
  assert.equal(me.points, 2);
  assert.notEqual(g.snapshot().turn, id);
});

test('double tracks: never both for one player; only one at all with 2–3 players', () => {
  for (const n of [2, 4]) {
    const g = game(n);
    pickAll(g);
    const [a, b] = [route(g, 'delhi', 'jaipur', 'grey'), route(g, 'delhi', 'jaipur', 'turmeric')];
    const first = g.snapshot().turn;
    setHand(g, first, { turmeric: 5 });
    assert.equal(g._debug.build(first, a.id, 'turmeric'), null);
    for (const id of g._debug.order) setHand(g, id, { turmeric: 5 });
    const second = g.snapshot().turn;
    assert.equal(g._debug.build(second, b.id, 'turmeric') === null, n > 3, `${n} players`);
    // The first player can never take the other track.
    g._debug.st.turn = g._debug.order.indexOf(first);
    if (!b.owner) assert.match(g._debug.build(first, b.id, 'turmeric'), /other track|only one/);
  }
});

test('drawing: two cards a turn; a face-up Tatkal card is the whole turn and can\'t be a second card', () => {
  const g = game();
  pickAll(g);
  const { stand, st } = g._debug;
  const id = g.snapshot().turn;
  stand.splice(0, 5, 'indigo', 'tatkal', 'turmeric', 'cardamom', 'jamun');
  const before = g._debug.P.get(id).hand.indigo;
  g.onAction(id, { key: 'take', value: '0' });
  assert.equal(st.step, 'second');
  assert.equal(g._debug.P.get(id).hand.indigo, before + 1);
  const autoAt = stand.indexOf('tatkal');
  if (autoAt >= 0) {
    g.onAction(id, { key: 'take', value: String(autoAt) });
    assert.equal(g.snapshot().turn, id, 'a face-up Tatkal card as the second card is refused');
  }
  g.onAction(id, { key: 'take', value: 'deck' });
  const next = g.snapshot().turn;
  assert.notEqual(next, id);
  stand.splice(0, 5, 'tatkal', 'indigo', 'indigo', 'cardamom', 'jamun');
  g.onAction(next, { key: 'take', value: '0' });
  assert.equal(g._debug.P.get(next).hand.tatkal >= 1, true);
  assert.equal(g.snapshot().turn, id, 'a face-up Tatkal card ends the turn');
});

test('trips are scored at the end; the longest line earns 10; two coaches left starts the last round', () => {
  const g = game(2);
  pickAll(g);
  const { P, order, st } = g._debug;
  const [a, b] = order;
  // Player a joins Delhi to Agra to Lucknow; b builds nothing.
  P.get(a).trips = [{ id: 'x1', a: 'delhi', b: 'lucknow', points: 9 }, { id: 'x2', a: 'srinagar', b: 'kanyakumari', points: 17 }];
  P.get(b).trips = [{ id: 'x3', a: 'hebbal', b: 'manyata', points: 5 }];
  for (const [x, y] of [['delhi', 'agra'], ['agra', 'lucknow']]) {
    st.turn = order.indexOf(a);
    setHand(g, a, { turmeric: 2, indigo: 2 });
    assert.equal(g._debug.build(a, route(g, x, y).id, route(g, x, y).line === 'grey' ? 'indigo' : route(g, x, y).line), null);
  }
  assert.ok(g._debug.joined(a, 'delhi', 'lucknow'));
  assert.equal(g._debug.longestLine(a), 4);
  // Down to two coaches: everyone gets one more turn, then it's over.
  st.turn = order.indexOf(a);
  P.get(a).cars = 4;
  setHand(g, a, { rose: 2 });
  g._debug.build(a, route(g, 'jaipur', 'udaipur').id, 'rose');
  assert.equal(st.lastTurns, 2);
  const tag = (id) => g.playerView(id).screen.tag?.label;
  assert.equal(tag(b), 'Your last turn!');
  assert.equal(tag(a), 'Your last turn is next');
  g.onAction(b, { key: 'take', value: 'deck' });
  g.onAction(b, { key: 'take', value: 'deck' });
  assert.equal(st.phase, 'play');
  assert.equal(tag(a), 'Your last turn!');
  assert.equal(tag(b), "Last round: you're done");
  g.onAction(a, { key: 'take', value: 'deck' });
  g.onAction(a, { key: 'take', value: 'deck' });
  assert.equal(st.phase, 'over');
  const rowA = st.final.rows.find((r) => r.id === a);
  const rowB = st.final.rows.find((r) => r.id === b);
  assert.equal(rowA.routes, 6);
  assert.equal(rowA.tripPoints, 9 - 17);
  assert.equal(rowA.bonus, 10);
  assert.equal(rowA.total, 6 - 8 + 10);
  assert.equal(rowB.total, -5);
  assert.equal(st.final.winner, a);
  assert.equal(g.results().standings[0].id, a);
});

test('phones: your hand, trips and a tappable map on your turn; others see it locked', () => {
  const g = game(3);
  pickAll(g);
  const id = g.snapshot().turn;
  const other = g._debug.order.find((o) => o !== id);
  const mine = g.playerView(id).screen;
  assert.equal(mine.title, 'Your turn');
  assert.ok(mine.netmap.spots.length > 50);
  assert.equal(mine.tally.groups[0].rows.length, 7);
  assert.equal(mine.cards.length, 2);
  const theirs = g.playerView(other).screen;
  assert.ok(theirs.netmap.locked);
  assert.ok(theirs.hands[0].cards.every((c) => c.playable === false));
  // Someone else's tap does nothing.
  g.onAction(other, { key: 'take', value: 'deck' });
  assert.equal(g.snapshot().turn, id);
});

test('route points by length: 1, 2, 4, 7, 11, 16', () => {
  const want = [0, 1, 2, 4, 7, 11, 16];
  const tested = [];
  for (let len = 1; len <= 6; len++) {
    const g = game();
    pickAll(g);
    const id = g.snapshot().turn;
    const r = g._debug.routes.find((x) => x.len === len);
    if (!r) continue; // the map has no route this short
    tested.push(len);
    setHand(g, id, { tatkal: 6 });
    const before = g._debug.P.get(id).points;
    assert.equal(g._debug.build(id, r.id), null);
    assert.equal(g._debug.P.get(id).points - before, want[len], `${len} coaches`);
  }
  assert.ok(tested.includes(5) && tested.includes(6));
});
