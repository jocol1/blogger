// Charge shots, skill effects, replay scoring and a delayed opponent.
async(page)=>{
 const base='http://127.0.0.1:3101',own=page.context().browser(),browser=await own.browserType().launch({headless:true,channel:'chrome',args:['--use-angle=d3d11','--enable-gpu']}).catch(()=>own),checks=[],errors=[],contexts=[],out=name=>'E:/blogger/output/puff-'+name+'.png';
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

   const a=await player('Khoai','t5-3',{view:{width:667,height:375}}),tab=a.tab,stage=tab.locator('#puff-stage');
   await tab.evaluate(()=>{
     const create=TeaPuffScene;window.TeaPuffScene=canvas=>{
       const scene=create(canvas),render=scene.frame;
       scene.frame=args=>{window.__puff=args;render(args);};return scene;
     };
   });
   const choose=async(who,hero)=>{
     const root=who.tab.locator('#puff-stage');
     await root.locator('button[data-character='+hero+']').click();
     await root.getByRole('button',{name:'Sẵn sàng',exact:true}).click();
   };
   const ready=stage.locator('.puff-meter:enabled');
   const solo=stage.getByRole('button',{name:'Chơi một mình',exact:true});
   await open(a,'puff');await tab.waitForTimeout(400);await tab.screenshot({path:out('start')});
   await solo.click();await stage.locator('.puff-character').first().waitFor();
   await tab.waitForTimeout(400);await tab.screenshot({path:out('choose')});await choose(a,'smash');await ready.waitFor({timeout:10000});
   await tab.waitForFunction(()=>window.__puff?.run?.now>0,null,{timeout:6000});
   await tab.screenshot({path:out('live')});
   const saved=tab.waitForResponse(r=>r.url().includes('/api/tea/puff/')&&r.url().endsWith('/finish'),{timeout:130000});
   await tab.mouse.move(435,200);await tab.mouse.down();
   await tab.waitForFunction(()=>window.__puff.hold>=700,null,{timeout:3500});
   await tab.screenshot({path:out('aim')});await tab.mouse.up();
   await tab.waitForFunction(()=>window.__puff.run.events.some(e=>e.i===0&&e.type==='jet'),null,{timeout:3500});
   await tab.waitForTimeout(150);await tab.screenshot({path:out('jet')});
   await stage.locator('.puff-skill:enabled').waitFor();await tab.keyboard.press('KeyE');
   await tab.waitForFunction(()=>window.__puff.run.players[0].skillAt>0);
   checks.push('mouse hold and release, Smash cannon and cooldown');
   await tab.setViewportSize({width:1280,height:720});
   await tab.waitForTimeout(800);await tab.screenshot({path:out('desktop')});
   for(let k=0;k<4;k++){
     await ready.waitFor();await tab.keyboard.down('Space');await tab.waitForTimeout(2400);await tab.keyboard.up('Space');
     if(await tab.evaluate(()=>window.__puff.run.players[0].over>0))break;
   }
   need(await tab.evaluate(()=>window.__puff.run.players[0].over>0),'no overcharge');
   await tab.setViewportSize({width:568,height:320});await tab.waitForTimeout(400);await tab.screenshot({path:out('small')});
   await tab.waitForFunction(()=>window.__puff.run.now>=47000,null,{timeout:90000});
   await tab.screenshot({path:out('shrink')});
   const response=await saved;need(response.ok(),'replay rejected '+response.status());
   const result=(await response.json()).result;need(Number.isFinite(result.score),'missing solo score');
   await stage.locator('[data-kind=result]').waitFor();await tab.waitForTimeout(300);await tab.screenshot({path:out('result')});
   checks.push('keyboard overcharge, late shrink, results and verified full solo run');
   await stage.locator('.arcade-actions button').first().click();
   await tab.setViewportSize({width:844,height:390});
   const b=await player('Mít','t5-4',{slow:250});
   await open(a,'puff');await stage.getByRole('button',{name:'Rủ cả bàn',exact:true}).click();
   await b.tab.locator('#challenge-accept').click();await tab.locator('#invite-start:enabled').click();
   await choose(a,'spin');await choose(b,'mochi');
   await ready.waitFor();const touch=b.tab.locator('#puff-stage');await touch.locator('.puff-skill:enabled').tap();
   await b.tab.waitForTimeout(700);const g=await state(a,'puff');
   need(g.run.mines.length===1,'Mochi mine missing');
   await touch.locator('.puff-meter:enabled').waitFor();
   await b.tab.touchscreen.tap(220,183);
   await b.tab.waitForTimeout(650);
   const tap=await state(a,'puff');
   need(tap.run.players[1].seq>=3&&tap.run.events.some(e=>e.type==='jet'&&e.i===1),'touch release not received');
   await tab.keyboard.press('KeyE');
   await tab.waitForTimeout(950);
   const after=await state(a,'puff');
   need(after.run.players[0].skillAt>0&&after.run.players[1].seq>=3,'missing Spin or touch input');
   await b.tab.screenshot({path:out('table')});await b.tab.reload();
   await touch.locator('.puff-meter:enabled').waitFor({timeout:15000});
   need((await state(b,'puff')).id===g.id,'reload changed game');
   await b.context.request.delete(base+'/api/tea/puff',{headers:b.head});
   await stage.locator('[data-kind=scores]').waitFor();
   checks.push('table invitation, touch, Spin, Mochi, reconnect and forfeit');
   return{checks,errors};
 }catch(error){for(const[i,c]of contexts.entries())await c.pages()[0]?.screenshot({path:out('failed-'+i)}).catch(()=>{});return{failed:error.message,checks,errors};}
 finally{for(const c of contexts){if(c.teaHead)await c.request.delete(base+'/api/tea/seat',{headers:c.teaHead}).catch(()=>{});await c.close().catch(()=>{});}if(browser!==own)await browser.close();}
}
