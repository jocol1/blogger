// What the small games of the café have in common: who may play, who gets told, and what is kept. Every game brings its
// own rules. Alone, the page plays by itself and the run is played again here; at a table the server keeps the game.
//   rules: create, step, input, leave, away, back, finish, view   (a table game; they return whether anything changed)
//   solo:  write(rng) -> what the page needs to play, most: longest run in ms,
//          judge(run, input) -> { ms, best, far, result } or null when it makes no sense
const crypto = require('node:crypto');
const createScores = require('./arcade-scores');
const { TeaNetwork } = require('../../public/tea/network');

const RUN_KEEP_MS = 5 * 60_000, EARLY_MS = 1500;

class ArcadeError extends Error { constructor(status, message, code) { super(message); this.status = status; this.code = code; this.arcadeError = true; } }

// tableFor: the table someone sits at. busy: throws when they are in another game. nameOf, isConnected: from the café.
function createArcade({ key, rules, solo, db, now, tableFor, busy, nameOf, isConnected, isController, networkReady = () => true, versionFor = () => 2, emit, noteActivity, rng = Math.random }) {
  const scores = createScores(db, key), unsaved = error => console.error(`${key} score was not saved:`, error.code || error.message);
  const runs = new Map(), games = new Map(), rates = new Map();
  const streams = new WeakMap();
  const gameOf = walletId => [...games.values()].find(row => row.status === 'active' && row.players.some(player => player.id === walletId)) || null;
  function gameToShow(walletId, tableId) {
    const all = [...games.values()].reverse();
    return gameOf(walletId) || all.find(row => row.status === 'active' && row.tableId === tableId) || all.find(row => row.finishedAt && row.seated.includes(walletId) && now() - row.finishedAt <= 60_000) || null;
  }
  // A solo run nobody ever finished stops counting once it must be over.
  const runOf = walletId => { const run = runs.get(walletId); return run && !run.done && now() - run.startedAt < solo.most + 30_000 ? run : null; };
  const playing = walletId => Boolean(runOf(walletId) || gameOf(walletId));
  const view = row => rules.view(row, now());

  function after(row, changed) {
    if (!row || !changed) return;
    const rooms = [...row.seated.map(id => `wallet:${id}`), `table:${row.tableId}`];
    if (!networkReady(row)) { streams.delete(row); emit(rooms, `tea:${key}-state`, { [key]: view(row) }); }
    else {
      if (!streams.has(row)) streams.set(row, TeaNetwork.sender());
      const packet = streams.get(row)(rules.wireView ? rules.wireView(row,now()) : view(row),now());
      if (packet.full) emit(rooms, `tea:${key}-state`, { [key]: packet.full });
      else emit(rooms, `tea:${key}-patch`, packet.patch, (key === 'downhill' || rules.replaceable?.(row)) && row.status === 'active');
    }
    if (row.status !== 'finished' || row.finishedAt) return;
    row.finishedAt = now();
    const winners = row.result.winners.map(id => ({ id, name: row.names[id] }));
    row.recording = winners.length ? scores.table(winners, now()).catch(unsaved) : null;
    noteActivity(key, { tableId: row.tableId, status: 'finished', players: [] }).catch(() => {});
  }
  async function seated(players) {
    const mine = await tableFor(players[0]);
    if (!mine) throw new ArcadeError(409, 'Sit at a table to play.', 'not_seated');
    for (const id of players) {
      if ((await tableFor(id))?.id !== mine.id || !isConnected(id)) throw new ArcadeError(409, 'Someone left the table.', 'player_left');
      if (gameOf(id)) throw new ArcadeError(409, 'You are already playing.', `${key}_busy`);
      busy(id);
    }
    return mine;
  }

  return {
    playing, view, back(walletId, tableId) { const row = gameToShow(walletId, tableId); if (row) { streams.delete(row); after(row, rules.back(row, walletId, now())); } return view(row); },
    async startSolo(walletId, options) {
      await seated([walletId]);
      const run = { id: crypto.randomUUID(), given: solo.write(rng, options), startedAt: now(), done: false };
      runs.set(walletId, run);
      return { id: run.id, ...run.given };
    },
    // The page sends what the player did; the run is played again here and only that result counts.
    async finishSolo(walletId, id, input) {
      const run = runs.get(walletId);
      if (!run || run.id !== id) throw new ArcadeError(404, 'That run is gone.', 'run_gone');
      if (run.done) return run.result;
      const played = solo.judge(run.given, input);
      if (!played) throw new ArcadeError(400, 'That run makes no sense.', 'bad_run');
      if (now() - run.startedAt < played.ms - EARLY_MS) throw new ArcadeError(400, 'That was too quick.', 'bad_run');
      run.done = true;
      run.result = played.result;
      run.result.record = await scores.solo({ id: walletId, name: nameOf(walletId) }, played, now()).catch(error => { unsaved(error); return false; });
      return run.result;
    },
    async startTable(players) {
      const mine = await seated(players);
      if ([...games.values()].some(row => row.status === 'active' && row.tableId === mine.id)) throw new ArcadeError(409, 'Your table is already playing.', `${key}_busy`);
      const names = Object.fromEntries(players.map(id => [id, nameOf(id)]));
      const row = rules.create({ players, names, tableId: mine.id, at: now(), rng, version: versionFor(players) });
      row.seated = [...players]; games.set(row.id, row); for (const id of players) runs.delete(id); after(row, true);
      await noteActivity(key, { tableId: row.tableId, status: 'active', players: players.map(id => ({ name: names[id] })) }).catch(() => {});
      return view(row);
    },
    state(walletId, tableId) { const row = gameToShow(walletId, tableId); if (row) after(row, rules.step(row, now())); return view(row); },
    async quit(walletId) {
      const run = runs.get(walletId); if (run && !run.done) runs.delete(walletId);
      const row = gameOf(walletId); if (row) { after(row, rules.leave(row, walletId, now())); await row.recording; }
      return view(row);
    },
    input(walletId, socketId, input) {
      if (!isController(walletId, socketId)) throw new ArcadeError(403, 'Only the current tab can play.', 'not_controller');
      const at = now(); let rate = rates.get(socketId);
      if (!rate || at - rate.startsAt >= 1000) { rate = { startsAt: at, count: 0 }; rates.set(socketId, rate); }
      if (++rate.count > 45) throw new ArcadeError(429, 'Too many moves.', 'arcade_rate');
      const row = gameOf(walletId); if (!row) throw new ArcadeError(409, 'This is not your game.', `not_in_${key}`);
      const version = row.version;
      try {
        // Something small that everyone may see and nobody has to: a place on the board.
        const moved = rules.input(row, walletId, input, at);
        if (moved) emit([`table:${row.tableId}`], `tea:${key}-move`, moved, true);
      } finally { after(row, row.version !== version); }
    },
    leave(walletId) { runs.delete(walletId); const row = gameOf(walletId); if (row) after(row, rules.leave(row, walletId, now())); },
    away(walletId, socketId) { rates.delete(socketId); const row = gameOf(walletId); if (row) after(row, rules.away(row, walletId, now())); },
    tick() {
      for (const [id, row] of games) { after(row, rules.step(row, now())); if (row.finishedAt && now() - row.finishedAt > 60_000) games.delete(id); }
      for (const [id, run] of runs) if (now() - run.startedAt > solo.most + RUN_KEEP_MS) runs.delete(id);
    },
    cancelAll() { runs.clear(); for (const row of games.values()) after(row, rules.finish(row, 'server_restart', now())); },
    leaderboard: walletId => scores.leaderboard(walletId),
  };
}
module.exports = { createArcade, ArcadeError };
