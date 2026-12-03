window.TeaGamesUI=function({api,t,toast,id,myId,myTable,isVisible,play}){
  const $=s=>document.querySelector(s),box=$('#mini-game-stage');let key=null,game=null,busy=false,offset=0,fingerprint='',fetching=false;
  const drawing=TeaDrawingUI({box,api,t,id,update,again:()=>play('drawing')});
  const barista=TeaBaristaUI({box,api,t,id,update,isVisible,again:()=>play('barista')});
  const xiangqi=TeaXiangqiUI({box,api,t,id,update,toast,isVisible,myTable,invite,play,poll:()=>refresh()});
  const symbols={apple:'🍎',orange:'🍊',peach:'🍑',lemon:'🍋',pear:'🍐',cherry:'🍒',tea:'🥤',cake:'🍰',leaf:'🍃',sun:'☀',flower:'🌸',moon:'☾',rock:'✊',paper:'✋',scissors:'✌',missed:'—'};
  function update(value){if(value&&value.key!==key)return;if(value&&game?.id===value.id&&(game.version||0)>(value.version||0))return;game=value;if(value?.serverNow)offset=value.serverNow-Date.now();render();}
  async function refresh(){if(!key||!myTable()||fetching)return;fetching=true;try{const data=await api('/api/tea/games/'+key);update(data.game);}catch(error){toast(error.message);}finally{fetching=false;}}
  async function action(input){if(busy||!game)return;busy=true;try{const data=await api('/api/tea/games/'+key+'/action',{method:'POST',body:JSON.stringify({...input,gameId:game.id,requestId:id(),round:game.round})});update(data.game);}catch(error){toast(error.message);await refresh();}finally{busy=false;}}
  async function invite(){const table=myTable();if(!table)return toast(t('notSeated'));const url=new URL(location.href);url.searchParams.set('table',table.id);url.hash='games';try{await navigator.clipboard.writeText(url.href);toast(t('inviteCopied'));}catch{toast(url.href);}}
  function timer(){if(!game||game.status!=='active')return;const el=$('#mini-clock');if(el)el.textContent=t('secondsLeft',{seconds:Math.max(0,Math.ceil((game.deadline-(Date.now()+offset))/1000))});}
  function render(force=false){
    box.dataset.game=key||'';
    document.querySelector('.games-view').classList.toggle('has-mini-game',Boolean(key));
    document.body.classList.toggle('mini-game-fullscreen',Boolean(key)&&isVisible());
    if(!key){box.dataset.gameActive='false';box.innerHTML='<div class="mini-welcome"><span>✦</span><h3>'+t('pickOne')+'</h3><p>'+t('miniIntro')+'</p></div>';return;}
    document.querySelectorAll('[data-mini-game]').forEach(button=>button.classList.toggle('active',button.dataset.miniGame===key));
    const next=JSON.stringify({key,game:game?{...game,serverNow:undefined}:null,table:myTable()?.id,seats:myTable()?.seats.map(seat=>seat.walletId),locale:document.documentElement.lang});if(!force&&next===fingerprint){timer();return;}fingerprint=next;
    if(key==='xiangqi'){box.dataset.gameActive=String(game?.status==='active');xiangqi.render(game,myId());return;}
    const name=t(key+'Name'),rules=t(key+'Rules');
    if(key==='drawing'&&game){box.dataset.gameActive=String(game.status==='active');drawing.render(game,myId());timer();return;}
    if(key==='barista'&&game){box.dataset.gameActive=String(game.status==='active');barista.render(game,myId());timer();return;}
    if(!game){box.dataset.gameActive='false';const mates=(myTable()?.seats.filter(seat=>seat.walletId&&seat.walletId!==myId()).length)||0;box.innerHTML=`<div class="mini-lobby"><h3>${name}</h3><p>${rules}</p><div class="mini-invite"><span>${t('inviteHint',{table:myTable()?.id||'—'})}</span><button id="mini-invite" type="button">${t('invitePlayers')}</button></div><button id="mini-start" class="primary">${t('inviteButton')}</button><p>${!myTable()?t('notSeated'):mates?t('inviteExplain'):t('inviteNeedMates')}</p></div>`;$('#mini-start').disabled=!mates;$('#mini-start').onclick=()=>play(key);$('#mini-invite').onclick=invite;return;}
    box.dataset.gameActive=String(game.status==='active');
    box.innerHTML=`<div class="mini-playing"><div class="mini-scorebar"><h3>${name}</h3><b id="mini-clock"></b></div><div class="mini-invite"><span>${t('inviteHint',{table:game.tableId})}</span><button id="mini-invite" type="button">${t('invitePlayers')}</button></div><p class="mini-turn" id="mini-turn"></p><div class="mini-players" id="mini-players"></div><div id="mini-board" class="mini-board"></div><div id="mini-result" class="mini-result" hidden></div><p class="mini-rules">${rules}</p></div>`;
    $('#mini-invite').onclick=invite;
    const players=$('#mini-players');for(const player of game.players){const badge=document.createElement('div'),playerName=document.createElement('b'),score=document.createElement('span');badge.className='mini-player'+(player.id===game.turn?' turn':'');playerName.textContent=(player.bot?'🤖 ':'')+player.name;score.textContent=t('points',{score:player.score});badge.append(playerName,score);players.append(badge);}
    const mine=game.turn===myId(),active=game.status==='active';const questionGame=['quiz','math','pattern'].includes(key);const secret=key==='rps';$('#mini-turn').textContent=!game.member?t('spectator'):questionGame||secret?t('secretChoice'):(mine?t('yourTurn'):t('theirTurn',{name:game.players.find(player=>player.id===game.turn)?.name||'…'}));const board=$('#mini-board');
    if(questionGame){
      board.classList.add('rps-board','quiz-board');const question=game.question?.[document.documentElement.lang==='vi'?'vi':'en']||'';const options=game.question?.[document.documentElement.lang==='vi'?'viOptions':'enOptions']||[];const prompt=document.createElement('p');prompt.className='quiz-question';prompt.textContent=question;board.append(prompt);const choices=document.createElement('div');choices.className='rps-choices';options.forEach((label,index)=>{const button=document.createElement('button'),icon=document.createElement('span'),text=document.createElement('b');icon.textContent=String.fromCharCode(65+index);text.textContent=label;button.append(icon,text);button.disabled=!active||!game.member||game.myChoice!==null;button.classList.toggle('selected',game.myChoice===index);button.onclick=()=>action({choice:index});choices.append(button)});board.append(choices);
    }else if(secret){
      const available=['rock','paper','scissors'];board.classList.add('rps-board');const round=document.createElement('b');round.textContent=t('roundOf',{round:Math.min(5,game.round)});board.append(round);const choices=document.createElement('div');choices.className='rps-choices';for(const choice of available){const button=document.createElement('button'),icon=document.createElement('span'),label=document.createElement('b');icon.textContent=symbols[choice];label.textContent=t(choice);button.append(icon,label);button.disabled=!active||!game.member||Boolean(game.myChoice);button.classList.toggle('selected',game.myChoice===choice);button.onclick=()=>action({choice});choices.append(button);}board.append(choices);
    }else{
      board.classList.add('memory-board');for(const tile of game.tiles){const button=document.createElement('button');button.textContent=tile.symbol?symbols[tile.symbol]:'?';button.className='memory-tile '+(tile.matched?'matched':tile.symbol?'revealed':'');button.disabled=!active||!mine||Boolean(tile.symbol);button.onclick=()=>action({index:tile.index});board.append(button);}
    }
    if(!active){const result=$('#mini-result');result.hidden=false;const names=game.players.filter(player=>game.winnerIds.includes(player.id)).map(player=>player.name).join(', ');result.innerHTML=`<b>${names||t('gameEnded')}</b><button class="primary" id="mini-again">${t('inviteAgain')}</button>`;$('#mini-again').onclick=()=>play(key);}
    timer();
  }
  function open(next){drawing.clear();barista.clear();xiangqi.clear();key=next;game=null;fingerprint='';render(true);refresh();}
  document.querySelectorAll('[data-mini-game]').forEach(button=>button.onclick=()=>open(button.dataset.miniGame));setInterval(()=>{if(isVisible()){timer();refresh();}},1200);render();return{refresh,update,render,open};
};
