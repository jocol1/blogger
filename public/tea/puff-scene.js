window.TeaPuffScene=function(canvas){
  'use strict';
  const g=canvas.getContext('2d');if(!g)return null;
  const R=TeaPuffRules,calm=matchMedia('(prefers-reduced-motion: reduce)'),art={},shown=new Map();
  const poses=['idle','wind','throw','hit'];
  const loaded=Promise.all(R.CAST.flatMap(hero=>poses.map(pose=>new Promise(done=>{
    const img=art[hero+pose]=new Image();img.onload=img.onerror=done;
    img.src='/assets/tea/stones/'+hero+'-'+pose+'.webp';
  }))));
  const icons={yam:'🍠',chili:'🌶️',garlic:'🧄',cola:'🥤',loo:'🚽'};
  const sx=1.48,sy=.7,tau=2*Math.PI,ink='#372238';
  let scale=1,ox=0,oy=0,clock=0,last=0;
  function ellipse(x,y,w,h,color,line=0){
    g.beginPath();g.ellipse(x,y,w,h,0,0,tau);
    if(line){g.strokeStyle=color;g.lineWidth=line;g.stroke();}else{g.fillStyle=color;g.fill();}
  }
  function rect(x,y,w,h,r,color){
    g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=color;g.fill();
  }
  function shape(coords,color,weight=0){
    g.beginPath();g.moveTo(...coords[0]);for(const pair of coords.slice(1))g.lineTo(...pair);
    if(weight){g.strokeStyle=color;g.lineWidth=weight;g.stroke();}else{g.closePath();g.fillStyle=color;g.fill();}
  }
  function label(str,x,y,size,color='#fff9c8'){
    g.font='900 '+size+'px "Segoe UI",system-ui';g.textAlign='center';g.textBaseline='middle';
    g.strokeStyle=ink;g.lineWidth=5;g.strokeText(str,x,y);g.fillStyle=color;g.fillText(str,x,y);
  }
  function lotus(x,y,size,bloom){
    g.save();g.translate(x,y);g.scale(size,size*.72);g.rotate(Math.sin(x)*1.8);
    ellipse(0,5,41,40,'#11656d77');
    g.beginPath();g.moveTo(0,0);g.arc(0,0,40,.28,tau-.29);g.closePath();g.fillStyle='#78c94d';g.fill();
    g.strokeStyle='#32895e';g.lineWidth=3;g.stroke();
    for(let i=0;i<6;i++){
      const a=i+.6;shape([[0,0],[32*Math.cos(a),32*Math.sin(a)]],'#a6df5c',2);
    }
    ellipse(-16,-14,7,4,'#d0ff99');g.restore();
    if(!bloom)return;
    g.save();g.translate(x,y-8);g.scale(size,size);
    for(let i=-3;i<=3;i++){
      g.save();g.rotate(i*.46);ellipse(0,-14,7,16,i%2?'#ff92ab':'#ffdbdf');g.restore();
    }
    ellipse(0,-4,10,6,'#ffcf52');g.restore();
  }
  function fish(x,y,angle,jump=0){
    g.save();g.translate(x,y-jump);g.rotate(angle);g.globalAlpha=jump?1:.58;
    shape([[-12,0],[-31,-12],[-29,12]],'#ff803e');
    ellipse(0,0,20,10,'#ff9c4b');ellipse(5,0,5,10,'#ffecbc');
    if(jump)label('×',12,-2,12);else ellipse(13,-3,2,2,ink);g.restore();
  }
  function pond(w,h){
    const dx=w/scale/2,dy=h/scale;
    for(let k=0;k<55;k++){
      const x=k*381%w/scale-dx,y=(k*87%dy)-oy/scale;
      rect(x+Math.sin(clock+k)*6,y,k%2?19:38,3,2,'#abffef77');
    }
    for(const side of [-1,1]){
      for(let j=0;j<5;j++){
        const x=side*(dx-18-(j*51%132)),y=(j*.22+.02)*dy-oy/scale;
        lotus(x,y+Math.sin(clock+j)*3,.76+j%2*.37,j%3===0);
        lotus(x+40*side,y+39,.46,false);
      }
      fish(side*(452+34*Math.sin(clock*.84)),108*Math.cos(clock*.66+side),side*1.2);
      fish(side*(331+30*Math.cos(clock)),side*213,-.15);
    }
  }
  // Paint and reuse the raft deck. The shrinking rim scales in world space.
  const deck=document.createElement('canvas');deck.width=1940;deck.height=940;
  const d=deck.getContext('2d');d.translate(970,470);d.scale(2*sx,2*sy);
  d.beginPath();d.arc(0,0,320,0,tau);d.save();d.clip();
  for(let j=0;j<16;j++){
    const y=-320+j*40;
    d.fillStyle='#9d5438';d.fillRect(-325,y,650,40);
    d.fillStyle=['#edab60','#f3b96e','#f7bf79','#f1ac66'][j%4];d.fillRect(-325,y,650,37);
    d.fillStyle='#ffda93';d.fillRect(-325,y,650,3);
    const joint=j*177%390-195;
    d.fillStyle='#b16a41';d.fillRect(joint,y,2,40);
    for(const x of [joint-8,joint+10]){
      d.beginPath();d.arc(x,y+18,2.5,0,tau);d.fill();
    }
    for(let l=0;l<8;l++){d.fillStyle='#bf633632';d.fillRect((l*109+j*77)%640-320,y+8+l*7%24,25+l*5,2);}
  }
  d.restore();
  for(const [r,c,l]of[[317,'#663d33',6],[311,'#ffe8ac',7],[296,'#fff1bb99',3],[98,'#fff1bb80',5],[88,'#fff1bb66',2]]){
    d.beginPath();d.arc(0,0,r,0,tau);d.strokeStyle=c;d.lineWidth=l;d.stroke();
  }
  d.setLineDash([20,12]);d.strokeStyle='#af603b';d.lineWidth=5;d.beginPath();d.arc(0,0,310,0,tau);d.stroke();
  function raft(radius){
    const w=radius*sx,h=radius*sy;
    ellipse(0,29,w+6,h+4,'#126f8077');ellipse(0,18,w+4,h+3,'#673a35');ellipse(0,13,w,h+2,'#b16337');
    for(let a=.06;a<Math.PI;a+=.16){
      const x=w*Math.cos(a),y=h*Math.sin(a);
      shape([[x,y-3],[x,y+17]],'#7a452f',4);
    }
    const z=radius/320;
    g.drawImage(deck,-485*z,-235*z,970*z,470*z);
    if(radius<320)ellipse(0,0,w-3,h-2,'#ff502e',6);
    g.save();g.globalAlpha=.35;g.translate(0,3);g.scale(z,z*.65);
    for(let j=0;j<3;j++){
      g.beginPath();g.moveTo(-50,j*19-21);g.bezierCurveTo(-20,j*19-33,40,j*19-6,41,j*19-28);
      g.bezierCurveTo(41,j*19-40,29,j*19-38,27,j*19-33);g.strokeStyle='#fff2c9';g.lineWidth=7;g.stroke();
    }
    g.restore();
  }
  function cloud(x,y,r,fire){
    ellipse(x,y,r,r*.84,fire?'#f46230':'#73a937');
    ellipse(x,y-2,r*.9,r*.73,fire?'#ffbf32':'#c0df48');
    ellipse(x-r*.22,y-r*.36,r*.43,r*.23,fire?'#fff69a':'#f2fa90');
  }
  function effect(e,age){
    const u=age/530;if(age<0||u>1)return;
    g.save();g.translate(e.x*sx,e.y*sy);g.globalAlpha=Math.min(.92,(1-u)*2);
    const radial=e.mode==='spin'||e.type!=='jet',a=e.angle*R.DEG;
    const reach=e.mode==='smash'?660:R.reach(e.q/100);
    const travel=calm.matches ? .7 : Math.min(1,u*2.3);
    if(radial)ellipse(0,0,310*travel,166*travel,'#feffc3',6);
    for(let j=0;j<16;j++){
      const angle=radial?j*tau/16:a+Math.sin(j*5)*.18;
      const r=radial?travel*(e.mode==='spin'?230:95):reach*travel*(.16+.84*j/16);
      const x=Math.cos(angle)*r*sx,y=Math.sin(angle)*r*sy;
      cloud(x,y-12,10+(j%4)*5+u*9,e.bonus==='chili'||e.type==='oops');
    }
    g.restore();
  }
  function aimGuide(p,angle,held){
    const q=R.power(held),range=R.reach(q),a=angle*R.DEG;
    g.save();g.translate(p.x*sx,p.y*sy);g.scale(sx,sy);g.rotate(a);
    const width=32+.27*range;
    shape([[0,-28],[range,-width],[range,width],[0,28]],held>=R.FULL?'#fdffd860':'#fff8cf49');
    g.setLineDash([9,8]);shape([[range,-width],[0,-28],[0,28],[range,width]],'#fff5ba',3);g.setLineDash([]);
    shape([[30,0],[range-16,0]],'#8c382e',9);shape([[30,0],[range-16,0]],'#fff8b3',5);
    shape([[range-24,-16],[range+6,0],[range-24,16]],'#a63723');
    shape([[range-20,-9],[range,0],[range-20,9]],'#ffef79');
    const back=28+q*78;
    shape([[-28,0],[-back,0]],'#1e8394',6);shape([[-back+8,-11],[-back-10,0],[-back+8,11]],'#1e8394');g.restore();
  }
  function driver(p,i,x,y,run,charge,angle,color,mine){
    if(p.down){
      const u=(1600-p.down+run.now)/1600;
      const d=Math.hypot(p.x,p.y)||1,slide=Math.min(1,u*5)*48;
      x+=p.x/d*slide*sx;y+=p.y/d*slide*sy;
      ellipse(x,y,53,16,'#24bbc4');
      ellipse(x,y,49+u*15,14+u*9,'#ddffff',3);
      fish(x+36,y,.3,Math.sin(u*Math.PI)*57);
      const img=art[p.character+'hit'],crop={spin:[226,115,290,282],smash:[145,111,310,199],mochi:[241,365,250,195]}[p.character];
      if(u>.35&&img.naturalWidth){
        g.drawImage(img,...crop,x-27,y-39,54,43);
        ellipse(x,y+5,32,6,'#24bbc4');ellipse(x,y+7,28,2,'#c6ffff');
      }
      if(!calm.matches)for(let j=0;j<12&&u<.57;j++){
        const f=u*1.75;ellipse(x+Math.sin(j*3.4)*f*83,y-310*f*(1-f)+j*2,5,9,'#d9ffff');
      }
      return;
    }
    const charging=charge>=0,q=charging?R.power(charge):0,hit=run.now-p.hitAt<340||p.stun>run.now;
    const fired=run.now<p.fireAt&&run.now>0,spin=fired&&p.character==='spin'&&p.skillAt-run.now>R.COOL-470;
    const pose=hit?'hit':charging?'wind':fired?'throw':'idle',hero=p.character,img=art[hero+pose];
    g.save();g.translate(x,y);
    ellipse(0,6,45,14,'#55303159');ellipse(0,5,42,12,color,4);
    if(mine)ellipse(0,5,46,15,'#fff9bc',3);
    if(p.guard>run.now){ellipse(0,-35,54,63,'#7cfff966');ellipse(0,-35,54,63,'#efffff',3);}
    if(Math.cos(angle*R.DEG)>0)g.scale(-1,1);
    const lift=p.seat?0:19;
    if(!calm.matches){
      g.rotate(Math.max(-.32,Math.min(.32,p.vx/1800))*(Math.cos(angle*R.DEG)>0?-1:1));
      if(spin)g.scale(Math.cos((p.skillAt-run.now-R.COOL)*.023),1);
      if(charge>R.FULL)g.translate(Math.sin(clock*80)*3,0);
    }
    if(p.seat){
      for(const dx of [-24,24]){
        ellipse(dx,0,8,8,ink);ellipse(dx,0,3,3,'#afaabb');rect(dx-4,-22,8,18,3,ink);
      }
      rect(-36,-65,56,52,12,ink);rect(-32,-62,48,43,9,color);
      rect(-30,-59,4,29,2,'#ffffff99');rect(-36,-24,72,14,5,ink);rect(-33,-22,66,8,3,color);
      if(p.seat===1)shape([[-28,-61],[-17,-47],[-27,-41],[-18,-29]],ink,3);
    }
    g.translate(0,lift);
    const crop={spin:[219,126,285,383],smash:[101,100,495,322],mochi:[248,370,245,243]}[hero];
    const high=hero==='mochi'?70:hero==='spin'?85:78,wide=crop[2]*high/crop[3];
    if(hero!=='mochi'){
      for(const k of [0,1]){
        shape([[k*12,-32],[16+k*14,-25],[19+k*16,-10]],hero==='spin'?'#142755':'#544955',12);
        rect(11+k*16,-14,23,10,5,ink);rect(13+k*16,-13,19,6,3,hero==='spin'?'#fff2d5':'#fc9a36');
      }
    }
    if(img?.naturalWidth)g.drawImage(img,...crop,-wide/2,-high-21,wide,high);
    else ellipse(0,-55,19,25,color);
    if(charging&&hero!=='mochi'){
      ellipse(8,-33,10+q*12,9+q*6,ink);ellipse(8,-34,9+q*12,8+q*6,hero==='spin'?'#1e945b':'#fe8c22');
    }
    if(charge>=R.FULL){ellipse(0,-62,22,16,'#ff302655');label('!',34,-79,27,'#ffe434');}
    g.restore();
    if(charging){
      rect(x-32,y+14,64,10,5,ink);rect(x-29,y+17,58*q,4,2,charge>=R.FULL?'#ff7347':'#ffff73');
    }
    if(mine)shape([[x-10,y-118+lift],[x+10,y-118+lift],[x,y-105+lift]],'#fff8ac');
    else label('P'+(i+1),x,y-109+lift,17,color);
  }
  function frame({run,now=run.now,at,angle,hold,mine,colors,t}){
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,1.75);
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    const dt=Math.min(.08,Math.max(0,at-last));last=at;clock=calm.matches?0:at;
    const header=h<450?41:54,footer=h<450?59:81;
    scale=Math.max(.2,Math.min((w-16)/1060,(h-header-footer)/590));
    ox=w/2;oy=header+(h-header-footer)/2+49*scale;
    g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);g.translate(ox,oy);g.scale(scale,scale);
    g.lineJoin=g.lineCap='round';pond(w,h);raft(R.radius(run.now));
    for(const o of run.items){
      const x=o.x*sx,y=o.y*sy;ellipse(x,y+9,22,7,'#7d424955');
      const lift=10+Math.sin(clock*3+o.x)*3;
      ellipse(x,y-lift,23,23,'#915037');ellipse(x,y-lift,20,20,'#fff1a4');
      label(icons[o.kind],x,y-lift,25);
    }
    for(const m of run.mines)if(m.i===mine){ellipse(m.x*sx,m.y*sy,60,33,'#c8fa6166');label('…',m.x*sx,m.y*sy-5,30);}
    const players=run.players.map((p,i)=>{
      if(!p.active)return null;
      const lead=Math.max(0,Math.min(180,now-run.now)),travel=.408*(1-Math.pow(.951,lead/20));
      const x=p.x+p.vx*travel,y=p.y+p.vy*travel;
      let v=shown.get(i);
      if(!v||p.down||v.down||Math.hypot(x-v.x,y-v.y)>150)shown.set(i,v={x,y,down:p.down});
      const blend=1-Math.exp(-dt*26);v.x+=(x-v.x)*blend;v.y+=(y-v.y)*blend;
      return {...p,x:v.x,y:v.y,i};
    });
    const self=players[mine];if(self&&!self.down&&!run.out)aimGuide(self,angle,Math.max(0,hold));
    for(const e of run.events)if(['jet','trap','oops'].includes(e.type))effect(e,run.now-e.t);
    for(const p of players.filter(Boolean).sort((a,b)=>a.y-b.y)){
      const local=p.i===mine;
      driver(p,p.i,p.x*sx,p.y*sy,run,local?hold:p.charging>=0?run.now-p.charging:-1,local?angle:p.angle,colors[p.i],local);
    }
    for(const e of run.events){
      const age=run.now-e.t;
      if(e.type==='jet'||age>990||e.type==='mine'&&e.i!==mine)continue;
      const word=e.type==='item'?'_'+e.kind:e.type[0].toUpperCase()+e.type.slice(1);
      const msg=e.type==='splash'?(e.by<0?t('Self'):t('Splash')+' '+(e.by===mine?t('You'):'P'+(e.by+1))+' '+t('Plus')):t(word);
      g.globalAlpha=Math.min(1,(1000-age)/320);
      label(msg,Math.max(-434,Math.min(434,e.x*sx)),Math.max(-290,e.y*sy-62-(calm.matches?0:age*.07)),26,e.type==='splash'?'#bcfffe':'#fff6a4');
      g.globalAlpha=1;
    }
  }
  function pick(x,y,p){
    const rect=canvas.getBoundingClientRect(),dx=(x-rect.left-ox)/scale/sx-p.x,dy=(y-rect.top-oy)/scale/sy-p.y;
    return Math.hypot(dx,dy)<12?null:R.aim(dx,dy);
  }
  return {loaded,warm(){},clear(){shown.clear();last=0;},frame,pick};
};
