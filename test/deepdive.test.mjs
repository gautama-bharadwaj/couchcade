// Dive Log: rising dives, the draw rules, scoring and whole games between bots.
import test from 'node:test';
import assert from 'node:assert/strict';
import deepdive, { scoreDive } from '../server/games/deepdive.js';

const player = (id, bot = false) => ({ id, name: id, color: '#fff', connected: true, bot, input: { x: 0, y: 0, a: false, b: false } });
const game = (bots = false) => deepdive.create({ players: new Map(['p1', 'p2'].map((id) => [id, player(id, bots)])) });

test('scoring: sum minus 20, times 1 + maps, 8-card bonus', () => {
  const c = (v) => ({ zone: 'reef', value: v });
  assert.equal(scoreDive([]), 0);
  assert.equal(scoreDive([c(5)]), -15);
  assert.equal(scoreDive([c(0), c(5)]), -30);
  assert.equal(scoreDive([c(0), c(0), c(4), c(6), c(10)]), 0);
  assert.equal(scoreDive([c(0), c(7), c(8), c(9), c(10)]), 28);
  assert.equal(scoreDive([2, 3, 4, 5, 6, 7, 8, 9].map(c)), 44 - 20 + 20);
});

test('deals 8 each, 44 left in the sea, two seats only', () => {
  const g = deepdive.create({ players: new Map(['p1', 'p2', 'p3'].map((id) => [id, player(id)])) });
  const s = g.snapshot();
  assert.equal(s.players.length, 2);
  assert.equal(s.deck, 44);
  assert.ok(s.players.every((p) => p.hand === 8));
  assert.equal(g.playerView('p3').screen.title, 'Game in progress');
});

test('a dive only goes deeper; maps only before numbers; no drawing back your discard', () => {
  const g = game();
  const { st, hands, dives } = g._debug;
  const id = g.snapshot().turn;
  const hand = hands().get(id);
  hand.splice(0, hand.length, { id: 'reef-5', zone: 'reef', value: 5 }, { id: 'reef-3', zone: 'reef', value: 3 }, { id: 'reef-m0', zone: 'reef', value: 0 }, { id: 'kelp-9', zone: 'kelp', value: 9 });
  g.onAction(id, { key: 'card', value: 'reef-5' });
  g.onAction(id, { key: 'dive' });
  assert.deepEqual(dives().get(id).reef.map((c) => c.value), [5]);
  assert.equal(st.step, 'draw');
  g.onAction(id, { key: 'take', value: 'deck' });
  const opp = g.snapshot().turn;
  assert.notEqual(opp, id);
  // Opponent discards; it can't be taken straight back, but the deck can.
  const oh = hands().get(opp);
  g.onAction(opp, { key: 'card', value: oh[0].id });
  g.onAction(opp, { key: 'discard' });
  const zone = oh.length === 7 ? g.snapshot().last.zone : null;
  g.onAction(opp, { key: 'take', value: zone });
  assert.equal(st.step, 'draw');
  g.onAction(opp, { key: 'take', value: 'deck' });
  // Back to the first player: 3 and the map no longer fit the reef dive.
  assert.equal(g.snapshot().turn, id);
  for (const bad of ['reef-3', 'reef-m0']) {
    g.onAction(id, { key: 'card', value: bad });
    g.onAction(id, { key: 'dive' });
    assert.equal(st.step, 'play');
    assert.ok(g.playerView(id).screen.actions.find((a) => a.key === 'dive').disabled);
  }
  // Only the player whose turn it is can act.
  g.onAction(opp, { key: 'card', value: oh[0].id });
  assert.equal(st.selected, 'reef-m0');
});

test('two bots play three full rounds and the game ends', () => {
  for (let k = 0; k < 20; k++) {
    const g = game(true);
    let t = 0;
    while (!g.isOver() && t < 3600) {
      g.update(0.1);
      t += 0.1;
      const s = g.snapshot();
      for (const p of s.players) assert.ok(p.hand === 8 || s.phase !== 'playing' || (p.id === s.turn && s.step === 'draw' && p.hand === 7));
    }
    assert.ok(g.isOver(), 'game finished');
    const s = g.snapshot();
    assert.equal(s.round, 3);
    assert.ok(s.players.every((p) => p.history.length === 3));
    const r = g.results();
    assert.equal(r.standings.length, 2);
  }
});

test('with more players than its maxPlayers, the first to join play and the rest watch', async () => {
  const { Session } = await import('../server/session.js');
  const players = new Map(['p1', 'p2', 'p3'].map((id) => [id, player(id)]));
  const lobby = { players, connectedCount: () => [...players.values()].filter((p) => p.connected).length, summary: () => [...players.values()], hostId: () => 'p1', afterTick() {} };
  const session = new Session(lobby, () => {});
  session.select('deepdive');
  assert.deepEqual(session.playingIds(), ['p1', 'p2']);
  assert.deepEqual(session.start(), {});
  assert.equal(session.phase, 'playing');
  assert.deepEqual(session.watching, ['p3']);
  assert.equal(session.game.snapshot().players?.length ?? 2, 2);
});
