const {test}=require('node:test');
const assert=require('node:assert/strict');
const R=require('../public/tea/puff-rules').TeaPuffRules,table=require('./helpers/tea-table'),rules=require('../features/tea/puff');
const arena=(actors=['spin','smash'])=>{const r=R.start(4,actors);r.items=[];return r;};
const act=(r,type,angle=0,i=0)=>R.input(r,i,{seq:r.players[i].seq+1,type,angle});
test('a full charge launches the target, recoils, scores once and permits a respawn',()=>{
  const r=arena(),[p,b]=r.players;
  act(r,'hold');R.advance(r,R.FULL);act(r,'fire');
  assert.ok(p.vx<0&&b.vx>p.vx*-1);assert.ok(!act(r,'fire'));
  R.advance(r,2300);assert.ok(b.down);assert.equal(p.score,2);assert.equal(p.kills,1);
  const respawn=b.down;R.advance(r,respawn);assert.equal(b.down,0);assert.ok(b.guard>r.now);assert.equal(p.score,2);
});
test('taps have limited reach, overcharging explodes, cancelling does not',()=>{
  const r=arena();act(r,'hold');act(r,'fire');assert.equal(r.players[1].vx,0);
  R.advance(r,500);act(r,'hold');R.advance(r,500+R.LIMIT);
  assert.equal(r.players[0].over,1);assert.equal(r.players[0].charging,-1);
  const q=arena();act(q,'hold');act(q,'cancel');R.advance(q,2000);assert.equal(q.players[0].over,0);
});
test('Spin hits in all directions, Smash pierces a line, Mochi leaves a single-use trap',()=>{
  const spin=arena(R.CAST);act(spin,'skill');assert.ok(spin.players[1].vx>0&&spin.players[2].vy<0);
  assert.equal(act(spin,'skill'),false);assert.equal(spin.players[0].vx,0);
  const smash=arena(['smash','mochi','spin']);Object.assign(smash.players[2],{x:0,y:0});
  act(smash,'skill');assert.ok(smash.players[1].vx>0&&smash.players[2].vx>0&&smash.players[0].vx<0);
  const m=arena(['mochi','spin']);act(m,'skill');R.advance(m,100);assert.equal(m.mines.length,1);
  m.players[1].x=-82;R.advance(m,120);
  assert.equal(m.mines.length,0);assert.ok(m.players[1].stun>m.now);assert.equal(m.players[0].stun,0);
});
test('all five pickups act on impact or on the next blast',()=>{
  const sample=kind=>{
    const r=arena(),[p,b]=r.players;
    if(kind)r.items.push({x:p.x,y:p.y,kind,until:1000});
    R.advance(r,20);act(r,'hold');R.advance(r,800);act(r,'fire');
    assert.equal(p.item,'');return {r,p,b};
  };
  const base=sample('').b.vx;
  assert.equal(sample('yam').b.vx,base*2);assert.ok(sample('chili').b.vx>base);
  const {r,p}=sample('cola');R.advance(r,1180);
  assert.equal(r.events.filter(e=>e.type==='jet').length,3);assert.equal(p.burst,0);
  assert.ok(sample('garlic').b.stun>800);
  const q=arena(),hero=q.players[0];hero.seat=0;act(q,'hold');q.items.push({x:hero.x,y:hero.y,kind:'loo',until:900});
  R.advance(q,40);assert.equal(hero.seat,2);assert.equal(hero.charging,-1);assert.ok(hero.guard>q.now);
});
test('unassisted falls cost a point, collisions exchange momentum and the raft contracts late',()=>{
  const r=arena(),[p,b]=r.players;
  p.x=220;act(r,'hold',180);R.advance(r,1200);act(r,'fire',180);R.advance(r,2500);
  assert.equal(p.self,1);assert.equal(p.score,-1);assert.equal(b.score,0);
  const q=arena();q.players[0].x=81;q.players[0].vx=500;R.advance(q,20);
  assert.ok(q.players[1].vx>q.players[0].vx);
  assert.equal(R.radius(45000),320);assert.equal(R.radius(60000),220);
});
test('seeded bot matches replay exactly regardless of frame boundaries and reject malformed transcripts',()=>{
  const actions=[[0,'hold',0],[1200,'fire',0],[1700,'skill',0],[11000,'hold',88]];
  for(const hero of R.CAST){
    const r=R.practice(812,hero);
    for(const [at,type,a]of actions){R.advance(r,at);act(r,type,a);}
    for(let t=r.now;t<R.MOST;t+=173)R.advance(r,t);
    assert.deepEqual(R.advance(r,R.MOST),R.replay(812,hero,actions));assert.ok(r.out);
  }
  for(const bad of [[[20,'hold',0],[0,'fire',0]],[[17,'hold',0]],[[40,'skill',200]],[[20,'fake',0]],Array(601).fill(actions[0])])
    assert.equal(R.replay(812,'mochi',bad),null);
});
test('practice result rejects early saves, ignores client score and is idempotent',async()=>{
  const f=await table(1,'puff'),a=f.people[0],given=await f.tea.startPlay('puff',a.token);
  const finish=()=>f.tea.finishPlay('puff',a.token,given.id,{character:'spin',actions:[],score:100000});
  await assert.rejects(finish(),{code:'bad_run'});f.tick(R.MOST);
  const result=await finish();assert.notEqual(result.score,100000);assert.deepEqual(await finish(),result);
});
test('table actions enforce ownership, countdown, deduplication and reconnect without a stuck charge',async()=>{
  const f=await table(2,'puff'),[a,b]=f.people,g=await f.start();
  const send=(p,msg,socket=p.id)=>f.tea.playInput('puff',p.id,socket,{game:g.id,...msg});
  const hold={seq:1,type:'hold',angle:0};
  assert.throws(()=>send(f.outsider,hold),{code:'not_in_puff'});
  assert.throws(()=>send(a,hold,'other'),{code:'not_controller'});
  assert.throws(()=>send(a,hold),{code:'puff_input'});
  send(a,{type:'choose',character:'spin'});send(b,{type:'choose',character:'mochi'});
  f.tick(rules.READY);send(a,hold);f.tick(400);send(a,hold);
  assert.equal((await f.view()).run.players[0].charging,0);
  f.tea.disconnect(a.id,a.id);f.tick(500);
  const back=await f.tea.connect(a.token,f.socket(a.id));
  assert.equal(back.puff.run.players[0].charging,-1);
  send(b,{seq:1,type:'skill',angle:0});assert.equal((await f.view()).run.mines.length,1);
  f.tea.disconnect(b.id,b.id);f.tick(rules.AWAY);
  assert.deepEqual((await f.view()).result.winners,[a.id]);
});
test('a match can time out without a single controller sending packets',async()=>{
  const f=await table(4,'puff');await f.start();f.tick(rules.SELECT);f.tick(rules.READY+R.MOST);
  const state=await f.view();assert.equal(state.status,'finished');assert.deepEqual(state.result.winners,[]);
});
