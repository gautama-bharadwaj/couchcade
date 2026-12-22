// Midnight Gala: roles stay secret until the end, even for a guest who is escorted out.
import test from 'node:test';
import assert from 'node:assert/strict';
import gala from '../server/games/gala.js';

function table(n) {
  return new Map(Array.from({ length: n }, (_, i) => [`p${i}`, { id: `p${i}`, name: `P${i}`, color: '#888', colorIndex: i, connected: true }]));
}

// Everyone does the obvious thing on their screen until the game reaches `phase`.
function playUntil(g, ids, phase, vote) {
  for (let step = 0; step < 400 && g.snapshot().phase !== phase; step++) {
    for (const id of ids) {
      const sc = g.playerView(id).screen;
      if (sc.choose && !sc.choose.locked) {
        const opts = sc.choose.options.filter((o) => !o.disabled);
        const pick = sc.choose.key === 'vote' ? opts.find((o) => o.id === vote(id)) ?? opts[0] : sc.choose.key === 'move' ? opts.find((o) => o.id === 'lie') : opts[0];
        if (pick) g.onAction(id, { key: sc.choose.key, value: pick.id });
      }
      for (const a of sc.actions ?? []) if (!a.disabled && a.key === 'ready') g.onAction(id, { key: 'ready' });
    }
    g.update(1);
  }
}

test('gala: an escorted-out guest keeps their role secret until the end', () => {
  const players = table(6);
  const ids = [...players.keys()];
  const g = gala.create({ players });
  // Everyone votes out p0 (p0 votes for p1).
  playUntil(g, ids, 'verdict', (id) => (id === 'p0' ? 'p1' : 'p0'));
  const s = g.snapshot();
  assert.equal(s.phase, 'verdict');
  assert.equal(s.verdict.id, 'p0');
  assert.equal(s.verdict.role, undefined);
  assert.equal(s.verdict.wasThief, undefined);
  assert.ok(s.players.every((p) => p.role === null), 'no roles on the TV before the end');
  const other = g.playerView('p1').screen;
  assert.doesNotMatch(JSON.stringify(other), /was (a|an|the) /i);
  assert.equal(other.hero, undefined);
});
