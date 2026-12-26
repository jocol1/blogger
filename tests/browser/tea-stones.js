// Exercise table invitations through visible controls, including a friend arriving after opening a game.
async(page)=>{
 const base='http://127.0.0.1:3101',own=page.context().browser(),browser=await own.browserType().launch({headless:true,channel:'chrome',args:['--use-angle=d3d11','--enable-gpu']}).catch(()=>own),checks=[],errors=[],contexts=[],out=name=>'E:/blogger/output/stones-'+name+'.png';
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
 try{
  const a=await player('Mơ','t5-3'),tab=a.tab;
  // Observe rendered state, then operate the same sliders and buttons as a player.
  await tab.evaluate(()=>{
    const make=window.TeaStonesScene;
    window.TeaStonesScene=Object.assign(canvas=>{const scene=make(canvas),frame=scene.frame;scene.frame=args=>{frame(args);window.__stone=args.run;window.__shot=args.shot;};return scene;},make);
  });
  await open(a,'stones');
  const stage=tab.locator('#stones-stage');
  await stage.locator('.arcade-panel[data-kind=start]').waitFor();
  await tab.screenshot({path:out('start')});
  await stage.getByRole('button',{name:'Chơi một mình',exact:true}).click();
  await stage.locator('.stones-character').last().waitFor();
  await stage.locator('.stones-character img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
  await tab.setViewportSize({width:667,height:375});
  await tab.waitForTimeout(230);
  await tab.screenshot({path:out('choose')});
  await stage.locator('[data-character=mochi]').click();
  await stage.getByRole('button',{name:'Sẵn sàng',exact:true}).click();
  await stage.locator('.stones-controls button.primary:enabled').waitFor({timeout:10000});
  await tab.screenshot({path:out('play-small')});
  await tab.setViewportSize({width:1280,height:800});
  // A timer pilots controls. Rules are only consulted to pick the aim.
  await tab.evaluate(()=>{
    window.__pilot=setInterval(()=>{
      const button=document.querySelector('#stones-stage .stones-controls button.primary'),run=window.__stone;
      if(!button||button.disabled||!run||run.out||run.side)return;
      const [angle,power,skill]=TeaStonesRules.bot(run),range=document.querySelectorAll('#stones-stage input[type=range]');
      range[0].value=angle;range[1].value=power;
      const card=document.querySelector('#stones-stage '+(skill==='ultimate'?'.stones-ultimate':skill?'.stones-special':'.stones-normal'));if(card.getAttribute('aria-pressed')!=='true')card.click();
      button.click();
    },100);
  });
  await tab.waitForFunction(()=>window.__shot&&window.__stone.turn>=1);
  await tab.screenshot({path:out('star')});
  await stage.locator('.arcade-panel[data-kind=result]').waitFor({timeout:80000});
  await stage.locator('.arcade-new').waitFor({timeout:7000});
  await tab.evaluate(()=>clearInterval(window.__pilot));
  await tab.screenshot({path:out('win')});checks.push('Mochi wins a complete solo game, replayed and saved');
  await stage.locator('.arcade-actions button').first().click();
  const b=await player('Bún','t5-4',{slow:250});
  await open(a,'stones');
  await stage.getByRole('button',{name:'Rủ cả bàn',exact:true}).click();
  await b.tab.locator('#challenge-accept').click();
  await a.tab.locator('#invite-start:enabled').click();
  for(const who of[a,b])await who.tab.locator('#stones-stage .arcade-panel[data-kind=choose]').waitFor();
  await a.tab.locator('[data-character=spin]').click();await a.tab.getByRole('button',{name:'Sẵn sàng',exact:true}).click();
  await b.tab.locator('[data-character=smash]').click();await b.tab.getByRole('button',{name:'Sẵn sàng',exact:true}).click();
  await a.tab.locator('#stones-stage .stones-controls button.primary:enabled').waitFor({timeout:10000});
  const before=await state(a,'stones');
  need(before.run.characters.join(',')==='spin,smash','wrong characters');
  await a.tab.locator('.stones-special').click();
  await a.tab.locator('#stones-stage .stones-controls button.primary').click();
  await b.tab.locator('#stones-stage .stones-controls button.primary:enabled').waitFor({timeout:10000});
  await b.tab.locator('.stones-special').click();await b.tab.locator('#stones-stage .stones-controls button.primary').click();
  await a.tab.locator('#stones-stage .stones-controls button.primary:enabled').waitFor({timeout:10000});
  const current=await state(a,'stones'),other=await state(b,'stones');
  need(current.id===other.id&&current.run.turn===2&&current.run.v===2&&JSON.stringify(current.run.energy)===JSON.stringify(other.run.energy),'not sharing the same two special throws');
  await a.tab.screenshot({path:out('table')});checks.push('Spin and Smash share a table, select separately and use both skills with 500 ms round-trip lag');
  await b.context.request.delete(base+'/api/tea/stones',{headers:b.head});
  await stage.locator('.arcade-panel[data-kind=scores]').waitFor({timeout:6000});
  need((await stage.locator('.arcade-card').innerText()).includes('Mơ thắng'),'leaving did not award the other player');
  return{checks,errors};
 }catch(error){for(const[c,context]of contexts.entries())await context.pages()[0]?.screenshot({path:out('failed-'+c)}).catch(()=>{});return{failed:error.message,checks,errors};}
 finally{for(const context of contexts)await context.close().catch(()=>{});if(browser!==own)await browser.close();}
}
