// Rajdhani: link India by rail. Everyone shares one map of the country on the TV; each phone holds
// that player's line cards and secret trips.
//
// Cards (86): 12 of each of the six lines (Jamun, Cardamom, Turmeric, Rose, Indigo, Chilli) and
// 14 Tatkal cards, which stand in for any line. Five cards lie face up at the card stand.
// On your turn, do one thing:
//   Take two cards: from the stand or the top of the deck. A face-up Tatkal card counts as both,
//     and can't be your second card.
//   Build a route: pay as many cards of its line as it has coaches (Tatkal cards fill in; a grey
//     route takes any one line), and put your coaches on it. You score at once: 1, 2, 4, 7, 11 or
//     16 points for 1–6 coaches.
//   Take new trips: draw three, keep at least one.
// Some busy lines have two tracks. One player can't build both, and with 2–3 players only one
// of the two can be built.
// Trips: join the two cities with your own routes by the end for their points; any you haven't
// joined cost you their points instead. Everyone starts with one long trip and three short ones and
// keeps at least two.
// When someone ends a turn with 2 coaches or fewer, everyone (them too) gets one last turn. Then
// trips are scored, and the longest unbroken line of routes earns 10 more. Most points wins.
// Bots (lobby "Add bot") play from the bot section below.

import { LONG_TRIPS, ROUTES, SHORT_TRIPS, STATIONS } from './rajdhani-map.js';

export const LINES = [
  // Deep kit suit tones (public/kit/palette.js SEMANTIC.suits), never a player colour; each line also has its symbol.
  { id: 'jamun', label: 'Jamun', color: '#55286a' },
  { id: 'cardamom', label: 'Cardamom', color: '#17473a' },
  { id: 'turmeric', label: 'Turmeric', color: '#8a6a1e' },
  { id: 'rose', label: 'Rose', color: '#7a1f3d' },
  { id: 'indigo', label: 'Indigo', color: '#1f3b73' },
  { id: 'chilli', label: 'Chilli', color: '#3f4a5c' },
];
const lineById = new Map(LINES.map((l) => [l.id, l]));
const LINE_IDS = LINES.map((l) => l.id);
const PER_LINE = 12;
const WILDS = 14; // Tatkal cards
const STAND = 5;
const START_CARDS = 4;
const CARS = 30;
const LAST_ROUND_AT = 2; // coaches left that start the last round
const POINTS = [0, 1, 2, 4, 7, 11, 16]; // by route length
const LONGEST_BONUS = 10;
const TURN_SECONDS = 75;
const PICK_SECONDS = 75; // choosing trips
const AWAY_TURN_SECONDS = 8;
const END_SECONDS = 22; // the final scores stay up this long

const stationById = new Map(STATIONS.map((s) => [s.id, s]));
const sname = (id) => stationById.get(id)?.name ?? id;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const cardLabel = (c) => (c === 'tatkal' ? 'Tatkal' : lineById.get(c)?.label ?? c);
const routeName = (r) => `${sname(r.a)} – ${sname(r.b)}`;

export default {
  id: 'rajdhani',
  title: 'Rajdhani',
  tab: 'board',
  icon: '🚂',
  description: 'Link India by rail. Collect line cards, lay track from Srinagar to Kanyakumari, and finish your secret trips.',
  minPlayers: 2,
  maxPlayers: 5,
  controller: { type: 'screens' },
  // How to play, shown on the TV at the start (host can skip). Pictures: public/tv/games/rules/rajdhani.js.
  rules: [
    { art: 'goal', title: 'Link India by rail', text: 'Lay your train coaches between cities across India. Score points for every route you build, and for the secret trips you finish.' },
    { art: 'draw', title: 'Collect line cards', text: 'On your turn, take two cards from the stand or the deck. A Tatkal card goes on any line, but a face-up Tatkal card is your whole turn.' },
    { art: 'build', title: 'Or build a route', text: 'Pay one card of the route\'s line for every coach. A grey route takes any one line. Longer routes score far more.' },
    { art: 'trips', title: 'Finish your trips', text: 'Your phone shows your secret trips. Join both cities with your own routes to score them. Any you miss count against you.' },
    { art: 'end', title: 'The last round', text: 'When someone is down to two coaches, everyone gets one more turn. The longest unbroken line earns ten more points.' },
  ],

  create({ players }) {
    const order = shuffle([...players.values()].filter((p) => p.connected).map((p) => p.id));
    const name = (id) => players.get(id)?.name ?? '?';
    const color = (id) => players.get(id)?.color ?? '#888';
    const isBot = (id) => !!players.get(id)?.bot;
    const gone = (id) => !!players.get(id)?.gone;
    const fewPlayers = order.length <= 3;

    // Routes: twins are the two tracks of a double route.
    const routes = ROUTES.map(([a, b, len, line], i) => ({ id: `r${i}`, a, b, len, line, owner: null, twin: null, lane: 0 }));
    for (const r of routes) {
      const t = routes.find((o) => o !== r && o.a === r.a && o.b === r.b);
      if (t) {
        r.twin = t.id;
        r.lane = routes.indexOf(r) < routes.indexOf(t) ? -1 : 1;
      }
    }
    const routeById = new Map(routes.map((r) => [r.id, r]));

    let clock = 0;
    let seq = 0;
    let nextTrip = 0;
    const trip = ([a, b, points], long = false) => ({ id: `t${nextTrip++}`, a, b, points, long });
    let deck = [];
    for (const l of LINE_IDS) for (let i = 0; i < PER_LINE; i++) deck.push(l);
    for (let i = 0; i < WILDS; i++) deck.push('tatkal');
    deck = shuffle(deck);
    let discard = [];
    let tripDeck = shuffle(SHORT_TRIPS.map((t) => trip(t)));
    const longDeck = shuffle(LONG_TRIPS.map((t) => trip(t, true)));

    const P = new Map(
      order.map((id) => [id, {
        hand: Object.fromEntries([...LINE_IDS, 'tatkal'].map((c) => [c, 0])),
        cars: CARS,
        trips: [],
        offer: null, // { trips, min, keep: Set } while choosing
        points: 0, // from routes, as they're built
      }]),
    );
    const st = {
      phase: 'pick', // 'pick' | 'play' | 'over'
      turn: 0,
      step: 'start', // 'start' | 'second' (took one card) | 'trips' (choosing new trips)
      left: PICK_SECONDS,
      phaseLeft: 0,
      lastTurns: null, // turns left once the last round starts
      lastBy: null, // who started the last round
      passes: 0, // turns in a row with no move at all (nothing left to do)
      log: [],
      last: null, // the latest move, for the TV: { seq, by, kind, ... }
      final: null, // the scoring, once over
      over: false,
    };
    const stand = [];
    const sel = new Map(order.map((id) => [id, { route: null, pay: null }]));

    const say = (line) => {
      st.log.push(line);
      if (st.log.length > 5) st.log.shift();
    };
    const current = () => order[st.turn];
    const handCount = (id) => Object.values(P.get(id).hand).reduce((s, n) => s + n, 0);

    // ---- Cards ------------------------------------------------------------------------------

    function drawCard() {
      if (!deck.length && discard.length) {
        deck = shuffle(discard);
        discard = [];
      }
      return deck.pop() ?? null;
    }

    /** Fill the stand to five; three Tatkal cards face up and it's swept and dealt again (a few times at most). */
    function fillStand() {
      for (let tries = 0; tries < 4; tries++) {
        while (stand.length < STAND) {
          const c = drawCard();
          if (!c) break;
          stand.push(c);
        }
        if (stand.filter((c) => c === 'tatkal').length < 3) return;
        // Only sweep when there are other cards to deal; otherwise the Tatkal cards stay.
        if (deck.length + discard.length < STAND) return;
        discard.push(...stand.splice(0));
      }
    }

    // ---- Routes -----------------------------------------------------------------------------

    /** Why this player can't build this route (ignoring cards), or null. */
    function blocked(id, r) {
      if (r.owner) return 'Someone already built this route.';
      const t = r.twin && routeById.get(r.twin);
      if (t?.owner === id) return 'You already built the other track here.';
      if (t?.owner && fewPlayers) return `With ${order.length} players, only one of these two tracks can be built.`;
      if (P.get(id).cars < r.len) return `You need ${plural(r.len, 'coach', 'coaches')} and have ${P.get(id).cars}.`;
      return null;
    }

    /** Ways to pay for a route: [{ id, line, n, autos }], fewest Tatkal cards first. */
    function payments(id, r) {
      const hand = P.get(id).hand;
      const out = [];
      for (const line of r.line === 'grey' ? LINE_IDS : [r.line]) {
        const n = Math.min(hand[line], r.len);
        if (n > 0 && hand.tatkal >= r.len - n) out.push({ id: line, line, n, autos: r.len - n });
      }
      if (hand.tatkal >= r.len) out.push({ id: 'rajdhani', line: null, n: 0, autos: r.len });
      return out.sort((x, y) => x.autos - y.autos || hand[y.line] - hand[x.line]);
    }
    const payLabel = (p) => [p.n ? `${p.n} ${cardLabel(p.line)}` : '', p.autos ? plural(p.autos, 'Tatkal card') : ''].filter(Boolean).join(' + ');
    const canBuild = (id, r) => !blocked(id, r) && payments(id, r).length > 0;

    function build(id, rid, payId) {
      const r = routeById.get(rid);
      if (!r) return 'Pick a route.';
      const why = blocked(id, r);
      if (why) return why;
      const pay = payments(id, r).find((p) => p.id === payId) ?? payments(id, r)[0];
      if (!pay) return 'You don\'t have the cards for that route.';
      const me = P.get(id);
      if (pay.line) me.hand[pay.line] -= pay.n;
      me.hand.tatkal -= pay.autos;
      for (let i = 0; i < pay.n; i++) discard.push(pay.line);
      for (let i = 0; i < pay.autos; i++) discard.push('tatkal');
      r.owner = id;
      me.cars -= r.len;
      me.points += POINTS[r.len];
      const done = me.trips.filter((t) => !t.done && joined(id, t.a, t.b));
      for (const t of done) t.done = true;
      say(`${name(id)} built ${routeName(r)} (+${POINTS[r.len]})`);
      endTurn({ kind: 'build', by: id, route: r.id, paid: [...Array(pay.n).fill(pay.line), ...Array(pay.autos).fill('tatkal')], points: POINTS[r.len], trips: done.length });
      return null;
    }

    /** Are these stations joined by this player's routes? */
    function joined(id, a, b) {
      const seen = new Set([a]);
      const todo = [a];
      while (todo.length) {
        const s = todo.pop();
        if (s === b) return true;
        for (const r of routes) {
          if (r.owner !== id) continue;
          const o = r.a === s ? r.b : r.b === s ? r.a : null;
          if (o && !seen.has(o)) {
            seen.add(o);
            todo.push(o);
          }
        }
      }
      return false;
    }

    /** Length (in coaches) of this player's longest unbroken line: a path that uses each route once. */
    function longestLine(id) {
      const mine = routes.filter((r) => r.owner === id);
      let best = 0;
      const used = new Set();
      const walk = (s, len) => {
        best = Math.max(best, len);
        for (const r of mine) {
          if (used.has(r.id) || (r.a !== s && r.b !== s)) continue;
          used.add(r.id);
          walk(r.a === s ? r.b : r.a, len + r.len);
          used.delete(r.id);
        }
      };
      for (const s of new Set(mine.flatMap((r) => [r.a, r.b]))) walk(s, 0);
      return best;
    }

    // ---- Turns --------------------------------------------------------------------------------

    function takeCard(id, from) {
      const me = P.get(id);
      let card;
      if (from === 'deck') {
        card = drawCard();
        if (!card) return 'The deck is empty.';
      } else {
        const i = Number(from);
        if (!Number.isInteger(i) || i < 0 || i >= stand.length) return 'Pick a card.';
        card = stand[i];
        if (card === 'tatkal' && st.step === 'second') return 'A face-up Tatkal card can\'t be your second card.';
        stand.splice(i, 1);
        fillStand();
      }
      me.hand[card]++;
      const faceUp = from !== 'deck';
      const move = { kind: 'take', by: id, card: faceUp ? card : null, from: faceUp ? Number(from) : 'deck', second: st.step === 'second' };
      if (st.step === 'start' && !(faceUp && card === 'tatkal') && canTakeSecond()) {
        st.step = 'second';
        st.last = { ...move, seq: ++seq };
        st.passes = 0;
        botWait = clock + rand(0.9, 1.6);
        return null;
      }
      say(`${name(id)} took ${faceUp && card === 'tatkal' && !move.second ? 'a face-up Tatkal card' : move.second ? 'two cards' : 'a card'}`);
      endTurn(move);
      return null;
    }

    /** Is there anything to take as a second card? */
    const canTakeSecond = () => deck.length + discard.length > 0 || stand.some((c) => c !== 'tatkal');
    const canTakeAny = () => deck.length + discard.length > 0 || stand.length > 0;

    function offerTrips(id) {
      if (!tripDeck.length) return 'No trips left.';
      const me = P.get(id);
      me.offer = { trips: tripDeck.splice(0, 3), min: 1, keep: new Set() };
      st.step = 'trips';
      st.left = Math.max(st.left, 45);
      st.last = { seq: ++seq, kind: 'tripsDraw', by: id, n: me.offer.trips.length };
      botWait = clock + rand(1.5, 2.5);
      return null;
    }

    function keepTrips(id) {
      const me = P.get(id);
      const o = me.offer;
      if (!o || o.keep.size < o.min) return `Keep at least ${o?.min ?? 1}.`;
      const kept = o.trips.filter((t) => o.keep.has(t.id));
      for (const t of kept) t.done = joined(id, t.a, t.b);
      me.trips.push(...kept);
      const back = o.trips.filter((t) => !o.keep.has(t.id));
      me.offer = null;
      if (st.phase === 'pick') {
        tripDeck.push(...back.filter((t) => !t.long)); // unkept long trips leave the game
        say(`${name(id)} kept ${plural(kept.length, 'trip')}`);
        st.last = { seq: ++seq, kind: 'picked', by: id, n: kept.length };
        if (order.every((o2) => !P.get(o2).offer)) startPlay();
        return null;
      }
      tripDeck.push(...back); // returned trips go to the bottom
      say(`${name(id)} kept ${plural(kept.length, 'new trip')}`);
      endTurn({ kind: 'trips', by: id, n: kept.length });
      return null;
    }

    function startPlay() {
      st.phase = 'play';
      st.turn = 0;
      st.step = 'start';
      st.left = TURN_SECONDS;
      st.last = { seq: ++seq, kind: 'start', by: current() };
      botWait = clock + rand(1.5, 2.5);
      say(`${name(current())} goes first`);
    }

    function endTurn(move) {
      const id = current();
      st.last = { ...move, seq: ++seq };
      if (move.kind !== 'pass') st.passes = 0;
      for (const s of sel.values()) s.route = s.pay = null;
      if (st.lastTurns != null) st.lastTurns--;
      else if (P.get(id).cars <= LAST_ROUND_AT) {
        st.lastTurns = order.length;
        st.lastBy = id;
        st.last.lastRound = true;
        say(`${name(id)} has ${plural(P.get(id).cars, 'coach', 'coaches')} left: last round!`);
      }
      if (st.lastTurns === 0 || st.passes >= order.length * 2) return finish();
      st.turn = (st.turn + 1) % order.length;
      st.step = 'start';
      st.left = TURN_SECONDS;
      botWait = clock + rand(1.6, 2.8);
    }

    function finish() {
      const rows = order.map((id) => {
        const me = P.get(id);
        const done = me.trips.filter((t) => joined(id, t.a, t.b));
        const missed = me.trips.filter((t) => !joined(id, t.a, t.b));
        return {
          id, name: name(id), color: color(id),
          routes: me.points,
          tripsDone: done.map((t) => ({ a: t.a, b: t.b, points: t.points })),
          tripsMissed: missed.map((t) => ({ a: t.a, b: t.b, points: t.points })),
          tripPoints: done.reduce((s, t) => s + t.points, 0) - missed.reduce((s, t) => s + t.points, 0),
          longest: longestLine(id),
          bonus: 0,
        };
      });
      const best = Math.max(...rows.map((r) => r.longest));
      for (const r of rows) if (best > 0 && r.longest === best) r.bonus = LONGEST_BONUS;
      for (const r of rows) r.total = r.routes + r.tripPoints + r.bonus;
      rows.sort((a, b) => b.total - a.total || b.tripsDone.length - a.tripsDone.length || b.longest - a.longest);
      const winners = rows.filter((r) => r.total === rows[0].total && r.tripsDone.length === rows[0].tripsDone.length && r.longest === rows[0].longest);
      st.final = { rows, winner: winners.length === 1 ? winners[0].id : null, best };
      st.phase = 'over';
      st.phaseLeft = END_SECONDS;
      st.last = { seq: ++seq, kind: 'over' };
      say(st.final.winner ? `${name(st.final.winner)} wins with ${rows[0].total}!` : `A tie at ${rows[0].total}!`);
    }

    /** Out of time (or away): take cards from the deck (or the stand); when choosing trips, keep the cheapest. */
    function autoMove(timedOut = true) {
      const id = current();
      if (timedOut) say(`${name(id)} ran out of time`);
      const me = P.get(id);
      if (st.step === 'trips' && me.offer) {
        autoKeep(me.offer);
        return keepTrips(id);
      }
      for (let i = 0; i < 2 && current() === id && st.phase === 'play'; i++) {
        const from = deck.length + discard.length ? 'deck' : stand.findIndex((c) => c !== 'tatkal' || st.step === 'start');
        if (from === -1 || takeCard(id, String(from))) break;
      }
      if (current() !== id || st.phase !== 'play') return;
      if (st.step === 'second') return endTurn({ kind: 'take', by: id, card: null, from: 'deck', second: true });
      st.passes++;
      say(`${name(id)} passes`);
      endTurn({ kind: 'pass', by: id });
    }

    function autoKeep(o) {
      if (o.keep.size >= o.min) return;
      const ranked = [...o.trips].sort((x, y) => x.points - y.points);
      for (const t of ranked) if (o.keep.size < o.min) o.keep.add(t.id);
    }

    // ---- Bots ---------------------------------------------------------------------------------
    // A planner: for each unfinished trip it finds the cheapest way to join the stations (its own
    // routes are free, routes it can't build are walls), then builds the needed routes it can pay
    // for, longest first, and otherwise takes the cards those routes need. With every trip done
    // it builds long routes for points, and draws more trips while it has coaches to spare.
    let botWait = 0;

    /** Cheapest path for this player between two stations: { cost, need: [route] } or null. */
    function plan(id, a, b) {
      const dist = new Map([[a, 0]]);
      const via = new Map();
      const todo = new Set([a]);
      while (todo.size) {
        let s = null;
        for (const x of todo) if (s === null || dist.get(x) < dist.get(s)) s = x;
        todo.delete(s);
        if (s === b) break;
        for (const r of routes) {
          if (r.a !== s && r.b !== s) continue;
          const o = r.a === s ? r.b : r.a;
          let cost;
          if (r.owner === id) cost = 0;
          else if (r.owner || blockedFor(id, r)) continue;
          else cost = r.len + 0.5; // a little extra per route: fewer, longer routes are better
          const d = dist.get(s) + cost;
          if (d < (dist.get(o) ?? Infinity)) {
            dist.set(o, d);
            via.set(o, r);
            todo.add(o);
          }
        }
      }
      if (!dist.has(b)) return null;
      const need = [];
      for (let s = b; s !== a; ) {
        const r = via.get(s);
        if (r.owner !== id) need.push(r);
        s = r.a === s ? r.b : r.a;
      }
      return { cost: dist.get(b), need };
    }
    const blockedFor = (id, r) => {
      const t = r.twin && routeById.get(r.twin);
      return (t?.owner === id) || (t?.owner && fewPlayers);
    };

    function botNeeds(id) {
      const me = P.get(id);
      const need = new Map(); // route id -> how many trips want it
      for (const t of me.trips) {
        if (t.done) continue;
        const p = plan(id, t.a, t.b);
        if (!p || p.cost > me.cars + 4) continue; // hopeless: let it go
        for (const r of p.need) need.set(r.id, (need.get(r.id) ?? 0) + 1);
      }
      return [...need].map(([rid, n]) => ({ r: routeById.get(rid), n }));
    }

    function botThink() {
      const id = current();
      if (!isBot(id) || clock < botWait) return;
      const me = P.get(id);
      if (st.step === 'trips') {
        botChooseTrips(id, me.offer);
        return keepTrips(id);
      }
      const needs = botNeeds(id);
      if (st.step === 'start') {
        // Build a needed route if it can (longest, then most wanted), keeping some patience for long ones.
        const ready = needs.filter(({ r }) => canBuild(id, r)).sort((x, y) => y.r.len - x.r.len || y.n - x.n);
        if (ready.length) return build(id, ready[0].r.id, botPay(id, ready[0].r, needs));
        if (!needs.length) {
          const left = me.cars;
          if (tripDeck.length && left >= 12 && st.lastTurns == null && Math.random() < 0.7) return offerTrips(id);
          const any = routes.filter((r) => canBuild(id, r) && (r.len >= 3 || left <= 6 || handCount(id) >= 10)).sort((x, y) => y.len - x.len);
          if (any.length) return build(id, any[0].id, botPay(id, any[0], needs));
        }
        // Late in the game, build whatever scores rather than hoard cards.
        if (st.lastTurns != null || me.cars <= 5) {
          const any = routes.filter((r) => canBuild(id, r)).sort((x, y) => y.len - x.len);
          if (any.length) return build(id, any[0].id, botPay(id, any[0], needs));
        }
      }
      if (!canTakeAny()) {
        // Nothing to draw: build anything, or pass.
        const any = routes.filter((r) => canBuild(id, r)).sort((x, y) => y.len - x.len);
        if (st.step === 'start' && any.length) return build(id, any[0].id, botPay(id, any[0], needs));
        return autoMove(false);
      }
      const want = botWantedLines(id, needs);
      let pickAt = -1;
      let best = 0;
      stand.forEach((c, i) => {
        if (c === 'tatkal') {
          if (st.step === 'start' && needs.some(({ r }) => r.len >= 4) && Math.random() < 0.5 && best < 2.5) [pickAt, best] = [i, 2.5];
          return;
        }
        const w = want.get(c) ?? 0;
        if (w > best) [pickAt, best] = [i, w];
      });
      const err = takeCard(id, pickAt >= 0 && best >= 1 ? String(pickAt) : deck.length + discard.length ? 'deck' : String(stand.findIndex((c) => c !== 'tatkal' || st.step === 'start')));
      if (err) autoMove(false);
    }

    /** How much the bot wants each line's cards: what its needed routes still lack. */
    function botWantedLines(id, needs) {
      const hand = P.get(id).hand;
      const want = new Map();
      const greyLine = LINE_IDS.reduce((b, l) => (hand[l] > hand[b] ? l : b), LINE_IDS[0]);
      for (const { r, n } of needs) {
        const line = r.line === 'grey' ? greyLine : r.line;
        const short = Math.max(0, r.len - hand[line] - hand.tatkal);
        if (short > 0) want.set(line, (want.get(line) ?? 0) + 1 + n + (r.line === 'grey' ? 0 : 1));
      }
      // With nothing needed, collect toward whatever it holds most of (long routes later).
      if (!want.size) for (const l of LINE_IDS) want.set(l, hand[l] * 0.3);
      return want;
    }

    /** Pay for a grey route with a line it doesn't need for anything else. */
    function botPay(id, r, needs) {
      const opts = payments(id, r);
      if (r.line !== 'grey') return opts[0]?.id;
      const busy = new Set(needs.filter((x) => x.r !== r && x.r.line !== 'grey').map((x) => x.r.line));
      return (opts.find((p) => !busy.has(p.line) && p.autos === 0) ?? opts[0])?.id;
    }

    function botChooseTrips(id, o) {
      const me = P.get(id);
      const scored = o.trips.map((t) => {
        const p = plan(id, t.a, t.b);
        return { t, cost: p ? p.cost : Infinity };
      }).sort((x, y) => x.cost - y.cost);
      o.keep.clear();
      let budget = me.cars - me.trips.filter((t) => !t.done).reduce((s, t) => s + (plan(id, t.a, t.b)?.cost ?? 0), 0);
      for (const { t, cost } of scored) {
        if (o.keep.size < o.min || cost <= Math.min(budget, st.phase === 'pick' ? 14 : 8)) {
          o.keep.add(t.id);
          budget -= cost;
        }
      }
    }

    // ---- Phone screens --------------------------------------------------------------------

    const mapNodes = (rings = new Map()) => STATIONS.map((s) => ({ id: s.id, x: s.x, y: s.y, label: s.short ?? s.name, side: s.label, ring: rings.get(s.id) ?? null }));
    const mapLinks = () => routes.map((r) => ({ id: r.id, a: r.a, b: r.b, len: r.len, line: r.line, color: r.line === 'grey' ? null : lineById.get(r.line).color, owner: r.owner ? color(r.owner) : null, lane: r.lane }));
    function tripRings(trips) {
      const rings = new Map();
      for (const t of trips) {
        if (t.done) continue;
        rings.set(t.a, '#d6302a');
        rings.set(t.b, '#d6302a');
      }
      return rings;
    }
    const tripCard = (id, t) => ({ label: `${sname(t.a)} → ${sname(t.b)}`, sub: t.done ? `Done! +${t.points}` : `${t.points} points${t.long ? ' · long trip' : ''}`, art: t.done ? 'tripDone' : 'trip', color: t.done ? '#4cd97b' : '#f0b21c' });
    const handTally = (id) => ({
      key: 'hand',
      locked: true,
      groups: [{ id: 'h', rows: [...LINE_IDS, 'tatkal'].map((c) => ({ id: c, label: cardLabel(c), art: c, value: P.get(id).hand[c] })) }],
    });

    function offerScreen(id) {
      const me = P.get(id);
      const o = me.offer;
      const s = { art: 'rajdhani', title: st.phase === 'pick' ? 'Pick your trips' : 'New trips' };
      s.lines = [`Keep at least ${o.min}. Join both cities with your own routes by the end to score a trip; any you keep and miss count against you.`];
      if (me.trips.length) s.cards = me.trips.map((t) => tripCard(id, t));
      s.choose = {
        key: 'keep',
        options: o.trips.map((t) => ({
          id: t.id,
          label: `${o.keep.has(t.id) ? '✓ ' : ''}${sname(t.a)} → ${sname(t.b)}`,
          sub: `${t.points} points${t.long ? ' · long trip' : ''}${o.keep.has(t.id) ? ' · keeping' : ' · tap to keep'}`,
          art: o.keep.has(t.id) ? 'tripKeep' : 'trip',
        })),
      };
      const shown = [...me.trips.filter((t) => !t.done), ...o.trips.filter((t) => o.keep.has(t.id))];
      s.netmap = { key: 'none', nodes: mapNodes(tripRings(shown)), links: mapLinks(), locked: true };
      s.actions = [{ key: 'keepDone', label: o.keep.size >= o.min ? `Keep ${plural(o.keep.size, 'trip')}` : `Pick at least ${o.min}`, style: 'primary', disabled: o.keep.size < o.min }];
      s.timer = { left: Math.max(0, st.left), limit: st.phase === 'pick' ? PICK_SECONDS : TURN_SECONDS };
      return s;
    }

    function screenFor(id) {
      if (!P.has(id)) return { title: 'Watching', lines: ['This game started without you. Watch the TV, and join the next one!'] };
      const me = P.get(id);
      if (st.phase === 'over') {
        const f = st.final;
        const s = { art: 'rajdhani', title: f.winner === id ? 'You win!' : f.winner ? `${name(f.winner)} wins` : 'A tie!' };
        s.cards = f.rows.map((r) => ({
          label: `${r.id === id ? 'You' : r.name}: ${r.total}`,
          sub: `Routes ${r.routes} · Trips ${r.tripPoints >= 0 ? '+' : ''}${r.tripPoints} (${r.tripsDone.length} done${r.tripsMissed.length ? `, ${r.tripsMissed.length} missed` : ''})${r.bonus ? ` · Longest line +${r.bonus}` : ''}`,
          color: r.color,
        }));
        return s;
      }
      if (me.offer) return offerScreen(id);
      if (st.phase === 'pick') return { art: 'rajdhani', title: 'Trips picked', lines: ['Waiting for everyone to pick their trips…'], tally: handTally(id), cards: me.trips.map((t) => tripCard(id, t)) };

      const myTurn = current() === id;
      const s = { art: 'rajdhani', lines: [] };
      s.title = myTurn ? (st.step === 'second' ? 'Take one more card' : 'Your turn') : `${name(current())}'s turn`;
      if (st.lastTurns != null) {
        // lastTurns counts this turn, so the next lastTurns - 1 seats still play; the rest are done.
        const ahead = (order.indexOf(id) - st.turn + order.length) % order.length;
        const label = myTurn ? 'Your last turn!' : ahead >= st.lastTurns ? 'Last round: you\'re done' : ahead === 1 ? 'Your last turn is next' : 'Last round: 1 more turn';
        s.tag = { label, color: '#e0512b' };
      }
      if (myTurn) s.timer = { left: Math.max(0, st.left), limit: TURN_SECONDS };
      const pick = sel.get(id);
      const r = pick.route && routeById.get(pick.route);
      s.tally = handTally(id);
      s.cards = me.trips.map((t) => tripCard(id, t));

      if (myTurn && st.step === 'start') {
        if (r) {
          const why = blocked(id, r);
          const opts = why ? [] : payments(id, r);
          s.lines.push(`${routeName(r)}: ${plural(r.len, 'coach', 'coaches')}, ${r.line === 'grey' ? 'any one line' : `${cardLabel(r.line)} line`}, +${POINTS[r.len]} points.`);
          if (why) s.lines.push(why);
          else if (!opts.length) s.lines.push(`You need ${r.len} ${r.line === 'grey' ? 'cards of one line' : `${cardLabel(r.line)} cards`} (Tatkal cards help).`);
          else if (opts.length > 1) s.choose = { key: 'pay', options: opts.map((p) => ({ id: p.id, label: `Pay ${payLabel(p)}`, art: p.line ?? 'tatkal' })), selected: pick.pay ?? opts[0].id };
          else s.lines.push(`Pay ${payLabel(opts[0])}.`);
        } else s.lines.push('Take two cards, or tap a glowing route on the map to build it.');
      } else if (myTurn) s.lines.push('Take one more card. A face-up Tatkal card can\'t be your second card.');
      else s.lines.push(`You have ${plural(me.cars, 'coach', 'coaches')} left. Plan your next move while you wait.`);

      const takeable = (c) => myTurn && (st.step === 'start' || (st.step === 'second' && c !== 'tatkal'));
      // With a route picked, the stand steps aside so the payment and Build button sit by the map.
      if (!(myTurn && r)) s.hands = [{
        title: `Card stand · ${plural(deck.length + discard.length, 'card')} in the deck`,
        key: 'take',
        cards: [
          ...stand.map((c, i) => ({ id: String(i), label: cardLabel(c), art: c, playable: takeable(c) })),
          ...(deck.length + discard.length ? [{ id: 'deck', label: 'Deck', art: 'back', playable: myTurn && st.step !== 'trips' }] : []),
        ],
      }];

      const spots = myTurn && st.step === 'start' ? routes.filter((x) => !blocked(id, x)).map((x) => x.id) : [];
      const glow = new Set(spots.filter((rid) => canBuild(id, routeById.get(rid))));
      s.netmap = {
        key: 'route',
        nodes: mapNodes(tripRings(me.trips)),
        links: mapLinks().map((l) => (glow.has(l.id) ? { ...l, hot: true } : l)),
        spots,
        selected: pick.route,
        locked: !spots.length,
      };
      if (myTurn && st.step === 'start') {
        s.actions = [];
        if (r) {
          s.actions.push({ key: 'build', label: `Build ${plural(r.len, 'coach', 'coaches')}`, style: 'primary', disabled: !canBuild(id, r) });
          s.actions.push({ key: 'cancel', label: 'Cancel', style: 'secondary' });
        }
        s.actions.push({ key: 'trips', label: tripDeck.length ? 'Draw new trips' : 'No trips left', style: 'secondary', disabled: !tripDeck.length });
      }
      s.footer = `${plural(me.cars, 'coach', 'coaches')} left · ${me.points} route points · ${plural(handCount(id), 'card')}`;
      return s;
    }

    // ---- The game -----------------------------------------------------------------------------

    fillStand();
    for (const id of order) {
      for (let i = 0; i < START_CARDS; i++) P.get(id).hand[drawCard()]++;
      const offer = [longDeck.pop(), ...tripDeck.splice(0, 3)].filter(Boolean);
      P.get(id).offer = { trips: offer, min: 2, keep: new Set() };
    }
    botWait = clock + rand(2, 4);
    st.last = { seq: ++seq, kind: 'deal' };

    let acc = 0;
    const api = {
      update(dt) {
        clock += dt;
        acc += dt;
        let tick = false;
        while (acc >= 1) {
          acc -= 1;
          tick = true;
        }
        if (st.phase === 'pick') {
          if (clock >= botWait) {
            for (const id of order) {
              const me = P.get(id);
              if (me.offer && (isBot(id) || gone(id))) {
                if (isBot(id)) botChooseTrips(id, me.offer);
                else autoKeep(me.offer);
                keepTrips(id);
                if (st.phase !== 'pick') break;
              }
            }
          }
          if (tick && st.phase === 'pick' && --st.left <= 0) {
            for (const id of order) {
              const o = P.get(id).offer;
              if (!o) continue;
              autoKeep(o);
              keepTrips(id);
              if (st.phase !== 'pick') break;
            }
          }
        } else if (st.phase === 'play') {
          botThink();
          if (tick) st.left--;
          // A player whose phone dropped, and didn't come back while the TV counted down (see
          // waitingOn), gets a short turn, so the table isn't stuck.
          if (gone(current())) st.left = Math.min(st.left, AWAY_TURN_SECONDS);
          if (st.phase === 'play' && st.left <= 0) autoMove();
        } else if (st.phase === 'over' && tick && --st.phaseLeft <= 0) st.over = true;
      },

      onAction(id, { key, value }) {
        const me = P.get(id);
        if (!me || st.phase === 'over') return;
        if (me.offer) {
          if (key === 'keep') {
            const t = me.offer.trips.find((x) => x.id === value);
            if (!t) return;
            if (me.offer.keep.has(t.id)) me.offer.keep.delete(t.id);
            else me.offer.keep.add(t.id);
          } else if (key === 'keepDone') keepTrips(id);
          return;
        }
        if (st.phase !== 'play' || current() !== id) return;
        const pick = sel.get(id);
        if (key === 'take') {
          if (st.step !== 'start' && st.step !== 'second') return;
          pick.route = pick.pay = null;
          takeCard(id, value === 'deck' ? 'deck' : String(value));
          return;
        }
        if (st.step !== 'start') return;
        if (key === 'route') {
          const r = routeById.get(value);
          if (!r || blocked(id, r)) return;
          pick.route = pick.route === r.id ? null : r.id;
          pick.pay = null;
        } else if (key === 'pay') {
          const r = pick.route && routeById.get(pick.route);
          if (r && payments(id, r).some((p) => p.id === value)) pick.pay = value;
        } else if (key === 'cancel') pick.route = pick.pay = null;
        else if (key === 'build' && pick.route) build(id, pick.route, pick.pay);
        else if (key === 'trips') offerTrips(id);
      },

      snapshot() {
        return {
          phase: st.phase,
          turn: st.phase === 'play' ? current() : null,
          step: st.step,
          left: st.left,
          limit: st.phase === 'pick' ? PICK_SECONDS : TURN_SECONDS,
          phaseLeft: st.phaseLeft,
          stations: STATIONS,
          routes: routes.map(({ id, a, b, len, line, owner, lane }) => ({ id, a, b, len, line, owner, lane })),
          lines: LINES,
          stand,
          deck: deck.length + discard.length,
          trips: tripDeck.length,
          lastTurns: st.lastTurns,
          lastBy: st.lastBy,
          last: st.last,
          log: st.log,
          final: st.final,
          players: order.map((id) => {
            const me = P.get(id);
            return {
              id, name: name(id), color: color(id), seat: players.get(id)?.colorIndex, bot: isBot(id), connected: players.get(id)?.connected ?? false,
              cards: handCount(id), cars: me.cars, points: me.points,
              trips: me.trips.length, done: me.trips.filter((t) => t.done).length, picking: !!me.offer,
            };
          }),
        };
      },

      playerView(id) {
        const screen = screenFor(id);
        const acting = (st.phase === 'pick' && !!P.get(id)?.offer) || (st.phase === 'play' && current() === id);
        return { status: '', screen: screen && { ...screen, mode: acting ? 'turn' : 'wait' } };
      },

      waitingOn() {
        if (st.phase === 'pick') return order.filter((id) => P.get(id).offer && !isBot(id));
        return st.phase === 'play' ? [current()] : [];
      },
      isOver: () => st.over,

      results() {
        const rows = st.final?.rows ?? order.map((id) => ({ id, name: name(id), color: color(id), total: P.get(id).points }));
        return {
          title: st.final ? (st.final.winner ? `${name(st.final.winner)} wins Rajdhani!` : 'A tie!') : 'Game ended',
          standings: rows.map((r) => ({ id: r.id, name: r.name, color: r.color, score: r.total })),
        };
      },

      // For tests only.
      _debug: { st, P, routes, stand, order, build, takeCard, joined, longestLine, payments, get deck() { return deck; }, get tripDeck() { return tripDeck; } },
    };
    return api;
  },
};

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
