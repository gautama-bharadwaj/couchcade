// Fox in the Henhouse: a hidden-team voting game. Most players are hens; a few are foxes in chicken
// suits, and one of them is the Boss Fox. Hens win by filling the nest with 5 eggs or by chasing
// off the Boss Fox. Foxes win by digging 6 tunnels under the fence, or by getting the Boss Fox
// voted in as Keeper once 3 tunnels are dug.
//
// Each round:
//   1. The Rooster (the job goes round the table) picks a Keeper. The last elected Keeper can't be
//      picked again, nor the last Rooster (unless 5 or fewer are left in the coop).
//   2. Everyone still in the coop votes yes or no on the pair. More yes than no elects them;
//      otherwise the Squabble meter goes up, and on the third failed vote in a row the coop panics:
//      the top card of the feed sack is played, with no power, and the term limits are forgotten.
//   3. The Rooster draws 3 cards (Egg or Tunnel), secretly tosses one and passes two to the
//      Keeper, who plays one. Then both may tell the coop what they saw (fibbing allowed).
//   4. Some tunnels give the Rooster a power (see TRACKS): peek at the next 3 cards, sniff out one
//      player's team, pick the next Rooster, or chase a player out of the coop for good.
//   5. From the fifth tunnel on, the Keeper may ask to bury both cards; if the Rooster agrees,
//      nothing is played and the Squabble meter goes up.
// Foxes know each other and the Boss Fox. In games of 5 or 6 the Boss Fox knows the foxes too; in
// bigger games the Boss Fox doesn't know who the other foxes are.
// The deck has 6 Eggs and 11 Tunnels; when fewer than 3 are left, the tossed cards are shuffled back.
//
// Designed for 5–10 players (TRACKS and FOXES cover 9 and 10).
// Bots (lobby "Add bot") play from the bot section below; they read the votes, the cards played
// and everyone's claims, and foxes lie.

import { phoneMode } from './phone-mode.js';

export const EGGS_TO_WIN = 5;
export const TUNNELS_TO_WIN = 6;
const DECK_EGGS = 6;
const DECK_TUNNELS = 11;
const BOSS_LOCK = 3; // tunnels after which electing the Boss Fox as Keeper wins for the foxes
const BURY_FROM = 5; // tunnels after which the Keeper may ask to bury both cards
const SQUABBLE_MAX = 3;

/** Fox powers by player count: TRACK[i] is the power for the (i+1)th tunnel. */
export function trackFor(n) {
  if (n <= 6) return [null, null, 'peek', 'chase', 'chase', null];
  if (n <= 8) return [null, 'sniff', 'pick', 'chase', 'chase', null];
  return ['sniff', 'sniff', 'pick', 'chase', 'chase', null];
}
/** Foxes besides the Boss Fox. */
export const foxesFor = (n) => (n <= 6 ? 1 : n <= 8 ? 2 : 3);

const T = { roles: 30, nominate: 75, vote: 45, rooster: 45, keeper: 45, bury: 25, power: 60, view: 15, tally: 4, enact: 4.5, chaos: 4.5, chased: 4.5, over: 14 };
const AWAY_SECONDS = 8;

export const ROLE_LABEL = { hen: 'Hen', fox: 'Fox', boss: 'Boss Fox' };
export const ROLE_COLOR = { hen: '#17473a', fox: '#5c2a12', boss: '#7a1f3d' }; // deep tones, never a seat colour
const POWER_TEXT = {
  peek: 'Peek in the feed sack',
  sniff: 'Sniff test',
  pick: 'Pick the next Rooster',
  chase: 'Chase someone off',
};
const teamOf = (role) => (role === 'hen' ? 'hen' : 'fox');
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const eggWords = (eggs, of) => {
  const t = of - eggs;
  if (!t) return of === 3 ? '3 eggs' : '2 eggs';
  if (!eggs) return of === 3 ? '3 tunnels' : '2 tunnels';
  return `${plural(eggs, 'egg')}, ${plural(t, 'tunnel')}`;
};

export default {
  id: 'henhouse',
  title: 'Fox in the Henhouse',
  tab: 'board',
  icon: '🦊',
  description: 'Hens vote, foxes fib. Pass the cards, fill the nest, and find the Boss Fox.',
  minPlayers: 5,
  maxPlayers: 10,
  controller: { type: 'screens' },
  // How to play, shown on the TV at the start (host can skip). Pictures: public/tv/games/rules/henhouse.js.
  rules: [
    { art: 'teams', title: 'Hens, and foxes in disguise', text: 'Most of you are hens. A few are foxes in chicken suits, and one is the Boss Fox. Foxes know each other. Hens know nobody. Hold the card on your phone to peek at yours.' },
    { art: 'elect', title: 'The Rooster picks a Keeper', text: 'Each round a new Rooster picks a Keeper, and everyone votes yes or no. Three failed votes in a row and the coop panics: the top card gets played.' },
    { art: 'cards', title: 'Pass the cards', text: 'The Rooster draws three cards, secretly tosses one, and passes two. The Keeper plays one. Nobody else sees them, so talk it out. Foxes fib.' },
    { art: 'tracks', title: 'Eggs or tunnels', text: 'Five eggs in the nest and the hens win. Six tunnels under the fence and the foxes win.' },
    { art: 'powers', title: 'Tunnels give powers', text: 'Some tunnels give the Rooster a power: peek at the next cards, sniff out a player\'s team, pick the next Rooster, or chase a player out of the coop.' },
    { art: 'boss', title: 'Find the Boss Fox', text: 'Chase off the Boss Fox and the hens win. But once three tunnels are dug, if the Boss Fox is voted in as Keeper, the foxes win.' },
  ],

  create({ players }) {
    const order = shuffle([...players.values()].filter((p) => p.connected).map((p) => p.id));
    const n = order.length;
    const name = (id) => players.get(id)?.name ?? '?';
    const color = (id) => players.get(id)?.color ?? '#888';
    const isBot = (id) => !!players.get(id)?.bot;
    const online = (id) => !!players.get(id)?.connected;
    const track = trackFor(n);

    // Deal the roles.
    const roles = new Map();
    const dealt = shuffle(order);
    roles.set(dealt[0], 'boss');
    for (let i = 1; i <= foxesFor(n); i++) roles.set(dealt[i], 'fox');
    for (const id of order) if (!roles.has(id)) roles.set(id, 'hen');
    const bossId = dealt[0];
    const foxIds = order.filter((id) => roles.get(id) === 'fox');
    const bossKnows = n <= 6;
    /** Who `id` knows to be on the fox team (not counting themselves). */
    const knownFoxes = (id) => {
      const r = roles.get(id);
      if (r === 'fox') return order.filter((o) => o !== id && roles.get(o) !== 'hen');
      if (r === 'boss' && bossKnows) return foxIds;
      return [];
    };

    let clock = 0;
    let seq = 0;
    const st = {
      phase: 'roles',
      left: T.roles,
      limit: T.roles,
      then: null, // what happens when a show phase's time runs out
      rooster: null,
      nominee: null,
      keeper: null,
      prevRooster: null,
      prevKeeper: null,
      rot: -1, // seat of the last regular Rooster (a picked Rooster doesn't move it)
      squabble: 0,
      eggs: 0,
      tunnels: 0,
      deck: shuffle([...Array(DECK_EGGS).fill('egg'), ...Array(DECK_TUNNELS).fill('tunnel')]),
      discard: 0,
      hand: [], // the cards with the Rooster (3) or the Keeper (2)
      votes: new Map(),
      shownVotes: null, // the last vote, revealed: { yes: [ids], no: [ids], passed }
      history: [], // [{ n, rooster, keeper, result: 'egg' | 'tunnel' | 'buried' | 'chaos', claims: { [id]: eggs | 'quiet' }, yes, truth }]
      ready: new Set(),
      alive: new Set(order),
      cleared: new Set(), // voted in as Keeper with 3+ tunnels and the game went on: not the Boss Fox
      sniffed: new Set(),
      power: null, // the power the Rooster is using now
      view: null, // what the Rooster sees after peek or sniff: { kind, cards? , target?, team? }
      buryRefused: false,
      log: [],
      last: { seq: 0, kind: 'start' },
      winner: null, // 'hens' | 'foxes'
      why: '',
      over: false,
      round: 0,
    };
    const notes = new Map(order.map((id) => [id, []])); // private: sniff results, what you peeked

    const say = (line) => {
      st.log.push(line);
      if (st.log.length > 5) st.log.shift();
    };
    const event = (kind, extra = {}) => (st.last = { seq: ++seq, kind, ...extra });
    const setPhase = (phase, secs, then = null) => {
      st.phase = phase;
      st.left = secs;
      st.limit = secs;
      st.then = then;
    };
    const aliveIds = () => order.filter((id) => st.alive.has(id));

    function nextAliveAfter(seat) {
      for (let k = 1; k <= n; k++) {
        const id = order[(seat + k + n) % n];
        if (st.alive.has(id)) return id;
      }
      return order[0];
    }

    function eligible() {
      const many = st.alive.size > 5;
      const list = aliveIds().filter((id) => id !== st.rooster && id !== st.prevKeeper && !(many && id === st.prevRooster));
      return list.length ? list : aliveIds().filter((id) => id !== st.rooster);
    }

    function ensureDeck() {
      if (st.deck.length >= 3) return false;
      // Shuffle the tossed cards back in: rebuild from what's not on the boards.
      const eggs = DECK_EGGS - st.eggs;
      const tunnels = DECK_TUNNELS - st.tunnels;
      st.deck = shuffle([...Array(eggs).fill('egg'), ...Array(tunnels).fill('tunnel')]);
      st.discard = 0;
      say('The tossed cards go back in the feed sack');
      return true;
    }

    // ---- Flow -------------------------------------------------------------------------------

    function newRound(picked = null) {
      st.round++;
      if (picked) st.rooster = picked;
      else {
        st.rooster = nextAliveAfter(st.rot);
        st.rot = order.indexOf(st.rooster);
      }
      st.nominee = null;
      st.keeper = null;
      st.hand = [];
      st.power = null;
      st.view = null;
      st.buryRefused = false;
      st.shownVotes = null;
      setPhase('nominate', T.nominate);
      event('rooster', { id: st.rooster, picked: !!picked });
      say(`${name(st.rooster)} is the Rooster${picked ? ' (picked)' : ''}`);
      botSoon(st.rooster);
    }

    function nominate(id) {
      st.nominee = id;
      st.votes = new Map();
      setPhase('vote', T.vote);
      event('nominate', { rooster: st.rooster, nominee: id });
      say(`${name(st.rooster)} picks ${name(id)} as Keeper`);
      for (const v of aliveIds()) if (isBot(v)) botAt.set(v, clock + rand(1.2, 4.5));
    }

    function castVote(id, yes) {
      if (st.phase !== 'vote' || !st.alive.has(id)) return;
      st.votes.set(id, !!yes);
      if (aliveIds().every((v) => st.votes.has(v) || !online(v))) tally();
    }

    function tally() {
      const yes = aliveIds().filter((v) => st.votes.get(v) === true);
      const no = aliveIds().filter((v) => st.votes.get(v) === false);
      const passed = yes.length > no.length;
      st.shownVotes = { yes, no, passed, rooster: st.rooster, nominee: st.nominee };
      event('tally', { passed, yes: yes.length, no: no.length });
      say(passed ? `Voted in, ${yes.length} to ${no.length}` : `Voted down, ${no.length} to ${yes.length}`);
      setPhase('tally', T.tally, () => (passed ? elected(yes) : failed()));
    }

    function elected(yes) {
      st.keeper = st.nominee;
      st.prevRooster = st.rooster;
      st.prevKeeper = st.keeper;
      st.squabble = 0;
      st.electedYes = yes;
      if (st.tunnels >= BOSS_LOCK) {
        if (st.keeper === bossId) return win('foxes', `${name(bossId)} is the Boss Fox, and was voted in as Keeper!`);
        st.cleared.add(st.keeper);
      }
      ensureDeck();
      st.hand = st.deck.splice(0, 3);
      st.truth = { drew: [...st.hand] };
      setPhase('rooster', T.rooster);
      event('draw', { rooster: st.rooster, keeper: st.keeper });
      botSoon(st.rooster);
    }

    function failed() {
      st.squabble++;
      event('squabble', { level: st.squabble });
      if (st.squabble >= SQUABBLE_MAX) return chaos();
      newRound();
    }

    function chaos() {
      ensureDeck();
      const card = st.deck.shift();
      st.squabble = 0;
      st.prevRooster = null;
      st.prevKeeper = null;
      st.history.push({ n: st.history.length + 1, rooster: null, keeper: null, result: 'chaos', card, claims: {}, yes: [] });
      place(card);
      event('chaos', { card });
      say(`Coop chaos! The top card was ${card === 'egg' ? 'an egg' : 'a tunnel'}`);
      setPhase('chaos', T.chaos, () => {
        ensureDeck();
        if (!checkTracks()) newRound();
      });
    }

    function place(card) {
      if (card === 'egg') st.eggs++;
      else st.tunnels++;
    }

    function checkTracks() {
      if (st.eggs >= EGGS_TO_WIN) return win('hens', 'Five eggs in the nest!'), true;
      if (st.tunnels >= TUNNELS_TO_WIN) return win('foxes', 'Six tunnels under the fence!'), true;
      return false;
    }

    function roosterToss(i) {
      const tossed = st.hand.splice(i, 1)[0];
      st.discard++;
      st.truth.passed = [...st.hand];
      st.truth.tossed = tossed;
      setPhase('keeper', T.keeper);
      event('pass', { rooster: st.rooster, keeper: st.keeper });
      botSoon(st.keeper);
    }

    function keeperPlay(i) {
      const card = st.hand.splice(i, 1)[0];
      st.discard += st.hand.length;
      st.hand = [];
      const rec = { n: st.history.length + 1, rooster: st.rooster, keeper: st.keeper, result: card, card, claims: {}, yes: st.electedYes ?? [], truth: st.truth };
      st.history.push(rec);
      place(card);
      event('enact', { card, rooster: st.rooster, keeper: st.keeper });
      say(`${name(st.keeper)} played ${card === 'egg' ? 'an egg' : 'a tunnel'}`);
      botLearnFromGov(rec);
      for (const id of [rec.rooster, rec.keeper]) if (isBot(id)) botAt.set(`claim:${id}`, clock + rand(2, 6));
      setPhase('enact', T.enact, afterEnact);
    }

    function afterEnact() {
      ensureDeck();
      if (checkTracks()) return;
      const card = st.history.at(-1).card;
      const power = card === 'tunnel' ? track[st.tunnels - 1] : null;
      if (!power) return newRound();
      st.power = power;
      say(`${name(st.rooster)} gets a power: ${POWER_TEXT[power]}`);
      if (power === 'peek') {
        st.view = { kind: 'peek', cards: st.deck.slice(0, 3) };
        notes.get(st.rooster).push({ label: `You peeked: ${st.view.cards.map((c) => (c === 'egg' ? 'Egg' : 'Tunnel')).join(', ')}`, sub: `Before round ${st.round + 1}`, art: 'peek' });
        setPhase('view', T.view, () => newRound());
        event('power', { kind: power, rooster: st.rooster });
        botSoon(st.rooster);
        return;
      }
      setPhase('power', T.power);
      event('power', { kind: power, rooster: st.rooster });
      botSoon(st.rooster);
    }

    function usePower(target) {
      const by = st.rooster;
      const kind = st.power;
      if (kind === 'sniff') {
        st.sniffed.add(target);
        const team = teamOf(roles.get(target));
        st.view = { kind, target, team };
        notes.get(by).push({ label: `${name(target)} is ${team === 'hen' ? 'a hen' : 'on the fox team'}`, sub: 'Your sniff test', art: team === 'hen' ? 'hen' : 'fox', color: color(target) });
        botLearn(by, target, team);
        event('sniff', { rooster: by, target });
        say(`${name(by)} sniffs ${name(target)}`);
        setPhase('view', T.view, () => newRound());
        return botSoon(by);
      }
      if (kind === 'pick') {
        event('pick', { rooster: by, target });
        say(`${name(by)} picks ${name(target)} as the next Rooster`);
        return newRound(target);
      }
      if (kind === 'chase') {
        st.alive.delete(target);
        st.chased = target;
        event('chase', { rooster: by, target });
        say(`${name(by)} chases ${name(target)} out of the coop`);
        if (target === bossId) return setPhase('chased', T.chased, () => win('hens', `${name(target)} was the Boss Fox!`));
        setPhase('chased', T.chased, () => newRound());
      }
    }

    function askBury() {
      setPhase('bury', T.bury);
      event('buryAsk', { keeper: st.keeper });
      say(`${name(st.keeper)} asks to bury both cards`);
      botSoon(st.rooster);
    }

    function answerBury(agree) {
      if (agree) {
        st.discard += st.hand.length;
        st.hand = [];
        st.history.push({ n: st.history.length + 1, rooster: st.rooster, keeper: st.keeper, result: 'buried', claims: {}, yes: st.electedYes ?? [], truth: st.truth });
        event('buried', { rooster: st.rooster, keeper: st.keeper });
        say('Both cards buried');
        ensureDeck();
        st.squabble++;
        if (st.squabble >= SQUABBLE_MAX) return chaos();
        return setPhase('enact', 2.5, () => newRound());
      }
      st.buryRefused = true;
      event('buryNo', { rooster: st.rooster });
      say(`${name(st.rooster)} says no: play a card`);
      setPhase('keeper', T.keeper);
      botSoon(st.keeper);
    }

    function win(side, why) {
      st.winner = side;
      st.why = why;
      st.hand = [];
      event('over', { winner: side });
      say(side === 'hens' ? 'The hens win!' : 'The foxes win!');
      setPhase('over', T.over, () => (st.over = true));
    }

    /** Claims: what a Rooster drew (eggs of 3) or a Keeper got (eggs of 2). Fibbing allowed. */
    function claimable(id) {
      const rec = st.history.at(-1);
      if (!rec || st.phase === 'over' || !['egg', 'tunnel'].includes(rec.result)) return null;
      if (id !== rec.rooster && id !== rec.keeper) return null;
      if (rec.claims[id] !== undefined) return null;
      return rec;
    }
    function claim(id, value) {
      const rec = claimable(id);
      if (!rec) return;
      if (value !== 'quiet') value = Math.min(value, id === rec.rooster ? 3 : 2);
      rec.claims[id] = value;
      event('claim', { id, value, role: id === rec.rooster ? 'rooster' : 'keeper' });
      if (value !== 'quiet') say(`${name(id)} says: ${id === rec.rooster ? 'I drew' : 'I got'} ${eggWords(value, id === rec.rooster ? 3 : 2)}`);
    }

    // ---- Timeouts ---------------------------------------------------------------------------

    function timeout() {
      if (st.then) {
        const f = st.then;
        st.then = null;
        return f();
      }
      const ph = st.phase;
      if (ph === 'roles') return newRound();
      if (ph === 'nominate') return nominate(pick(eligible()));
      if (ph === 'vote') return tally();
      if (ph === 'rooster') return roosterToss(Math.floor(Math.random() * 3));
      if (ph === 'keeper') return keeperPlay(Math.floor(Math.random() * st.hand.length));
      if (ph === 'bury') return answerBury(false);
      if (ph === 'power') return usePower(pick(powerTargets()));
    }

    const powerTargets = () => aliveIds().filter((id) => id !== st.rooster && !(st.power === 'sniff' && st.sniffed.has(id)));

    /** The player the game is waiting on, if one. */
    function actor() {
      const ph = st.phase;
      if (ph === 'nominate' || ph === 'rooster' || ph === 'bury' || ph === 'power' || ph === 'view') return st.rooster;
      if (ph === 'keeper') return st.keeper;
      return null;
    }

    // ---- Bots -------------------------------------------------------------------------------
    // Hen bots suspect whoever is in a government that plays tunnels, whose claims don't add up,
    // or who voted those governments in; they trust what they saw themselves (sniff tests, cards
    // passed to them). Fox bots back their own team, steer toward the Boss Fox once that wins,
    // play tunnels when they can and fib about it.
    const botAt = new Map(); // id (or 'claim:id') -> clock time to act
    const know = new Map(order.map((id) => [id, new Map()])); // bot -> target -> 'hen' | 'fox'
    const hunch = new Map(order.map((id) => [id, new Map()])); // bot -> target -> extra suspicion

    const botSoon = (id) => isBot(id) && botAt.set(id, clock + rand(1.6, 3.4));
    const botLearn = (bot, target, team) => know.get(bot)?.set(target, team);
    const addHunch = (bot, target, v) => hunch.get(bot)?.set(target, (hunch.get(bot).get(target) ?? 0) + v);

    function botLearnFromGov(rec) {
      const { rooster, keeper, card, truth } = rec;
      const passedEggs = truth.passed.filter((c) => c === 'egg').length;
      // A hen Rooster who passed an egg and saw a tunnel played knows the Keeper is a fox.
      if (roles.get(rooster) === 'hen' && card === 'tunnel' && passedEggs > 0) botLearn(rooster, keeper, 'fox');
      // A hen Keeper handed two tunnels can't be sure, but leans against the Rooster.
      if (roles.get(keeper) === 'hen' && passedEggs === 0) addHunch(keeper, rooster, 0.9);
      if (roles.get(keeper) === 'hen' && passedEggs > 0) addHunch(keeper, rooster, -0.6);
    }

    /** How suspicious target looks to a hen-minded bot, from the public record and its notes. */
    function suspicion(bot, target) {
      const k = know.get(bot)?.get(target);
      if (k) return k === 'fox' ? 6 : -6;
      let s = hunch.get(bot)?.get(target) ?? 0;
      for (const rec of st.history) {
        if (rec.result === 'tunnel') {
          if (rec.keeper === target) s += 0.75;
          if (rec.rooster === target) s += 0.5;
          if (rec.yes.includes(target)) s += 0.12;
        } else if (rec.result === 'egg') {
          if (rec.keeper === target) s -= 0.45;
          if (rec.rooster === target) s -= 0.3;
          if (rec.yes.includes(target)) s -= 0.05;
        }
        const r = rec.claims[rec.rooster];
        const kc = rec.claims[rec.keeper];
        if (typeof r === 'number' && typeof kc === 'number' && Math.min(r, 2) !== kc && (target === rec.rooster || target === rec.keeper)) s += 0.9;
        if (rec.result === 'tunnel' && typeof kc === 'number' && kc > 0 && target === rec.keeper) s += 1.5; // said they had an egg, played a tunnel
      }
      if (st.cleared.has(target)) s -= 0.25;
      return s;
    }

    const isFoxBot = (id) => roles.get(id) !== 'hen';
    const mates = (id) => new Set(knownFoxes(id));

    function botNominate(id) {
      const list = eligible();
      const r = roles.get(id);
      if (r !== 'hen') {
        const m = mates(id);
        if (st.tunnels >= BOSS_LOCK && r === 'fox' && list.includes(bossId)) return bossId;
        const friends = list.filter((o) => m.has(o));
        if (friends.length && Math.random() < (st.tunnels >= 2 ? 0.6 : 0.35)) return pick(friends);
      }
      return lowest(list, (o) => suspicion(id, o) + Math.random() * 0.6);
    }

    function botVote(id) {
      const r = roles.get(id);
      const gov = [st.rooster, st.nominee];
      if (gov.includes(id)) return true;
      if (r !== 'hen') {
        const m = mates(id);
        if (st.tunnels >= BOSS_LOCK && st.nominee === bossId) return true;
        if (gov.some((o) => m.has(o))) return Math.random() < 0.9;
        if (r === 'boss' && !bossKnows) return Math.random() < 0.6;
        return Math.random() < (st.squabble >= 2 ? 0.35 : 0.45);
      }
      const s = Math.max(suspicion(id, st.rooster) * 0.6, suspicion(id, st.nominee));
      let limit = st.tunnels >= BOSS_LOCK ? 0.35 : 0.8;
      if (st.squabble >= 2) limit += 0.7;
      return s + (Math.random() - 0.5) * 0.5 < limit;
    }

    function botToss(id) {
      const r = roles.get(id);
      const eggAt = st.hand.indexOf('egg');
      const tunnelAt = st.hand.indexOf('tunnel');
      if (r === 'hen' || (r === 'boss' && !bossKnows && st.tunnels < 2 && Math.random() < 0.6)) return tunnelAt >= 0 ? tunnelAt : eggAt;
      // A fox tosses an egg, unless playing nice early on.
      const nice = st.tunnels < 2 && !mates(id).has(st.keeper) && Math.random() < (n <= 6 ? 0.15 : 0.3);
      if (nice) return tunnelAt >= 0 ? tunnelAt : eggAt;
      return eggAt >= 0 ? eggAt : tunnelAt;
    }

    function botPlay(id) {
      const r = roles.get(id);
      const egg = st.hand.indexOf('egg');
      const tunnel = st.hand.indexOf('tunnel');
      if (r === 'hen') return egg >= 0 ? egg : tunnel;
      const keen = r === 'fox' ? (st.tunnels === 0 ? 0.85 : 0.95) : st.tunnels < 2 ? 0.45 : 0.85;
      if (tunnel >= 0 && Math.random() < keen) return tunnel;
      return egg >= 0 ? egg : tunnel;
    }

    function botClaim(id) {
      const rec = claimable(id);
      if (!rec) return;
      const isRooster = id === rec.rooster;
      const truth = isRooster ? rec.truth.drew : rec.truth.passed;
      let eggs = truth.filter((c) => c === 'egg').length;
      if (isFoxBot(id)) {
        if (isRooster && rec.truth.tossed === 'egg') eggs = Math.max(0, eggs - 1); // hide the tossed egg
        if (!isRooster && rec.card === 'tunnel' && eggs > 0) eggs = 0; // "they only gave me tunnels"
      }
      claim(id, eggs);
    }

    function botPower(id) {
      const list = powerTargets();
      const r = roles.get(id);
      const m = mates(id);
      if (st.power === 'chase') {
        if (r !== 'hen') return pick(list.filter((o) => !m.has(o) && o !== bossId)) ?? pick(list);
        return highest(list, (o) => suspicion(id, o) + Math.random() * 0.4);
      }
      if (st.power === 'pick') {
        if (r !== 'hen') return pick(list.filter((o) => m.has(o))) ?? pick(list);
        return lowest(list, (o) => suspicion(id, o) + Math.random() * 0.6);
      }
      // Sniff: hens test whoever they're least sure of; foxes anyone.
      if (r !== 'hen') return pick(list.filter((o) => !m.has(o))) ?? pick(list);
      const unknown = list.filter((o) => !know.get(id).has(o));
      return highest(unknown.length ? unknown : list, (o) => suspicion(id, o) + Math.random() * 0.5);
    }

    function botBuryAsk(id) {
      return roles.get(id) === 'hen' && st.hand.every((c) => c === 'tunnel');
    }
    function botBuryAnswer(id) {
      if (roles.get(id) !== 'hen') return false;
      return (st.truth.passed ?? []).every((c) => c === 'tunnel');
    }

    function botThink() {
      for (const [key, at] of botAt) {
        if (clock < at) continue;
        botAt.delete(key);
        if (typeof key === 'string' && key.startsWith('claim:')) {
          botClaim(key.slice(6));
          continue;
        }
        const id = key;
        if (!isBot(id)) continue;
        const ph = st.phase;
        if (ph === 'vote' && st.alive.has(id) && !st.votes.has(id)) castVote(id, botVote(id));
        else if (actor() !== id) continue;
        else if (ph === 'nominate') nominate(botNominate(id));
        else if (ph === 'rooster') roosterToss(botToss(id));
        else if (ph === 'keeper') {
          if (st.tunnels >= BURY_FROM && !st.buryRefused && botBuryAsk(id)) askBury();
          else keeperPlay(botPlay(id));
        } else if (ph === 'bury') answerBury(botBuryAnswer(id));
        else if (ph === 'power') usePower(botPower(id));
        else if (ph === 'view') {
          st.left = Math.min(st.left, 1);
        }
        return; // one bot move per tick keeps things readable
      }
    }

    // ---- Phone screens ----------------------------------------------------------------------

    const roleTag = (id) => ({ label: ROLE_LABEL[roles.get(id)], color: ROLE_COLOR[roles.get(id)] });
    const footerFor = () => `Nest ${st.eggs}/${EGGS_TO_WIN} · Fence ${st.tunnels}/${TUNNELS_TO_WIN} · Squabble ${st.squabble}/${SQUABBLE_MAX}`;
    const cardHand = (key, cards, playable, extra = () => ({})) => ({
      key,
      cards: cards.map((c, i) => ({ id: String(i), label: c === 'egg' ? 'Egg' : 'Tunnel', art: c, color: c === 'egg' ? '#f6e7b4' : '#7a4a2a', playable, ...extra(c, i) })),
    });

    function teamLines(id) {
      const r = roles.get(id);
      if (r === 'hen') return ['You\'re a hen. Fill the nest with eggs, and find the foxes.'];
      const known = knownFoxes(id);
      const out = [r === 'boss' ? 'You\'re the Boss Fox. Look like a hen, and get voted in as Keeper once 3 tunnels are dug.' : 'You\'re a fox in a chicken suit. Dig tunnels, and help the Boss Fox.'];
      if (r === 'fox') {
        const others = known.filter((o) => o !== bossId);
        out.push(`The Boss Fox is ${name(bossId)}.${others.length ? ` Other foxes: ${others.map(name).join(', ')}.` : ''}`);
      } else if (known.length) out.push(`Your foxes: ${known.map(name).join(', ')}.`);
      else out.push('You don\'t know who the other foxes are, but they know you.');
      return out;
    }

    function notesCards(id) {
      const out = [];
      const r = roles.get(id);
      if (r === 'fox') out.push({ label: `${name(bossId)} is the Boss Fox`, sub: 'Your team', art: 'boss', color: color(bossId) });
      for (const o of knownFoxes(id)) if (o !== bossId) out.push({ label: `${name(o)} is a fox`, sub: 'Your team', art: 'fox', color: color(o) });
      return [...out, ...notes.get(id)];
    }

    // Your card, what you know and your private notes, behind hold-to-peek. The closed card looks
    // the same on every phone, so a glance at a neighbour's phone never tells a hen from a fox.
    function secretFor(id) {
      const r = roles.get(id);
      const notes = notesCards(id);
      return {
        label: 'Your card and private notes',
        title: `You're ${r === 'hen' ? 'a hen' : r === 'boss' ? 'the Boss Fox' : 'a fox'}`,
        hero: { art: `role:${r}` },
        lines: teamLines(id),
        cards: notes.length ? notes : [{ label: 'Nothing private yet', sub: 'Peeks and sniff tests show up here.' }],
      };
    }

    function claimActions(id) {
      const rec = claimable(id);
      if (!rec) return null;
      const isRooster = id === rec.rooster;
      const of = isRooster ? 3 : 2;
      const acts = [];
      for (let e = of; e >= 0; e--) acts.push({ key: `claim${e}`, label: `${isRooster ? 'I drew' : 'I got'} ${eggWords(e, of)}`, style: 'secondary' });
      acts.push({ key: 'claimquiet', label: 'Keep quiet', style: 'secondary' });
      return { line: `Tell the coop what you ${isRooster ? 'drew' : 'were passed'} (it shows on the TV). You can fib.`, acts };
    }

    function screenFor(id) {
      if (!order.includes(id)) return { title: 'Watching', lines: ['This game started without you. Watch the TV, and join the next one!'] };
      const s = { art: 'henhouse', secret: secretFor(id), lines: [], footer: footerFor() };
      const ph = st.phase;
      const me = st.alive.has(id);

      if (ph === 'roles') {
        s.title = 'Your secret card';
        s.lines = ['Press and hold the card to see what hatched: a hen or a fox. Let go and it hides again.'];
        s.actions = [{ key: 'ready', label: st.ready.has(id) ? 'Waiting for the others…' : 'Got it', style: 'primary', disabled: st.ready.has(id) }];
        s.footer = `${st.ready.size}/${n} ready`;
        return s;
      }
      if (ph === 'over') {
        const mine = teamOf(roles.get(id)) === (st.winner === 'hens' ? 'hen' : 'fox');
        delete s.secret;
        s.tag = roleTag(id);
        s.title = mine ? 'You win!' : 'You lose';
        s.hero = { art: `role:${roles.get(id)}`, small: true };
        const foxes = foxIds.length ? ` Foxes: ${foxIds.map(name).join(', ')}.` : '';
        s.lines = [st.why, st.why.includes(name(bossId)) ? foxes.trim() : `The Boss Fox was ${name(bossId)}.${foxes}`].filter(Boolean);
        return s;
      }
      if (!me) {
        s.title = 'Chased off';
        s.lines = ['You\'re out of the coop. Watch, but don\'t give your card away!'];
        return s;
      }

      const isRooster = st.rooster === id;
      const isKeeper = (st.keeper ?? st.nominee) === id;
      // Rooster and Keeper are public jobs, so they can show; the hen or fox underneath can't.
      if (isRooster) s.tag = { label: 'Rooster', color: '#6b4a1e' };
      else if (isKeeper && ph !== 'nominate' && ph !== 'vote') s.tag = { label: 'Keeper', color: '#6b4a1e' };
      const timer = () => (s.timer = { left: Math.max(0, Math.ceil(st.left)), limit: st.limit });

      if (ph === 'nominate') {
        if (isRooster) {
          s.title = 'You\'re the Rooster';
          s.lines.push('Pick a Keeper to run the coop with you. Everyone will vote on the pair.');
          if (st.tunnels >= BOSS_LOCK) s.lines.push('Careful: if the Boss Fox is voted in as Keeper now, the foxes win.');
          const ok = new Set(eligible());
          s.choose = {
            key: 'nominate',
            cols: 2,
            options: aliveIds().filter((o) => o !== id).map((o) => ({
              id: o, label: name(o), color: color(o), seat: players.get(o)?.colorIndex, seatColor: color(o), disabled: !ok.has(o),
              sub: !ok.has(o) ? 'Just served, can\'t be Keeper' : st.cleared.has(o) ? 'Not the Boss Fox' : undefined,
            })),
          };
          timer();
        } else {
          s.title = `${name(st.rooster)} is the Rooster`;
          s.lines.push(`${name(st.rooster)} is picking a Keeper. Talk it over!`);
        }
      } else if (ph === 'vote') {
        s.title = `${name(st.rooster)} + ${name(st.nominee)}?`;
        s.lines.push(`Rooster ${name(st.rooster)} picked ${name(st.nominee)} as Keeper. Vote them in?`);
        if (st.squabble === SQUABBLE_MAX - 1) s.lines.push('If this vote fails, the coop panics and the top card gets played!');
        const mine = st.votes.get(id);
        s.choose = {
          key: 'vote',
          options: [
            { id: 'yes', label: 'Yes', sub: 'Vote them in', art: 'yes' },
            { id: 'no', label: 'No', sub: 'Vote them down', art: 'no' },
          ],
          selected: mine === undefined ? undefined : mine ? 'yes' : 'no',
        };
        const waiting = aliveIds().filter((v) => !st.votes.has(v) && online(v)).length;
        s.footer = mine === undefined ? `${footerFor()}` : `You voted ${mine ? 'yes' : 'no'}. Waiting for ${waiting}… (tap to change)`;
        timer();
      } else if (ph === 'tally') {
        const v = st.shownVotes;
        s.title = v.passed ? 'Voted in!' : 'Voted down';
        s.lines.push(`${v.yes.length} yes, ${v.no.length} no. Look at the TV to see who voted what.`);
      } else if (ph === 'rooster') {
        if (isRooster) {
          s.title = 'Toss one card';
          s.lines.push(`You drew these. Tap one to toss it face down; ${name(st.keeper)} gets the other two.`);
          s.hand = cardHand('toss', st.hand, true);
          timer();
        } else {
          s.title = 'Cards are being passed';
          s.lines.push(`${name(st.rooster)} drew three cards and is tossing one.`);
        }
      } else if (ph === 'keeper' || ph === 'bury') {
        if (isKeeper) {
          s.title = ph === 'bury' ? 'Waiting for the Rooster' : 'Play one card';
          if (ph === 'bury') s.lines.push(`You asked to bury both. ${name(st.rooster)} decides.`);
          else s.lines.push(`${name(st.rooster)} passed you these. Tap the one to play; the other is tossed.`);
          s.hand = cardHand('play', st.hand, ph === 'keeper');
          if (ph === 'keeper') {
            timer();
            if (st.tunnels >= BURY_FROM && !st.buryRefused) {
              s.lines.push('Five tunnels are dug: you can ask to bury both cards instead.');
              s.actions = [{ key: 'bury', label: 'Ask to bury both', style: 'secondary' }];
            } else if (st.buryRefused) s.lines.push(`${name(st.rooster)} said no to burying. Play one.`);
          }
        } else if (isRooster && ph === 'bury') {
          s.title = 'Bury both cards?';
          s.lines.push(`${name(st.keeper)} wants to bury both cards you passed. If you agree, nothing is played and the Squabble meter goes up.`);
          s.choose = { key: 'bury', options: [{ id: 'yes', label: 'Bury them', art: 'bury' }, { id: 'no', label: 'No, play one', art: 'no' }] };
          timer();
        } else {
          s.title = ph === 'bury' ? 'Bury both?' : `${name(st.keeper)} is playing a card`;
          s.lines.push(ph === 'bury' ? `${name(st.keeper)} asked to bury both cards. ${name(st.rooster)} decides.` : `${name(st.rooster)} passed two cards to ${name(st.keeper)}.`);
        }
      } else if (ph === 'enact' || ph === 'chaos') {
        const rec = st.history.at(-1);
        s.title = ph === 'chaos' ? 'Coop chaos!' : rec?.result === 'buried' ? 'Both buried' : rec?.card === 'egg' ? 'An egg!' : 'A tunnel!';
        s.lines.push(ph === 'chaos' ? 'Three failed votes. The top card was played.' : 'Look at the TV.');
      } else if (ph === 'power') {
        if (isRooster) {
          s.title = POWER_TEXT[st.power];
          s.lines.push(st.power === 'sniff' ? 'Pick someone. Only you will see their team.' : st.power === 'pick' ? 'Pick who is the Rooster next round. Then it goes back round the table.' : 'Pick someone to chase out of the coop. They\'re out for good. If it\'s the Boss Fox, hens win.');
          s.choose = { key: 'power', cols: 2, options: powerTargets().map((o) => ({ id: o, label: name(o), color: color(o), seat: players.get(o)?.colorIndex, seatColor: color(o), sub: st.cleared.has(o) ? 'Not the Boss Fox' : undefined })) };
          timer();
        } else {
          s.title = POWER_TEXT[st.power];
          s.lines.push(`${name(st.rooster)} dug a tunnel with a power. They're choosing…`);
        }
      } else if (ph === 'view') {
        if (isRooster && st.view) {
          if (st.view.kind === 'peek') {
            s.title = 'The next three cards';
            s.lines.push('Only you see these, in order. Tell the coop, or don\'t.');
            s.hand = cardHand('peek', st.view.cards, false);
          } else {
            // The result sits behind the hold, so the next cushion over can't read it.
            s.title = `You sniffed ${name(st.view.target)}`;
            s.lines.push('Hold the card to see their team. Then tell the coop, or fib.');
            s.secret = {
              ...s.secret,
              title: `${name(st.view.target)} is ${st.view.team === 'hen' ? 'a hen' : 'a fox'}`,
              hero: { art: `team:${st.view.team}` },
              lines: [st.view.team === 'hen' ? 'Nothing fishy.' : 'They smell like fox (the Boss Fox smells the same).'],
              cards: [],
            };
          }
          s.actions = [{ key: 'done', label: 'Done', style: 'primary' }];
        } else {
          s.title = POWER_TEXT[st.power] ?? 'Power';
          s.lines.push(st.view?.kind === 'peek' ? `${name(st.rooster)} is peeking at the next three cards.` : `${name(st.rooster)} sniffed ${name(st.view?.target)}.`);
        }
      } else if (ph === 'chased') {
        const tgt = st.chased;
        s.title = `${name(tgt)} is chased off`;
        s.lines.push('Who were they really?');
      }

      const cl = claimActions(id);
      if (cl) {
        s.lines.push(cl.line);
        s.actions = [...(s.actions ?? []), ...cl.acts];
      }
      return s;
    }

    // ---- The game -----------------------------------------------------------------------------

    for (const id of order) if (isBot(id)) st.ready.add(id);

    const api = {
      update(dt) {
        clock += dt;
        botThink();
        const who = actor();
        if (who && !online(who)) st.left = Math.min(st.left, AWAY_SECONDS);
        if (st.phase === 'roles' && order.every((o) => st.ready.has(o) || !online(o))) st.left = Math.min(st.left, 1.5);
        if (st.phase === 'vote' && aliveIds().every((v) => st.votes.has(v) || !online(v))) return tally();
        st.left -= dt;
        if (st.left <= 0 && !st.over) timeout();
      },

      onAction(id, { key, value }) {
        if (!order.includes(id)) return;
        const ph = st.phase;
        if (key?.startsWith('claim')) {
          const v = key.slice(5);
          return claim(id, v === 'quiet' ? 'quiet' : Math.max(0, Math.min(3, parseInt(v, 10) || 0)));
        }
        if (ph === 'roles') {
          if (key === 'ready') st.ready.add(id);
          return;
        }
        if (!st.alive.has(id)) return;
        if (ph === 'vote' && key === 'vote' && (value === 'yes' || value === 'no')) return castVote(id, value === 'yes');
        const i = parseInt(value, 10);
        if (ph === 'nominate' && key === 'nominate' && id === st.rooster && eligible().includes(value)) return nominate(value);
        if (ph === 'rooster' && key === 'toss' && id === st.rooster && i >= 0 && i < st.hand.length) return roosterToss(i);
        if (ph === 'keeper' && id === st.keeper) {
          if (key === 'play' && i >= 0 && i < st.hand.length) return keeperPlay(i);
          if (key === 'bury' && st.tunnels >= BURY_FROM && !st.buryRefused) return askBury();
        }
        if (ph === 'bury' && key === 'bury' && id === st.rooster && (value === 'yes' || value === 'no')) return answerBury(value === 'yes');
        if (ph === 'power' && key === 'power' && id === st.rooster && powerTargets().includes(value)) return usePower(value);
        if (ph === 'view' && key === 'done' && id === st.rooster) st.left = Math.min(st.left, 0.5);
      },

      snapshot() {
        const over = st.phase === 'over';
        const ph = st.phase;
        return {
          phase: ph,
          left: Math.max(0, Math.ceil(st.left)),
          limit: st.limit,
          round: st.round,
          eggs: st.eggs,
          tunnels: st.tunnels,
          eggsToWin: EGGS_TO_WIN,
          tunnelsToWin: TUNNELS_TO_WIN,
          track,
          bossLock: BOSS_LOCK,
          buryFrom: BURY_FROM,
          squabble: st.squabble,
          squabbleMax: SQUABBLE_MAX,
          deck: st.deck.length,
          discard: st.discard,
          rooster: st.rooster,
          nominee: st.nominee,
          keeper: st.keeper,
          prevRooster: st.prevRooster,
          prevKeeper: st.prevKeeper,
          cardsWith: ph === 'rooster' ? 'rooster' : ph === 'keeper' || ph === 'bury' ? 'keeper' : null,
          cardsHeld: st.hand.length,
          power: st.power,
          chased: st.chased ?? null,
          view: st.view ? { kind: st.view.kind, target: st.view.target ?? null } : null,
          votes: ph === 'tally' && st.shownVotes ? st.shownVotes : null,
          voted: ph === 'vote' ? [...st.votes.keys()] : [],
          history: st.history.map((h) => ({
            n: h.n, rooster: h.rooster, keeper: h.keeper, result: h.result, claims: h.claims,
            ...(over && h.truth ? { truth: h.truth } : {}),
          })),
          last: st.last,
          log: st.log,
          winner: st.winner,
          why: st.why,
          foxes: foxesFor(n),
          bossKnows,
          players: order.map((id) => ({
            id, name: name(id), color: color(id), seat: players.get(id)?.colorIndex, bot: !!players.get(id)?.bot, connected: online(id), alive: st.alive.has(id),
            cleared: st.cleared.has(id), sniffed: st.sniffed.has(id), ready: st.ready.has(id),
            role: over ? roles.get(id) : null,
          })),
        };
      },

      playerView(id) {
        const screen = screenFor(id);
        return { status: '', screen: { ...screen, mode: st.over ? undefined : phoneMode(screen) } };
      },

      isOver: () => st.over,

      results() {
        const winTeam = st.winner === 'hens' ? 'hen' : st.winner === 'foxes' ? 'fox' : null;
        const ranked = [...order].sort((a, b) => (teamOf(roles.get(b)) === winTeam) - (teamOf(roles.get(a)) === winTeam));
        return {
          title: st.winner ? (st.winner === 'hens' ? 'The hens win!' : 'The foxes win!') : 'Game ended',
          standings: ranked.map((id) => ({
            id, name: name(id), color: color(id),
            score: `${ROLE_LABEL[roles.get(id)]}${winTeam && teamOf(roles.get(id)) === winTeam ? ' · won' : ''}`,
          })),
        };
      },

      // For tests only.
      _debug: { st, roles, order, get bossId() { return bossId; }, know },
    };
    return api;
  },
};

function lowest(list, f) {
  let best = null;
  let bv = Infinity;
  for (const x of list) {
    const v = f(x);
    if (v < bv) (bv = v), (best = x);
  }
  return best;
}
function highest(list, f) {
  return lowest(list, (x) => -f(x));
}
function pick(list) {
  return list.length ? list[Math.floor(Math.random() * list.length)] : undefined;
}
function rand(min, max) {
  return min + Math.random() * (max - min);
}
function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
