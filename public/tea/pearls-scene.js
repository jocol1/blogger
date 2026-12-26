window.TeaPearlsScene=function(canvas){
  'use strict';
  const g=canvas.getContext('2d');if(!g)return null;
  const R=TeaPearlsRules,art={},trails=new Map(),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const crops={spin:[260,155,260,490],smash:[150,125,465,520],mochi:[255,390,225,255]};
  const loaded=Promise.all(R.CAST.map(hero=>new Promise(done=>{
    const img=art[hero]=new Image();img.onload=img.onerror=done;img.src='/assets/tea/stones/'+hero+'-idle.webp';
  })));
  const palette=[['#77ffeb','#18c8c9','#15649e'],['#ffbded','#ed6cca','#9d3f98'],['#a0caff','#7395f7','#5136bc'],
    ['#ffad76','#ff543c','#c31f50'],['#c3ff79','#77d730','#108969'],['#fffaa8','#ffc328','#ef7126']];
  const index=n=>({blast:3,split:4,star:5}[n.kind]??n.color);
  const sprites=palette.map(([light,middle,dark],i)=>{
    const tile=document.createElement('canvas');tile.width=tile.height=128;
    const c=tile.getContext('2d');c.scale(2.5,2.5);c.translate(25.6,25.6);
    const grad=c.createRadialGradient(-5,-7,1,0,1,16);
    grad.addColorStop(0,light);grad.addColorStop(.65,middle);grad.addColorStop(1,dark);
    c.beginPath();c.arc(0,0,15,0,7);c.fillStyle=grad;c.fill();
    c.strokeStyle=light;c.lineWidth=1.4;c.stroke();
    if(i>=3){
      c.fillStyle='#fffbe6';c.strokeStyle=dark;c.lineWidth=2.3;c.lineJoin='round';
      if(i===4){
        c.beginPath();c.moveTo(-7,7);c.lineTo(0,0);c.lineTo(7,7);
        c.moveTo(0,0);c.lineTo(0,-8);c.strokeStyle='#fff';c.lineWidth=3.5;c.stroke();
        for(const [x,y]of[[-7,7],[7,7],[0,-8]]){c.beginPath();c.arc(x,y,3.2,0,7);c.fill();}
      }else{
        c.beginPath();const count=i===3?8:5;
        for(let a=0;a<2*count;a++){
          const ang=a*Math.PI/count-Math.PI/2,r=a%2?(i===3?6:5.8):12;
          c.lineTo(Math.cos(ang)*r,Math.sin(ang)*r);
        }
        c.closePath();c.stroke();c.fill();
      }
    }else{
      c.fillStyle='#ffffffd4';c.beginPath();c.ellipse(-5,-7,5,2.8,-.55,0,7);c.fill();
      c.beginPath();c.arc(4,-9,1.6,0,7);c.fill();
      c.beginPath();c.arc(0,0,11,.28,1.75);c.strokeStyle=light;c.lineWidth=1.8;c.stroke();
    }
    return tile;
  });
  let scale=1,ox=0,oy=0,lastRun=null;
  function circle(x,y,r,color,line=0){
    g.beginPath();g.arc(x,y,r,0,7);
    if(line){g.strokeStyle=color;g.lineWidth=line;g.stroke();}else{g.fillStyle=color;g.fill();}
  }
  // The glass sits in the launcher lane, outside the playable area.
  function drink(x,y,hits,zoom=1){
    g.save();g.translate(x,y);g.scale(zoom,zoom);
    g.lineWidth=3;g.lineJoin='round';
    g.beginPath();g.moveTo(3,-14);g.lineTo(13,-49);g.strokeStyle='#fff1e7';g.lineWidth=9;g.stroke();
    g.strokeStyle='#ff5698';g.lineWidth=5;g.setLineDash([6,4]);g.stroke();g.setLineDash([]);
    g.beginPath();g.moveTo(-25,-25);g.lineTo(25,-25);g.lineTo(20,30);g.quadraticCurveTo(0,35,-20,30);g.closePath();
    g.fillStyle='#152547';g.fill();g.lineWidth=4;g.strokeStyle='#c6f9ff';g.stroke();
    g.save();g.clip();
    const full=Math.min(1,hits/32),level=28-full*52;
    const brew=g.createLinearGradient(0,-20,0,31);
    brew.addColorStop(0,'#ffe283');brew.addColorStop(1,'#fc7b5f');
    g.fillStyle=brew;g.fillRect(-28,level,56,60);
    g.fillStyle='#ffface';g.fillRect(-28,level,56,5);
    for(let j=0;j<Math.min(12,Math.ceil(hits/3));j++){
      const px=(j%4-1.5)*9+(j%3-1),py=26-Math.floor(j/4)*9-j%2*2;
      circle(px,py,4,'#352244');circle(px-1,py-1,1,'#edbcea');
    }
    g.restore();g.fillStyle='#ffffff70';g.fillRect(-16,-19,4,29);
    g.fillStyle=full===1?'#fff487':'#ff87bc';g.beginPath();g.roundRect(-29,-31,58,10,5);g.fill();
    if(full===1)for(const [px,py]of[[-25,-42],[26,-9],[23,-39]]){
      g.fillRect(px-5,py-1,10,2);g.fillRect(px-1,py-5,2,10);
    }
    g.restore();
  }
  function frame({run,clock,round,hero,angle,mine,colors,aim,shots,left}){
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    if(lastRun!==run){trails.clear();lastRun=run;}
    const bottom=h<=450?69:90,top=h<=450?51:64;
    scale=Math.max(.1,Math.min((w-35)/R.W,(h-bottom-top-18)/R.H));
    ox=(w-R.W*scale)/2;oy=top+(h-bottom-top-R.H*scale)/2;
    g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
    g.translate(ox,oy);g.scale(scale,scale);
    const mat=g.createLinearGradient(0,0,0,400);
    mat.addColorStop(0,'#154677');mat.addColorStop(.5,'#172951');mat.addColorStop(1,'#291b50');
    g.beginPath();g.roundRect(-6,-6,912,412,32);g.fillStyle=mat;g.fill();
    g.strokeStyle='#1a1749';g.lineWidth=18;g.stroke();
    const rail=g.createLinearGradient(0,0,900,0);
    rail.addColorStop(0,'#ffa6e3');rail.addColorStop(.5,'#cbcbff');rail.addColorStop(1,'#68ffe3');
    g.strokeStyle=rail;g.lineWidth=6;g.stroke();
    g.beginPath();g.roundRect(0,0,900,400,26);g.lineWidth=2;g.strokeStyle='#ffffff4d';g.stroke();
    g.save();g.clip();
    for(let j=0;j<4;j++){
      g.fillStyle='#a5eeff0a';g.beginPath();const x=j*230+80;
      g.moveTo(x,0);g.lineTo(x+90,0);g.lineTo(x-100,400);g.lineTo(x-230,400);g.fill();
    }
    g.fillStyle='#9e82f924';g.beginPath();g.moveTo(0,368);
    g.bezierCurveTo(220,266,400,450,620,345);g.quadraticCurveTo(750,291,900,366);g.lineTo(900,400);g.lineTo(0,400);g.fill();
    for(let j=0;j<58;j++){
      const x=14+j*97%867,y=400-((j*53+(reduced?0:clock*(9+j%10)))%420);
      const size=1+j%6;circle(x,y,size,'#bdefff30',j%3?0:1.5);
      if(size>=5)circle(x-2,y-2,1.3,'#e5ffff50');
    }
    g.fillStyle='#120f3699';g.fillRect(0,0,76,400);g.fillStyle='#b8caff3b';g.fillRect(74,0,2,400);
    g.restore();
    for(let i=0;i<run.players.length;i++){
      if(left[i])continue;
      const pos=R.origin(i,run.players.length,round),y=pos.y;
      const who=shots[i]?.hero||(i===mine?hero:null),img=art[who];
      if(!aim&&i===mine&&shots[i]){drink(38,y,run.players[i].hits);continue;}
      circle(39,y,32,'#131532');circle(39,y,32,colors[i],3);
      if(img?.naturalWidth){
        const crop=crops[who],size=who==='spin'?72:59,width=size*crop[2]/crop[3];
        g.drawImage(img,...crop,39-width/2,y-size/2,width,size);
      }else{
        g.fillStyle=colors[i];g.textAlign='center';g.font='900 23px system-ui';g.fillText('P'+(i+1),39,y+8);
      }
      if(aim){
        circle(pos.x,y,13,colors[i]);circle(pos.x-3,y-3,5,'#fff');
        if(i===mine){
          g.save();g.beginPath();g.rect(0,0,R.W,R.H);g.clip();g.translate(pos.x,pos.y);g.rotate(angle*Math.PI/1800);
          g.beginPath();g.moveTo(0,0);g.lineTo(900,0);g.strokeStyle='#ffffff44';g.lineWidth=2;g.setLineDash([8,9]);g.stroke();g.restore();
          circle(pos.x,y,18,'#fff',2);
          for(const da of who==='spin'?[-135,135,0]:[0]){
            for(const d of R.guide(run,who,angle+da,pos)){
              if(d.hit){
                if(d.kind==='blast')circle(d.x,d.y,97,'#ff957f99',2);
                circle(d.x,d.y,20,da?'#ffffffac':'#fff',da?2:3.5);
              }
              else circle(d.x,d.y,da?2:3,da?'#ffffff99':'#fff');
            }
          }
        }
      }
    }
    for(const n of run.nodes){
      if(n.gone)continue;
      const k=index(n),special=k>=3,size=special?59:49;
      if(special){
        const aura=palette[k][0];circle(n.x,n.y,23,aura+'1f');circle(n.x,n.y,19,aura+'33');
      }
      if(special)circle(n.x,n.y,20+(reduced?0:1.5*Math.sin(clock*5)),palette[k][0]+'96',1.8);
      g.drawImage(sprites[k],n.x-size/2,n.y-size/2,size,size);
    }
    if(run.now<=R.FLIGHT)for(const b of run.balls){
      const path=trails.get(b)||[];trails.set(b,path);
      if(path.at(-1)?.t!==run.now)path.push({x:b.x,y:b.y,t:run.now});
      if(path.length>9)path.shift();
      if(!reduced)for(let j=0;j<path.length;j++){
        const u=(j+1)/path.length;
        g.globalAlpha=.65*u;circle(path[j].x,path[j].y,b.r*u,colors[b.i]);
        if(j%3===0)circle(path[j].x+b.r,path[j].y-b.r,2,'#fff');
      }
      g.globalAlpha=1;circle(b.x,b.y,b.r*1.75,colors[b.i]+'3d');circle(b.x,b.y,b.r+2,'#fff');circle(b.x,b.y,b.r,colors[b.i]);circle(b.x-2,b.y-3,b.r*.45,'white');
    }
    for(let j=run.events.length-1;j>=0;j--){
      const e=run.events[j],u=(run.now-e.t)/560;if(u>=1)break;
      const color=palette[index(e)][0];g.globalAlpha=1-u;
      if(!reduced){
        if(e.kind==='blast')circle(e.x,e.y,20+Math.min(1,u*3)*77,color,5*(1-u));
        for(let i=0;i<6;i++){
          const a=i*1.047+j,d=13+u*(32+7*i);
          circle(e.x+Math.cos(a)*d,e.y+Math.sin(a)*d+u*u*30,(1-u)*4,color);
        }
      }
      if(e.kind!=='plain'||j%4===0){
        g.font='900 '+(e.kind==='star'?28:20)+'px system-ui';g.textAlign='center';
        g.strokeStyle='#151637';g.lineWidth=5;g.fillStyle=e.kind==='star'?color:colors[e.i];
        const y=e.y-(reduced?0:u*41);g.strokeText('+'+e.points,e.x,y);g.fillText('+'+e.points,e.x,y);
      }
    }
    g.globalAlpha=1;
    const p=run.players[mine];
    if(!aim&&p?.hits&&run.now>=R.FLIGHT+180){
      const f=reduced?1:Math.min(1,(run.now-R.FLIGHT-180)/130);
      g.save();g.translate(450,200);g.globalAlpha=f;g.scale(.9+.1*f,.9+.1*f);
      g.fillStyle='#180e3ceF';g.strokeStyle=p.hits>=32?'#ffe888':'#87fff5';g.lineWidth=4;
      g.beginPath();g.roundRect(-153,-61,306,122,32);g.fill();g.stroke();
      drink(-95,7,p.hits,1.15);
      g.textAlign='center';g.fillStyle='#fff1ae';g.font='900 48px Segoe UI';g.fillText('+'+p.score,39,8);
      g.font='bold 22px Segoe UI';g.fillStyle='#a8fffa';
      g.fillText(p.hits+(document.documentElement.lang==='vi'?' hạt':' pops')+'   ★ '+p.stars,39,41);
      g.restore();
    }
  }
  function pick(x,y,pos){
    const rect=canvas.getBoundingClientRect(),dx=(x-rect.left-ox)/scale,dy=(y-rect.top-oy)/scale;
    if(dx<=pos.x||dx>900||dy<0||dy>400)return null;
    return Math.max(-650,Math.min(650,Math.round(Math.atan2(dy-pos.y,dx-pos.x)*1800/Math.PI)));
  }
  return {loaded,warm(){},clear(){trails.clear();lastRun=null;},frame,pick};
};
