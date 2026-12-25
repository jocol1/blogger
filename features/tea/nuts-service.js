// "Lạc với hạt dưa" as one of the café's small games (see arcade.js): how a run alone is handed out and judged.
const R = require('../../public/tea/nuts-rules').TeaNutsRules;

module.exports = {
  key: 'nuts', rules: require('./nuts'),
  solo: {
    most: R.END,
    write: rng => ({ seed: Math.floor(rng() * 2 ** 31) }),
    judge(given, input) {
      const run = R.replay(given.seed, input?.taps); if (!run) return null;
      return { ms: run.outAt, best: run.placed, far: 0, result: { outcome: run.out, placed: run.placed, ms: run.outAt } };
    },
  },
};
