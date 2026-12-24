// "Đậu phụ né dao" on the screen. Alone, the run is played right here and the server plays it again afterwards; at the
// table the server holds the clock and the knives, and this page says where its own block was when a blade came down.
window.TeaTofuUI = function ({ api, t, toast, myId, hasMates, askTable, connected, send, onShow }) {
  const R = window.TeaTofuRules, M = window.TeaTofuMotion, TICK = 1000 / R.TICKS, END_FALLBACK = 3300, LEAD = 3;
  const COLOURS = ['#ffd24a', '#5cc8ff', '#ff8ac0', '#8fe06a', '#ffa04a', '#c79aff', '#5fe0c8', '#ff7a6a'], TOOLS = { cut: 900, grid: 12_000, dark: 15_000 };
  const stage = document.querySelector('#tofu-stage'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const stored = key => { try { return localStorage.getItem(key); } catch { return null; } }, store = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
  const el = (tag, text, parent, cls) => { const node = document.createElement(tag); if (text !== undefined && text !== null) node.textContent = text; if (cls) node.className = cls; parent?.append(node); return node; };
  const button = (text, parent, run, cls) => { const node = el('button', text, parent, cls); node.type = 'button'; node.onclick = () => { sound.unlock(); run(); }; return node; };
  const sound = window.TeaTofuSound(), number = value => String(value).replace('.', document.documentElement.lang === 'en' ? '.' : ',');

  const canvas = el('canvas', null, stage, 'tofu-canvas'), hud = el('div', null, stage, 'tofu-hud'), leftLabel = el('div', '100%', hud, 'tofu-left'), way = el('div', null, hud, 'tofu-way'), note = el('div', '', hud, 'tofu-note');
  const bars = Array.from({ length: 5 }, () => el('i', null, way)), people = el('div', null, stage, 'tofu-players'), tools = el('div', null, stage, 'tofu-tools'), knives = el('div', null, stage, 'tofu-knives'), tip = el('p', '', stage, 'tofu-tip'), count = el('div', null, stage, 'tofu-count'), panel = el('div', null, stage, 'tofu-panel');
  const soundButton = button('🔊', tools, () => { muted = !muted; sound.muted = muted; store('locly-tofu-muted', muted ? '1' : '0'); paint(); }), quitButton = button('✕', tools, () => quit());
  let muted = stored('locly-tofu-muted') === '1'; sound.muted = muted;
  let showing = false, scene = null, frameId = 0, last = 0, clock = 0, quitArmed = 0, starting = false;
  let solo = null, game = null, tool = 'cut', drag = null, best = null;
  // Where the finger wants the block. Alone and at the table alike.
  let target = 0; const keys = new Set();
  canvas.setAttribute('role', 'img');

  const knifeButtons = Object.fromEntries(Object.keys(TOOLS).map((name, n) => [name, button('', knives, () => { tool = name; paint(); })]));

  // ---------------------------------------------------------------- one block, sixty times a second
  const fresh = () => ({ x: 0, was: 0, spare: 0 });
  let me = fresh();
  const reachFor = () => { const way = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0); if (way) target = Math.max(-R.LIMIT, Math.min(R.LIMIT, me.x + way * 7)); };

  // ---------------------------------------------------------------- alone
  function prepare() {
    if (scene) return true;
    scene = window.TeaTofuScene?.(canvas) || null;
    if (!scene) { toast(t('tofuNo3d')); return false; }
    scene.warm(); return true;
  }
  async function startSolo() {
    if (starting || !prepare()) return;
    starting = true; message(t('tofuLoading'));
    try { await Promise.race([scene.loaded, new Promise(done => setTimeout(done, 4000))]); const { run } = await api('/api/tea/tofu', { method: 'POST', body: '{}' }); if (showing) play(run, 0); }
    catch (error) { toast(t(error.code) === error.code ? error.message : t(error.code)); showStart(); }
    finally { starting = false; }
  }
  function play(run, from) {
    shut(); scene.clear(); sound.quiet(); game = null; target = 0; me = fresh(); keys.clear();
    solo = { run, from, state: R.start(run.beats, from), path: [], n: 0, wait: LEAD * 1000, hits: [], marked: new Set(), stage: -1, phase: 'count', laugh: 0, moved: false, counted: LEAD + 1, tries: Number(stored('locly-tofu-runs')) || 0 };
    solo.old = solo.state.shape; if (!from) store('locly-tofu-runs', String(solo.tries + 1));
    paint();
  }
  function soloTick() {
    const { state, run } = solo; reachFor();
    if (solo.n % R.EVERY === 0) { solo.want = R.round(target); solo.path.push(solo.want); }
    solo.n++; me.was = state.x;
    const events = R.step(state, solo.want, run.end || END_FALLBACK); me.x = state.x;
    for (const event of events) {
      const { beat } = event; scene.strike(clock);
      for (const line of beat.lines.length > 2 ? [beat.lines[0]] : beat.lines) sound.chop(line.x / 16, beat.lines.length > 2);
      if (event.lost > 0) {
        solo.hits.push({ stage: beat.stage, lost: event.lost }); scene.cut('me', event.x, event.fell, clock); sound.slice(event.lost); solo.laugh = clock + .7; navigator.vibrate?.(event.lost > 15 ? 60 : 25); bump();
        if (state.shape) solo.old = state.shape;
      } else if (Math.abs(event.x - beat.safe) < 9 && beat.lines.some(line => Math.abs(event.x - line.x) < 7.5)) sound.close(event.x / 16);
    }
    if (state.done) finishSolo();
  }
  function finishSolo() {
    const { state } = solo; solo.phase = 'end'; solo.at = clock; solo.saving = solo.from ? null : save(solo);
    scene.finish(state.done === 'home' ? 'home' : 'fry', clock, state.x); sound.jump(); setTimeout(() => { if (showing) sound[state.done === 'home' ? 'home' : 'fry'](); }, 700); paint();
  }
  // Tried again a few times: a run is worth more than one dropped request.
  async function save(row) {
    for (let tries = 0; tries < 3; tries++) {
      try { return (await api(`/api/tea/tofu/${row.run.id}/finish`, { method: 'POST', body: JSON.stringify({ path: R.pack(row.path) }) })).result; }
      catch (error) { if (error.code) return { failed: t(error.code) === error.code ? error.message : t(error.code) }; await new Promise(done => setTimeout(done, 1200)); }
    }
    return { failed: t('tofuNotSaved') };
  }
  function soloFrame(ms) {
    const { state, run, from } = solo; let part = 1;
    if (solo.phase === 'count') {
      solo.wait -= ms; const left = Math.ceil(solo.wait / 1000);
      if (left !== solo.counted) { solo.counted = left; sound.count(left <= 0); if (left > 0) say(String(left), solo.from ? t('tofuPractising') : ''); else say(''); }
      if (solo.wait <= 0) { solo.phase = 'play'; me.spare = 0; }
    } else if (solo.phase === 'play') {
      me.spare += ms; while (me.spare >= TICK && solo.phase === 'play') { me.spare -= TICK; soloTick(); }
      part = me.spare / TICK;
    }
    const at = Math.max(from, state.tick - (solo.phase === 'play' ? 1 - part : 0)), marks = [], stageNow = Math.min(4, Math.floor(at / run.stage));
    if (solo.phase !== 'end') for (let n = Math.max(0, (state.next < 0 ? run.beats.length : state.next) - 4); n < run.beats.length; n++) {
      const beat = run.beats[n]; if (beat.at <= from) continue; if (beat.at - beat.warn > at + 1) { if (beat.at - at > 90) break; continue; }
      if (beat.at < at - 25) continue;
      if (!solo.marked.has(n)) { solo.marked.add(n); sound.mark(beat.lines[0].x / 16, Boolean(beat.seen)); }
      marks.push({ dt: at - beat.at, warn: beat.warn, seen: beat.seen || 0, lines: beat.lines, next: n <= state.next });
    }
    if (solo.phase === 'play' && stageNow !== solo.stage) { solo.stage = stageNow; solo.shown = clock; if (state.tick > 5) sound.stage(stageNow); }
    if (!solo.moved && Math.abs(target) > 1.5) solo.moved = true;
    const over = solo.phase === 'end', home = state.done === 'home', left = state.left, x = me.was + (me.x - me.was) * part;
    leftLabel.textContent = Math.max(0, Math.round(left)) + '%'; leftLabel.classList.toggle('low', left < 30);
    bars.forEach((bar, n) => bar.style.setProperty('--done', M.clamp(at / run.stage - n).toFixed(3)));
    note.textContent = solo.stage >= 0 ? `${solo.stage + 1}/5 · ${t('tofuStage' + solo.stage)}${from ? ' · ' + t('tofuPractising') : ''}` : '';
    tip.hidden = solo.moved || solo.tries > 2 || over; if (!tip.hidden) tip.textContent = t('tofuDrag');
    scene.frame({ time: clock, progress: at / (run.end || END_FALLBACK) * R.LENGTH, lean: x, calm: calm.matches, dark: !over && stageNow === 3 && solo.phase === 'play', marks,
      pose: over ? (home && clock - solo.at > .7 ? 'shock' : home ? 'raise' : 'laugh') : clock < solo.laugh ? 'laugh' : poseFor(marks), blocks: [{ id: 'me', x, shape: state.shape || solo.old, mood: over ? (home ? 'happy' : 'cry') : moodFor(left) }] });
    if (over && clock - solo.at > (home ? scene.HOME : scene.FRY) && !solo.told) { solo.told = true; showResult(); }
  }
  const moodFor = left => left > 75 ? 'ok' : left > 45 ? 'worried' : left > 20 ? 'panic' : 'cry';
  function poseFor(marks) { let pose = 'idle'; for (const { dt } of marks) { if (dt > -7 && dt < 9) return 'chop'; if (dt > -30 && dt <= -7) pose = 'raise'; } return pose; }

  // ---------------------------------------------------------------- at the table
  let samples = [], offset = 0, server = null, others = new Map(), done = new Set(), chimed = new Set(), landed = new Set(), cutsSeen = new Set(), mine = null, sentAt = 0, gone = [], used = {};
  const now = () => Date.now() - offset;
  // The reply that took least time to get here tells the time best.
  function listen(at) { samples.push(Date.now() - at); if (samples.length > 12) samples.shift(); offset = Math.min(...samples); }
  const cookMe = () => game?.cook === myId(), blockMe = () => Boolean(game?.players.some(player => player.id === myId()) && !cookMe());
  const colourOf = id => COLOURS[Math.max(0, server ? server.indexOf(id) : 0) % COLOURS.length];
  function update(row) {
    if (!row) return; if (game && row.id === game.id && row.version < game.version) return;
    const player = row.players.some(item => item.id === myId()), newGame = game?.id !== row.id, newRound = newGame || game.round !== row.round;
    if (newGame && (row.status !== 'active' || (!showing && !player))) return;
    if (!showing) show(true); if (!prepare()) return close();
    if (newGame) { samples = []; solo = null; server = row.players.map(item => item.id); scene.clear(); sound.quiet(); shut(); }
    listen(row.serverNow); const before = game; game = row; used = row.used;
    if (newRound) { others = new Map(); done = new Set(); chimed = new Set(); landed = new Set(); cutsSeen = new Set(); gone = []; me = fresh(); target = 0; mine = null; tool = 'cut'; drag = null; if (!newGame) scene.clear(); shut(); }
    const own = row.players.find(item => item.id === myId());
    // My own block is cut here the moment a blade lands; the server's word replaces that once it has judged the same blade.
    const pending = row.hits.some(hit => done.has(hit.id)); if (own && !pending) { if (mine && !own.shape && mine.shape) lose(own.id); mine = { shape: own.shape, left: own.left }; if (newRound) me.x = me.was = own.x; }
    for (const cut of row.cuts) {
      const key = cut.hit + cut.id; if (cutsSeen.has(key)) continue; cutsSeen.add(key); if (cut.id === myId() && done.has(cut.hit)) continue;
      scene.cut(cut.id, cut.x, cut.fell, clock); sound.slice(8);
    }
    if (row.phase === 'show' && before?.phase !== 'show') showScores(); if (row.phase === 'ready' && panel.dataset.kind === 'scores') shut();
    if (row.status === 'finished' && before?.status !== 'finished') { showing && showScores(true); if (row.result.winners.includes(myId())) sound.home(); }
    paint();
  }
  function lose(id) { if (id === myId()) { sound.fry(); navigator.vibrate?.([60, 40, 120]); } }
  function moved(input) { if (input?.id === myId()) return; others.set(input.id, { ...(others.get(input.id) || { x: input.x }), to: input.x }); }
  function tableTick(at) {
    reachFor(); me.was = me.x; me.x = R.follow(me.x, target);
    if (at - sentAt > 66 && (Math.abs(me.x - (me.sent ?? 99)) > .05 || at - sentAt > 500)) { sentAt = at; me.sent = me.x; send({ x: Math.round(me.x * 100) / 100 }); }
  }
  function tableFrame(ms) {
    const at = now(), playing = game.phase === 'play' && game.status === 'active', active = playing || game.phase === 'ready'; let part = 1;
    if (active && blockMe() && mine?.shape) { me.spare += ms; while (me.spare >= TICK) { me.spare -= TICK; tableTick(at); } part = me.spare / TICK; }
    const marks = [];
    game.hits.forEach(hit => {
      const dt = (at - hit.landAt) / TICK; if (!chimed.has(hit.id)) { chimed.add(hit.id); sound.mark(hit.lines[0].x / 16, hit.kind === 'dark'); if (!gone.some(item => item.id === hit.id)) gone.push(hit); }
      if (dt >= 0 && !done.has(hit.id) && blockMe() && mine?.shape) {
        done.add(hit.id); const x = Math.round(me.x * 1000) / 1000; send({ hit: hit.id, x });
        const { shape, fell } = R.chop(mine.shape, x, hit.lines);
        if (fell.length) { const left = R.percent(shape), dead = left < R.DEAD; if (dead && shape) fell.push({ shape, line: hit.lines[0] }); const lost = mine.left - (dead ? 0 : left); mine = { shape: dead ? null : shape, left: dead ? 0 : left }; scene.cut(myId(), x, fell, clock); sound.slice(lost); navigator.vibrate?.(30); bump(); if (dead) lose(myId()); }
      }
    });
    // Drawn from here rather than from the server's list, which forgets a blade as soon as it has judged it.
    gone = gone.filter(hit => at - hit.landAt < 420); const next = gone.filter(hit => hit.landAt > at).sort((a, b) => a.landAt - b.landAt)[0]; let dark = false;
    for (const hit of gone) {
      const dt = (at - hit.landAt) / TICK; if (dt >= 0 && !landed.has(hit.id)) { landed.add(hit.id); scene.strike(clock); sound.chop(hit.lines[0].x / 16, hit.lines.length > 2); }
      if (hit.kind === 'dark' && dt < 4) dark = true;
      marks.push({ dt, warn: (hit.landAt - hit.at) / TICK, seen: cookMe() ? 0 : hit.seen / TICK, lines: hit.lines, next: hit === next || dt >= 0 });
    }
    const x = me.was + (me.x - me.was) * part, ease = 1 - Math.exp(-ms / 60), blocks = [];
    for (const player of game.players) {
      if (player.id === game.cook) continue; const own = player.id === myId(), shape = own ? mine?.shape : player.shape; if (!shape) continue;
      let place = x; if (!own) { const row = others.get(player.id) || { x: player.x, to: player.x }; row.x += (row.to - row.x) * ease; others.set(player.id, row); place = row.x; }
      blocks.push({ id: player.id, x: place, shape, mood: moodFor(own ? mine.left : player.left), name: own ? '' : player.name, colour: own ? null : colourOf(player.id), ghost: !own && blockMe() });
    }
    const progress = M.clamp((at - game.startAt) / game.roundMs) * R.LENGTH, wait = game.phase === 'ready' && game.status === 'active' ? Math.ceil((game.phaseUntil - at) / 1000) : 0;
    const cook = game.players.find(player => player.id === game.cook)?.name || '', role = cookMe() ? t('tofuYouCook') : blockMe() ? t('tofuYouTofu') : t('tofuWatching');
    if (wait !== count.value) { count.value = wait; if (wait > 0) { say(wait <= 3 ? String(wait) : '', `${t('tofuRound', { round: game.round + 1, rounds: game.rounds })} · ${cookMe() ? role : t('tofuCookIs', { name: cook }) + '. ' + role}`); if (wait <= 3) sound.count(false); } else { say(''); if (playing) sound.count(true); } }
    leftLabel.hidden = !blockMe(); if (blockMe()) { leftLabel.textContent = Math.round(mine?.left || 0) + '%'; leftLabel.classList.toggle('low', (mine?.left || 0) < 30); }
    bars.forEach((bar, n) => bar.style.setProperty('--done', M.clamp(progress / 60 - n).toFixed(3)));
    note.textContent = !connected() ? t('tofuOffline') : `${t('tofuRound', { round: game.round + 1, rounds: game.rounds })} · ${cookMe() ? role : t('tofuCookIs', { name: cook })}`;
    for (const [name, node] of Object.entries(knifeButtons)) node.style.setProperty('--rest', M.clamp(((used[name] || 0) - at) / TOOLS[name]).toFixed(3));
    const text = active && cookMe() ? t({ cut: 'tofuCookHow', grid: 'tofuGridHow', dark: 'tofuDarkHow' }[tool]) : active && blockMe() && !mine?.shape ? t('tofuGone') : ''; if (tip.textContent !== text) tip.textContent = text; tip.hidden = !text || (cookMe() && tool === 'cut' && progress > 45);
    scene.frame({ time: clock, progress, lean: blockMe() ? x : 0, calm: calm.matches, dark, marks, blocks, pose: game.phase === 'show' ? 'laugh' : poseFor(marks), aim: drag?.line ? { ...drag.line, wide: tool === 'grid' ? 11.6 : .8 } : null });
  }
  // The knives: a swipe is the line it drew, a tap is a straight cut there.
  function lineOf(from, to) {
    if (!from || !to) return null; const dx = to.x - from.x, dy = to.y - from.y;
    const s = tool === 'grid' || Math.hypot(dx, dy) < 3 ? 0 : Math.max(-.8, Math.min(.8, Math.abs(dy) < .5 ? Math.sign(dx * dy || 1) * .8 : dx / dy)), x = (from.x + to.x) / 2 - s * (from.y + to.y) / 2;
    return { x: Math.max(-R.LIMIT, Math.min(R.LIMIT, x)), s };
  }
  function strike(line) {
    if (!line || game?.phase !== 'play' || !cookMe()) return;
    if (now() < (used[tool] || 0)) return;
    const name = tool; if (send({ tool: name, x: line.x, s: line.s }, reply => { if (reply && !reply.ok && reply.code !== 'tofu_wait') toast(reply.error); }) === false) return toast(t('tofuOffline'));
    used = { ...used, [name]: now() + TOOLS[name] }; if (name !== 'cut') tool = 'cut'; paint();
  }

  // ---------------------------------------------------------------- hands
  canvas.addEventListener('pointerdown', event => {
    if (event.button || (!solo && !game)) return; event.preventDefault(); sound.unlock(); try { canvas.setPointerCapture(event.pointerId); } catch {}
    if (cookMe()) { const from = scene.pick(event.clientX, event.clientY); drag = { id: event.pointerId, from, line: lineOf(from, from) }; return; }
    drag = { id: event.pointerId, px: event.clientX, base: target };
    if (event.pointerType === 'mouse') follow(event);
  });
  const follow = event => { const at = scene?.pick(event.clientX, event.clientY); if (at) target = Math.max(-R.LIMIT, Math.min(R.LIMIT, at.x)); };
  canvas.addEventListener('pointermove', event => {
    if (!scene || (!solo && !game)) return;
    if (cookMe()) { if (drag?.id === event.pointerId) drag.line = lineOf(drag.from, scene.pick(event.clientX, event.clientY)); return; }
    if (event.pointerType === 'mouse') return follow(event);
    if (drag?.id !== event.pointerId) return;
    // A finger moves the block by as much as it moves itself, wherever it is on the screen.
    const want = drag.base + (event.clientX - drag.px) * scene.cmPerPixel() * 1.25; target = Math.max(-R.LIMIT, Math.min(R.LIMIT, want));
    if (want !== target) { drag.base = target; drag.px = event.clientX; } // turning back at the edge answers at once
  });
  canvas.addEventListener('pointerup', event => { if (drag?.id !== event.pointerId) return; const line = drag.line; drag = null; if (cookMe()) strike(line); });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  const SIDES = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  document.addEventListener('keydown', event => {
    if (!showing || document.querySelector('dialog[open]') || event.target.closest?.('input,textarea,select')) return;
    if (SIDES[event.code]) { event.preventDefault(); keys.add(SIDES[event.code]); return; }
    if (cookMe() && ['Digit1', 'Digit2', 'Digit3'].includes(event.code)) { tool = Object.keys(TOOLS)[Number(event.code.slice(5)) - 1]; return paint(); }
    if ((event.code === 'Space' || event.code === 'Enter') && !event.repeat && !event.target.closest?.('button')) { const go = panel.hidden ? null : panel.querySelector('.primary'); if (go) { event.preventDefault(); go.click(); } }
  });
  document.addEventListener('keyup', event => { if (SIDES[event.code]) { keys.delete(SIDES[event.code]); if (!keys.size) target = me.x; } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden || !showing) return; keys.clear(); sound.quiet(); if (solo && ['play', 'count'].includes(solo.phase)) pause(); });
  function pause() {
    solo.phase = 'paused'; const card = openPanel('paused'); el('h2', t('tofuPaused'), card);
    button(t('tofuResume'), el('div', null, card, 'tofu-actions'), () => { shut(); solo.phase = 'count'; solo.wait = LEAD * 1000; solo.counted = LEAD + 1; me.spare = 0; }, 'primary'); say(''); paint();
  }

  // ---------------------------------------------------------------- words on top
  function openPanel(kind) { panel.dataset.kind = kind; panel.hidden = false; panel.replaceChildren(); return el('div', null, panel, 'tofu-card'); }
  function shut() { panel.hidden = true; panel.dataset.kind = ''; panel.replaceChildren(); }
  function say(big, small) { count.hidden = !big && !small; count.replaceChildren(); if (small) el('small', small, count); if (big) count.append(big); }
  function message(text) { el('h2', text, openPanel('wait')); }
  function bump() { leftLabel.classList.remove('hit'); void leftLabel.offsetWidth; leftLabel.classList.add('hit'); }
  async function board(card) {
    const box = el('div', null, card, 'tofu-board');
    try {
      const data = await api('/api/tea/tofu/leaderboard'); if (!box.isConnected) return; best = data.me;
      const worth = row => row.best ? number(row.best) + '%' : t('tofuFar', { far: row.far });
      el('h3', t('tofuBoard'), box); if (!data.solo.length && !data.table.length) return el('p', t('tofuBoardEmpty'), box);
      for (const [title, rows, text] of [['tofuBoardSolo', data.solo, worth], ['tofuBoardTable', data.table, row => t('tofuWins', { wins: row.wins })]]) {
        if (!rows.length) continue; const column = el('div', null, box); el('b', t(title), column); const list = el('ol', null, column);
        for (const row of rows.slice(0, 5)) { const item = el('li', null, list, row.me ? 'me' : ''); el('em', text(row), item); el('span', row.name, item); }
      }
      if (best.best || best.far) { const line = el('p', t('tofuBest', { best: worth(best) }), box); line.style.width = '100%'; line.style.textAlign = 'center'; }
    } catch { box.remove(); }
  }
  function showStart() {
    solo = null; if (game?.status !== 'active') game = null; const card = openPanel('start'); el('h2', t('tofuName'), card); el('p', t('tofuIntro'), card);
    const list = el('ol', null, card, 'tofu-how'); for (const key of ['tofuHow1', 'tofuHow2', 'tofuHow3', 'tofuHow4']) el('li', t(key), list);
    const row = el('div', null, card, 'tofu-actions'); button(t('tofuBack'), row, close); if (hasMates()) button(t('tofuTable'), row, () => { close(); askTable(); }); button(t('tofuSolo'), row, startSolo, 'primary');
    board(card); paint();
  }
  function showResult() {
    const row = solo, { state, run } = row, home = state.done === 'home', card = openPanel('result'), at = Math.min(4, Math.floor(state.tick / run.stage)), end = row.hits.at(-1);
    card.dataset.outcome = state.done; el('h2', home ? t('tofuHome', { left: number(Math.floor(state.left * 10) / 10) }) : t('tofuDead'), card);
    el('p', home ? t('tofuHomeSub') : t('tofuDeadAt', { far: Math.floor(state.tick / run.end * R.LENGTH), kind: t('tofuStage' + (end?.stage ?? at)).toLowerCase() }), card);
    const news = el('p', '', card); news.hidden = true;
    row.saving?.then(result => { if (!news.isConnected || !result) return; if (result.failed) { news.hidden = false; news.textContent = result.failed; } else if (result.record) { news.hidden = false; news.className = 'tofu-new'; news.textContent = t('tofuRecord'); } if (panel.dataset.kind === 'result') board(card); });
    const actions = el('div', null, card, 'tofu-actions'); button(t('tofuBack'), actions, close);
    if (!home || end) { const stageOf = end?.stage ?? at; button(t('tofuPractice', { stage: stageOf + 1 }), actions, () => play(run, stageOf * run.stage + 1)); }
    button(t('tofuAgain'), actions, startSolo, 'primary');
    if (row.hits.length) { el('h3', t('tofuLost'), card); const list = el('ul', null, card, 'tofu-hits'); for (let n = 0; n < 5; n++) { const hits = row.hits.filter(hit => hit.stage === n); if (hits.length) el('li', t('tofuHits', { kind: t('tofuStage' + n), count: hits.length, lost: Math.round(hits.reduce((sum, hit) => sum + hit.lost, 0)) }), list); } } else el('p', t('tofuClean'), card);
    if (!row.saving) board(card); paint();
  }
  function showScores(final = game.status === 'finished') {
    const card = openPanel('scores'), { result } = game, rows = [...game.players].sort((a, b) => b.score - a.score), names = rows.filter(row => result?.winners.includes(row.id)).map(row => row.name).join(', ');
    el('h2', !final ? t('tofuRound', { round: game.round + 1, rounds: game.rounds }) : names ? t('tofuWinner', { names }) : t(result.reason === 'server_restart' ? 'tofuRestart' : 'tofuCalledOff'), card);
    if (game.voided && !final) el('p', t('tofuVoided'), card);
    const table = el('table', null, card, 'tofu-scores'); for (const row of rows) { const line = el('tr', null, table, row.id === myId() ? 'me' : ''); el('td', `${row.id === game.cook ? '🔪' : row.shape || final ? '⬜' : '🍳'} ${row.name}`, line); if (!final) el('td', '+' + row.last, line); el('td', String(row.score), line); }
    if (!final) return; const actions = el('div', null, card, 'tofu-actions'); button(t('tofuBack'), actions, close); if (hasMates()) button(t('tofuAgain'), actions, () => { close(); askTable(); }, 'primary'); board(card);
  }
  function paint() {
    soundButton.textContent = muted ? '🔇' : '🔊'; soundButton.setAttribute('aria-label', t('tofuSound')); soundButton.setAttribute('aria-pressed', String(!muted)); canvas.setAttribute('aria-label', t('tofuName'));
    const live = busy(); quitButton.textContent = live ? t(quitArmed ? 'tofuQuitSure' : 'tofuQuit') : '✕'; quitButton.hidden = !live && ['start', 'result'].includes(panel.dataset.kind);
    hud.hidden = !(solo && solo.phase !== 'end') && !(game?.status === 'active' && game.phase !== 'show'); tip.hidden = tip.hidden || hud.hidden; if (!solo && !game) { say(''); tip.hidden = true; } if (solo) leftLabel.hidden = false;
    const cooking = Boolean(game?.status === 'active' && cookMe() && game.phase !== 'show'); knives.hidden = !cooking;
    for (const [name, node] of Object.entries(knifeButtons)) { node.textContent = t({ cut: 'tofuCut', grid: 'tofuGrid', dark: 'tofuDark' }[name]); node.setAttribute('aria-pressed', String(tool === name)); }
    people.hidden = !game || game.status !== 'active' || game.phase === 'show'; people.replaceChildren();
    if (!people.hidden) for (const player of game.players) { const chip = el('span', player.id === game.cook ? `🔪 ${player.name}` : `${player.name} ${Math.round(player.left)}%`, people, player.away || (player.id !== game.cook && !player.shape) ? 'out' : ''); chip.style.setProperty('--colour', player.id === myId() ? '#fff' : colourOf(player.id)); }
  }

  // ---------------------------------------------------------------- the screen itself
  function frame(at) {
    if (!showing) { frameId = 0; return; } frameId = requestAnimationFrame(frame);
    // After a hiccup the run goes on from where it was instead of leaping ahead. At the table the clock is shared, so it cannot.
    const ms = Math.min(game ? 400 : 90, Math.max(0, at - last)); last = at; clock += ms / 1000;
    if (!scene) return; if (solo) soloFrame(ms); else if (game) tableFrame(ms); else scene.frame({ time: clock, progress: (clock * 5) % 150, blocks: [{ id: 'me', x: Math.sin(clock * 1.1) * 7, shape: demo, mood: 'ok' }], marks: [], pose: Math.sin(clock * .9) > .3 ? 'raise' : 'idle', lean: 0, calm: true });
  }
  const demo = R.block();
  function show(value) {
    if (showing === value) return; showing = value; stage.hidden = !value; onShow(value);
    if (value) { last = performance.now(); if (!frameId) frameId = requestAnimationFrame(frame); return; }
    sound.quiet(); keys.clear(); drag = null; shut(); say(''); clearTimeout(quitArmed); quitArmed = 0; if (solo) solo = null; if (game?.status !== 'active') game = null; scene?.clear();
  }
  function close() { show(false); }
  const busy = () => Boolean(showing && ((solo && ['count', 'play', 'paused'].includes(solo.phase)) || (game?.status === 'active' && game.players.some(player => player.id === myId()))));
  async function quit() {
    if (!busy()) return close();
    if (!quitArmed) { quitArmed = setTimeout(() => { quitArmed = 0; paint(); }, 2500); return paint(); }
    clearTimeout(quitArmed); quitArmed = 0; const alone = Boolean(solo); if (alone) { solo = null; scene.clear(); }
    try { await api('/api/tea/tofu', { method: 'DELETE' }); } catch (error) { if (!alone) return toast(error.message); }
    if (!alone) game = null; if (alone) showStart(); else close();
  }
  async function open() {
    show(true); if (!prepare()) return close(); game = null; showStart();
    try { const data = await api('/api/tea/tofu'); if (showing && !solo && data.tofu?.status === 'active') update(data.tofu); } catch {}
  }
  // After a reconnect the server knows best: a table game it has forgotten is over. A run alone does not need it.
  function sync(row) { if (row) return update(row); if (showing && game?.status === 'active') { game = null; toast(t('tofuRestart')); close(); } }
  return { open, close, update, moved, sync, render: () => { if (showing) paint(); }, showing: () => showing, busy };
};
