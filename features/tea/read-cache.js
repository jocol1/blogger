// Firestore charges for every document read, and the café page keeps asking for the same few documents.
// The app is the only writer of these collections and runs as one process, so it can remember them:
// every café write goes through runTransaction here, which forgets whatever it touched.
const CACHED = new Set(['tea_rooms', 'tea_card_games', 'tea_tienlen_games', 'tea_social_games', 'tea_classic_card_games', 'tea_xiangqi_ratings']);
// Bounds how long an edit made elsewhere (the Firebase console, an overlapping deploy) can go unseen.
const TTL_MS = 60_000;

function createReadCache(db, { now = () => Date.now() } = {}) {
  const rows = new Map();
  // Counts writes per document, so a read that was already under way during a write is not kept.
  const writes = new Map();
  const cacheable = ref => CACHED.has(ref.path.split('/')[0]);
  const snapshot = (ref, exists, data) => ({ id: ref.path.split('/').pop(), exists, data: () => structuredClone(data) });
  const forget = path => { rows.delete(path); writes.set(path, (writes.get(path) || 0) + 1); };

  // A read outside any transaction. Never base a write on it.
  async function read(ref) {
    if (!cacheable(ref)) return ref.get();
    const hit = rows.get(ref.path);
    if (hit && now() - hit.at < TTL_MS) return snapshot(ref, hit.exists, hit.data);
    const seen = writes.get(ref.path) || 0, fresh = await ref.get(), data = fresh.data();
    if ((writes.get(ref.path) || 0) === seen) rows.set(ref.path, { at: now(), exists: fresh.exists, data });
    return snapshot(ref, fresh.exists, data);
  }

  // Transactions always read the database itself, so writes stay as safe as before.
  async function runTransaction(work) {
    const touched = new Set();
    try {
      return await db.runTransaction(tx => {
        const note = method => (ref, ...rest) => { if (cacheable(ref)) touched.add(ref.path); return tx[method](ref, ...rest); };
        return work({ get: ref => tx.get(ref), set: note('set'), update: note('update'), create: note('create'), delete: note('delete') });
      });
    } finally { touched.forEach(forget); }
  }

  // For "what does the game look like now": run the work against remembered documents, and only if it
  // turns out to need a write (a turn timed out, someone left) run it again as a real transaction.
  async function peek(work) {
    const needsWrite = Symbol('needs write'), refuse = () => { throw needsWrite; };
    try { return await work({ get: read, set: refuse, update: refuse, create: refuse, delete: refuse }); }
    catch (error) { if (error !== needsWrite) throw error; return runTransaction(work); }
  }

  const forgetAll = () => { for (const path of rows.keys()) forget(path); };

  return { collection: name => db.collection(name), runTransaction, read, peek, forgetAll };
}

// The game modules are also used on their own (in tests) with a plain database.
const peek = (db, work) => db.peek ? db.peek(work) : db.runTransaction(work);

module.exports = { createReadCache, peek, TTL_MS };
