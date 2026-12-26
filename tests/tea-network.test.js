const {test}=require('node:test');
const assert=require('node:assert/strict');
const {TeaNetwork:N}=require('../public/tea/network');
const stones=require('../features/tea/stones');
const R=require('../public/tea/stones-rules').TeaStonesRules;
const clone=value=>JSON.parse(JSON.stringify(value));

test('independent patches survive loss, delayed delivery and do not mutate the base',()=>{
  const send=N.sender(), receive=N.receiver();
  const row={id:'game',version:1,status:'active',players:[{id:'a',x:1},{id:'b',x:2}],gone:true,optional:undefined,stable:'x'.repeat(300)};
  const initial=clone(row);receive.full('test',send(row,0).full);
  row.players[0].x=3;row.version++;send(row,100); // lost
  row.players[1].x=4;row.version++;
  const second=send(row,200).patch;
  assert.deepEqual(receive.patch('test',clone(second)),clone(row));
  assert.deepEqual(receive.patch('test',second),{...initial,version:3,players:[{id:'a',x:3},{id:'b',x:4}]});
  row.players.pop();delete row.gone;row.version++;
  const removed=send(row,300);assert.ok(removed.full);
  assert.deepEqual(receive.full('test',removed.full),clone(row));
  row.version++;const next=send(row,1400);assert.ok(next.full);
  receive.full('test',next.full);
  assert.equal(receive.patch('test',second),null,'stale base is rejected');
  receive.reset();assert.equal(receive.patch('test',second),null);
  assert.equal(initial.players[0].x,1);
});

test('full frames handle phase changes, larger patches and new games',()=>{
  const send=N.sender();
  send({id:'one',version:1,status:'active',data:[0]},0);
  assert.ok(send({id:'one',version:2,status:'finished',data:[1]},10).full);
  assert.ok(send({id:'two',version:1,status:'active',data:[2]},20).full);
});

test('table transport negotiates old pages, independent patches, reconnect and reliable results',async()=>{
  const f=await require('./helpers/tea-table')(2,'downhill');
  const clients=f.people.map(p=>({...f.socket(p.id),handshake:{auth:{teaNetwork:1}}}));
  for(let i=0;i<clients.length;i++)await f.tea.connect(f.people[i].token,clients[i]);
  const game=await f.start();f.sent.length=0;
  f.tick(4500); // first frame after countdown
  const receive=N.receiver(),first=f.sent.find(e=>e.event==='tea:downhill-state');
  assert.ok(first);receive.full('downhill',first.payload.downhill);
  f.sent.length=0;f.tick(100);
  const patch=f.sent.find(e=>e.event==='tea:downhill-patch');assert.ok(patch);
  assert.deepEqual(receive.patch('downhill',patch.payload),clone(await f.view()));
  await f.tea.connect(f.people[0].token,clients[0]);
  f.sent.length=0;f.tick(100);
  assert.ok(f.sent.some(e=>e.event==='tea:downhill-state'),'returning forces a new base');
  await f.tea.connect(f.people[1].token,f.socket(f.people[1].id));
  f.sent.length=0;f.tick(100);f.tick(100);
  assert.ok(f.sent.some(e=>e.event==='tea:downhill-state'));
  assert.ok(!f.sent.some(e=>e.event==='tea:downhill-patch'),'old cached client gets full states');
  await f.tea.connect(f.people[1].token,clients[1]);
  f.sent.length=0;f.tick(100);f.tick(100);
  assert.ok(f.sent.some(e=>e.event==='tea:downhill-patch'));
  await f.tea.quitPlay('downhill',f.people[1].token);
  const end=f.sent.filter(e=>e.event==='tea:downhill-state').at(-1);
  assert.equal(end.payload.downhill.id,game.id);assert.equal(end.payload.downhill.status,'finished');
});

test('stones recreates every character and skill flight exactly from its compact snapshot',()=>{
  for(const character of R.CAST)for(const skill of [false,true,'ultimate'])for(let seed=0;seed<30;seed++){
    const row=stones.create({players:['a','b'],names:{a:'A',b:'B'},tableId:'t',at:0,rng:()=>seed/30});
    row.run.characters=[character,'mochi'];row.run.energy=[100,100];row.phase='aim';row.until=20000;
    stones.input(row,'a',{game:row.id,type:'shot',turn:0,angle:25+seed,power:60+seed,skill},10);
    const original=clone(stones.view(row,20)),compact=clone(stones.wireView(row,20)),shot=compact.run.last;
    assert.equal(shot.trace,null);
    shot.trace=R.retrace(compact.run,shot);
    assert.deepEqual(compact,original);
    assert.ok(row.run.last.trace.length,'serialization never changes the authoritative run');
  }
});

test('weak link: 10 Hz snapshots fit 64 kbit/s with jitter and dropped replaceable updates',()=>{
  const rules=require('../features/tea/downhill'),send=N.sender(),receive=N.receiver();
  const players=Array.from({length:8},(_,i)=>`00000000-0000-4000-8000-${String(i).padStart(12,'0')}`);
  const row=rules.create({players,names:Object.fromEntries(players.map(id=>[id,'Khách'])),tableId:'t3',at:0,rng:()=>.314159});
  const arrivals=[];let free=0,bytes=0,fullBytes=0,packets=0,lastVersion=-1,lastArrival=0,applied=0;
  for(let at=0;at<30000;at+=50){
    if(at && !rules.step(row,at))continue;
    const view=clone(rules.view(row,at)),p=send(view,at),size=Buffer.byteLength(JSON.stringify(p));
    fullBytes+=Buffer.byteLength(JSON.stringify(view));bytes+=size;packets++;
    if(p.patch && packets%7===0)continue; // lose one replaceable update in seven
    free=Math.max(at,free)+size/8; // 8,000 bytes/sec, ordered reliable transport
    arrivals.push({at:free+150+packets%5*10,p,view});
  }
  for(const event of arrivals){
    const row=event.p.full?receive.full('downhill',event.p.full):receive.patch('downhill',event.p.patch);
    assert.ok(row);assert.deepEqual(row,event.view);
    if(row.version>lastVersion){lastVersion=row.version;applied++;lastArrival=event.at;}
  }
  assert.ok(applied>100);
  assert.ok(bytes<fullBytes*.4,`${bytes}/${fullBytes}`);
  assert.ok(lastArrival-arrivals.at(-1).view.serverNow<1600,'no growing snapshot backlog');
});
