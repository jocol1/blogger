const {test}=require('node:test'),assert=require('node:assert/strict');
const R=require('../public/tea/pearls-rules').TeaPearlsRules;
const rules=require('../features/tea/pearls');
const teaTable=require('./helpers/tea-table');
const shots=['spin','smash','mochi','smash','mochi'].map((hero,i)=>({hero,angle:i*170-340}));
const pearl=(x,y,kind='plain')=>({x,y,kind,color:0});
function trial(hero,nodes){
  const run=R.launch(4,1,[{hero,angle:0}]);run.nodes=nodes;return run;
}
test('five seeded racks vary and fixed steps replay identically through frame drops',()=>{
  const racks=new Set();
  for(let i=1;i<=5;i++){
    const a=R.launch(22,i,shots.slice(0,4)),b=R.launch(22,i,shots.slice(0,4));
    racks.add(JSON.stringify(a.nodes));
    assert.deepEqual(a,b);assert.notDeepEqual(a.nodes,R.launch(23,i,[]).nodes);
    for(let t=0;t<R.DURATION;t+=73)R.advance(a,t);
    assert.deepEqual(R.advance(a,R.DURATION),R.advance(b,R.DURATION));
    assert.equal(new Set(a.events.map(e=>[e.x,e.y].join())).size,a.events.length);
    assert.ok(a.balls.length<=30);
  }
  assert.equal(racks.size,5);
});
test('Spin spreads three ways, Smash pierces two and rebounds, Mochi pulls only three neighbours',()=>{
  const spin=trial('spin',[]);
  assert.deepEqual(spin.balls.map(b=>Math.sign(b.vy)),[-1,0,1]);
  const smash=trial('smash',[160,202,244,286].map(x=>pearl(x,200)));
  R.advance(smash,200);
  assert.equal(smash.players[0].hits,3);assert.ok(smash.balls[0].vx<0);
  const mochi=trial('mochi',[pearl(165,200),pearl(210,200),pearl(165,155),pearl(165,245),pearl(240,200)]);
  R.advance(mochi,160);
  assert.equal(mochi.players[0].hits,4);assert.ok(!mochi.nodes.at(-1).gone);
});
test('blast waves propagate, split makes two new balls and gold is worth ten ordinary pearls',()=>{
  const run=trial('spin',[pearl(165,200,'blast'),pearl(255,200,'blast'),pearl(345,200,'split')]);
  run.balls=[run.balls[1]];
  R.advance(run,100);assert.equal(run.events.length,1);
  R.advance(run,250);assert.equal(run.events.length,3);assert.equal(run.balls.length,3);
  assert.equal(run.events[2].t-run.events[0].t,160);
  const gold=trial('smash',[pearl(165,200,'star')]);R.advance(gold,120);
  assert.equal(gold.players[0].score,100);
});
test('dotted guide identifies the actual first contact including rail shots',()=>{
  for(const angle of [-640,0,360,570]){
    const run=R.launch(72,2,[{hero:'smash',angle}]);
    const target=R.guide(run,'smash',angle,R.origin(0,1,2)).at(-1);
    R.advance(run,1250);assert.ok(target.hit);
    assert.equal(run.events[0].x,target.x);assert.equal(run.events[0].y,target.y);
  }
});
test('server replays the seed and five valid shots, rejects forged, early and reused skill results',async()=>{
  for(const bad of [[],shots.slice(1),[...shots,shots[0]],Array(5).fill(shots[0]),
    ...[null,{hero:'spin',angle:0.5},{hero:'spin',angle:651},{hero:'cheat',angle:1}].map(s=>[s,...shots.slice(1)])])
    assert.equal(R.replay(4,bad),null);
  const f=await teaTable(1,'pearls'),p=f.people[0],given=await f.tea.startPlay('pearls',p.token);
  const finish=()=>f.tea.finishPlay('pearls',p.token,given.id,{score:999999,shots});
  await assert.rejects(finish(),{code:'bad_run'});f.tick(R.DURATION*5);
  const result=await finish();assert.equal(result.score,R.replay(given.seed,shots).score);
  assert.equal(result.record,true);assert.deepEqual(await finish(),result);
});
test('a table locks once per seat, hides angles, publishes no flight stream and scores the same replay',async()=>{
  const f=await teaTable(4,'pearls'),row=await f.start();
  const send=(p,s,round=1,socket=p.id)=>f.tea.playInput('pearls',p.id,socket,{game:row.id,round,...s});
  assert.throws(()=>send(f.outsider,shots[0]),{code:'not_in_pearls'});
  assert.throws(()=>send(f.people[0],shots[0],1,'other'),{code:'not_controller'});
  assert.throws(()=>send(f.people[0],{hero:'mochi',angle:999}),{code:'pearls_input'});
  const scores=[0,0,0,0];
  for(let round=1;round<=5;round++){
    if(round===5)assert.throws(()=>send(f.people[0],shots[1],round),{code:'pearls_input'});
    const choice=shots[round-1];
    send(f.people[0],choice,round);send(f.people[0],shots[3],round);
    const first=(await f.view(f.people[1])).players[0];assert.ok(first.ready);assert.equal(first.shot,null);
    for(const p of f.people.slice(1))send(p,choice,round);
    const fly=await f.view();assert.equal(fly.phase,'fly');assert.deepEqual(fly.players[0].shot,choice);
    const count=f.sent.length;for(let i=0;i<42;i++)f.tick(100);
    assert.equal(f.sent.length,count);
    const run=R.advance(R.launch(row.seed,round,fly.players.map(p=>p.shot)),R.DURATION);
    run.players.forEach((p,i)=>scores[i]+=p.score);
    f.tick(50);
    if(round<5)send(f.people[0],choice,round);
    else assert.throws(()=>send(f.people[0],choice,round),{code:'not_in_pearls'});
    const after=await f.view();assert.deepEqual(after.players.map(p=>p.score),scores);
    assert.ok(after.players.every(p=>!p.ready));
  }
  const end=await f.view();assert.equal(end.status,'finished');
  assert.deepEqual(end.result.winners,f.people.filter((_,i)=>scores[i]===Math.max(...scores)).map(p=>p.id));
});
test('table timer skips missing shots, reconnect recovers flight, departure awards a single win',async()=>{
  const f=await teaTable(2,'pearls'),[a,b]=f.people,game=await f.start();
  f.tea.playInput('pearls',a.id,a.id,{game:game.id,round:1,...shots[0]});
  f.tick(rules.AIM);f.tea.disconnect(b.id,b.id);f.tick(400);
  const back=await f.tea.connect(b.token,f.socket(b.id));
  assert.equal(back.pearls.phase,'fly');assert.equal(back.pearls.players[1].shot,null);
  f.tick(R.DURATION);assert.equal((await f.view()).players[1].score,0);
  f.tea.disconnect(b.id,b.id);f.tick(rules.AWAY);
  assert.deepEqual((await f.view()).result.winners,[a.id]);
  f.tick(1000);assert.equal((await f.tea.playLeaderboard('pearls',a.token)).me.wins,1);
});
