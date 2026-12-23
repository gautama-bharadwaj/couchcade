// Doodle Post: draw it, guess it, pass it on. A drawing-and-guessing relay for 4–10.
//
// Everyone has a sketchbook. At the start each player picks a secret word for their own book.
// Then the books go round the table, one seat at a time, all at once: whoever gets a book either
// draws the last thing written in it, or (if the last page is a drawing) writes what they think
// it shows. You only ever see the page just before yours. Pages alternate draw, guess, draw…
// and every book ends on a guess:
//   - an even number of players: you draw your own word first, then it goes round to everyone;
//   - an odd number: your book starts with the next player drawing your word.
// Then the mail is opened: on the TV, book by book, page by page (the owner turns the pages from
// their phone), and everyone votes for their favourite page in it.
//
// Scoring (it's mostly for laughs):
//   a guess that matches the word the drawing was meant to be: +1 to the guesser and +1 to the artist
//   each vote a page gets: +1 (a gold star) to whoever made it; you can't vote for your own pages.
//
// With 10 players a book stops at 8 pages, so it doesn't reach the last two seats.
// Bots draw from a small sketchbook of doodles (server/games/doodle-bots.js) and guess.

import { ALL as WORDS } from './doodle-words.js';
import { botGuess, doodleFor, drawDoodle } from './doodle-bots.js';
import { MAX_CHARS, decodeInk } from '../../public/art/ink.js';

import { phoneMode } from './phone-mode.js';

const T = { pick: 25, draw: 80, guess: 35, vote: 15, tally: 6 };
// Each page shows this long when its owner doesn't turn it sooner (a drawing draws itself first).
const SHOW_S = { word: 4, draw: 8, guess: 5 };
const MIN_PAGE_S = 1.5; // the owner can't flip faster than this
const GUESS_MAX = 40;
const MAX_PAGES = 8;

export default {
  id: 'doodle',
  title: 'Doodle Post',
  tab: 'board',
  icon: '✏️',
  description: 'Draw it, guess it, pass it on. Then open the mail and see what your word became.',
  minPlayers: 4,
  maxPlayers: 10,
  controller: { type: 'screens' },
  maxActionValue: MAX_CHARS, // drawings travel as a phone action (see public/art/ink.js)
  // How to play, shown on the TV at the start (host can skip). Pictures: public/tv/games/rules/doodle.js.
  rules: [
    { art: 'word', title: 'A secret word', text: 'Everyone has a sketchbook. Pick a secret word for yours, then the books go round.' },
    { art: 'draw', title: 'Draw it', text: 'Draw the word on your phone. No letters or numbers, just pictures!' },
    { art: 'pass', title: 'Pass it on', text: 'The next player sees only your drawing and writes what they think it is. The next one draws that guess, and so on.' },
    { art: 'reveal', title: 'Open the mail', text: 'At the end, every book is shown on the TV, page by page. The owner turns the pages.' },
    { art: 'score', title: 'Matches and stars', text: 'A guess that matches scores for the guesser and the artist. Then vote for the best page in each book: every vote is a gold star.' },
  ],

  create({ players }) {
    const roster = shuffle([...players.values()].filter((p) => p.connected).map((p) => p.id));
    const n = roster.length;
    const seat = new Map(roster.map((id, i) => [id, i]));
    // Which seat after the owner does each page: even tables start with the owner drawing.
    // At most 8 pages a book (10 players), so the passing and the show don't drag. Every page count
    // here is even, so every book still ends on a guess.
    const offsets = (n % 2 === 0 ? [...Array(n).keys()] : [...Array(n).keys()].slice(1)).slice(0, MAX_PAGES);
    const name = (id) => players.get(id)?.name ?? '?';
    const colorOf = (id) => players.get(id)?.color ?? '#888';
    const isBot = (id) => !!players.get(id)?.bot;
    const connected = (id) => !!players.get(id)?.connected;
    const score = new Map(roster.map((id) => [id, 0]));

    const deck = shuffle([...WORDS]);
    const books = roster.map((owner) => ({ owner, options: deck.splice(0, 3), pages: [], home: false }));

    let clock = 0;
    let acc = 0;
    const st = {
      phase: 'pick', // pick → draw → guess → draw … → show → vote → tally → show (next book) … → over
      step: -1, // index into offsets while passing
      left: T.pick,
      limit: T.pick,
      phaseAt: 0,
      seq: 0,
      done: new Set(), // players finished with this phase
      drafts: new Map(), // player -> ink text of the drawing in progress
      book: 0, // the book being shown
      page: 0, // the page showing
      pageAt: 0,
      votes: new Map(), // voter -> page index
      over: false,
    };

    const kindAt = (step) => (step % 2 === 0 ? 'draw' : 'guess');
    const holder = (b, step) => roster[(b + offsets[step]) % n];
    const bookOf = (id, step) => (seat.get(id) - offsets[step] + n * 2) % n;
    /** The last thing written in a book (its word, or the latest guess that isn't blank). */
    const promptOf = (book) => [...book.pages].reverse().find((p) => p.kind !== 'draw' && p.text)?.text ?? '';

    function setPhase(phase, limit) {
      st.phase = phase;
      st.left = st.limit = limit;
      st.phaseAt = clock;
      st.done = new Set();
      st.seq++;
      scheduleBots();
    }

    // ---- Passing the books --------------------------------------------------------
    function pickWord(id, word) {
      const b = seat.get(id);
      if (st.done.has(id) || !books[b].options.includes(word)) return;
      books[b].pages = [{ kind: 'word', by: id, text: word }];
      st.done.add(id);
    }

    function nextStep() {
      st.step++;
      st.drafts = new Map();
      if (st.step >= offsets.length) return startShow(0);
      setPhase(kindAt(st.step), T[kindAt(st.step)]);
    }

    /** Hands in a player's page for this step (whatever they have, if time ran out). */
    function handIn(id, guess) {
      if (st.done.has(id)) return;
      const book = books[bookOf(id, st.step)];
      if (st.phase === 'draw') {
        // Each drawing remembers what it was meant to be, for matching the guess after it.
        book.pages.push({ kind: 'draw', by: id, ink: st.drafts.get(id) ?? '', from: promptOf(book), meant: botMeant.get(id) ?? null });
      } else {
        const drawing = book.pages.at(-1);
        const text = cleanGuess(guess);
        book.pages.push({ kind: 'guess', by: id, text: text || null, match: !!text && drawing?.kind === 'draw' && sameWords(text, drawing.from) });
      }
      st.done.add(id);
    }

    function endStep() {
      for (const id of roster) handIn(id, null);
      nextStep();
    }

    // ---- Opening the mail ---------------------------------------------------------
    function startShow(b) {
      st.book = b;
      st.page = 0;
      st.pageAt = clock;
      st.votes = new Map();
      setPhase('show', 0);
    }

    function turnPage() {
      const book = books[st.book];
      if (st.page + 1 < book.pages.length) {
        st.page++;
        st.pageAt = clock;
        st.seq++;
        const p = book.pages[st.page];
        // Matches score as they're shown, so the points land with the laugh.
        if (p.kind === 'guess' && p.match && !p.scored) {
          p.scored = true;
          score.set(p.by, score.get(p.by) + 1);
          const artist = book.pages[st.page - 1]?.by;
          if (artist != null) score.set(artist, score.get(artist) + 1);
        }
        if (st.page === book.pages.length - 1) book.home = !!p.text && sameWords(p.text, book.pages[0].text);
        scheduleBots();
      } else {
        setPhase('vote', T.vote);
      }
    }

    const votable = (book, id) => book.pages.map((p, i) => [p, i]).filter(([p]) => p.kind !== 'word' && p.by !== id && (p.kind === 'guess' ? !!p.text : !!p.ink)).map(([, i]) => i);
    const voters = () => roster.filter((id) => votable(books[st.book], id).length);

    function endVote() {
      const book = books[st.book];
      for (const [, i] of st.votes) {
        const p = book.pages[i];
        p.stars = (p.stars ?? 0) + 1;
        score.set(p.by, score.get(p.by) + 1);
      }
      setPhase('tally', T.tally);
    }

    // ---- Bots ---------------------------------------------------------------------
    const botAt = new Map();
    const botMeant = new Map(); // bot -> the doodle it drew this step
    function scheduleBots() {
      const [lo, hi] = { pick: [1, 3], draw: [6, 18], guess: [3, 9], show: [99, 99], vote: [2, 7], tally: [99, 99] }[st.phase];
      for (const id of roster) if (isBot(id)) botAt.set(id, clock + lo + Math.random() * (hi - lo));
      if (st.phase === 'draw') botMeant.clear();
    }

    function botThink() {
      for (const id of roster) {
        if (!isBot(id) || clock < botAt.get(id)) continue;
        botAt.set(id, Infinity);
        if (st.phase === 'pick') pickWord(id, pick(books[seat.get(id)].options));
        else if (st.phase === 'draw') {
          const doodle = doodleFor(promptOf(books[bookOf(id, st.step)]));
          botMeant.set(id, doodle);
          st.drafts.set(id, drawDoodle(doodle));
          handIn(id);
        } else if (st.phase === 'guess') {
          const drawing = books[bookOf(id, st.step)].pages.at(-1);
          handIn(id, botGuess(drawing?.meant, drawing?.from));
        } else if (st.phase === 'vote') {
          const opts = votable(books[st.book], id);
          if (opts.length) st.votes.set(id, pick(opts));
        }
      }
    }

    // ---- Phone screens ------------------------------------------------------------
    const timer = () => ({ left: st.left, limit: st.limit });
    const stepLabel = () => `Page ${st.step + 1} of ${offsets.length}`;
    const pageLabel = (book, p, i) => {
      if (p.kind === 'word') return `The word: “${p.text}”`;
      if (p.kind === 'draw') return `${i}. ${name(p.by)}'s drawing`;
      return `${i}. ${name(p.by)}: “${p.text ?? '…'}”`;
    };

    function screenFor(id) {
      if (!seat.has(id)) return { title: 'Game in progress', lines: ['You can join the next game. Watch the TV!'] };
      const waiting = (title, extra = {}) => ({
        title,
        lines: ['Waiting for the others…'],
        footer: `${roster.filter((p) => !st.done.has(p)).length} still going`,
        timer: timer(),
        ...extra,
      });

      if (st.phase === 'pick') {
        const book = books[seat.get(id)];
        const chosen = book.pages[0]?.text;
        return {
          title: chosen ? 'Your secret word' : 'Pick a secret word',
          lines: [chosen ? 'Waiting for the others…' : offsets[0] === 0 ? 'You draw it first, then your book goes round.' : 'The next player will draw it.'],
          choose: { key: 'word', options: book.options.map((w) => ({ id: w, label: cap(w), art: 'envelope', artColor: colorOf(id) })), selected: chosen ?? null, locked: !!chosen },
          footer: chosen ? `${roster.filter((p) => !st.done.has(p)).length} still choosing` : '',
          timer: timer(),
        };
      }

      if (st.phase === 'draw' || st.phase === 'guess') {
        const b = bookOf(id, st.step);
        const book = books[b];
        const owner = book.owner === id ? 'your own book' : `${name(book.owner)}'s book`;
        if (st.phase === 'draw') {
          const draft = st.drafts.get(id) ?? '';
          if (st.done.has(id)) return waiting('Sent!', { sketch: { id: `s${st.step}b${b}`, strokes: book.pages.at(-1)?.ink ?? '', locked: true, small: true } });
          return {
            title: `Draw: “${cap(promptOf(book))}”`,
            lines: [`In ${owner}. No letters or numbers!`],
            sketch: { key: 'sketch', id: `s${st.step}b${b}`, strokes: draft },
            actions: [{ key: 'done', label: 'Done, pass it on', disabled: !draft }],
            footer: stepLabel(),
            timer: timer(),
          };
        }
        const drawing = book.pages.at(-1);
        if (st.done.has(id)) return waiting('Sent!', { cards: [{ label: `“${cap(book.pages.at(-1)?.text ?? '…')}”`, sub: 'Your guess', color: colorOf(id), art: 'pencil', artColor: colorOf(id) }] });
        return {
          title: 'What is this?',
          lines: [drawing?.ink ? `From ${owner}. Write what you think it shows.` : 'The artist ran out of ink! Make something up.'],
          sketch: { id: `s${st.step}b${b}`, strokes: drawing?.ink ?? '', locked: true },
          input: { key: 'guess', placeholder: 'Your guess', maxLength: GUESS_MAX, submitLabel: 'Send' },
          footer: stepLabel(),
          timer: timer(),
        };
      }

      const book = books[st.book];
      const ownerName = name(book.owner);
      if (st.phase === 'show') {
        const p = book.pages[st.page];
        const mine = book.owner === id;
        const last = st.page === book.pages.length - 1;
        const view = {
          title: mine ? 'Your book is on the TV' : `${ownerName}'s book`,
          lines: [mine ? 'Turn the pages when everyone has had a look.' : 'Watch the TV!'],
          footer: `Book ${st.book + 1} of ${n} · page ${st.page + 1} of ${book.pages.length}`,
        };
        if (p.kind === 'draw') view.sketch = { id: `show${st.book}:${st.page}`, strokes: p.ink, locked: true, small: true };
        else view.cards = [{ label: `“${cap(p.text ?? '…')}”`, sub: p.kind === 'word' ? 'The secret word' : `${name(p.by)}'s guess`, color: colorOf(p.by), art: p.kind === 'word' ? 'envelope' : 'pencil', artColor: colorOf(p.by) }];
        if (mine) view.actions = [{ key: 'next', label: last ? 'Done, time to vote' : 'Next page ▶', disabled: clock - st.pageAt < MIN_PAGE_S }];
        return view;
      }
      if (st.phase === 'vote') {
        const opts = votable(book, id);
        if (!opts.length) return { title: 'Voting', lines: ['Everyone is picking the best page.'], timer: timer() };
        return {
          title: 'Best page?',
          lines: [`Give a gold star to your favourite page in ${book.owner === id ? 'your' : `${ownerName}'s`} book.`],
          choose: {
            key: 'vote',
            selected: st.votes.has(id) ? String(st.votes.get(id)) : null,
            options: opts.map((i) => ({ id: String(i), label: pageLabel(book, book.pages[i], i), sub: book.pages[i].kind === 'draw' ? `Drew “${book.pages[i].from ?? '…'}”` : 'Guess', art: book.pages[i].kind === 'draw' ? `ink:${book.pages[i].ink}` : 'pencil', artColor: colorOf(book.pages[i].by) })),
          },
          footer: `${st.votes.size} of ${voters().length} voted`,
          timer: timer(),
        };
      }
      // tally
      const stars = book.pages.reduce((s, p) => s + (p.by === id ? p.stars ?? 0 : 0), 0);
      return { title: stars ? `+${stars} star${stars === 1 ? '' : 's'}!` : 'Stars!', lines: [book.home ? `“${book.pages[0].text}” made it all the way home!` : 'Next book coming up…'], cards: [{ label: `You have ${score.get(id)} points`, color: colorOf(id), art: 'star', artColor: '#ffd23f' }] };
    }

    // ---- TV -----------------------------------------------------------------------
    const pageOut = (p) => ({ kind: p.kind, by: p.by, text: p.text ?? null, ink: p.ink ?? null, match: !!p.match, stars: p.stars ?? 0 });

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
        // A phone that dropped and didn't come back while the TV counted down (see waitingOn) hands
        // in what it has, so nobody waits on it.
        const away = (id) => !!players.get(id)?.gone;
        switch (st.phase) {
          case 'pick':
            for (const id of roster) if (away(id)) pickWord(id, books[seat.get(id)].options[0]);
            if (st.left <= 0 || st.done.size === n) {
              for (const id of roster) if (!st.done.has(id)) pickWord(id, pick(books[seat.get(id)].options));
              nextStep();
            }
            break;
          case 'draw':
          case 'guess':
            for (const id of roster) if (away(id)) handIn(id, null);
            if (st.left <= 0 || st.done.size === n) endStep();
            break;
          case 'show': {
            const book = books[st.book];
            const p = book.pages[st.page];
            const ownerHere = connected(book.owner) && !isBot(book.owner);
            // The owner turns the pages; if they're a bot or away, the pages turn by themselves.
            const wait = SHOW_S[p.kind] * (ownerHere ? 2.5 : 1);
            if (clock - st.pageAt >= wait) turnPage();
            break;
          }
          case 'vote': {
            const need = voters().filter((id) => connected(id));
            if (st.left <= 0 || need.every((id) => st.votes.has(id))) endVote();
            break;
          }
          case 'tally':
            if (st.left <= 0) {
              if (st.book + 1 < n) startShow(st.book + 1);
              else st.over = true;
            }
            break;
        }
      },

      onAction(id, { key, value }) {
        if (st.over || !seat.has(id)) return;
        if (key === 'word' && st.phase === 'pick') return pickWord(id, String(value ?? ''));
        if (st.phase === 'draw' && !st.done.has(id)) {
          if (key === 'sketch' && decodeInk(value) != null) st.drafts.set(id, value);
          else if (key === 'done' && st.drafts.get(id)) handIn(id);
          return;
        }
        if (st.phase === 'guess' && key === 'guess' && cleanGuess(value)) return handIn(id, value);
        if (st.phase === 'show' && key === 'next' && books[st.book].owner === id && clock - st.pageAt >= MIN_PAGE_S) return turnPage();
        if (st.phase === 'vote' && key === 'vote') {
          const i = Number(value);
          if (votable(books[st.book], id).includes(i)) st.votes.set(id, i);
        }
      },

      snapshot() {
        const out = {
          phase: st.phase,
          seq: st.seq,
          left: st.left,
          limit: st.limit,
          step: st.step + 1,
          steps: offsets.length,
          players: roster.map((id) => ({ id, name: name(id), color: colorOf(id), seat: players.get(id)?.colorIndex, connected: connected(id), bot: isBot(id), score: score.get(id), done: st.done.has(id) })),
        };
        if (st.phase === 'pick' || st.phase === 'draw' || st.phase === 'guess') {
          // Where each book is now (nothing of what's in them).
          out.books = books.map((b, i) => ({ owner: b.owner, holder: st.step < 0 ? b.owner : holder(i, st.step) }));
        } else {
          const book = books[st.book];
          const all = st.phase !== 'show';
          out.show = {
            book: st.book,
            books: n,
            owner: book.owner,
            page: st.page,
            total: book.pages.length,
            pages: book.pages.slice(0, all ? book.pages.length : st.page + 1).map(pageOut),
            home: st.page === book.pages.length - 1 || all ? book.home : false,
            voted: st.phase === 'vote' ? [...st.votes.keys()] : [],
          };
        }
        return out;
      },

      playerView(id) {
        const screen = screenFor(id);
        return { screen: { art: 'doodle', ...screen, mode: st.over ? undefined : phoneMode(screen) } }; // envelopes, pencils, stars (public/art/doodle.js)
      },

      // Everyone picks, draws and guesses at once, so the table waits for anyone still going whose
      // phone dropped. The show and the vote go on without them (pages turn by themselves).
      waitingOn: () => (['pick', 'draw', 'guess'].includes(st.phase) && !st.over ? roster.filter((id) => !st.done.has(id)) : []),

      isOver: () => st.over,

      results() {
        const standings = roster.map((id) => ({ id, name: name(id), color: colorOf(id), score: score.get(id) })).sort((a, b) => b.score - a.score);
        const top = standings[0];
        const tied = standings.filter((s) => s.score === top?.score).length > 1;
        return { title: !top ? 'Doodle Post' : tied ? "It's a tie!" : `${top.name} wins the Golden Pencil!`, standings };
      },
    };

    setPhase('pick', T.pick);
    return api;
  },
};

// ---- Words -----------------------------------------------------------------------------
function cleanGuess(text) {
  return String(text ?? '').replace(/[^\p{L}\p{N} '!?,.&-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, GUESS_MAX);
}

const ARTICLES = new Set(['a', 'an', 'the', 'some']);
// Other names for words in the list (bunny counts for rabbit). Matched word by word, after plurals.
const SAME_AS = {
  bunny: 'rabbit', plane: 'airplane', aeroplane: 'airplane', tv: 'television', telly: 'television',
  burger: 'hamburger', doughnut: 'donut', bike: 'bicycle', telephone: 'phone', cellphone: 'phone',
  moustache: 'mustache', ufo: 'flying saucer',
};
const norm = (s) =>
  String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/)
    .filter((w) => w && !ARTICLES.has(w))
    .map((w) => w.replace(/(ies)$/, 'y').replace(/(?<=[^s])s$/, ''))
    .map((w) => SAME_AS[w] ?? w).join(' ');

// Real words that are one letter away from a word in the list. A guess that spells one of these
// (or another word from the list, like "house" for "horse") meant something else: it's not a typo.
const NEAR_WORDS = `
  ample apply piazza share sharp spark stark shack while whole snarl slider shake stake snare moose mousse
  money cattle bride bridle inland clout lighting plant dessert trail trait racket rocker track trunk truce
  traitor shooter canon ferry glass crowd scare scary chain choir cloak click crock hamper lander bloom brook
  cheat chess crest align showman heard metal sauce braid brawn scoring storing snorting tackle trickle tinkle
  bullet ballot boring capping cramping clamping knotting printing pointing panting manic thick flight fright
  sonar ellipse shouting blank block paddle parry patty welding weeding wishing wasting shipping stopping
  packing parting meteor resolving revolting mommy genre fairly trill mobster defective friend freed caddy
  battle babble bumble flaming squad hunted taster vocation beech bench bleach breach coach cough crouch broker
  prance price massage jingle juggle udder swing string stink sling stung hoarse horde hose
`;
const REAL_WORDS = new Set([...WORDS, ...NEAR_WORDS.split(/\s+/)].flatMap((w) => norm(w).split(' ')).filter(Boolean));

/** Does a guess say the same thing as a word (ignoring case, accents, a/the, plurals, other names
 *  like "bunny", and one typo that doesn't spell a different real word)? */
export function sameWords(a, b) {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return false;
  if (x === y || x.replace(/ /g, '') === y.replace(/ /g, '')) return true;
  if (Math.min(x.length, y.length) < 5 || editDistance(x, y) > 1) return false;
  const meant = new Set(y.split(' '));
  return !x.split(' ').some((w) => !meant.has(w) && REAL_WORDS.has(w));
}

function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

const cap = (s) => String(s ?? '').charAt(0).toUpperCase() + String(s ?? '').slice(1);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

