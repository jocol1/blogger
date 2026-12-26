// A café with people sitting together at one table, a clock that is moved by hand, and what was sent to whom.
const { MemoryFirestore } = require('./memory-firestore');
const { createDonationService } = require('../../features/donations/service');
const { createTeaService, emptyRoom } = require('../../features/tea/service');
const config = { bank: 'MB', account: 'test-account', accountName: 'TEST', webhookKey: 'test-secret' };

module.exports = async function teaTable(count, key) {
  let clock = 10_000; const db = new MemoryFirestore(), now = () => clock, sent = [];
  const tea = createTeaService({ db, config, now }), donations = createDonationService({ db, config, now, teaService: tea });
  const io = { to: rooms => ({ emit: (event, payload) => sent.push({ rooms: [].concat(rooms), event, payload }), get volatile() { return this; } }), emit() {} };
  tea.attachIO(io); tea.stopFightLoop();
  const people = [];
  for (let n = 0; n < count + 1; n++) { const wallet = await donations.createWallet(); await tea.saveProfile(wallet.token, { nickname: `Khách ${n}`, hair: 0, clothes: 0, shoes: 0 }); people.push(wallet); }
  const outsider = people.pop(), room = emptyRoom(); room.tables[2].ownerId = people[0].id;
  people.forEach((wallet, n) => Object.assign(room.tables[2].seats[n], { walletId: wallet.id, seatedAt: clock }));
  await db.collection('tea_rooms').doc('main').set(room); tea.forgetReads();
  const socket = id => ({ id, data: {}, handshake: { auth: { teaStones: 2 } }, join() {}, leave() {}, emit() {}, disconnect() {} });
  for (const wallet of [...people, outsider]) await tea.connect(wallet.token, socket(wallet.id));
  return {
    db, tea, people, outsider, now, sent, socket, tick: ms => { clock += ms; tea.tickFights(); },
    view: async (who = people[0]) => (await tea.playState(key, who.token))[key],
    async start(guests = people.slice(1)) {
      const invite = await tea.inviteGame(people[0].token, { key });
      for (const guest of guests) await tea.respondGameInvite(guest.token, invite.id, true);
      return (await tea.startGameInvite(people[0].token, invite.id)).game;
    },
  };
};
