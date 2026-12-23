// Sumo Spin TV: "Lantern Pond". A woven straw turntable on a night pond ringed with paper lanterns. The
// painted wedges show the spin; the low side of the tilt darkens and a spirit level shows which way is
// down; after 45 s the rope edge frays and the ring shrinks. Pawns stand on rings in their seat colour:
// a cream arc fills round the base while charging (gold ring when full), stars circle a stumbling pawn.
// Rosters stand in docks on both sides. Rules are in server/games/sumo.js.
import { lerpById } from './util.js';
import { piece, pow, countdown, roster, hud, banner, board, say, seated, plain, rgba, clamp, INK, CREAM, GOLD, TAU } from './arcade.js';

const FALL_MS = 800;
const fallStarted = new Map();
const trails = new Map();
let lastRound = 0;
let nextBeatAt = 0;
let lastPerfectSay = 0;
let pows = [];
let splashes = [];
let cd = { word: '', at: 0 };
let flipAt = -1e9;
let overAt = 0;
let pond = null;
let lastCur = null;

export default {
  onSnapshot(prev, s, audio) {
    const { sfx, say, pick } = audio;
    const t = performance.now();

    if (s.phase === 'countdown' && (!prev || prev.phase !== 'countdown' || s.timer !== prev.timer) && s.timer > 0) {
      sfx.beep();
      if (!prev || prev.phase !== 'countdown') say(s.round === 1 ? 'Into the ring!' : `Round ${s.round}!`, { rate: 1.1, interrupt: true });
    }
    if (s.phase === 'play' && prev?.phase === 'countdown') {
      sfx.beep(true);
      say('Spin!', { rate: 1.2, interrupt: true });
    }
    if (!prev) return;
    const fx = s.fx ?? {};

    const bumps = fx.bumps ?? [];
    if (bumps.length) sfx.thud(Math.max(...bumps.map((b) => b.power)));
    if (fx.lunges?.length) sfx.whoosh();
    if (fx.dodges) sfx.swish();
    if (fx.perfects?.length) {
      sfx.ding();
      if (t - lastPerfectSay > 4000) {
        lastPerfectSay = t;
        const p = s.players.find((q) => q.id === fx.perfects[0].id);
        if (p) say(pick([`Perfect dodge, ${p.name}!`, `${p.name} slips away!`, 'Ole!']), { rate: 1.15 });
      }
    }
    if (fx.flip && s.phase === 'play') sfx.doorCreak();
    if (s.platform.crumbling && !prev.platform.crumbling) {
      sfx.alarm();
      say('The edge is crumbling!', { rate: 1.1 });
    }
    for (const f of fx.falls ?? []) {
      sfx.fall();
      const p = s.players.find((q) => q.id === f.id);
      if (p && !s.solo) say(pick([`${p.name} is out!`, `${p.name} flies off!`, `So long, ${p.name}!`]), { rate: 1.1 });
    }

    // Heartbeat while the edge crumbles: faster as the ring gets small.
    if (s.phase === 'play' && s.platform.crumbling && t >= nextBeatAt) {
      const danger = 1 - s.platform.r / s.platform.full;
      sfx.heartbeat(danger);
      nextBeatAt = t + 1000 - 650 * danger;
    }

    if (s.phase === 'roundover' && prev.phase !== 'roundover') {
      if (s.matchWinner) {
        sfx.fanfare();
        say(`${s.matchWinner} wins the match!`, { delay: 0.8 });
      } else if (s.roundWinner) {
        sfx.jingle();
        say(`${s.roundWinner} wins the round!`, { delay: 0.8 });
      } else if (!s.solo) {
        sfx.buzz();
        say('Everyone fell. A draw!', { delay: 0.8 });
      }
    }
  },

  draw(ctx, { prev, cur, alpha, arena, now }) {
    const t = now / 1000;
    if (cur.round !== lastRound) {
      fallStarted.clear();
      trails.clear();
      pows = [];
      splashes = [];
      lastRound = cur.round;
    }
    const fx = cur !== lastCur ? cur.fx ?? {} : {};
    lastCur = cur;
    for (const b of fx.bumps ?? []) if (b.power > 0.45 && !pows.some((q) => !q.gold && now - q.at < 450)) pows.push({ x: b.x, y: b.y, at: now, word: 'WHAM!' });
    for (const q of fx.perfects ?? []) pows.push({ x: q.x, y: q.y, at: now, word: 'PERFECT!', gold: true });
    for (const f of fx.falls ?? []) splashes.push({ x: f.x, y: f.y, at: now });
    if (fx.flip && cur.phase === 'play') flipAt = now;
    pows = pows.filter((q) => now - q.at < 900);
    splashes = splashes.filter((q) => now - q.at < 1400);
    const word = cur.phase === 'countdown' ? String(cur.timer || 'GO!') : /^\d/.test(cd.word) ? 'GO!' : cd.word;
    if (word !== cd.word) cd = { word, at: now };
    if (cur.phase === 'roundover' && prev.phase !== 'roundover') overAt = now;

    const pl = cur.platform;
    const pr = prev.platform.r + (pl.r - prev.platform.r) * alpha;
    let da = pl.angle - prev.platform.angle;
    const ang = prev.platform.angle + da * alpha;
    pondBg(ctx, arena, t);
    for (const sp of splashes) splash(ctx, sp.x, sp.y, (now - sp.at) / 1000);
    turntable(ctx, pl.x, pl.y, pr, ang, pl, t);

    const list = lerpById(prev.players, cur.players, alpha).map(seated).sort((a, b) => a.y - b.y);
    for (const p of list) {
      let scale = 1;
      let fade = p.connected ? 1 : 0.55;
      let rot = 0;
      if (!p.alive) {
        if (!fallStarted.has(p.id)) fallStarted.set(p.id, now);
        const q = Math.min(1, (now - fallStarted.get(p.id)) / FALL_MS);
        if (q >= 1) continue;
        scale = 1 - q * 0.7;
        fade *= 1 - q;
        rot = q * 4;
      }
      const tr = trails.get(p.id) ?? [];
      if (p.lunging && p.alive) { tr.push([p.x, p.y + 8]); if (tr.length > 7) tr.shift(); } else tr.length = Math.max(0, tr.length - 1);
      trails.set(p.id, tr);
      const near = p.alive && Math.hypot(p.x - pl.x, p.y - pl.y) > pr - 50;
      piece(ctx, p.x, p.y + 8, p, {
        size: 62, t, alpha: fade * (p.dodging ? 0.6 : 1), scale, rot,
        lift: p.dodging ? 16 : 0,
        pose: cur.phase === 'roundover' && p.alive ? 'cheer' : 'idle',
        face: p.stumbling ? 'oh' : near ? 'oh' : p.charge ? 'focus' : undefined,
        charge: p.counter ? 1 : p.charge,
        glow: p.counter ? GOLD : p.lunging ? p.color : null,
        dizzy: p.stumbling,
        trail: tr.length > 1 ? tr : null,
        flag: p.alive,
        shield: cur.phase === 'countdown',
      });
    }
    for (const q of pows) {
      const age = (now - q.at) / 1000;
      if (q.gold) {
        ctx.save(); ctx.globalAlpha = clamp(1 - age / 0.8); ctx.lineWidth = 8; ctx.strokeStyle = GOLD;
        ctx.beginPath(); ctx.arc(q.x, q.y, 30 + age * 160, 0, TAU); ctx.stroke(); ctx.restore();
        pow(ctx, q.x, q.y - 110, 'PERFECT!', age, { size: 40, life: 0.9, color: GOLD });
      } else pow(ctx, q.x, q.y - 100, q.word, age, { size: 36 });
    }
    if (now - flipAt < 1400) banner(ctx, 'SPIN FLIP!', '', { x: pl.x, y: 812, age: (now - flipAt) / 1000, size: 40 });
    if (pl.crumbling && cur.phase === 'play') banner(ctx, 'The edge is crumbling', '', { x: pl.x, y: 40 + 10, size: 26, age: 1 });

    // HUD: round top left, how many on the ring top right, docks down both sides.
    if (cur.solo) hud(ctx, 70, 96, 'Practice', `Round ${cur.round} of ${cur.winScore}`);
    else hud(ctx, 70, 96, `Round ${cur.round}`, `First to ${cur.winScore} rounds wins`);
    const alive = cur.players.filter((p) => p.alive).length;
    say(ctx, String(alive), 1395, 92, { size: 40, font: 'display', color: CREAM, align: 'right', stroke: INK, lw: 6, base: 'alphabetic' });
    say(ctx, 'on the ring', 1405, 90, { size: 22, color: rgba(CREAM, 0.85), align: 'left', base: 'alphabetic' });
    level(ctx, 1460, 150, pl);
    if (!cur.solo) {
      const rows = rosterList(cur);
      const half = Math.ceil(rows.length / 2);
      const each = (p) => ({ pips: p.score, of: cur.winScore, out: p.inRound && !p.alive, place: p.inRound && !p.alive ? 'out' : null, fill: 'rgba(8,30,36,.88)' });
      roster(ctx, rows.slice(0, half), { layout: 'left', x: 50, y: 300, w: 240, h: 58, gap: 12, each });
      roster(ctx, rows.slice(half), { layout: 'right', x: 1310, y: 300, w: 240, h: 58, gap: 12, each });
    }
    if (cur.phase === 'countdown' || (cd.word === 'GO!' && now - cd.at < 900)) countdown(ctx, cd.word, (now - cd.at) / 1000, { x: pl.x, y: pl.y });
    if (cur.phase === 'roundover') roundOver(ctx, cur, (now - overAt) / 1000);
  },
};

function rosterList(s) {
  const byId = new Map(s.players.map((p) => [p.id, p]));
  return s.scores.map((r) => { const p = byId.get(r.id); return seated({ ...r, inRound: !!p, alive: p?.alive ?? false, seat: r.seat ?? p?.seat }); });
}

function roundOver(ctx, s, age) {
  if (s.solo) return banner(ctx, 'Splash!', `Round ${s.round} of ${s.winScore}`, { y: 450, age });
  const rows = s.scores.map((r) => {
    const won = s.roundWinner && r.name === s.roundWinner;
    return { p: seated(r), n: r.score, plus: won ? '+1' : null, sub: won ? 'last one on the ring' : null };
  });
  const title = s.matchWinner ? `${plain(s.matchWinner)} wins the match!` : s.roundWinner ? `${plain(s.roundWinner)} takes round ${s.round}` : 'Everyone fell: a draw';
  board(ctx, { kicker: `First to ${s.winScore}`, title, sub: s.matchWinner ? 'results next' : `Round ${s.round + 1} next`, rows, of: s.winScore, age, skin: { fill: '#efe0bd', edge: '#6b4a26', ink: INK } });
}

// ---- world -----------------------------------------------------------------------------------

function pondBg(ctx, arena, t) {
  if (!pond) {
    pond = document.createElement('canvas');
    pond.width = 1600;
    pond.height = 900;
    const g = pond.getContext('2d');
    const bg = g.createRadialGradient(800, 450, 200, 800, 450, 950);
    bg.addColorStop(0, '#16454a');
    bg.addColorStop(1, '#0a2226');
    g.fillStyle = bg;
    g.fillRect(0, 0, 1600, 900);
    let seed = 11;
    const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 14; i++) {
      const x = R() * 1600, y = R() * 900;
      if (Math.hypot(x - 800, y - 450) < 470) continue;
      g.fillStyle = '#1f5a3e';
      g.beginPath(); g.arc(x, y, 14 + R() * 16, 0.4, TAU - 0.1); g.lineTo(x, y); g.fill();
    }
    g.strokeStyle = 'rgba(160,220,210,.06)';
    g.lineWidth = 2;
    for (let r = 470; r < 1000; r += 46) { g.beginPath(); g.arc(800, 450, r, 0, TAU); g.stroke(); }
  }
  ctx.drawImage(pond, 0, 0);
  // Paper lanterns along the top and bottom.
  for (const y of [34, 866]) for (let i = 0; i < 8; i++) {
    const x = 440 + i * 103;
    const sw = Math.sin(t * 1.4 + i) * 3;
    ctx.fillStyle = 'rgba(255,214,150,.18)';
    ctx.beginPath(); ctx.arc(x + sw, y, 26, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f3e2bf';
    ctx.beginPath(); ctx.roundRect(x - 10 + sw, y - 14, 20, 28, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(29,16,32,.5)'; ctx.lineWidth = 2; ctx.stroke();
  }
}

function splash(ctx, x, y, age) {
  ctx.save();
  for (let k = 0; k < 3; k++) {
    const q = clamp(age - k * 0.18);
    if (q <= 0 || q >= 1) continue;
    ctx.globalAlpha = 1 - q;
    ctx.strokeStyle = '#cfeee8';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(x, y, 20 + q * 90, 8 + q * 34, 0, 0, TAU); ctx.stroke();
  }
  ctx.restore();
}

function turntable(ctx, cx, cy, r, ang, pl, t) {
  if (r <= 0) return;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.4)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 22, r + 22, r + 16, 0, 0, TAU); ctx.fill();
  // Straw weave.
  ctx.fillStyle = '#d9c08a';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(120,84,40,.10)' : 'rgba(255,240,200,.08)';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, (i / 12) * TAU, ((i + 1) / 12) * TAU); ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(110,78,36,.28)';
  ctx.lineWidth = 2;
  for (let k = 26; k < r; k += 26) { ctx.beginPath(); ctx.arc(0, 0, k, 0, TAU); ctx.stroke(); }
  // Painted spiral in the middle and wedge chevrons that show the spin.
  ctx.strokeStyle = 'rgba(70,46,22,.7)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let a = 0; a < TAU * 2.2; a += 0.15) { const q = 8 + a * 9; a ? ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q) : ctx.moveTo(q, 0); }
  ctx.stroke();
  const dir = Math.sign(pl.spin || 1);
  ctx.fillStyle = 'rgba(70,46,22,.45)';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    ctx.save(); ctx.rotate(a); ctx.translate(r * 0.8, 0); ctx.scale(1, dir);
    ctx.beginPath(); ctx.moveTo(-10, -14); ctx.lineTo(4, 0); ctx.lineTo(-10, 14); ctx.lineTo(-4, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // The low side of the tilt darkens.
  if (pl.tilt > 0) {
    const lx = cx + Math.cos(pl.tiltDir) * r, ly = cy + Math.sin(pl.tiltDir) * r;
    const hx = cx - Math.cos(pl.tiltDir) * r, hy = cy - Math.sin(pl.tiltDir) * r;
    const g = ctx.createLinearGradient(hx, hy, lx, ly);
    g.addColorStop(0, 'rgba(20,10,5,0)');
    g.addColorStop(1, `rgba(20,10,5,${0.38 * pl.tilt})`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
  }
  // Rope edge: frays (dashes) once the edge crumbles.
  ctx.lineWidth = 16; ctx.strokeStyle = '#5a3c1e';
  if (pl.crumbling) ctx.setLineDash([22, 10]);
  ctx.beginPath(); ctx.arc(cx, cy, r + 6, 0, TAU); ctx.stroke();
  ctx.setLineDash([6, 8]); ctx.lineDashOffset = -ang * r;
  ctx.lineWidth = 5; ctx.strokeStyle = '#a07a46'; ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/** Spirit level: the bubble rides to the high side. */
function level(ctx, x, y, pl) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(8,30,36,.88)';
  ctx.beginPath(); ctx.arc(0, 0, 44, 0, TAU); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = rgba(CREAM, 0.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.stroke();
  const d = -pl.tilt * 26;
  ctx.fillStyle = CREAM;
  ctx.beginPath(); ctx.arc(Math.cos(pl.tiltDir) * d, Math.sin(pl.tiltDir) * d, 10, 0, TAU); ctx.fill();
  ctx.restore();
  say(ctx, pl.tilt > 0.05 ? 'tilting' : 'level', x, y + 62, { size: 16, color: rgba(CREAM, 0.75) });
}
