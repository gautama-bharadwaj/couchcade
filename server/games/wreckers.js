// Wreckers: hidden loyalties at a lighthouse, for 5–10 players.
//
//
// Most players are Keepers of the lighthouse. A few are secretly Wreckers, who want ships on the
// rocks; they know each other. One Keeper is the Lookout and knows who the Wreckers are, and one
// Wrecker is the Ringleader.
//
// Five ships come in, one a night. Each night:
//   propose → the Captain (it passes round the table) picks a crew of the night's size.
//   vote    → everyone votes Aye or Nay at once. More Ayes than Nays: the crew climbs the tower.
//             Otherwise the next Captain proposes. Five crews turned down in a row: the storm wins
//             it for the Wreckers.
//   voyage  → each crew member secretly lights the lamp or douses it. Keepers can only light.
//   reveal  → the cards are shuffled and shown. Any douse (two on night 4 with 7+ players) and the
//             ship hits the rocks; otherwise it comes home safe.
// Three safe ships and the Keepers win, unless the Wreckers then name the Lookout (hunt). Three
// wrecks and the Wreckers win.
//
// Bots (lobby "Add bot") play from the bot section below: Keeper bots weigh up who could be the
// Wreckers from what the TV shows, and pick crews and vote with it; Wreckers and the Lookout know.
//
// All rules live here; the TV (public/tv/games/wreckers.js) only draws snapshot().

// Crew size each night, by player count.
const CREWS = {
  5: [2, 3, 2, 3, 3],
  6: [2, 3, 4, 3, 4],
  7: [2, 3, 3, 4, 4],
  8: [3, 4, 4, 5, 5],
  9: [3, 4, 4, 5, 5],
  10: [3, 4, 4, 5, 5],
};
const WRECKERS = { 5: 2, 6: 2, 7: 3, 8: 3, 9: 3, 10: 4 };
const TWO_DOUSE_NIGHT = 3; // night 4 (index 3) needs two douses with 7 or more players
const STORM = 5; // crews turned down in a row
const TO_WIN = 3;

import { phoneMode } from './phone-mode.js';

export const ROLES = {
  keeper: { label: 'Keeper', team: 'keepers', color: '#1f3b73' },
  lookout: { label: 'Lookout', team: 'keepers', color: '#17473a' },
  wrecker: { label: 'Wrecker', team: 'wreckers', color: '#5c2a12' },
  ringleader: { label: 'Ringleader', team: 'wreckers', color: '#7a1f3d' },
};

// Phase lengths in seconds. Most end early once everyone is done.
const T = { roles: 40, propose: 90, vote: 45, tally: 7, voyage: 30, reveal: 8, hunt: 75, end: 16 };

export default {
  id: 'wreckers',
  title: 'Wreckers',
  tab: 'board',
  icon: '⚓',
  description: 'Hidden loyalties at the lighthouse. Pick a crew, vote on it, keep the lamp lit. Some of you want ships on the rocks.',
  minPlayers: 5,
  maxPlayers: 10,
  controller: { type: 'screens' },
  // How to play, shown on the TV at the start (host can skip). Pictures: public/tv/games/rules/wreckers.js.
  rules: [
    { art: 'roles', title: 'Keepers and Wreckers', text: 'Most of you keep the lighthouse. A few are secret Wreckers who want ships on the rocks, and they know each other. Your phone shows which you are.' },
    { art: 'crew', title: 'The Captain picks a crew', text: 'Each night the Captain chooses who climbs the tower. Talk it over out loud: who do you trust?' },
    { art: 'vote', title: 'Everyone votes', text: 'Aye or Nay, all at once. More Ayes and the crew goes up. Turn down five crews in a row and the storm wins it for the Wreckers.' },
    { art: 'lamp', title: 'Light or douse', text: 'In the tower, each of the crew secretly lights the lamp or douses it. Keepers always light. One douse and the ship hits the rocks.' },
    { art: 'win', title: 'Three ships decide it', text: 'Three ships home safe and the Keepers win. Three wrecks and the Wreckers win.' },
    { art: 'lookout', title: 'The Lookout', text: 'One Keeper is the Lookout and knows the Wreckers. Help quietly! If the Keepers win, the Wreckers get one guess at the Lookout to steal it.' },
  ],

  create({ players }) {
    // Seats are fixed at the start, in a random order around the table; people who join mid-game
    // watch until the next one.
    const roster = shuffle([...players.values()].filter((p) => p.connected).map((p) => p.id));
    const n = roster.length;
    const table = Math.max(5, Math.min(10, n));
    const crewSizes = CREWS[table].map((s) => Math.min(s, n));
    const isBot = (id) => !!players.get(id)?.bot;
    const connected = (id) => !!players.get(id)?.connected;
    const name = (id) => players.get(id)?.name ?? '?';
    const colorOf = (id) => players.get(id)?.color ?? '#888';
    const seatOf = (id) => players.get(id)?.colorIndex;

    // ---- Roles ----------------------------------------------------------------------
    const role = new Map(roster.map((id) => [id, 'keeper']));
    const dealt = shuffle([...roster]);
    const wreckers = dealt.slice(0, Math.min(WRECKERS[table], n - 1));
    wreckers.forEach((id) => role.set(id, 'wrecker'));
    // The Ringleader makes the last guess, so give it to a person if there is one.
    const ringleader = wreckers.find((id) => !isBot(id)) ?? wreckers[0];
    role.set(ringleader, 'ringleader');
    const lookout = dealt[wreckers.length];
    if (lookout) role.set(lookout, 'lookout');
    const teamOf = (id) => ROLES[role.get(id)]?.team;
    const isWrecker = (id) => teamOf(id) === 'wreckers';

    let clock = 0;
    let acc = 0;
    const st = {
      phase: 'roles',
      left: T.roles,
      phaseAt: 0,
      seq: 0,
      ready: new Set(),
      night: 0, // 0..4
      nights: crewSizes.map((size, i) => ({ size, needs: i === TWO_DOUSE_NIGHT && table >= 7 ? 2 : 1, result: null, crew: [], douses: 0 })),
      captain: Math.floor(Math.random() * n), // index into roster
      turnedDown: 0,
      crew: [], // the Captain's picks so far
      votes: new Map(), // id -> 'aye' | 'nay'
      lastVote: null, // { captain, crew, votes: [{ id, aye, auto }], approved }
      plays: new Map(), // id -> 'light' | 'douse'
      refused: new Map(), // Keeper id -> when they tapped Douse (their phone says why, briefly)
      reveal: null, // { cards: ['light' | 'douse'], safe, douses }
      proposals: [], // every vote so far, for bots and the Ringleader: { night, captain, crew, votes: Map, approved, result }
      huntPick: null,
      winner: null, // 'keepers' | 'wreckers'
      reason: null, // 'ships' | 'wrecks' | 'storm' | 'lookout' | 'missed'
      over: false,
    };
    const ships = () => st.nights.filter((x) => x.result === 'safe').length;
    const wrecks = () => st.nights.filter((x) => x.result === 'wreck').length;
    const captainId = () => roster[st.captain];
    const night = () => st.nights[st.night];
    const hunter = () => ringleader;

    function setPhase(phase) {
      st.phase = phase;
      st.left = T[phase];
      st.phaseAt = clock;
      st.seq++;
      scheduleBots();
    }

    // ---- Flow -----------------------------------------------------------------------
    function startProposal() {
      st.crew = [];
      st.votes = new Map();
      st.plays = new Map();
      st.reveal = null;
      setPhase('propose');
    }

    function nextCaptain() {
      st.captain = (st.captain + 1) % n;
    }

    function toggleCrew(id) {
      const i = st.crew.indexOf(id);
      if (i >= 0) st.crew.splice(i, 1);
      else if (st.crew.length < night().size) st.crew.push(id);
      else {
        // Full: the newest pick makes way, so a tap always does something.
        st.crew.pop();
        st.crew.push(id);
      }
    }

    function sendCrew() {
      if (st.crew.length !== night().size) return;
      st.votes = new Map();
      setPhase('vote');
    }

    function closeVote() {
      // No vote by the bell counts as Aye, so a dozing player can't hold the table up.
      const votes = roster.map((id) => ({ id, aye: st.votes.get(id) !== 'nay', auto: !st.votes.has(id) }));
      const ayes = votes.filter((v) => v.aye).length;
      const approved = ayes > n - ayes;
      st.lastVote = { captain: captainId(), crew: [...st.crew], votes, approved, ayes, nays: n - ayes };
      st.proposals.push({ night: st.night, captain: captainId(), crew: [...st.crew], votes: new Map(votes.map((v) => [v.id, v.aye])), approved, result: null });
      if (approved) st.turnedDown = 0;
      else st.turnedDown++;
      setPhase('tally');
    }

    function afterTally() {
      if (st.lastVote.approved) {
        st.plays = new Map();
        return setPhase('voyage');
      }
      nextCaptain();
      if (st.turnedDown >= STORM) return finish('wreckers', 'storm');
      startProposal();
    }

    function play(id, card) {
      if (!st.crew.includes(id) || st.plays.has(id)) return;
      if (card === 'douse' && !isWrecker(id)) return void st.refused.set(id, clock);
      st.plays.set(id, card);
      if (st.plays.size >= st.crew.length) closeVoyage();
    }

    function closeVoyage() {
      for (const id of st.crew) if (!st.plays.has(id)) st.plays.set(id, 'light');
      const cards = shuffle([...st.plays.values()]);
      const douses = cards.filter((c) => c === 'douse').length;
      const x = night();
      x.result = douses >= x.needs ? 'wreck' : 'safe';
      x.crew = [...st.crew];
      x.douses = douses;
      st.proposals.at(-1).result = x.result;
      st.reveal = { cards, safe: x.result === 'safe', douses };
      learn(x);
      setPhase('reveal');
    }

    function afterReveal() {
      if (wrecks() >= TO_WIN) return finish('wreckers', 'wrecks');
      if (ships() >= TO_WIN) {
        if (lookout) return setPhase('hunt');
        return finish('keepers', 'ships');
      }
      st.night++;
      nextCaptain();
      startProposal();
    }

    function huntGuess(target) {
      if (!roster.includes(target) || isWrecker(target)) return;
      st.huntPick = target;
      finish(role.get(target) === 'lookout' ? 'wreckers' : 'keepers', role.get(target) === 'lookout' ? 'lookout' : 'missed');
    }

    function finish(winner, reason) {
      st.winner = winner;
      st.reason = reason;
      setPhase('end');
    }

    // ---- Bots -----------------------------------------------------------------------
    // A Keeper bot reasons about every group of players who could be the Wreckers: a group that
    // couldn't have made the douses the TV showed is out, and one that would have had to sit on a
    // safe crew without dousing is less likely. Wreckers and the Lookout simply know.
    const knows = (bot) => isWrecker(bot) || role.get(bot) === 'lookout';
    const groupsFor = new Map(); // bot -> [{ set: Set, w: weight }]
    function groups(bot) {
      if (!groupsFor.has(bot)) groupsFor.set(bot, combos(roster.filter((id) => id !== bot), wreckers.length).map((g) => ({ set: new Set(g), w: 1 })));
      return groupsFor.get(bot);
    }

    function learn(x) {
      const p = st.proposals.at(-1);
      // Who sent a wrecked crew up (the Captain, and Ayes from off the crew) looks a little worse.
      const backers = [p.captain, ...[...p.votes].filter(([id, aye]) => aye && !x.crew.includes(id)).map(([id]) => id)];
      for (const bot of roster) {
        if (!isBot(bot) || knows(bot)) continue;
        for (const g of groups(bot)) {
          const k = x.crew.filter((id) => g.set.has(id)).length;
          if (k < x.douses) g.w = 0;
          else if (x.douses === 0 && k) g.w *= 0.3 ** k;
          else if (x.douses < k) g.w *= 0.6;
          const b = backers.filter((id) => g.set.has(id)).length;
          g.w *= (x.douses ? 1.3 : 0.9) ** b;
        }
      }
    }

    /** How likely this bot thinks it is that the crew has a Wrecker on it (0..1). */
    function risk(bot, crew) {
      if (knows(bot)) return crew.some(isWrecker) ? 1 : 0;
      if (crew.includes(bot) && isWrecker(bot)) return 1;
      const gs = groups(bot);
      const total = gs.reduce((a, g) => a + g.w, 0) || 1;
      return gs.reduce((a, g) => a + (crew.some((id) => g.set.has(id)) ? g.w : 0), 0) / total;
    }
    const chance = (bot, id) => risk(bot, [id]);

    function botCrew(bot) {
      const size = night().size;
      const pickFrom = (list) => shuffle([...list]);
      let crew = [bot];
      if (isWrecker(bot)) {
        // Myself, plus Keepers; bring a fellow Wrecker along when two douses are needed.
        const mates = pickFrom(wreckers.filter((id) => id !== bot));
        if (night().needs > 1 && mates.length) crew.push(mates[0]);
        crew.push(...pickFrom(roster.filter((id) => !isWrecker(id))));
      } else if (role.get(bot) === 'lookout') {
        // Clean crews, mostly; now and then a Wrecker comes along, so it isn't too obvious.
        const clean = pickFrom(roster.filter((id) => id !== bot && !isWrecker(id)));
        if (size >= 3 && Math.random() < 0.25) crew.push(pick(wreckers));
        crew.push(...clean);
      } else {
        const c = new Map(roster.map((id) => [id, chance(bot, id) + Math.random() * 0.05]));
        crew.push(...roster.filter((id) => id !== bot).sort((a, b) => c.get(a) - c.get(b)));
      }
      crew = [...new Set(crew)];
      for (const id of roster) if (crew.length < size && !crew.includes(id)) crew.push(id);
      return crew.slice(0, size);
    }

    function botVote(bot) {
      const crew = st.crew;
      const last = st.turnedDown >= STORM - 1; // turning this one down ends the game
      if (isWrecker(bot)) {
        const ours = crew.some(isWrecker);
        if (last) return ours ? 'aye' : 'nay';
        return ours === Math.random() < 0.85 ? 'aye' : 'nay';
      }
      if (last) return 'aye';
      if (role.get(bot) === 'lookout') return crew.some(isWrecker) === Math.random() < 0.75 ? 'nay' : 'aye';
      // Compare with the safest crew I could pick myself.
      const mine = risk(bot, botCrew(bot));
      const theirs = risk(bot, crew);
      if (theirs <= mine + 0.08) return Math.random() < 0.92 ? 'aye' : 'nay';
      return Math.random() < Math.min(0.95, 0.5 + (theirs - mine) * 2) ? 'nay' : 'aye';
    }

    function botPlay(bot) {
      if (!isWrecker(bot)) return 'light';
      if (wrecks() === TO_WIN - 1 || ships() === TO_WIN - 1) return 'douse'; // this one decides it
      const mates = st.crew.filter(isWrecker);
      if (night().needs > 1) return mates.length >= 2 ? 'douse' : Math.random() < 0.3 ? 'douse' : 'light';
      // With two of us on the crew, only one douses (the first in seat order), so we look like one.
      if (mates.length > 1 && mates[0] !== bot) return Math.random() < 0.15 ? 'douse' : 'light';
      return Math.random() < (st.night === 0 ? 0.55 : 0.85) ? 'douse' : 'light';
    }

    /** The Ringleader's guess: the Keeper whose crews and votes kept dodging Wreckers. */
    function botHunt() {
      const score = new Map(roster.filter((id) => !isWrecker(id)).map((id) => [id, Math.random() * 0.8]));
      for (const p of st.proposals) {
        const dirty = p.crew.some(isWrecker);
        for (const [id, aye] of p.votes) if (score.has(id)) score.set(id, score.get(id) + (dirty ? (aye ? -1 : 1) : aye ? 0.4 : -0.4));
        if (score.has(p.captain)) score.set(p.captain, score.get(p.captain) + (dirty ? -1.5 : 1));
      }
      return [...score].sort((a, b) => b[1] - a[1])[0]?.[0];
    }

    const botAt = new Map();
    function scheduleBots() {
      const [lo, hi] = { roles: [2, 5], propose: [5, 10], vote: [2, 6], tally: [99, 99], voyage: [1.5, 4], reveal: [99, 99], hunt: [8, 14], end: [999, 999] }[st.phase];
      for (const id of roster) if (isBot(id)) botAt.set(id, clock + lo + Math.random() * (hi - lo));
    }
    function due(id) {
      if (!isBot(id) || clock < (botAt.get(id) ?? Infinity)) return false;
      botAt.set(id, Infinity);
      return true;
    }

    function botThink() {
      for (const id of roster) {
        if (!due(id)) continue;
        if (st.phase === 'roles') st.ready.add(id);
        else if (st.phase === 'propose' && id === captainId()) {
          st.crew = botCrew(id);
          sendCrew();
        } else if (st.phase === 'vote') st.votes.set(id, botVote(id));
        else if (st.phase === 'voyage' && st.crew.includes(id)) play(id, botPlay(id));
        else if (st.phase === 'hunt' && id === hunter()) huntGuess(botHunt());
      }
    }

    // ---- Phone screens --------------------------------------------------------------
    const roleTag = (id) => ({ label: ROLES[role.get(id)].label, color: ROLES[role.get(id)].color });
    const playerCard = (id, sub, extra = {}) => ({ label: name(id), sub, color: colorOf(id), ...extra });
    const list = (ids) => ids.map(name).join(', ');
    const s = (k, one, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;

    function roleLines(id) {
      const r = role.get(id);
      const others = wreckers.filter((x) => x !== id);
      if (r === 'keeper') return ['Keep the lamp lit and bring the ships home. Find out who the Wreckers are, and keep them off the crews.'];
      if (r === 'lookout') return ['You know who the Wreckers are. Steer the others away from them, quietly.', 'If the Keepers win, the Wreckers get one guess at who you are. Guessed right, they steal the win.'];
      if (r === 'ringleader') return ['Get three ships onto the rocks. Douse the lamp when you are on a crew, but not so often that you get caught.', `If the Keepers bring three ships home, you get one guess at the Lookout.${others.length ? ' Your fellow Wreckers can help you choose.' : ''}`];
      return ['Get three ships onto the rocks. Douse the lamp when you are on a crew, but not so often that you get caught.', `${name(ringleader)} is your Ringleader.`];
    }

    function knownCards(id) {
      const r = role.get(id);
      if (r === 'lookout') return wreckers.map((w) => playerCard(w, 'Wrecker', { art: 'wrecker', artColor: colorOf(w) }));
      if (isWrecker(id)) return wreckers.filter((w) => w !== id).map((w) => playerCard(w, role.get(w) === 'ringleader' ? 'Ringleader' : 'Wrecker', { art: 'wrecker', artColor: colorOf(w) }));
      return [];
    }

    const nightLine = () => {
      const x = night();
      return `Night ${st.night + 1} of 5 · crew of ${x.size}${x.needs > 1 ? ' · takes 2 douses' : ''} · ${s(ships(), 'ship')} safe, ${s(wrecks(), 'wreck')}`;
    };

    /** The table as a list of sailors; the Captain's picks are ticked. */
    function crewList(canPick) {
      return {
        key: 'crew',
        cols: 2,
        locked: !canPick,
        options: roster.map((id) => {
          const on = st.crew.includes(id);
          const tags = [id === captainId() ? 'Captain' : '', on ? 'on the crew' : ''].filter(Boolean).join(' · ');
          return { id, label: `${on ? '✓ ' : ''}${name(id)}`, sub: tags ? tags[0].toUpperCase() + tags.slice(1) : canPick ? 'Tap to add' : undefined, seat: seatOf(id), seatColor: colorOf(id) };
        }),
      };
    }

    const historyCards = () =>
      st.nights
        .filter((x) => x.result)
        .map((x, i) => ({ art: x.result, label: `Night ${i + 1}: ${x.result === 'wreck' ? `wrecked (${s(x.douses, 'douse')})` : x.douses ? `safe (${s(x.douses, 'douse')}, it held)` : 'safe'}`, sub: list(x.crew) }));

    // Your letter (role), what you know, behind hold-to-peek. The closed letter looks the same on
    // every phone, and the open parts of each screen read the same whatever your role, so a glance
    // at the next phone over gives nothing away.
    function secretFor(id) {
      const r = role.get(id);
      const known = knownCards(id);
      return {
        label: 'Your letter and what you know',
        title: `You are ${r === 'keeper' ? 'a Keeper' : r === 'wrecker' ? 'a Wrecker' : `the ${ROLES[r].label}`}`,
        hero: { art: `role:${r}` },
        lines: roleLines(id),
        cards: known.length ? known : [{ label: 'You know nobody', sub: 'Watch the crews and the douses.' }],
      };
    }

    function screenFor(id) {
      if (!role.has(id)) return { title: 'Game in progress', lines: ['You can join the next game. Watch the TV!'] };
      const r = role.get(id);
      const secret = secretFor(id); // every screen but the end carries the sealed letter
      const cap = captainId();
      const timer = { left: st.left, limit: T[st.phase] };

      if (st.phase === 'roles') {
        return {
          title: 'Your secret role',
          secret,
          lines: ['Press and hold the letter to open it. Let go and it seals again, so nobody can read it over your shoulder.'],
          actions: st.ready.has(id) ? [] : [{ key: 'ready', label: 'Got it' }],
          footer: `${humansNotReady()} still reading · ${st.left}s`,
        };
      }

      if (st.phase === 'end') {
        const won = teamOf(id) === st.winner;
        return {
          title: won ? 'You win!' : 'You lose',
          tag: roleTag(id),
          hero: { art: `role:${r}`, small: true },
          lines: [endLine()],
          cards: roster.filter((x) => x !== id).map((x) => playerCard(x, ROLES[role.get(x)].label, { art: role.get(x), artColor: colorOf(x) })),
        };
      }

      if (st.phase === 'hunt') {
        if (id === hunter()) {
          return {
            title: 'Find the Lookout',
            secret,
            lines: ['Three ships made it home, but one last chance: who has been steering the Keepers? Name the Lookout and the Wreckers win.'],
            choose: { key: 'hunt', cols: 2, options: roster.filter((x) => !isWrecker(x)).map((x) => ({ id: x, label: name(x), seat: seatOf(x), seatColor: colorOf(x) })) },
            timer,
          };
        }
        return {
          title: isWrecker(id) ? 'Help find the Lookout' : 'The Wreckers are hunting',
          secret,
          lines: [isWrecker(id) ? `Talk it over out loud. ${name(hunter())} makes the final pick.` : `${name(hunter())} will name who they think the Lookout is. Keep a straight face, or bluff.`],
          footer: `${st.left}s`,
        };
      }

      if (st.phase === 'propose') {
        if (id === cap) {
          const size = night().size;
          return {
            title: 'Pick your crew',
            secret,
            lines: [`You are the Captain. Choose ${size} for the crew (you can pick yourself), then send them to a vote.`, `${st.turnedDown ? `${s(st.turnedDown, 'crew')} turned down in a row. ` : ''}${st.turnedDown === STORM - 1 ? 'If this one is turned down too, the Wreckers win!' : ''}`].filter(Boolean),
            choose: crewList(true),
            actions: [{ key: 'send', label: st.crew.length === size ? 'Send to a vote' : `Pick ${size - st.crew.length} more`, disabled: st.crew.length !== size }],
            footer: nightLine(),
            timer,
          };
        }
        return {
          title: `${name(cap)} is picking`,
          secret,
          lines: [`${name(cap)} is the Captain and is choosing a crew of ${night().size}. Talk it over: who do you trust?`],
          choose: crewList(false),
          cards: historyCards(),
          footer: `${nightLine()} · ${st.left}s`,
        };
      }

      if (st.phase === 'vote') {
        const mine = st.votes.get(id);
        const storm = st.turnedDown === STORM - 1;
        return {
          title: mine ? 'Vote in' : 'Send this crew?',
          secret,
          cards: [{ art: 'crew', label: list(st.crew), sub: `${name(cap)}'s crew for night ${st.night + 1}` }],
          lines: [storm ? 'Fifth crew in a row: if it is turned down, the storm wins it for the Wreckers.' : 'More Ayes than Nays sends them up the tower. You can change your vote until everyone is in.'],
          choose: {
            key: 'vote',
            selected: mine,
            options: [
              { id: 'aye', label: 'Aye', sub: 'Send them up the tower', art: 'aye' },
              { id: 'nay', label: 'Nay', sub: 'Next Captain picks again', art: 'nay' },
            ],
          },
          footer: `${st.votes.size} of ${n} voted · no vote counts as Aye`,
          timer,
        };
      }

      if (st.phase === 'tally') {
        const v = st.lastVote;
        const me = v.votes.find((x) => x.id === id);
        return {
          title: v.approved ? 'The crew goes up' : 'Turned down',
          secret,
          lines: [`${v.ayes} Aye, ${v.nays} Nay. You voted ${me.aye ? 'Aye' : 'Nay'}${me.auto ? ' (no vote)' : ''}.`, v.approved ? `${list(v.crew)} climb the tower.` : st.turnedDown >= STORM ? 'Five in a row: the storm is here.' : `${s(st.turnedDown, 'crew')} turned down in a row. ${STORM - st.turnedDown} more and the Wreckers win.`],
        };
      }

      if (st.phase === 'voyage') {
        const onCrew = st.crew.includes(id);
        if (onCrew) {
          const mine = st.plays.get(id);
          // Same words and the same two cards for everyone on the crew. A Keeper who taps Douse is
          // told (briefly) that Keepers always light; the server never takes it.
          const refused = !mine && clock - (st.refused.get(id) ?? -99) < 3;
          return {
            title: mine ? 'Your card is in' : 'Light or douse?',
            secret,
            lines: [mine ? 'Nobody will know which one was yours.' : `Nobody sees who played what, only how many douses.${night().needs > 1 ? ' Tonight it takes two douses to wreck the ship.' : ''}`],
            ...(refused ? { hint: 'Keepers always light the lamp.' } : {}),
            choose: {
              key: 'play',
              selected: mine,
              locked: !!mine,
              options: [
                { id: 'light', label: 'Light the lamp', sub: 'Guide the ship home', art: 'light' },
                { id: 'douse', label: 'Douse the lamp', sub: 'Send it onto the rocks', art: 'douse' },
              ],
            },
            footer: `${st.plays.size} of ${st.crew.length} in`,
            timer,
          };
        }
        return {
          title: 'The crew is in the tower',
          secret,
          lines: [`${list(st.crew)} are deciding. Watch the TV.`],
          footer: `${st.plays.size} of ${st.crew.length} in · ${st.left}s`,
        };
      }

      // reveal
      const rv = st.reveal;
      return {
        title: rv.safe ? 'Safe in harbor!' : 'On the rocks!',
        secret,
        lines: [!rv.douses ? 'Every lamp was lit.' : rv.safe ? `${s(rv.douses, 'douse')} in the tower, but it took ${night().needs} tonight.` : `${s(rv.douses, 'douse')} in the tower.`, `${s(ships(), 'ship')} safe, ${s(wrecks(), 'wreck')}.`],
        cards: historyCards(),
      };
    }

    function endLine() {
      const w = list(wreckers);
      return {
        ships: 'Three ships came home safe. The Keepers win!',
        missed: `${name(st.huntPick)} wasn't the Lookout (${name(lookout)} was). The Keepers win!`,
        lookout: `${name(st.huntPick)} was the Lookout. The Wreckers steal the win!`,
        wrecks: `Three ships on the rocks. ${w} win${wreckers.length === 1 ? 's' : ''} for the Wreckers!`,
        storm: `Five crews turned down in a row, and the storm came in. The Wreckers win!`,
      }[st.reason];
    }

    const humansNotReady = () => roster.filter((id) => !isBot(id) && connected(id) && !st.ready.has(id)).length;
    // A Captain, crew member or Ringleader whose phone dropped and didn't come back while the TV
    // counted down (see waitingOn) is moved along.
    const gone = (id) => !!players.get(id)?.gone;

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
          case 'roles':
            if (st.left <= 0 || humansNotReady() === 0) startProposal();
            break;
          case 'propose':
            if (st.left <= 0 || gone(captainId())) {
              // Out of time (or the Captain's phone dropped): fill the crew for them.
              const auto = botCrew(captainId());
              for (const id of auto) if (st.crew.length < night().size && !st.crew.includes(id)) st.crew.push(id);
              sendCrew();
            }
            break;
          case 'vote':
            if (st.left <= 0 || roster.every((id) => st.votes.has(id) || !connected(id))) closeVote();
            break;
          case 'tally':
            if (st.left <= 0) afterTally();
            break;
          case 'voyage':
            if (st.left <= 0) closeVoyage();
            else for (const id of st.crew) if (gone(id) && !st.plays.has(id)) play(id, isBot(id) ? botPlay(id) : 'light');
            break;
          case 'reveal':
            if (st.left <= 0) afterReveal();
            break;
          case 'hunt':
            if (st.left <= 0 || gone(hunter())) huntGuess(botHunt());
            break;
          case 'end':
            if (st.left <= 0) st.over = true;
            break;
        }
      },

      onAction(id, { key, value }) {
        if (st.over || !role.has(id)) return;
        const v = String(value ?? '');
        if (st.phase === 'roles' && key === 'ready') st.ready.add(id);
        else if (st.phase === 'propose' && id === captainId()) {
          if (key === 'crew' && roster.includes(v)) toggleCrew(v);
          else if (key === 'send') sendCrew();
        } else if (st.phase === 'vote' && key === 'vote' && (v === 'aye' || v === 'nay')) {
          st.votes.set(id, v);
          if (roster.every((x) => st.votes.has(x) || !connected(x))) closeVote();
        } else if (st.phase === 'voyage' && key === 'play' && (v === 'light' || v === 'douse')) play(id, v);
        else if (st.phase === 'hunt' && key === 'hunt' && id === hunter()) huntGuess(v);
      },

      snapshot() {
        const end = st.phase === 'end';
        const hunt = st.phase === 'hunt';
        return {
          phase: st.phase,
          seq: st.seq,
          left: st.left,
          limit: T[st.phase],
          night: st.night,
          nights: st.nights.map((x) => ({ size: x.size, needs: x.needs, result: x.result, crew: x.crew, douses: x.douses })),
          captain: captainId(),
          crew: st.crew,
          turnedDown: st.turnedDown,
          storm: STORM,
          voted: st.phase === 'vote' ? [...st.votes.keys()] : [],
          lastVote: st.phase === 'tally' ? st.lastVote : null,
          played: st.phase === 'voyage' ? st.plays.size : 0,
          reveal: st.phase === 'reveal' ? st.reveal : null,
          hunter: hunt || end ? hunter() : null,
          huntPick: st.huntPick,
          winner: st.winner,
          reason: st.reason,
          ready: [...st.ready],
          wreckerCount: wreckers.length,
          hasLookout: !!lookout,
          players: roster.map((id) => ({
            id,
            name: name(id),
            color: colorOf(id),
            seat: seatOf(id),
            bot: isBot(id),
            connected: connected(id),
            // Roles stay secret until the end; Wreckers show themselves for the hunt.
            role: end || (hunt && isWrecker(id)) ? role.get(id) : null,
          })),
        };
      },

      playerView(id) {
        const screen = screenFor(id);
        return { screen: { ...screen, mode: st.phase === 'end' ? undefined : phoneMode(screen), art: 'wreckers' } };
      },

      // Whose move the game needs: the TV waits for these if their phone drops (votes are left out:
      // a majority decides those, and a missing vote counts as Aye).
      waitingOn() {
        if (st.phase === 'propose') return [captainId()];
        if (st.phase === 'voyage') return st.crew.filter((id) => !st.plays.has(id));
        if (st.phase === 'hunt') return [hunter()];
        return [];
      },

      isOver: () => st.over,

      results() {
        const won = (id) => teamOf(id) === st.winner;
        // Score: nights you crewed that went your team's way.
        const scoreOf = (id) => st.nights.filter((x) => x.crew.includes(id) && x.result === (isWrecker(id) ? 'wreck' : 'safe')).length;
        const standings = roster
          .map((id) => ({ id, name: name(id), color: colorOf(id), score: scoreOf(id) }))
          .sort((a, b) => Number(won(b.id)) - Number(won(a.id)) || b.score - a.score);
        const title = st.winner === 'keepers' ? 'The Keepers win!' : st.winner === 'wreckers' ? 'The Wreckers win!' : 'Wreckers';
        return { title, standings };
      },
    };

    scheduleBots();
    return api;
  },
};

/** Every way to choose k of the items. */
function combos(items, k) {
  if (k === 0) return [[]];
  if (items.length < k) return [];
  const [first, ...rest] = items;
  return [...combos(rest, k - 1).map((c) => [first, ...c]), ...combos(rest, k)];
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
