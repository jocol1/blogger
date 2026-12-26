const {test}=require('node:test'),assert=require('node:assert/strict');
const R=require('../public/tea/bombs-rules').TeaBombsRules;
const rules=require('../features/tea/bombs'),teaTable=require('./helpers/tea-table');
const {TeaNetwork:N}=require('../public/tea/network');
function yard(characters=['spin','smash']){
  const run=R.start(7,characters);for(let y=1;y<R.H-1;y++)for(let x=1;x<R.W-1;x++)run.grid[R.key(x,y)]=0;return run;
}
const put=(run,i,x,y)=>Object.assign(run.players[i],{x,y,fromX:x,fromY:y});
const send=(run,i,type,dir=0)=>R.input(run,i,{seq:run.players[i].seq+1,type,dir});

test('200 deterministic yards protect every starting corner and keep the solid grid intact',()=>{
  const maps=new Set();
  for(let seed=0;seed<200;seed++){
    const run=R.start(seed,R.CAST);assert.deepEqual(R.start(seed,R.CAST),run);maps.add(run.grid.join(''));
    for(const [x,y]of R.SPAWNS)for(const [dx,dy]of R.DIR)if(x+dx>0&&x+dx<R.W-1&&y+dy>0&&y+dy<R.H-1)assert.equal(R.tile(run,x+dx,y+dy),0);
    for(let y=0;y<R.H;y++)for(let x=0;x<R.W;x++)if(!x||!y||x===R.W-1||y===R.H-1||(!(x%2)&&!(y%2)))assert.equal(R.tile(run,x,y),1);
  }
  assert.ok(maps.size>190);
});
test('movement obeys speed, solids and expiring controls; duplicate packets cannot move or plant twice',()=>{
  const run=yard();send(run,0,'dir',2);R.advance(run,50);assert.equal(run.players[0].x,2);
  for(let n=0;n<30;n++)send(run,0,'dir',2);R.advance(run,200);assert.equal(run.players[0].x,2);
  R.advance(run,250);assert.equal(run.players[0].x,3);R.advance(run,1500);assert.equal(run.players[0].x,5);
  const seq=run.players[0].seq+1;assert.ok(R.input(run,0,{seq,type:'bomb'}));assert.equal(R.input(run,0,{seq,type:'bomb'}),false);assert.equal(run.bombs.length,1);
  assert.equal(R.input(run,0,{seq:seq+1,type:'dir',dir:99}),false);
});
test('bombs have an exact fuse, block reentry, stop at crates and free capacity after exploding',()=>{
  const run=yard();send(run,0,'bomb');send(run,0,'dir',2);R.advance(run,200);assert.equal(run.players[0].x,2);
  send(run,0,'dir',4);R.advance(run,250);assert.equal(run.players[0].x,2,'cannot reenter a bomb');
  put(run,0,1,5);run.players[0].dir=0;run.grid[R.key(3,1)]=2;
  R.advance(run,R.FUSE-1);assert.equal(run.bombs.length,1);R.advance(run,R.FUSE);
  assert.equal(run.bombs.length,0);assert.equal(run.grid[R.key(3,1)],0);assert.equal(run.players[0].crates,1);
  assert.ok(!run.fires.some(f=>f.x===4&&f.y===1));assert.ok(send(run,0,'bomb'));
});
test('chain reactions are immediate, but simultaneous rays do not pass through a just-destroyed crate',()=>{
  const chain=yard();chain.bombs=[{id:1,x:3,y:3,range:3,owner:0,at:50},{id:2,x:5,y:3,range:3,owner:1,at:2200}];
  R.advance(chain,50);assert.equal(chain.bombs.length,0);assert.equal(chain.events.filter(e=>e.type==='boom').length,2);assert.ok(chain.fires.some(f=>f.x===8&&f.y===3));
  const blocked=yard();blocked.grid[R.key(4,3)]=2;blocked.bombs=[{id:1,x:3,y:3,range:4,owner:0,at:50},{id:2,x:5,y:3,range:3,owner:1,at:2200}];
  R.advance(blocked,50);assert.equal(blocked.bombs.length,1);assert.equal(blocked.bombs[0].id,2);assert.equal(blocked.grid[R.key(4,3)],0);
});
test('Spin dashes two cells, cannot cross cover and only starts cooldown on a successful dash',()=>{
  const run=yard();put(run,0,3,3);run.grid[R.key(4,3)]=2;
  assert.equal(send(run,0,'skill'),false);assert.equal(run.players[0].skillAt,0);
  run.grid[R.key(4,3)]=0;assert.ok(send(run,0,'skill'));assert.equal(run.players[0].x,5);assert.equal(run.players[0].skillAt,R.COOL.spin);
  assert.equal(send(run,0,'skill'),false);
});
test('Smash kicks an adjacent bomb until blocked while preserving its original fuse',()=>{
  const run=yard(['smash','spin']);put(run,0,2,3);run.players[0].facing=2;run.grid[R.key(7,3)]=1;
  assert.equal(send(run,0,'skill'),false);run.bombs.push({id:1,x:3,y:3,owner:0,range:2,at:R.FUSE,dir:0,nextAt:0});
  assert.ok(send(run,0,'skill'));R.advance(run,400);assert.equal(run.bombs[0].x,6);assert.equal(run.bombs[0].dir,0);assert.equal(run.bombs[0].at,R.FUSE);
  R.advance(run,R.FUSE);assert.equal(run.bombs.length,0);assert.ok(run.fires.some(f=>f.x===6&&f.y===3));
});
test('Mochi blocks one blast, gets a short escape window, and cannot stack shields or stop collapse',()=>{
  const run=yard(['mochi','spin']);assert.ok(send(run,0,'skill'));assert.equal(send(run,0,'skill'),false);
  run.fires=[{x:1,y:1,until:600,owner:1}];R.advance(run,50);assert.ok(run.players[0].alive);assert.equal(run.players[0].shield,0);
  R.advance(run,850);run.fires.push({x:1,y:1,until:2000,owner:1});R.advance(run,900);assert.equal(run.players[0].alive,false);assert.equal(run.players[1].kills,1);
  const collapsed=yard(['mochi','spin']);send(collapsed,0,'skill');R.advance(collapsed,R.COLLAPSE);assert.equal(collapsed.players[0].alive,false);assert.equal(collapsed.reason,'draw');
});
test('loot applies bounded upgrades, waits for the fire to clear, and is deterministic',()=>{
  for(const kind of ['range','bomb','speed','shield']){
    const run=yard();run.items=[{x:2,y:1,kind,safeAt:0}];send(run,0,'dir',2);R.advance(run,50);const p=run.players[0];assert.equal(run.items.length,0);
    assert.equal(p[kind==='range'?'range':kind==='bomb'?'capacity':kind==='speed'?'speed':'shield'],{range:3,bomb:2,speed:155,shield:1}[kind]);
  }
  const protectedLoot=yard();protectedLoot.items=[{x:2,y:1,kind:'shield',safeAt:600}];send(protectedLoot,0,'dir',2);R.advance(protectedLoot,50);assert.equal(protectedLoot.players[0].shield,0);
  const run=yard(),copy=R.copy(run);run.grid[R.key(4,3)]=copy.grid[R.key(4,3)]=2;
  run.bombs=copy.bombs=[{id:1,x:3,y:3,owner:0,range:2,at:50}];R.advance(run,50);R.advance(copy,50);assert.deepEqual(run.items,copy.items);
});
test('simultaneous elimination draws, and every surviving arena closes within the match limit',()=>{
  const run=yard();put(run,0,3,3);put(run,1,5,3);run.bombs=[{id:1,x:4,y:3,owner:0,range:3,at:50}];R.advance(run,50);
  assert.ok(run.out);assert.deepEqual(run.winners,[]);assert.equal(run.reason,'draw');
  const closed=yard();put(closed,0,5,5);put(closed,1,7,5);R.advance(closed,R.MOST);assert.ok(closed.out);assert.ok(closed.now<=R.MOST);
});
test('practice replays human inputs and deterministic bots exactly, rejecting malformed transcripts',()=>{
  const actions=[[0,1,'dir',2],[350,2,'bomb',0],[400,3,'dir',3],[900,4,'dir',0]];
  for(const character of R.CAST)for(let seed=0;seed<12;seed++){
    const i=R.CAST.indexOf(character),run=R.start(seed,[character,R.CAST[(i+1)%3],R.CAST[(i+2)%3],character],true);
    for(const [at,seq,type,dir]of actions){R.advance(run,at);R.input(run,0,{seq,type,dir});}R.advance(run,R.MOST);
    assert.deepEqual(R.replay(seed,character,actions),run);assert.ok(run.out);
  }
  assert.equal(R.replay(1,'spin',[[51,1,'bomb',0]]),null);assert.equal(R.replay(1,'spin',[[0,1,'teleport',0]]),null);
  assert.equal(R.replay(1,'spin',[[0,2,'dir',1],[50,1,'dir',2]]),null);assert.equal(R.replay(1,'unknown',[]),null);
});
test('prediction never changes authoritative bombs, deaths, loot or a server snapshot',()=>{
  const run=yard(),before=R.copy(run);R.project(run,0,400,[[0,1,'dir',2]]);assert.deepEqual(run,before);
});
test('two to four tablemates choose skills, resume safely, and cannot spoof a controller or place duplicate bombs',async()=>{
  const f=await teaTable(4,'bombs'),game=await f.start();
  assert.equal(game.players.length,4);assert.equal(game.phase,'select');
  const send=(who,msg,socket=who.id)=>f.tea.playInput('bombs',who.id,socket,{game:game.id,...msg});
  for(const [i,p]of f.people.entries())send(p,{type:'choose',character:R.CAST[i%3]});
  assert.throws(()=>send(f.people[0],{seq:1,type:'bomb'}),{code:'bombs_wait'});f.tick(rules.READY);
  assert.throws(()=>send(f.people[0],{seq:1,type:'bomb'},'old-tab'),{code:'not_controller'});
  assert.throws(()=>send(f.outsider,{seq:1,type:'bomb'}),{code:'not_in_bombs'});
  send(f.people[0],{seq:1,type:'bomb'});send(f.people[0],{seq:1,type:'bomb'});
  assert.equal((await f.view()).run.bombs.length,1);
  send(f.people[0],{seq:2,type:'dir',dir:2});f.tick(100);const seq=(await f.view()).run.players[0].seq;
  f.tea.disconnect(f.people[0].id,f.people[0].id);const back=await f.tea.connect(f.people[0].token,f.socket(f.people[0].id));
  assert.equal(back.bombs.run.players[0].dir,0);assert.equal(back.bombs.run.players[0].seq,seq);
  assert.deepEqual((await f.view()).run,(await f.view(f.people[1])).run);
});
test('practice score is replayed, an early claim fails, and a finish or table win is recorded only once',async()=>{
  const f=await teaTable(1,'bombs'),who=f.people[0],given=await f.tea.startPlay('bombs',who.token),run=R.replay(given.seed,'mochi',[]);
  const input={character:'mochi',actions:[],score:999999};await assert.rejects(f.tea.finishPlay('bombs',who.token,given.id,input),{code:'bad_run'});
  f.tick(run.now+3000);const result=await f.tea.finishPlay('bombs',who.token,given.id,input);assert.ok(result.score<999999);
  const v=f.db.version;await f.tea.finishPlay('bombs',who.token,given.id,input);assert.equal(f.db.version,v);
  const table=await teaTable(2,'bombs');await table.start();await table.tea.quitPlay('bombs',table.people[1].token);
  assert.deepEqual((await table.view()).result.winners,[table.people[0].id]);assert.equal((await table.tea.playLeaderboard('bombs',table.people[0].token)).me.wins,1);
});
test('movement snapshots recover after dropped patches, while collapse and results use reliable frames',()=>{
  const row=rules.create({players:['a','b','c','d'],names:{},tableId:'t',at:0,rng:()=>.3}),send=N.sender(),receive=N.receiver();
  for(const p of row.players)rules.input(row,p.id,{game:row.id,type:'choose',character:'spin'},0);
  let bytes=0,packets=0,replaceable=0;
  for(let at=0;at<=13000;at+=50){if(at&&!rules.step(row,at))continue;const state=rules.view(row,at),packet=send(state,at);bytes+=Buffer.byteLength(JSON.stringify(packet));packets++;
    if(packet.full)receive.full('bombs',packet.full);
    else{replaceable+=rules.replaceable(row)?1:0;if(packets%7)assert.deepEqual(receive.patch('bombs',packet.patch),R.copy(state));}
  }
  assert.ok(replaceable>50);assert.ok(bytes<100000,`${bytes} bytes for 10s of live snapshots`);
  rules.finish(row,'server_restart',13000);assert.ok(send(rules.view(row,13000),13000).full);
});
test('selection defaults, disconnection grace and four-player invitations do not strand a match',async()=>{
  const f=await teaTable(5,'bombs'),game=await f.start();assert.equal(game.players.length,4,'only four accepted guests enter');
  f.tick(rules.SELECT);assert.equal((await f.view()).phase,'ready');f.tick(rules.READY);assert.equal((await f.view()).phase,'play');
  const who=f.people[0];f.tea.disconnect(who.id,who.id);f.tick(rules.AWAY-50);assert.equal((await f.view(f.people[1])).run.players[0].alive,true);
  f.tick(50);assert.equal((await f.view(f.people[1])).run.players[0].alive,false);
  const back=await f.tea.connect(who.token,f.socket(who.id));assert.equal(back.bombs.run.players[0].alive,false,'reconnecting cannot resurrect an eliminated player');
  assert.throws(()=>rules.create({players:['a'],names:{},at:0}),{code:'bombs_players'});
  assert.throws(()=>rules.create({players:['a','b','c','d','e'],names:{},at:0}),{code:'bombs_players'});
});
