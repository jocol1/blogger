window.TeaPearlsUI=function(cafe){
  'use strict';
  const R=TeaPearlsRules,{sound,tone,noise}=TeaArcadeSound(),colors=['#79ffea','#ffae5c','#ff90cf','#cbb2ff'];
  const A=TeaArcade(cafe,{key:'pearls',how:4,sound,makeScene:canvas=>TeaPearlsScene(canvas),
    worth:p=>t('Score',{n:p.best}),play,update,paint,frame,reset,keydown,hidden:()=>pointer=null});
  const {S,t,button,el,stage,hud,people,tip,canvas}=A;
  const roundText=el('b','',hud),timer=el('span','',hud);
  const dock=el('div',null,stage,'pearls-dock'),combo=el('div',null,stage,'pearls-combo');
  const multiplier=el('strong','',combo),hits=el('b','',combo),bar=el('i',null,combo),gain=el('strong','',combo);
  const cards=R.CAST.map((name,i)=>{
    const root=button('',dock,()=>choose(name),'pearls-hero');root.dataset.hero=name;
    const pic=el('img',null,root);pic.alt='';pic.src='/assets/tea/stones/'+name+'-card.webp';
    el('b',(i+1)+' · '+name[0].toUpperCase()+name.slice(1),root);
    const skill=el('small','',root),uses=el('em','',root);
    return {name,root,skill,uses};
  });
  const shoot=button('',dock,fire,'pearls-fire');
  let run,hero,angle,pointer,pending,heard,elapsed;
  const game=()=>S.solo||S.game;
  const mine=()=>S.solo?0:S.game?.players.findIndex(p=>p.id===cafe.myId())??-1;
  const me=()=>game()?.players[mine()];
  const left=name=>2-(me()?.used[name]||0);
  const canAim=()=>S.showing&&phase()==='aim'&&me()&&!me().ready&&!me().left&&!pending&&
    (!S.solo||S.solo.phase==='play')&&(S.solo||cafe.connected())&&!document.hidden&&!document.body.classList.contains('portrait-blocked');
  const text=(el,value)=>{if(el.textContent!==String(value))el.textContent=value;};
  function reset(){
    run=pointer=pending=null;hero='spin';angle=heard=elapsed=0;
    people.replaceChildren();hud.hidden=people.hidden=tip.hidden=dock.hidden=combo.hidden=true;
  }
  // The shared frame owns solo pause/resume. Keep the rack phase separately.
  function play(given){
    reset();
    S.solo={...given,phase:'play',rack:'aim',round:1,shots:[],players:[{used:{},score:0,peak:0}]};
    startRack();
  }
  function phase(){return S.solo?.rack||S.game?.phase;}
  function startRack(){
    const row=game();
    pointer=pending=null;elapsed=heard=angle=0;
    if(left(hero)<=0)hero=R.CAST.find(n=>left(n)>0)||'spin';
    run=R.launch(row.seed,row.round,row.players.map(()=>null));
    paint();
  }
  function fly(){
    const row=game();pointer=pending=null;
    run=R.launch(row.seed,row.round,row.players.map(p=>p.shot));
    elapsed=heard=0;
    tone(280,1120,.17,.24,{type:'triangle'});noise(900,1,.15,.11);
    paint();
  }
  function update(row){
    if(!S.showing&&row?.players.some(p=>p.id===cafe.myId()&&p.left))return;
    const change=A.take(row);if(!change)return;
    if(change.fresh)reset();
    const before=change.before;
    if(row.status==='finished'){
      if(before?.status!=='finished'||change.fresh)results();
      return;
    }
    if(change.fresh||row.round!==before.round||row.phase!==before.phase){
      if(row.phase==='fly')fly();else startRack();
    }
    if(me()?.ready||!cafe.connected())pending=null;
    paint();
  }
  function fire(){
    if(!canAim()||left(hero)<1)return;
    sound.unlock();
    const shot={hero,angle};
    if(S.solo){
      const p=me();p.used[hero]=(p.used[hero]||0)+1;p.shot=shot;
      S.solo.shots.push(shot);S.solo.rack='fly';fly();return;
    }
    const msg=pending={game:S.game.id,round:S.game.round,...shot};
    // A lost acknowledgement must not lock input after reconnect.
    setTimeout(()=>{if(pending===msg){pending=null;paint();}},2400);
    paint();
    if(cafe.send(msg,reply=>{
      if(pending!==msg)return;
      pending=null;
      if(reply?.ok===false)cafe.toast(A.errorText({code:reply.code,message:reply.error}));
      paint();
    })===false){pending=null;paint();}
  }
  function choose(name){
    if(!canAim()||left(name)<1)return;
    hero=name;tone(350,560,.09,.1);paint();
  }
  function keydown(e){
    if(!canAim())return false;
    if(['Digit1','Digit2','Digit3'].includes(e.code)){choose(R.CAST[Number(e.code[5])-1]);return true;}
    if(['ArrowUp','ArrowDown'].includes(e.code)){
      angle=Math.max(-650,Math.min(650,angle+(e.code==='ArrowUp'?-1:1)*(e.shiftKey?1:10)));return true;
    }
    if(e.code==='Space'||e.code==='Enter'&&!e.target.closest?.('button')){if(!e.repeat)fire();return true;}
    return false;
  }
  function point(e){
    const a=S.scene.pick(e.clientX,e.clientY,R.origin(mine(),game().players.length,game().round));
    if(a===null)return false;
    angle=a;return true;
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!canAim()||e.button||!e.isPrimary||!point(e))return;
    e.preventDefault();sound.unlock();pointer=e.pointerId;canvas.setPointerCapture(pointer);
  });
  canvas.addEventListener('pointermove',e=>{
    if(canAim()&&(pointer===e.pointerId||e.pointerType==='mouse'))point(e);
  });
  canvas.addEventListener('pointerup',e=>{
    if(pointer!==e.pointerId)return;pointer=null;if(canAim()&&point(e))fire();
  });
  canvas.addEventListener('lostpointercapture',()=>pointer=null);
  function paint(){
    const active=!!run&&['aim','fly'].includes(phase()),aim=active&&phase()==='aim',p=me();
    hud.hidden=people.hidden=!active;
    combo.hidden=!active||aim||!p;dock.hidden=!aim||!p||p.ready||p.left;
    tip.hidden=!aim||!dock.hidden;
    if(!active)return;
    text(tip,t(p?.ready?'Wait':'Watching'));
    text(roundText,t('Round',{n:game().round}));
    if(people.children.length!==game().players.length){
      people.replaceChildren();
      game().players.forEach((_,i)=>{
        const chip=el('span',null,people);chip.style.setProperty('--seat',colors[i]);
        el('b','',chip);el('strong','',chip);
      });
    }
    for(const c of cards){
      c.root.disabled=!canAim()||left(c.name)<=0;
      c.root.setAttribute('aria-pressed',String(c.name===hero));
      text(c.skill,t('_'+c.name));text(c.uses,'●'.repeat(left(c.name))+'○'.repeat(2-left(c.name)));
    }
    shoot.disabled=!canAim();text(shoot,t(S.solo?'Fire':'Lock'));
  }
  function results(){
    const solo=S.solo,row=game(),winners=row.result?.winners||[];
    const card=A.openPanel(solo?'result':'scores');
    const title=solo?t('Score',{n:me().score}):row.result.reason==='server_restart'?t('Restart'):
      winners.length?t('Winner',{names:row.players.filter(p=>winners.includes(p.id)).map(p=>p.name).join(', ')}):t('Draw');
    el('h2',title,card);
    if(me())el('p',t('BestHit',{n:me().peak}),card);
    if(!solo){
      const table=el('table',null,card,'arcade-scores');
      for(const p of [...row.players].sort((a,b)=>b.score-a.score)){
        const tr=el('tr',null,table,p===me()?'me':'');
        el('td',p.name,tr);el('td',t('Score',{n:p.score}),tr);
      }
    }
    const actions=el('div',null,card,'arcade-actions');
    button(t('Back'),actions,A.close);
    if(cafe.hasMates())button(t('Table'),actions,()=>{A.close();cafe.askTable();});
    if(solo){button(t('Again'),actions,A.startSolo,'primary');A.showSaved(card,solo.saving);}
    else A.board(card);
    paint();
  }
  function settle(){
    const solo=S.solo,p=me(),delta=run.players[0];
    p.score+=delta.score;p.peak=Math.max(p.peak,delta.hits);p.shot=null;
    if(solo.round<R.ROUNDS){solo.round++;solo.rack='aim';startRack();return;}
    solo.phase=solo.rack='end';
    solo.saving=A.save(solo.id,{shots:solo.shots});results();
  }
  function effects(){
    if(heard>=run.events.length)return;
    const recent=run.events.slice(heard);heard=run.events.length;
    if(recent.length>20)return;
    const e=recent.find(n=>n.kind==='star')||recent.at(-1),at=e.x/450-1;
    const pitch=340+Math.min(850,run.players[e.i].hits*15);
    tone(pitch,pitch*1.8,.095,.13,{at});
    if(e.kind==='star')tone(1480,2560,.24,.12,{at});
    if(recent.some(n=>n.kind==='blast')){noise(510,.7,.19,.17,{at});tone(155,56,.23,.23,{at});}
  }
  function frame(ms){
    const row=game();if(!run||!row||!['aim','fly'].includes(phase()))return;
    if(S.solo?.phase==='count'&&A.countdown(row,ms))paint();
    const aim=phase()==='aim',i=mine(),p=run.players[i];
    if(!aim){
      if(!S.solo)elapsed=R.DURATION+Math.min(0,A.now()-row.until);
      else if(row.phase==='play')elapsed+=ms;
      R.advance(run,elapsed);effects();
      if(S.solo&&elapsed>=R.DURATION)return settle();
      if(p){
        const multi=Math.min(5,1+Math.floor(p.hits/8));
        text(multiplier,'×'+multi);text(hits,t('Hits',{n:p.hits}));text(gain,'+'+p.score);
        combo.classList.toggle('full',multi===5);
        bar.style.setProperty('--done',p.hits>=32?1:p.hits%8/8);
      }
    }
    text(timer,S.solo||!aim?'':Math.max(0,Math.ceil((row.until-A.now())/1000))+'s');
    row.players.forEach((player,j)=>{
      const chip=people.children[j];
      text(chip.firstChild,j===i?t('You'):player.name);
      text(chip.lastChild,(player.score+run.players[j].score)+(aim&&player.ready?' ✓':''));
      chip.classList.toggle('out',!!player.left);
    });
    S.scene.frame({run,clock:S.clock,round:row.round,hero,angle,mine:i,colors,aim,
      shots:row.players.map(p=>p.shot),left:row.players.map(p=>p.left)});
  }
  reset();return A.ui;
};
