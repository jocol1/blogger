const test = require('node:test');
const assert = require('node:assert/strict');
const { MemoryFirestore } = require('./helpers/memory-firestore');
const { createDonationService } = require('../features/donations/service');
const { createTeaService, emptyRoom } = require('../features/tea/service');
const { LIMITS } = require('../features/tea/game-invites');
const tofu = require('../features/tea/tofu');
const { END } = require('../features/tea/tofu-beats');
const R = require('../public/tea/tofu-rules').TeaTofuRules;

const config = { bank: 'MB', account: 'test-account', accountName: 'TEST', webhookKey: 'test-secret' };
const code = expected => error => { assert.equal(error.code, expected); return true; };

async function fixture(count = 3) {
  let clock = 10_000; const db = new MemoryFirestore(), now = () => clock, sent = [];
  const tea = createTeaService({ db, config, now }), donations = createDonationService({ db, config, now, teaService: tea });
  const io = { to: rooms => ({ emit: (event, payload) => sent.push({ rooms: [].concat(rooms), event, payload }), get volatile() { return this; } }), emit() {} };
  tea.attachIO(io); tea.stopFightLoop();
  const people = [];
  for (let n = 0; n < count + 1; n++) { const wallet = await donations.createWallet(); await tea.saveProfile(wallet.token, { nickname: `Tofu ${n}`, hair: 0, clothes: 0, shoes: 0 }); people.push(wallet); }
  const outsider = people.pop(), room = emptyRoom(); room.tables[2].ownerId = people[0].id;
  people.forEach((wallet, n) => Object.assign(room.tables[2].seats[n], { walletId: wallet.id, seatedAt: clock }));
  await db.collection('tea_rooms').doc('main').set(room); tea.forgetReads();
  const socket = id => ({ id, data: {}, join() {}, leave() {}, emit() {}, disconnect() {} });
  for (const wallet of [...people, outsider]) await tea.connect(wallet.token, socket(wallet.id));
  return { db, tea, people, outsider, now, sent, socket, tick: ms => { clock += ms; tea.tickFights(); } };
}
const view = async (f, who = f.people[0]) => (await f.tea.playState('tofu', who.token)).tofu;
async function table(f, guests = f.people.slice(1)) {
  const invite = await f.tea.inviteGame(f.people[0].token, { key: 'tofu' });
  for (const guest of guests) await f.tea.respondGameInvite(guest.token, invite.id, true);
  return (await f.tea.startGameInvite(f.people[0].token, invite.id)).game;
}
// The finger of someone who always knows where to be.
function perfect(beats) {
  const run = R.start(beats), path = []; let target = 0;
  for (let n = 0; !run.done; n++) { const beat = run.beats[run.next]; if (beat && run.tick >= beat.at - beat.warn + 15) target = beat.safe; if (n % 2 === 0) path.push(R.round(target)); R.step(run, path.at(-1), END); }
  return R.pack(path);
}

test('a solo run is played again on the server, and only an improvement is kept', async () => {
  const f = await fixture(1), [me] = f.people;
  await assert.rejects(f.tea.startPlay('tofu', f.outsider.token), code('not_seated'));
  const run = await f.tea.startPlay('tofu', me.token), path = perfect(run.beats), before = f.db.version;
  await assert.rejects(f.tea.finishPlay('tofu', me.token, run.id, { path }), code('bad_run'), 'not in no time at all');
  await assert.rejects(f.tea.finishPlay('tofu', me.token, 'other', { path }), code('run_gone'));
  await assert.rejects(f.tea.finishPlay('tofu', f.outsider.token, run.id, { path }), code('run_gone'));
  f.tick(END / 60 * 1000 + 3000);
  await assert.rejects(f.tea.finishPlay('tofu', me.token, run.id, { path: path.slice(0, 200) }), code('bad_run'), 'half a run');
  await assert.rejects(f.tea.finishPlay('tofu', me.token, run.id, { path: 'zz' }), code('bad_run'));
  assert.equal(f.db.version, before, 'nothing is written while playing');
  const result = await f.tea.finishPlay('tofu', me.token, run.id, { path, left: 5 });
  assert.equal(result.outcome, 'home'); assert.ok(result.left > 99); assert.equal(result.record, true);
  const written = f.db.version;
  assert.deepEqual(await f.tea.finishPlay('tofu', me.token, run.id, { path }), result); assert.equal(f.db.version, written);
  // A worse one afterwards changes nothing.
  const again = await f.tea.startPlay('tofu', me.token); f.tick(60_000);
  const lost = await f.tea.finishPlay('tofu', me.token, again.id, { path: R.pack(Array(END / 2).fill(0)) });
  assert.equal(lost.outcome, 'dead'); assert.equal(lost.record, false); assert.equal(f.db.version, written);
  const board = await f.tea.playLeaderboard('tofu', me.token);
  assert.equal(board.solo.length, 1); assert.equal(board.solo[0].me, true); assert.ok(board.me.best > 99); assert.equal(JSON.stringify(board).includes(me.id), false);
});

test('one game at a time: tofu keeps out the brawl and the lift, and they keep out tofu', async () => {
  const f = await fixture(2), [one, two] = f.people;
  await f.tea.startPlay('tofu', one.token);
  await assert.rejects(f.tea.challengeFight(two.token, one.id), code('tofu_busy')); await assert.rejects(f.tea.startLift(one.token), code('tofu_busy'));
  await f.tea.quitPlay('tofu', one.token);
  await f.tea.startLift(one.token); await assert.rejects(f.tea.startPlay('tofu', one.token), code('lift_busy'));
});

test('the table takes turns with the knives, scores what is left, and writes the winner once', async () => {
  assert.deepEqual(LIMITS.tofu, [2, 8]);
  const f = await fixture(3); let game = await table(f);
  assert.equal(game.rounds, 3); assert.equal((await f.tea.publicState()).room.tables[2].activity.key, 'tofu');
  assert.equal(await view(f, f.outsider), null);
  const before = f.db.version, cooks = [];
  for (let round = 0; round < 3; round++) {
    game = await view(f); assert.equal(game.phase, 'ready'); cooks.push(game.cook);
    const cook = game.cook, [safe, hit] = game.players.filter(player => player.id !== cook).map(player => player.id);
    assert.throws(() => f.tea.playInput('tofu', cook, cook, { tool: 'cut', x: 0 }), code('tofu_wait'));
    f.tick(tofu.READY_MS); assert.equal((await view(f)).phase, 'play');
    assert.throws(() => f.tea.playInput('tofu', safe, safe, { tool: 'cut', x: 0 }), code('not_cook'));
    assert.throws(() => f.tea.playInput('tofu', cook, 'old-tab', { tool: 'cut', x: 0 }), code('not_controller'));
    f.tea.playInput('tofu', cook, cook, { tool: 'cut', x: 0, s: 0 });
    assert.throws(() => f.tea.playInput('tofu', cook, cook, { tool: 'cut', x: 3, s: 0 }), code('tofu_wait'));
    const [mark] = (await view(f)).hits; assert.equal(mark.landAt - mark.at, 800);
    f.tick(400); f.tea.playInput('tofu', safe, safe, { x: 9 });
    f.tick(400); f.tea.playInput('tofu', safe, safe, { hit: mark.id, x: 9 }); assert.equal((await view(f)).cuts.length, 0, 'waits for the other one');
    f.tea.playInput('tofu', hit, hit, { hit: mark.id, x: 0 });
    game = await view(f);
    assert.equal(game.players.find(player => player.id === safe).left, 100); assert.equal(game.players.find(player => player.id === hit).left, 50); assert.equal(game.cuts.length, 1);
    f.tick(tofu.ROUND_MS); game = await view(f);
    assert.equal(game.phase, 'show'); assert.deepEqual([safe, hit, cook].map(id => game.players.find(player => player.id === id).last), [100, 50, 25]);
    assert.equal(f.db.version, before, 'nothing is written while playing');
    f.tick(tofu.SHOW_MS);
  }
  assert.equal(new Set(cooks).size, 3);
  game = await view(f); assert.equal(game.status, 'finished'); assert.ok(game.result.winners.length);
  const board = await f.tea.playLeaderboard('tofu', f.people[0].token);
  assert.equal(board.table.length, game.result.winners.length); assert.equal(board.table[0].wins, 1);
  const written = f.db.version; f.tick(5000); await view(f); assert.equal(f.db.version, written);
  assert.equal((await f.tea.publicState()).room.tables[2].activity ?? null, null);
});

test('a block cannot jump out of the way, and silence does not save it', async () => {
  const f = await fixture(2); await table(f); f.tick(tofu.READY_MS);
  const { cook, players } = await view(f), block = players.find(player => player.id !== cook).id;
  // Still at the middle a moment before the blade, then claiming the far edge.
  f.tea.playInput('tofu', cook, cook, { tool: 'cut', x: 0, s: 0 }); f.tick(780); f.tea.playInput('tofu', block, block, { x: 0 }); f.tick(20);
  const [mark] = (await view(f)).hits; f.tea.playInput('tofu', block, block, { hit: mark.id, x: 11 });
  let game = await view(f); assert.ok(game.cuts.length === 1 || game.players.find(player => player.id === block).x < 11);
  const left = game.players.find(player => player.id === block).left;
  f.tick(1000); f.tea.playInput('tofu', block, block, { x: 0 }); f.tea.playInput('tofu', cook, cook, { tool: 'cut', x: 0, s: 0 }); f.tick(800 + tofu.GRACE_MS);
  game = await view(f); assert.equal(game.hits.length, 0); assert.ok(game.players.find(player => player.id === block).left < left + 1e-9);
});

test('the dicing grid spares only its lane; two of them and a slip end a block', () => {
  const row = tofu.create({ players: ['a', 'b'], names: { a: 'A', b: 'B' }, tableId: 't', at: 0, rng: () => 0 }), cook = tofu.cookOf(row), block = cook === 'a' ? 'b' : 'a';
  tofu.step(row, tofu.READY_MS); let at = tofu.READY_MS;
  tofu.strike(row, cook, { tool: 'grid', x: 6 }, at); const [grid] = row.hits;
  assert.ok(grid.lines.length > 4 && grid.lines.every(line => Math.abs(line.x - 6) >= R.SIDE));
  tofu.move(row, block, { x: 6 }, at + 900); tofu.move(row, block, { hit: grid.id, x: 6 }, at + 1100);
  assert.equal(row.players.find(player => player.id === block).left, 100);
  at += 12_100; tofu.strike(row, cook, { tool: 'grid', x: -11 }, at); tofu.step(row, at + 1100 + tofu.GRACE_MS);
  const after = row.players.find(player => player.id === block);
  assert.ok(after.left < 45); assert.ok(row.cuts.length === 1);
  for (const input of [{ tool: 'axe', x: 1 }, { tool: 'cut' }, { tool: 'cut', x: 'NaN' }]) assert.throws(() => tofu.strike(row, cook, input, at + 5000), code('bad_cut'));
});

test('leaving: the cook\'s round is dropped, the last one left ends the game', async () => {
  const f = await fixture(3); let game = await table(f); f.tick(tofu.READY_MS);
  const cook = f.people.find(person => person.id === game.cook), others = f.people.filter(person => person !== cook);
  await f.tea.quitPlay('tofu', cook.token); game = await view(f, others[0]);
  assert.equal(game.phase, 'show'); assert.equal(game.voided, true); assert.ok(game.players.every(player => player.score === 0));
  f.tick(tofu.SHOW_MS); game = await view(f, others[0]); assert.equal(game.phase, 'ready'); assert.ok(others.some(person => person.id === game.cook));
  // Losing the connection is forgiven for a while, then not.
  f.tea.disconnect(others[1].id, others[1].id); assert.equal((await view(f, others[0])).players.find(player => player.id === others[1].id).away, true);
  await f.tea.connect(others[1].token, f.socket(others[1].id)); assert.equal((await view(f, others[0])).players.every(player => !player.away), true);
  f.tea.disconnect(others[1].id, others[1].id); f.tick(tofu.AWAY_MS); game = await view(f, others[0]);
  assert.equal(game.status, 'finished'); assert.equal(game.result.reason, 'left'); assert.equal(game.result.winners.length, 0);
});

test('five or more play four rounds, and a restart calls the game off', () => {
  const players = ['a', 'b', 'c', 'd', 'e', 'f'], names = Object.fromEntries(players.map(id => [id, id])), row = tofu.create({ players, names, tableId: 't', at: 0 });
  assert.equal(row.cooks.length, 4); assert.equal(new Set(row.cooks).size, 4);
  assert.equal(tofu.finish(row, 'server_restart', 5), true); assert.equal(tofu.view(row, 5).result.winners.length, 0); assert.equal(tofu.finish(row, 'done', 6), false);
});
