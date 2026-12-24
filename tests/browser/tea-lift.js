// The night-shift lift in a real browser: a whole night, a death, the soft mode, a broken film, a reload
// and a table vote. Run against a fresh loopback-only tests/preview.js (port 3101). Works with the Playwright MCP page.
async(page)=>{
 const base='http://127.0.0.1:3101',c=page.context(),browser=c.browser(),checks=[],errors=[],missing=[],out=name=>'E:/blogger/output/lift-'+name+'.png';
 const contexts=[],headers=[];
 // slow: milliseconds each message spends on the way, both directions, on a phone with a tired processor.
 const player=async(nickname,chair,{slow=0}={})=>{
  const context=await browser.newContext({viewport:{width:844,height:390},serviceWorkers:'block',hasTouch:Boolean(slow),isMobile:Boolean(slow)});contexts.push(context);
  const wallet=await(await context.request.post(base+'/api/game/wallets',{data:{}})).json(),head={'X-Wallet-Token':wallet.token};headers.push({context,head});
  await context.request.put(base+'/api/tea/profile',{headers:head,data:{nickname,language:'vi'}});
  const tab=await context.newPage();
  tab.on('pageerror',e=>errors.push(nickname+': '+e.message));
  tab.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(nickname+' console: '+m.text());});
  tab.on('response',r=>{if(r.status()>=400&&r.url().includes('/assets/'))missing.push(r.status()+' '+r.url().split('/assets/')[1]);});
  await tab.addInitScript(t=>{localStorage.setItem('locly-game-wallet',t);localStorage.setItem('locly-tea-language','vi');},wallet.token);
  if(slow){
   await tab.addInitScript(ms=>{
    const send=WebSocket.prototype.send,own=Object.getOwnPropertyDescriptor(WebSocket.prototype,'onmessage');
    WebSocket.prototype.send=function(data){setTimeout(()=>{if(this.readyState===1)send.call(this,data);},ms);};
    Object.defineProperty(WebSocket.prototype,'onmessage',{configurable:true,get(){return own.get.call(this);},set(run){own.set.call(this,run&&(event=>setTimeout(()=>run.call(this,event),ms+Math.random()*60)));}});
    window.gaps=[];let last=performance.now();const beat=()=>{const at=performance.now();window.gaps.push(at-last);last=at;requestAnimationFrame(beat);};requestAnimationFrame(beat);
   },slow);
  }
  await tab.goto(base+'/tra-da');
  await tab.waitForFunction(()=>Boolean(document.querySelector('#cafe-canvas').dataset.playerX)&&document.querySelector('#connection-dot').classList.contains('live'),null,{timeout:20000});
  let seat;
  for(let n=0;n<70;n++){seat=await context.request.post(base+'/api/tea/seats/'+chair,{headers:head,data:{}});if(seat.ok())break;const key=n%3===0?'w':n%3===1?'d':'a';await tab.keyboard.down(key);await tab.waitForTimeout(110);await tab.keyboard.up(key);await tab.waitForTimeout(260);}
  if(!seat.ok())throw Error('Could not sit at '+chair+': '+await seat.text());
  await tab.waitForFunction(()=>!document.querySelector('.menu-item').disabled);
  const state=async()=>(await(await context.request.get(base+'/api/tea/lift',{headers:head})).json()).lift;
  return{tab,context,head,state};
 };
 const need=(value,label)=>{if(!value)throw Error(label);};
 const advance=(who,ms)=>who.context.request.post(base+'/__test/tea/advance',{data:{ms:Math.max(0,Math.ceil(ms))}});
 const until=async(test,label,ms=20000)=>{const start=Date.now();for(;;){const value=await test();if(value)return value;if(Date.now()-start>ms)throw Error('Timed out waiting for '+label);await contexts[0].pages()[0].waitForTimeout(120);}};
 const openLift=async who=>{await who.tab.locator('#context-button').click();await who.tab.locator('.hub-tile[data-tile=lift]').click();await who.tab.locator('#lift-stage:not([hidden])').waitFor();};
 // Never presses anything: the first ghost gets in.
 const die=async who=>until(async()=>{const s=await who.state();return s?.status==='finished'?s:null;},'the death',60000);
 try{
  const SLOW=250,a=await player('Anh Đỏ','t5-3',{slow:SLOW});
  await openLift(a);
  await a.tab.locator('.lift-panel[data-kind=start]').waitFor();
  need(await a.tab.locator('.lift-warn').first().innerText(),'no warning on the start screen');
  await a.tab.screenshot({path:out('start')});checks.push('lobby tile opens the start screen with the warning');

  // --- a whole night played by eye
  await a.tab.locator('.lift-actions button.primary').click();
  await a.tab.locator('.lift-panel[data-kind=brief] li').nth(2).waitFor();
  await a.tab.screenshot({path:out('brief')});
  const line=await a.context.newCDPSession(a.tab);await line.send('Emulation.setCPUThrottlingRate',{rate:4});await a.tab.evaluate(()=>{window.gaps.length=0;});
  let said=new Set(),shots=0,scared=false,closes=0,slams=0,changed=false,lost=new Set(),taken=0,lastPress=null;
  for(;;){
   const s=await a.state();need(s,'the night vanished');
   if(s.status==='finished')break;
   if(s.phase!=='open'){
    if(s.taken&&!lost.has(s.taken.resident)){lost.add(s.taken.resident);need(s.taken.forced&&s.left===0,'shutting out a doomed neighbour was counted');if(++taken===1){await a.tab.waitForTimeout(1000);await a.tab.screenshot({path:out('taken-glass')});await a.tab.waitForTimeout(1300);await a.tab.screenshot({path:out('taken-look')});}}
    if(s.slam&&slams<1&&s.round!==slams){slams++;await a.tab.waitForTimeout(170);await a.tab.screenshot({path:out('slam-rush')});await a.tab.waitForTimeout(550);await a.tab.screenshot({path:out('slam-hit')});await a.tab.waitForTimeout(1250);await a.tab.screenshot({path:out('slam-leaving')});}
    if(s.notice&&!changed){changed=true;await a.tab.waitForTimeout(2000);need(await a.tab.locator('.lift-panel[data-kind=change] li.new').count()===1,'the changed rule is not marked');await a.tab.screenshot({path:out('rules-changed')});}
    if(s.scare&&!scared){scared=true;await advance(a,s.scare.at-s.serverNow+60);await a.tab.waitForTimeout(120);await a.tab.screenshot({path:out('scare-'+s.scare.kind)});}
    // Taking those pictures took time: skip only what is left of the ride now.
    const now=await a.state();if(now?.phase==='travel'&&now.round===s.round)await advance(a,now.phaseUntil-now.serverNow+20);await a.tab.waitForTimeout(160);continue;}
   // Whoever was seen being taken is not a neighbour any more.
   const belongs=p=>p.look==='normal'&&!lost.has(p.resident),real=s.people.filter(belongs);
   const last=Math.max(0,...real.map(p=>p.arriveAt)),beaten=s.ambush&&s.ambush.arriveAt<last;
   // From here on nothing is skipped: calls are played at real speed over the slow line. The picture on the
   // phone runs SLOW behind the server, and a press is made by what the picture shows.
   const wanted=(beaten?s.ambush.burstAt+500:real.length?last+80:s.openAt+700)+SLOW;
   await a.tab.waitForTimeout(Math.max(0,wanted-s.serverNow));
   if(s.round<2||s.ambush)said.add(await a.tab.locator('.lift-say').textContent());
   // How long the script itself took to press, so a slow press is not mistaken for a broken rule.
   const pressed=Date.now();let pressError='';
   await a.tab.locator('.lift-shut:not([disabled])').click({timeout:3000}).catch(e=>{pressError=e.message.split('\n')[0];});closes++;
   lastPress={round:s.round,ambush:s.ambush&&s.ambush.kind,beaten,took:Date.now()-pressed,pressError};
   await until(async()=>{const n=await a.state();return n.status==='finished'||n.round!==s.round||n.phase!=='open';},'doors shut',6000);
  }
  const won=await a.state();
  need(won.result.outcome==='survived','a perfect night ended '+JSON.stringify(won.result)+' last press '+JSON.stringify(lastPress));
  await a.tab.locator('.lift-panel[data-outcome=survived], .lift-panel[data-kind=result]').waitFor();
  await a.tab.screenshot({path:out('survived')});need(taken===3,'expected three doomed neighbours, saw '+taken);need(slams===1&&changed,'the night showed no slam or no rule change');checks.push('a shut-out ghost hits the glass and the changed rule is announced');
  checks.push('a night played only from what is visible survives: '+won.saved+' home, '+closes+' presses');
  const gaps=await a.tab.evaluate(()=>window.gaps);gaps.sort((x,y)=>x-y);
  checks.push('on the slowed phone a frame took '+Math.round(gaps[gaps.length>>1])+' ms, 95% under '+Math.round(gaps[Math.floor(gaps.length*.95)])+' ms, '+gaps.filter(g=>g>100).length+' of '+gaps.length+' over 100 ms');
  await line.send('Emulation.setCPUThrottlingRate',{rate:1});
  need([...said].some(text=>/TRƯỚC mặt/.test(text))&&[...said].some(text=>/SAU LƯNG/.test(text)),'the first night did not say what to do: '+[...said].join(' | '));
  await a.tab.locator('.lift-board li').first().waitFor();checks.push('the finished night is on the leaderboard');

  // --- death, with the film
  await a.tab.locator('.lift-actions button.primary').click();
  await a.tab.locator('.lift-panel[data-kind=start]').waitFor();
  await a.tab.locator('.lift-actions button.primary').click();
  const dead=await die(a);need(dead.result.outcome==='dead'&&dead.result.cause==='sign','expected a death by a sign: '+JSON.stringify(dead.result));
  // A film that is not on the server yet (art still rendering) is covered by the fallback step below.
  const film=(await a.context.request.head(base+'/assets/tea/lift/kill-'+dead.result.killer+'.mp4')).ok();
  if(film)await a.tab.waitForFunction(k=>[...document.querySelectorAll('.lift-videos video')].some(v=>!v.hidden&&v.src.includes('kill-'+k+'.mp4')&&v.currentTime>0),dead.result.killer,{timeout:6000});
  const hit={behind:4.45,rush:.9}[dead.result.kill]||3.75;
  await a.tab.waitForTimeout(hit*1000-300);await a.tab.screenshot({path:out('death-'+dead.result.kill)});
  await a.tab.locator('.lift-panel[data-kind=result]').waitFor({timeout:12000});
  need(/chưa bấm Đóng/.test(await a.tab.locator('.lift-card').innerText())&&await a.tab.locator('.lift-portrait').count()===1,'the death does not explain itself');
  await a.tab.screenshot({path:out('death-result')});checks.push('death of '+dead.result.killer+' ('+dead.result.kill+(film?', film played':', no film yet')+') then says when and where');

  // --- soft mode: no film, no scream screen
  await a.tab.locator('.lift-actions button.primary').click();
  await a.tab.locator('.lift-check input').check();
  await a.tab.locator('.lift-actions button.primary').click();
  await die(a);await a.tab.waitForTimeout(700);
  need(await a.tab.evaluate(()=>[...document.querySelectorAll('.lift-videos video')].every(v=>v.hidden&&v.paused)),'soft mode still played a film');
  await a.tab.locator('.lift-panel[data-kind=result]').waitFor({timeout:8000});checks.push('soft mode fades out without the film');
  await a.tab.locator('[data-act=calm]').click();

  // --- the film cannot load: the face takes its place
  await a.context.route('**/kill-*.mp4*',route=>route.abort());
  await a.tab.reload();await a.tab.waitForFunction(()=>document.querySelector('#connection-dot').classList.contains('live'));
  await openLift(a);await a.tab.locator('.lift-actions button.primary').click();
  const broken=await die(a);
  await a.tab.waitForTimeout(({behind:4400,rush:300}[broken.result.kill]||3700)+700);
  await a.tab.screenshot({path:out('death-fallback')});
  await a.tab.locator('.lift-panel[data-kind=result]').waitFor({timeout:12000});checks.push('a film that will not load falls back to the face and still ends');
  await a.context.unroute('**/kill-*.mp4*');

  // --- reload in the middle of a night
  await a.tab.locator('.lift-actions button.primary').click();await a.tab.locator('.lift-actions button.primary').click();
  await a.tab.locator('.lift-panel[data-kind=brief]').waitFor();
  const before=await a.state();
  await a.tab.reload();
  await a.tab.locator('#lift-stage:not([hidden]) .lift-hud:not([hidden])').waitFor({timeout:15000});
  need((await a.state()).id===before.id,'reload lost the night');checks.push('a reload drops back into the same night');
  for(const [w,h] of [[667,375],[1280,800],[844,390]]){
   await a.tab.setViewportSize({width:w,height:h});await a.tab.waitForTimeout(400);
   const box=await a.tab.locator('.lift-shut').boundingBox();
   need(!box||(box.x>=0&&box.y+box.height<=h&&box.x+box.width<=w),'close button off screen at '+w+'x'+h);
   await a.tab.screenshot({path:out('size-'+w)});
  }
  const fps=await a.tab.evaluate(()=>new Promise(done=>{let n=0;const start=performance.now();const step=()=>{n++;if(performance.now()-start<1500)requestAnimationFrame(step);else done(Math.round(n/1.5));};requestAnimationFrame(step);}));
  checks.push('about '+fps+' frames a second here');
  await a.tab.locator('[data-act=quit]').click();await a.tab.locator('[data-act=quit]').click();
  await a.tab.waitForFunction(()=>document.querySelector('#lift-stage').hidden);checks.push('two taps on quit leave the shift and return to the table');

  // --- two at a table, closing needs both
  const b=await player('Chị Đen','t5-2');
  await a.tab.waitForTimeout(SLOW*4); // the news that someone sat down travels slowly too
  await openLift(a);await a.tab.locator('.lift-actions button',{hasText:'Rủ cả bàn'}).click();
  await b.tab.waitForFunction(()=>document.querySelector('#challenge-dialog').open,null,{timeout:8000});
  need(/Ca đêm nhà B7/.test(await b.tab.locator('#challenge-title').innerText()),'the invitation does not name the game');
  await b.tab.locator('#challenge-accept').click();
  await a.tab.locator('#invite-start:not([disabled])').click();
  await a.tab.locator('#lift-stage:not([hidden])').waitFor();await b.tab.locator('#lift-stage:not([hidden])').waitFor();
  await b.tab.locator('.lift-panel[data-kind=warn] .lift-actions button').click();
  let s=await until(async()=>{const n=await a.state();if(n.phase==='open')return n;await advance(a,n.phaseUntil-n.serverNow+20);return null;},'the first floor',8000);
  need(s.mode==='table'&&s.need===2,'two players need two presses');
  await a.tab.locator('.lift-shut:not([disabled])').click();
  await b.tab.locator('.lift-votes b',{hasText:'🔒 Anh Đỏ'}).waitFor({timeout:4000});
  need((await a.state()).phase==='open','one press of two shut the doors');
  await b.tab.screenshot({path:out('table-vote')});
  await b.tab.locator('.lift-hold').click();await a.tab.locator('.lift-votes b',{hasText:'✋ Chị Đen'}).waitFor({timeout:4000});
  await a.tab.waitForTimeout(150);await b.tab.locator('.lift-shut').click();
  await until(async()=>(await a.state()).phase!=='open','both presses shut the doors',5000);
  checks.push('invite starts a shared shift; names show who wants what; both presses close the doors');
  if(errors.length)throw Error(errors.join('\n'));
  return{checks,errors,missing:[...new Set(missing)]};
 }catch(error){
  for(const [index,context] of contexts.entries())await context.pages()[0]?.screenshot({path:out('failure-'+index)}).catch(()=>{});
  error.message+=' | passed: '+checks.join(' ; ')+' | errors: '+errors.join(' / ')+' | missing: '+[...new Set(missing)].slice(0,8).join(', ');throw error;
 }finally{
  for(const {context,head} of headers){await context.request.delete(base+'/api/tea/lift',{headers:head}).catch(()=>{});await context.request.delete(base+'/api/tea/seat',{headers:head}).catch(()=>{});}
  for(const context of contexts)await context.close().catch(()=>{});
 }
}
