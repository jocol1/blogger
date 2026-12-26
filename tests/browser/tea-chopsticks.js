// Bamboo Catch. Run against a fresh local preview fixture, with the Playwright page.
// Run against a fresh loopback-only tests/preview.js (port 3101). Works with the Playwright MCP page.
async(page)=>{
 const base='http://127.0.0.1:3101',own=page.context().browser(),browser=await own.browserType().launch({headless:true,channel:'chrome',args:['--use-angle=d3d11','--enable-gpu']}).catch(()=>own),checks=[],errors=[],contexts=[],out=name=>'E:/blogger/output/chopsticks-'+name+'.png';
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
   document.addEventListener('DOMContentLoaded',()=>{
    const R=window.TeaChopsticksRules, advance=R.advance;
    R.advance=(run,t)=>{advance(run,t);window.__run=run;};
    const make=window.TeaChopsticksScene;
    window.TeaChopsticksScene=canvas=>{
      const scene=make(canvas), frame=scene.frame;
      scene.frame=state=>{
        frame(state);window.__state=state;window.__film?.(canvas);
        const run=window.__run, t=state.time, p=run?.players[0];
        if(!window.__pilot||!run||run.out||t<p.ready+170||t>=R.END-R.DROP)return;
        const choices=R.visible(state.items,t,state.taken).filter(item=>item.exit>t+200 && (window.__wrong ? !p.need.includes(item.kind) : p.need.includes(item.kind)));
        choices.sort((a,b)=>a.exit-b.exit);
        if(choices.length)window.__tap(choices[0],t);
      };
      window.__tap=(item,t)=>{
        const box=canvas.getBoundingClientRect();
        canvas.dispatchEvent(new PointerEvent('pointerdown',{pointerId:1,pointerType:'touch',clientX:box.left+box.width*R.xOf(item,t+150)/1000,clientY:box.top+box.height*R.laneY(item.lane,t),bubbles:true,cancelable:true}));
      };
      return scene;
    };
   });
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
 const open=async who=>{await who.tab.locator('#context-button').click();await who.tab.locator('.hub-tile[data-tile=chopsticks]').waitFor();};
 const smooth=tab=>tab.evaluate(()=>{const g=[...window.__gaps].sort((a,b)=>a-b);return{frames:g.length,p50:+g[Math.floor(g.length*.5)].toFixed(1),p95:+g[Math.floor(g.length*.95)].toFixed(1),over50:g.filter(v=>v>50).length,over100:g.filter(v=>v>100).length};});
 // Every nth frame from the moment `when` is true, side by side on one sheet.
 const film=async(who,name,when,every)=>{await who.tab.evaluate(([when,every])=>{const test=new Function('s','run','return '+when),sheet=document.createElement('canvas');sheet.width=1680;sheet.height=970;const g=sheet.getContext('2d');let on=false,n=0;window.__sheet=null;window.__film=canvas=>{if(!on&&test(window.__state||{},window.__run||{}))on=true;if(on&&n<20*every&&n++%every===0){const k=(n-1)/every;g.drawImage(canvas,(k%4)*420,Math.floor(k/4)*194,420,194);if(k===19){window.__sheet=sheet.toDataURL('image/jpeg',.85);window.__film=null;}}};},[when,every]);
  return async()=>{await who.tab.waitForFunction(()=>window.__sheet,null,{timeout:60000});const url=await who.tab.evaluate(()=>window.__sheet),tab=await who.context.newPage();await tab.setViewportSize({width:1680,height:970});await tab.setContent('<style>body{margin:0}</style><img src="'+url+'">');await tab.waitForTimeout(150);await tab.screenshot({path:out('film-'+name)});await tab.close();await who.tab.bringToFront();};};
 const notes={};
 try{
  const a=await player('Đậu Mơ','t5-3'), tab=a.tab, stage=tab.locator('#chopsticks-stage');
  await open(a);await tab.setViewportSize({width:667,height:375});await tab.screenshot({path:out('hub')});
  need(await tab.locator('.hub-tile').count()===13,'missing lobby tiles');
  need(await tab.evaluate(()=>{const d=document.querySelector('#hub-body');return d.scrollHeight<=d.clientHeight+1;}),'lobby scroll');
  await tab.locator('.hub-tile[data-tile=chopsticks]').click();await stage.locator('.arcade-panel[data-kind=start]').waitFor();
  await tab.waitForTimeout(500);await tab.screenshot({path:out('start')});checks.push('lobby');
  const line=await a.context.newCDPSession(tab);
  await stage.locator('.arcade-actions .primary').click();
  await tab.waitForFunction(()=>window.__run?.now>0);
  await tab.screenshot({path:out('play')});
  const done=await film(a,'catch','run.players?.[0].count===1',1);
  await tab.evaluate(()=>{window.__gaps=[];window.__pilot=true;});await done();
  await line.send('Emulation.setCPUThrottlingRate',{rate:4});
  await tab.setViewportSize({width:844,height:390});
  await tab.waitForFunction(()=>window.__run?.now>11000,null,{timeout:30000});await tab.screenshot({path:out('play-844')});
  notes.throttled=await smooth(tab);await line.send('Emulation.setCPUThrottlingRate',{rate:1});
  await tab.setViewportSize({width:1280,height:800});
  await tab.waitForFunction(()=>window.__run?.now>37000,null,{timeout:60000});await tab.screenshot({path:out('two')});
  await stage.locator('[data-outcome=time] .arcade-new').waitFor({timeout:70000});
  await tab.screenshot({path:out('won')});notes.solo=await stage.locator('.arcade-card').innerText();checks.push('75 s saved, two lanes, three sizes');
  await tab.evaluate(()=>{window.__wrong=true;});await stage.locator('.arcade-actions .primary').click();
  await stage.locator('[data-outcome=empty]').waitFor({timeout:16000});need(await stage.locator('.arcade-hits li').count()===3,'loss reasons');
  await stage.locator('[data-outcome=empty] .arcade-board h3').waitFor();await tab.waitForTimeout(230);await tab.screenshot({path:out('lost')});checks.push('three wrong catches');
  await stage.locator('.arcade-actions button').first().click();
  await tab.evaluate(()=>{window.__pilot=false;});
  const b=await player('Bún Bò','t5-4',{slow:250});
  const invite=async()=>{
    const request=await a.context.request.post(base+'/api/tea/game-invites',{headers:a.head,data:{key:'chopsticks'}});
    need(request.ok(),'invite failed: '+await request.text());const {invite}=await request.json();
    await b.context.request.post(base+'/api/tea/game-invites/'+invite.id+'/respond',{headers:b.head,data:{accepted:true}});
    await a.context.request.post(base+'/api/tea/game-invites/'+invite.id+'/start',{headers:a.head,data:{}});
  };
  await invite();
  for(const who of[a,b])await who.tab.locator('#chopsticks-stage:not([hidden]) .arcade-count:not([hidden])').waitFor({timeout:10000});
  await Promise.all([a,b].map(w=>w.tab.waitForFunction(()=>window.__state?.time>200 && window.__state.time<2200)));
  await Promise.all([a,b].map(w=>w.tab.evaluate(()=>window.__tap(window.__state.items[0],window.__state.time))));
  for(const who of[a,b])await who.tab.locator('.chop-tug:not([hidden])').waitFor({timeout:6000});
  await b.tab.waitForFunction(()=>document.querySelector('.chop-tug b').textContent.includes('liên tục'));
  for(let n=0;n<6;n++){await b.tab.keyboard.press('Space');await b.tab.waitForTimeout(110);}
  await b.tab.screenshot({path:out('tug')});
  await b.tab.waitForFunction(()=>document.querySelector('.chop-tally strong').textContent==='1 điểm',null,{timeout:5000});
  const row=await a.state();notes.table=row.players.map(p=>[p.name,p.score,p.late]);
  need(row.players[1].score===1&&!row.players[1].late && !row.players[0].score,'tug result');checks.push('500 ms round trip tug');
  for(let n=0;n<2;n++)await b.tab.locator('#chopsticks-stage .arcade-tools button').nth(1).click();
  await stage.locator('.arcade-panel[data-kind=scores]').waitFor({timeout:8000});
  need(/Đậu Mơ thắng/.test(await stage.locator('.arcade-card').innerText()),'wrong winner on leaving');checks.push('leaving');
  return{checks,errors,notes};
 }catch(error){await Promise.all(contexts.map((context,n)=>context.pages()[0]?.screenshot({path:out('failed-'+n)}).catch(()=>{})));return{failed:error.message,checks,errors,notes};}
 finally{for(const context of contexts)await context.close().catch(()=>{});if(browser!==own)await browser.close();}
}
