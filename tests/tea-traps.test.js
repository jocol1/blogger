const {test}=require('node:test'),assert=require('node:assert/strict');
const R=require('../public/tea/traps-rules').TeaTrapsRules,rules=require('../features/tea/traps'),teaTable=require('./helpers/tea-table');
const {TeaNetwork:N}=require('../public/tea/network');
const send=(run,i,type,extra={})=>R.input(run,i,{seq:run.players[i].seq+1,round:run.round,type,...extra});
function race(characters=['spin','smash']){const run=R.start(7,characters);run.players.forEach((p,i)=>send(run,i,'pass'));R.advance(run,R.READY);return run;}
function object(kind,x,y,owner=0){return{id:1,kind,gx:x,gy:y,...R.shape(kind,x,y),owner,broken:false};}

test('drafts repeat exactly, vary by seed and contain a bridge, hazard and utility',()=>{
  const seen=new Set();for(let seed=0;seed<100;seed++){const run=R.start(seed,R.CAST);assert.deepEqual(R.start(seed,R.CAST),run);for(const p of run.players){assert.equal(p.draft.length,3);assert.equal(p.draft[0],'bridge');assert.ok(['saw','spikes'].includes(p.draft[1]));assert.ok(['spring','crate'].includes(p.draft[2]));}seen.add(JSON.stringify(run.players.map(p=>p.draft)));}assert.ok(seen.size>10);
});
test('placement enforces protected ends, support, overlap, drafts and one piece per round',()=>{
  const run=R.start(3);run.players.forEach(p=>p.draft=R.KINDS);
  assert.equal(R.canPlace(run,0,'crate',1,11),false);assert.equal(R.canPlace(run,0,'spikes',25,11),false);
  assert.equal(R.canPlace(run,0,'spikes',7,11),false);assert.equal(R.canPlace(run,0,'spring',10,11),true);
  assert.equal(R.canPlace(run,0,'bridge',4,12),false,'fixed floor is protected');
  assert.ok(send(run,0,'place',{kind:'bridge',x:6,y:11}));assert.equal(send(run,0,'place',{kind:'crate',x:12,y:11}),false);
  assert.equal(R.canPlace(run,1,'crate',7,11),false,'bridge spans two occupied cells');
  assert.equal(send(run,1,'place',{kind:'saw',x:25,y:11}),false);assert.equal(run.objects.length,1);
});
test('building deadlines, readiness, five rounds and permanent construction have a bounded lifetime',()=>{
  const run=R.start(1);send(run,0,'place',{kind:'bridge',x:6,y:11});send(run,1,'pass');assert.equal(run.phase,'ready');
  R.advance(run,R.READY);assert.equal(run.phase,'race');R.advance(run,R.READY+R.RACE);assert.equal(run.phase,'recap');
  R.advance(run,run.until);assert.equal(run.round,2);assert.equal(run.objects.length,1);assert.equal(run.players[0].placed,false);assert.equal(run.players[0].x,48);
  R.advance(run,R.MOST);assert.ok(run.out);assert.equal(run.round,5);assert.ok(run.now<=R.MOST);
});
test('movement respects fixed ground, solids, speed and lost-control expiry',()=>{
  const run=race();run.objects=[object('crate',4,11)];send(run,0,'dir',{dir:1});
  R.advance(run,run.now+600);assert.ok(run.players[0].x<=119.01);const x=run.players[0].x;
  for(let i=0;i<20;i++)send(run,0,'dir',{dir:1});assert.equal(run.players[0].x,x,'inputs cannot directly teleport');
  const open=race();send(open,0,'dir',{dir:1});R.advance(open,open.now+1500);assert.equal(open.players[0].dir,0);assert.ok(open.players[0].x<180);
});
test('ordinary jumps can clear both base gaps and reach the flag without any skill',()=>{
  const run=race(['smash','smash']);
  while(run.phase==='race'&&run.players[0].alive&&!run.players[0].finished){const p=run.players[0];send(run,0,'dir',{dir:1});const ahead=p.x+28,floor=R.BASE.some(b=>ahead>=b.x&&ahead<=b.x+b.w&&b.y>=p.y-2&&b.y<=p.y+12);if(p.grounded&&!floor)send(run,0,'jump');R.advance(run,run.now+R.STEP);}
  assert.ok(run.players[0].finished);assert.ok(run.players[0].finishAt<15000);
});
test('coyote time and buffered landing make near-edge jumps forgiving without unlimited air jumps',()=>{
  const run=race(),p=run.players[0];p.x=205;R.advance(run,run.now+40);assert.equal(p.grounded,false);send(run,0,'jump');R.advance(run,run.now+20);assert.ok(p.vy<0);
  const late=race(),q=late.players[0];q.x=205;R.advance(late,late.now+180);send(late,0,'jump');R.advance(late,late.now+20);assert.ok(q.vy>0);
  const buffered=race(),b=buffered.players[0];Object.assign(b,{y:378,vy:100,grounded:false,coyote:0});send(buffered,0,'jump');R.advance(buffered,buffered.now+100);assert.ok(b.vy<0);
});
test('Spin dashes, obeys cooldown and still collides with walls and traps',()=>{
  const run=race();assert.ok(send(run,0,'skill'));const start=run.players[0].x;R.advance(run,run.now+200);assert.ok(run.players[0].x-start>70);assert.equal(send(run,0,'skill'),false);
  const blocked=race();blocked.objects=[object('crate',3,11)];send(blocked,0,'skill');R.advance(blocked,blocked.now+200);assert.ok(blocked.players[0].x<=87.01);
  const danger=race();danger.objects=[object('spikes',3,11,1)];send(danger,0,'skill');R.advance(danger,danger.now+200);assert.equal(danger.players[0].alive,false);
});
test('Smash breaks one forward wooden object, not fixed ground or hazards, and breaks persist',()=>{
  const run=race(['smash','spin']);assert.equal(send(run,0,'skill'),false);assert.equal(run.players[0].skillAt,3000);
  run.objects=[object('bridge',3,11,1),{...object('crate',4,11,1),id:2}];assert.ok(send(run,0,'skill'));assert.ok(run.objects[0].broken);assert.equal(run.objects[1].broken,false);assert.equal(send(run,0,'skill'),false);
  R.advance(run,run.until+R.RECAP);assert.ok(run.objects[0].broken);
});
test('Mochi gets one extra airborne jump, restored only by landing',()=>{
  const run=race(['mochi','spin']),p=run.players[0];assert.equal(send(run,0,'skill'),false);
  send(run,0,'jump');R.advance(run,run.now+120);assert.equal(p.grounded,false);assert.ok(send(run,0,'skill'));assert.equal(p.vy,-360);assert.equal(send(run,0,'skill'),false);
  R.advance(run,run.now+1200);assert.ok(p.grounded);assert.equal(p.airUsed,false);send(run,0,'jump');R.advance(run,run.now+20);assert.ok(send(run,0,'skill'));
});
test('springs launch a landing player and do not require another button',()=>{
  const run=race(),p=run.players[0];run.objects=[object('spring',4,11)];Object.assign(p,{x:144,y:350,vy:100,grounded:false,coyote:0});R.advance(run,run.now+220);assert.ok(p.vy<0);assert.ok(run.events.some(e=>e.type==='spring'));
});
test('partial finishes, first place and trap ownership score once; self traps do not farm points',()=>{
  const run=race(),[a,b]=run.players;run.objects=[object('spikes',4,11,0)];b.x=144;R.advance(run,run.now+20);assert.equal(b.alive,false);assert.equal(a.traps,1);
  a.x=834;R.advance(run,run.now+20);assert.equal(run.phase,'recap');assert.equal(a.score,5);assert.equal(a.finishes,1);R.advance(run,run.now+500);assert.equal(a.score,5);
  const own=race();own.objects=[object('spikes',4,11,0)];own.players[0].x=144;R.advance(own,own.now+20);assert.equal(own.players[0].traps,0);
});
test('an easy round grants only one finish point each; zero-point matches draw',()=>{
  const run=race();run.players.forEach(p=>p.x=834);R.advance(run,run.now+20);assert.ok(run.recap.easy);assert.deepEqual(run.players.map(p=>p.score),[1,1]);
  const empty=R.start(3);R.advance(empty,R.MOST);assert.deepEqual(empty.winners,[]);
});
test('seeded practice with builds and controls replays exactly and malformed transcripts fail',()=>{
  for(const character of R.CAST)for(let seed=0;seed<6;seed++){
    const n=R.CAST.indexOf(character),run=R.start(seed,[character,R.CAST[(n+1)%3],R.CAST[(n+2)%3],character],true),actions=[];let heard=-1000;
    const act=(type,extra={})=>{const seq=run.players[0].seq+1,a=[run.now,seq,run.round,type];if(type==='dir')a.push(extra.dir);if(type==='place')a.push(extra.x,extra.y,extra.kind);actions.push(a);R.input(run,0,{seq,round:run.round,type,...extra});};
    while(!run.out){const p=run.players[0];if(run.phase==='build'&&!p.placed){if(R.canPlace(run,0,'bridge',6,11))act('place',{kind:'bridge',x:6,y:11});else act('pass');}
      if(run.phase==='race'&&p.alive&&!p.finished&&run.now-heard>=200){heard=run.now;act('dir',{dir:1});act('jump');if(character!=='mochi'||!p.grounded&&!p.airUsed)act('skill');}R.advance(run,run.now+20);}
    assert.ok(actions.length<1200);assert.deepEqual(R.replay(seed,character,actions),run);
  }
  assert.equal(R.replay(1,'spin',[[21,1,1,'pass']]),null);assert.equal(R.replay(1,'spin',[[0,1,1,'teleport']]),null);assert.equal(R.replay(1,'spin',[[0,2,1,'pass'],[20,1,1,'jump']]),null);
});
test('prediction cannot change authoritative pieces, points, deaths or scores',()=>{
  const run=race(['smash','spin']);run.objects=[object('crate',3,11,1)];const before=R.copy(run);R.project(run,0,run.now+600,[{t:run.now,seq:2,round:1,type:'skill'}]);assert.deepEqual(run,before);
});
test('table building, buffered controls, sequence deduplication, permissions and reconnect use server state',async()=>{
  const f=await teaTable(2,'traps'),[a,b]=f.people,game=await f.start();
  const send=(p,msg,socket=p.id)=>f.tea.playInput('traps',p.id,socket,{game:game.id,...msg});
  send(a,{type:'choose',character:'mochi'});send(b,{type:'choose',character:'smash'});
  assert.throws(()=>send(a,{seq:1,round:1,type:'place',kind:'bridge',x:1,y:11}),{code:'traps_place'});
  send(a,{seq:1,round:1,type:'place',kind:'bridge',x:6,y:11});send(b,{seq:1,round:1,type:'pass'});f.tick(R.READY+rules.GRACE);
  assert.equal((await f.view()).run.phase,'race');const t=Math.floor(((f.now()-game.startAt)||3350)/R.STEP)*R.STEP;
  assert.throws(()=>send(a,{seq:2,round:1,type:'jump',t:3340},'old-tab'),{code:'not_controller'});
  assert.throws(()=>send(f.outsider,{seq:2,round:1,type:'jump',t:3340}),{code:'not_in_traps'});
  send(a,{seq:2,round:1,type:'jump',t:3340});send(a,{seq:2,round:1,type:'jump',t:3340});
  assert.equal((await f.view()).run.players[0].vy,0,'jump waits for its simulation time');f.tick(380);assert.ok((await f.view()).run.players[0].vy<0);
  assert.throws(()=>send(a,{seq:3,round:1,type:'jump',t:999999}),{code:'traps_input'});
  send(a,{seq:3,round:1,type:'dir',dir:1,t:3720});f.tea.disconnect(a.id,a.id);const back=await f.tea.connect(a.token,f.socket(a.id));assert.equal(back.traps.run.players[0].dir,0);assert.equal(back.traps.run.players[0].seq,3);
  assert.deepEqual((await f.view(a)).run,(await f.view(b)).run);
  await f.tea.quitPlay('traps',b.token);assert.deepEqual((await f.view()).result.winners,[a.id]);assert.equal((await f.tea.playLeaderboard('traps',a.token)).me.wins,1);
});
test('practice claims replay instead of trusting scores, refuse early results and deduplicate completion',async()=>{
  const f=await teaTable(1,'traps'),p=f.people[0],given=await f.tea.startPlay('traps',p.token),run=R.replay(given.seed,'spin',[]),input={character:'spin',actions:[],score:999999};
  await assert.rejects(f.tea.finishPlay('traps',p.token,given.id,input),{code:'bad_run'});f.tick(run.now+3000);
  const result=await f.tea.finishPlay('traps',p.token,given.id,input);assert.ok(result.score<999999);const version=f.db.version;await f.tea.finishPlay('traps',p.token,given.id,input);assert.equal(f.db.version,version);
});
test('network patches survive loss and disconnection cannot leave an eternal match',async()=>{
  const f=await teaTable(4,'traps'),game=await f.start();for(const p of f.people)f.tea.playInput('traps',p.id,p.id,{game:game.id,type:'choose',character:'spin'});
  f.tea.disconnect(f.people[0].id,f.people[0].id);f.tick(rules.AWAY);assert.equal((await f.view(f.people[1])).run.players[0].active,false);
  const row=rules.create({players:['a','b'],names:{},at:0}),stream=N.sender(),receiver=N.receiver();row.phase='game';row.startAt=0;let bytes=0,count=0;
  for(let at=0;at<=10000;at+=100){rules.step(row,at);const state=rules.view(row,at),packet=stream(state,at);bytes+=Buffer.byteLength(JSON.stringify(packet));count++;if(packet.full)receiver.full('traps',packet.full);else if(count%7)assert.deepEqual(receiver.patch('traps',packet.patch),R.copy(state));}
  assert.ok(bytes<100000);rules.finish(row,'server_restart',10000);assert.ok(stream(rules.view(row,10000),10000).full);
});
