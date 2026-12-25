// "Đậu phụ né dao" as one of the café's small games (see arcade.js): how a run alone is handed out and judged.
const R = require('../../public/tea/tofu-rules').TeaTofuRules;
const { write, END, STAGE } = require('./tofu-beats');

module.exports = {
  key: 'tofu', rules: require('./tofu'),
  solo: {
    most: END / R.TICKS * 1000,
    write: rng => ({ beats: write(rng), end: END, stage: STAGE }),
    judge(run, input) {
      const path = R.unpack(input?.path); if (!path || path.length > END / R.EVERY + 1) return null;
      const { done, left, tick } = R.replay(run.beats, path, 0, END); if (!done) return null;
      // best: per cent left on arrival, 0 for those who never arrived. far: centimetres along the board.
      const far = tick / END * R.LENGTH; return { ms: tick / R.TICKS * 1000, best: done === 'home' ? left : 0, far, result: { outcome: done, left, far } };
    },
  },
};
