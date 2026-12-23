const crypto = require('node:crypto');
const xq = require('./xiangqi-game');
const xqRatings = require('./xiangqi-ratings');
const { peek } = require('./read-cache');

const KEYS = ['xiangqi'];
const RETIRED_KEYS = ['coin', 'highlow', 'dice', 'oanquan', 'rps', 'memory', 'quiz', 'math', 'pattern', 'drawing', 'barista'];
const REQUEST = /^[a-zA-Z0-9-]{12,80}$/;
const fail = (status, message, code) => { throw Object.assign(new Error(message), { status, code, tableGameError: true }); };

function createTableGames({ db, now }) {
  const games = () => db.collection('tea_social_games');
  const attempts = () => db.collection('tea_social_actions');
  function view(game, walletId) {
    if (!game) return null;
    const base = { id:game.id, version:game.version||0, key:game.key, tableId:game.tableId, status:game.status, players:game.players.map(id=>({id,name:game.names[id],bot:id.startsWith('bot:'),score:game.scores[id]||0})), turn:game.players[game.turnIndex], deadline:game.deadline, winnerIds:game.winnerIds||[], serverNow:now(), round:game.round||1, last:game.last||null, member:game.players.includes(walletId) };
    return {...base,...xq.view(game,walletId)};
  }
  const progress = game => xq.progress(game,now());
  async function current(tx,walletId,key){
    if(RETIRED_KEYS.includes(key))fail(410,'This table game has been removed.','game_removed');
    if(!KEYS.includes(key))fail(400,'Choose a valid table game.','bad_game');
    const room=await tx.get(db.collection('tea_rooms').doc('main'));const table=room.exists&&room.data().tables.find(item=>item.seats.some(seat=>seat.walletId===walletId));
    if(!table)fail(409,'Sit at a table to play.','not_seated');return {table,ref:games().doc(`${table.id}-${key}`)};
  }
  // Xiangqi: reading ratings must happen before any transaction write, so load them first and settle after the game moves on.
  const preload=async(tx,game)=>game&&game.status==='active'?xqRatings.load(tx,db,game):null;
  function settle(tx,game,pre){for(const write of xqRatings.settle(game,pre,now()))tx.set(db.collection(write.collection).doc(write.id),write.data);}
  function checkPlayers(game,table){
    const gone=game.status==='active'?game.players.filter(id=>!id.startsWith('bot:')&&!table.seats.some(seat=>seat.walletId===id)):[];
    if(gone.length&&game.xq.history.length>=4){xq.forfeit(game,gone,now());return;}
    if(game.status==='active'&&game.players.some(id=>!id.startsWith('bot:')&&!table.seats.some(seat=>seat.walletId===id))){game.status='finished';game.winnerIds=[];game.last={canceled:true};game.finishedAt=now();}}
  return {
    // trusted.players comes only from the invitation service: the inviter first, then everyone who accepted. There are no bots.
    async start(walletId,input,trusted={}){const key=input.key,requestId=input.requestId;if(!REQUEST.test(requestId||''))fail(400,'Invalid game request.','bad_request');if(Number(input.botCount||0)!==0||input.opponent==='bot')fail(400,'Games against the machine have been removed.','bots_removed');
      return db.runTransaction(async tx=>{const {table,ref}=await current(tx,walletId,key),snap=await tx.get(ref);if(snap.exists&&snap.data().requestId===requestId&&snap.data().startedBy===walletId)return view(snap.data(),walletId);
        let late=null;
        if(snap.exists&&snap.data().status==='active'){const game=snap.data(),pre=await preload(tx,game);checkPlayers(game,table);progress(game);if(game.status==='active')fail(409,'This game is already running.','game_active');late={game,pre};}
        const players=trusted.players;
        if(!Array.isArray(players)||players[0]!==walletId)fail(403,'Invite the people at your table to start a game.','invite_required');
        if(players.some(id=>!table.seats.some(seat=>seat.walletId===id)))fail(409,'Someone left the table.','player_left');
        if(players.length!==2)fail(400,'This game needs more or fewer people.','bad_player_count');
        const names={};for(const id of players){const profile=await tx.get(db.collection('tea_profiles').doc(id));names[id]=profile.exists?profile.data().nickname:'Guest';}
        const game={id:crypto.randomUUID(),key,tableId:table.id,status:'active',requestId,startedBy:walletId,players,names,scores:Object.fromEntries(players.map(id=>[id,0])),turnIndex:0,deadline:now()+15_000,createdAt:now(),round:1};xq.init(game,now(),{ratingSnapshot:xqRatings.snapshot(game,await xqRatings.load(tx,db,game))});progress(game);tx.set(ref,game);if(late)settle(tx,late.game,late.pre);return view(game,walletId);});
    },
    async state(walletId,key){return peek(db,async tx=>{const {table,ref}=await current(tx,walletId,key),snap=await tx.get(ref);if(!snap.exists)return {game:null};const game=snap.data(),before=JSON.stringify(game),pre=await preload(tx,game);checkPlayers(game,table);progress(game);settle(tx,game,pre);if(before!==JSON.stringify(game)){game.version=(game.version||0)+1;tx.set(ref,game);}return {game:view(game,walletId)};});},
    async action(walletId,input){if(!REQUEST.test(input.requestId||''))fail(400,'Invalid request.','bad_request');return db.runTransaction(async tx=>{const {table,ref}=await current(tx,walletId,input.key),snap=await tx.get(ref);if(!snap.exists)fail(404,'Start a game first.','game_missing');const game=snap.data();if(game.id!==input.gameId)fail(409,'That game has ended.','old_game');const emoteOnly=input.type==='emote';if(!game.players.includes(walletId)&&!emoteOnly)fail(403,'You are watching this game.','spectator');
      const attempt=attempts().doc(crypto.createHash('sha256').update(`${game.id}:${walletId}:${input.requestId}`).digest('hex')),prior=await tx.get(attempt);if(prior.exists)return prior.data().result;
      let emoteName=null;if(emoteOnly)emoteName=game.names[walletId]||(await tx.get(db.collection('tea_profiles').doc(walletId))).data()?.nickname;
      const pre=await preload(tx,game);checkPlayers(game,table);progress(game);if(game.status!=='active'&&!emoteOnly)fail(409,'This game has ended.','game_finished');
      if(emoteOnly)xq.emote(game,walletId,emoteName,input.code,now(),fail);else xq.play(game,walletId,input,now(),fail);
      settle(tx,game,pre);game.version=(game.version||0)+1;const result=view(game,walletId);tx.set(ref,game);tx.create(attempt,{result,createdAt:now()});return result;});},
    async leaderboard(walletId){return xqRatings.leaderboard(db,walletId);},
    // Title and win streak shown next to a guest's name in the café; null until they have played a ranked game.
    async rank(walletId){const snap=await db.collection('tea_xiangqi_ratings').doc(walletId).get();return snap.exists?{tier:xqRatings.tierOf(snap.data().rating),streak:snap.data().streak||0}:null;},
    async cancelAfterRestart(){for(const key of [...KEYS,...RETIRED_KEYS])for(let n=1;n<=8;n++){const ref=games().doc(`t${n}-${key}`);await db.runTransaction(async tx=>{const snap=await tx.get(ref);if(snap.exists&&snap.data().status==='active')tx.update(ref,{status:'finished',winnerIds:[],last:{canceled:true,reason:RETIRED_KEYS.includes(key)?'game_retired':'server_restart'},finishedAt:now()});});}},
  };
}

module.exports={createTableGames,KEYS,RETIRED_KEYS};
