// Downhill Chairs: play a whole run with keyboard events and inspect a pair on two connections.
// Run against a fresh loopback-only tests/preview.js (port 3101). Works with the Playwright MCP page.
async(page)=>{
 const base='http://127.0.0.1:3101',own=page.context().browser(),browser=await own.browserType().launch({headless:true,channel:'chrome',args:['--use-angle=d3d11','--enable-gpu']}).catch(()=>own),checks=[],errors=[],contexts=[],out=name=>'E:/blogger/output/downhill-'+name+'.png';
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
    const R=window.TeaDownhillRules;
    const make=window.TeaDownhillScene;
    window.TeaDownhillScene=canvas=>{
      const scene=make(canvas), frame=scene.frame;
      let next=0, held='', prev=0;
      window.__cord=[];
      scene.frame=state=>{
        frame(state);window.__state=state;window.__run=state.run;window.__film?.(canvas);
        const {run,road}=state, [a,b]=run.pair;
        if(!run.sleeping)window.__cord.push([performance.now(),b.x-a.x]);
        if(!window.__pilot || !run.sleeping || run.out)return;
        if (run.now<prev) next=0;
        prev=run.now;
        if(run.now<next)return;
        next=run.now+100;
        const h=road[run.next], r=h?R.radius[h.kind]+.42:0;
        const goal=!h?-.8:h.x<=-.2?h.x+r+.46:h.x-r-2.7;
        const diff=goal-a.x-a.v*.18, dir=Math.abs(diff)<.18?'':diff<0?'ArrowLeft':'ArrowRight';
        if(dir===held)return;
        if(held)document.body.dispatchEvent(new KeyboardEvent('keyup',{bubbles:true,code:held}));
        held=dir;
        if(held)document.body.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,code:held}));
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
  return{tab,context,head,state:async()=>(await(await context.request.get(base+'/api/tea/downhill',{headers:head})).json()).downhill};
 };
 const open=async who=>{await who.tab.locator('#context-button').click();await who.tab.locator('.hub-tile[data-tile=downhill]').waitFor();};
 const smooth=tab=>tab.evaluate(()=>{const g=[...window.__gaps].sort((a,b)=>a-b);return{frames:g.length,p50:+g[Math.floor(g.length*.5)].toFixed(1),p95:+g[Math.floor(g.length*.95)].toFixed(1),over50:g.filter(v=>v>50).length,over100:g.filter(v=>v>100).length};});
 // Every nth frame from the moment `when` is true, side by side on one sheet.
 const film=async(who,name,when,every)=>{await who.tab.evaluate(([when,every])=>{const test=new Function('s','run','return '+when),sheet=document.createElement('canvas');sheet.width=1680;sheet.height=970;const g=sheet.getContext('2d');let on=false,n=0;window.__sheet=null;window.__film=canvas=>{if(!on&&test(window.__state||{},window.__run||{}))on=true;if(on&&n<20*every&&n++%every===0){const k=(n-1)/every;g.drawImage(canvas,(k%4)*420,Math.floor(k/4)*194,420,194);if(k===19){window.__sheet=sheet.toDataURL('image/jpeg',.85);window.__film=null;}}};},[when,every]);
  return async()=>{await who.tab.waitForFunction(()=>window.__sheet,null,{timeout:60000});const url=await who.tab.evaluate(()=>window.__sheet),tab=await who.context.newPage();await tab.setViewportSize({width:1680,height:970});await tab.setContent('<style>body{margin:0}</style><img src="'+url+'">');await tab.waitForTimeout(150);await tab.screenshot({path:out('film-'+name)});await tab.close();await who.tab.bringToFront();};};
 const notes={};
 try{
  const a=await player('Đậu Mơ','t5-3'), tab=a.tab, stage=tab.locator('#downhill-stage');
  await open(a);await tab.setViewportSize({width:667,height:375});await tab.screenshot({path:out('hub')});
  need(await tab.locator('.hub-tile').count()===11,'missing tiles');
  need(await tab.evaluate(()=>{const d=document.querySelector('#hub-body');return d.scrollHeight<=d.clientHeight+1;}),'lobby scroll');
  await tab.locator('.hub-tile[data-tile=downhill]').click();
  await stage.locator('.arcade-panel[data-kind=start]').waitFor();await tab.waitForTimeout(500);await tab.screenshot({path:out('start')});
  checks.push('11 tiles on small landscape screen');
  const go=stage.locator('.arcade-actions .primary'), line=await a.context.newCDPSession(tab);
  await go.click();await tab.waitForFunction(()=>window.__run?.now>0,null,{timeout:12000});
  await tab.screenshot({path:out('start-race')});
  const fall=await film(a,'fall','run.falls?.length===1',3);
  await tab.waitForFunction(()=>window.__run?.falls.length===1);
  await tab.waitForTimeout(450);await tab.screenshot({path:out('crash')});await fall();
  await stage.locator('[data-outcome=out]').waitFor({timeout:65000});
  need(await stage.locator('.arcade-hits li').count()===3,'lost without reasons');
  await tab.waitForTimeout(350);await tab.screenshot({path:out('loss')});checks.push('crash, recovery and three reasons');
  await tab.setViewportSize({width:844,height:390});await go.click();
  await tab.waitForFunction(()=>window.__run?.now===0 && !window.__run?.out);
  await tab.evaluate(()=>{window.__pilot=true;window.__gaps=[];});
  await line.send('Emulation.setCPUThrottlingRate',{rate:4});
  const at=async d=>{await tab.waitForFunction(m=>window.__run?.d>m || !!window.__run?.out,d,{timeout:60000});need(await tab.evaluate(m=>window.__run.d>m,d),'pilot fell before '+d);};
  await at(90);await tab.screenshot({path:out('straight')});notes.throttled=await smooth(tab);
  await line.send('Emulation.setCPUThrottlingRate',{rate:1});await tab.setViewportSize({width:1280,height:800});
  for(const [d,name] of [[240,'bend'],[530,'fog'],[815,'market']]){await at(d);await tab.screenshot({path:out(name)});}
  const finish=await film(a,'tea','run.d>1037',3);await at(1038);await tab.waitForTimeout(440);await tab.screenshot({path:out('tea')});await finish();
  await stage.locator('[data-outcome=home] .arcade-new').waitFor({timeout:10000});
  await tab.screenshot({path:out('won')});notes.solo=await stage.locator('.arcade-card').innerText();checks.push('whole race, three sizes, record saved');
  await tab.evaluate(()=>{window.__pilot=false;});
  await stage.locator('.arcade-actions button').first().click();
  const b=await player('Bún Bò','t5-4',{slow:300});
  const request=await a.context.request.post(base+'/api/tea/game-invites',{headers:a.head,data:{key:'downhill'}});
  need(request.ok(),'invite failed: '+await request.text());const {invite}=await request.json();
  await b.context.request.post(base+'/api/tea/game-invites/'+invite.id+'/respond',{headers:b.head,data:{accepted:true}});
  await a.context.request.post(base+'/api/tea/game-invites/'+invite.id+'/start',{headers:a.head,data:{}});
  await Promise.all([a,b].map(w=>w.tab.waitForFunction(()=>window.__run?.now>100 && !window.__run?.sleeping,null,{timeout:16000})));
  await Promise.all([a,b].map(w=>w.tab.keyboard.down('ArrowRight')));
  await tab.waitForTimeout(540);await Promise.all([a,b].map(w=>w.tab.keyboard.up('ArrowRight')));
  await b.tab.waitForTimeout(1400);await b.tab.screenshot({path:out('pair')});
  await tab.waitForTimeout(2500);const snapshot=await a.state();notes.table=snapshot.teams;
  need(!snapshot.teams[0].run.falls.length,'network or steering lost the first post');
  for(const w of [a,b]) {
    const peak=await w.tab.evaluate(()=>Math.max(...window.__cord.map(([t,x],i,l)=>i && t-l[i-1][0]<25 ? Math.abs(x-l[i-1][1]):0)));
    checks.push('largest gap change (<25ms): '+peak.toFixed(3)+' m');need(peak<.25,'rope snapped');
  }
  await tab.keyboard.down('ArrowLeft');await b.tab.keyboard.down('ArrowRight');
  await b.tab.waitForFunction(()=>window.__run.falls.length>0,null,{timeout:5000});
  need(await b.tab.evaluate(()=>window.__run.falls[0].why==='pull'),'pull not registered');
  await b.tab.screenshot({path:out('pull')});await tab.keyboard.up('ArrowLeft');await b.tab.keyboard.up('ArrowRight');
  for(let n=0;n<2;n++)await b.tab.locator('#downhill-stage .arcade-tools button').nth(1).click();
  await stage.locator('.arcade-panel[data-kind=scores]').waitFor({timeout:8000});
  need(/Đậu Mơ thắng/.test(await stage.locator('.arcade-card').innerText()),'winner on leaving');checks.push('300 ms each way, departure');
  return{checks,errors,notes};
 }catch(error){await Promise.all(contexts.map((context,n)=>context.pages()[0]?.screenshot({path:out('failed-'+n)}).catch(()=>{})));return{failed:error.message,checks,errors,notes};}
 finally{for(const context of contexts)await context.close().catch(()=>{});if(browser!==own)await browser.close();}
}
