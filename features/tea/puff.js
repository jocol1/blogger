const crypto=require('node:crypto');
const {ArcadeError}=require('./arcade');
const R=require('../../public/tea/puff-rules').TeaPuffRules;
const SELECT=20000,READY=3000,AWAY=12000;
function create({players,names,tableId,at,rng=Math.random}){
  if(players.length<2||players.length>4)throw new ArcadeError(409,'Choose two to four players.','puff_players');
  return {id:crypto.randomUUID(),version:0,status:'active',tableId,names,result:null,finishedAt:0,
    phase:'select',until:at+SELECT,startAt:0,sentAt:at,replaceable:false,away:{},
    players:players.map(id=>({id,ready:false,left:false})),
    run:R.start(Math.floor(rng()*2**31),players.map((_,i)=>R.CAST[i%3]))};
}
function change(row,volatile=false){row.version++;row.replaceable=volatile;return true;}
function finish(row,reason,at,winners=[]){
  if(row.status!=='active')return false;
  row.status='finished';row.phase='end';row.result={reason,winners};return change(row);
}
function step(row,at){
  if(row.status!=='active')return false;
  const before=row.version,phase=row.phase,event=row.run.event;
  row.players.forEach((p,i)=>{
    if(!p.left&&Object.hasOwn(row.away,p.id)&&at-row.away[p.id]>=AWAY){
      p.left=true;R.leave(row.run,i);change(row);
    }
  });
  if(row.run.out)return finish(row,'left',at,row.run.winners.map(i=>row.players[i].id));
  if(row.phase==='select'){
    if(at>=row.until||row.players.every(p=>p.ready||p.left)){
      row.phase='ready';row.startAt=row.until=at+READY;change(row);
    }
  }else if(at>=row.startAt){
    row.phase='play';R.advance(row.run,at-row.startAt);
    if(row.run.out)return finish(row,'score',at,row.run.winners.map(i=>row.players[i].id));
    const important=phase!=='play'||event!==row.run.event||row.version!==before;
    if(important||at-row.sentAt>=100){row.sentAt=at;change(row,!important);}
  }
  return row.version!==before;
}
function input(row,id,msg,at){
  if(row.status!=='active'||msg?.game!==row.id)return;
  step(row,at);
  const i=row.players.findIndex(p=>p.id===id&&!p.left);
  if(i<0||row.status!=='active')return;
  if(msg.type==='choose'){
    if(row.phase!=='select'||!R.CAST.includes(msg.character))throw new ArcadeError(400,'Choose a character.','puff_choose');
    if(row.players[i].ready)return;
    row.run.players[i].character=msg.character;row.players[i].ready=true;change(row);step(row,at);return;
  }
  if(row.phase!=='play'||!R.valid(msg))throw new ArcadeError(400,'Invalid action.','puff_input');
  if(msg.seq<=row.run.players[i].seq)return;
  R.input(row.run,i,msg);change(row);
}
function leave(row,id,at){
  const i=row.players.findIndex(p=>p.id===id&&!p.left);
  if(i<0||row.status!=='active')return false;
  row.players[i].left=true;R.leave(row.run,i);change(row);step(row,at);return true;
}
function away(row,id,at){
  const i=row.players.findIndex(p=>p.id===id&&!p.left);
  if(i<0||row.status!=='active')return false;
  row.away[id]=at;row.run.players[i].charging=-1;return change(row);
}
function back(row,id,at){
  const changed=step(row,at);
  if(!Object.hasOwn(row.away,id))return changed;
  delete row.away[id];return change(row);
}
function view(row,at){
  if(!row)return null;
  const {id,version,status,tableId,phase,until,startAt,result,run}=row;
  const players=run.players.map(p=>({...p,x:Math.round(p.x*10)/10,y:Math.round(p.y*10)/10,
    vx:Math.round(p.vx),vy:Math.round(p.vy)}));
  const snapshot={...run,players,events:run.events.filter(e=>run.now-e.t<1600)};
  return {id,version,status,tableId,phase,until,startAt,result,run:snapshot,serverNow:at,
    players:row.players.map(p=>({...p,name:row.names[p.id]}))};
}
module.exports={create,input,step,leave,away,back,finish,view,replaceable:row=>row.replaceable,SELECT,READY,AWAY};
