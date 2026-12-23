const test = require('node:test');
const assert = require('node:assert/strict');
const lift = require('../features/tea/lift');

// Small seeded generator so a failing night can be replayed.
const seeded = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const night = (players = ['a'], seed = 1, at = 1000) => lift.create({ players, names: Object.fromEntries(players.map(id => [id, id.toUpperCase()])), tableId: 't1', at, rng: seeded(seed) });
const open = row => { lift.step(row, row.phaseUntil); return row; };
const reals = row => row.people.filter(person => !person.ghost);

// The best anyone can do: shut the moment the last neighbour is aboard, or, when something will beat them to
// the doors, a beat after it breaks loose.
const doomed = row => Boolean(row.ambush?.doomed);
const bestClose = row => doomed(row) ? row.ambush.burstAt + 500 : Math.max(row.openAt + 10, ...reals(row).map(person => person.arriveAt));
function playPerfectly(row, onRound) {
  let at = row.createdAt, met = 0;
  while (row.status === 'active') {
    at = row.phaseUntil; lift.step(row, at);
    if (row.status !== 'active') break;
    onRound?.(row);
    if (!doomed(row)) met += reals(row).length;
    at = bestClose(row);
    for (const id of row.players) if (row.status === 'active') lift.vote(row, id, { choice: 'close', round: row.round }, at);
  }
  return met;
}

test('every night can be survived with everyone saved who can be, and ghosts always leave a fair gap', () => {
  for (let seed = 1; seed <= 1000; seed++) {
    const players = seed % 2 ? ['a'] : ['a', 'b', 'c'];
    const row = night(players, seed);
    const met = playPerfectly(row, current => {
      const gap = lift.GAP_MS[current.mode][1], lastReal = Math.max(-Infinity, ...reals(current).map(person => person.arriveAt));
      assert.ok(current.people.length >= 1 && current.people.length <= 3);
      assert.equal(new Set(current.people.map(person => person.resident)).size, current.people.length);
      for (const person of current.people.filter(value => value.ghost)) {
        assert.ok(person.arriveAt - lastReal >= gap, `seed ${seed} round ${current.round}`);
        assert.ok(person.arriveAt - person.appearsAt >= 2000);
        assert.ok(person.arriveAt - person.revealAt >= lift.SHOW_MS[1] && person.revealAt >= person.appearsAt, 'late, but never too late to see');
        if (person.look === 'normal') assert.ok(current.lost.has(person.resident), 'no sign means you saw them die');
        else assert.ok(current.tells.includes(person.look));
      }
      for (const person of reals(current)) assert.equal(person.look, 'normal');
    });
    assert.equal(row.result.outcome, 'survived', `seed ${seed}`);
    assert.equal(row.result.saved, met, `seed ${seed}`);
    assert.equal(row.round, lift.ROUNDS - 1);
    assert.equal(row.tells.length, 4);
    assert.equal(new Set(row.tells).size, 4);
  }
});

test('a ghost that reaches the doors ends the night and names how it kills', () => {
  const row = open(night()); lift.step(row, row.phaseUntil); // round 0: one neighbour
  lift.vote(row, 'a', { choice: 'close', round: 0 }, row.people[0].arriveAt);
  open(row);
  assert.equal(row.people.length, 2);
  const ghost = row.people.find(person => person.ghost);
  lift.step(row, ghost.arriveAt + 5000);
  assert.equal(row.status, 'finished');
  assert.equal(row.result.outcome, 'dead');
  assert.equal(row.result.killer, ghost.resident);
  assert.equal(row.result.kill, lift.killOf(ghost.resident));
  assert.equal(row.result.saved, 2);
});

test('a neighbour left behind comes back with no tell, and is a ghost', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const row = open(night(['a'], seed)), left = row.people[0].resident;
    lift.vote(row, 'a', { choice: 'close', round: 0 }, row.openAt + 100);
    assert.equal(row.saved, 0);
    let returned = null, guard = 0;
    while (!returned && row.status === 'active' && guard++ < 10) {
      open(row);
      returned = row.people.find(person => person.resident === left && person.ghost && person.look === 'normal') || null;
      assert.ok(!reals(row).some(person => person.resident === left), 'never a neighbour again');
      if (returned) break;
      const at = bestClose(row);
      lift.vote(row, 'a', { choice: 'close', round: row.round }, at);
    }
    assert.ok(returned, `seed ${seed}`);
    assert.equal(row.round, 1, 'on the very next call');
  }
});

test('the table closes the doors by majority of whoever is connected', () => {
  for (const [size, need] of [[2, 2], [3, 2], [4, 3], [8, 5]]) {
    const players = Array.from({ length: size }, (_, index) => `p${index}`), row = open(night(players));
    const at = row.openAt + 500;
    for (let index = 0; index < need - 1; index++) lift.vote(row, players[index], { choice: 'close', round: 0 }, at);
    assert.equal(row.phase, 'open', `${size} players`);
    assert.equal(lift.view(row, at).need, need);
    lift.vote(row, players[need - 1], { choice: 'close', round: 0 }, at);
    assert.equal(row.phase, 'travel', `${size} players`);
  }
  const row = open(night(['a', 'b', 'c'])), at = row.openAt + 500;
  lift.vote(row, 'a', { choice: 'close', round: 0 }, at);
  lift.vote(row, 'b', { choice: 'hold', round: 0 }, at);
  assert.equal(row.phase, 'open');
  lift.away(row, 'c', at);
  lift.away(row, 'b', at); // only the one who voted to close is still here
  assert.equal(row.phase, 'travel');
});

test('with nobody connected the night freezes, then carries on where it was', () => {
  const row = open(night()), person = row.people[0], at = row.openAt + 1000;
  lift.away(row, 'a', at);
  lift.step(row, at + 20_000);
  assert.equal(person.aboard, false);
  assert.equal(lift.view(row, at + 20_000).paused, true);
  const arriveAt = person.arriveAt;
  lift.back(row, 'a', at + 20_000);
  assert.equal(row.people[0].arriveAt, arriveAt + 20_000);
  lift.away(row, 'a', at + 21_000);
  lift.step(row, at + 21_000 + lift.PAUSE_LIMIT_MS);
  assert.equal(row.result.outcome, 'canceled');
});

test('leaving the table drops the vote; the last one out cancels the night', () => {
  const row = open(night(['a', 'b'])), at = row.openAt + 500;
  lift.vote(row, 'a', { choice: 'close', round: 0 }, at);
  lift.leave(row, 'b', at);
  assert.equal(row.phase, 'travel');
  lift.leave(row, 'a', at + 10);
  assert.equal(row.result.outcome, 'canceled');
});

test('the view never says who is a ghost or what comes next', () => {
  const row = open(night(['a'], 7));
  const view = lift.view(row, row.openAt);
  assert.ok(!JSON.stringify(view).includes('ghost'));
  assert.equal(view.returns, undefined);
  assert.equal(view.lost, undefined);
  assert.throws(() => lift.vote(row, 'z', { choice: 'close', round: 0 }, row.openAt), error => error.code === 'not_on_shift');
  assert.throws(() => lift.vote(row, 'a', { choice: 'open', round: 0 }, row.openAt), error => error.code === 'bad_lift_input');
  assert.equal(lift.vote(row, 'a', { choice: 'close', round: 3 }, row.openAt), false);
});

test('each night casts seven neighbours and only they appear; frights stay between floors and are rare', () => {
  let frights = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const row = night(['a'], seed), seen = new Set();
    assert.equal(new Set(row.cast).size, lift.CAST);
    playPerfectly(row, current => {
      for (const person of current.people) { seen.add(person.resident); assert.ok(current.cast.includes(person.resident)); }
      if (current.scare) assert.ok(current.scare.at < current.openAt, 'never while someone is walking up');
    });
    assert.ok(row.scares <= 4);
    frights += row.scares;
    const view = lift.view(row, 0);
    assert.deepEqual(view.cast, [...row.cast].sort());
  }
  assert.ok(frights > 200, 'most nights have at least one');
});

test('slamming the doors at once is not a way to live through the night', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const row = night(['a'], seed);
    while (row.status === 'active') {
      open(row);
      if (row.status === 'active') lift.vote(row, 'a', { choice: 'close', round: row.round }, row.openAt + 10);
    }
    assert.equal(row.result.outcome, 'dead', `seed ${seed}`);
    assert.equal(row.result.cause, 'abandoned');
    assert.ok(row.round <= 9);
  }
});

test('one sign is swapped halfway, announced while the lift moves, and the night speeds up', () => {
  const row = night(['a'], 3), seen = [], walks = [];
  let before = [...row.tells];
  playPerfectly(row, current => {
    walks[current.round] = Math.max(...current.people.map(person => person.arriveAt)) - current.openAt;
    if (current.round === lift.CHANGE_ROUND - 1) before = [...current.tells];
    if (current.round === lift.CHANGE_ROUND) seen.push([...current.tells]);
  });
  const changed = seen[0].filter(tell => !before.includes(tell));
  assert.equal(changed.length, 1);
  const again = night(['a'], 3);
  for (;;) {
    open(again);
    const at = bestClose(again);
    lift.vote(again, 'a', { choice: 'close', round: again.round }, at);
    if (again.round === lift.CHANGE_ROUND - 1) break;
  }
  const view = lift.view(again, again.closedAt);
  assert.equal(view.notice.in, changed[0]);
  assert.equal(view.phaseUntil - again.closedAt, lift.CHANGE_MS);
  assert.ok(walks[lift.ROUNDS - 1] < walks[0]);
});

test('a ghost shut out is announced for the slam at the glass, and only once the doors are shut', () => {
  const row = open(night());
  lift.vote(row, 'a', { choice: 'close', round: 0 }, row.people[0].arriveAt);
  assert.equal(lift.view(row, row.closedAt).slam, null, 'nobody was shut out');
  open(row);
  const real = row.people.find(person => !person.ghost), ghost = row.people.find(person => person.ghost);
  assert.equal(lift.view(row, row.openAt).slam, null);
  lift.vote(row, 'a', { choice: 'close', round: 1 }, real.arriveAt);
  assert.deepEqual(lift.view(row, row.closedAt).slam, { round: 1, key: ghost.key, resident: ghost.resident });
  open(row);
  assert.equal(lift.view(row, row.openAt).slam, null);
});

test('six ambushes a night: three can be outrun, three cannot, and shutting those out costs nothing', () => {
  const kinds = new Set();
  for (let seed = 1; seed <= 400; seed++) {
    const row = night(seed % 2 ? ['a'] : ['a', 'b'], seed); let met = 0, hopeless = 0, last = null;
    playPerfectly(row, current => {
      if (last) { // whoever was shut out last time is the one walking up now
        const back = current.people.find(person => person.resident === last);
        assert.ok(back?.ghost && back.look === 'normal', `seed ${seed} round ${current.round}`);
        last = null;
      }
      const ambush = current.ambush; if (!ambush) return;
      met++; kinds.add(ambush.kind);
      assert.ok(current.people.every(person => !person.ghost));
      assert.ok(ambush.arriveAt - ambush.burstAt >= lift.RUSH_MS[current.mode][1]);
      const arrivals = current.people.map(person => person.arriveAt), end = Math.max(...arrivals);
      assert.ok(ambush.burstAt > Math.max(...current.people.map(person => person.appearsAt)), 'they are already walking when it breaks loose');
      if (ambush.doomed) { hopeless++; assert.equal(arrivals.length, 1); assert.ok(ambush.arriveAt <= end - 450); last = current.people[0].resident; }
      else assert.ok(ambush.arriveAt - end >= lift.GAP_MS[current.mode][1]);
    });
    assert.equal(met, 6); assert.equal(hopeless, lift.DOOMED);
    assert.equal(row.left, 0); assert.equal(row.result.outcome, 'survived');
  }
  assert.deepEqual([...kinds].sort(), Object.keys(lift.AMBUSHES).sort());
});

test('waiting for the doomed one kills you; shutting them out shows who took them', () => {
  const reach = want => { for (let seed = 1; ; seed++) { const row = night(['a'], seed); let hit = null;
    while (row.status === 'active' && !hit) { open(row); if (row.ambush && row.ambush.doomed === want) hit = row; else { const at = bestClose(row); lift.vote(row, 'a', { choice: 'close', round: row.round }, at); } }
    if (hit) return hit; } };
  const greedy = reach(true); lift.step(greedy, greedy.people[0].arriveAt + lift.NET_MS);
  assert.equal(greedy.result.outcome, 'dead'); assert.equal(greedy.result.kill, 'rush'); assert.ok(lift.MONSTERS.includes(greedy.result.killer));

  const shut = reach(true), at = shut.ambush.burstAt + 300;
  assert.equal(lift.view(shut, at).ambush.kind, shut.ambush.kind);
  assert.ok(!JSON.stringify(lift.view(shut, at)).includes('doomed'));
  lift.vote(shut, 'a', { choice: 'close', round: shut.round }, at);
  const seen = lift.view(shut, at);
  assert.equal(seen.taken.resident, shut.people[0].resident); assert.equal(seen.taken.kind, shut.ambush.kind); assert.equal(seen.taken.forced, true);
  assert.equal(seen.slam, null); assert.equal(seen.left, 0); assert.equal(shut.phaseUntil, at + lift.TRAVEL_MS + lift.TAKEN_MS);

  // Shut before anything has shown itself and it was simply you who left them.
  const early = reach(true); lift.vote(early, 'a', { choice: 'close', round: early.round }, early.ambush.burstAt - 1);
  assert.equal(lift.view(early, early.closedAt).left, 1);

  const chased = reach(false), safe = bestClose(chased); lift.vote(chased, 'a', { choice: 'close', round: chased.round }, safe);
  assert.deepEqual(lift.view(chased, safe).slam, { round: chased.round, key: 'ambush', resident: chased.ambush.by });
});

// ---------------------------------------------------------------- the press, and being told why
const toGhost = (seed = 1) => { const row = open(night(['a'], seed)); lift.vote(row, 'a', { choice: 'close', round: 0 }, bestClose(row)); return open(row); };
const shutAt = (row, pressed, received) => lift.vote(row, 'a', { choice: 'close', round: row.round, at: pressed }, received);

test('a press counts from when it was made, however slowly it travels', () => {
  const saved = toGhost(), ghost = saved.people.find(person => person.ghost), pressed = ghost.arriveAt - 50;
  for (let at = ghost.arriveAt - 200; at < pressed + 600; at += 50) lift.step(saved, at); // the server keeps ticking meanwhile
  assert.equal(saved.status, 'active', 'nothing is final while a press could still be on its way');
  shutAt(saved, pressed, pressed + 600);
  assert.equal(saved.phase, 'travel'); assert.equal(saved.closedAt, pressed);

  const late = toGhost(), other = late.people.find(person => person.ghost);
  shutAt(late, other.arriveAt + 50, other.arriveAt + 300);
  assert.equal(late.result.outcome, 'dead', 'pressed after it was in');

  const old = toGhost(), third = old.people.find(person => person.ghost);
  shutAt(old, third.arriveAt - 50, third.arriveAt + lift.NET_MS + 200);
  assert.equal(old.result.outcome, 'dead', 'a claim cannot reach back further than NET_MS');

  const early = open(night()); shutAt(early, early.openAt + 90_000, early.openAt + 400);
  assert.equal(early.closedAt, early.openAt + 400, 'nor into the future');
});

test('someone already in the doorway makes it in; someone further back does not', () => {
  const inside = open(night()), person = inside.people[0];
  shutAt(inside, person.arriveAt - lift.SLIP_MS, person.arriveAt);
  assert.equal(inside.saved, 1); assert.equal(inside.left, 0);
  assert.deepEqual(lift.view(inside, inside.closedAt).report, { round: 0, home: 1, left: [], ghost: null, forced: false });
  const outside = open(night()), other = outside.people[0];
  shutAt(outside, other.arriveAt - lift.SLIP_MS - 1, other.arriveAt);
  assert.equal(outside.saved, 0); assert.deepEqual(lift.view(outside, outside.closedAt).report.left, [other.resident]);
  assert.ok(Math.min(...Object.values(lift.GAP_MS).flat()) > lift.SLIP_MS, 'the kindness can never let a ghost through');
});

test('every death says why, and every call is reported', () => {
  const causes = new Set(), signs = new Set();
  for (let seed = 1; seed <= 300; seed++) {
    const row = night(['a'], seed), stop = 1 + seed % 12;
    while (row.status === 'active') {
      open(row); if (row.status !== 'active') break;
      const trap = row.ambush || row.people.some(person => person.ghost);
      if (row.round >= stop && trap) { lift.step(row, row.phaseUntil + 60_000); break; } // just stand there
      lift.vote(row, 'a', { choice: 'close', round: row.round }, bestClose(row));
      if (row.status !== 'active') break;
      const { report } = lift.view(row, row.closedAt);
      assert.equal(report.round, row.round);
      if (report.ghost) signs.add(report.ghost.sign);
      assert.equal(report.forced, Boolean(row.taken?.forced));
    }
    if (row.result.outcome !== 'dead') continue;
    causes.add(row.result.cause);
    if (row.result.cause === 'sign') assert.ok(row.tells.includes(row.result.look));
    if (row.result.cause === 'returned') assert.ok(row.result.lostRound < row.result.round);
  }
  assert.deepEqual([...causes].sort(), ['ahead', 'chase', 'returned', 'sign']);
  for (const sign of ['ambush', 'returned', ...lift.TELLS]) assert.ok(signs.has(sign), sign);
});
