// Hidden-role games (Midnight Gala, Fox in the Henhouse, Wreckers): a glance at someone's phone never
// gives their role away. Roles, what a role knows and private notes sit behind hold-to-peek
// (screen.secret); the closed card reads the same on every phone, and nothing in the open part of a
// screen repeats what's inside it. Played start to finish by bots, checking every phone every tick.
import test from 'node:test';
import assert from 'node:assert/strict';
import gala from '../server/games/gala.js';
import henhouse from '../server/games/henhouse.js';
import wreckers from '../server/games/wreckers.js';

const PUBLIC_TAGS = new Set(['Rooster', 'Keeper']); // jobs everyone can see, never a team

function makePlayers(n) {
  const players = new Map();
  for (let i = 1; i <= n; i++) players.set(String(i), { id: String(i), name: `Player${i}`, color: '#888888', colorIndex: i - 1, connected: true, bot: true });
  return players;
}

/** Everything a screen shows without a hold, as text. */
const openText = (screen) => JSON.stringify({ ...screen, secret: undefined });

/** The private strings inside a secret that must never show in the open. */
function privateBits(secret) {
  const bits = [secret.title, ...(secret.lines ?? []), ...(secret.cards ?? []).flatMap((c) => [c.label, c.sub])];
  // Only the ones specific enough to mean something (skips short generic words).
  return bits.filter((b) => typeof b === 'string' && b.length >= 12);
}

function checkScreens(def, n, endPhases) {
  const players = makePlayers(n);
  const g = def.create({ players });
  const ids = [...players.keys()];
  let checked = 0;
  for (let t = 0; t < 4 * 3600 * 10 && !g.isOver(); t++) {
    g.update(0.1);
    const phase = g.snapshot().phase;
    if (endPhases.includes(phase)) continue;
    const screens = ids.map((id) => [id, g.playerView(id).screen]);
    const closed = new Set();
    for (const [id, s] of screens) {
      if (!s.secret) {
        // Only someone who joined after the start has no secret (not in these games' rosters).
        assert.fail(`${def.id} ${phase}: player ${id}'s screen has no hold-to-peek card`);
      }
      closed.add(JSON.stringify([s.secret.label ?? '', s.secret.hold ?? '']));
      assert.equal(s.hero, undefined, `${def.id} ${phase}: a card shows face up on ${id}'s phone`);
      if (s.tag) assert.ok(PUBLIC_TAGS.has(s.tag.label), `${def.id} ${phase}: tag "${s.tag.label}" on ${id}'s phone`);
      const open = openText(s);
      for (const bit of privateBits(s.secret)) {
        // Public notes on purpose (e.g. "Night 2: Library" is private in Gala, so it is checked too).
        assert.ok(!open.includes(bit), `${def.id} ${phase}: "${bit}" shows in the open on ${id}'s phone`);
      }
      checked++;
    }
    assert.equal(closed.size, 1, `${def.id} ${phase}: the closed card differs between phones`);
  }
  assert.ok(g.isOver(), `${def.id} finished`);
  assert.ok(checked > 100);
}

for (const [def, sizes, endPhases] of [[gala, [4, 6, 8], ['end']], [henhouse, [5, 7, 10], ['over']], [wreckers, [5, 7, 10], ['end']]]) {
  test(`${def.id}: no phone shows a role or a private note outside the hold`, () => {
    for (const n of sizes) for (let k = 0; k < 3; k++) checkScreens(def, n, endPhases);
  });
}

test('gala: at night every role gets a second choice, and the TV never says who is done', () => {
  const players = makePlayers(8);
  for (const p of players.values()) p.bot = false;
  const g = gala.create({ players });
  const ids = [...players.keys()];
  for (const id of ids) g.onAction(id, { key: 'ready' });
  g.update(0.1);
  assert.equal(g.snapshot().phase, 'night');
  for (const id of ids) g.onAction(id, { key: 'room', value: 'library' });
  g.update(0.1);
  const snap = g.snapshot();
  assert.ok(snap.players.every((p) => !p.done), 'no per-player done marks at night');
  assert.equal(snap.doneCount, 0, 'after a room, nobody is done yet');
  for (const id of ids) {
    const s = g.playerView(id).screen;
    assert.ok(s.choose || s.input, `player ${id} has a second step`);
    assert.equal(s.lines.length >= 1, true);
  }
});

test('gala: the Gossip writes at night and the whispers show when the talk starts', () => {
  const players = makePlayers(6);
  for (const p of players.values()) p.bot = false;
  const g = gala.create({ players });
  const ids = [...players.keys()];
  for (const id of ids) g.onAction(id, { key: 'ready' });
  g.update(0.1);
  const gossip = ids.find((id) => g.playerView(id).screen.secret.hero.art === 'role:gossip');
  assert.ok(gossip);
  g.onAction(gossip, { key: 'room', value: 'cellar' });
  assert.ok(g.playerView(gossip).screen.input, 'the Gossip writes at night');
  g.onAction(gossip, { key: 'gossip', value: 'Watch the cellar.' });
  g.onAction(gossip, { key: 'gossipDone' });
  for (let t = 0; t < 200 && g.snapshot().phase !== 'talk'; t++) g.update(1);
  assert.deepEqual(g.snapshot().gossip, ['Watch the cellar.']);
  // During the talk nobody has a text box, so typing gives nobody away.
  assert.ok(ids.every((id) => !g.playerView(id).screen.input));
});

test('wreckers: Keeper and Wrecker on the same crew see the same voyage screen', () => {
  const players = makePlayers(7);
  for (const p of players.values()) p.bot = false;
  const g = wreckers.create({ players });
  const ids = [...players.keys()];
  const roleOf = (id) => g.playerView(id).screen.secret.hero.art.slice(5);
  for (const id of ids) g.onAction(id, { key: 'ready' });
  g.update(0.01);
  const keeper = ids.find((id) => roleOf(id) === 'keeper');
  const wrecker = ids.find((id) => roleOf(id) === 'wrecker' || roleOf(id) === 'ringleader');
  const s = g.snapshot();
  for (const id of [keeper, wrecker]) g.onAction(s.captain, { key: 'crew', value: id });
  g.onAction(s.captain, { key: 'send' });
  for (const id of ids) g.onAction(id, { key: 'vote', value: 'aye' });
  for (let t = 0; t < 100 && g.snapshot().phase !== 'voyage'; t++) g.update(0.5);
  assert.equal(g.snapshot().phase, 'voyage');
  const open = (id) => openText({ ...g.playerView(id).screen, footer: undefined, timer: undefined });
  assert.equal(open(keeper), open(wrecker));
  g.onAction(keeper, { key: 'play', value: 'douse' }); // refused: Keepers always light
  assert.equal(g.playerView(keeper).screen.hint, 'Keepers always light the lamp.');
  g.onAction(keeper, { key: 'play', value: 'light' });
  g.onAction(wrecker, { key: 'play', value: 'light' });
});
