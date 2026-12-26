// Exercise the redesigned arena through mouse, keyboard and two real table screens.
async(page)=>{
 const base='http://127.0.0.1:3101',own=page.context().browser(),browser=await own.browserType().launch({headless:true,channel:'chrome',args:['--use-angle=d3d11','--enable-gpu']}).catch(()=>own),checks=[],errors=[],contexts=[],out=name=>'E:/blogger/output/stones-controls-'+name+'.png';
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
   const a=await player('Mơ','t5-3'),tab=a.tab,stage=tab.locator('#stones-stage');
   await tab.evaluate(()=>{const make=TeaStonesScene;window.TeaStonesScene=Object.assign(canvas=>{const scene=make(canvas),frame=scene.frame;scene.frame=args=>{window.__arena=args;frame(args)};return scene;},make);});
   await tab.setViewportSize({width:667,height:375});await open(a,'stones');
   await stage.getByRole('button',{name:'Chơi một mình',exact:true}).click();
   await stage.locator('[data-character=mochi]').click();await stage.getByRole('button',{name:'Sẵn sàng',exact:true}).click();
   await stage.locator('.stones-charge:enabled').waitFor({timeout:10000});
   need(await tab.evaluate(()=>window.__arena.run.v===2),'arena mode missing');
   await stage.getByRole('button',{name:'Bước sang trái (A)',exact:true}).click();
   need(await tab.evaluate(()=>window.__arena.run.x[0]===92),'step did not change position');
   await stage.locator('.stones-shield').click();
   need(await stage.locator('.stones-shield').getAttribute('aria-pressed')==='true','shield not visible');
   need(await stage.locator('.stones-ultimate').isDisabled(),'ultimate must require energy');
   checks.push('one step per turn, visible shield and energy trade-off');
   const turn=await tab.evaluate(()=>window.__arena.run.turn);
   await tab.mouse.move(...await spot(tab,390,100));await tab.mouse.down();
   await tab.waitForFunction(()=>+document.querySelector('.stones-precision input[aria-label="Lực"]').value===100);
   await tab.keyboard.press('Escape');await tab.mouse.up();
   need(await tab.evaluate(t=>window.__arena.run.turn===t,turn),'Escape did not cancel full charge');
   checks.push('charging caps at 100%, Escape cancels without consuming a turn');
   await tab.mouse.move(...await spot(tab,390,100));await tab.mouse.down();
   await tab.waitForFunction(()=>+document.querySelector('.stones-precision input[aria-label="Lực"]').value>=70);
   need(await tab.evaluate(t=>window.__arena.run.turn===t,turn),'holding fired early');await tab.mouse.up();
   await tab.waitForFunction(t=>window.__arena.run.turn>t,turn);
   await stage.locator('.stones-charge:enabled').waitFor({timeout:12000});
   need(await tab.evaluate(()=>window.__arena.run.turn===2),'one release must fire exactly once');
   await tab.screenshot({path:out('arena-small')});checks.push('mouse aiming and charge remain simple on small landscape');
   for(let n=0;n<3&&await stage.locator('.stones-ultimate').isDisabled();n++){
     await stage.locator('.stones-normal').click();await tab.keyboard.down('Space');
     await tab.waitForFunction(()=>+document.querySelector('.stones-precision input[aria-label="Lực"]').value>=70);await tab.keyboard.up('Space');
     await stage.locator('.stones-charge:enabled').waitFor({timeout:12000});
   }
   need(!await stage.locator('.stones-ultimate').isDisabled(),'normal throws did not earn ultimate');
   await stage.locator('.stones-ultimate').click();await stage.locator('.stones-charge').click();
   await tab.waitForFunction(()=>window.__arena.shot?.kind==='nova');await tab.screenshot({path:out('arena-ultimate')});
   checks.push('normal throws earn energy, then Supernova consumes it');
   await a.context.request.delete(base+'/api/tea/stones',{headers:a.head});
   const b=await player('Bún','t5-4',{slow:250});
   const invitation=await a.context.request.post(base+'/api/tea/game-invites',{headers:a.head,data:{key:'stones'}});
   need(invitation.ok(),'invitation failed');const {invite}=await invitation.json();
   await b.context.request.post(base+'/api/tea/game-invites/'+invite.id+'/respond',{headers:b.head,data:{accepted:true}});
   await a.context.request.post(base+'/api/tea/game-invites/'+invite.id+'/start',{headers:a.head,data:{}});
   for(const w of[a,b])await w.tab.locator('#stones-stage .arcade-panel[data-kind=choose]').waitFor();
   for(const [i,w] of[a,b].entries()){await w.tab.locator('[data-character='+(['spin','smash'][i])+']').click();await w.tab.getByRole('button',{name:'Sẵn sàng',exact:true}).click();}
   await stage.locator('.stones-charge:enabled').waitFor();
   await stage.getByRole('button',{name:'Bước sang phải (D)',exact:true}).click();
   await stage.locator('.stones-shield:enabled').waitFor();await stage.locator('.stones-shield').click();await stage.locator('.stones-charge:enabled').waitFor();
   const moved=await state(a,'stones');need(moved.run.x[0]===222&&moved.run.guard[0]&&moved.run.energy[0]===25,'table tactical actions not judged');
   await stage.locator('.stones-charge').click();await b.tab.locator('.stones-charge:enabled').waitFor({timeout:12000});
   await b.tab.locator('.stones-special').click();
   const touch=await b.context.newCDPSession(b.tab),finger=await spot(b.tab,550,64);
   await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:finger[0],y:finger[1]}]});
   await b.tab.waitForFunction(()=>+document.querySelector('.stones-precision input[aria-label="Lực"]').value>=70);
   await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await stage.locator('.stones-charge:enabled').waitFor({timeout:12000});
   const left=await state(a,'stones'),right=await state(b,'stones');need(JSON.stringify(left.run)===JSON.stringify(right.run),'two screens disagree');
   need(left.run.turn===2&&!left.run.guard[0],'shield was not consumed by next attack');
   await tab.screenshot({path:out('arena-table')});checks.push('server-authoritative movement, shield, energy and shots with 500 ms round-trip latency');
   await b.context.request.delete(base+'/api/tea/stones',{headers:b.head});await stage.locator('.arcade-panel[data-kind=scores]').waitFor();
   return{checks,errors};
 }catch(error){for(const[i,c]of contexts.entries())await c.pages()[0]?.screenshot({path:out('arena-failed-'+i)}).catch(()=>{});return{failed:error.message,checks,errors};}
 finally{for(const c of contexts){if(c.teaHead)await c.request.delete(base+'/api/tea/seat',{headers:c.teaHead}).catch(()=>{});await c.close().catch(()=>{});}if(browser!==own)await browser.close();}
}
