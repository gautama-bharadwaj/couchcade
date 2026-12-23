import { lerpById, circle, text } from './util.js';

// Pillow Fort Siege TV renderer: a living room at night, two cushion forts, a teddy in each,
// pajama kids, flying pillows and lots of feathers. Feathers, squish and shake are decoration
// driven by the snapshot's fx events; the server decides everything that matters.

import { tag, countdown, banner, board, say, seated, plain, rgba, clamp, star as starShape, INK, CREAM, GOLD, TAU, drawPawn, drawBadge } from './arcade.js';

const H = 64; // must match the server body height

let lastCur = null;
let lastRound = 0;
let particles = []; // { x, y, vx, vy, born, max, color, size, feather?, spin?, text? }
let shake = 0;
const squish = new Map(); // block id -> time it was hit

export default {
  // Sound effects only; no narrator in fast action games.
  onSnapshot(prev, s, audio) {
    const { sfx } = audio;
    if (s.phase === 'countdown' && (!prev || prev.phase !== 'countdown' || s.timer !== prev.timer) && s.timer > 0) sfx.beep();
    if (!prev) return;
    if (s.phase === 'build' && prev.phase === 'countdown') sfx.beep(true);
    if (s.phase === 'siege' && prev.phase === 'build') sfx.alarm();
    if ((s.phase === 'build' || s.phase === 'siege') && s.timer <= 5 && s.timer > 0 && s.timer !== prev.timer) sfx.tick();
    const fx = s.fx ?? {};
    for (const t of fx.throws ?? []) t.kind === 'cushion' ? sfx.whoosh() : sfx.swish();
    if (fx.hits?.length) sfx.thud(0.3);
    if (fx.knocks?.length) sfx.thud(0.8);
    if (fx.bonks?.length) {
      sfx.thud(0.5);
      sfx.hop();
    }
    if (fx.pickups) sfx.pickup();
    if (fx.places) sfx.thud(0.2);
    if (fx.puffs?.length) sfx.shuffle(1);
    if (fx.teddy) sfx.ding();
    if (s.phase === 'roundover' && prev.phase !== 'roundover') {
      if (s.matchWinner != null) sfx.fanfare();
      else if (s.roundWinner >= 0) sfx.jingle();
      else sfx.buzz();
    }
  },

  draw(ctx, { prev, cur, alpha, arena, now }) {
    if (cur.round !== lastRound) {
      particles = [];
      squish.clear();
      lastRound = cur.round;
    }
    if (cur !== lastCur) {
      consumeFx(cur, now);
      lastCur = cur;
    }
    stepParticles(now);
    shake *= 0.88;
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;

    drawRoom(ctx, cur, arena, now);
    ctx.save();
    ctx.translate(sx, sy);
    drawZones(ctx, cur);

    const blocks = lerpById(prev.blocks, cur.blocks, alpha);
    for (const b of blocks) drawCushion(ctx, b.x, b.y, cur.cell, cur.teams[b.t].color, b.hp, now - (squish.get(b.id) ?? -1e9));
    for (const t of cur.teddies) {
      const pt = prev.teddies?.[t.t];
      const x = pt ? pt.x + (t.x - pt.x) * alpha : t.x;
      const y = pt ? pt.y + (t.y - pt.y) * alpha : t.y;
      drawTeddy(ctx, x, y, t.ang, cur.teams[t.t].color, t.down);
    }
    for (const c of lerpById(prev.loose, cur.loose, alpha)) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.ang);
      drawCushion(ctx, -cur.cell / 2, -cur.cell / 2, cur.cell, '#d9c8ef', 2, 1e9);
      ctx.restore();
    }

    const prevPlayers = new Map((prev.players ?? []).map((p) => [p.id, p]));
    const kids = lerpById(prev.players, cur.players, alpha);
    for (const p of kids) if (p.place && (cur.phase === 'build' || cur.phase === 'siege')) drawGhost(ctx, p.place, cur.cell, cur.teams[p.t].color, now);
    for (const p of kids) drawKid(ctx, p, prevPlayers.get(p.id), cur, now);
    for (const p of kids) if (p.charge != null) drawArc(ctx, p, cur);

    for (const s of lerpById(prev.shots, cur.shots, alpha)) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.ang);
      if (s.k === 'p') drawPillow(ctx, cur.teams[s.t].color);
      else drawCushion(ctx, -cur.cell / 2, -cur.cell / 2, cur.cell, cur.teams[s.t].color, 2, 1e9);
      ctx.restore();
    }
    drawParticles(ctx, now);
    for (const p of kids) drawTag(ctx, p);
    ctx.restore();

    drawHud(ctx, cur, arena);
    drawBanner(ctx, cur, arena);
  },
};

// ---- fx -> particles ---------------------------------------------------------------
function feathers(x, y, n, now, color = '#ffffff', speed = 260) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 60 + Math.random() * speed;
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, born: now, max: 1200 + Math.random() * 900, color, size: 5 + Math.random() * 4, feather: true, spin: Math.random() * 6 });
  }
}

function consumeFx(s, now) {
  const fx = s.fx ?? {};
  for (const h of fx.hits ?? []) {
    feathers(h.x, h.y, 8, now);
    // Squish the cushion that took the hit.
    const b = s.blocks.find((q) => h.x >= q.x - 8 && h.x <= q.x + s.cell + 8 && h.y >= q.y - 8 && h.y <= q.y + s.cell + 8);
    if (b) squish.set(b.id, now);
  }
  for (const k of fx.knocks ?? []) {
    feathers(k.x, k.y, 16, now, '#ffffff', 380);
    shake = Math.max(shake, 7);
  }
  for (const b of fx.bonks ?? []) {
    feathers(b.x, b.y, b.big ? 20 : 10, now);
    particles.push({ x: b.x, y: b.y - 40, vx: 0, vy: -80, born: now, max: 800, color: '#ffe08a', text: b.big ? 'WHUMP!' : 'BONK', size: b.big ? 34 : 26 });
    shake = Math.max(shake, b.big ? 10 : 4);
  }
  for (const p of fx.puffs ?? []) feathers(p.x, p.y - 6, 5, now, '#ffffff', 140);
  if (fx.teddy) {
    const t = s.teddies[fx.teddy.team];
    feathers(t.x, t.y, 40, now, '#ffffff', 520);
    for (let i = 0; i < 14; i++) feathers(t.x, t.y, 1, now, s.teams[1 - fx.teddy.team].color, 420);
    shake = 18;
  }
  if (particles.length > 700) particles = particles.slice(-700);
}

function stepParticles(now) {
  particles = particles.filter((p) => now - p.born < p.max);
}

function drawParticles(ctx, now) {
  for (const p of particles) {
    const t = (now - p.born) / 1000;
    const k = 1 - (now - p.born) / p.max;
    ctx.globalAlpha = Math.max(0, Math.min(1, k * 1.5));
    if (p.text) {
      text(ctx, p.text, p.x, p.y + p.vy * t, { size: p.size, weight: 900, color: p.color });
    } else if (p.feather) {
      // Feathers drift: quick burst, then a slow swaying fall.
      const drag = Math.min(t, 0.35);
      const x = p.x + p.vx * drag + Math.sin(t * 4 + p.spin) * 14 * t;
      const y = p.y + p.vy * drag + Math.max(0, t - 0.35) * 70;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(t * 5 + p.spin) * 0.8);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}

// ---- Room ----------------------------------------------------------------------------
function drawRoom(ctx, s, arena, now) {
  const g = ctx.createLinearGradient(0, 0, 0, s.ground);
  g.addColorStop(0, '#1b1d3a');
  g.addColorStop(1, '#2c2547');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, arena.w, arena.h);
  // Wallpaper stripes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  for (let x = 0; x < arena.w; x += 80) ctx.fillRect(x, 0, 40, s.ground);
  // Window with the moon, over the middle
  const wx = 640;
  const wy = 120;
  ctx.fillStyle = '#0d1430';
  ctx.fillRect(wx, wy, 320, 220);
  circle(ctx, wx + 230, wy + 70, 34, '#f4ecc2');
  circle(ctx, wx + 244, wy + 62, 30, '#0d1430');
  for (let i = 0; i < 9; i++) {
    const tw = 0.5 + 0.5 * Math.sin(now / 500 + i * 1.7);
    circle(ctx, wx + 20 + ((i * 97) % 280), wy + 20 + ((i * 53) % 180), 1.6, `rgba(255,255,255,${0.3 + 0.5 * tw})`);
  }
  ctx.strokeStyle = '#3d3560';
  ctx.lineWidth = 10;
  ctx.strokeRect(wx, wy, 320, 220);
  ctx.beginPath();
  ctx.moveTo(wx + 160, wy);
  ctx.lineTo(wx + 160, wy + 220);
  ctx.moveTo(wx, wy + 110);
  ctx.lineTo(wx + 320, wy + 110);
  ctx.stroke();
  // Floor and rug
  ctx.fillStyle = '#4a3428';
  ctx.fillRect(0, s.ground, arena.w, arena.h - s.ground);
  ctx.fillStyle = '#5a3f31';
  for (let x = 0; x < arena.w; x += 120) ctx.fillRect(x, s.ground, 2, arena.h - s.ground);
  ctx.fillStyle = '#7a3b4c';
  ctx.fillRect(560, s.ground, 480, 16);
  ctx.fillStyle = '#93506a';
  for (let x = 570; x < 1030; x += 24) ctx.fillRect(x, s.ground + 4, 12, 8);
  // Laundry pile marker
  text(ctx, 'LAUNDRY PILE', (s.pile.x0 + s.pile.x1) / 2, s.ground + 50, { size: 18, weight: 800, color: 'rgba(255,255,255,0.25)' });
}

function drawZones(ctx, s) {
  s.zones.forEach((x0, i) => {
    const w = s.cols * s.cell;
    ctx.fillStyle = hexA(s.teams[i].color, 0.06);
    ctx.fillRect(x0, s.ground - 9 * s.cell, w, 9 * s.cell);
    ctx.fillStyle = hexA(s.teams[i].color, 0.5);
    ctx.fillRect(x0, s.ground, w, 5);
  });
}

// ---- Things --------------------------------------------------------------------------
const WINE = '#7a1f3d';
// Team fabric: Moon is a navy quilt with cream stars, Sun is cream ticking with wine stripes.
const isSun = (color) => color === '#efe2c8';
function drawCushion(ctx, x, y, size, color, hp, sinceHit) {
  // A quick squash when hit, and a dent once it's been hit once.
  const t = sinceHit / 220;
  const sq = t < 1 ? Math.sin(t * Math.PI) * 0.18 : 0;
  const w = size * (1 + sq);
  const h = size * (1 - sq);
  const cx = x + size / 2;
  const by = y + size;
  const left = cx - w / 2;
  const top = by - h;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(left + 1, top + 1, w - 2, h - 2, 9);
  ctx.fillStyle = hp < 2 ? shade(color, -0.22) : color;
  ctx.fill();
  ctx.clip();
  if (isSun(color)) {
    ctx.fillStyle = hp < 2 ? '#5a1830' : WINE;
    for (let k = left + 5; k < left + w; k += 9) ctx.fillRect(k, top, 3, h);
  } else if (color === '#27306a') {
    ctx.fillStyle = 'rgba(233,220,200,.8)';
    for (const [dx, dy] of [[0.28, 0.3], [0.7, 0.55], [0.35, 0.78]]) { ctx.beginPath(); ctx.arc(left + w * dx, top + h * dy, 2.2, 0, TAU); ctx.fill(); }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.roundRect(left + 5, top + 4, w - 16, h * 0.26, 6);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(left + 1, top + 1, w - 2, h - 2, 9);
  ctx.stroke();
  if (hp < 2) { ctx.strokeStyle = 'rgba(29,16,32,.5)'; ctx.beginPath(); ctx.moveTo(cx - 6, top + h * 0.3); ctx.lineTo(cx + 2, top + h * 0.55); ctx.lineTo(cx - 3, top + h * 0.75); ctx.stroke(); }
}

function drawPillow(ctx, color) {
  ctx.fillStyle = '#f6f3ff';
  ctx.beginPath();
  ctx.ellipse(0, 0, 18, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.stroke();
  circle(ctx, -15, -9, 3, '#f6f3ff');
  circle(ctx, 15, 9, 3, '#f6f3ff');
}

function drawTeddy(ctx, x, y, ang, scarf, down) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  const fur = '#b07a4a';
  circle(ctx, 0, 8, 17, fur); // body
  circle(ctx, -14, 18, 7, fur); // feet
  circle(ctx, 14, 18, 7, fur);
  circle(ctx, 0, 10, 9, '#d8aa7c'); // tummy
  circle(ctx, -12, -22, 7, fur); // ears
  circle(ctx, 12, -22, 7, fur);
  circle(ctx, 0, -12, 14, fur); // head
  circle(ctx, 0, -7, 6, '#d8aa7c');
  if (down) {
    // Dizzy x-eyes
    ctx.strokeStyle = '#1b1320';
    ctx.lineWidth = 2;
    for (const ex of [-5, 5]) {
      ctx.beginPath();
      ctx.moveTo(ex - 2.5, -17);
      ctx.lineTo(ex + 2.5, -12);
      ctx.moveTo(ex + 2.5, -17);
      ctx.lineTo(ex - 2.5, -12);
      ctx.stroke();
    }
  } else {
    circle(ctx, -5, -15, 2.2, '#1b1320');
    circle(ctx, 5, -15, 2.2, '#1b1320');
  }
  circle(ctx, 0, -8, 2.4, '#1b1320');
  ctx.fillStyle = scarf;
  ctx.fillRect(-12, -2, 24, 6);
  ctx.fillRect(4, 2, 6, 10);
  ctx.restore();
}

function drawGhost(ctx, place, size, color, now) {
  ctx.globalAlpha = 0.35 + 0.2 * Math.sin(now / 120);
  ctx.strokeStyle = color;
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(place.x + 2, place.y + 2, size - 4, size - 4, 10);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

/** Dotted arc of where a pillow would go if released now (same physics as the server). */
function drawArc(ctx, p, s) {
  const { g, min, max } = s.throwing;
  const v = min + (max - min) * p.charge;
  let x = p.hand.x;
  let y = p.hand.y;
  const vx = Math.cos(p.aim) * v;
  let vy = Math.sin(p.aim) * v;
  const dt = 0.035;
  ctx.fillStyle = s.teams[p.t].color;
  for (let i = 0; i < 28; i++) {
    x += vx * dt;
    vy += g * dt;
    y += vy * dt;
    if (y > s.ground) break;
    ctx.globalAlpha = 0.85 * (1 - i / 30);
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawKid(ctx, p, prev, s, now) {
  const { x, y } = p;
  const t = now / 1000;
  const team = s.teams[p.t];
  ctx.save();
  ctx.globalAlpha = p.connected ? 1 : 0.5;
  // Fabric base disc in the team's quilt, the pawn on top in its own colour.
  ctx.fillStyle = team.color;
  ctx.beginPath(); ctx.ellipse(x, y, 26, 8, 0, 0, TAU); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = isSun(team.color) ? WINE : '#e9dcc8'; ctx.stroke();
  const moving = prev && Math.abs(prev.x - p.x) > 1.5;
  const sp = seated(p);
  drawPawn(ctx, x, y - 2, 60, sp, {
    t: t + (sp.seat || 0) * 0.37, shadow: false,
    pose: p.carry ? 'cheer' : moving && p.grounded ? 'hop' : 'idle',
    face: p.stun ? 'oh' : p.charge != null ? 'focus' : undefined,
  });
  if (p.stun) for (let i = 0; i < 3; i++) { const a = t * 6 + (i * TAU) / 3; starShape(ctx, x + Math.cos(a) * 22, y - 66 + Math.sin(a) * 6, 7, GOLD); }
  if (p.charge != null) {
    ctx.save();
    const back = p.aim + Math.PI + 0.4 * p.facing;
    ctx.translate(x + Math.cos(back) * (26 + 8 * p.charge), y - 40 + Math.sin(back) * (26 + 8 * p.charge));
    ctx.scale(0.8, 0.8);
    drawPillow(ctx, team.color);
    ctx.restore();
    // Charge ring under the feet.
    ctx.lineWidth = 6; ctx.strokeStyle = CREAM;
    ctx.beginPath(); ctx.ellipse(x, y, 34, 12, 0, -Math.PI / 2, -Math.PI / 2 + TAU * p.charge); ctx.stroke();
  }
  ctx.restore();
  if (p.carry) drawCushion(ctx, x - s.cell / 2, y - H - s.cell + 2, s.cell, team.color, 2, 1e9);
}

function drawTag(ctx, p) {
  const y = p.y - H - (p.carry ? 48 : 8);
  tag(ctx, p.x, y, seated(p), { size: 17 });
}

// ---- HUD -----------------------------------------------------------------------------
function crest(ctx, x, y, r, sun) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(-r, -r); ctx.lineTo(r, -r); ctx.lineTo(r, r * 0.2); ctx.quadraticCurveTo(r, r, 0, r * 1.25); ctx.quadraticCurveTo(-r, r, -r, r * 0.2); ctx.closePath();
  ctx.fillStyle = sun ? '#efe2c8' : '#27306a'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = sun ? WINE : '#e9dcc8'; ctx.stroke();
  if (sun) {
    ctx.strokeStyle = WINE; ctx.lineWidth = 2.5;
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42); ctx.lineTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7); ctx.stroke(); }
    ctx.fillStyle = WINE; ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, TAU); ctx.fill();
  } else {
    starShape(ctx, 0, -r * 0.2, r * 0.32, '#e9dcc8');
    starShape(ctx, -r * 0.42, r * 0.35, r * 0.22, '#e9dcc8');
    starShape(ctx, r * 0.42, r * 0.35, r * 0.22, '#e9dcc8');
  }
  ctx.restore();
}

function drawHud(ctx, s, arena) {
  // Team panels top left and top right: crest, name, round pips, cushions, the team's badges.
  s.teams.forEach((tm, i) => {
    const sun = isSun(tm.color);
    const w = 400, h = 78, x = i === 0 ? 70 : arena.w - 70 - w, y = 40;
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.roundRect(x, y + 5, w, h, 16); ctx.fill();
    ctx.fillStyle = tm.color; ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = sun ? WINE : '#e9dcc8'; ctx.stroke();
    const ink = sun ? INK : CREAM;
    const cx = i === 0 ? x + 40 : x + w - 40;
    crest(ctx, cx, y + 36, 22, sun);
    const tx = i === 0 ? x + 74 : x + w - 74;
    const al = i === 0 ? 'left' : 'right';
    say(ctx, tm.name, tx, y + 26, { size: 26, font: 'display', color: ink, align: al });
    say(ctx, `${tm.size} cushions`, tx, y + 58, { size: 18, color: ink, align: al });
    for (let r = 0; r < s.winRounds; r++) {
      const px = i === 0 ? tx + 124 + r * 20 : tx - 124 - r * 20;
      ctx.beginPath(); ctx.arc(px, y + 58, 7, 0, TAU);
      if (r < tm.wins) { ctx.fillStyle = GOLD; ctx.fill(); }
      ctx.lineWidth = 2.5; ctx.strokeStyle = ink; ctx.stroke();
    }
    const mates = s.players.filter((p) => p.t === i).map(seated);
    mates.slice(0, 5).forEach((p, k) => drawBadge(ctx, i === 0 ? x + w - 30 - k * 30 : x + 30 + k * 30, y + 39, 34, p));
  });
  if (s.phase === 'build' || s.phase === 'siege' || s.phase === 'countdown') {
    const label = s.phase === 'build' ? 'BUILD' : s.phase === 'siege' ? 'SIEGE' : 'GET READY';
    const low = s.timer <= 10 && s.phase !== 'countdown';
    ctx.fillStyle = low ? '#e9dcc8' : 'rgba(14,10,22,.92)';
    ctx.beginPath(); ctx.roundRect(arena.w / 2 - 90, 36, 180, 86, 16); ctx.fill();
    if (low) { ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke(); }
    say(ctx, label, arena.w / 2, 58, { size: 18, color: low ? INK : rgba(CREAM, 0.8) });
    say(ctx, fmt(s.timer), arena.w / 2, 94, { size: 40, font: 'display', color: low ? INK : CREAM });
  }
}

let cd = { word: '', at: 0 };
let overAt = 0;
let siegeAt = 0;
function drawBanner(ctx, s, arena) {
  const now = performance.now();
  const word = s.phase === 'countdown' ? String(s.timer || 'BUILD!') : /^\d/.test(cd.word) ? 'BUILD!' : cd.word;
  if (word !== cd.word) cd = { word, at: now };
  if (s.phase === 'countdown') banner(ctx, `Round ${s.round}`, 'Build your fort and guard your teddy', { x: 800, y: 250, size: 44, age: 1 });
  if (s.phase === 'countdown' || (cd.word === 'BUILD!' && now - cd.at < 900)) countdown(ctx, cd.word, (now - cd.at) / 1000, { x: 800, y: 450, size: 160 });
  if (s.phase === 'siege' && s.timer > 72) {
    if (!siegeAt) siegeAt = now;
    banner(ctx, 'SIEGE!', 'Pillows up!', { x: 800, y: 260, size: 64, age: (now - siegeAt) / 1000 });
  } else siegeAt = 0;
  if (s.phase !== 'roundover') { overAt = 0; return; }
  if (!overAt) overAt = now;
  const win = s.roundWinner >= 0 ? s.teams[s.roundWinner] : null;
  const title = s.matchWinner != null ? `${s.teams[s.matchWinner].name} wins the match!` : win ? `${win.name} wins the round` : 'A draw';
  const sub = s.reason === 'teddy' ? 'Teddy down!' : 'Time! The bigger fort wins';
  const age = (now - overAt) / 1000;
  if (s.reason === 'teddy') banner(ctx, 'TEDDY DOWN!', '', { x: 800, y: 160, size: 60, age, dark: false });
  boardTeams(ctx, title, sub, s, age);
}

function boardTeams(ctx, title, sub, s, age) {
  const W = 760, H = 250, x = 800 - W / 2, y = 330;
  const k = age < 0.3 ? 0.6 + 0.4 * (age / 0.3) : 1;
  ctx.save();
  ctx.translate(800, y + H / 2); ctx.scale(k, k); ctx.translate(-800, -(y + H / 2));
  ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.roundRect(x, y + 10, W, H, 24); ctx.fill();
  ctx.fillStyle = '#2b2748'; ctx.beginPath(); ctx.roundRect(x, y, W, H, 24); ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = '#e9dcc8'; ctx.stroke();
  say(ctx, sub, 800, y + 40, { size: 22, color: GOLD });
  say(ctx, title, 800, y + 86, { size: 44, font: 'display', color: CREAM, maxW: W - 60 });
  s.teams.forEach((tm, i) => {
    const cx = 800 + (i ? 1 : -1) * 190;
    crest(ctx, cx - 70, y + 170, 26, isSun(tm.color));
    say(ctx, tm.name, cx - 30, y + 158, { size: 24, font: 'display', color: CREAM, align: 'left' });
    say(ctx, `${tm.wins} of ${s.winRounds} · ${tm.size} cushions`, cx - 30, y + 192, { size: 18, color: rgba(CREAM, 0.8), align: 'left' });
  });
  ctx.restore();
}

// ---- Helpers -------------------------------------------------------------------------
function fmt(sec) {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k);
  return `rgb(${f(n >> 16)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
}
