// Exercise table invitations through visible controls, including a friend arriving after opening a game.
async(page)=>{
 const base='http://127.0.0.1:3101',own=page.context().browser(),browser=await own.browserType().launch({headless:true,channel:'chrome',args:['--use-angle=d3d11','--enable-gpu']}).catch(()=>own),checks=[],errors=[],contexts=[],out=name=>'E:/blogger/output/table-multiplayer-'+name+'.png';
 const need=(value,label)=>{if(!value)throw Error(label);};
 const player=async(nickname,chair,{slow=0,view={width:844,height:390}}={})=>{
  const context=await browser.newContext({viewport:view,serviceWorkers:'block',hasTouch:Boolean(slow),isMobile:Boolean(slow)});contexts.push(context);
  const wallet=await(await context.request.post(base+'/api/game/wallets',{data:{}})).json(),head={'X-Wallet-Token':wallet.token};
  await context.request.put(base+'/api/tea/profile',{headers:head,data:{nickname,language:'vi'}});
  const tab=await context.newPage();tab.on('crash',()=>errors.push(nickname+': the page crashed'));
  tab.on('pageerror',e=>errors.push(nickname+': '+e.message));tab.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(nickname+' console: '+m.text());});
  tab.on('response',r=>{if(r.status()>=400&&r.url().includes('/assets/'))errors.push(r.status()+' '+r.url());});
  await tab.addInitScript(([token,ms])=>{
   localStorage.setItem('locly-game-wallet',token);localStorage.setItem('locly-tea-language','vi');
   if(ms){const post=WebSocket.prototype.send,own=Object.getOwnPropertyDescriptor(WebSocket.prototype,'onmessage');WebSocket.prototype.send=function(data){setTimeout(()=>{if(this.readyState===1)post.call(this,data);},ms);};Object.defineProperty(WebSocket.prototype,'onmessage',{configurable:true,get(){return own.get.call(this);},set(run){let free=0;own.set.call(this,run&&(event=>{const now=performance.now();free=Math.max(free+.1,now+ms+Math.random()*50);setTimeout(()=>run.call(this,event),free-now);}));}});}
  },[wallet.token,slow]);
  await tab.goto(base+'/tra-da');
  await tab.waitForFunction(()=>Boolean(document.querySelector('#cafe-canvas').dataset.playerX)&&document.querySelector('#connection-dot').classList.contains('live'),null,{timeout:20000});
  const goal=({'t5-1':[110,389],'t5-2':[172,445],'t5-3':[110,501],'t5-4':[48,445]})[chair];let seat;
  for(let n=0;n<60;n++){
   seat=await context.request.post(base+'/api/tea/seats/'+chair,{headers:head,data:{}});if(seat.ok())break;
   const[x,y]=await tab.evaluate(()=>{const d=document.querySelector('#cafe-canvas').dataset;return[+d.playerX,+d.playerY];}),dx=goal[0]-x,dy=goal[1]-y;
   // Now and then a step to the side, to get round a table that is in the way.
   const key=n%5===4?(Math.abs(dx)>Math.abs(dy)?(n%2?'w':'s'):(n%2?'a':'d')):Math.abs(dx)>Math.abs(dy)?(dx>0?'d':'a'):(dy>0?'s':'w');await tab.keyboard.down(key);await tab.waitForTimeout(160);await tab.keyboard.up(key);await tab.waitForTimeout(60);
  }
  if(!seat.ok())throw Error('Could not sit at '+chair+': '+await seat.text());
  await tab.waitForFunction(()=>!document.querySelector('.menu-item').disabled);
  return{tab,context,head,state:async()=>(await(await context.request.get(base+'/api/tea/chopsticks',{headers:head})).json()).chopsticks};
 };
 const open=async(who,key)=>{if(!await who.tab.locator('.hub-tile[data-tile='+key+']').isVisible())await who.tab.locator('#context-button').click();await who.tab.locator('.hub-tile[data-tile='+key+']').click();};
 const state=async(who,key)=>(await(await who.context.request.get(base+'/api/tea/'+key,{headers:who.head})).json())[key];
 const finish=async(a,b,key)=>{
   await a.context.request.delete(base+'/api/tea/'+key,{headers:a.head});
   for(const who of [a,b]) {
     const scores=who.tab.locator('#'+key+'-stage .arcade-panel[data-kind=scores]');
     await scores.waitFor({timeout:16000});
     await scores.locator('.arcade-actions button').first().click();
   }
 };
 try {
   const a=await player('Mơ','t5-3');
   await open(a,'nuts');
   const start=a.tab.locator('#nuts-stage .arcade-panel[data-kind=start]');
   await start.getByRole('button',{name:'Rủ cả bàn',exact:true}).waitFor();
   need(await start.locator('.arcade-table-hint').isVisible(),'same-table instructions missing');
   await start.getByRole('button',{name:'Rủ cả bàn',exact:true}).click();
   need(await start.isVisible(),'asking without a mate should keep the start screen open');
   await start.screenshot({path:out('where-to-invite')});
   const b=await player('Bún','t5-4',{slow:250});
   await start.getByRole('button',{name:'Rủ cả bàn',exact:true}).waitFor({timeout:4000});
   need(await start.locator('.primary').innerText()==='Rủ cả bàn','table play is the main choice');
   need(await start.locator('.arcade-table-hint').isHidden(),'waiting hint stayed after a friend sat down');
   await start.screenshot({path:out('ready-to-invite')});
   checks.push('a friend arriving makes table play available without reopening');
   for(const key of ['nuts','chopsticks','downhill','tofu']) {
     if(key!=='nuts')await open(a,key);
     await a.tab.locator('#'+key+'-stage').getByRole('button',{name:'Rủ cả bàn',exact:true}).click();
     const popup=b.tab.locator('#challenge-dialog[open]');
     await popup.waitFor({timeout:5000});
     await a.tab.locator('#invite-card').screenshot({path:out(key+'-inviting')});
     need(await a.tab.locator('#invite-start').isDisabled(),'start should wait for consent');
     await popup.getByRole('button',{name:'Chơi luôn',exact:true}).click();
     await a.tab.locator('#invite-start:enabled').waitFor({timeout:5000});
     await a.tab.locator('#invite-start').click();
     for(const who of [a,b]) {
       await who.tab.locator('#'+key+'-stage:not([hidden])').waitFor();
       await who.tab.locator('#'+key+'-stage .arcade-panel[hidden]').waitFor({state:'attached',timeout:12000});
     }
     const sa=await state(a,key),sb=await state(b,key);
     need(sa?.status==='active' && sa.id===sb.id && sa.players.length===2,'not in the same two-player game');
     need((await sa.players.map(p=>p.name).sort().join(','))==='Bún,Mơ','wrong players');
     await b.tab.locator('#'+key+'-stage').screenshot({path:out(key+'-together')});
     checks.push(key+' invite, accept, host starts, both share one game');
     await finish(a,b,key);
   }
   // Four invitations use the per-guest allowance. Advance the fixture's clock
   // before the next journey instead of changing the application's rate limit.
   await a.context.request.post(base+'/__test/tea/advance',{data:{ms:31000}});
   const c=await player('Chè','t5-2');
   await open(a,'downhill');
   await a.tab.locator('#downhill-stage').getByRole('button',{name:'Rủ cả bàn',exact:true}).click();
   await a.tab.locator('#pick-dialog[open]').waitFor();
   need(await a.tab.locator('#pick-list input:checked').count()===2,'all tablemates selected');
   await a.tab.locator('#pick-send').click();
   for(const who of [b,c])await who.tab.locator('#challenge-accept').click();
   await a.tab.waitForFunction(()=>document.querySelectorAll('#invite-card li[data-status=accepted]').length===2);
   await a.tab.locator('#invite-start:enabled').click();
   for(const who of [a,b,c]) {
     await who.tab.locator('#downhill-stage .arcade-panel[hidden]').waitFor({state:'attached'});
     const row=await state(who,'downhill');
     need(row?.status==='active' && row.players.length===3 && row.teams.length===2,'three riders not sharing a race');
   }
   checks.push('three tablemates choose, accept and race as a pair plus a sleepy passenger');
   await a.context.request.delete(base+'/api/tea/downhill',{headers:a.head});
   await b.context.request.delete(base+'/api/tea/downhill',{headers:b.head});
   for(const who of [a,b,c]) {
     const scores=who.tab.locator('#downhill-stage .arcade-panel[data-kind=scores]');
     await scores.waitFor({timeout:10000});
     await scores.locator('.arcade-actions button').first().click();
   }
   await open(a,'lift');
   await a.tab.locator('#lift-stage .lift-panel[data-kind=start]').waitFor();
   await a.tab.locator('#lift-stage .lift-actions .primary').click();
   await a.tab.locator('#pick-dialog[open]').waitFor();
   await a.tab.locator('#pick-send').click();
   for(const who of [b,c])await who.tab.locator('#challenge-accept').click();
   await a.tab.waitForFunction(()=>document.querySelectorAll('#invite-card li[data-status=accepted]').length===2);
   await a.tab.locator('#invite-start:enabled').click();
   for(const who of [a,b,c]) {
     await who.tab.locator('#lift-stage:not([hidden])').waitFor();
     const row=await state(who,'lift');need(row?.status==='active' && row.players.length===3,'three guests not in the same lift');
   }
   checks.push('three tablemates invited into one lift');
   return {checks,errors};
 } catch(error) {
   for(const [i,c] of contexts.entries()) await c.pages()[0]?.screenshot({path:out('failed-'+i)}).catch(()=>{});
   return {failed:error.message,checks,errors};
 } finally {
   for(const c of contexts)await c.close().catch(()=>{});
   if(browser!==own)await browser.close();
 }
}
