// Metres, seconds and fixed 20 ms steps. A chair can pull the other along but never pass through it.
(function (root) {
  'use strict';
  const STEP = 20, DT = STEP / 1000, ROPE = 2, EDGE = 5.55;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  function chairs() {
    return [-.82, .82].map(x => ({ x, v: 0, steer: 0 }));
  }
  function slide(pair, sleeping, drift) {
    const [a, b] = pair, gap = b.x - a.x;
    const spring = gap > ROPE ? Math.max(0, (gap - ROPE)*54 + (b.v-a.v)*3) : 0;
    // A light, unsteered chair coasts until the cord catches it or the chairs bump.
    a.v += (a.steer*25 - a.v*4.6 + spring*(sleeping ? .48 : 1) + drift) * DT;
    b.v += ((sleeping ? -b.v*2.7 : b.steer*25 - b.v*4.6) - spring*(sleeping ? 1.65 : 1) + drift) * DT;
    a.x += a.v * DT; b.x += b.v * DT;
    if (b.x-a.x < 1.05) {
      const fix = 1.05-(b.x-a.x), share = sleeping ? .28 : .5;
      a.x -= fix*share; b.x += fix*(1-share);
      const impact = Math.max(0,a.v-b.v)*1.16;
      a.v -= impact*share; b.v += impact*(1-share);
    }
  }
  // Beyond one missed update, release the unknown steering gradually. Continuing
  // to accelerate at full lock would throw the other chair across the lane.
  function coast(chair, age) {
    if (age > 100) chair.steer *= .72;
  }
  // Reconcile pictures, never physics. Both tips track the predicted chairs with a
  // damped correction, even when a packet reports that the partner reversed.
  function follow(shown, target, dt) {
    const previous = shown[1].x-shown[0].x;
    const blend = 1-Math.exp(-dt*16);
    shown.forEach((p,i) => {
      const q = target[i];
      const speed = clamp(q.v+(q.x-p.x)*11, -7.5, 7.5);
      p.v += (speed-p.v)*blend;
      p.x += p.v*dt;
    });
    const gap = shown[1].x-shown[0].x;
    const limit = 1-Math.exp(-dt*22);
    const correction = (gap-clamp(gap,previous+(1.05-previous)*limit,previous+(3.12-previous)*limit))*.5;
    shown[0].x += correction; shown[1].x -= correction;
    return shown;
  }
  const LENGTH = 1040, MOST = 110000, DOWN = 1500, FALLS = 3;
  const section = d => d<190 ? 0 : d<475 ? 1 : d<745 ? 2 : 3;
  const radius = { hole:.65, post:.32, bike:.55, buffalo:1.08, flock:.9 };
  function course(seed) {
    let value=seed, d=35;
    const rand = n => { value=(Math.imul(value,1664525)+1013904223)>>>0; return Math.floor(value*n/4294967296); };
    const hazards=[], types=Object.keys(radius);
    while (d<LENGTH-23) {
      const n=hazards.length, kind=n===0?'post':n<6?types[n-1]:types[rand(5)];
      const x = !n ? 0 : (rand(9)-4)*.6;
      hazards.push({ d, x, kind, side:rand(2)?1:-1 });
      d+= [34,31,29,28][section(d)]+rand(7);
    }
    return hazards;
  }
  // Lateral position is relative to the centre line. Only changes in heading
  // matter locally, so distant road vertices can be generated as needed.
  function bend(d) {
    const u=clamp(d-190,0,285);
    if (u>0 && u<285) return .026*Math.sin(u*Math.PI*6/285);
    return d>=475 && d<745 ? .009*Math.sin((d-475)*Math.PI*4/270) : 0;
  }
  // Evaluate moving hazards at the same distance for rendering and collisions.
  function obstacle(h,d) {
    const ahead=h.d-d;
    const offset=h.kind==='flock' ? Math.sin(ahead*.16)*1.3 : h.kind==='buffalo' ? Math.sin(ahead*.08)*.62 : 0;
    return { x:h.x+offset*h.side, z:ahead*(h.kind==='bike'?1.45:1) };
  }
  function collision(pair,h) {
    const [a,b]=pair, r=radius[h.kind]+.42;
    if (Math.abs(a.x-h.x)<=r || Math.abs(b.x-h.x)<=r) return h.kind;
    if (h.x>a.x && h.x<b.x && h.kind!=='hole') return 'snag';
    return '';
  }
  function start(sleeping=true) {
    return { pair:chairs(), sleeping, now:0, d:0, speed:9, strain:0, next:0, falls:[], wake:0, out:'' };
  }
  function fall(run, why, object) {
    run.falls.push({ why, object, d:Math.round(run.d), at:run.now });
    run.wake=run.now+DOWN; run.speed=0; run.strain=0;
    if (run.falls.length===FALLS) run.out='out';
  }
  function step(run, road, predict=false) {
    if (run.out) return;
    run.now+=STEP;
    if (run.now<run.wake) return;
    if (run.now===run.wake) {
      run.pair=chairs().map((p,i)=>({...p,steer:run.pair[i].steer}));
      run.speed=5;
    }
    run.speed=Math.min(17,run.speed+.1*DT+(run.speed<9 ? 2*DT : 0));
    // Steering spends a little forward speed. A smooth line beats weaving even
    // when neither pair crashes, and an idle passenger never provides a boost.
    const sideways=run.pair[0].v**2+run.pair[1].v**2;
    run.d=Math.min(LENGTH,run.d+run.speed*DT*(1-Math.min(.08,.00055*sideways)));
    slide(run.pair,run.sleeping,-bend(run.d)*run.speed*run.speed*.56);
    const [a,b]=run.pair;
    if (!predict) {
      if (a.x < -EDGE || b.x > EDGE) return fall(run,'edge');
      run.strain = !run.sleeping && a.steer<0 && b.steer>0 && b.x-a.x>ROPE ? run.strain+STEP : 0;
      if (run.strain>=720) return fall(run,'pull');
    }
    const h=road[run.next];
    if (h && h.d<=run.d) {
      run.next++;
      const why=collision(run.pair,h);
      if (!predict && why && (!run.wake || run.now-run.wake>1000)) return fall(run,why,h.kind);
    }
    if (run.d>=LENGTH) run.out='home';
  }
  // Changes at t apply to the interval starting at t, including releases.
  function advance(run,road,to,changes=[],predict=false,local=-1,knownUntil=run.now) {
    let index=0;
    while (!run.out && run.now+STEP<=to) {
      while (index<changes.length && changes[index][0]<=run.now) {
        const [,side,dir]=changes[index++]; run.pair[side].steer=dir;
      }
      if (predict && local>=0 && !run.sleeping) coast(run.pair[1-local],run.now-knownUntil);
      step(run,road,predict);
    }
    return index;
  }
  const valid = (t,dir) => Number.isInteger(t) && t>=0 && t<MOST && t%STEP===0 && [-1,0,1].includes(dir);
  function replay(seed,turns) {
    if (!Array.isArray(turns) || turns.length>1600) return null;
    const run=start(), road=course(seed);
    let last=-1;
    for (const change of turns) {
      if (!Array.isArray(change) || change.length!==2 || !valid(...change) || change[0]<=last) return null;
      const [t,dir]=change;
      advance(run,road,t); if (run.out) return null;
      run.pair[0].steer=dir; last=t;
    }
    advance(run,road,MOST);
    return run.out ? run : null;
  }
  root.TeaDownhillRules = { STEP, DT, ROPE, EDGE, clamp, chairs, slide, coast, follow,
    LENGTH, MOST, DOWN, FALLS, section, radius, course, bend, obstacle, collision, start, step, advance, valid, replay };
})(typeof window === 'undefined' ? module.exports : window);
