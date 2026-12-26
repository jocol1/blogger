// Deterministic, local-only wire workload. JSON bytes exclude Socket.IO/TCP framing.
const fs = require('node:fs');
const ids = Array.from({length:8}, (_,i)=>`00000000-0000-4000-8000-${String(i).padStart(12,'0')}`);
const names = Object.fromEntries(ids.map((id,i)=>[id,`Khách ${i}`]));
const net = fs.existsSync('public/tea/network.js') ? require('../../public/tea/network').TeaNetwork : null;
const results = [];
for (const key of ['downhill','nuts','chopsticks','tofu','stones']) {
  const rules = require(`../../features/tea/${key}`), players = key==='stones'?ids.slice(0,2):ids;
  const row = rules.create({players,names,tableId:'t3',at:10000,rng:()=>.314159});
  row.id='10000000-0000-4000-8000-000000000000';
  const stream = net?.sender(); let bytes=0, original=0, packets=0, full=0;
  function record(at) {
    const view=rules.view(row,at), wire=rules.wireView?.(row,at)||view;
    const packet=stream?stream(wire,at):{full:wire};
    original+=Buffer.byteLength(JSON.stringify({[key]:view}));
    bytes+=Buffer.byteLength(JSON.stringify(packet.full?{[key]:packet.full}:packet.patch));
    packets++; if(packet.full)full++;
  }
  record(10000);
  if(key==='stones') {
    for(const id of players) {rules.input(row,id,{game:row.id,type:'choose',character:'spin'},10000);record(10000);}
    for(let n=0;n<10 && row.status==='active';n++) {
      const at=row.readyAt, side=row.run.side;
      const R=require('../../public/tea/stones-rules').TeaStonesRules;
      rules.input(row,players[side],{game:row.id,type:'shot',turn:row.run.turn,angle:45+n%5,power:70+n%15,skill:R.available(row.run,'ultimate')?'ultimate':false},at);
      record(at);rules.step(row,row.readyAt);record(row.readyAt);
    }
  } else {
    for(let at=10050;at<=40000;at+=50) if(rules.step(row,at))record(at);
  }
  results.push({key,packets,full,originalBytes:original,wireBytes:bytes,savedPercent:+((1-bytes/original)*100).toFixed(1)});
}
{
  const rules=require('../../features/tea/brawl');
  const row=rules.createChallenge({tableId:'t3',challengerId:ids[0],targetId:ids[1],names,at:10000});
  row.id='20000000-0000-4000-8000-000000000000';rules.accept(row,10000);
  const stream=net?.sender();let original=0,bytes=0,packets=0,full=0;
  for(let at=13000;at<33000;at+=50){
    for(const fighter of Object.values(row.fighters)){
      fighter.dx=Math.sign(Math.sin((at-13000)/500));fighter.dy=.3;fighter.inputUntil=at+250;
    }
    rules.step(row,at);
    const view=rules.view(row,at),packet=stream?stream(view,at):{full:view};
    original+=Buffer.byteLength(JSON.stringify({fight:view,attackerId:null}));
    bytes+=Buffer.byteLength(JSON.stringify(packet.full?{fight:packet.full,attackerId:null}:{patch:packet.patch,attackerId:null}));
    packets++;if(packet.full)full++;
  }
  results.push({key:'brawl',packets,full,originalBytes:original,wireBytes:bytes,savedPercent:+((1-bytes/original)*100).toFixed(1)});
}
console.log(JSON.stringify(results,null,2));
