// The café TV. The server says what is on (features/tea/tv.js); this puts YouTube's player exactly over the 3D screen.
// The screen faces the camera squarely, so it is always a plain rectangle on the page: no transforms, nothing on top.
Object.assign(window.TeaGameWords.en, {
  tvName: 'Café TV', tvIdle: 'Walk up to put a video on', tvPutOn: '📺 Play a video · E', tvChange: '📺 Change video · E', tvTitle: 'Put a video on the café TV',
  tvCopy: 'Paste a YouTube link. Everyone in the café watches together.', tvPlay: 'Play', tvOff: 'Turn off', tvWatch: '📺 Watch TV', tvStopWatch: 'Stop watching',
  tvSoundOn: '🔊 Sound on', tvSoundOff: '🔇 Mute', tvBy: 'put on by {name}', tvError: 'This video cannot be played here.',
  tv_too_far: 'Stand in front of the TV first.', tv_bad_link: 'That is not a YouTube video link.', tv_busy: 'Someone just put a video on. Give it a few minutes.',
  tv_rate: 'Give the TV a minute.', tv_not_embeddable: 'That video cannot be shown outside YouTube.', tv_not_found: 'That video was not found.', tv_unreachable: 'YouTube did not answer. Try again.',
});
Object.assign(window.TeaGameWords.vi, {
  tvName: 'Tivi quán', tvIdle: 'Lại gần để bật video', tvPutOn: '📺 Bật video · E', tvChange: '📺 Đổi video · E', tvTitle: 'Bật video cho cả quán xem',
  tvCopy: 'Dán link YouTube. Cả quán cùng xem trên tivi.', tvPlay: 'Chiếu', tvOff: 'Tắt tivi', tvWatch: '📺 Xem tivi', tvStopWatch: 'Thôi xem',
  tvSoundOn: '🔊 Bật tiếng', tvSoundOff: '🔇 Tắt tiếng', tvBy: 'do {name} bật', tvError: 'Video này không phát được ở đây.',
  tv_too_far: 'Đứng trước tivi đã nhé.', tv_bad_link: 'Đây không phải link video YouTube.', tv_busy: 'Vừa có người bật video. Đợi vài phút nhé.',
  tv_rate: 'Đợi một phút rồi bật tiếp nhé.', tv_not_embeddable: 'Video này không cho phát ngoài YouTube.', tv_not_found: 'Không tìm thấy video đó.', tv_unreachable: 'YouTube chưa trả lời. Thử lại nhé.',
});

window.TeaTV = function ({ api, t, toast, myId, canvas, scene }) {
  const ORIGIN = 'https://www.youtube-nocookie.com';
  const MIN = 200, GRACE = 3000, STABLE = 90_000;
  const $ = selector => document.querySelector(selector);
  const el = (tag, cls, parent) => { const node = document.createElement(tag); node.className = cls; parent?.append(node); return node; };
  const world = canvas.parentElement;
  const layer = el('div', 'tv-layer', world), poster = el('img', 'tv-poster', layer);
  const bar = el('div', 'tv-bar', world), title = el('span', 'tv-now', bar);
  const button = (cls, run) => { const node = el('button', cls, bar); node.type = 'button'; node.onclick = run; return node; };
  const watch = button('tv-watch', () => { viewing = !viewing; paintBar(); });
  const sound = button('tv-sound', () => { soundOn = !soundOn; command(soundOn ? 'unMute' : 'mute'); if (soundOn) command('playVideo'); paintBar(); });
  const off = button('tv-off', () => turnOff());
  poster.alt = '';
  layer.hidden = bar.hidden = true;

  let video = null, offset = 0, viewing = false, soundOn = false, player = null, outSince = 0, endedId = null, reportedId = null;
  let listening = 0, heard = false, length = 0, lengthSince = 0, live = false, placed = '', barPlaced = '';

  const now = () => Date.now() + offset;
  const errorText = error => { const text = error.code ? t(error.code) : ''; return text && text !== error.code ? text : error.message; };
  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };

  function drop() {
    clearInterval(listening); listening = 0; heard = false; length = 0; live = false; outSince = 0;
    if (player) { player.remove(); player = null; paintBar(); }
  }
  function paintScreen() {
    scene.setTv(video ? { title: video.title || 'YouTube', line: t('tvBy', { name: video.byName }) } : { title: t('tvName'), line: t('tvIdle') });
  }
  function paintBar() {
    if (!video) return;
    setText(title, `${video.title || 'YouTube'} · ${t('tvBy', { name: video.byName })}`);
    setText(watch, t(viewing ? 'tvStopWatch' : 'tvWatch'));
    setText(sound, t(soundOn ? 'tvSoundOff' : 'tvSoundOn')); sound.hidden = !player;
    setText(off, t('tvOff')); off.hidden = video.byId !== myId();
    barPlaced = '';
  }
  // Whatever sits in the corners of the café steps aside while it would cover the screen.
  function clearOverlays(area) {
    for (const node of world.querySelectorAll('.world-status,.world-clock,.controls-hint,.walk-toolbar,.walk-stick')) {
      node.classList.remove('tv-hidden');
      if (!area) continue;
      const box = node.getBoundingClientRect(), base = world.getBoundingClientRect(), x = box.left - base.left, y = box.top - base.top;
      if (box.width && x < area.left + area.width && x + box.width > area.left && y < area.top + area.height && y + box.height > area.top) node.classList.add('tv-hidden');
    }
  }
  function hide() {
    if (!layer.hidden || !bar.hidden) { layer.hidden = bar.hidden = true; world.classList.remove('tv-on'); clearOverlays(null); placed = barPlaced = ''; }
  }

  function command(func, args = []) {
    player?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args, id: 'tea-tv', channel: 'widget' }), ORIGIN);
  }
  function mount() {
    const start = Math.max(0, Math.floor((now() - video.startedAt) / 1000));
    if (video.duration && start >= video.duration) return;
    const frame = document.createElement('iframe');
    frame.title = video.title || 'YouTube';
    frame.allow = 'autoplay; encrypted-media';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.src = `${ORIGIN}/embed/${video.videoId}?autoplay=1&mute=1&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}${start > 1 ? `&start=${start}` : ''}`;
    // The player only talks after it is told someone is listening, and it may not be ready on the first try.
    frame.addEventListener('load', () => {
      let tries = 0;
      clearInterval(listening);
      listening = setInterval(() => {
        if (heard || ++tries > 20 || player !== frame) return clearInterval(listening);
        frame.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 'tea-tv', channel: 'widget' }), ORIGIN);
      }, 400);
    });
    player = frame; layer.append(frame); paintBar();
  }

  // The length is sent once, by whoever put the video on. An advert has its own length, so it must hold for a while.
  function report(seconds) {
    if (!video || video.duration || video.byId !== myId() || reportedId === video.id || live || !(seconds >= 1)) return;
    reportedId = video.id;
    api('/api/tea/tv/duration', { method: 'POST', body: JSON.stringify({ id: video.id, seconds: Math.round(seconds) }) }).then(update).catch(() => { reportedId = null; });
  }
  addEventListener('message', event => {
    if (!player || event.origin !== ORIGIN || event.source !== player.contentWindow) return;
    let data; try { data = JSON.parse(event.data); } catch { return; }
    if (!heard) { heard = true; command('addEventListener', ['onError']); if (soundOn) command('unMute'); }
    if (data.event === 'onError') { toast(t('tvError')); endedId = video?.id; return drop(); }
    const info = data.info;
    if (!info || typeof info !== 'object') return;
    if (info.videoData?.isLive) live = true;
    if (info.duration > 0 && Math.abs(info.duration - length) > 1) { length = info.duration; lengthSince = Date.now(); }
    if (info.playerState === 0) { report(length); endedId = video?.id; return drop(); }
    if (length && Date.now() - lengthSince >= STABLE) report(length);
  });

  function update(payload) {
    if (!payload) return;
    offset = payload.serverNow - Date.now();
    const next = payload.video;
    if (next?.id !== video?.id) { drop(); endedId = null; if (!next) viewing = false; poster.removeAttribute('src'); if (next) poster.src = `https://i.ytimg.com/vi/${next.videoId}/hqdefault.jpg`; }
    video = next;
    if (!video) hide();
    paintScreen(); paintBar();
    const stop = $('#tv-stop'); if (stop) stop.hidden = !video;
  }

  // Called after every drawn frame with where the screen is now, in canvas pixels.
  function frame(rect) {
    if (video && now() >= video.endsAt) update({ video: null, serverNow: now() });
    if (!video || !rect) return hide();
    const width = canvas.clientWidth, height = canvas.clientHeight, left = canvas.offsetLeft + rect.left, top = canvas.offsetTop + rect.top;
    const seen = Math.max(0, Math.min(width, rect.left + rect.width) - Math.max(0, rect.left)) * Math.max(0, Math.min(height, rect.top + rect.height) - Math.max(0, rect.top));
    const share = seen / Math.max(1, rect.width * rect.height), small = rect.width < MIN || rect.height < MIN;
    if (small) drop();
    else if (share < .5) { if (player) { outSince ||= Date.now(); if (Date.now() - outSince > GRACE) drop(); } }
    else { outSince = 0; if (!player && share >= .9 && endedId !== video.id) mount(); }

    layer.hidden = bar.hidden = false; world.classList.add('tv-on');
    const at = `${left.toFixed(1)},${top.toFixed(1)},${rect.width.toFixed(1)},${rect.height.toFixed(1)}`;
    if (at !== placed) {
      placed = at; barPlaced = '';
      Object.assign(layer.style, { left: left + 'px', top: top + 'px', width: rect.width + 'px', height: rect.height + 'px' });
    }
    const mode = `${at}|${Boolean(player)}|${width}x${height}`;
    if (mode !== barPlaced) {
      barPlaced = mode;
      // Only the real player must stay clear; the still picture may sit behind the controls.
      clearOverlays(player ? { left, top, width: rect.width, height: rect.height } : null);
      // Under the screen while it plays, else along the bottom; never across the player.
      let y = canvas.offsetTop + height - bar.offsetHeight - 10, x = canvas.offsetLeft + width / 2;
      if (player) {
        const below = top + rect.height + 8;
        x = Math.max(canvas.offsetLeft + bar.offsetWidth / 2 + 6, Math.min(canvas.offsetLeft + width - bar.offsetWidth / 2 - 6, left + rect.width / 2));
        y = below + bar.offsetHeight <= canvas.offsetTop + height - 4 ? below : Math.max(canvas.offsetTop + 4, top - bar.offsetHeight - 8);
      }
      Object.assign(bar.style, { left: x + 'px', top: y + 'px' });
    }
  }

  async function turnOff() {
    try { update(await api('/api/tea/tv', { method: 'DELETE' })); if ($('#tv-dialog').open) $('#tv-dialog').close(); }
    catch (error) { if ($('#tv-dialog').open) setText($('#tv-status'), errorText(error)); else toast(errorText(error)); }
  }
  async function submit(event) {
    event.preventDefault();
    const url = $('#tv-url').value.trim(), go = $('#tv-go');
    if (!url || go.disabled) return;
    go.disabled = true; setText($('#tv-status'), '…');
    try { update(await api('/api/tea/tv', { method: 'POST', body: JSON.stringify({ url }) })); viewing = true; paintBar(); $('#tv-dialog').close(); }
    catch (error) { setText($('#tv-status'), errorText(error)); }
    finally { go.disabled = false; }
  }
  $('#tv-form').addEventListener('submit', submit);
  $('#tv-stop').onclick = turnOff;
  $('#tv-close').onclick = () => $('#tv-dialog').close();
  document.addEventListener('visibilitychange', () => { if (document.hidden) { drop(); hide(); } });
  paintScreen();

  return {
    update, frame,
    cover() { drop(); hide(); },
    render() { paintScreen(); paintBar(); },
    viewing: () => viewing && Boolean(video),
    leave() { if (viewing) { viewing = false; paintBar(); } },
    hasVideo: () => Boolean(video),
    openDialog() { $('#tv-url').value = ''; setText($('#tv-status'), ''); $('#tv-stop').hidden = !video; $('#tv-dialog').showModal(); },
  };
};
