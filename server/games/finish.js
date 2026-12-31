// Let Me Finish: a shouting party game for 3–10, everyone at once.
//
// Each round the TV shows a category and a letter ("Things in a garden", F). Shout a word that
// fits and tap the big button on your phone: your name takes over the TV. Right after any tap every
// button locks for a moment (LOCK_S) so the room can hear the word, then it's a race again, and the
// person who has it can't tap until someone takes it from them. A buzzer goes off at a hidden,
// random moment; whoever has the last word then scores.
//
// Nobody checks the words but the room: when the buzzer goes, anyone else can tap Challenge for a few
// seconds. Then the others vote, and if more say it doesn't count than say it does (a tap with no
// word counts as a bad word), the point goes to whoever had it before. First to TARGET points wins.

import { CATEGORIES } from './finish-prompts.js';

// The one setting to try with real people: how long every button locks after a tap, in seconds.
export const LOCK_S = 0.6;
const T = { ready: 4, challenge: 5, vote: 10, point: 4 };
const BUZZ = [15, 45]; // the hidden buzzer goes off somewhere in here, seconds into a round
const MAX_ROUNDS = 15; // ends the game even if nobody gets there (then most points wins)
/** Points to win: more people means more rounds per point, so fewer points. */
export const targetFor = (n) => (n <= 4 ? 5 : n <= 6 ? 4 : 3);

let pile = [];
function drawCategory() {
  if (!pile.length) pile = shuffle(CATEGORIES.map((c, i) => i));
  const [name, letters] = CATEGORIES[pile.pop()];
  return { name, letter: letters[Math.floor(Math.random() * letters.length)] };
}

export default {
  id: 'finish',
  title: 'Let Me Finish',
  tab: 'board',
  icon: '📣',
  description: 'Shout a word that fits and tap. Whoever has the last word when the hidden buzzer goes scores.',
  minPlayers: 3,
  maxPlayers: 10,
  controller: { type: 'screens' },
  rules: [
    { title: 'Category and letter', text: 'The TV shows a category and a letter. Things in a garden, starting with F.' },
    { title: 'Shout it, then tap', text: 'Shout a word that fits and tap the big button on your phone. Your name takes over the TV.' },
    { title: 'Take it back', text: 'Once you have it, you can\'t tap again until someone takes it from you. Every button rests for a moment after each tap, so everyone hears the word.' },
    { title: 'The hidden buzzer', text: 'A buzzer goes off when nobody expects it. Whoever has the last word then scores a point.' },
    { title: 'Challenge!', text: 'Bad word, a repeat, or no word at all? Tap Challenge and the room votes. If it fails, the point goes to the person before.' },
  ],

  create({ players }) {
    const roster = shuffle([...players.values()].filter((p) => p.connected).map((p) => p.id));
    const inGame = new Set(roster);
    const score = new Map(roster.map((id) => [id, 0]));
    const target = targetFor(roster.length);
    const name = (id) => players.get(id)?.name ?? '?';
    const plain = (id) => name(id).replace(/ \(bot\)$/, ''); // phones: the name as people say it
    const color = (id) => players.get(id)?.color ?? '#888';
    const isBot = (id) => !!players.get(id)?.bot;
    const connected = (id) => !!players.get(id)?.connected;

    let clock = 0;
    const st = {
      round: 0,
      phase: 'ready', // ready → live → challenge → (vote) → point
      at: 0, // clock when the phase started
      limit: 0,
      seq: 0,
      cat: null, // { name, letter }
      buzzAt: 0, // seconds into live when the buzzer goes off (secret: never in a snapshot)
      taps: [], // [{ id, at }] this round, in order; the last one has the word
      lockedUntil: 0,
      challenger: null,
      votes: new Map(), // voter -> true (counts) | false (doesn't)
      verdict: null, // { winner, holder, prev, overturned, yes, no }
      over: false,
    };
    const left = () => Math.max(0, Math.ceil(st.at + st.limit - clock));
    const holder = () => st.taps.at(-1)?.id ?? null;
    const prevHolder = () => st.taps.at(-2)?.id ?? null; // taps alternate, so this is someone else
    const canTap = (id) => st.phase === 'live' && clock >= st.lockedUntil && holder() !== id;
    const voters = () => roster.filter((id) => id !== holder());

    function setPhase(phase, limit = T[phase] ?? 0) {
      st.phase = phase;
      st.at = clock;
      st.limit = limit;
      st.seq++;
      scheduleBots();
    }

    function startRound() {
      const best = Math.max(...score.values());
      if (best >= target || st.round >= MAX_ROUNDS) {
        st.over = true;
        return;
      }
      st.round++;
      st.cat = drawCategory();
      st.taps = [];
      st.lockedUntil = 0;
      st.challenger = null;
      st.votes = new Map();
      st.verdict = null;
      setPhase('ready');
    }

    function tap(id) {
      if (!canTap(id)) return;
      st.taps.push({ id, at: clock - st.at });
      st.lockedUntil = clock + LOCK_S;
      scheduleBots();
    }

    function buzz() {
      // Nobody tapped: nothing to challenge.
      if (!holder()) return award(null, false);
      setPhase('challenge');
    }

    function award(winner, overturned) {
      if (winner) score.set(winner, score.get(winner) + 1);
      let yes = 0;
      let no = 0;
      for (const v of st.votes.values()) v ? yes++ : no++;
      st.verdict = { winner, holder: holder(), prev: prevHolder(), overturned, challenged: !!st.challenger, yes, no };
      setPhase('point');
    }

    function resolveVote() {
      let yes = 0;
      let no = 0;
      for (const v of st.votes.values()) v ? yes++ : no++;
      if (no > yes) award(prevHolder(), true);
      else award(holder(), false);
    }

    // ---- Bots ---------------------------------------------------------------------
    // They tap now and then, challenge rarely, and mostly let a word stand.
    const botAt = new Map();
    function scheduleBots() {
      for (const id of roster) {
        if (!isBot(id)) continue;
        let wait = Infinity;
        if (st.phase === 'live') wait = LOCK_S + 1.5 + Math.random() * (3 + roster.length * 0.8);
        else if (st.phase === 'challenge') wait = Math.random() < 0.1 ? 1 + Math.random() * 3 : Infinity;
        else if (st.phase === 'vote') wait = 1 + Math.random() * 5;
        // A new tap doesn't reset a bot that's already waiting to tap, unless it just lost the word.
        if (st.phase === 'live' && clock < (botAt.get(id) ?? Infinity) && botAt.get(id) !== Infinity && holder() !== id) continue;
        botAt.set(id, clock + wait);
      }
    }
    function botThink() {
      for (const id of roster) {
        if (!isBot(id) || clock < (botAt.get(id) ?? Infinity)) continue;
        botAt.set(id, Infinity);
        if (st.phase === 'live') {
          if (canTap(id)) tap(id);
          else if (holder() !== id) botAt.set(id, clock + 0.5 + Math.random() * 2);
        } else if (st.phase === 'challenge') api.onAction(id, { key: 'challenge' });
        else if (st.phase === 'vote') api.onAction(id, { key: 'vote', value: Math.random() < 0.7 ? 'yes' : 'no' });
      }
    }

    // ---- Phone screens ------------------------------------------------------------
    const catCard = () => ({ label: st.cat.name, sub: `Starts with ${st.cat.letter}` });
    const scoreLine = (id) => `You have ${score.get(id)} of ${target} points.`;

    function screenFor(id) {
      if (!inGame.has(id)) return { title: 'Watching', lines: ['You can play the next game. Shout along anyway!'] };
      const h = holder();
      switch (st.phase) {
        case 'ready':
          return {
            title: `Round ${st.round}`,
            cards: [catCard()],
            buzzer: { key: 'tap', label: 'Get ready', locked: true },
            lines: ['Shout a word that fits, then tap.'],
            footer: scoreLine(id),
          };
        case 'live': {
          if (h === id) {
            return {
              title: 'You have it!',
              cards: [catCard()],
              buzzer: { key: 'tap', label: 'Yours', sub: 'Hold on…', locked: true },
              footer: scoreLine(id),
            };
          }
          return {
            cards: [catCard()],
            buzzer: { key: 'tap', label: 'Tap!', sub: h ? `${plain(h)} has it` : 'Shout a word first', locked: !canTap(id) },
            footer: scoreLine(id),
          };
        }
        case 'challenge': {
          if (h === id) return { title: 'Buzz! You have it', lines: ['The point is yours unless someone challenges your word.'], timer: { left: left(), limit: st.limit } };
          if (st.challenger) return { title: 'Challenged!', lines: ['Get ready to vote.'] };
          return {
            title: `Buzz! ${plain(h)} has it`,
            lines: [`Was ${plain(h)}'s word real, new and starting with ${st.cat.letter}?`],
            actions: [{ key: 'challenge', label: 'Challenge!', style: 'primary' }],
            timer: { left: left(), limit: st.limit },
          };
        }
        case 'vote': {
          if (h === id) return { title: 'The room is voting', lines: ['On your word. Look innocent.'], footer: `${st.votes.size} of ${voters().length} voted`, timer: { left: left(), limit: st.limit } };
          const mine = st.votes.get(id);
          return {
            title: `${plain(h)}'s word`,
            lines: [`${plain(st.challenger)} challenged it. Real, new and starting with ${st.cat.letter}?`],
            choose: {
              key: 'vote',
              options: [{ id: 'yes', label: 'It counts' }, { id: 'no', label: 'Doesn\'t count' }],
              selected: mine == null ? undefined : mine ? 'yes' : 'no',
            },
            footer: `${st.votes.size} of ${voters().length} voted`,
            timer: { left: left(), limit: st.limit },
          };
        }
        case 'point': {
          const v = st.verdict;
          const title = v.winner === id ? 'Point to you!' : v.winner ? `Point to ${plain(v.winner)}` : 'Nobody scores';
          const why = v.overturned ? `${plain(v.holder)}'s word didn't count.` : !v.holder ? 'Nobody tapped in time.' : v.challenged ? `${plain(v.holder)}'s word stands.` : '';
          return { title, lines: [why, scoreLine(id)].filter(Boolean) };
        }
      }
      return { title: 'Let Me Finish' };
    }

    function mode(id, screen) {
      if (st.over || !inGame.has(id)) return undefined;
      if (screen.buzzer) return screen.buzzer.locked ? 'wait' : 'turn';
      if (screen.actions?.length || (screen.choose && !st.votes.has(id))) return 'turn';
      return 'wait';
    }

    const api = {
      update(dt) {
        if (st.over) return;
        clock += dt;
        botThink();
        const since = clock - st.at;
        switch (st.phase) {
          case 'ready':
            if (since >= st.limit) {
              st.buzzAt = BUZZ[0] + Math.random() * (BUZZ[1] - BUZZ[0]);
              setPhase('live', 0);
            }
            break;
          case 'live':
            if (since >= st.buzzAt) buzz();
            break;
          case 'challenge':
            if (since >= st.limit) award(holder(), false);
            break;
          case 'vote': {
            const need = voters().filter(connected);
            if (since >= st.limit || need.every((v) => st.votes.has(v))) resolveVote();
            break;
          }
          case 'point':
            if (since >= st.limit) startRound();
            break;
        }
      },

      onAction(id, { key, value } = {}) {
        if (st.over || !inGame.has(id)) return;
        if (key === 'tap') tap(id);
        else if (key === 'challenge' && st.phase === 'challenge' && id !== holder() && !st.challenger) {
          st.challenger = id;
          st.votes = new Map([[id, false]]);
          setPhase('vote');
        } else if (key === 'vote' && st.phase === 'vote' && id !== holder() && (value === 'yes' || value === 'no')) {
          st.votes.set(id, value === 'yes');
        }
      },

      snapshot() {
        const h = holder();
        return {
          phase: st.phase,
          seq: st.seq,
          round: st.round,
          target,
          // Seconds into the phase (live has no visible clock: the buzzer is a surprise).
          since: Math.round((clock - st.at) * 10) / 10,
          left: st.phase === 'live' ? null : left(),
          limit: st.limit,
          cat: st.cat,
          holder: h,
          prev: prevHolder(),
          taps: st.taps.length,
          locked: st.phase === 'live' && clock < st.lockedUntil,
          challenger: st.challenger,
          votes: { yes: [...st.votes.values()].filter(Boolean).length, no: [...st.votes.values()].filter((v) => !v).length, of: voters().length },
          verdict: st.verdict,
          players: roster.map((id) => ({ id, name: name(id), color: color(id), seat: players.get(id)?.colorIndex, bot: isBot(id), connected: connected(id), score: score.get(id) })),
        };
      },

      playerView(id) {
        const screen = screenFor(id);
        return { screen: { ...screen, mode: mode(id, screen) } };
      },

      // Everyone plays at once and nobody's move holds the game up.
      waitingOn: () => [],

      isOver: () => st.over,

      results() {
        const standings = roster.map((id) => ({ id, name: name(id), color: color(id), score: score.get(id) })).sort((a, b) => b.score - a.score);
        const top = standings[0];
        const tie = standings[1] && standings[1].score === top.score;
        return { title: tie ? 'A tie! Nobody let anyone finish.' : `${top?.name ?? 'Nobody'} gets the last word!`, standings };
      },
    };

    startRound();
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
