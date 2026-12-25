// Behind the two riders, looking down the pass. One world unit is a metre.
// Road, trees and collision markers all use the same distance along the centre line.
window.TeaDownhillScene = function(canvas) {
  'use strict';
  const kit=window.TeaArcadeScene(canvas);
  if (!kit) return null;
  const { scene, camera, renderer, add, cyl, ball, painted, toon }=kit;
  const R=window.TeaDownhillRules, { bake, makeAvatar }=window.TeaScene3D;
  const PI=Math.PI, reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const group=(parent=scene)=>{ const g=new THREE.Group(); parent.add(g); return g; };
  const basic=(color,more)=>new THREE.MeshBasicMaterial({color,...more});
  const unit=new THREE.BoxGeometry(1,1,1), orb=ball(1,10);
  function box(g,m,x,y,z,w,h,d) { const o=add(g,unit,m,x,y,z); o.scale.set(w,h,d); return o; }
  function oval(g,m,x,y,z,w,h,d) { const o=add(g,orb,m,x,y,z); o.scale.set(w,h,d); return o; }
  const white=toon('#fff6df'), dark=toon('#352b32'), red=toon('#f53329'), blue=toon('#1774ed');
  const sun=toon('#ffbd23'), green=toon('#078876'), wood=toon('#9d5737'), gray=toon('#584e58');
  const bright=basic('#ffe95a'), ink=basic('#242234'), milk=basic('#fff3c0');
  const shadow=basic('#222038',{transparent:true,opacity:.37,depthWrite:false});
  function shade(g,x,z,w,l) { oval(g,shadow,x,.025,z,w,.015,l); }
  function panel(g,map,w,h,x,y,z) {
    return add(g,new THREE.PlaneGeometry(w,h),basic('white',{map,transparent:true,depthWrite:false}),x,y,z);
  }
  camera.near=.16; camera.far=160;
  kit.sun.position.set(-28,60,22); kit.sun.intensity=1.8; kit.sky.intensity=1.7;
  scene.fog=new THREE.Fog('#ffeac8',26,76);
  scene.background=painted(1536,768,(g,w,h)=>{
    const sky=g.createLinearGradient(0,0,0,325);
    sky.addColorStop(0,'#61c8ee'); sky.addColorStop(.7,'#ffe5bf'); sky.addColorStop(1,'#ffd999');
    g.fillStyle=sky; g.fillRect(0,0,w,h);
    g.fillStyle='#ffefaa';g.beginPath();g.arc(1110,114,70,0,PI*2);g.fill();
    g.fillStyle='#fff9de';
    for (let j=0;j<6;j++) for (let k=0;k<4;k++) {
      g.beginPath();g.ellipse(70+j*330+k*40,55+(j*77)%100-12*Math.sin(k),55,14+k*2,0,0,PI*2);g.fill();
    }
    ['#9bb9c6','#75a9ae','#58948b'].forEach((c,j)=>{
      g.fillStyle=c;g.beginPath();g.moveTo(0,h);
      for(let k=0;k<=28;k++) g.lineTo(k*58,142+j*55+Math.sin(k*1.77+j)*32+Math.cos(k*.69+j)*53);
      g.lineTo(w,h);g.fill();
    });
  });
  const asphalt=painted(2048,512,(g,w,h)=>{
    g.fillStyle='#595767';g.fillRect(0,0,w,h);
    for (let i=0;i<7200;i++) {
      g.fillStyle=i%2?'#25233c24':'#ebdcbc20';
      g.fillRect((i*547)%w,Math.floor(i*314.71)%h,2+i%6,3+i%4);
    }
    for(const x of [0,1978]) {
      g.fillStyle='#313546';g.fillRect(x,0,70,h);
      g.fillStyle='#fff6d9';g.fillRect(x+22,0,25,h);
    }
    g.fillStyle='#ffd464';g.fillRect(1009,0,30,260);
  },[1,13]);
  // At each metre, integrate the turn of the next short stretch. The road stays
  // tangent to the camera here and bends into the distance ahead.
  const path=new Float32Array(105);
  const centre=z=>{
    const a=R.clamp(z,0,103),i=Math.floor(a);
    return path[i]+(a-i)*(path[i+1]-path[i]);
  };
  const strips=[];
  function strip(lo,hi,m,y=0) {
    const geom=new THREE.PlaneGeometry(1,1,1,104);
    const mesh=add(scene,geom,m); mesh.frustumCulled=false;
    strips.push({pos:geom.attributes.position,lo,hi,y});
  }
  strip(-6,6,basic('white',{ map:asphalt }));
  for (const side of [-1,1]) {
    strip(side<0?-7.3:6,side<0?-6:7.3,basic('#d79a68'));
    strip(side<0?-60:7.3,side<0?-7.3:60,basic(side<0?'#86ae55':'#b9bf5a'),-.03);
  }
  function road(d) {
    let slope=0;
    for(let i=1;i<path.length;i++) {
      slope+=R.bend(d+i-.5); path[i]=path[i-1]+slope;
    }
    for(const {pos,lo,hi,y} of strips) {
      for(let i=0;i<=104;i++) {
        const z=96-i, x=centre(z);
        pos.setXYZ(2*i,x+lo,y,-z); pos.setXYZ(2*i+1,x+hi,y,-z);
      }
      pos.needsUpdate=true;
    }
    asphalt.offset.y=d/8;
  }
  const foliage=[toon('#197565'),toon('#3e9857'),toon('#83bc51')];
  function pine() {
    const g=new THREE.Group();
    box(g,wood,0,1.35,0,.42,2.7,.42);
    for(let i=0;i<3;i++) add(g,cyl(.05,2.1-i*.44,3.65-i*.4,7),foliage[i],0,2.85+i*1.2,0);
    return g;
  }
  function stall(m) {
    const g=new THREE.Group();
    for(const x of [-1.7,1.7]) box(g,wood,x,1.65,0,.14,3.3,.14);
    box(g,wood,0,.55,0,3.7,1.1,1.1);
    for(let i=-4;i<=4;i++) {
      const color=i%2?white:m;
      box(g,color,i*.48,3.18,0,.48,.18,2.6).rotation.x=.18;
      box(g,color,i*.48,2.77,1.26,.48,.44,.1);
      oval(g,i%3?sun:red,i*.37,1.25,.09,.22,.24,.26);
    }
    return bake(g);
  }
  const booth=[stall(red),stall(green),stall(sun)], tree=pine();
  const markers=group();
  for(const side of [-1,1]) {
    box(markers,white,side*6.33,.43,0,.23,.86,.22);
    box(markers,red,side*6.33,.79,0,.25,.25,.24);
  }
  scene.remove(markers);
  const rows=Array.from({length:17},(_,i)=>{
    const g=group(), side=i%2?1:-1, p=tree.clone(), s=booth[i%3].clone();
    const rock=oval(g,foliage[i%3],side*15,1,-2,6,4+i%5,7);
    g.add(markers.clone(),p,s);
    p.scale.setScalar(.62+(i*7%6)*.18); p.position.x=side*(8.9+i%4);
    s.position.x=side*9.1; s.rotation.y=-side*1.05;
    const flag=group(g);
    box(flag,wood,0,1.65,0,.075,3.3,.075);
    box(flag,i%3?red:sun,.55,2.83,0,1.1,.72,.06);
    flag.position.x=-side*7.45;
    return {g,p,s,flag,rock};
  });
  function scenery(d) {
    for(let i=0;i<rows.length;i++) {
      const {g,p,s,rock,flag}=rows[i], z=((i*5.25-d+7)%(rows.length*5.25)+rows.length*5.25)%(rows.length*5.25)-7;
      const market=d+z>=745;
      g.position.set(centre(z),0,-z); g.rotation.y=-Math.atan(centre(z+.5)-centre(z-.5));
      p.visible=!market; s.visible=market; rock.visible=!market; flag.visible=market || i%4===0;
    }
  }
  const finish=group();
  const kiosk=stall(red); kiosk.scale.set(2.7,1.15,1); finish.add(kiosk);
  const sign=painted(768,132,(g,w,h)=>{
    g.fillStyle='#a8251d';g.fillRect(0,0,w,h);g.strokeStyle='#ffda65';g.lineWidth=9;g.strokeRect(6,6,w-12,h-12);
    g.fillStyle='#fff5cf';g.font='900 81px Segoe UI';g.textAlign='center';g.fillText('TRÀ ĐÁ CÔ BA',384,96);
  });
  panel(finish,sign,7.5,1.29,0,4.18,1.28);
  const owner=kit.person('/assets/tea/nuts/owner',['watch','out']);
  const aunt=panel(finish,null,2.1,2.1,-2.52,2.05,.4);
  const cups=Array.from({length:11},(_,i)=>add(finish,cyl(.13,.1,.36,10),i%2?white:sun,i-5,1.5,1.02));
  function finishLine(d,age) {
    const z=R.LENGTH-d;
    finish.visible=z<74;
    if(!finish.visible) return;
    finish.position.set(centre(z),0,-z-1.35);
    const face=owner.poses[age>0?'out':'watch'];
    aunt.visible=!!face;
    if(face && aunt.material.map!==face) { aunt.material.map=face; aunt.material.needsUpdate=true; }
    kiosk.rotation.z=-Math.min(age*.3,.14);
    cups.forEach((cup,i)=>{
      const a=Math.min(age,1.35);
      cup.position.set((i-5)*(1+a*.35),Math.max(.18,1.5+(4+i%4)*a-7*a*a),1.02+a*(1.2+i%3));
      cup.rotation.z=a*(i+2);
    });
  }

  // The five road hazards, seen from the same camera as the riders.
  function hazard(kind) {
    const g=new THREE.Group();
    if(kind==='post') {
      box(g,white,0,.61,0,.62,1.22,.57);box(g,red,0,1.14,0,.65,.41,.6);
      oval(g,red,0,1.33,0,.31,.14,.29);
      box(g,dark,0,.58,.3,.4,.095,.025);box(g,dark,0,.38,.3,.24,.088,.025);
    } else if(kind==='hole') {
      add(g,cyl(.76,.77,.05,9),sun,0,.03,0);
      add(g,cyl(.64,.64,.055,9),ink,0,.05,0);
    } else if(kind==='bike') {
      oval(g,dark,0,.42,0,.21,.44,.43);
      oval(g,red,0,.91,0,.46,.58,.4);
      box(g,dark,0,1.45,0,1.24,.12,.16);
      oval(g,milk,0,1.29,.32,.23,.23,.13);
      oval(g,green,0,1.71,-.26,.4,.57,.31);
      oval(g,toon('#fabd87'),0,2.22,-.22,.34,.37,.31);
      oval(g,sun,0,2.45,-.22,.4,.27,.4);
      for (const x of [-.12,.12]) oval(g,ink,x,2.21,.09,.038,.05,.026);
    } else if(kind==='flock') {
      for(let i=-1;i<=1;i++) {
        const bird=group(g);bird.position.set(i*.65,0,i===0?.27:0);
        oval(bird,white,0,.45,0,.32,.31,.4);oval(bird,white,0,.73,.19,.21,.25,.2);
        oval(bird,red,0,.97,.18,.07,.13,.14);oval(bird,sun,0,.71,.4,.09,.07,.12);
        for (const x of [-.11,.11]) {
          oval(bird,ink,x,.8,.35,.03,.04,.03); box(bird,sun,x,.15,0,.06,.27,.07);
        }
      }
    } else {
      oval(g,gray,0,.96,-.32,.94,.75,1.1);
      oval(g,dark,0,1.33,.47,.67,.59,.61);
      oval(g,toon('#ad7a6e'),0,1.05,1,.5,.31,.27);
      for(const side of [-1,1]) {
        add(g,cyl(.02,.19,.85,9),white,side*.71,1.84,.51).rotation.z=-side*.94;
        oval(g,milk,side*.29,1.47,1,.13,.12,.095);oval(g,ink,side*.28,1.47,1.09,.056,.083,.04);
        oval(g,ink,side*.19,1.06,1.24,.066,.075,.04);
        for(const z of [-.62,.28]) box(g,dark,side*.53,.44,z,.26,.86,.28);
      }
    }
    shade(g,0,0,R.radius[kind]+.14,.62);
    return bake(g);
  }
  const templates=Object.fromEntries(Object.keys(R.radius).map(k=>[k,hazard(k)]));
  const obstacles=Array.from({length:4},()=>{
    const g=group();
    const arrow=group(g);
    for (const side of [-1,1]) box(arrow,bright,side*.18,0,0,.52,.15,.11).rotation.z=side*.72;
    return {g,arrow,model:null};
  });
  function traffic(road,run,d,clock) {
    obstacles.forEach((entry,i)=>{
      const h=road[run.next+i], {g,arrow}=entry;
      g.visible=!!h && h.d-d<70;
      if (!g.visible) return;
      if (entry.kind!==h.kind) {
        if (entry.model) g.remove(entry.model);
        entry.kind=h.kind; entry.model=templates[h.kind].clone();g.add(entry.model);
      }
      const {x,z}=R.obstacle(h,d);
      g.position.set(centre(z)+x,0,-z);
      arrow.position.y=({hole:.75,post:2.04,bike:3.25,buffalo:2.75,flock:1.7})[h.kind]+.12*Math.sin(clock*6);
      arrow.visible=i===0;
      if (h.kind==='flock') entry.model.position.y=Math.abs(Math.sin(clock*12))*.16;
      if (h.kind==='bike') entry.model.rotation.z=.08*Math.sin(clock*3);
    });
  }

  const zz=painted(128,96,g=>{g.fillStyle='white';g.strokeStyle='#18364d';g.lineWidth=7;
    for(const [x,y,h] of [[6,89,44],[39,62,52],[82,45,59]]) {g.font='900 '+h+'px Segoe UI';g.strokeText('Z',x,y);g.fillText('Z',x,y);}
  });
  function chair(color) {
    const g=group(), seat=group(g);
    box(seat,color,0,.54,0,.89,.17,.87);
    for(const side of [-1,1]) {
      for(const z of [-.34,.34]) box(seat,color,side*.36,.26,z,.11,.54,.11).rotation.z=side*.12;
      box(seat,color,side*.39,.86,.38,.105,.68,.1);
    }
    for (let i=-2;i<=2;i++) box(seat,color,i*.13,.95,.39,.065,.54,.075);
    box(seat,color,0,1.23,.38,.88,.15,.13);
    bake(seat); return {g,seat};
  }
  const chairs=[chair(red),chair(blue)], snores=panel(scene,zz,.68,.51,0,0,0);
  const shadows=chairs.map(()=>oval(scene,shadow,0,.025,0,.61,.017,.53));
  const rope=Array.from({length:9},()=>add(scene,cyl(.048,.048,1,7),bright));
  const sparks=Array.from({length:10},()=>add(scene,ball(.072,5),bright));
  function passenger(slot,profile,sleep) {
    const code=[profile?.hair,profile?.clothes,profile?.shoes,sleep].join('/');
    if (slot.code===code) return;
    if (slot.body) slot.g.remove(slot.body.root);
    const a=makeAvatar(sleep?{hair:0,clothes:5,shirtColor:'#0eaa94'}:profile||{},false);
    slot.code=code; slot.body=a; a.blob.visible=false;
    a.root.scale.setScalar(1.42);a.root.position.y=.26; a.root.rotation.y=PI;
    for(const leg of a.legs) leg.rotation.x=-1.43;
    if(sleep) {
      oval(a.head,green,0,.14,-.03,.37,.27,.39);
      oval(a.head,white,0,.15,-.03,.064,.274,.398);
    }
    slot.g.add(a.root);
  }
  const opponents=Array.from({length:3},()=>[0,1].map(i=>{
    const g=group(), ghost=basic(i?'#77cfff':'#ff9589',{transparent:true,opacity:.48,depthWrite:false});
    box(g,ghost,0,.6,0,.82,1.16,.76);oval(g,ghost,0,1.69,0,.46,.46,.46);
    return g;
  }));
  function riders(run,profiles,clock,age,others) {
    const [a,b]=run.pair, gap=b.x-a.x;
    const falling=run.wake>run.now, since=(run.now-run.wake+R.DOWN)/1000+(run.out==='out'?age:0);
    const jump=falling ? Math.sin(Math.min(1,since/1.5)*PI) : 0;
    const fly=reduced.matches ? 0 : jump;
    if (run.out!=='home') age=0;
    chairs.forEach((slot,i)=>{
      const {g}=slot, c=run.pair[i], sleep=run.sleeping && i===1, side=i?1:-1;
      passenger(slot,profiles[i],sleep);
      g.position.set(c.x,.025+fly*.61,-Math.min(.72,age*2.6));
      g.rotation.z=side*jump*1.47-c.v*.035;
      g.rotation.y=-c.v*.048;
      slot.body.root.position.y=.26+fly*.64+Math.max(0,age*3-age*3.2*age);
      slot.body.head.rotation.x=sleep?.49+Math.sin(clock*3.5)*.18:-.1;
      slot.body.head.rotation.z=sleep?.29:0;
      slot.body.arms.forEach((arm,n)=>arm.rotation.z=(n?1:-1)*(.35+(sleep?.04:Math.abs(c.v)*.16)+jump*1.55));
      shadows[i].position.x=c.x;
    });
    snores.visible=run.sleeping && !falling;
    snores.position.set(b.x+.5,2.64+.09*Math.sin(clock*4),0);
    const sag=Math.max(0,2.05-gap)*.35;
    const y=u=>.65-4*u*(1-u)*sag;
    rope.forEach((m,i)=>{
      const u=i/rope.length,v=(i+1)/rope.length,dx=gap/rope.length,dy=y(v)-y(u);
      m.position.set(a.x+gap*(u+v)/2,(y(u)+y(v))/2+fly*.61,.41-Math.min(.72,age*2.6));
      m.rotation.z=Math.atan2(dy,dx)-PI/2; m.scale.y=Math.hypot(dx,dy)+.014;
      m.material=gap>2.25?red:bright;
    });
    sparks.forEach((s,i)=>{
      s.visible=falling;
      if(s.visible) s.position.set((a.x+b.x)/2+1.75*Math.cos(i*2.4+clock*3),1.3+jump*(i%3+.65),Math.sin(i*2.4));
    });
    opponents.forEach((team,n)=>team.forEach((o,i)=>{
      const other=others[n],z=other?.d-run.d;
      o.visible=!!other && !other.out && z>1.6 && z<60;
      if (o.visible) o.position.set(centre(z)+other.pair[i].x,0,-z);
    }));
  }
  let last=0;
  function frame({run,road:track,clock,profiles=[],others=[],age=0}) {
    kit.pace(clock-last);last=clock;
    kit.fit(aspect=>Math.max(52,2*Math.atan(1.03/aspect)*180/PI));
    const d=run.cameraD??run.d, mist=R.clamp(Math.min(d-475,745-d)/20,0,1);
    scene.fog.near=26-18*mist;scene.fog.far=76-42*mist;
    scene.fog.color.set(mist>.1?'#deedf0':'#ffeac8');
    road(d);scenery(d);traffic(track,run,d,clock);finishLine(d,run.out==='home'?age:0);
    riders(run,profiles,clock,age,others);
    const mid=(run.pair[0].x+run.pair[1].x)*.5;
    camera.position.set(mid*.56,3.65,5.65);
    camera.lookAt(mid*.41+centre(11)*.42,.54,-4.5);
    renderer.render(scene,camera);
  }
  return {frame,loaded:owner.loaded,clear(){},warm(){frame({run:R.start(),road:R.course(18),clock:0});}};
};
