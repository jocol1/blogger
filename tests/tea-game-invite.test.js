const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const { MemoryFirestore } = require('./helpers/memory-firestore');
const { createTeaService, emptyRoom } = require('../features/tea/service');
const { createDonationService } = require('../features/donations/service');

const fakeSocket = name => ({ id: name, data: {}, rooms: new Set(), join(room) { this.rooms.add(room); }, leave(room) { this.rooms.delete(room); }, emit() {}, disconnect() {} });

// `count` guests seated at table t3 (and online), plus no one else.
async function seated(count = 3) {
  let clock = Date.parse('2026-10-12T00:00:00Z');
  const db = new MemoryFirestore(), now = () => clock, tea = createTeaService({ db, config: {}, now }), wallets = createDonationService({ db, config: {}, now }), events = [];
  tea.attachIO({ to(room) { return { emit(name, data) { events.push({ room, name, data }); } }; }, emit() {} });
  const players = [], room = emptyRoom();
  for (let n = 0; n < count; n++) {
    const player = await wallets.createWallet(); await tea.saveProfile(player.token, { nickname: 'Guest ' + n });
    Object.assign(room.tables[2].seats[n], { walletId: player.id, seatedAt: now() + n }); players.push(player);
  }
  room.tables[2].ownerId = players[0]?.id || null; await db.collection('tea_rooms').doc('main').set(room); tea.forgetReads();
  for (const [index, player] of players.entries()) await tea.connect(player.token, fakeSocket('s' + index));
  events.length = 0;
  return { db, tea, wallets, players, events, tick(ms) { clock += ms; } };
}
const sent = (f, player, name) => f.events.filter(event => event.room === 'wallet:' + player.id && event.name === name);
const code = expected => error => error.code === expected;

test('everyone else at the table gets the invitation and only those who accept are dealt in', async () => {
  const f = await seated(3), [host, yes, no] = f.players;
  const invite = await f.tea.inviteGame(host.token, { key: 'tienlen' });
  assert.equal(invite.status, 'open'); assert.deepEqual(invite.invitees.map(guest => guest.status), ['pending', 'pending']);
  for (const player of [yes, no]) assert.equal(sent(f, player, 'tea:game-invite').length, 1, 'the invitation reaches their own screen');
  await assert.rejects(f.tea.startGameInvite(host.token, invite.id), code('need_players'));
  await f.tea.respondGameInvite(yes.token, invite.id, true);
  const after = await f.tea.respondGameInvite(no.token, invite.id, false);
  assert.deepEqual(after.invitees.map(guest => guest.status), ['accepted', 'declined']);
  assert.ok(sent(f, host, 'tea:game-invite-state').length >= 2, 'the inviter sees each answer');
  const { invite: started, game } = await f.tea.startGameInvite(host.token, invite.id);
  assert.equal(started.status, 'started'); assert.deepEqual(started.players, [host.id, yes.id]);
  assert.deepEqual(game.players.map(player => player.id).sort(), [host.id, yes.id].sort());
  assert.equal(game.players.some(player => player.bot), false);
  assert.equal(sent(f, yes, 'tea:game-invite-state').at(-1).data.status, 'started');
});

test('a guest who did not sit down first can invite, and Xiangqi takes the first one who accepted', async () => {
  const f = await seated(3), [first, host, second] = f.players;
  const invite = await f.tea.inviteGame(host.token, { key: 'xiangqi' });
  await f.tea.respondGameInvite(second.token, invite.id, true); f.tick(1000);
  await f.tea.respondGameInvite(first.token, invite.id, true);
  const { game } = await f.tea.startGameInvite(host.token, invite.id);
  assert.deepEqual(game.players.map(player => player.id), [host.id, second.id]);
  assert.equal((await f.tea.tableGameState(host.token, 'xiangqi')).game.myColor, 'red');
});

test('every table game can start from an accepted invitation', async () => {
  for (const key of ['xiangqi', 'tienlen']) {
    const f = await seated(2), [host, other] = f.players;
    const invite = await f.tea.inviteGame(host.token, { key });
    await f.tea.respondGameInvite(other.token, invite.id, true);
    const { game } = await f.tea.startGameInvite(host.token, invite.id);
    assert.equal(game.status, 'active', key); assert.equal(game.players.length, 2, key);
  }
});

test('nobody can be invited to a removed game', async () => {
  const f = await seated(2), [host] = f.players;
  for (const key of ['rps', 'memory', 'quiz', 'math', 'pattern', 'drawing', 'barista', 'color', 'baicao', 'poker'])
    await assert.rejects(f.tea.inviteGame(host.token, { key }), code('bad_game'), key);
});

test('only the right people can answer, start or cancel, and invitations expire', async () => {
  const f = await seated(3), [host, one, two] = f.players;
  const first = await f.tea.inviteGame(host.token, { key: 'tienlen' });
  await assert.rejects(f.tea.inviteGame(one.token, { key: 'tienlen' }), code('invite_pending'));
  await assert.rejects(f.tea.respondGameInvite(host.token, first.id, true), code('invite_not_yours'));
  await f.tea.respondGameInvite(one.token, first.id, true);
  await assert.rejects(f.tea.startGameInvite(one.token, first.id), code('invite_not_yours'));
  await assert.rejects(f.tea.cancelGameInvite(two.token, first.id), code('invite_not_yours'));
  f.tick(31_000);
  await assert.rejects(f.tea.respondGameInvite(two.token, first.id, true), code('invite_expired'));
  f.tick(100_000);
  await assert.rejects(f.tea.startGameInvite(host.token, first.id), code('invite_expired'));
  const second = await f.tea.inviteGame(host.token, { key: 'tienlen' });
  assert.equal((await f.tea.cancelGameInvite(host.token, second.id)).status, 'canceled');
  await assert.rejects(f.tea.respondGameInvite(one.token, second.id, true), code('invite_expired'));
});

test('standing up cancels your invitation or counts as a no', async () => {
  const f = await seated(3), [host, one, two] = f.players;
  const invite = await f.tea.inviteGame(host.token, { key: 'tienlen' });
  await f.tea.respondGameInvite(one.token, invite.id, true);
  await f.tea.leave(one.token);
  assert.deepEqual((await f.tea.currentGameInvite(host.token)).invite.invitees.map(guest => guest.status), ['declined', 'pending']);
  await f.tea.leave(host.token);
  assert.equal((await f.tea.currentGameInvite(two.token)).invite, null);
});

test('you need someone at your table, and the game must exist', async () => {
  const alone = await seated(1);
  await assert.rejects(alone.tea.inviteGame(alone.players[0].token, { key: 'tienlen' }), code('need_mates'));
  const f = await seated(2);
  await assert.rejects(f.tea.inviteGame(f.players[0].token, { key: 'brawl' }), code('bad_game'));
  const stranger = await f.wallets.createWallet(); await f.tea.saveProfile(stranger.token, { nickname: 'Stranger' });
  await assert.rejects(f.tea.inviteGame(stranger.token, { key: 'tienlen' }), code('not_seated'));
  const invite = await f.tea.inviteGame(f.players[0].token, { key: 'tienlen' });
  await assert.rejects(f.tea.respondGameInvite(stranger.token, invite.id, true), code('invite_not_yours'));
});

test('no invitation while the same game is already running', async () => {
  const f = await seated(2), [host, other] = f.players;
  const invite = await f.tea.inviteGame(host.token, { key: 'tienlen' });
  await f.tea.respondGameInvite(other.token, invite.id, true); await f.tea.startGameInvite(host.token, invite.id);
  await assert.rejects(f.tea.inviteGame(other.token, { key: 'tienlen' }), code('game_active'));
});

test('the old start routes cannot be used to skip the invitation or add a bot', async () => {
  const f = await seated(2), [host] = f.players, requestId = () => crypto.randomUUID();
  await assert.rejects(f.tea.startTableGame(host.token, { key: 'xiangqi', requestId: requestId() }), code('invite_required'));
  await assert.rejects(f.tea.startTienLen(host.token, { requestId: requestId() }), code('invite_required'));
  await assert.rejects(f.tea.startTableGame(host.token, { key: 'xiangqi', opponent: 'bot', requestId: requestId() }), code('bots_removed'));
  await assert.rejects(f.tea.startTienLen(host.token, { botCount: 3, requestId: requestId() }), code('bots_removed'));
});

test('the chip button can invite just one person at the table', async () => {
  const f = await seated(3), [host, picked, other] = f.players;
  const invite = await f.tea.inviteGame(host.token, { key: 'xiangqi', inviteeId: picked.id });
  assert.deepEqual(invite.invitees.map(guest => guest.id), [picked.id]);
  assert.equal(sent(f, other, 'tea:game-invite').length, 0);
  await assert.rejects(f.tea.inviteGame(host.token, { key: 'xiangqi', inviteeId: 'nobody' }), code('need_mates'));
});

test('only the people ticked are invited', async () => {
  const f = await seated(4), [host, first, second, skipped] = f.players;
  const invite = await f.tea.inviteGame(host.token, { key: 'tienlen', inviteeIds: [first.id, second.id, 'nobody'] });
  assert.deepEqual(invite.invitees.map(guest => guest.id), [first.id, second.id]);
  assert.equal(sent(f, skipped, 'tea:game-invite').length, 0);
  await assert.rejects(f.tea.respondGameInvite(skipped.token, invite.id, true), code('invite_not_yours'));
  await assert.rejects(f.tea.inviteGame(host.token, { key: 'tienlen', inviteeIds: [] }), code('need_mates'));
});

test('a running Tiến lên still blocks a new invitation after a different game was started', async () => {
  const f = await seated(2), [host, other] = f.players;
  for (const key of ['tienlen', 'xiangqi']) {
    const invite = await f.tea.inviteGame(host.token, { key });
    await f.tea.respondGameInvite(other.token, invite.id, true); await f.tea.startGameInvite(host.token, invite.id);
  }
  await assert.rejects(f.tea.inviteGame(other.token, { key: 'tienlen' }), code('game_active'));
});
