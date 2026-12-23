const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {MemoryFirestore}=require('./helpers/memory-firestore');
const { inviteAllService } = require('./helpers/invite-all');
const {createTeaService,emptyRoom}=require('../features/tea/service');
const {createDonationService}=require('../features/donations/service');

function fixture(){let clock=Date.parse('2026-10-12T00:00:00Z');const db=new MemoryFirestore(),now=()=>clock;const tea=inviteAllService(db, createTeaService({db,config:{},now})),wallets=createDonationService({db,config:{},now});return{db,tea,wallets,tick(ms){clock+=ms},now};}
async function guests(f,count=2){const players=[],room=emptyRoom();for(let n=0;n<count;n++){const player=await f.wallets.createWallet();await f.tea.saveProfile(player.token,{nickname:'Guest '+n});Object.assign(room.tables[2].seats[n],{walletId:player.id,seatedAt:f.now()+n});players.push(player);}room.tables[2].ownerId=players[0].id;await f.db.collection('tea_rooms').doc('main').set(room);return players;}
const req=()=>crypto.randomUUID();

const REMOVED=['rps','memory','quiz','math','pattern','drawing','barista'],RETIRED=['coin','highlow','dice','oanquan',...REMOVED];
const storedXiangqi=async f=>(await f.db.collection('tea_social_games').doc('t3-xiangqi').get()).data();

test('Xiangqi starts once without charging wallets and only from an invitation',async()=>{
  const f=fixture(),[host,other]=await guests(f),input={key:'xiangqi',requestId:req()};
  await assert.rejects(f.tea.startTableGame(other.token,input,{}),error=>error.code==='invite_required');
  await assert.rejects(f.tea.startTableGame(host.token,{...input,botCount:1}),error=>error.code==='bots_removed');
  const [first,again]=await Promise.all([f.tea.startTableGame(host.token,input),f.tea.startTableGame(host.token,input)]);
  assert.equal(first.id,again.id);assert.equal(first.players.length,2);
  for(const player of [host,other])assert.equal((await f.wallets.wallet(player.token)).balance,0);
});

test('a repeated move is applied once and forged result fields are ignored',async()=>{
  const f=fixture(),[host]=await guests(f);const game=await f.tea.startTableGame(host.token,{key:'xiangqi',requestId:req()});
  const input={key:'xiangqi',gameId:game.id,requestId:req(),round:1,ply:0,type:'move',from:7*9+7,to:7*9+4,winnerId:host.id,score:999};
  await Promise.all([f.tea.tableGameAction(host.token,input),f.tea.tableGameAction(host.token,input)]);
  const stored=await storedXiangqi(f);assert.equal(stored.xq.history.length,1);assert.equal(stored.status,'active');
});

test('every removed game is refused with a clear 410 before table lookup',async()=>{
  const f=fixture(),[host]=await guests(f,1);
  for(const key of RETIRED){
    const gone=error=>error.status===410&&error.code==='game_removed';
    await assert.rejects(f.tea.startTableGame(host.token,{key,requestId:req()}),gone,key);
    await assert.rejects(f.tea.tableGameState(host.token,key),gone,key);
    await assert.rejects(f.tea.tableGameAction(host.token,{key,gameId:'x',requestId:req()}),gone,key);
  }
});

test('restart finishes active Xiangqi and removed games without deleting history',async()=>{
  const f=fixture(),[host]=await guests(f);await f.tea.startTableGame(host.token,{key:'xiangqi',requestId:req()});
  for(const key of ['memory','dice'])await f.db.collection('tea_social_games').doc(`t3-${key}`).set({id:key,key,status:'active',history:['kept']});
  await f.tea.recoverAfterRestart();
  assert.notEqual((await storedXiangqi(f)).status,'active');
  for(const key of ['memory','dice']){const row=(await f.db.collection('tea_social_games').doc(`t3-${key}`).get()).data();assert.equal(row.status,'finished');assert.equal(row.last.reason,'game_retired');assert.deepEqual(row.history,['kept']);}
});

test('HTTP endpoints answer 410 for all removed games and keep validating the rest',async()=>{
  const express=require('express'),http=require('node:http'),{createTeaRouter}=require('../features/tea/routes');const f=fixture(),[host]=await guests(f),app=express();app.use(createTeaRouter({service:f.tea,isAdmin:()=>false}));
  const server=http.createServer(app);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base=`http://127.0.0.1:${server.address().port}`,headers={'Content-Type':'application/json','X-Wallet-Token':host.token};
  const gone=async(path,method='GET')=>{const res=await fetch(base+path,{method,headers,...(method==='POST'?{body:JSON.stringify({requestId:req()})}:{})});assert.equal(res.status,410,path);assert.equal((await res.json()).code,'game_removed',path);};
  try{
    for(const key of RETIRED){await gone(`/api/tea/games/${key}`);await gone(`/api/tea/games/${key}/action`,'POST');}
    await gone('/api/tea/cards');await gone('/api/tea/cards/action','POST');
    for(const key of ['baicao','poker']){await gone(`/api/tea/card-games/${key}`);await gone(`/api/tea/card-games/${key}/action`,'POST');}
    assert.equal((await fetch(base+'/api/tea/games/unknown',{headers})).status,400);
    const started=await fetch(base+'/api/tea/games',{method:'POST',headers,body:JSON.stringify({key:'xiangqi',requestId:req()})});assert.equal(started.status,201);
  }finally{await new Promise(resolve=>server.close(resolve));}
});
