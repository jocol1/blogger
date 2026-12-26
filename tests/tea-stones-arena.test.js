const {test}=require('node:test'),assert=require('node:assert/strict');
const R=require('../public/tea/stones-rules').TeaStonesRules;
const rules=require('../features/tea/stones'),teaTable=require('./helpers/tea-table');
const clone=v=>JSON.parse(JSON.stringify(v));
test('arena movement is bounded and limited to one step each own turn',()=>{
  const run=R.start(3,undefined,2);
  assert.equal(R.move(run,1,1),false);assert.equal(R.move(run,0,2),false);
  assert.ok(R.move(run,0,-1));assert.equal(run.x[0],92);assert.equal(R.move(run,0,1),false);
  R.shoot(run,80,10);R.shoot(run,80,10);assert.ok(R.move(run,0,1));assert.equal(run.x[0],162);
});
test('energy creates an offense/defense choice; shields halve just the next attack',()=>{
  const run=R.start(2,undefined,2);assert.equal(R.shoot(run,45,70,'ultimate'),null);
  assert.ok(R.guard(run,0));assert.equal(run.energy[0],25);assert.equal(R.guard(run,0),false);
  assert.equal(R.shoot(run,45,70,true),null);
  assert.ok(R.shoot(run,80,10));assert.equal(run.energy[0],43);
  const shot=R.shoot(run,...R.bot(run));assert.ok(shot.damage[0]>0);assert.ok(shot.blocked[0]>0);
  assert.equal(run.guard[0],false);assert.ok(run.energy.every(n=>n>=0&&n<=100));
});
test('three normal hits break cover, impacts preserve their original physics context',()=>{
  const run=R.start(2,undefined,2);
  for(let i=0;i<3;i++){
    run.side=0;const before=run.wall.hp,shot=R.shoot(run,15,50);
    assert.ok(shot.hit.wall);assert.equal(run.wall.hp,before-25);
    assert.deepEqual(R.retrace(run,shot),shot.trace);
  }
  run.side=0;assert.equal(R.path(run,15,50,false).hit.wall,false);
});
test('all supply types can be collected and their rewards are authoritative',()=>{
  for(const kind of ['tea','charge','pepper']){
    const run=R.start(0,undefined,2);run.hp[0]=60;run.pickup={id:1,x:250,y:250,kind};
    let found;
    for(let a=15;a<=80&&!found;a++)for(let p=10;p<=100;p++)if(R.path(run,a,p,false).pickup){found=[a,p];break;}
    assert.ok(found);const shot=R.shoot(run,...found);assert.equal(shot.pickup.kind,kind);assert.equal(run.pickup,null);
    if(kind==='tea')assert.equal(run.hp[0],76);
    if(kind==='charge')assert.ok(run.energy[0]>=88);
    if(kind==='pepper')assert.equal(run.boost[0],10);
  }
});
test('hit streaks and sudden death increase damage without requiring more aiming controls',()=>{
  const run=R.start(3,undefined,2),args=R.bot(run),base=R.path(run,...args);
  assert.ok(base.damage[1]);run.streak[0]=2;run.turn=14;
  const strong=R.path(run,...args),factor=R.PARTS[base.parts[1]]||1;
  assert.equal(strong.damage[1],Math.round((R.SKILLS[base.kind].damage+12)*factor));
});
test('arena transcripts replay steps, shields, loot, energy and deterministic opponents exactly',()=>{
  for(let seed=0;seed<18;seed++){
    const character=R.CAST[seed%3],run=R.start(seed,[character,R.CAST[(seed%3+1)%3]],2),shots=[];
    while(!run.out){
      let dir=seed%2?1:-1;if(!R.move(run,0,dir))dir=0;
      const shield=run.hp[0]<60&&R.guard(run,0),args=R.bot(run);
      shots.push([...args,dir,!!shield]);assert.ok(R.shoot(run,...args));if(!run.out)R.auto(run);
    }
    assert.ok(run.turn<=24);assert.deepEqual(R.replay(seed,character,shots,2),run);
    const broken=clone(shots);broken[0][3]=9;assert.equal(R.replay(seed,character,broken,2),null);
  }
});
test('table actions require the current player, turn and aim phase; shared position survives reconnect',async()=>{
  const f=await teaTable(2,'stones'),[a,b]=f.people,game=await f.start();
  const send=(who,input)=>f.tea.playInput('stones',who.id,who.id,{game:game.id,turn:0,...input});
  send(a,{type:'choose',character:'spin'});send(b,{type:'choose',character:'smash'});
  assert.throws(()=>send(b,{type:'move',dir:-1}),{code:'stones_turn'});
  send(a,{type:'move',dir:1});send(a,{type:'guard'});
  assert.throws(()=>send(a,{type:'move',dir:-1}),{code:'stones_action'});
  const row=await f.view();assert.equal(row.run.x[0],222);assert.equal(row.run.guard[0],true);
  const back=await f.tea.connect(a.token,f.socket(a.id));assert.deepEqual(back.stones.run,row.run);
  send(a,{type:'shot',angle:45,power:70,skill:false});
  assert.throws(()=>send(a,{type:'guard'}),{code:'stones_turn'});
  assert.deepEqual((await f.view(a)).run,(await f.view(b)).run);
});
test('cached clients retain legacy games; new solo runs request and replay arena rules',async()=>{
  const old=await teaTable(2,'stones');
  const socket=old.socket(old.people[0].id);socket.handshake={auth:{}};
  await old.tea.connect(old.people[0].token,socket);
  assert.equal((await old.start()).run.v,undefined,'mixed table keeps compatible rules');
  const f=await teaTable(1,'stones'),who=f.people[0];
  const legacy=await f.tea.startPlay('stones',who.token);assert.equal(legacy.version,1);
  const given=await f.tea.startPlay('stones',who.token,{version:2});assert.equal(given.version,2);
  const run=R.start(given.seed,['spin','smash'],2),shots=[];
  while(!run.out){const args=R.bot(run);shots.push([...args,0,false]);R.shoot(run,...args);if(!run.out)R.auto(run);}
  f.tick(run.ms+3500);
  const input={character:'spin',shots};
  await assert.rejects(f.tea.finishPlay('stones',who.token,given.id,{...input,version:1,shots:shots.map(s=>s.slice(0,3))}),{code:'bad_run'});
  const result=await f.tea.finishPlay('stones',who.token,given.id,input);assert.deepEqual(result.hp,run.hp);
});
