// Wreckers TV: a lighthouse on a rock in a night sea, jagged rocks to the west, a harbour with a pier
// to the east, and the cliff path along the bottom where every player stands as a pawn. The five
// nights are tiles across the top, the storm meter is a card top right. Votes are pennants over the
// heads (cream round = Aye, ink square = Nay); the crew's cards turn over one by one, then the
// night's ship sails in: safe to the pier, or onto the rocks. Rules are in server/games/wreckers.js; the drawing is in
// public/art/wreckers.js.

import { CREAM, INK, SERIF, clamp01, darken, ease, easeBack, lighten, outlined, particles, ribbon, rng, roundRect } from '../../art/cards.js';
import { LAMP, RED, ROLE_COLOR, ROLE_LABEL, drawLantern, drawLighthouse, drawPlayCard, drawRock, drawSailor, drawSea, drawShip } from '../../art/wreckers.js';
import drawRules from './rules/wreckers.js';
import { SEMANTIC } from '../../kit/palette.js';
import { label as klabel, slab } from '../../kit/fx.js';
import { hudCard, statusCard, lineup, lineupPos, lineupSize, stamp, chipTag, plain } from './hidden.js';

const SEA_Y = 440; // the horizon
const FEET = 836; // where the pawns stand on the cliff path
const TOWER = { x: 800, base: 640, size: 380 };
const TRAY_Y = 560;
const CARD_W = 76;
const CARD_H = 106;
const PIER_X = 1220;
const ROCKS_X = 250;
const SHIP_Y = 620;
const GOLD = '#f2c14e';

const fx = particles();
let lastNow = 0;
let phaseAt = 0; // performance.now() when the current phase began
let lastSeq = -1;
let reveal = null; // { cards, safe, douses, at } for the animation
let inTray = 0; // face-down cards shown in the tray during the voyage
let lastTick = null;

const seatX = (i, n) => lineupPos(n, i, { y: FEET }).x;
const nightX = (i) => 532 + i * 134;
const nameOf = (s, id) => s.players.find((p) => p.id === id)?.name ?? 'Someone';
const list = (names) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** When the reveal's cards turn over, and when the ship arrives. */
function revealTimes(n) {
  const flip = (k) => 0.5 + k * 0.45;
  const shipFrom = flip(n - 1) + 0.6;
  return { flip, shipFrom, shipTo: shipFrom + 2.6 };
}

export default {
  drawRules,

  onSnapshot(prev, s, audio) {
    const { sfx, say, pick } = audio;
    const now = performance.now();
    const name = (id) => nameOf(s, id);
    const crewNames = () => list(s.crew.map(name));

    if (s.phase === 'voyage' && s.played > inTray) {
      sfx.swish();
      inTray = s.played;
    }
    if (prev && s.phase === 'vote' && s.voted.length > prev.voted.length) sfx.click();
    if (prev && s.left !== prev.left && s.left <= 5 && s.left > 0 && ['propose', 'vote', 'voyage', 'hunt'].includes(s.phase) && lastTick !== `${s.seq}:${s.left}`) {
      lastTick = `${s.seq}:${s.left}`;
      sfx.tick();
    }
    if (s.seq === lastSeq) return;
    lastSeq = s.seq;
    phaseAt = now;
    if (!prev) fx.clear();
    audio.ambience?.(s.phase === 'end' ? null : 'night');

    switch (s.phase) {
      case 'roles':
        sfx.whoosh();
        say(pick(['Welcome to the lighthouse. Check your phone for your secret role, and keep it to yourself.', 'Wreckers! Look at your phone to see whose side you are on. Shh.']), { delay: 0.5 });
        break;
      case 'propose': {
        const x = s.nights[s.night];
        if (prev?.phase === 'reveal' || prev?.phase === 'roles' || !prev) sfx.chime();
        const opening = prev?.phase === 'tally' ? `${name(s.captain)} is the next Captain.` : `Night ${s.night + 1}. ${name(s.captain)} is Captain.`;
        say(`${opening} Pick a crew of ${x.size}.${x.needs > 1 ? ' Tonight it takes two douses to wreck the ship.' : ''}${s.turnedDown === s.storm - 1 ? ' Careful: turn this one down and the storm wins it for the Wreckers.' : ''}`, { delay: 0.6 });
        break;
      }
      case 'vote':
        sfx.jingle();
        say(`${name(s.captain)} picked ${crewNames()}. Vote on your phone: Aye or Nay?`, { delay: 0.3, interrupt: true });
        break;
      case 'tally': {
        const v = s.lastVote;
        if (v.approved) {
          sfx.chime();
          say(`${v.ayes} to ${v.nays}. Aye! The crew climbs the tower.`, { delay: 0.6, interrupt: true });
        } else {
          sfx.buzz();
          say(s.turnedDown >= s.storm ? 'Turned down, five times in a row! The storm is here.' : `${v.ayes} to ${v.nays}. Nay! ${s.turnedDown === s.storm - 1 ? 'One more and the storm wins it for the Wreckers.' : 'The next Captain picks.'}`, { delay: 0.6, interrupt: true });
        }
        break;
      }
      case 'voyage':
        inTray = 0;
        sfx.doorCreak?.();
        say(pick(['Up the tower they go. Light the lamp, or douse it.', 'The crew is in the tower. Choose in secret: light, or douse.']), { delay: 0.4 });
        break;
      case 'reveal': {
        reveal = { ...s.reveal, at: now };
        const { flip, shipFrom, shipTo } = revealTimes(reveal.cards.length);
        reveal.cards.forEach((c, k) => setTimeout(() => (c === 'douse' ? sfx.splash() : sfx.swish()), flip(k) * 1000 + 200));
        setTimeout(() => {
          if (reveal.safe) {
            sfx.fanfare();
            // Night 4 with 7+ players takes two douses, so a single douse can still be safe.
            if (reveal.douses) say(`${reveal.douses === 1 ? 'One douse' : `${reveal.douses} douses`}, but it held. The ship comes home safe!`, { interrupt: true });
            else say(pick(['Every lamp is lit. The ship comes home safe!', 'Safe in harbor!']), { interrupt: true });
          } else {
            sfx.boom();
            say(`${reveal.douses === 1 ? 'One douse' : `${reveal.douses} douses`}. The ship is on the rocks!`, { interrupt: true });
          }
        }, (reveal.safe ? shipTo : shipTo - 0.2) * 1000);
        setTimeout(() => sfx.whoosh(), shipFrom * 1000);
        break;
      }
      case 'hunt':
        sfx.evil();
        say(`Three ships home safe! But the Wreckers get one last guess. ${name(s.hunter)}, who is the Lookout?`, { delay: 0.6, interrupt: true });
        break;
      case 'end': {
        const keepers = s.winner === 'keepers';
        keepers ? sfx.fanfare() : sfx.sadTrombone();
        const lookout = s.players.find((p) => p.role === 'lookout');
        const wreckers = list(s.players.filter((p) => p.role === 'wrecker' || p.role === 'ringleader').map((p) => p.name));
        const line = {
          ships: `Three ships safe. The Keepers win! The Wreckers were ${wreckers}.`,
          missed: `Wrong! ${lookout ? `${lookout.name} was the Lookout. ` : ''}The Keepers win!`,
          lookout: `${name(s.huntPick)} was the Lookout! The Wreckers steal the win.`,
          wrecks: `Three ships on the rocks. The Wreckers win! They were ${wreckers}.`,
          storm: `The storm wins it for the Wreckers! They were ${wreckers}.`,
        }[s.reason];
        say(line, { delay: s.reason === 'wrecks' ? 1.2 : 0.8 });
        celebrate(s.winner);
        break;
      }
    }
  },

  draw(ctx, { cur: s, arena, now }) {
    const W = arena.w;
    const H = arena.h;
    const tnow = performance.now();
    const dt = Math.min(0.05, (tnow - (lastNow || tnow)) / 1000);
    lastNow = tnow;
    const T = tnow / 1000;
    const pt = (tnow - phaseAt) / 1000; // seconds into this phase
    if (s.seq !== lastSeq) phaseAt = tnow - 1e6; // joined mid-phase: show it settled

    const wrecks = s.nights.filter((x) => x.result === 'wreck').length;
    const ships = s.nights.filter((x) => x.result === 'safe').length;
    const rv = s.phase === 'reveal' ? (reveal && reveal.cards.length === s.reveal.cards.length ? reveal : { ...s.reveal, at: phaseAt }) : null;
    const rt = rv ? (tnow - rv.at) / 1000 : 0;
    const times = rv ? revealTimes(rv.cards.length) : null;

    // Lamp: lit, flickering while the crew decides, red and out on a wreck.
    let lit = 1;
    let red = 0;
    if (s.phase === 'voyage') lit = 0.75 + 0.25 * Math.sin(T * 7) * Math.sin(T * 3.1);
    if (rv) {
      const done = rt > times.flip(rv.cards.length - 1) + 0.3;
      if (done && !rv.safe) {
        red = 1;
        lit = 0.35 + 0.15 * Math.sin(T * 9);
      }
    }
    if (s.phase === 'end' && s.winner === 'wreckers') {
      red = 1;
      lit = 0.4;
    }

    scenery(ctx, W, H, T, { waiting: !rv && s.phase !== 'end' && s.phase !== 'hunt', lit, red, wrecks: rv && !rv.safe ? wrecks - 1 : wrecks, docked: rv && rv.safe ? ships - 1 : ships, ship: rv ? () => revealShip(ctx, rv, rt, times, T, ships - 1) : null });
    sailors(ctx, s, T, pt, lit);
    if (s.phase === 'voyage') tray(ctx, s, T);
    if (rv) revealCards(ctx, rv, rt, times, T);
    track(ctx, s, T);
    stormMeter(ctx, s, W);
    status(ctx, s, rv, rt, times, pt);
    fx.draw(ctx, dt);
    if (s.phase === 'end') {
      if (s.winner === 'keepers' && Math.random() < 0.3) fx.burst(Math.random() * W, -20, 4, { colors: [SEMANTIC.gold.hi, CREAM], kind: 'confetti', speed: [40, 160], angle: Math.PI / 2, spread: 1, life: [2.5, 4], size: [5, 9], gravity: 120, drag: 0.97 });
    }
  },
};

function celebrate(winner) {
  const colors = winner === 'keepers' ? [SEMANTIC.gold.hi, CREAM] : ['#5c5257', '#241a1c', CREAM];
  for (let i = 0; i < 4; i++) fx.burst(300 + i * 330, 300, 30, { colors, kind: 'confetti', speed: [200, 520], life: [1.2, 2.2], size: [5, 9], gravity: 260, angle: -Math.PI / 2, spread: 1.6, delay: i * 0.12 });
}

// ---- Scenery ---------------------------------------------------------------------------------------

function scenery(ctx, W, H, T, { waiting, lit, red, wrecks, docked, ship }) {
  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, SEA_Y);
  sky.addColorStop(0, '#081020');
  sky.addColorStop(1, '#1b2f50');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, SEA_Y + 2);
  const r = rng(11);
  for (let i = 0; i < 90; i++) {
    const x = r() * W;
    const y = r() * (SEA_Y - 40);
    const a = 0.35 + 0.45 * Math.abs(Math.sin(T * (0.4 + r()) + i));
    ctx.fillStyle = `rgba(255,255,240,${a})`;
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + r() * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // moon
  ctx.fillStyle = 'rgba(255,246,234,.9)';
  ctx.beginPath();
  ctx.arc(1120, 300, 26, 0, Math.PI * 2);
  ctx.fill();
  drawSea(ctx, 0, SEA_Y, W, H - SEA_Y, T);

  // rocks to the west, with the wrecks so far piled on them
  ctx.fillStyle = '#141b28';
  ctx.beginPath();
  ctx.moveTo(40, SHIP_Y + 40);
  for (const [x, y] of [[90, 470], [140, 540], [200, 430], [260, 520], [320, 460], [380, 560], [430, 520], [470, SHIP_Y + 40]]) ctx.lineTo(x, y + 40);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < Math.min(3, wrecks); i++) drawShip(ctx, ROCKS_X - 40 + i * 60, SHIP_Y + 10 - i * 6, 90, { dir: -1, tilt: -0.5 + i * 0.25, broken: 1, t: 0 });
  drawRock(ctx, ROCKS_X - 60, SHIP_Y + 40, 150, 2);
  drawRock(ctx, ROCKS_X + 60, SHIP_Y + 50, 110, 5);
  drawRock(ctx, ROCKS_X + 150, SHIP_Y + 46, 80, 8);

  // the harbour to the east: cottages with lit windows, and the pier
  for (const [x, h] of [[1300, 70], [1370, 90], [1440, 64], [1510, 84]]) {
    ctx.fillStyle = '#121a26';
    ctx.beginPath();
    ctx.moveTo(x - 32, SEA_Y + 50);
    ctx.lineTo(x - 32, SEA_Y + 50 - h);
    ctx.lineTo(x, SEA_Y + 50 - h - 30);
    ctx.lineTo(x + 32, SEA_Y + 50 - h);
    ctx.lineTo(x + 32, SEA_Y + 50);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,214,140,.85)';
    ctx.fillRect(x - 8, SEA_Y + 10 - h / 2, 14, 16);
  }
  ctx.fillStyle = '#121a26';
  ctx.fillRect(1250, SEA_Y + 46, 350, 16);
  if (waiting) drawShip(ctx, 1080 + Math.sin(T * 0.3) * 16, SEA_Y + 40 + Math.sin(T * 1.3) * 3, 70, { dir: -1, t: T });
  for (let i = 0; i < Math.min(3, docked); i++) drawShip(ctx, PIER_X + 30 + i * 80, SHIP_Y - 6 + Math.sin(T * 1.4 + i) * 2, 80, { dir: -1, t: T + i });
  pier(ctx, T);

  ship?.();

  // the rock and the lighthouse in the middle
  ctx.fillStyle = '#1e2634';
  ctx.beginPath();
  ctx.moveTo(TOWER.x - 220, TOWER.base + 30);
  ctx.quadraticCurveTo(TOWER.x - 150, TOWER.base - 40, TOWER.x - 60, TOWER.base - 10);
  ctx.lineTo(TOWER.x + 70, TOWER.base - 14);
  ctx.quadraticCurveTo(TOWER.x + 160, TOWER.base - 40, TOWER.x + 230, TOWER.base + 30);
  ctx.closePath();
  ctx.fill();
  drawLighthouse(ctx, TOWER.x, TOWER.base, TOWER.size, { lit, red, beam: lit > 0.5 ? T * 0.6 : null, t: T });

  // the cliff path along the bottom
  const cg = ctx.createLinearGradient(0, 690, 0, H);
  cg.addColorStop(0, '#2a3140');
  cg.addColorStop(1, '#151a24');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.moveTo(0, 700);
  ctx.quadraticCurveTo(400, 680, 800, 692);
  ctx.quadraticCurveTo(1200, 704, 1600, 688);
  ctx.lineTo(1600, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,160,110,.5)';
  ctx.lineWidth = 3;
  for (let x = 20; x < W; x += 46) {
    ctx.beginPath();
    ctx.moveTo(x, 700 + Math.sin(x) * 4);
    ctx.lineTo(x + 6, 686 + Math.sin(x) * 4);
    ctx.stroke();
  }
}

function pier(ctx, T) {
  const y = SHIP_Y + 20;
  ctx.fillStyle = '#2a1d12';
  for (let i = 0; i < 4; i++) ctx.fillRect(PIER_X - 10 + i * 80, y - 10, 12, 54);
  ctx.fillStyle = '#4a3420';
  roundRect(ctx, PIER_X - 24, y - 18, 300, 16, 4);
  ctx.fill();
  drawLantern(ctx, PIER_X + 286, y - 44, 34, 'lit', T);
}

// ---- Header: title, timer, the five ships, the storm ---------------------------------------------



/** The five ships: a medallion each with the crew size; finished nights show how they went. */
function track(ctx, s, T) {
  // Five night tiles across the top: crew size (×2 badge where two douses are needed), then
  // ✓ Safe (cream) or ✗ Wreck (ink with a hazard stripe) once played, with the crew's marks under it.
  const w = 120;
  const h = 104;
  const y = 40;
  s.nights.forEach((x, i) => {
    const cx = nightX(i);
    const left = cx - w / 2;
    const current = i === s.night && !x.result && s.phase !== 'end';
    const fill = x.result === 'safe' ? CREAM : x.result === 'wreck' ? INK : 'rgba(16,10,22,.86)';
    slab(ctx, left, y, w, h, 16, fill, { lip: 4, stroke: current ? CREAM : x.result === 'wreck' ? CREAM : 'rgba(255,246,234,.18)', lw: current ? 4 : 2 });
    if (x.result === 'wreck') {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(left + 4, y + h - 22, w - 8, 14, 6);
      ctx.clip();
      for (let k = -2; k < 12; k++) {
        ctx.fillStyle = k % 2 ? SEMANTIC.danger.stripeB : INK;
        ctx.beginPath();
        ctx.moveTo(left + k * 14, y + h - 8);
        ctx.lineTo(left + k * 14 + 14, y + h - 22);
        ctx.lineTo(left + k * 14 + 28, y + h - 22);
        ctx.lineTo(left + k * 14 + 14, y + h - 8);
        ctx.fill();
      }
      ctx.restore();
    }
    const ink = x.result === 'safe' ? INK : CREAM;
    klabel(ctx, `Night ${i + 1}`, cx, y + 20, { size: 18, color: ink });
    if (x.result) {
      klabel(ctx, x.result === 'safe' ? '✓ Safe' : '✗ Wreck', cx, y + 56, { size: 28, font: 'display', color: ink });
      if (x.douses) klabel(ctx, x.douses === 1 ? '1 douse' : `${x.douses} douses`, cx, y + 80, { size: 14, color: ink });
    } else {
      drawLantern(ctx, cx, y + 48, 24, current ? 'lit' : 'dark', T);
      klabel(ctx, `Crew ${x.size}`, cx, y + 84, { size: 24, font: 'display', color: ink });
      if (x.needs > 1) {
        slab(ctx, cx + 18, y + 30, 46, 32, 8, INK, { lip: 0, cast: false, stroke: CREAM, lw: 2 });
        klabel(ctx, '×2', cx + 41, y + 47, { size: 20, font: 'display', color: CREAM });
      }
    }
    if (x.result) {
      const n = x.crew.length;
      x.crew.forEach((id, k) => {
        const p = s.players.find((q) => q.id === id);
        ctx.fillStyle = p?.color ?? '#888';
        ctx.beginPath();
        ctx.arc(cx + (k - (n - 1) / 2) * 17, y + h + 18, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.stroke();
      });
    }
  });
}

/** Crews turned down in a row: five clouds; the storm comes when they're all dark. */
function stormMeter(ctx, s, W) {
  statusCard(ctx, 'Storm', (x, y, w, h) => {
    for (let i = 0; i < s.storm; i++) {
      const cx = x + 36 + i * 44;
      const cy = y + 66;
      const on = i < s.turnedDown;
      ctx.fillStyle = on ? CREAM : 'rgba(255,246,234,.16)';
      for (const [dx, dy, r] of [[-9, 2, 10], [0, -5, 12], [10, 2, 10]]) {
        ctx.beginPath();
        ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (on && i === s.storm - 1) {
        ctx.fillStyle = SEMANTIC.gold.hi;
        ctx.beginPath();
        ctx.moveTo(cx + 2, cy + 8);
        ctx.lineTo(cx - 5, cy + 22);
        ctx.lineTo(cx + 1, cy + 20);
        ctx.lineTo(cx - 3, cy + 32);
        ctx.lineTo(cx + 7, cy + 16);
        ctx.lineTo(cx + 1, cy + 18);
        ctx.closePath();
        ctx.fill();
      }
    }
    klabel(ctx, `${s.turnedDown}/${s.storm}`, x + w - 22, y + 66, { size: 34, font: 'display', color: CREAM, align: 'right' });
    klabel(ctx, 'Crews turned down in a row', x + 20, y + h - 22, { size: 19, color: 'rgba(255,246,234,.86)', align: 'left' });
  }, { x: 1230, y: 40, w: 310, h: 130 });
}

// ---- The sailors on the quay --------------------------------------------------------------------

function sailors(ctx, s, T, pt, lit = 1) {
  const end = s.phase === 'end';
  const showCrew = ['propose', 'vote', 'tally', 'voyage', 'reveal'].includes(s.phase);
  const votes = s.phase === 'tally' ? new Map(s.lastVote.votes.map((v) => [v.id, v])) : null;
  // The lamp "beams up" the crew: a soft beam from the lamp room to each crew pawn.
  if (showCrew && lit > 0.5) {
    const n = s.players.length;
    const lamp = { x: TOWER.x, y: TOWER.base - TOWER.size * 0.84 };
    s.players.forEach((p, i) => {
      if (!s.crew.includes(p.id)) return;
      const x = seatX(i, n);
      const g = ctx.createLinearGradient(lamp.x, lamp.y, x, FEET - 60);
      g.addColorStop(0, 'rgba(255,230,160,.32)');
      g.addColorStop(1, 'rgba(255,230,160,.04)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(lamp.x - 6, lamp.y);
      ctx.lineTo(x - 40, FEET - 10);
      ctx.lineTo(x + 40, FEET - 10);
      ctx.lineTo(lamp.x + 6, lamp.y);
      ctx.closePath();
      ctx.fill();
    });
  }
  lineup(ctx, s.players, T, (p, i) => {
    const onCrew = showCrew && s.crew.includes(p.id);
    const captain = p.id === s.captain && !end && s.phase !== 'hunt' && s.phase !== 'roles';
    const evil = p.role === 'wrecker' || p.role === 'ringleader';
    const hunted = end && p.id === s.huntPick;
    let badge = null;
    if (s.phase === 'roles' && s.ready.includes(p.id)) badge = 'done';
    if (s.phase === 'vote' && s.voted.includes(p.id)) badge = 'sealed';
    if (votes && pt > 0.2 + i * 0.08) {
      const v = votes.get(p.id);
      if (v) badge = v.aye ? 'yes' : 'no';
    }
    let tag = null;
    if ((end || s.phase === 'hunt') && p.role && p.role !== 'keeper') tag = ROLE_LABEL[p.role];
    else if (hunted) tag = s.reason === 'lookout' ? 'Found!' : 'Not the Lookout';
    else if (s.phase === 'hunt' && p.id === s.hunter) tag = 'guessing…';
    else if (captain) tag = 'Captain';
    else if (!p.connected) tag = 'away';
    if (hunted && tag !== 'Found!' && tag !== 'Not the Lookout' && !(p.role && p.role !== 'keeper')) tag = s.reason === 'lookout' ? 'Found!' : 'Not the Lookout';
    return {
      badge,
      tag,
      tagInk: !!(p.role && p.role !== 'keeper') || hunted,
      dim: !p.connected,
      lift: onCrew ? 16 : 0,
      ring: onCrew || hunted,
      pose: end ? ((s.winner === 'wreckers') === evil ? 'cheer' : 'sad') : s.phase === 'hunt' && evil ? 'thinking' : 'idle',
      hat: captain ? (c, x, y, k) => captainHat(c, x, y + 6, k) : null,
    };
  }, { y: FEET });
}

function captainHat(c, x, y, k) {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  c.fillStyle = INK;
  c.beginPath();
  c.ellipse(0, 0, 30, 7, 0, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.moveTo(-18, 0);
  c.quadraticCurveTo(0, -30, 18, 0);
  c.fill();
  c.fillStyle = SEMANTIC.gold.mid;
  c.fillRect(-14, -6, 28, 4);
  c.restore();
}



/** A coil of rope over the head: on the crew. */

// ---- Cards and the ship -------------------------------------------------------------------------

const cardX = (k, n) => 800 + (k - (n - 1) / 2) * (CARD_W + 16);

function tray(ctx, s, T) {
  const n = s.crew.length;
  for (let k = 0; k < n; k++) {
    const x = cardX(k, n);
    if (k < s.played) drawPlayCard(ctx, 'back', x, TRAY_Y, CARD_W, CARD_H, { t: T, rot: (k % 2 ? 1 : -1) * 0.03 });
    else {
      roundRect(ctx, x - CARD_W / 2, TRAY_Y - CARD_H / 2, CARD_W, CARD_H, 10);
      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = 'rgba(201,212,232,.4)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
  }
}

function revealCards(ctx, rv, rt, times, T) {
  const n = rv.cards.length;
  rv.cards.forEach((c, k) => {
    const x = cardX(k, n);
    const q = clamp01((rt - times.flip(k)) / 0.35);
    const face = q >= 0.5;
    const pop = face && c === 'douse' ? 1 + 0.12 * Math.sin(clamp01((rt - times.flip(k) - 0.2) / 0.4) * Math.PI) : 1;
    ctx.save();
    ctx.translate(x, TRAY_Y);
    ctx.scale(pop, pop);
    drawPlayCard(ctx, face ? c : 'back', 0, 0, CARD_W, CARD_H, { t: T, flip: Math.cos(q * Math.PI), glow: face && c === 'douse' ? SEMANTIC.danger.ember : null });
    ctx.restore();
  });
}

/** The night's ship sails in from the right: to the pier, or onto the rocks. Drawn under the quay. */
function revealShip(ctx, rv, rt, times, T, slot) {
  const k = clamp01((rt - times.shipFrom) / (times.shipTo - times.shipFrom));
  if (rt < times.shipFrom - 0.2) return;
  const to = rv.safe ? PIER_X + 30 + Math.min(2, slot) * 80 : ROCKS_X + 40;
  const x = 1700 + (to - 1700) * ease(k);
  let tilt = Math.sin(T * 1.5) * 0.03;
  let broken = 0;
  let y = SHIP_Y - 12;
  if (!rv.safe && k >= 1) {
    const hit = clamp01((rt - times.shipTo) / 0.5);
    tilt = -0.5 * ease(hit);
    broken = hit;
    y += 14 * hit;
    if (hit > 0 && hit < 0.12) fx.burst(x - 20, SHIP_Y, 40, { colors: ['#e8f6ff', '#cfe0ea', '#4f7fa6'], kind: 'drop', speed: [150, 480], angle: -Math.PI / 2, spread: 2, life: [0.6, 1.2], size: [4, 8], gravity: 700 });
  }
  if (rv.safe && k >= 1 && rt - times.shipTo < 0.05) fx.burst(x, SHIP_Y - 80, 40, { colors: [SEMANTIC.gold.hi, CREAM], kind: 'confetti', speed: [150, 420], angle: -Math.PI / 2, spread: 2, life: [1, 2], size: [5, 9], gravity: 300 });
  drawShip(ctx, x, y, rv.safe ? 80 + 50 * (1 - ease(k)) : 130, { dir: -1, tilt, broken, t: T, flag: CREAM });
}

// ---- The status ribbon ---------------------------------------------------------------------------

function status(ctx, s, rv, rt, times, pt) {
  const name = (id) => plain(nameOf(s, id));
  const x = s.nights[s.night];
  let title = '';
  let sub = '';
  switch (s.phase) {
    case 'roles':
      title = 'Read your letter';
      sub = `${s.players.filter((p) => s.ready.includes(p.id)).length} of ${s.players.length} ready · ${s.wreckerCount} secret Wreckers`;
      break;
    case 'propose':
      title = `${name(s.captain)} is Captain`;
      sub = s.crew.length ? `Picked: ${list(s.crew.map(name))}` : `Picking a crew of ${x.size}`;
      if (s.turnedDown === s.storm - 1) sub = 'Turn this crew down and the storm wins it';
      break;
    case 'vote':
      title = 'Aye or Nay?';
      sub = `Send ${list(s.crew.map(name))} up the tower? ${s.voted.length} of ${s.players.length} voted`;
      break;
    case 'tally':
      title = s.lastVote.approved ? 'Up the tower' : 'Turned down';
      sub = `${s.lastVote.ayes} Aye · ${s.lastVote.nays} Nay`;
      if (pt > 0.5 + s.players.length * 0.08) stamp(ctx, s.lastVote.approved ? 'Up the tower!' : 'Turned down', 1180, 330, pt, 0.5 + s.players.length * 0.08, { size: 44, dark: !s.lastVote.approved });
      break;
    case 'voyage':
      title = 'Light or douse';
      sub = `In the tower: ${s.played} of ${s.crew.length} cards in`;
      break;
    case 'reveal': {
      const done = rt > times.shipTo;
      title = !done ? 'The ship comes in' : rv.safe ? 'Safe in harbour!' : 'On the rocks!';
      sub = !done ? 'The cards turn over…' : rv.safe ? (rv.douses ? `Safe: ${rv.douses === 1 ? '1 douse' : `${rv.douses} douses`}, it held` : 'Every lamp was lit') : rv.douses === 1 ? '1 douse in the tower' : `${rv.douses} douses in the tower`;
      if (done) stamp(ctx, rv.safe ? 'Safe!' : 'On the rocks!', rv.safe ? 1340 : 330, 330, rt, times.shipTo, { size: 48, dark: !rv.safe });
      break;
    }
    case 'hunt':
      title = 'Find the Lookout';
      sub = `Three ships safe, but ${name(s.hunter)} gets one guess`;
      break;
    case 'end':
      title = s.winner === 'keepers' ? 'Keepers win!' : 'Wreckers win!';
      sub = {
        ships: 'Three ships home safe',
        missed: 'Wrong guess: the Lookout stays hidden',
        lookout: 'They found the Lookout',
        wrecks: 'Three ships wrecked',
        storm: 'Five crews turned down: the storm',
      }[s.reason];
      stamp(ctx, title, 800, 230, pt, 0.3, { size: 64, dark: s.winner !== 'keepers' });
      break;
  }
  hudCard(ctx, {
    kicker: s.phase === 'roles' ? `${s.players.length} sailors · Wreckers` : `Night ${Math.min(5, s.night + 1)} of 5 · ${s.nights.filter((n) => n.result === 'safe').length} safe · ${s.nights.filter((n) => n.result === 'wreck').length} wrecked`,
    title,
    sub,
    left: ['roles', 'propose', 'vote', 'voyage', 'hunt'].includes(s.phase) ? s.left : null,
    limit: s.limit,
    w: 400,
  });
}
