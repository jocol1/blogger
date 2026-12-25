const R = require('../../public/tea/downhill-rules').TeaDownhillRules;

module.exports = {
  key: 'downhill', rules: require('./downhill'),
  solo: {
    most: R.MOST,
    write: rng => ({ seed: Math.floor(rng() * 2 ** 31) }),
    judge({ seed }, input) {
      const run=R.replay(seed,input?.turns);
      if (!run) return null;
      // The shared leaderboard sorts descending. A finish always beats any partial run.
      const distance=Math.floor(run.d), best=run.out==='home' ? (R.MOST-run.now)/100 : 0;
      return { ms:run.now, best, far:distance, result:{ outcome:run.out, distance, ms:run.now, falls:run.falls } };
    },
  },
};
