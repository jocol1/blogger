window.TeaBombsScene=function(canvas){
  'use strict';
  const g=canvas.getContext('2d');if(!g)return null;
  const R=TeaBombsRules,colors=['#67ead6','#ffbc6a','#f6a6d8','#b3b3ff'],art={},shown=new Map(),calm=matchMedia('(prefers-reduced-motion: reduce)');
  const loaded=Promise.all(R.CAST.map(name=>new Promise(done=>{const img=new Image();img.onload=img.onerror=done;img.src='/assets/tea/stones/'+name+'-idle.webp';art[name]=img;})));
  const crops={spin:[260,155,260,490],smash:[150,125,465,520],mochi:[255,390,225,255]};
  let width=0,height=0,last=0;
  // Bake the market paving, pillars and wooden tea crates once at twice their largest display size.
  const tiles=['sand','stone','tea','lava'].map(kind=>{
    const c=document.createElement('canvas');c.width=c.height=144;
    const a=c.getContext('2d');a.scale(3,3);
    const rect=(x,y,w,h,r,color)=>{a.fillStyle=color;a.beginPath();a.roundRect(x,y,w,h,r);a.fill();};
    const path=(d,color,weight)=>{a.lineWidth=weight;a.strokeStyle=color;a.stroke(new Path2D(d));};
    rect(0,0,48,48,0,'#ad7963');rect(0,0,47,47,3,'#e0ad79');rect(1,1,45,44,3,'#f3ce91');
    path('M3 13V4H14M35 44H44V35','#fff1bd',1.5);
    if(kind==='stone'){
      rect(0,0,48,48,3,'#18243e');rect(1,1,46,40,5,'#678694');rect(3,3,42,37,4,'#354c68');
      rect(6,6,36,31,4,'#45617b');path('M3 6Q3 2 8 2H40Q44 2 44 6','#9ebbb3',2);
      path('M24 10L36 21L24 33L12 21Z','#2f4764',3);
      path('M19 21L24 16L29 21L24 26Z','#80969e',2);
    }else if(kind==='tea'){
      rect(2,5,44,42,5,'#784039');rect(2,1,44,40,4,'#aa4928');rect(4,3,40,36,3,'#ffa447');
      rect(8,7,32,28,1,'#b85128');rect(9,9,30,24,1,'#e9782b');
      path('M10 10L38 33M10 33L38 10','#a4461f',5);path('M10 9L38 32M10 32L38 9','#ffbd57',3);
      rect(17,14,14,14,3,'#d23c37');path('M20 23Q24 14 28 17Q28 25 20 23','#ffed91',2);
      for(const x of [5,39])for(const y of [4,34])rect(x,y,4,4,1,'#fff191');
    }else if(kind==='lava'){
      rect(0,0,48,48,0,'#5a2335');
      path('M-1 10L21 18L29 35L45 30L48 44M21 18L34 0M29 35L15 48','#ea4532',6);
      path('M-1 10L21 18L29 35L45 30L48 44M21 18L34 0M29 35L15 48','#ffa34e',2);
    }
    return c;
  });
  function frame({run,time=run.now,clock=0,players=run.players,mine=0,ghosts=[]}){
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,1.75);
    if(w!==width||h!==height){width=w;height=h;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
    g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
    const size=Math.max(8,Math.min((w-(w>=1000&&h>=580?w*.41:304))/R.W,(h-66)/R.H,70)),ox=(w-R.W*size)/2,oy=49+(h-55-R.H*size)/2;
    const dt=Math.max(0,Math.min(.08,clock-last));last=clock;
    g.save();g.translate(ox,oy);const bw=R.W*size,bh=R.H*size;
    for(const [inset,color] of [[10,'#180f28'],[8,'#a04131'],[6,'#ffca68'],[4,'#4e2036']]){
      g.fillStyle=color;g.beginPath();g.roundRect(-inset,-inset,bw+2*inset,bh+2*inset,3+inset);g.fill();
    }
    for(let y=0;y<R.H;y++)for(let x=0;x<R.W;x++){
      const px=x*size,py=y*size,t=R.tile(run,x,y);
      g.drawImage(tiles[t],px,py,size+.4,size+.4);
      if(!t&&(x+y)%2){g.fillStyle='#9d583521';g.fillRect(px,py,size,size);}
    }
    // A short, non-flashing warning shows the current blast footprint, including blockers.
    for(const b of run.bombs){
      if(b.at-run.now>850)continue;
      for(const [x,y]of R.rays(run,b)){
        const px=x*size,py=y*size;
        g.fillStyle='#ff432355';g.fillRect(px,py,size,size);
        g.strokeStyle='#be3025';g.lineWidth=1.7;g.strokeRect(px+2,py+2,size-4,size-4);
        g.beginPath();g.moveTo(px+size*.36,py+size*.36);g.lineTo(px+size*.64,py+size*.64);
        g.moveTo(px+size*.36,py+size*.64);g.lineTo(px+size*.64,py+size*.36);g.stroke();
      }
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
      g.save();g.translate(x+size/2,y+size/2);g.scale(size/48,size/48);
      g.globalAlpha=.6+age*.4;g.fillStyle='#ee3622';g.fillRect(-24,-24,48,48);
      if(!calm.matches)g.rotate((1-age)*2);
      for(const [r,color]of [[29,'#ff8628'],[22,'#ffdc4d'],[13,'#fffae8']]){
        g.beginPath();
        for(let k=0;k<16;k++){
          const a=k*Math.PI/8,len=k%2?r*.57:r;
          g.lineTo(Math.sin(a)*len,Math.cos(a)*len);
        }
        g.fillStyle=color;g.fill();
      }
      g.restore();
    }
    if(!calm.matches)for(const e of run.events){
      const u=(run.now-e.t)/540;if(e.type!=='boom'||u>=1)continue;
      g.save();g.translate((e.x+.5)*size,(e.y+.5)*size);g.globalAlpha=1-u;
      g.strokeStyle='#fff9bd';g.lineWidth=3;g.beginPath();g.arc(0,0,(.45+u*1.65)*size,0,7);g.stroke();
      for(let k=0;k<16;k++){
        const a=k*Math.PI/8,d=size*(.55+u*(k%3+1));
        g.fillStyle=k%2?'#fffad0':'#ff671d';g.fillRect(Math.cos(a)*d,Math.sin(a)*d+u*u*size,size*.12,size*.12);
      }
      g.restore();
    }
    function bomb(b,ghost=false){
      const x=(b.x+.5)*size,y=(b.y+.58)*size,remaining=Math.max(0,b.at-run.now),pulse=calm.matches?1:1+Math.sin(clock*(remaining<700?28:10))*.06;
      g.save();g.globalAlpha=ghost ? .45 : 1;g.translate(x,y);g.scale(pulse,pulse);g.fillStyle=remaining<700?'#7c332c':'#243841';g.beginPath();g.arc(0,0,size*.33,0,7);g.fill();g.strokeStyle=colors[b.owner]||'#f7d38c';g.lineWidth=2;g.stroke();g.fillStyle='#66828b';g.beginPath();g.arc(-size*.09,-size*.1,size*.085,0,7);g.fill();
      g.strokeStyle='#ffce65';g.lineWidth=2;g.beginPath();g.moveTo(size*.1,-size*.27);g.lineTo(size*.16,-size*.45);g.lineTo(size*.3,-size*.43);g.stroke();g.fillStyle='#ff9b4f';g.fillRect(size*.26,-size*.5,4,4);
      if(!ghost){
        g.strokeStyle=remaining<850?'#ff4329':'#ffe25a';g.lineWidth=size*.064;
        g.beginPath();g.arc(0,0,size*.407,-Math.PI/2,-Math.PI/2+2*Math.PI*remaining/R.FUSE);g.stroke();
        g.fillStyle='#ffe5ae';g.font='800 '+Math.max(8,Math.round(size*.27))+'px Segoe UI';g.textAlign='center';g.textBaseline='middle';g.fillText(String(Math.ceil(remaining/1000)),0,size*.08);}g.restore();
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
      if(p.shield||p.invUntil>run.now){
        g.strokeStyle='#008aa8';g.fillStyle='#84ffff3d';g.lineWidth=2;g.beginPath();g.ellipse(x,y-size*.49,size*.49,size*.68,0,0,7);g.fill();g.stroke();
        g.strokeStyle='#f4ffff';g.beginPath();g.ellipse(x,y-size*.49,size*.42,size*.61,0,3.8,5.1);g.stroke();
      }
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
