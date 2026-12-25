// "Lạc với hạt dưa" in a real browser: a long run by a pilot on a slow phone, a lost one, and a table of three, one of them far away.
// Run against a fresh loopback-only tests/preview.js (port 3101). Works with the Playwright MCP page.
async(page)=>{
 const base='http://127.0.0.1:3101',own=page.context().browser(),browser=await own.browserType().launch({headless:true,channel:'chrome',args:['--use-angle=d3d11','--enable-gpu']}).catch(()=>own),checks=[],errors=[],contexts=[],out=name=>'E:/blogger/output/nuts-'+name+'.png';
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
   window.__gaps=[];let last=0;const beat=at=>{if(last)window.__gaps.push(at-last);last=at;requestAnimationFrame(beat);};requestAnimationFrame(beat);
   // Looks over the shoulder of the rules and the scene, and taps with the same pointer events a finger would send.
   document.addEventListener('DOMContentLoaded',()=>{
    const R=window.TeaNutsRules,advance=R.advance;R.advance=(run,t,events)=>{const out=advance(run,t,events);window.__run=run;window.__t=t;return out;};
    const make=window.TeaNutsScene;window.TeaNutsScene=canvas=>{const scene=make(canvas),frame=scene.frame;window.__scene=scene;scene.frame=state=>{frame(state);window.__state=state;window.__film?.(canvas);const run=window.__run;if(window.__pilot&&run&&!run.out&&state.left!==null&&window.__t>=run.openAt+window.__pilot){const slot=window.__wrong?[...run.tray].findIndex(k=>k!==R.need(run)):run.tray.indexOf(R.need(run));window.__tap(canvas,slot);}};return scene;};
   });
   let spots=null,size='';window.__tap=(canvas,slot)=>{const box=canvas.getBoundingClientRect();if(size!==box.width+'x'+box.height){size=box.width+'x'+box.height;spots=[];const seen=Array.from({length:6},()=>[]);for(let y=.4;y<1;y+=.03)for(let x=.2;x<.8;x+=.02){const at=[box.left+box.width*x,box.top+box.height*y],n=window.__scene.pick(...at);if(n>=0)seen[n].push(at);}spots=seen.map(list=>[list.reduce((s,p)=>s+p[0],0)/list.length,list.reduce((s,p)=>s+p[1],0)/list.length]);window.__spots=spots;}const[x,y]=spots[slot];canvas.dispatchEvent(new PointerEvent('pointerdown',{pointerId:1,pointerType:'touch',clientX:x,clientY:y,bubbles:true,cancelable:true}));};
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
  return{tab,context,head,state:async()=>(await(await context.request.get(base+'/api/tea/nuts',{headers:head})).json()).nuts};
 };
 const open=async who=>{await who.tab.locator('#context-button').click();await who.tab.locator('.hub-tile[data-tile=nuts]').waitFor();};
 const smooth=tab=>tab.evaluate(()=>{const g=[...window.__gaps].sort((a,b)=>a-b);return{frames:g.length,p50:+g[Math.floor(g.length*.5)].toFixed(1),p95:+g[Math.floor(g.length*.95)].toFixed(1),over50:g.filter(v=>v>50).length,over100:g.filter(v=>v>100).length};});
 // Every nth frame from the moment `when` is true, side by side on one sheet.
 const film=async(who,name,when,every)=>{await who.tab.evaluate(([when,every])=>{const test=new Function('s','run','return '+when),sheet=document.createElement('canvas');sheet.width=1680;sheet.height=970;const g=sheet.getContext('2d');let on=false,n=0;window.__sheet=null;window.__film=canvas=>{if(!on&&test(window.__state||{},window.__run||{}))on=true;if(on&&n<20*every&&n++%every===0){const k=(n-1)/every;g.drawImage(canvas,(k%4)*420,Math.floor(k/4)*194,420,194);if(k===19){window.__sheet=sheet.toDataURL('image/jpeg',.85);window.__film=null;}}};},[when,every]);
  return async()=>{await who.tab.waitForFunction(()=>window.__sheet,null,{timeout:60000});const url=await who.tab.evaluate(()=>window.__sheet),tab=await who.context.newPage();await tab.setViewportSize({width:1680,height:970});await tab.setContent('<style>body{margin:0}</style><img src="'+url+'">');await tab.waitForTimeout(150);await tab.screenshot({path:out('film-'+name)});await tab.close();await who.tab.bringToFront();};};
 const notes={};
 try{
  const a=await player('Đậu Mơ','t5-3');
  await open(a);await a.tab.screenshot({path:out('hub')});const hub=await a.tab.evaluate(()=>{const d=document.querySelector('.hub-grid').closest('dialog')||document.querySelector('.hub-grid').parentElement;return{over:d.scrollHeight-d.clientHeight,tiles:document.querySelectorAll('.hub-tile').length};});notes.hub=hub;
  await a.tab.locator('.hub-tile[data-tile=nuts]').click();await a.tab.locator('#nuts-stage .arcade-panel[data-kind=start]').waitFor();
  for(const[w,h]of[[667,375],[1280,800],[844,390]]){await a.tab.setViewportSize({width:w,height:h});await a.tab.waitForTimeout(500);await a.tab.screenshot({path:out('start-'+w)});}checks.push('the lobby tile opens the start screen');
  // --- a good long run on a slow phone, then hands off
  const line=await a.context.newCDPSession(a.tab);await a.tab.evaluate(()=>{window.__run=null;});await a.tab.locator('#nuts-stage .arcade-actions .primary').click();await a.tab.locator('#nuts-stage .arcade-count:not([hidden])').waitFor();
  await a.tab.waitForTimeout(3400);await a.tab.screenshot({path:out('talk')});await line.send('Emulation.setCPUThrottlingRate',{rate:4});await a.tab.evaluate(()=>{window.__gaps.length=0;window.__pilot=300;});
  let done=await film(a,'place','run.placed>=3',2);await done();await a.tab.screenshot({path:out('play')});
  done=await film(a,'turn','run.turn===1',4);await done();await a.tab.evaluate(()=>{window.__gaps.length=0;});
  await a.tab.waitForFunction(()=>window.__run.turn>=5&&window.__run.step>2,null,{timeout:70000});await a.tab.screenshot({path:out('fakes')});notes.smooth=await smooth(a.tab);
  const before=await a.tab.evaluate(()=>{window.__pilot=0;return{placed:window.__run.placed,scolds:window.__run.scolds};});need(before.scolds===0,'the pilot was shouted at');await a.tab.waitForTimeout(1500);await a.tab.screenshot({path:out('late')});
  done=await film(a,'out','run.out',5);await done();await a.tab.locator('#nuts-stage .arcade-card[data-outcome=out]').waitFor();await a.tab.locator('#nuts-stage .arcade-new').waitFor({timeout:8000});await line.send('Emulation.setCPUThrottlingRate',{rate:1});await a.tab.waitForTimeout(500);await a.tab.screenshot({path:out('result')});
  notes.result=await a.tab.locator('#nuts-stage .arcade-card').innerText();const board=await(await a.context.request.get(base+'/api/tea/nuts/leaderboard',{headers:a.head})).json();need(board.me.best===before.placed,'the server counted '+board.me.best+', the page '+before.placed);checks.push('a long run is checked by the server, nut for nut, and kept as a record');
  // --- touching the wrong ones
  await a.tab.evaluate(()=>{window.__run=null;window.__pilot=250;window.__wrong=true;});await a.tab.locator('#nuts-stage .arcade-actions .primary').click();await a.tab.waitForFunction(()=>window.__run?.scolds===1,null,{timeout:15000});await a.tab.waitForTimeout(120);await a.tab.screenshot({path:out('scold')});
  await a.tab.locator('#nuts-stage .arcade-card[data-outcome=out]').waitFor({timeout:15000});need((await a.tab.locator('#nuts-stage .nuts-why li').count())===3,'it does not say why');checks.push('three wrong nuts are the door, and it says which');await a.tab.locator('#nuts-stage .arcade-actions button').first().click();
  // --- the table: b is far away, c gives up at once
  const b=await player('Bún Bò','t5-4',{slow:250}),c=await player('Chè Lam','t5-2');
  for(const who of[a,b,c])await who.tab.evaluate(()=>{window.__run=null;window.__pilot=0;window.__wrong=false;});
  const reply=await a.context.request.post(base+'/api/tea/game-invites',{headers:a.head,data:{key:'nuts'}});need(reply.ok(),'invite failed: '+await reply.text());const{invite}=await reply.json();
  for(const who of[b,c])await who.context.request.post(base+'/api/tea/game-invites/'+invite.id+'/respond',{headers:who.head,data:{accepted:true}});await a.context.request.post(base+'/api/tea/game-invites/'+invite.id+'/start',{headers:a.head,data:{}});
  for(const who of[a,b,c])await who.tab.locator('#nuts-stage:not([hidden])').waitFor();await a.tab.waitForTimeout(1500);await a.tab.screenshot({path:out('table-ready')});
  await a.tab.evaluate(()=>{window.__pilot=280;});await b.tab.evaluate(()=>{window.__pilot=330;});
  await c.tab.waitForFunction(()=>/Đang xem/.test(document.querySelector('#nuts-stage .arcade-note').textContent),null,{timeout:30000});await a.tab.waitForTimeout(1200);for(const[who,name]of[[a,'a'],[b,'b'],[c,'c']])await who.tab.screenshot({path:out('table-'+name)});
  // Shells, seen by whoever they land on.
  await b.tab.waitForFunction(()=>/ném vỏ/.test(document.querySelector('#nuts-stage .arcade-note').textContent),null,{timeout:40000,polling:16});await b.tab.waitForTimeout(350);await b.tab.screenshot({path:out('table-shells')});
  await a.tab.waitForTimeout(12000);const s=await a.state(),of=name=>s.players.find(p=>p.name===name);notes.table=s.players.map(p=>[p.name,p.run.placed,p.run.scolds,p.late,p.run.out]);
  need(of('Bún Bò').run.scolds===0&&of('Bún Bò').late===0&&of('Đậu Mơ').run.scolds===0,'someone was shouted at for the network');need(of('Chè Lam').run.out==='out','doing nothing was forgiven');checks.push('half a second of lag costs nobody a nut');
  await b.tab.evaluate(()=>{window.__wrong=true;});for(const who of[a,b,c])await who.tab.locator('#nuts-stage .arcade-panel[data-kind=scores]').waitFor({timeout:20000});await a.tab.waitForTimeout(500);for(const[who,name]of[[a,'a'],[b,'b']])await who.tab.screenshot({path:out('scores-'+name)});
  notes.end=await b.tab.locator('#nuts-stage .arcade-card').innerText();need(/Đậu Mơ thắng/.test(notes.end),'the wrong one won');checks.push('the last one standing wins');
  // --- leaving in the middle
  const again=await(await a.context.request.post(base+'/api/tea/game-invites',{headers:a.head,data:{key:'nuts'}})).json();await b.context.request.post(base+'/api/tea/game-invites/'+again.invite.id+'/respond',{headers:b.head,data:{accepted:true}});await a.context.request.post(base+'/api/tea/game-invites/'+again.invite.id+'/start',{headers:a.head,data:{}});
  await a.tab.waitForFunction(()=>document.querySelector('#nuts-stage .arcade-panel[data-kind=scores]')===null,null,{timeout:8000});await b.tab.waitForTimeout(6000);for(let n=0;n<2;n++)await b.tab.locator('#nuts-stage .arcade-tools button').nth(1).click();
  await a.tab.locator('#nuts-stage .arcade-panel[data-kind=scores]').waitFor({timeout:8000});need(/Đậu Mơ thắng/.test(await a.tab.locator('#nuts-stage .arcade-card').innerText()),'leaving did not end it');checks.push('leaving gives the game to the one who stays');
  return{checks,errors,notes};
 }catch(error){await Promise.all(contexts.map((context,n)=>context.pages()[0]?.screenshot({path:out('failed-'+n)}).catch(()=>{})));return{failed:error.message,checks,errors,notes};}
 finally{for(const context of contexts)await context.close().catch(()=>{});if(browser!==own)await browser.close();}
}
