// "Lạc với hạt dưa" on the screen. The same rules run here and on the server; a touch counts at the moment it was made, so
// the picture never waits for the network. The stage, start screen and leaderboard around it are arcade-ui.js.
window.TeaNutsUI = function (cafe) {
  'use strict';
  const { myId, hasMates, askTable, connected, send } = cafe, sound = window.TeaNutsSound(), R = window.TeaNutsRules, calm = matchMedia('(prefers-reduced-motion: reduce)');
  const COLOURS = ['#ffd24a', '#5cc8ff', '#ff8ac0', '#8fe06a', '#ffa04a', '#c79aff', '#5fe0c8', '#ff7a6a'], KEYS = ['KeyQ', 'KeyW', 'KeyE', 'KeyA', 'KeyS', 'KeyD'];
  const A = window.TeaArcade(cafe, {
    key: 'nuts', how: 4, sound, makeScene: canvas => window.TeaNutsScene?.(canvas), worth: row => t('Count', { count: row.best }),
    play: run => play(run), update: row => update(row), moved: input => moved(input), paint: () => paintGame(), frame: ms => frame(ms), keydown: event => keydown(event),
    reset: () => { shown = null; hush(); },
  });
  const { S, t, el, button, stored, store, canvas, hud, people, tip, openPanel, shut, say, board, showSaved, startSolo, save, countdown, take, paint, close, now } = A;
  const total = el('div', '0', hud, 'arcade-big'), strikes = el('div', null, hud, 'nuts-strikes'), note = el('div', '', hud, 'arcade-note'), marks = Array.from({ length: R.SCOLDS }, () => el('i', '✕', strikes));
  const bubble = el('div', null, A.stage, 'nuts-bubble'), kind = name => cafe.t('nuts_' + name);
  bubble.setAttribute('role', 'status');
  // shown: the run whose tray is on the table. Whose it is depends on who is still playing.
  let shown = null, pose = null, frameAt = 0, talk = null, scolded = [];

  // ---------------------------------------------------------------- what she says
  function icon(name) {
    const c = document.createElement('canvas'); c.width = 72; c.height = 60; c.className = 'nuts-icon'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', kind(name)); const g = c.getContext('2d'); g.strokeStyle = '#1d1210'; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath();
    if (name === 'p') { g.moveTo(8, 30); g.bezierCurveTo(6, 6, 30, 8, 37, 18); g.bezierCurveTo(46, 8, 66, 8, 64, 30); g.bezierCurveTo(66, 52, 46, 52, 37, 42); g.bezierCurveTo(30, 52, 6, 54, 8, 30); g.fillStyle = '#e8bd78'; }
    else { g.moveTo(6, 30); g.bezierCurveTo(22, 4, 64, 2, 66, 30); g.bezierCurveTo(64, 58, 22, 56, 6, 30); g.fillStyle = '#b3231c'; }
    g.fill(); g.stroke(); g.strokeStyle = name === 'p' ? '#96602a' : '#f6d9b0'; g.lineWidth = 3; g.beginPath(); for (const y of name === 'p' ? [22, 31, 40] : [30]) { g.moveTo(18, y); g.lineTo(55, y); } g.stroke(); return c;
  }
  // until: when it goes away again, on the picture's clock.
  function speak(text, { order = '', angry = false, until = Infinity } = {}) {
    talk = { until }; bubble.hidden = false; bubble.classList.toggle('angry', angry); bubble.replaceChildren(); el('b', text, bubble); if (order) { const line = el('div', null, bubble); for (const name of order) line.append(icon(name)); }
    bubble.style.animation = 'none'; void bubble.offsetWidth; bubble.style.animation = '';
  }
  function hush() { talk = null; bubble.hidden = true; }
  function announce(run, quietly) {
    const { order, fakes } = R.turn(run.seed, run.turn), first = fakes && (run.turn === 3 || fakes !== R.turn(run.seed, run.turn - 1).fakes);
    // Later on she says it once and expects it to be remembered.
    speak(t('Say_' + order) + (first ? ' ' + t('Fakes') : ''), { order, until: run.turn < 4 ? Infinity : S.clock + 4.2 }); if (!quietly) sound.talk();
  }
  const rowOf = run => { const { order } = R.turn(run.seed, run.turn); return Array.from({ length: run.step }, (_, n) => order[n % order.length]).join(''); };
  // Puts a run on the table as it is now.
  function showRun(run, quietly) { shown = run; S.scene.reset(run.tray, rowOf(run), S.clock, quietly); announce(run, quietly); pose = null; }

  // ---------------------------------------------------------------- what happens
  function happen(run, events, mine) {
    for (const event of events) {
      if (event.type === 'placed') { S.scene.placed(event.slot, event.fresh, S.clock); sound.nut(event.kind, event.streak, event.slot % 3 - 1); if (event.streak % R.STREAK === 0) { pose = { name: 'nod', until: S.clock + .9 }; sound.streak(); } }
      else if (event.type === 'shake') { S.scene.shake(event.order, S.clock); sound.shake(); }
      else if (event.type === 'turn') { S.scene.turn(run.tray, S.clock); announce(run); }
      else if (event.type === 'scold') {
        const right = [...run.tray].map((name, slot) => name === event.need ? slot : -1).filter(slot => slot >= 0); S.scene.wrong(event.slot, right, S.clock); scolded.push(event);
        pose = { name: 'scold', until: S.clock + R.SULK / 1000 }; sound.scold(); if (mine) navigator.vibrate?.(70);
        const back = talk && talk.until > S.clock ? R.turn(run.seed, run.turn).order : ''; speak(event.why === 'late' ? t('Late') : event.why === 'fake' ? t('Fake' + event.kind.toUpperCase()) : t('Need' + event.need.toUpperCase()), { angry: true, order: event.need, until: S.clock + R.SULK / 1000 + .5 }); talk.back = back;
      } else if (event.type === 'out') { S.scene.finish('out', S.clock); pose = { name: 'out', until: Infinity }; speak(t('GetOut'), { angry: true }); sound.out(); setTimeout(() => { if (S.showing) { sound.slap(); if (mine) navigator.vibrate?.([120, 40, 200]); } }, S.scene.HIT * 1000); }
      else if (event.type === 'full') { S.scene.finish('full', S.clock); pose = { name: 'nod', until: Infinity }; hush(); sound.win(); }
    }
  }
  function draw(run, t, asked) {
    // Once she has shouted, her order comes back up for as long as it would have been there.
    if (talk && S.clock > talk.until) { const { order } = R.turn(run.seed, run.turn), again = talk.back; hush(); if (again && run.turn < 4 && !run.out) speak(cafe.t('nutsSay_' + order), { order }); }
    if (pose && S.clock > pose.until) pose = null;
    const open = asked && !run.out && t >= run.openAt; S.scene.frame({ time: S.clock, calm: calm.matches, left: open ? (run.until - t) / (run.until - run.openAt) : null, pose: pose?.name || (t < run.turn * R.TURN + R.TALK ? 'point' : 'watch') });
  }
  function numbers(run) {
    const text = String(run.placed); if (total.textContent !== text) total.textContent = text; marks.forEach((mark, n) => mark.classList.toggle('on', n < run.scolds)); strikes.setAttribute('aria-label', t('Strike', { count: run.scolds }));
  }

  // ---------------------------------------------------------------- alone
  function play(run) {
    const tries = Number(stored('locly-nuts-runs')) || 0; store('locly-nuts-runs', String(tries + 1)); scolded = []; S.solo = { id: run.id, state: R.start(run.seed), taps: [], t: 0, wait: 3000, counted: 4, phase: 'count', tries };
    shown = S.solo.state; pose = null; S.scene.reset(shown.tray, '', S.clock); hush();
  }
  function soloFrame(ms) {
    const row = S.solo, { state } = row;
    if (row.phase === 'count') { if (countdown(row, ms)) { frameAt = performance.now(); if (!row.t) announce(state); } }
    else if (row.phase === 'play') {
      row.t += ms; frameAt = performance.now(); happen(state, R.advance(state, Math.floor(row.t)), true);
      if (state.out) { row.phase = 'end'; row.at = S.clock; row.saving = save(row.id, { taps: row.taps }); paint(); }
    }
    numbers(state); note.textContent = state.streak >= 5 ? t('Streak', { count: state.streak }) : '';
    const teach = row.phase === 'play' && row.tries < 2 && state.turn === 0 && state.placed < 6 && row.t >= state.openAt; tip.hidden = !teach; if (teach) { const text = t('TapThis', { kind: kind(R.need(state)) }); if (tip.textContent !== text) tip.textContent = text; }
    draw(state, row.phase === 'count' && !row.t ? 0 : row.t, row.phase === 'play');
    if (row.phase === 'end' && !row.told && S.clock - row.at > (state.out === 'full' ? S.scene.FULL : S.scene.OUT)) { row.told = true; showResult(); }
  }
  function touch(slot, stamp) {
    if (slot < 0) return;
    // Between two frames the clock went on: the touch belongs to where it was then.
    const since = Math.max(0, Math.min(90, (stamp || performance.now()) - frameAt));
    if (S.solo?.phase === 'play') { const { state } = S.solo, at = Math.max(state.now, Math.floor(S.solo.t + since)); if (state.out || at > R.END) return; S.solo.taps.push([at, slot]); happen(state, R.tap(state, slot, at), true); return; }
    if (!mine || mine.out || S.game?.status !== 'active') return; const at = Math.max(mine.now, Math.floor(now() - S.game.startAt)); if (at < 0) return;
    outbox.push([at, slot]); happen(mine, R.tap(mine, slot, at), true); flush(mine.out ? at : undefined);
  }
  canvas.addEventListener('pointerdown', event => { if (event.button) return; event.preventDefault(); sound.unlock(); if (S.scene) touch(S.scene.pick(event.clientX, event.clientY), event.timeStamp); });
  function keydown(event) { const slot = KEYS.indexOf(event.code) >= 0 ? KEYS.indexOf(event.code) : /^Digit[1-6]$/.test(event.code) ? Number(event.code[5]) - 1 : -1; if (slot < 0 || event.ctrlKey || event.metaKey || event.altKey) return false; if (!event.repeat) touch(slot, event.timeStamp); return true; }

  // ---------------------------------------------------------------- at the table
  let mine = null, outbox = [], sent = 0, late = 0, told = false, over = 0, dropped = false, thrown = 0, order = [], ended = null, watching = '', counted = 9;
  const copy = run => JSON.parse(JSON.stringify(run)), colourOf = id => COLOURS[Math.max(0, order.indexOf(id)) % COLOURS.length], playerOf = id => S.game?.players.find(player => player.id === id);
  // at: "you have had everything I did until then", so that nobody has to wait to see that I was too slow.
  function flush(at) { if (!connected()) { dropped = true; return; } if (!outbox.length && at === undefined) return; sent += Math.min(60, outbox.length); send({ taps: outbox.splice(0, 60), ...(at === undefined ? {} : { at }) }); }
  // The server has judged every touch of mine and still counts differently.
  const astray = ({ taps, run }) => taps === sent && !outbox.length && run.placed !== mine.placed;
  function update(row) {
    const known = S.game?.id === row?.id ? S.game : null, runs = known && new Map(known.players.map(player => [player.id, player.run])), news = take(row); if (!news) return;
    // A single touch may have got here before the message that is about everybody.
    if (runs) for (const player of row.players) { const run = runs.get(player.id); if (run && run.now > player.run.now && !player.run.out) player.run = run; }
    const own = playerOf(myId());
    if (news.fresh) { mine = null; outbox = []; order = row.players.map(player => player.id); thrown = Math.max(0, ...row.throws.filter(item => now() - item.at > 2500).map(item => item.n)); ended = null; told = false; over = 0; watching = ''; counted = 9; scolded = []; frameAt = performance.now(); }
    // The page and the server agree unless a touch was lost or came far too late. Then the server is right.
    if (own && (!mine || own.late !== late || dropped || astray(own))) { const first = !mine; mine = copy(own.run); late = own.late; if (first || dropped) sent = own.taps; outbox = []; dropped = false; if (mine.out && !first) happen(mine, [{ type: 'out' }], true); else if (!mine.out) { showRun(mine, !first); if (first && now() < row.startAt) hush(); } if (mine.out) ended = ended ?? S.clock; }
    for (const item of row.throws) {
      if (item.n <= thrown) continue; thrown = item.n; const from = playerOf(item.from)?.name || '', to = playerOf(item.to)?.name || '';
      if (item.to === (mine && !mine.out ? myId() : watching)) { S.scene.cover(item.slots, S.clock, Math.max(.3, (item.at + 2000 - now()) / 1000)); sound.shells(); if (item.to === myId()) navigator.vibrate?.(40); }
      if (item.to === myId()) flash(t('Hit', { name: from })); else if (item.from === myId()) { flash(t('Threw', { name: to })); sound.throw(); }
    }
    if (row.status === 'finished' && news.before?.status !== 'finished') { const won = row.result.winners.includes(myId()); if (won) { sound.win(); pose = { name: 'nod', until: Infinity }; hush(); } over = S.clock; }
    paint();
  }
  let flashText = '', flashUntil = 0; const flash = text => { flashText = text; flashUntil = S.clock + 1.7; };
  function moved({ id, run, taps }) {
    const player = playerOf(id); if (!player) return; const before = player.run; player.run = run; player.taps = taps;
    if (id === myId() && mine) { if (!mine.out && astray(player)) { mine = copy(run); showRun(mine, true); } return; }
    if (id === watching) follow(before, run); paintPeople(); }
  // Watching someone else: their touches replayed on this table.
  function follow(before, run) {
    if (!shown || run.turn !== before.turn || run.placed !== before.placed + 1 || run.scolds !== before.scolds) return showRun(run, true);
    const slot = [...run.tray].findIndex((_, n) => { const try_ = copy(before); return R.tap(try_, n, run.tapAt)[0]?.type === 'placed' && try_.tray === run.tray; });
    if (slot < 0) return showRun(run, true); const copyOf = copy(before); shown = run; happen(copyOf, R.tap(copyOf, slot, run.tapAt), false);
  }
  function tableFrame() {
    const row = S.game, at = Math.floor(now() - row.startAt), active = row.status === 'active', wait = active ? Math.ceil(-at / 1000) : 0; frameAt = performance.now();
    if (wait !== counted) { counted = wait; if (wait > 0) { say(wait <= 3 ? String(wait) : '', t('TableTip')); if (wait <= 3) sound.count(false); } else { say(''); if (wait === 0) { sound.count(true); if (mine) announce(mine, true); } } }
    if (mine && active && at >= 0 && !mine.out) { const events = R.advance(mine, at); happen(mine, events, true); if (events.some(event => event.type === 'scold')) flush(mine.now); else if (outbox.length || dropped) flush(); }
    if (mine?.out && ended === null) ended = S.clock;
    const done = !mine || (mine.out && S.clock - ended > S.scene.OUT);
    if (active && done) { const best = row.players.filter(player => !player.run.out).sort((a, b) => b.run.placed - a.run.placed)[0]; if (best && playerOf(watching)?.run.out !== '') { watching = best.id; showRun(best.run, true); } }
    const run = mine && !done ? mine : playerOf(watching)?.run || mine || shown; if (!run) return;
    numbers(run); note.textContent = !connected() ? t('Offline') : S.clock < flashUntil ? flashText : done && active ? mine ? t('Watch', { name: playerOf(watching)?.name || '' }) : t('Watching') : run.streak >= 5 ? t('Streak', { count: run.streak }) : '';
    note.classList.toggle('loud', S.clock < flashUntil); tip.hidden = true; draw(run, Math.max(0, at), active && at >= 0);
    if (row.status === 'finished' && !told && S.clock - over > (mine?.out && S.clock - ended < S.scene.OUT ? S.scene.OUT : 1.1)) { told = true; showTable(); }
  }

  // ---------------------------------------------------------------- words on top
  function showResult() {
    const row = S.solo, { state } = row, card = openPanel('result'); card.dataset.outcome = state.out; hush(); el('h2', t(state.out === 'full' ? 'Full' : 'Out'), card); el('p', t('OutAt', { count: state.placed, seconds: Math.round(state.outAt / 1000) }), card);
    if (scolded.length) { const list = el('ul', null, card, 'nuts-why'); list.setAttribute('aria-label', t('Why')); for (const event of scolded) el('li', t(event.why === 'late' ? 'WhyLate' : 'WhyWrong', { at: Math.round(event.t / 1000), kind: event.kind ? kind(event.kind) : '', need: kind(event.need) }), list); }
    showSaved(card, row.saving); const actions = el('div', null, card, 'arcade-actions'); button(t('Back'), actions, close); if (hasMates()) button(t('Table'), actions, () => { close(); askTable(); }); button(t('Again'), actions, startSolo, 'primary'); paint();
  }
  function showTable() {
    const row = S.game, { result } = row, card = openPanel('scores'), names = result.winners.map(id => playerOf(id)?.name).filter(Boolean); hush(); say('');
    el('h2', names.length ? t('Winner', { names: names.join(', ') }) : t(result.reason === 'server_restart' ? 'Restart' : 'CalledOff'), card);
    const grid = el('table', null, card, 'arcade-scores'), won = id => result.winners.includes(id), end = Math.max(...row.players.map(player => player.run.outAt || player.run.now));
    for (const { id, name, run, left } of [...row.players].sort((a, b) => won(b.id) - won(a.id) || (b.run.outAt || Infinity) - (a.run.outAt || Infinity) || b.run.placed - a.run.placed)) {
      const line = el('tr', null, grid, id === myId() ? 'me' : ''); el('td', (won(id) ? '🏆 ' : '') + name, line); el('td', t('Count', { count: run.placed }), line); el('td', left ? t('Left') : t('Lasted', { seconds: Math.round((run.outAt || end) / 1000) }), line);
    }
    const actions = el('div', null, card, 'arcade-actions'); button(t('Back'), actions, close); if (hasMates() && playerOf(myId())) button(t('Again'), actions, () => { close(); askTable(); }, 'primary'); board(card); paint();
  }
  function paintPeople() {
    people.hidden = !S.game || S.game.status !== 'active'; if (people.hidden) return; people.replaceChildren();
    for (const player of S.game.players) { const run = player.id === myId() && mine ? mine : player.run, chip = el('span', `${player.name} ${run.placed} ${'✕'.repeat(run.scolds)}`, people, run.out ? 'out' : ''); chip.style.setProperty('--colour', player.id === myId() ? '#fff' : colourOf(player.id)); }
  }
  function paintGame() { hud.hidden = !(S.solo || S.game) || ['result', 'scores'].includes(A.panel.dataset.kind); if (!S.solo && !S.game) hush(); paintPeople(); }
  // Behind the start screen someone who is never wrong shows how it goes.
  let demo = null;
  function frame(ms) {
    if (S.solo) { demo = null; return soloFrame(ms); } if (S.game) { demo = null; return tableFrame(); }
    if (!demo || demo.run.turn > 1) { demo = { run: R.start(20261225), t: 0 }; S.scene.reset(demo.run.tray, '', S.clock); }
    demo.t += ms; const { run } = demo; let events = R.advance(run, Math.floor(demo.t)); if (demo.t > run.openAt + 620) events = events.concat(R.tap(run, run.tray.indexOf(R.need(run)), Math.floor(demo.t)));
    for (const event of events) if (event.type === 'placed') S.scene.placed(event.slot, event.fresh, S.clock); else if (event.type === 'turn') S.scene.turn(run.tray, S.clock);
    hush(); S.scene.frame({ time: S.clock, calm: true, left: demo.t >= run.openAt ? (run.until - demo.t) / (run.until - run.openAt) : null, pose: 'watch' });
  }
  return A.ui;
};
