// Table game invitations. Every game starts this way: a seated guest invites the people at the table,
// each of them accepts or declines on their own screen, then the inviter starts with whoever accepted.
// Kept in memory like seat requests and brawl challenges: the app runs as one process.
const crypto = require('node:crypto');

const ANSWER_MS = 30_000, OPEN_MS = 120_000, KEEP_MS = 5 * 60_000;
// [fewest, most] players, the inviter included.
const LIMITS = {
  xiangqi: [2, 2], rps: [2, 2], quiz: [2, 8], math: [2, 8], pattern: [2, 8], memory: [2, 8], drawing: [2, 8], barista: [2, 8],
  tienlen: [2, 4], color: [2, 4], baicao: [2, 8], poker: [2, 8],
};

function createGameInvites({ now, fail, tableFor, isConnected, nameOf, isRunning, limit, send, start }) {
  const invites = new Map();
  const openFor = tableId => [...invites.values()].find(row => row.tableId === tableId && row.status === 'open' && now() < row.expiresAt) || null;

  function view(row) {
    const status = row.status === 'open' && now() >= row.expiresAt ? 'expired' : row.status;
    return {
      id: row.id, key: row.key, tableId: row.tableId, fromId: row.fromId, fromName: row.fromName, status,
      invitees: row.invitees.map(guest => ({ id: guest.id, name: guest.name, status: guest.status === 'pending' && now() >= row.answerBy ? 'expired' : guest.status })),
      min: LIMITS[row.key][0], max: LIMITS[row.key][1], players: row.players || null,
      answerBy: row.answerBy, expiresAt: row.expiresAt, serverNow: now(),
    };
  }
  function publish(row, event = 'tea:game-invite-state') {
    const payload = view(row);
    for (const id of [row.fromId, ...row.invitees.map(guest => guest.id)]) send(id, event, payload);
    return payload;
  }
  function prune() { for (const [id, row] of invites) if (now() - row.createdAt > KEEP_MS) invites.delete(id); }
  function need(id) {
    const row = invites.get(id);
    if (!row) fail(404, 'That invitation is gone.', 'invite_missing');
    if (row.status !== 'open' || now() >= row.expiresAt) fail(410, 'That invitation has ended.', 'invite_expired');
    return row;
  }

  return {
    async create(walletId, input) {
      const key = String(input?.key || '');
      if (!Object.hasOwn(LIMITS, key)) fail(400, 'Choose a valid game.', 'bad_game');
      const table = await tableFor(walletId);
      if (!table) fail(409, 'Sit at a table to play.', 'not_seated');
      // Everyone else at the table, or only the people ticked (inviteeId: one person, from an older page).
      const picked = Array.isArray(input?.inviteeIds) ? input.inviteeIds : input?.inviteeId ? [input.inviteeId] : null;
      const mates = table.seats.filter(seat => seat.walletId && seat.walletId !== walletId && isConnected(seat.walletId)).map(seat => seat.walletId)
        .filter(id => !picked || picked.includes(id));
      if (!mates.length) fail(409, 'Someone needs to sit at your table first.', 'need_mates');
      if (await isRunning(table.id, key)) fail(409, 'This game is already running at your table.', 'game_active');
      prune();
      const open = openFor(table.id);
      if (open && open.fromId !== walletId) fail(409, 'Another invitation is waiting at this table.', 'invite_pending');
      limit(walletId);
      if (open) { open.status = 'canceled'; publish(open); }
      const at = now(), row = {
        id: crypto.randomUUID(), key, tableId: table.id, fromId: walletId, fromName: nameOf(walletId), status: 'open',
        invitees: mates.map(id => ({ id, name: nameOf(id), status: 'pending', answeredAt: 0 })),
        createdAt: at, answerBy: at + ANSWER_MS, expiresAt: at + OPEN_MS,
      };
      invites.set(row.id, row);
      return publish(row, 'tea:game-invite');
    },
    async respond(walletId, id, accepted) {
      const row = need(id), guest = row.invitees.find(item => item.id === walletId);
      if (!guest) fail(403, 'This invitation is not for you.', 'invite_not_yours');
      if (guest.status !== 'pending') return view(row);
      if (now() >= row.answerBy) fail(410, 'That invitation ran out of time.', 'invite_expired');
      if (accepted) {
        const table = await tableFor(walletId);
        if (table?.id !== row.tableId) fail(409, 'You left that table.', 'not_seated');
      }
      guest.status = accepted ? 'accepted' : 'declined'; guest.answeredAt = now();
      return publish(row);
    },
    async start(walletId, id) {
      const row = need(id);
      if (row.fromId !== walletId) fail(403, 'Only the person who invited can start.', 'invite_not_yours');
      if (row.starting) fail(409, 'The game is starting.', 'invite_starting');
      row.starting = true;
      try {
        const table = await tableFor(walletId);
        if (table?.id !== row.tableId) fail(409, 'You left that table.', 'not_seated');
        const [min, max] = LIMITS[row.key];
        const seated = new Set(table.seats.map(seat => seat.walletId).filter(Boolean));
        const joined = row.invitees.filter(guest => guest.status === 'accepted' && seated.has(guest.id))
          .sort((a, b) => a.answeredAt - b.answeredAt).map(guest => guest.id);
        const players = [walletId, ...joined].slice(0, max);
        if (players.length < min) fail(409, 'Wait for someone to accept.', 'need_players');
        const game = await start(walletId, row.key, `invite-${row.id}`, players);
        row.status = 'started'; row.players = players;
        return { invite: publish(row), game };
      } finally { row.starting = false; }
    },
    async cancel(walletId, id) {
      const row = need(id);
      if (row.fromId !== walletId) fail(403, 'Only the person who invited can cancel.', 'invite_not_yours');
      row.status = 'canceled';
      return publish(row);
    },
    current(walletId) {
      const row = [...invites.values()].reverse().find(item => item.status === 'open' && now() < item.expiresAt &&
        (item.fromId === walletId || item.invitees.some(guest => guest.id === walletId && guest.status !== 'declined')));
      return row ? view(row) : null;
    },
    // Standing up cancels your own invitation and declines one you were holding.
    leave(walletId) {
      for (const row of invites.values()) {
        if (row.status !== 'open') continue;
        const guest = row.invitees.find(item => item.id === walletId);
        if (row.fromId === walletId) { row.status = 'canceled'; publish(row); }
        else if (guest && guest.status !== 'declined') { guest.status = 'declined'; publish(row); }
      }
    },
  };
}

module.exports = { createGameInvites, LIMITS };
