// "Mời chơi": invite the people at your table, show the invitation on their screens, then start with whoever said yes.
// The server owns the invitation (features/tea/game-invites.js); this file only draws it.
window.TeaGameInvite = function ({ api, t, toast, myId, alert, enter, ready = () => {} }) {
  const $ = selector => document.querySelector(selector);
  const NAMES = { xiangqi: 'xiangqiName', tienlen: 'tlName', lift: 'liftName', tofu: 'tofuName', nuts: 'nutsName', chopsticks: 'chopsticksName', downhill: 'downhillName', stones: 'stonesName', bombs: 'bombsName', traps: 'trapsName', pearls: 'pearlsName', puff: 'puffName' };
  const MARKS = { pending: '⏳', accepted: '✅', declined: '❌', expired: '⌛' };
  const dialog = $('#challenge-dialog'), card = $('#invite-card');
  let invite = null, offset = 0, timer = 0, titleTimer = 0, busy = false, dismissedId = null, startedId = null, pageTitle = document.title;

  const gameName = key => t(NAMES[key] || key);
  const now = () => Date.now() + offset;
  const mine = () => invite?.invitees.find(guest => guest.id === myId());
  const outgoing = () => Boolean(invite && invite.fromId === myId());
  const seconds = until => Math.max(0, Math.ceil((until - now()) / 1000));
  const errorText = error => { const text = error.code ? t(error.code) : ''; return text && text !== error.code ? text : error.message; };
  const el = (tag, text, parent, cls) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (cls) node.className = cls; parent?.append(node); return node; };

  function stopTitle() { clearInterval(titleTimer); titleTimer = 0; document.title = pageTitle; }
  function flashTitle() {
    if (titleTimer || !document.hidden) return;
    pageTitle = document.title; let on = false;
    titleTimer = setInterval(() => { on = !on; document.title = on ? '🎮 ' + t('inviteTitleAlert') : pageTitle; }, 900);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) stopTitle(); });

  function close() {
    clearInterval(timer); timer = 0; invite = null; busy = false; stopTitle();
    card.hidden = true; card.replaceChildren(); delete card.dataset.sig;
    if (dialog.open) dialog.close();
  }

  // The incoming popup waits for any other dialog to close instead of being dropped.
  function paintDialog() {
    const guest = mine();
    const wanted = !outgoing() && guest?.status === 'pending' && invite.status === 'open' && seconds(invite.answerBy) > 0;
    if (!wanted) { if (dialog.open) dialog.close(); return false; }
    $('#challenge-title').textContent = t('invitePopup', { name: invite.fromName, game: gameName(invite.key) });
    $('#challenge-copy').textContent = t('inviteCountdown', { seconds: seconds(invite.answerBy) });
    if (!dialog.open && !document.querySelector('dialog[open]')) dialog.showModal();
    return true;
  }
  function paintCard() {
    const guest = mine();
    const waiting = !outgoing() && guest?.status === 'accepted';
    if (!invite || invite.status !== 'open' || (!outgoing() && !waiting)) { card.hidden = true; card.replaceChildren(); delete card.dataset.sig; return; }
    const accepted = invite.invitees.filter(item => item.status === 'accepted').length;
    const pending = invite.invitees.some(item => item.status === 'pending');
    const enough = 1 + accepted >= invite.min;
    const hint = waiting ? t('inviteWaitHost', { name: invite.fromName })
      : enough ? (invite.max === 2 && accepted > 1 ? t('inviteTwoOnly') : t('inviteReady', { count: Math.min(invite.max, 1 + accepted) }))
      : pending ? t('inviteWaiting') : t('inviteNobody');
    const sig = JSON.stringify([invite.id, invite.invitees, waiting, enough, hint, busy, document.documentElement.lang]);
    card.hidden = false;
    if (card.dataset.sig !== sig) {
      card.dataset.sig = sig; card.replaceChildren();
      const head = el('div', undefined, card, 'invite-head');
      el('b', '🎮 ' + gameName(invite.key), head); el('small', '', head, 'invite-clock');
      if (outgoing()) {
        const list = el('ul', undefined, card);
        for (const item of invite.invitees) { const row = el('li', undefined, list); row.dataset.status = item.status; el('span', MARKS[item.status] || '⏳', row); el('span', item.name, row); }
      }
      el('p', hint, card);
      const row = el('div', undefined, card, 'invite-actions');
      if (outgoing()) {
        const cancel = el('button', t('inviteCancel'), row); cancel.type = 'button'; cancel.onclick = cancelInvite; cancel.disabled = busy;
        const go = el('button', t('inviteStart'), row, 'primary'); go.type = 'button'; go.id = 'invite-start'; go.onclick = start; go.disabled = busy || !enough;
      } else {
        const hide = el('button', t('inviteHide'), row); hide.type = 'button'; hide.onclick = () => { dismissedId = invite.id; card.hidden = true; };
      }
    }
    if (!outgoing() && dismissedId === invite.id) card.hidden = true;
    const clock = card.querySelector('.invite-clock'); if (clock) clock.textContent = t('secondsLeft', { seconds: seconds(invite.expiresAt) });
  }
  function paint() {
    if (!invite) return;
    if (seconds(invite.expiresAt) <= 0) { if (outgoing()) toast(t('invite_expired')); return close(); }
    if (outgoing()) {
      // The server sends nothing when the answer time runs out, so mark the silent ones here.
      if (seconds(invite.answerBy) <= 0) for (const item of invite.invitees) if (item.status === 'pending') item.status = 'expired';
      // Nobody left to wait for: drop the invitation so the table is free for the next one.
      if (!busy && !invite.invitees.some(item => item.status === 'pending' || item.status === 'accepted')) {
        if (invite.invitees.some(item => item.status === 'expired')) toast(t('inviteNobody'));
        return cancelInvite();
      }
    }
    paintDialog(); paintCard();
    // An invitation that ran out unanswered just goes away.
    const guest = mine();
    if (!outgoing() && guest && (guest.status === 'declined' || guest.status === 'expired' || (guest.status === 'pending' && seconds(invite.answerBy) <= 0))) close();
  }

  // Every server update lands here, both the first invitation and later changes.
  function update(row) {
    if (!row) return;
    const isMine = row.fromId === myId(), guest = row.invitees.find(item => item.id === myId());
    if (!isMine && !guest) return;
    // A slower answer about a game that has already begun must not bring its card back.
    if (row.id === startedId && row.status !== 'started') return;
    if (invite && invite.id !== row.id && row.status !== 'open') return;
    if (row.status === 'started') {
      // The inviter hears this twice: from the start request and from the socket.
      if (startedId === row.id) return;
      startedId = row.id;
      const joined = row.players?.includes(myId());
      const known = invite?.id === row.id;
      close();
      if (joined) { toast(t('inviteStarted', { game: gameName(row.key) })); enter(row.key); }
      else if (known && !isMine) toast(t('inviteLeftOut'));
      return;
    }
    if (row.status === 'canceled' || row.status === 'expired') {
      if (invite?.id !== row.id) return;
      if (!isMine) toast(t('inviteCanceled', { name: row.fromName }));
      return close();
    }
    const fresh = invite?.id !== row.id;
    if (!isMine && fresh && guest.status !== 'pending' && guest.status !== 'accepted') return;
    if (invite && fresh) close();
    const before = invite;
    invite = row; offset = row.serverNow - Date.now();
    if (!isMine && fresh && guest.status === 'pending') { alert(); flashTitle(); }
    if (isMine && before) for (const item of row.invitees) {
      const was = before.invitees.find(other => other.id === item.id);
      if (was && was.status !== item.status && item.status === 'declined') toast(t('inviteDeclinedBy', { name: item.name }));
      if (was && was.status !== item.status && item.status === 'accepted') alert();
    }
    if (!timer) timer = setInterval(paint, 500);
    paint();
  }

  // Choosing who gets the invitation. Everyone starts ticked; with one mate there is nothing to choose.
  const picker = $('#pick-dialog'), pickAll = $('#pick-all'), pickList = $('#pick-list');
  let pickKey = null;
  const boxes = () => [...pickList.querySelectorAll('input')];
  function paintPick() {
    const count = boxes().filter(box => box.checked).length;
    pickAll.checked = count === boxes().length; pickAll.indeterminate = count > 0 && !pickAll.checked;
    $('#pick-send').textContent = t('invitePickSend', { count }); $('#pick-send').disabled = !count;
  }
  function pick(key, people) {
    if (people.length < 2) return send(key);
    pickKey = key; pickList.replaceChildren();
    for (const person of people) {
      const row = el('label', undefined, pickList), box = el('input', undefined, row);
      box.type = 'checkbox'; box.value = person.id; box.checked = true;
      el('span', person.name, row);
    }
    $('#pick-title').textContent = gameName(key);
    $('#pick-note').textContent = ['xiangqi', 'stones'].includes(key) ? t('inviteTwoOnly') : '';
    paintPick();
    if (!picker.open) picker.showModal();
  }
  pickList.addEventListener('change', paintPick);
  pickAll.onchange = () => { for (const box of boxes()) box.checked = pickAll.checked; paintPick(); };
  $('#pick-cancel').onclick = () => picker.close();
  $('#pick-send').onclick = () => { const ids = boxes().filter(box => box.checked).map(box => box.value); picker.close(); send(pickKey, ids); };

  async function send(key, inviteeIds) {
    if (busy) return false;
    busy = true;
    try { update((await api('/api/tea/game-invites', { method: 'POST', body: JSON.stringify({ key, inviteeIds }) })).invite); ready(); return true; }
    catch (error) { toast(errorText(error)); return false; }
    finally { busy = false; }
  }
  async function respond(accepted) {
    const row = invite;
    if (dialog.open) dialog.close();
    stopTitle();
    if (!row || outgoing()) return;
    // Mark it answered at once so the popup cannot come back while the request is in flight.
    const guest = row.invitees.find(item => item.id === myId()); if (guest) guest.status = accepted ? 'accepted' : 'declined';
    try { const data = await api(`/api/tea/game-invites/${row.id}/respond`, { method: 'POST', body: JSON.stringify({ accepted }) }); if (accepted) update(data.invite); else if (invite?.id === row.id) close(); }
    catch (error) { toast(errorText(error)); if (invite?.id === row.id) close(); }
  }
  async function start() {
    if (busy || !invite) return;
    busy = true; paintCard();
    const row = invite;
    try { const data = await api(`/api/tea/game-invites/${row.id}/start`, { method: 'POST', body: '{}' }); busy = false; update(data.invite); }
    catch (error) { busy = false; toast(errorText(error)); if (error.code === 'invite_expired' || error.code === 'invite_missing') close(); else paintCard(); }
  }
  async function cancelInvite() {
    const row = invite; if (!row) return;
    close();
    try { await api(`/api/tea/game-invites/${row.id}`, { method: 'DELETE' }); } catch {}
  }
  // After a reconnect, pick up an invitation that arrived while the socket was away.
  async function sync() {
    try { const data = await api('/api/tea/game-invites/current'); if (data.invite) update(data.invite); else if (invite) close(); }
    catch {}
  }

  $('#challenge-accept').onclick = () => respond(true);
  $('#challenge-decline').onclick = () => respond(false);
  dialog.addEventListener('cancel', event => { event.preventDefault(); respond(false); });

  return { send, pick, update, sync, close, paint, pending: () => Boolean(invite) };
};
