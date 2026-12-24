// Where everybody is at any moment of a call in "Ca đêm nhà B7". No drawing and no state: times in, places out,
// so tests can walk through a scene a millisecond at a time and check that nobody ever jumps (tests/tea-lift-motion.test.js).
//
// Distances are metres from the player's eyes; the doors are at 3. The rules (features/tea/lift.js) decide when
// somebody reaches the doors; this decides what they do on the way there, and what is left to happen afterwards.
(function (root) {
  const FAR = 9.6, NEAR = 3.1, GLASS = 3.22;
  const DOORS_MS = 420;
  // Metres covered in one loop of each sheet. Frames are picked by distance, so feet stay where they were put down.
  const STRIDE = { walk: 1.4, run: 2.5, crawler: 1.5, runner: 2.4 };
  // Sheets: frame size at 240 pixels to the metre, frames in a row, frames in a loop.
  const SHEETS = {
    walk: { w: 160, h: 504, cols: 8, count: 16 }, run: { w: 192, h: 504, cols: 6, count: 12 }, panic: { w: 240, h: 504, cols: 5, count: 20 },
    crawler: { w: 480, h: 312, cols: 4, count: 12 }, runner: { w: 360, h: 504, cols: 4, count: 12 },
  };
  const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
  const loop = (phase, count) => ((Math.floor(phase * count) % count) + count) % count;
  const panic = {
    pound: ms => loop(ms / 520, 8),
    recoil: t => 8 + Math.min(4, Math.floor(clamp(t) * 5)),
    struggle: ms => 13 + loop(ms / 460, 6),
    limp: 19,
  };

  // ---------------------------------------------------------------- neighbours on their way
  const STARTLE = 200, RUN = 2.1; // how long they freeze, and how much faster than walking they then go
  // Something is behind them and there is still room to run: they walk, start, and sprint, and get in when the rules say.
  function chased(person, ambush) {
    if (!ambush || ambush.ahead) return null;
    const before = ambush.burstAt - person.appearsAt, after = person.arriveAt - ambush.burstAt - STARTLE;
    if (before <= 0 || after < 250) return null;
    return { before, pace: (FAR - NEAR) / (before + RUN * after) };
  }
  function neighbour(person, time, ambush) {
    const since = Math.max(0, time - person.appearsAt), whole = Math.max(1, person.arriveAt - person.appearsAt), plain = (FAR - NEAR) / whole;
    if (ambush && ambush.ahead && time >= ambush.burstAt) {
      // It is between them and the lift. They stop, and back away from it.
      const age = time - ambush.burstAt, at = FAR - plain * Math.max(0, ambush.burstAt - person.appearsAt);
      return { pose: 'recoil', depth: at + .8 * smooth(age / 650), frame: panic.recoil(age / 260) };
    }
    const chase = chased(person, ambush);
    if (!chase || since < chase.before) {
      const walked = Math.min(whole, since) * (chase ? chase.pace : plain);
      return { pose: 'walk', depth: FAR - walked, frame: loop(walked / STRIDE.walk, 16), beat: Math.floor(walked / STRIDE.walk * 2) };
    }
    const walked = chase.before * chase.pace, scared = since - chase.before;
    if (scared < STARTLE) return { pose: 'startle', depth: FAR - walked, frame: panic.recoil(.62 * Math.sin(Math.PI * scared / STARTLE)) };
    const ran = Math.min(person.arriveAt - ambush.burstAt - STARTLE, scared - STARTLE) * chase.pace * RUN;
    return { pose: 'run', depth: FAR - walked - ran, frame: loop(ran / STRIDE.run, 12), beat: 1000 + Math.floor(ran / STRIDE.run * 2) };
  }
  // Metres a millisecond, at the doors.
  const paceOf = (person, ambush) => { const chase = chased(person, ambush); return chase ? chase.pace * RUN : (FAR - NEAR) / Math.max(1, person.arriveAt - person.appearsAt); };

  // Over the sill: they keep walking, past you and out of the picture, and clear the doorway at once.
  const STEP_IN = 760;
  function stepIn(person, lane, side, time, ambush) {
    const age = time - person.arriveAt, pace = Math.max(.0021, paceOf(person, ambush)), running = Boolean(chased(person, ambush));
    if (age >= STEP_IN) return null;
    const walked = pace * age, stride = running ? STRIDE.run : STRIDE.walk;
    return { pose: running ? 'run' : 'walk', depth: Math.max(1.25, NEAR - walked), x: lerp(lane, side * 2.1, smooth(age / 640)), frame: loop((FAR - NEAR + walked) / stride, running ? 12 : 16) };
  }

  // Doors shut in their face and nothing in the way: back up the corridor, as fast as they can.
  const FLEE = 2100;
  function flee(depth, age) {
    if (age >= FLEE) return null;
    const ran = 4.2 * Math.pow(Math.max(0, age - 160) / 1000, 1.35);
    // Seen from behind: the sheet of someone walking backwards, played the other way.
    return { depth: depth + ran, frame: 15 - loop(ran / 1.9, 16) };
  }

  // ---------------------------------------------------------------- what breaks loose
  // In front of the neighbour, or a good way behind them.
  function ambushStart(ambush, person) {
    if (!ambush.ahead) return { ceiling: 9.2, wall: 8.8, door: 7.6, floor: 6.8, blackout: 7.2 }[ambush.kind];
    return ambush.kind === 'door' ? 5 : clamp(neighbour(person, ambush.burstAt, null).depth - 1, 4.4, 6.4);
  }
  const doorSide = ambush => ambush.ahead ? -1 : 1;
  const OUT = .24; // the part of its time it spends getting out of wherever it was
  function rush(ambush, since) {
    const total = ambush.arriveAt - ambush.burstAt, out = clamp(since / (total * OUT)), run = clamp((since - total * OUT) / (total * (1 - OUT)));
    return { out, run, depth: lerp(ambush.start, NEAR, Math.pow(run, 1.3)) };
  }
  // Its body `since` ms after it broke loose. The sway is slow enough to be a movement and not a flicker.
  function hunter(ambush, since) {
    const { out, run, depth } = rush(ambush, since), by = ambush.by, went = ambush.start - depth + out * .5;
    const body = { by, frame: loop(went / STRIDE[by], 12), depth, x: 0, foot: 0, out };
    const sway = Math.sin(since / 130) * .12 * (1 - run);
    if (ambush.kind === 'ceiling') return { ...body, x: sway * 1.8, foot: 2.68 - .42 * Math.pow(run, 3), flip: true, alpha: smooth(out) };
    if (ambush.kind === 'wall') { const reach = smooth((run - .45) / .5); return { ...body, x: 1.24 * (1 - reach), foot: 1.35 * (1 - reach), turn: -Math.PI / 2 * (1 - reach), alpha: smooth(out) }; }
    if (ambush.kind === 'door') { const side = doorSide(ambush); return { ...body, x: side * (1.75 - .95 * smooth(out) - .8 * smooth(run * 1.7)) + sway * .4, jamb: out < 1 ? side : 0 }; }
    if (ambush.kind === 'floor') return { ...body, x: sway, foot: -1.3 * (1 - smooth(out)), sunk: out < 1 };
    return { ...body, x: sway, alpha: out < 1 ? 0 : 1 };
  }
  // The same thing once the doors are shut: as far as the glass and no further.
  function hunterShut(ambush, since) { const body = hunter(ambush, since); return { ...body, depth: Math.max(GLASS, body.depth) }; }

  // ---------------------------------------------------------------- shut out
  // How long something `depth` away needs to reach the glass at a dead run.
  const strikeIn = depth => clamp((depth - GLASS) / 7.5 * 1000, 170, 700);
  // A ghost thrown at the doors. strike: it hits; bangs: twice more; leave: the lift pulls away.
  function slamPlan(depth) { const strike = strikeIn(depth); return { strike, bangs: [strike + 560, strike + 960], leave: strike + 1400 }; }
  function slamBody(plan, from, since) {
    const t = clamp(since / plan.strike), gone = Math.pow(t, 1.7), depth = lerp(from.depth, GLASS, gone), went = from.depth - depth;
    return { depth, x: from.x * (1 - gone), went };
  }
  // Its face comes up to the pane from where its head was. 0..1.
  const FACE_MS = 170;
  const faceUp = (plan, since) => { const t = clamp((since - plan.strike - 30) / FACE_MS); return 1 - Math.pow(1 - t, 3); };

  // A neighbour shut out. Two stories, by where the thing is:
  //  ahead  - it hits the glass, sees it is too late, and turns back for them while they cower.
  //  behind - they run to the glass and beat on it, and it comes up behind them.
  function takenPlan({ ahead, depth, chase }) {
    const plan = { ahead, depth, chase };
    if (ahead) {
      plan.strike = strikeIn(chase); plan.back = plan.strike + 420;
      plan.grab = plan.back + clamp((depth - GLASS) / 9 * 1000, 320, 620);
    } else {
      plan.reach = clamp((depth - NEAR) / 5 * 1000, 120, 1150);
      plan.grab = plan.reach + 760;
    }
    plan.gone = plan.grab + 860; plan.look = plan.gone + 180; plan.end = plan.look + 950;
    return plan;
  }
  function takenPerson(plan, x, since) {
    if (since >= plan.grab) return null;
    if (plan.ahead) return { pose: 'recoil', x, depth: plan.depth + .35 * smooth(since / plan.grab), frame: panic.recoil(1) };
    const t = clamp(since / plan.reach), ran = (plan.depth - NEAR) * t;
    if (t < 1) return { pose: 'run', x: lerp(x, x * .35, smooth(t)), depth: plan.depth - ran, frame: loop(ran / STRIDE.run, 12) };
    return { pose: 'pound', x: x * .35, depth: NEAR, frame: panic.pound(since - plan.reach) };
  }
  const takenAt = (plan, x) => plan.ahead ? { x, depth: plan.depth + .35 } : { x: x * .35, depth: NEAR };
  function takenHunter(plan, kind, by, x, since, from) {
    const hang = kind === 'ceiling', stride = STRIDE[by] || STRIDE.walk, count = STRIDE[by] ? 12 : 16, prey = takenAt(plan, x), beside = prey.x + .16;
    const near = prey.depth + (plan.ahead ? -.18 : .18), body = { by, flip: hang, foot: hang ? 2.5 : 0, alpha: 1 };
    let depth, at = beside, went;
    if (plan.ahead && since < plan.strike) { const gone = Math.pow(since / plan.strike, 1.4); depth = lerp(plan.chase, GLASS, gone); at = lerp(from?.x || 0, 0, gone); went = plan.chase - depth; if (from) Object.assign(body, { foot: lerp(from.foot || 0, hang ? 2.3 : 0, gone), turn: (from.turn || 0) * (1 - gone) }); }
    else if (plan.ahead && since < plan.back) { depth = GLASS; at = 0; went = plan.chase - GLASS; body.foot = hang ? 2.3 : 0; }
    else if (plan.ahead) { const t = smooth((since - plan.back) / (plan.grab - plan.back)); depth = lerp(GLASS, near, t); at = lerp(0, beside, t); went = plan.chase - GLASS - (depth - GLASS); body.foot = hang ? lerp(2.3, 2.5, t) : 0; }
    else { const t = Math.pow(clamp(since / plan.grab), 1.25); depth = lerp(plan.chase, near, t); at = lerp(from ? from.x || 0 : beside, beside, smooth(t * 1.3)); went = plan.chase - depth; if (from) Object.assign(body, { foot: lerp(from.foot || 0, body.foot, smooth(t * 1.5)), turn: (from.turn || 0) * (1 - smooth(t * 1.5)) }); else body.alpha = smooth(since / 260); }
    return { ...body, x: at, depth, frame: loop(went / stride, count) };
  }
  // Both of them, from the moment it has hold. t runs 0..1; `clip` says what hides them on the way out.
  function haul(kind, plan, x, side, room, t, ms) {
    const at = takenAt(plan, x), pull = Math.pow(smooth((t - .16) / .84), 1.4), jerk = Math.sin(ms / 26) * .025 * (1 - pull) * smooth(t * 8);
    // It closes the last hand's breadth as it takes hold.
    const beside = to => lerp(plan.ahead ? -.18 : .18, to, smooth(t / .16));
    const person = { x: at.x + jerk, foot: 0, depth: at.depth, turn: 0, frame: t > .82 ? panic.limp : panic.struggle(ms), alpha: 1 };
    const hunter = { x: at.x + .16, foot: 0, depth: at.depth + beside(.06), turn: 0, flip: false, alpha: 1 };
    let clip = null;
    if (kind === 'ceiling') { person.foot = pull * 2.9; hunter.foot = 2.5 + pull * 2.7; hunter.flip = true; clip = 'ceiling'; }
    else if (kind === 'floor') { person.foot = -2.3 * pull; hunter.foot = -1.35 * pull; hunter.depth = at.depth + beside(-.06); clip = 'floor'; }
    else if (kind === 'door') {
      const along = smooth(pull * 1.7), aside = smooth((pull - .45) / .55);
      person.depth = lerp(at.depth, room, along); hunter.depth = person.depth + beside(.06);
      person.x = lerp(person.x, side * 1.9, aside); hunter.x = lerp(hunter.x, side * 2.1, aside); person.turn = -.4 * side * pull; clip = 'door';
    } else if (kind === 'blackout') { const seen = t < .3 ? 1 : 0; person.alpha = hunter.alpha = seen; }
    else { person.depth = at.depth + 8.5 * pull; hunter.depth = person.depth + beside(-.05); person.turn = .3 * pull; person.alpha = hunter.alpha = 1 - smooth((person.depth - 8.6) / 2.2); }
    return { person, hunter, clip };
  }

  // ---------------------------------------------------------------- the ride
  // Floors passed by `time`: a slow start, a slow stop, and there exactly when the doors may open.
  const RIDE_MS = 2500;
  function ride(from, until, floors, time) {
    const start = Math.max(from, until - RIDE_MS), end = until - 40;
    return { passed: floors * smooth((time - start) / Math.max(1, end - start)), moving: time > start && time < end };
  }
  const doors = (since, from = 0) => from + (1 - from) * smooth(since / 620); // opening
  const doorsShutting = (since, from = 1) => from * (1 - smooth(since / DOORS_MS));
  // A knock dies away; it does not buzz.
  const quake = (age, size) => age < 0 || age > 700 ? [0, 0] : [Math.sin(age / 15) * size * Math.exp(-age / 130), Math.cos(age / 19) * size * .7 * Math.exp(-age / 130)];
  // Out of the dark at the end of the corridor, and back into it.
  const fog = depth => smooth((FAR + .1 - depth) / 1.7 + .06);

  root.TeaLiftMotion = { FAR, NEAR, GLASS, DOORS_MS, STEP_IN, FLEE, OUT, SHEETS, STRIDE, clamp, lerp, smooth, loop, panic, neighbour, stepIn, flee, ambushStart, doorSide, rush, hunter, hunterShut, slamPlan, slamBody, faceUp, takenPlan, takenPerson, takenAt, takenHunter, haul, ride, doors, doorsShutting, quake, fog };
})(typeof window === 'undefined' ? module.exports : window);
