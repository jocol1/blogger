window.TeaTrapsUI=function(cafe){
  'use strict';
  const R=TeaTrapsRules,sound=TeaTofuSound();
  const A=TeaArcade(cafe,{key:'traps',how:4,sound,makeScene:canvas=>TeaTrapsScene(canvas),worth:row=>t('Score',{n:row.best}),play,update,frame,paint:paintGame,keydown,reset,hidden:release});
  const {S,t,el,button,panel,hud,people,tip}=A;
  const roundText=el('b','',hud),phaseText=el('span','',hud),timer=el('b','',hud),roster=el('div',null,A.stage,'traps-roster');
  const build=el('div',null,A.stage,'traps-build'),palette=el('div',null,build,'traps-palette'),pass=button('',build,()=>packet('pass'),'traps-pass');
  const icons={bridge:'🪵',crate:'📦',spikes:'🔺',spring:'↟',saw:'⚙'};
  const cards=[0,1,2].map(slot=>{const root=button('',palette,()=>{selected=me()?.draft[slot]||'bridge';paintGame();},'traps-piece');const icon=el('span','',root),name=el('b','',root);return{root,icon,name};});
  const controls=el('div',null,A.stage,'traps-controls'),left=el('button','←',controls),right=el('button','→',controls),jump=el('button','',controls,'traps-jump'),skill=el('button','',controls,'traps-skill'),help=el('div','',A.stage,'traps-help');
  for(const node of[left,right,jump,skill])node.type='button';A.canvas.tabIndex=0;
  const keys=new Map(),colors=['#63d9c5','#ffbf78','#f39ed4','#aaa9ff'],demo=R.start(4,R.CAST);
  let picked='spin',choosing=false,choicePending=false,placePending=false,ended=false,selected='bridge',cursor={x:6,y:11},seq=0,dir=0,pending=[],sentAt=-Infinity,actionAt={jump:-Infinity,skill:-Infinity},clockOffset=null,heard=0,counted=-1,paintAt=0;
  const text=(n,v)=>{if(n.textContent!==String(v))n.textContent=v;};
  const run=()=>S.solo?.run||S.game?.run,local=()=>S.solo?0:S.game?.players.findIndex(p=>p.id===cafe.myId())??-1,me=()=>run()?.players[local()];
  const time=()=>S.solo?S.solo.run?.now||0:Math.max(0,(clockOffset===null?A.now():Date.now()-clockOffset)-(S.game?.startAt||0));
  const allowed=()=>S.showing&&!choosing&&!ended&&me()?.active&&(S.solo?.phase==='play'||!S.solo&&S.game?.status==='active'&&cafe.connected())&&!document.hidden&&!document.querySelector('dialog[open]')&&!document.body.classList.contains('portrait-blocked');
  const canBuild=()=>allowed()&&run().phase==='build'&&!me().placed&&!placePending;
  const canRace=()=>allowed()&&run().phase==='race'&&me().alive&&!me().finished;
  function reset(){keys.clear();pending=[];seq=dir=heard=0;sentAt=-Infinity;actionAt={jump:-Infinity,skill:-Infinity};clockOffset=null;ended=choosing=choicePending=placePending=false;selected='bridge';cursor={x:6,y:11};counted=-1;paintAt=0;build.hidden=controls.hidden=roster.hidden=help.hidden=true;}
  function play(given){reset();S.solo={id:given.id,seed:given.seed,phase:'choose',t:0,actions:[],run:null};picked='spin';select();}
  function select(){
    choosing=true;const card=A.openPanel('choose');el('h2',t('Choose'),card);el('p',t('Pick'),card);const grid=el('div',null,card,'traps-choices');
    for(const character of R.CAST){const cell=button('',grid,()=>{picked=character;for(const n of grid.children)n.setAttribute('aria-pressed',String(n.dataset.character===picked));},'traps-character');cell.dataset.character=character;cell.setAttribute('aria-pressed',String(character===picked));const img=el('img',null,cell);img.alt='';img.src='/assets/tea/stones/'+character+'-card.webp';el('strong',t('_'+character),cell);el('b',t('Skill_'+character),cell);el('small',t('Detail_'+character),cell);}
    const row=el('div',null,card,'arcade-actions');button(t('Confirm'),row,confirm,'primary');el('p','',card,'traps-ready');paintGame();
  }
  function confirm(){
    if(choicePending)return;
    if(S.solo){const n=R.CAST.indexOf(picked);S.solo.character=picked;S.solo.run=R.start(S.solo.seed,[picked,R.CAST[(n+1)%3],R.CAST[(n+2)%3],picked],true);S.solo.phase='play';S.solo.t=0;choosing=false;A.shut();A.paint();return;}
    const id=S.game.id;choicePending=true;paintGame();
    if(cafe.send({game:id,type:'choose',character:picked},reply=>{if(S.game?.id!==id)return;choicePending=false;if(reply?.ok===false)cafe.toast(A.errorText({code:reply.code,message:reply.error}));paintGame();})===false){choicePending=false;cafe.toast(t('Offline'));paintGame();}
  }
  function update(row){
    if(!S.showing&&row?.players.some(p=>p.id===cafe.myId()&&p.left))return;const change=A.take(row);if(!change)return;
    if(change.fresh){reset();picked='spin';const id=row.id,before=Date.now();cafe.api('/api/tea/traps').then(({traps})=>{if(S.game?.id===id&&traps?.id===id&&Date.now()-before<2000)clockOffset=(Date.now()+before)/2-traps.serverNow;}).catch(()=>{});}
    const p=me();seq=Math.max(seq,p?.seq||0,row.seen?.[local()]||0);pending=pending.filter(c=>c.seq>(p?.seq||0)&&c.round===row.run.round);if(p?.placed)placePending=false;
    if(row.phase==='select'){if(panel.dataset.kind!=='choose')select();}else if(choosing){choosing=false;A.shut();}
    if(row.status==='finished'&&!ended)results();paintGame();
  }
  function packet(type,extra={}){
    const building=['place','pass'].includes(type);if(building?!canBuild():!canRace())return false;
    if(type==='place'&&!R.canPlace(run(),local(),extra.kind,extra.x,extra.y))return false;
    if(actionAt[type]!==undefined&&S.clock-actionAt[type]<.12)return false;
    if(actionAt[type]!==undefined)actionAt[type]=S.clock;
    const state=run(),n=++seq,msg={seq:n,round:state.round,type,...extra},at=Math.floor(time()/R.STEP)*R.STEP;
    if(S.solo){
      const a=[state.now,n,state.round,type];if(type==='dir')a.push(extra.dir);if(type==='place')a.push(extra.x,extra.y,extra.kind);
      S.solo.actions.push(a);R.input(state,0,msg);
    }else{
      const id=S.game.id;if(building)placePending=true;else pending.push({...msg,t:at});
      const reply=type==='dir'?undefined:result=>{if(S.game?.id!==id)return;if(building)placePending=false;if(result?.ok===false){pending=pending.filter(c=>c.seq!==n);cafe.toast(A.errorText({code:result.code,message:result.error}));}paintGame();};
      if(cafe.send({game:id,t:at,...msg},reply)===false){placePending=false;pending=pending.filter(c=>c.seq!==n);return false;}
    }
    sentAt=S.clock;paintGame();return true;
  }
  function place(){packet('place',{kind:selected,x:cursor.x,y:cursor.y});}
  function direction(){const next=[...keys.values()].at(-1)||0;if(next===dir)return;dir=next;left.classList.toggle('held',dir===-1);right.classList.toggle('held',dir===1);packet('dir',{dir});}
  function release(){keys.clear();if(dir){dir=0;packet('dir',{dir:0});}left.classList.remove('held');right.classList.remove('held');}
  function keydown(e){
    if(canBuild()){
      if(['Digit1','Digit2','Digit3'].includes(e.code)){selected=me().draft[Number(e.code[5])-1];paintGame();return true;}
      if(e.code.startsWith('Arrow')){cursor.x=Math.max(4,Math.min(23,cursor.x+(e.code==='ArrowLeft'?-1:e.code==='ArrowRight'?1:0)));cursor.y=Math.max(4,Math.min(12,cursor.y+(e.code==='ArrowUp'?-1:e.code==='ArrowDown'?1:0)));return true;}
      if(e.code==='Enter'&&!e.target.closest?.('button')){if(!e.repeat)place();return true;}return false;
    }
    if(!canRace())return false;
    const d={KeyA:-1,ArrowLeft:-1,KeyD:1,ArrowRight:1}[e.code];
    if(d){if(!e.repeat){keys.set(e.code,d);direction();}return true;}
    if(e.code==='Space'||e.code==='KeyW'||e.code==='ArrowUp'||e.code==='KeyE'){if(!e.repeat)packet(e.code==='KeyE'?'skill':'jump');return true;}return false;
  }
  document.addEventListener('keyup',e=>{if(keys.delete(e.code)){e.preventDefault();direction();}});window.addEventListener('blur',release);
  for(const [node,d]of[[left,-1],[right,1]]){
    node.addEventListener('pointerdown',e=>{if(!canRace()||e.button)return;e.preventDefault();node.setPointerCapture(e.pointerId);keys.set(e.pointerId,d);direction();});
    for(const name of['pointerup','pointercancel','lostpointercapture'])node.addEventListener(name,e=>{if(keys.delete(e.pointerId))direction();});
    node.addEventListener('click',e=>{if(e.detail===0){packet('dir',{dir:d});setTimeout(()=>{if(canRace())packet('dir',{dir});},180);}});
  }
  for(const [node,type]of[[jump,'jump'],[skill,'skill']]){node.addEventListener('pointerdown',e=>{if(!canRace()||e.button)return;e.preventDefault();sound.unlock();packet(type);});node.addEventListener('click',e=>{if(e.detail===0)packet(type);});}
  A.canvas.addEventListener('pointermove',e=>{if(canBuild())cursor=S.scene.pick(e.clientX,e.clientY);});
  A.canvas.addEventListener('pointerdown',e=>{if(!canBuild()||e.button)return;e.preventDefault();cursor=S.scene.pick(e.clientX,e.clientY);place();});
  function paintGame(){
    people.hidden=tip.hidden=true;const state=run(),show=!!state&&!choosing;
    hud.hidden=roster.hidden=help.hidden=!show;build.hidden=!show||state.phase!=='build'||ended;controls.hidden=!show||state.phase!=='race'||ended;
    text(pass,t('Pass'));text(jump,t('Jump'));left.setAttribute('aria-label',t('Left'));right.setAttribute('aria-label',t('Right'));
    if(choosing&&S.game){const ready=panel.querySelector('.primary'),p=S.game.players[local()];if(ready){ready.disabled=choicePending||p?.ready;text(ready,t(p?.ready?'Wait':'Confirm'));}const status=panel.querySelector('.traps-ready');if(status)text(status,t('ReadyCount',{n:S.game.players.filter(p=>p.ready).length,total:S.game.players.length}));}
    if(!state)return;
    if(!me()?.draft.includes(selected))selected=me()?.draft[0]||'bridge';
    cards.forEach((c,i)=>{const kind=me()?.draft[i]||'bridge';text(c.icon,icons[kind]);text(c.name,(i+1)+'. '+t('Kind_'+kind));c.root.disabled=!canBuild();c.root.setAttribute('aria-pressed',String(kind===selected));c.root.dataset.kind=kind;});pass.disabled=!canBuild();
    if(roster.children.length!==state.players.length){roster.replaceChildren();for(const p of state.players){const chip=el('div',null,roster,'traps-player');el('b','',chip);el('em','',chip);}}
    state.players.forEach((p,i)=>{const chip=roster.children[i];chip.style.setProperty('--seat',colors[i]);chip.classList.toggle('out',!p.active||state.phase==='race'&&!p.alive);text(chip.querySelector('b'),i===local()?t('You'):S.game?.players[i]?.name||t('Bot',{n:i}));text(chip.querySelector('em'),String(p.score)+(p.finished?' ★':''));});
  }
  function showRound(){
    const state=run(),card=A.openPanel('round');el('h2',t('Recap',{n:state.round}),card);if(state.recap.easy)el('p',t('Easy'),card);
    const table=el('table',null,card,'traps-round-table');state.players.forEach((p,i)=>{const row=el('tr',null,table);el('td',i===local()?t('You'):S.game?.players[i]?.name||t('Bot',{n:i}),row);el('td',t('Points',{n:p.score}),row);el('td',t('Delta',{n:p.delta}),row);});el('p','',card,'traps-next');release();
  }
  function results(){
    ended=true;release();const state=run(),alone=!!S.solo,card=A.openPanel(alone?'result':'scores'),winners=alone?state.winners:S.game.result.winners;
    const title=alone?t(!winners.length?'Draw':winners.includes(0)?winners.length>1?'Tie':'Victory':'Loss'):winners.length?t('Winner',{names:winners.map(id=>S.game.players.find(p=>p.id===id)?.name||'').join(', ')}):t('Draw');
    el('h2',title,card);if(me())el('p',t('Stats',{points:me().score,finishes:me().finishes}),card);
    const row=el('div',null,card,'arcade-actions');button(t('Back'),row,A.close);if(cafe.hasMates())button(t('Table'),row,()=>{A.close();cafe.askTable();});
    if(alone){button(t('Again'),row,A.startSolo,'primary');A.showSaved(card,S.solo.saving);}else A.board(card);paintGame();
  }
  function frame(ms){
    const solo=S.solo,state=run();if(!state)return S.scene.frame({run:demo,clock:S.clock});
    if(solo?.phase==='count')A.countdown(solo,ms);
    else if(solo?.phase==='play'){solo.t+=ms;R.advance(state,solo.t);if(state.out&&!ended){solo.phase='end';solo.saving=A.save(solo.id,{character:solo.character,actions:solo.actions});results();}}
    if(!choosing&&!ended){
      if(state.phase==='recap'){if(panel.dataset.kind!=='round')showRound();const next=panel.querySelector('.traps-next');if(next)text(next,t('Next',{n:Math.ceil((state.until-state.now)/1000)}));}
      else if(panel.dataset.kind==='round'){A.shut();selected=me()?.draft[0]||'bridge';cursor={x:6,y:11};paintGame();}
      if(state.phase==='ready'&&solo?.phase!=='count'){const n=Math.max(0,Math.ceil((state.until-state.now)/1000));if(n!==counted){counted=n;A.say(String(n));sound.count(!n);}}
      else if(counted!==-1){counted=-1;A.say('');}
    }
    if(canRace()&&(!solo||dir)&&S.clock-sentAt>=.2)packet('dir',{dir});if(!solo&&!cafe.connected())release();
    const players=state.players.slice(),i=local(),at=time();if(!solo&&i>=0&&state.phase==='race'&&me()?.alive)players[i]=R.project(state,i,at,pending);
    text(roundText,t('Round',{n:state.round}));text(phaseText,t(state.phase==='build'?'Build':state.phase==='race'?'Race':'Waiting'));text(timer,t('Time',{n:Math.max(0,Math.ceil((state.until-state.now)/1000))}));
    const p=players[i],cool=Math.max(0,Math.ceil(((p?.skillAt||0)-(solo?state.now:at))/1000));
    jump.disabled=left.disabled=right.disabled=!canRace();skill.disabled=!canRace()||cool>0||p?.character==='mochi'&&(p.grounded||p.airUsed);
    text(skill,t('Skill_'+(p?.character||'spin'))+(cool?' · '+t('Cooldown',{n:cool}):''));
    text(help,!solo&&!cafe.connected()?t('Offline'):state.phase==='build'?t(me()?.placed?'Placed':'PlaceHelp'):state.phase==='race'?t(me()?.alive?me().character==='mochi'&&p?.grounded?'AirHint':'RaceHelp':'Watch'):t('Waiting'));
    for(const e of state.events)if(e.n>heard){heard=e.n;if(e.type==='out'||e.type==='break')sound.chop(0,false);if(e.type==='finish')sound.count(true);}
    const ghost=canBuild()?{...cursor,kind:selected}:null;S.scene.frame({run:state,players,clock:S.clock,mine:i,cursor:ghost,valid:!!ghost&&R.canPlace(state,i,selected,cursor.x,cursor.y)});
    if(S.clock-paintAt>.2){paintAt=S.clock;paintGame();}
  }
  return A.ui;
};
