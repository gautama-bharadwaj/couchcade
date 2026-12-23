// Fox in the Henhouse: roles, elections, card passing, powers and the ways to win.
import test from 'node:test';
import assert from 'node:assert/strict';

import henhouse, { trackFor, foxesFor } from '../server/games/henhouse.js';

function makeGame(n) {
  const players = new Map();
  for (let i = 0; i < n; i++) players.set(`p${i}`, { id: `p${i}`, name: `P${i}`, color: '#ff0000', connected: true, bot: false });
  const g = henhouse.create({ players });
  return { g, st: g._debug.st, roles: g._debug.roles, order: g._debug.order };
}

/** Run the clock until the phase changes (or a limit). */
function runUntil(g, st, phase, max = 200) {
  for (let t = 0; t < max && st.phase !== phase; t += 0.1) g.update(0.1);
  assert.equal(st.phase, phase);
}

function startRounds(g, st, order) {
  for (const id of order) g.onAction(id, { key: 'ready' });
  runUntil(g, st, 'nominate', 5);
}

const voteAll = (g, st, yes) => {
  for (const id of [...st.alive]) g.onAction(id, { key: 'vote', value: yes ? 'yes' : 'no' });
};

test('roles: one Boss Fox, the right number of foxes, the rest hens', () => {
  for (const n of [5, 6, 7, 8]) {
    const { roles } = makeGame(n);
    const r = [...roles.values()];
    assert.equal(r.filter((x) => x === 'boss').length, 1);
    assert.equal(r.filter((x) => x === 'fox').length, foxesFor(n));
    assert.equal(r.filter((x) => x === 'hen').length, n - 1 - foxesFor(n));
  }
  assert.deepEqual(trackFor(5), [null, null, 'peek', 'chase', 'chase', null]);
  assert.deepEqual(trackFor(8), [null, 'sniff', 'pick', 'chase', 'chase', null]);
  assert.deepEqual(trackFor(10), ['sniff', 'sniff', 'pick', 'chase', 'chase', null]);
});

test('the TV snapshot never shows roles or cards before the end', () => {
  const { g, st, order } = makeGame(7);
  startRounds(g, st, order);
  const snap = JSON.stringify(g.snapshot());
  assert.ok(!/"role":"(hen|fox|boss)"/.test(snap));
  assert.ok(!snap.includes('"egg"') && !snap.includes('"tunnel"'));
});

test('an election: only the Rooster nominates, a majority elects, cards pass and play', () => {
  const { g, st, order } = makeGame(5);
  startRounds(g, st, order);
  const rooster = st.rooster;
  const other = order.find((o) => o !== rooster);
  g.onAction(other, { key: 'nominate', value: rooster }); // not the Rooster: ignored
  assert.equal(st.phase, 'nominate');
  g.onAction(rooster, { key: 'nominate', value: rooster }); // can't pick yourself
  assert.equal(st.phase, 'nominate');
  g.onAction(rooster, { key: 'nominate', value: other });
  assert.equal(st.phase, 'vote');
  voteAll(g, st, true);
  assert.equal(st.phase, 'tally');
  runUntil(g, st, 'rooster', 6);
  assert.equal(st.keeper, other);
  assert.equal(st.hand.length, 3);
  g.onAction(other, { key: 'toss', value: '0' }); // the Keeper can't toss
  assert.equal(st.hand.length, 3);
  g.onAction(rooster, { key: 'toss', value: '0' });
  assert.equal(st.phase, 'keeper');
  assert.equal(st.hand.length, 2);
  const card = st.hand[1];
  g.onAction(other, { key: 'play', value: '1' });
  assert.equal(st.phase, 'enact');
  assert.equal(card === 'egg' ? st.eggs : st.tunnels, 1);
  // Claims: only the two in government, once each.
  g.onAction(rooster, { key: 'claim2' });
  g.onAction(rooster, { key: 'claim0' });
  g.onAction(order.find((o) => o !== rooster && o !== other), { key: 'claim1' });
  assert.deepEqual(st.history.at(-1).claims, { [rooster]: 2 });
});

test('term limits: last Keeper and Rooster can\'t be Keeper (Rooster ok at 5 alive)', () => {
  const { g, st, order } = makeGame(6);
  startRounds(g, st, order);
  const r1 = st.rooster;
  const k1 = order.find((o) => o !== r1);
  g.onAction(r1, { key: 'nominate', value: k1 });
  voteAll(g, st, true);
  runUntil(g, st, 'rooster', 6);
  g.onAction(r1, { key: 'toss', value: '0' });
  // Force an egg so there's no power.
  st.hand = ['egg', 'egg'];
  g.onAction(k1, { key: 'play', value: '0' });
  runUntil(g, st, 'nominate', 10);
  const r2 = st.rooster;
  const view = g.playerView(r2).screen.choose.options;
  const opt = (id) => view.find((o) => o.id === id);
  if (k1 !== r2) assert.ok(opt(k1).disabled, 'last Keeper is not eligible');
  if (r1 !== r2) assert.ok(opt(r1).disabled, 'last Rooster is not eligible with 6 alive');
  g.onAction(r2, { key: 'nominate', value: k1 });
  assert.equal(st.phase, 'nominate');
});

test('three failed votes in a row play the top card', () => {
  const { g, st, order } = makeGame(5);
  startRounds(g, st, order);
  for (let i = 0; i < 3; i++) {
    const r = st.rooster;
    const pickable = order.find((o) => o !== r && o !== st.prevKeeper && o !== st.prevRooster);
    g.onAction(r, { key: 'nominate', value: pickable });
    voteAll(g, st, false);
    if (i < 2) runUntil(g, st, 'nominate', 6);
  }
  const top = st.deck[0];
  runUntil(g, st, 'chaos', 6);
  assert.equal(top === 'egg' ? st.eggs : st.tunnels, 1);
  assert.equal(st.squabble, 0);
  assert.equal(st.history.at(-1).result, 'chaos');
});

test('the Boss Fox voted in as Keeper after 3 tunnels wins for the foxes', () => {
  const { g, st, order, roles } = makeGame(7);
  startRounds(g, st, order);
  st.tunnels = 3;
  const boss = order.find((o) => roles.get(o) === 'boss');
  if (st.rooster === boss) {
    st.rooster = order.find((o) => o !== boss);
  }
  g.onAction(st.rooster, { key: 'nominate', value: boss });
  voteAll(g, st, true);
  runUntil(g, st, 'over', 6);
  assert.equal(st.winner, 'foxes');
  const snap = g.snapshot();
  assert.ok(snap.players.every((p) => p.role));
});

test('a hen voted in as Keeper after 3 tunnels is cleared', () => {
  const { g, st, order, roles } = makeGame(7);
  startRounds(g, st, order);
  st.tunnels = 3;
  const hen = order.find((o) => roles.get(o) === 'hen' && o !== st.rooster);
  g.onAction(st.rooster, { key: 'nominate', value: hen });
  voteAll(g, st, true);
  runUntil(g, st, 'rooster', 6);
  assert.ok(g.snapshot().players.find((p) => p.id === hen).cleared);
});

test('chasing off the Boss Fox wins for the hens; sniff shows the team only to the Rooster', () => {
  const { g, st, order, roles } = makeGame(8);
  startRounds(g, st, order);
  // Sniff test (8 players: the 2nd tunnel).
  st.tunnels = 1;
  const r = st.rooster;
  const k = order.find((o) => o !== r);
  g.onAction(r, { key: 'nominate', value: k });
  voteAll(g, st, true);
  runUntil(g, st, 'rooster', 6);
  g.onAction(r, { key: 'toss', value: '0' });
  st.hand = ['tunnel', 'tunnel'];
  g.onAction(k, { key: 'play', value: '0' });
  runUntil(g, st, 'power', 10);
  assert.equal(st.power, 'sniff');
  const target = order.find((o) => o !== r);
  g.onAction(target, { key: 'power', value: r }); // not the Rooster: ignored
  g.onAction(r, { key: 'power', value: target });
  assert.equal(st.phase, 'view');
  const team = roles.get(target) === 'hen' ? 'a hen' : 'a fox';
  assert.match(g.playerView(r).screen.secret.title, new RegExp(team)); // behind hold-to-peek
  assert.ok(!JSON.stringify({ ...g.playerView(r).screen, secret: undefined }).includes(team), 'the sniff result is never in the open');
  assert.ok(!JSON.stringify(g.snapshot()).includes('"team"'));
  const others = order.filter((o) => o !== r);
  assert.ok(others.every((o) => !g.playerView(o).screen.title.includes(team) || o === target));

  // Chase: force the power and chase the Boss Fox.
  g.onAction(r, { key: 'done' });
  runUntil(g, st, 'nominate', 5);
  st.phase = 'power';
  st.power = 'chase';
  st.left = 30;
  const boss = order.find((o) => roles.get(o) === 'boss' && o !== st.rooster) ?? null;
  if (!boss) return; // the Rooster is the Boss Fox this time
  g.onAction(st.rooster, { key: 'power', value: boss });
  assert.ok(!st.alive.has(boss));
  runUntil(g, st, 'over', 10);
  assert.equal(st.winner, 'hens');
});

test('five eggs win for the hens; six tunnels win for the foxes', () => {
  for (const [card, side] of [['egg', 'hens'], ['tunnel', 'foxes']]) {
    const { g, st, order, roles } = makeGame(5);
    startRounds(g, st, order);
    if (card === 'egg') st.eggs = 4;
    else st.tunnels = 5;
    const r = st.rooster;
    const k = order.find((o) => o !== r && roles.get(o) !== 'boss'); // the Boss Fox voted in would win now
    g.onAction(r, { key: 'nominate', value: k });
    voteAll(g, st, true);
    runUntil(g, st, 'rooster', 6);
    g.onAction(r, { key: 'toss', value: '0' });
    st.hand = [card, card];
    g.onAction(k, { key: 'play', value: '0' });
    runUntil(g, st, 'over', 10);
    assert.equal(st.winner, side);
  }
});

test('from five tunnels the Keeper can ask to bury; the Rooster decides', () => {
  const { g, st, order, roles } = makeGame(5);
  startRounds(g, st, order);
  st.tunnels = 5;
  const r = st.rooster;
  const k = order.find((o) => o !== r && roles.get(o) !== 'boss');
  g.onAction(r, { key: 'nominate', value: k });
  voteAll(g, st, true);
  runUntil(g, st, 'rooster', 6);
  g.onAction(r, { key: 'toss', value: '0' });
  g.onAction(k, { key: 'bury' });
  assert.equal(st.phase, 'bury');
  g.onAction(r, { key: 'bury', value: 'no' });
  assert.equal(st.phase, 'keeper');
  g.onAction(k, { key: 'bury' }); // asked once already
  assert.equal(st.phase, 'keeper');
  st.buryRefused = false;
  g.onAction(k, { key: 'bury' });
  g.onAction(r, { key: 'bury', value: 'yes' });
  assert.equal(st.history.at(-1).result, 'buried');
  assert.equal(st.squabble, 1);
  assert.equal(st.tunnels, 5);
});
