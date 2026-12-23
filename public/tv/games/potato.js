// Hot Potato Pileup TV: "Spud Yards". A fenced yard under string lights; the rounds rotate through the
// server's three yards (Backyard stumps, Kitchen table, Ice Rink bumper). The bomb is a lumpy potato over
// the holder's head that glows hotter in three coarse steps (the fuse length stays secret); the holder
// stands in a cream-and-ink hazard ring. The points row runs along the top with "has it!" over the holder.
// Rules are in server/games/potato.js.
import { lerpById } from './util.js';
import { piece, pow, countdown, roster, banner, board, say, seated, plain, rgba, clamp, ease, INK, CREAM, GOLD, TAU } from './arcade.js';

const FALL_MS = 700;
const outAt = new Map();
let lastRound = 0;
let pows = [];
let booms = [];
let coins = [];
let cd = { word: '', at: 0 };
let overAt = 0;
let nextTickAt = 0;
let lastBonkAt = 0;
let lastCur = null;

export default {
  onSnapshot(prev, s, audio) {
    const { sfx, say, pick } = audio;
    const t = performance.now();
    const name = (id) => s.players.find((p) => p.id === id)?.name ?? 'Someone';

    if (s.phase === 'countdown' && (!prev || prev.phase !== 'countdown' || s.timer !== prev.timer) && s.timer > 0) {
      sfx.beep();
      if ((!prev || prev.phase !== 'countdown') && s.bomb) say(`${name(s.bomb.holder)} has the bomb!`, { rate: 1.1, interrupt: true, delay: 0.3 });
    }
    if (s.phase === 'play' && prev?.phase === 'countdown') sfx.beep(true);
    if (!prev) return;
    const fx = s.fx ?? {};

    // Ticking speeds up as the fuse burns down (heat is coarse on purpose).
    if (s.phase === 'play' && s.bomb?.burning && t >= nextTickAt) {
      const heat = s.bomb.heat;
      sfx.tick();
      if (heat >= 0.8) sfx.fuseHiss(heat);
      nextTickAt = t + 620 - 500 * heat;
    }

    for (const p of fx.passes ?? []) {
      sfx.swish();
      sfx.punch(true);
      if (Math.random() < 0.35) say(pick([`${name(p.to)}, it's yours!`, `Over to ${name(p.to)}!`, 'Hot potato!']), { rate: 1.2, interrupt: true });
    }
    const plain = (fx.tackles ?? []).filter((k) => !k.pass);
    if (plain.length) sfx.punch(false);
    if (fx.dodges) sfx.hop();
    if (fx.bonks && t - lastBonkAt > 120) {
      sfx.thud(0.35);
      lastBonkAt = t;
    }
    for (const b of fx.booms ?? []) {
      sfx.boom();
      say(pick([`Boom! ${name(b.id)} is out!`, `${name(b.id)} got toasted!`, `Kaboom! Bye, ${name(b.id)}!`]), { rate: 1.1, delay: 0.5 });
    }
    if (fx.drops?.length && s.phase === 'play') {
      sfx.pickup();
      say(`New bomb! ${name(fx.drops[0].id)} has it!`, { rate: 1.15, delay: 0.1 });
    }

    if (s.phase === 'roundover' && prev.phase !== 'roundover') {
      const last = s.round >= s.rounds;
      if (last) sfx.fanfare();
      else if (s.roundWinner) sfx.jingle();
      else sfx.buzz();
      if (s.roundWinner) say(`${s.roundWinner} survives the round!`, { delay: 1.6 });
    }
  },

  draw(ctx, { prev, cur, alpha, arena, now }) {
    const t = now / 1000;
    const s = cur;
    if (s.round !== lastRound) { outAt.clear(); pows = []; booms = []; coins = []; lastRound = s.round; }
    const fx = s !== lastCur ? s.fx ?? {} : {};
    lastCur = s;
    for (const q of fx.tackles ?? []) if (q.pass || !pows.some((w) => now - w.at < 500)) pows.push({ x: q.x, y: q.y, at: now, word: q.pass ? 'PASS!' : 'OOF!' });
    for (const b of fx.booms ?? []) {
      booms.push({ x: b.x, y: b.y, at: now });
      for (const p of s.players) if (p.alive && p.id !== b.id) coins.push({ id: p.id, x: p.x, y: p.y, at: now });
    }
    pows = pows.filter((q) => now - q.at < 800);
    booms = booms.filter((q) => now - q.at < 1500);
    coins = coins.filter((q) => now - q.at < 1300);
    const word = s.phase === 'countdown' ? String(s.timer || 'GO!') : /^\d/.test(cd.word) ? 'GO!' : cd.word;
    if (word !== cd.word) cd = { word, at: now };
    if (s.phase === 'roundover' && prev.phase !== 'roundover') overAt = now;

    ctx.fillStyle = '#2a1f1a';
    ctx.fillRect(0, 0, arena.w, arena.h);
    yard(ctx, s, t);
    for (const b of booms) blast(ctx, b, (now - b.at) / 1000);

    const holder = s.bomb?.holder;
    const list = lerpById(prev.players, s.players, alpha).map(seated).sort((a, b) => a.y - b.y);
    for (const p of list) {
      let fade = p.connected ? 1 : 0.55;
      let scale = 1;
      if (!p.alive) {
        if (!outAt.has(p.id)) outAt.set(p.id, now);
        const q = Math.min(1, (now - outAt.get(p.id)) / FALL_MS);
        if (q >= 1) continue;
        fade *= 1 - q;
        scale = 1 + q * 0.3;
      }
      const has = p.id === holder;
      const noBack = s.bomb?.noBack === p.id;
      piece(ctx, p.x, p.y + 10, p, {
        size: 60, t, alpha: fade * (p.dodging ? 0.6 : 1), scale,
        lift: p.dodging ? 14 : 0,
        pose: s.phase === 'roundover' && p.alive ? 'cheer' : 'idle',
        face: has ? 'oh' : p.dizzy ? 'oh' : p.tackling ? 'focus' : undefined,
        hot: has, dizzy: p.dizzy, glow: p.tackling ? p.color : null,
        flag: p.alive,
      });
      if (noBack) say(ctx, 'no pass-back', p.x, p.y + 46, { size: 18, color: CREAM, stroke: INK, lw: 4 });
      if (has) spud(ctx, p.x + 46, p.y - 50 - (p.dodging ? 14 : 0), s.bomb.heat, s.bomb.burning, t);
    }
    for (const q of pows) pow(ctx, q.x + 70, q.y - 80, q.word, (now - q.at) / 1000, { size: 30 });
    // +1 coins fly from every survivor to the points row.
    for (const c of coins) {
      const q = clamp((now - c.at) / 1000);
      const i = s.scores.findIndex((r) => r.id === c.id);
      if (i < 0) continue;
      const to = chipPos(s, i);
      const x = c.x + (to.x - c.x) * ease.inOut(q), y = c.y + (to.y - c.y) * ease.inOut(q) - Math.sin(q * Math.PI) * 120;
      ctx.beginPath(); ctx.arc(x, y, 18, 0, TAU); ctx.fillStyle = GOLD; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#7a4c00'; ctx.stroke();
      say(ctx, '+1', x, y + 1, { size: 16, color: INK });
    }
    // Next bomb pause.
    if (s.nextBomb != null && s.phase === 'play') banner(ctx, `Next bomb in ${Math.ceil(s.nextBomb)}`, '', { x: 800, y: 495, size: 34 });

    hudRow(ctx, s, t);
    if (s.phase === 'countdown' || (cd.word === 'GO!' && now - cd.at < 900)) countdown(ctx, cd.word, (now - cd.at) / 1000, { x: 800, y: 495 });
    if (s.phase === 'roundover') roundOver(ctx, s, (now - overAt) / 1000);
  },
};

const ROW = { x0: 330, x1: 1530, y: 50, h: 58 };
function chipPos(s, i) {
  const n = s.scores.length;
  const cw = Math.min(180, (ROW.x1 - ROW.x0 - 8 * (n - 1)) / n);
  return { x: ROW.x0 + i * (cw + 8) + 28, y: ROW.y + ROW.h / 2 };
}

function hudRow(ctx, s, t) {
  // Round + yard name.
  ctx.fillStyle = 'rgba(20,14,12,.9)';
  ctx.beginPath(); ctx.roundRect(70, ROW.y, 240, ROW.h, 16); ctx.fill();
  say(ctx, `Round ${s.round}/${s.rounds}`, 90, ROW.y + 20, { size: 22, font: 'display', align: 'left' });
  say(ctx, s.layout.title, 90, ROW.y + 43, { size: 17, color: rgba(CREAM, 0.8), align: 'left' });
  const byId = new Map(s.players.map((p) => [p.id, p]));
  const holder = s.bomb?.holder;
  roster(ctx, s.scores.map((r) => seated({ ...r, seat: r.seat ?? byId.get(r.id)?.seat })), {
    layout: 'row', x0: ROW.x0, x1: ROW.x1, y: ROW.y, h: ROW.h, w: 180, gap: 8,
    each: (p) => {
      const b = byId.get(p.id);
      return { sub: `${p.score} pts`, out: !b || !b.alive, active: p.id === holder, note: p.id === holder ? 'has it!' : null, place: b && !b.alive ? 'out' : null };
    },
  });
}

function roundOver(ctx, s, age) {
  const rows = s.scores.map((r) => ({ p: seated(r), n: r.score, plus: s.roundWinner && r.name === s.roundWinner ? '+2' : null, sub: s.roundWinner && r.name === s.roundWinner ? 'last one standing' : null }));
  const last = s.round >= s.rounds;
  const title = s.roundWinner ? `${plain(s.roundWinner)} survives round ${s.round}` : `Round ${s.round} over`;
  board(ctx, { kicker: `Round ${s.round} of ${s.rounds}`, title, sub: last ? 'results next' : `Round ${s.round + 1} next`, rows, of: Math.max(1, ...s.scores.map((r) => r.score)), age, skin: { fill: '#3b2a20', edge: '#a8773f' } });
}

// ---- world -----------------------------------------------------------------------------------

function yard(ctx, s, t) {
  const F = s.field;
  const id = s.layout.id;
  // Fence frame with string lights.
  ctx.fillStyle = '#6b4a2a';
  ctx.beginPath(); ctx.roundRect(F.x0 - 18, F.y0 - 18, F.x1 - F.x0 + 36, F.y1 - F.y0 + 36, 24); ctx.fill();
  ctx.fillStyle = '#4a321c';
  for (let x = F.x0 - 10; x < F.x1 + 10; x += 34) { ctx.fillRect(x, F.y0 - 16, 4, 12); ctx.fillRect(x, F.y1 + 4, 4, 12); }
  ctx.save();
  ctx.beginPath(); ctx.roundRect(F.x0, F.y0, F.x1 - F.x0, F.y1 - F.y0, 12); ctx.clip();
  if (s.layout.ice) {
    ctx.fillStyle = '#dceaf2'; ctx.fillRect(F.x0, F.y0, F.x1 - F.x0, F.y1 - F.y0);
    ctx.strokeStyle = 'rgba(90,130,160,.22)'; ctx.lineWidth = 2;
    let seed = 5; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 40; i++) { const x = F.x0 + R() * (F.x1 - F.x0), y = F.y0 + R() * (F.y1 - F.y0); ctx.beginPath(); ctx.arc(x, y, 30 + R() * 80, R() * 6, R() * 6 + 1.5); ctx.stroke(); }
    ctx.fillStyle = 'rgba(122,31,61,.5)'; ctx.fillRect(798, F.y0, 5, F.y1 - F.y0);
    ctx.strokeStyle = 'rgba(31,59,115,.4)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(800, 495, 150, 0, TAU); ctx.stroke();
  } else if (id === 'kitchen') {
    const sz = 58;
    for (let y = F.y0; y < F.y1; y += sz) for (let x = F.x0; x < F.x1; x += sz) {
      ctx.fillStyle = ((x - F.x0) / sz + (y - F.y0) / sz) % 2 ? '#d8cdb8' : '#efe6d4';
      ctx.fillRect(x, y, sz, sz);
    }
  } else {
    for (let x = F.x0, k = 0; x < F.x1; x += 80, k++) { ctx.fillStyle = k % 2 ? '#3f7a3a' : '#468541'; ctx.fillRect(x, F.y0, 80, F.y1 - F.y0); }
    // Picnic blanket.
    ctx.save(); ctx.translate(700, 250); ctx.rotate(-0.12);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { ctx.fillStyle = (i + j) % 2 ? '#efe2c8' : '#5c5257'; ctx.fillRect(i * 36, j * 36, 36, 36); }
    ctx.restore();
  }
  ctx.restore();
  for (const o of s.obstacles) obstacle(ctx, o, s.layout.ice);
  // String lights along the top and bottom of the fence.
  for (const y of [F.y0 - 9, F.y1 + 9]) for (let x = F.x0; x <= F.x1; x += 46) {
    const on = (Math.floor(t * 2 + x / 46) % 4) !== 0;
    ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.fillStyle = on ? GOLD : '#6a5a3a'; ctx.fill();
  }
}

function obstacle(ctx, o, ice) {
  ctx.save();
  if (o.kind === 'post') {
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(o.x, o.y + 8, o.r, o.r * 0.8, 0, 0, TAU); ctx.fill();
    if (o.bouncy || ice) {
      // Rubber bumper: cream and wine rings.
      for (let k = 0; k < 4; k++) { ctx.fillStyle = k % 2 ? '#7a1f3d' : '#efe2c8'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r * (1 - k * 0.22), 0, TAU); ctx.fill(); }
      ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, TAU); ctx.stroke();
    } else {
      // Tree stump: bark, rings.
      ctx.fillStyle = '#6b4a2a'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#c79a62'; ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.82, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(107,74,42,.6)'; ctx.lineWidth = 2.5;
      for (let k = 0.2; k < 0.8; k += 0.18) { ctx.beginPath(); ctx.arc(o.x, o.y, o.r * k, 0, TAU); ctx.stroke(); }
      ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, TAU); ctx.stroke();
    }
  } else {
    // Kitchen table with a gingham cloth.
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(o.x + 8, o.y + 12, o.w, o.h);
    ctx.save(); ctx.beginPath(); ctx.roundRect(o.x, o.y, o.w, o.h, 12); ctx.clip();
    const sz = 20;
    for (let y = o.y; y < o.y + o.h; y += sz) for (let x = o.x; x < o.x + o.w; x += sz) {
      const a = Math.floor((x - o.x) / sz) % 2, b = Math.floor((y - o.y) / sz) % 2;
      ctx.fillStyle = a && b ? '#7a1f3d' : a || b ? '#b5687f' : '#efe2c8';
      ctx.fillRect(x, y, sz, sz);
    }
    ctx.restore();
    ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.beginPath(); ctx.roundRect(o.x, o.y, o.w, o.h, 12); ctx.stroke();
    for (let i = 0; i < 3; i++) { ctx.fillStyle = CREAM; ctx.beginPath(); ctx.arc(o.x + 70 + i * 90, o.y + o.h / 2, 16, 0, TAU); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(29,16,32,.4)'; ctx.stroke(); }
  }
  ctx.restore();
}

/** The potato: lumpy, glowing through its cracks in three coarse steps, a fuse with a spark. */
function spud(ctx, x, y, heat, burning, t) {
  const band = heat < 0.45 ? 0 : heat < 0.75 ? 1 : 2;
  const wob = burning ? Math.sin(t * (10 + band * 8)) * (1 + band) : 0;
  ctx.save();
  ctx.translate(x + wob, y);
  if (band) { ctx.fillStyle = rgba('#ff9a52', 0.18 + band * 0.12); ctx.beginPath(); ctx.arc(0, 0, 40 + band * 6, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#a87a4a';
  ctx.beginPath(); ctx.ellipse(0, 0, 30, 22, -0.2, 0, TAU); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke();
  ctx.fillStyle = 'rgba(80,50,20,.5)';
  for (const [dx, dy] of [[-12, -6], [8, 4], [14, -8], [-4, 9]]) { ctx.beginPath(); ctx.arc(dx, dy, 2.6, 0, TAU); ctx.fill(); }
  if (band) {
    ctx.strokeStyle = band === 2 ? '#ffd27a' : '#ff9a52'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-16, -2); ctx.lineTo(-6, 4); ctx.lineTo(2, -4); ctx.lineTo(12, 3); ctx.stroke();
  }
  // Fuse and spark.
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(10, -18); ctx.quadraticCurveTo(18, -32, 26, -30); ctx.stroke();
  if (burning) for (let i = 0; i < 5; i++) { const a = t * 20 + i * 1.3; ctx.strokeStyle = i % 2 ? GOLD : CREAM; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(26, -30); ctx.lineTo(26 + Math.cos(a) * 9, -30 + Math.sin(a) * 9); ctx.stroke(); }
  ctx.restore();
}

function blast(ctx, b, age) {
  if (age > 1.5) return;
  ctx.save();
  const q = clamp(age / 0.5);
  ctx.globalAlpha = 1 - clamp(age / 1.2);
  ctx.fillStyle = '#efe2c8';
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; const r = q * 200 * (0.7 + ((i * 37) % 10) / 30); ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r * 0.7, 26 * (1 - q * 0.5), 0, TAU); ctx.fill(); }
  ctx.lineWidth = 10 * (1 - q) + 2; ctx.strokeStyle = CREAM; ctx.beginPath(); ctx.arc(b.x, b.y, q * 240, 0, TAU); ctx.stroke();
  ctx.fillStyle = 'rgba(40,30,30,.35)'; ctx.beginPath(); ctx.ellipse(b.x, b.y + 10, 70, 40, 0, 0, TAU); ctx.fill();
  ctx.restore();
  pow(ctx, b.x, b.y - 70, 'BOOM!', age, { size: 64, life: 1.1 });
}
