// Open Mic: a party game of funny answers for 3–10, set in a little comedy club.
//
// Rounds 1 and 2: every player gets two prompts on their phone ("A terrible name for a hair
// salon") and types the funniest answer they can. Each prompt goes to exactly two players. Then, one
// prompt at a time, the two answers go head to head on the TV, with no names on them, and everyone
// else votes for the one that made them laugh. Only then are the writers revealed.
//
// Scoring (x2 in round 2):
//   100 a vote, +100 for winning the duel, and +200 more for a Mic Drop (every vote, at least 2 voters).
//   Stuck? "Spare joke" fills in a ready-made answer, which scores half.
//   Same answer from both players = Echo! Nobody scores.
//   No answer = the other player wins by forfeit.
// Round 3, The Encore: everyone answers the same prompt, then everyone votes for one favorite
// (not their own). 300 a vote, +300 for the most votes, and a Mic Drop (+600) for every single vote.
//
// Prompts are dealt from one shuffled pile for as long as the server runs, so a group playing again
// doesn't see a prompt twice until all of them have gone round. Bots answer with the spare jokes.

import { PROMPTS, SPARES } from './openmic-prompts.js';

import { phoneMode } from './phone-mode.js';

const T = { write: 90, show: 7, vote: 20, reveal: 9, scores: 8, finalWrite: 75, finalVote: 30, finalReveal: 15 };
export const MAX_ANSWER = 60;
const ROUNDS = 3; // two duel rounds, then the final
// The letter on each answer's cue card, the same on the TV and the phones.
export const LETTERS = 'ABCDEFGHIJ';
export const LETTER_COLORS = ['#3a7bd5', '#e0533d', '#2fa866', '#c98a12', '#8b5cf6', '#d9467f', '#1d9aa8', '#7a6a58', '#5d8a1c', '#b5532a'];

let pile = [];
function drawPrompt() {
  if (!pile.length) pile = shuffle(PROMPTS.map((p, i) => i));
  return PROMPTS[pile.pop()];
}
let sparePile = [];
function drawSpare(avoid = new Set()) {
  for (let tries = 0; tries < 5; tries++) {
    if (!sparePile.length) sparePile = shuffle(SPARES.map((s, i) => i));
    const s = SPARES[sparePile.pop()];
    if (!avoid.has(norm(s))) return s;
  }
  return SPARES[Math.floor(Math.random() * SPARES.length)];
}

/** Answers compared for an Echo: same words, ignoring case, punctuation and "a/an/the". */
export function norm(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\b(a|an|the)\b/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Points for one duel. votes = [n0, n1], answers = [{ spare } | null, …], voters = how many could vote.
 * Returns { type: 'duel' | 'echo' | 'forfeit' | 'crickets', pts: [p0, p1], winner: 0 | 1 | null, micDrop }.
 */
export function scoreDuel(answers, votes, voters, round, echo = false) {
  const m = round;
  const half = (i, p) => (answers[i]?.spare ? Math.round(p / 2) : p);
  if (!answers[0] && !answers[1]) return { type: 'crickets', pts: [0, 0], winner: null, micDrop: false };
  if (!answers[0] || !answers[1]) {
    const w = answers[0] ? 0 : 1;
    const pts = [0, 0];
    pts[w] = half(w, 100 * m);
    return { type: 'forfeit', pts, winner: w, micDrop: false };
  }
  if (echo) return { type: 'echo', pts: [0, 0], winner: null, micDrop: false };
  const winner = votes[0] > votes[1] ? 0 : votes[1] > votes[0] ? 1 : null;
  const micDrop = winner != null && voters >= 2 && votes[1 - winner] === 0 && votes[winner] >= 2;
  const pts = [0, 1].map((i) => half(i, 100 * m * votes[i] + (winner === i ? 100 * m : 0) + (micDrop && winner === i ? 200 * m : 0)));
  return { type: 'duel', pts, winner, micDrop };
}

export default {
  id: 'openmic',
  title: 'Open Mic',
  tab: 'board',
  icon: '🎤',
  description: 'Write the funniest answer to a prompt. Two answers go head to head, and the room votes.',
  minPlayers: 3,
  maxPlayers: 10,
  controller: { type: 'screens' },
  // How to play, shown on the TV at the start (host can skip). Drawn by drawRules in public/tv/games/openmic.js.
  rules: [
    { art: 'write', title: 'Write the punchline', text: 'Your phone gives you two prompts. Type the funniest answer you can think of. Short is good. Weird is good.' },
    { art: 'duel', title: 'Head to head', text: 'Every prompt goes to two players. Their answers face off on the TV, with no names on them.' },
    { art: 'vote', title: 'Vote for the laugh', text: 'Everyone else votes for the one they liked best. Every vote scores. Win them all for a Mic Drop bonus!' },
    { art: 'spare', title: 'Stuck? Spare joke', text: 'Out of ideas? Tap Spare joke for a ready-made answer. It only scores half. Same answer as your rival? Echo! Nobody scores.' },
    { art: 'final', title: 'The Encore', text: 'Round two scores double. Then everyone answers one last prompt and votes for a favorite, for triple points.' },
  ],

  create({ players }) {
    const roster = shuffle([...players.values()].filter((p) => p.connected).map((p) => p.id));
    const inGame = new Set(roster);
    const score = new Map(roster.map((id) => [id, 0]));
    const name = (id) => players.get(id)?.name ?? '?';
    const color = (id) => players.get(id)?.color ?? '#888';
    const isBot = (id) => !!players.get(id)?.bot;
    const connected = (id) => !!players.get(id)?.connected;

    let clock = 0;
    let acc = 0;
    const st = {
      round: 0,
      phase: 'write', // round 1–2: write → (show → vote → reveal) × prompts → scores; round 3: finalWrite → finalVote → finalReveal
      left: 0,
      limit: 0,
      seq: 0,
      duels: [], // { prompt, by: [a, b], answers: [{ text, spare } | null, …] }
      duel: -1, // the duel on stage
      votes: new Map(), // voter -> 0 | 1 (a duel) or author id (the final)
      result: null, // scoreDuel(), plus votes: [[ids], [ids]]
      final: null, // { prompt, answers: Map(id -> { text, spare }), order: [ids], result }
      last: new Map(), // id -> points from the last reveal, for the TV's flying numbers
      over: false,
    };

    /** Fills {name} with someone at the table, not one of `avoid` if possible. */
    function fillName(prompt, avoid = []) {
      if (!prompt.includes('{name}')) return prompt;
      const pool = roster.filter((id) => !avoid.includes(id));
      const who = (pool.length ? pool : roster)[Math.floor(Math.random() * (pool.length || roster.length))];
      return prompt.replaceAll('{name}', name(who));
    }

    function setPhase(phase) {
      st.phase = phase;
      st.left = st.limit = T[phase];
      st.seq++;
      scheduleBots();
    }

    function startRound() {
      st.round++;
      if (st.round > ROUNDS) {
        st.over = true;
        return;
      }
      st.last = new Map();
      if (st.round === ROUNDS) {
        st.final = { prompt: st.finalPrompt ?? fillName(drawPrompt()), answers: new Map(), order: [], result: null };
        st.votes = new Map();
        setPhase('finalWrite');
        return;
      }
      // Pair the players in a ring: prompt k goes to seat k and seat k+1, so everyone answers two.
      const seats = shuffle([...roster]);
      const n = seats.length;
      st.duels = seats.map((a, k) => {
        const by = [a, seats[(k + 1) % n]];
        return { prompt: fillName(drawPrompt(), by), by, answers: [null, null] };
      });
      shuffle(st.duels);
      // No one answers back to back on stage if it can be helped.
      for (let i = 1; i < st.duels.length; i++) {
        const prev = st.duels[i - 1].by;
        if (st.duels[i].by.some((id) => prev.includes(id))) {
          const j = st.duels.findIndex((d, k) => k > i && !d.by.some((id) => prev.includes(id)));
          if (j > i) [st.duels[i], st.duels[j]] = [st.duels[j], st.duels[i]];
        }
      }
      st.duel = -1;
      // The encore's prompt is drawn a round early so the TV can make its narration ahead.
      if (st.round === ROUNDS - 1) st.finalPrompt = fillName(drawPrompt());
      setPhase('write');
    }

    /** The duels a player still has to answer this round, in order. */
    const todo = (id) => st.duels.filter((d) => d.by.includes(id) && !d.answers[d.by.indexOf(id)]);
    const mine = (id) => st.duels.filter((d) => d.by.includes(id));
    const writingDone = (id) => (st.phase === 'finalWrite' ? st.final.answers.has(id) : !todo(id).length);

    function answer(id, text, spare = false) {
      const clean = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_ANSWER);
      if (!clean) return;
      if (st.phase === 'finalWrite') {
        if (!st.final.answers.has(id)) st.final.answers.set(id, { text: clean, spare });
        return;
      }
      const d = todo(id)[0];
      if (d) d.answers[d.by.indexOf(id)] = { text: clean, spare };
    }

    function spareFor(id) {
      if (st.phase === 'finalWrite') return drawSpare(new Set([...st.final.answers.values()].map((a) => norm(a.text))));
      const d = todo(id)[0];
      return drawSpare(new Set(d ? d.answers.filter(Boolean).map((a) => norm(a.text)) : []));
    }

    function nextDuel() {
      st.duel++;
      st.votes = new Map();
      st.result = null;
      st.last = new Map();
      if (st.duel >= st.duels.length) {
        setPhase('scores');
        return;
      }
      const d = st.duels[st.duel];
      // Nothing to vote on: straight to the reveal.
      if (!d.answers[0] || !d.answers[1] || isEcho(d)) return showThenReveal();
      setPhase('show');
    }
    const isEcho = (d) => d.answers[0] && d.answers[1] && norm(d.answers[0].text) === norm(d.answers[1].text);
    function showThenReveal() {
      setPhase('show');
      st.skipVote = true;
    }

    const voters = () => {
      if (st.phase === 'finalVote') return roster.filter((id) => st.final.order.some((a) => a !== id));
      const d = st.duels[st.duel];
      return d ? roster.filter((id) => !d.by.includes(id)) : [];
    };

    function reveal() {
      const d = st.duels[st.duel];
      const vs = [[], []];
      for (const [v, i] of st.votes) vs[i].push(v);
      const r = scoreDuel(d.answers, [vs[0].length, vs[1].length], voters().length, st.round, isEcho(d));
      d.by.forEach((id, i) => {
        score.set(id, score.get(id) + r.pts[i]);
        st.last.set(id, r.pts[i]);
      });
      st.result = { ...r, votes: vs };
      st.skipVote = false;
      setPhase('reveal');
    }

    function finalReveal() {
      const f = st.final;
      const count = new Map(f.order.map((id) => [id, []]));
      for (const [v, a] of st.votes) count.get(a)?.push(v);
      const most = Math.max(0, ...[...count.values()].map((v) => v.length));
      const possible = (a) => voters().filter((v) => v !== a).length;
      const rows = f.order.map((id) => {
        const vs = count.get(id);
        const top = most > 0 && vs.length === most;
        const micDrop = top && vs.length >= 2 && vs.length === possible(id);
        let pts = 300 * vs.length + (top ? 300 : 0) + (micDrop ? 600 : 0);
        if (f.answers.get(id).spare) pts = Math.round(pts / 2);
        score.set(id, score.get(id) + pts);
        st.last.set(id, pts);
        return { id, votes: vs, pts, top, micDrop };
      });
      f.result = rows;
      setPhase('finalReveal');
    }

    // ---- Bots ---------------------------------------------------------------------
    const botAt = new Map();
    function scheduleBots() {
      const [lo, hi] = { write: [6, 20], finalWrite: [6, 20], vote: [2, 9], finalVote: [3, 12] }[st.phase] ?? [Infinity, Infinity];
      for (const id of roster) if (isBot(id)) botAt.set(id, clock + lo + Math.random() * (hi - lo));
    }
    function botThink() {
      for (const id of roster) {
        if (!isBot(id) || clock < (botAt.get(id) ?? Infinity)) continue;
        botAt.set(id, Infinity);
        if (st.phase === 'write' || st.phase === 'finalWrite') {
          if (writingDone(id)) continue;
          answer(id, spareFor(id), false); // bots don't take the half-points penalty: they have no choice
          if (!writingDone(id)) botAt.set(id, clock + 5 + Math.random() * 12);
        } else if (st.phase === 'vote' && voters().includes(id)) {
          api.onAction(id, { key: 'vote', value: String(Math.random() < 0.5 ? 0 : 1) });
        } else if (st.phase === 'finalVote') {
          const opts = st.final.order.filter((a) => a !== id);
          // A little nudge toward people's own answers over the canned ones.
          const human = opts.filter((a) => !isBot(a) && !st.final.answers.get(a).spare);
          const pickFrom = human.length && Math.random() < 0.6 ? human : opts;
          if (pickFrom.length) api.onAction(id, { key: 'vote', value: String(st.final.order.indexOf(pick(pickFrom))) });
        }
      }
    }

    // ---- Phone screens ------------------------------------------------------------
    const timer = () => ({ left: st.left, limit: st.limit });
    const promptCard = (prompt) => ({ label: prompt, art: 'prompt' });
    const place = (id) => {
      const sorted = [...roster].sort((a, b) => score.get(b) - score.get(a));
      const rank = sorted.findIndex((x) => score.get(x) === score.get(id)) + 1;
      return `${ordinal(rank)} place with ${score.get(id)}`;
    };
    const roundName = () => (st.round === ROUNDS ? 'The Encore' : `Round ${st.round}`);

    function writeScreen(id) {
      const final = st.phase === 'finalWrite';
      const left = final ? (st.final.answers.has(id) ? [] : [st.final.prompt]) : todo(id).map((d) => d.prompt);
      const doneCount = roster.filter(writingDone).length;
      const footer = `${doneCount} of ${roster.length} done`;
      if (!left.length) {
        const mineNow = final ? [st.final.answers.get(id)] : mine(id).map((d) => d.answers[d.by.indexOf(id)]);
        return {
          title: 'All in!',
          lines: ['Nice. Now look innocent while the others finish.'],
          cards: mineNow.filter(Boolean).map((a) => ({ label: `“${a.text}”`, sub: a.spare ? 'Spare joke (half points)' : 'Your answer', art: 'mic' })),
          footer,
          timer: timer(),
        };
      }
      const total = final ? 1 : mine(id).length;
      const k = total - left.length + 1;
      return {
        title: final ? 'The Encore' : `Prompt ${k} of ${total}`,
        cards: [promptCard(left[0])],
        input: { key: 'answer', placeholder: 'Your funniest answer', maxLength: MAX_ANSWER, submitLabel: 'Send' },
        actions: [{ key: 'spare', label: '🎲 Spare joke (half points)', style: 'secondary' }],
        lines: [final ? 'Everyone answers this one. Make it count: it is worth triple!' : 'Nobody sees who wrote what until the votes are in.'],
        footer,
        timer: timer(),
      };
    }

    function duelScreen(id) {
      const d = st.duels[st.duel];
      const isAuthor = d.by.includes(id);
      const head = `${roundName()} · Prompt ${st.duel + 1} of ${st.duels.length}`;
      if (st.phase === 'reveal') {
        const r = st.result;
        const i = d.by.indexOf(id);
        let title;
        let line;
        if (isAuthor) {
          const pts = r.pts[i];
          title = r.type === 'echo' ? 'Echo!' : r.micDrop && r.winner === i ? 'Mic Drop!' : r.winner === i ? 'You won it!' : r.winner == null ? 'A tie!' : 'Tough crowd';
          line = r.type === 'echo' ? 'You both wrote the same thing. Nobody scores.' : r.type === 'forfeit' ? (r.winner === i ? `Your rival didn't answer. +${pts}.` : 'No answer, no points.') : `${r.votes[i].length} vote${r.votes[i].length === 1 ? '' : 's'}: +${pts}`;
        } else {
          const myVote = st.votes.get(id);
          title = r.micDrop ? 'Mic Drop!' : r.type === 'echo' ? 'Echo!' : 'The votes are in';
          line = myVote == null ? `That was ${name(d.by[0])} vs ${name(d.by[1])}.` : `You voted for ${name(d.by[myVote])}${r.winner === myVote ? ', the winner.' : '.'}`;
        }
        return { title, lines: [line, `You're in ${place(id)}.`], footer: head };
      }
      if (isAuthor) {
        const other = d.by.find((x) => x !== id);
        return {
          title: 'You\'re up!',
          cards: [promptCard(d.prompt)],
          lines: [`Your answer is on the TV against ${name(other)}'s. No voting on this one. Keep a straight face!`],
          footer: head,
        };
      }
      if (st.phase === 'show') {
        return { title: st.skipVote ? 'No vote on this one' : 'Get ready to vote', cards: [promptCard(d.prompt)], lines: ['Look at the TV.'], footer: head };
      }
      const sel = st.votes.get(id);
      return {
        title: sel == null ? 'Which is funnier?' : 'Voted!',
        cards: [promptCard(d.prompt)],
        choose: { key: 'vote', options: d.answers.map((a, i) => ({ id: String(i), label: a.text, art: LETTERS[i], artColor: LETTER_COLORS[i] })), selected: sel == null ? undefined : String(sel) },
        lines: [sel == null ? 'Tap the one that made you laugh.' : 'You can change your mind until time is up.'],
        footer: `${st.votes.size} of ${voters().length} voted`,
        timer: timer(),
      };
    }

    function finalScreen(id) {
      const f = st.final;
      if (st.phase === 'finalReveal') {
        const row = f.result.find((r) => r.id === id);
        return {
          title: row?.micDrop ? 'Mic Drop!' : row?.top ? 'The Encore is yours!' : 'The Encore',
          lines: [row ? `${row.votes.length} vote${row.votes.length === 1 ? '' : 's'}: +${row.pts}` : 'You sat this one out.', `You're in ${place(id)}.`],
          footer: 'Final scores next',
        };
      }
      const opts = f.order.map((a, i) => ({ a, i })).filter(({ a }) => a !== id);
      if (!opts.length) return { title: 'The Encore', cards: [promptCard(f.prompt)], lines: ['Watch the TV!'], footer: '' };
      const sel = st.votes.get(id);
      return {
        title: sel == null ? 'Pick your favorite' : 'Voted!',
        cards: [promptCard(f.prompt)],
        choose: { key: 'vote', options: opts.map(({ a, i }) => ({ id: String(i), label: f.answers.get(a).text, art: LETTERS[i], artColor: LETTER_COLORS[i % LETTER_COLORS.length] })), selected: sel == null ? undefined : String(f.order.indexOf(sel)) },
        lines: [f.answers.has(id) ? 'Your own answer is not on the list.' : 'Tap the funniest one.'],
        footer: `${st.votes.size} of ${voters().length} voted`,
        timer: timer(),
      };
    }

    function screenFor(id) {
      if (!inGame.has(id)) return { title: 'Show in progress', lines: ['You can join the next game. Enjoy the show on the TV!'] };
      if (st.phase === 'write' || st.phase === 'finalWrite') return writeScreen(id);
      if (st.phase === 'scores') {
        return { title: `End of ${roundName()}`, lines: [`You're in ${place(id)}.`, st.round + 1 === ROUNDS ? 'Next: The Encore. Everyone answers the same prompt, for triple points.' : 'Next round: double points!'], footer: roundName() };
      }
      if (st.phase === 'finalVote' || st.phase === 'finalReveal') return finalScreen(id);
      return duelScreen(id);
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
          case 'write':
          case 'finalWrite': {
            const need = roster.filter(connected);
            if (st.left <= 0 || (need.length && need.every(writingDone))) {
              if (st.phase === 'write') nextDuel();
              else {
                st.final.order = shuffle([...st.final.answers.keys()]);
                st.votes = new Map();
                if (st.final.order.length) setPhase('finalVote');
                else finalReveal();
              }
            }
            break;
          }
          case 'show':
            if (st.left <= 0) {
              if (st.skipVote) reveal();
              else setPhase('vote');
            }
            break;
          case 'vote': {
            const need = voters().filter(connected);
            if (st.left <= 0 || need.every((v) => st.votes.has(v))) reveal();
            break;
          }
          case 'finalVote': {
            const need = voters().filter(connected);
            if (st.left <= 0 || need.every((v) => st.votes.has(v))) finalReveal();
            break;
          }
          case 'reveal':
            if (st.left <= 0) nextDuel();
            break;
          case 'scores':
          case 'finalReveal':
            if (st.left <= 0) startRound();
            break;
        }
      },

      onAction(id, { key, value } = {}) {
        if (st.over || !inGame.has(id)) return;
        if (st.phase === 'write' || st.phase === 'finalWrite') {
          if (key === 'answer' && typeof value === 'string') answer(id, value);
          else if (key === 'spare' && !writingDone(id)) answer(id, spareFor(id), true);
          return;
        }
        if (key !== 'vote') return;
        if (st.phase === 'vote' && voters().includes(id) && (value === '0' || value === '1')) st.votes.set(id, Number(value));
        else if (st.phase === 'finalVote') {
          const a = st.final.order[Number(value)];
          if (a && a !== id && /^\d+$/.test(String(value))) st.votes.set(id, a);
        }
      },

      snapshot() {
        const d = st.duels[st.duel];
        const onStage = ['show', 'vote', 'reveal'].includes(st.phase) && d;
        const revealed = st.phase === 'reveal';
        const f = st.final;
        const finalOn = st.phase === 'finalVote' || st.phase === 'finalReveal';
        return {
          phase: st.phase,
          seq: st.seq,
          round: st.round,
          rounds: ROUNDS,
          left: st.left,
          limit: st.limit,
          done: ['write', 'finalWrite'].includes(st.phase) ? roster.filter(writingDone) : [],
          voted: [...st.votes.keys()],
          duel: onStage
            ? {
                n: st.duel + 1,
                of: st.duels.length,
                prompt: d.prompt,
                answers: d.answers.map((a) => (a ? { text: a.text, spare: revealed && a.spare } : null)),
                by: revealed ? d.by : null,
                result: revealed ? st.result : null,
                voters: voters(),
                noVote: !!st.skipVote, // an Echo or a missing answer: no vote, straight to the reveal
              }
            : null,
          final:
            st.round === ROUNDS && f
              ? {
                  prompt: f.prompt,
                  answers: finalOn ? f.order.map((a) => ({ text: f.answers.get(a).text, spare: st.phase === 'finalReveal' && f.answers.get(a).spare })) : [],
                  result: st.phase === 'finalReveal' ? f.result : null,
                }
              : null,
          last: Object.fromEntries(st.last),
          // Text the narrator will read soon, so the TV can make it ahead (it isn't drawn on the screen):
          // this round's prompts and each answer as it comes in, and the encore's prompt before it starts.
          soon: {
            prompts: st.phase === 'write' ? st.duels.map((d) => d.prompt) : [],
            answers: st.phase === 'write' ? st.duels.flatMap((d) => d.answers.filter(Boolean).map((a) => a.text)) : st.phase === 'finalWrite' ? [...st.final.answers.values()].map((a) => a.text) : [],
            encore: st.round === ROUNDS - 1 && st.finalPrompt && !['write'].includes(st.phase) ? st.finalPrompt : null,
          },
          players: roster.map((id) => ({ id, name: name(id), color: color(id), seat: players.get(id)?.colorIndex, bot: isBot(id), connected: connected(id), score: score.get(id) })),
        };
      },

      playerView(id) {
        const screen = screenFor(id);
        return { screen: { art: 'openmic', ...screen, mode: st.over ? undefined : phoneMode(screen) } };
      },

      // While answers are being written, a dropped phone pauses the game (the TV counts down for
      // them): their answers make the duels. Votes don't wait; the others' votes are enough.
      waitingOn: () => (st.phase === 'write' || st.phase === 'finalWrite' ? roster.filter((id) => !writingDone(id)) : []),

      isOver: () => st.over,

      results() {
        const standings = roster.map((id) => ({ id, name: name(id), color: color(id), score: score.get(id) })).sort((a, b) => b.score - a.score);
        const top = standings[0];
        const tie = standings[1] && standings[1].score === top.score;
        return { title: tie ? 'A tie for headliner!' : `${top?.name ?? 'Nobody'} headlines the club!`, standings };
      },
    };

    startRound();
    return api;
  },
};

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
const pick = (list) => list[Math.floor(Math.random() * list.length)];
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
