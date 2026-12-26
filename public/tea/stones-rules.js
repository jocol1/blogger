// A turn-based throwing game. Seconds and world pixels, evaluated at fixed 10 ms intervals.
(function(root){
  'use strict';
  const CAST=['spin','smash','mochi'], X=[152,808], FLOOR=400, DT=.01, MAX_TURNS=40;
  const EXTRA={spin:'vortex',smash:'meteor',mochi:'nova'};
  const SKILLS={stone:{damage:20,cooldown:0},spin:{damage:24,cooldown:3},smash:{damage:32,cooldown:3},mochi:{damage:28,cooldown:3,radius:100},vortex:{damage:26,cooldown:4},meteor:{damage:36,cooldown:4,radius:85},nova:{damage:32,cooldown:4,radius:150}};
  const PARTS={head:1.5,torso:1,arms:.75,legs:.6};
  const PART_ORDER=['head','torso','arms','legs'];
  // Stable idle-pose regions in world pixels, relative to the feet. Cosmetic poses
  // do not change the target. Coordinates mirror with the rendered character.
  const HITBOXES={
    spin:{head:[-31,-190,58,-101],torso:[-15,-101,29,-58],arms:[29,-104,58,-73],legs:[-41,-58,45,0]},
    smash:{head:[-14,-231,43,-188],torso:[-19,-188,28,-109],arms:[28,-181,75,-143],legs:[-92,-109,58,0]},
    mochi:{head:[-40,-117,48,-43],torso:[-24,-43,25,-13],arms:[25,-29,43,-16],legs:[-25,-13,25,0]},
  };
  const HIT_BOUNDS={spin:[-41,-190,58,0],smash:[-92,-231,75,0],mochi:[-40,-117,48,0]};
  function hitPart(character,side,x,y,origin=X[side]){
    const dx=(x-origin)*(side?-1:1),dy=y-FLOOR;
    const bounds=HIT_BOUNDS[character];
    if(dx<bounds[0]||dx>=bounds[2]||dy<bounds[1]||dy>=bounds[3])return null;
    for(const part of PART_ORDER){const [left,top,right,bottom]=HITBOXES[character][part];
      if(dx>=left&&dx<right&&dy>=top&&dy<bottom)return part;
    }
    return null;
  }
  const kindOf=(character,skill)=>skill==='ultimate'?EXTRA[character]:skill?character:'stone';
  const valid=(a,p)=>Number.isInteger(a)&&a>=15&&a<=80&&Number.isInteger(p)&&p>=10&&p<=100;
  const chargePower=ms=>Math.min(100,Math.max(10,Math.round(10+ms*.075)));
  function aimAngle(side,x,y,origin=X[side]){const dx=(x-(origin+(side?-35:35)))*(side?-1:1);return Math.round(Math.max(15,Math.min(80,Math.atan2(287-y,Math.max(16,dx))*180/Math.PI)));}
  function wind(seed,turn){let x=(seed^Math.imul(turn+1,2654435761))>>>0;x=(Math.imul(x,1664525)+1013904223)>>>0;return x%11-5;}
  const ENERGY={normal:18,special:30,ultimate:75,guard:20};
  function supply(seed,turn){const n=(seed+Math.imul(turn+1,2654435761))>>>0;return {id:turn,x:n%2?350:610,y:160+n%55,kind:['tea','charge','pepper'][n%3]};}
  function start(seed,characters=['spin','smash'],version=1){
    const run={seed,turn:0,side:0,wind:wind(seed,0),hp:[100,100],characters:[...characters],cool:[0,0],ultCool:[0,0],ms:0,out:false,winners:[],last:null};
    if(version===2)Object.assign(run,{v:2,x:[...X],energy:[45,45],guard:[false,false],moved:[false,false],streak:[0,0],boost:[0,0],wall:{hp:75,max:75,top:FLOOR-100-seed%3*24},pickup:supply(seed,0)});
    return run;
  }
  const cost=skill=>skill==='ultimate'?ENERGY.ultimate:skill?ENERGY.special:0;
  const available=(run,skill)=>run.v===2?run.energy[run.side]>=cost(skill):skill==='ultimate'?!run.ultCool[run.side]:!skill||!run.cool[run.side];
  function move(run,side,dir){
    if(run.v!==2||run.out||side!==run.side||run.moved[side]||![-1,1].includes(dir))return false;
    const x=Math.max(side?702:92,Math.min(side?868:258,run.x[side]+dir*70));if(x===run.x[side])return false;
    run.x[side]=x;run.moved[side]=true;return true;
  }
  function guard(run,side){
    if(run.v!==2||run.out||side!==run.side||run.guard[side]||run.energy[side]<ENERGY.guard)return false;
    run.energy[side]-=ENERGY.guard;run.guard[side]=true;return true;
  }
  function path(run,angle,power,skill){
    const side=run.side, sign=side?-1:1, kind=kindOf(run.characters[side],skill),spec=SKILLS[kind];
    const speed=(130+power*6.5)*(kind==='smash'?1.08:1), rad=angle*Math.PI/180;
    const positions=run.x||X;
    let x=positions[side]+sign*35,y=FLOOR-113,vx=Math.cos(rad)*speed*sign,vy=-Math.sin(rad)*speed;
    const ax=kind==='spin'?0:run.wind*(kind==='vortex'?5:14), trace=[[x,y]], hit={x,y,t:0,body:-1,wall:false};let collected=null;
    let leftThrower=run.v!==2;
    for(let step=1;step<=700;step++){
      vx+=ax*DT;vy+=520*DT;x+=vx*DT;y+=vy*DT;
      if(step%3===0)trace.push([x,y]);
      let body=-1,part=null;
      if(run.v===2){
        // Clear the entire forward silhouette, not just an empty gap between
        // hand and torso, before the projectile may collide with its launcher.
        if(!leftThrower&&(x-positions[side])*sign>=HIT_BOUNDS[run.characters[side]][2])leftThrower=true;
        for(let i=0;i<2;i++){
          if(i===side&&(!leftThrower||step<=10))continue;
          const region=hitPart(run.characters[i],i,x,y,positions[i]);if(region){body=i;part=region;break;}
        }
      }else for(let i=0;i<2;i++)if(Math.abs(x-positions[i])<29&&y>FLOOR-155&&y<FLOOR&&step>10)body=i;
      if(run.pickup&&Math.hypot(x-run.pickup.x,y-run.pickup.y)<28)collected=run.pickup;
      const wall=kind!=='vortex'&&(run.wall?.hp??1)>0&&x>469&&x<491&&y>(run.wall?.top??FLOOR-126), ground=y>=FLOOR;
      if(body>=0||wall||ground||x<-80||x>1040||step===700){
        Object.assign(hit,{x,y:Math.min(FLOOR,y),t:step*10,body,wall});if(part)hit.part=part;trace.push([hit.x,hit.y]);break;
      }
    }
    const damage=[0,0];
    if(spec.radius){
      for(let i=0;i<2;i++){
        const dist=hit.body===i?0:Math.hypot(hit.x-positions[i],hit.y-(FLOOR-70));
        if(dist<spec.radius)damage[i]=Math.max(8,Math.round(spec.damage-dist*.2));
      }
    }else if(hit.body>=0)damage[hit.body]=spec.damage;
    const shot={angle,power,skill,kind,side,wind:run.wind,trace,hit,damage};
    if(run.v===2){
      shot.beforeHP=[...run.hp];shot.scene={x:[...positions],wall:{...run.wall},pickup:run.pickup&&{...run.pickup}};
      shot.pickup=collected;shot.combo=run.streak[side]+1;shot.heat=Math.min(16,Math.max(0,run.turn-11)*2);
      shot.perfect=power>=68&&power<=78;shot.blocked=[0,0];shot.parts=[null,null];
      for(let i=0;i<2;i++)if(damage[i]){
        damage[i]+=run.boost[side]+shot.heat+(i!==side?Math.min(9,run.streak[side]*3):0);
        shot.parts[i]=hit.body===i?hit.part:'blast';
        if(hit.body===i)damage[i]=Math.round(damage[i]*PARTS[hit.part]);
        if(run.guard[i]){shot.blocked[i]=Math.ceil(damage[i]*.5);damage[i]-=shot.blocked[i];}
      }
    }
    return shot;
  }
  function shoot(run,angle,power,skill=false){
    if(run.out||!valid(angle,power)||![false,true,'ultimate'].includes(skill)||!available(run,skill))return null;
    const shot=path(run,angle,power,skill), who=run.side;
    for(let i=0;i<2;i++)run.hp[i]=Math.max(0,run.hp[i]-shot.damage[i]);
    if(run.v===2){
      const target=1-who,landed=shot.damage[target]>0;
      run.energy[who]=Math.min(100,run.energy[who]-cost(skill)+(skill===false?ENERGY.normal:0)+(landed?12:0)+(shot.perfect?6:0));
      run.energy[target]=Math.min(100,run.energy[target]+(landed?10:0));run.guard[target]=false;if(shot.blocked[who])run.guard[who]=false;
      run.streak[who]=landed?run.streak[who]+1:0;run.boost[who]=0;
      if(shot.hit.wall)run.wall.hp=Math.max(0,run.wall.hp-(skill==='ultimate'?45:skill?32:25));
      if(shot.pickup){
        if(shot.pickup.kind==='tea')run.hp[who]=Math.min(100,run.hp[who]+16);
        else if(shot.pickup.kind==='charge')run.energy[who]=Math.min(100,run.energy[who]+25);
        else run.boost[who]=10;
        run.pickup=null;
      }
      run.moved[target]=false;
    }else{
      run.cool[who]=skill===true?3:skill===false?Math.max(0,run.cool[who]-1):run.cool[who];
      run.ultCool[who]=skill==='ultimate'?4:skill===false?Math.max(0,run.ultCool[who]-1):run.ultCool[who];
    }
    run.last=shot;run.turn++;run.ms+=shot.hit.t+1050;
    if(run.hp.some(n=>n===0)||run.turn===(run.v===2?24:MAX_TURNS)){
      run.out=true;
      const best=Math.max(...run.hp);run.winners=best===0?[]:[0,1].filter(i=>run.hp[i]===best);
    }
    run.side=1-who;run.wind=wind(run.seed,run.turn);
    if(run.v===2&&!run.pickup&&run.turn%3===0)run.pickup=supply(run.seed,run.turn);
    return shot;
  }
  // The opponent aims by searching trajectories, with a small seeded error.
  function bot(run){
    let best=null,score=-Infinity;
    if(run.v===2){
      for(const skill of [false,true,'ultimate'])if(available(run,skill))for(let a=23;a<=79;a+=4)for(let p=38;p<=98;p+=4){
        const q=path(run,a,p,skill),target=1-run.side;
        const value=q.damage[target]*20-q.damage[run.side]*40-cost(skill)*.8+(q.pickup?35:0)+(q.hit.wall?12:0)-Math.abs(q.hit.x-run.x[target])*.015;
        if(value>score){score=value;best=[a,p,skill];}
      }
      return best;
    }
    for(let a=25;a<=75;a+=2)for(let p=40;p<=100;p+=2){
      const use=run.cool[run.side]===0, q=path(run,a,p,use), target=1-run.side;
      const cost=q.damage[target]*500-q.damage[run.side]*900-Math.abs(q.hit.x-X[target])-(q.hit.wall?300:0);
      if(cost>score){score=cost;best=[a,p,use];}
    }
    return best;
  }
  function auto(run){
    if(run.v===2){
      const side=run.side;
      move(run,side,(run.seed+run.turn)%2?1:-1);
      if(run.hp[side]<45&&run.energy[side]>=50)guard(run,side);
    }
    const args=bot(run);
    // A readable opponent: deterministic imperfections, rather than a perfect aim solver.
    if(run.v===2&&(run.seed+run.turn)%3){
      args[0]=Math.max(15,Math.min(80,args[0]+((run.seed+run.turn)%2?2:-2)));
      args[1]=Math.max(10,Math.min(100,args[1]+((run.seed+run.turn)%2?-3:3)));
    }
    return shoot(run,...args);
  }
  function retrace(run,shot){return path({...run,...shot.scene,side:shot.side,wind:shot.wind},shot.angle,shot.power,shot.skill).trace;}
  function replay(seed,character,shots,version=1){
    if(!CAST.includes(character)||!Array.isArray(shots)||shots.length>20)return null;
    const opponent=CAST[(CAST.indexOf(character)+1)%3],run=start(seed,[character,opponent],version);
    for(const shot of shots){
      if(run.out||!Array.isArray(shot)||shot.length!==(version===2?5:3))return null;
      if(version===2){
        if(![-1,0,1].includes(shot[3])||typeof shot[4]!=='boolean')return null;
        if(shot[3]&&!move(run,0,shot[3])||shot[4]&&!guard(run,0))return null;
      }
      if(!shoot(run,shot[0],shot[1],shot[2]))return null;
      if(!run.out)auto(run);
    }
    return run.out?run:null;
  }
  root.TeaStonesRules={CAST,X,FLOOR,MAX_TURNS,EXTRA,SKILLS,PARTS,HITBOXES,hitPart,ENERGY,cost,available,move,guard,kindOf,aimAngle,chargePower,valid,wind,start,path,shoot,bot,auto,retrace,replay};
})(typeof window==='undefined'?module.exports:window);
