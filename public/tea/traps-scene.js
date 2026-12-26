window.TeaTrapsScene=function(canvas){
  'use strict';
  const g=canvas.getContext('2d');if(!g)return null;
  const R=TeaTrapsRules,colors=['#63d9c5','#ffbf78','#f39ed4','#aaa9ff'],art={},shown=new Map();
  const loaded=Promise.all(R.CAST.map(name=>new Promise(done=>{const img=new Image();img.onload=img.onerror=done;img.src='/assets/tea/stones/'+name+'-idle.webp';art[name]=img;})));
  const crops={spin:[260,155,260,490],smash:[150,125,465,520],mochi:[255,390,225,255]};
  let width=0,height=0,last=0,view={scale:1,x:0,y:0};
  const calm=matchMedia('(prefers-reduced-motion: reduce)');
  const block=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
  function roof({x,y,w}){
    block(x,y,w,260,'#392642');
    block(x+3,y+22,w-6,175,'#954250');
    for(let k=x+13;k<x+w-15;k+=44){
      block(k,y+29,27,36,'#512e46');block(k+3,y+32,21,29,'#ffb85c');
      block(k+12,y+32,3,30,'#923d43');block(k,y+41,27,3,'#923d43');
    }
    block(x,y,w,22,'#52263e');block(x,y,w,4,'#ffeb9e');
    for(let k=x;k<x+w;k+=16){
      block(k+1,y+4,14,10,'#cd4940');block(k+2,y+4,6,10,'#ff8955');
      g.beginPath();g.arc(k+8,y+14,7,0,Math.PI);g.fillStyle='#942e3c';g.fill();
      g.beginPath();g.arc(k+8,y+14,4,0,Math.PI);g.fillStyle='#ef6945';g.fill();
    }
  }
  function flag(x,finish){
    const y=finish?280:286;
    block(x,y,4,384-y,'#623349');block(x+1,y,2,384-y,'#ffe8a5');
    g.beginPath();g.arc(x+2,y,5,0,7);g.fillStyle='#fff1aa';g.fill();
    g.fillStyle=finish?'#c52f3c':'#136260';g.beginPath();
    g.moveTo(x+3,y+4);g.lineTo(x+63,y+4);g.lineTo(x+55,y+19);g.lineTo(x+63,y+34);g.lineTo(x+3,y+34);g.fill();
    g.fillStyle='#fff6d4';g.font='900 14px Segoe UI';g.textAlign='center';
    const vi=document.documentElement.lang==='vi';g.fillText(finish?(vi?'ĐÍCH':'END'):(vi?'ĐI':'GO'),x+29,y+24);
  }
  function paintPiece(o,ghost=false){
    const {x,y,w,h}=o;if(o.broken)return;g.save();g.globalAlpha=ghost?.55:1;
    if(o.kind==='bridge'||o.kind==='crate'){
      g.fillStyle='#50283b';g.fillRect(x,y+3,w,h);g.fillStyle='#ffa84a';g.fillRect(x,y,w,h-3);g.strokeStyle='#8a633b';g.lineWidth=2;g.strokeRect(x+2,y+1,w-4,h-3);
      if(o.kind==='crate'){g.beginPath();g.moveTo(x+3,y+3);g.lineTo(x+w-3,y+h-4);g.moveTo(x+w-3,y+3);g.lineTo(x+3,y+h-4);g.stroke();}
      else for(let k=16;k<w;k+=16){g.beginPath();g.moveTo(x+k,y+1);g.lineTo(x+k,y+h-3);g.stroke();}
    }else if(o.kind==='spikes'){
      g.fillStyle='#d32841';g.fillRect(x,y+h-3,w,4);g.fillStyle='#fff2cb';g.strokeStyle='#8c1e38';g.lineWidth=1;
      for(let k=0;k<4;k++){g.beginPath();g.moveTo(x+k*8,y+h);g.lineTo(x+k*8+4,y-3);g.lineTo(x+k*8+8,y+h);g.closePath();g.fill();g.stroke();}
    }else if(o.kind==='spring'){
      g.fillStyle='#4f8a73';g.fillRect(x,y+h-3,w,4);g.strokeStyle='#ead995';g.lineWidth=3;g.beginPath();g.moveTo(x+5,y+h-4);g.lineTo(x+23,y+7);g.lineTo(x+8,y+4);g.lineTo(x+26,y+1);g.stroke();g.fillStyle='#51ffd4';g.fillRect(x,y-3,w,5);
    }else{
      g.save();g.translate(x+w/2,y+h/2);g.rotate(calm.matches?0:last*3);g.fillStyle='#d9d8c1';g.strokeStyle='#77574b';g.lineWidth=2;g.beginPath();for(let k=0;k<24;k++){const a=k*Math.PI/12,r=k%2?11:16;g.lineTo(Math.cos(a)*r,Math.sin(a)*r);}g.closePath();g.fill();g.stroke();g.fillStyle='#b95848';g.beginPath();g.arc(0,0,5,0,7);g.fill();g.restore();
    }
    if(!ghost){g.fillStyle=colors[o.owner];g.fillRect(x+2,y-3,Math.min(12,w-4),3);}g.restore();
  }
  function frame({run,players=run.players,clock=0,mine=0,cursor=null,valid=false,names=[]}){
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,1.75);
    if(w!==width||h!==height){width=w;height=h;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
    const dt=Math.max(0,Math.min(.08,clock-last));last=clock;
    g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
    const scale=Math.max(.2,Math.min((w-24)/(R.W*R.T),(h-112)/342,1.85));
    const ox=(w-896*scale)/2,oy=h-(h<=500?87:110)-415*scale;
    view={scale,x:ox,y:oy};g.save();g.translate(ox,oy);g.scale(scale,scale);
    if(!calm.matches)for(let j=0;j<21;j++){
      const x=(j*277+clock*(8+j%5)*2)%1040-64,y=72+j*47%280+Math.sin(clock+j)*9;
      g.fillStyle=j%2?'#fff4aba6':'#ff6b6599';g.beginPath();g.ellipse(x,y,4,1.8,clock+j,0,7);g.fill();
    }
    block(-ox/scale,448,w/scale,h/scale,'#352640');
    for(const b of R.BASE)roof(b);
    flag(10,false);flag(26*R.T,true);
    if(run.phase==='build'){
      block(128,128,640,288,'#fff1c62e');
      g.strokeStyle='#451b4959';g.lineWidth=1.2;
      for(let x=4;x<=24;x++){g.beginPath();g.moveTo(x*32,128);g.lineTo(x*32,416);g.stroke();}
      for(let y=4;y<=13;y++){g.beginPath();g.moveTo(128,y*32);g.lineTo(768,y*32);g.stroke();}
      if(cursor&&cursor.x>=4&&cursor.x<=23&&cursor.y>=4&&cursor.y<=12){
        block(cursor.x*32,128,32,288,'#ffffff33');block(128,cursor.y*32,640,32,'#ffffff33');
        block(cursor.x*32,cursor.y*32,32,32,valid?'#38f4be88':'#ff405677');
      }
    }
    for(const o of run.objects)paintPiece(o);
    if(cursor&&run.phase==='build'){
      paintPiece({kind:cursor.kind,...R.shape(cursor.kind,cursor.x,cursor.y)},true);g.strokeStyle=valid?'#267b5e':'#ca4e3a';g.lineWidth=3;g.setLineDash([5,3]);g.strokeRect(cursor.x*R.T,cursor.y*R.T,(cursor.kind==='bridge'?2:1)*R.T,R.T);g.setLineDash([]);
    }
    if(!calm.matches)for(const e of run.events){
      const u=(run.now-e.t)/620;if(u<0||u>1||!['break','finish','spring','skill'].includes(e.type))continue;
      const o=e.type==='break'?run.objects.find(o=>o.id===e.id):players[e.player];
      if(!o)continue;
      g.save();g.globalAlpha=1-u;
      for(let j=0;j<14;j++){
        const dx=Math.cos(j*2.4)*u*64,dy=-u*(55+j*8)+110*u*u;
        block(o.x+dx,o.y+dy-12,5,5,e.type==='break'?'#ffe39a':['#fffa88','#69ffe1','#ff7581'][j%3]);
      }
      g.restore();
    }
    // Draw the local runner last so stacked opponents never conceal the player.
    const order=players.map((_,i)=>i).sort((a,b)=>(a===mine)-(b===mine));
    order.forEach(i=>{
      const p=players[i];
      if(!run.players[i].active||!run.players[i].alive&&run.phase==='race')return;
      let at=shown.get(i);if(!at||Math.abs(at.x-p.x)>160||run.phase!=='race')shown.set(i,at={x:p.x,y:p.y});
      const blend=1-Math.exp(-dt*(i===mine?35:18));at.x+=(p.x-at.x)*blend;at.y+=(p.y-at.y)*blend;
      if(at.y>R.H*R.T+60)return;
      const running=run.phase==='race',x=running?at.x:22+i*30;
      const y=at.y-(running&&p.grounded&&p.vx&&!calm.matches?Math.abs(Math.sin(clock*15))*3:0);
      g.fillStyle=colors[i];g.beginPath();g.ellipse(x,Math.min(386,y+2),13,4,0,0,7);g.fill();
      const img=art[p.character],crop=crops[p.character],high=p.character==='mochi'?41:51,wide=high*crop[2]/crop[3];
      if(img?.naturalWidth){
        g.save();g.translate(x,y);if(p.facing<0)g.scale(-1,1);
        if(p.dashUntil>run.now&&!calm.matches)for(let k=1;k<=3;k++){
          g.globalAlpha=.4/k;g.drawImage(img,...crop,-wide/2-k*13,-high,wide,high);
        }
        g.globalAlpha=1;g.drawImage(img,...crop,-wide/2,-high,wide,high);g.restore();
      }else block(x-9,y-32,18,32,colors[i]);
      const badge=i===mine?'▼':String(i+1);g.font='900 15px Segoe UI';g.textAlign='center';
      g.strokeStyle='#452142';g.lineWidth=4;g.strokeText(badge,x,y-high-5);
      g.fillStyle=i===mine?'#fff2b8':colors[i];g.fillText(badge,x,y-high-5);
      if(p.finished){g.fillStyle='#fff2a5';g.fillText('★',at.x+20,at.y-25);}
    });g.restore();
  }
  return{loaded,frame,pick(x,y){const box=canvas.getBoundingClientRect();return{x:Math.floor((x-box.left-view.x)/view.scale/TeaTrapsRules.T),y:Math.floor((y-box.top-view.y)/view.scale/TeaTrapsRules.T)};},warm(){frame({run:R.start(3)});},clear(){shown.clear();last=0;}};
};
