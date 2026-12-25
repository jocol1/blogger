// Artwork is rendered from the user's Blender rigs, with the same camera and foot position for every pose.
window.TeaStonesScene=function(canvas){
  'use strict';
  const g=canvas.getContext('2d');if(!g)return null;
  const R=window.TeaStonesRules,cast={},calm=matchMedia('(prefers-reduced-motion: reduce)');
  const loaded=Promise.all(R.CAST.flatMap(name=>['idle','wind','throw','hit','win'].map(pose=>new Promise(done=>{
    const img=new Image();img.onload=img.onerror=done;img.src='/assets/tea/stones/'+name+'-'+pose+'.webp';(cast[name]||={})[pose]=img;
  }))));
  const bg=document.createElement('canvas');bg.width=960;bg.height=540;
  const b=bg.getContext('2d');
  function rect(c,x,y,w,h){b.fillStyle=c;b.fillRect(x,y,w,h);}
  function poly(c,points){b.fillStyle=c;b.beginPath();points.forEach(([x,y],i)=>i?b.lineTo(x,y):b.moveTo(x,y));b.closePath();b.fill();}
  const sky=b.createLinearGradient(0,0,0,400);sky.addColorStop(0,'#b7e4dd');sky.addColorStop(1,'#fff4d2');b.fillStyle=sky;b.fillRect(0,0,960,540);
  b.fillStyle='#fff6c6';b.beginPath();b.arc(730,126,49,0,Math.PI*2);b.fill();
  for(let j=0;j<5;j++){b.fillStyle='#ffffffb0';b.beginPath();b.ellipse(j*240+12,84+j%2*45,83,17,0,0,Math.PI*2);b.fill();}
  for(let j=0;j<12;j++){
    const x=j*97-50,h=40+j*71%70;rect(j%2?'#b6c6a8':'#9fb9ad',x,285-h,91,h+90);
    for(let k=0;k<4;k++)rect('#e0d9b0',x+12+k*20,296-h,8,18);
  }
  // Two houses, with a shared garden wall between them.
  for(const side of [0,1]){
    b.save();if(side){b.translate(960,0);b.scale(-1,1);}
    rect('#edb57c',-20,209,268,187);rect('#ffdb9c',-20,211,252,170);
    poly('#704744',[[-40,216],[118,123],[274,216]]);poly('#b35644',[[-40,206],[118,119],[274,206]]);
    for(let k=0;k<10;k++){b.strokeStyle='#763e3688';b.lineWidth=2;b.beginPath();b.moveTo(k*29-27,205);b.lineTo(k*13+54,156);b.stroke();}
    rect('#7d6552',43,252,81,91);rect('#80b8b0',50,258,67,78);rect('#f7dda0',80,258,7,78);rect('#f7dda0',50,293,67,7);
    rect('#855f44',165,264,50,117);rect('#a17a51',172,270,37,111);rect('#e6be70',177,315,5,5);
    b.restore();
  }
  rect('#7e9e62',0,370,960,30);rect('#ceb187',0,400,960,140);
  for(let y=402;y<540;y+=32)for(let x=-60;x<960;x+=94){rect('#dfc297',x+(y%64?38:0),y,89,27);rect('#ead4ad',x+(y%64?38:0),y,89,2);}
  for(const x of [270,640]){
    rect('#875d3f',x,333,51,65);rect('#b47a51',x-5,329,61,12);
    for(let k=0;k<6;k++){b.fillStyle=k%2?'#438c65':'#76a259';b.beginPath();b.ellipse(x+25+Math.sin(k*2)*27,326-k*9,13,25,k*.7,0,7);b.fill();}
  }
  rect('#ae7b59',469,274,22,126);
  for(let j=0;j<8;j++){rect(j%2?'#c69a71':'#bd8e69',469,278+j*15,22,12);rect('#a06b54',480+(j%2?-8:4),278+j*15,2,12);}
  rect('#e2c599',464,267,32,10);
  let width=0,height=0;
  function circle(color,x,y,r){g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();}
  function sprite(name,pose,x,side,clock){
    const img=cast[name]?.[pose]||cast[name]?.idle;if(!img?.naturalWidth)return;
    g.save();g.translate(x,400);g.scale(side?-1:1,1);
    const size=name==='mochi'?370:334;
    // The floor in the Blender camera is at 87.9% of each square frame.
    g.drawImage(img,-size/2,-size*.879,size,size);
    g.restore();
  }
  function frame({run,shot=null,elapsed=0,clock=0,aim=null}){
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,1.75);
    if(w!==width||h!==height){width=w;height=h;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
    const scale=Math.min(canvas.width/960,canvas.height/540),ox=(canvas.width-960*scale)/2,oy=(canvas.height-540*scale)/2;
    g.setTransform(1,0,0,1,0,0);g.fillStyle='#c9d8bb';g.fillRect(0,0,canvas.width,canvas.height);g.translate(ox,oy);g.scale(scale,scale);g.drawImage(bg,0,0);
    const flying=shot&&elapsed<shot.hit.t,hit=shot&&elapsed>=shot.hit.t&&elapsed<shot.hit.t+650;
    for(let i=0;i<2;i++){
      let pose='idle';
      if(run.out&&!flying&&run.winners.includes(i))pose='win';
      else if(hit&&shot.damage[i])pose='hit';
      else if(flying&&shot.side===i)pose=elapsed<160?'wind':'throw';
      else if(aim&&run.side===i)pose='wind';
      sprite(run.characters[i],pose,R.X[i],i,clock);
    }
    // Only the opening direction is previewed. The wind and the hidden landing point still need judging.
    if(aim&&!flying){
      const sign=run.side?-1:1,rad=aim.angle*Math.PI/180;
      for(let k=1;k<7;k++)circle('#fff8d8',R.X[run.side]+sign*(35+Math.cos(rad)*k*12),287-Math.sin(rad)*k*12,2.5);
    }
    if(flying){
      const p=shot.trace,progress=Math.min(p.length-1,elapsed/shot.hit.t*(p.length-1)),n=Math.floor(progress),u=progress-n;
      const at=[p[n][0]+((p[n+1]||p[n])[0]-p[n][0])*u,p[n][1]+((p[n+1]||p[n])[1]-p[n][1])*u];
      if(at[1]<20){circle('#fff6dd',Math.max(16,Math.min(944,at[0])),25,14);g.fillStyle='#79523b';g.textAlign='center';g.font='bold 20px Segoe UI';g.fillText('↑',Math.max(16,Math.min(944,at[0])),31);}
      for(let k=1;k<=7;k++){const prev=p[Math.max(0,n-k)];circle(shot.kind==='mochi'?'#f580b6aa':shot.kind==='spin'?'#4bbed8aa':'#fff0b699',prev[0],prev[1],Math.max(1,6-k*.65));}
      if(shot.kind==='mochi'){
        g.save();g.translate(...at);g.rotate(elapsed*.007);g.fillStyle='#ffdf5e';g.strokeStyle='#a82769';g.lineWidth=3;g.beginPath();
        for(let k=0;k<10;k++){const a=k*Math.PI/5-Math.PI/2,r=k%2?5:13;g.lineTo(Math.cos(a)*r,Math.sin(a)*r);}g.closePath();g.fill();g.stroke();g.restore();
      }else{circle('#473d48',at[0],at[1],shot.kind==='smash'?12:9);circle('#9a8a8b',at[0]-2,at[1]-3,5);}
    }else if(hit){
      const age=(elapsed-shot.hit.t)/650;
      for(let k=0;k<9;k++){const a=k*2.4,r=12+age*(shot.kind==='mochi'?82:36);circle(shot.kind==='mochi'?'#f77cb6':'#ffe083',shot.hit.x+Math.cos(a)*r,shot.hit.y+Math.sin(a)*r,Math.max(1,5*(1-age)));}
    }
    const breeze=flying?shot.wind:run.wind;
    if(breeze){const sign=Math.sign(breeze);g.strokeStyle='#497f80';g.lineWidth=4;g.beginPath();g.moveTo(450,111);g.lineTo(450+sign*50,111);g.lineTo(450+sign*40,104);g.moveTo(450+sign*50,111);g.lineTo(450+sign*40,118);g.stroke();}
  }
  return {loaded,cast,frame,warm(){frame({run:R.start(0)});},clear(){}};
};
