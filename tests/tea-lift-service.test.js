const test = require('node:test');
const assert = require('node:assert/strict');
const { MemoryFirestore } = require('./helpers/memory-firestore');
const { createDonationService } = require('../features/donations/service');
const { createTeaService, emptyRoom } = require('../features/tea/service');
const lift = require('../features/tea/lift');

const config = { bank: 'MB', account: 'test-account', accountName: 'TEST', webhookKey: 'test-secret' };
const socket = id => ({ id, data: {}, join() {}, leave() {}, emit() {}, disconnect() {} });

async function fixture() {
  let clock = 10_000; const db = new MemoryFirestore(), now = () => clock;
  const tea = createTeaService({ db, config, now }), donations = createDonationService({ db, config, now, teaService: tea });
  const one = await donations.createWallet(), two = await donations.createWallet(), outsider = await donations.createWallet();
  for (const [index, wallet] of [one, two, outsider].entries()) await tea.saveProfile(wallet.token, { nickname: `Guard ${index}`, hair: 0, clothes: 0, shoes: 0 });
  const room = emptyRoom(); room.tables[0].ownerId = one.id;
  Object.assign(room.tables[0].seats[0], { walletId: one.id, seatedAt: clock });
  Object.assign(room.tables[0].seats[1], { walletId: two.id, seatedAt: clock });
  await db.collection('tea_rooms').doc('main').set(room);
  await tea.connect(one.token, socket('one')); await tea.connect(two.token, socket('two')); await tea.connect(outsider.token, socket('outsider'));
  const tick = ms => { clock += ms; tea.tickFights(); };
  return { db, tea, one, two, outsider, now, tick };
}
const view = async (f, who = f.one) => (await f.tea.liftState(who.token)).lift;
const scoreOf = async (f, id) => (await f.db.collection('tea_lift_scores').doc(id).get()).data();

// Presses Close as soon as the last person who belongs has arrived, until the night is over.
async function playOut(f, players, pick) {
  for (let guard = 0; guard < 60; guard++) {
    let now = await view(f);
    if (now.status !== 'active') return now;
    if (now.phase !== 'open') { f.tick(now.phaseUntil - f.now()); continue; }
    const at = pick(now);
    f.tick(Math.max(0, at - f.now()));
    now = await view(f);
    if (now.status !== 'active' || now.phase !== 'open') continue;
    for (const [wallet, socketId] of players) f.tea.voteLift(wallet.id, socketId, { choice: 'close', round: now.round });
  }
  throw new Error('the night never ended');
}

test('one seated guest works a whole shift; scores are written once, at the end', async () => {
  const f = await fixture();
  await assert.rejects(f.tea.startLift(f.outsider.token), error => error.code === 'not_seated');
  const started = await f.tea.startLift(f.one.token);
  assert.equal(started.mode, 'solo'); assert.equal(started.phase, 'brief');
  await assert.rejects(f.tea.startLift(f.one.token), error => error.code === 'lift_busy');
  const before = f.db.version;
  f.tick(lift.BRIEF_MS);
  assert.equal((await view(f)).phase, 'open');
  assert.equal(f.db.version, before, 'playing writes nothing');
  // Closing at once leaves everyone behind, which is safe for one round only.
  f.tea.voteLift(f.one.id, 'one', { choice: 'close', round: 0 });
  assert.equal((await view(f)).phase, 'travel');
  assert.throws(() => f.tea.voteLift(f.one.id, 'old-tab', { choice: 'close', round: 0 }), error => error.code === 'not_controller');
  assert.equal((await view(f)).saved, 0);
});

test('dying records the night once and breaks the streak', async () => {
  const f = await fixture();
  await f.tea.startLift(f.one.token); f.tick(lift.BRIEF_MS);
  for (let guard = 0; guard < 40 && (await view(f)).status === 'active'; guard++) f.tick(2000); // never press anything
  const end = await view(f);
  assert.equal(end.result.outcome, 'dead');
  assert.ok([...lift.RESIDENTS, ...lift.MONSTERS].includes(end.result.killer));
  assert.ok([...lift.KILLS, 'rush'].includes(end.result.kill));
  const score = await scoreOf(f, f.one.id);
  assert.equal(score.nights, 1); assert.equal(score.soloStreak, 0); assert.equal(score.soloBest, end.result.saved);
  const written = f.db.version; f.tick(5000); await view(f);
  assert.equal(f.db.version, written);
});

test('the invited table shares one lift, votes on the door and is ranked as a table', async () => {
  const f = await fixture();
  const invite = await f.tea.inviteGame(f.one.token, { key: 'lift' });
  await f.tea.respondGameInvite(f.two.token, invite.id, true);
  const { game } = await f.tea.startGameInvite(f.one.token, invite.id);
  assert.equal(game.mode, 'table'); assert.equal(game.need, 2); assert.equal(game.players.length, 2);
  assert.equal((await f.tea.publicState()).room.tables[0].activity.key, 'lift');
  assert.equal(await view(f, f.outsider), null, 'another table sees nothing');
  f.tick(lift.BRIEF_MS);
  f.tea.voteLift(f.one.id, 'one', { choice: 'close', round: 0 });
  assert.equal((await view(f)).phase, 'open', 'one vote of two is not enough');
  assert.throws(() => f.tea.voteLift(f.outsider.id, 'outsider', { choice: 'close', round: 0 }), error => error.code === 'not_on_shift');
  f.tea.voteLift(f.two.id, 'two', { choice: 'close', round: 0 });
  assert.equal((await view(f)).phase, 'travel');
  const perfect = current => {
    const last = Math.max(...current.people.filter(person => person.look === 'normal').map(person => person.arriveAt), current.openAt);
    return last + 10;
  };
  const end = await playOut(f, [[f.one, 'one'], [f.two, 'two']], perfect);
  assert.equal(end.status, 'finished');
  const score = await scoreOf(f, f.two.id);
  assert.equal(score.nights, 1); assert.equal(score.tableBest, end.result.saved);
  assert.equal((await f.tea.publicState()).room.tables[0].activity, null);
  const board = await f.tea.liftLeaderboard(f.two.token);
  assert.equal(board.solo.length, 0);
  if (end.result.saved) assert.ok(board.table.some(entry => entry.me));
});

test('dropping the connection freezes a solo night and reconnecting resumes it', async () => {
  const f = await fixture();
  await f.tea.startLift(f.one.token); f.tick(lift.BRIEF_MS);
  f.tea.disconnect(f.one.id, 'one'); f.tick(20_000);
  const ready = await f.tea.connect(f.one.token, socket('one-again'));
  assert.equal(ready.lift.status, 'active'); assert.equal(ready.lift.paused, false); assert.equal(ready.lift.round, 0);
  assert.ok(ready.lift.people[0].arriveAt > f.now());
});

test('standing up leaves the shift, and nobody can be in a brawl and a shift at once', async () => {
  const f = await fixture();
  await f.tea.startLift(f.one.token);
  await assert.rejects(f.tea.challengeFight(f.two.token, f.one.id), error => error.code === 'lift_busy');
  await f.tea.leave(f.one.token);
  assert.equal((await view(f)).result.outcome, 'canceled');
  assert.equal(await scoreOf(f, f.one.id), undefined, 'a canceled night is not scored');
});
