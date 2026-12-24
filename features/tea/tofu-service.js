// Who may play "Đậu phụ né dao", who gets told, and what is kept. The rules live in tofu.js and tofu-rules.js.
const crypto = require('node:crypto');
const R = require('../../public/tea/tofu-rules').TeaTofuRules;
const { write, END, STAGE } = require('./tofu-beats');
const tofu = require('./tofu');
const scores = require('./tofu-scores');
const { TofuError } = tofu;

const RUN_KEEP_MS = 5 * 60_000, EARLY_MS = 1500;

// tableFor: the table someone sits at. busy: throws when they are in another game. nameOf, isConnected: from the café.
function createTofu({ db, now, tableFor, busy, nameOf, isConnected, isController, emit, noteActivity, rng = Math.random }) {
  const runs = new Map(), games = new Map(), rates = new Map();
  const gameOf = walletId => [...games.values()].find(row => row.status === 'active' && row.players.some(player => player.id === walletId)) || null;
  function gameToShow(walletId, tableId) {
    const all = [...games.values()].reverse();
    return gameOf(walletId) || all.find(row => row.status === 'active' && row.tableId === tableId) || all.find(row => row.finishedAt && row.seated.includes(walletId) && now() - row.finishedAt <= 60_000) || null;
  }
  // A solo run nobody ever finished stops counting once it must be over.
  const runOf = walletId => { const run = runs.get(walletId); return run && !run.done && now() - run.startedAt < END / R.TICKS * 1000 + 30_000 ? run : null; };
  const playing = walletId => Boolean(runOf(walletId) || gameOf(walletId));
  const view = row => tofu.view(row, now());

  function after(row, changed) {
    if (!row || !changed) return;
    emit([...row.seated.map(id => `wallet:${id}`), `table:${row.tableId}`], 'tea:tofu-state', { tofu: view(row) });
    if (row.status !== 'finished' || row.finishedAt) return;
    row.finishedAt = now();
    const winners = row.result.winners.map(id => ({ id, name: row.names[id] }));
    row.recording = winners.length ? scores.table(db, winners, now()).catch(error => console.error('Tofu score was not saved:', error.code || error.message)) : null;
    noteActivity('tofu', { tableId: row.tableId, status: 'finished', players: [] }).catch(() => {});
  }
  async function seated(players) {
    const mine = await tableFor(players[0]);
    if (!mine) throw new TofuError(409, 'Sit at a table to play.', 'not_seated');
    for (const id of players) {
      if ((await tableFor(id))?.id !== mine.id || !isConnected(id)) throw new TofuError(409, 'Someone left the table.', 'player_left');
      if (gameOf(id)) throw new TofuError(409, 'A tofu game is already running.', 'tofu_busy');
      busy(id);
    }
    return mine;
  }

  return {
    playing, view, back(walletId, tableId) { const row = gameToShow(walletId, tableId); if (row) after(row, tofu.back(row, walletId)); return view(row); },
    async startSolo(walletId) {
      await seated([walletId]);
      const run = { id: crypto.randomUUID(), beats: write(rng), startedAt: now(), done: false };
      runs.set(walletId, run);
      return { id: run.id, beats: run.beats, end: END, stage: STAGE };
    },
    // The page sends the finger's path; the run is played again here and only that result counts.
    async finishSolo(walletId, id, input) {
      const run = runs.get(walletId), path = R.unpack(input?.path);
      if (!run || run.id !== id) throw new TofuError(404, 'That run is gone.', 'tofu_gone');
      if (!path || path.length > END / R.EVERY + 1) throw new TofuError(400, 'That run makes no sense.', 'bad_run');
      if (run.done) return run.result;
      const played = R.replay(run.beats, path, 0, END);
      if (!played.done) throw new TofuError(400, 'That run is not finished.', 'bad_run');
      if (now() - run.startedAt < played.tick / R.TICKS * 1000 - EARLY_MS) throw new TofuError(400, 'That was too quick.', 'bad_run');
      run.done = true;
      const far = played.tick / END * R.LENGTH, best = played.done === 'home' ? played.left : 0;
      run.result = { outcome: played.done, left: played.left, far };
      run.result.record = await scores.solo(db, { id: walletId, name: nameOf(walletId) }, { best, far }, now()).catch(error => { console.error('Tofu score was not saved:', error.code || error.message); return false; });
      return run.result;
    },
    async startTable(players) {
      const mine = await seated(players);
      if ([...games.values()].some(row => row.status === 'active' && row.tableId === mine.id)) throw new TofuError(409, 'Your table is already playing.', 'tofu_busy');
      const names = Object.fromEntries(players.map(id => [id, nameOf(id)]));
      const row = tofu.create({ players, names, tableId: mine.id, at: now(), rng });
      row.seated = [...players]; games.set(row.id, row); for (const id of players) runs.delete(id); after(row, true);
      await noteActivity('tofu', { tableId: row.tableId, status: 'active', players: players.map(id => ({ name: names[id] })) }).catch(() => {});
      return view(row);
    },
    state(walletId, tableId) { const row = gameToShow(walletId, tableId); if (row) after(row, tofu.step(row, now())); return view(row); },
    async quit(walletId) {
      const run = runs.get(walletId); if (run && !run.done) runs.delete(walletId);
      const row = gameOf(walletId); if (row) { after(row, tofu.leave(row, walletId, now())); await row.recording; }
      return view(row);
    },
    input(walletId, socketId, input) {
      if (!isController(walletId, socketId)) throw new TofuError(403, 'Only the current tab can play.', 'not_controller');
      const at = now(); let rate = rates.get(socketId);
      if (!rate || at - rate.startsAt >= 1000) { rate = { startsAt: at, count: 0 }; rates.set(socketId, rate); }
      if (++rate.count > 45) throw new TofuError(429, 'Too many moves.', 'tofu_rate');
      const row = gameOf(walletId); if (!row) throw new TofuError(409, 'This is not your game.', 'not_in_tofu');
      const version = row.version;
      try {
        if (input?.tool) return tofu.strike(row, walletId, input, at);
        const moved = tofu.move(row, walletId, input, at);
        if (moved) emit([`table:${row.tableId}`], 'tea:tofu-move', moved, true);
      } finally { after(row, row.version !== version); }
    },
    leave(walletId) { runs.delete(walletId); const row = gameOf(walletId); if (row) after(row, tofu.leave(row, walletId, now())); },
    away(walletId, socketId) { rates.delete(socketId); const row = gameOf(walletId); if (row) after(row, tofu.away(row, walletId, now())); },
    tick() {
      for (const [id, row] of games) { after(row, tofu.step(row, now())); if (row.finishedAt && now() - row.finishedAt > 60_000) games.delete(id); }
      for (const [id, run] of runs) if (now() - run.startedAt > RUN_KEEP_MS) runs.delete(id);
    },
    cancelAll() { runs.clear(); for (const row of games.values()) after(row, tofu.finish(row, 'server_restart', now())); },
    leaderboard: walletId => scores.leaderboard(db, walletId),
  };
}
module.exports = { createTofu };
