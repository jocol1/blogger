// The rules of "Lạc với hạt dưa", shared word for word by the page and the server. Whole milliseconds since the run began,
// and only integer arithmetic, so that a phone and the server always agree. A run is plain data: it can be sent as it is.
// The clock sets the pace for everybody: the owner changes her mind every TURN, and the time per nut keeps shrinking.
(function (root) {
  'use strict';
  const PEANUT = 'p', MELON = 'm', CASHEW = 'c', STONE = 's', SLOTS = 6;
  const TALK = 1500, WORK = 10_000, TURN = TALK + WORK, END = 21 * TURN;   // four minutes: closing time
  const SCOLDS = 3, SULK = 700, SHAKE = 280, SHAKE_EVERY = 4, BOUNCE = 50, STREAK = 10;
  // Time for one nut: [at this moment of the run, this many milliseconds], straight lines in between.
  const PACE = [[0, 1600], [25_000, 1150], [50_000, 850], [80_000, 660], [110_000, 550], [END, 400]];
  // What she can ask for, easiest first. The first two turns are always the same.
  const ORDERS = ['pm', 'mp', 'ppm', 'mmp', 'ppmm', 'pmm', 'mpp', 'ppmpm', 'mmpmp'];

  // mulberry32, one step: [new state, a whole number below 2^32]
  function roll(state) { state = (state + 0x6D2B79F5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return [state, (t ^ (t >>> 14)) >>> 0]; }
  function draw(run, below) { const [state, value] = roll(run.dice); run.dice = state; return value % below; }
  function limit(t) {
    for (let n = 1; n < PACE.length; n++) if (t < PACE[n][0]) { const [from, a] = PACE[n - 1], [to, b] = PACE[n]; return a - Math.floor((a - b) * (t - from) / (to - from)); }
    return PACE[PACE.length - 1][1];
  }
  // What she wants during turn n of this run, how many false nuts lie about, and whether she knocks the tray.
  function turn(seed, n) {
    if (n < 2) return { order: ORDERS[n], fakes: 0, shake: false };
    let last = 1, pick = 1;
    for (let k = 2; k <= n; k++) { const value = roll(seed ^ Math.imul(k, 0x9E3779B1))[1]; pick = k === 2 ? 2 + value % 2 : value % ORDERS.length; if (pick === last) pick = (pick + 1) % ORDERS.length; last = pick; }
    return { order: ORDERS[pick], fakes: n < 3 ? 0 : n < 6 ? 1 : 2, shake: n >= 5 };
  }
  const need = run => { const { order } = turn(run.seed, run.turn); return order[run.step % order.length]; };

  function newTurn(run, n, t, events) {
    run.turn = n; run.step = 0; run.dice = roll(run.seed ^ Math.imul(n + 1, 0x85EBCA6B))[0];
    const { order, fakes } = turn(run.seed, n), tray = [];
    for (let k = 0; k < fakes; k++) tray.push(draw(run, 2) ? CASHEW : STONE);
    tray.push(PEANUT, MELON); while (tray.length < SLOTS) tray.push(draw(run, 2) ? PEANUT : MELON);
    run.tray = mixed(run, tray).join(''); run.openAt = t + TALK; run.until = run.openAt + limit(run.openAt);
    events.push({ type: 'turn', t, turn: n, order });
  }
  function mixed(run, list) { for (let i = list.length - 1; i > 0; i--) { const j = draw(run, i + 1); [list[i], list[j]] = [list[j], list[i]]; } return list; }

  function start(seed) {
    const run = { seed: seed | 0, now: 0, turn: 0, step: 0, dice: 0, tray: '', openAt: 0, until: 0, tapAt: -BOUNCE, placed: 0, scolds: 0, streak: 0, out: '', outAt: 0 };
    newTurn(run, 0, 0, []); return run;
  }
  function scold(run, t, event, events) {
    run.scolds++; run.streak = 0; events.push({ type: 'scold', t, need: need(run), count: run.scolds, ...event });
    if (run.scolds >= SCOLDS) { run.out = 'out'; run.outAt = t; events.push({ type: 'out', t }); return; }
    run.openAt = t + SULK; run.until = run.openAt + limit(run.openAt);
  }
  // Lets the clock run up to t: turns change, and nuts nobody took are scolded for.
  function advance(run, t, events = []) {
    while (!run.out) {
      const over = (run.turn + 1) * TURN, next = Math.min(over, run.until); if (next > t) break;
      run.now = next;
      if (next === over) { if (over >= END) { run.out = 'full'; run.outAt = END; events.push({ type: 'full', t: END }); } else newTurn(run, run.turn + 1, over, events); }
      else scold(run, next, { why: 'late' }, events);
    }
    if (!run.out && t > run.now) run.now = t;
    return events;
  }
  // Someone touches a slot at t. Touches while she is talking, or bouncing off the last one, do nothing.
  function tap(run, slot, t) {
    const events = advance(run, t); if (run.out || t < run.openAt || t - run.tapAt < BOUNCE) return events;
    run.tapAt = t; const kind = run.tray[slot], wanted = need(run);
    if (kind !== wanted) { scold(run, t, { why: kind === CASHEW || kind === STONE ? 'fake' : 'wrong', slot, kind }, events); return events; }
    run.placed++; run.streak++; run.step++;
    // The nut that rolls in is any of the two, except that the next one she wants is always there.
    const rest = run.tray.slice(0, slot) + run.tray.slice(slot + 1), coming = need(run), other = coming === PEANUT ? MELON : PEANUT;
    let fresh = draw(run, 2) ? PEANUT : MELON; if (!rest.includes(coming)) fresh = coming; else if (!rest.includes(other)) fresh = other;
    run.tray = run.tray.slice(0, slot) + fresh + run.tray.slice(slot + 1);
    events.push({ type: 'placed', t, slot, kind, fresh, streak: run.streak });
    run.openAt = t;
    if (turn(run.seed, run.turn).shake && run.step % SHAKE_EVERY === 0) {
      const order = mixed(run, [0, 1, 2, 3, 4, 5]); run.tray = order.map(from => run.tray[from]).join(''); run.openAt = t + SHAKE; events.push({ type: 'shake', t, order });
    }
    run.until = run.openAt + limit(run.openAt);
    return events;
  }
  // The touches of a whole run, [[t, slot], …], played from the beginning until she throws them out.
  function replay(seed, taps) {
    if (!Array.isArray(taps) || taps.length > 2000) return null;
    const run = start(seed); let last = 0;
    for (const item of taps) {
      if (!Array.isArray(item) || !Number.isInteger(item[0]) || !Number.isInteger(item[1]) || item[0] < last || item[0] > END || item[1] < 0 || item[1] >= SLOTS) return null;
      last = item[0]; tap(run, item[1], last);
    }
    advance(run, END); return run;
  }

  root.TeaNutsRules = { PEANUT, MELON, CASHEW, STONE, SLOTS, TALK, TURN, END, SCOLDS, SULK, SHAKE, STREAK, limit, turn, need, start, advance, tap, replay };
})(typeof module === 'object' && module.exports ? module.exports : window);
