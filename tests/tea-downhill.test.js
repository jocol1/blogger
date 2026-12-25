const { test } = require('node:test');
const assert = require('node:assert/strict');
const R = require('../public/tea/downhill-rules').TeaDownhillRules;

test('two screens: stretch, reverse, late partner snapshots and a dropped packet', t => {
  const copy = pair => pair.map(c => ({...c}));
  const history = [R.chairs()];
  for (let step=0; step<1200; step++) {
    const pair = copy(history.at(-1));
    pair[0].steer = Math.sign(Math.sin(step*.079));
    pair[1].steer = Math.sign(Math.sin(step*.079-.94));
    R.slide(pair,false,0); history.push(pair);
  }
  assert.ok(history.some(([a,b])=>b.x-a.x>2.15));
  for (const delay of [150,300]) for (const side of [0,1]) {
    const shown = R.chairs();
    let peak=0, jerk=0, last=0, error=0, packet=0;
    for (let step=1; step<history.length; step++) {
      // 10 Hz state, one way delay, 0–40 ms jitter, omit every 11th packet
      const arrival = Math.floor((step-Math.ceil(delay/20)-step%3)/5)*5;
      if (arrival>packet && arrival%55) packet=arrival;
      const target = copy(history[packet]);
      for (let j=packet+1; j<=step; j++) {
        target[side].steer=history[j][side].steer;
        R.coast(target[1-side],(j-packet)*20);
        R.slide(target,false,0);
      }
      const before = shown[1].x-shown[0].x;
      R.follow(shown,target,.02);
      const change = shown[1].x-shown[0].x-before;
      peak=Math.max(peak,Math.abs(change)); jerk=Math.max(jerk,Math.abs(change-last)); last=change;
      error+=Math.abs(shown[side].x-history[step][side].x);
      assert.ok(shown[0].x < shown[1].x);
    }
    t.diagnostic([side,delay,peak,jerk,error/1200].join(' '));
    assert.ok(peak<.20 && jerk<.10 && error/1200<.40);
  }
});

const table=require('../features/tea/downhill');
const teaTable=require('./helpers/tea-table');
const key='downhill';

// A player with a fixed reaction interval, steering only the left chair.
function pilot(seed,interval=100) {
  const run=R.start(), road=R.course(seed), turns=[];
  let last=0, goal=-1;
  while(!run.out && run.now<R.MOST){
    const [a]=run.pair, h=road[run.next];
    if (run.now%interval===0) {
      if (h) {
        const r=R.radius[h.kind]+.42;
        const right=h.x+r+.46, left=h.x-r-2.7;
        goal= h.x<=-.2 ? right : left;
      } else goal=-.8;
      const e=goal-a.x-a.v*.18;
      const dir=Math.abs(e)<.18 ? 0 : Math.sign(e);
      if (last!==dir) turns.push([run.now,dir]); last=dir;a.steer=dir;
    }

    R.step(run,road);
  }
  return {run,turns};
}

test('1,000 courses have a clean path, including the unsteered passenger, identical on replay',t=>{
  for (const interval of [100,300,500]) {
    let finished=0;
    for (let seed=0; seed<1000; seed++) {
      const {run,turns}=pilot(seed,interval);
      if (run.out==='home') finished++;
      if (interval===100) {
        assert.equal(run.falls.length,0,'seed '+seed);
        assert.equal(run.out,'home');
        assert.ok(run.now>79000 && run.now<81000);
        assert.deepEqual(R.replay(seed,turns),run);
      }
    }
    t.diagnostic(interval+' ms: '+finished+' finished out of 1000');
  }
});

test('a post catches the cord, a hole can pass under it, and opposing steering pulls riders off',()=>{
  const pair=R.chairs(); pair[0].x=-1.2; pair[1].x=1.2;
  assert.equal(R.collision(pair,{kind:'post',x:0}),'snag');
  assert.equal(R.collision(pair,{kind:'hole',x:0}),'');
  for (const kind of Object.keys(R.radius)) assert.equal(R.collision(pair,{kind,x:1.3}),kind);
  const run=R.start(false);
  run.pair[0].steer=-1; run.pair[1].steer=1;
  R.advance(run,[],1100);
  assert.equal(run.falls[0].why,'pull');
  const at=run.d;
  R.advance(run,[],run.wake-1); assert.equal(run.d,at);
  R.advance(run,[],run.wake); assert.ok(run.d>at && run.speed<9);
  R.advance(run,[],12000); assert.equal(run.out,'out'); assert.equal(run.falls.length,3);
  const idle=R.replay(5,[]);
  assert.equal(idle.out,'out'); assert.equal(idle.falls[0].why,'snag');
});

test('solo: early finishes and fabricated steering rejected, best time kept just once',async()=>{
  const f=await teaTable(1,key), [me]=f.people, {id,seed}=await f.tea.startPlay(key,me.token);
  const {turns,run}=pilot(seed);
  const finish=turns=>f.tea.finishPlay(key,me.token,id,{turns,distance:99999});
  await assert.rejects(finish(turns),{code:'bad_run'});
  f.tick(84000);
  for (const invalid of [null, [[11,0]], [[0,2]], [[0,1],[0,0]], [[90000,0]], [[20,'1']]])
    await assert.rejects(finish(invalid),{code:'bad_run'});
  const won=await finish(turns);
  assert.equal(won.ms,run.now); assert.equal(won.distance,R.LENGTH); assert.ok(won.record);
  const saved=f.db.version; await finish([]); assert.equal(f.db.version,saved);
  assert.equal((await f.tea.playLeaderboard(key,me.token)).me.best,(R.MOST-run.now)/100);
});
test('table: odd rider, clock compensation, the fastest pair, ties and end-of-game persistence',async()=>{
  const f=await teaTable(5,key), game=await f.start(), [a,b,c,d,e]=f.people;
  assert.deepEqual(game.teams.map(team=>team.ids),[[a.id,b.id],[c.id,d.id],[e.id]]);
  assert.ok(game.teams[2].run.sleeping);
  f.tick(table.READY_MS);
  const {turns}=pilot(game.seed);
  let elapsed=0;
  for (const [t,dir] of turns) {
    f.tick(t+300-elapsed); elapsed=t+300;
    f.tea.playInput(key,e.id,e.id,{game:game.id,t,dir});
  }
  f.tick(86000-elapsed);
  const end=await f.view();
  assert.deepEqual(end.result,{reason:'home',winners:[e.id]}); assert.equal(end.players[4].late,0);
  assert.equal((await f.tea.playLeaderboard(key,e.token)).me.wins,1);
  const row=table.create({players:['a','b','c','d'],names:{},at:0});
  for(const {run} of row.teams) {run.next=row.road.length; run.d=R.LENGTH-.1;}
  table.step(row,row.startAt+500);
  assert.deepEqual(row.result.winners,['a','b','c','d']);
});

test('late releases, disconnect, returning, leaving and restart',async()=>{
  const f=await teaTable(3,key), row=await f.start(), [a,b]=f.people;
  f.tick(table.READY_MS+450);
  const send=(t,dir)=>f.tea.playInput(key,a.id,a.id,{game:row.id,t,dir});
  assert.throws(()=>send(1800,1),{code:'bad_steer'});
  send(0,-1); f.tick(200);
  assert.equal((await f.view()).players[0].late,1);
  f.tea.disconnect(a.id,a.id); f.tick(700);
  const back=await f.tea.connect(a.token,f.socket(a.id));
  assert.equal(back.downhill.teams[0].run.pair[0].steer,0);
  await f.tea.quitPlay(key,a.token);
  const after=(await f.view(b)).teams[0]; assert.deepEqual(after.ids,[b.id]); assert.ok(after.run.sleeping);
  await f.tea.recoverAfterRestart();
  assert.deepEqual((await f.view(b)).result,{reason:'server_restart',winners:[]});
});


test('eight riders, four independent teams, identical lanes and only one winning pair',async()=>{
  const f=await teaTable(8,key), game=await f.start();
  assert.equal(game.teams.length,4);
  for(let i=0;i<4;i++) assert.deepEqual(game.teams[i].ids,f.people.slice(2*i,2*i+2).map(p=>p.id));
  const road=R.course(game.seed), run=R.start(false);
  f.tick(table.READY_MS);
  let dir=0, elapsed=0;
  while (!run.out) {
    const h=road[run.next], target=h?(h.x<0?2.85:-2.85):0;
    const a=run.pair[0], diff=target-.82-a.x-a.v*.19;
    const want=Math.abs(diff)<.14?0:Math.sign(diff);
    if (want!==dir) {
      dir=want;
      for (let n=0;n<2;n++) {
        run.pair[n].steer=dir;
        const p=f.people[n];
        f.tea.playInput(key,p.id,p.id,{game:game.id,t:run.now,dir});
      }
    }
    R.advance(run,road,run.now+100);
    f.tick(100); elapsed+=100;
    assert.ok(elapsed<R.MOST);
  }
  f.tick(600);
  const end=await f.view();
  assert.equal(end.teams[0].run.out,'home');
  assert.equal(end.teams[0].run.now,run.now);
  assert.deepEqual(end.result.winners,game.teams[0].ids);
  const wins=await Promise.all(f.people.map(async p=>(await f.tea.playLeaderboard(key,p.token)).me.wins));
  assert.deepEqual(wins,[1,1,0,0,0,0,0,0]);
  // Neither of the other three pairs can bump a rival off its line.
  assert.deepEqual(end.teams[1].run,end.teams[2].run);
  assert.deepEqual(end.teams[2].run,end.teams[3].run);
});
