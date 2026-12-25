window.TeaStonesUI=function(cafe){
  'use strict';
  const R=window.TeaStonesRules,sound=window.TeaTofuSound();
  const A=window.TeaArcade(cafe,{key:'stones',how:3,sound,makeScene:canvas=>window.TeaStonesScene(canvas),
    worth:row=>t('Score',{n:row.best}),play,update,frame,paint:paintGame,keydown,
    reset(){picked='spin';ended=false;pending=false;soloShot=null;heard=-1;controls.hidden=true;banner.hidden=true;},
  });
  const {S,t,el,button,panel,hud,tip,people,paint}=A;
  const bars=[0,1].map(i=>{const box=el('div',null,hud,'stones-health');const name=el('b','',box),hp=el('span','',box),meter=el('i',null,box);return {box,name,hp,meter};});
  const banner=el('div','',A.stage,'stones-banner');
  const controls=el('div',null,A.stage,'stones-controls');
  function slider(label,min,max,value){const box=el('label',null,controls),title=el('span','',box),input=el('input',null,box),read=el('b','',box);input.type='range';input.min=min;input.max=max;input.value=value;input.setAttribute('aria-label',t(label));return {title,input,read,label};}
  const angle=slider('Angle',15,80,48),power=slider('Power',10,100,75);
  const special=button('',controls,()=>{useSkill=!useSkill;paint();},'stones-special'),throwButton=button('',controls,throwNow,'primary');
  let picked='spin',ended=false,pending=false,useSkill=false,soloShot=null,heard=-1;
  const text=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
  const local=()=>S.solo?0:S.game?.players.findIndex(p=>p.id===cafe.myId())??-1;
  const run=()=>S.solo?.state||S.game?.run;
  const selection=()=>S.solo?.phase==='choose'||S.game?.phase==='select';
  const aiming=()=>!ended&&!pending&&(S.solo?.phase==='play'&&!soloShot||S.game?.status==='active'&&S.game.phase==='aim')&&run()?.side===local();
  function play(given){
    S.solo={id:given.id,seed:given.seed,phase:'choose',t:0,shots:[]};picked='spin';ended=false;soloShot=null;selectScreen();
  }
  function selectScreen(){
    const card=A.openPanel('choose');el('h2',t('Choose'),card);el('p',t('Pick'),card);
    const grid=el('div',null,card,'stones-choices');
    for(const name of R.CAST){
      const cell=button('',grid,()=>{picked=name;for(const b of grid.children)b.setAttribute('aria-pressed',String(b.dataset.character===picked));},'stones-character');
      cell.dataset.character=name;cell.setAttribute('aria-pressed',String(name===picked));
      const img=el('img',null,cell);img.src='/assets/tea/stones/'+name+'-card.webp';img.alt='';
      el('strong',t('_'+name),cell);el('b',t('Skill_'+name),cell);el('small',t('Detail_'+name),cell);
    }
    const actions=el('div',null,card,'arcade-actions');
    button(t('Confirm'),actions,confirm,'primary');
  }
  function confirm(){
    if(pending)return;
    if(S.solo){
      S.solo.character=picked;S.solo.state=R.start(S.solo.seed,[picked,R.CAST[(R.CAST.indexOf(picked)+1)%3]]);
      A.shut();A.recount(S.solo);paint();return;
    }
    pending=true;
    cafe.send({game:S.game.id,type:'choose',character:picked},reply=>{pending=false;if(reply&&!reply.ok)cafe.toast(reply.error);paint();});
    paint();
  }
  function update(row){
    if(!S.showing&&row?.players.some(p=>p.id===cafe.myId()&&p.left))return;
    const change=A.take(row);if(!change)return;
    if(change.fresh){ended=false;heard=-1;pending=false;useSkill=false;picked='spin';}
    if(row.phase==='select'){
      if(panel.dataset.kind!=='choose')selectScreen();
    }else if(panel.dataset.kind==='choose')A.shut();
    if(row.status==='finished'&&!ended){ended=true;results();}
    paint();
  }
  function paintGame(){
    const state=run(),choosing=selection();
    people.hidden=true;hud.hidden=!state||choosing||ended;banner.hidden=hud.hidden;
    controls.hidden=!state||choosing||ended;
    tip.hidden=true;
    if(choosing&&S.game){
      const mine=S.game.players[local()],ready=panel.querySelector('.primary');
      if(ready){ready.disabled=pending||mine?.ready;ready.textContent=t(mine?.ready?'Wait':'Confirm');}
    }
    const side=local(),cool=state?.cool[side]||0;
    if(cool)useSkill=false;
    special.disabled=!aiming()||!!cool;special.setAttribute('aria-pressed',String(useSkill));
    special.textContent=state?t(cool?'Cooldown':'Skill_'+state.characters[Math.max(0,side)],{n:cool}):t('Skill');
    throwButton.textContent=t('Throw');throwButton.disabled=!aiming();
    for(const field of [angle,power]){field.title.textContent=t(field.label);field.input.setAttribute('aria-label',t(field.label));field.input.disabled=!aiming();}
  }
  function throwNow(){
    if(!aiming())return;
    const a=Number(angle.input.value),p=Number(power.input.value),s=useSkill;
    if(S.solo){
      const shot=R.shoot(S.solo.state,a,p,s);if(!shot)return;
      S.solo.shots.push([a,p,s]);soloShot={shot,at:S.solo.t};
    }else{
      pending=true;
      cafe.send({game:S.game.id,type:'shot',turn:S.game.run.turn,angle:a,power:p,skill:s},reply=>{pending=false;if(reply&&!reply.ok)cafe.toast(reply.error);paint();});
    }
    useSkill=false;sound.chop(0,false);paint();
  }
  function keydown(e){
    if(!panel.hidden||!aiming())return false;
    const field=e.shiftKey?power:angle,step=e.code==='ArrowLeft'||e.code==='ArrowDown'?-1:1;
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code)){field.input.value=Math.min(+field.input.max,Math.max(+field.input.min,+field.input.value+step));return true;}
    if(e.code==='Space'&&!e.repeat){throwNow();return true;}
    return false;
  }
  function results(){
    const state=run(),alone=!!S.solo,card=A.openPanel(alone?'result':'scores');controls.hidden=hud.hidden=banner.hidden=true;
    const winners=alone?state.winners.map(i=>i===0?'you':'bot'):S.game.result.winners;
    const title=alone?t(!winners.length?'Draw':winners.includes('you')?'Wins':'Loss'):winners.length?t('Winner',{names:winners.map(id=>S.game.players.find(p=>p.id===id).name).join(', ')}):t('Draw');
    el('h2',title,card);el('p',state.hp.join(' — ')+' HP',card);
    const actions=el('div',null,card,'arcade-actions');button(t('Back'),actions,A.close);
    if(cafe.hasMates())button(t('Table'),actions,()=>{A.close();cafe.askTable();});
    if(alone){button(t('Again'),actions,A.startSolo,'primary');A.showSaved(card,S.solo.saving);}else A.board(card);
  }
  function frame(ms){
    const row=S.solo;
    if(row?.state&&row.phase==='count')A.countdown(row,ms);
    else if(row?.phase==='play'){
      row.t+=ms;
      if(soloShot&&row.t-soloShot.at>soloShot.shot.hit.t+1050){
        if(row.state.out){
          row.phase='end';ended=true;row.saving=A.save(row.id,{character:row.character,shots:row.shots});results();
        }else if(row.state.side===1){const shot=R.shoot(row.state,...R.bot(row.state));soloShot={shot,at:row.t};}
        else soloShot=null;
        paint();
      }
    }
    const state=run()||R.start(8),shot=row?soloShot?.shot:S.game?.run.last;
    const elapsed=shot?(row?row.t-soloShot.at:A.now()-S.game.shotAt):0;
    const phase=row?.phase==='count'?'count':S.game?.phase;
    const flight=shot&&elapsed<shot.hit.t+1050;
    if(!ended&&run()){
      for(let i=0;i<2;i++){
        const hp=state.hp[i]+(shot&&elapsed<shot.hit.t?shot.damage[i]:0);
        text(bars[i].name,S.game?.players[i].name||t('_'+state.characters[i]));
        text(bars[i].hp,hp+' HP');bars[i].meter.style.setProperty('--hp',hp+'%');
      }
      const side=state.side,remaining=S.game?.phase==='aim'?' · '+Math.max(0,Math.ceil((S.game.until-A.now())/1000))+'s':'';
      let message=side===local()?t('YourTurn'):t('TheirTurn',{name:S.game?.players[side].name||t('_'+state.characters[side])});
      if(flight&&elapsed>=shot.hit.t)message=shot.damage.some(n=>n)?t('Hit',{n:Math.max(...shot.damage)}):t(shot.hit.wall?'Wall':'Miss');
      text(banner,message+remaining+' · '+t('Wind')+' '+Math.abs(flight?shot.wind:state.wind));
      if(phase==='count')text(banner,t('Pick'));
      if(shot&&elapsed>=shot.hit.t&&heard!==state.turn){heard=state.turn;sound.chop(0,shot.damage.some(n=>n));}
      if((row?.phase==='play'||S.game?.phase==='aim')&&!flight)paintGame();
    }
    text(angle.read,angle.input.value+'°');text(power.read,power.input.value+'%');
    S.scene.frame({run:state,shot,elapsed,clock:S.clock,aim:aiming()?{angle:+angle.input.value,power:+power.input.value}:null});
  }
  return A.ui;
};
