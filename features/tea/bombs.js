const crypto=require('node:crypto');
const {ArcadeError}=require('./arcade');
const R=require('../../public/tea/bombs-rules').TeaBombsRules;
const SELECT=20000,READY=3000,AWAY=12000;
function create({players,names,tableId,at,rng=Math.random}){
  if(players.length<2||players.length>4)throw new ArcadeError(409,'Choose two to four players.','bombs_players');
  return {id:crypto.randomUUID(),version:0,status:'active',tableId,names,result:null,finishedAt:0,phase:'select',until:at+SELECT,startAt:0,
    run:R.start(Math.floor(rng()*2**31),players.map((_,i)=>R.CAST[i%3])),players:players.map(id=>({id,ready:false,left:false})),away:{},sentAt:at,replaceable:false};
}
function finish(row,reason,at,winners=[]){if(row.status!=='active')return false;row.status='finished';row.phase='end';row.result={reason,winners};row.version++;row.replaceable=false;return true;}
function begin(row,at){row.phase='ready';row.startAt=at+READY;row.until=row.startAt;row.version++;row.replaceable=false;}
function resolved(row,at){return row.run.out?finish(row,row.run.reason||'last',at,row.run.winners.map(i=>row.players[i].id)):false;}
function step(row,at){
  if(row.status!=='active')return false;
  if(row.phase==='select'){if(at<row.until)return false;begin(row,at);return true;}
  if(at<row.startAt)return false;
  const was=row.phase,event=row.run.event;row.phase='play';
  R.advance(row.run,at-row.startAt);
  for(let i=0;i<row.players.length;i++){const p=row.players[i];if(row.away[p.id]!==undefined&&at-row.away[p.id]>=AWAY)R.leave(row.run,i);}
  if(resolved(row,at))return true;
  if(was==='play'&&at-row.sentAt<100&&event===row.run.event)return false;
  row.sentAt=at;row.replaceable=was==='play'&&event===row.run.event;row.version++;return true;
}
function input(row,id,msg,at){
  if(row.status!=='active'||msg?.game!==row.id)return;step(row,at);
  const i=row.players.findIndex(p=>p.id===id&&!p.left);if(i<0)return;
  if(msg.type==='choose'){
    if(row.phase!=='select'||!R.CAST.includes(msg.character))throw new ArcadeError(400,'Choose Spin, Smash or Mochi.','bombs_choose');
    row.run.players[i].character=msg.character;row.players[i].ready=true;row.version++;row.replaceable=false;
    if(row.players.every(p=>p.ready))begin(row,at);return;
  }
  if(row.phase!=='play')throw new ArcadeError(409,'Wait for the countdown.','bombs_wait');
  if(!R.valid(msg))throw new ArcadeError(400,'Invalid controls.','bombs_input');
  const p=row.run.players[i];if(msg.seq<=p.seq||!p.alive)return;
  const event=row.run.event;R.input(row.run,i,msg);
  if(!resolved(row,at)&&event!==row.run.event){row.version++;row.replaceable=false;}
}
function leave(row,id,at){
  const i=row.players.findIndex(p=>p.id===id&&!p.left);if(i<0||row.status!=='active')return false;
  row.players[i].left=true;R.leave(row.run,i);row.version++;row.replaceable=false;
  const here=row.players.filter(p=>!p.left);if(here.length<2)return finish(row,'left',at,here.map(p=>p.id));
  resolved(row,at);return true;
}
function away(row,id,at){const i=row.players.findIndex(p=>p.id===id);if(i<0||row.status!=='active')return false;row.away[id]=at;row.run.players[i].dir=0;row.run.players[i].until=0;row.version++;row.replaceable=false;return true;}
function back(row,id){if(!Object.hasOwn(row.away,id))return false;delete row.away[id];row.version++;row.replaceable=false;return true;}
function view(row,at){if(!row)return null;const {id,version,status,tableId,phase,until,startAt,result,run}=row;return {id,version,status,tableId,phase,until,startAt,result,run,serverNow:at,players:row.players.map(p=>({...p,name:row.names[p.id]}))};}
module.exports={create,input,step,leave,away,back,finish,view,replaceable:row=>row.replaceable,SELECT,READY,AWAY};
