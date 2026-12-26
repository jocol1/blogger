// Same fixed-step match on the server and in a solo replay. Distances are on the raft plane.
(function(root){
  'use strict';
  const CAST=['spin','smash','mochi'],ITEMS=['yam','chili','cola','garlic','loo'];
  const STEP=20,MOST=60000,FULL=1200,LIMIT=1800,COOL=8500,DEG=Math.PI/180;
  const radius=t=>320-Math.max(0,t-45000)/150;
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const aim=(x,y)=>Math.round(Math.atan2(y,x)/DEG);
  const power=ms=>.26+.74*Math.min(1,Math.max(0,ms)/FULL);
  const reach=q=>145+q*245;
  function roll(r,n){
    let v=(r.seed^Math.imul(n+13,0x9e3779b9))>>>0;
    v=Math.imul(v^(v>>>16),0x7feb352d);
    return ((v^(v>>>15))>>>0)/4294967296;
  }
  function event(r,type,i,extra={}){
    const {x,y}=r.players[i];r.events.push({n:++r.event,t:r.now,type,i,x:Math.round(x),y:Math.round(y),...extra});
    if(r.events.length>20)r.events.shift();
  }
  function spawn(r,i){
    const p=r.players[i],a=[180,0,-90,90][i]+(p.falls?Math.round(roll(r,p.falls*11+i)*80)-40:0);
    Object.assign(p,{x:Math.cos(a*DEG)*134,y:Math.sin(a*DEG)*134,vx:0,vy:0,angle:aim(-Math.cos(a*DEG),-Math.sin(a*DEG)),
      seat:2,down:0,charging:-1,stun:0,item:'',source:-1,hitAt:-5000,burst:0,guard:r.now?r.now+1050:0,fireAt:r.now,plan:r.now+550+i*240});
  }
  function item(r){
    const n=r.drops++,kind=ITEMS[(n+(r.seed%5))%5];
    for(let k=0;k<16;k++){
      const a=roll(r,90+n*41+k)*Math.PI*2,d=roll(r,110+n*41+k)*(radius(r.now)-48);
      const o={kind,x:Math.round(d*Math.cos(a)),y:Math.round(d*Math.sin(a)),until:r.now+11000};
      if(!r.items.some(b=>dist(b,o)<78)&&!r.players.some(p=>dist(p,o)<66)){r.items.push(o);break;}
    }
  }
  function start(seed,characters=CAST,solo=false){
    const r={seed,solo,now:0,event:0,events:[],items:[],mines:[],drops:0,out:false,winners:[],
      players:characters.map((character,i)=>({character,active:true,bot:solo&&i>0,seq:0,skillAt:0,score:0,kills:0,self:0,falls:0,hits:0,over:0}))};
    r.players.forEach((_,i)=>spawn(r,i));item(r);item(r);item(r);return r;
  }
  function practice(seed,hero){
    const i=CAST.indexOf(hero);return start(seed,[hero,CAST[(i+1)%3],CAST[(i+2)%3],hero],true);
  }
  function push(p,a,speed){
    p.vx+=Math.cos(a*DEG)*speed;p.vy+=Math.sin(a*DEG)*speed;
    const ratio=Math.max(1,Math.hypot(p.vx,p.vy)/1300);p.vx/=ratio;p.vy/=ratio;
  }
  function hit(r,i,j,a,speed,stun=0){
    const p=r.players[j];
    if(!p.active||p.guard>r.now||p.down)return;
    push(p,a,speed*(p.seat?1:1.2));p.source=i;p.hitAt=r.now;r.players[i].hits++;
    if(stun){p.stun=r.now+stun;p.charging=-1;}
    if(speed>395&&p.seat){p.seat--;if(!p.seat)event(r,'break',j);}
  }
  function inJet(p,b,angle,q,skill=false){
    const a=angle*DEG,dx=b.x-p.x,dy=b.y-p.y;
    const along=dx*Math.cos(a)+dy*Math.sin(a);
    return along>0&&along<=(skill?660:reach(q))&&Math.abs(dx*Math.sin(a)-dy*Math.cos(a))<(skill?58:32+.27*along);
  }
  function jet(r,i,q,mode='normal',bonus=''){
    const p=r.players[i],wide=mode==='spin',cannon=mode==='smash';
    const force=(p.bot ? .81 : 1)*(wide?650:cannon?970:185+530*q)*(bonus==='yam'?2:bonus==='chili'?1.4:1);
    r.players.forEach((b,j)=>{
      if(j===i)return;
      const d=dist(p,b);
      if(wide?d<=300:inJet(p,b,p.angle,q,cannon)){
        const a=wide?aim(b.x-p.x,b.y-p.y):p.angle;
        hit(r,i,j,a,force*(1-.00049*d),bonus==='garlic'?850:0);
      }
    });
    if(!wide)push(p,p.angle,cannon?-415:-(68+205*q));
    event(r,'jet',i,{angle:p.angle,q:Math.round(q*100),mode,bonus});
  }
  function shoot(r,i){
    const p=r.players[i],q=power(r.now-p.charging),bonus=p.item;
    p.charging=-1;p.item='';p.fireAt=r.now+420;
    if(bonus==='cola'){p.burst=2;p.again=r.now+160;p.fireAt=r.now+650;}
    jet(r,i,q,'normal',bonus);
  }
  function valid(m){
    return m&&Number.isSafeInteger(m.seq)&&m.seq>0&&m.seq<=100000&&['hold','fire','skill','cancel'].includes(m.type)&&
      Number.isInteger(m.angle)&&Math.abs(m.angle)<=180;
  }
  function input(r,i,m){
    const p=r.players[i];
    if(!p?.active||r.out||!valid(m)||m.seq<=p.seq)return false;
    p.seq=m.seq;
    if(m.type==='cancel'){p.charging=-1;return true;}
    if(p.down||p.stun>r.now)return false;
    if(m.type==='hold'){
      if(p.charging>=0||p.fireAt>r.now)return false;
      p.charging=r.now;p.angle=m.angle;
    }else if(m.type==='fire'){
      if(p.charging<0)return false;
      p.angle=m.angle;shoot(r,i);
    }else{
      if(p.skillAt>r.now||p.burst)return false;
      p.charging=-1;p.angle=m.angle;p.skillAt=r.now+COOL;p.fireAt=r.now+460;
      if(p.character==='mochi'){
        r.mines.push({i,x:Math.round(p.x),y:Math.round(p.y),until:r.now+8200});
        event(r,'mine',i);
      }else jet(r,i,1,p.character);
    }
    return true;
  }
  function bot(r,p,i){
    if(p.plan>r.now||p.down||p.stun>r.now)return;
    const b=r.players.filter(v=>v!==p&&v.active&&!v.down&&v.guard<=r.now).sort((a,b)=>dist(a,p)-dist(b,p))[0];
    const rand=roll(r,r.now+i*771),edge=Math.hypot(p.x,p.y)>radius(r.now)-85;
    if(!b){p.plan=r.now+300;return;}
    const angle=edge?aim(p.x,p.y):aim(b.x-p.x,b.y-p.y)+Math.round(rand*30-15);
    const use=p.skillAt<=r.now&&p.charging<0&&!edge&&rand<.33;
    const type=use?'skill':p.charging<0?'hold':'fire';
    input(r,i,{seq:p.seq+1,type,angle:Math.max(-180,Math.min(180,angle))});
    p.plan=r.now+(type==='hold'?530+rand*790:800+rand*1250);
  }
  function fall(r,p,i){
    const by=r.now-p.hitAt<1800&&r.players[p.source]?.active?p.source:-1;
    if(by!==-1){r.players[by].kills++;r.players[by].score+=2;}
    else{p.self++;p.score--;}
    p.falls++;p.down=r.now+1600;p.charging=-1;p.burst=0;p.vx=p.vy=0;
    event(r,'splash',i,{by});
  }
  function collide(r,p,i,b,j){
    const d=dist(p,b);if(d>=52)return;
    const x=d?(b.x-p.x)/d:1,y=d?(b.y-p.y)/d:0;
    const gap=(52-d)/2;
    p.x-=x*gap;p.y-=y*gap;b.x+=x*gap;b.y+=y*gap;
    const a=p.vx*x+p.vy*y,c=b.vx*x+b.vy*y;
    if(a<=c)return;
    const impulse=(a-c)*.89;
    p.vx-=x*impulse;p.vy-=y*impulse;b.vx+=x*impulse;b.vy+=y*impulse;
    if(impulse>130){
      const target=a>-c?b:p;target.source=a>-c?i:j;target.hitAt=r.now;
    }
  }
  function tick(r){
    r.now+=STEP;r.items=r.items.filter(o=>o.until>r.now);r.mines=r.mines.filter(o=>o.until>r.now);
    if(r.now%3000===0&&r.items.length<4)item(r);
    r.players.forEach((p,i)=>{
      if(!p.active)return;
      if(p.down&&r.now>=p.down)spawn(r,i);
      if(p.down)return;
      if(p.bot)bot(r,p,i);
      if(p.burst&&p.again<=r.now){jet(r,i,.58,'normal','cola');p.again+=160;p.burst--;}
      if(p.charging>=0&&r.now-p.charging>=LIMIT){
        p.charging=-1;p.over++;p.fireAt=r.now+800;p.stun=p.fireAt;
        push(p,Math.round(roll(r,r.now+i)*360),960);event(r,'oops',i);
      }
      p.x+=p.vx*.02;p.y+=p.vy*.02;
      const drag=p.seat ? .951 : .932;p.vx*=drag;p.vy*=drag;
      if(Math.abs(p.vx)<1)p.vx=0;if(Math.abs(p.vy)<1)p.vy=0;
      const loot=r.items.find(o=>dist(p,o)<44);
      if(loot){
        if(loot.kind==='loo'){p.charging=-1;p.stun=0;p.seat=2;p.vx=p.vy=0;p.guard=r.now+1300;}
        else p.item=loot.kind;
        event(r,'item',i,{kind:loot.kind});r.items.splice(r.items.indexOf(loot),1);
      }
      const mine=r.mines.find(o=>o.i!==i&&dist(p,o)<61&&p.guard<=r.now);
      if(mine){
        hit(r,mine.i,i,aim(p.x-mine.x,p.y-mine.y),860,420);event(r,'trap',i);
        r.mines.splice(r.mines.indexOf(mine),1);
      }
    });
    r.players.forEach((p,i)=>{
      if(!p.active||p.down||p.guard>r.now)return;
      for(let j=i+1;j<r.players.length;j++){
        const b=r.players[j];if(b.active&&!b.down&&b.guard<=r.now)collide(r,p,i,b,j);
      }
    });
    r.players.forEach((p,i)=>{if(p.active&&!p.down&&Math.hypot(p.x,p.y)>radius(r.now))fall(r,p,i);});
    if(r.now>=MOST)settle(r);
  }
  function settle(r){
    r.out=true;
    const active=r.players.map((p,i)=>({p,i})).filter(v=>v.p.active);
    const best=Math.max(...active.map(v=>v.p.score));
    r.winners=active.filter(v=>v.p.score===best&&(active.some(w=>w.p.score<best)||active.length===1)).map(v=>v.i);
  }
  function advance(r,to){while(!r.out&&r.now+STEP<=Math.min(MOST,to))tick(r);return r;}
  function leave(r,i){
    const p=r.players[i];if(!p?.active||r.out)return;
    p.active=false;p.charging=-1;r.mines=r.mines.filter(o=>o.i!==i);
    if(r.players.filter(v=>v.active).length<2)settle(r);
  }
  function replay(seed,hero,actions){
    if(!CAST.includes(hero)||!Array.isArray(actions)||actions.length>600)return null;
    const r=practice(seed,hero);
    for(const a of actions){
      if(!Array.isArray(a)||a.length!==3)return null;
      const [at,type,angle]=a;
      if(!Number.isInteger(at)||at<r.now||at>=MOST||at%STEP||!valid({type,angle,seq:1}))return null;
      advance(r,at);input(r,0,{type,angle,seq:r.players[0].seq+1});
    }
    return advance(r,MOST);
  }
  root.TeaPuffRules={CAST,ITEMS,STEP,MOST,FULL,LIMIT,COOL,DEG,radius,power,reach,aim,start,practice,valid,input,advance,leave,replay,inJet};
})(typeof window==='undefined'?module.exports:window);
