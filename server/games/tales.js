// Tall Tales: a bluffing trivia game for 3–10. The TV shows a strange-but-true fact with a word
// missing. Everyone types a fake answer on their phone that sounds true; then all the fakes go up
// next to the real answer, and everyone picks the one they believe. Points for finding the truth,
// and for every player your fake fools.
//
// A game is 7 facts: three in round 1, three in round 2 (points doubled), and a final fact
// (points tripled). Per fact:
//   write  — type a fake (or tap "Fake it for me" to get one). Typing the real answer, or something
//            close enough to count, is refused and the player is asked for another.
//   pick   — every fake and the truth, shuffled. You can't pick your own fake.
//   reveal — the fakes people fell for, one at a time (least picked first), then the truth.
//   scores — the standings.
// Scoring (× round): finding the truth 1000; each player who picked your fake 500 (shared by
// everyone who wrote the same fake). Picking a house fake (one the game added) costs nothing.
// Facts don't repeat until the whole bank has been used (per server run).
// Bots write a house fake and find the truth about a third of the time.

import { FACTS } from './tales-facts.js';

const QUESTIONS = [1, 1, 1, 2, 2, 2, 3]; // points multiplier for each fact
import { phoneMode } from './phone-mode.js';

const T = { round: 4, write: 60, pick: 30, scores: 7 };
const STEP_S = 4; // each fake in the reveal
const TRUTH_S = 5.5; // the truth at the end of the reveal
const MAX_FAKE = 40;
const MIN_FAKES = 4; // house fakes fill the board up to this many fakes
const PTS = { truth: 1000, fooled: 500 };

let pile = [];
function drawFact() {
  if (!pile.length) pile = shuffle(FACTS.map((f, i) => i));
  return FACTS[pile.pop()];
}

// ---- Matching what people type ------------------------------------------------------------------

const NUMBERS = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
const TENS = { thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100 };

/** A loose form of an answer for comparing: lowercase, no accents or punctuation, no "a/the", singular, digits. */
export function normalize(s) {
  let t = String(s ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/(\d),(\d)/g, '$1$2')
    .replace(/(\d)\.(\d)/g, '$1point$2')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const words = t.split(' ').filter(Boolean).map((w) => {
    const n = NUMBERS.indexOf(w);
    if (n >= 0) return String(n);
    if (TENS[w]) return String(TENS[w]);
    if (w.length > 3 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
    if (w.length > 4 && /(ches|shes|xes|sses|oes)$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) return w.slice(0, -1);
    return w;
  });
  while (words.length > 1 && ['a', 'an', 'the', 'some', 'his', 'her', 'their', 'its'].includes(words[0])) words.shift();
  // "forty five" → "40 5" → "45"
  const out = [];
  for (const w of words) {
    const prev = out[out.length - 1];
    if (/^\d0$/.test(prev ?? '') && /^[1-9]$/.test(w)) out[out.length - 1] = String(Number(prev) + Number(w));
    else if (w === '100' && /^[1-9]$/.test(prev ?? '')) out[out.length - 1] = String(Number(prev) * 100); // "three hundred"
    else out.push(w);
  }
  return out.join(' ');
}

function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return d[b.length];
}

/** Would this fake give the game away? The same answer, a typo of it, or the answer with words around it. */
export function isTruth(fake, fact) {
  const f = normalize(fake);
  if (!f) return false;
  const squash = (s) => s.replace(/ /g, '');
  return fact.accept.some((a) => {
    const t = normalize(a);
    if (!t) return false;
    if (f === t || squash(f) === squash(t)) return true;
    if (t.length >= 5 && editDistance(squash(f), squash(t)) <= 1) return true;
    if (t.length >= 4 && ` ${f} `.includes(` ${t} `)) return true;
    return false;
  });
}

/** Same fake as another one already in (so the two players share it). */
const sameFake = (a, b) => normalize(a) === normalize(b);

/** Tidy what a player typed: one line, no runs of spaces, capped. */
function tidy(text) {
  return String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_FAKE);
}

export default {
  id: 'tales',
  title: 'Tall Tales',
  tab: 'board',
  icon: '🤥',
  description: 'Strange but true facts with a word missing. Write a fake that fools your friends, then find the truth.',
  minPlayers: 3,
  maxPlayers: 10,
  controller: { type: 'screens' },
  // How to play, shown on the TV at the start (host can skip). Drawn by drawRules in public/tv/games/tales.js.
  rules: [
    { art: 'fact', title: 'A strange but true fact', text: "Each question is a real fact with a piece missing. Nobody is expected to know it. That's the fun." },
    { art: 'fake', title: 'Write a fake answer', text: "On your phone, type something that sounds true, to fool everyone else. If you type the real answer by accident, you'll be asked for another." },
    { art: 'pick', title: 'Find the truth', text: 'All the answers go up together. Pick the one you think is real. You can\'t pick your own.' },
    { art: 'score', title: 'Points', text: '1,000 for finding the truth, and 500 for every player your fake fools. Round 2 is worth double, and the final fact triple.' },
  ],

  create({ players }) {
    const roster = [...players.values()].filter((p) => p.connected).map((p) => p.id);
    const score = new Map(roster.map((id) => [id, 0]));
    const name = (id) => players.get(id)?.name ?? '?';
    const color = (id) => players.get(id)?.color ?? '#888';
    const isBot = (id) => !!players.get(id)?.bot;
    const connected = (id) => !!players.get(id)?.connected;

    let clock = 0;
    let acc = 0;
    const st = {
      q: -1, // index into QUESTIONS
      phase: 'round', // round → (write → pick → reveal → scores) × facts, with a 'round' card before rounds
      left: 0,
      seq: 0,
      fact: null,
      upcoming: null, // the next fact, drawn one early
      fakes: [], // { id, text, authors: [ids], house: bool }
      fakeOf: new Map(), // player -> fake id
      error: new Map(), // player -> why their last fake was refused
      options: [], // shuffled ids of the fakes + 'truth' for the pick
      picks: new Map(), // player -> option id
      reveal: [], // steps: { id, text, house, authors, pickers, pts, truth? }
      step: 0, // reveal step showing
      stepLeft: 0,
      gained: new Map(), // player -> points this fact
      over: false,
    };
    const mult = () => QUESTIONS[st.q] ?? 1;
    const roundNo = () => (mult() === 1 ? 1 : mult() === 2 ? 2 : 3);

    function setPhase(phase) {
      st.phase = phase;
      st.left = T[phase] ?? 0;
      st.seq++;
      scheduleBots();
    }

    function nextFact() {
      st.q++;
      if (st.q >= QUESTIONS.length) {
        st.over = true;
        return;
      }
      st.fact = st.upcoming ?? drawFact();
      st.upcoming = st.q + 1 < QUESTIONS.length ? drawFact() : null; // drawn early so the TV can make its narration
      st.fakes = [];
      st.fakeOf = new Map();
      st.error = new Map();
      st.options = [];
      st.picks = new Map();
      st.reveal = [];
      st.step = 0;
      st.gained = new Map();
      // A card for each new round (before the first, fourth and last fact).
      if (st.q === 0 || QUESTIONS[st.q] !== QUESTIONS[st.q - 1]) setPhase('round');
      else setPhase('write');
    }

    let fakeSeq = 0;
    /** Returns an error string, or null when the fake is in. */
    function submitFake(id, raw) {
      const text = tidy(raw);
      if (!text) return 'Type something first.';
      if (isTruth(text, st.fact)) return "That's actually the truth! Write a fake one instead.";
      if (sameFake(text, st.fact.text)) return 'Try something shorter.';
      // Changing your fake: leave the old one.
      dropFake(id);
      const twin = st.fakes.find((f) => !f.house && sameFake(f.text, text));
      if (twin) twin.authors.push(id);
      else st.fakes.push({ id: `f${++fakeSeq}`, text, authors: [id], house: false }); // ids never reused, even after a changed fake is dropped
      st.fakeOf.set(id, (twin ?? st.fakes[st.fakes.length - 1]).id);
      st.error.delete(id);
      return null;
    }

    function dropFake(id) {
      const old = st.fakes.find((f) => f.id === st.fakeOf.get(id));
      if (!old) return;
      old.authors = old.authors.filter((a) => a !== id);
      if (!old.authors.length) st.fakes = st.fakes.filter((f) => f !== old);
      st.fakeOf.delete(id);
    }

    /** A house fake, one nobody has used yet this fact if possible (for "Fake it for me", bots and filling up). */
    function spareHouseFake() {
      const used = (t) => st.fakes.some((f) => sameFake(f.text, t));
      const ok = st.fact.house.filter((h) => !isTruth(h, st.fact));
      // All used up (a big group): share one, the two writers split what it earns.
      return shuffle(ok.filter((h) => !used(h)))[0] ?? shuffle([...ok])[0] ?? null;
    }

    function startPick() {
      while (st.fakes.length < MIN_FAKES) {
        const h = spareHouseFake();
        if (!h || st.fakes.some((f) => sameFake(f.text, h))) break;
        st.fakes.push({ id: `h${st.fakes.length + 1}`, text: h, authors: [], house: true });
      }
      st.options = shuffle([...st.fakes.map((f) => f.id), 'truth']);
      setPhase('pick');
    }

    function finishPick() {
      const m = mult();
      const add = (id, pts) => {
        score.set(id, score.get(id) + pts);
        st.gained.set(id, (st.gained.get(id) ?? 0) + pts);
      };
      const pickersOf = (opt) => roster.filter((id) => st.picks.get(id) === opt);
      const steps = [];
      for (const f of st.fakes) {
        const pickers = pickersOf(f.id);
        if (!pickers.length) continue;
        const each = f.authors.length ? Math.round((PTS.fooled * m * pickers.length) / f.authors.length / 10) * 10 : 0;
        for (const a of f.authors) add(a, each);
        steps.push({ id: f.id, text: f.text, house: f.house, authors: [...f.authors], pickers, pts: each });
      }
      // Fewest pickers first, so the biggest fool-fest lands just before the truth.
      steps.sort((a, b) => a.pickers.length - b.pickers.length);
      const finders = pickersOf('truth');
      for (const id of finders) add(id, PTS.truth * m);
      steps.push({ id: 'truth', text: st.fact.answer, truth: true, authors: [], pickers: finders, pts: PTS.truth * m });
      st.reveal = steps;
      st.step = 0;
      st.stepLeft = steps[0].truth ? TRUTH_S : STEP_S;
      setPhase('reveal');
    }

    // ---- Bots ---------------------------------------------------------------------
    const botAt = new Map();
    function scheduleBots() {
      const range = { write: [4, 20], pick: [3, 14] }[st.phase];
      for (const id of roster) if (isBot(id)) botAt.set(id, range ? clock + range[0] + Math.random() * (range[1] - range[0]) : Infinity);
    }
    function botThink() {
      for (const id of roster) {
        if (!isBot(id) || clock < (botAt.get(id) ?? Infinity)) continue;
        botAt.set(id, Infinity);
        if (st.phase === 'write' && !st.fakeOf.has(id)) {
          const h = spareHouseFake();
          if (h) submitFake(id, h);
        } else if (st.phase === 'pick' && !st.picks.has(id)) {
          const can = st.options.filter((o) => o !== st.fakeOf.get(id));
          // Humans' fakes are a bit more tempting than the house's.
          const weights = can.map((o) => (o === 'truth' ? 0.34 * can.length : st.fakes.find((f) => f.id === o)?.house ? 0.8 : 1.2));
          let r = Math.random() * weights.reduce((a, b) => a + b, 0);
          const pick = can.find((o, i) => (r -= weights[i]) < 0) ?? can[0];
          st.picks.set(id, pick);
        }
      }
    }

    // ---- Phone screens ------------------------------------------------------------
    const headOf = () => (mult() === 3 ? 'Final fact' : `Fact ${st.q + 1} of ${QUESTIONS.length}`);
    const factLine = () => st.fact.text.replace('___', '_____');
    const multNote = () => (mult() === 1 ? '' : mult() === 2 ? ' · Double points' : ' · Triple points');

    function screenFor(id) {
      if (!score.has(id)) return { title: 'Game in progress', lines: ['You can join the next game. Watch the TV!'] };
      const timer = st.left > 0 ? { left: st.left, limit: T[st.phase] } : undefined;
      // Points are added when picking ends, but the TV stamps them in during the reveal: until the
      // truth comes up, show the score from before this fact so the phone can't spoil it.
      const spoiler = st.phase === 'reveal' && !st.reveal[st.step]?.truth;
      const shown = score.get(id) - (spoiler ? (st.gained.get(id) ?? 0) : 0);
      const footer = `${headOf()}${multNote()} · Your score ${shown.toLocaleString('en-US')}`;

      if (st.phase === 'round') {
        return {
          title: mult() === 1 ? 'Round 1' : mult() === 2 ? 'Round 2' : 'The final fact',
          lines: [mult() === 1 ? 'Get ready to fib!' : mult() === 2 ? 'Everything is worth double now.' : 'Triple points. Anyone can still win!'],
          footer,
        };
      }

      if (st.phase === 'write') {
        const mine = st.fakes.find((f) => f.id === st.fakeOf.get(id));
        const err = st.error.get(id);
        if (mine) {
          const waiting = roster.filter((g) => connected(g) && !st.fakeOf.has(g)).length;
          return {
            title: 'Fake sent',
            lines: [factLine()],
            cards: [{ label: mine.text, sub: 'Your fake. Type again to change it.', color: color(id), art: 'pencil', artColor: color(id) }],
            input: { key: 'fake', placeholder: 'Change your fake', maxLength: MAX_FAKE, submitLabel: 'Change' },
            footer: waiting ? `Waiting for ${waiting} more…` : footer,
            timer,
          };
        }
        return {
          title: 'Write a fake answer',
          lines: [factLine(), 'Make it sound true, to fool everyone else.', ...(err ? [`⚠ ${err}`] : [])],
          input: { key: 'fake', placeholder: 'Your fake answer', maxLength: MAX_FAKE, submitLabel: 'Send' },
          actions: [{ key: 'auto', label: 'Stuck? Fake it for me', style: 'secondary' }],
          footer,
          timer,
        };
      }

      if (st.phase === 'pick') {
        const mine = st.fakeOf.get(id);
        const picked = st.picks.get(id) ?? null;
        return {
          title: picked ? 'Locked in' : 'Find the truth',
          lines: [factLine(), picked ? 'You can change your pick until time runs out.' : 'Which answer is real?'],
          choose: {
            key: 'pick',
            selected: picked,
            options: st.options.map((o) => {
              const text = o === 'truth' ? st.fact.answer : st.fakes.find((f) => f.id === o)?.text ?? '';
              return o === mine ? { id: o, label: text, sub: 'Your fake', disabled: true } : { id: o, label: text };
            }),
          },
          footer,
          timer,
        };
      }

      if (st.phase === 'reveal' && !st.reveal[st.step]?.truth) {
        // No spoilers: the TV is revealing the fakes one by one.
        const mine = st.fakes.find((f) => f.id === st.fakeOf.get(id));
        return { title: 'Eyes on the TV!', lines: [factLine(), mine ? `Your fake: “${mine.text}”` : 'Who fell for what?'], footer };
      }

      if (st.phase === 'reveal') {
        const pick = st.picks.get(id);
        const gained = st.gained.get(id) ?? 0;
        const mine = st.fakes.find((f) => f.id === st.fakeOf.get(id));
        const fooled = mine ? roster.filter((g) => st.picks.get(g) === mine.id).length : 0;
        const lines = [factLine().replace('_____', st.fact.answer.toUpperCase())];
        if (pick === 'truth') lines.push('You found the truth!');
        else if (pick) lines.push(`You fell for “${st.fakes.find((f) => f.id === pick)?.text ?? '?'}”.`);
        else lines.push("You didn't pick an answer.");
        if (mine) lines.push(fooled ? `Your fake fooled ${fooled} ${fooled === 1 ? 'player' : 'players'}!` : 'Your fake fooled nobody this time.');
        return {
          title: gained ? `+${gained.toLocaleString('en-US')}` : 'No points',
          lines,
          footer,
        };
      }

      // scores
      const ranked = [...roster].sort((a, b) => score.get(b) - score.get(a));
      return {
        title: `You're #${ranked.indexOf(id) + 1}`,
        cards: ranked.slice(0, 8).map((g, i) => ({ label: `${i + 1}. ${name(g)}`, sub: score.get(g).toLocaleString('en-US'), color: color(g) })),
        footer,
      };
    }

    const api = {
      update(dt) {
        if (st.over) return;
        clock += dt;
        acc += dt;
        while (acc >= 1) {
          acc -= 1;
          st.left = Math.max(0, st.left - 1);
        }
        botThink();
        switch (st.phase) {
          case 'round':
            if (st.left <= 0) setPhase('write');
            break;
          case 'write': {
            const need = roster.filter(connected);
            if (st.left <= 0 || (need.length && need.every((g) => st.fakeOf.has(g)))) startPick();
            break;
          }
          case 'pick': {
            const need = roster.filter(connected);
            if (st.left <= 0 || (need.length && need.every((g) => st.picks.has(g)))) finishPick();
            break;
          }
          case 'reveal':
            st.stepLeft -= dt;
            if (st.stepLeft <= 0) {
              if (st.step >= st.reveal.length - 1) setPhase('scores');
              else {
                st.step++;
                st.stepLeft = st.reveal[st.step].truth ? TRUTH_S : STEP_S;
              }
            }
            break;
          case 'scores':
            if (st.left <= 0) nextFact();
            break;
        }
      },

      onAction(id, { key, value }) {
        if (st.over || !score.has(id)) return;
        if (st.phase === 'write') {
          if (key === 'fake' && typeof value === 'string') st.error.set(id, submitFake(id, value));
          else if (key === 'auto' && !st.fakeOf.has(id)) {
            const h = spareHouseFake();
            if (h) st.error.set(id, submitFake(id, h));
          }
          if (!st.error.get(id)) st.error.delete(id);
        } else if (st.phase === 'pick' && key === 'pick') {
          const v = String(value);
          if (st.options.includes(v) && v !== st.fakeOf.get(id)) st.picks.set(id, v);
        }
      },

      snapshot() {
        const showOptions = st.phase === 'pick' || st.phase === 'reveal';
        return {
          phase: st.phase,
          seq: st.seq,
          q: st.q + 1,
          qs: QUESTIONS.length,
          mult: mult(),
          round: roundNo(),
          left: st.left,
          limit: T[st.phase] ?? 0,
          fact: st.fact && st.phase !== 'round' ? st.fact.text : null,
          answer: st.phase === 'reveal' && st.reveal[st.step]?.truth ? st.fact.answer : st.phase === 'scores' ? st.fact.answer : null,
          written: [...st.fakeOf.keys()],
          // Text the narrator will read soon, so the TV can make it ahead (it isn't drawn on the screen):
          // the fact during its round card, the next fact while this one is revealed, and each fake once written.
          soon: {
            fact: st.phase === 'round' ? (st.fact?.text ?? null) : ['reveal', 'scores'].includes(st.phase) ? (st.upcoming?.text ?? null) : null,
            fakes: st.phase === 'write' ? st.fakes.map((f) => f.text) : [],
          },
          options: showOptions ? st.options.map((o) => ({ id: o, text: o === 'truth' ? st.fact.answer : st.fakes.find((f) => f.id === o)?.text ?? '' })) : [],
          picked: st.phase === 'pick' ? [...st.picks.keys()] : [],
          // The whole reveal (the TV holds back each step's points until its stamp comes down).
          reveal: st.phase === 'reveal' ? st.reveal : [],
          step: st.step,
          gained: st.phase === 'scores' ? Object.fromEntries(st.gained) : {},
          players: roster.map((id) => ({ id, name: name(id), color: color(id), seat: players.get(id)?.colorIndex, bot: isBot(id), connected: connected(id), score: score.get(id) })),
        };
      },

      playerView(id) {
        const screen = screenFor(id);
        return { screen: { art: 'tales', ...screen, mode: st.over ? undefined : st.phase === 'write' && st.fakeOf.has(id) ? 'wait' : phoneMode(screen) } };
      },

      // A dropped phone pauses the game while its fake or its pick is still owed (see "Dropped phones").
      waitingOn: () => (st.phase === 'write' ? roster.filter((id) => !st.fakeOf.has(id)) : st.phase === 'pick' ? roster.filter((id) => !st.picks.has(id)) : []),

      isOver: () => st.over,

      results() {
        const standings = roster.map((id) => ({ id, name: name(id), color: color(id), score: score.get(id) })).sort((a, b) => b.score - a.score);
        const top = standings[0];
        const tied = standings.filter((s) => s.score === top?.score).length > 1;
        return { title: !top ? 'Game over' : tied ? "It's a tie!" : `${top.name} tells the tallest tales!`, standings };
      },
    };

    nextFact();
    return api;
  },
};

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
