// Best runs across the board, and wins at the table. One write when something is worth keeping, none while playing.
const SCORES = 'tea_tofu_scores', META = 'tea_tofu_meta', KEEP = 10;
const byBest = (a, b) => b.best - a.best || b.far - a.far || a.at - b.at, byWins = (a, b) => b.wins - a.wins || a.at - b.at;
const tenth = value => Math.floor(value * 10) / 10;
const known = snap => snap.exists ? snap.data() : { best: 0, far: 0, wins: 0 };

// change(mine) returns the new numbers, or null when there is nothing new to keep.
async function keep(db, people, board, sort, change, now) {
  return db.runTransaction(async tx => {
    const rows = [];
    for (const { id, name } of people) { const ref = db.collection(SCORES).doc(id), mine = known(await tx.get(ref)), next = change(mine); if (next) rows.push({ id, ref, next: { ...mine, ...next, name, updatedAt: now } }); }
    if (!rows.length) return false;
    const boardRef = db.collection(META).doc('leaderboard'), snap = await tx.get(boardRef), data = snap.exists ? snap.data() : {};
    const pool = new Map((data[board] || []).map(entry => [entry.id, entry]));
    for (const { id, ref, next } of rows) { tx.set(ref, next); pool.set(id, { id, name: next.name, best: next.best, far: next.far, wins: next.wins, at: now }); }
    tx.set(boardRef, { ...data, [board]: [...pool.values()].sort(sort).slice(0, KEEP), updatedAt: now });
    return true;
  });
}
// best: per cent left on arrival, 0 for those who never arrived. far: centimetres along the board.
const solo = (db, person, { best, far }, now) => keep(db, [person], 'solo', byBest, mine => tenth(best) > mine.best || (!mine.best && !best && Math.floor(far) > mine.far) ? { best: Math.max(mine.best, tenth(best)), far: Math.max(mine.far, Math.floor(far)) } : null, now);
const table = (db, winners, now) => keep(db, winners, 'table', byWins, mine => ({ wins: mine.wins + 1 }), now);

async function leaderboard(db, walletId) {
  const board = await db.collection(META).doc('leaderboard').get(), mine = known(await db.collection(SCORES).doc(walletId).get()), data = board.exists ? board.data() : {};
  const shape = entry => ({ name: entry.name, best: entry.best, far: entry.far, wins: entry.wins, me: entry.id === walletId });
  return { solo: (data.solo || []).map(shape), table: (data.table || []).map(shape), me: { best: mine.best, far: mine.far, wins: mine.wins } };
}
module.exports = { solo, table, leaderboard };
