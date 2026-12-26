// Exercise building, five rounds, all three skills and delayed table play.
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
 const cell=async(tab,x,y)=>tab.evaluate(([x,y])=>{const box=document.querySelector('#traps-stage canvas').getBoundingClientRect(),R=TeaTrapsRules,scale=Math.max(.2,Math.min((box.width-24)/(R.W*R.T),(box.height-112)/342,1.85));return[box.left+(box.width-R.W*R.T*scale)/2+(x+.5)*R.T*scale,box.top+box.height-(box.height<=500?87:110)-415*scale+(y+.5)*R.T*scale]},[x,y]);
 const watch=async tab=>tab.evaluate(()=>{const make=TeaTrapsScene;window.TeaTrapsScene=canvas=>{const scene=make(canvas),frame=scene.frame;scene.frame=args=>{window.__traps=args;frame(args)};return scene;};});
 try{
   const a=await player('Mơ','t5-3'),tab=a.tab,stage=tab.locator('#traps-stage');await watch(tab);await tab.setViewportSize({width:667,height:375});await open(a,'traps');
   const choose=async character=>{await stage.locator('.arcade-panel[data-kind=choose]').waitFor();await stage.locator('button[data-character='+character+']').click();await stage.getByRole('button',{name:'Sẵn sàng',exact:true}).click();await stage.locator('.traps-piece:enabled').first().waitFor({timeout:8000});};
   const placeBridge=async x=>{await stage.locator('.traps-piece[data-kind=bridge]').click();await tab.mouse.click(...await cell(tab,x,11));await stage.locator('.traps-jump:enabled').waitFor({timeout:10000});};
   const quit=async()=>{await stage.locator('.arcade-tools button').last().click();await stage.locator('.arcade-tools button').last().click();await stage.locator('.arcade-panel[data-kind=start]').waitFor();};
   await stage.getByRole('button',{name:'Chơi một mình',exact:true}).click();await choose('mochi');
   await tab.screenshot({path:'E:/blogger/output/traps-build.png'});await placeBridge(6);
   await tab.keyboard.press('Space');await tab.waitForFunction(()=>!window.__traps.run.players[0].grounded);await tab.keyboard.press('KeyE');await tab.waitForFunction(()=>window.__traps.run.players[0].airUsed);
   checks.push('visible build palette, one bridge placement and Mochi airborne jump');
   await tab.screenshot({path:'E:/blogger/output/traps-race-small.png'});
   need(await tab.evaluate(()=>[...document.querySelectorAll('#traps-stage .traps-controls button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight})),'small-screen controls overflow');
   const saved=tab.waitForResponse(r=>r.url().includes('/api/tea/traps/')&&r.url().endsWith('/finish')&&r.status()===200,{timeout:220000});
   await tab.evaluate(()=>{window.__drive=setInterval(()=>{
     const run=window.__traps?.run,p=run?.players[0],stage=document.querySelector('#traps-stage');if(!run||run.out)return;
     const key=(type,code)=>document.body.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true}));
     if(run.phase==='build'&&!p.placed){stage.querySelector('.traps-pass')?.click();window.__driveRound=0;}
     if(run.phase!=='race'||!p.alive||p.finished)return;
     if(window.__driveRound!==run.round){key('keyup','KeyD');key('keydown','KeyD');window.__driveRound=run.round;}
     const blocks=[...TeaTrapsRules.BASE,...run.objects.filter(o=>!o.broken&&['bridge','crate','spring'].includes(o.kind))];
     const floor=blocks.some(b=>p.x+28>=b.x&&p.x+28<=b.x+b.w&&b.y>=p.y-2&&b.y<=p.y+12),danger=run.objects.some(o=>!o.broken&&o.x>p.x-8&&o.x<p.x+55&&o.y<p.y&&o.y+o.h>p.y-55);
     if(p.grounded&&(!floor||danger)){key('keydown','Space');key('keyup','Space');}
     if(!p.grounded&&!p.airUsed&&p.vy>100){key('keydown','KeyE');key('keyup','KeyE');}
   },100);});
   await stage.locator('.arcade-panel[data-kind=result]').waitFor({timeout:220000});await tab.evaluate(()=>clearInterval(window.__drive));const response=await(await saved).json();need(Number.isFinite(response.result.score),'solo result was not replayed');
   checks.push('five full rounds, cumulative traps, results and server-verified solo score');await tab.screenshot({path:'E:/blogger/output/traps-result.png'});
   await stage.locator('.arcade-actions .primary').click();await choose('spin');await placeBridge(6);await tab.keyboard.press('KeyE');await tab.waitForFunction(()=>window.__traps.run.players[0].skillAt>window.__traps.run.now);await tab.waitForTimeout(180);need(await tab.evaluate(()=>window.__traps.run.players[0].x>100),'Spin dash did not move');checks.push('Spin horizontal dash and cooldown');await quit();
   await stage.getByRole('button',{name:'Chơi một mình',exact:true}).click();await choose('smash');await placeBridge(5);await tab.keyboard.down('KeyD');await tab.waitForFunction(()=>window.__traps.run.players[0].x>108);await tab.keyboard.up('KeyD');await tab.keyboard.press('KeyE');await tab.waitForFunction(()=>window.__traps.run.objects.some(o=>o.owner===0&&o.broken));checks.push('Smash breaks a forward bridge and keeps the change');await quit();
   const b=await player('Bún','t5-4',{slow:250});await watch(b.tab);await stage.getByRole('button',{name:'Rủ cả bàn',exact:true}).click();await b.tab.locator('#challenge-accept').click();await tab.locator('#invite-start:enabled').click();
   for(const[i,w]of[a,b].entries()){await w.tab.locator('#traps-stage .arcade-panel[data-kind=choose]').waitFor();await w.tab.locator('button[data-character='+(['spin','mochi'][i])+']').click();await w.tab.getByRole('button',{name:'Sẵn sàng',exact:true}).click();}
   await stage.locator('.traps-piece:enabled').first().waitFor();await stage.locator('.traps-piece[data-kind=bridge]').click();await tab.mouse.click(...await cell(tab,6,11));await b.tab.locator('.traps-pass:enabled').click();
   await stage.locator('.traps-jump:enabled').waitFor({timeout:10000});await b.tab.locator('.traps-jump:enabled').waitFor({timeout:10000});await tab.keyboard.press('KeyE');
   const touch=await b.context.newCDPSession(b.tab),box=await b.tab.locator('.traps-jump').boundingBox();await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await b.tab.waitForTimeout(1000);const before=await state(a,'traps');need(before.run.objects.some(o=>o.owner===0&&o.kind==='bridge')&&before.run.players[0].skillAt>0,'table placements or skills not shared');
   await b.tab.screenshot({path:'E:/blogger/output/traps-table.png'});await b.tab.reload();await b.tab.locator('#traps-stage .traps-jump:enabled').waitFor({timeout:15000});need((await state(b,'traps')).id===before.id,'reload changed match');
   await b.context.request.delete(base+'/api/tea/traps',{headers:b.head});await stage.locator('.arcade-panel[data-kind=scores]').waitFor();checks.push('visible invitations, touch jump, delayed table play, reload and departure result');
   return{checks,errors};
 }catch(error){for(const[i,c]of contexts.entries())await c.pages()[0]?.screenshot({path:'E:/blogger/output/traps-failed-'+i+'.png'}).catch(()=>{});return{failed:error.message,checks,errors};}
 finally{for(const c of contexts){if(c.teaHead)await c.request.delete(base+'/api/tea/seat',{headers:c.teaHead}).catch(()=>{});await c.close().catch(()=>{});}if(browser!==own)await browser.close();}
}
