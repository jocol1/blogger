const crypto = require('node:crypto');
const { ArcadeError } = require('./arcade');
const R = require('../../public/tea/pearls-rules').TeaPearlsRules;
const AIM = 12000, AWAY = 15000;

function create({players,names,tableId,at,rng=Math.random}) {
  if (players.length<2 || players.length>4) throw new ArcadeError(409,'Choose two to four players.','pearls_players');
  return {id:crypto.randomUUID(),tableId,version:0,status:'active',phase:'aim',round:1,until:at+AIM,
    result:null,finishedAt:0,seed:Math.floor(rng()*2**31),
    players:players.map(id=>({id,name:names[id],score:0,peak:0,used:{},left:false,away:null,shot:null})),names};
}
function finish(row,reason,at,winners=[]) {
  if (row.status!=='active') return false;
  Object.assign(row,{status:'finished',phase:'end',result:{reason,winners}});
  row.version++;
  return true;
}
function step(row,at) {
  if (row.status!=='active') return false;
  const version=row.version;
  for (const p of row.players) {
    if (!p.left && p.away!==null && at-p.away>=AWAY) {p.left=true;row.version++;}
  }
  const here=row.players.filter(p=>!p.left);
  if (here.length<2) return finish(row,'left',at,here.map(p=>p.id));
  if (row.phase==='aim' && (at>=row.until || here.every(p=>p.shot))) {
    row.phase='fly';
    row.until=at+R.DURATION;
    row.version++;
  } else if (row.phase==='fly' && at>=row.until) {
    const run=R.advance(R.launch(row.seed,row.round,row.players.map(p=>p.shot)),R.DURATION);
    row.players.forEach((p,i)=>{
      p.score+=run.players[i].score;
      p.peak=Math.max(p.peak,run.players[i].hits);
      p.shot=null;
    });
    if (row.round===R.ROUNDS) {
      const high=Math.max(...here.map(p=>p.score));
      return finish(row,'score',at,here.filter(p=>high && p.score===high).map(p=>p.id));
    }
    row.round++;
    row.phase='aim';
    row.until=at+AIM;
    row.version++;
  }
  return version!==row.version;
}
function input(row,id,msg,at) {
  if (msg?.game!==row.id) return;
  step(row,at);
  const p=row.players.find(p=>p.id===id&&!p.left);
  if (!p || row.phase!=='aim' || msg.round!==row.round || p.shot) return;
  if (!R.valid(msg) || (p.used[msg.hero]||0)>=2) throw new ArcadeError(400,'Invalid shot.','pearls_input');
  p.shot={hero:msg.hero,angle:msg.angle};
  p.used[msg.hero]=(p.used[msg.hero]||0)+1;
  row.version++;
  step(row,at);
}
function leave(row,id,at) {
  const p=row.players.find(p=>p.id===id&&!p.left);
  if (!p || row.status!=='active') return false;
  if (row.phase==='aim') p.shot=null;
  p.left=true;row.version++;
  step(row,at);
  return true;
}
function away(row,id,at) {
  const p=row.players.find(p=>p.id===id&&!p.left);
  if (p && p.away===null && row.status==='active') p.away=at;
  return false;
}
function back(row,id,at) {
  const p=row.players.find(p=>p.id===id);
  const changed=step(row,at);
  if (p) p.away=null;
  return changed;
}
function view(row,at) {
  if (!row) return null;
  const {id,version,status,tableId,phase,until,seed,round,result}=row;
  // Keep opponents' angles private until everyone has committed.
  return {id,version,status,tableId,phase,until,seed,round,result,serverNow:at,
    players:row.players.map(({id,name,score,peak,left,shot,used})=>({
      id,name,score,peak,left,used:{...used},ready:!!shot,shot:phase==='fly'?shot:null
    }))};
}
module.exports={create,step,input,finish,leave,away,back,view,AIM,AWAY};
