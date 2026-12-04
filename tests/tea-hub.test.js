const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const { MemoryFirestore } = require('./helpers/memory-firestore');
const { inviteAllService } = require('./helpers/invite-all');
const { createTeaService, emptyRoom } = require('../features/tea/service');
const { createDonationService } = require('../features/donations/service');

function fixture() {
  let clock = Date.parse('2026-10-12T00:00:00Z');
  const db = new MemoryFirestore(), now = () => clock, tea = inviteAllService(db, createTeaService({ db, config: {}, now })), wallets = createDonationService({ db, config: {}, now }), events = [];
  tea.attachIO({ to(room) { return { emit(name, data) { events.push({ room, name, data }); } }; }, emit(name, data) { events.push({ name, data }); } });
  return { db, tea, wallets, events, tick(ms) { clock += ms; }, now };
}
async function guests(f, count = 2) {
  const players = [], room = emptyRoom();
  for (let n = 0; n < count; n++) {
    const player = await f.wallets.createWallet(); await f.tea.saveProfile(player.token, { nickname: 'Guest ' + n });
    Object.assign(room.tables[2].seats[n], { walletId: player.id, seatedAt: f.now() + n }); players.push(player);
  }
  room.tables[2].ownerId = players[0].id; await f.db.collection('tea_rooms').doc('main').set(room); f.tea.forgetReads(); f.events.length = 0; return players;
}
const req = () => crypto.randomUUID();
const activityOf = async f => (await f.tea.publicState()).room.tables[2].activity;

test('a table reports what it is playing and clears it when the game ends', async () => {
  const f = fixture(), [host] = await guests(f);
  assert.equal(await activityOf(f), null);
  const game = await f.tea.startTableGame(host.token, { key: 'xiangqi', requestId: req() });
  assert.deepEqual(await activityOf(f), { key: 'xiangqi', players: 2, names: ['Guest 0', 'Guest 1'] });
  assert.equal(f.events.filter(event => event.name === 'tea:state').length, 1, 'starting a game pushes one state update');
  await f.tea.tableGameState(host.token, 'xiangqi'); await f.tea.tableGameState(host.token, 'xiangqi');
  assert.equal(f.events.filter(event => event.name === 'tea:state').length, 1, 'polling an unchanged game does not broadcast');
  await f.tea.tableGameAction(host.token, { key: 'xiangqi', gameId: game.id, requestId: req(), round: 1, type: 'resign' });
  assert.equal(await activityOf(f), null);
  assert.equal(f.events.filter(event => event.name === 'tea:state').length, 2);
});

test('card games are tracked too', async () => {
  const f = fixture(), [host] = await guests(f);
  await f.tea.startTienLen(host.token, { requestId: req() });
  assert.deepEqual(await activityOf(f), { key: 'tienlen', players: 2, names: ['Guest 0', 'Guest 1'] });
});

test('activity expires after five quiet minutes and disappears when everyone has left', async () => {
  const f = fixture(), [host] = await guests(f);
  await f.tea.startTableGame(host.token, { key: 'memory', requestId: req() });
  assert.equal((await activityOf(f)).key, 'memory');
  f.tick(5 * 60_000 + 1000); assert.equal(await activityOf(f), null);
  await f.tea.tableGameState(host.token, 'memory'); assert.equal((await activityOf(f)).key, 'memory', 'a poll proves the game is still being watched');
  const room = (await f.db.collection('tea_rooms').doc('main').get()).data(); room.tables[2].seats[0].walletId = null; room.tables[2].seats[1].walletId = null; await f.db.collection('tea_rooms').doc('main').set(room); f.tea.forgetReads();
  assert.equal(await activityOf(f), null);
});

test('only the seated table sees its own game and other tables stay empty', async () => {
  const f = fixture(), [host] = await guests(f);
  await f.tea.startTableGame(host.token, { key: 'rps', requestId: req() });
  const tables = (await f.tea.publicState()).room.tables;
  assert.equal(tables.filter(table => table.activity).length, 1); assert.equal(tables[2].activity.key, 'rps');
});

const fakeSocket = name => ({ id: name, data: {}, rooms: new Set(), join(room) { this.rooms.add(room); }, leave(room) { this.rooms.delete(room); }, emit() {}, disconnect() {} });
const guestOf = async (f, player) => (await f.tea.publicState()).guests.find(guest => guest.walletId === player.id);

test('ranked results put a title and win streak on the people in the café, and reconnecting keeps them', async () => {
  const f = fixture(), [host, other] = await guests(f);
  await f.tea.connect(host.token, fakeSocket('a')); await f.tea.connect(other.token, fakeSocket('b'));
  assert.equal((await guestOf(f, host)).rank, null, 'no ranked game yet, nothing to show');
  const game = await f.tea.startTableGame(host.token, { key: 'xiangqi', requestId: req() });
  // Pretend four half-moves were played so the game is rated, then the host resigns.
  const row = f.db.rows.get('tea_social_games/' + game.tableId + '-xiangqi'); row.xq.history = Array.from({ length: 4 }, () => ({ f: 0, t: 0, p: 'p', c: '' })); f.db.version++;
  f.events.length = 0;
  await f.tea.tableGameAction(host.token, { key: 'xiangqi', gameId: game.id, requestId: req(), round: 1, type: 'resign' });
  assert.deepEqual((await guestOf(f, other)).rank, { tier: 1, streak: 1 });
  assert.deepEqual((await guestOf(f, host)).rank, { tier: 1, streak: 0 });
  assert.ok(f.events.some(event => event.name === 'tea:state'), 'the café is told');
  const before = f.events.length; await f.tea.tableGameState(other.token, 'xiangqi');
  assert.equal(f.events.length, before, 'asking again does not rebroadcast an unchanged rank');
  await f.tea.connect(other.token, fakeSocket('b2')); assert.deepEqual((await guestOf(f, other)).rank, { tier: 1, streak: 1 }, 'loaded from the saved rating on reconnect');
});


