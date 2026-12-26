window.TeaPuffUI=function(cafe){
  'use strict';
  const R=TeaPuffRules,{sound,tone,noise}=TeaArcadeSound();
  const A=TeaArcade(cafe,{key:'puff',how:4,sound,makeScene:canvas=>TeaPuffScene(canvas),worth:row=>t('Score',{n:row.best}),
    play,update,frame,paint:paintGame,keydown,reset,hidden:cancel});
  const {S,t,el,button,panel,hud,people,tip,canvas}=A;
  const timer=el('b','',hud),dock=el('div',null,A.stage,'puff-dock'),meter=el('button',null,dock,'puff-meter');
  const status=el('b','',meter),track=el('span',null,meter),fill=el('i',null,track);
  const skill=button('',dock,special,'puff-skill'),gear=el('span','',A.stage,'puff-gear');
  meter.type='button';canvas.tabIndex=0;
  const colors=['#6affd7','#ffab48','#ff88b4','#c099ff'],demo=R.start(27,['spin','smash','mochi','spin']);
  const text=(el,v)=>{if(el.textContent!==String(v))el.textContent=v;};
  const run=()=>S.solo?.run||S.game?.run;
  const local=()=>S.solo?0:S.game?.players.findIndex(p=>p.id===cafe.myId())??-1;
  const me=()=>run()?.players[local()];
  const names=i=>i===local()?t('You'):S.game?.players[i]?.name||t('Bot',{n:i});
  const playing=()=>S.showing&&!ended&&me()?.active&&!me().down&&me().stun<=run().now&&
    (S.solo?.phase==='play'||S.game?.phase==='play'&&cafe.connected())&&!document.hidden&&!document.body.classList.contains('portrait-blocked');
  let angle=0,held=null,picked='spin',seq=0,choosing=false,pendingChoice=false,ended=false,heard=0,clockOffset=null,counted=-1;
  function reset(){
    held=clockOffset=null;angle=seq=heard=0;counted=-1;choosing=pendingChoice=ended=false;
    people.replaceChildren();people.hidden=tip.hidden=hud.hidden=dock.hidden=gear.hidden=true;
  }
  function play(given){reset();S.solo={...given,phase:'choose',t:0,actions:[]};picked='spin';select();}
  function select(){
    choosing=true;const card=A.openPanel('choose');el('h2',t('Choose'),card);el('p',t('Pick'),card);
    const grid=el('div',null,card,'puff-choices');
    for(const character of R.CAST){
      const cell=button('',grid,()=>{picked=character;for(const node of grid.children)node.setAttribute('aria-pressed',String(node.dataset.character===picked));},'puff-character');
      cell.dataset.character=character;cell.setAttribute('aria-pressed',String(character===picked));
      const img=el('img',null,cell);img.src='/assets/tea/stones/'+character+'-card.webp';img.alt='';
      el('strong',character[0].toUpperCase()+character.slice(1),cell);el('b',t('Skill_'+character),cell);el('small',t('Detail_'+character),cell);
    }
    const row=el('div',null,card,'arcade-actions');button(t('Confirm'),row,confirm,'primary');el('p','',card,'puff-ready');paintGame();
  }
  function confirm(){
    if(pendingChoice)return;
    if(S.solo){
      S.solo.character=picked;S.solo.run=R.practice(S.solo.seed,picked);S.solo.t=0;
      angle=me().angle;choosing=false;A.shut();A.recount(S.solo);A.paint();return;
    }
    pendingChoice=true;paintGame();
    if(cafe.send({game:S.game.id,type:'choose',character:picked},reply=>{pendingChoice=false;if(reply?.ok===false)cafe.toast(A.errorText({code:reply.code,message:reply.error}));paintGame();})===false){pendingChoice=false;cafe.toast(t('Offline'));paintGame();}
  }
  function update(row){
    if(!S.showing&&row?.players.some(p=>p.id===cafe.myId()&&p.left))return;
    const change=A.take(row);if(!change)return;
    if(change.fresh){reset();picked='spin';const id=row.id,before=Date.now();cafe.api('/api/tea/puff').then(({puff})=>{if(S.game?.id===id&&puff?.id===id&&Date.now()-before<2000)clockOffset=(Date.now()+before)/2-puff.serverNow;}).catch(()=>{});}
    const mine=me();seq=Math.max(seq,mine?.seq||0);
    if(change.fresh&&mine)angle=mine.angle;
    if(row.phase==='select'){if(panel.dataset.kind!=='choose')select();}
    else if(choosing){choosing=false;A.shut();}
    if(row.status==='finished'&&!ended)results();paintGame();
  }

  function send(type){
    const msg={seq:++seq,type,angle};
    if(S.solo){
      const state=run();if(S.solo.actions.length>=600)return false;
      const result=R.input(state,0,msg);if(result)S.solo.actions.push([state.now,type,angle]);return result;
    }
    if(!S.game||!cafe.connected())return false;
    return cafe.send({...msg,game:S.game.id},res=>{if(res?.ok===false)cafe.toast(A.errorText({code:res.code,message:res.error}));})!==false;
  }
  function begin(id){
    if(held||!playing()||me().fireAt>run().now)return;
    sound.unlock();
    if(send('hold'))held={id,t:S.solo?run().now:S.clock*1000,seq};
  }
  function release(id){
    if(!held||held.id!==id)return;
    held=null;send(playing()?'fire':'cancel');
  }
  function cancel(){if(held){held=null;send('cancel');}}
  function special(){
    if(!playing()||me().skillAt>run().now||me().burst)return;
    sound.unlock();if(send('skill'))held=null;
  }
  function aim(e){
    if(!playing())return;
    angle=S.scene.pick(e.clientX,e.clientY,me())??angle;
  }
  for(const node of [canvas,meter]){
    node.addEventListener('pointerdown',e=>{
      if(!playing()||!e.isPrimary||e.button||held)return;
      e.preventDefault();if(node===canvas)aim(e);
      node.setPointerCapture(e.pointerId);begin(e.pointerId);
    });
    node.addEventListener('pointermove',e=>{
      if(node===canvas&&(held?.id===e.pointerId||e.pointerType==='mouse'))aim(e);
    });
    node.addEventListener('pointerup',e=>{if(node===canvas&&held?.id===e.pointerId)aim(e);release(e.pointerId);});
    node.addEventListener('lostpointercapture',e=>{if(e.pointerId===held?.id)cancel();});
  }
  meter.addEventListener('click',e=>{if(!e.detail){begin('tap');release('tap');}});
  function keydown(e){
    if(!playing())return false;
    if(e.code==='Space'){if(!e.repeat)begin('space');return true;}
    if(e.code==='KeyE'){if(!e.repeat)special();return true;}
    if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
      angle=(angle+540+(e.code==='ArrowLeft'?-6:6))%360-180;return true;
    }
    return false;
  }
  document.addEventListener('keyup',e=>{if(e.code==='Space')release('space');});
  window.addEventListener('blur',cancel);
  function paintGame(){
    const state=run(),show=!!state&&!choosing&&!ended;
    hud.hidden=people.hidden=!show;dock.hidden=!show||!me()?.active;gear.hidden=tip.hidden=true;
    if(choosing&&S.game){
      const ready=panel.querySelector('.primary'),p=S.game.players[local()];
      if(ready){ready.disabled=pendingChoice||p?.ready;text(ready,t(p?.ready?'Wait':'Confirm'));}
      const label=panel.querySelector('.puff-ready');
      if(label)text(label,t('ReadyCount',{n:S.game.players.filter(p=>p.ready).length,total:S.game.players.length}));
    }
    if(!show)return;
    if(!playing())skill.disabled=meter.disabled=true;
    if(people.children.length!==state.players.length){
      people.replaceChildren();
      state.players.forEach((p,i)=>{
        const chip=el('span',null,people);chip.style.setProperty('--colour',colors[i]);
        el('b','',chip);el('strong','',chip);
      });
    }
    state.players.forEach((p,i)=>text(people.children[i].firstChild,(i===local()?'':'P'+(i+1)+' ')+names(i)));
  }
  function results(){
    ended=true;held=null;A.say('');
    const state=run(),solo=S.solo,card=A.openPanel(solo?'result':'scores');
    const wins=solo?state.winners:S.game.result.winners.map(id=>S.game.players.findIndex(p=>p.id===id));
    const title=S.game?.result.reason==='server_restart'?t('Restart'):!wins.length?t('Draw'):
      wins.includes(local())&&wins.length===1?t('Victory'):t('Winner',{names:wins.map(names).join(', ')});
    el('h2',title,card);
    if(me())el('p',t('Stats',me()),card);
    const table=el('table',null,card,'arcade-scores');
    state.players.map((p,i)=>({p,i})).sort((a,b)=>b.p.score-a.p.score).forEach(({p,i})=>{
      const row=el('tr',null,table,i===local()?'me':'');el('td',names(i),row);el('td',t('Score',{n:p.score}),row);
    });
    const awards=el('div',null,card,'puff-awards');
    for(const [field,key]of [['hits','AwardHits'],['self','AwardSelf'],['over','AwardOver']]){
      const best=Math.max(...state.players.map(p=>p[field]));
      if(best)el('small',t(key)+' · '+state.players.map((p,i)=>p[field]===best?names(i):null).filter(Boolean).join(', '),awards);
    }
    const row=el('div',null,card,'arcade-actions');button(t('Back'),row,A.close);
    if(cafe.hasMates())button(t('Table'),row,()=>{A.close();cafe.askTable();});
    if(solo){
      button(t('Again'),row,A.startSolo,'primary');
      const saved=A.save(solo.id,{character:solo.character,actions:solo.actions});
      saved.then(result=>{if(card.isConnected&&result?.score!=null)el('p',t('BestText',{n:result.score}),card);});
      A.showSaved(card,saved);
    }else A.board(card);
    A.paint();
  }
  function effects(state){
    for(const e of state.events)if(e.n>heard){
      heard=e.n;if(state.now-e.t>400)continue;
      const at=e.x/320;
      if(e.type==='jet'||e.type==='oops'||e.type==='trap'){
        const heavy=e.type==='oops'||e.mode==='smash';
        const n=heavy?7:e.mode==='spin'?6:3;
        for(let j=0;j<n;j++)tone((heavy?107:162)-j*8,49+j*3,.115,.16,{at,type:'sawtooth',wait:j*.043});
        noise(390,1,.22,.28,{at});
      }else if(e.type==='splash'){
        noise(1440,.7,.52,.38,{at});tone(520,68,.32,.26,{at,wait:.04});
      }else if(e.type==='item')tone(410,1360,.17,.2,{at});
      else if(e.type==='break')noise(800,.5,.12,.48,{at});
    }
  }
  function frame(ms){
    const solo=S.solo,state=run(),i=local();
    if(!state||choosing)return S.scene.frame({run:demo,at:S.clock,angle:0,hold:-1,mine:-1,colors,t});
    if(ended)return;
    const elapsed=solo?state.now:(clockOffset===null?A.now():Date.now()-clockOffset)-S.game.startAt;
    if(solo?.phase==='count')A.countdown(solo,ms);
    else if(solo?.phase==='play'){
      solo.t+=ms;R.advance(state,solo.t);
      if(state.out){solo.phase='end';results();return;}
    }else if(!solo){
      const n=S.game.phase==='ready'?Math.max(0,Math.ceil(-elapsed/1000)):0;
      if(n!==counted){counted=n;A.say(n?String(n):'');if(n)sound.count(false);}
    }
    const p=me(),now=solo?state.now:Math.max(state.now,elapsed);
    if(held&&(!playing()||p.seq>=held.seq&&p.charging<0))held=null;
    const charge=held?Math.max(0,(solo?state.now:S.clock*1000)-held.t):-1;
    text(timer,Math.ceil((R.MOST-state.now)/1000)+'s');timer.classList.toggle('urgent',state.now>=45000);
    state.players.forEach((player,j)=>{
      const chip=people.children[j];text(chip.lastChild,player.score);chip.classList.toggle('out',!player.active||!!player.down);
    });
    if(p){
      const cool=Math.max(0,Math.ceil((p.skillAt-state.now)/1000));
      skill.disabled=!playing()||!!cool||!!p.burst;meter.disabled=!playing()||p.fireAt>state.now&&!held;
      text(skill,'E · '+t('Skill_'+p.character)+(cool?' '+cool+'s':''));
      text(status,p.down?t('Down',{n:Math.ceil((p.down-state.now)/1000)}):p.stun>state.now?t('Stun'):
        p.fireAt>state.now&&charge<0?t('Rest',{n:((p.fireAt-state.now)/1000).toFixed(1)}):
        charge>=1550?t('Hot'):charge>=R.FULL?t('Ready'):charge<0?t('Aim'):Math.round(100*R.power(charge))+'%');
      fill.style.transform='scaleX('+(charge<0?0:R.power(charge))+')';
      meter.classList.toggle('danger',charge>=1550);
      const hint=!solo&&!cafe.connected()?t('Offline'):p.item?t('_'+p.item):state.now>=45000?t('Narrow'):'';
      gear.hidden=!hint;text(gear,hint);
    }
    effects(state);S.scene.frame({run:state,now,at:S.clock,angle,hold:charge,mine:i,colors,t});
  }
  reset();return A.ui;
};
