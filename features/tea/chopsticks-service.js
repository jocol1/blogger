const R = require('../../public/tea/chopsticks-rules').TeaChopsticksRules;

module.exports = {
  key: 'chopsticks', rules: require('./chopsticks'),
  solo: {
    most: R.END,
    write: rng => ({ seed: Math.floor(rng() * 2 ** 31) }),
    judge({ seed }, input) {
      const run = R.replay(seed, input?.taps);
      if (!run) return null;
      const { score, count } = run.players[0];
      return { ms: run.outAt, best: score, far: 0, result: { outcome: run.out, score, count, ms: run.outAt } };
    },
  },
};
