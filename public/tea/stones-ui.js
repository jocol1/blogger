window.TeaStonesUI=function(cafe){
  'use strict';
  const R=window.TeaStonesRules,sound=window.TeaTofuSound();
  const A=window.TeaArcade(cafe,{key:'stones',how:3,sound,makeScene:canvas=>window.TeaStonesScene(canvas),
    worth:row=>t('Score',{n:row.best}),play,update,frame,paint:paintGame,keydown,
    reset(){cancelCharge();useSkill=false;picked='spin';ended=false;pending=false;soloShot=null;heard=-1;controls.hidden=true;banner.hidden=true;},hidden:()=>cancelCharge(),
  });
  const {S,t,el,button,panel,hud,tip,people,paint}=A;
  const bars=[0,1].map(i=>{const box=el('div',null,hud,'stones-health');const name=el('b','',box),hp=el('span','',box),meter=el('i',null,box);return {box,name,hp,meter};});
  const banner=el('div','',A.stage,'stones-banner');
  const castBanner=el('div',null,A.stage,'stones-cast');castBanner.hidden=true;
  const castIcon=el('span',null,castBanner),castName=el('strong','',castBanner);let lastCast='';
  const controls=el('div',null,A.stage,'stones-controls');
  const deck=el('div',null,controls,'stones-deck'),dock=el('div',null,controls,'stones-dock');
  function slider(label,min,max,value){const box=el('label',null,controls,'stones-precision'),title=el('span','',box),input=el('input',null,box),read=el('b','',box);box.hidden=true;input.type='range';input.min=min;input.max=max;input.value=value;input.setAttribute('aria-label',t(label));return {title,input,read,label};}
  const angle=slider('Angle',15,80,48),power=slider('Power',10,100,75);
  function skillCard(slot,value,cls){
    const root=button('',deck,()=>selectSkill(value),cls+' stones-skill-card');root.dataset.slot=slot;
    const icon=el('span','',root,'stones-skill-icon'),copy=el('span',null,root,'stones-skill-copy');
    const title=el('strong','',copy),description=el('small','',copy),status=el('b','',copy);el('kbd',String(slot),root);
    return{root,icon,title,description,status,value};
  }
  const normal=skillCard(1,false,'stones-normal'),special=skillCard(2,true,'stones-special'),ultimate=skillCard(3,'ultimate','stones-ultimate'),cards=[normal,special,ultimate];
  const help=el('span','',dock,'stones-help'),aimRead=el('b','',dock,'stones-angle-read'),gauge=el('div',null,dock,'stones-gauge'),fill=el('i',null,gauge),powerRead=el('b','',gauge);
  const throwButton=el('button','',dock,'primary stones-charge');throwButton.type='button';
  let picked='spin',ended=false,pending=false,useSkill=false,soloShot=null,heard=-1,charge=null;
  const text=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
  const local=()=>S.solo?0:S.game?.players.findIndex(p=>p.id===cafe.myId())??-1;
  const run=()=>S.solo?.state||S.game?.run;
  const selection=()=>S.solo?.phase==='choose'||S.game?.phase==='select';
  const aiming=()=>!ended&&!pending&&(S.solo?.phase==='play'&&!soloShot||S.game?.status==='active'&&S.game.phase==='aim')&&run()?.side===local();
  function selectSkill(value){
    if(!aiming())return;
    const s=run(),i=local();if(value===true&&s.cool[i]||value==='ultimate'&&s.ultCool[i])return;
    useSkill=value;paint();
  }
  function aimAt(event){
    if(!aiming())return;
    const point=S.scene.pick(event.clientX,event.clientY);
    angle.input.value=R.aimAngle(local(),point.x,point.y);
  }
  function beginCharge(event,source){
    if(!aiming()||charge||source==='pointer'&&event.button!==0)return;
    event.preventDefault();sound.unlock();
    if(event.currentTarget===A.canvas)aimAt(event);
    charge={id:event.pointerId,source,start:performance.now(),turn:run().turn};power.input.value=10;
    if(source==='pointer')event.currentTarget.setPointerCapture(event.pointerId);
    controls.classList.add('charging');
  }
  function cancelCharge(){charge=null;controls.classList.remove('charging');}
  function releaseCharge(event){
    if(!charge||charge.source==='pointer'&&event.pointerId!==charge.id)return;
    if(event.type==='pointerup'&&event.currentTarget===A.canvas)aimAt(event);
    const turn=charge.turn;updateCharge();cancelCharge();
    if(aiming()&&run().turn===turn)throwNow();
  }
  function updateCharge(){if(charge)power.input.value=R.chargePower(performance.now()-charge.start);}
  A.canvas.addEventListener('pointermove',aimAt);
  for(const target of[A.canvas,throwButton]){
    target.addEventListener('pointerdown',e=>beginCharge(e,'pointer'));
    target.addEventListener('pointerup',releaseCharge);
    target.addEventListener('pointercancel',cancelCharge);
    target.addEventListener('lostpointercapture',cancelCharge);
  }
  throwButton.addEventListener('click',e=>{if(e.detail===0&&!charge)throwNow();});
  document.addEventListener('keyup',e=>{if(e.code==='Space'&&charge?.source==='keyboard'){e.preventDefault();releaseCharge(e);}});
  document.addEventListener('keydown',e=>{if(e.code==='Escape'&&charge)cancelCharge();});
  window.addEventListener('blur',cancelCharge);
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
      el('strong',t('_'+name),cell);el('b',t('Skill_'+name)+' + '+t('Skill_'+R.EXTRA[name]),cell);el('small',t('Detail_'+name),cell);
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
    if(change.fresh){cancelCharge();ended=false;heard=-1;pending=false;useSkill=false;picked='spin';}
    if(charge&&(row.phase!=='aim'||row.run.side!==local()||row.run.turn!==charge.turn))cancelCharge();
    if(row.phase==='select'){
      if(panel.dataset.kind!=='choose')selectScreen();
    }else if(panel.dataset.kind==='choose')A.shut();
    if(row.status==='finished'&&!ended){ended=true;results();}
    paint();
  }
  function paintGame(){
    const state=run(),choosing=selection();
    people.hidden=true;hud.hidden=!state||choosing||ended;banner.hidden=hud.hidden;
    if(hud.hidden)castBanner.hidden=true;
    controls.hidden=!state||choosing||ended;
    tip.hidden=true;
    if(choosing&&S.game){
      const mine=S.game.players[local()],ready=panel.querySelector('.primary');
      if(ready){ready.disabled=pending||mine?.ready;ready.textContent=t(mine?.ready?'Wait':'Confirm');}
    }
    const side=Math.max(0,local()),cool=state?.cool[side]||0,ultCool=state?.ultCool[side]||0;
    if(useSkill===true&&cool||useSkill==='ultimate'&&ultCool)useSkill=false;
    for(const card of cards){
      const kind=R.kindOf(state?.characters[side]||'spin',card.value),count=card.value===true?cool:card.value==='ultimate'?ultCool:0;
      card.root.disabled=!aiming()||!!count;card.root.setAttribute('aria-pressed',String(useSkill===card.value));card.root.dataset.kind=kind;
      text(card.title,card.value?t('Skill_'+kind):t('Normal'));
      text(card.description,t(card.value?'Detail_'+kind:'Detail_stone'));
      text(card.status,count?t('Cooldown',{n:count}):t('ReadyDamage',{n:R.SKILLS[kind].damage}));
      if(card.icon.dataset.kind!==kind){card.icon.dataset.kind=kind;card.icon.innerHTML=window.TeaStonesScene.icon(kind);}
    }
    throwButton.textContent=t(charge?'Release':'Hold');throwButton.disabled=!aiming();
    text(help,t('MouseHelp'));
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
    cancelCharge();useSkill=false;sound.chop(0,false);paint();
  }
  function keydown(e){
    if(!panel.hidden||!aiming())return false;
    const field=e.shiftKey?power:angle,step=e.code==='ArrowLeft'||e.code==='ArrowDown'?-1:1;
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code)){field.input.value=Math.min(+field.input.max,Math.max(+field.input.min,+field.input.value+step));return true;}
    if(['Digit1','Digit2','Digit3'].includes(e.code)){if(!e.repeat)selectSkill(cards[Number(e.code[5])-1].value);return true;}
    if(e.code==='Space'){if(!e.repeat)beginCharge(e,'keyboard');return true;}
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
    updateCharge();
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
    castBanner.hidden=!shot?.skill||elapsed>Math.min(1100,shot.hit.t)||ended||!run();
    if(!castBanner.hidden&&lastCast!==shot.kind){lastCast=shot.kind;castBanner.dataset.kind=shot.kind;castIcon.innerHTML=window.TeaStonesScene.icon(shot.kind);castName.textContent=t('Skill_'+shot.kind);}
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
    text(aimRead,t('Angle')+' '+angle.input.value+'°');text(powerRead,power.input.value+'%');fill.style.transform='scaleX('+power.input.value/100+')';
    throwButton.textContent=t(charge?'Release':'Hold');
    S.scene.frame({run:state,shot,elapsed,clock:S.clock,bottom:controls.hidden?0:controls.offsetHeight+12,aim:aiming()?{angle:+angle.input.value,power:+power.input.value,skill:useSkill,charging:!!charge}:null});
  }
  return A.ui;
};
