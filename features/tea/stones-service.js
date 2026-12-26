const R=require('../../public/tea/stones-rules').TeaStonesRules;
module.exports={key:'stones',rules:require('./stones'),solo:{
  most:20*60*1000,
  write:(rng,options)=>({seed:Math.floor(rng()*2**31),version:options?.version===2?2:1}),
  judge({seed,version=1},input){
    const run=R.replay(seed,input?.character,input?.shots,version);if(!run)return null;
    const won=run.winners.includes(0),score=won?Math.max(1,1000+run.hp[0]*10-run.turn*5):100-run.hp[1];
    return {ms:run.ms,best:score,far:0,result:{won,score,hp:run.hp,turns:run.turn}};
  },
}};
