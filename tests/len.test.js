const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { MemoryFirestore } = require('./helpers/memory-firestore');
const { createDonationService } = require('../features/donations/service');
const { createLenService } = require('../features/len/service');
const { editPhoto } = require('../features/len/images');
const sharp = require('sharp');
const { dollPrompt, viewPrompt, groupPrompts, splitRow, viewNames, expressionNames } = require('../features/len/local');
const photo = fs.readFileSync(path.join(__dirname,'../public/len/cat.webp'));
const config = { bank:'MB', account:'0000000000', accountName:'TEST', webhookKey:'test' };
const env = { LEN_PAYMENTS:'true', LEN_OPENAI_API_KEY:'fake' };
const custom = {kind:'Thú cưng',size:15,note:'Thêm nơ đỏ'};
test('Local crochet prompts separate expressions, animal markings and human details',()=>{
  const prompts=expressionNames.map(expression=>dollPrompt({...custom,expression}));
  assert.equal(new Set(prompts).size,4);
  assert.equal(prompts[0],dollPrompt(custom));
  assert.match(prompts[1],/closed happy/);
  assert.ok(prompts.every(text=>text.includes(custom.note)&&text.includes('stripes')));
  assert.doesNotMatch(dollPrompt({...custom,kind:'Búp bê'}),/tail\b|paws\b|fur\b/);
  assert.throws(()=>dollPrompt({...custom,expression:'other'}),/nét mặt/);
});
test('Angles have their own prompts and groups keep both figures',()=>{
  assert.deepEqual(viewNames,['sides','top','bottom']);
  assert.match(viewPrompt('sides','Búp bê'),/directly behind/);
  assert.match(viewPrompt('sides','Thú cưng',true),/long low body/);
  assert.match(viewPrompt('top','Thú cưng',true),/long back/);
  assert.doesNotMatch(viewPrompt('top','Búp bê',false),/animal|tail/);
  assert.match(viewPrompt('bottom','Thú cưng'),/paws/);
  assert.doesNotMatch(viewPrompt('bottom','Búp bê'),/paws|animal/);
  assert.equal(new Set(groupPrompts('Búp bê đôi')).size,3);
  assert.ok(groupPrompts('Người và thú cưng').every(text=>text.includes('exactly one pet')));
});
test('The side and back are cut apart and the far side mirrors the near one',async()=>{
  // The backdrop changes left of the center, as the model sometimes does.
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="512"><rect width="1024" height="512" fill="#ccc"/><rect x="490" width="534" height="512" fill="#bbb"/><path d="M130 256 L320 130 V382 Z" fill="#c22"/><circle cx="760" cy="256" r="90"/></svg>';
  const row=await splitRow(await sharp(Buffer.from(svg)).png().toBuffer());
  const {data,info}=await sharp(row).greyscale().raw().toBuffer({resolveWithObject:true});
  assert.deepEqual([info.width,info.height],[1536,512]);
  const dark=(from,to)=>{let n=0;for(let y=0;y<512;y++)for(let x=from;x<to;x++)n+=data[(y*1536+x)*info.channels]<150;return n;};
  const near=[dark(0,256),dark(256,512)],far=[dark(1024,1280),dark(1280,1536)];
  assert.ok(Math.abs(near[0]-far[1])<400&&Math.abs(near[1]-far[0])<400&&near[0]>1.3*near[1]===far[1]>1.3*far[0]);
  const tone=x=>data[x*info.channels];
  assert.ok(Math.abs(tone(516)-tone(600))<4);
});
const request = {design:'cat',size:20,note:'Tai trắng'};
const quote = {action:'quote',price:250000,days:5,strength:'Năm năm móc thú len',note:'Màu tương tự'};
const payload = (code, id=1, transferAmount=250000) => ({
  id, code, content:'Thanh toan '+code, transferType:'in', accountNumber:config.account, transferAmount
});
async function fixture(generate=async()=>photo) {
  const db = new MemoryFirestore();
  const len = createLenService({db, config, env, generate});
  const bank = createDonationService({db, config, lenService:len});
  for (const id of ['u_client','u_artist','u_other']) {
    await db.collection('len_users').doc(id).set({id, name:id.slice(2),credits:1});
  }
  await len.apply('u_artist',{name:'May',bio:'Chuyên móc mèo len',contact:'test only'});
  await len.review('u_artist','approved');
  return {len,bank,db};
}
async function waiting(len){
  const id = await len.createOrder('u_client',request);
  await len.act('u_artist',false,id,quote);
  const q = (await len.detail('u_client',id)).offers[0];
  await len.act('u_client',false,id,{action:'choose',quote:q.id,delivery:'Test delivery address'});
  return id;
}
test('AI edit uploads image server-side and reads base64 output', async()=>{
  const bytes = await editPhoto({...custom,photo,model:'test',key:'test',request:async(url,{body})=>{
    assert.equal(url,'https://api.openai.com/v1/images/edits');
    assert.equal(body.get('image').type,'image/webp');
    assert.match(body.get('prompt'),/Thêm nơ đỏ/);
    return {ok:true,json:async()=>({data:[{b64_json:photo.toString('base64')}]})};
  }});
  assert.deepEqual(bytes,photo);
});
test('Only successful generations cost a credit, even on concurrent calls. Original stays private', async()=>{
  let fail = true;
  const {len,db} = await fixture(async()=>{if(fail)throw Error('timeout');return photo;});
  const create=()=>len.createDesign('u_client',custom,photo);
  await assert.rejects(len.createDesign('u_client',custom,Buffer.from('broken')),/Chọn ảnh/);
  await assert.rejects(create(),/vẫn giữ/);
  assert.equal((await len.info('u_client')).user.credits,1);
  fail=false;
  const results = await Promise.allSettled([create(),create()]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  const [d] = await len.designs('u_client');
  assert.equal(db.list('len_pictures').docs.length,1);
  assert.equal((await len.info('u_client')).user.credits,0);
  await assert.rejects(len.image('u_artist',d.id,false,'private'));
  await assert.rejects(len.createOrder('u_artist',{...request,design:d.id}));
  const id = await len.createOrder('u_client',{...request,design:d.id});
  assert.ok((await len.image('u_artist',id,false,'order')).length);
  await assert.rejects(len.image('u_other',id,false,'order'));
});
test('Quote replacement, maker visibility, order locking and ownership', async()=>{
  const {len}=await fixture();
  const id=await len.createOrder('u_client',request);
  await assert.rejects(len.act('u_client',false,id,quote));
  await assert.rejects(len.act('u_other',false,id,quote));
  await len.act('u_artist',false,id,quote);
  const old = (await len.detail('u_client',id)).offers[0];
  await len.act('u_artist',false,id,{...quote,price:300000});
  await assert.rejects(len.act('u_client',false,id,{action:'choose',quote:old.id,delivery:'Test delivery address'}),/Báo giá/);
  await len.apply('u_other',{name:'Sen',bio:'Thợ móc len thủ công',contact:'test only'});
  await len.review('u_other','approved');
  await len.act('u_other',false,id,quote);
  assert.equal((await len.detail('u_other',id)).offers.length,1);
  const offers=(await len.detail('u_client',id)).offers;
  assert.equal(offers.length,2);
  assert.ok(offers.every(q=>q.strength===quote.strength&&!q.uid));
  // A rival learns the standing price but not who offered it.
  const rival=await len.detail('u_other',id);
  assert.deepEqual(rival.bids,{count:2,low:250000,fast:5});
  assert.ok(!JSON.stringify(rival).includes('May'));
  await assert.rejects(len.act('u_other',false,id,{...quote,strength:'Tốt'}),/ký tự/);
  await assert.rejects(len.act('u_client',false,id,{action:'withdraw'}));
  const spare=await len.createOrder('u_client',request);
  await len.act('u_other',false,spare,quote);
  await len.act('u_other',false,spare,{action:'withdraw'});
  assert.equal((await len.detail('u_client',spare)).offers.length,0);
  const chosen=await Promise.allSettled(offers.map(q=>len.act('u_client',false,id,{action:'choose',quote:q.id,delivery:'Test delivery address'})));
  assert.equal(chosen.filter(r=>r.status==='fulfilled').length,1);
  const winner=chosen[0].status==='fulfilled'?'u_artist':'u_other';
  assert.equal((await len.detail(winner,id)).delivery,undefined);
  await assert.rejects(len.act(winner,false,id,{action:'proof'},photo));
  await assert.rejects(len.act(winner,false,id,{action:'chat',text:'hello'}));
});
test('SePay exact match, duplicate receipts, fulfillment and one commission',async()=>{
  const {len,bank}=await fixture();
  const id=await waiting(len);
  assert.equal((await bank.receive(payload(id,1,100))).result,'len_review');
  assert.equal((await bank.receive({...payload(id,2),content:'DH1234567'})).result,'ambiguous');
  assert.equal((await bank.receive({...payload(id,3),accountNumber:'1111'})).result,'wrong_account');
  assert.equal((await len.detail('u_client',id)).status,'waiting');
  assert.equal((await bank.receive(payload(id,4))).result,'len_order');
  assert.equal((await bank.receive(payload(id,4))).result,'duplicate');
  assert.equal((await bank.receive(payload(id,5))).result,'len_review');
  const order=await len.detail('u_artist',id);
  assert.ok(order.delivery);
  assert.equal(order.fee,37500);
  assert.equal(order.net,212500);
  await assert.rejects(len.act('u_other',false,id,{action:'chat',text:'secret'}));
  await len.act('u_artist',false,id,{action:'chat',text:'Đang móc tai'});
  assert.equal((await len.detail('u_client',id)).messages[0].author,'Thợ');
  await assert.rejects(len.act('u_client',false,id,{action:'cancel'}));
  await len.act('u_artist',false,id,{action:'proof'},photo);
  await len.act('u_client',false,id,{action:'revise',note:'Sửa tai'});
  await len.act('u_artist',false,id,{action:'proof'},photo);
  await len.act('u_client',false,id,{action:'approve'});
  await len.act('u_artist',false,id,{action:'ship',tracking:'T123'});
  await len.act('u_client',false,id,{action:'complete'});
  const settle={action:'settle',reference:'T456'};
  await assert.rejects(len.act('u_artist',false,id,settle));
  await len.act(undefined,true,id,settle);
  await assert.rejects(len.act(undefined,true,id,settle));
  assert.equal((await len.dashboard()).orders[0].status,'settled');
});
test('Credit purchases never credit game wallets or repeat, late transfers require review', async()=>{
  const {len,bank,db}=await fixture();
  const bill=await len.buy('u_client',5);
  assert.equal(bill.amount,20000);
  assert.equal((await bank.receive(payload(bill.code,1,20000))).result,'len_credits');
  assert.equal((await bank.receive(payload(bill.code,2,20000))).result,'len_review');
  assert.equal((await len.info('u_client')).user.credits,6);
  assert.equal(db.list('game_wallets').docs.length,0);
  const id=await waiting(len);
  await len.act('u_client',false,id,{action:'cancel'});
  assert.equal((await bank.receive(payload(id,3))).result,'len_review');
});
test('Importing a finished design is private and independent of API credits',async()=>{
  const {len}=await fixture();
  const d=await len.importDesign('u_client',custom,photo);
  assert.equal((await len.info('u_client')).user.credits,1);
  assert.equal((await len.designs('u_client'))[0].id,d.id);
  await assert.rejects(len.image('u_other',d.id,false,'private'));
  await assert.rejects(len.importDesign('u_other',custom,Buffer.from('bad')));
  await assert.rejects(len.importDesign(null,custom,photo));
  await assert.rejects(len.localPreview(custom,photo),/Chưa cài/);
  assert.equal((await len.info(null,false,true)).localAI,false);
});
test('Unknown names are reported before sign-up and accents in names are ignored',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'len-auth-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const len=createLenService({env:{LEN_LOCAL_AI:'false'},file:path.join(dir,'local.json')});
  const password='test-only-password';
  assert.equal(await len.auth({name:'Lộc  Đan',password},false),null);
  const uid=await len.auth({name:'Lộc  Đan',password},true);
  assert.equal(uid,'u_locdan');
  assert.equal((await len.info(uid,false,true)).user.name,'Lộc Đan');
  assert.equal(await len.auth({name:'LOC dan',password},false),uid);
  await assert.rejects(len.auth({name:'locdan',password},true),/đã có người dùng/);
  await assert.rejects(len.auth({name:'locdan',password:'wrong-password'},false),/mật khẩu chưa đúng/);
  await assert.rejects(len.auth({name:'<b>x</b>',password},true),/chữ cái/);
});
test('Single-process local preview survives restart, disables billing and OpenAI without keys',async t=>{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'len-test-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const create=()=>createLenService({env:{LEN_LOCAL_AI:'false'},file:path.join(dir,'local.json')});
  const input={name:'demo',password:'test-only-password'};
  const uid=await create().auth(input,true);
  const len=create();
  assert.equal((await len.info(uid,false,true)).localAI,false);
  await assert.rejects(len.localPreview(custom,photo),/Chưa cài/);
  assert.equal(await len.auth(input,false),uid);
  await assert.rejects(len.auth({...input,password:'wrongpassword'},false));
  await assert.rejects(len.buy(uid,1));
  await assert.rejects(len.createDesign(uid,custom,photo));
  await len.createOrder(uid,request);
  assert.equal((await create().orders(uid)).length,1);
});
