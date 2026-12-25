// Exercise table invitations through visible controls, including a friend arriving after opening a game.
async(page)=>{
 const base='http://127.0.0.1:3101',own=page.context().browser(),browser=await own.browserType().launch({headless:true,channel:'chrome',args:['--use-angle=d3d11','--enable-gpu']}).catch(()=>own),checks=[],errors=[],contexts=[],out=name=>'E:/blogger/output/stones-controls-'+name+'.png';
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
 const spot=async(tab,x,y)=>tab.evaluate(([x,y])=>{
   const box=document.querySelector('#stones-stage canvas').getBoundingClientRect(),bottom=document.querySelector('.stones-controls').offsetHeight+12;
   const room=Math.max(box.height-bottom,160),scale=Math.min(box.width/960,room/430);
   return[box.left+(box.width-960*scale)/2+x*scale,box.top+Math.max(0,(room-430*scale)/2)+y*scale];
 },[x,y]);
 try{
   const a=await player('Mơ','t5-3'),tab=a.tab;
   await tab.evaluate(()=>{window.__shots=[];const shoot=TeaStonesRules.shoot;TeaStonesRules.shoot=(run,...args)=>{const shot=shoot(run,...args);if(shot)window.__shots.push({side:shot.side,angle:shot.angle,power:shot.power,kind:shot.kind,skill:shot.skill});return shot;};});
   await tab.setViewportSize({width:667,height:375});await open(a,'stones');
   const stage=tab.locator('#stones-stage');
   await stage.getByRole('button',{name:'Chơi một mình',exact:true}).click();
   await stage.locator('[data-character=spin]').click();await stage.getByRole('button',{name:'Sẵn sàng',exact:true}).click();
   await stage.locator('.stones-charge:enabled').waitFor({timeout:10000});
   const at=await spot(tab,410,64);await tab.mouse.move(...at);
   await tab.waitForFunction(()=>document.querySelector('.stones-angle-read').textContent.includes('45°'));
   await tab.mouse.down();
   await tab.waitForFunction(()=>+document.querySelector('.stones-precision input[aria-label="Lực"]').value>=70);
   need(await tab.evaluate(()=>window.__shots.length===0),'holding must not throw');
   await tab.screenshot({path:out('charging-small')});await tab.mouse.up();
   await tab.waitForFunction(()=>window.__shots.length>=1);
   let first=await tab.evaluate(()=>window.__shots[0]);need(first.side===0&&first.angle===45&&first.power>=70,'pointer aim or charge failed');
   await stage.locator('.stones-charge:enabled').waitFor({timeout:12000});
   need(await tab.evaluate(()=>window.__shots.filter(s=>s.side===0).length===1),'one release fired twice');checks.push('mouse aims, charges while held and fires exactly once on release');
   await tab.keyboard.press('Digit3');need(await stage.locator('[data-slot="3"]').getAttribute('aria-pressed')==='true','ultimate hotkey');
   await tab.setViewportSize({width:1280,height:800});const target=await spot(tab,410,64);await tab.mouse.move(...target);
   await tab.mouse.down();await tab.waitForFunction(()=>+document.querySelector('.stones-precision input[aria-label="Lực"]').value>40);await tab.keyboard.press('Escape');await tab.mouse.up();
   need(await tab.evaluate(()=>window.__shots.filter(s=>s.side===0).length===1),'Escape did not cancel');
   await tab.mouse.down();await tab.waitForFunction(()=>+document.querySelector('.stones-precision input[aria-label="Lực"]').value===100);await tab.mouse.up();
   await tab.waitForFunction(()=>window.__shots.some(s=>s.kind==='vortex'));
   await stage.locator('.stones-cast:not([hidden])').waitFor();await tab.screenshot({path:out('vortex')});
   await stage.locator('.stones-charge:enabled').waitFor({timeout:12000});
   need(await stage.locator('[data-slot="3"]').isDisabled(),'ultimate cooldown missing');checks.push('ultimate selection, Escape cancellation, full power, effect and cooldown');
   await tab.keyboard.press('Digit1');await tab.keyboard.down('Space');
   await tab.waitForFunction(()=>document.querySelector('.stones-controls').classList.contains('charging'));
   await tab.keyboard.up('Space');
   await tab.waitForFunction(()=>window.__shots.filter(s=>s.side===0).length===3);
   checks.push('Space holds and releases a throw');
   // Test touch in an independent screen at the other chair, then invite that player.
   const b=await player('Bún','t5-4',{slow:250});
   await tab.context().request.delete(base+'/api/tea/stones',{headers:a.head});
   await stage.locator('.arcade-tools button').last().click();await stage.locator('.arcade-tools button').last().click();
   await stage.locator('.arcade-panel[data-kind=start]').waitFor();
   await stage.getByRole('button',{name:'Rủ cả bàn',exact:true}).click();await b.tab.locator('#challenge-accept').click();await tab.locator('#invite-start:enabled').click();
   for(const w of[a,b])await w.tab.locator('#stones-stage .arcade-panel[data-kind=choose]').waitFor();
   await tab.locator('[data-character=mochi]').click();await tab.getByRole('button',{name:'Sẵn sàng',exact:true}).click();
   await b.tab.locator('[data-character=smash]').click();await b.tab.getByRole('button',{name:'Sẵn sàng',exact:true}).click();
   await tab.locator('.stones-charge:enabled').waitFor();await tab.locator('[data-slot="3"]').click();
   await tab.mouse.move(...await spot(tab,410,64));await tab.mouse.down();await tab.waitForFunction(()=>+document.querySelector('.stones-precision input[aria-label="Lực"]').value>=85);await tab.mouse.up();
   await b.tab.locator('.stones-charge:enabled').waitFor({timeout:12000});
   await b.tab.locator('[data-slot="3"]').click();
   const touch=await b.context.newCDPSession(b.tab),finger=await spot(b.tab,550,64);
   await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:finger[0],y:finger[1]}]});
   await b.tab.waitForFunction(()=>+document.querySelector('.stones-precision input[aria-label="Lực"]').value===100);
   await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await tab.locator('.stones-charge:enabled').waitFor({timeout:12000});
   const row=await state(a,'stones');need(row.run.turn===2&&row.run.ultCool.join(',')==='4,4','new skills not shared correctly');checks.push('new specials are server-judged on both table screens');
   return{checks,errors};
 }catch(error){for(const[i,c]of contexts.entries())await c.pages()[0]?.screenshot({path:out('failed-'+i)}).catch(()=>{});return{failed:error.message,checks,errors};}
 finally{for(const c of contexts)await c.close().catch(()=>{});if(browser!==own)await browser.close();}
}
