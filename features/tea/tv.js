// The café TV: one YouTube video for everyone. Anyone standing in front of it can put a link on.
// Kept in memory like invitations: the app runs as one process and a restart just turns the TV off.
const crypto = require('node:crypto');

const LOCK_MS = 180_000, UNKNOWN_MS = 3 * 3_600_000, GRACE_MS = 5000, PER_MINUTE = 3, MAX_SECONDS = 43_200;
// A little wider than the zone that shows the button, so a step of lag does not refuse anyone.
const near = player => Boolean(player?.connected && !player.seatId && player.x >= 680 && player.x <= 910 && player.y >= 150 && player.y <= 240);
const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com']);

const tvError = (status, message, code) => Object.assign(new Error(message), { status, code, tvError: true });

function parseVideoId(text) {
  let raw = String(text || '').trim();
  if (!raw || raw.length > 500) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = 'https://' + raw;
  let url;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const parts = url.pathname.split('/').filter(Boolean);
  let id = null;
  if (url.hostname === 'youtu.be') id = parts[0];
  else if (HOSTS.has(url.hostname)) id = parts[0] === 'watch' ? url.searchParams.get('v') : ['shorts', 'live', 'embed'].includes(parts[0]) ? parts[1] : null;
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

// YouTube's public oEmbed answers whether a video exists and may be embedded, and what it is called.
async function lookupYouTube(videoId, fetchImpl = fetch) {
  const url = 'https://www.youtube.com/oembed?' + new URLSearchParams({ url: `https://www.youtube.com/watch?v=${videoId}`, format: 'json' });
  let response, body;
  try {
    response = await fetchImpl(url, { signal: AbortSignal.timeout(6000) });
    if (response.ok) body = await response.json();
  } catch { throw tvError(503, 'YouTube did not answer. Try again.', 'tv_unreachable'); }
  if (response.status === 401 || response.status === 403) throw tvError(422, 'That video cannot be shown outside YouTube.', 'tv_not_embeddable');
  if (response.status === 400 || response.status === 404) throw tvError(422, 'That video was not found.', 'tv_not_found');
  if (!body) throw tvError(503, 'YouTube did not answer. Try again.', 'tv_unreachable');
  return { title: String(body.title || '') };
}

function createTv({ now, fail, playerOf, lookup, publish }) {
  let current = null;
  const tries = new Map();
  const endsAt = row => row.startedAt + (row.duration ? row.duration * 1000 + GRACE_MS : UNKNOWN_MS);
  const live = () => { if (current && now() >= endsAt(current)) current = null; return current; };
  const view = () => { const row = live(); return { video: row ? { ...row, endsAt: endsAt(row) } : null, serverNow: now() }; };
  const announce = () => { const payload = view(); publish(payload); return payload; };
  // Someone else's video is left alone for its first three minutes.
  function locked(walletId) {
    const row = live();
    if (row && row.byId !== walletId && now() - row.startedAt < LOCK_MS) fail(409, 'Someone just put a video on. Give it a few minutes.', 'tv_busy');
  }
  function standing(walletId) {
    const player = playerOf(walletId);
    if (!near(player)) fail(409, 'Stand in front of the TV first.', 'tv_too_far');
    return player;
  }
  return {
    view,
    async play(walletId, input) {
      const player = standing(walletId);
      const videoId = parseVideoId(input?.url);
      if (!videoId) fail(400, 'Paste a YouTube link.', 'tv_bad_link');
      locked(walletId);
      const recent = (tries.get(walletId) || []).filter(at => now() - at < 60_000);
      if (recent.length >= PER_MINUTE) fail(429, 'Give the TV a minute.', 'tv_rate');
      recent.push(now()); tries.set(walletId, recent);
      const found = await lookup(videoId);
      locked(walletId); // someone else may have got there while YouTube was answering
      current = {
        id: crypto.randomUUID(), videoId, title: String(found.title || '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').trim().slice(0, 140),
        byId: walletId, byName: player.nickname || 'Guest', startedAt: now(), duration: null,
      };
      return announce();
    },
    stop(walletId) {
      const row = live();
      if (!row) return view();
      if (row.byId !== walletId) { standing(walletId); locked(walletId); }
      current = null;
      return announce();
    },
    // Only the player of whoever put it on says how long the video is, once.
    report(walletId, input) {
      const row = live(), seconds = input?.seconds;
      if (!row || row.id !== input?.id || row.byId !== walletId || row.duration || !Number.isInteger(seconds) || seconds < 1 || seconds > MAX_SECONDS) return view();
      row.duration = seconds;
      return announce();
    },
    adminStop() { current = null; return announce(); },
    tick() { for (const [id, times] of tries) if (times.every(at => now() - at >= 60_000)) tries.delete(id); },
  };
}

module.exports = { createTv, parseVideoId, lookupYouTube };
