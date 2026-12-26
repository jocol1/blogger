const crypto=require('node:crypto');
const {ArcadeError}=require('./arcade');
const R=require('../../public/tea/stones-rules').TeaStonesRules;
const SELECT=25000, TURN=15000, RECOVER=800;
function create({players,names,tableId,at,rng=Math.random,version=2}){
  if(players.length!==2)throw new ArcadeError(409,'Choose exactly two players.','stones_two');
  return {id:crypto.randomUUID(),version:0,status:'active',tableId,names,result:null,finishedAt:0,
    players:players.map(id=>({id,ready:false,left:false})),run:R.start(Math.floor(rng()*2**31),undefined,version),phase:'select',until:at+SELECT,shotAt:0,readyAt:at};
}
function finish(row,reason,at,winners=[]){
  if(row.status!=='active')return false;
  row.status='finished';row.phase='end';row.result={reason,winners};row.version++;return true;
}
function begin(row,at){row.phase='aim';row.readyAt=at;row.until=at+TURN;row.version++;}
function fire(row,angle,power,skill,at){
  const shot=R.shoot(row.run,angle,power,skill);
  if(!shot)throw new ArcadeError(400,'Invalid throw or skill is cooling down.','stones_bad_shot');
  row.phase='flight';row.shotAt=at;row.readyAt=at+shot.hit.t+RECOVER;row.until=row.readyAt;row.version++;
}
function step(row,at){
  if(row.status!=='active'||at<row.until)return false;
  if(row.phase==='select')begin(row,at);
  else if(row.phase==='flight'){
    if(row.run.out)return finish(row,'hp',at,row.run.winners.map(i=>row.players[i].id));
    begin(row,at);
  }else if(row.phase==='aim'){
    // A silent player loses a turn, with a visible timeout. No random free hits.
    row.run.last=null;row.run.turn++;row.run.side=1-row.run.side;if(row.run.moved)row.run.moved[row.run.side]=false;
    row.run.wind=R.wind(row.run.seed,row.run.turn);row.timedOut=at;
    if(row.run.turn>=(row.run.v===2?24:R.MAX_TURNS)){const best=Math.max(...row.run.hp);return finish(row,'time',at,row.players.filter((p,i)=>row.run.hp[i]===best).map(p=>p.id));}
    begin(row,at);
  }
  return true;
}
function input(row,id,msg,at){
  if(row.status!=='active'||msg?.game!==row.id)return;
  step(row,at);
  const side=row.players.findIndex(p=>p.id===id&&!p.left);if(side<0)return;
  if(msg.type==='choose'){
    if(row.phase!=='select'||!R.CAST.includes(msg.character))throw new ArcadeError(400,'Choose a character.','stones_choose');
    row.run.characters[side]=msg.character;row.players[side].ready=true;row.version++;
    if(row.players.every(p=>p.ready))begin(row,at);
  }else if(msg.type==='move'||msg.type==='guard'){
    if(row.phase!=='aim'||row.run.side!==side||msg.turn!==row.run.turn)throw new ArcadeError(409,'Wait for your turn.','stones_turn');
    const changed=msg.type==='move'?R.move(row.run,side,msg.dir):R.guard(row.run,side);
    if(!changed)throw new ArcadeError(400,'That action is unavailable.','stones_action');
    row.version++;
  }else if(msg.type==='shot'){
    if(row.phase!=='aim'||row.run.side!==side||msg.turn!==row.run.turn)throw new ArcadeError(409,'Wait for your turn.','stones_turn');
    fire(row,msg.angle,msg.power,msg.skill,at);
  }else throw new ArcadeError(400,'Invalid input.','stones_bad_shot');
}
function leave(row,id,at){const p=row.players.find(p=>p.id===id);if(!p||p.left||row.status!=='active')return false;p.left=true;return finish(row,'left',at,row.players.filter(p=>!p.left).map(p=>p.id));}
function view(row,at){if(!row)return null;const {id,version,status,tableId,result,run,phase,until,shotAt,readyAt,timedOut}=row;return {id,version,status,tableId,result,run,phase,until,shotAt,readyAt,timedOut,serverNow:at,players:row.players.map(p=>({...p,name:row.names[p.id]}))};}
// The shared fixed-step rules recreate the flight; HP and the impact remain authoritative.
function wireView(row,at){const state=view(row,at);if(state?.run.last)state.run={...state.run,last:{...state.run.last,trace:null}};return state;}
module.exports={create,step,input,leave,finish,view,wireView,away:()=>false,back:()=>false,SELECT,TURN};
