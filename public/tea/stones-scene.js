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
  let width=0,height=0,view={scale:1,ox:0,oy:0},preview=null,previewKey='',shownX=null,lastClock=0;
  function circle(color,x,y,r){g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();}
  function sprite(name,pose,x,side,clock){
    const img=cast[name]?.[pose]||cast[name]?.idle;if(!img?.naturalWidth)return;
    g.save();g.translate(x,400);g.scale(side?-1:1,1);
    const size=name==='mochi'?370:334;
    // The floor in the Blender camera is at 87.9% of each square frame.
    g.drawImage(img,-size/2,-size*.879,size,size);
    g.restore();
  }
  function star(x,y,size,color,angle=0){g.save();g.translate(x,y);g.rotate(angle);g.fillStyle=color;g.strokeStyle='#802153';g.lineWidth=2;g.beginPath();for(let k=0;k<10;k++){const a=k*Math.PI/5-Math.PI/2,r=k%2?size*.43:size;g.lineTo(Math.cos(a)*r,Math.sin(a)*r);}g.closePath();g.fill();g.stroke();g.restore();}
  const palettes={stone:'#fff4cb',spin:'#53e7d7',smash:'#ffb64c',mochi:'#ff92cf',vortex:'#7fffee',meteor:'#ff793d',nova:'#fbaeec'};
  function aura(x,y,r,color,phase){
    g.save();g.strokeStyle=color;g.shadowColor=color;g.shadowBlur=12;g.lineWidth=3;
    for(let i=0;i<3;i++){g.beginPath();g.ellipse(x,y,r+i*5,r*.38+i*2,phase+i*.7,0,Math.PI*1.6);g.stroke();}g.restore();
  }
  function frame({run,shot=null,elapsed=0,clock=0,aim=null,bottom=0}){
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,1.75);
    if(w!==width||h!==height){width=w;height=h;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
    const room=Math.max(h-bottom,160),scale=Math.min(canvas.width/960,room*dpr/430),ox=(canvas.width-960*scale)/2,oy=Math.max(0,(room*dpr-430*scale)/2);
    view={scale:scale/dpr,ox:ox/dpr,oy:oy/dpr};
    g.setTransform(1,0,0,1,0,0);g.fillStyle='#c9d8bb';g.fillRect(0,0,canvas.width,canvas.height);g.translate(ox,oy);g.scale(scale,scale);g.drawImage(bg,0,0);
    elapsed=Math.max(0,elapsed);
    const flying=shot&&elapsed<shot.hit.t,hit=shot&&elapsed>=shot.hit.t&&elapsed<shot.hit.t+650;
    const wall=(flying?shot.scene?.wall:null)||run.wall||{hp:75,max:75,top:274};
    if(wall.hp>0){
      const top=wall.top;g.fillStyle='#ae7b59';g.fillRect(469,top,22,400-top);
      for(let j=top+3;j<400;j+=15){g.fillStyle=Math.floor(j/15)%2?'#c69a71':'#bd8e69';g.fillRect(469,j,22,12);}
      g.fillStyle='#e2c599';g.fillRect(464,top-7,32,10);
      if(wall.hp<wall.max){g.strokeStyle='#633f37';g.lineWidth=3;g.beginPath();g.moveTo(480,top+5);g.lineTo(474,top+35);g.lineTo(487,top+55);g.lineTo(476,top+85);g.stroke();}
      if(run.v===2){g.fillStyle='#473a35';g.fillRect(458,top-21,44,6);g.fillStyle='#e7aa67';g.fillRect(458,top-21,44*wall.hp/wall.max,6);}
    }
    const pickup=flying?shot.scene?.pickup:run.pickup;
    if(pickup){
      const y=pickup.y+(calm.matches?0:Math.sin(clock*3)*4);
      circle('#fff0ba',pickup.x,y,23);g.strokeStyle='#99622e';g.lineWidth=3;g.stroke();
      g.fillStyle={tea:'#40957a',charge:'#ba7d16',pepper:'#c54a3c'}[pickup.kind];g.font='900 23px Segoe UI';g.textAlign='center';g.fillText({tea:'+',charge:'ϟ',pepper:'!'}[pickup.kind],pickup.x,y+8);
    }
    const positions=run.x||R.X,dt=Math.max(0,Math.min(.08,clock-lastClock));lastClock=clock;
    if(!shownX)shownX=[...positions];
    for(let i=0;i<2;i++)shownX[i]+=(positions[i]-shownX[i])*(1-Math.exp(-dt*15));
    for(let i=0;i<2;i++){
      let pose='idle';
      if(run.out&&!flying&&run.winners.includes(i))pose='win';
      else if(hit&&shot.damage[i])pose='hit';
      else if(flying&&shot.side===i)pose=elapsed<160?'wind':'throw';
      else if(aim&&run.side===i)pose='wind';
      sprite(run.characters[i],pose,shownX[i],i,clock);
      if(run.guard?.[i]||hit&&shot.blocked?.[i]){
        g.save();g.strokeStyle='#6cdde8';g.fillStyle='#83eff51c';g.lineWidth=4;g.beginPath();g.ellipse(shownX[i],325,43,74,0,0,Math.PI*2);g.fill();g.stroke();g.restore();
      }
    }
    // The preview uses exactly the same wind, projectile and collision rules as the throw.
    if(aim&&!flying){
      const key=[run.seed,run.turn,run.side,run.wind,run.characters[run.side],run.x?.join(),run.wall?.hp,aim.angle,aim.power,aim.skill].join('/');
      if(key!==previewKey){previewKey=key;preview=R.path(run,aim.angle,aim.power,aim.skill);}
      const color=palettes[preview.kind],hits=preview.damage[1-run.side]>0,ink=run.v===2?'#805d43':hits?'#1b9877':'#805d43';
      const path=run.v===2?preview.trace.slice(0,Math.max(4,Math.ceil(preview.trace.length*.55))):preview.trace;
      for(let i=0;i<path.length;i+=3){const[x,y]=path[i];g.save();g.globalAlpha=1-i/path.length*.7;circle(ink,x,y,3.8);circle(color,x,y,2.2);g.restore();}
      if(run.v!==2){g.save();g.strokeStyle=ink;g.lineWidth=3;g.setLineDash([5,4]);g.beginPath();g.arc(preview.hit.x,preview.hit.y,hits?23:15,0,Math.PI*2);g.stroke();g.restore();circle(ink,preview.hit.x,preview.hit.y,3);}
      if(aim.skill)aura(shownX[run.side],345,aim.charging?47:36,color,calm.matches?0:clock*2);
    }
    if(flying){
      const p=shot.trace,progress=Math.min(p.length-1,elapsed/shot.hit.t*(p.length-1)),n=Math.floor(progress),u=progress-n;
      const at=[p[n][0]+((p[n+1]||p[n])[0]-p[n][0])*u,p[n][1]+((p[n+1]||p[n])[1]-p[n][1])*u];
      if(at[1]<20){circle('#fff6dd',Math.max(16,Math.min(944,at[0])),25,14);g.fillStyle='#79523b';g.textAlign='center';g.font='bold 20px Segoe UI';g.fillText('↑',Math.max(16,Math.min(944,at[0])),31);}
      const color=palettes[shot.kind],strong=shot.skill==='ultimate';
      for(let k=1;k<=12;k++){const prev=p[Math.max(0,n-k)];g.save();g.globalAlpha=(1-k/13)*.7;circle(color,prev[0],prev[1],Math.max(1,(strong?13:9)-k*.7));g.restore();}
      if(shot.kind==='mochi'||shot.kind==='nova'){
        aura(at[0],at[1],shot.kind==='nova'?26:15,color,calm.matches?0:elapsed*.008);
        star(at[0],at[1],shot.kind==='nova'?23:14,'#ffdc73',calm.matches?0:elapsed*.007);
      }else{
        const r=shot.kind==='meteor'?22:shot.kind==='smash'?14:10;
        if(shot.skill){aura(at[0],at[1],r+6,color,calm.matches?0:elapsed*.015);}
        if(shot.kind==='meteor'){circle('#ff753b',at[0],at[1],27);circle('#ffd668',at[0],at[1],23);}
        circle('#473d48',at[0],at[1],r);circle('#b09b91',at[0]-r*.25,at[1]-r*.3,r*.52);
        if(shot.kind==='vortex')for(let i=0;i<4;i++){const a=i*Math.PI/2+elapsed*.014;circle('#ddfff5',at[0]+Math.cos(a)*20,at[1]+Math.sin(a)*14,3);}
      }
    }else if(hit){
      const age=(elapsed-shot.hit.t)/650;
      const color=palettes[shot.kind],radius=R.SKILLS[shot.kind].radius||45;
      g.save();g.globalAlpha=1-age;g.strokeStyle=color;g.lineWidth=8*(1-age)+1;g.beginPath();g.arc(shot.hit.x,shot.hit.y,12+age*radius,0,Math.PI*2);g.stroke();g.restore();
      for(let k=0;k<16;k++){const a=k*2.4,r=12+age*radius,x=shot.hit.x+Math.cos(a)*r,y=shot.hit.y+Math.sin(a)*r;if(shot.kind==='mochi'||shot.kind==='nova')star(x,y,Math.max(1,8*(1-age)),color,a);else circle(color,x,y,Math.max(1,6*(1-age)));}
      g.save();g.globalAlpha=1-age;g.font='900 28px Segoe UI';g.textAlign='center';g.lineWidth=5;g.strokeStyle='#543f38';
      for(let i=0;i<2;i++)if(shot.damage[i]){
        const part=shot.parts?.[i],label='−'+shot.damage[i],x=positions[i],y=(part?R.FLOOR+R.HITBOXES[run.characters[i]].head[1]-10:219)-age*40;
        const color=part==='head'?'#ffda73':part==='arms'?'#b5ecff':part==='legs'?'#cbefad':'#fff1d7';
        g.font='900 28px Segoe UI';g.strokeText(label,x,y);g.fillStyle=color;g.fillText(label,x,y);
        if(part){
          const name=window.TeaGameWords?.[document.documentElement.lang]?.['stonesPart_'+part]||part;
          g.font='900 13px Segoe UI';g.strokeText(name,x,y-24);g.fillText(name,x,y-24);
        }
      }
      if(shot.pickup){g.fillStyle='#ffeaa1';g.font='900 22px Segoe UI';const label={tea:'+16 HP',charge:'+25 ϟ',pepper:'+10 DMG'}[shot.pickup.kind];g.fillText(label,positions[shot.side],180-age*35);}
      g.restore();
    }
    const breeze=flying?shot.wind:run.wind;
    if(breeze){const sign=Math.sign(breeze);g.strokeStyle='#497f80';g.lineWidth=4;g.beginPath();g.moveTo(450,111);g.lineTo(450+sign*50,111);g.lineTo(450+sign*40,104);g.moveTo(450+sign*50,111);g.lineTo(450+sign*40,118);g.stroke();}
  }
  return {loaded,cast,frame,pick(x,y){const box=canvas.getBoundingClientRect();return{x:(x-box.left-view.ox)/view.scale,y:(y-box.top-view.oy)/view.scale};},warm(){frame({run:R.start(0)});},clear(){shownX=null;lastClock=0;previewKey='';}};
};
window.TeaStonesScene.icon=function(kind){
  const colors={stone:'#c6b6a1',spin:'#43e0c1',vortex:'#75f5d5',smash:'#ffcc57',meteor:'#ff9854',mochi:'#ff94cc',nova:'#ffc0ec'},c=colors[kind];
  const star='<path d="m32 9 6.4 15.2L55 26l-12.7 11 4.3 17L32 45l-14.6 9 4.3-17L9 26l16.6-1.8Z" fill="'+c+'" stroke="#fff5cd" stroke-width="2"/>';
  const rock='<path d="m20 15 22-2 13 18-9 22-25-1-13-19Z" fill="'+c+'" stroke="#fff5cd" stroke-width="2"/><path d="m20 22 11-4 7 11-15 6Z" fill="#fff8db" opacity=".65"/>';
  return '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">'+(kind==='mochi'||kind==='nova'?star:rock)+(kind==='spin'||kind==='vortex'?'<path d="M9 23C-1 37 27 58 52 41M54 17C40 4 13 11 10 25M17 51l-10-6 9-5" fill="none" stroke="white" stroke-width="3" stroke-linecap="round"/>':'')+(kind==='meteor'?'<path d="m7 19 8-15 7 12M45 18l13-9-5 19" fill="#ffdc6e"/>':'')+'</svg>';
};
