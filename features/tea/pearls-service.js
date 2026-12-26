const R = require('../../public/tea/pearls-rules').TeaPearlsRules;
module.exports = {
  key:'pearls', rules:require('./pearls'),
  solo:{
    most:300000,
    write:rng=>({seed:Math.floor(rng()*2**31)}),
    judge({seed},input) {
      const result=R.replay(seed,input?.shots);
      return result && {ms:R.ROUNDS*R.DURATION,best:result.score,far:0,result};
    }
  }
};
