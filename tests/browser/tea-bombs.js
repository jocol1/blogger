// Exercise all three bomb skills, practice scoring and two delayed table screens.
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
   const a=await player('Mơ','t5-3'),tab=a.tab,stage=tab.locator('#bombs-stage');
   await tab.evaluate(()=>{const make=TeaBombsScene;window.TeaBombsScene=canvas=>{const scene=make(canvas),frame=scene.frame;scene.frame=args=>{window.__bombs=args;frame(args)};return scene;};});
   await tab.setViewportSize({width:667,height:375});await open(a,'bombs');
   const start=async character=>{await stage.getByRole('button',{name:'Chơi một mình',exact:true}).click();await stage.locator('button[data-character='+character+']').click();await stage.getByRole('button',{name:'Sẵn sàng',exact:true}).click();await stage.locator('.bombs-plant:enabled').waitFor({timeout:10000});};
   const quit=async()=>{await stage.locator('.arcade-tools button').last().click();await stage.locator('.arcade-tools button').last().click();await stage.locator('.arcade-panel[data-kind=start]').waitFor();};
   await start('mochi');await stage.locator('.bombs-skill').press('Enter');
   need(await tab.evaluate(()=>window.__bombs.run.players[0].shield===1),'Mochi shield missing');
   await tab.keyboard.press('Space');await tab.waitForFunction(()=>window.__bombs.run.bombs.some(b=>b.owner===0));
   await tab.waitForTimeout(150);await tab.screenshot({path:'E:/blogger/output/bombs-small.png'});
   const layout=await tab.evaluate(()=>{const c=document.querySelector('#bombs-stage'),buttons=[...c.querySelectorAll('.bombs-pad button,.bombs-actions button')].map(b=>b.getBoundingClientRect());return buttons.every(r=>r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight);});need(layout,'controls overflow on small landscape');
   await tab.waitForFunction(()=>window.__bombs.run.bombs.some(b=>b.owner===0&&b.at-window.__bombs.run.now<=800));
   await tab.screenshot({path:'E:/blogger/output/bombs-fuse.png'});
   await tab.waitForFunction(()=>window.__bombs.run.events.some(e=>e.type==='block'),null,{timeout:7000});
   need(await tab.evaluate(()=>window.__bombs.run.players[0].alive),'one blast should be blocked');
   await tab.screenshot({path:'E:/blogger/output/bombs-burst.png'});
   await tab.waitForTimeout(800);await tab.keyboard.press('Space');
   await stage.locator('.arcade-panel[data-kind=result]').waitFor({timeout:10000});await stage.locator('.arcade-new').waitFor({timeout:8000});checks.push('Mochi blocks one blast; real solo replay and saved result; small-screen controls');
   await stage.locator('.arcade-actions .primary').click();await stage.locator('button[data-character=spin]').click();await stage.getByRole('button',{name:'Sẵn sàng',exact:true}).click();await stage.locator('.bombs-plant:enabled').waitFor({timeout:10000});
   await tab.keyboard.press('KeyE');await tab.waitForFunction(()=>window.__bombs.run.players[0].skillAt>0);
   need(await tab.evaluate(()=>window.__bombs.run.players[0].x===3),'Spin did not dash two cells');checks.push('Spin dashes two cells and starts its cooldown');await quit();
   await start('smash');await tab.keyboard.down('KeyD');await tab.waitForFunction(()=>window.__bombs.run.players[0].x===2);await tab.keyboard.up('KeyD');await tab.keyboard.press('Space');
   await tab.keyboard.down('KeyA');await tab.waitForFunction(()=>window.__bombs.run.players[0].x===1);await tab.keyboard.up('KeyA');
   await tab.keyboard.down('KeyD');await tab.keyboard.up('KeyD');await tab.keyboard.press('KeyE');
   await tab.waitForFunction(()=>window.__bombs.run.bombs.some(b=>b.dir===2),null,{timeout:1500});
   const fuse=await tab.evaluate(()=>window.__bombs.run.bombs[0].at);await tab.waitForTimeout(250);
   need(await tab.evaluate(at=>window.__bombs.run.bombs[0]?.x>2&&window.__bombs.run.bombs[0]?.at===at,fuse),'Smash kick changed the fuse or did not move');
   await tab.screenshot({path:'E:/blogger/output/bombs-kick.png'});checks.push('Smash rolls a bomb forward without extending its fuse');await quit();
   const b=await player('Bún','t5-4',{slow:250});
   await stage.getByRole('button',{name:'Rủ cả bàn',exact:true}).click();await b.tab.locator('#challenge-accept').click();await tab.locator('#invite-start:enabled').click();
   for(const[i,w]of[a,b].entries()){await w.tab.locator('#bombs-stage .arcade-panel[data-kind=choose]').waitFor();await w.tab.locator('button[data-character='+(['spin','mochi'][i])+']').click();await w.tab.getByRole('button',{name:'Sẵn sàng',exact:true}).click();}
   await stage.locator('.bombs-plant:enabled').waitFor({timeout:10000});await b.tab.locator('#bombs-stage .bombs-plant:enabled').waitFor({timeout:10000});
   await tab.keyboard.press('KeyE');await b.tab.locator('.bombs-skill').press('Enter');
   await b.tab.waitForTimeout(800);const before=await state(a,'bombs');need(before.run.players[0].skillAt>0&&before.run.players[1].shield===1,'skills not shared');
   await tab.keyboard.press('Space');await tab.keyboard.down('KeyA');await tab.waitForFunction(()=>window.__bombs.run.players[0].x===1);await tab.keyboard.up('KeyA');await tab.keyboard.down('KeyS');await tab.waitForFunction(()=>window.__bombs.run.players[0].y===2);await tab.keyboard.up('KeyS');await b.tab.waitForTimeout(500);const left=await state(a,'bombs'),right=await state(b,'bombs');
   need(left.id===right.id&&JSON.stringify(left.run.bombs)===JSON.stringify(right.run.bombs)&&left.run.players[1].shield===right.run.players[1].shield,'table screens disagree');
   await b.tab.screenshot({path:'E:/blogger/output/bombs-table.png'});
   await b.tab.reload();await b.tab.locator('#bombs-stage .bombs-plant:enabled').waitFor({timeout:15000});need((await state(b,'bombs')).id===left.id,'reload changed game');
   await b.context.request.delete(base+'/api/tea/bombs',{headers:b.head});await stage.locator('.arcade-panel[data-kind=scores]').waitFor();checks.push('visible invitations, two delayed screens, skill sync, reload and result on departure');
   return{checks,errors};
 }catch(error){for(const[i,c]of contexts.entries())await c.pages()[0]?.screenshot({path:'E:/blogger/output/bombs-failed-'+i+'.png'}).catch(()=>{});return{failed:error.message,checks,errors};}
 finally{for(const c of contexts){if(c.teaHead)await c.request.delete(base+'/api/tea/seat',{headers:c.teaHead}).catch(()=>{});await c.close().catch(()=>{});}if(browser!==own)await browser.close();}
}
