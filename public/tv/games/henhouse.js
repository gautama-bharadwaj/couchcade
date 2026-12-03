// Fox in the Henhouse TV: inside the barn. The Nest (eggs) and the Fence (tunnels, with the powers
// under them) along the top, the Squabble meter between them, the feed sack and a record of every
// round (who served, what was played, and what each of them claimed) across the middle, and the
// whole coop on a perch along the bottom: the Rooster wears the crown, the Keeper holds the key,
// votes go up on signs. Roles stay on the phones until the end, when the foxes drop their
// disguises. Rules are in server/games/henhouse.js; the drawings in public/art/henhouse.js.
//
// The changes between snapshots drive the show (cards dealt from the sack to the Rooster, passed to
// the Keeper, flipped big and dropped on the board), in draw(), so the TV animates even before
// sound is unlocked; onSnapshot only plays sounds and narration.

import {
  BARN, STRAW, drawBack, drawCard, drawCrown, drawEgg, drawFeather, drawFox, drawHen, drawKey, drawNest, drawPaw, drawPower, drawTunnel, drawVoteSign,
} from '../../art/henhouse.js';
import { CREAM, INK, SERIF, clamp01, darken, ease, easeBack, lighten, outlined, particles, ribbon, rng, roundRect } from '../../art/cards.js';

const CW = 150;
const CH = 213;
const NEST = { x: 80, y: 160, w: 540, h: 220 };
const SQ = { x: 640, y: 160, w: 140, h: 220 };
const FENCE = { x: 800, y: 160, w: 720, h: 220 };
const SACK = { x: 140, y: 466 };
const TOSS = { x: 236, y: 470 };
const REC = { x: 300, y: 404, w: 1220, h: 116 };
const PERCH_Y = 790;
const HEN = 128;
const CENTER = { x: 800, y: 430 };
const POWER_TEXT = { peek: 'Peek in the feed sack', sniff: 'Sniff test', pick: 'Pick the next Rooster', chase: 'Chase someone off' };
const POWER_SHORT = { peek: 'Peek', sniff: 'Sniff', pick: 'Pick', chase: 'Chase' };

const nestSlot = (i) => ({ x: NEST.x + 70 + i * 100, y: NEST.y + 132 });
const fenceSlot = (i) => ({ x: FENCE.x + 70 + i * 116, y: FENCE.y + 128 });

// ---- Effects state (TV-local) -------------------------------------------------------------
const fx = particles();
let flights = []; // { kind: 'back' | 'face', card?, from, to, at, dur, k0, k1, spin?, onLand? }
let banner = null;
let seen = null;
let lastNow = 0;
let bgCache = null;
let flip = null; // the played card, big in the middle: { card, at, to, chaos }
let bubbles = new Map(); // player id -> { value, of, at }
let shownEggs = 0;
let shownTunnels = 0;
let chaseAnim = null; // { id, at, x }
let revealAt = -1e9;
let roosterAt = -1e9;
let sniffAnim = null;
let tallyAt = -1e9;

const rnd = (a, b) => a + Math.random() * (b - a);
const nameIn = (s, id) => s.players.find((p) => p.id === id)?.name ?? '?';

function seatX(s, i) {
  const n = s.players.length;
  const gap = Math.min(176, 1340 / Math.max(1, n - 1));
  return 800 + (i - (n - 1) / 2) * gap;
}
const seatOf = (s, id) => {
  const i = Math.max(0, s.players.findIndex((p) => p.id === id));
  return { x: seatX(s, i), y: PERCH_Y - HEN * 0.5 };
};
const above = (s, id, dy = 150) => {
  const p = seatOf(s, id);
  return { x: p.x, y: p.y - dy };
};

function say(text, color, sub, dur = 2400) {
  banner = { text, sub, color, at: performance.now(), dur };
}

function fly(kind, from, to, at, dur, o = {}) {
  flights.push({ kind, from, to, at, dur, k0: 1, k1: 1, ...o });
}

function onChange(prev, s, now) {
  // Cards to the Rooster.
  if (s.phase === 'rooster' && prev.phase !== 'rooster') {
    for (let i = 0; i < 3; i++) fly('back', SACK, { x: above(s, s.rooster, 160).x + (i - 1) * 34, y: above(s, s.rooster, 160).y }, now + i * 160, 520, { k0: 0.5, k1: 0.42, hop: 120 });
  }
  // One tossed, two passed to the Keeper.
  if (s.phase === 'keeper' && prev.phase === 'rooster') {
    const r = above(s, s.rooster, 160);
    fly('back', r, TOSS, now, 520, { k0: 0.42, k1: 0.36, hop: 80, spin: 0.4 });
    for (let i = 0; i < 2; i++) fly('back', r, { x: above(s, s.keeper, 160).x + (i - 0.5) * 34, y: above(s, s.keeper, 160).y }, now + 200 + i * 120, 560, { k0: 0.42, k1: 0.42, hop: 120 });
  }
  const rec = s.history.at(-1);
  const prevLen = prev.history.length;
  if (s.history.length > prevLen && rec) {
    if (rec.result === 'egg' || rec.result === 'tunnel') {
      const from = above(s, rec.keeper, 160);
      fly('back', from, TOSS, now, 480, { k0: 0.42, k1: 0.36, hop: 60, spin: -0.3 });
      flip = { card: rec.result, from, at: now, chaos: false };
    } else if (rec.result === 'chaos') {
      flip = { card: rec.card, from: SACK, at: now + 200, chaos: true };
    } else if (rec.result === 'buried') {
      const from = above(s, rec.keeper, 160);
      for (let i = 0; i < 2; i++) fly('back', from, TOSS, now + i * 120, 520, { k0: 0.42, k1: 0.36, hop: 70 });
      say('Buried!', '#6b4226', 'Nothing played. The Squabble meter goes up', 2400);
    }
  }
  if (s.phase === 'tally' && prev.phase !== 'tally' && s.votes) {
    const v = s.votes;
    tallyAt = now;
    say(v.passed ? 'Voted in!' : 'Voted down!', v.passed ? '#3f8a3a' : '#b8323a', `${v.yes.length} yes, ${v.no.length} no`, 2800);
  }
  if (s.squabble > prev.squabble) {
    const i = s.squabble - 1;
    const to = { x: SQ.x + SQ.w / 2, y: SQ.y + 78 + i * 46 };
    fx.burst(to.x, to.y, 14, { colors: ['#fffaf0', '#efe2c4'], kind: 'confetti', speed: [80, 260], life: [0.6, 1.2], size: [4, 7], gravity: 160 });
  }
  if (s.phase === 'power' && prev.phase !== 'power' && s.power) say(POWER_TEXT[s.power], '#8a5a12', `${nameIn(s, s.rooster)} uses a fox power`, 2600);
  if (s.phase === 'view' && prev.phase !== 'view' && s.view?.kind === 'peek') say(POWER_TEXT.peek, '#8a5a12', `Only ${nameIn(s, s.rooster)} sees the next three cards`, 2600);
  if (s.phase === 'view' && prev.phase !== 'view' && s.view?.kind === 'sniff') sniffAnim = { id: s.view.target, at: now };
  if (s.phase === 'bury' && prev.phase !== 'bury') say('Bury both?', '#6b4226', `${nameIn(s, s.keeper)} asks. ${nameIn(s, s.rooster)} decides`, 2600);
  if (s.last?.kind === 'buryNo' && prev.last?.seq !== s.last.seq) say('No burying!', '#b8323a', `${nameIn(s, s.rooster)} says play a card`, 2200);
  if (s.last?.kind === 'pick' && prev.last?.seq !== s.last.seq) say('A picked Rooster', '#8a5a12', `${nameIn(s, s.last.rooster)} picks ${nameIn(s, s.last.target)}`, 2400);
  for (const p of s.players) {
    const was = prev.players.find((q) => q.id === p.id);
    if (was?.alive && !p.alive) {
      const at = seatOf(s, p.id);
      chaseAnim = { id: p.id, at: now, x: at.x };
      fx.burst(at.x, at.y, 40, { colors: ['#fffaf0', '#efe2c4', p.color], kind: 'confetti', speed: [120, 420], life: [0.8, 1.6], size: [5, 9], gravity: 260 });
      say(`${p.name} is chased off!`, '#6b4226', 'Out of the coop for good', 2800);
    }
  }
  if (s.rooster && s.rooster !== prev.rooster) roosterAt = now;
  // Claims: a speech bubble with what they said.
  if (rec) {
    const prevRec = prev.history.find((h) => h.n === rec.n);
    for (const [id, v] of Object.entries(rec.claims ?? {})) {
      if (prevRec?.claims?.[id] === undefined && v !== 'quiet') bubbles.set(id, { value: v, of: id === rec.rooster ? 3 : 2, at: now });
    }
  }
  if (s.phase === 'over' && prev.phase !== 'over') {
    revealAt = now + 600;
    if (s.winner === 'hens') say('The hens win!', '#3f8a3a', s.why, 4200);
    else say('The foxes win!', '#c2481e', s.why, 4200);
  }
}

export default {
  onSnapshot(prev, s, audio) {
    const { sfx, say: speak, pick } = audio;
    if (!prev) {
      sfx.chime();
      speak(pick([
        'Welcome to the henhouse. Look at your phone for your secret card, and keep it to yourself. Some of you are foxes.',
        'Evening, chickens. Check your secret card. There are foxes in this coop.',
      ]), { delay: 0.8 });
      return;
    }
    const nm = (id) => nameIn(s, id);
    const changed = s.last && s.last.seq !== prev.last?.seq ? s.last : null;
    if (s.phase === 'nominate' && prev.phase !== 'nominate' && s.rooster) {
      sfx.click();
      const crowd = s.squabble === s.squabbleMax - 1 ? ' One more failed vote and the coop panics.' : '';
      speak(`${nm(s.rooster)} is the Rooster. Pick a Keeper.${crowd}`, { delay: 0.3 });
    }
    if (s.phase === 'vote' && prev.phase !== 'vote') {
      sfx.swish();
      speak(pick([`${nm(s.rooster)} picks ${nm(s.nominee)}. Everybody vote!`, `Rooster ${nm(s.rooster)}, Keeper ${nm(s.nominee)}. Yes or no?`]));
    }
    if (s.phase === 'vote' && s.voted.length > prev.voted.length) sfx.tick();
    if (s.phase === 'tally' && prev.phase !== 'tally' && s.votes) {
      const v = s.votes;
      sfx.drumroll(0.8);
      setTimeout(() => (v.passed ? sfx.jingle() : sfx.buzz()), 900);
      speak(v.passed ? `Voted in, ${v.yes.length} to ${v.no.length}.` : `Voted down, ${v.no.length} to ${v.yes.length}.${s.squabble >= 1 && s.squabble < s.squabbleMax ? ' The coop is squabbling.' : ''}`, { delay: 1 });
    }
    if (s.phase === 'rooster' && prev.phase !== 'rooster') sfx.shuffle(3);
    if (s.phase === 'keeper' && prev.phase === 'rooster') sfx.whoosh();
    const rec = s.history.at(-1);
    if (s.history.length > prev.history.length && rec) {
      if (rec.result === 'chaos') {
        sfx.alarm();
        speak(`Three failed votes! Coop chaos! The top card is ${rec.card === 'egg' ? 'an egg' : 'a tunnel'}.`, { interrupt: true });
      } else if (rec.result === 'buried') {
        sfx.thud(0.6);
        speak('Both cards buried. Nothing is played.');
      } else {
        sfx.drumroll(0.9);
        setTimeout(() => (rec.result === 'egg' ? sfx.chime() : sfx.evil()), 1000);
        const lines = rec.result === 'egg'
          ? [`An egg for the nest!`, `${nm(rec.keeper)} lays an egg.`, 'An egg! Lovely.']
          : [`A tunnel under the fence!`, `${nm(rec.keeper)} plays a tunnel. Hmm.`, 'A tunnel! Something smells foxy.'];
        speak(pick(lines), { delay: 1.1 });
      }
      if (rec.result === 'tunnel' || rec.result === 'chaos') {
        if (s.tunnels === s.bossLock) speak('Three tunnels dug. From now on, if the Boss Fox is voted in as Keeper, the foxes win!', { delay: 3.2 });
        if (s.tunnels === s.buryFrom) speak('Five tunnels. The Keeper may now ask to bury both cards.', { delay: 3.2 });
      }
    }
    if (s.phase === 'power' && prev.phase !== 'power' && s.power) {
      sfx.sting();
      const what = { sniff: 'a sniff test. Pick someone, and see their team.', pick: 'to pick the next Rooster.', chase: 'to chase someone out of the coop. Choose carefully!' }[s.power];
      speak(`${nm(s.rooster)} gets ${what}`, { delay: 0.4 });
    }
    if (s.phase === 'view' && prev.phase !== 'view' && s.view) {
      sfx.whisper();
      speak(s.view.kind === 'peek' ? `${nm(s.rooster)} peeks at the next three cards.` : `${nm(s.rooster)} sniffs ${nm(s.view.target)}.`);
    }
    if (changed?.kind === 'pick') speak(`${nm(changed.rooster)} picks ${nm(changed.target)} as the next Rooster.`);
    for (const p of s.players) {
      const was = prev.players.find((q) => q.id === p.id);
      if (was?.alive && !p.alive) {
        sfx.slam();
        speak(`${nm(s.rooster)} chases ${p.name} out of the coop!`, { interrupt: true });
      }
    }
    if (s.phase === 'bury' && prev.phase !== 'bury') {
      sfx.doorCreak();
      speak(`${nm(s.keeper)} wants to bury both cards. ${nm(s.rooster)}, what do you say?`);
    }
    if (changed?.kind === 'buryNo') speak(`${nm(changed.rooster)} says no. Play a card.`);
    if (changed?.kind === 'claim' && changed.value !== 'quiet') {
      sfx.quack?.();
      const of = changed.role === 'rooster' ? 3 : 2;
      const eggs = changed.value;
      const t = of - eggs;
      const what = !t ? `all eggs` : !eggs ? `all tunnels` : `${eggs} egg${eggs > 1 ? 's' : ''} and ${t} tunnel${t > 1 ? 's' : ''}`;
      speak(`${nm(changed.id)} says ${changed.role === 'rooster' ? 'they drew' : 'they got'} ${what}.`);
    }
    if (s.squabble > prev.squabble && s.squabble < s.squabbleMax) sfx.quack?.();
    if (s.phase === 'over' && prev.phase !== 'over') {
      sfx.drumroll(1.2);
      setTimeout(() => (s.winner === 'hens' ? sfx.fanfare() : sfx.evil()), 1300);
      const boss = s.players.find((p) => p.role === 'boss');
      speak(`${s.winner === 'hens' ? 'The hens win!' : 'The foxes win!'} ${s.why} ${boss && !s.why.includes(boss.name) ? `The Boss Fox was ${boss.name}.` : ''}`, { delay: 1.4, interrupt: true });
    }
    const timed = ['nominate', 'vote', 'rooster', 'keeper', 'bury', 'power'].includes(s.phase);
    if (timed && s.left !== prev.left && s.left <= 5 && s.left > 0) sfx.tick();
  },

  draw(ctx, { cur: s, arena, now }) {
    const W = arena.w;
    const H = arena.h;
    const dt = Math.min(0.05, (now - (lastNow || now)) / 1000);
    lastNow = now;

    if (!seen || (seen.last?.seq ?? 0) > (s.last?.seq ?? 0) || s.round < (seen.round ?? 0)) {
      flights = [];
      banner = null;
      flip = null;
      bubbles = new Map();
      chaseAnim = null;
      sniffAnim = null;
      fx.clear();
      shownEggs = s.eggs;
      shownTunnels = s.tunnels;
      revealAt = s.phase === 'over' ? now : -1e9;
    } else if (seen !== s) {
      onChange(seen, s, now);
    }
    seen = s;

    background(ctx, W, H);
    header(ctx, s, now);
    titleSign(ctx, now);
    nestBoard(ctx, s, now);
    squabble(ctx, s, now);
    fenceBoard(ctx, s, now);
    sack(ctx, s, now);
    record(ctx, s, now);
    perch(ctx, s, now);
    drawFlights(ctx, s, now);
    drawFlip(ctx, s, now);
    fx.draw(ctx, dt);
    drawBubbles(ctx, s, now);
    if (s.phase === 'roles') rolesSign(ctx, s, now);
    drawBanner(ctx, now);
    if (s.phase === 'over') winner(ctx, s, now);
  },
};

// ---- The barn ---------------------------------------------------------------------------------

function background(ctx, W, H) {
  if (!bgCache) {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    // Plank wall.
    const R = rng(7);
    for (let x = 0; x < W; x += 80) {
      const tone = 0.85 + R() * 0.25;
      const grd = g.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, mixc('#6b3a26', tone * 0.8));
      grd.addColorStop(1, mixc('#3b1d12', tone));
      g.fillStyle = grd;
      g.fillRect(x, 0, 80, H);
      g.fillStyle = 'rgba(0,0,0,.35)';
      g.fillRect(x, 0, 3, H);
      // Grain.
      g.strokeStyle = 'rgba(0,0,0,.12)';
      g.lineWidth = 1.5;
      for (let k = 0; k < 4; k++) {
        const gx = x + 10 + R() * 60;
        g.beginPath();
        g.moveTo(gx, 0);
        g.bezierCurveTo(gx + R() * 10 - 5, H * 0.3, gx + R() * 10 - 5, H * 0.6, gx + R() * 6 - 3, H);
        g.stroke();
      }
      // Nails.
      g.fillStyle = 'rgba(30,20,15,.7)';
      for (const ny of [60, 470]) {
        g.beginPath();
        g.arc(x + 14, ny + R() * 6, 3, 0, Math.PI * 2);
        g.arc(x + 66, ny + R() * 6, 3, 0, Math.PI * 2);
        g.fill();
      }
    }
    // Warm lantern light from above.
    const lg = g.createRadialGradient(W / 2, 120, 50, W / 2, 380, W * 0.7);
    lg.addColorStop(0, 'rgba(255,200,120,.28)');
    lg.addColorStop(1, 'rgba(0,0,0,.35)');
    g.fillStyle = lg;
    g.fillRect(0, 0, W, H);
    // Straw floor.
    const fy = 700;
    const sg = g.createLinearGradient(0, fy, 0, H);
    sg.addColorStop(0, '#c99a3e');
    sg.addColorStop(1, '#8a6420');
    g.fillStyle = sg;
    g.beginPath();
    g.moveTo(0, fy + 20);
    for (let x = 0; x <= W; x += 40) g.lineTo(x, fy + 10 + R() * 18);
    g.lineTo(W, H);
    g.lineTo(0, H);
    g.fill();
    g.strokeStyle = 'rgba(255,235,170,.45)';
    g.lineWidth = 2;
    for (let i = 0; i < 420; i++) {
      const x = R() * W;
      const y = fy + 18 + R() * (H - fy);
      const a = R() * Math.PI;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * 16, y + Math.sin(a) * 5);
      g.stroke();
    }
    // The perch beam.
    g.fillStyle = 'rgba(0,0,0,.3)';
    roundRect(g, 60, PERCH_Y + 6, W - 120, 26, 10);
    g.fill();
    const pg = g.createLinearGradient(0, PERCH_Y - 6, 0, PERCH_Y + 18);
    pg.addColorStop(0, '#a77b4f');
    pg.addColorStop(1, '#5e3c20');
    g.fillStyle = pg;
    roundRect(g, 60, PERCH_Y - 6, W - 120, 24, 10);
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 3;
    g.stroke();
    for (const px of [110, W - 110]) {
      g.fillStyle = '#5e3c20';
      g.fillRect(px - 10, PERCH_Y + 18, 20, H - PERCH_Y);
      g.strokeRect(px - 10, PERCH_Y + 18, 20, H - PERCH_Y);
    }
    bgCache = c;
  }
  ctx.drawImage(bgCache, 0, 0);
}

function mixc(hex, k) {
  const v = [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)));
  return `rgb(${v.join(',')})`;
}

function board(ctx, b, fill = '#e9d6ac') {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  roundRect(ctx, b.x + 6, b.y + 10, b.w, b.h, 18);
  ctx.fill();
  const grd = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  grd.addColorStop(0, lighten(fill, 0.1));
  grd.addColorStop(1, darken(fill, 0.12));
  ctx.fillStyle = grd;
  roundRect(ctx, b.x, b.y, b.w, b.h, 18);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.35)';
  ctx.lineWidth = 2;
  roundRect(ctx, b.x + 8, b.y + 8, b.w - 16, b.h - 16, 12);
  ctx.stroke();
  ctx.restore();
}

function fit(ctx, str, w) {
  if (ctx.measureText(str).width <= w) return str;
  let t = str;
  while (t.length > 3 && ctx.measureText(`${t}…`).width > w) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

const PHASE_LINE = {
  roles: () => 'Look at your secret card',
  nominate: (s) => `${nameIn(s, s.rooster)} is the Rooster: pick a Keeper`,
  vote: (s) => `Vote: ${nameIn(s, s.rooster)} + ${nameIn(s, s.nominee)}?`,
  tally: (s) => (s.votes?.passed ? 'Voted in!' : 'Voted down'),
  rooster: (s) => `${nameIn(s, s.rooster)} is tossing a card`,
  keeper: (s) => `${nameIn(s, s.keeper)} is playing a card`,
  bury: (s) => `Bury both? ${nameIn(s, s.rooster)} decides`,
  enact: (s) => (s.history.at(-1)?.result === 'buried' ? 'Both cards buried' : s.history.at(-1)?.result === 'egg' ? 'An egg for the nest!' : 'A tunnel under the fence!'),
  chaos: () => 'Coop chaos!',
  power: (s) => `${nameIn(s, s.rooster)}: ${POWER_TEXT[s.power] ?? 'a power'}`,
  view: (s) => (s.view?.kind === 'peek' ? `${nameIn(s, s.rooster)} peeks in the feed sack` : `${nameIn(s, s.rooster)} sniffs ${nameIn(s, s.view?.target)}`),
  chased: (s) => `${nameIn(s, s.chased)} is chased off`,
  over: (s) => (s.winner === 'hens' ? 'The hens win!' : 'The foxes win!'),
};
const TIMED = new Set(['roles', 'nominate', 'vote', 'rooster', 'keeper', 'bury', 'power']);

function header(ctx, s, now) {
  const x = 80;
  const y = 40;
  const w = 720;
  const h = 90;
  ctx.save();
  ctx.fillStyle = 'rgba(30,14,8,.82)';
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(233,200,140,.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const who = s.players.find((p) => p.id === (s.phase === 'keeper' ? s.keeper : s.rooster));
  let tx = x + 26;
  if (who && s.phase !== 'roles' && s.phase !== 'over') {
    ctx.beginPath();
    ctx.arc(x + 40, y + 34, 17, 0, Math.PI * 2);
    ctx.fillStyle = who.color;
    ctx.fill();
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 3;
    ctx.stroke();
    tx = x + 70;
  }
  ctx.font = '900 30px system-ui, -apple-system, sans-serif';
  outlined(ctx, fit(ctx, (PHASE_LINE[s.phase] ?? (() => ''))(s), w - (tx - x) - 70), tx, y + 34, { size: 30, color: '#ffffff', stroke: 'rgba(0,0,0,.4)', align: 'left', weight: 900 });
  let sub = s.log.at(-1) ?? '';
  if (s.phase === 'vote') sub = `${s.voted.length} of ${s.players.filter((p) => p.alive).length} have voted · ${s.squabble ? `Squabble ${s.squabble}/${s.squabbleMax}` : 'talk it over!'}`;
  if (s.phase === 'roles') sub = `${s.players.filter((p) => p.ready).length} of ${s.players.length} ready · ${s.foxes + 1} foxes are hiding in this coop`;
  if (s.phase === 'over') sub = s.why;
  if (s.phase === 'tally') sub = `${s.votes?.yes.length ?? 0} yes, ${s.votes?.no.length ?? 0} no`;
  if (s.phase === 'chaos') sub = 'Three failed votes in a row: the top card of the feed sack gets played';
  ctx.font = '600 19px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#ecc9a0';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(fit(ctx, sub, w - (tx - x) - 30), tx, y + 66);
  if (TIMED.has(s.phase)) {
    const frac = clamp01(s.left / (s.limit || 60));
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    roundRect(ctx, x + 18, y + h - 8, w - 36, 4, 2);
    ctx.fill();
    ctx.fillStyle = s.left <= 5 ? (Math.floor(now / 250) % 2 ? '#ff6b5e' : '#ffd23f') : who?.color ?? STRAW;
    roundRect(ctx, x + 18, y + h - 8, (w - 36) * frac, 4, 2);
    ctx.fill();
    outlined(ctx, `${Math.max(0, s.left)}`, x + w - 24, y + 36, { size: 30, color: s.left <= 5 ? '#ff8c8c' : '#ecc9a0', stroke: 'rgba(0,0,0,.4)', align: 'right', weight: 900 });
  }
  ctx.restore();
}

// "FOX IN THE HENHOUSE" painted on a plank, with a fox peeking over it.
function titleSign(ctx, now) {
  ctx.save();
  ctx.translate(1210, 88);
  ctx.rotate(-0.025);
  const peek = 0.5 + 0.5 * Math.sin(now / 1400);
  ctx.save();
  ctx.beginPath();
  ctx.rect(150, -120, 160, 100);
  ctx.clip();
  drawFox(ctx, 230, -36 + 26 * (1 - peek), 92, '#3fa7ff', { blink: now % 4000 < 150 });
  ctx.restore();
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  roundRect(ctx, -296, -34, 600, 80, 12);
  ctx.fill();
  const grd = ctx.createLinearGradient(0, -40, 0, 40);
  grd.addColorStop(0, '#d9b27a');
  grd.addColorStop(1, '#a7774a');
  ctx.fillStyle = grd;
  roundRect(ctx, -300, -40, 600, 78, 12);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = 'rgba(60,30,10,.6)';
  for (const nx of [-280, 280]) {
    ctx.beginPath();
    ctx.arc(nx, -1, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  outlined(ctx, 'FOX IN THE HENHOUSE', 0, 2, { size: 44, color: BARN, stroke: CREAM, font: SERIF, line: 6 });
  ctx.restore();
}

function nestBoard(ctx, s, now) {
  board(ctx, NEST, '#efdcae');
  outlined(ctx, 'THE NEST', NEST.x + 26, NEST.y + 32, { size: 26, color: '#8a5a12', stroke: CREAM, font: SERIF, align: 'left', line: 5 });
  outlined(ctx, `${s.eggsToWin} eggs: hens win`, NEST.x + NEST.w - 24, NEST.y + 32, { size: 19, color: '#6b4a2b', stroke: 'rgba(0,0,0,0)', align: 'right', weight: 800, line: 0 });
  const landing = flip?.card === 'egg' ? flip : null;
  for (let i = 0; i < s.eggsToWin; i++) {
    const p = nestSlot(i);
    drawNest(ctx, p.x, p.y + 30, 92, i + 2);
    const filled = i < s.eggs && !(landing && i === s.eggs - 1 && now < landing.at + 1900);
    if (filled) {
      const wob = i === s.eggs - 1 ? Math.sin(now / 220) * 0.04 * clamp01(1 - (now - (landing?.at ?? 0) - 1900) / 1500) : 0;
      ctx.save();
      ctx.translate(p.x, p.y + 4);
      ctx.rotate(wob);
      drawEgg(ctx, 0, 0, 62);
      ctx.restore();
    } else {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = '#6b4a2b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 4, 22, 30, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      if (i === s.eggsToWin - 1) outlined(ctx, 'WIN', p.x, p.y + 6, { size: 20, color: '#3f8a3a', stroke: CREAM, weight: 900, line: 4 });
    }
  }
}

function squabble(ctx, s, now) {
  board(ctx, SQ, '#d9c08e');
  outlined(ctx, 'SQUABBLE', SQ.x + SQ.w / 2, SQ.y + 30, { size: 17, color: '#8a2a20', stroke: CREAM, weight: 900, line: 4 });
  for (let i = 0; i < s.squabbleMax; i++) {
    const cx = SQ.x + SQ.w / 2;
    const cy = SQ.y + 78 + i * 46;
    const on = i < s.squabble;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 19, 0, Math.PI * 2);
    ctx.fillStyle = on ? '#b8323a' : 'rgba(80,50,30,.25)';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
    if (on) drawFeather(ctx, cx, cy, 30, '#fffaf0', -0.5 + Math.sin(now / 300 + i) * 0.15);
    else outlined(ctx, i === s.squabbleMax - 1 ? '!' : String(i + 1), cx, cy + 1, { size: 18, color: '#6b4a2b', stroke: 'rgba(0,0,0,0)', weight: 900, line: 0 });
  }
  if (s.squabble === s.squabbleMax - 1) {
    const k = 0.5 + 0.5 * Math.sin(now / 200);
    outlined(ctx, 'one more!', SQ.x + SQ.w / 2, SQ.y + SQ.h - 14, { size: 16, color: `rgba(184,50,58,${0.6 + 0.4 * k})`, stroke: CREAM, weight: 900, line: 3 });
  }
}

function fenceBoard(ctx, s, now) {
  board(ctx, FENCE, '#cfe0a8');
  outlined(ctx, 'THE FENCE', FENCE.x + 26, FENCE.y + 32, { size: 26, color: '#5a361d', stroke: CREAM, font: SERIF, align: 'left', line: 5 });
  outlined(ctx, `${s.tunnelsToWin} tunnels: foxes win`, FENCE.x + FENCE.w - 24, FENCE.y + 32, { size: 19, color: '#4a3a1b', stroke: 'rgba(0,0,0,0)', align: 'right', weight: 800, line: 0 });
  // Pickets.
  ctx.save();
  for (let x = FENCE.x + 22; x < FENCE.x + FENCE.w - 20; x += 29) {
    ctx.fillStyle = '#f3ead6';
    ctx.beginPath();
    ctx.moveTo(x, FENCE.y + 112);
    ctx.lineTo(x, FENCE.y + 62);
    ctx.lineTo(x + 10, FENCE.y + 52);
    ctx.lineTo(x + 20, FENCE.y + 62);
    ctx.lineTo(x + 20, FENCE.y + 112);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(26,20,32,.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.fillStyle = '#e6dcc4';
  ctx.fillRect(FENCE.x + 16, FENCE.y + 72, FENCE.w - 32, 9);
  ctx.fillRect(FENCE.x + 16, FENCE.y + 96, FENCE.w - 32, 9);
  // Soil.
  const sg = ctx.createLinearGradient(0, FENCE.y + 110, 0, FENCE.y + FENCE.h - 10);
  sg.addColorStop(0, '#7a4a2a');
  sg.addColorStop(1, '#4a2a16');
  ctx.fillStyle = sg;
  roundRect(ctx, FENCE.x + 12, FENCE.y + 110, FENCE.w - 24, FENCE.h - 122, 10);
  ctx.fill();
  ctx.restore();
  const landing = flip?.card === 'tunnel' ? flip : null;
  // The Boss Fox danger zone: from the third tunnel on.
  const lockX = (fenceSlot(s.bossLock - 1).x + fenceSlot(s.bossLock).x) / 2;
  ctx.save();
  ctx.strokeStyle = s.tunnels >= s.bossLock ? '#ff6b5e' : 'rgba(255,220,200,.5)';
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(lockX, FENCE.y + 46);
  ctx.lineTo(lockX, FENCE.y + FENCE.h - 14);
  ctx.stroke();
  ctx.restore();
  drawPower(ctx, 'boss', lockX, FENCE.y + 52, 34);
  for (let i = 0; i < s.tunnelsToWin; i++) {
    const p = fenceSlot(i);
    const filled = i < s.tunnels && !(landing && i === s.tunnels - 1 && now < landing.at + 1900);
    if (filled) {
      const fresh = i === s.tunnels - 1 ? 0.5 + 0.5 * Math.sin(now / 500) : 0.6;
      drawTunnel(ctx, p.x, p.y + 4, 98, { fresh });
      drawPaw(ctx, p.x - 30, p.y + 52, 14, 'rgba(20,10,5,.6)', -0.4);
      drawPaw(ctx, p.x + 26, p.y + 48, 14, 'rgba(20,10,5,.6)', 0.3);
    } else {
      const power = s.track[i];
      if (power) {
        drawPower(ctx, power, p.x, p.y + 10, 58);
        outlined(ctx, POWER_SHORT[power], p.x, p.y + 56, { size: 16, color: '#ffe8c2', stroke: INK, weight: 900, line: 4 });
      } else if (i === s.tunnelsToWin - 1) {
        drawFox(ctx, p.x, p.y + 6, 70, '#b8323a', { grin: true });
        outlined(ctx, 'WIN', p.x, p.y + 56, { size: 18, color: '#ffb38a', stroke: INK, weight: 900, line: 4 });
      } else {
        ctx.save();
        ctx.globalAlpha = 0.3;
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = '#e9d6ac';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 12, 34, 18, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  // The bury mark, on the fifth slot.
  const b = fenceSlot(s.buryFrom - 1);
  drawPower(ctx, 'bury', b.x + 44, b.y - 48, 30);
}

function sack(ctx, s, now) {
  // The feed sack (the draw pile), and the tossed cards beside it.
  ctx.save();
  ctx.translate(SACK.x, SACK.y);
  const sway = Math.sin(now / 900) * 0.02;
  ctx.rotate(sway);
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath();
  ctx.ellipse(4, 54, 58, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-42, -30);
  ctx.quadraticCurveTo(-64, 50, 0, 54);
  ctx.quadraticCurveTo(64, 50, 42, -30);
  ctx.quadraticCurveTo(0, -18, -42, -30);
  const grd = ctx.createLinearGradient(0, -40, 0, 54);
  grd.addColorStop(0, '#d8b77c');
  grd.addColorStop(1, '#9a7442');
  ctx.fillStyle = grd;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-40, -30);
  ctx.lineTo(-26, -52);
  ctx.lineTo(0, -40);
  ctx.lineTo(26, -52);
  ctx.lineTo(40, -30);
  ctx.fillStyle = '#c9a66b';
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#7a5a22';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-36, -28);
  ctx.quadraticCurveTo(0, -18, 36, -28);
  ctx.stroke();
  outlined(ctx, String(s.deck), 0, 14, { size: 30, color: CREAM, stroke: INK, font: SERIF, line: 6 });
  ctx.restore();
  outlined(ctx, 'feed sack', SACK.x, SACK.y + 72, { size: 15, color: '#ecc9a0', stroke: 'rgba(0,0,0,.6)', weight: 800 });
  const n = Math.min(4, s.discard);
  for (let i = 0; i < n; i++) drawBack(ctx, TOSS.x + i * 2, TOSS.y - i * 2, 48, 68, { rot: (i % 2 ? 0.12 : -0.1) });
  if (!n) {
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = 'rgba(236,201,160,.4)';
    ctx.lineWidth = 2;
    roundRect(ctx, TOSS.x - 24, TOSS.y - 34, 48, 68, 8);
    ctx.stroke();
    ctx.restore();
  }
  outlined(ctx, `tossed ${s.discard}`, TOSS.x, SACK.y + 72, { size: 15, color: '#ecc9a0', stroke: 'rgba(0,0,0,.6)', weight: 800 });
}

// The record: one ticket per round that played (or buried) a card, newest on the right.
function record(ctx, s, now) {
  ctx.save();
  ctx.fillStyle = 'rgba(30,14,8,.55)';
  roundRect(ctx, REC.x, REC.y, REC.w, REC.h, 16);
  ctx.fill();
  const list = s.history.slice(-6);
  if (!list.length) {
    outlined(ctx, 'The coop record: every round\'s Rooster, Keeper, card, and what they claimed', REC.x + REC.w / 2, REC.y + REC.h / 2, { size: 20, color: 'rgba(236,201,160,.7)', stroke: 'rgba(0,0,0,0)', weight: 700, line: 0 });
    ctx.restore();
    return;
  }
  const tw = 196;
  const over = s.phase === 'over';
  list.forEach((h, k) => {
    const x = REC.x + 10 + k * (tw + 6);
    const y = REC.y + 8;
    const fresh = clamp01((now - (flip && h === s.history.at(-1) ? flip.at + 1900 : -1e9)) / 400);
    ctx.save();
    ctx.globalAlpha = h === s.history.at(-1) && flip ? fresh : 1;
    ctx.fillStyle = '#f3e3bd';
    roundRect(ctx, x, y, tw, REC.h - 16, 10);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    outlined(ctx, `#${h.n}`, x + 12, y + 18, { size: 16, color: '#6b4a2b', stroke: 'rgba(0,0,0,0)', align: 'left', weight: 900, line: 0 });
    // Result.
    const rx = x + tw - 30;
    const ry = y + 30;
    if (h.result === 'egg') drawEgg(ctx, rx, ry, 40);
    else if (h.result === 'tunnel') drawTunnel(ctx, rx, ry, 52);
    else if (h.result === 'chaos') {
      if (h.card === 'egg') drawEgg(ctx, rx, ry, 34);
      else drawTunnel(ctx, rx, ry, 44);
    } else drawPower(ctx, 'bury', rx, ry, 40);
    if (h.result === 'chaos') {
      outlined(ctx, 'CHAOS', x + 70, y + 54, { size: 26, color: '#b8323a', stroke: CREAM, weight: 900, font: SERIF, line: 4 });
      outlined(ctx, 'top card played', x + 70, y + 80, { size: 14, color: '#6b4a2b', stroke: 'rgba(0,0,0,0)', weight: 700, line: 0 });
    } else {
      line(ctx, s, h, 'rooster', h.rooster, x + 10, y + 46, over);
      line(ctx, s, h, 'keeper', h.keeper, x + 10, y + 76, over);
    }
    ctx.restore();
  });
  ctx.restore();
}

function line(ctx, s, h, role, id, x, y, over) {
  const p = s.players.find((q) => q.id === id);
  if (role === 'rooster') drawCrown(ctx, x + 10, y, 20);
  else drawKey(ctx, x + 10, y, 22, -0.4);
  ctx.font = '800 15px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = p ? darken(p.color, 0.35) : INK;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(fit(ctx, p?.name ?? '?', 76), x + 24, y);
  const c = h.claims?.[id];
  const of = role === 'rooster' ? 3 : 2;
  const cx = x + 112;
  if (c === undefined) {
    outlined(ctx, '…', cx + 20, y - 2, { size: 16, color: '#9a7a5a', stroke: 'rgba(0,0,0,0)', weight: 900, line: 0 });
  } else if (c === 'quiet') {
    outlined(ctx, 'quiet', cx + 4, y, { size: 13, color: '#9a7a5a', stroke: 'rgba(0,0,0,0)', weight: 800, align: 'left', line: 0 });
  } else {
    for (let i = 0; i < of; i++) {
      if (i < c) drawEgg(ctx, cx + 6 + i * 20, y, 19);
      else drawTunnel(ctx, cx + 6 + i * 20, y + 1, 24);
    }
  }
  // At the end, the truth: a tick for an honest claim, a cross for a fib.
  if (over && h.truth && typeof c === 'number') {
    const cards = role === 'rooster' ? h.truth.drew : h.truth.passed;
    const real = (cards ?? []).filter((k) => k === 'egg').length;
    const honest = real === c;
    outlined(ctx, honest ? '✓' : '✗', x + 184, y, { size: 18, color: honest ? '#3f8a3a' : '#d6423a', stroke: CREAM, weight: 900, line: 3 });
  }
}

// ---- The coop -------------------------------------------------------------------------------

function perch(ctx, s, now) {
  const revealing = s.phase === 'over' && now >= revealAt;
  s.players.forEach((p, i) => {
    const x = seatX(s, i);
    const y = PERCH_Y - HEN * 0.5;
    const isRooster = s.rooster === p.id && s.phase !== 'roles' && s.phase !== 'over';
    const isKeeper = (s.keeper ?? s.nominee) === p.id && s.phase !== 'nominate' && s.phase !== 'roles' && s.phase !== 'over';
    const seed = [...p.id].reduce((a, c) => a + c.charCodeAt(0), 0);
    const blink = (now + seed * 377) % 3700 < 140;
    if (!p.alive) {
      if (chaseAnim?.id === p.id && now - chaseAnim.at < 1400) {
        // Running off, stage left, flapping.
        const t = (now - chaseAnim.at) / 1400;
        const hx = x - ease(t) * 900;
        drawHen(ctx, hx, y - Math.abs(Math.sin(t * 20)) * 30, HEN, p.color, { flip: true, worried: true, bob: Math.sin(t * 30) });
      }
      // Feathers where they stood.
      ctx.save();
      ctx.globalAlpha = 0.85;
      drawFeather(ctx, x - 18, PERCH_Y - 6, 34, '#fffaf0', -1.2);
      drawFeather(ctx, x + 14, PERCH_Y - 10, 28, '#efe2c4', 1.1);
      ctx.restore();
      if (revealing && p.role && p.role !== 'hen') drawFox(ctx, x, y + 10, HEN * 0.8, p.color, { boss: p.role === 'boss', grin: true });
      nameTag(ctx, p, x, 0.5, revealing ? roleNote(p) : 'chased off');
      return;
    }
    // Step forward when in the government.
    const lift = isRooster || isKeeper ? 10 : 0;
    const hop = isRooster && now - roosterAt < 600 ? Math.sin(((now - roosterAt) / 600) * Math.PI) * 24 : 0;
    const flipX = x > 800;
    ctx.save();
    ctx.globalAlpha = p.connected ? 1 : 0.5;
    if (isRooster || isKeeper) {
      ctx.save();
      const glow = ctx.createRadialGradient(x, y, 10, x, y, 110);
      glow.addColorStop(0, `${p.color}88`);
      glow.addColorStop(1, `${p.color}00`);
      ctx.fillStyle = glow;
      ctx.fillRect(x - 110, y - 110, 220, 220);
      ctx.restore();
    }
    if (revealing && p.role && p.role !== 'hen') {
      const t = clamp01((now - revealAt) / 500);
      if (t < 1 && Math.random() < 0.3) fx.burst(x, y, 4, { colors: ['#e6d6c0', '#c9b8a0'], kind: 'smoke', speed: [20, 80], life: [0.6, 1.2], size: [14, 24], gravity: -40 });
      drawFox(ctx, x, y - lift + 4, HEN * 1.02, p.color, { boss: p.role === 'boss', grin: true, flip: flipX, blink });
    } else {
      const bob = s.phase === 'vote' && !s.voted.includes(p.id) ? Math.sin(now / 260 + seed) : 0;
      drawHen(ctx, x, y - lift - hop, HEN, p.color, { blink, flip: flipX, bob, worried: p.id === s.view?.target && s.phase === 'view' });
    }
    ctx.restore();
    // Badges above the head.
    const top = y - HEN * 0.62 - lift - hop;
    if (isRooster) drawCrown(ctx, x, top - 4 + Math.sin(now / 400) * 3, 54);
    if (s.phase === 'nominate' && s.rooster === p.id) outlined(ctx, 'picking…', x, top - 44, { size: 18, color: '#ffe8c2', stroke: INK, weight: 900, line: 4 });
    if (isKeeper || ((s.phase === 'vote' || s.phase === 'tally') && s.nominee === p.id)) {
      drawKey(ctx, x + (isRooster ? 40 : 0), top - (isRooster ? 0 : 4) + Math.sin(now / 380) * 3, 58, -0.35);
      if (s.phase === 'vote') outlined(ctx, 'Keeper?', x, top - 40, { size: 18, color: '#ffe8c2', stroke: INK, weight: 900, line: 4 });
    }
    if (s.phase === 'vote' && s.voted.includes(p.id)) {
      // A sign held face down until the tally.
      ctx.save();
      ctx.translate(x + (flipX ? -54 : 54), y - 20);
      ctx.fillStyle = '#a77b4f';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      roundRect(ctx, -20, -16, 40, 28, 5);
      ctx.fill();
      ctx.stroke();
      outlined(ctx, '✓', 0, -2, { size: 18, color: CREAM, stroke: INK, line: 3 });
      ctx.restore();
    }
    if (s.phase === 'tally' && s.votes) {
      const yes = s.votes.yes.includes(p.id);
      const no = s.votes.no.includes(p.id);
      if (yes || no) {
        const k = easeBack(clamp01((now - tallyAt) / 400 - (i * 0.06)));
        ctx.save();
        ctx.translate(x + (flipX ? -50 : 50), y - 10);
        ctx.scale(k, k);
        drawVoteSign(ctx, 0, 0, 78, yes, flipX ? 0.1 : -0.1);
        ctx.restore();
      }
    }
    if (s.phase === 'roles') {
      if (p.ready) outlined(ctx, '✓', x + 46, y - 50, { size: 34, color: '#7ee08a', stroke: INK, line: 5 });
      else drawBack(ctx, x + 46, y - 46 + Math.sin(now / 300 + seed) * 4, 34, 48, { rot: 0.15 });
    }
    if (sniffAnim?.id === p.id && s.phase === 'view') {
      const t = (now - sniffAnim.at) / 1000;
      drawPower(ctx, 'sniff', x + Math.sin(t * 6) * 26, top - 30, 54);
    }
    nameTag(ctx, p, x, 1, revealing ? roleNote(p) : p.cleared ? 'not the Boss' : !p.connected ? 'away' : null);
  });
}

const roleNote = (p) => (p.role === 'boss' ? 'BOSS FOX' : p.role === 'fox' ? 'fox' : 'hen');

function nameTag(ctx, p, x, alpha, note) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '900 21px system-ui, -apple-system, sans-serif';
  const label = fit(ctx, p.name, 150);
  const w = Math.max(96, ctx.measureText(label).width + 26);
  const h = note ? 50 : 32;
  const y = PERCH_Y + 26;
  ctx.fillStyle = 'rgba(30,14,8,.88)';
  roundRect(ctx, x - w / 2, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = p.color;
  ctx.lineWidth = 3;
  ctx.stroke();
  outlined(ctx, label, x, y + 17, { size: 21, color: '#ffffff', stroke: 'rgba(0,0,0,.5)', weight: 900, line: 3 });
  if (note) {
    const fox = note === 'fox' || note === 'BOSS FOX';
    outlined(ctx, note, x, y + 37, { size: 15, color: fox ? '#ffb38a' : note === 'hen' ? '#fff1b8' : '#ecc9a0', stroke: 'rgba(0,0,0,.5)', weight: 900, line: 2 });
  }
  ctx.restore();
}

// ---- Shows -------------------------------------------------------------------------------------

function drawFlights(ctx, s, now) {
  const done = [];
  for (const f of flights) {
    const t = (now - f.at) / f.dur;
    if (t < 0) continue;
    if (t >= 1) {
      done.push(f);
      continue;
    }
    const e = ease(t);
    const x = f.from.x + (f.to.x - f.from.x) * e;
    const y = f.from.y + (f.to.y - f.from.y) * e - Math.sin(t * Math.PI) * (f.hop ?? 100);
    const k = f.k0 + (f.k1 - f.k0) * e;
    drawBack(ctx, x, y, CW * k, CH * k, { rot: (1 - e) * (f.spin ?? 0.25) });
  }
  for (const f of done) f.onLand?.();
  flights = flights.filter((f) => !done.includes(f));
  // Cards held above the Rooster or Keeper while they decide.
  if (s.cardsWith && !flights.length) {
    const who = s.cardsWith === 'rooster' ? s.rooster : s.keeper;
    const at = above(s, who, 160);
    const n = s.cardsHeld;
    for (let i = 0; i < n; i++) drawBack(ctx, at.x + (i - (n - 1) / 2) * 34, at.y + Math.sin(now / 400 + i) * 3, CW * 0.42, CH * 0.42, { rot: (i - (n - 1) / 2) * 0.12 });
  }
}

// The played card: flies to the middle, turns over big, then drops onto its board.
function drawFlip(ctx, s, now) {
  if (!flip) return;
  const t = (now - flip.at) / 1000;
  if (t < 0) return;
  if (t > 2.4) {
    flip = null;
    return;
  }
  const egg = flip.card === 'egg';
  const slot = egg ? nestSlot(Math.max(0, s.eggs - 1)) : fenceSlot(Math.max(0, s.tunnels - 1));
  let x;
  let y;
  let k;
  if (t < 0.5) {
    const e = ease(t / 0.5);
    x = flip.from.x + (CENTER.x - flip.from.x) * e;
    y = flip.from.y + (CENTER.y - flip.from.y) * e - Math.sin(e * Math.PI) * 80;
    k = 0.42 + 0.78 * e;
  } else if (t < 1.6) {
    x = CENTER.x;
    y = CENTER.y;
    k = 1.2;
  } else {
    const e = ease((t - 1.6) / 0.3);
    x = CENTER.x + (slot.x - CENTER.x) * e;
    y = CENTER.y + (slot.y - CENTER.y) * e;
    k = 1.2 - 0.85 * e;
    if (t >= 1.9) {
      if (!flip.landed) {
        flip.landed = true;
        fx.burst(slot.x, slot.y, 26, egg
          ? { colors: ['#fff1b8', '#ffd23f', CREAM], kind: 'spark', speed: [120, 360], life: [0.4, 0.8], size: [3, 6] }
          : { colors: ['#7a4a2a', '#5a361d', '#9a6a3e'], kind: 'dot', speed: [120, 380], life: [0.5, 1], size: [3, 7], gravity: 600 });
      }
      return;
    }
  }
  // Turn over at 0.5–0.8 s.
  const turn = clamp01((t - 0.5) / 0.3);
  const sx = Math.abs(Math.cos(turn * Math.PI));
  ctx.save();
  if (t >= 0.5 && t < 1.6) {
    ctx.fillStyle = `rgba(10,4,2,${0.45 * clamp01((t - 0.5) * 4) * clamp01((1.6 - t) * 4)})`;
    ctx.fillRect(0, 0, 1600, 900);
  }
  ctx.translate(x, y);
  ctx.scale(Math.max(0.02, sx), 1);
  if (turn < 0.5) drawBack(ctx, 0, 0, CW * k, CH * k);
  else drawCard(ctx, flip.card, 0, 0, CW * k, CH * k, { glow: t > 0.8 && t < 1.6 ? (egg ? '#ffe08a' : '#ff8a5a') : null });
  ctx.restore();
  if (turn >= 1 && t < 1.6 && !flip.burst) {
    flip.burst = true;
    fx.burst(CENTER.x, CENTER.y, 30, { colors: egg ? ['#fff1b8', '#ffd23f', CREAM] : ['#ff8a5a', '#7a4a2a', '#ffd23f'], kind: egg ? 'confetti' : 'spark', speed: [150, 450], life: [0.5, 1], size: [4, 8] });
  }
}

function drawBubbles(ctx, s, now) {
  for (const [id, b] of bubbles) {
    const t = (now - b.at) / 1000;
    if (t > 5) {
      bubbles.delete(id);
      continue;
    }
    const p = seatOf(s, id);
    const k = easeBack(clamp01(t / 0.3)) * (t > 4.6 ? (5 - t) / 0.4 : 1);
    const w = 40 + b.of * 30;
    ctx.save();
    ctx.translate(p.x, p.y - 150);
    ctx.scale(k, k);
    ctx.fillStyle = '#fffaf0';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    roundRect(ctx, -w / 2, -30, w, 56, 18);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-8, 25);
    ctx.lineTo(0, 44);
    ctx.lineTo(10, 25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(-10, 22, 22, 5);
    for (let i = 0; i < b.of; i++) {
      const ix = (i - (b.of - 1) / 2) * 30;
      if (i < b.value) drawEgg(ctx, ix, -2, 30);
      else drawTunnel(ctx, ix, 0, 36);
    }
    ctx.restore();
  }
}

function rolesSign(ctx, s, now) {
  const t = now / 1000;
  ctx.save();
  ctx.translate(800, 470);
  ctx.rotate(Math.sin(t) * 0.01);
  ctx.font = `900 40px ${SERIF}`;
  ribbon(ctx, 0, 0, 760, 70, BARN);
  outlined(ctx, 'Peek at your secret card!', 0, 2, { size: 40, color: CREAM, stroke: INK, font: SERIF, line: 7 });
  ctx.restore();
}

function drawBanner(ctx, now) {
  if (!banner) return;
  const t = (now - banner.at) / banner.dur;
  if (t >= 1) return void (banner = null);
  const pop = easeBack(clamp01((now - banner.at) / 260));
  ctx.save();
  ctx.globalAlpha = t > 0.85 ? (1 - t) / 0.15 : 1;
  ctx.translate(800, 450);
  ctx.scale(pop, pop);
  ctx.font = `900 52px ${SERIF}`;
  const w = Math.max(320, ctx.measureText(banner.text).width + 90);
  ribbon(ctx, 0, 0, w, 80, banner.color);
  outlined(ctx, banner.text, 0, 2, { size: 52, color: CREAM, stroke: INK, font: SERIF, line: 8 });
  if (banner.sub) {
    ctx.font = '800 26px system-ui, -apple-system, sans-serif';
    const sw = Math.min(1200, ctx.measureText(banner.sub).width + 40);
    ctx.fillStyle = 'rgba(30,14,8,.88)';
    roundRect(ctx, -sw / 2, 52, sw, 42, 21);
    ctx.fill();
    outlined(ctx, fit(ctx, banner.sub, sw - 30), 0, 74, { size: 26, color: '#ffffff', stroke: INK, weight: 800, line: 5 });
  }
  ctx.restore();
}

function winner(ctx, s, now) {
  const t = (now - revealAt) / 1000;
  if (t < 3.2) return;
  const hens = s.winner === 'hens';
  const k = easeBack(clamp01((t - 3.2) / 0.4));
  if (Math.random() < 0.3) fx.burst(rnd(100, 1500), -20, 6, { colors: hens ? ['#fff1b8', '#ffd23f', CREAM, '#7ee08a'] : ['#e8732e', '#b8323a', '#3a2418', CREAM], kind: 'confetti', speed: [40, 160], angle: Math.PI / 2, spread: 1, life: [2.5, 4], size: [5, 9], gravity: 120, drag: 0.97 });
  ctx.save();
  ctx.translate(800, 290);
  ctx.scale(k, k);
  ctx.fillStyle = 'rgba(30,14,8,.8)';
  roundRect(ctx, -460, -110, 920, 210, 26);
  ctx.fill();
  ctx.strokeStyle = hens ? '#ffd23f' : '#e8732e';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.font = `900 64px ${SERIF}`;
  const str = hens ? 'The hens win!' : 'The foxes win!';
  ribbon(ctx, 0, -40, Math.max(520, ctx.measureText(str).width + 120), 100, hens ? '#3f8a3a' : '#c2481e');
  outlined(ctx, str, 0, -36, { size: 64, color: CREAM, stroke: INK, font: SERIF, line: 10 });
  ctx.font = '800 26px system-ui, -apple-system, sans-serif';
  outlined(ctx, fit(ctx, s.why, 860), 0, 50, { size: 26, color: '#ffe8c2', stroke: INK, weight: 800, line: 5 });
  if (hens) {
    for (let i = 0; i < 3; i++) drawEgg(ctx, -380 + i * 30, -40, 40, { gold: true });
  } else {
    drawFox(ctx, -370, -30, 110, '#f2c14e', { boss: true, grin: true });
  }
  ctx.restore();
}
