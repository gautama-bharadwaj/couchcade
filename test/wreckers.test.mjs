// Wreckers rules: roles, crew sizes, votes, the storm, douses and the Lookout hunt.
import test from 'node:test';
import assert from 'node:assert/strict';
import wreckers from '../server/games/wreckers.js';

function setup(n) {
  const players = new Map();
  for (let i = 1; i <= n; i++) players.set(String(i), { id: String(i), name: `P${i}`, color: '#ff5a5f', connected: true });
  const g = wreckers.create({ players });
  const ids = [...players.keys()];
  const LABEL = { keeper: 'Keeper', lookout: 'Lookout', wrecker: 'Wrecker', ringleader: 'Ringleader' };
  const role = (id) => LABEL[g.playerView(id).screen.secret.hero.art.slice('role:'.length)]; // behind hold-to-peek
  for (const id of ids) g.onAction(id, { key: 'ready' });
  g.update(0.01);
  return { g, ids, role, snap: () => g.snapshot() };
}

/** The Captain sends a crew and everyone votes. */
function propose(t, crew, aye = () => true) {
  const s = t.snap();
  assert.equal(s.phase, 'propose');
  for (const id of crew) t.g.onAction(s.captain, { key: 'crew', value: id });
  t.g.onAction(s.captain, { key: 'send' });
  assert.equal(t.snap().phase, 'vote');
  for (const id of t.ids) t.g.onAction(id, { key: 'vote', value: aye(id) ? 'aye' : 'nay' });
  assert.equal(t.snap().phase, 'tally');
  const approved = t.snap().lastVote.approved;
  t.g.update(10); // past the tally
  return approved;
}

function voyage(t, play) {
  const s = t.snap();
  assert.equal(s.phase, 'voyage');
  for (const id of s.crew) t.g.onAction(id, { key: 'play', value: play(id) });
  const r = t.snap();
  assert.equal(r.phase, 'reveal');
  t.g.update(10);
  return r.reveal;
}

test('roles and crews fit the table', () => {
  const want = { 5: [2, [2, 3, 2, 3, 3]], 6: [2, [2, 3, 4, 3, 4]], 7: [3, [2, 3, 3, 4, 4]], 8: [3, [3, 4, 4, 5, 5]] };
  for (const [n, [w, crews]] of Object.entries(want)) {
    const t = setup(Number(n));
    const roles = t.ids.map(t.role);
    assert.equal(roles.filter((r) => r === 'Wrecker' || r === 'Ringleader').length, w, `${n} players`);
    assert.equal(roles.filter((r) => r === 'Ringleader').length, 1);
    assert.equal(roles.filter((r) => r === 'Lookout').length, 1);
    assert.deepEqual(t.snap().nights.map((x) => x.size), crews);
    assert.deepEqual(t.snap().nights.map((x) => x.needs), crews.map((_, i) => (i === 3 && n >= 7 ? 2 : 1)));
  }
});

test('a tie turns the crew down, and five in a row is the storm', () => {
  const t = setup(6);
  for (let k = 0; k < 5; k++) {
    const crew = t.ids.slice(0, t.snap().nights[0].size);
    assert.equal(propose(t, crew, (id) => Number(id) <= 3), false); // 3 Aye, 3 Nay
  }
  const s = t.snap();
  assert.equal(s.phase, 'end');
  assert.equal(s.winner, 'wreckers');
  assert.equal(s.reason, 'storm');
});

test('Keepers can only light; one douse wrecks the ship', () => {
  const t = setup(5);
  const keeper = t.ids.find((id) => ['Keeper', 'Lookout'].includes(t.role(id)));
  const wrecker = t.ids.find((id) => t.role(id) === 'Wrecker' || t.role(id) === 'Ringleader');
  assert.equal(propose(t, [keeper, wrecker]), true);
  t.g.onAction(keeper, { key: 'play', value: 'douse' }); // not allowed
  assert.equal(t.snap().played, 0);
  const r = voyage(t, (id) => (id === wrecker ? 'douse' : 'light'));
  assert.deepEqual([r.safe, r.douses], [false, 1]);
  assert.equal(t.snap().nights[0].result, 'wreck');
});

test('three safe ships go to the hunt; naming the Lookout steals it', () => {
  for (const right of [true, false]) {
    const t = setup(5);
    const keepers = t.ids.filter((id) => ['Keeper', 'Lookout'].includes(t.role(id)));
    for (let k = 0; k < 3; k++) {
      const size = t.snap().nights[t.snap().night].size;
      assert.equal(propose(t, keepers.slice(0, size)), true);
      voyage(t, () => 'light');
    }
    const s = t.snap();
    assert.equal(s.phase, 'hunt');
    assert.ok(s.players.filter((p) => p.role).every((p) => p.role === 'wrecker' || p.role === 'ringleader'), 'only Wreckers are shown in the hunt');
    const lookout = t.ids.find((id) => t.role(id) === 'Lookout');
    const other = keepers.find((id) => id !== lookout);
    const ringleader = t.ids.find((id) => t.role(id) === 'Ringleader');
    const mate = t.ids.find((id) => t.role(id) === 'Wrecker');
    t.g.onAction(mate, { key: 'hunt', value: lookout }); // only the Ringleader picks
    assert.equal(t.snap().phase, 'hunt');
    t.g.onAction(ringleader, { key: 'hunt', value: right ? lookout : other });
    assert.equal(t.snap().winner, right ? 'wreckers' : 'keepers');
  }
});

test('a dropped Captain is waited for, then moved along once gone', () => {
  const players = new Map();
  for (let i = 1; i <= 5; i++) players.set(String(i), { id: String(i), name: `P${i}`, color: '#ff5a5f', connected: true });
  const g = wreckers.create({ players });
  for (const id of players.keys()) g.onAction(id, { key: 'ready' });
  g.update(0.01);
  const cap = g.snapshot().captain;
  assert.deepEqual(g.waitingOn(), [cap]);
  players.get(cap).connected = false;
  g.update(5);
  assert.equal(g.snapshot().phase, 'propose'); // still the Captain's to pick
  players.get(cap).gone = true;
  g.update(0.1);
  assert.equal(g.snapshot().phase, 'vote');
  assert.deepEqual(g.waitingOn(), []); // votes never hold the table up
});

test('night 4 with 7+ players: one douse holds, and the log still shows it', () => {
  const t = setup(7);
  const keepers = t.ids.filter((id) => ['Keeper', 'Lookout'].includes(t.role(id)));
  const wrecker = t.ids.find((id) => t.role(id) === 'Wrecker' || t.role(id) === 'Ringleader');
  const crewOf = (withWrecker) => {
    const size = t.snap().nights[t.snap().night].size;
    return withWrecker ? [wrecker, ...keepers.slice(0, size - 1)] : keepers.slice(0, size);
  };
  // Safe, wreck, safe: the game goes on to night 4, which takes two douses.
  for (const wreck of [false, true, false]) {
    assert.equal(propose(t, crewOf(wreck)), true);
    voyage(t, (id) => (id === wrecker ? 'douse' : 'light'));
  }
  assert.equal(t.snap().night, 3);
  assert.equal(t.snap().nights[3].needs, 2);
  assert.equal(propose(t, crewOf(true)), true);
  const crew = t.snap().crew;
  for (const id of crew) t.g.onAction(id, { key: 'play', value: id === wrecker ? 'douse' : 'light' });
  const r = t.snap().reveal;
  assert.deepEqual([r.safe, r.douses], [true, 1]);
  const screen = t.g.playerView(keepers[0]).screen;
  assert.match(screen.lines[0], /1 douse/);
  const log = screen.cards.map((c) => c.label);
  assert.ok(log.includes('Night 4: safe (1 douse, it held)'), log.join(' | '));
  assert.ok(log.includes('Night 1: safe'), log.join(' | '));
});
