window.TeaGamesUI=function({api,t,toast,id,myId,myTable,isVisible,play}){
  const $=s=>document.querySelector(s),box=$('#mini-game-stage');let key=null,game=null,busy=false,offset=0,fingerprint='',fetching=false;
  const xiangqi=TeaXiangqiUI({box,api,t,id,update,toast,isVisible,myTable,invite,play,poll:()=>refresh()});
  function update(value){if(value&&value.key!==key)return;if(value&&game?.id===value.id&&(game.version||0)>(value.version||0))return;game=value;if(value?.serverNow)offset=value.serverNow-Date.now();render();}
  async function refresh(){if(!key||!myTable()||fetching)return;fetching=true;try{const data=await api('/api/tea/games/'+key);update(data.game);}catch(error){toast(error.message);}finally{fetching=false;}}
  async function action(input){if(busy||!game)return;busy=true;try{const data=await api('/api/tea/games/'+key+'/action',{method:'POST',body:JSON.stringify({...input,gameId:game.id,requestId:id()})});update(data.game);}catch(error){toast(error.message);await refresh();}finally{busy=false;}}
  async function invite(){const table=myTable();if(!table)return toast(t('notSeated'));const url=new URL(location.href);url.searchParams.set('table',table.id);url.hash='games';try{await navigator.clipboard.writeText(url.href);toast(t('inviteCopied'));}catch{toast(url.href);}}
  function render(force=false){
    box.dataset.game=key||'';
    document.querySelector('.games-view').classList.toggle('has-mini-game',Boolean(key));
    document.body.classList.toggle('mini-game-fullscreen',Boolean(key)&&isVisible());
    if(!key){box.dataset.gameActive='false';box.innerHTML='';return;}
    const next=JSON.stringify({key,game:game?{...game,serverNow:undefined}:null,table:myTable()?.id,seats:myTable()?.seats.map(seat=>seat.walletId),locale:document.documentElement.lang});if(!force&&next===fingerprint)return;fingerprint=next;
    box.dataset.gameActive=String(game?.status==='active');xiangqi.render(game,myId());
  }
  function open(next){xiangqi.clear();key=next;game=null;fingerprint='';render(true);refresh();}
  setInterval(()=>{if(isVisible())refresh();},1200);render();return{refresh,update,render,open};
};
