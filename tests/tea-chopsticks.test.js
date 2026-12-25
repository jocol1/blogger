const { test } = require('node:test');
const assert = require('node:assert/strict');
const R = require('../public/tea/chopsticks-rules').TeaChopsticksRules;
const table = require('../features/tea/chopsticks');
const teaTable = require('./helpers/tea-table');
const key = 'chopsticks';

function pilot(seed, reaction) {
  const run = R.start(seed), p = run.players[0], taps = [];
  for (let t = 0; t <= R.END - R.DROP && !run.out; t += 100) {
    R.advance(run, t);
    if (t < p.ready || t < (taps.at(-1)?.[0] || 0) + reaction) continue;
    const pick = R.visible(run.items, t, run.taken).filter(item => p.need.includes(item.kind) && item.exit > t + R.DROP)
      .sort((a, b) => a.exit - b.exit)[0];
    if (!pick) continue;
    const input = [t, pick.lane, R.xOf(pick, t + R.DROP)];
    if (R.tap(run, p, ...input)) taps.push(input);
  }
  R.advance(run, R.END);
  return { run, taps, p };
}

test('1,000 streams allow a clean run, with identical results on replay', () => {
  for (let seed = 1; seed <= 1000; seed++) {
    const { run, p, taps } = pilot(seed, 500);
    assert.equal(run.out, 'time', 'seed ' + seed);
    assert.equal(p.hearts, 3, 'seed ' + seed);
    assert.ok(p.round > 5);
    assert.deepEqual(R.replay(seed, taps).players[0], p);
  }
});
test('measure three reaction speeds with the same 100 streams', t => {
  for (const delay of [500, 1100, 1800]) {
    const rows = Array.from({ length: 100 }, (_, seed) => pilot(seed, delay));
    t.diagnostic(delay + ' ms: ' + rows.filter(r => r.run.out === 'time').length + ' lasted, average ' +
      rows.reduce((s, r) => s + r.p.score, 0) / rows.length + ' points');
  }
});
test('drop delay, narrower egg, sticky noodles, lost hearts and opposite currents', () => {
  const run = R.start(23), p = run.players[0], egg = run.items[1];
  p.need = 'ebn';
  const x = R.xOf(egg, 150);
  R.tap(run, p, 0, 0, x + 27); R.advance(run, 150);
  assert.equal(p.news.type, 'miss');
  R.tap(run, p, 400, 0, R.xOf(egg, 550)); R.advance(run, 549);
  assert.equal(p.score, 0); R.advance(run, 550); assert.equal(p.score, 1);
  const bun = run.items[5];
  R.tap(run, p, 1100, 0, R.xOf(bun, 1250)); R.advance(run, 1250);
  assert.equal(p.news.type, 'double'); assert.equal(p.count, 3);
  assert.equal(p.round, 1); assert.ok(run.taken[4]);
  R.tap(run, p, 1600, 0, R.xOf(run.items[3], 1750)); R.advance(run, 1750);
  assert.equal(p.hearts, 2); assert.equal(p.news.type, 'wrong');
  R.advance(run, R.END); assert.equal(run.out, 'empty');
  assert.equal(p.losses[2].type, 'slipped');
  const back = run.items.find(i => i.lane);
  assert.equal(R.xOf(back, R.SECOND), 1000); assert.ok(R.xOf(back, R.SECOND + 100) < 1000);
});

test('solo score comes from valid taps only, cannot finish early or credit twice', async () => {
  const f = await teaTable(1, key), [me] = f.people, { id, seed } = await f.tea.startPlay(key, me.token);
  const { taps, p } = pilot(seed, 500), submit = data => f.tea.finishPlay(key, me.token, id, { taps: data, score: 99999 });
  await assert.rejects(submit(taps), { code: 'bad_run' });
  f.tick(R.END);
  for (const data of [null, [[0, 1, 400]], [[0, 0, 1001]], [[100, 0, 11], [101, 0, 12]], [[R.END, 0, 99]]])
    await assert.rejects(submit(data), { code: 'bad_run' });
  const result = await submit(taps); assert.equal(result.score, p.score); assert.ok(result.record);
  const version = f.db.version; await submit([]); assert.equal(f.db.version, version);
  assert.equal((await f.tea.playLeaderboard(key, me.token)).me.best, p.score);
});

function contest() {
  const row = table.create({ players: ['a', 'b'], names: {}, at: 0 });
  const send = (id, t, lag = 0, fields = {}) => table.input(row, id, { game: row.id, t, lane: 0, x: R.xOf(row.run.items[0], t + 150), ...fields }, row.startAt + t + lag);
  return { row, send, tick: t => table.step(row, row.startAt + t) };
}
test('arrival order cannot win a tie, even with 350 ms of latency', () => {
  const { row, send, tick } = contest();
  send('b', 450); send('a', 200, 350); tick(1300);
  const [tug] = row.run.tugs;
  assert.deepEqual(tug.ids, ['a', 'b']);
  tick(tug.until + R.GRACE);
  assert.equal(row.players[0].score, 1); assert.equal(row.players[1].news.type, 'lost');
});
test('400 ms inclusive contest, only distinct presses in the two-second window count', () => {
  const { row, send, tick } = contest();
  send('a', 0); tick(520); send('b', 400, 250); tick(950);
  const [tug] = row.run.tugs;
  for (const dt of [-1, 0, 1, 1999, 2000]) send('b', tug.start + dt, 250, { tug: 0 });
  assert.deepEqual(tug.taps, [0, 2]); tick(tug.until + 350);
  assert.deepEqual(row.players.map(p => p.score), [0, 1]);
});
test('no contest beyond the window, late input reported, departures release opponents', () => {
  const { row, send, tick } = contest();
  send('a', 0); send('b', 401); tick(1100);
  assert.equal(row.run.tugs.length, 0); assert.equal(row.players[0].score, 1);
  send('b', 1200, 351); assert.equal(row.players[1].late, 1);
  assert.throws(() => send('a', 1900, -200), { code: 'bad_tap' });
  table.leave(row, 'a', row.startAt + 1900); assert.deepEqual(row.result.winners, ['b']);
});
test('invited table, disconnect, rejoin, 75 seconds, score written once', async () => {
  const f = await teaTable(2, key), [me, other] = f.people, row = await f.start();
  f.tick(table.READY_MS);
  const { taps } = pilot(row.seed, 1100);
  let last = 0;
  for (const [t, lane, x] of taps) {
    f.tick(t - last); last = t;
    f.tea.playInput(key, me.id, me.id, { game: row.id, t, lane, x });
  }
  f.tea.disconnect(other.id, other.id);
  const back = await f.tea.connect(other.token, f.socket(other.id));
  assert.equal(back.chopsticks.id, row.id);
  assert.equal((await f.view(other)).id, row.id);
  f.tick(R.END - last + 5000);
  assert.deepEqual((await f.view()).result.winners, [me.id]);
  assert.equal((await f.tea.playLeaderboard(key, me.token)).me.wins, 1);
  const written = f.db.version; f.tick(1000); assert.equal(f.db.version, written);
});

test('eight guests can contest separate dishes, with no double awards or cross-talk', async () => {
  const f = await teaTable(8, key), game = await f.start();
  assert.equal(game.players.length, 8);
  f.tick(table.READY_MS + 300);
  const items = R.stream(game.seed);
  const hit = (i, item) => {
    const p = f.people[i];
    f.tea.playInput(key, p.id, p.id, { game: game.id, t: 300, lane: 0, x: R.xOf(items[item], 450) });
  };
  hit(0, 0); hit(1, 0); hit(2, 2); hit(3, 2); hit(4, 0); hit(5, 4);
  f.tick(1000);
  const during = await f.view();
  assert.equal(during.tugs.length, 2);
  assert.equal(during.players[4].news.type, 'gone');
  assert.equal(during.players[5].score, 1);
  await f.tea.quitPlay(key, f.people[0].token);
  f.tick(3200);
  const after = await f.view();
  assert.deepEqual(after.players.map(p => p.score), [0, 1, 1, 0, 0, 1, 0, 0]);
  await f.tea.recoverAfterRestart();
  assert.deepEqual((await f.view()).result, { reason:'server_restart', winners:[] });
});
