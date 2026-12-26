window.TeaBombsScene=function(canvas){
  'use strict';
  const g=canvas.getContext('2d');if(!g)return null;
  const R=TeaBombsRules,colors=['#67ead6','#ffbc6a','#f6a6d8','#b3b3ff'],art={},shown=new Map(),calm=matchMedia('(prefers-reduced-motion: reduce)');
  const loaded=Promise.all(R.CAST.map(name=>new Promise(done=>{const img=new Image();img.onload=img.onerror=done;img.src='/assets/tea/stones/'+name+'-idle.webp';art[name]=img;})));
  const crops={spin:[260,155,260,490],smash:[150,125,465,520],mochi:[255,390,225,255]};
  let width=0,height=0,last=0;
  function frame({run,time=run.now,clock=0,players=run.players,mine=0,ghosts=[]}){
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,1.75);
    if(w!==width||h!==height){width=w;height=h;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
    g.setTransform(dpr,0,0,dpr,0,0);g.fillStyle='#102c34';g.fillRect(0,0,w,h);
    const size=Math.max(8,Math.min((w-304)/R.W,(h-66)/R.H,49)),ox=(w-R.W*size)/2,oy=49+(h-55-R.H*size)/2;
    const dt=Math.max(0,Math.min(.08,clock-last));last=clock;
    g.save();g.translate(ox,oy);g.fillStyle='#092129';g.fillRect(-6,-6,R.W*size+12,R.H*size+12);
    for(let y=0;y<R.H;y++)for(let x=0;x<R.W;x++){
      const px=x*size,py=y*size,t=R.tile(run,x,y);
      g.fillStyle=(x+y)%2?'#d0d2ae':'#dcd9b8';g.fillRect(px,py,size,size);
      if(t===1){g.fillStyle='#486a64';g.fillRect(px+1,py+3,size-2,size-3);g.fillStyle='#829685';g.fillRect(px+1,py+1,size-2,size-6);g.fillStyle='#a8b39a';g.fillRect(px+3,py+2,size-6,2);}
      if(t===2){g.fillStyle='#714c34';g.fillRect(px+2,py+4,size-4,size-5);g.fillStyle='#c79558';g.fillRect(px+2,py+1,size-4,size-6);g.strokeStyle='#8c613a';g.lineWidth=2;g.strokeRect(px+5,py+4,size-10,size-12);g.beginPath();g.moveTo(px+5,py+4);g.lineTo(px+size-5,py+size-8);g.stroke();g.fillStyle='#f0ce83';g.fillRect(px+size*.4,py+size*.35,size*.2,size*.22);}
      if(t===3){g.fillStyle='#7d3434';g.fillRect(px,py,size,size);g.strokeStyle='#ed8450';g.lineWidth=2;g.beginPath();g.moveTo(px+3,py+4);g.lineTo(px+size*.6,py+size*.5);g.lineTo(px+size-2,py+size-4);g.stroke();}
    }
    if(run.now>=R.COLLAPSE-2500){
      const next=run.ring+1,until=run.ring?R.COLLAPSE+run.ring*R.RING_MS:R.COLLAPSE;
      if(next<=5&&until-run.now<=2500){g.strokeStyle='#d74438';g.lineWidth=3;g.setLineDash([5,4]);g.strokeRect(next*size+2,next*size+2,(R.W-2*next)*size-4,(R.H-2*next)*size-4);g.setLineDash([]);}
    }
    for(const item of run.items){
      if(item.safeAt>run.now)continue;
      const x=(item.x+.5)*size,y=(item.y+.5)*size;g.fillStyle='#fff5cf';g.beginPath();g.arc(x,y,size*.33,0,7);g.fill();g.strokeStyle='#a77c42';g.lineWidth=1.5;g.stroke();
      g.fillStyle={range:'#d46838',bomb:'#364c51',speed:'#32876a',shield:'#b260a0'}[item.kind];g.font='900 '+Math.round(size*.48)+'px Segoe UI';g.textAlign='center';g.textBaseline='middle';g.fillText({range:'✦',bomb:'+',speed:'»',shield:'◇'}[item.kind],x,y);
    }
    for(const f of run.fires){
      const age=Math.max(0,(f.until-run.now)/R.FIRE),x=f.x*size,y=f.y*size;
      g.globalAlpha=.5+age*.4;g.fillStyle='#ed753e';g.fillRect(x+1,y+1,size-2,size-2);g.fillStyle='#ffe5a0';g.fillRect(x+size*.22,y+size*.18,size*.56,size*.64);g.globalAlpha=1;
    }
    function bomb(b,ghost=false){
      const x=(b.x+.5)*size,y=(b.y+.58)*size,remaining=Math.max(0,b.at-run.now),pulse=calm.matches?1:1+Math.sin(clock*(remaining<700?28:10))*.06;
      g.save();g.globalAlpha=ghost ? .45 : 1;g.translate(x,y);g.scale(pulse,pulse);g.fillStyle=remaining<700?'#7c332c':'#243841';g.beginPath();g.arc(0,0,size*.33,0,7);g.fill();g.strokeStyle=colors[b.owner]||'#f7d38c';g.lineWidth=2;g.stroke();g.fillStyle='#66828b';g.beginPath();g.arc(-size*.09,-size*.1,size*.085,0,7);g.fill();
      g.strokeStyle='#ffce65';g.lineWidth=2;g.beginPath();g.moveTo(size*.1,-size*.27);g.lineTo(size*.16,-size*.45);g.lineTo(size*.3,-size*.43);g.stroke();g.fillStyle='#ff9b4f';g.fillRect(size*.26,-size*.5,4,4);
      if(!ghost){g.fillStyle='#ffe5ae';g.font='800 '+Math.max(8,Math.round(size*.27))+'px Segoe UI';g.textAlign='center';g.textBaseline='middle';g.fillText(String(Math.ceil(remaining/1000)),0,size*.08);}g.restore();
    }
    for(const b of run.bombs)bomb(b);for(const b of ghosts)if(!run.bombs.some(q=>q.x===b.x&&q.y===b.y))bomb(b,true);
    players.map((p,i)=>({p,i})).sort((a,b)=>a.p.y-b.p.y).forEach(({p,i})=>{
      const authoritative=run.players[i];if(!authoritative.alive){shown.delete(i);return;}
      const u=Math.max(0,Math.min(1,(time-p.walkAt)/p.speed));
      const target={x:p.fromX+(p.x-p.fromX)*u,y:p.fromY+(p.y-p.fromY)*u};
      let at=shown.get(i);if(!at||Math.hypot(at.x-target.x,at.y-target.y)>3)shown.set(i,at={...target});
      const blend=1-Math.exp(-dt*(i===mine?28:18));at.x+=(target.x-at.x)*blend;at.y+=(target.y-at.y)*blend;
      const x=(at.x+.5)*size,y=(at.y+.9)*size,img=art[p.character];
      g.fillStyle='#183b3c55';g.beginPath();g.ellipse(x,y,size*.36,size*.14,0,0,7);g.fill();g.strokeStyle=colors[i];g.lineWidth=2;g.stroke();
      if(img?.naturalWidth){const crop=crops[p.character],high=size*(p.character==='mochi'?1.05:1.35),wide=high*crop[2]/crop[3];g.drawImage(img,...crop,x-wide/2,y-high,wide,high);}
      else{g.fillStyle=colors[i];g.fillRect(x-size*.23,y-size*.8,size*.46,size*.72);}
      if(p.shield){g.strokeStyle='#85dfea';g.fillStyle='#a2f6ef20';g.lineWidth=2;g.beginPath();g.ellipse(x,y-size*.43,size*.44,size*.64,0,0,7);g.fill();g.stroke();}
      const beneath=run.bombs.find(b=>b.x===p.x&&b.y===p.y);
      if(beneath){
        const bx=x+size*.35,by=y-size*1.25;g.fillStyle='#b94732';g.beginPath();g.arc(bx,by,size*.24,0,7);g.fill();g.strokeStyle='#ffdea0';g.lineWidth=1.5;g.stroke();g.fillStyle='#fff4ce';g.font='900 '+Math.max(9,Math.round(size*.33))+'px Segoe UI';g.textAlign='center';g.textBaseline='middle';g.fillText(String(Math.max(0,Math.ceil((beneath.at-run.now)/1000))),bx,by);
      }
      if(i===mine){g.fillStyle='#fff6b8';g.beginPath();g.moveTo(x,y-size*1.55);g.lineTo(x-4,y-size*1.7);g.lineTo(x+4,y-size*1.7);g.fill();}
    });
    g.restore();
  }
  return {loaded,frame,warm(){frame({run:R.start(7)});},clear(){shown.clear();last=0;}};
};
