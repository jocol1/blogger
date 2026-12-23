// A contact sheet of every ambush and of what happens to whoever is shut out, drawn by the real screen code from
// made-up server messages, so each moment can be looked at. Needs tests/preview.js on port 3101.
async(page)=>{
 const context=await page.context().browser().newContext({viewport:{width:2130,height:1480},serviceWorkers:'block'}),tab=await context.newPage(),errors=[];
 tab.on('pageerror',e=>errors.push(e.message)); // the café itself loses its page at the very end
 try{
  await tab.goto('http://127.0.0.1:3101/tra-da');
  await tab.evaluate(async()=>{
   localStorage.setItem('locly-lift-warned','1');localStorage.setItem('locly-lift-calm','0');
   const words=window.TeaGameWords.vi,t=(key,values={})=>(words[key]||key).replace(/\{(\w+)\}/g,(_,name)=>values[name]);
   const ui=TeaLiftUI({api:async()=>({}),t,toast(){},myId:()=>'me',hasMates:()=>false,send(){},askTable(){},onShow(){}});
   const kinds={ceiling:'crawler',wall:'crawler',floor:'crawler',door:'runner',blackout:'runner'},who=['congnhan','shipper','xoi','yta','banhmi'];
   const canvas=document.querySelector('#lift-stage canvas'),moments=[['b',.12],['b',.5],['b',.88],['t',900],['t',1400],['t',1850],['t',2500]];
   const W=212,H=294,sheet=document.createElement('canvas');sheet.width=W*(moments.length+3);sheet.height=H*5;const c=sheet.getContext('2d');
   const frame=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
   let version=1;
   for(const [r,kind] of Object.keys(kinds).entries()){
    const person={key:'2-0',resident:who[r],look:'normal',appearsAt:1000,revealAt:1000,arriveAt:5000,aboard:false},ambush={kind,by:kinds[kind],ahead:true,burstAt:3000,arriveAt:4500};
    const row=(phase,time,extra)=>({id:'night'+r,version:++version,tableId:'t',mode:'solo',status:'active',phase,tells:['eyes'],cast:who,scare:null,slam:null,taken:null,notice:null,ambush:null,left:0,leftMax:2,round:2,rounds:14,floor:[4,8,2,3,4][r],clock:'0:00',phaseUntil:99999,openAt:900,closedAt:0,paused:false,saved:1,people:[person],players:[{id:'me',name:'A',away:false,choice:null}],need:1,result:null,serverNow:time,...extra});
    ui.update(row('open',1500,{ambush}));
    await new Promise(done=>setTimeout(done,r?300:1500)); // pictures arrive
    let shut=false;
    for(const [n,[type,at]] of moments.entries()){
     if(type==='b')ui.update(row('open',3000+at*1500,{ambush}));
     else{const taken={round:2,key:'2-0',resident:who[r],kind,by:kinds[kind],forced:true},closed={ambush:null,closedAt:4400,taken};
      if(!shut){shut=true;ui.update(row('travel',4400,closed));await frame();}
      ui.update(row('travel',4400+at,closed));}
     await frame();c.drawImage(canvas,380,0,520,720,W*n,H*r,W-4,H-4);
    }
    // The last three columns: the same thing coming from behind someone who will make it.
    const near={...person,arriveAt:3900},behind={...ambush,ahead:false};
    for(const [n,at] of [.12,.5,.88].entries()){ui.update({...row('open',3000+at*1500,{ambush:behind,people:[near]}),id:'behind'+r});if(!n)await new Promise(done=>setTimeout(done,250));ui.update({...row('open',3000+at*1500,{ambush:behind,people:[near]}),id:'behind'+r});await frame();c.drawImage(canvas,380,0,520,720,W*(moments.length+n),H*r,W-4,H-4);}
   }
   sheet.style.cssText='position:fixed;inset:0;background:#000';window.contactSheet=sheet;
  });
  const seen=[...errors];
  await tab.evaluate(()=>document.body.replaceChildren(window.contactSheet));
  await tab.locator('canvas').last().screenshot({path:'E:/blogger/output/lift-ambush.png'});
  if(seen.length)throw Error(seen.join('\n'));return{ok:true};
 }finally{await context.close();}
}
