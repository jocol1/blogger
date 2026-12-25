// Positions are thousandths of the width. Both ends use the same integer clock and the
// same stream. Never integrate speed per frame: a skipped frame must not change a catch.
(function (root) {
  'use strict';
  const END = 75000, SECOND = 35000, DROP = 150, REST = 360, CLASH = 400, TUG = 2000, GRACE = 350;
  const FOOD = 'nceb'; // nem, chả, egg, bún. x = chilli, s = slipper.
  function random(seed) {
    let state = seed >>> 0;
    return n => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return Math.floor(state / 4294967296 * n); };
  }
  const distance = t => Math.floor(t * (110 * END + 105 * t) / (1000 * END));
  const xOf = (item, t) => item.lane ? 1000 - (distance(t) - item.offset) : distance(t) - item.offset;
  const laneY = (lane, t) => lane ? .71 : .55 - .14 * Math.max(0, Math.min(1, (t - SECOND + 1800) / 1800));

  function stream(seed) {
    const roll = random(seed), all = [];
    for (const lane of [0, 1]) {
      let bag = lane ? [] : [...'necxnb'], offset = lane ? distance(SECOND) : -770;
      while (offset < distance(END)) {
        if (!bag.length) {
          const kinds = [...FOOD, roll(2) ? 's' : 'x'];
          while (kinds.length) bag.push(kinds.splice(roll(kinds.length), 1)[0]);
        }
        let lo = 0, hi = END + 1;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (distance(mid) >= offset + 1000) hi = mid; else lo = mid + 1; }
        all.push({ id: all.length, lane, offset, kind: bag.shift(), exit: lo });
        offset += 150 + roll(28);
      }
    }
    return all;
  }
  function order(seed, round) {
    if (!round) return 'nnc';
    const roll = random(seed ^ Math.imul(round, 2654435761)), a = roll(4);
    return FOOD[a] + FOOD[(a + 1 + roll(3)) % 4] + FOOD[roll(4)];
  }
  function start(seed, ids = [0]) {
    const items = stream(seed);
    return {
      seed, items, exits: items.slice().sort((a, b) => a.exit - b.exit), cursor: 0, now: -1, table: ids.length > 1,
      taken: {}, claims: [], tugs: [], queue: [], out: '', outAt: 0, version: 0,
      players: ids.map(id => ({ id, score: 0, hearts: 3, missed: 0, streak: 0, last: -5000, count: 0, since: 0, round: 0,
        need: order(seed, 0), left: false, news: null, losses: [], ready: 0 })),
    };
  }
  const alive = p => !p.left && p.hearts > 0;
  const busy = (run, p) => run.claims.some(c => c.ids.includes(p.id)) || run.tugs.some(c => c.ids.includes(p.id));
  function notice(run, p, type, kind, points = 0) {
    p.news = { n: ++run.version, type, kind, points, at: run.now };
  }
  function lose(run, p, type, kind) {
    p.hearts--; p.streak = 0; notice(run, p, type, kind); p.losses.push(p.news);
  }
  function award(run, p, item, extra) {
    if (!p || !alive(p)) return;
    if (!p.need.includes(item.kind)) return lose(run, p, 'wrong', item.kind);
    p.streak = run.now - p.last <= 2800 ? p.streak + 1 : 1;
    p.last = run.now;
    const combo = Math.min(4, 1 + Math.floor(p.streak / 3));
    const bonus = extra && p.need.includes(extra.kind) && extra.kind !== item.kind;
    p.need = p.need.replace(item.kind, '');
    if (bonus) p.need = p.need.replace(extra.kind, '');
    const count = bonus ? 2 : 1;
    p.count += count; p.score += combo * count;
    if (!p.need) { p.since = run.now; p.need = order(run.seed, ++p.round); }
    notice(run, p, bonus ? 'double' : 'right', item.kind, combo * count);
  }
  function visible(items, t, taken) {
    return items.filter(item => { const x = xOf(item, t); return !taken[item.id] && item.exit > t && x >= 0 && x <= 1000; });
  }
  function target(items, lane, x, t) {
    return items.find(it => it.lane === lane && it.exit > t && xOf(it, t) >= 0 &&
      Math.abs(xOf(it, t) - x) <= (it.kind === 'e' ? 26 : 54));
  }
  function neighbour(items, item, t, taken) {
    if (item?.kind !== 'b') return;
    return visible(items, t, taken)
      .filter(it => it !== item && it.lane === item.lane && Math.abs(it.offset - item.offset) < 180)
      .sort((a, b) => Math.abs(a.offset - item.offset) - Math.abs(b.offset - item.offset))[0];
  }
  function strike(run, { p, lane, x }) {
    if (!alive(p) || busy(run, p)) return;
    const t = run.now;
    const item = target(run.items, lane, x, t);
    if (!item) { p.streak = 0; return notice(run, p, 'miss'); }
    const claim = run.claims.find(c => c.item === item);
    if (claim && claim.ids.length === 1 && t <= claim.until) {
      claim.ids.push(p.id); run.version++; return;
    }
    if (run.taken[item.id]) return notice(run, p, 'gone', item.kind);
    run.taken[item.id] = true;
    // A sticky bundle picks up the nearest free neighbour. Only a requested extra counts.
    const extra = neighbour(run.items, item, t, run.taken);
    if (extra) run.taken[extra.id] = true;
    if (!run.table) return award(run, p, item, extra);
    run.claims.push({ item, extra, ids: [p.id], until: t + CLASH }); run.version++;
  }
  function settle(run, c) {
    const people = c.ids.map(id => run.players.find(p => p.id === id)).filter(alive);
    if (people.length === 2 && !c.taps) {
      // Allow both phones time to display the contest before counting presses.
      const start = run.now + GRACE + 600;
      run.tugs.push({ ...c, start, until: start + TUG, taps: [0, 0], last: [-1, -1] }); run.version++; return;
    }
    if (people.length === 2) {
      if (c.taps[1] > c.taps[0]) people.reverse();
      notice(run, people[1], 'lost', c.item.kind);
    }
    award(run, people[0], c.item, c.extra);
  }
  // Chronological events. A strike on the inclusive 400 ms boundary is processed before settlement.
  function advance(run, to) {
    while (!run.out && run.now <= to) {
      const exit = run.exits[run.cursor], hit = run.queue[0], claim = run.claims[0], tug = run.tugs[0];
      const end = run.now < END ? END : Infinity;
      const next = Math.min(exit?.exit <= END ? exit.exit : Infinity, hit?.at ?? Infinity, claim?.until ?? Infinity, tug?.until ?? Infinity, end);
      if (next > to) { run.now = to; return; }
      run.now = next;
      if (hit?.at === next) strike(run, run.queue.shift());
      else if (claim?.until === next) settle(run, run.claims.shift());
      else if (tug?.until === next) settle(run, run.tugs.shift());
      else if (exit?.exit === next) {
        run.cursor++;
        if (!run.taken[exit.id]) for (const p of run.players) {
          // Give the guest time to read a new ticket before a departing dish can cost a heart.
          if (!alive(p) || busy(run, p) || next - p.since < 1500 || !p.need.includes(exit.kind)) continue;
          if (++p.missed === 3) { p.missed = 0; lose(run, p, 'slipped', exit.kind); }
          else notice(run, p, 'escape', exit.kind);
        }
      }
      if (!run.players.some(alive)) run.out = 'empty';
      else if (next >= END && !run.queue.length && !run.claims.length && !run.tugs.length) run.out = 'time';
      if (run.out) { run.outAt = next; run.version++; }
    }
  }
  function valid(t, lane, x) {
    return Number.isInteger(t) && t >= 0 && t <= END - DROP && (lane === 0 || (lane === 1 && t + DROP >= SECOND)) && Number.isInteger(x) && x >= 0 && x <= 1000;
  }
  function tap(run, p, t, lane, x) {
    if (run.out || !alive(p) || t < p.ready || t + DROP <= run.now || !valid(t, lane, x)) return false;
    p.ready = t + REST;
    run.queue.push({ p, at: t + DROP, lane, x }); run.queue.sort((a, b) => a.at - b.at);
    return true;
  }
  function replay(seed, taps) {
    if (!Array.isArray(taps) || taps.length > 1 + END / REST) return null;
    const run = start(seed);
    for (const entry of taps) {
      if (!Array.isArray(entry) || entry.length !== 3 || !valid(...entry)) return null;
      advance(run, entry[0]);
      if (!tap(run, run.players[0], ...entry)) return null;
    }
    advance(run, END); return run;
  }
  root.TeaChopsticksRules = { END, SECOND, DROP, REST, GRACE, CLASH, TUG, start, stream, xOf, laneY, visible, target, neighbour, alive, busy, tap, advance, valid, replay };
})(typeof window === 'undefined' ? module.exports : window);
