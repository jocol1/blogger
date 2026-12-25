window.TeaChopsticksUI = function (cafe) {
  'use strict';
  const R = window.TeaChopsticksRules, sound = window.TeaNutsSound();
  const { myId, send, connected, hasMates, askTable } = cafe;
  const A = window.TeaArcade(cafe, {
    key: 'chopsticks', how: 4, sound, makeScene: canvas => window.TeaChopsticksScene(canvas), worth: row => points(row.best),
    play, update, frame, paint: paintGame, keydown, reset,
  });
  const { S, t, el, button, canvas, people, tip, hud, say, paint, close } = A;
  const ticket = el('div', null, hud, 'chop-ticket'), label = el('b', '', ticket), order = el('div', null, ticket);
  const tally = el('div', null, hud, 'chop-tally'), score = el('strong', '', tally), time = el('b', '', tally);
  const health = el('div', null, tally), hearts = el('span', '', health), missed = el('span', '', health);
  const tugBox = el('div', null, A.stage, 'chop-tug'), tugTitle = el('b', '', tugBox), duel = el('div', '', tugBox), bar = el('i', null, tugBox);
  tugBox.hidden = true; tip.setAttribute('role', 'status');
  const points = n => t('Points', { n }), food = k => t('_' + k);
  const person = id => S.game?.players.find(p => p.id === id);
  const mine = () => S.solo?.state.players[0] || person(myId());
  const contest = () => S.game?.tugs.find(c => c.ids.includes(myId()));
  const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  const demo = R.stream(17);
  let items, clockOffset, ready, counted, stamp, seen, late, notice, until, ticketKey, aim, ended;
  function reset() {
    if (!S.showing && S.game && !person(myId())) S.game = null;
    items = null; clockOffset = null; ready = 0; counted = 9; stamp = 0; seen = late = 0;
    notice = ticketKey = ''; until = 0; aim = null; ended = false;
    tugBox.hidden = people.hidden = hud.hidden = tip.hidden = true;
  }
  reset();
  const tableTime = () => Math.floor((clockOffset === null ? A.now() : Date.now() - clockOffset) - S.game.startAt);
  function play({ id, seed }) {
    reset();
    S.solo = { id, state: R.start(seed), phase: 'count', t: 0, wait: 3000, counted: 4, taps: [] };
    items = S.solo.state.items;
  }
  function update(row) {
    // A guest who quit still receives broadcasts from their table.
    if (!S.showing && row?.players.some(p => p.id === myId() && p.left)) return;
    const change = A.take(row); if (!change) return;
    if (change.fresh) {
      reset(); items = R.stream(row.seed);
      // Estimate the clock from a round trip instead of charging the player for the
      // inbound half of every socket message. The frame's clock is the fallback.
      const before = Date.now();
      cafe.api('/api/tea/chopsticks').then(({ chopsticks }) => {
        if (S.game?.id === row.id && chopsticks?.id === row.id && Date.now()-before < 2000)
          clockOffset = (Date.now()+before)/2 - chopsticks.serverNow;
      }).catch(() => {});
    }
    if (row.status === 'finished' && !ended) { ended = true; results(); }
    paint();
  }
  function point(x, lane) {
    const p = mine(), row = S.solo;
    if (!p || !R.alive(p) || ended || (row ? row.phase !== 'play' : S.game.status !== 'active')) return;
    const at = row ? Math.max(row.state.now, Math.floor(row.t + Math.min(90, performance.now()-stamp))) : tableTime();
    if (at < 0) return;
    if (!row && !connected()) return;
    const tug = contest();
    if (tug) {
      if (at >= tug.start && at < tug.until && at >= ready) {
        ready = at + 50; sound.nut('p', 1, 0); send({ game: S.game.id, t: at, tug: tug.item });
      }
      return;
    }
    if (at < ready || !R.valid(at,lane,x)) return;
    if (row) {
      R.advance(row.state, at);
      if (!R.tap(row.state, p, at, lane, x)) return;
      row.taps.push([at, lane, x]);
    } else {
      if (R.busy(S.game,p)) return;
      send({ game: S.game.id, t: at, lane, x });
    }
    ready = at + (row ? R.REST : R.DROP + R.CLASH);
    S.scene.dip(x,lane,S.clock,at,items,row?.state.taken || S.game.taken); sound.nut('p',0,x/500-1);
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.button || (!S.solo && !S.game)) return;
    e.preventDefault(); sound.unlock(); aim = null;
    const box = canvas.getBoundingClientRect(), x = Math.round((e.clientX-box.left)*1000/box.width);
    const at = S.solo ? S.solo.t : tableTime();
    point(x, Number(at >= R.SECOND && (e.clientY-box.top)/box.height > .56));
  });
  function keydown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || !A.panel.hidden || !mine()) return false;
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','Enter'].includes(e.code)) return false;
    aim ||= { x:500, lane:0 };
    if (e.code === 'ArrowLeft') aim.x = Math.max(0,aim.x-25);
    else if (e.code === 'ArrowRight') aim.x = Math.min(1000,aim.x+25);
    else if (e.code === 'ArrowUp') aim.lane=0;
    else if (e.code === 'ArrowDown') aim.lane=Number((S.solo ? S.solo.t : tableTime()) >= R.SECOND);
    else if (!e.repeat) point(aim.x,aim.lane);
    return true;
  }
  function paintGame() {
    people.hidden = !S.game || S.game.status !== 'active';
    if (!people.hidden) {
      people.replaceChildren();
      for (const p of S.game.players) {
        const chip = el('span', p.name + ' · ' + p.score, people, R.alive(p) ? '' : 'out');
        if (p.id === myId()) chip.style.setProperty('--colour','#ffd669');
      }
    }
    if (ended || !(S.solo || S.game)) tip.hidden = hud.hidden = tugBox.hidden = true;
  }
  function explain(event) {
    return t(event.type, { food: event.kind ? food(event.kind) : '', points: event.points });
  }
  function numbers(p, at) {
    hud.hidden = false;
    const key = p.round + p.need + document.documentElement.lang;
    if (ticketKey !== key) {
      ticketKey = key; order.replaceChildren(); label.textContent = t('Ticket',{n:p.round+1});
      for (const k of new Set(p.need)) {
        const cell = el('span', null, order), icon = el('img', null, cell);
        icon.src = S.scene.icons[k]; icon.alt = '';
        el('b', p.need.split(k).length-1 + ' × ' + food(k), cell);
      }
    }
    text(score,points(p.score)); text(time,Math.max(0,Math.ceil((R.END-at)/1000))+'s');
    text(hearts,'♥'.repeat(p.hearts)+'♡'.repeat(3-p.hearts)); text(missed,t('Missed',{n:p.missed}));
    if (p.news && p.news.n !== seen) {
      seen = p.news.n; notice = explain(p.news); until = S.clock + (p.news.points ? .8 : 1.45);
      if (p.news.points) sound.nut('m',p.streak,0);
      if (['wrong','slipped'].includes(p.news.type)) { sound.scold(); navigator.vibrate?.(65); }
    }
    if (p.late > late) { late=p.late; notice=t('Late'); until=S.clock+2; }
    const tug = contest(); tugBox.hidden = !tug;
    if (tug) {
      const i=tug.ids.indexOf(myId()), left=tug.until-at;
      text(tugTitle,t(at<tug.start ? 'Ready' : left>0 ? 'Tug' : 'Wait'));
      text(duel,p.name+'  '+tug.taps[i]+'  —  '+tug.taps[1-i]+'  '+person(tug.ids[1-i]).name);
      bar.style.transform='scaleX('+Math.max(0,Math.min(1,left/R.TUG))+')';
    }
    const pending = S.game && R.busy(S.game,p);
    let hint = '';
    if (S.game && !connected()) hint=t('Offline');
    else if (at >= 0 && !tug) {
      if (!mine() || !R.alive(p)) hint=(mine() ? t('Empty')+' · ' : '') + t('Watching');
      else if (pending) hint=t('Hold');
      else if (S.clock < until) hint=notice;
      else if (at >= R.END) hint=t('Wait');
      else if (at < 6500 && !p.count) hint=t('Tip');
      else if (at > R.SECOND-1800 && at < R.SECOND+3000) hint=t('Second');
    }
    tip.hidden=!hint; text(tip,hint);
  }
  function frame(ms) {
    const row = S.solo, game = S.game;
    let at=0;
    if (row) {
      if (row.phase === 'count') A.countdown(row, ms);
      else if (row.phase === 'play') {
        row.t = Math.min(R.END,row.t+ms);
        R.advance(row.state,Math.floor(row.t));
        if (row.state.out) {
          row.phase = 'end'; ended=true;
          row.saving=A.save(row.id,{ taps:row.taps }); results(); paint();
        }
      }
      stamp=performance.now(); at=Math.floor(row.t);
    } else if (game) {
      at=tableTime();
      const n=Math.max(0, Math.ceil(-at/1000));
      if (!ended && n!==counted) { counted=n; say(n && n<=3 ? String(n) : '', n ? t('TableTip') : ''); if (n<=3) sound.count(!n); }
    }
    if (!ended && (row || game)) numbers(mine() || game.players[0],at);
    S.scene.frame({ items:items || demo, taken:row?.state.taken || game?.taken || {},
      time: items ? Math.max(0,Math.min(R.END,at)) : Math.floor(S.clock*1000)%30000, clock:S.clock, aim });
  }
  function results() {
    const row = S.solo, game = S.game, card = A.openPanel(row ? 'result' : 'scores'), p=mine();
    say('');
    if (row) {
      card.dataset.outcome=row.state.out;
      el('h2',t(row.state.out==='time' ? 'Time' : 'Empty'),card);
      el('p',t('Result',{count:p.count,score:p.score,seconds:Math.round(row.state.outAt/1000)}),card);
    } else {
      const { winners,reason }=game.result;
      el('h2',winners.length ? t('Winner',{names:winners.map(id=>person(id).name).join(', ')}) : t(reason==='server_restart'?'Restart':'CalledOff'),card);
      const grid=el('table',null,card,'arcade-scores');
      for (const other of [...game.players].sort((a,b)=>a.left-b.left || b.score-a.score)) {
        const line=el('tr',null,grid,p===other?'me':'');
        el('td',(winners.includes(other.id)?'🏆 ':'')+other.name,line);
        el('td',other.left ? t('Left') : points(other.score),line);
      }
    }
    if (p?.losses.length) {
      const why = el('ul',null,card,'arcade-hits');
      for(const loss of p.losses) el('li',Math.round(loss.at/1000)+'s · '+explain(loss),why);
    }
    const actions=el('div',null,card,'arcade-actions');
    button(t('Back'),actions,close);
    if (hasMates() && p) button(t(row?'Table':'Again'),actions,()=>{close(); askTable();},row?'':'primary');
    if (row) { button(t('Again'),actions,A.startSolo,'primary'); A.showSaved(card,row.saving); }
    else A.board(card);
  }
  return A.ui;
};
