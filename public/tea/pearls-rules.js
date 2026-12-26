// A volley only needs the rack seed and one locked shot per seat. Rebuild even mid-flight.
(function(root){
  'use strict';
  const W=900,H=400,X=102,STEP=10,FLIGHT=3400,DURATION=4250,ROUNDS=5,CAST=['spin','smash','mochi'];
  const valid=s=>s&&CAST.includes(s.hero)&&Number.isInteger(s.angle)&&Math.abs(s.angle)<=650;
  const origin=(i,n,round)=>({x:X,y:n===1?200:68+264*((i+round-1)%n)/(n-1)});
  const distance=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;
  const snap=n=>Math.round(n*10000)/10000;
  function rack(seed,round){
    let r=seed^Math.imul(round,0x9e3779b9);
    const random=n=>{r=(Math.imul(1664525,r)+1013904223)>>>0;return Math.floor(r/4294967296*n);};
    const nodes=[];
    for(let col=0;col<15;col++)for(let row=0;row<8;row++){
      const dx=Math.abs(col-7),dy=Math.abs(row-3.5);
      // Five racks with different banks, alleys and gaps for trick shots.
      if([false,dx+dy*2>11,(col+row)%5===0,dx<3&&dy<2||dx===5&&dy>2,
          Math.abs(dy-dx*.5)<.3,dy<1&&dx%3===1][round])continue;
      const x=176+col*48+(row%2)*19+random(7)-3,y=39+row*46+random(7)-3;
      const roll=random(100);
      nodes.push({x,y,kind:roll<9?'blast':roll<14?'split':roll<20?'star':'plain',color:random(3)});
    }
    return nodes;
  }
  function ball(i,pos,angle,speed,hero){
    const rad=angle*Math.PI/1800;
    return {i,x:pos.x,y:pos.y,vx:snap(Math.cos(rad)*speed),vy:snap(Math.sin(rad)*speed),hero,pierced:0,r:hero==='smash'?16:10};
  }
  function launch(seed,round,shots){
    const run={now:0,nodes:rack(seed,round),balls:[],events:[],queue:[],
      players:shots.map(()=>({hits:0,score:0,stars:0,extra:0}))};
    shots.forEach((s,i)=>{
      if(!s)return;
      const pos=origin(i,shots.length,round);
      for(const da of s.hero==='spin'?[-135,0,135]:[0])
        run.balls.push(ball(i,pos,s.angle+da,{spin:6.3,smash:7.2,mochi:7}[s.hero],s.hero));
    });
    return run;
  }
  function pop(run,node,i,link=false){
    if(node.gone)return;
    node.gone=true;
    const p=run.players[i],kind=node.kind;
    p.hits++;
    if(kind==='star')p.stars++;
    const points=(kind==='star'?100:10)*Math.min(5,1+Math.floor((p.hits-1)/8));
    p.score+=points;
    run.events.push({x:node.x,y:node.y,kind,color:node.color,t:run.now,points,i});
    if(kind==='split'&&p.extra<6){
      for(const da of [-410,410])run.balls.push(ball(i,node,da,6.8,'mini'));
      p.extra+=2;
    }
    // Chain reactions propagate in visible waves. Only direct Mochi hits start a link.
    if(kind==='blast'||link){
      const blast=kind==='blast',radius=blast?97:82;
      const nearby=run.nodes.filter(n=>!n.gone&&distance(n,node)<=radius*radius);
      if(!blast)nearby.sort((a,b)=>distance(a,node)-distance(b,node));
      for(const n of blast?nearby:nearby.slice(0,3))run.queue.push({node:n,i,t:run.now+80});
    }
  }
  function move(b){
    b.x+=b.vx;b.y+=b.vy;
    if(b.x<74+b.r||b.x>W-b.r){b.vx=-b.vx;b.x=Math.max(74+b.r,Math.min(W-b.r,b.x));}
    if(b.y<b.r||b.y>H-b.r){b.vy=-b.vy;b.y=Math.max(b.r,Math.min(H-b.r,b.y));}
  }
  function advance(run,ms){
    while(run.now+STEP<=Math.min(ms,DURATION)){
      run.now+=STEP;
      while(run.queue.length&&run.queue[0].t<=run.now){
        const hit=run.queue.shift();pop(run,hit.node,hit.i);
      }
      if(run.now>FLIGHT)continue;
      const count=run.balls.length;
      for(let j=0;j<count;j++){
        // Rotate collision priority on ties instead of always giving seat one the pearl.
        const b=run.balls[(j+run.now/STEP)%count];move(b);
        for(const n of run.nodes){
          if(n.gone||Math.abs(b.x-n.x)>b.r+15||distance(b,n)>(b.r+15)**2)continue;
          pop(run,n,b.i,b.hero==='mochi');
          if(b.hero==='smash'&&++b.pierced%3!==0)continue;
          const x=b.x-n.x,y=b.y-n.y,dot=b.vx*x+b.vy*y;
          if(dot<0){
            const k=2*dot/(x*x+y*y);
            b.vx=snap(b.vx-k*x);b.vy=snap(b.vy-k*y);
          }
          break;
        }
      }
    }
    return run;
  }
  // Preview the first contact, including rail rebounds, with the same stepping as the shot.
  function guide(run,hero,angle,pos){
    const b=ball(0,pos,angle,hero==='smash'?7.2:hero==='spin'?6.3:7,hero),dots=[];
    for(let j=0;j<125;j++){
      move(b);
      const hit=run.nodes.find(n=>distance(b,n)<=(b.r+15)**2);
      if(hit){dots.push({x:hit.x,y:hit.y,hit:true,kind:hit.kind});break;}
      if(j%3===0)dots.push({x:b.x,y:b.y});
    }
    return dots;
  }
  function replay(seed,shots){
    if(!Array.isArray(shots)||shots.length!==ROUNDS)return null;
    let score=0,peak=0;
    const used={};
    for(let i=0;i<ROUNDS;i++){
      const s=shots[i];if(!valid(s)||(used[s.hero]||0)>=2)return null;
      used[s.hero]=(used[s.hero]||0)+1;
      const p=advance(launch(seed,i+1,[s]),DURATION).players[0];
      score+=p.score;peak=Math.max(peak,p.hits);
    }
    return {score,peak};
  }
  root.TeaPearlsRules={W,H,X,STEP,FLIGHT,DURATION,ROUNDS,CAST,valid,origin,launch,advance,guide,replay};
})(typeof window==='undefined'?module.exports:window);
