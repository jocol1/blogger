// "Đậu phụ né dao" in a real browser: a whole run by a pilot, a lost run, practice, and a table of two that swaps the knives.
// Run against a fresh loopback-only tests/preview.js (port 3101). Works with the Playwright MCP page.
async(page)=>{
 const base='http://127.0.0.1:3101',own=page.context().browser(),browser=await own.browserType().launch({headless:true,channel:'chrome',args:['--use-angle=d3d11','--enable-gpu']}).catch(()=>own),checks=[],errors=[],contexts=[],out=name=>'E:/blogger/output/tofu-'+name+'.png';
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
   const real=window.fetch;window.fetch=async(...args)=>{const reply=await real(...args);if(String(args[0]).endsWith('/api/tea/tofu')&&args[1]?.method==='POST')reply.clone().json().then(data=>{window.__run=data.run;});return reply;};
   window.__gaps=[];let last=0;const beat=at=>{if(last)window.__gaps.push(at-last);last=at;requestAnimationFrame(beat);};requestAnimationFrame(beat);
   // Looks over the scene's shoulder, and steers with the same pointer events a mouse would send.
   document.addEventListener('DOMContentLoaded',()=>{const make=window.TeaTofuScene;window.TeaTofuScene=canvas=>{const scene=make(canvas),frame=scene.frame;window.__scene=scene;window.__xs=[];scene.frame=state=>{window.__state=state;window.__pilot?.(state,canvas);frame(state);window.__xs.push([state.time,state.blocks.map(b=>b.x)]);if(window.__xs.length>9000)window.__xs.shift();};return scene;};});
   window.__steer=(canvas,cm)=>{const box=canvas.getBoundingClientRect(),y=box.top+box.height*.8;let a=box.left,b=box.right;for(let n=0;n<22;n++){const m=(a+b)/2;if(window.__scene.pick(m,y).x<cm)a=m;else b=m;}canvas.dispatchEvent(new PointerEvent('pointermove',{pointerId:1,pointerType:'mouse',clientX:(a+b)/2,clientY:y,bubbles:true}));};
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
  return{tab,context,head,state:async()=>(await(await context.request.get(base+'/api/tea/tofu',{headers:head})).json()).tofu};
 };
 const open=async who=>{await who.tab.locator('#context-button').click();await who.tab.locator('.hub-tile[data-tile=tofu]').waitFor();};
 const pilot=(tab,late=0)=>tab.evaluate(late=>{let at=null;window.__pilot=(state,canvas)=>{const beats=window.__run.beats,tick=state.progress/300*window.__run.end;let want=0;for(const beat of beats){if(beat.at-beat.warn+8+late>tick)break;want=beat.safe;}
   // Not before the blade that is coming has fallen.
   const next=beats.find(beat=>beat.at>tick),before=beats[beats.indexOf(next)-1];if(next)want=tick>=next.at-next.warn+8+late?next.safe:before?before.safe:0;if(want!==at){at=want;window.__steer(canvas,want);}};},late);
 const smooth=tab=>tab.evaluate(()=>{const g=[...window.__gaps].sort((a,b)=>a-b);return{frames:g.length,p50:+g[Math.floor(g.length*.5)].toFixed(1),p95:+g[Math.floor(g.length*.95)].toFixed(1),over50:g.filter(v=>v>50).length,over100:g.filter(v=>v>100).length};});
 const notes={};
 try{
  const a=await player('Đậu Mơ','t5-3');
  await open(a);await a.tab.screenshot({path:out('hub')});await a.tab.locator('.hub-tile[data-tile=tofu]').click();
  await a.tab.locator('#tofu-stage .arcade-panel[data-kind=start]').waitFor();await a.tab.waitForTimeout(900);await a.tab.screenshot({path:out('start')});checks.push('the lobby tile opens the start screen');
  // --- a whole run on a slow phone
  notes.gpu=await a.tab.evaluate(()=>{const g=document.createElement('canvas').getContext('webgl'),x=g.getExtension('WEBGL_debug_renderer_info');return x&&g.getParameter(x.UNMASKED_RENDERER_WEBGL);});
  const line=await a.context.newCDPSession(a.tab);await a.tab.locator('#tofu-stage .arcade-actions .primary').click();await a.tab.waitForFunction(()=>window.__run);await pilot(a.tab);
  await a.tab.waitForTimeout(3400);await line.send('Emulation.setCPUThrottlingRate',{rate:4});await a.tab.evaluate(()=>{window.__gaps.length=0;window.__xs.length=0;}); // the start screen has a block of its own
  for(const [name,progress] of [['chop',24],['cross',92],['scissors',150],['dark',205],['mince',272]]){await a.tab.waitForFunction(p=>window.__state.progress>p&&window.__state.marks.some(m=>m.next&&m.dt>-9&&m.dt<2),progress,{timeout:70000,polling:16});await a.tab.screenshot({path:out(name)});}
  await a.tab.waitForFunction(()=>window.__state.blocks[0].mood==='happy',null,{timeout:30000,polling:16});notes.smooth=await smooth(a.tab);
  await a.tab.waitForTimeout(900);await a.tab.screenshot({path:out('home')});await a.tab.locator('#tofu-stage .arcade-panel[data-kind=result]').waitFor();await a.tab.locator('#tofu-stage .arcade-new').waitFor({timeout:8000});await line.send('Emulation.setCPUThrottlingRate',{rate:1});
  await a.tab.waitForTimeout(400);await a.tab.screenshot({path:out('result-home')});need(await a.tab.locator('#tofu-stage .arcade-card[data-outcome=home]').count()===1,'the pilot did not get home');notes.home=await a.tab.locator('#tofu-stage .arcade-card h2').innerText();checks.push('a whole run is won, checked by the server and kept as a record');
  notes.jump=await a.tab.evaluate(()=>{let worst=0;const xs=window.__xs;for(let n=1;n<xs.length;n++){const dt=Math.min(.1,xs[n][0]-xs[n-1][0]);if(dt>0&&xs[n][1].length&&xs[n-1][1].length)worst=Math.max(worst,Math.abs(xs[n][1][0]-xs[n-1][1][0])-66*dt);}return worst;});need(notes.jump<1.6,'the block jumped '+notes.jump);
  // --- standing still
  await a.tab.evaluate(()=>{window.__pilot=null;window.__run=null;});await a.tab.locator('#tofu-stage .arcade-actions .primary').click();await a.tab.waitForFunction(()=>window.__run);await a.tab.waitForTimeout(400);
  await a.tab.waitForFunction(()=>window.__state.blocks[0]?.mood==='worried'||window.__state.blocks[0]?.mood==='panic',null,{timeout:60000,polling:16});await a.tab.waitForTimeout(150);await a.tab.screenshot({path:out('hit')});
  await a.tab.waitForFunction(()=>window.__state.pose==='laugh'&&window.__state.marks.length===0&&window.__state.blocks[0].mood==='cry',null,{timeout:60000,polling:16});await a.tab.waitForTimeout(500);await a.tab.screenshot({path:out('leap')});await a.tab.waitForTimeout(900);await a.tab.screenshot({path:out('fry')});
  await a.tab.locator('#tofu-stage .arcade-card[data-outcome=dead]').waitFor();await a.tab.waitForTimeout(500);await a.tab.screenshot({path:out('result-dead')});notes.dead=(await a.tab.locator('#tofu-stage .arcade-card').innerText()).slice(0,260);checks.push('standing still ends in the pan, and says why');
  await a.tab.locator('#tofu-stage .arcade-actions button').nth(1).click();await a.tab.waitForTimeout(3800);need(await a.tab.locator('#tofu-stage .arcade-note').innerText().then(text=>text.includes('luyện')),'practice is not marked as practice');checks.push('practice starts from the stage that went wrong');
  await a.tab.locator('#tofu-stage .arcade-tools button').nth(1).click();await a.tab.locator('#tofu-stage .arcade-tools button').nth(1).click();await a.tab.locator('#tofu-stage .arcade-panel[data-kind=start]').waitFor();
  // --- the table
  const SLOW=250,b=await player('Bún Bò','t5-4',{slow:SLOW});
  const reply=await a.context.request.post(base+'/api/tea/game-invites',{headers:a.head,data:{key:'tofu'}});need(reply.ok(),'invite failed: '+await reply.text());const{invite}=await reply.json();
  await b.context.request.post(base+'/api/tea/game-invites/'+invite.id+'/respond',{headers:b.head,data:{accepted:true}});await a.context.request.post(base+'/api/tea/game-invites/'+invite.id+'/start',{headers:a.head,data:{}});
  for(const who of[a,b])await who.tab.locator('#tofu-stage:not([hidden])').waitFor();
  await a.tab.waitForTimeout(1200);await a.tab.screenshot({path:out('table-ready')});const seen=[];
  for(let round=0;round<2;round++){
   let s;for(let n=0;n<200;n++){s=await a.state();if(s.phase==='play'&&s.round===round)break;await a.tab.waitForTimeout(100);}need(s.phase==='play','round '+round+' never began');seen.push(s.cook);
   const names=Object.fromEntries(s.players.map(p=>[p.id,p.name])),cook=names[s.cook]==='Đậu Mơ'?a:b,block=cook===a?b:a,name=cook===a?'a':'b';
   // Whoever is the block keeps out of the way of whatever mark is showing; in the second half they stop trying.
   await block.tab.evaluate(()=>{let at=9;window.__pilot=(state,canvas)=>{if(!window.__try)return;const next=state.marks.filter(m=>m.dt<0).sort((p,q)=>q.dt-p.dt)[0];if(next&&next.lines.length===1){const l=next.lines[0],room=5+Math.abs(l.s)*5+.6,x=state.blocks.at(-1).x;at=[l.x-room,l.x+room].filter(v=>Math.abs(v)<=11).sort((p,q)=>Math.abs(p-x)-Math.abs(q-x))[0]??x;window.__steer(canvas,at);}};window.__try=true;window.__steer(document.querySelector('#tofu-stage .arcade-canvas'),0);});
   const box=await cook.tab.locator('#tofu-stage .arcade-canvas').boundingBox(),swipe=async(x,lean=0)=>{await cook.tab.mouse.move(x-lean,box.height*.88);await cook.tab.mouse.down();await cook.tab.mouse.move(x+lean,box.height*.5,{steps:4});await cook.tab.mouse.up();};
   for(let n=0;n<4;n++){await swipe(box.width*(.44+.04*n),n%2?20:-14);if(n===1){await cook.tab.waitForTimeout(350);await cook.tab.screenshot({path:out('table-cook-'+name)});await block.tab.screenshot({path:out('table-block-'+name)});}await cook.tab.waitForTimeout(1050);}
   s=await a.state();const dodged=s.players.find(p=>p.id!==s.cook).left;notes['dodged'+round]=dodged;need(dodged>99,'a block that was clear on its own screen was cut: '+dodged);
   await block.tab.evaluate(()=>{window.__try=false;window.__steer(document.querySelector('#tofu-stage .arcade-canvas'),0);});await cook.tab.waitForTimeout(600);await swipe(box.width*.5);await cook.tab.waitForTimeout(1700);
   s=await a.state();const cut=s.players.find(p=>p.id!==s.cook);need(cut.left<75,'a cut through the middle took nothing: '+cut.left);
   const shown=await block.tab.locator('#tofu-stage .arcade-big').innerText();need(Math.abs(parseInt(shown)-cut.left)<1.01,'the block sees '+shown+', the server says '+cut.left);
   await cook.tab.locator('#tofu-stage .arcade-choices button').nth(1).click();await cook.tab.mouse.click(box.width*.72,box.height*.75);await cook.tab.waitForTimeout(500);await cook.tab.screenshot({path:out('table-grid-'+name)});await cook.tab.waitForTimeout(1600);
   need((await a.state()).used.grid,'the dicing knife was not used');
   await a.context.request.post(base+'/__test/tea/advance',{data:{ms:Math.max(0,s.startAt+s.roundMs-s.serverNow-3000)}});await a.tab.locator('#tofu-stage .arcade-panel[data-kind=scores]').waitFor({timeout:15000});await b.tab.locator('#tofu-stage .arcade-panel[data-kind=scores]').waitFor();await b.tab.screenshot({path:out('scores-'+round)});
  }
  need(new Set(seen).size===2,'the knives were not passed on');checks.push('two players swap the knives; what each block sees is what the server cuts');
  await a.tab.locator('#tofu-stage .arcade-scores').waitFor();await a.tab.waitForFunction(()=>/thắng/.test(document.querySelector('#tofu-stage .arcade-card h2')?.textContent),null,{timeout:15000});await a.tab.waitForTimeout(500);await a.tab.screenshot({path:out('scores-end')});checks.push('the table ends with a winner');
  return{checks,errors,notes};
 }catch(error){await Promise.all(contexts.map((context,n)=>context.pages()[0]?.screenshot({path:out('failed-'+n)}).catch(()=>{})));return{failed:error.message,checks,errors,notes};}
 finally{for(const context of contexts)await context.close().catch(()=>{});if(browser!==own)await browser.close();}
}
