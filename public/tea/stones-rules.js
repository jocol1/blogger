// A turn-based throwing game. Seconds and world pixels, evaluated at fixed 10 ms intervals.
(function(root){
  'use strict';
  const CAST=['spin','smash','mochi'], X=[152,808], FLOOR=400, DT=.01, MAX_TURNS=40;
  const EXTRA={spin:'vortex',smash:'meteor',mochi:'nova'};
  const SKILLS={stone:{damage:20,cooldown:0},spin:{damage:24,cooldown:3},smash:{damage:32,cooldown:3},mochi:{damage:28,cooldown:3,radius:100},vortex:{damage:26,cooldown:4},meteor:{damage:36,cooldown:4,radius:85},nova:{damage:32,cooldown:4,radius:150}};
  const kindOf=(character,skill)=>skill==='ultimate'?EXTRA[character]:skill?character:'stone';
  const valid=(a,p)=>Number.isInteger(a)&&a>=15&&a<=80&&Number.isInteger(p)&&p>=10&&p<=100;
  const chargePower=ms=>Math.min(100,Math.max(10,Math.round(10+ms*.075)));
  function aimAngle(side,x,y){const dx=(x-(X[side]+(side?-35:35)))*(side?-1:1);return Math.round(Math.max(15,Math.min(80,Math.atan2(287-y,Math.max(16,dx))*180/Math.PI)));}
  function wind(seed,turn){let x=(seed^Math.imul(turn+1,2654435761))>>>0;x=(Math.imul(x,1664525)+1013904223)>>>0;return x%11-5;}
  function start(seed,characters=['spin','smash']){
    return {seed,turn:0,side:0,wind:wind(seed,0),hp:[100,100],characters:[...characters],cool:[0,0],ultCool:[0,0],ms:0,out:false,winners:[],last:null};
  }
  function path(run,angle,power,skill){
    const side=run.side, sign=side?-1:1, kind=kindOf(run.characters[side],skill),spec=SKILLS[kind];
    const speed=(130+power*6.5)*(kind==='smash'?1.08:1), rad=angle*Math.PI/180;
    let x=X[side]+sign*35,y=FLOOR-113,vx=Math.cos(rad)*speed*sign,vy=-Math.sin(rad)*speed;
    const ax=kind==='spin'?0:run.wind*(kind==='vortex'?5:14), trace=[[x,y]], hit={x,y,t:0,body:-1,wall:false};
    for(let step=1;step<=700;step++){
      vx+=ax*DT;vy+=520*DT;x+=vx*DT;y+=vy*DT;
      if(step%3===0)trace.push([x,y]);
      let body=-1;
      for(let i=0;i<2;i++)if(Math.abs(x-X[i])<29&&y>FLOOR-155&&y<FLOOR&&step>10)body=i;
      const wall=kind!=='vortex'&&x>469&&x<491&&y>FLOOR-126, ground=y>=FLOOR;
      if(body>=0||wall||ground||x<-80||x>1040||step===700){
        Object.assign(hit,{x,y:Math.min(FLOOR,y),t:step*10,body,wall});trace.push([hit.x,hit.y]);break;
      }
    }
    const damage=[0,0];
    if(spec.radius){
      for(let i=0;i<2;i++){
        const dist=hit.body===i?0:Math.hypot(hit.x-X[i],hit.y-(FLOOR-70));
        if(dist<spec.radius)damage[i]=Math.max(8,Math.round(spec.damage-dist*.2));
      }
    }else if(hit.body>=0)damage[hit.body]=spec.damage;
    return {angle,power,skill,kind,side,wind:run.wind,trace,hit,damage};
  }
  function shoot(run,angle,power,skill=false){
    if(run.out||!valid(angle,power)||![false,true,'ultimate'].includes(skill)||skill===true&&run.cool[run.side]||skill==='ultimate'&&run.ultCool[run.side])return null;
    const shot=path(run,angle,power,skill), who=run.side;
    for(let i=0;i<2;i++)run.hp[i]=Math.max(0,run.hp[i]-shot.damage[i]);
    run.cool[who]=skill===true?3:skill===false?Math.max(0,run.cool[who]-1):run.cool[who];
    run.ultCool[who]=skill==='ultimate'?4:skill===false?Math.max(0,run.ultCool[who]-1):run.ultCool[who];
    run.last=shot;run.turn++;run.ms+=shot.hit.t+1050;
    if(run.hp.some(n=>n===0)||run.turn===MAX_TURNS){
      run.out=true;
      const best=Math.max(...run.hp);run.winners=best===0?[]:[0,1].filter(i=>run.hp[i]===best);
    }
    run.side=1-who;run.wind=wind(run.seed,run.turn);
    return shot;
  }
  // The opponent aims by searching trajectories, with a small seeded error.
  function bot(run){
    let best=null,score=-Infinity;
    for(let a=25;a<=75;a+=2)for(let p=40;p<=100;p+=2){
      const use=run.cool[run.side]===0, q=path(run,a,p,use), target=1-run.side;
      const cost=q.damage[target]*500-q.damage[run.side]*900-Math.abs(q.hit.x-X[target])-(q.hit.wall?300:0);
      if(cost>score){score=cost;best=[a,p,use];}
    }
    return best;
  }
  function replay(seed,character,shots){
    if(!CAST.includes(character)||!Array.isArray(shots)||shots.length>20)return null;
    const opponent=CAST[(CAST.indexOf(character)+1)%3],run=start(seed,[character,opponent]);
    for(const shot of shots){
      if(run.out||!Array.isArray(shot)||shot.length!==3||!shoot(run,...shot))return null;
      if(!run.out)shoot(run,...bot(run));
    }
    return run.out?run:null;
  }
  root.TeaStonesRules={CAST,X,FLOOR,MAX_TURNS,EXTRA,SKILLS,kindOf,aimAngle,chargePower,valid,wind,start,path,shoot,bot,replay};
})(typeof window==='undefined'?module.exports:window);
