// The frame every small game of the café stands in: its full-screen stage, start screen, leaderboard, sound and quit
// buttons, the clock, saving a run and finding back into a table game. Each game brings its rules, its scene and its words.
// Words: a game's own come first (tofuBack), then the shared ones (arcadeBack).
window.TeaArcade = function (cafe, game) {
  'use strict';
  const { api, toast, hasMates, askTable, onShow } = cafe, { key, sound } = game;
  const stage = document.querySelector(`#${key}-stage`), path = `/api/tea/${key}`;
  const stored = name => { try { return localStorage.getItem(name); } catch { return null; } }, store = (name, value) => { try { localStorage.setItem(name, value); } catch {} };
  const t = (name, values) => { const own = cafe.t(key + name, values); return own === key + name ? cafe.t('arcade' + name, values) : own; };
  const errorText = error => { const text = error.code ? cafe.t(error.code) : ''; return text && text !== error.code ? text : error.message; };
  const el = (tag, text, parent, cls) => { const node = document.createElement(tag); if (text !== undefined && text !== null) node.textContent = text; if (cls) node.className = cls; parent?.append(node); return node; };
  const button = (text, parent, run, cls) => { const node = el('button', text, parent, cls); node.type = 'button'; node.onclick = () => { sound.unlock(); run(); }; return node; };
  const number = value => String(value).replace('.', document.documentElement.lang === 'en' ? '.' : ',');

  stage.classList.add('arcade-stage');
  const canvas = el('canvas', null, stage, 'arcade-canvas'), hud = el('div', null, stage, 'arcade-hud'), people = el('div', null, stage, 'arcade-players'), tools = el('div', null, stage, 'arcade-tools'), tip = el('p', '', stage, 'arcade-tip'), count = el('div', null, stage, 'arcade-count'), panel = el('div', null, stage, 'arcade-panel');
  canvas.setAttribute('role', 'img');
  let muted = stored('locly-arcade-muted') === '1', quitArmed = 0, starting = false, scene = null, frameId = 0, last = 0, samples = [], offset = 0;
  // solo: the run being played alone. game: the table's game. Never both.
  const S = { solo: null, game: null, showing: false, clock: 0, scene: null };
  const soundButton = button('🔊', tools, () => { muted = !muted; sound.muted = muted; store('locly-arcade-muted', muted ? '1' : '0'); paint(); }), quitButton = button('✕', tools, () => quit());
  sound.muted = muted;

  const mine = () => S.game?.players.some(player => player.id === cafe.myId());
  const busy = () => Boolean(S.showing && ((S.solo && ['count', 'play', 'paused'].includes(S.solo.phase)) || (S.game?.status === 'active' && mine())));
  // The reply that took least time to get here tells the time best.
  const listen = at => { samples.push(Date.now() - at); if (samples.length > 12) samples.shift(); offset = Math.min(...samples); };

  // ---------------------------------------------------------------- panels
  function openPanel(kind) { panel.dataset.kind = kind; panel.hidden = false; panel.replaceChildren(); return el('div', null, panel, 'arcade-card'); }
  function shut() { panel.hidden = true; panel.dataset.kind = ''; panel.replaceChildren(); }
  function say(big, small) { count.hidden = !big && !small; count.replaceChildren(); if (small) el('small', small, count); if (big) count.append(big); }
  async function board(card) {
    const box = el('div', null, card, 'arcade-board');
    try {
      const data = await api(path + '/leaderboard'); if (!box.isConnected) return; const { me } = data;
      el('h3', t('Board'), box); if (!data.solo.length && !data.table.length) return el('p', t('BoardEmpty'), box);
      for (const [title, rows, text] of [['BoardSolo', data.solo, game.worth], ['BoardTable', data.table, row => t('Wins', { wins: row.wins })]]) {
        if (!rows.length) continue; const column = el('div', null, box); el('b', t(title), column); const list = el('ol', null, column);
        for (const row of rows.slice(0, 5)) { const item = el('li', null, list, row.me ? 'me' : ''); el('em', text(row), item); el('span', row.name, item); }
      }
      if (me.best || me.far) { const line = el('p', t('Best', { best: game.worth(me) }), box); line.style.width = '100%'; line.style.textAlign = 'center'; }
    } catch { box.remove(); }
  }
  function startActions() {
    if (panel.dataset.kind !== 'start') return;
    const row = panel.querySelector('.arcade-actions'), together = hasMates();
    if (!row) return;
    const sig = [t('Back'), t('Solo'), t('Table'), together].join('|');
    if (row.dataset.options === sig) return;
    row.dataset.options = sig; row.replaceChildren();
    button(t('Back'), row, close);
    button(t('Solo'), row, startSolo, together ? '' : 'primary');
    button(t('Table'), row, () => {
      if (!hasMates()) return toast(t('TableHint'));
      close(); askTable();
    }, together ? 'primary' : '');
    const hint = panel.querySelector('.arcade-table-hint');
    if (hint) { hint.textContent = t('TableHint'); hint.hidden = together; }
  }
  function showStart() {
    S.solo = null; if (S.game?.status !== 'active') S.game = null; const card = openPanel('start'); el('h2', t('Name'), card); el('p', t('Intro'), card);
    const list = el('ol', null, card, 'arcade-how'); for (let n = 1; n <= game.how; n++) el('li', t('How' + n), list);
    el('div', null, card, 'arcade-actions');
    el('p', '', card, 'arcade-table-hint'); startActions();
    board(card); paint();
  }
  // What the server made of the run, and then the leaderboard that may have changed with it.
  function showSaved(card, saving) {
    const news = el('p', '', card); news.hidden = true;
    saving?.then(result => { if (!news.isConnected || !result) return; if (result.failed) { news.hidden = false; news.textContent = result.failed; } else if (result.record) { news.hidden = false; news.className = 'arcade-new'; news.textContent = t('Record'); } board(card); });
  }

  // ---------------------------------------------------------------- playing
  function prepare() {
    if (scene) return true;
    scene = S.scene = game.makeScene(canvas) || null;
    if (!scene) { toast(t('No3d')); return false; }
    scene.warm(); return true;
  }
  async function startSolo() {
    if (starting || !prepare()) return;
    starting = true; el('h2', t('Loading'), openPanel('wait'));
    try { await Promise.race([scene.loaded, new Promise(done => setTimeout(done, 4000))]); const { run } = await api(path, { method: 'POST', body: JSON.stringify(game.version ? {version:game.version} : {}) }); if (S.showing) { shut(); scene.clear(); sound.quiet(); S.game = null; game.play(run); paint(); } }
    catch (error) { toast(errorText(error)); if (S.showing) showStart(); }
    finally { starting = false; }
  }
  // Tried again a few times: a run is worth more than one dropped request.
  async function save(id, body) {
    for (let tries = 0; tries < 3; tries++) {
      try { return (await api(`${path}/${id}/finish`, { method: 'POST', body: JSON.stringify(body) })).result; }
      catch (error) { if (error.code) return { failed: errorText(error) }; await new Promise(done => setTimeout(done, 1200)); }
    }
    return { failed: t('NotSaved') };
  }
  // Three, two, one. Returns true once, when it is over.
  function countdown(row, ms, small = '') {
    row.wait -= ms; const left = Math.ceil(row.wait / 1000);
    if (left !== row.counted) { row.counted = left; sound.count(left <= 0); if (left > 0) say(String(left), small); else say(''); }
    if (row.wait > 0) return false; row.phase = 'play'; return true;
  }
  const recount = row => { row.phase = 'count'; row.wait = 3000; row.counted = 4; };
  function pause() {
    S.solo.phase = 'paused'; const card = openPanel('paused'); el('h2', t('Paused'), card);
    button(t('Resume'), el('div', null, card, 'arcade-actions'), () => { shut(); recount(S.solo); game.resume?.(); }, 'primary'); say(''); paint();
  }
  // A table game from the server. Returns null when it is not for this screen, otherwise what is new about it.
  function take(row) {
    if (!row || (S.game && row.id === S.game.id && row.version < S.game.version)) return null;
    const fresh = S.game?.id !== row.id, plays = row.players.some(player => player.id === cafe.myId());
    if (fresh && (row.status !== 'active' || (!S.showing && !plays))) return null;
    if (!S.showing) show(true); if (!prepare()) { close(); return null; }
    if (fresh) { samples = []; S.solo = null; scene.clear(); sound.quiet(); shut(); }
    listen(row.serverNow); const before = S.game; S.game = row; return { fresh, before };
  }

  function paint() {
    startActions();
    soundButton.textContent = muted ? '🔇' : '🔊'; soundButton.setAttribute('aria-label', t('Sound')); soundButton.setAttribute('aria-pressed', String(!muted)); canvas.setAttribute('aria-label', t('Name'));
    const live = busy(); quitButton.textContent = live ? t(quitArmed ? 'QuitSure' : 'Quit') : '✕'; quitButton.hidden = !live && ['start', 'result'].includes(panel.dataset.kind);
    if (!S.solo && !S.game) { say(''); tip.hidden = hud.hidden = people.hidden = true; }
    game.paint();
  }
  function frame(at) {
    if (!S.showing) { frameId = 0; return; } frameId = requestAnimationFrame(frame);
    // After a hiccup the run goes on from where it was instead of leaping ahead. At the table the clock is shared, so it cannot.
    const ms = Math.min(S.game ? 400 : 90, Math.max(0, at - last)); last = at; S.clock += ms / 1000;
    if (scene) game.frame(ms);
  }
  function show(value) {
    if (S.showing === value) return; S.showing = value; stage.hidden = !value; onShow(value);
    if (value) { last = performance.now(); if (!frameId) frameId = requestAnimationFrame(frame); return; }
    sound.quiet(); shut(); say(''); clearTimeout(quitArmed); quitArmed = 0; S.solo = null; if (S.game?.status !== 'active') S.game = null; game.reset(); scene?.clear();
  }
  function close() { show(false); }
  async function quit() {
    if (!busy()) return close();
    if (!quitArmed) { quitArmed = setTimeout(() => { quitArmed = 0; paint(); }, 2500); return paint(); }
    clearTimeout(quitArmed); quitArmed = 0; const alone = Boolean(S.solo); if (alone) { S.solo = null; game.reset(); scene.clear(); }
    try { await api(path, { method: 'DELETE' }); } catch (error) { if (!alone) return toast(error.message); }
    if (!alone) S.game = null; if (alone) showStart(); else close();
  }
  async function open() {
    // The first state can arrive before the invitation reports that play started.
    if (S.showing && S.game?.status === 'active') return;
    show(true); if (!prepare()) return close(); S.game = null; showStart();
    try { const data = await api(path); if (S.showing && !S.solo && data[key]?.status === 'active') game.update(data[key]); } catch {}
  }
  // After a reconnect the server knows best: a table game it has forgotten is over. A run alone does not need it.
  function sync(row) { if (row) return game.update(row); if (S.showing && S.game?.status === 'active') { S.game = null; toast(t('Restart')); close(); } }

  document.addEventListener('keydown', event => {
    if (!S.showing || document.querySelector('dialog[open]') || event.target.closest?.('input,textarea,select')) return;
    if (game.keydown?.(event)) return event.preventDefault();
    if ((event.code === 'Space' || event.code === 'Enter') && !event.repeat && !event.target.closest?.('button')) { const go = panel.hidden ? null : panel.querySelector('.primary'); if (go) { event.preventDefault(); go.click(); } }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden || !S.showing) return; sound.quiet(); game.hidden?.(); if (S.solo && ['play', 'count'].includes(S.solo.phase)) pause(); });

  return { S, t, el, button, number, stored, store, errorText, stage, canvas, hud, people, tip, panel, openPanel, shut, say, board, showStart, showSaved, startSolo, save, countdown, recount, take, listen, paint, close, now: () => Date.now() - offset,
    ui: { open, close, sync, update: row => game.update(row), moved: input => game.moved?.(input), render: () => { if (S.showing) paint(); }, showing: () => S.showing, busy } };
};
