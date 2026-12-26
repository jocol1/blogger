const {test}=require('node:test'),assert=require('node:assert/strict');
const R=require('../public/tea/stones-rules').TeaStonesRules;
const rules=require('../features/tea/stones'),teaTable=require('./helpers/tea-table');
const copy=v=>JSON.parse(JSON.stringify(v));
function arena(character,side=0){
  const cast=['spin','spin'];cast[1-side]=character;
  const run=R.start(2,cast,2);run.side=side;run.wind=0;run.wall.hp=0;run.pickup=null;run.energy=[100,100];return run;
}
function hits(run,skill=false){
  const found={};
  for(let a=15;a<=80;a++)for(let p=10;p<=100;p++){
    const shot=R.path(run,a,p,skill);
    if(shot.hit.body===1-run.side&&!found[shot.hit.part])found[shot.hit.part]=[a,p];
    if(Object.keys(found).length===4)return found;
  }
  return found;
}
test('body regions follow each sprite, mirror on both sides and move with the feet',()=>{
  for(const character of R.CAST)for(const side of [0,1])for(const origin of [152,222,738,808]){
    for(const [part,[l,t,r,b]] of Object.entries(R.HITBOXES[character])){
      const x=origin+(l+r)/2*(side?-1:1),y=R.FLOOR+(t+b)/2;
      assert.equal(R.hitPart(character,side,x,y,origin),part,character+' '+part);
    }
    assert.equal(R.hitPart(character,side,origin,100,origin),null,'air is not a head');
    assert.equal(R.hitPart(character,side,origin,R.FLOOR,origin),null,'floor is not a leg');
  }
  assert.equal(R.hitPart('mochi',0,152,250),null,'no phantom tall-person hitbox above Mochi');
  assert.equal(R.hitPart('spin',0,152-25,320),null,'empty space beside torso is not a limb');
  assert.equal(R.hitPart('mochi',0,152,357),'torso','shared border belongs to one region');
});
test('all four regions are reachable on every character from either side, with distinct HP loss',()=>{
  const expected={head:30,torso:20,arms:15,legs:12};
  for(const character of R.CAST)for(const side of [0,1]){
    const run=arena(character,side),found=hits(run);
    assert.deepEqual(Object.keys(found).sort(),Object.keys(expected).sort(),character+' side '+side);
    for(const [part,args] of Object.entries(found)){
      const state=copy(run),shot=R.shoot(state,...args),target=1-side;
      assert.equal(shot.hit.part,part);assert.equal(shot.parts[target],part);
      assert.equal(shot.damage[target],expected[part]);assert.equal(state.hp[target],100-expected[part]);
      assert.deepEqual(R.retrace(state,shot),shot.trace,'wire replay uses the same hit point');
    }
  }
});
test('region multiplier scales combo, heat and pepper, then shield blocks half with consistent rounding',()=>{
  const run=arena('smash'),args=hits(run).head;
  run.turn=14;run.streak[0]=2;run.boost[0]=10;run.guard[1]=true;
  const shot=R.shoot(run,...args);
  assert.equal(shot.blocked[1],32);assert.equal(shot.damage[1],31);assert.equal(run.hp[1],69);
  assert.equal(run.guard[1],false);assert.equal(run.boost[0],0);
});
test('explosions distinguish a direct headshot from splash without inventing a body region',()=>{
  const run=arena('smash');run.characters[0]='mochi';
  const direct=R.path(run,...hits(run,'ultimate').head,'ultimate');
  assert.equal(direct.parts[1],'head');assert.equal(direct.damage[1],48);
  let splash;
  for(let a=15;a<=80&&!splash;a++)for(let p=10;p<=100;p++){
    const shot=R.path(run,a,p,'ultimate');if(shot.hit.body===-1&&shot.parts[1]==='blast'){splash=shot;break;}
  }
  assert.ok(splash);assert.equal(splash.hit.part,undefined);
  const distance=Math.hypot(splash.hit.x-run.x[1],splash.hit.y-(R.FLOOR-70));
  assert.equal(splash.damage[1],Math.max(8,Math.round(32-distance*.2)));
});
test('a launch clears its own sprite and legacy replays retain their uniform damage',()=>{
  for(const character of R.CAST)for(const side of [0,1])for(let wind=-5;wind<=5;wind++){
    const run=R.start(2,[character,character],2);run.side=side;run.wind=wind;
    assert.notEqual(R.path(run,15,10,false).hit.body,side,'low throws clear '+character+' side '+side);
  }
  const old=R.start(2);const shot=R.path(old,...R.bot(old));
  assert.equal(shot.parts,undefined);assert.equal(shot.hit.part,undefined);
  assert.equal(shot.damage[1],R.SKILLS[shot.kind].damage);
});
test('table body-part damage comes from the server trajectory and is identical for both players',async()=>{
  const f=await teaTable(2,'stones'),[a,b]=f.people,game=await f.start();
  const send=(p,msg)=>f.tea.playInput('stones',p.id,p.id,{game:game.id,turn:0,...msg});
  send(a,{type:'choose',character:'spin'});send(b,{type:'choose',character:'smash'});
  const before=await f.view(),args=hits(before.run).head;assert.ok(args);
  const expected=R.path(before.run,...args,false);
  send(a,{type:'shot',angle:args[0],power:args[1],skill:false,part:'legs',damage:99999});
  const row=await f.view(),other=await f.view(b);
  assert.equal(row.run.last.hit.part,'head');assert.equal(row.run.hp[1],100-expected.damage[1]);
  assert.deepEqual(row.run,other.run);
  const compact=copy(rules.wireView({...row,names:{[a.id]:'A',[b.id]:'B'}},row.serverNow));
  compact.run.last.trace=R.retrace(compact.run,compact.run.last);
  assert.deepEqual(compact.run,row.run);
});
