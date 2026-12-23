// Best night and survival streak for the lift, kept apart for working alone and as a table.
// Written once, when a night ends; nothing is stored while it is being played.
const SCORES = 'tea_lift_scores';
const META = 'tea_lift_meta';
const MODES = ['solo', 'table'];
const KEEP = 10;
const blank = name => ({ name, nights: 0, survived: 0, soloBest: 0, soloStreak: 0, soloBestStreak: 0, tableBest: 0, tableStreak: 0, tableBestStreak: 0 });
const byBest = (a, b) => b.best - a.best || b.streak - a.streak || a.at - b.at;

async function record(db, row, now) {
  const { result, mode } = row;
  if (!result || result.outcome === 'canceled') return false;
  const ids = [...row.voters], survived = result.outcome === 'survived';
  await db.runTransaction(async tx => {
    const before = {};
    for (const id of ids) { const snap = await tx.get(db.collection(SCORES).doc(id)); before[id] = snap.exists ? snap.data() : blank(row.names[id]); }
    const boardRef = db.collection(META).doc('leaderboard'), board = await tx.get(boardRef);
    const data = board.exists ? board.data() : {};
    const pool = new Map((data[mode] || []).map(entry => [entry.id, entry]));
    for (const id of ids) {
      const mine = { ...before[id], name: row.names[id] || before[id].name };
      mine.nights++; if (survived) mine.survived++;
      mine[`${mode}Streak`] = survived ? mine[`${mode}Streak`] + 1 : 0;
      mine[`${mode}BestStreak`] = Math.max(mine[`${mode}BestStreak`], mine[`${mode}Streak`]);
      const better = result.saved > mine[`${mode}Best`];
      mine[`${mode}Best`] = Math.max(mine[`${mode}Best`], result.saved);
      mine.updatedAt = now;
      tx.set(db.collection(SCORES).doc(id), mine);
      if (!mine[`${mode}Best`]) continue;
      const known = pool.get(id);
      pool.set(id, { id, name: mine.name, best: mine[`${mode}Best`], streak: mine[`${mode}BestStreak`], at: better || !known ? now : known.at });
    }
    tx.set(boardRef, { ...data, [mode]: [...pool.values()].sort(byBest).slice(0, KEEP), updatedAt: now });
  });
  return true;
}

async function leaderboard(db, walletId) {
  const board = await db.collection(META).doc('leaderboard').get(), mine = await db.collection(SCORES).doc(walletId).get();
  const data = board.exists ? board.data() : {};
  const shape = entry => ({ name: entry.name, best: entry.best, streak: entry.streak, me: entry.id === walletId });
  const own = mine.exists ? mine.data() : blank('');
  const { name, updatedAt, ...stats } = own;
  return { ...Object.fromEntries(MODES.map(mode => [mode, (data[mode] || []).map(shape)])), me: stats };
}

module.exports = { record, leaderboard };
