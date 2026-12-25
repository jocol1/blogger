// A top-down bamboo flume. The same models are photographed once for the order tickets.
window.TeaChopsticksScene = function (canvas) {
  'use strict';
  const kit = window.TeaArcadeScene(canvas);
  if (!kit) return null;
  const { renderer, scene, add, ball, cyl, toon, painted } = kit, R = window.TeaChopsticksRules;
  const camera = new THREE.OrthographicCamera(0, 1000, 0, -500, 1, 650);
  camera.position.z = 300; scene.fog = null;
  kit.sun.position.set(-50, 70, 95); kit.sun.intensity = 1.7;
  const flat = (color, more) => new THREE.MeshBasicMaterial({ color, ...more });
  const ink = flat('#351f19'), cream = toon('#fff5c8'), white = flat('#fffced'), green = toon('#73ac34');
  const group = parent => { const g = new THREE.Group(); parent.add(g); return g; };
  const plane = (parent, w, h, material, x, y, z) => add(parent, new THREE.PlaneGeometry(w, h), material, x, y, z);
  const sphere = ball(1, 16);
  function oval(parent, m, x, y, z, a, b, c) {
    const mesh = add(parent, sphere, m, x, y, z); mesh.scale.set(a, b, c); return mesh;
  }
  function stroke(parent, m, r, points) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    return add(parent, new THREE.TubeGeometry(curve, 16, r, 7, false), m);
  }
  const tau = Math.PI * 2;
  const counter = painted(1600, 940, (g, w, h) => {
    for (let j = 0; j < 9; j++) {
      const y = j * 110;
      g.fillStyle = ['#62382a', '#754333', '#804735'][j % 3]; g.fillRect(0, y, w, 110);
      g.fillStyle = '#351e1c'; g.fillRect(0, y, w, 5);
      for (let k = 0; k < 100; k++) {
        const u = (k * 347 + j * 410) % w, v = y + (k * 17) % 106;
        g.strokeStyle = k % 3 ? '#3a160e36' : '#ffc17d20'; g.lineWidth = 1 + k % 3;
        g.beginPath(); g.moveTo(u, v); g.bezierCurveTo(u + 45, v - 7, u + 95, v + 5, u + 165, v); g.stroke();
      }
    }
    const disk = (x,y,r,c) => { g.fillStyle = c; g.beginPath(); g.arc(x,y,r,0,tau); g.fill(); };
    g.save(); g.translate(1300, 690); g.rotate(.28);
    for (let x = 0; x < 14; x++) for (let y = 0; y < 15; y++) {
      g.fillStyle = ['#edca98','#ce6452','#a12d2b'][x % 2 + y % 2]; g.fillRect(x * 36, y * 36, 37, 37);
    }
    g.restore();
    for (const [x,y] of [[1390,920],[120,-16]]) {
      for (const [r,c] of [[139,'#23141088'],[130,'#49251b'],[126,'#fff0c5'],[116,'#225876'],[109,'#fff3ca'],[95,'#bd9369'],[85,'#9a3c16'],[77,'#c34b13']]) disk(x,y,r,c);
      for (let n = 0; n < 19; n++) { const a = n * 2.4, r = 13 + n * 3; disk(x + Math.sin(a)*r, y + Math.cos(a)*r, n%4 ? 5 : 12, n%4 ? '#ffe9a1' : '#f72d19'); }
    }
    for (const [x,y,angle] of [[55,880,-.7],[1100,0,2.2],[1560,805,-2.2],[280,950,-1.5]]) {
      for (let n = -2; n <= 2; n++) {
        g.save(); g.translate(x, y); g.rotate(angle + n * .52); g.fillStyle = n%2 ? '#679239' : '#94b949'; g.strokeStyle = '#325132'; g.lineWidth = 4;
        g.beginPath(); g.moveTo(0,0); g.quadraticCurveTo(60,-64,148,0); g.quadraticCurveTo(70,58,0,0); g.fill(); g.stroke(); g.lineTo(115,0); g.stroke(); g.restore();
      }
    }
    const shade = g.createRadialGradient(800,470,240,800,470,890); shade.addColorStop(0,'#260e0000'); shade.addColorStop(1,'#150b1055');
    g.fillStyle = shade; g.fillRect(0,0,w,h);
  });
  const desk = plane(scene, 1000, 1, flat('white', { map: counter }), 500, 0, -58);
  const bamboo = painted(1600, 280, (g,w,h) => {
    const grad = g.createLinearGradient(0,0,0,h);
    ['#31190e','#e3a447','#fff0a0','#d18b34','#633b1b','#0c615e','#119090','#35bfb3','#39bbb4','#199e9c','#126b73','#a66924','#ffe893','#c17727','#382214'].forEach((c,n) => grad.addColorStop(n/14,c));
    g.fillStyle = grad; g.fillRect(0,0,w,h);
    for (let i=0; i<270; i++) {
      g.fillStyle = i%2 ? '#fff6b129' : '#53251030'; const y = i*17%54;
      g.fillRect(i*317%w,i%3 ? y : h-y,35+i%128,2);
    }
    for (let i=0; i<5; i++) for (const y of [0,220]) {
      const x = 122+i*340;
      for (const [off,c] of [[0,'#845327'],[5,'#ad792f'],[10,'#ffdd78'],[17,'#73411e']]) {
        g.fillStyle = c; g.fillRect(x+off,y,6,60);
      }
    }
    for (let i=0; i<2; i++) {
      g.strokeStyle = '#fff3aa'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(650+25*i,249); g.lineTo(661+25*i,256); g.lineTo(650+25*i,263); g.stroke();
    }
  });
  const channels = [0,1].map(lane => {
    const g = group(scene);
    const water = plane(g, 1000, 1, flat('white',{map:bamboo}),500,0,-35);
    water.rotation.z = lane * Math.PI;
    const lines = painted(1024,128, (ctx,w,h) => {
      for (let k=0; k<80; k++) {
        const x=k*359%w,y=k*53%h;
        ctx.lineWidth = 1 + k%3; ctx.strokeStyle = k%2 ? '#bbffeb80' : '#0e727953';
        ctx.beginPath();
        if (k%4) { ctx.moveTo(x,y); ctx.lineTo(x + 12 + k%60,y); } else ctx.arc(x,y,1+k%5,0,tau);
        ctx.stroke();
      }
    },[1,1]);
    plane(g,1000,.58,flat('white',{map:lines,transparent:true,depthWrite:false}),500,0,-32);
    return { g, lines };
  });

  function dish(k) {
    const g = new THREE.Group(), food = group(g);
    if (k === 'n') {
      const shell = toon('#ec8d24'), crisp = toon('#ffc755');
      const roll = add(food,cyl(22,22,61,16),shell); roll.rotation.z = Math.PI/2;
      for (const x of [-32,32]) oval(food,crisp,x,0,0,8,21,21);
      for (let i=0;i<17;i++) oval(food,i%3 ? crisp : toon('#b45a16'),(i*13%61)-30,i%2 ? 14 : -13,17,3,1.8,1.8);
      food.rotation.z = .31;
    } else if (k === 'c') {
      const cake = add(food,cyl(33,36,16,12),toon('#a05532')); cake.rotation.x = 1.2;
      const top = add(food,cyl(30,31,5,12),toon('#faaf85'),0,4,10); top.rotation.x = 1.2;
      for (let i=0;i<11;i++) oval(food,i%2 ? green : cream,Math.cos(i*2.4)*24,4+Math.sin(i*2.4)*22,22,3,2,2);
    } else if (k === 'e') {
      oval(food,cream,0,0,0,24,30,22);
      oval(food,toon('#ffb018'),0,-5,16,16,15,9);
      oval(food,white,-8,6,24,4,3,1);
    } else if (k === 'b') {
      oval(food,cream,0,0,0,33,24,14);
      const noodle = toon('#fffdf1');
      for (let n=-3;n<=3;n++) {
        const x=n*9;
        stroke(food,noodle,4.6,[[x+3,-20,2],[x-2,-13,11],[x+2,6,16],[x-2,20,6]]);
      }
      oval(food,green,-8,22,13,12,5,3).rotation.z = -.4;
      oval(food,green,8,24,13,12,5,3).rotation.z = .7;
    } else if (k === 'x') {
      const red = toon('#fa2615');
      for(let i=0;i<13;i++) {
        const u = i/12, r = 18-16*u;
        oval(food,red,14-55*u,11-33*Math.sin(u*2),0,r,r,r);
      }
      stroke(food,green,5,[[16,12,4],[23,23,6],[37,25,6]]);
      oval(food,white,6,17,16,6,2,2);
    } else {
      const rubber = toon('#224ba4'), strap = toon('#598eff');
      oval(food,rubber,0,0,0,22,41,6);
      oval(food,strap,0,10,5,24,22,9);
      for (const x of [-12,0,12]) for (const y of [5,15]) oval(food,ink,x,y,14,3,3,1);
      food.rotation.z = -.62;
    }
    if ('nceb'.includes(k)) {
      for (const x of [-10,10]) {
        oval(g,ink,x,2,26,2.8,4.5,2); oval(g,white,x-.7,3.6,28,1,1,1);
      }
      stroke(g,ink,1.3,[[-4,-3,27],[0,-6,27],[4,-3,27]]);
    }
    return g;
  }
  const models = {}, icons = {}, pool = {}, active = new Map();
  for (const k of 'ncebxs') { models[k]=dish(k); pool[k]=[]; }
  const shadow = flat('#064443',{transparent:true,opacity:.44,depthWrite:false});
  const ripple = flat('#d4fff4',{transparent:true,opacity:.77,depthWrite:false});
  function float(k) {
    const g = group(scene);
    oval(g,shadow,5,-8,-25,39,26,1);
    stroke(g,ripple,1.7,[[-43,-5,-24],[-32,-23,-24],[6,-29,-24],[39,-17,-24]]);
    const model = models[k].clone(); g.add(model);
    return { g, model, k };
  }
  function recycle(id, obj) { active.delete(id); obj.g.visible=false; pool[obj.k].push(obj); }
  const carried = Object.fromEntries(Object.entries(models).map(([k,model]) => {
    const clone = model.clone(); clone.visible=false; scene.add(clone); return [k,clone];
  }));
  const sticks = group(scene), wood = toon('#ffcc7c'), lacquer = toon('#c3241a');
  const pair = [-1,1].map(side => {
    const g=group(sticks);
    add(g,cyl(3,7,330),wood,0,-165,0);
    add(g,cyl(6,7.2,125),lacquer,0,-267,0);
    for (const y of [-198,-189]) add(g,cyl(6.4,6.4,4),wood,0,y,0);
    return { g,side };
  });
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let drop = null, last = 0, height = 500;
  function frame({ items, taken, time, clock, aim }) {
    kit.pace(clock-last); last=clock;
    if (kit.fit(() => 50)) {
      height = 1000 * canvas.clientHeight / canvas.clientWidth;
      camera.bottom = -height; camera.updateProjectionMatrix();
      desk.position.y = -height/2; desk.scale.y = height;
    }
    const split = Math.min(1,Math.max(0,(time-R.SECOND+1800)/1800));
    const size = Math.min(1.24, height/460);
    channels.forEach(({g,lines}, lane) => {
      g.visible = !lane || split>0;
      g.position.y = -height*(lane ? 1.25-.54*split : R.laneY(0,time));
      g.scale.y = height*(.38-.095*split);
      lines.offset.x = (lane ? 1 : -1)*time*.00024;
    });
    const age = drop ? (clock-drop.clock)*1000 : Infinity;
    const lifting = drop?.item && time >= drop.at+R.DROP && age < R.REST;
    const visible = R.visible(items,time,taken).filter(i => !lifting || (i!==drop.item && i!==drop.extra));
    for(const [id,obj] of active) if(!visible.some(i=>i.id===id)) recycle(id,obj);
    for(const item of visible) {
      let obj=active.get(item.id);
      if(!obj) { obj=pool[item.kind].pop() || float(item.kind); active.set(item.id,obj); obj.g.visible=true; }
      const bob = calm.matches ? 0 : Math.sin(clock*3+item.id);
      obj.g.position.set(R.xOf(item,time),-height*R.laneY(item.lane,time)+bob*3,0);
      obj.g.scale.setScalar(size); obj.model.rotation.z=bob*.09; obj.model.rotation.x=.18+bob*.06;
    }
    for (const model of Object.values(carried)) model.visible=false;
    const point = age < R.REST ? drop : aim;
    sticks.visible = Boolean(point);
    if (point) {
      const f = point === aim ? 0 : age < R.DROP ? age/R.DROP : 1-(age-R.DROP)/(R.REST-R.DROP);
      const lift = lifting ? 1-f : 0;
      const y = -height*R.laneY(point.lane,time);
      sticks.position.set(point.x,y+(lifting ? 88*lift : -60*(1-f)),72);
      if (lifting) {
        for (const item of [drop.item,drop.extra]) {
          if (!item) continue;
          const model = carried[item.kind], extra = item !== drop.item;
          const x = R.xOf(item,drop.at+R.DROP), pull = Math.min(1,lift*(extra?2:6));
          model.visible = true;
          model.position.set(x+(point.x-x)*pull,y+lift*88-(extra?48*pull:0),extra?35:52);
          model.scale.setScalar(size*(1+.18*Math.sin(lift*Math.PI))*Math.min(1,(1-lift)*3));
        }
      }
      sticks.rotation.z = point.x>760 ? -.48 : .48;
      for (const { g,side } of pair) { g.position.x = side*(lifting ? 23 : 42-f*19)*size; g.rotation.z=side*.07; }
    }
    renderer.render(scene,camera);
  }
  function warm() {
    const photo = new THREE.Scene(), lens = new THREE.OrthographicCamera(-52,52,52,-52,1,500);
    photo.background = new THREE.Color('#fff2cc'); lens.position.z=180; photo.add(kit.sun.clone(),kit.sky.clone());
    renderer.setSize(112,112,false);
    for (const k of 'nceb') {
      photo.add(models[k]); renderer.render(photo,lens);
      icons[k] = canvas.toDataURL(); photo.remove(models[k]);
    }
  }
  return { frame, warm, icons, loaded: Promise.resolve(), dip(x,lane,clock,at,items,taken) {
      const item = R.target(items,lane,x,at+R.DROP);
      drop = { x,lane,at,clock };
      if (item && !taken[item.id]) {
        drop.item = item; drop.extra = R.neighbour(items,item,at+R.DROP,taken);
      }
    },
    clear() { drop=null; for(const [id,obj] of active) recycle(id,obj); } };
};
