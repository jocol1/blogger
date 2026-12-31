const fs = require('node:fs/promises');
const path = require('node:path');

// Same read-before-write contract on Firestore and the single-process local preview.
function createStore(db, file = path.join(__dirname, '../../data/len.json')) {
  if (db) {
    const col = name => db.collection('len_' + name);
    return {
      get: async (name, id) => (await col(name).doc(id).get()).data(),
      async list(name, field, value) {
        const query = field ? col(name).where(field, '==', value) : col(name);
        return (await query.get()).docs.map(doc => doc.data());
      },
      run: fn => db.runTransaction(tx => fn({
        get: async (name, id) => (await tx.get(col(name).doc(id))).data(),
        set: (name, row) => tx.set(col(name).doc(row.id), row)
      }))
    };
  }
  let queue = Promise.resolve();
  let state;
  async function read() {
    if (!state) {
      const raw = await fs.readFile(file, 'utf8').catch(e => {
        if (e.code !== 'ENOENT') throw e;
        return '{}';
      });
      state ||= JSON.parse(raw);
    }
    return state;
  }
  return {
    get: async (name, id) => structuredClone((await read())[name + '/' + id]),
    async list(name, field, value) {
      return Object.entries(await read()).filter(([key, row]) =>
        key.startsWith(name + '/') && (!field || row[field] === value)).map(([, row]) => structuredClone(row));
    },
    run(fn) {
      const job = queue.then(async () => {
        const next = { ...await read() };
        const result = await fn({
          get: async (name, id) => structuredClone(next[name + '/' + id]),
          set: (name, row) => { next[name + '/' + row.id] = structuredClone(row); }
        });
        await fs.mkdir(path.dirname(file), { recursive: true });
        await fs.writeFile(file + '.tmp', JSON.stringify(next), { mode: 0o600 });
        await fs.rename(file + '.tmp', file);
        state = next;
        return result;
      });
      queue = job.catch(() => {});
      return job;
    }
  };
}
module.exports = { createStore };
