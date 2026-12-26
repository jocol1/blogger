const R = require('../../public/tea/puff-rules').TeaPuffRules;
module.exports = {
  key:'puff',rules:require('./puff'),
  solo:{
    most:R.MOST+30000,
    write:rng=>({seed:Math.floor(rng()*2**31)}),
    judge({seed},input){
      const run=R.replay(seed,input?.character,input?.actions);
      if(!run)return null;
      const p=run.players[0],won=run.winners.includes(0);
      const score=Math.max(0,p.score*100+(won?500:0));
      return {ms:run.now,best:score,far:0,result:{won,score,kills:p.kills,self:p.self}};
    }
  }
};
