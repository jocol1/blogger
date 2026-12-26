window.TeaTrapsScene=function(canvas){
  'use strict';
  const g=canvas.getContext('2d');if(!g)return null;
  const R=TeaTrapsRules,colors=['#63d9c5','#ffbf78','#f39ed4','#aaa9ff'],art={},shown=new Map();
  const loaded=Promise.all(R.CAST.map(name=>new Promise(done=>{const img=new Image();img.onload=img.onerror=done;img.src='/assets/tea/stones/'+name+'-idle.webp';art[name]=img;})));
  const crops={spin:[260,155,260,490],smash:[150,125,465,520],mochi:[255,390,225,255]};
  let width=0,height=0,last=0,view={scale:1,x:0,y:0};
  function paintPiece(o,ghost=false){
    const {x,y,w,h}=o;if(o.broken)return;g.save();g.globalAlpha=ghost?.55:1;
    if(o.kind==='bridge'||o.kind==='crate'){
      g.fillStyle='#694838';g.fillRect(x,y+3,w,h);g.fillStyle='#cfaa6c';g.fillRect(x,y,w,h-3);g.strokeStyle='#8a633b';g.lineWidth=2;g.strokeRect(x+2,y+1,w-4,h-3);
      if(o.kind==='crate'){g.beginPath();g.moveTo(x+3,y+3);g.lineTo(x+w-3,y+h-4);g.moveTo(x+w-3,y+3);g.lineTo(x+3,y+h-4);g.stroke();}
      else for(let k=16;k<w;k+=16){g.beginPath();g.moveTo(x+k,y+1);g.lineTo(x+k,y+h-3);g.stroke();}
    }else if(o.kind==='spikes'){
      g.fillStyle='#b85846';g.fillRect(x,y+h-3,w,4);g.fillStyle='#e8e0c1';g.strokeStyle='#70463d';g.lineWidth=1;
      for(let k=0;k<4;k++){g.beginPath();g.moveTo(x+k*8,y+h);g.lineTo(x+k*8+4,y-3);g.lineTo(x+k*8+8,y+h);g.closePath();g.fill();g.stroke();}
    }else if(o.kind==='spring'){
      g.fillStyle='#4f8a73';g.fillRect(x,y+h-3,w,4);g.strokeStyle='#ead995';g.lineWidth=3;g.beginPath();g.moveTo(x+5,y+h-4);g.lineTo(x+23,y+7);g.lineTo(x+8,y+4);g.lineTo(x+26,y+1);g.stroke();g.fillStyle='#90c593';g.fillRect(x,y-3,w,5);
    }else{
      g.save();g.translate(x+w/2,y+h/2);g.rotate(last*3);g.fillStyle='#d9d8c1';g.strokeStyle='#77574b';g.lineWidth=2;g.beginPath();for(let k=0;k<24;k++){const a=k*Math.PI/12,r=k%2?11:16;g.lineTo(Math.cos(a)*r,Math.sin(a)*r);}g.closePath();g.fill();g.stroke();g.fillStyle='#b95848';g.beginPath();g.arc(0,0,5,0,7);g.fill();g.restore();
    }
    if(!ghost){g.fillStyle=colors[o.owner];g.fillRect(x+2,y-3,Math.min(12,w-4),3);}g.restore();
  }
  function frame({run,players=run.players,clock=0,mine=0,cursor=null,valid=false,names=[]}){
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,1.75);
    if(w!==width||h!==height){width=w;height=h;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
    const dt=Math.max(0,Math.min(.08,clock-last));last=clock;
    g.setTransform(dpr,0,0,dpr,0,0);g.fillStyle='#173d49';g.fillRect(0,0,w,h);
    const scale=Math.max(.2,Math.min((w-24)/(R.W*R.T),(h-147)/(R.H*R.T),1.5)),ox=(w-R.W*R.T*scale)/2,oy=52;
    view={scale,x:ox,y:oy};g.save();g.translate(ox,oy);g.scale(scale,scale);
    const sky=g.createLinearGradient(0,0,0,R.H*R.T);sky.addColorStop(0,'#b0d9cf');sky.addColorStop(.7,'#f4dbaf');sky.addColorStop(1,'#31545b');g.fillStyle=sky;g.fillRect(0,0,R.W*R.T,R.H*R.T);
    g.fillStyle='#fff0bc';g.beginPath();g.arc(690,70,38,0,7);g.fill();
    for(let n=0;n<11;n++){const x=n*92-20,high=45+n*29%100;g.fillStyle=n%2?'#97b4a3':'#8ba89f';g.fillRect(x,290-high,80,high+130);g.fillStyle='#e3d5a5';for(let j=0;j<3;j++)g.fillRect(x+10+j*21,305-high,10,17);}
    for(const b of R.BASE){g.fillStyle='#5a6556';g.fillRect(b.x,b.y,b.w,b.h);g.fillStyle='#7e9c72';g.fillRect(b.x,b.y,b.w,8);g.fillStyle='#b8c397';g.fillRect(b.x,b.y,b.w,3);for(let x=b.x+12;x<b.x+b.w;x+=35){g.fillStyle='#84947b';g.fillRect(x,b.y+20,20,6);}}
    g.fillStyle='#d7ede0';g.fillRect(28,321,3,63);g.fillStyle='#497d76';g.fillRect(31,323,58,21);g.fillStyle='#fff4cf';g.font='900 12px Segoe UI';g.textAlign='center';g.fillText(document.documentElement.lang==='vi'?'ĐI':'GO',60,339);
    g.fillStyle='#f1d5a5';g.fillRect(26*R.T,307,4,77);g.fillStyle='#c65c43';g.fillRect(26*R.T+4,308,55,30);g.fillStyle='#fff1b6';g.fillText(document.documentElement.lang==='vi'?'ĐÍCH':'FINISH',26*R.T+31,328);
    if(run.phase==='build'){
      g.strokeStyle='#45796a30';g.lineWidth=1;for(let x=4;x<=24;x++){g.beginPath();g.moveTo(x*R.T,4*R.T);g.lineTo(x*R.T,13*R.T);g.stroke();}for(let y=4;y<=13;y++){g.beginPath();g.moveTo(4*R.T,y*R.T);g.lineTo(24*R.T,y*R.T);g.stroke();}
      g.fillStyle='#5076661d';g.fillRect(0,4*R.T,4*R.T,9*R.T);g.fillRect(24*R.T,4*R.T,4*R.T,9*R.T);
    }
    for(const o of run.objects)paintPiece(o);
    if(cursor&&run.phase==='build'){
      paintPiece({kind:cursor.kind,...R.shape(cursor.kind,cursor.x,cursor.y)},true);g.strokeStyle=valid?'#267b5e':'#ca4e3a';g.lineWidth=3;g.setLineDash([5,3]);g.strokeRect(cursor.x*R.T,cursor.y*R.T,(cursor.kind==='bridge'?2:1)*R.T,R.T);g.setLineDash([]);
    }
    players.forEach((p,i)=>{
      if(!run.players[i].active||!run.players[i].alive&&run.phase==='race')return;
      let at=shown.get(i);if(!at||Math.abs(at.x-p.x)>160||run.phase!=='race')shown.set(i,at={x:p.x,y:p.y});
      const blend=1-Math.exp(-dt*(i===mine?35:18));at.x+=(p.x-at.x)*blend;at.y+=(p.y-at.y)*blend;
      if(at.y>R.H*R.T+60)return;g.fillStyle=colors[i];g.beginPath();g.ellipse(at.x,Math.min(386,at.y+2),13,4,0,0,7);g.fill();
      const img=art[p.character],crop=crops[p.character],high=p.character==='mochi'?40:49,wide=high*crop[2]/crop[3];if(img?.naturalWidth)g.drawImage(img,...crop,at.x-wide/2,at.y-high,wide,high);
      else{g.fillStyle=colors[i];g.fillRect(at.x-9,at.y-32,18,32);}
      g.fillStyle=i===mine?'#fff2b8':colors[i];g.font='800 13px Segoe UI';g.textAlign='center';g.fillText(i===mine?'▼':String(i+1),at.x,at.y-high-7);
      if(p.finished){g.fillStyle='#fff2a5';g.fillText('★',at.x+20,at.y-25);}
    });g.restore();
  }
  return{loaded,frame,pick(x,y){const box=canvas.getBoundingClientRect();return{x:Math.floor((x-box.left-view.x)/view.scale/TeaTrapsRules.T),y:Math.floor((y-box.top-view.y)/view.scale/TeaTrapsRules.T)};},warm(){frame({run:R.start(3)});},clear(){shown.clear();last=0;}};
};
