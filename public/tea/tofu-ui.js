// "Đậu phụ né dao" on the screen. Alone, the run is played right here and the server plays it again afterwards; at the
// table the server holds the clock and the knives, and this page says where its own block was when a blade came down.
// The stage, start screen, leaderboard and buttons around it are arcade-ui.js.
window.TeaTofuUI = function (cafe) {
  'use strict';
  const { toast, myId, hasMates, askTable, connected, send } = cafe, sound = window.TeaTofuSound();
  const R = window.TeaTofuRules, M = window.TeaTofuMotion, TICK = 1000 / R.TICKS, END_FALLBACK = 3300;
  const COLOURS = ['#ffd24a', '#5cc8ff', '#ff8ac0', '#8fe06a', '#ffa04a', '#c79aff', '#5fe0c8', '#ff7a6a'], TOOLS = { cut: 900, grid: 12_000, dark: 15_000 };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const A = window.TeaArcade(cafe, {
    key: 'tofu', how: 4, sound, makeScene: canvas => window.TeaTofuScene?.(canvas), worth: row => row.best ? number(row.best) + '%' : t('Far', { far: row.far }),
    play: run => play(run, 0), update: row => update(row), moved: input => moved(input), paint: () => paintGame(), frame: ms => frame(ms), keydown: event => keydown(event),
    resume: () => { me.spare = 0; }, hidden: () => keys.clear(), reset: () => { keys.clear(); drag = null; },
  });
  const { S, t, el, button, number, stored, store, canvas, hud, people, tip, panel, openPanel, shut, say, board, showSaved, startSolo, save, countdown, take, paint, close, now } = A;
  const leftLabel = el('div', '100%', hud, 'arcade-big'), way = el('div', null, hud, 'arcade-way'), note = el('div', '', hud, 'arcade-note'), bars = Array.from({ length: 5 }, () => el('i', null, way)), count = {};
  const knives = el('div', null, A.stage, 'arcade-choices'), knifeButtons = Object.fromEntries(Object.keys(TOOLS).map(name => [name, button('', knives, () => { tool = name; paint(); })]));
  let tool = 'cut', drag = null;
  // Where the finger wants the block. Alone and at the table alike.
  let target = 0; const keys = new Set();

  // ---------------------------------------------------------------- one block, sixty times a second
  const fresh = () => ({ x: 0, was: 0, spare: 0 });
  let me = fresh();
  const reachFor = () => { const way = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0); if (way) target = Math.max(-R.LIMIT, Math.min(R.LIMIT, me.x + way * 7)); };
  function bump() { leftLabel.classList.remove('hit'); void leftLabel.offsetWidth; leftLabel.classList.add('hit'); }

  // ---------------------------------------------------------------- alone
  function play(run, from) {
    shut(); S.scene.clear(); sound.quiet(); S.game = null; target = 0; me = fresh(); keys.clear();
    S.solo = { run, from, state: R.start(run.beats, from), path: [], n: 0, wait: 3000, hits: [], marked: new Set(), stage: -1, phase: 'count', laugh: 0, moved: false, counted: 4, tries: Number(stored('locly-tofu-runs')) || 0 };
    S.solo.old = S.solo.state.shape; if (!from) store('locly-tofu-runs', String(S.solo.tries + 1));
    paint();
  }
  function soloTick() {
    const { state, run } = S.solo; reachFor();
    if (S.solo.n % R.EVERY === 0) { S.solo.want = R.round(target); S.solo.path.push(S.solo.want); }
    S.solo.n++; me.was = state.x;
    const events = R.step(state, S.solo.want, run.end || END_FALLBACK); me.x = state.x;
    for (const event of events) {
      const { beat } = event; S.scene.strike(S.clock);
      for (const line of beat.lines.length > 2 ? [beat.lines[0]] : beat.lines) sound.chop(line.x / 16, beat.lines.length > 2);
      if (event.lost > 0) {
        S.solo.hits.push({ stage: beat.stage, lost: event.lost }); S.scene.cut('me', event.x, event.fell, S.clock); sound.slice(event.lost); S.solo.laugh = S.clock + .7; navigator.vibrate?.(event.lost > 15 ? 60 : 25); bump();
        if (state.shape) S.solo.old = state.shape;
      } else if (Math.abs(event.x - beat.safe) < 9 && beat.lines.some(line => Math.abs(event.x - line.x) < 7.5)) sound.close(event.x / 16);
    }
    if (state.done) finishSolo();
  }
  function finishSolo() {
    const { state } = S.solo; S.solo.phase = 'end'; S.solo.at = S.clock; S.solo.saving = S.solo.from ? null : save(S.solo.run.id, { path: R.pack(S.solo.path) });
    S.scene.finish(state.done === 'home' ? 'home' : 'fry', S.clock, state.x); sound.jump(); setTimeout(() => { if (S.showing) sound[state.done === 'home' ? 'home' : 'fry'](); }, 700); paint();
  }
  function soloFrame(ms) {
    const { state, run, from } = S.solo; let part = 1;
    if (S.solo.phase === 'count') {
      if (countdown(S.solo, ms, S.solo.from ? t('Practising') : '')) me.spare = 0;
    } else if (S.solo.phase === 'play') {
      me.spare += ms; while (me.spare >= TICK && S.solo.phase === 'play') { me.spare -= TICK; soloTick(); }
      part = me.spare / TICK;
    }
    const at = Math.max(from, state.tick - (S.solo.phase === 'play' ? 1 - part : 0)), marks = [], stageNow = Math.min(4, Math.floor(at / run.stage));
    if (S.solo.phase !== 'end') for (let n = Math.max(0, (state.next < 0 ? run.beats.length : state.next) - 4); n < run.beats.length; n++) {
      const beat = run.beats[n]; if (beat.at <= from) continue; if (beat.at - beat.warn > at + 1) { if (beat.at - at > 90) break; continue; }
      if (beat.at < at - 25) continue;
      if (!S.solo.marked.has(n)) { S.solo.marked.add(n); sound.mark(beat.lines[0].x / 16, Boolean(beat.seen)); }
      marks.push({ dt: at - beat.at, warn: beat.warn, seen: beat.seen || 0, lines: beat.lines, next: n <= state.next });
    }
    if (S.solo.phase === 'play' && stageNow !== S.solo.stage) { S.solo.stage = stageNow; S.solo.shown = S.clock; if (state.tick > 5) sound.stage(stageNow); }
    if (!S.solo.moved && Math.abs(target) > 1.5) S.solo.moved = true;
    const over = S.solo.phase === 'end', home = state.done === 'home', left = state.left, x = me.was + (me.x - me.was) * part;
    leftLabel.textContent = Math.max(0, Math.round(left)) + '%'; leftLabel.classList.toggle('low', left < 30);
    bars.forEach((bar, n) => bar.style.setProperty('--done', M.clamp(at / run.stage - n).toFixed(3)));
    note.textContent = S.solo.stage >= 0 ? `${S.solo.stage + 1}/5 · ${t('Stage' + S.solo.stage)}${from ? ' · ' + t('Practising') : ''}` : '';
    tip.hidden = S.solo.moved || S.solo.tries > 2 || over; if (!tip.hidden) tip.textContent = t('Drag');
    S.scene.frame({ time: S.clock, progress: at / (run.end || END_FALLBACK) * R.LENGTH, lean: x, calm: calm.matches, dark: !over && stageNow === 3 && S.solo.phase === 'play', marks,
      pose: over ? (home && S.clock - S.solo.at > .7 ? 'shock' : home ? 'raise' : 'laugh') : S.clock < S.solo.laugh ? 'laugh' : poseFor(marks), blocks: [{ id: 'me', x, shape: state.shape || S.solo.old, mood: over ? (home ? 'happy' : 'cry') : moodFor(left) }] });
    if (over && S.clock - S.solo.at > (home ? S.scene.HOME : S.scene.FRY) && !S.solo.told) { S.solo.told = true; showResult(); }
  }
  const moodFor = left => left > 75 ? 'ok' : left > 45 ? 'worried' : left > 20 ? 'panic' : 'cry';
  function poseFor(marks) { let pose = 'idle'; for (const { dt } of marks) { if (dt > -7 && dt < 9) return 'chop'; if (dt > -30 && dt <= -7) pose = 'raise'; } return pose; }

  // ---------------------------------------------------------------- at the table
  let server = null, others = new Map(), done = new Set(), chimed = new Set(), landed = new Set(), cutsSeen = new Set(), mine = null, sentAt = 0, gone = [], used = {};
  const cookMe = () => S.game?.cook === myId(), blockMe = () => Boolean(S.game?.players.some(player => player.id === myId()) && !cookMe());
  const colourOf = id => COLOURS[Math.max(0, server ? server.indexOf(id) : 0) % COLOURS.length];
  function update(row) {
    const news = take(row); if (!news) return; const { fresh: newGame, before } = news, newRound = newGame || before.round !== row.round;
    if (newGame) server = row.players.map(item => item.id); used = row.used;
    if (newRound) { others = new Map(); done = new Set(); chimed = new Set(); landed = new Set(); cutsSeen = new Set(); gone = []; me = fresh(); target = 0; mine = null; tool = 'cut'; drag = null; if (!newGame) S.scene.clear(); shut(); }
    const own = row.players.find(item => item.id === myId());
    // My own block is cut here the moment a blade lands; the server's word replaces that once it has judged the same blade.
    const pending = row.hits.some(hit => done.has(hit.id)); if (own && !pending) { if (mine && !own.shape && mine.shape) lose(own.id); mine = { shape: own.shape, left: own.left }; if (newRound) me.x = me.was = own.x; }
    for (const cut of row.cuts) {
      const key = cut.hit + cut.id; if (cutsSeen.has(key)) continue; cutsSeen.add(key); if (cut.id === myId() && done.has(cut.hit)) continue;
      S.scene.cut(cut.id, cut.x, cut.fell, S.clock); sound.slice(8);
    }
    if (row.phase === 'show' && before?.phase !== 'show') showScores(); if (row.phase === 'ready' && panel.dataset.kind === 'scores') shut();
    if (row.status === 'finished' && before?.status !== 'finished') { S.showing && showScores(true); if (row.result.winners.includes(myId())) sound.home(); }
    paint();
  }
  function lose(id) { if (id === myId()) { sound.fry(); navigator.vibrate?.([60, 40, 120]); } }
  function moved(input) { if (input?.id === myId()) return; others.set(input.id, { ...(others.get(input.id) || { x: input.x }), to: input.x }); }
  function tableTick(at) {
    reachFor(); me.was = me.x; me.x = R.follow(me.x, target);
    if (at - sentAt > 66 && (Math.abs(me.x - (me.sent ?? 99)) > .05 || at - sentAt > 500)) { sentAt = at; me.sent = me.x; send({ x: Math.round(me.x * 100) / 100 }); }
  }
  function tableFrame(ms) {
    const at = now(), playing = S.game.phase === 'play' && S.game.status === 'active', active = playing || S.game.phase === 'ready'; let part = 1;
    if (active && blockMe() && mine?.shape) { me.spare += ms; while (me.spare >= TICK) { me.spare -= TICK; tableTick(at); } part = me.spare / TICK; }
    const marks = [];
    S.game.hits.forEach(hit => {
      const dt = (at - hit.landAt) / TICK; if (!chimed.has(hit.id)) { chimed.add(hit.id); sound.mark(hit.lines[0].x / 16, hit.kind === 'dark'); if (!gone.some(item => item.id === hit.id)) gone.push(hit); }
      if (dt >= 0 && !done.has(hit.id) && blockMe() && mine?.shape) {
        done.add(hit.id); const x = Math.round(me.x * 1000) / 1000; send({ hit: hit.id, x });
        const { shape, fell } = R.chop(mine.shape, x, hit.lines);
        if (fell.length) { const left = R.percent(shape), dead = left < R.DEAD; if (dead && shape) fell.push({ shape, line: hit.lines[0] }); const lost = mine.left - (dead ? 0 : left); mine = { shape: dead ? null : shape, left: dead ? 0 : left }; S.scene.cut(myId(), x, fell, S.clock); sound.slice(lost); navigator.vibrate?.(30); bump(); if (dead) lose(myId()); }
      }
    });
    // Drawn from here rather than from the server's list, which forgets a blade as soon as it has judged it.
    gone = gone.filter(hit => at - hit.landAt < 420); const next = gone.filter(hit => hit.landAt > at).sort((a, b) => a.landAt - b.landAt)[0]; let dark = false;
    for (const hit of gone) {
      const dt = (at - hit.landAt) / TICK; if (dt >= 0 && !landed.has(hit.id)) { landed.add(hit.id); S.scene.strike(S.clock); sound.chop(hit.lines[0].x / 16, hit.lines.length > 2); }
      if (hit.kind === 'dark' && dt < 4) dark = true;
      marks.push({ dt, warn: (hit.landAt - hit.at) / TICK, seen: cookMe() ? 0 : hit.seen / TICK, lines: hit.lines, next: hit === next || dt >= 0 });
    }
    const x = me.was + (me.x - me.was) * part, ease = 1 - Math.exp(-ms / 60), blocks = [];
    for (const player of S.game.players) {
      if (player.id === S.game.cook) continue; const own = player.id === myId(), shape = own ? mine?.shape : player.shape; if (!shape) continue;
      let place = x; if (!own) { const row = others.get(player.id) || { x: player.x, to: player.x }; row.x += (row.to - row.x) * ease; others.set(player.id, row); place = row.x; }
      blocks.push({ id: player.id, x: place, shape, mood: moodFor(own ? mine.left : player.left), name: own ? '' : player.name, colour: own ? null : colourOf(player.id), ghost: !own && blockMe() });
    }
    const progress = M.clamp((at - S.game.startAt) / S.game.roundMs) * R.LENGTH, wait = S.game.phase === 'ready' && S.game.status === 'active' ? Math.ceil((S.game.phaseUntil - at) / 1000) : 0;
    const cook = S.game.players.find(player => player.id === S.game.cook)?.name || '', role = cookMe() ? t('YouCook') : blockMe() ? t('YouTofu') : t('Watching');
    if (wait !== count.value) { count.value = wait; if (wait > 0) { say(wait <= 3 ? String(wait) : '', `${t('Round', { round: S.game.round + 1, rounds: S.game.rounds })} · ${cookMe() ? role : t('CookIs', { name: cook }) + '. ' + role}`); if (wait <= 3) sound.count(false); } else { say(''); if (playing) sound.count(true); } }
    leftLabel.hidden = !blockMe(); if (blockMe()) { leftLabel.textContent = Math.round(mine?.left || 0) + '%'; leftLabel.classList.toggle('low', (mine?.left || 0) < 30); }
    bars.forEach((bar, n) => bar.style.setProperty('--done', M.clamp(progress / 60 - n).toFixed(3)));
    note.textContent = !connected() ? t('Offline') : `${t('Round', { round: S.game.round + 1, rounds: S.game.rounds })} · ${cookMe() ? role : t('CookIs', { name: cook })}`;
    for (const [name, node] of Object.entries(knifeButtons)) node.style.setProperty('--rest', M.clamp(((used[name] || 0) - at) / TOOLS[name]).toFixed(3));
    const text = active && cookMe() ? t({ cut: 'CookHow', grid: 'GridHow', dark: 'DarkHow' }[tool]) : active && blockMe() && !mine?.shape ? t('Gone') : ''; if (tip.textContent !== text) tip.textContent = text; tip.hidden = !text || (cookMe() && tool === 'cut' && progress > 45);
    S.scene.frame({ time: S.clock, progress, lean: blockMe() ? x : 0, calm: calm.matches, dark, marks, blocks, pose: S.game.phase === 'show' ? 'laugh' : poseFor(marks), aim: drag?.line ? { ...drag.line, wide: tool === 'grid' ? 11.6 : .8 } : null });
  }
  // The knives: a swipe is the line it drew, a tap is a straight cut there.
  function lineOf(from, to) {
    if (!from || !to) return null; const dx = to.x - from.x, dy = to.y - from.y;
    const s = tool === 'grid' || Math.hypot(dx, dy) < 3 ? 0 : Math.max(-.8, Math.min(.8, Math.abs(dy) < .5 ? Math.sign(dx * dy || 1) * .8 : dx / dy)), x = (from.x + to.x) / 2 - s * (from.y + to.y) / 2;
    return { x: Math.max(-R.LIMIT, Math.min(R.LIMIT, x)), s };
  }
  function strike(line) {
    if (!line || S.game?.phase !== 'play' || !cookMe()) return;
    if (now() < (used[tool] || 0)) return;
    const name = tool; if (send({ tool: name, x: line.x, s: line.s }, reply => { if (reply && !reply.ok && reply.code !== 'tofu_wait') toast(reply.error); }) === false) return toast(t('Offline'));
    used = { ...used, [name]: now() + TOOLS[name] }; if (name !== 'cut') tool = 'cut'; paint();
  }

  // ---------------------------------------------------------------- hands
  canvas.addEventListener('pointerdown', event => {
    if (event.button || (!S.solo && !S.game)) return; event.preventDefault(); sound.unlock(); try { canvas.setPointerCapture(event.pointerId); } catch {}
    if (cookMe()) { const from = S.scene.pick(event.clientX, event.clientY); drag = { id: event.pointerId, from, line: lineOf(from, from) }; return; }
    drag = { id: event.pointerId, px: event.clientX, base: target };
    if (event.pointerType === 'mouse') follow(event);
  });
  const follow = event => { const at = S.scene?.pick(event.clientX, event.clientY); if (at) target = Math.max(-R.LIMIT, Math.min(R.LIMIT, at.x)); };
  canvas.addEventListener('pointermove', event => {
    if (!S.scene || (!S.solo && !S.game)) return;
    if (cookMe()) { if (drag?.id === event.pointerId) drag.line = lineOf(drag.from, S.scene.pick(event.clientX, event.clientY)); return; }
    if (event.pointerType === 'mouse') return follow(event);
    if (drag?.id !== event.pointerId) return;
    // A finger moves the block by as much as it moves itself, wherever it is on the screen.
    const want = drag.base + (event.clientX - drag.px) * S.scene.cmPerPixel() * 1.25; target = Math.max(-R.LIMIT, Math.min(R.LIMIT, want));
    if (want !== target) { drag.base = target; drag.px = event.clientX; } // turning back at the edge answers at once
  });
  canvas.addEventListener('pointerup', event => { if (drag?.id !== event.pointerId) return; const line = drag.line; drag = null; if (cookMe()) strike(line); });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  const SIDES = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  function keydown(event) {
    if (SIDES[event.code]) { keys.add(SIDES[event.code]); return true; }
    if (cookMe() && ['Digit1', 'Digit2', 'Digit3'].includes(event.code)) { tool = Object.keys(TOOLS)[Number(event.code.slice(5)) - 1]; paint(); return true; }
    return false;
  }
  document.addEventListener('keyup', event => { if (SIDES[event.code]) { keys.delete(SIDES[event.code]); if (!keys.size) target = me.x; } });

  // ---------------------------------------------------------------- words on top
  function showResult() {
    const row = S.solo, { state, run } = row, home = state.done === 'home', card = openPanel('result'), at = Math.min(4, Math.floor(state.tick / run.stage)), end = row.hits.at(-1);
    card.dataset.outcome = state.done; el('h2', home ? t('Home', { left: number(Math.floor(state.left * 10) / 10) }) : t('Dead'), card);
    el('p', home ? t('HomeSub') : t('DeadAt', { far: Math.floor(state.tick / run.end * R.LENGTH), kind: t('Stage' + (end?.stage ?? at)).toLowerCase() }), card);
    showSaved(card, row.saving);
    const actions = el('div', null, card, 'arcade-actions'); button(t('Back'), actions, close);
    if (!home || end) { const stageOf = end?.stage ?? at; button(t('Practice', { stage: stageOf + 1 }), actions, () => play(run, stageOf * run.stage + 1)); }
    button(t('Again'), actions, startSolo, 'primary');
    if (row.hits.length) { el('h3', t('Lost'), card); const list = el('ul', null, card, 'arcade-hits'); for (let n = 0; n < 5; n++) { const hits = row.hits.filter(hit => hit.stage === n); if (hits.length) el('li', t('Hits', { kind: t('Stage' + n), count: hits.length, lost: Math.round(hits.reduce((sum, hit) => sum + hit.lost, 0)) }), list); } } else el('p', t('Clean'), card);
    if (!row.saving) board(card); paint();
  }
  function showScores(final = S.game.status === 'finished') {
    const card = openPanel('scores'), { result } = S.game, rows = [...S.game.players].sort((a, b) => b.score - a.score), names = rows.filter(row => result?.winners.includes(row.id)).map(row => row.name).join(', ');
    el('h2', !final ? t('Round', { round: S.game.round + 1, rounds: S.game.rounds }) : names ? t('Winner', { names }) : t(result.reason === 'server_restart' ? 'Restart' : 'CalledOff'), card);
    if (S.game.voided && !final) el('p', t('Voided'), card);
    const table = el('table', null, card, 'arcade-scores'); for (const row of rows) { const line = el('tr', null, table, row.id === myId() ? 'me' : ''); el('td', `${row.id === S.game.cook ? '🔪' : row.shape || final ? '⬜' : '🍳'} ${row.name}`, line); if (!final) el('td', '+' + row.last, line); el('td', String(row.score), line); }
    if (!final) return; const actions = el('div', null, card, 'arcade-actions'); button(t('Back'), actions, close); if (hasMates()) button(t('Again'), actions, () => { close(); askTable(); }, 'primary'); board(card);
  }
  function paintGame() {
    hud.hidden = !(S.solo && S.solo.phase !== 'end') && !(S.game?.status === 'active' && S.game.phase !== 'show'); tip.hidden = tip.hidden || hud.hidden; if (S.solo) leftLabel.hidden = false;
    const cooking = Boolean(S.game?.status === 'active' && cookMe() && S.game.phase !== 'show'); knives.hidden = !cooking;
    for (const [name, node] of Object.entries(knifeButtons)) { node.textContent = t({ cut: 'Cut', grid: 'Grid', dark: 'Dark' }[name]); node.setAttribute('aria-pressed', String(tool === name)); }
    people.hidden = !S.game || S.game.status !== 'active' || S.game.phase === 'show'; people.replaceChildren();
    if (!people.hidden) for (const player of S.game.players) { const chip = el('span', player.id === S.game.cook ? `🔪 ${player.name}` : `${player.name} ${Math.round(player.left)}%`, people, player.away || (player.id !== S.game.cook && !player.shape) ? 'out' : ''); chip.style.setProperty('--colour', player.id === myId() ? '#fff' : colourOf(player.id)); }
  }
  const demo = R.block();
  function frame(ms) {
    if (S.solo) soloFrame(ms); else if (S.game) tableFrame(ms);
    else S.scene.frame({ time: S.clock, progress: (S.clock * 5) % 150, blocks: [{ id: 'me', x: Math.sin(S.clock * 1.1) * 7, shape: demo, mood: 'ok' }], marks: [], pose: Math.sin(S.clock * .9) > .3 ? 'raise' : 'idle', lean: 0, calm: true });
  }
  return A.ui;
};
