const crypto = require('node:crypto');
const { createFarm } = require('./farm');
const { createTableGames } = require('./table-games');
const { createGameInvites } = require('./game-invites');
const { createReadCache } = require('./read-cache');
const { createTv, lookupYouTube } = require('./tv');
const { createTienLen } = require('./tienlen');
const brawl = require('./brawl');
const { TeaNetwork } = require('../../public/tea/network');
const lift = require('./lift');
const liftScores = require('./lift-scores');
const { createArcade } = require('./arcade');
const ARCADE = [require('./tofu-service'), require('./nuts-service'), require('./chopsticks-service'), require('./downhill-service'), require('./stones-service'), require('./bombs-service'), require('./traps-service'), require('./pearls-service'), require('./puff-service')];
const {applyMovement}=require('./movement');

const ROOM_ID = 'main';
const MAX_GUESTS = 32;
const CHAT_LIMIT = 500;
const MAX_BALANCE = 9_999_999;
const MENU = require('../../public/tea/menu');
const MENU_DEFAULTS = Object.fromEntries(Object.entries(MENU).map(([kind,item])=>[kind,item.price]));
const hash = value => crypto.createHash('sha256').update(String(value)).digest('hex');
const iso = value => new Date(value).toISOString();
const cleanRequestId = value => typeof value === 'string' && /^[a-zA-Z0-9-]{12,80}$/.test(value) ? value : null;

class TeaError extends Error {
  constructor(status, message, code = 'tea_error') { super(message); this.status = status; this.code = code; }
}

const { TABLES, blocked } = require('../../public/tea/world');

function emptyRoom() {
  return {
    id: ROOM_ID,
    layoutVersion: 2,
    tables: TABLES.map(table => ({ ...table, ownerId: null, seats: table.seats.map(seat => ({ ...seat, walletId: null, seatedAt: null })) })),
    updatedAt: iso(Date.now()),
  };
}

function cleanProfile(input) {
  const nickname = String(input?.nickname || '').replace(/[\p{Cc}\p{Cf}]/gu, '').trim();
  if (nickname.length < 2 || nickname.length > 24) throw new TeaError(400, 'Nickname must be 2–24 characters.', 'bad_nickname');
  const valid = (value, max) => Number.isInteger(value) && value >= 0 && value < max ? value : 0;
  return { nickname, hair: valid(input?.hair, 8), clothes: valid(input?.clothes, 8), shoes: valid(input?.shoes, 6), language: input?.language === 'en' ? 'en' : 'vi' };
}

function createTeaService({ db: store, config, now = () => Date.now(), youtube = lookupYouTube }) {
  // Everything the café reads and writes goes through the cache (see read-cache.js).
  const db = store ? createReadCache(store, { now }) : store;
  const farm = db ? createFarm({ db, now }) : null;
  const tableGames=db?createTableGames({db,now}):null;
  const tienLen = db ? createTienLen({ db, now, tableIds: TABLES.map(table => table.id) }) : null;
  const col = name => db?.collection(name);
  const rooms = () => col('tea_rooms');
  const profiles = () => col('tea_profiles');
  const wallets = () => col('game_wallets');
  const walletTokens = () => col('game_wallet_tokens');
  const orders = () => col('tea_orders');
  const orderAttempts = () => col('tea_order_attempts');
  const items = () => col('tea_items');
  const consumeAttempts = () => col('tea_consume_attempts');
  const messages = () => col('tea_messages');
  const settings = () => col('tea_settings').doc('menu');
  const presence = new Map();
  const sockets = new Map();
  // Cached older pages keep the original protocol until everyone at the table refreshes.
  function networkReady(row) {
    const capable = id => !presence.get(id)?.connected || sockets.get(id)?.handshake?.auth?.teaNetwork === 1;
    return row.players.every(p => capable(typeof p === 'string' ? p : p.id)) &&
      [...presence].every(([id,p]) => !p.connected || p.tableId !== row.tableId || capable(id));
  }
  const chatRate = new Map();
  const socialRate = new Map();
  const seatRequests = new Map();
  const fights = new Map();
  const lifts = new Map(), liftRates = new Map();
  // What each table is playing right now, shown on the table in the café and in the table lobby.
  // In memory like presence: the app runs as one process and a restart cancels every game anyway.
  const tableActivity = new Map(), activitySeen = new Map(), ACTIVITY_TTL = 5 * 60_000;
  function liveActivity(table) {
    const row = tableActivity.get(table.id);
    if (!row || now() - (activitySeen.get(table.id) || 0) > ACTIVITY_TTL || !table.seats.some(seat => seat.walletId)) return null;
    return row;
  }
  // A finished ranked game carries each player's new title and streak; mirror it onto the people in the café.
  async function noteRank(result) {
    const game = result && result.game !== undefined ? result.game : result;
    if (game?.key !== 'xiangqi' || !game.ratingChange) return;
    let changed = false;
    for (const [walletId, change] of Object.entries(game.ratingChange)) {
      const player = presence.get(walletId), next = { tier: change.tier, streak: change.streak };
      if (player && JSON.stringify(player.rank || null) !== JSON.stringify(next)) { player.rank = next; changed = true; }
    }
    if (changed) io?.emit('tea:state', await service.publicState());
  }
  async function noteActivity(key, result) {
    const game = result && result.game !== undefined ? result.game : result, tableId = game?.tableId || result?.tableId;
    if (!game || !tableId || !game.status) return;
    const before = JSON.stringify(tableActivity.get(tableId) || null), humans = (game.players || []).filter(player => !player.bot);
    if (game.status === 'active') { tableActivity.set(tableId, { key, players: humans.length, names: humans.map(player => player.name).filter(Boolean).slice(0, 3) }); activitySeen.set(tableId, now()); }
    else if (tableActivity.get(tableId)?.key === key) { tableActivity.delete(tableId); activitySeen.delete(tableId); }
    if (before !== JSON.stringify(tableActivity.get(tableId) || null)) io?.emit('tea:state', await service.publicState());
  }
  // Every table game starts from an accepted invitation (see game-invites.js).
  const invites = createGameInvites({
    now, limit: walletId => socialLimit(walletId),
    fail: (status, message, code) => { throw new TeaError(status, message, code); },
    tableFor: async walletId => { const snapshot = await db.read(rooms().doc(ROOM_ID)); return (snapshot.exists && tableForWallet(snapshot.data(), walletId)?.table) || null; },
    isConnected: walletId => Boolean(presence.get(walletId)?.connected),
    nameOf: walletId => presence.get(walletId)?.nickname || 'Guest',
    // The same game already being played at this table.
    isRunning: async (tableId, key) => tableActivity.get(tableId)?.key === key ||
      (key === 'tienlen' && (await db.collection('tea_tienlen_games').doc(tableId).get()).data()?.status === 'active'),
    send: (walletId, event, payload) => io?.to(`wallet:${walletId}`).emit(event, payload),
    start: async (walletId, key, requestId, players) => {
      const input = { key, requestId };
      if (key === 'lift') return startLift(walletId, players);
      if (arcade.has(key)) return arcade.get(key).startTable(players);
      let result;
      if (key === 'tienlen') result = await tienLen.start(walletId, input, { players });
      else { result = await tableGames.start(walletId, input, { players }); io?.to(`table:${result.tableId}`).emit('tea:table-game', { key }); }
      await noteActivity(key, result).catch(() => {});
      return result;
    },
  });
  const tv = createTv({
    now, lookup: youtube, playerOf: walletId => presence.get(walletId),
    fail: (status, message, code) => { throw new TeaError(status, message, code); },
    publish: payload => io?.emit('tea:tv', payload),
  });
  const arcade = new Map(ARCADE.map(game => [game.key, createArcade({
    ...game, db, now, noteActivity, networkReady,
    versionFor: players => players.every(id => sockets.get(id)?.handshake?.auth?.teaStones === 2) ? 2 : 1,
    tableFor: async walletId => { const snapshot = await db.read(rooms().doc(ROOM_ID)); return (snapshot.exists && tableForWallet(snapshot.data(), walletId)?.table) || null; },
    busy: walletId => {
      if (fightFor(walletId)) throw new TeaError(409, 'Finish the brawl first.', 'fight_busy');
      if (liftFor(walletId)) throw new TeaError(409, 'A night shift is already running.', 'lift_busy');
      notInArcade([walletId], game.key);
    },
    nameOf: walletId => presence.get(walletId)?.nickname || 'Guest', isConnected: walletId => Boolean(presence.get(walletId)?.connected),
    isController: (walletId, socketId) => Boolean(presence.get(walletId)?.connected && presence.get(walletId).socketId === socketId && sockets.get(walletId)?.id === socketId),
    emit: (rooms, event, payload, volatile) => { const to = io?.to(rooms); (volatile && to?.volatile || to)?.emit(event, payload); },
  })]));
  function notInArcade(ids, except) { for (const [key, game] of arcade) if (key !== except && ids.some(id => game.playing(id))) throw new TeaError(409, 'One of you is in another game.', `${key}_busy`); }
  const inArcade = async (key, token) => { const walletId = await walletIdFor(token), game = arcade.get(key); if (!game) throw new TeaError(404, 'No such game.', 'no_game'); return { walletId, game }; };
  const fightInputRates = new Map();
  let io = null;
  let fightTimer = null;

  const paymentReady = () => Boolean(db && config?.bank && config?.account && config?.accountName && config?.webhookKey);
  const requireDb = () => { if (!db) throw new TeaError(503, 'The café is temporarily unavailable.', 'storage_unavailable'); };
  const walletByToken = new Map(), WALLET_TTL_MS = 10 * 60_000;
  async function walletIdFor(token) {
    requireDb();
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new TeaError(401, 'Invalid wallet backup code.', 'bad_wallet');
    // A backup code never moves to another wallet, so it is looked up once in a while, not on every request.
    const key = hash(token), known = walletByToken.get(key);
    if (known && now() - known.at < WALLET_TTL_MS) return known.walletId;
    const mapping = await walletTokens().doc(key).get();
    if (!mapping.exists) throw new TeaError(401, 'Wallet not found.', 'wallet_not_found');
    if (walletByToken.size >= 5000) walletByToken.clear();
    walletByToken.set(key, { walletId: mapping.data().walletId, at: now() });
    return mapping.data().walletId;
  }
  async function ensureRoom(tx) {
    const ref = rooms().doc(ROOM_ID);
    const snapshot = await tx.get(ref);
    const stored = snapshot.exists ? snapshot.data() : null;
    return { ref, row: stored?.layoutVersion === 2 ? stored : emptyRoom(), exists: snapshot.exists };
  }
  function tableBySeat(room, seatId) {
    for (const table of room.tables || []) { const seat = table.seats.find(value => value.id === seatId); if (seat) return { table, seat }; }
    return null;
  }
  function tableForWallet(room, walletId) {
    for (const table of room.tables || []) { const seat = table.seats.find(value => value.walletId === walletId); if (seat) return { table, seat }; }
    return null;
  }
  function publicRoom(room) {
    return { ...room, tables: room.tables.map(({ inviteHash, invited, locked, ...table }) => table) };
  }
  const requestView = row => ({ id: row.id, requesterId: row.requesterId, requesterName: row.requesterName, tableId: row.tableId, seatId: row.seatId, status: row.status, expiresAt: row.expiresAt });
  function socialLimit(walletId) { const recent=(socialRate.get(walletId)||[]).filter(at=>now()-at<30_000); if(recent.length>=4)throw new TeaError(429,'Give people a moment before asking again.','social_rate'); recent.push(now());socialRate.set(walletId,recent); }
  function fightFor(walletId) { return [...fights.values()].find(row => row.players.includes(walletId) && ['pending', 'active'].includes(resolveFight(row).status)) || null; }
  function recentFightFor(walletId) { return fightFor(walletId) || [...fights.values()].reverse().find(row => row.players.includes(walletId) && row.finishedAt && now() - row.finishedAt <= 60_000) || null; }
  function fightView(row) { return brawl.view(row, now()); }
  const fightStreams = new WeakMap();
  function emitFight(row, attackerId = null) {
    if (!networkReady(row)) {
      fightStreams.delete(row);
      io?.to(row.players.map(id => `wallet:${id}`)).emit('tea:fight-state', { fight: fightView(row), attackerId });
      return;
    }
    if (!fightStreams.has(row)) fightStreams.set(row, TeaNetwork.sender());
    const packet = fightStreams.get(row)(fightView(row), now());
    const to = io?.to(row.players.map(id => `wallet:${id}`));
    if (packet.full) to?.emit('tea:fight-state', { fight: packet.full, attackerId });
    else to?.emit('tea:fight-patch', { patch: packet.patch, attackerId });
  }
  function finishFight(row, reason, winnerId = null) {
    if (brawl.finish(row, reason, winnerId, now())) emitFight(row);
    return row;
  }
  function resolveFight(row) {
    if (brawl.step(row, now())) emitFight(row);
    return row;
  }
  // The night-shift lift: the rules live in lift.js, here is who may play and who gets told.
  function liftFor(walletId) { return [...lifts.values()].find(row => row.status === 'active' && row.voters.has(walletId)) || null; }
  function liftToShow(walletId, tableId) {
    const all = [...lifts.values()].reverse();
    return liftFor(walletId) || all.find(row => row.status === 'active' && row.mode === 'table' && row.tableId === tableId) ||
      all.find(row => row.players.includes(walletId) && row.finishedAt && now() - row.finishedAt <= 60_000) || null;
  }
  const liftView = row => lift.view(row, now());
  // Sends the change out and, the first time a night is over, writes the scores and clears the table's live tag.
  function afterLift(row, changed) {
    if (!row || !changed) return;
    const seats = row.players.map(id => `wallet:${id}`);
    io?.to(row.mode === 'table' ? [...seats, `table:${row.tableId}`] : seats).emit('tea:lift-state', { lift: liftView(row) });
    if (row.status !== 'finished' || row.finishedAt) return;
    row.finishedAt = now();
    row.recording = liftScores.record(db, row, now()).catch(error => console.error('Lift score was not saved:', error.code || error.message));
    if (row.mode === 'table') noteActivity('lift', { tableId: row.tableId, status: 'finished', players: [] }).catch(() => {});
  }
  async function startLift(walletId, players) {
    const snapshot = await db.read(rooms().doc(ROOM_ID));
    const room = snapshot.exists ? snapshot.data() : emptyRoom(), mine = tableForWallet(room, walletId);
    if (!mine) throw new TeaError(409, 'Sit at a table to play.', 'not_seated');
    for (const id of players) {
      if (tableForWallet(room, id)?.table.id !== mine.table.id || !presence.get(id)?.connected) throw new TeaError(409, 'Someone left the table.', 'player_left');
      if (liftFor(id)) throw new TeaError(409, 'A night shift is already running.', 'lift_busy');
      if (fightFor(id)) throw new TeaError(409, 'Finish the brawl first.', 'fight_busy');
      notInArcade([id]);
    }
    if (players.length > 1 && [...lifts.values()].some(row => row.status === 'active' && row.mode === 'table' && row.tableId === mine.table.id)) throw new TeaError(409, 'Your table is already on a shift.', 'lift_busy');
    const names = Object.fromEntries(players.map(id => [id, presence.get(id).nickname || 'Guest']));
    const row = lift.create({ players, names, tableId: mine.table.id, at: now() });
    lifts.set(row.id, row); afterLift(row, true);
    if (row.mode === 'table') await noteActivity('lift', { tableId: row.tableId, status: 'active', players: players.map(id => ({ name: names[id] })) }).catch(() => {});
    return liftView(row);
  }
  async function menu() {
    requireDb();
    const snapshot = await settings().get();
    return { ...MENU_DEFAULTS, updatedAt: iso(now()), ...(snapshot.exists ? snapshot.data() : {}) };
  }
  async function profileFor(walletId) {
    const snapshot = await profiles().doc(walletId).get();
    return snapshot.exists ? snapshot.data() : null;
  }
  async function activeItem(walletId) {
    const profile = await profileFor(walletId);
    const ids = profile?.activeItemIds?.length ? profile.activeItemIds : profile?.activeItemId ? [profile.activeItemId] : [];
    for (const id of ids) { const snapshot = await items().doc(id).get(); if (snapshot.exists && snapshot.data().status !== 'finished') return snapshot.data(); }
    return null;
  }
  async function prepareDelivery(walletId) {
    const at = now();
    let changed = false;
    const result = await db.runTransaction(async tx => {
      changed = false;
      const profileRef = profiles().doc(walletId);
      const profileSnapshot = await tx.get(profileRef);
      if (!profileSnapshot.exists) return null;
      const activeIds = profileSnapshot.data().activeItemIds?.length ? profileSnapshot.data().activeItemIds : profileSnapshot.data().activeItemId ? [profileSnapshot.data().activeItemId] : [];
      if (!activeIds.length) return null;
      const roomSnapshot = await tx.get(rooms().doc(ROOM_ID));
      const itemRef = items().doc(activeIds[0]);
      const itemSnapshot = await tx.get(itemRef);
      if (!roomSnapshot.exists || !itemSnapshot.exists) return null;
      const seat = tableForWallet(roomSnapshot.data(), walletId);
      const item = itemSnapshot.data();
      if (!seat || !['waiting', 'delivering'].includes(item.status)) return item;
      if (item.status === 'delivering' && item.deliverAt > at) return item;
      if (item.status === 'delivering' && item.deliverAt <= at) {
        const served = { ...item, status: 'served', tableId: seat.table.id, servedAt: iso(at), updatedAt: iso(at) };
        tx.update(itemRef, served); changed = true;
        return served;
      }
      const delivering = { ...item, status: 'delivering', tableId: seat.table.id, deliverAt: at + 2200, updatedAt: iso(at) };
      tx.update(itemRef, delivering); changed = true;
      return delivering;
    });
    // Only news is pushed: the page answers a push by asking again, which would otherwise never stop.
    if (result && changed) io?.to(`wallet:${walletId}`).emit('tea:item', result);
    return result;
  }
  function orderView(row) {
    return { id: row.id, code: row.code, kind: row.kind, price: row.price, paidAmount: row.paidAmount, remaining: Math.max(0, row.price - row.paidAmount), status: row.status, qrUrl: row.qrUrl, createdAt: row.createdAt };
  }

  const service = {
    config, TABLES, paymentReady,
    menu,
    attachIO(value) {
      io = value; tienLen?.attachIO(value);
      if (!fightTimer) { fightTimer = setInterval(() => service.tickFights(), 50); fightTimer.unref?.(); }
    },
    stopFightLoop() { if (fightTimer) clearInterval(fightTimer); fightTimer = null; },
    tickFights() {
      for (const [id, row] of fights) { resolveFight(row); if (row.finishedAt && now() - row.finishedAt > 60_000) fights.delete(id); }
      for (const [id, row] of lifts) { afterLift(row, lift.step(row, now())); if (row.finishedAt && now() - row.finishedAt > 60_000) lifts.delete(id); }
      for (const game of arcade.values()) game.tick();
    },
    // The small games (arcade.js), by key.
    async startPlay(key, token, options) { const { walletId, game } = await inArcade(key, token); return game.startSolo(walletId, options); },
    async finishPlay(key, token, id, input) { const { walletId, game } = await inArcade(key, token); return game.finishSolo(walletId, id, input); },
    async playState(key, token) { const { walletId, game } = await inArcade(key, token); return { [key]: game.state(walletId, presence.get(walletId)?.tableId) }; },
    async quitPlay(key, token) { const { walletId, game } = await inArcade(key, token); return { [key]: await game.quit(walletId) }; },
    async playLeaderboard(key, token) { const { walletId, game } = await inArcade(key, token); return game.leaderboard(walletId); },
    playInput: (key, walletId, socketId, input) => arcade.get(key).input(walletId, socketId, input),
    arcadeKeys: [...arcade.keys()],
    async startLift(token) { const walletId = await walletIdFor(token); return startLift(walletId, [walletId]); },
    async liftState(token) {
      const walletId = await walletIdFor(token), row = liftToShow(walletId, presence.get(walletId)?.tableId);
      if (row) { afterLift(row, lift.step(row, now())); await row.recording; }
      return { lift: liftView(row) };
    },
    async quitLift(token) {
      const walletId = await walletIdFor(token), row = liftFor(walletId);
      if (row) { afterLift(row, lift.leave(row, walletId, now())); await row.recording; }
      return { lift: liftView(row) };
    },
    voteLift(walletId, socketId, input) {
      const player = presence.get(walletId);
      if (!player?.connected || player.socketId !== socketId || sockets.get(walletId)?.id !== socketId) throw new TeaError(403, 'Only the current tab can run the lift.', 'not_controller');
      const at = now();
      let rate = liftRates.get(socketId);
      if (!rate || at - rate.startsAt >= 1000) { rate = { startsAt: at, count: 0 }; liftRates.set(socketId, rate); }
      if (++rate.count > 10) throw new TeaError(429, 'Easy on the button.', 'lift_rate');
      const row = liftFor(walletId), version = row?.version;
      try { lift.vote(row, walletId, input, at); } finally { afterLift(row, row && row.version !== version); }
      return liftView(row);
    },
    async liftLeaderboard(token) { return liftScores.leaderboard(db, await walletIdFor(token)); },
    walletIdFor,
    // For tests that edit the database behind the service's back.
    forgetReads: () => db?.forgetAll(),
    presenceOf: walletId => presence.get(walletId) || null,
    async tvState(token) { await walletIdFor(token); return tv.view(); },
    async playTv(token, input) { return tv.play(await walletIdFor(token), input); },
    async stopTv(token) { return tv.stop(await walletIdFor(token)); },
    async tvDuration(token, input) { return tv.report(await walletIdFor(token), input); },
    adminTv: () => tv.view(),
    adminStopTv: () => tv.adminStop(),
    async farmState(token) { const walletId = await walletIdFor(token); return farm.read(walletId); },
    async farmAction(token, input) { const walletId = await walletIdFor(token); return farm.action(walletId, input); },
    async enterFarm(token) {
      const walletId = await walletIdFor(token);
      if (!await profileFor(walletId)) throw new TeaError(409, 'Create your character first.', 'profile_required');
      const state = await farm.read(walletId);
      await service.leaveByWallet(walletId, 'map_changed');
      const socket = sockets.get(walletId);
      if (socket) { socket.emit('tea:map-changed'); socket.disconnect(true); }
      sockets.delete(walletId); presence.delete(walletId);
      io?.emit('tea:state', await service.publicState());
      return state;
    },
    async profile(token) { const walletId = await walletIdFor(token); return { walletId, profile: await profileFor(walletId) }; },
    async saveProfile(token, input) {
      const walletId = await walletIdFor(token); const clean = cleanProfile(input); const at = iso(now());
      await db.runTransaction(async tx => {
        const ref = profiles().doc(walletId); const snapshot = await tx.get(ref);
        tx.set(ref, { ...(snapshot.exists ? snapshot.data() : {}), ...clean, walletId, createdAt: snapshot.exists ? snapshot.data().createdAt : at, updatedAt: at, activeItemId: snapshot.exists ? snapshot.data().activeItemId || null : null, activeItemIds: snapshot.exists ? snapshot.data().activeItemIds || (snapshot.data().activeItemId ? [snapshot.data().activeItemId] : []) : [], pendingOrderCode: snapshot.exists ? snapshot.data().pendingOrderCode || null : null });
      });
      const live = presence.get(walletId); if (live) Object.assign(live, clean);
      io?.emit('tea:state', await service.publicState());
      return { walletId, profile: await profileFor(walletId) };
    },
    async publicState() {
      requireDb(); const roomSnapshot = await db.read(rooms().doc(ROOM_ID)); const stored = roomSnapshot.exists ? roomSnapshot.data() : null; const room = stored?.layoutVersion === 2 ? stored : emptyRoom();
      const shown = publicRoom(room); shown.tables = shown.tables.map(table => ({ ...table, activity: liveActivity(table) }));
      return { room: shown, guests: [...presence.values()].map(({ walletId, nickname, hair, clothes, shoes, x, y, facing, connected, tableId, seatId, rank }) => ({ walletId, nickname, hair, clothes, shoes, x, y, facing, connected, tableId, seatId, rank: rank || null })), maxGuests: MAX_GUESTS, serverNow: now() };
    },
    async connect(token, socket) {
      const walletId = await walletIdFor(token); const profile = await profileFor(walletId);
      if (!profile) throw new TeaError(409, 'Create your character first.', 'profile_required');
      if (!presence.has(walletId) && presence.size >= MAX_GUESTS) throw new TeaError(409, 'The café is full. Please try again soon.', 'cafe_full');
      const old = sockets.get(walletId); if (old && old.id !== socket.id) old.emit('tea:replaced'); old?.disconnect(true); if (old) fightInputRates.delete(old.id);
      const current = presence.get(walletId) || { walletId, x: 90 + Math.random() * 100, y: 560, tableId: null, seatId: null };
      Object.assign(current, profile, {walletId, connected: true, socketId: socket.id, disconnectedAt: null,moveProtocol:0,moveSeq:0,moveBudget:0,moveAt:now()}); presence.set(walletId, current); sockets.set(walletId, socket); current.rank = await tableGames.rank(walletId).catch(() => null);
      socket.join(`wallet:${walletId}`); socket.data.walletId = walletId;
      const roomSnapshot = await db.read(rooms().doc(ROOM_ID)); const room = roomSnapshot.exists && roomSnapshot.data()?.layoutVersion === 2 ? roomSnapshot.data() : emptyRoom(); const seated = tableForWallet(room, walletId);
      if (seated) { Object.assign(current, { tableId: seated.table.id, seatId: seated.seat.id, x: seated.seat.x, y: seated.seat.y }); socket.join(`table:${seated.table.id}`); }
      const fight = recentFightFor(walletId); if (fight && brawl.clearInput(fight, walletId)) emitFight(fight);
      const shift = liftToShow(walletId, current.tableId); if (shift) afterLift(shift, lift.back(shift, walletId, now()));
      return { walletId, state: await service.publicState(), fight: fightView(fight), lift: liftView(shift), ...Object.fromEntries([...arcade].map(([key, game]) => [key, game.back(walletId, current.tableId)])), tv: tv.view() };
    },
    move(walletId, input, socketId) {
      const player = presence.get(walletId); if (!player || player.seatId) return;
      if(socketId&&socketId!==player.socketId)return;
      if(input?.v===2){const result=applyMovement(player,input,socketId,now(),blocked);if(result)io?.emit('tea:move',result);return result;}
      if(player.moveProtocol===2)return;
      const dx = Number(input?.dx) || 0; const dy = Number(input?.dy) || 0; if(!Number.isFinite(dx)||!Number.isFinite(dy))return; const length = Math.hypot(dx, dy) || 1;
      const elapsed = Math.min(140, now() - (player.movedAt ?? now() - 50)); if(elapsed<16)return; const maximum=145*elapsed/1000; const distance=Number(input?.distance); const step=Number.isFinite(distance)&&distance>=0?Math.min(maximum,distance):maximum;
      const vectors = [[dx / length, dy / length], [dx ? Math.sign(dx) : 0, 0], [0, dy ? Math.sign(dy) : 0], [-dy / length, dx / length], [dy / length, -dx / length]];
      for (const [vx, vy] of vectors) { if (!vx && !vy) continue; const nx = player.x + vx * step, ny = player.y + vy * step; if (!blocked(nx, ny)) { player.x = nx; player.y = ny; break; } }
      player.movedAt = now(); io?.emit('tea:move', { walletId, x: player.x, y: player.y });
    },
    disconnect(walletId, socketId) { const player = presence.get(walletId); if (!player || player.socketId !== socketId) return; player.connected = false; player.disconnectedAt = now(); sockets.delete(walletId); fightInputRates.delete(socketId); const fight = fightFor(walletId); if (brawl.clearInput(fight, walletId)) emitFight(fight); liftRates.delete(socketId); const shift = liftFor(walletId); if (shift) afterLift(shift, lift.away(shift, walletId, now())); for (const game of arcade.values()) game.away(walletId, socketId); setTimeout(() => service.releaseDisconnected(walletId).catch(() => {}), 45_100).unref?.(); },
    async releaseDisconnected(walletId) { const player = presence.get(walletId); if (!player || player.connected || now() - player.disconnectedAt < 45_000) return; await service.leaveByWallet(walletId, 'disconnect'); presence.delete(walletId); io?.emit('tea:state', await service.publicState()); },
    async seat(token, seatId) {
      const walletId = await walletIdFor(token); const player = presence.get(walletId); const definition = TABLES.flatMap(t => t.seats).find(s => s.id === seatId);
      if (!player || !definition || Math.hypot(player.x - definition.x, player.y - definition.y) > 96) throw new TeaError(409, 'Walk closer to this chair first.', 'too_far');
      const result = await db.runTransaction(async tx => {
        const { ref, row: room, exists } = await ensureRoom(tx); if (tableForWallet(room, walletId)) throw new TeaError(409, 'You are already seated.', 'already_seated');
        const found = tableBySeat(room, seatId); if (!found || found.seat.walletId) throw new TeaError(409, 'That chair was just taken.', 'seat_taken');
        found.seat.walletId = walletId; found.seat.seatedAt = now(); if (!found.table.ownerId) found.table.ownerId = walletId;
        room.updatedAt = iso(now()); exists ? tx.update(ref, room) : tx.create(ref, room); return { tableId: found.table.id, seatId };
      });
      Object.assign(player, result, { x: definition.x, y: definition.y }); sockets.get(walletId)?.join(`table:${result.tableId}`); await prepareDelivery(walletId); io?.emit('tea:state', await service.publicState()); return result;
    },
    async askToSit(token, seatId) {
      const walletId = await walletIdFor(token); const player = presence.get(walletId); const definition = TABLES.flatMap(table => table.seats).find(seat => seat.id === seatId);
      if (!player || !definition || player.seatId || Math.hypot(player.x - definition.x, player.y - definition.y) > 96) throw new TeaError(409, 'Walk closer to this chair first.', 'too_far');
      const snapshot = await db.read(rooms().doc(ROOM_ID)); const room = snapshot.exists && snapshot.data()?.layoutVersion === 2 ? snapshot.data() : emptyRoom(); const found = tableBySeat(room, seatId);
      if (!found || found.seat.walletId) throw new TeaError(409, 'That chair was just taken.', 'seat_taken');
      if (!found.table.seats.some(seat => seat.walletId)) throw new TeaError(409, 'This table is empty. You can sit right down.', 'table_empty');
      socialLimit(walletId);
      for (const request of seatRequests.values()) if (request.requesterId === walletId && request.status === 'pending') request.status = 'replaced';
      const row = { id: crypto.randomUUID(), requesterId: walletId, requesterName: player.nickname, tableId: found.table.id, seatId, status: 'pending', expiresAt: now() + 20_000 };
      seatRequests.set(row.id, row); io?.to(`table:${row.tableId}`).emit('tea:seat-request', requestView(row)); return requestView(row);
    },
    async seatRequestsFor(token) {
      const walletId = await walletIdFor(token); const snapshot = await db.read(rooms().doc(ROOM_ID)); const current = snapshot.exists && tableForWallet(snapshot.data(), walletId); if (!current) return { requests: [] };
      const rows = [...seatRequests.values()].filter(row => row.tableId === current.table.id && row.status === 'pending' && row.expiresAt > now()); return { requests: rows.map(requestView) };
    },
    async respondSeatRequest(token, requestId, accepted) {
      const walletId = await walletIdFor(token); const row = seatRequests.get(requestId); if (!row || row.status !== 'pending' || row.expiresAt <= now()) throw new TeaError(404, 'This request has expired.', 'request_expired');
      const snapshot = await db.read(rooms().doc(ROOM_ID)); const current = snapshot.exists && tableForWallet(snapshot.data(), walletId); if (!current || current.table.id !== row.tableId) throw new TeaError(403, 'Only someone at this table can answer.', 'wrong_table');
      if(row.status!=='pending'||row.expiresAt<=now())throw new TeaError(409,'Someone already answered this request.','request_expired');
      row.status = accepted ? 'accepted' : 'declined'; row.respondedBy = walletId; row.respondedAt = now(); io?.to(`wallet:${row.requesterId}`).emit('tea:seat-response', requestView(row)); return requestView(row);
    },
    async fightState(token) { const walletId = await walletIdFor(token); return { fight: fightView(recentFightFor(walletId)) }; },
    async inviteGame(token, input) { return invites.create(await walletIdFor(token), input); },
    async respondGameInvite(token, id, accepted) { return invites.respond(await walletIdFor(token), id, accepted); },
    async startGameInvite(token, id) { return invites.start(await walletIdFor(token), id); },
    async cancelGameInvite(token, id) { return invites.cancel(await walletIdFor(token), id); },
    async currentGameInvite(token) { return { invite: invites.current(await walletIdFor(token)) }; },
    async challengeFight(token, opponentId) {
      const walletId = await walletIdFor(token); if (walletId === opponentId) throw new TeaError(400, 'Choose someone else.', 'bad_opponent');
      const snapshot = await db.read(rooms().doc(ROOM_ID)); const room = snapshot.exists ? snapshot.data() : emptyRoom(); const mine = tableForWallet(room, walletId), theirs = tableForWallet(room, opponentId);
      if (!mine || !theirs || mine.table.id !== theirs.table.id || !presence.get(walletId)?.connected || !presence.get(opponentId)?.connected) throw new TeaError(409, 'Choose someone sitting at your table.', 'opponent_unavailable');
      if (fightFor(walletId) || fightFor(opponentId)) throw new TeaError(409, 'One of you is already in a brawl.', 'fight_busy');
      if (liftFor(walletId) || liftFor(opponentId)) throw new TeaError(409, 'One of you is on the night shift.', 'lift_busy');
      notInArcade([walletId, opponentId]); socialLimit(walletId);
      const names = { [walletId]: presence.get(walletId)?.nickname || 'Guest', [opponentId]: presence.get(opponentId)?.nickname || 'Guest' };
      const row = brawl.createChallenge({ tableId: mine.table.id, challengerId: walletId, targetId: opponentId, names, at: now() });
      row.cosmetics = Object.fromEntries(row.players.map(id => { const profile = presence.get(id); return [id, { hair: profile.hair, clothes: profile.clothes, shoes: profile.shoes }]; }));
      fights.set(row.id, row); emitFight(row); io?.to(`wallet:${opponentId}`).emit('tea:fight-challenge', fightView(row)); return fightView(row);
    },
    async respondFight(token, fightId, accepted) {
      const walletId = await walletIdFor(token); const row = resolveFight(fights.get(fightId)); if (!row) throw new TeaError(404, 'This challenge has expired.', 'fight_expired'); if (row.targetId !== walletId && !(row.challengerId===walletId&&!accepted)) throw new TeaError(403, 'Only the challenged player can accept.', 'not_target'); if(row.status!=='pending')return fightView(row);
      if (!accepted) return fightView(finishFight(row, 'declined'));
      const snapshot = await db.read(rooms().doc(ROOM_ID)); const room = snapshot.exists ? snapshot.data() : emptyRoom(); const one = tableForWallet(room, row.players[0]), two = tableForWallet(room, row.players[1]); if (!one || !two || one.table.id !== two.table.id || row.players.some(id => !presence.get(id)?.connected)) throw new TeaError(409, 'Both players must still be at the same table.', 'fight_moved');
      if(resolveFight(row).status!=='pending')return fightView(row);
      if (row.players.some(id => liftFor(id))) throw new TeaError(409, 'One of you is on the night shift.', 'lift_busy');
      notInArcade(row.players); brawl.accept(row, now()); emitFight(row); return fightView(row);
    },
    async hitFight(token, fightId, input, socketId) {
      const walletId = await walletIdFor(token); const row = fights.get(fightId);
      if (!socketId || !presence.get(walletId)?.connected || presence.get(walletId)?.socketId !== socketId || sockets.get(walletId)?.id !== socketId) throw new TeaError(403, 'Only the current tab can control this fighter.', 'not_controller');
      const version = row?.version;
      try { brawl.punch(row, walletId, input, now()); }
      finally { if (row && row.version !== version) emitFight(row, walletId); }
      return fightView(row);
    },
    fightInput(walletId, socketId, input) {
      const player = presence.get(walletId);
      if (!player?.connected || player.socketId !== socketId || sockets.get(walletId)?.id !== socketId) throw new TeaError(403, 'Only the current tab can control this fighter.', 'not_controller');
      const at = now();
      let rate = fightInputRates.get(socketId);
      if (!rate || at - rate.startsAt >= 1000) { rate = { startsAt: at, count: 0, warnedAt: -Infinity }; fightInputRates.set(socketId, rate); }
      if (++rate.count > 60) {
        const error = new TeaError(429, 'Controls are arriving too quickly.', 'fight_input_rate');
        error.report = at - rate.warnedAt >= 1000;
        if (error.report) rate.warnedAt = at;
        throw error;
      }
      const row = fights.get(input?.fightId), version = row?.version;
      try { brawl.input(row, walletId, input, at); }
      finally { if (row && row.version !== version) emitFight(row, input?.action ? walletId : null); }
      return fightView(row);
    },
    async forfeitFight(token, fightId) {
      const walletId = await walletIdFor(token), row = resolveFight(fights.get(fightId));
      if (!row || !row.players.includes(walletId)) throw new TeaError(403, 'This is not your brawl.', 'not_fighter');
      if (row.status !== 'finished') finishFight(row, 'forfeit', row.players.find(id => id !== walletId));
      return fightView(row);
    },
    async leave(token) { const walletId = await walletIdFor(token); return service.leaveByWallet(walletId, 'stood_up'); },
    async leaveByWallet(walletId, reason) {
      const result = await db.runTransaction(async tx => {
        const { ref, row: room, exists } = await ensureRoom(tx); const current = tableForWallet(room, walletId); if (!current) return null;
        const tienLenRef = col('tea_tienlen_games').doc(current.table.id), tienLenSnapshot = await tx.get(tienLenRef);
        current.seat.walletId = null; current.seat.seatedAt = null;
        if (current.table.ownerId === walletId) { const occupied = current.table.seats.filter(s => s.walletId).sort((a, b) => a.seatedAt - b.seatedAt); current.table.ownerId = occupied[0]?.walletId || null; }
        room.updatedAt = iso(now()); exists ? tx.update(ref, room) : tx.create(ref, room);
        if (tienLenSnapshot.exists && tienLenSnapshot.data().status === 'active' && tienLenSnapshot.data().players.includes(walletId)) tx.update(tienLenRef, { status: 'finished', version: (tienLenSnapshot.data().version || 1) + 1, reason: 'player_left', winnerId: null, finishedAt: iso(now()) });
        return { tableId: current.table.id };
      });
      const fight = fightFor(walletId); if (fight) finishFight(fight, reason === 'disconnect' ? 'player_disconnected' : 'player_left', fight.players.find(id => id !== walletId));
      const shift = liftFor(walletId); if (shift) afterLift(shift, lift.leave(shift, walletId, now()));
      for (const game of arcade.values()) game.leave(walletId); invites.leave(walletId);
      const player = presence.get(walletId); if (player) Object.assign(player, { tableId: null, seatId: null }); if (result) { io?.to(`table:${result.tableId}`).emit('tea:tienlen', { tableId: result.tableId }); sockets.get(walletId)?.leave(`table:${result.tableId}`); } io?.emit('tea:state', await service.publicState()); return result;
    },
    async chat(token, input) {
      const walletId = await walletIdFor(token); const text = String(input?.text || '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').trim();
      if (!text || text.length > CHAT_LIMIT) throw new TeaError(400, 'Messages must be 1–500 characters.', 'bad_message');
      const recent = (chatRate.get(walletId) || []).filter(value => now() - value < 60_000); if (recent.length >= 10) throw new TeaError(429, 'Please slow down.', 'chat_rate'); recent.push(now()); chatRate.set(walletId, recent);
      const roomSnapshot = await db.read(rooms().doc(ROOM_ID)); const current = roomSnapshot.exists && tableForWallet(roomSnapshot.data(), walletId); if (!current) throw new TeaError(409, 'Sit at a table to chat.', 'not_seated');
      const profile = await profileFor(walletId); const createdMs = now(); const id = `${createdMs}-${crypto.randomBytes(6).toString('hex')}`; const row = { id, tableId: current.table.id, walletId, nickname: profile.nickname, text, createdMs, createdAt: iso(createdMs), purgeAt: createdMs + 86_400_000 };
      await messages().doc(id).set(row); io?.to(`table:${current.table.id}`).emit('tea:chat', row); return row;
    },
    async chats(token, after = 0) {
      const walletId = await walletIdFor(token); const roomSnapshot = await db.read(rooms().doc(ROOM_ID)); const current = roomSnapshot.exists && tableForWallet(roomSnapshot.data(), walletId); if (!current) throw new TeaError(409, 'Sit at a table to read chat.', 'not_seated');
      const snapshot = await messages().where('createdMs', '>', Number(after) || 0).orderBy('createdMs').limit(100).get(); const rows = snapshot.docs.map(doc => doc.data()).filter(row => row.tableId === current.table.id);
      return { messages: rows, cursor: snapshot.docs.at(-1)?.data().createdMs || Number(after) || 0, more: snapshot.docs.length === 100 };
    },
    async order(token, input) {
      if (!paymentReady()) throw new TeaError(503, 'Bank transfer ordering is unavailable.', 'payment_unavailable');
      const walletId = await walletIdFor(token); const kind = Object.hasOwn(MENU, input?.kind) ? input.kind : null; const requestId = cleanRequestId(input?.requestId); if (!kind || !requestId) throw new TeaError(400, 'Invalid order.', 'bad_order');
      const prices = await menu();
      if (!Number.isSafeInteger(prices[kind]) || prices[kind]<1000 || prices[kind]>1_000_000) throw new TeaError(503, 'This menu item is unavailable.', 'bad_price');
      for (let tries = 0; tries < 6; tries++) {
        const code = `DH${crypto.randomInt(10_000_000).toString().padStart(7, '0')}`; const orderId = hash(`${walletId}:${requestId}`).slice(0, 36);
        const result = await db.runTransaction(async tx => {
          const attemptRef = orderAttempts().doc(orderId); const prior = await tx.get(attemptRef); if (prior.exists) { const old = await tx.get(orders().doc(prior.data().code)); return old.exists ? old.data() : null; }
          const roomSnapshot = await tx.get(rooms().doc(ROOM_ID)); const profileRef = profiles().doc(walletId); const profileSnapshot = await tx.get(profileRef); const codeRef = orders().doc(code); const collision = await tx.get(codeRef); const donationCollision = await tx.get(col('donation_requests').doc(code));
          if (!roomSnapshot.exists || !tableForWallet(roomSnapshot.data(), walletId)) throw new TeaError(409, 'Sit down before ordering.', 'not_seated');
          if (!profileSnapshot.exists) throw new TeaError(409, 'Create your character first.', 'profile_required');
          const profile = profileSnapshot.data(); if (profile.pendingOrderCode) throw new TeaError(409, 'You already have an unpaid order.', 'pending_order'); if (collision.exists || donationCollision.exists) return null;
          const createdMs = now(); const price = Number(prices[kind]); const qrUrl = `https://img.vietqr.io/image/${encodeURIComponent(config.bank)}-${encodeURIComponent(config.account)}-compact2.png?${new URLSearchParams({ amount: String(price), addInfo: code, accountName: config.accountName })}`;
          const row = { id: orderId, code, walletId, kind, price, paidAmount: 0, paymentCount: 0, status: 'pending', qrUrl, createdMs, createdAt: iso(createdMs), account: config.account };
          tx.create(codeRef, row); tx.create(attemptRef, { code, walletId, createdAt: row.createdAt }); tx.update(profileRef, { pendingOrderCode: code, updatedAt: row.createdAt }); return row;
        }); if (result) return orderView(result);
      }
      throw new TeaError(503, 'Could not create a payment code.', 'code_collision');
    },
    async currentOrder(token) {
      const walletId = await walletIdFor(token); await prepareDelivery(walletId); const profile = await profileFor(walletId); if (!profile?.pendingOrderCode) return { order: null, item: await activeItem(walletId) };
      const snapshot = await orders().doc(profile.pendingOrderCode).get(); return { order: snapshot.exists ? orderView(snapshot.data()) : null, item: await activeItem(walletId) };
    },
    async cancelOrder(token) {
      const walletId = await walletIdFor(token); return db.runTransaction(async tx => { const profileRef = profiles().doc(walletId); const p = await tx.get(profileRef); if (!p.exists || !p.data().pendingOrderCode) return { canceled: false }; const ref = orders().doc(p.data().pendingOrderCode); const snap = await tx.get(ref); const walletRef = wallets().doc(walletId); const walletSnapshot = await tx.get(walletRef); if (!snap.exists || snap.data().status !== 'pending') return { canceled: false }; const order = snap.data(), at = iso(now()); tx.update(ref, { status: 'canceled', canceledAt: at, updatedAt: at }); tx.update(profileRef, { pendingOrderCode: null, updatedAt: at }); let credited = 0; if (order.paidAmount > 0 && walletSnapshot.exists) { const wallet = walletSnapshot.data(), milli = (wallet.remainder || 0) + order.paidAmount; credited = Math.floor(milli / 1000); const balance = wallet.balance + credited; if (balance > MAX_BALANCE) throw new TeaError(409, 'Wallet limit reached.', 'wallet_limit'); const history = [...(wallet.history || []), { id: `tea-cancel-${order.id}`, type: 'tea_cancel_refund', amount: credited, money: order.paidAmount, balance, createdAt: at }].slice(-100); tx.update(walletRef, { balance, remainder: milli % 1000, totalDeposited: (wallet.totalDeposited || 0) + order.paidAmount, history, updatedAt: at }); } return { canceled: true, credited }; });
    },
    async consume(token, input) {
      const walletId = await walletIdFor(token); const requestId = cleanRequestId(input?.requestId); if (!requestId) throw new TeaError(400, 'Invalid request.', 'bad_request'); const attemptId = hash(`${walletId}:${requestId}`);
      const result = await db.runTransaction(async tx => {
        const attemptRef = consumeAttempts().doc(attemptId); const previous = await tx.get(attemptRef); if (previous.exists) return previous.data().result;
        const profileRef = profiles().doc(walletId); const profileSnapshot = await tx.get(profileRef); if (!profileSnapshot.exists) throw new TeaError(409, 'You have nothing to eat or drink.', 'no_item'); const roomSnapshot = await tx.get(rooms().doc(ROOM_ID)); if (!roomSnapshot.exists || !tableForWallet(roomSnapshot.data(), walletId)) throw new TeaError(409, 'Sit down to eat or drink.', 'not_seated'); const profile = profileSnapshot.data(), activeIds = profile.activeItemIds?.length ? profile.activeItemIds : profile.activeItemId ? [profile.activeItemId] : []; if (!activeIds.length) throw new TeaError(409, 'You have nothing to eat or drink.', 'no_item');
        const itemRef = items().doc(activeIds[0]); const itemSnapshot = await tx.get(itemRef); if (!itemSnapshot.exists || itemSnapshot.data().status !== 'served') throw new TeaError(409, 'Your order has not reached the table yet.', 'not_served');
        const item = itemSnapshot.data(); const remaining = item.remaining - 1; const value = { id: item.id, eventId: attemptId, kind: item.kind, remaining, status: remaining ? 'served' : 'finished' }; tx.update(itemRef, { ...value, updatedAt: iso(now()), finishedAt: remaining ? null : iso(now()) }); if (!remaining) { const next = activeIds.slice(1); tx.update(profileRef, { activeItemId: next[0] || null, activeItemIds: next, updatedAt: iso(now()) }); } tx.create(attemptRef, { walletId, result: value, createdAt: iso(now()) }); return value;
      }); io?.emit('tea:consume', { walletId, ...result }); return result;
    },
    async receiveInTransaction({ tx, code, payload, createdAt }) {
      const orderRef = orders().doc(code); const orderSnapshot = await tx.get(orderRef); if (!orderSnapshot.exists) return { matched: false };
      const order = orderSnapshot.data(); if (order.account !== config.account) return { matched: false };
      const walletRef = wallets().doc(order.walletId); const profileRef = profiles().doc(order.walletId); const walletSnapshot = await tx.get(walletRef); const profileSnapshot = await tx.get(profileRef); if (!walletSnapshot.exists || !profileSnapshot.exists) throw new TeaError(503, 'Order wallet is missing.', 'wallet_missing');
      const wallet = walletSnapshot.data(); const amount = payload.transferAmount; let result = 'tea_partial'; let overflow = 0; let itemId = null; const paidAmount = order.paidAmount + amount;
      if (order.status === 'canceled' || order.status === 'paid') { overflow = amount; result = order.status === 'canceled' ? 'tea_canceled_credit' : 'tea_excess'; }
      else if (paidAmount >= order.price) { overflow = paidAmount - order.price; result = 'tea_paid'; itemId = `tea-${order.id}`; const profile = profileSnapshot.data(), activeIds = profile.activeItemIds?.length ? profile.activeItemIds : profile.activeItemId ? [profile.activeItemId] : []; tx.create(items().doc(itemId), { id: itemId, orderId: order.id, walletId: order.walletId, kind: order.kind, remaining: 3, status: 'waiting', createdAt, updatedAt: createdAt }); tx.update(profileRef, { pendingOrderCode: null, activeItemId: activeIds[0] || itemId, activeItemIds: [...activeIds, itemId], updatedAt: createdAt }); }
      tx.update(orderRef, { paidAmount, paymentCount: (order.paymentCount || 0) + 1, status: result === 'tea_paid' ? 'paid' : order.status, paidAt: result === 'tea_paid' ? createdAt : order.paidAt || null, updatedAt: createdAt });
      if (overflow > 0) { const milli = (wallet.remainder || 0) + overflow; const credited = Math.floor(milli / 1000); const balance = wallet.balance + credited; if (balance > MAX_BALANCE) throw new TeaError(503, 'Wallet limit reached.', 'wallet_limit'); const history = [...(wallet.history || []), { id: `tea-excess-${payload.id}`, type: 'tea_excess', amount: credited, money: overflow, balance, createdAt }].slice(-100); tx.update(walletRef, { balance, remainder: milli % 1000, totalDeposited: (wallet.totalDeposited || 0) + overflow, history, updatedAt: createdAt }); }
      return { matched: true, result, walletId: order.walletId, itemId, orderId: order.id };
    },
    async codeExistsInTransaction(tx, code) { return (await tx.get(orders().doc(code))).exists; },
    async afterPayment(info) { if (!info?.matched) return; io?.to(`wallet:${info.walletId}`).emit('tea:payment', info); if (info.itemId) await prepareDelivery(info.walletId); },
    async startTableGame(token,input,trusted){const result=await tableGames.start(await walletIdFor(token),input,trusted);io?.to(`table:${result.tableId}`).emit('tea:table-game',{key:result.key});return result},
    async startTienLen(token, input, trusted) { return tienLen.start(await walletIdFor(token), input, trusted); },
    async tienLenState(token) { return tienLen.state(await walletIdFor(token)); },
    async tienLenAction(token, input) { return tienLen.action(await walletIdFor(token), input); },
    async tableGameState(token,key){return tableGames.state(await walletIdFor(token),key)},
    async xiangqiLeaderboard(token){return tableGames.leaderboard(await walletIdFor(token))},
    async tableGameAction(token,input){const result=await tableGames.action(await walletIdFor(token),input);io?.to(`table:${result.tableId}`).emit('tea:table-game',{key:result.key});return result},
    async adminOrders() { requireDb(); const snapshot = await orders().where('createdMs', '>', 0).orderBy('createdMs').limit(200).get(); return snapshot.docs.map(doc => doc.data()).sort((a, b) => b.createdMs - a.createdMs); },
    async updatePrices(input) { const value=await menu(); for(const kind of Object.keys(MENU)){if(input[kind]===undefined)continue;const price=Number(input[kind]);if(!Number.isSafeInteger(price)||price<1000||price>1_000_000)throw new TeaError(400,'Prices must be whole VND amounts.','bad_price');value[kind]=price}value.updatedAt=iso(now());await settings().set(value);return value; },
    async redeliver(orderId) { const snapshot = await items().doc(`tea-${orderId}`).get(); if (!snapshot.exists) throw new TeaError(404, 'Item not found.', 'item_not_found'); await items().doc(`tea-${orderId}`).set({ ...snapshot.data(), status: 'waiting', deliverAt: null, updatedAt: iso(now()) }); const walletId = snapshot.data().walletId; if (!await prepareDelivery(walletId).then(item => item?.status === 'delivering')) io?.to(`wallet:${walletId}`).emit('tea:item', { ...snapshot.data(), status: 'waiting', deliverAt: null }); },
    async maintenance() {
      if (!db) return; const expired = await messages().where('purgeAt', '<', now()).limit(200).get(); for (const doc of expired.docs) await messages().doc(doc.data().id).delete();
      for (const [walletId, player] of presence) if (!player.connected && now() - player.disconnectedAt >= 45_000) await service.releaseDisconnected(walletId);
      for (const [id, row] of seatRequests) if (row.expiresAt <= now() || (row.respondedAt && now() - row.respondedAt > 30_000)) seatRequests.delete(id);
      for (const [id, row] of fights) { resolveFight(row); if (row.finishedAt && now() - row.finishedAt > 60_000) fights.delete(id); }
      for(const [id,times] of socialRate)if(times.every(at=>now()-at>30_000))socialRate.delete(id);
      tv.tick();
    },
    async recoverAfterRestart() {
      for (const row of fights.values()) finishFight(row, 'server_restart');
      for (const row of lifts.values()) afterLift(row, lift.finish(row, 'canceled', now(), { reason: 'server_restart' }));
      for (const game of arcade.values()) game.cancelAll();
      if (!db) return;
      await db.runTransaction(async tx => {
        const roomRef = rooms().doc(ROOM_ID); const roomSnapshot = await tx.get(roomRef);
        if (roomSnapshot.exists) tx.set(roomRef, emptyRoom());
      });
      await tableGames.cancelAfterRestart();
      await tienLen.cancelAfterRestart();
    },
  };
  // Every game entry point reports what it saw, so the café knows which tables are playing what.
  const tracked = {
    startTableGame: (args, result) => result.key, tableGameState: args => args[1], tableGameAction: (args, result) => result.key,
    startTienLen: () => 'tienlen', tienLenState: () => 'tienlen', tienLenAction: () => 'tienlen',
  };
  for (const [name, keyOf] of Object.entries(tracked)) {
    const original = service[name];
    service[name] = async function (...args) { const result = await original.apply(this, args); await noteActivity(keyOf(args, result), result).catch(() => {}); await noteRank(result).catch(() => {}); return result; };
  }
  return service;
}

module.exports = { createTeaService, TeaError, TABLES, MENU_DEFAULTS, emptyRoom };
