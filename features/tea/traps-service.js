const R=require('../../public/tea/traps-rules').TeaTrapsRules;
module.exports={key:'traps',rules:require('./traps'),solo:{most:R.MOST+5000,write:rng=>({seed:Math.floor(rng()*2**31)}),judge({seed},input){
  const run=R.replay(seed,input?.character,input?.actions);if(!run)return null;
  const p=run.players[0],won=run.winners.includes(0),score=(won?1000:0)+p.score*100+p.finishes*25;
  return {ms:run.now,best:score,far:0,result:{won,score,points:p.score,finishes:p.finishes,ms:run.now}};
}}};
