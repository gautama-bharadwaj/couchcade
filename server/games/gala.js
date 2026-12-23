// Midnight Gala: hidden-role social deduction for 4–8 players.
//
// Guests at a mansion party; 1–2 of them are secretly Thieves. Each round:
//   night   → everyone secretly picks a room; Thieves choose Steal / Lie low / Plant evidence;
//             the Detective investigates someone; the Bodyguard guards a room.
//   reveal  → the TV shows what happened (gems stolen, thefts foiled). Each phone privately
//             shows who you were with, plus any evidence you found.
//   talk    → discuss out loud. The Gossip's anonymous whispers (written at night) show on the TV.
//   vote    → everyone votes at once; votes are revealed together. Plurality (2+ votes, no tie)
//             escorts that person out; their role stays secret until the end. Voting out an innocent
//             costs everyone who voted for them their vote next round.
// Thieves win by stealing enough gems or lasting until dawn. Guests win by catching every Thief,
// unless the last Thief caught names the Detective ("last guess").
//
// Bots (lobby "Add bot") play from the bot section below: they pick rooms and use their powers at
// random, and vote using the evidence on their own "phone" (suspicion scores).
//
// All rules live here; the TV (public/tv/games/gala.js) only draws snapshot().

const ROOMS = [
  { id: 'library', label: 'Library', color: '#4a3d8f' },
  { id: 'ballroom', label: 'Ballroom', color: '#8a6a1e' },
  { id: 'conservatory', label: 'Conservatory', color: '#2f6b4f' },
  { id: 'cellar', label: 'Wine Cellar', color: '#7a3a2a' },
];
const roomById = new Map(ROOMS.map((r) => [r.id, r]));

const ROLES = {
  thief: { label: 'Thief', team: 'thieves', color: '#7a1f3d', blurb: 'Steal the gems without getting caught. Other Thieves are shown to you.' },
  detective: { label: 'Detective', team: 'guests', color: '#1f3b73', blurb: 'Every other night, secretly learn whether one guest is a Thief. Stay hidden: a caught Thief gets one guess at who you are.' },
  bodyguard: { label: 'Bodyguard', team: 'guests', color: '#17473a', blurb: 'Each night, guard a room. Any theft there is foiled.' },
  gossip: { label: 'Gossip', team: 'guests', color: '#55286a', blurb: 'At night, write anonymous whispers. They show on the TV in the morning.' },
  guest: { label: 'Guest', team: 'guests', color: '#5c5257', blurb: 'Watch who you share rooms with and find the Thieves.' },
};

// Phase lengths in seconds. A phase ends early once everyone still in the game is done.
const TIMES = { intro: 25, night: 45, reveal: 12, talk: 120, vote: 35, verdict: 10, lastGuess: 30 };
const MAX_NIGHTS = 5; // dawn
const DETECTIVE_EVERY = 2; // detective can investigate on nights 1, 3, 5
const GOSSIP_MAX_PER_TALK = 2;

export default {
  id: 'gala',
  title: 'Midnight Gala',
  tab: 'board',
  icon: '💎',
  description: 'Hidden roles. Find the jewel thieves before dawn.',
  minPlayers: 4,
  maxPlayers: 8,
  controller: { type: 'screens' },
  // How to play, shown on the TV at the start (host can skip). Pictures: public/tv/games/rules/gala.js.
  rules: [
    { art: 'roles', title: 'Thieves among the guests', text: 'One or two guests are secretly Thieves. Press and hold the card on your phone to peek at your role. Keep it to yourself!' },
    { art: 'night', title: 'Night: pick a room', text: 'Everyone secretly picks a room, then makes one more choice. Thieves can steal a gem, lie low, or plant fake evidence on someone.' },
    { art: 'clues', title: 'Morning: what did you see?', text: 'Hold the card on your phone to read who shared your room. Saw a gem vanish? You get a clue about who took it.' },
    { art: 'powers', title: 'Special guests', text: 'The Detective checks one guest every other night. The Bodyguard guards a room. The Gossip writes anonymous notes at night for the TV.' },
    { art: 'vote', title: 'Talk, then vote', text: 'Argue it out, then everyone votes. The most votes is escorted out. Vote out an innocent and you lose your next vote.' },
    { art: 'win', title: 'Who wins?', text: 'Guests win by catching every Thief. Thieves win by stealing enough gems, or by lasting until dawn.' },
  ],

  create({ players }) {
    // Roster is fixed at the start; people who join mid-game watch until the next game.
    const roster = [...players.values()].filter((p) => p.connected).map((p) => p.id);
    const n = roster.length;
    const roles = assignRoles(roster);
    const gemsToWin = n >= 6 ? 4 : 3;

    const st = {
      phase: 'intro',
      left: TIMES.intro,
      night: 0,
      gems: 0,
      out: new Set(), // escorted out
      ready: new Set(), // done with the current phase
      noVote: new Set(), // lost their vote this round
      room: new Map(), // night picks
      move: new Map(), // thief: 'steal' | 'lie' | 'plant:<id>'
      investigate: new Map(), // detective -> target id
      guard: new Map(), // bodyguard -> room id
      votes: new Map(),
      lastVotes: null, // [{ voter, target }] shown at the verdict
      verdict: null, // { id, role, wasThief } | { nobody: true }
      nightLog: [], // public, per night: { night, stolen: [room], foiled: [room] }
      gossip: [], // public anonymous messages this talk
      whispers: [], // the Gossip's notes written tonight, shown when the talk starts
      gossipDone: new Set(), // Gossips finished writing tonight
      planting: new Set(), // Thieves picking who to plant evidence on
      hunch: new Map(), // everyone else's second night step: who they suspect (private, also keeps the night even)
      privateNotes: new Map(roster.map((id) => [id, []])), // what each phone remembers, newest first
      lastSeen: new Map(), // id -> names you were with last night
      lastGuessBy: null,
      winner: null, // 'thieves' | 'guests'
      winReason: '',
      over: false,
    };

    const name = (id) => players.get(id)?.name ?? '?';
    const color = (id) => players.get(id)?.color ?? '#888';
    const inGame = () => roster.filter((id) => !st.out.has(id));
    const thievesLeft = () => inGame().filter((id) => roles.get(id) === 'thief');
    const note = (id, label, sub, c, art) => st.privateNotes.get(id)?.unshift({ label, sub, color: c, art, artColor: c });
    // What each player has reason to believe, for bots: id -> Map(target -> score). Higher = more suspicious.
    const susp = new Map(roster.map((id) => [id, new Map()]));
    const suspect = (id, target, n) => susp.get(id)?.set(target, (susp.get(id).get(target) ?? 0) + n);
    const detectiveCanAct = () => (st.night - 1) % DETECTIVE_EVERY === 0;

    function enter(phase) {
      scheduleBots(phase);
      st.phase = phase;
      st.left = TIMES[phase];
      st.ready.clear();
      if (phase === 'night') {
        st.night++;
        st.room.clear();
        st.move.clear();
        st.investigate.clear();
        st.guard.clear();
        st.whispers = [];
        st.gossipDone.clear();
        st.planting.clear();
        st.hunch.clear();
      }
      if (phase === 'talk') st.gossip = st.whispers.splice(0);
      if (phase === 'vote') st.votes.clear();
    }

    // Who has to act before the phase can end early.
    function needed() {
      if (st.phase === 'intro' || st.phase === 'talk') return inGame();
      if (st.phase === 'night') return inGame();
      if (st.phase === 'vote') return inGame().filter((id) => !st.noVote.has(id));
      if (st.phase === 'lastGuess') return [st.lastGuessBy];
      return [];
    }

    // Every role has the same two steps at night (a room, then one more choice), so nobody's phone
    // or speed gives away a power. Guests, and the Detective on a night off, note who they suspect.
    function nightStep(id) {
      const role = roles.get(id);
      if (role === 'thief') return 'move';
      if (role === 'detective' && detectiveCanAct()) return 'investigate';
      if (role === 'bodyguard') return 'guard';
      if (role === 'gossip') return 'whisper';
      return 'suspect';
    }

    function nightDone(id) {
      if (!st.room.has(id)) return false;
      return {
        move: () => st.move.has(id),
        investigate: () => st.investigate.has(id),
        guard: () => st.guard.has(id),
        whisper: () => st.gossipDone.has(id),
        suspect: () => st.hunch.has(id),
      }[nightStep(id)]();
    }

    function isDone(id) {
      if (st.phase === 'night') return nightDone(id);
      if (st.phase === 'vote') return st.votes.has(id);
      return st.ready.has(id);
    }

    // ---- Resolving phases ---------------------------------------------------
    function resolveNight() {
      // Fill in anyone who didn't choose in time.
      for (const id of inGame()) {
        if (!st.room.has(id)) st.room.set(id, pick(ROOMS).id);
        if (roles.get(id) === 'thief' && !st.move.has(id)) st.move.set(id, 'lie');
      }
      const guarded = new Set(st.guard.values());
      const log = { night: st.night, stolen: [], foiled: [] };

      // Who was where (each phone learns only its own room).
      for (const id of inGame()) {
        const others = inGame().filter((o) => o !== id && st.room.get(o) === st.room.get(id));
        st.lastSeen.set(id, others.map(name));
        const r = roomById.get(st.room.get(id));
        note(id, `Night ${st.night}: ${r.label}`, others.length ? `With ${others.map(name).join(', ')}` : 'You were alone.', r.color, `room:${r.id}`);
      }

      for (const id of thievesLeft()) {
        const move = st.move.get(id);
        const roomId = st.room.get(id);
        const r = roomById.get(roomId);
        if (move === 'steal') {
          if (guarded.has(roomId)) {
            log.foiled.push(roomId);
            note(id, 'Foiled!', `The ${r.label} was guarded. No gem.`, ROLES.thief.color, 'shield');
            continue;
          }
          st.gems++;
          log.stolen.push(roomId);
          // Witnesses: guests in the same room get a fuzzy clue (the thief + one decoy).
          const witnesses = inGame().filter((o) => o !== id && st.room.get(o) === roomId && roles.get(o) !== 'thief');
          for (const w of witnesses) {
            const decoys = inGame().filter((o) => o !== id && o !== w);
            const pair = shuffle([id, pick(decoys)].filter(Boolean));
            note(w, 'Evidence: a gem vanished in your room', `It was ${pair.map(name).join(' or ')}.`, '#8a6a1e', 'eye');
            for (const o of pair) suspect(w, o, 1);
          }
          // Nobody saw it: a random guest finds a dropped glove instead (true evidence).
          if (!witnesses.length) glove(id);
        } else if (move.startsWith('plant:')) {
          const target = move.slice(6);
          if (inGame().includes(target)) {
            glove(target); // looks exactly like real evidence
            // glove() flags it for the TV exactly like real evidence
          }
        }
      }

      // Detective
      for (const [det, target] of st.investigate) {
        if (target === 'nobody') continue; // passed tonight
        const thief = roles.get(target) === 'thief';
        suspect(det, target, thief ? 100 : -100);
        note(det, `Investigation: ${name(target)}`, thief ? 'is a THIEF.' : 'is not a Thief.', thief ? ROLES.thief.color : ROLES.detective.color, 'magnifier');
      }
      for (const [bg, roomId] of st.guard) note(bg, `You guarded the ${roomById.get(roomId).label}`, log.foiled.includes(roomId) ? 'You stopped a theft!' : 'Quiet night.', ROLES.bodyguard.color, 'shield');

      st.nightLog.push(log);
      if (st.gems >= gemsToWin) return win('thieves', `The Thieves stole ${st.gems} gems.`);
      enter('reveal');
    }

    function glove(ofId) {
      const finders = inGame().filter((o) => o !== ofId && roles.get(o) !== 'thief');
      const finder = pick(finders);
      if (!finder) return;
      note(finder, 'Evidence: you found a glove', `It belongs to ${name(ofId)}.`, '#8a6a1e', 'glove');
      suspect(finder, ofId, 2);
      st.gloveFound = true; // the TV says "evidence turned up", never whether it was planted
    }

    function resolveVote() {
      st.lastVotes = [...st.votes].map(([voter, target]) => ({ voter, target }));
      const tally = new Map();
      for (const t of st.votes.values()) if (t !== 'nobody') tally.set(t, (tally.get(t) ?? 0) + 1);
      const sorted = [...tally].sort((a, b) => b[1] - a[1]);
      const top = sorted[0];
      const tie = sorted[1] && sorted[1][1] === top?.[1];
      st.noVote.clear();
      if (!top || top[1] < 2 || tie) {
        st.verdict = { nobody: true, reason: !top ? 'Nobody was accused.' : tie ? 'The vote was tied.' : 'Not enough votes.' };
      } else {
        const [id] = top;
        st.out.add(id);
        const wasThief = roles.get(id) === 'thief';
        st.verdict = { id, role: roles.get(id), wasThief };
        if (!wasThief) for (const [voter, t] of st.votes) if (t === id) st.noVote.add(voter);
        if (!wasThief) for (const voter of st.noVote) note(voter, 'You accused an innocent', 'You lose your vote next round.', '#8a93a8', 'vote');
      }
      enter('verdict');
    }

    function afterVerdict() {
      const v = st.verdict;
      if (v && !v.nobody && v.wasThief && thievesLeft().length === 0) {
        // The last Thief gets one guess at the Detective. Roles stay secret until the end,
        // so a guest who was escorted out can still be named.
        st.lastGuessBy = v.id;
        return enter('lastGuess');
      }
      if (thievesLeft().length >= inGame().length - thievesLeft().length) return win('thieves', 'The Thieves outnumber the guests.');
      if (st.night >= MAX_NIGHTS) return win('thieves', 'Dawn broke and the Thieves slipped away.');
      enter('night');
    }

    function resolveLastGuess() {
      const g = st.guess;
      if (g && roles.get(g) === 'detective') win('thieves', `${name(st.lastGuessBy)} unmasked the Detective (${name(g)}) on the way out!`);
      else win('guests', g ? `Every Thief was caught. The last guess (${name(g)}) was wrong.` : 'Every Thief was caught.');
    }

    function win(team, reason) {
      st.winner = team;
      st.winReason = reason;
      st.phase = 'end';
      st.left = 9;
    }

    function advance() {
      switch (st.phase) {
        case 'intro': return enter('night');
        case 'night': st.gloveFound = false; return resolveNight();
        case 'reveal': return enter('talk');
        case 'talk': return enter('vote');
        case 'vote': return resolveVote();
        case 'verdict': return afterVerdict();
        case 'lastGuess': return resolveLastGuess();
        case 'end': st.over = true;
      }
    }

    // ---- Phone screens ----------------------------------------------------
    // Roles stay secret until the end, also from whoever sits next to you: no screen shows a role
    // or a private note in the open. They sit in `secret` (hold to peek), which looks the same on
    // every phone, and the open parts of each screen read the same whatever your role.
    function roleTag(id) {
      const r = ROLES[roles.get(id)];
      return { label: r.label, color: r.color };
    }

    function notesCards(id, max = 6) {
      return st.privateNotes.get(id).slice(0, max);
    }

    function secretFor(id) {
      const role = roles.get(id);
      const lines = [ROLES[role].blurb];
      if (role === 'thief') {
        const mates = roster.filter((o) => o !== id && roles.get(o) === 'thief').map(name);
        lines.push(mates.length ? `Your partner: ${mates.join(', ')}.` : 'You work alone.');
      }
      if (role === 'detective') lines.push(st.phase === 'night' && detectiveCanAct() ? 'Tonight you investigate: the guest you pick as your suspect is checked, and you learn if they are a Thief.' : st.phase === 'night' ? 'You rest tonight. Your pick is only a hunch.' : 'You investigate on nights 1, 3 and 5.');
      const notes = notesCards(id);
      return {
        label: 'Your role and private notes',
        title: `You are ${role === 'guest' ? 'a Guest' : `the ${ROLES[role].label}`}`,
        hero: { art: `role:${role}` },
        lines,
        cards: notes.length ? notes : [{ label: 'No notes yet', sub: 'What you see at night shows up here.' }],
      };
    }

    function others(id) {
      return inGame().filter((o) => o !== id).map((o) => ({ id: o, label: name(o), color: color(o), seat: players.get(o)?.colorIndex, seatColor: color(o) }));
    }

    function screenFor(id) {
      if (!roster.includes(id)) return { title: 'Game in progress', lines: ['You can join the next game. Watch the TV!'] };
      const role = roles.get(id);
      const secret = secretFor(id);
      const out = st.out.has(id);
      const waiting = () => {
        const left = needed().filter((o) => !isDone(o)).length;
        return left ? `Waiting for ${left} more…` : '';
      };

      if (st.phase === 'end') {
        const won = ROLES[role].team === st.winner;
        return { title: won ? 'You won!' : 'You lost', tag: roleTag(id), hero: { art: `role:${role}` }, lines: [st.winReason] };
      }

      if (st.phase === 'intro') {
        const lines = ['Press and hold the card to see your role. Let go and it hides again, so nobody can read it over your shoulder.', `Thieves need ${gemsToWin} gems. Dawn comes after night ${MAX_NIGHTS}.`];
        return {
          title: 'Your secret role', secret, lines,
          actions: [{ key: 'ready', label: st.ready.has(id) ? 'Ready ✓' : "Got it, I'm ready", disabled: st.ready.has(id) }],
          footer: waiting(),
        };
      }

      if (st.phase === 'lastGuess') {
        if (id === st.lastGuessBy) {
          return { title: 'Last guess!', secret, lines: ['Name the Detective. Get it right and the Thieves win.'], choose: { key: 'guess', cols: 2, options: roster.filter((o) => o !== id).map((o) => ({ id: o, label: st.out.has(o) ? `${name(o)} (out)` : name(o), color: color(o), seat: players.get(o)?.colorIndex, seatColor: color(o) })) }, footer: `${st.left}s` };
        }
        return { title: 'Last guess…', secret, lines: [`${name(st.lastGuessBy)} is guessing who the Detective is. Poker face!`] };
      }
      if (out) {
        return { title: 'Escorted out', secret, lines: ['You can watch, but no talking about your role!'], footer: '' };
      }

      if (st.phase === 'night') {
        // Step 1: room. Step 2: one more choice, for every role.
        if (!st.room.has(id)) {
          return {
            title: `Night ${st.night}`, secret,
            lines: ['Where do you spend the night?'],
            choose: { key: 'room', cols: 2, big: true, options: ROOMS.map((r) => ({ id: r.id, label: r.label, color: r.color, art: `room:${r.id}` })) },
            footer: `${st.left}s`,
          };
        }
        const here = roomById.get(st.room.get(id)).label;
        const back = { key: 'changeRoom', label: `Change room (${here})`, style: 'secondary' };
        const base = { title: `Night ${st.night}`, secret, actions: [back], footer: `${st.left}s` };
        const pickLine = `You're in the ${here}. Who do you suspect? Only you see this.`;
        const notSure = { id: 'nobody', art: 'nobody', label: 'Not sure yet' };
        if (!nightDone(id)) {
          const step = nightStep(id);
          if (step === 'move' && st.planting.has(id)) {
            return {
              ...base, lines: [`You're in the ${here}. Whose glove do you leave behind?`],
              choose: { key: 'plant', cols: 2, options: others(id).filter((o) => roles.get(o.id) !== 'thief') },
              actions: [{ key: 'plantBack', label: 'Back', style: 'secondary' }],
            };
          }
          if (step === 'move') {
            return {
              ...base, lines: [`You're in the ${here}. What's the plan?`],
              choose: {
                key: 'move', cols: 2,
                options: [
                  { id: 'steal', art: 'steal', label: 'Steal a gem', sub: 'Fails if the room is guarded' },
                  { id: 'lie', art: 'lie', label: 'Lie low', sub: 'Nothing suspicious' },
                  { id: 'plant', art: 'plant', label: 'Plant evidence', sub: 'Pick whose glove' },
                ],
              },
            };
          }
          // The Detective's pick reads exactly like everyone else's "who do you suspect?" (the same
          // words and tiles), so the phone doesn't show who is investigating.
          if (step === 'investigate') return { ...base, lines: [pickLine], choose: { key: 'investigate', cols: 2, options: [...others(id), notSure] } };
          if (step === 'guard') return { ...base, lines: [`You're in the ${here}. Which room do you guard?`], choose: { key: 'guard', cols: 2, big: true, options: ROOMS.map((r) => ({ id: r.id, label: r.label, color: r.color, art: `room:${r.id}` })) } };
          if (step === 'whisper') {
            const left = GOSSIP_MAX_PER_TALK - st.whispers.length;
            return {
              ...base, lines: [`You're in the ${here}. Write an anonymous whisper. It shows on the TV in the morning.`, ...(st.whispers.length ? [`Written: "${st.whispers.join('", "')}"`] : [])],
              ...(left > 0 ? { input: { key: 'gossip', placeholder: 'A whisper for the morning', maxLength: 80, submitLabel: 'Save' } } : {}),
              actions: [{ key: 'gossipDone', label: st.whispers.length ? 'Done' : 'No whisper tonight', style: 'secondary' }, back],
            };
          }
          return { ...base, lines: [pickLine], choose: { key: 'suspect', cols: 2, options: [...others(id), notSure] } };
        }
        return { ...base, lines: [`You're in the ${here}. Sleep tight.`], footer: waiting() };
      }

      if (st.phase === 'reveal') {
        return { title: 'Morning', secret, lines: ['Look at the TV. Hold the card to read what you saw last night.'], footer: '' };
      }

      if (st.phase === 'talk') {
        const s = { title: 'Discuss!', secret, lines: ['Share what you saw (or lie about it). Hold the card to check your notes.'] };
        s.actions = [{ key: 'ready', label: st.ready.has(id) ? 'Waiting to vote ✓' : 'Ready to vote', disabled: st.ready.has(id) }];
        s.footer = waiting();
        return s;
      }

      if (st.phase === 'vote') {
        if (st.noVote.has(id)) return { title: 'Vote', secret, lines: ['You lost your vote this round.'], footer: waiting() };
        return {
          title: 'Vote', secret, lines: ['Who should be escorted out? Votes are revealed together.'],
          choose: { key: 'vote', cols: 2, selected: st.votes.get(id), options: [...others(id), { id: 'nobody', art: 'nobody', label: 'Nobody' }] },
          footer: waiting(),
        };
      }

      if (st.phase === 'verdict') {
        const v = st.verdict;
        // Roles stay secret until the end: nobody learns what the guest who left was (their own phone knows).
        if (v.nobody) return { title: 'Nobody leaves', secret, lines: [v.reason] };
        return { title: `${name(v.id)} is out`, secret, lines: [id === v.id ? 'You were escorted out. Keep your role to yourself until the end!' : `${name(v.id)} was escorted out. Their role stays secret until the end.`] };
      }

      return { title: '…', secret };
    }

    // ---- Bots -------------------------------------------------------------
    const BOT_DELAY = { intro: [2, 5], night: [3, 8], talk: [6, 15], vote: [3, 8], lastGuess: [3, 6] };
    const bots = roster.filter((id) => players.get(id)?.bot);
    const botAt = new Map();
    let clock = 0;
    function scheduleBots(phase) {
      const [lo, hi] = BOT_DELAY[phase] ?? [1, 2];
      for (const id of bots) botAt.set(id, clock + lo + Math.random() * (hi - lo));
    }
    scheduleBots('intro');

    function botThink() {
      for (const id of bots) {
        if (clock < botAt.get(id) || isDone(id) || !needed().includes(id)) continue;
        botAt.set(id, clock + 0.8 + Math.random()); // next step of the same phase, if any
        botMove(id);
      }
    }

    function botMove(id) {
      const role = roles.get(id);
      const act = (key, value) => api.onAction(id, { key, value });
      const others = inGame().filter((o) => o !== id);
      const notThieves = others.filter((o) => roles.get(o) !== 'thief');
      switch (st.phase) {
        case 'intro':
          return act('ready');
        case 'night': {
          if (!st.room.has(id)) return act('room', pick(ROOMS).id);
          if (nightDone(id)) return;
          const step = nightStep(id);
          if (step === 'move') {
            const r = Math.random();
            return act('move', r < 0.55 ? 'steal' : r < 0.8 || !notThieves.length ? 'lie' : `plant:${pick(notThieves)}`);
          }
          if (step === 'investigate') {
            const unknown = others.filter((o) => !susp.get(id).has(o) || Math.abs(susp.get(id).get(o)) < 100);
            return act('investigate', pick(unknown.length ? unknown : others));
          }
          if (step === 'guard') return act('guard', pick(ROOMS).id);
          if (step === 'whisper') {
            const target = mostSuspicious(id, others) ?? pick(others);
            if (target && Math.random() < 0.5) act('gossip', pick([`Keep an eye on ${name(target)}.`, `${name(target)} was acting weird last night.`, `I don't trust ${name(target)}.`]));
            return act('gossipDone');
          }
          return act('suspect', mostSuspicious(id, others) ?? 'nobody');
        }
        case 'talk':
          return act('ready');
        case 'vote': {
          if (role === 'thief') return act('vote', Math.random() < 0.25 || !notThieves.length ? 'nobody' : mostSuspicious(id, notThieves) ?? pick(notThieves));
          const top = mostSuspicious(id, others);
          return act('vote', top ?? (Math.random() < 0.4 ? 'nobody' : pick(others)));
        }
        case 'lastGuess':
          return act('guess', pick(roster.filter((o) => o !== id)));
      }
    }

    /** The highest-scoring suspect with a positive score, ties broken at random. */
    function mostSuspicious(id, among) {
      const scored = shuffle(among).map((o) => [o, susp.get(id).get(o) ?? 0]).filter(([, v]) => v > 0);
      scored.sort((a, b) => b[1] - a[1]);
      return scored[0]?.[0];
    }

    let acc = 0;
    const api = {
      update(dt) {
        clock += dt;
        if (!st.over && st.phase !== 'end') botThink();
        acc += dt;
        while (acc >= 1) {
          acc -= 1;
          st.left = Math.max(0, st.left - 1);
        }
        if (st.over) return;
        // Players whose phones dropped off don't hold the phase open; the timer still covers them.
        const need = needed().filter((id) => players.get(id)?.connected);
        const allDone = need.length > 0 && need.every(isDone);
        if (st.left <= 0 || allDone) advance();
      },

      onAction(id, { key, value }) {
        if (!roster.includes(id) || st.phase === 'end') return;
        const role = roles.get(id);
        const out = st.out.has(id);
        const isOther = (t) => t !== id && inGame().includes(t);

        if (key === 'ready' && ['intro', 'talk'].includes(st.phase) && (st.phase === 'intro' || !out)) st.ready.add(id);
        // The caught Thief is already out, but still makes the last guess.
        if (st.phase === 'lastGuess' && key === 'guess' && id === st.lastGuessBy && roster.includes(value) && value !== id) {
          st.guess = value;
          resolveLastGuess();
        }
        if (out) return;

        if (st.phase === 'night') {
          if (key === 'room' && roomById.has(value)) st.room.set(id, value);
          if (key === 'changeRoom') st.room.delete(id);
          if (key === 'move' && role === 'thief' && value === 'plant') st.planting.add(id);
          if (key === 'plantBack') st.planting.delete(id);
          if (key === 'plant' && role === 'thief') value = `plant:${value}`;
          if ((key === 'move' || key === 'plant') && role === 'thief') {
            const ok = value === 'steal' || value === 'lie' || (value?.startsWith('plant:') && isOther(value.slice(6)) && roles.get(value.slice(6)) !== 'thief');
            if (ok) {
              st.move.set(id, value);
              st.planting.delete(id);
            }
          }
          if (key === 'suspect' && nightStep(id) === 'suspect' && (value === 'nobody' || isOther(value))) st.hunch.set(id, value);
          if (key === 'gossip' && role === 'gossip' && typeof value === 'string' && value.trim() && st.whispers.length < GOSSIP_MAX_PER_TALK && !st.gossipDone.has(id)) {
            st.whispers.push(value.trim().slice(0, 80));
          }
          if (key === 'gossipDone' && role === 'gossip') st.gossipDone.add(id);
          if (key === 'investigate' && role === 'detective' && detectiveCanAct() && (isOther(value) || value === 'nobody')) st.investigate.set(id, value);
          if (key === 'guard' && role === 'bodyguard' && roomById.has(value)) st.guard.set(id, value);
          if (key === 'changeRoom') {
            st.move.delete(id);
            st.investigate.delete(id);
            st.guard.delete(id);
            st.planting.delete(id);
            st.hunch.delete(id);
            st.gossipDone.delete(id); // whispers already written stay
          }
        }
        if (st.phase === 'vote' && key === 'vote' && !st.noVote.has(id) && (value === 'nobody' || isOther(value))) st.votes.set(id, value);
      },

      snapshot() {
        const done = new Set(needed().filter(isDone));
        // At night the TV only counts how many are done, never who: a slow phone could mean a power.
        const doneCount = done.size;
        if (st.phase === 'night') done.clear();
        const nightLog = st.nightLog.at(-1);
        return {
          phase: st.phase,
          left: st.left,
          night: st.night,
          maxNights: MAX_NIGHTS,
          gems: st.gems,
          gemsToWin,
          thieves: roster.filter((id) => roles.get(id) === 'thief').length,
          rooms: ROOMS,
          players: roster.map((id) => ({
            id, name: name(id), color: color(id), connected: players.get(id)?.connected ?? false,
            out: st.out.has(id),
            role: st.phase === 'end' ? roles.get(id) : null, // secret until the end, even for guests who left
            done: done.has(id),
            noVote: st.noVote.has(id),
          })),
          last: st.phase === 'reveal' && nightLog ? { ...nightLog, evidence: !!st.gloveFound } : null,
          doneCount,
          gossip: st.gossip,
          votes: ['verdict'].includes(st.phase) ? st.lastVotes : null,
          verdict: ['verdict', 'lastGuess'].includes(st.phase) ? (st.verdict.nobody ? st.verdict : { id: st.verdict.id }) : null,
          lastGuessBy: st.phase === 'lastGuess' ? st.lastGuessBy : null,
          winner: st.winner,
          winReason: st.winReason,
          roleInfo: Object.fromEntries(Object.entries(ROLES).map(([k, r]) => [k, { label: r.label, color: r.color }])),
        };
      },

      playerView(id) {
        const screen = screenFor(id);
        // Every phone looks the same at night (night blue, same layout), so a lit-up screen never
        // says who has a power. Votes and the first look at your role flood in your seat colour.
        const mode = st.phase === 'end' ? undefined : (st.phase === 'vote' && !st.noVote.has(id) && !st.out.has(id)) || (st.phase === 'intro' && !st.ready.has(id)) || (st.phase === 'lastGuess' && id === st.lastGuessBy) ? 'turn' : 'wait';
        return { status: '', screen: { ...screen, mode, art: 'gala' } };
      },

      // Night picks, votes and the caught Thief's last guess get filled in for anyone who hasn't
      // chosen, so wait for a dropped phone there. Ready buttons don't hold anyone up.
      waitingOn: () => (st.over || !['night', 'vote', 'lastGuess'].includes(st.phase) ? [] : needed().filter((id) => !isDone(id))),
      isOver: () => st.over,

      results() {
        const label = st.winner === 'thieves' ? 'The Thieves win!' : st.winner === 'guests' ? 'The guests win!' : 'Game ended';
        return {
          title: label,
          standings: roster
            .map((id) => ({ id, name: name(id), color: color(id), won: ROLES[roles.get(id)].team === st.winner, role: ROLES[roles.get(id)].label }))
            .sort((a, b) => b.won - a.won)
            .map(({ id, name, color, won, role }) => ({ id, name: `${name} · ${role}`, color, score: won ? 'Won' : '' })),
        };
      },
    };
    return api;
  },
};

function assignRoles(ids) {
  const n = ids.length;
  const deck = ['thief', 'detective'];
  if (n >= 6) deck.push('thief');
  if (n >= 5) deck.push('bodyguard');
  if (n >= 6) deck.push('gossip');
  while (deck.length < n) deck.push('guest');
  const shuffled = shuffle(deck);
  return new Map(ids.map((id, i) => [id, shuffled[i]]));
}

function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pick(a) {
  return a.length ? a[Math.floor(Math.random() * a.length)] : undefined;
}
