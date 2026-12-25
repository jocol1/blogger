const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../public/tea/nuts-rules').TeaNutsRules;
const nuts = require('../features/tea/nuts');
const { LIMITS } = require('../features/tea/game-invites');
const teaTable = require('./helpers/tea-table');
const code = expected => error => { assert.equal(error.code, expected); return true; };

// Somebody who never errs, taking `ms` for each nut, until `end`.
function play(seed, ms, end = R.END) {
  const run = R.start(seed), taps = [], events = [];
  while (!run.out) { const at = run.openAt + ms; if (at >= end) break; const slot = run.tray.indexOf(R.need(run)); taps.push([at, slot]); events.push(...R.tap(run, slot, at)); }
  return { run, taps, events };
}

test('1000 runs: the nut she wants is always there, and nobody is asked to be faster than 0.4 seconds', () => {
  let slowest = Infinity;
  for (let seed = 1; seed <= 1000; seed++) {
    const run = R.start(seed * 7919); let guard = 0;
    while (!run.out && guard++ < 2000) {
      const slot = run.tray.indexOf(R.need(run)); assert.ok(slot >= 0, `seed ${seed}, turn ${run.turn}: ${run.tray} without ${R.need(run)}`);
      assert.equal(run.tray.length, R.SLOTS); assert.ok(run.tray.includes('p') && run.tray.includes('m'));
      slowest = Math.min(slowest, run.until - run.openAt); R.tap(run, slot, run.openAt + 390);
    }
    assert.equal(run.out, 'full'); assert.equal(run.scolds, 0);
  }
  assert.ok(slowest >= 400);
});

test('turns come by the clock, begin plainly, and change what she asks for every time', () => {
  for (let seed = 1; seed < 200; seed++) {
    assert.equal(R.turn(seed, 0).order, 'pm'); assert.equal(R.turn(seed, 1).order, 'mp'); assert.equal(R.turn(seed, 0).fakes, 0);
    for (let n = 1; n < 21; n++) assert.notEqual(R.turn(seed, n).order, R.turn(seed, n - 1).order);
  }
  const { events } = play(5, 300); const turns = events.filter(event => event.type === 'turn'); assert.equal(turns.length, 20); assert.equal(turns[0].t, R.TURN);
  assert.equal(R.limit(0), 1600); assert.ok(R.limit(110_000) === 550 && R.limit(R.END) === 400);
  for (let t = 0; t < R.END; t += 500) assert.ok(R.limit(t + 500) <= R.limit(t));
});

test('a wrong nut, a false one and doing nothing are each one scolding; the third is the door', () => {
  const run = R.start(3); assert.deepEqual(R.tap(run, 0, R.TALK - 1), [], 'she is still talking');
  const wrong = run.tray.indexOf('m'), [event] = R.tap(run, wrong, R.TALK + 100);
  assert.deepEqual([event.type, event.why, event.kind, event.need, event.count], ['scold', 'wrong', 'm', 'p', 1]);
  assert.deepEqual(R.tap(run, run.tray.indexOf('p'), R.TALK + 200), [], 'nothing counts while she shouts');
  const late = R.advance(run, run.until); assert.equal(late[0].why, 'late'); assert.equal(late[0].t, R.TALK + 100 + R.SULK + R.limit(R.TALK + 100 + R.SULK));
  const again = R.advance(run, R.END); assert.deepEqual(again.map(item => item.type), ['scold', 'out']); assert.equal(run.out, 'out'); assert.equal(run.placed, 0);
  assert.deepEqual(R.tap(run, 0, R.END), []);
  // Later on there are false nuts, which are never what she wants.
  const deep = R.start(11); while (deep.turn < 7) R.tap(deep, deep.tray.indexOf(R.need(deep)), deep.openAt + 300);
  const fake = [...deep.tray].findIndex(kind => 'cs'.includes(kind)); assert.ok(fake >= 0); assert.equal(R.tap(deep, fake, deep.openAt + 60)[0].why, 'fake');
});

test('a run played again from its touches ends exactly alike, however the clock was cut up', () => {
  for (let seed = 1; seed < 60; seed++) {
    const { taps } = play(seed * 31, 260 + seed * 3, 20_000 + seed * 1500);
    const live = R.start(seed * 31); let next = 0;
    for (let t = 0; !live.out; t += 7 + (t * 13) % 29) { while (next < taps.length && taps[next][0] <= t) { R.tap(live, taps[next][1], taps[next][0]); next++; } R.advance(live, next < taps.length ? Math.min(t, taps[next][0] - 1) : t); }
    assert.deepEqual(R.replay(seed * 31, JSON.parse(JSON.stringify(taps))), live);
  }
  for (const bad of [null, 'x', [[1]], [[1.5, 0]], [[-5, 0]], [[9, 6]], [[9, 1], [8, 1]], Array(2001).fill([1, 1])]) assert.equal(R.replay(1, bad), null);
});

test('alone: the server plays the touches again, keeps the best, and refuses what cannot be', async () => {
  const f = await teaTable(1, 'nuts'), [me] = f.people, run = await f.tea.startPlay('nuts', me.token);
  const { taps, run: mine } = play(run.seed, 350, 40_000), before = f.db.version;
  await assert.rejects(f.tea.finishPlay('nuts', me.token, run.id, { taps }), code('bad_run'), 'not in no time at all');
  f.tick(60_000); await assert.rejects(f.tea.finishPlay('nuts', me.token, run.id, { taps: 'many' }), code('bad_run')); assert.equal(f.db.version, before);
  const result = await f.tea.finishPlay('nuts', me.token, run.id, { taps, placed: 9999 });
  assert.equal(result.outcome, 'out'); assert.equal(result.placed, mine.placed); assert.equal(result.record, true);
  const board = await f.tea.playLeaderboard('nuts', me.token); assert.equal(board.solo[0].best, mine.placed);
  assert.ok((await f.db.collection('tea_nuts_scores').doc(me.id).get()).exists);
  // Closing time is four minutes away: the run must still be known then.
  const long = await f.tea.startPlay('nuts', me.token), all = play(long.seed, 390).taps; f.tick(R.END + 60_000);
  assert.equal((await f.tea.finishPlay('nuts', me.token, long.id, { taps: all })).outcome, 'full');
});

test('one small game at a time, whichever it is', async () => {
  const f = await teaTable(2, 'nuts'), [one, two] = f.people;
  await f.tea.startPlay('tofu', one.token); await assert.rejects(f.tea.startPlay('nuts', one.token), code('tofu_busy'));
  await f.tea.quitPlay('tofu', one.token); await f.tea.startPlay('nuts', one.token);
  await assert.rejects(f.tea.startPlay('tofu', one.token), code('nuts_busy')); await assert.rejects(f.tea.startLift(one.token), code('nuts_busy')); await assert.rejects(f.tea.challengeFight(two.token, one.id), code('nuts_busy'));
});

// Plays the given people on the table's clock, each taking their own time per nut, sending every touch as it is made.
async function playTable(f, speeds, until) {
  const game = await f.view(), pages = speeds.map(({ who, ms }) => ({ who, ms, run: R.start(game.players[0].run.seed) }));
  for (let t = Math.max(0, f.now() - game.startAt); t <= until; t += 50) {
    for (const page of pages) while (!page.run.out && page.run.openAt + page.ms <= t) {
      const at = page.run.openAt + page.ms, slot = page.run.tray.indexOf(R.need(page.run)); R.tap(page.run, slot, at);
      try { f.tea.playInput('nuts', page.who.id, page.who.id, { taps: [[at, slot]] }); } catch (error) { if (error.code !== 'not_in_nuts') throw error; return pages; }
    }
    f.tick(50);
  }
  return pages;
}

test('at the table everyone gets the same nuts; the one who lasts wins, and it is written once', async () => {
  assert.deepEqual(LIMITS.nuts, [2, 8]);
  const f = await teaTable(3, 'nuts'), game = await f.start(), [a, b, c] = f.people;
  assert.equal(new Set(game.players.map(player => player.run.tray + player.run.seed)).size, 1); assert.equal(await f.view(f.outsider), null);
  assert.throws(() => f.tea.playInput('nuts', a.id, a.id, { taps: [[10, 0]] }), code('nuts_wait'));
  const before = f.db.version; f.tick(nuts.READY_MS);
  assert.throws(() => f.tea.playInput('nuts', a.id, 'old-tab', { taps: [] }), code('not_controller'));
  for (const bad of [{ taps: 'x' }, { taps: [[1, 9]] }, { taps: [[1.5, 0]] }, { at: 'soon' }]) assert.throws(() => f.tea.playInput('nuts', a.id, a.id, bad), code('bad_tap'));
  // c does nothing, b stops after a while, a goes on.
  const pages = await playTable(f, [{ who: a, ms: 300 }, { who: b, ms: 340 }], 15_000);
  let now = await f.view(); const of = person => now.players.find(player => player.id === person.id);
  assert.equal(of(c).run.out, 'out'); assert.equal(now.status, 'active');
  assert.deepEqual(of(a).run, pages[0].run, 'the page and the server agree to the last number'); assert.equal(of(a).late, 0);
  assert.ok(now.throws.length && now.throws.every(item => item.slots.length === 3 && item.from !== item.to)); assert.ok(now.throws.some(item => item.to === a.id || item.to === b.id));
  assert.equal(f.db.version, before, 'nothing is written while playing');
  for (let n = 0; n < 200 && now.status === 'active'; n++) { const run = of(a).run, slot = run.tray.indexOf(R.need(run)), at = Math.max(run.openAt, f.now() - game.startAt); if (at < run.until && f.now() - game.startAt >= run.openAt) f.tea.playInput('nuts', a.id, a.id, { taps: [[at, slot]] }); f.tick(120); now = await f.view(); }
  assert.equal(now.status, 'finished'); assert.deepEqual(now.result.winners, [a.id]);
  const board = await f.tea.playLeaderboard('nuts', a.token); assert.equal(board.table.length, 1); assert.equal(board.table[0].wins, 1);
  const written = f.db.version; f.tick(5000); await f.view(); assert.equal(f.db.version, written);
});

test('a touch counts when it was made: two seconds of lag cost nothing, more than that is told', async () => {
  const f = await teaTable(2, 'nuts'), game = await f.start(), [a, b] = f.people, page = R.start(game.players[0].run.seed), taps = [];
  f.tick(nuts.READY_MS + R.TALK);
  while (page.openAt + 300 < R.TALK + 2000) { const at = page.openAt + 300, slot = page.tray.indexOf(R.need(page)); taps.push([at, slot]); R.tap(page, slot, at); }
  f.tick(2000); f.tea.playInput('nuts', a.id, a.id, { taps });
  let now = await f.view(); const of = person => now.players.find(player => player.id === person.id); assert.deepEqual(of(a).run, page); assert.equal(of(a).late, 0);
  // Saying "nothing until now" lets the others see a scolding without waiting out the lag allowance.
  f.tea.playInput('nuts', b.id, b.id, { at: 3400 }); now = await f.view(); assert.equal(of(b).run.scolds, 1);
  f.tick(6000); const slot = 0; now = await f.view();
  if (now.status === 'active' && !of(a).run.out) { f.tea.playInput('nuts', a.id, a.id, { taps: [[3600, slot]] }); now = await f.view(); assert.equal(of(a).late, 1); }
});

test('nobody wins by a touch that is still on its way, leaving ends it, and a restart calls it off', async () => {
  const row = nuts.create({ players: ['a', 'b'], names: { a: 'A', b: 'B' }, tableId: 't', at: 0, rng: () => .5 }), at = nuts.READY_MS;
  const wrong = run => [...run.tray].findIndex(kind => kind !== R.need(run)), a = row.players[0], b = row.players[1];
  for (let n = 0; n < 3; n++) { const t = Math.max(a.run.openAt, 0) + 10; nuts.input(row, 'a', { taps: [[t, wrong(a.run)]] }, at + t); }
  assert.equal(a.run.out, 'out'); assert.equal(row.status, 'active', 'b may have been thrown out even earlier');
  nuts.input(row, 'b', { at: a.run.outAt + 1 }, at + a.run.outAt + 1);
  assert.equal(row.status, 'finished'); assert.deepEqual(row.result.winners, ['b']);
  const f = await teaTable(3, 'nuts'); await f.start(); f.tick(nuts.READY_MS + 1000);
  await f.tea.quitPlay('nuts', f.people[2].token); let now = await f.view(); assert.equal(now.status, 'active');
  await f.tea.quitPlay('nuts', f.people[1].token); now = await f.view(); assert.equal(now.result.reason, 'left'); assert.deepEqual(now.result.winners, [f.people[0].id]);
  f.tick(61_000); await f.start(); await f.tea.recoverAfterRestart(); assert.deepEqual((await f.view()).result, { reason: 'server_restart', winners: [] });
});
