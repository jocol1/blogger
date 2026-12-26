const {test}=require('node:test');
const assert=require('node:assert/strict');
const R=require('../public/tea/stones-rules').TeaStonesRules;
const rules=require('../features/tea/stones');
const teaTable=require('./helpers/tea-table');
function match(seed,character,version=1){
  const run=R.start(seed,[character,R.CAST[(R.CAST.indexOf(character)+1)%3]],version),shots=[];
  while(!run.out){if(run.side){assert.ok(R.auto(run));continue;}const shot=R.bot(run);shots.push(version===2?[...shot,0,false]:shot);assert.ok(R.shoot(run,...shot));}
  return {run,shots};
}
test('1,000 seeded trajectories: finite, bounded, repeatable and stones stop at the wall',()=>{
  for(let seed=0;seed<1000;seed++){
    const run=R.start(seed,[R.CAST[seed%3],'smash']);
    const args=[15+seed%66,10+seed%91,seed%2===0],p=R.path(run,...args);
    assert.deepEqual(R.path(run,...args),p);
    assert.ok(p.hit.t>0&&p.hit.t<=7000);
    assert.ok(p.trace.every(v=>v.every(Number.isFinite)));
    assert.ok(p.damage.every(n=>n>=0&&n<=32));
  }
  const shot=R.path(R.start(2),15,50,false);assert.equal(shot.hit.wall,true);
});
test('three distinct skills and three normal throws to recharge',()=>{
  for(const character of R.CAST){
    const run=R.start(3,[character,'smash']);
    const special=R.shoot(run,...R.bot(run));
    assert.equal(special.kind,character);assert.equal(run.cool[0],3);
    run.side=0;assert.equal(R.shoot(run,48,75,true),null);
    for(let i=0;i<3;i++){run.side=0;R.shoot(run,80,10,false);}
    assert.equal(run.cool[0],0);
  }
  const spin=R.start(1);spin.wind=-5;const a=R.path(spin,50,75,true);spin.wind=5;
  assert.deepEqual(R.path(spin,50,75,true).trace,a.trace);
  assert.notDeepEqual(R.path(spin,50,75,false).trace,a.trace);
});
test('mouse aiming mirrors for the right player, charging rises and caps at full power',()=>{
  assert.equal(R.aimAngle(0,400,74),45);
  assert.equal(R.aimAngle(1,560,74),45);
  assert.equal(R.aimAngle(0,400,500),15);
  assert.equal(R.aimAngle(1,800,-100),80);
  assert.deepEqual([0,400,800,1200,1800].map(R.chargePower),[10,40,70,100,100]);
});
test('three new skills have distinct trajectories, impact areas and independent four-throw cooldowns',()=>{
  for(const character of R.CAST){
    const run=R.start(1,[character,'spin']),shot=R.shoot(run,30,75,'ultimate');
    assert.equal(shot.kind,R.EXTRA[character]);assert.equal(run.ultCool[0],4);assert.equal(run.cool[0],0);
    run.side=0;assert.equal(R.shoot(run,30,75,'ultimate'),null);
    assert.ok(R.shoot(run,30,75,true));assert.equal(run.cool[0],3);assert.equal(run.ultCool[0],4);
    for(let i=0;i<4;i++){run.side=0;run.out=false;R.shoot(run,80,10,false);}
    assert.equal(run.cool[0],0);assert.equal(run.ultCool[0],0);
  }
  const run=R.start(0);assert.equal(R.path(run,15,50,false).hit.wall,true);
  assert.equal(R.path(run,15,50,'ultimate').hit.wall,false);
  for(const c of ['smash','mochi']){
    const state=R.start(2,[c,'spin']);const best=R.bot(state);
    const shot=R.path(state,best[0],best[1],'ultimate');
    assert.ok(shot.damage[1]>0);assert.ok(R.SKILLS[shot.kind].radius>=85);
  }
});
test('solo replay accepts new skills, rejects unavailable specials and preserves old boolean transcripts',()=>{
  for(const character of R.CAST){
    const run=R.start(4,[character,R.CAST[(R.CAST.indexOf(character)+1)%3]]),shots=[];
    while(!run.out){
      const input=R.bot(run);if(!run.side&&run.ultCool[0]===0)input[2]='ultimate';
      if(!run.side)shots.push(input);assert.ok(R.shoot(run,...input));
    }
    assert.deepEqual(R.replay(4,character,shots),run);
  }
  assert.equal(R.replay(2,'spin',[[30,70,'ultimate'],[30,70,'ultimate']]),null);
});
test('solo games end and replay exactly for all three characters',()=>{
  for(const character of R.CAST)for(let seed=0;seed<10;seed++){
    const {run,shots}=match(seed,character);
    assert.ok(run.out&&run.turn<=40);
    assert.deepEqual(R.replay(seed,character,shots),run);
    assert.equal(R.replay(seed,character,[...shots,[45,75,false]]),null);
  }
  for(const args of [[null,[]],['spin',null],['smash',[[0,10,false]]],['mochi',[[50,120,false]]],['spin',[[45,75,'yes']]]])assert.equal(R.replay(2,...args),null);
});
test('solo score is replayed, an early result is refused and retry never writes twice',async()=>{
  const f=await teaTable(1,'stones'),me=f.people[0],given=await f.tea.startPlay('stones',me.token);
  const {run,shots}=match(given.seed,'mochi',given.version),input={character:'mochi',shots,score:99999};
  await assert.rejects(f.tea.finishPlay('stones',me.token,given.id,input),{code:'bad_run'});
  f.tick(run.ms+3500);const result=await f.tea.finishPlay('stones',me.token,given.id,input);
  assert.deepEqual(result.hp,run.hp);assert.ok(result.score<99999);
  const version=f.db.version;await f.tea.finishPlay('stones',me.token,given.id,input);assert.equal(f.db.version,version);
});
test('two invited tablemates choose their characters and see the same server-judged shot',async()=>{
  const f=await teaTable(2,'stones'),[a,b]=f.people,game=await f.start();
  const send=(p,body)=>f.tea.playInput('stones',p.id,p.id,{game:game.id,...body});
  send(a,{type:'choose',character:'spin'});send(b,{type:'choose',character:'mochi'});
  let row=await f.view();assert.equal(row.phase,'aim');assert.deepEqual(row.run.characters,['spin','mochi']);
  assert.throws(()=>send(b,{type:'shot',turn:0,angle:48,power:75,skill:true}),{code:'stones_turn'});
  const best=R.bot(row.run);send(a,{type:'shot',turn:0,angle:best[0],power:best[1],skill:best[2]});
  row=await f.view();assert.equal(row.phase,'flight');assert.equal(row.run.v,2);assert.ok(row.run.energy[0]>=0&&row.run.energy[0]<=100);
  const same=await f.view(b);assert.deepEqual(same,row);
  assert.throws(()=>send(a,{type:'shot',turn:0,angle:48,power:75,skill:false}),{code:'stones_turn'});
  f.tick(row.run.last.hit.t+1100);assert.equal((await f.view()).phase,'aim');
  await f.tea.quitPlay('stones',b.token);assert.deepEqual((await f.view()).result.winners,[a.id]);
  assert.equal((await f.tea.playLeaderboard('stones',a.token)).me.wins,1);
});
test('selection deadline, absent player timeout, cancelled server and invalid player count',()=>{
  const row=rules.create({players:['a','b'],names:{},at:100});
  rules.step(row,row.until);assert.equal(row.phase,'aim');
  const side=row.run.side;rules.step(row,row.until);assert.equal(row.run.side,1-side);assert.equal(row.run.turn,1);
  assert.throws(()=>rules.create({players:['a','b','c'],names:{},at:0}),{code:'stones_two'});
  rules.finish(row,'server_restart',0);assert.deepEqual(row.result.winners,[]);
});
