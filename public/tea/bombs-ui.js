window.TeaBombsUI=function(cafe){
  'use strict';
  const R=TeaBombsRules,sound=TeaTofuSound();
  const A=TeaArcade(cafe,{key:'bombs',how:4,sound,makeScene:canvas=>TeaBombsScene(canvas),worth:row=>t('Score',{n:row.best}),
    play,update,frame,paint:paintGame,keydown,reset,hidden:release});
  const {S,t,el,button,panel,hud,people,tip}=A;
  const timer=el('b','',hud),alive=el('span','',hud),warning=el('div','',A.stage,'bombs-warning');
  const roster=el('div',null,A.stage,'bombs-roster'),pad=el('div',null,A.stage,'bombs-pad'),actions=el('div',null,A.stage,'bombs-actions');
  const directions=[[1,'↑','Up'],[4,'←','Left'],[2,'→','Right'],[3,'↓','Down']];
  const arrows=directions.map(([dir,label,name])=>{const node=el('button',label,pad);node.type='button';node.dataset.dir=dir;node.dataset.word=name;return node;});
  const bombButton=el('button','',actions,'bombs-plant'),skillButton=el('button','',actions,'bombs-skill'),hint=el('small','',actions);
  bombButton.type=skillButton.type='button';
  const keys=new Map(),colors=['#67ead6','#ffbc6a','#f6a6d8','#b3b3ff'],demo=R.start(17,R.CAST);
  let picked='spin',choosing=false,pendingChoice=false,seq=0,dir=0,sentAt=-Infinity,actionAt={bomb:-Infinity,skill:-Infinity},pending=[],ghosts=[],heard=0,ended=false,clockOffset=null;
  const text=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
  const run=()=>S.solo?.run||S.game?.run;
  const local=()=>S.solo?0:S.game?.players.findIndex(p=>p.id===cafe.myId())??-1;
  const me=()=>run()?.players[local()];
  const time=()=>S.solo?S.solo.run?.now||0:Math.max(0,(clockOffset===null?A.now():Date.now()-clockOffset)-(S.game?.startAt||0));
  const playing=()=>S.showing&&!ended&&me()?.alive&&(S.solo?.phase==='play'||S.game?.phase==='play'&&S.game.status==='active'&&cafe.connected())&&!document.hidden&&!document.querySelector('dialog[open]')&&!document.body.classList.contains('portrait-blocked');
  function reset(){keys.clear();pending=[];ghosts=[];seq=dir=heard=0;sentAt=-Infinity;actionAt={bomb:-Infinity,skill:-Infinity};ended=false;clockOffset=null;choosing=pendingChoice=false;roster.hidden=pad.hidden=actions.hidden=warning.hidden=true;}
  function play(given){reset();S.solo={id:given.id,seed:given.seed,phase:'choose',t:0,actions:[],run:null};picked='spin';select();}
  function select(){
    choosing=true;const card=A.openPanel('choose');el('h2',t('Choose'),card);el('p',t('Pick'),card);
    const grid=el('div',null,card,'bombs-choices');
    for(const character of R.CAST){
      const cell=button('',grid,()=>{picked=character;for(const node of grid.children)node.setAttribute('aria-pressed',String(node.dataset.character===picked));},'bombs-character');
      cell.dataset.character=character;cell.setAttribute('aria-pressed',String(character===picked));
      const img=el('img',null,cell);img.src='/assets/tea/stones/'+character+'-card.webp';img.alt='';
      el('strong',t('_'+character),cell);el('b',t('Skill_'+character),cell);el('small',t('Detail_'+character),cell);
    }
    const row=el('div',null,card,'arcade-actions');button(t('Confirm'),row,confirm,'primary');el('p','',card,'bombs-ready');paintGame();
  }
  function confirm(){
    if(pendingChoice)return;
    if(S.solo){
      const n=R.CAST.indexOf(picked);S.solo.character=picked;S.solo.run=R.start(S.solo.seed,[picked,R.CAST[(n+1)%3],R.CAST[(n+2)%3],picked],true);S.solo.t=0;
      choosing=false;A.shut();A.recount(S.solo);A.paint();return;
    }
    pendingChoice=true;paintGame();
    if(cafe.send({game:S.game.id,type:'choose',character:picked},reply=>{pendingChoice=false;if(reply?.ok===false)cafe.toast(A.errorText({code:reply.code,message:reply.error}));paintGame();})===false){pendingChoice=false;cafe.toast(t('Offline'));paintGame();}
  }
  function update(row){
    if(!S.showing&&row?.players.some(p=>p.id===cafe.myId()&&p.left))return;
    const change=A.take(row);if(!change)return;
    if(change.fresh){reset();picked='spin';const id=row.id,before=Date.now();cafe.api('/api/tea/bombs').then(({bombs})=>{if(S.game?.id===id&&bombs?.id===id&&Date.now()-before<2000)clockOffset=(Date.now()+before)/2-bombs.serverNow;}).catch(()=>{});}
    const mine=me();seq=Math.max(seq,mine?.seq||0);pending=pending.filter(a=>a[1]>(mine?.seq||0));ghosts=ghosts.filter(g=>g.seq>(mine?.seq||0));
    if(row.phase==='select'){if(panel.dataset.kind!=='choose')select();}
    else if(choosing){choosing=false;A.shut();}
    if(row.status==='finished'&&!ended)results();paintGame();
  }
  function packet(type,nextDir=0){
    if(!playing())return false;
    if(type!=='dir'&&S.clock-actionAt[type]<.12)return false;
    const p=me(),n=++seq,at=Math.max(0,Math.floor(time()/R.STEP)*R.STEP),input={seq:n,type,dir:nextDir};
    if(type!=='dir')actionAt[type]=S.clock;
    if(S.solo){const action=[S.solo.run.now,n,type,nextDir];S.solo.actions.push(action);R.input(S.solo.run,0,input);}
    else{
      const action=[at,n,type,nextDir];pending.push(action);
      if(type==='bomb')ghosts.push({seq:n,owner:local(),x:p.x,y:p.y,at:run().now+R.FUSE});
      const reply=type==='dir'?undefined:result=>{if(result?.ok===false){pending=pending.filter(a=>a[1]!==n);ghosts=ghosts.filter(g=>g.seq!==n);cafe.toast(A.errorText({code:result.code,message:result.error}));}};
      if(cafe.send({game:S.game.id,...input},reply)===false){pending=pending.filter(a=>a[1]!==n);ghosts=ghosts.filter(g=>g.seq!==n);return false;}
    }
    sentAt=S.clock;return true;
  }
  function direction(){const next=[...keys.values()].at(-1)||0;if(next===dir)return;dir=next;for(const node of arrows)node.classList.toggle('held',+node.dataset.dir===dir);packet('dir',dir);}
  function release(){keys.clear();if(dir){dir=0;packet('dir',0);}for(const node of arrows)node.classList.remove('held');}
  const keyDirs={KeyW:1,ArrowUp:1,KeyD:2,ArrowRight:2,KeyS:3,ArrowDown:3,KeyA:4,ArrowLeft:4};
  function keydown(e){
    if(!playing())return false;
    if(keyDirs[e.code]){if(!e.repeat){keys.set(e.code,keyDirs[e.code]);direction();}return true;}
    if(e.code==='Space'||e.code==='KeyE'){if(!e.repeat)packet(e.code==='Space'?'bomb':'skill');return true;}return false;
  }
  document.addEventListener('keyup',e=>{if(keys.delete(e.code)){e.preventDefault();direction();}});window.addEventListener('blur',release);
  for(const node of arrows){
    node.addEventListener('pointerdown',e=>{if(!playing()||e.button)return;e.preventDefault();sound.unlock();node.setPointerCapture(e.pointerId);keys.set(e.pointerId,+node.dataset.dir);direction();});
    for(const name of ['pointerup','pointercancel','lostpointercapture'])node.addEventListener(name,e=>{if(keys.delete(e.pointerId))direction();});
    node.addEventListener('click',e=>{if(e.detail===0&&playing()){packet('dir',+node.dataset.dir);setTimeout(()=>{if(playing())packet('dir',dir);},190);}});
  }
  for(const [node,type]of [[bombButton,'bomb'],[skillButton,'skill']]){
    node.addEventListener('pointerdown',e=>{if(!playing()||e.button)return;e.preventDefault();sound.unlock();packet(type);});
    node.addEventListener('click',e=>{if(e.detail===0)packet(type);});
  }
  function paintGame(){
    people.hidden=tip.hidden=true;const state=run(),show=!!state&&!choosing;
    hud.hidden=roster.hidden=!show;pad.hidden=actions.hidden=!show||ended;if(!show)warning.hidden=true;
    bombButton.disabled=!playing()||state?.bombs.filter(b=>b.owner===local()).length>=(me()?.capacity||0);
    skillButton.disabled=!playing()||(me()?.skillAt||0)>(state?.now||0)||me()?.character==='mochi'&&me().shield>0;
    text(bombButton,'💣 '+t('Bomb'));for(const node of arrows)node.setAttribute('aria-label',t(node.dataset.word));
    if(choosing&&S.game){
      const ready=panel.querySelector('.primary'),mine=S.game.players[local()];
      if(ready){ready.disabled=pendingChoice||mine?.ready;text(ready,t(mine?.ready?'Wait':'Confirm'));}
      const status=panel.querySelector('.bombs-ready');if(status)text(status,t('ReadyCount',{n:S.game.players.filter(p=>p.ready).length,total:S.game.players.length}));
    }
    if(!state)return;
    if(roster.children.length!==state.players.length){roster.replaceChildren();for(const p of state.players){const chip=el('div',null,roster,'bombs-player'),img=el('img',null,chip);img.alt='';el('b','',chip);el('small','',chip);}}
    state.players.forEach((p,i)=>{
      const chip=roster.children[i],img=chip.querySelector('img');chip.style.setProperty('--seat',colors[i]);chip.classList.toggle('out',!p.alive);
      if(img.dataset.cast!==p.character){img.dataset.cast=p.character;img.src='/assets/tea/stones/'+p.character+'-card.webp';}
      text(chip.querySelector('b'),(i===local()?t('You'):S.game?.players[i]?.name||t('Bot',{n:i})));
      text(chip.querySelector('small'),p.alive?'💣 '+p.capacity+' · ✦ '+p.range+(p.shield?' · ◇':''):t('Out'));
    });
  }
  function results(){
    ended=true;release();const alone=!!S.solo,state=run(),card=A.openPanel(alone?'result':'scores');
    const winners=alone?state.winners:S.game.result.winners;
    el('h2',alone?t(winners.includes(0)?'Victory':'Loss'):winners.length?t('Winner',{names:winners.map(id=>S.game.players.find(p=>p.id===id)?.name||'').join(', ')}):t('Draw'),card);
    const p=me();if(p)el('p',t('Stats',{kills:p.kills,crates:p.crates,seconds:Math.floor(state.now/1000)}),card);
    const row=el('div',null,card,'arcade-actions');button(t('Back'),row,A.close);
    if(cafe.hasMates())button(t('Table'),row,()=>{A.close();cafe.askTable();});
    if(alone){button(t('Again'),row,A.startSolo,'primary');A.showSaved(card,S.solo.saving);}else A.board(card);paintGame();
  }
  function frame(ms){
    const row=S.solo,state=run();if(!state)return S.scene.frame({run:demo,clock:S.clock});
    if(row?.phase==='count'){if(A.countdown(row,ms))paintGame();}
    else if(row?.phase==='play'){
      row.t+=ms;R.advance(state,row.t);
      if(state.out&&!ended){row.phase='end';row.saving=A.save(row.id,{character:row.character,actions:row.actions});results();}
    }
    if(!row&&S.game?.phase==='ready'){
      const n=Math.max(0,Math.ceil((S.game.startAt-(clockOffset===null?A.now():Date.now()-clockOffset))/1000));
      if(S.counted!==n){S.counted=n;A.say(n?String(n):'');sound.count(!n);}
    }else if(!row&&S.counted){S.counted=0;A.say('');}
    if(playing()&&(!row||dir)&&S.clock-sentAt>=.25)packet('dir',dir);
    if(!row&&!cafe.connected())release();
    const i=local(),p=me();
    text(timer,t('Time',{n:Math.max(0,Math.ceil((R.MOST-state.now)/1000))}));text(alive,t('Alive',{n:state.players.filter(p=>p.alive).length}));
    bombButton.disabled=!playing()||state.bombs.filter(b=>b.owner===i).length>=(p?.capacity||0);
    const cool=Math.max(0,Math.ceil(((p?.skillAt||0)-state.now)/1000));skillButton.disabled=!playing()||!!cool||p?.character==='mochi'&&p.shield>0;
    text(skillButton,t('Skill_'+(p?.character||'spin'))+(cool?' · '+t('Cooldown',{n:cool}):''));
    text(hint,p?.character==='smash'?t('KickNeed'):t('Keys'));
    const until=state.ring?R.COLLAPSE+state.ring*R.RING_MS:R.COLLAPSE;
    warning.hidden=ended||choosing||p?.alive&&until-state.now>5000;
    text(warning,!row&&!cafe.connected()?t('Offline'):p&&!p.alive?t('Watch'):state.ring?t('Shrink'):t('Soon',{n:Math.max(0,Math.ceil((until-state.now)/1000))}));
    if(!row&&!cafe.connected())warning.hidden=false;
    for(const e of state.events)if(e.n>heard){heard=e.n;if(e.type==='boom')sound.chop(0,true);if(e.type==='block')sound.chop(0,false);if(e.type==='item')sound.count(true);}
    const players=state.players.slice(),at=time();if(!row&&i>=0&&p?.alive)players[i]=R.project(state,i,at,pending);
    S.scene.frame({run:state,players,time:row?state.now:Math.min(at,state.now+450),clock:S.clock,mine:i,ghosts});
    if(S.clock-(S.rosterAt||0)>.2){S.rosterAt=S.clock;paintGame();}
  }
  return A.ui;
};
