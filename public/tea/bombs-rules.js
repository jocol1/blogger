// Original café bomb arena. Fixed ticks and seeded loot make solo runs replayable.
(function(root){
  'use strict';
  const W=13,H=11,STEP=50,FUSE=2200,FIRE=600,MOST=100000,COLLAPSE=65000,RING_MS=6500;
  const CAST=['spin','smash','mochi'],DIR=[[0,0],[0,-1],[1,0],[0,1],[-1,0]],COOL={spin:5000,smash:4200,mochi:8000};
  const SPAWNS=[[1,1],[11,9],[11,1],[1,9]],key=(x,y)=>y*W+x;
  const inside=(x,y)=>x>=0&&x<W&&y>=0&&y<H;
  const tile=(run,x,y)=>inside(x,y)?run.grid[key(x,y)]:1;
  const copy=value=>JSON.parse(JSON.stringify(value));
  function random(seed,n){let v=(seed^Math.imul(n+1,2654435761))>>>0;v=Math.imul(v^(v>>>16),0x7feb352d);v=Math.imul(v^(v>>>15),0x846ca68b);return ((v^(v>>>16))>>>0)/4294967296;}
  function start(seed,characters=['spin','smash'],solo=false){
    const grid=Array.from({length:W*H},(_,i)=>{const x=i%W,y=Math.floor(i/W);return !x||!y||x===W-1||y===H-1||(!(x%2)&&!(y%2))?1:random(seed,i)<.56?2:0;});
    // Every corner has two real exits beyond the initial blast, not a dead-end
    // pocket that kills a newcomer on their first bomb.
    for(const [x,y]of SPAWNS)for(const [dx,dy]of DIR)for(let n=0;n<=3;n++){
      const nx=x+dx*n,ny=y+dy*n;if(tile({grid},nx,ny)===1)break;grid[key(nx,ny)]=0;
    }
    return {seed,now:0,grid,players:characters.map((character,i)=>({character,x:SPAWNS[i][0],y:SPAWNS[i][1],fromX:SPAWNS[i][0],fromY:SPAWNS[i][1],walkAt:0,nextAt:0,dir:0,facing:i%2?4:2,until:0,speed:180,range:2,capacity:1,alive:true,shield:0,invUntil:0,skillAt:0,seq:0,kills:0,crates:0,bot:solo&&i>0,planAt:0})),bombs:[],fires:[],items:[],events:[],event:0,nextBomb:0,ring:0,solo,out:false,winners:[],reason:null};
  }
  function event(run,type,data={}){run.events.push({n:++run.event,t:run.now,type,...data});if(run.events.length>24)run.events.shift();}
  const bombAt=(run,x,y)=>run.bombs.find(b=>b.x===x&&b.y===y);
  const burning=(run,x,y)=>run.fires.some(f=>f.x===x&&f.y===y&&f.until>run.now);
  function walkable(run,x,y,p){return tile(run,x,y)===0&&(!bombAt(run,x,y)||(p&&p.x===x&&p.y===y));}
  function settle(run){
    const alive=run.players.map((p,i)=>p.alive?i:-1).filter(i=>i>=0);
    if(run.solo&&!run.players[0].alive){run.out=true;run.winners=alive;run.reason='out';}
    else if(alive.length<=1||run.now>=MOST){run.out=true;run.winners=alive.length===1?alive:[];run.reason=alive.length===1?'last':'draw';}
  }
  function hurt(run,p,i){
    if(!p.alive)return;
    if(tile(run,p.x,p.y)===3){p.alive=false;event(run,'out',{player:i});return;}
    if(!burning(run,p.x,p.y)||p.invUntil>run.now)return;
    if(p.shield){p.shield=0;p.invUntil=run.now+750;event(run,'block',{player:i});return;}
    p.alive=false;p.dir=0;const source=run.fires.find(f=>f.x===p.x&&f.y===p.y&&f.until>run.now)?.owner;
    if(Number.isInteger(source)&&source!==i)run.players[source].kills++;
    event(run,'out',{player:i,source});
  }
  function collect(run,p,i){
    const item=run.items.find(item=>item.x===p.x&&item.y===p.y);if(!item||item.safeAt>run.now)return;
    if(item.kind==='range')p.range=Math.min(6,p.range+1);
    if(item.kind==='bomb')p.capacity=Math.min(3,p.capacity+1);
    if(item.kind==='speed')p.speed=Math.max(110,p.speed-25);
    if(item.kind==='shield')p.shield=1;
    run.items.splice(run.items.indexOf(item),1);event(run,'item',{player:i,kind:item.kind});
  }
  function move(run,p,dir,visual=false){
    const [dx,dy]=DIR[dir],x=p.x+dx,y=p.y+dy;if(!dir||!walkable(run,x,y,p))return false;
    p.fromX=p.x;p.fromY=p.y;p.x=x;p.y=y;p.walkAt=run.now;p.nextAt=run.now+p.speed;
    if(!visual)collect(run,p,run.players.indexOf(p));return true;
  }
  function plant(run,i){
    const p=run.players[i];if(bombAt(run,p.x,p.y)||run.bombs.filter(b=>b.owner===i).length>=p.capacity)return false;
    run.bombs.push({id:++run.nextBomb,owner:i,x:p.x,y:p.y,range:p.range,at:run.now+FUSE,dir:0,nextAt:0});event(run,'plant',{player:i});return true;
  }
  function skill(run,i){
    const p=run.players[i];if(run.now<p.skillAt)return false;
    if(p.character==='spin'){
      if(!move(run,p,p.facing))return false;const fromX=p.fromX,fromY=p.fromY;move(run,p,p.facing);p.fromX=fromX;p.fromY=fromY;p.nextAt=run.now+150;
      hurt(run,p,i);
    }else if(p.character==='smash'){
      const [dx,dy]=DIR[p.facing],bomb=bombAt(run,p.x+dx,p.y+dy);
      if(!bomb||tile(run,bomb.x+dx,bomb.y+dy)!==0||bombAt(run,bomb.x+dx,bomb.y+dy))return false;
      bomb.dir=p.facing;bomb.nextAt=run.now+100;
    }else{if(p.shield)return false;p.shield=1;}
    p.skillAt=run.now+COOL[p.character];event(run,'skill',{player:i,character:p.character});return true;
  }
  function valid(msg){return msg&&Number.isSafeInteger(msg.seq)&&msg.seq>0&&msg.seq<100000&&['dir','bomb','skill'].includes(msg.type)&&(msg.type!=='dir'||Number.isInteger(msg.dir)&&msg.dir>=0&&msg.dir<=4);}
  function input(run,i,msg){
    const p=run.players[i];if(!p||!p.alive||run.out||!valid(msg)||msg.seq<=p.seq)return false;p.seq=msg.seq;
    if(msg.type==='dir'){p.dir=msg.dir;if(msg.dir)p.facing=msg.dir;p.until=run.now+700;return true;}
    const changed=msg.type==='bomb'?plant(run,i):skill(run,i);settle(run);return changed;
  }
  function rays(run,bomb,grid=run.grid){
    const cells=[[bomb.x,bomb.y]];
    for(let dir=1;dir<=4;dir++){const [dx,dy]=DIR[dir];for(let n=1;n<=bomb.range;n++){
      const x=bomb.x+dx*n,y=bomb.y+dy*n,t=inside(x,y)?grid[key(x,y)]:1;if(t===1||t===3)break;
      cells.push([x,y]);if(t===2||bombAt(run,x,y))break;
    }}return cells;
  }
  function explode(run){
    const queue=run.bombs.filter(b=>b.at<=run.now||burning(run,b.x,b.y)),done=new Set(),crates=new Map(),grid=run.grid.slice();
    for(let n=0;n<queue.length;n++){
      const b=queue[n];if(done.has(b.id))continue;done.add(b.id);
      for(const [x,y]of rays(run,b,grid)){
        const chained=bombAt(run,x,y);if(chained&&!done.has(chained.id))queue.push(chained);
        if(grid[key(x,y)]===2)crates.set(key(x,y),b.owner);
        run.items=run.items.filter(item=>item.x!==x||item.y!==y);
        const old=run.fires.find(f=>f.x===x&&f.y===y);if(old){old.until=run.now+FIRE;old.owner=b.owner;}else run.fires.push({x,y,until:run.now+FIRE,owner:b.owner});
      }
      event(run,'boom',{id:b.id,x:b.x,y:b.y,owner:b.owner});
    }
    run.bombs=run.bombs.filter(b=>!done.has(b.id));
    for(const [cell,owner]of crates){
      run.grid[cell]=0;run.players[owner].crates++;
      if(random(run.seed,cell+1000)<.42)run.items.push({x:cell%W,y:Math.floor(cell/W),kind:['range','bomb','speed','shield'][Math.floor(random(run.seed,cell+2000)*4)],safeAt:run.now+FIRE});
    }
  }
  function shrink(run){
    const ring=run.now<COLLAPSE?0:Math.min(6,1+Math.floor((run.now-COLLAPSE)/RING_MS));if(ring<=run.ring)return;
    run.ring=ring;
    for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++)if(Math.min(x,y,W-1-x,H-1-y)<=ring)run.grid[key(x,y)]=3;
    run.items=run.items.filter(item=>tile(run,item.x,item.y)!==3);run.bombs=run.bombs.filter(b=>tile(run,b.x,b.y)!==3);event(run,'shrink',{ring});
  }
  function dangers(run,extra=null){
    const cells=new Set(run.fires.map(f=>key(f.x,f.y)));
    for(const b of extra?[...run.bombs,extra]:run.bombs)for(const [x,y]of rays(run,b))cells.add(key(x,y));return cells;
  }
  function route(run,p,goal){
    const queue=[{x:p.x,y:p.y,dir:0,steps:0}],seen=new Set([key(p.x,p.y)]),rotate=(run.seed+run.players.indexOf(p))%4;
    for(let n=0;n<queue.length;n++){
      const node=queue[n];if(node.steps&&goal(node.x,node.y))return node;
      for(let k=0;k<4;k++){
        const d=1+(k+rotate)%4,[dx,dy]=DIR[d],x=node.x+dx,y=node.y+dy,cell=key(x,y);
        if(seen.has(cell)||!walkable(run,x,y,p)||burning(run,x,y))continue;seen.add(cell);queue.push({x,y,dir:node.dir||d,steps:node.steps+1});
      }
    }return null;
  }
  function bot(run,i){
    const p=run.players[i];if(!p.alive||run.now<p.planAt)return;p.planAt=run.now+200;
    const danger=dangers(run),safe=(x,y)=>!danger.has(key(x,y))&&!burning(run,x,y);
    const send=(type,dir)=>input(run,i,{seq:p.seq+1,type,dir});
    if(danger.has(key(p.x,p.y))){
      const escape=route(run,p,safe);send('dir',escape?.dir||0);
      if(p.character==='spin'&&escape?.steps>1)send('skill');else if(p.character==='mochi'&&!escape)send('skill');
      return;
    }
    const nearCrate=DIR.slice(1).some(([dx,dy])=>tile(run,p.x+dx,p.y+dy)===2);
    const enemy=run.players.some((q,n)=>n!==i&&q.alive&&(q.x===p.x||q.y===p.y)&&Math.abs(q.x-p.x)+Math.abs(q.y-p.y)<=p.range);
    if((nearCrate||enemy)&&!bombAt(run,p.x,p.y)&&run.bombs.filter(b=>b.owner===i).length<p.capacity){
      const threat=dangers(run,{x:p.x,y:p.y,range:p.range}),escape=route(run,p,(x,y)=>!threat.has(key(x,y)));
      if(escape&&escape.steps*p.speed<FUSE-350){send('bomb');send('dir',escape.dir);return;}
    }
    if(p.character==='smash'&&bombAt(run,p.x+DIR[p.facing][0],p.y+DIR[p.facing][1]))send('skill');
    const target=route(run,p,(x,y)=>safe(x,y)&&(run.items.some(it=>it.x===x&&it.y===y)||DIR.slice(1).some(([dx,dy])=>tile(run,x+dx,y+dy)===2)))||
      route(run,p,(x,y)=>safe(x,y)&&run.players.some((q,n)=>n!==i&&q.alive&&(q.x===x||q.y===y)&&Math.abs(q.x-x)+Math.abs(q.y-y)<=p.range));
    send('dir',target?.dir||0);
  }
  function tick(run){
    run.now+=STEP;run.fires=run.fires.filter(f=>f.until>run.now);shrink(run);
    for(const b of run.bombs)if(b.dir&&run.now>=b.nextAt){
      const [dx,dy]=DIR[b.dir],x=b.x+dx,y=b.y+dy;
      if(tile(run,x,y)===0&&!bombAt(run,x,y)){b.x=x;b.y=y;b.nextAt=run.now+100;}else b.dir=0;
    }
    explode(run);
    run.players.forEach((p,i)=>hurt(run,p,i));
    run.players.forEach((p,i)=>{if(p.bot)bot(run,i);});
    for(let i=0;i<run.players.length;i++){
      const p=run.players[i];if(!p.alive)continue;
      if(p.until<=run.now)p.dir=0;
      if(p.dir&&run.now>=p.nextAt)move(run,p,p.dir);hurt(run,p,i);
    }
    settle(run);
  }
  function advance(run,to){while(!run.out&&run.now+STEP<=Math.min(to,MOST))tick(run);return run;}
  function leave(run,i){const p=run.players[i];if(!p?.alive||run.out)return false;p.alive=false;p.dir=0;event(run,'out',{player:i});settle(run);return true;}
  function replay(seed,character,actions){
    if(!CAST.includes(character)||!Array.isArray(actions)||actions.length>1200)return null;
    const index=CAST.indexOf(character),run=start(seed,[character,CAST[(index+1)%3],CAST[(index+2)%3],character],true);let last=-1,seq=0;
    for(const action of actions){
      if(!Array.isArray(action)||action.length!==4)return null;
      const [at,next,type,dir]=action;
      if(!Number.isInteger(at)||at<last||at<0||at>MOST||at%STEP||next<=seq||!valid({seq:next,type,dir}))return null;
      advance(run,at);if(run.out)return null;input(run,0,{seq:next,type,dir});last=at;seq=next;
    }
    advance(run,MOST);return run.out?run:null;
  }
  // Predict positions only. Confirmed snapshots alone decide explosions, loot and deaths.
  function project(run,index,to,pending){
    const p={...run.players[index]},world={...run,players:[p]},changes=pending.filter(a=>a[1]>p.seq&&a[2]==='dir');let n=0;
    for(let at=run.now;at<=Math.min(to,run.now+450);at+=STEP){
      while(n<changes.length&&changes[n][0]<=at){p.dir=changes[n][3];if(p.dir)p.facing=p.dir;p.until=at+700;n++;}
      world.now=at;if(p.alive&&p.dir&&p.until>at&&at>=p.nextAt)move(world,p,p.dir,true);
    }return p;
  }
  root.TeaBombsRules={W,H,STEP,FUSE,FIRE,MOST,COLLAPSE,RING_MS,CAST,DIR,COOL,SPAWNS,key,tile,copy,start,input,valid,advance,leave,rays,project,replay};
})(typeof window==='undefined'?module.exports:window);
