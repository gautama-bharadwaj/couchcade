// Gatecrasher: a word-bluffing party game for 4–10. Every round is a party with a theme, and the TV
// shows its guest list: twelve prompts that fit the theme ("Smells you'd know anywhere": rain on hot
// pavement, cinema popcorn…). Everyone's invitation names one of them as the secret, except one
// player's: the gatecrasher's invitation is blank. Nobody knows who got it.
//
// Per round:
//   invite — read your invitation (hold to peek, so every phone looks the same).
//   clue   — one at a time, around the table, everyone types a single word that fits the secret. Too
//            vague and you look like the gatecrasher; too exact and the gatecrasher works it out. The
//            gatecrasher bluffs a word of their own. Guests can't use a word from the secret itself, or a
//            clue someone already gave. The gatecrasher never goes first.
//   vote   — everyone at once: who's the gatecrasher? (Not yourself.)
//   reveal — the votes, then the gatecrasher. They're caught only with more votes than anyone else.
//   guess  — a caught gatecrasher picks the secret from the twelve on the list: right, and they still score.
//   result — the secret and the points.
// Points: every guest who voted for the gatecrasher 1. Gatecrasher not caught: 3 to them. Caught but
// guessed the secret: 2 to them. Caught and guessed wrong: 1 more to every guest.
// A game is ROUNDS rounds; everyone gets a turn as the gatecrasher before anyone gets a second.
// Parties don't repeat until the whole list has been used (per server run).

import { PARTIES } from './crasher-parties.js';
import { normalize } from './tales.js';
import { phoneMode } from './phone-mode.js';

export const ROUNDS = 4;
const T = { invite: 9, clue: 45, vote: 45, reveal: 8, guess: 30, result: 9 };
const MAX_CLUE = 20;
const PTS = { vote: 1, escape: 3, guessed: 2, missed: 1 };
const STOP = new Set(['a', 'an', 'the', 'of', 'at', 'on', 'in', 'to', 'for', 'and', 'or', 'with', 'by', 'it', 'is', 'you', 'your', 'my', 'me', 'i', 'we', 'its', 'too', 'all', 'one', 'no', 'not', 'from', 'that', 'this', 'when', 'who', 'what', 'why', 'can', 'are', 'only', 'but', 'off', 'up', 'out', 'over', 'into', 'just', 'very', 'has', 'have', 'nobody', 'someone', 'something', 'thing', 'things', 'get', 'got']);

let pile = [];
function drawParty() {
  if (!pile.length) pile = shuffle(PARTIES.map((p, i) => i));
  return PARTIES[pile.pop()];
}

/** The words of a prompt that a guest's clue may not use (loose forms, no little words). */
export function keyWords(text) {
  return normalize(text).split(' ').filter((w) => w.length >= 3 && !STOP.has(w));
}

/** Why a guest can't give this clue for this secret (null when it's fine). */
export function clueProblem(clue, secret) {
  const c = normalize(clue).replace(/ /g, '');
  if (!c) return 'Type a word first.';
  for (const w of keyWords(secret)) {
    if (c === w || (w.length >= 4 && c.includes(w)) || (c.length >= 4 && w.includes(c))) return "That's in the secret itself! Try another word.";
  }
  return null;
}

/** Tidy what a player typed into one word (null if it's more than one). */
export function oneWord(raw) {
  const t = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!t || t.includes(' ')) return null;
  if (!/^[\p{L}\p{N}][\p{L}\p{N}'’\-.]*$/u.test(t)) return null;
  return t.slice(0, MAX_CLUE);
}

export default {
  id: 'crasher',
  title: 'Gatecrasher',
  tab: 'board',
  icon: '🎟️',
  description: 'Everyone knows the secret but one. One-word clues, then vote out the gatecrasher before they bluff their way in.',
  minPlayers: 4,
  maxPlayers: 10,
  controller: { type: 'screens' },
  rules: [
    { art: 'list', title: "Tonight's party", text: 'Every round the TV shows a guest list of twelve things that fit a theme. One of them is the secret.' },
    { art: 'invite', title: 'Your invitation', text: "Press and hold the card on your phone to read the secret. But one of you is the gatecrasher, and their invitation is blank. Keep yours to yourself!" },
    { art: 'clue', title: 'One word each', text: 'Take turns giving one word that fits the secret. Too vague looks suspicious. Too obvious helps the gatecrasher, who is bluffing.' },
    { art: 'vote', title: 'Who crashed the party?', text: 'Then everyone votes. The gatecrasher is caught only with the most votes, and even then they get one guess at the secret to steal some points.' },
    { art: 'score', title: 'Points', text: '1 for voting for the gatecrasher. A gatecrasher who gets away with it scores 3, or 2 for guessing the secret after being caught.' },
  ],

  create({ players }) {
    const roster = [...players.values()].filter((p) => p.connected).map((p) => p.id);
    const score = new Map(roster.map((id) => [id, 0]));
    const name = (id) => players.get(id)?.name ?? '?';
    const color = (id) => players.get(id)?.color ?? '#888';
    const isBot = (id) => !!players.get(id)?.bot;
    const connected = (id) => !!players.get(id)?.connected;
    const gone = (id) => !!players.get(id)?.gone;

    // Who crashes which round: everyone once (in a random order) before anyone twice.
    const crashers = [];
    while (crashers.length < ROUNDS) crashers.push(...shuffle([...roster]).filter((id) => id !== crashers[crashers.length - 1]));

    let clock = 0;
    let acc = 0;
    const st = {
      round: 0,
      phase: 'invite',
      left: 0,
      seq: 0,
      party: null,
      secret: -1, // index into party.prompts
      crasher: null,
      order: [], // clue order for this round
      turn: 0, // index into order
      clues: [], // { id, text } (text null = no clue in time)
      error: new Map(), // player -> why their last clue was refused
      votes: new Map(), // voter -> suspect
      caught: false,
      guess: null, // index the caught gatecrasher picked (null = none)
      gained: new Map(),
      over: false,
    };

    const prompts = () => st.party.prompts;
    const secretText = () => prompts()[st.secret].text;
    const giver = () => (st.phase === 'clue' ? st.order[st.turn] ?? null : null);

    function setPhase(phase) {
      st.phase = phase;
      st.left = T[phase] ?? 0;
      st.seq++;
      scheduleBots();
    }

    function nextRound() {
      st.round++;
      if (st.round > ROUNDS) {
        st.over = true;
        return;
      }
      st.party = drawParty();
      st.secret = Math.floor(Math.random() * prompts().length);
      st.crasher = crashers[st.round - 1];
      // Around the table from a random guest (never the gatecrasher first).
      const guests = roster.filter((id) => id !== st.crasher);
      const first = roster.indexOf(guests[Math.floor(Math.random() * guests.length)]);
      st.order = roster.map((_, i) => roster[(first + i) % roster.length]);
      st.turn = 0;
      st.clues = [];
      st.error = new Map();
      st.votes = new Map();
      st.caught = false;
      st.guess = null;
      st.gained = new Map();
      setPhase('invite');
    }

    /** The next clue giver, skipping anyone who has left for good. */
    function nextTurn() {
      st.turn++;
      while (st.turn < st.order.length && gone(st.order[st.turn])) {
        st.clues.push({ id: st.order[st.turn], text: null });
        st.turn++;
      }
      if (st.turn >= st.order.length) setPhase('vote');
      else {
        st.left = T.clue;
        st.seq++;
        scheduleBots();
      }
    }

    function startClues() {
      st.turn = -1;
      setPhase('clue');
      nextTurn();
    }

    /** Returns an error string, or null when the clue is in. */
    function submitClue(id, raw) {
      if (id !== giver()) return null;
      const word = oneWord(raw);
      if (!word) return 'Just one word, please.';
      if (st.clues.some((c) => c.text && normalize(c.text) === normalize(word))) return 'Someone already said that. Try another word.';
      // Guests can't give the secret away; the gatecrasher's words are never checked (that would be a hint).
      if (id !== st.crasher) {
        const why = clueProblem(word, secretText());
        if (why) return why;
      }
      st.clues.push({ id, text: word });
      st.error.delete(id);
      nextTurn();
      return null;
    }

    function tally() {
      const count = new Map();
      for (const s of st.votes.values()) count.set(s, (count.get(s) ?? 0) + 1);
      return count;
    }

    function finishVote() {
      const count = tally();
      const mine = count.get(st.crasher) ?? 0;
      st.caught = mine > 0 && [...count].every(([id, n]) => id === st.crasher || n < mine);
      setPhase('reveal');
    }

    function finishRound() {
      const add = (id, pts) => {
        if (!score.has(id) || !pts) return;
        score.set(id, score.get(id) + pts);
        st.gained.set(id, (st.gained.get(id) ?? 0) + pts);
      };
      for (const [voter, suspect] of st.votes) if (voter !== st.crasher && suspect === st.crasher) add(voter, PTS.vote);
      if (!st.caught) add(st.crasher, PTS.escape);
      else if (st.guess === st.secret) add(st.crasher, PTS.guessed);
      else for (const id of roster) if (id !== st.crasher) add(id, PTS.missed);
      setPhase('result');
    }

    // ---- Bots ---------------------------------------------------------------------
    // Bots know a few words for each prompt (crasher-parties.js). Guests give one of the secret's; a
    // gatecrasher bot guesses from the clues so far and gives a word from its best guess.
    const botAt = new Map();
    function scheduleBots() {
      const range = { clue: [2.5, 7], vote: [3, 12], guess: [3, 7] }[st.phase];
      for (const id of roster) botAt.set(id, isBot(id) && range ? clock + range[0] + Math.random() * (range[1] - range[0]) : Infinity);
    }
    const said = () => new Set(st.clues.filter((c) => c.text).map((c) => normalize(c.text)));
    /** How well each prompt fits the clues given so far (bots' reading of the table). */
    function fits() {
      const words = said();
      return prompts().map((p, i) => ({ i, n: p.clues.filter((c) => words.has(normalize(c))).length + Math.random() * 0.5 }));
    }
    const bestGuess = () => fits().sort((a, b) => b.n - a.n)[0].i;
    function botClue(id) {
      const used = said();
      const fresh = (list) => list.filter((c) => !used.has(normalize(c)) && (id === st.crasher || !clueProblem(c, secretText())));
      const from = id === st.crasher ? bestGuess() : st.secret;
      const pool = fresh(prompts()[from].clues);
      return pool.length ? pick(pool) : pick(fresh(prompts().flatMap((p) => p.clues))) ?? 'hmm';
    }
    function botVote(id) {
      const others = roster.filter((o) => o !== id);
      if (id === st.crasher) {
        // Blend in: go with the crowd if there is one.
        const count = tally();
        return others.sort((a, b) => (count.get(b) ?? 0) - (count.get(a) ?? 0) + (Math.random() - 0.5))[0];
      }
      const mine = new Set(prompts()[st.secret].clues.map(normalize));
      const elsewhere = new Set(prompts().filter((_, i) => i !== st.secret).flatMap((p) => p.clues.map(normalize)));
      const suspicion = (o) => {
        const c = st.clues.find((x) => x.id === o);
        const w = c?.text ? normalize(c.text) : null;
        return Math.random() * 1.2 + (!w ? 1.5 : mine.has(w) ? -1 : elsewhere.has(w) ? 1.2 : 0.3);
      };
      return others.map((o) => [o, suspicion(o)]).sort((a, b) => b[1] - a[1])[0][0];
    }
    function botThink() {
      for (const id of roster) {
        if (clock < (botAt.get(id) ?? Infinity)) continue;
        botAt.set(id, Infinity);
        if (st.phase === 'clue' && id === giver()) submitClue(id, botClue(id));
        else if (st.phase === 'vote' && !st.votes.has(id)) st.votes.set(id, botVote(id));
        else if (st.phase === 'guess' && id === st.crasher && st.guess === null) {
          st.guess = bestGuess();
          finishRound();
        }
      }
    }

    // ---- Phone screens ------------------------------------------------------------
    const roundTag = () => `Round ${st.round} of ${ROUNDS}`;
    const footerFor = (id) => `${roundTag()} · Your score ${score.get(id)}`;
    const nameWithClue = (o) => {
      const c = st.clues.find((x) => x.id === o);
      return c ? (c.text ? `said “${c.text}”` : 'gave no clue') : '';
    };

    function secretFor(id) {
      const theme = `Tonight's party: ${st.party.theme}`;
      if (id === st.crasher) {
        return {
          label: 'Your invitation',
          title: "You're the gatecrasher!",
          lines: ['Your invitation is blank. Nobody knows it’s you.', theme, 'Listen to the clues, work out the secret from the list on the TV, and bluff a word that fits.'],
        };
      }
      return {
        label: 'Your invitation',
        title: "You're invited!",
        lines: [theme, 'The secret is:'],
        cards: [{ label: secretText(), sub: 'Keep it to yourself. Give clues that only fellow guests will get.' }],
      };
    }

    function screenFor(id) {
      if (!score.has(id)) return { title: 'Game in progress', lines: ['You can join the next game. Watch the TV!'] };
      const timer = st.left > 0 && ['clue', 'vote', 'guess'].includes(st.phase) ? { left: st.left, limit: T[st.phase] } : undefined;
      const footer = footerFor(id);
      const secret = ['invite', 'clue', 'vote'].includes(st.phase) ? secretFor(id) : undefined;

      if (st.phase === 'invite') {
        return { title: st.round === 1 ? 'Your invitation is here' : `Round ${st.round}`, secret, lines: ['Press and hold the card to read it. Keep your screen to yourself!'], footer };
      }

      if (st.phase === 'clue') {
        const g = giver();
        if (id === g) {
          const err = st.error.get(id);
          return {
            title: 'Your clue',
            secret,
            lines: ['One word that fits the secret. Not too obvious!', ...(err ? [`⚠ ${err}`] : [])],
            input: { key: 'clue', placeholder: 'One word', maxLength: MAX_CLUE, submitLabel: 'Say it' },
            footer,
            timer,
          };
        }
        const mineAt = st.order.indexOf(id) - st.turn;
        return {
          title: `${name(g)} is thinking…`,
          secret,
          lines: [mineAt > 0 ? (mineAt === 1 ? "You're next. Think of a word!" : `You give a clue in ${mineAt} turns.`) : 'Listen to the clues. Who sounds like they’re bluffing?'],
          cards: st.clues.length ? [...st.clues].reverse().slice(0, 4).map((c) => ({ label: c.text ?? '…', sub: name(c.id), color: color(c.id) })) : undefined,
          footer,
        };
      }

      if (st.phase === 'vote') {
        const mine = st.votes.get(id) ?? null;
        return {
          title: mine ? 'Vote in' : 'Who crashed the party?',
          secret,
          lines: [mine ? 'You can change your vote until time runs out.' : 'Vote for the player you think is the gatecrasher.'],
          choose: {
            key: 'vote',
            selected: mine,
            options: roster.filter((o) => o !== id).map((o) => ({ id: o, label: name(o), sub: nameWithClue(o), seat: players.get(o)?.colorIndex })),
          },
          footer: mine ? `${st.votes.size} of ${roster.length} voted · ${footer}` : footer,
          timer,
        };
      }

      if (st.phase === 'reveal') return { title: 'Eyes on the TV!', lines: ['Who was the gatecrasher?'], footer };

      if (st.phase === 'guess') {
        if (id === st.crasher) {
          return {
            title: 'Caught! One last chance',
            lines: [`Tonight's party: ${st.party.theme}`, 'Guess the secret to still score 2 points.'],
            choose: { key: 'guess', options: prompts().map((p, i) => ({ id: String(i), label: p.text })) },
            footer,
            timer,
          };
        }
        return { title: `${name(st.crasher)} is guessing…`, lines: ['Caught! Can they still guess the secret?'], footer };
      }

      // result
      const gained = st.gained.get(id) ?? 0;
      const lines = [`The secret was “${secretText()}”.`];
      if (id === st.crasher) lines.push(!st.caught ? 'You got away with it!' : st.guess === st.secret ? 'Caught, but you guessed the secret!' : 'Caught, and the guess missed.');
      else lines.push(`${name(st.crasher)} was the gatecrasher.`, st.votes.get(id) === st.crasher ? 'You spotted them!' : 'You voted for the wrong guest.');
      return { title: gained ? `+${gained} ${gained === 1 ? 'point' : 'points'}` : 'No points', lines, footer };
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
        if (st.over) return;
        switch (st.phase) {
          case 'invite':
            if (st.left <= 0) startClues();
            break;
          case 'clue':
            // Out of time (or their phone is gone for good): no clue this turn.
            if (st.left <= 0 || gone(giver())) {
              st.clues.push({ id: giver(), text: null });
              nextTurn();
            }
            break;
          case 'vote': {
            const need = roster.filter((g) => connected(g) && !gone(g));
            if (st.left <= 0 || (need.length && need.every((g) => st.votes.has(g)))) finishVote();
            break;
          }
          case 'reveal':
            if (st.left <= 0) {
              if (st.caught) setPhase('guess');
              else finishRound();
            }
            break;
          case 'guess':
            if (st.left <= 0 || gone(st.crasher)) finishRound();
            break;
          case 'result':
            if (st.left <= 0) nextRound();
            break;
        }
      },

      onAction(id, { key, value }) {
        if (st.over || !score.has(id)) return;
        if (st.phase === 'clue' && key === 'clue' && id === giver() && typeof value === 'string') {
          const err = submitClue(id, value);
          if (err) st.error.set(id, err);
        } else if (st.phase === 'vote' && key === 'vote') {
          const v = String(value);
          if (v !== id && score.has(v)) st.votes.set(id, v);
        } else if (st.phase === 'guess' && key === 'guess' && id === st.crasher && st.guess === null) {
          const i = Number(value);
          if (Number.isInteger(i) && i >= 0 && i < prompts().length) {
            st.guess = i;
            finishRound();
          }
        }
      },

      snapshot() {
        const shown = ['reveal', 'guess', 'result'].includes(st.phase);
        return {
          phase: st.phase,
          seq: st.seq,
          round: st.round,
          rounds: ROUNDS,
          left: st.left,
          limit: T[st.phase] ?? 0,
          theme: st.party?.theme ?? '',
          list: st.party ? prompts().map((p) => p.text) : [],
          order: st.order,
          giver: giver(),
          clues: st.clues,
          voted: st.phase === 'vote' ? [...st.votes.keys()] : [],
          // Only once the votes are in: who voted for whom, and who the gatecrasher was.
          votes: shown ? Object.fromEntries(st.votes) : {},
          crasher: shown ? st.crasher : null,
          caught: shown ? st.caught : null,
          guess: st.phase === 'result' ? st.guess : null,
          secret: st.phase === 'result' ? st.secret : null,
          gained: st.phase === 'result' ? Object.fromEntries(st.gained) : {},
          players: roster.map((id) => ({ id, name: name(id), color: color(id), seat: players.get(id)?.colorIndex, bot: isBot(id), connected: connected(id), score: score.get(id) })),
        };
      },

      playerView(id) {
        const screen = screenFor(id);
        // The phone's colour follows only what everyone can see (whose clue, who still votes), never the role.
        return { screen: { art: 'crasher', ...screen, mode: st.over ? undefined : phoneMode(screen) } };
      },

      // A dropped phone pauses the game while its clue, vote or guess is owed (see "Dropped phones").
      waitingOn: () => (st.phase === 'clue' ? [giver()].filter(Boolean)
        : st.phase === 'vote' ? roster.filter((id) => !st.votes.has(id))
          : st.phase === 'guess' && st.guess === null ? [st.crasher]
            : []),

      isOver: () => st.over,

      results() {
        const standings = roster.map((id) => ({ id, name: name(id), color: color(id), score: score.get(id) })).sort((a, b) => b.score - a.score);
        const top = standings[0];
        const tied = standings.filter((s) => s.score === top?.score).length > 1;
        return { title: !top ? 'Game over' : tied ? "It's a tie!" : `${top.name} is the life of the party!`, standings };
      },
    };

    nextRound();
    return api;
  },
};

function pick(list) {
  return list.length ? list[Math.floor(Math.random() * list.length)] : undefined;
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
