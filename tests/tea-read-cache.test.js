const test = require('node:test'), assert = require('node:assert/strict');
const { MemoryFirestore } = require('./helpers/memory-firestore');
const { createReadCache, TTL_MS } = require('../features/tea/read-cache');
const { createTeaService, emptyRoom } = require('../features/tea/service');
const { createDonationService } = require('../features/donations/service');

// A database that counts document reads, the thing Firestore bills for.
function counting() {
  const db = new MemoryFirestore(), snapshot = db.snapshot.bind(db), stats = { reads: 0 };
  db.snapshot = path => { stats.reads++; return snapshot(path); };
  return { db, stats };
}
const room = cache => cache.collection('tea_rooms').doc('main');

test('a café document is read once until a café write touches it', async () => {
  const { db, stats } = counting(), cache = createReadCache(db);
  await db.collection('tea_rooms').doc('main').set({ n: 1 });
  for (let i = 0; i < 5; i++) assert.equal((await cache.read(room(cache))).data().n, 1);
  assert.equal(stats.reads, 1);
  await cache.runTransaction(async tx => { await tx.get(room(cache)); tx.update(room(cache), { n: 2 }); });
  assert.equal((await cache.read(room(cache))).data().n, 2);
});

test('callers get their own copy, other collections are never kept, and entries age out', async () => {
  let clock = 0;
  const { db, stats } = counting(), cache = createReadCache(db, { now: () => clock });
  await db.collection('tea_rooms').doc('main').set({ list: [1] });
  (await cache.read(room(cache))).data().list.push(2);
  assert.deepEqual((await cache.read(room(cache))).data().list, [1]);
  const profile = cache.collection('tea_profiles').doc('a');
  await cache.read(profile); await cache.read(profile);
  assert.equal(stats.reads, 3);
  await db.collection('tea_rooms').doc('main').set({ list: [9] }); // an edit from outside the app
  clock = TTL_MS;
  assert.deepEqual((await cache.read(room(cache))).data().list, [9]);
});

test('a read that was under way during a write is not remembered', async () => {
  const { db } = counting(), cache = createReadCache(db);
  await db.collection('tea_rooms').doc('main').set({ n: 1 });
  const ref = room(cache), get = ref.get.bind(ref);
  let release;
  const slow = { path: ref.path, async get() { const old = await get(); await new Promise(resolve => { release = resolve; }); return old; } };
  const reading = cache.read(slow);
  while (!release) await new Promise(resolve => setImmediate(resolve));
  await cache.runTransaction(async tx => { tx.set(ref, { n: 2 }); });
  release(); await reading;
  assert.equal((await cache.read(ref)).data().n, 2);
});

test('looking only becomes a real transaction when something has to be written', async () => {
  const { db, stats } = counting(), cache = createReadCache(db);
  await db.collection('tea_rooms').doc('main').set({ n: 1 });
  const bump = due => async tx => { const n = (await tx.get(room(cache))).data().n; if (due) tx.update(room(cache), { n: n + 1 }); return n; };
  await cache.peek(bump(false)); await cache.peek(bump(false));
  assert.equal(stats.reads, 1);
  await db.collection('tea_rooms').doc('main').set({ n: 5 }); // the remembered copy is now behind
  await cache.peek(bump(true));
  assert.equal((await cache.read(room(cache))).data().n, 6, 'the write was based on the database, not the remembered copy');
});

test('asking for the café again and again costs no reads', async () => {
  const { db, stats } = counting(), tea = createTeaService({ db, config: {} }), wallets = createDonationService({ db, config: {} });
  const player = await wallets.createWallet(); await tea.saveProfile(player.token, { nickname: 'An' });
  const seated = emptyRoom(); Object.assign(seated.tables[2].seats[0], { walletId: player.id, seatedAt: Date.now() });
  await db.collection('tea_rooms').doc('main').set(seated); tea.forgetReads();
  const poll = async () => { await tea.publicState(); await tea.fightState(player.token); await tea.cardState(player.token); await tea.tienLenState(player.token); await tea.classicCardState(player.token, 'poker'); await tea.tableGameState(player.token, 'quiz'); };
  await poll(); stats.reads = 0;
  await poll(); await poll();
  assert.equal(stats.reads, 0);
});
