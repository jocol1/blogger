// Solo chain reactions and a shared volley with a delayed touch player.
async(page)=>{
 const base='http://127.0.0.1:3101',own=page.context().browser(),browser=await own.browserType().launch({headless:true,channel:'chrome',args:['--use-angle=d3d11','--enable-gpu']}).catch(()=>own),checks=[],errors=[],contexts=[],out=name=>'E:/blogger/output/pearls-'+name+'.png';
 const need=(value,label)=>{if(!value)throw Error(label);};
 const player=async(nickname,chair,{slow=0,view={width:844,height:390}}={})=>{
  const context=await browser.newContext({viewport:view,serviceWorkers:'block',hasTouch:Boolean(slow),isMobile:Boolean(slow)});contexts.push(context);
  const wallet=await(await context.request.post(base+'/api/game/wallets',{data:{}})).json(),head={'X-Wallet-Token':wallet.token};
  context.teaHead=head;await context.request.put(base+'/api/tea/profile',{headers:head,data:{nickname,language:'vi'}});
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
  return{tab,context,head};
 };
 const open=async(who,key)=>{if(!await who.tab.locator('.hub-tile[data-tile='+key+']').isVisible())await who.tab.locator('#context-button').click();await who.tab.locator('.hub-tile[data-tile='+key+']').click();};
 const state=async(who,key)=>(await(await who.context.request.get(base+'/api/tea/'+key,{headers:who.head})).json())[key];

 try{
   const a=await player('Kem','t5-3',{view:{width:667,height:375}}),tab=a.tab,stage=tab.locator('#pearls-stage');
   await open(a,'pearls');
   const solo=stage.getByRole('button',{name:'Chơi một mình',exact:true});
   await solo.click();
   const ready=stage.locator('.pearls-fire:enabled');
   await ready.waitFor({timeout:6000});
   await tab.mouse.move(422,245);
   await tab.screenshot({path:out('aim')});
   need(await stage.locator('.pearls-hero').evaluateAll(cards=>cards.every(card=>{
     const r=card.getBoundingClientRect();return [...card.children].every(c=>c.getBoundingClientRect().bottom<=r.bottom);
   })),'hero buttons overflow');
   const saved=tab.waitForResponse(r=>r.url().includes('/api/tea/pearls/')&&r.url().endsWith('/finish'),{timeout:60000});
   for(let n=0;n<5;n++){
     await ready.waitFor({timeout:10000});
     const hero=['spin','smash','mochi','spin','smash'][n];
     await stage.locator('[data-hero='+hero+']').click();
     if(n===1)await tab.keyboard.press('Space');
     else if(n===2)await ready.click();
     else await tab.mouse.click(425,160+20*n);
     await stage.locator('.pearls-combo').waitFor({timeout:3000});
     if(n===0){await tab.waitForTimeout(1280);await tab.screenshot({path:out('pop')});}
     if(n===2)await tab.setViewportSize({width:768,height:432});
     if(n===3){
       await tab.waitForTimeout(1000);await tab.screenshot({path:out('tablet')});
       await tab.setViewportSize({width:1280,height:720});
     }
     if(n===4){
       await tab.waitForTimeout(1400);await tab.screenshot({path:out('desktop')});
     }
     if(n===4)need(await stage.locator('[data-hero=spin]').isDisabled(),'Spin had a third shot');
   }
   const reply=await saved;need(reply.ok(),'score rejected '+reply.status());
   const result=(await reply.json()).result;
   need(result.score>0&&result.peak>0,'missing result');
   await stage.getByText(result.score+' điểm',{exact:true}).first().waitFor();
   await tab.screenshot({path:out('result')});
   checks.push('five solo shots, three heroes, mouse and keyboard, verified score '+result.score);
   await stage.locator('.arcade-actions button').first().click();
   const b=await player('Bún','t5-4',{slow:250});
   await open(a,'pearls');
   await stage.getByRole('button',{name:'Rủ cả bàn',exact:true}).click();
   await b.tab.locator('#challenge-accept').click();await tab.locator('#invite-start:enabled').click();
   const touch=b.tab.locator('#pearls-stage');
   await touch.locator('.pearls-fire:enabled').waitFor();
   await touch.locator('[data-hero=mochi]').tap();
   await b.tab.touchscreen.tap(435,165);
   await stage.getByText(/Bún/).first().waitFor({timeout:4000});
   await b.tab.waitForTimeout(750);
   const snapshot=await state(a,'pearls');
   need(snapshot.players[1].ready&&!snapshot.players[1].shot,'tap missed or shot leaked');
   await ready.click();
   await touch.locator('.pearls-combo').waitFor();
   const volley=await state(b,'pearls');
   need(volley.phase==='fly'&&volley.players[1].shot.hero==='mochi','missing volley');
   await b.tab.screenshot({path:out('table')});
   await b.tab.reload();
   await touch.locator('.pearls-fire:enabled').waitFor({timeout:15000});
   const next=await state(b,'pearls');
   need(next.id===snapshot.id&&next.round===2&&next.players[1].score>0,'reload lost round');
   await b.context.request.delete(base+'/api/tea/pearls',{headers:b.head});
   await stage.locator('.arcade-panel[data-kind=scores]').waitFor();
   checks.push('invites, delayed touch input, hidden angles, simultaneous volley, reconnect, departure');
   return{checks,errors};
 }catch(error){for(const[i,c]of contexts.entries())await c.pages()[0]?.screenshot({path:out('failed-'+i)}).catch(()=>{});return{failed:error.message,checks,errors};}
 finally{for(const c of contexts){if(c.teaHead)await c.request.delete(base+'/api/tea/seat',{headers:c.teaHead}).catch(()=>{});await c.close().catch(()=>{});}if(browser!==own)await browser.close();}
}
