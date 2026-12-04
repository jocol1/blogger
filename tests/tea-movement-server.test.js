const test=require('node:test'),assert=require('node:assert/strict');
const {MemoryFirestore}=require('./helpers/memory-firestore'),{createDonationService}=require('../features/donations/service'),{createTeaService}=require('../features/tea/service');
async function setup(){let clock=1800000000000;const db=new MemoryFirestore(),config={},now=()=>clock,tea=createTeaService({db,config,now}),wallet=await createDonationService({db,config,now,teaService:tea}).createWallet();await tea.saveProfile(wallet.token,{nickname:'Motion'});const socket={id:'current',data:{},join(){},leave(){},emit(){},disconnect(){}};await tea.connect(wallet.token,socket);return{tea,wallet,socket,tick:ms=>clock+=ms,position:async()=>(await tea.publicState()).guests.find(g=>g.walletId===wallet.id),send:(seq,extra={})=>tea.move(wallet.id,{v:2,seq,samples:[{dx:1,dy:0,mode:'run',ms:50}],...extra},socket.id)};}
test('v2 run is acknowledged and retry or old sockets cannot move twice',async()=>{const f=await setup(),p=await f.position();f.tick(50);const ack=f.send(1);assert.equal(ack.ack,1);assert.equal(ack.facing,'right');assert.ok(Math.abs(ack.x-p.x-11.25)<.001);f.tick(50);f.send(1);assert.equal((await f.position()).x,ack.x);f.tea.move(f.wallet.id,{v:2,seq:2,samples:[{dx:1,dy:0,mode:'run',ms:50}]},'old');assert.equal((await f.position()).x,ack.x);});
test('v2 uses server time budgets, validates samples and cannot mix legacy for extra speed',async()=>{const f=await setup(),p=await f.position();f.tick(50);f.send(1);for(let i=2;i<100;i++)f.send(i);f.tea.move(f.wallet.id,{dx:1,dy:0},f.socket.id);assert.ok((await f.position()).x-p.x<=11.251);f.tick(50);f.send(101,{samples:[{dx:Infinity,dy:0,ms:50,mode:'run'}]});f.send(102,{samples:[{dx:1,dy:0,ms:10000,mode:'run'}]});assert.ok((await f.position()).x-p.x<=11.251);const ack=f.send(103,{samples:[{dx:0,dy:0,ms:0,mode:'walk'}]});assert.equal(ack.walking,false);});
test('v2 walk and diagonal speed are bounded, reconnect starts a new sequence',async()=>{const f=await setup(),p=await f.position();f.tick(50);const a=f.send(8,{samples:[{dx:1,dy:1,ms:50,mode:'walk'}]});assert.ok(Math.abs(Math.hypot(a.x-p.x,a.y-p.y)-7.25)<.001);f.socket.id='replacement';await f.tea.connect(f.wallet.token,f.socket);f.tick(50);assert.equal(f.send(1).ack,1);});

test('steps that arrive bunched together all count, so a patchy network does not pull the walker back',async()=>{const f=await setup(),p=await f.position();
 f.tick(300);for(let seq=1;seq<=6;seq++)assert.equal(f.send(seq)?.ack,seq);
 assert.ok(Math.abs((await f.position()).x-p.x-67.5)<.01);
});

test('bunched steps never add speed: saved time is capped and floods are dropped',async()=>{const f=await setup(),p=await f.position(),three=[1,2,3].map(()=>({dx:1,dy:0,mode:'run',ms:50}));
 f.tick(10_000);let accepted=0;for(let seq=1;seq<=100;seq++)if(f.send(seq,{samples:three}))accepted++;
 assert.ok((await f.position()).x-p.x<=135.01,'at most 0.6s of walking at once');
 assert.equal(accepted,30);
 f.tick(1000);assert.equal(f.send(101)?.ack,101);
});
