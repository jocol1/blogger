// Table lobby: the first screen after "Mở bàn". One grid for every table game, who is here, and the chat drawer.
// It only routes into the existing game screens; nothing about how those games work lives here.
window.TeaHubUI=function({t,state,myId,myTable,open}){
 const $=s=>document.querySelector(s),LAST='locly-hub-last';
 const TILES=[
  {id:'xiangqi',type:'game',icon:'帥',name:'xiangqiName',tag:'xiangqiShort',group:'mind',cjk:true},
  {id:'tienlen',type:'card',icon:'♠',name:'tlName',tag:'tlShort',group:'cards'},
  {id:'brawl',type:'brawl',icon:'🥊',name:'pixelBrawl',tag:'hubTagBrawl',group:'fun'},
  {id:'lift',type:'lift',icon:'🛗',name:'liftName',tag:'liftTag',group:'scare'},
  {id:'tofu',type:'arcade',icon:'🔪',name:'tofuName',tag:'tofuTag',group:'dodge'},
  {id:'nuts',type:'arcade',icon:'🥜',name:'nutsName',tag:'nutsTag',group:'quick'},
  {id:'chopsticks',type:'arcade',icon:'🥢',name:'chopsticksName',tag:'chopsticksTag',group:'water'},
  {id:'downhill',type:'arcade',icon:'🪑',name:'downhillName',tag:'downhillTag',group:'hill'},
  {id:'stones',type:'arcade',icon:'🪨',name:'stonesName',tag:'stonesTag',group:'hill'},
  {id:'bombs',type:'arcade',icon:'💣',name:'bombsName',tag:'bombsTag',group:'fun'},
  {id:'puff',type:'arcade',icon:'💨',name:'puffName',tag:'puffTag',group:'fun'},
  {id:'pearls',type:'arcade',icon:'🧋',name:'pearlsName',tag:'pearlsTag',group:'water'},
  {id:'traps',type:'arcade',icon:'🪤',name:'trapsName',tag:'trapsTag',group:'fun'},
 ];
 let built='',liveKey='',peopleKey='',unread=0;
 const el=(tag,text,parent,cls)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(cls)n.className=cls;parent?.append(n);return n;};
 const remember=id=>{try{localStorage.setItem(LAST,id);}catch{}};
 const last=()=>{try{return localStorage.getItem(LAST);}catch{return null;}};
 const tileOf=id=>TILES.find(tile=>tile.id===id);

 // Opening a game also invites the table, unless that game is already running.
 function launch(tile,watch=false,guestId=null){
  if(!tile)return;
  if(tile.type==='brawl')return openChat(true,true);
  if(tile.type==='lift')return open.lift();
  if(tile.type==='arcade')return open.arcade(tile.id);
  remember(tile.id);
  const running=activity()?.key,busy=running===tile.id;
  if(tile.type==='game')open.game(tile.id);else open.card(tile.id);
  if(!watch&&!busy)open.play(tile.id,guestId);
 }
 function buildBody(){
  const body=$('#hub-body');if(!body)return;body.replaceChildren();
  const live=el('div',undefined,body,'hub-live');live.id='hub-live';live.hidden=true;
  const grid=el('div',undefined,body,'hub-grid');
  for(const tile of TILES){
   const b=el('button',undefined,grid,'hub-tile');b.type='button';b.dataset.tile=tile.id;b.dataset.group=tile.group;
   el('span',tile.icon,b,'hub-icon'+(tile.cjk?' cjk':''));el('b',t(tile.name),b);el('small',t(tile.tag),b);
   b.onclick=()=>launch(tile);
  }
 }
 function activity(){const table=myTable();return table?.activity||null;}
 function paintLive(){
  const box=$('#hub-live');if(!box)return;
  const act=activity(),tile=act&&tileOf(act.key),key=act?[act.key,act.players,act.names?.join('|')].join(':'):'';
  if(key===liveKey)return;liveKey=key;box.replaceChildren();box.hidden=!tile;
  document.querySelectorAll('.hub-tile.live').forEach(n=>{n.classList.remove('live');n.querySelector('.hub-live-tag')?.remove();});
  if(!tile)return;
  const seated=(myTable()?.seats||[]).some(s=>s.walletId===myId());
  el('span','▶',box,'hub-live-dot');el('b',`${t('hubPlayingNow')}: ${t(tile.name)}`,box);
  if(act.names?.length)el('span',act.names.join(' · '),box);else if(act.players)el('span',t('hubPlayers',{count:act.players}),box);
  el('button',t(seated?'hubJoin':'hubWatch'),box,'hub-live-go').onclick=()=>launch(tile,true);
  const node=document.querySelector(`.hub-tile[data-tile="${tile.id}"]`);
  if(node){node.classList.add('live');el('em','●',node,'hub-live-tag');}
 }
 function paintPeople(){
  const box=$('#hub-people'),table=myTable();if(!box||!table)return;
  const ids=table.seats.map(seat=>seat.walletId).filter(Boolean),guests=state()?.guests||[];
  const people=ids.map(id=>guests.find(g=>g.walletId===id)).filter(Boolean);
  const canChallenge=activity()?.key!=='xiangqi',key=people.map(p=>[p.walletId,p.nickname,p.rank?.tier,p.rank?.streak].join(':')).join('|')+'#'+canChallenge+document.documentElement.lang;
  if(key===peopleKey)return;peopleKey=key;box.replaceChildren();
  for(const p of people){
   const chip=el('span',undefined,box,'hub-person'+(p.walletId===myId()?' me':''));chip.dataset.id=p.walletId;
   el('b',p.nickname||'Guest',chip);
   const title=p.rank&&p.rank.tier>=1?t('xqTier'+p.rank.tier):p.walletId===myId()?t('hubYou'):'';if(title)el('small',title,chip);
   if(p.rank?.streak>=3)el('em','🔥'+p.rank.streak,chip);
   if(p.walletId!==myId()){const go=el('button','⚔ '+t('hubChallenge'),chip,'hub-challenge');go.type='button';go.disabled=!canChallenge;go.onclick=()=>launch(tileOf('xiangqi'),false,p.walletId);}
  }
 }
 function openChat(show,brawl=false){
  const drawer=$('#hub-chat');if(!drawer)return;drawer.hidden=!show;document.body.classList.toggle('chat-open',show);
  if(show){unread=0;paintBadge();const list=$('#chat-list');if(list)list.scrollTop=list.scrollHeight;if(brawl){const details=drawer.querySelector('.brawl-details');if(details)details.open=true;}}
 }
 function paintBadge(){for(const badge of document.querySelectorAll('[data-chat-badge]')){badge.hidden=unread===0;badge.textContent=unread>9?'9+':String(unread);}}
 function noteChat(){const drawer=$('#hub-chat');if(drawer?.hidden){unread++;paintBadge();}}
 function render(){
  if(!myTable()){return;}
  const sig=document.documentElement.lang;
  if(built!==sig||!$('#hub-body')?.children.length){built=sig;liveKey='';peopleKey='';buildBody();}
  paintPeople();paintLive();
 }
 function bind(){
  $('#hub-quick').onclick=()=>launch(tileOf(last())||tileOf('xiangqi'));
  $('#hub-chat-open').onclick=()=>openChat($('#hub-chat').hidden);document.querySelectorAll('[data-open-chat]').forEach(button=>button.onclick=()=>openChat($('#hub-chat').hidden));
  $('#hub-chat-close').onclick=()=>openChat(false);
  $('#hub-menu').onclick=()=>open.menu();
 }
 bind();
 return{render,noteChat,closeChat:()=>openChat(false)};
};
