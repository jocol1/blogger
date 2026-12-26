const R=require('../../public/tea/bombs-rules').TeaBombsRules;
module.exports={key:'bombs',rules:require('./bombs'),solo:{
  most:R.MOST+5000,
  write:rng=>({seed:Math.floor(rng()*2**31)}),
  judge({seed},input){
    const run=R.replay(seed,input?.character,input?.actions);if(!run)return null;
    const me=run.players[0],won=run.winners.includes(0),score=(won?1000:0)+me.kills*200+me.crates*20+Math.floor(run.now/1000);
    return {ms:run.now,best:score,far:0,result:{won,score,kills:me.kills,crates:me.crates,ms:run.now}};
  },
}};
