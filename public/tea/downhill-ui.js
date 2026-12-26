window.TeaDownhillUI = function(cafe) {
  'use strict';
  const R=window.TeaDownhillRules, sound=window.TeaTofuSound();
  const { myId, profileOf, connected, send, hasMates, askTable }=cafe;
  const A=window.TeaArcade(cafe,{
    key:'downhill',how:3,sound,makeScene:canvas=>window.TeaDownhillScene(canvas),
    worth:row=>row.best ? seconds(R.MOST-row.best*100)+' s' : row.far+' m',
    play,frame,update,paint:paintGame,reset,keydown,hidden:release,
  });
  const { S,t,el,button,canvas,hud,people,tip,paint,close,say }=A;
  const seconds=ms=>A.number((ms/1000).toFixed(2));
  const trip=el('div',null,hud,'hill-trip'), distance=el('strong','',trip), section=el('span','',trip);
  const way=el('div',null,trip,'arcade-way'), bars=Array.from({length:4},()=>el('i',null,way));
  const health=el('div',null,hud,'hill-health'), lives=el('b','',health), speed=el('span','',health);
  const pad=el('div',null,A.stage,'hill-pad'), buttons=[el('button','←',pad),el('button','→',pad)];
  const demo=R.start(), preview=R.course(173), keys=new Map();
  tip.setAttribute('role','status');
  const own=()=>S.game?.teams.find(team=>team.ids.includes(myId()));
  const person=id=>S.game?.players.find(player=>player.id===id);
  const name=team=>team.ids.map(id=>person(id).name).join(' + ') || t('QuitRace');
  const text=(node,value)=>{ if(node.textContent!==value) node.textContent=value; };
  let track, dir, shown, roadPosition, history, clockOffset, counted, followId, end, told, lastFall, late, warn, lost, lastShown, sentAt;
  function reset() {
    if (!S.showing && S.game && !own()) S.game=null;
    track=null; keys.clear(); dir=0; shown=null; roadPosition=0; history=[]; clockOffset=null; counted=9;
    followId=null; end=null; told=false; lastFall=late=warn=0; lost=false; lastShown=null; sentAt=-Infinity;
    pad.hidden=tip.hidden=people.hidden=hud.hidden=true;
    for (const b of buttons) b.classList.remove('held');
  }
  reset();
  const time=()=>Math.floor((clockOffset===null ? A.now() : Date.now()-clockOffset)-S.game.startAt);
  function play({id,seed}) {
    reset(); track=R.course(seed);
    S.solo={id,state:R.start(),turns:[],t:0,wait:3000,counted:4,phase:'count'};
  }
  function update(row) {
    if (!S.showing && row?.players.some(p=>p.id===myId() && p.left)) return;
    const change=A.take(row); if (!change) return;
    if (change.fresh) {
      reset(); track=R.course(row.seed);
      const before=Date.now();
      cafe.api('/api/tea/downhill').then(({downhill})=>{
        if(S.game?.id===row.id && downhill?.id===row.id && Date.now()-before<2000)
          clockOffset=(Date.now()+before)/2-downhill.serverNow;
      }).catch(()=>{});
    }
    const me=person(myId());
    if (me?.late>late) { late=me.late; warn=S.clock+2; }
    if (row.status==='finished' && end===null) { end=S.clock; say(''); }
    if (change.fresh || row.status==='finished') paint();
    paintTeams();
  }
  function transmit() {
    if (!connected()) { lost=true; return; }
    if (time()<0) return;
    const at=Math.max(0,Math.floor(time()/R.STEP)*R.STEP,history.at(-1)?.[0]||0);
    if (at>=R.MOST) return;
    history.push([at,dir]); send({game:S.game.id,t:at,dir}); sentAt=S.clock; lost=false;
  }
  function steer() {
    const next=[...keys.values()].at(-1)||0;
    if (next===dir) return;
    dir=next;
    buttons[0].classList.toggle('held',dir===-1); buttons[1].classList.toggle('held',dir===1);
    if (S.game?.status==='active' && own() && !own().run.out) transmit();
  }
  function release() { keys.clear(); steer(); }
  const active=()=>S.showing && end===null && (S.solo ? ['play','count'].includes(S.solo.phase) : own() && !own().run.out);
  const keyDir={ArrowLeft:-1,KeyA:-1,ArrowRight:1,KeyD:1};
  function keydown(e) {
    if (!active() || !keyDir[e.code] || e.altKey || e.ctrlKey || e.metaKey) return false;
    if (!e.repeat) { keys.set(e.code,keyDir[e.code]); steer(); }
    return true;
  }
  document.addEventListener('keyup',e=>{ if(keys.delete(e.code)) steer(); });
  window.addEventListener('blur',release);
  for (const target of [canvas,...buttons]) {
    const move=e=>{
      const box=canvas.getBoundingClientRect();
      keys.set(e.pointerId,e.clientX<box.left+box.width/2?-1:1); steer();
    };
    target.addEventListener('pointerdown',e=>{
      if (!active() || e.button) return;
      e.preventDefault(); sound.unlock(); target.setPointerCapture(e.pointerId); move(e);
    });
    target.addEventListener('pointermove',e=>{if(keys.has(e.pointerId)) move(e);});
    for (const event of ['pointerup','pointercancel','lostpointercapture'])
      target.addEventListener(event,e=>{if(keys.delete(e.pointerId)) steer();});
  }
  function paintGame() {
    buttons[0].setAttribute('aria-label',t('Left'));buttons[1].setAttribute('aria-label',t('Right'));
    hud.hidden=told || !track; pad.hidden=!active();
    if (hud.hidden) tip.hidden=true;
    paintTeams();
  }
  function paintTeams() {
    const teams=S.game?.teams;
    people.hidden=!teams || teams.length<2 || told;
    if (people.hidden) return;
    if (people.children.length!==teams.length) {
      people.replaceChildren();
      for (const team of teams) el('span','',people);
    }
    teams.forEach((team,i)=>{
      const chip=people.children[i]; chip.classList.toggle('out',!!team.run.out && team.run.out!=='home');
      chip.style.setProperty('--colour',team===own()?'#ffcf5a':'#b9eeff');
      text(chip,Math.floor(team.run.d)+' m · '+name(team));
    });
  }
  function why(fall) {
    if (fall.why==='edge') return t('Edge');
    if (fall.why==='pull') return t('Pull');
    if (fall.why==='hole') return t('Hole');
    return t(fall.why==='snag'?'Snag':'Hit',{what:t('_'+fall.object)});
  }
  function numbers(run,team) {
    const part=R.section(run.d), n=run.falls.length;
    text(distance,Math.floor(run.d)+' / '+R.LENGTH+' m');
    text(section,t('Part'+part));
    const marks=[0,190,475,745,R.LENGTH];
    bars.forEach((b,i)=>b.style.setProperty('--done',R.clamp((run.d-marks[i])/(marks[i+1]-marks[i]),0,1)));
    text(lives,'♥'.repeat(3-n)+'♡'.repeat(n)); text(speed,Math.round(run.speed*3.6)+' km/h');
    const me=own(), watching=team && team!==me;
    let note='';
    if (n>lastFall) { sound.chop(0,true); if (!watching) navigator.vibrate?.(90); }
    lastFall=n;
    if (run.wake>run.now) note=why(run.falls.at(-1));
    else if (S.game && !connected()) note=t('Offline');
    else if (S.clock<warn) note=t('Lag');
    else if (watching) note=me ? t('Watch',{name:name(team)}) : t('Watching');
    else if (run.out==='home') note=t('Home');
    else if (run.strain>0 || run.pair[1].x-run.pair[0].x>2.34) note=t('Taut');
    else if (run.d<31 && !n) note=run.sleeping?t('Tip'):t(team.ids[0]===myId()?'Red':'Blue');
    tip.classList.toggle('crash',run.wake>run.now);
    tip.hidden=!note; text(tip,note);
    pad.hidden=!active();
  }
  function solo(ms) {
    const row=S.solo, run=row.state;
    if (row.phase==='count') A.countdown(row,ms);
    else if (row.phase==='play') {
      row.t+=ms;
      if (run.now+R.STEP<=row.t && dir!==run.pair[0].steer) {
        row.turns.push([run.now,dir]); run.pair[0].steer=dir;
      }
      R.advance(run,track,row.t);
      if (run.out) {
        row.phase='end'; end=S.clock;
        row.saving=A.save(row.id,{turns:row.turns}); paint();
      }
    }
    return run;
  }
  function picture(team,at,ms) {
    const snap=team.run, local=team.ids.indexOf(myId());
    const run={ ...snap, pair:snap.pair.map(c=>({...c})) };
    if (!run.out && end===null) {
      const knownUntil=S.game.serverNow-S.game.startAt;
      const changes=team.changes.slice();
      if (local>=0) {
        history=history.filter(change=>change[0]>=snap.now);
        for (const [t,d] of history) changes.push([t,local,d]);
        changes.sort((a,b)=>a[0]-b[0]);
      }
      R.advance(run,track,Math.min(knownUntil+500,at),changes,true,local,knownUntil);
      run.out=snap.out;
    }
    if (followId!==team.ids[0] || !shown) {
      followId=team.ids[0]; shown=run.pair.map(c=>({...c})); roadPosition=run.d; lastFall=snap.falls.length;
    }
    R.follow(shown,run.pair,Math.min(.06,ms/1000));
    run.pair=shown;
    // Never scroll the pass backwards when a delayed crash is confirmed.
    // Use the stand-up interval to let the simulation catch the camera.
    roadPosition=Math.max(roadPosition,run.d);
    run.cameraD=roadPosition;
    return run;
  }
  function tableFrame(ms) {
    const game=S.game, me=own(), at=time(), n=Math.max(0,Math.ceil(-at/1000));
    if (end===null && counted!==n) {
      counted=n;
      say(n && n<=3?String(n):'',n && me?t(me.ids[0]===myId()?'Red':'Blue'):'');
      if(n<=3) sound.count(!n);
    }
    // Repeat the latest steering, including release, without queuing stale turns.
    if (connected() && active() && (lost || S.clock-sentAt>=.25)) transmit();
    if (!connected()) lost=true;
    const lead=game.teams.filter(t=>!t.run.out || t.run.out==='home').sort((a,b)=>b.run.d-a.run.d)[0];
    const watch=!me || (me.run.out==='out' && at>me.run.wake);
    const team=watch && lead || me || lead || game.teams[0];
    const others=game.teams.filter(t=>t!==team).map(t=>{
      const r={...t.run,pair:t.run.pair.map(c=>({...c}))};
      if (!r.out && end===null) R.advance(r,track,Math.min(r.now+900,at),t.changes,true);
      return r;
    });
    return {run:picture(team,at,ms),team,others};
  }
  function frame(ms) {
    if (!track || (!S.solo && !S.game)) return S.scene.frame({run:demo,road:preview,clock:S.clock,profiles:[profileOf(myId())]});
    const {run,team,others}=S.solo ? {run:solo(ms)} : tableFrame(ms);
    const age=end===null ? 0 : S.clock-end;
    if (!told) numbers(run,team);
    const profiles=team?team.ids.map(profileOf):[profileOf(myId())];
    if (run.out==='home' && lastShown!=='home') sound.chop(0,true);
    lastShown=run.out;
    S.scene.frame({run,road:track,clock:S.clock,profiles,others,age});
    if (end!==null && !told && age>(run.out==='home'?1.6:1.2)) { told=true; results(); paint(); }
  }
  function results() {
    const row=S.solo, card=A.openPanel(row?'result':'scores'), run=row?.state || own()?.run;
    if (row) {
      card.dataset.outcome=run.out;
      el('h2',t(run.out==='home'?'Home':'Out'),card);
      el('p',t('Stats',{m:Math.floor(run.d),seconds:seconds(run.now),n:run.falls.length}),card);
    } else {
      const {winners,reason}=S.game.result;
      el('h2',winners.length?t('Winner',{names:winners.map(id=>person(id).name).join(' + ')}):t(reason==='out'?'NoFinish':'Restart'),card);
      const grid=el('table',null,card,'arcade-scores');
      for(const team of [...S.game.teams].sort((a,b)=>b.run.d-a.run.d)) {
        const tr=el('tr',null,grid,team===own()?'me':'');
        el('td',(team.ids.some(id=>winners.includes(id))?'🏆 ':'')+name(team),tr);
        el('td',team.run.out==='home'?seconds(team.run.now)+' s':Math.floor(team.run.d)+' m',tr);
      }
    }
    if (run?.falls.length) {
      const list=el('ul',null,card,'arcade-hits');
      for (const hit of run.falls) el('li',hit.d+' m · '+why(hit),list);
    }
    const actions=el('div',null,card,'arcade-actions');
    button(t('Back'),actions,close);
    if (hasMates() && run) button(t(row?'Table':'Again'),actions,()=>{ close();askTable(); },row?'':'primary');
    if (row) { button(t('Again'),actions,A.startSolo,'primary'); A.showSaved(card,row.saving); }
    else A.board(card);
  }
  return A.ui;
};
