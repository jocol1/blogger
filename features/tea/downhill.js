// One shared clock, independent pairs. Commit collisions only behind the network window.
// Pending steering lets each phone replay the driver's unacknowledged inputs
// from the last confirmed position without guessing a second time.
const crypto = require('node:crypto');
const { ArcadeError } = require('./arcade');
const R = require('../../public/tea/downhill-rules').TeaDownhillRules;
const READY_MS=4500, GRACE=360, INTERVAL=100;

function create({ players, names, tableId, at, rng=Math.random }) {
  if (players.length<2 || players.length>8) throw new ArcadeError(409,'Need 2–8 players.','need_players');
  const seed=Math.floor(rng()*2**31), teams=[];
  for (let i=0; i<players.length; i+=2) {
    const ids=players.slice(i,i+2);
    teams.push({ ids, run:R.start(ids.length===1), changes:[] });
  }
  return {
    id:crypto.randomUUID(), version:0, status:'active', tableId, names, seed, road:R.course(seed),
    result:null, finishedAt:0, startAt:at+READY_MS, sentAt:at+READY_MS-INTERVAL,
    players:players.map(id=>({ id, left:false, last:-1, late:0 })), teams,
  };
}
function finish(row,reason,at,winners=[]) {
  if (row.status!=='active') return false;
  row.result={ reason,winners }; row.status='finished'; row.version++;
  return true;
}
function step(row,at) {
  if (row.status!=='active' || at<row.startAt) return false;
  const now=at-row.startAt-GRACE;
  for (const {run,changes} of row.teams) {
    const count=R.advance(run,row.road,now,changes);
    if (count) changes.splice(0,count);
  }
  const home=row.teams.filter(team=>team.run.out==='home');
  if (home.length) {
    const first=Math.min(...home.map(team=>team.run.now));
    return finish(row,'home',at,home.filter(team=>team.run.now===first).flatMap(team=>team.ids));
  }
  if (row.teams.every(team=>team.run.out)) return finish(row,'out',at);
  if (at-row.sentAt<INTERVAL) return false;
  row.sentAt=at; row.version++; return true;
}
function steer(row,id,t,dir) {
  const team=row.teams.find(team=>team.ids.includes(id));
  if (!team || team.run.out) return;
  const side=team.ids.indexOf(id), {changes}=team;
  const same=changes.find(input=>input[0]===t && input[1]===side);
  if (same) same[2]=dir;
  else { changes.push([t,side,dir]); changes.sort((a,b)=>a[0]-b[0]); }
}
function input(row,id,msg,at) {
  const p=row.players.find(p=>p.id===id);
  if (!p || p.left || row.status!=='active' || msg?.game!==row.id) return;
  const { t, dir }=msg, now=at-row.startAt;
  if (!R.valid(t,dir) || t>now+80 || t<p.last) throw new ArcadeError(400,'Invalid steering.','bad_steer');
  p.last=t;
  // A late release must still stop a turn. Never rewind a confirmed collision.
  if (now-t>GRACE) p.late++;
  steer(row,id,Math.max(t,Math.floor((now-GRACE)/R.STEP)*R.STEP),dir);
}
function away(row,id,at) {
  if (row.status!=='active') return false;
  const p=row.players.find(p=>p.id===id);
  if (p) steer(row,id,Math.max(0,p.last,Math.floor((at-row.startAt)/R.STEP)*R.STEP),0);
  return false;
}
function leave(row,id,at) {
  const p=row.players.find(p=>p.id===id);
  if (!p || p.left || row.status!=='active') return false;
  p.left=true; row.version++;
  const team=row.teams.find(team=>team.ids.includes(id)), side=team.ids.indexOf(id);
  team.ids.splice(side,1);
  if (!team.ids.length) team.run.out='left';
  else {
    team.changes=team.changes.filter(c=>c[1]!==side).map(([t,,dir])=>[t,0,dir]);
    team.run.pair[0].steer=team.run.pair[1-side].steer;
    team.run.pair[1].steer=0; team.run.sleeping=true; team.run.strain=0;
  }
  const here=row.players.filter(p=>!p.left);
  if (here.length<2) return finish(row,'left',at,here.map(p=>p.id));
  step(row,at); return true;
}
function view(row,at) {
  if (!row) return null;
  const { id,version,status,tableId,startAt,seed,result }=row;
  return { id,version,status,tableId,startAt,seed,result,serverNow:at,
    players:row.players.map(p=>({...p,name:row.names[p.id]})),
    teams:row.teams.map(({ids,run,changes})=>({ ids,run,changes })),
  };
}
module.exports={ create,input,step,view,away,back:()=>false,leave,finish,READY_MS,GRACE };
