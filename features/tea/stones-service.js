const R=require('../../public/tea/stones-rules').TeaStonesRules;
module.exports={key:'stones',rules:require('./stones'),solo:{
  most:20*60*1000,
  write:rng=>({seed:Math.floor(rng()*2**31)}),
  judge({seed},input){
    const run=R.replay(seed,input?.character,input?.shots);if(!run)return null;
    const won=run.winners.includes(0),score=won?Math.max(1,1000+run.hp[0]*10-run.turn*5):100-run.hp[1];
    return {ms:run.ms,best:score,far:0,result:{won,score,hp:run.hp,turns:run.turn}};
  },
}};
