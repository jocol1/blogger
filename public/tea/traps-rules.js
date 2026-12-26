// Original build-and-race café game. One fixed simulation is used for solo proof and table play.
(function(root){
  'use strict';
  const T=32,W=28,H=14,STEP=20,ROUNDS=5,BUILD=15000,READY=3000,RACE=25000,RECAP=4000,MOST=240000;
  const CAST=['spin','smash','mochi'],KINDS=['bridge','crate','spikes','spring','saw'],PW=18,PH=34,GRAVITY=1000;
  const BASE=[{id:-1,x:0,y:384,w:192,h:64,fixed:true},{id:-2,x:288,y:384,w:192,h:64,fixed:true},{id:-3,x:576,y:384,w:320,h:64,fixed:true}];
  const copy=v=>JSON.parse(JSON.stringify(v));
  const overlap=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
  const body=p=>({x:p.x-PW/2,y:p.y-PH,w:PW,h:PH});
  const solid=o=>o.kind==='bridge'||o.kind==='crate'||o.kind==='spring'||o.fixed;
  const solids=run=>[...BASE,...run.objects.filter(o=>!o.broken&&solid(o))];
  function roll(seed,n){let v=(seed^Math.imul(n+1,2654435761))>>>0;v=Math.imul(v^(v>>>16),0x7feb352d);return (v^(v>>>15))>>>0;}
  function draft(seed,round,i){const n=roll(seed,round*4+i);return ['bridge',n%2?'spikes':'saw',(n>>>2)%2?'spring':'crate'];}
  function start(seed,characters=['spin','smash'],solo=false){
    return {seed,now:0,phase:'build',until:BUILD,round:1,solo,objects:[],nextObject:0,event:0,events:[],recap:null,out:false,winners:[],
      players:characters.map((character,i)=>({character,bot:solo&&i>0,active:true,seq:0,score:0,delta:0,traps:0,finishes:0,placed:false,draft:draft(seed,1,i),x:48+i*13,y:384,vx:0,vy:0,dir:0,facing:1,until:0,grounded:true,coyote:0,jumpUntil:0,airUsed:false,skillAt:0,dashUntil:0,alive:true,finished:false,finishAt:0,planAt:0}))};
  }
  function event(run,type,data={}){run.events.push({n:++run.event,t:run.now,type,...data});if(run.events.length>32)run.events.shift();}
  function shape(kind,gx,gy){
    const x=gx*T,y=gy*T;
    if(kind==='bridge')return{x,y,w:64,h:10};
    if(kind==='crate')return{x,y,w:32,h:32};
    if(kind==='spikes')return{x,y:y+22,w:32,h:10};
    if(kind==='spring')return{x,y:y+20,w:32,h:12};
    return{x:x+2,y:y+2,w:28,h:28};
  }
  function canPlace(run,i,kind,gx,gy){
    const p=run.players[i];if(run.out||run.phase!=='build'||!p?.active||p.placed||!p.draft.includes(kind)||!Number.isInteger(gx)||!Number.isInteger(gy))return false;
    const width=kind==='bridge'?2:1;if(gx<4||gx+width>24||gy<4||gy>12)return false;
    const box=shape(kind,gx,gy);
    if(BASE.some(b=>overlap(box,b)))return false;
    if(run.objects.some(o=>!o.broken&&gy===o.gy&&gx<o.gx+(o.kind==='bridge'?2:1)&&gx+width>o.gx))return false;
    if(run.objects.some(o=>!o.broken&&overlap(box,o)))return false;
    if(['spikes','spring'].includes(kind)&&!solids(run).some(o=>Math.abs(o.y-(box.y+box.h))<.01&&Math.min(box.x+box.w,o.x+o.w)-Math.max(box.x,o.x)>=16))return false;
    return true;
  }
  function allBuilt(run){return run.players.every(p=>!p.active||p.placed);}
  function ready(run){run.phase='ready';run.until=run.now+READY;event(run,'ready');}
  function place(run,i,kind,gx,gy){
    if(!canPlace(run,i,kind,gx,gy))return false;
    run.objects.push({id:++run.nextObject,kind,gx,gy,...shape(kind,gx,gy),owner:i,broken:false});run.players[i].placed=true;event(run,'place',{player:i,kind});
    if(allBuilt(run))ready(run);return true;
  }
  function race(run){
    run.phase='race';run.until=run.now+RACE;
    run.players.forEach((p,i)=>Object.assign(p,{x:48+i*13,y:384,vx:0,vy:0,dir:0,facing:1,until:0,grounded:true,coyote:run.now+100,jumpUntil:0,airUsed:false,skillAt:run.now,dashUntil:0,alive:p.active,finished:false,finishAt:0,planAt:0,delta:0,traps:0}));
    event(run,'race');
  }
  function recap(run){
    const active=run.players.filter(p=>p.active),finished=active.filter(p=>p.finished),easy=active.length>0&&finished.length===active.length;
    const first=finished.length?Math.min(...finished.map(p=>p.finishAt)):0;
    for(const p of run.players){p.delta=p.traps+(p.finished?(easy?1:3+(p.finishAt===first?1:0)):0);p.score+=p.delta;if(p.finished)p.finishes++;}
    run.recap={easy,points:run.players.map(p=>p.delta)};run.phase='recap';run.until=run.now+RECAP;event(run,'recap');
  }
  function finish(run){
    run.out=true;run.phase='end';const active=run.players.map((p,i)=>({p,i})).filter(v=>v.p.active),best=Math.max(...active.map(v=>v.p.score));
    run.winners=best>0?active.filter(v=>v.p.score===best).map(v=>v.i):[];event(run,'end');
  }
  function next(run){
    if(run.round>=ROUNDS)return finish(run);run.round++;run.phase='build';run.until=run.now+BUILD;run.recap=null;
    run.players.forEach((p,i)=>Object.assign(p,{placed:!p.active,draft:draft(run.seed,run.round,i),dir:0,vx:0,vy:0,x:48+i*13,y:384,alive:p.active,finished:false,delta:0}));event(run,'build');
  }
  function valid(msg){
    return msg&&Number.isSafeInteger(msg.seq)&&msg.seq>0&&msg.seq<100000&&Number.isInteger(msg.round)&&msg.round>=1&&msg.round<=ROUNDS&&
      (msg.type==='dir'?[-1,0,1].includes(msg.dir):['jump','skill','pass'].includes(msg.type)||msg.type==='place'&&KINDS.includes(msg.kind)&&Number.isInteger(msg.x)&&Number.isInteger(msg.y));
  }
  function skill(run,p,i){
    if(p.character==='mochi'){
      if(p.grounded||p.airUsed)return false;p.vy=-360;p.airUsed=true;
    }else if(p.character==='spin'){
      if(run.now<p.skillAt)return false;p.dashUntil=run.now+240;p.skillAt=run.now+4000;
    }else{
      if(run.now<p.skillAt)return false;
      const box={x:p.facing>0?p.x:p.x-60,y:p.y-PH-6,w:60,h:PH+12};
      const target=run.objects.filter(o=>!o.broken&&['bridge','crate'].includes(o.kind)&&overlap(box,o)).sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x))[0];
      if(!target)return false;target.broken=true;p.skillAt=run.now+5000;event(run,'break',{player:i,id:target.id});
    }
    event(run,'skill',{player:i,character:p.character});return true;
  }
  function input(run,i,msg){
    const p=run.players[i];if(run.out||!p?.active||!valid(msg)||msg.round!==run.round||msg.seq<=p.seq)return false;p.seq=msg.seq;
    if(run.phase==='build'){
      if(msg.type==='place')return place(run,i,msg.kind,msg.x,msg.y);
      if(msg.type==='pass'&&!p.placed){p.placed=true;event(run,'pass',{player:i});if(allBuilt(run))ready(run);return true;}return false;
    }
    if(run.phase!=='race'||!p.alive||p.finished)return false;
    if(msg.type==='dir'){p.dir=msg.dir;if(msg.dir)p.facing=msg.dir;p.until=run.now+700;return true;}
    if(msg.type==='jump'){p.jumpUntil=run.now+140;return true;}
    if(msg.type==='skill')return skill(run,p,i);return false;
  }
  function simulate(run,p,i,visual=false){
    if(!p.active||!p.alive||p.finished)return;
    const dt=STEP/1000,blocks=solids(run),oldY=p.y;
    if(p.until<=run.now)p.dir=0;
    if(p.jumpUntil>=run.now&&(p.grounded||p.coyote>=run.now)){p.vy=-360;p.grounded=false;p.coyote=0;p.jumpUntil=0;p.airUsed=false;}
    p.vx=run.now<p.dashUntil?p.facing*430:p.dir*180;p.x+=p.vx*dt;
    for(const b of blocks)if(overlap(body(p),b))p.x=p.vx>0?b.x-PW/2:b.x+b.w+PW/2;
    p.x=Math.max(PW/2,Math.min(W*T-PW/2,p.x));p.vy=Math.min(700,p.vy+GRAVITY*dt);p.y+=p.vy*dt;
    const wasGround=p.grounded;p.grounded=false;
    for(const b of blocks){
      if(!overlap(body(p),b))continue;
      if(p.vy>=0&&oldY<=b.y+1){
        p.y=b.y;p.vy=0;p.grounded=true;p.coyote=run.now+100;p.airUsed=false;
        if(b.kind==='spring'){p.vy=-470;p.grounded=false;p.coyote=0;if(!visual)event(run,'spring',{player:i});}
      }else if(p.vy<0&&oldY-PH>=b.y+b.h-1){p.y=b.y+b.h+PH;p.vy=0;}
    }
    if(wasGround&&!p.grounded&&p.vy>=0)p.coyote=run.now+100;
    const hazard=run.objects.find(o=>!o.broken&&['spikes','saw'].includes(o.kind)&&overlap(body(p),o));
    if(hazard||p.y>H*T+64){
      p.alive=false;p.dir=0;if(!visual){if(hazard&&hazard.owner!==i)run.players[hazard.owner].traps++;event(run,'out',{player:i,owner:hazard?.owner??-1});}return;
    }
    if(p.x>=26*T&&p.y<=384){p.finished=true;p.finishAt=run.now;p.dir=0;if(!visual)event(run,'finish',{player:i});}
  }
  function botBuild(run,i){
    const p=run.players[i],order=[...p.draft];if((run.seed+run.round+i)%2)order.reverse();
    for(const kind of order){
      const choices=kind==='bridge'?[[6,11],[15,11],[7,10],[16,10]]:kind==='spring'?[[4,11],[10,11],[20,11]]:kind==='spikes'?[[11,11],[13,11],[21,11]]:kind==='saw'?[[12,10],[19,10],[8,9]]:[[12,11],[20,11],[10,11]];
      for(let n=0;n<choices.length;n++){const [x,y]=choices[(n+i)%choices.length];if(place(run,i,kind,x,y))return;}
    }
    p.placed=true;if(allBuilt(run))ready(run);
  }
  function botRace(run,i){
    const p=run.players[i];if(!p.alive||p.finished||run.now<p.planAt)return;p.planAt=run.now+100;
    const send=(type,extra={})=>input(run,i,{seq:p.seq+1,round:run.round,type,...extra});send('dir',{dir:1});
    const floorAhead=solids(run).some(b=>p.x+28>=b.x&&p.x+28<=b.x+b.w&&b.y>=p.y-2&&b.y<=p.y+12);
    const danger=run.objects.some(o=>!o.broken&&o.x>p.x-8&&o.x<p.x+64&&o.y<p.y&&o.y+o.h>p.y-PH-22);
    if(p.grounded&&(!floorAhead||danger))send('jump');
    if(p.character==='mochi'&&!p.grounded&&!p.airUsed&&p.vy>100)send('skill');
    if(p.character==='spin'&&!p.grounded&&p.vy>0&&!floorAhead)send('skill');
    if(p.character==='smash'&&danger)send('skill');
  }
  function tick(run){
    run.now+=STEP;
    if(run.phase==='build'){
      for(let i=0;i<run.players.length&&run.phase==='build';i++)if(run.players[i].bot&&run.players[i].active&&!run.players[i].placed)botBuild(run,i);
      if(run.phase==='build'&&run.now>=run.until)ready(run);
    }else if(run.phase==='ready'){if(run.now>=run.until)race(run);}
    else if(run.phase==='race'){
      run.players.forEach((p,i)=>{if(p.bot)botRace(run,i);});run.players.forEach((p,i)=>simulate(run,p,i));
      if(run.now>=run.until||run.players.every(p=>!p.active||!p.alive||p.finished)||run.solo&&(!run.players[0].alive||run.players[0].finished))recap(run);
    }else if(run.phase==='recap'&&run.now>=run.until)next(run);
    if(run.now>=MOST&&!run.out)finish(run);
  }
  function advance(run,to){while(!run.out&&run.now+STEP<=Math.min(to,MOST))tick(run);return run;}
  function leave(run,i){const p=run.players[i];if(!p?.active||run.out)return false;p.active=false;p.alive=false;p.dir=0;event(run,'left',{player:i});if(run.phase==='build'&&allBuilt(run))ready(run);return true;}
  function replay(seed,character,actions){
    if(!CAST.includes(character)||!Array.isArray(actions)||actions.length>1200)return null;
    const n=CAST.indexOf(character),run=start(seed,[character,CAST[(n+1)%3],CAST[(n+2)%3],character],true);let last=-1,seq=0;
    for(const a of actions){
      if(!Array.isArray(a))return null;const [at,next,round,type,x,y,kind]=a;
      const size=type==='place'?7:type==='dir'?5:4,msg={seq:next,round,type,dir:x,x,y,kind};
      if(a.length!==size||!Number.isInteger(at)||at<last||at<0||at>MOST||at%STEP||next<=seq||!valid(msg))return null;
      advance(run,at);if(run.out)return null;input(run,0,msg);last=at;seq=next;
    }
    advance(run,MOST);return run.out?run:null;
  }
  // Only the local pose is predicted. Confirmed snapshots own deaths, breaks and points.
  function project(run,i,to,pending){
    const world={...run},p={...run.players[i]},changes=pending.filter(c=>c.seq>p.seq&&c.round===run.round).sort((a,b)=>a.t-b.t||a.seq-b.seq);let n=0;
    world.players=run.players.map((q,j)=>j===i?p:{...q});world.objects=run.objects.map(o=>({...o}));
    for(let at=run.now;at<=Math.min(to,run.now+650);at+=STEP){
      world.now=at;
      while(n<changes.length&&changes[n].t<=at){const c=changes[n++];if(c.type!=='skill'||p.character!=='smash')input(world,i,c);}
      simulate(world,p,i,true);
    }return p;
  }
  root.TeaTrapsRules={T,W,H,STEP,ROUNDS,BUILD,READY,RACE,RECAP,MOST,CAST,KINDS,BASE,PW,PH,copy,start,draft,shape,canPlace,valid,input,advance,leave,replay,project};
})(typeof window==='undefined'?module.exports:window);
