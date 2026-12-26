const crypto=require('node:crypto');
const {ArcadeError}=require('./arcade');
const R=require('../../public/tea/traps-rules').TeaTrapsRules;
const SELECT=20000,GRACE=350,AWAY=12000;
function create({players,names,tableId,at,rng=Math.random}){
  if(players.length<2||players.length>4)throw new ArcadeError(409,'Choose two to four players.','traps_players');
  return {id:crypto.randomUUID(),version:0,status:'active',tableId,names,result:null,finishedAt:0,phase:'select',until:at+SELECT,startAt:0,
    run:R.start(Math.floor(rng()*2**31),players.map((_,i)=>R.CAST[i%3])),players:players.map(id=>({id,ready:false,left:false})),away:{},seen:players.map(()=>0),pending:[],sentAt:at,replaceable:false};
}
function finish(row,reason,at,winners=[]){if(row.status!=='active')return false;row.status='finished';row.phase='end';row.result={reason,winners};row.version++;row.replaceable=false;return true;}
function begin(row,at){row.phase='game';row.startAt=at;row.version++;row.replaceable=false;}
function resolved(row,at){return row.run.out?finish(row,'score',at,row.run.winners.map(i=>row.players[i].id)):false;}
function step(row,at){
  if(row.status!=='active')return false;
  if(row.phase==='select'){if(at<row.until)return false;begin(row,at);return true;}
  const event=row.run.event,to=Math.max(0,at-row.startAt-GRACE);
  while(row.pending.length&&row.pending[0].t<=to){const c=row.pending.shift();R.advance(row.run,c.t);R.input(row.run,c.i,c);}
  R.advance(row.run,to);
  for(let i=0;i<row.players.length;i++)if(row.away[row.players[i].id]!==undefined&&at-row.away[row.players[i].id]>=AWAY){row.players[i].left=true;R.leave(row.run,i);}
  const here=row.players.filter(p=>!p.left);if(here.length<2)return finish(row,'left',at,here.map(p=>p.id));
  if(resolved(row,at))return true;
  if(at-row.sentAt<100&&event===row.run.event)return false;
  row.sentAt=at;row.replaceable=event===row.run.event;row.version++;return true;
}
function input(row,id,msg,at){
  if(row.status!=='active'||msg?.game!==row.id)return;step(row,at);
  const i=row.players.findIndex(p=>p.id===id&&!p.left);if(i<0)return;
  if(msg.type==='choose'){
    if(row.phase!=='select'||!R.CAST.includes(msg.character))throw new ArcadeError(400,'Choose Spin, Smash or Mochi.','traps_choose');
    row.run.players[i].character=msg.character;row.players[i].ready=true;row.version++;row.replaceable=false;if(row.players.every(p=>p.ready))begin(row,at);return;
  }
  if(row.phase==='select'||!R.valid(msg))throw new ArcadeError(400,'Invalid action.','traps_input');
  if(msg.seq<=row.seen[i])return;
  if(msg.round!==row.run.round)return;
  if(['place','pass'].includes(msg.type)){
    if(row.run.phase!=='build')throw new ArcadeError(409,'Wait for the next building phase.','traps_phase');
    if(msg.type==='place'&&!R.canPlace(row.run,i,msg.kind,msg.x,msg.y))throw new ArcadeError(400,'You cannot build there.','traps_place');
    row.seen[i]=msg.seq;R.input(row.run,i,msg);row.version++;row.replaceable=false;return;
  }
  if(row.run.phase!=='race')return;
  if(!Number.isInteger(msg.t)||msg.t<0||msg.t%R.STEP||msg.t>at-row.startAt+100||msg.t>R.MOST)throw new ArcadeError(400,'Invalid input time.','traps_input');
  row.seen[i]=msg.seq;row.pending.push({i,seq:msg.seq,round:msg.round,type:msg.type,dir:msg.dir,t:Math.max(row.run.now,msg.t)});row.pending.sort((a,b)=>a.t-b.t||a.seq-b.seq);
}
function leave(row,id,at){const i=row.players.findIndex(p=>p.id===id&&!p.left);if(i<0||row.status!=='active')return false;row.players[i].left=true;R.leave(row.run,i);row.pending=row.pending.filter(c=>c.i!==i);row.version++;row.replaceable=false;const here=row.players.filter(p=>!p.left);if(here.length<2)return finish(row,'left',at,here.map(p=>p.id));resolved(row,at);return true;}
function away(row,id,at){const i=row.players.findIndex(p=>p.id===id);if(i<0||row.status!=='active')return false;row.away[id]=at;row.pending=row.pending.filter(c=>c.i!==i);Object.assign(row.run.players[i],{dir:0,vx:0,until:0,seq:row.seen[i]});row.version++;row.replaceable=false;return true;}
function back(row,id){if(!Object.hasOwn(row.away,id))return false;delete row.away[id];row.version++;row.replaceable=false;return true;}
function view(row,at){if(!row)return null;const {id,version,status,tableId,until,startAt,result,run,seen}=row;const snap={...run,players:run.players.map(p=>({...p,x:Math.round(p.x*100)/100,y:Math.round(p.y*100)/100,vx:Math.round(p.vx*100)/100,vy:Math.round(p.vy*100)/100}))};return {id,version,status,tableId,phase:status==='finished'?'end':row.phase==='select'?'select':run.phase,until,startAt,result,run:snap,seen,serverNow:at,players:row.players.map(p=>({...p,name:row.names[p.id]}))};}
module.exports={create,input,step,leave,away,back,finish,view,replaceable:row=>row.replaceable,SELECT,GRACE,AWAY};
