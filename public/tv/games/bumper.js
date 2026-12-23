// Bumper Arena TV: "Skyline Rink". A round slate rink with a fat ink-and-cream rubber rail and chase
// lights, floating over a night city. Pawns stand on rings in their seat colour with name flags. The
// roster runs down the left (round pips), the round and a floor gauge sit top right. When the floor
// shrinks the rail closes in and its outer band turns to hazard stripes; when two are left the lights
// drop to a spotlight with LAST TWO. Rules are in server/games/bumper.js.
import { lerpById } from './util.js';
import { piece, pow, countdown, roster, hud, banner, board, bulbs, say, seated, plain, rgba, clamp, ease, INK, CREAM, GOLD, TAU } from './arcade.js';

const FALL_MS = 700;
const START_R = 410;
const fallStarted = new Map(); // id -> when we first saw them fall
const trails = new Map(); // id -> recent positions while dashing
let lastRound = 0;
let nextBeatAt = 0;
let pows = []; // { x, y, at, word }
let cd = { word: '', at: 0 };
let lastTwoAt = 0;
let overAt = 0;
let city = null;
let lastCur = null;

export default {
  onSnapshot(prev, s, audio) {
    const { sfx, say: speak, pick } = audio;
    const t = performance.now();
    if (s.phase === 'countdown' && (!prev || prev.phase !== 'countdown' || s.timer !== prev.timer) && s.timer > 0) {
      sfx.beep();
      if (!prev || prev.phase !== 'countdown') speak(s.round === 1 ? 'Get ready!' : `Round ${s.round}!`, { rate: 1.1, interrupt: true });
    }
    if (s.phase === 'play' && prev?.phase === 'countdown') {
      sfx.beep(true);
      speak('Go!', { rate: 1.2, interrupt: true });
    }
    if (!prev) return;
    const bumps = s.fx?.bumps ?? [];
    if (bumps.length) sfx.thud(Math.max(...bumps.map((b) => b.power)));
    if (s.fx?.dashes) sfx.whoosh();
    const was = new Map(prev.players.map((p) => [p.id, p.alive]));
    const fell = s.players.filter((p) => !p.alive && was.get(p.id));
    for (const p of fell) {
      sfx.fall();
      if (s.phase === 'play' || s.phase === 'roundover') speak(pick([`${p.name} is out!`, `Bye bye, ${p.name}!`, `${p.name} takes a dive!`]), { rate: 1.1 });
    }
    if (s.phase === 'play' && s.platform.r < 330 && t >= nextBeatAt) {
      const danger = 1 - s.platform.r / 330;
      sfx.heartbeat(danger);
      nextBeatAt = t + 1000 - 650 * danger;
    }
    if (s.phase === 'roundover' && prev.phase !== 'roundover') {
      if (s.matchWinner) {
        sfx.fanfare();
        speak(`${s.matchWinner} wins the match!`, { delay: 0.8 });
      } else if (s.roundWinner) {
        sfx.jingle();
        speak(`${s.roundWinner} wins the round!`, { delay: 0.8 });
      } else if (!s.solo) {
        sfx.buzz();
        speak('Nobody survives. A draw!', { delay: 0.8 });
      }
    }
  },

  draw(ctx, { prev, cur, alpha, arena, now }) {
    const t = now / 1000;
    if (cur.round !== lastRound) {
      fallStarted.clear();
      trails.clear();
      pows = [];
      lastTwoAt = 0;
      lastRound = cur.round;
    }
    // Events seen this frame.
    const fresh = cur !== lastCur;
    lastCur = cur;
    if (fresh) for (const b of cur.fx?.bumps ?? []) if (b.power > 0.35 && !pows.some((q) => now - q.at < 400)) pows.push({ x: b.x, y: b.y, at: now, word: b.power > 0.7 ? 'BONK!' : 'BUMP!' });
    pows = pows.filter((q) => now - q.at < 800);
    const word = cur.phase === 'countdown' ? String(cur.timer || 'GO!') : /^\d/.test(cd.word) ? 'GO!' : cd.word;
    if (word !== cd.word) cd = { word, at: now };
    const alive = cur.players.filter((p) => p.alive);
    if (cur.phase === 'play' && alive.length === 2 && cur.players.length >= 3 && !lastTwoAt) lastTwoAt = now;
    if (cur.phase === 'roundover' && prev.phase !== 'roundover') overAt = now;

    skyline(ctx, arena, t);
    const pr = prev.platform.r + (cur.platform.r - prev.platform.r) * alpha;
    const { x: cx, y: cy } = cur.platform;
    const shrinking = cur.phase === 'play' && cur.platform.r < START_R;
    rink(ctx, cx, cy, pr, t, shrinking);

    // Pawns, back to front.
    const list = lerpById(prev.players, cur.players, alpha).map(seated).sort((a, b) => a.y - b.y);
    for (const p of list) {
      let scale = 1;
      let fade = p.connected ? 1 : 0.55;
      let rot = 0;
      if (!p.alive) {
        if (!fallStarted.has(p.id)) fallStarted.set(p.id, now);
        const q = Math.min(1, (now - fallStarted.get(p.id)) / FALL_MS);
        if (q >= 1) continue;
        scale = 1 - q * 0.8;
        fade *= 1 - q;
        rot = q * 5;
      }
      const tr = trails.get(p.id) ?? [];
      if (p.dashing && p.alive) { tr.push([p.x, p.y + 8]); if (tr.length > 7) tr.shift(); } else tr.length = Math.max(0, tr.length - 1);
      trails.set(p.id, tr);
      const near = p.alive && Math.hypot(p.x - cx, p.y - cy) > pr - 46;
      piece(ctx, p.x, p.y + 8, p, {
        size: 62, t, alpha: fade, scale, rot,
        pose: cur.phase === 'roundover' && p.alive ? 'cheer' : 'idle',
        face: near ? 'oh' : p.dashing ? 'focus' : undefined,
        glow: p.dashing ? p.color : near && Math.sin(t * 20) > 0 ? CREAM : null,
        trail: tr.length > 1 ? tr : null,
        flag: p.alive,
        shield: cur.phase === 'countdown',
      });
    }
    // BONK stamps sit off to the side of the hit, away from the rink's middle.
    for (const q of pows) {
      const a = Math.atan2(q.y - cy, q.x - cx);
      pow(ctx, q.x + Math.cos(a + 1.2) * 120, q.y + Math.sin(a + 1.2) * 90 - 40, q.word, (now - q.at) / 1000, { size: q.word === 'BONK!' ? 44 : 34 });
    }

    // Last two: the lights drop to a spotlight.
    if (lastTwoAt && cur.phase !== 'countdown') {
      const k = clamp((now - lastTwoAt) / 500);
      ctx.save();
      const g = ctx.createRadialGradient(cx, cy, pr * 0.9, cx, cy, pr + 420);
      g.addColorStop(0, 'rgba(5,8,20,0)');
      g.addColorStop(1, `rgba(5,8,20,${0.75 * k})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, arena.w, arena.h);
      ctx.restore();
      if (cur.phase === 'play' && alive.length === 2) banner(ctx, 'LAST TWO', `${seated(alive[0]).name} vs ${seated(alive[1]).name}`, { x: 330, y: 96, age: (now - lastTwoAt) / 1000, size: 46 });
    }

    hudSide(ctx, cur, pr);
    if (!cur.solo) roster(ctx, rosterList(cur), {
      layout: 'left', x: 60, y: 150, w: 250, h: 58, gap: 10,
      each: (p) => ({ pips: p.score, of: cur.winScore, out: p.inRound && !p.alive, place: p.inRound && !p.alive ? 'out' : null }),
    });

    if (cur.phase === 'countdown' || (cd.word === 'GO!' && now - cd.at < 900)) countdown(ctx, cd.word, (now - cd.at) / 1000, { x: cx, y: cy });
    if (cur.phase === 'roundover') roundOver(ctx, cur, (now - overAt) / 1000);
  },
};

function rosterList(s) {
  const byId = new Map(s.players.map((p) => [p.id, p]));
  return s.scores.map((r) => { const p = byId.get(r.id); return seated({ ...r, inRound: !!p, alive: p?.alive ?? false, seat: r.seat ?? p?.seat }); });
}

function hudSide(ctx, s, pr) {
  const alive = s.players.filter((p) => p.alive).length;
  if (s.solo) {
    hud(ctx, 1530, 110, 'Practice', `Round ${s.round} of ${s.winScore} · stay on the rink`, { align: 'right' });
    return;
  }
  hud(ctx, 1530, 110, `Round ${s.round}`, `First to ${s.winScore} rounds wins`, { align: 'right' });
  say(ctx, String(alive), 1400, 178, { size: 40, font: 'display', color: CREAM, align: 'right', stroke: INK, lw: 6 });
  say(ctx, 'on the rink', 1410, 180, { size: 22, color: rgba(CREAM, 0.85), align: 'left' });
  // Floor gauge.
  const q = clamp(pr / START_R);
  const x = 1330, y = 214, w = 200;
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 16, 8); ctx.fill();
  ctx.fillStyle = q < 0.6 ? CREAM : '#8fa3c4';
  ctx.beginPath(); ctx.roundRect(x, y, w * q, 16, 8); ctx.fill();
  say(ctx, `${Math.round(q * q * 100)}% of the floor left`, 1530, 252, { size: 18, color: rgba(CREAM, 0.75), align: 'right' });
}

function roundOver(ctx, s, age) {
  if (s.solo) {
    banner(ctx, 'Splash!', `Round ${s.round} of ${s.winScore}`, { y: 450, age });
    return;
  }
  const byId = new Map(s.players.map((p) => [p.id, p]));
  const rows = s.scores.map((r) => {
    const p = seated({ ...r, seat: r.seat ?? byId.get(r.id)?.seat });
    const won = s.roundWinner && r.name === s.roundWinner;
    return { p, n: r.score, plus: won ? '+1' : null, sub: won ? 'last one on the rink' : null };
  });
  const title = s.matchWinner ? `${plain(s.matchWinner)} wins the match!` : s.roundWinner ? `${plain(s.roundWinner)} takes round ${s.round}` : 'Nobody survives: a draw';
  board(ctx, { kicker: `First to ${s.winScore}`, title, sub: s.matchWinner ? 'results next' : `Round ${s.round + 1} next`, rows, of: s.winScore, age, skin: { fill: '#1c2740', edge: '#46597e' } });
}

// ---- world -----------------------------------------------------------------------------------

function skyline(ctx, arena, t) {
  if (!city) {
    city = document.createElement('canvas');
    city.width = 1600;
    city.height = 900;
    const g = city.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, 900);
    sky.addColorStop(0, '#0b1530');
    sky.addColorStop(0.6, '#13224a');
    sky.addColorStop(1, '#1a2b55');
    g.fillStyle = sky;
    g.fillRect(0, 0, 1600, 900);
    let seed = 7;
    const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    // Far streets: grids of warm and cool lights seen from above.
    for (let i = 0; i < 26; i++) {
      const y = 40 + i * 34;
      g.strokeStyle = 'rgba(120,150,210,.07)';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, y + R() * 10); g.lineTo(1600, y + R() * 10); g.stroke();
    }
    for (let i = 0; i < 520; i++) {
      const x = R() * 1600, y = R() * 900;
      g.fillStyle = R() < 0.7 ? `rgba(255,226,170,${0.15 + R() * 0.35})` : `rgba(160,200,255,${0.15 + R() * 0.3})`;
      g.fillRect(x, y, 2 + R() * 3, 2 + R() * 2);
    }
    for (let i = 0; i < 40; i++) {
      const x = R() * 1600, y = R() * 900, w = 40 + R() * 90, h = 30 + R() * 70;
      g.fillStyle = 'rgba(8,14,32,.22)';
      g.fillRect(x, y, w, h);
    }
  }
  const dy = (t * 6) % 900;
  ctx.drawImage(city, 0, dy - 900);
  ctx.drawImage(city, 0, dy);
}

function rink(ctx, cx, cy, r, t, shrinking) {
  // Where the rink started.
  ctx.save();
  ctx.setLineDash([10, 14]);
  ctx.strokeStyle = 'rgba(150,175,220,.18)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, START_R + 22, 0, TAU); ctx.stroke();
  ctx.restore();
  if (r <= 0) return;
  // Drop shadow.
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 26, r + 24, r + 18, 0, 0, TAU); ctx.fill();
  // Deck: two calm slate tones with painted lane rings.
  ctx.fillStyle = '#4a5468';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3f4859';
  for (let k = 0.8; k > 0.1; k -= 0.2) { ctx.beginPath(); ctx.arc(cx, cy, r * k, 0, TAU); ctx.arc(cx, cy, r * (k - 0.1), 0, TAU, true); ctx.fill(); }
  ctx.strokeStyle = 'rgba(233,220,200,.18)';
  ctx.lineWidth = 3;
  for (let k = 0.3; k < 1; k += 0.2) { ctx.beginPath(); ctx.arc(cx, cy, r * k, 0, TAU); ctx.stroke(); }
  // Hub.
  ctx.lineWidth = 12; ctx.strokeStyle = INK;
  ctx.beginPath(); ctx.arc(cx, cy, Math.min(40, r * 0.2), 0, TAU); ctx.stroke();
  ctx.lineWidth = 7; ctx.strokeStyle = CREAM; ctx.stroke();
  // Hazard band while shrinking.
  if (shrinking) {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.arc(cx, cy, Math.max(0, r - 20), 0, TAU, true); ctx.clip();
    ctx.globalAlpha = 0.55 + 0.3 * Math.sin(t * 6);
    const n = Math.max(12, Math.round(r / 8));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + t * 0.4;
      ctx.fillStyle = i % 2 ? INK : '#e9dcc8';
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, a, a + TAU / n); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // Rubber rail: ink with a cream core, chase bulbs on top.
  ctx.lineWidth = 26; ctx.strokeStyle = INK;
  ctx.beginPath(); ctx.arc(cx, cy, r + 10, 0, TAU); ctx.stroke();
  ctx.lineWidth = 10; ctx.strokeStyle = '#e9dcc8'; ctx.stroke();
  bulbs(ctx, cx, cy, r + 10, Math.max(16, Math.round(r / 11)), t, { size: 4.5, on: GOLD, off: '#3a3326' });
}
