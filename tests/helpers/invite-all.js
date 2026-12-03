// Games only start from an invitation. Engine tests use this to stand in for "everyone at the table
// accepted": the starter first, then the others in the order they sat down.
async function seatedPlayers(db, walletId) {
  const room = (await db.collection('tea_rooms').doc('main').get()).data();
  const table = room.tables.find(item => item.seats.some(seat => seat.walletId === walletId));
  if (!table) return [walletId];
  const others = table.seats.filter(seat => seat.walletId && seat.walletId !== walletId).sort((a, b) => (a.seatedAt || 0) - (b.seatedAt || 0));
  return [walletId, ...others.map(seat => seat.walletId)];
}

// For an engine whose start(walletId, input, trusted) takes a wallet id.
function inviteAll(db, engine) {
  const start = engine.start.bind(engine);
  engine.start = async (walletId, input, trusted) => start(walletId, input,
    trusted || { players: (await seatedPlayers(db, walletId)).slice(0, input?.key === 'xiangqi' || input?.key === 'rps' ? 2 : 8) });
  return engine;
}

// For the café service, whose start methods take a wallet token.
function inviteAllService(db, service) {
  const walletOf = async token => (await db.collection('game_wallet_tokens').doc(require('node:crypto').createHash('sha256').update(token).digest('hex')).get()).data()?.walletId;
  for (const name of ['startTableGame', 'startTienLen', 'startCard', 'startClassicCard']) {
    const start = service[name].bind(service);
    service[name] = async (token, input, trusted) => {
      const walletId = trusted ? null : await walletOf(token);
      return start(token, input, trusted || (walletId ? { players: (await seatedPlayers(db, walletId)).slice(0, input?.key === 'xiangqi' || input?.key === 'rps' ? 2 : 8) } : undefined));
    };
  }
  return service;
}

module.exports = { inviteAll, inviteAllService, seatedPlayers };
