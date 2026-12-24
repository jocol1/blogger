// Films the lift frame by frame: the real rules and the real screen on a clock this script moves by hand, 60 frames a
// second, so every moment of a call can be laid side by side and looked at. Needs tests/preview.js on port 3101.
// Writes output/film-<scene>.png (a cell every 110 ms, ten to a row) and returns how much of the picture changes from one
// frame to the next: `cuts` are single frames that change far more than the frames on either side of them.
async(page)=>{
 const context=await page.context().browser().newContext({viewport:{width:1510,height:1200},serviceWorkers:'block',bypassCSP:true}),tab=await context.newPage(),errors=[];
 tab.on('pageerror',e=>errors.push(e.message));
 await tab.route('**/__rules.js',route=>route.fulfill({path:'E:/blogger/features/tea/lift.js',contentType:'text/javascript'}));
 await tab.addInitScript(()=>{
  const raf=window.requestAnimationFrame.bind(window),date=Date.now.bind(Date),perf=performance.now.bind(performance);
  const film=window.film={on:false,at:0,base:0,queue:[]};film.start=()=>{film.at=date();film.base=film.at-perf();film.on=true;};
  window.requestAnimationFrame=run=>film.on?film.queue.push(run):raf(run);
  Date.now=()=>film.on?film.at:date(); performance.now=()=>film.on?film.at-film.base:perf();
  film.step=ms=>{film.at+=ms;const now=film.queue;film.queue=[];for(const run of now)run(film.at-film.base);};
  film.stop=()=>{film.on=false;for(const run of film.queue.splice(0))raf(run);};
 });
 try{
  await tab.goto('http://127.0.0.1:3101/tra-da');
  const report=await tab.evaluate(async()=>{
   localStorage.setItem('locly-lift-warned','1');localStorage.setItem('locly-lift-calm','0');localStorage.setItem('locly-lift-muted','1');localStorage.setItem('locly-lift-nights','9');
   const module={exports:{}};new Function('require','module',await(await fetch('/__rules.js')).text())(()=>({randomUUID:()=>'night-'+Math.random()}),module);
   const rules=module.exports,words=window.TeaGameWords.vi,t=(key,values={})=>(words[key]||key).replace(/\{(\w+)\}/g,(_,name)=>values[name]);
   const seeded=seed=>()=>{seed=(seed+0x6D2B79F5)|0;let v=Math.imul(seed^(seed>>>15),1|seed);v^=v+Math.imul(v^(v>>>7),61|v);return((v^(v>>>14))>>>0)/4294967296;};
   const wait=ms=>new Promise(done=>setTimeout(done,ms));
   let mail=[],row=null;
   const later=(ms,run)=>mail.push([film.at+ms,run]);
   const ui=TeaLiftUI({api:async()=>({}),t,toast(){},myId:()=>'me',hasMates:()=>false,askTable(){},onShow(){},send(input,reply){later(110,()=>{const ok=rules.vote(row,'me',input,film.at);later(110,(view=>()=>reply({ok:true,lift:view}))(rules.view(row,film.at)));if(ok)tell();});}});
   const tell=()=>{const view=rules.view(row,film.at);later(90+(row.version*37)%90,()=>ui.update(view));};
   const stage=document.querySelector('#lift-stage'),canvas=stage.querySelector('canvas'),small=document.createElement('canvas');small.width=130;small.height=180;const probe=small.getContext('2d',{willReadFrequently:true});
   const real=row=>row.people.filter(p=>!p.ghost),lastIn=row=>Math.max(row.openAt+300,...real(row).map(p=>p.arriveAt));
   const best=row=>row.ambush?.doomed?row.ambush.burstAt+500:lastIn(row);
   // A night played by the rules alone up to the call before the one that is wanted.
   const reach=want=>{for(let seed=1;seed<4000;seed++){const at=Date.now()+1200;let r=rules.create({players:['me'],names:{me:'A'},tableId:'t',at,rng:seeded(seed)});while(r.status==='active'){rules.step(r,r.phaseUntil);if(r.status!=='active')break;if(want(r))return{seed,round:r.round};rules.vote(r,'me',{choice:'close',round:r.round},best(r));}}};
   const report={};window.sheets={};
   for(const [name,want,press,from,cells] of [
    ['walk',r=>r.round===2&&real(r).length>=2&&!r.ambush,r=>lastIn(r)+150,r=>r.openAt-1500,100],
    ['sign',r=>r.round>3&&!r.ambush&&real(r).length===1&&r.people.some(p=>p.ghost&&p.look!=='normal'),r=>lastIn(r)+100,r=>r.people[1].revealAt-400,70],
    ...['ceiling','wall','door','floor','blackout'].flatMap(kind=>[['behind-'+kind,r=>r.ambush&&!r.ambush.doomed&&r.ambush.kind===kind,r=>lastIn(r)+80,r=>r.ambush.burstAt-300,60],['ahead-'+kind,r=>r.ambush?.doomed&&r.ambush.kind===kind,r=>r.ambush.burstAt+650,r=>r.ambush.burstAt-300,70]]),
    ['left-alone',r=>r.round>2&&!r.ambush&&r.people.length===2&&real(r).length===2,r=>r.people[0].arriveAt-500,r=>r.people[0].arriveAt-900,60],
    ['left-ghost',r=>r.round>2&&!r.ambush&&r.people.length===2&&real(r).length===1,r=>r.people[0].arriveAt-700,r=>r.people[0].arriveAt-1200,60],
    ['death-sign',r=>r.round>2&&!r.ambush&&r.people.some(p=>p.ghost&&p.look==='smile'),()=>Infinity,r=>r.people.find(p=>p.ghost).revealAt-200,40],
    ['death-rush',r=>r.ambush&&!r.ambush.doomed&&r.ambush.kind==='door',()=>Infinity,r=>r.ambush.burstAt-200,40],
   ]){
    const found=reach(want);if(!found){report[name]='not found';continue;}
    row=null;mail=[];const now=Date.now();
    // Same night again, moved so that the wanted call opens in a moment.
    const shift=()=>{const r=rules.create({players:['me'],names:{me:'A'},tableId:'t',at:0,rng:seeded(found.seed)});while(r.round<found.round-1){rules.step(r,r.phaseUntil);rules.vote(r,'me',{choice:'close',round:r.round},best(r));}return r;};
    const opens=shift().phaseUntil,start=Math.floor(now+3600-opens),r=rules.create({players:['me'],names:{me:'A'},tableId:'t',at:start,rng:seeded(found.seed)});
    while(r.round<found.round-1){rules.step(r,r.phaseUntil);rules.vote(r,'me',{choice:'close',round:r.round},best(r));}
    row=r;row.slam=row.taken=row.scare=row.notice=null;const early=rules.view(row,Date.now());ui.update(early);await wait(1100);
    film.start();
    const sheet=document.createElement('canvas');sheet.width=1500;sheet.height=Math.ceil(cells/10)*208;const pen=sheet.getContext('2d'),moves=[];
    let n=0,next=0,begin,last=null,pressed=false,ticks=0,decoded=false;
    for(let frame=0;frame<60*40&&n<cells;frame++){
     film.step(1000/60);
     if(++ticks%3===0){const version=row.version;rules.step(row,film.at);if(row.version!==version)tell();}
     for(const item of mail.filter(entry=>entry[0]<=film.at)){mail.splice(mail.indexOf(item),1);item[1]();}
     if(row.round===found.round&&!decoded&&film.at>row.openAt+250){decoded=true;await wait(500);}
     if(row.status==='active'&&row.phase==='open'&&row.round===found.round&&!pressed&&film.at>=press(row)){pressed=true;stage.querySelector('.lift-shut').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0}));}
     if(row.round<found.round&&!(name==='walk'&&film.at>=opens+start-1500))continue;
     begin??=name==='walk'?opens+start-1500:from(row);if(film.at<begin)continue;
     probe.drawImage(canvas,canvas.width*.297,0,canvas.width*.406,canvas.height,0,0,130,180);const pixels=probe.getImageData(0,0,130,180).data;
     if(last){let sum=0;for(let i=0;i<pixels.length;i+=4)sum+=Math.abs(pixels[i]-last[i])+Math.abs(pixels[i+1]-last[i+1])+Math.abs(pixels[i+2]-last[i+2]);moves.push(+(sum/pixels.length).toFixed(2));}
     last=pixels;
     if(film.at>=next){next=Math.max(next,film.at-1)+110;pen.drawImage(canvas,canvas.width*.297,0,canvas.width*.406,canvas.height,n%10*150,Math.floor(n/10)*208,148,206);n++;}
     if(frame%40===0)await wait(0);
    }
    film.stop();window.sheets[name]=sheet;
    const sorted=[...moves].sort((a,b)=>a-b),cuts=[];moves.forEach((m,i)=>{if(i>1&&i<moves.length-2&&m>3&&m>4*Math.max(.4,(moves[i-1]+moves[i+1]+moves[i-2]+moves[i+2])/4))cuts.push([Math.round(i*1000/60),m]);});
    report[name]={seed:found.seed,round:found.round,median:sorted[moves.length>>1],max:sorted.at(-1),cuts};
   }
   return report;
  });
  await tab.addStyleTag({content:'dialog{display:none!important}'});
  for(const name of await tab.evaluate(()=>Object.keys(window.sheets))){
   const size=await tab.evaluate(async([name])=>{const c=window.sheets[name];let box=document.querySelector('#film-sheet');if(!box){box=document.createElement('div');box.id='film-sheet';box.style.cssText='position:fixed;left:0;top:0;z-index:2147483647;background:#000';document.documentElement.append(box);}box.replaceChildren(c);return[c.width,c.height];},[name]);
   await tab.setViewportSize({width:size[0],height:size[1]});await tab.locator('#film-sheet canvas').screenshot({path:'E:/blogger/output/film-'+name+'.png'});
  }
  return{report,errors:errors.slice(0,5)};
 }finally{await context.close();}
}
