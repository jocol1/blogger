const test = require('node:test'), assert = require('node:assert/strict'), express = require('express');
const { MemoryFirestore } = require('./helpers/memory-firestore');
const { createTeaService } = require('../features/tea/service');
const { createTeaRouter } = require('../features/tea/routes');
const { createDonationService } = require('../features/donations/service');
const { parseVideoId, lookupYouTube } = require('../features/tea/tv');
const { blocked } = require('../public/tea/world');

const ID = 'aqz-KE-bpKQ', LINK = 'https://youtu.be/' + ID;
const fakeSocket = name => ({ id: name, data: {}, rooms: new Set(), join() {}, leave() {}, emit() {}, disconnect() {} });
const code = expected => error => error.code === expected;

// `count` guests online, all at the entrance unless moved.
async function cafe(count = 2, youtube = async id => ({ title: 'Video ' + id })) {
  let clock = Date.parse('2026-12-04T00:00:00Z');
  const db = new MemoryFirestore(), now = () => clock, events = [];
  const tea = createTeaService({ db, config: {}, now, youtube }), wallets = createDonationService({ db, config: {}, now });
  tea.attachIO({ to() { return { emit() {} }; }, emit(name, data) { events.push({ name, data }); } });
  const players = [];
  for (let n = 0; n < count; n++) {
    const player = await wallets.createWallet(); await tea.saveProfile(player.token, { nickname: 'Guest ' + n });
    await tea.connect(player.token, fakeSocket('s' + n)); players.push(player);
  }
  const put = async (player, x, y, extra = {}) => Object.assign(tea.presenceOf(player.id), { x, y, seatId: null, ...extra });
  events.length = 0;
  return { tea, players, events, put, tick(ms) { clock += ms; }, now };
}

test('only real YouTube links are read', () => {
  for (const text of [`https://www.youtube.com/watch?v=${ID}`, `https://m.youtube.com/watch?app=desktop&v=${ID}&t=30s`, `youtube.com/watch?v=${ID}&list=PL123`, `https://youtu.be/${ID}?si=abc`, `https://www.youtube.com/shorts/${ID}`, `https://www.youtube.com/live/${ID}?feature=share`, ` ${LINK} `]) assert.equal(parseVideoId(text), ID, text);
  for (const text of ['', 'hello', ID, `https://youtube.com.evil.com/watch?v=${ID}`, `https://evil.com/?u=youtu.be/${ID}`, 'https://youtu.be/short', `https://youtu.be/${ID}x`, `javascript:alert(1)//youtu.be/${ID}`, 'https://www.youtube.com/@channel']) assert.equal(parseVideoId(text), null, text);
});

test('oEmbed answers become a title or a clear error', async () => {
  let asked;
  const ok = await lookupYouTube(ID, async url => { asked = url; return { ok: true, status: 200, json: async () => ({ title: 'Big Buck Bunny' }) }; });
  assert.equal(ok.title, 'Big Buck Bunny'); assert.match(String(asked), /^https:\/\/www\.youtube\.com\/oembed\?/);
  const status = value => async () => ({ ok: false, status: value, json: async () => ({}) });
  await assert.rejects(lookupYouTube(ID, status(401)), code('tv_not_embeddable'));
  await assert.rejects(lookupYouTube(ID, status(404)), code('tv_not_found'));
  await assert.rejects(lookupYouTube(ID, status(500)), code('tv_unreachable'));
  await assert.rejects(lookupYouTube(ID, async () => { throw new Error('offline'); }), code('tv_unreachable'));
});

test('someone in the café puts a video on for everyone', async () => {
  const f = await cafe(), [host, other] = f.players;
  const { video } = await f.tea.playTv(host.token, { url: LINK });
  assert.deepEqual([video.videoId, video.title, video.byName, video.byId, video.startedAt], [ID, 'Video ' + ID, 'Guest 0', host.id, f.now()]);
  assert.equal(f.events.filter(event => event.name === 'tea:tv').at(-1).data.video.videoId, ID);
  f.tick(42_000);
  const seen = await f.tea.tvState(other.token);
  assert.equal(seen.serverNow - seen.video.startedAt, 42_000, 'a late viewer can work out where the video is');
  const late = await f.tea.connect(other.token, fakeSocket('again'));
  assert.equal(late.tv.video.videoId, ID);
});

test('the TV works from anywhere in the café, chairs included, but not from outside it or with a bad link', async () => {
  const f = await cafe(), [host] = f.players;
  await assert.rejects(f.tea.playTv(host.token, { url: 'https://example.com/video' }), code('tv_bad_link'));
  await f.put(host, 200, 500, { connected: false });
  await assert.rejects(f.tea.playTv(host.token, { url: LINK }), code('tv_not_here'));
  assert.equal((await f.tea.tvState(host.token)).video, null);
  await f.put(host, 200, 500, { connected: true, seatId: 't3-2' });
  assert.equal((await f.tea.playTv(host.token, { url: LINK })).video.byId, host.id);
});

test('the one who put it on keeps the TV for fifteen minutes', async () => {
  const f = await cafe(), [host, other] = f.players;
  const { video } = await f.tea.playTv(host.token, { url: LINK });
  assert.equal(video.heldUntil - video.startedAt, 15 * 60_000);
  f.tick(15 * 60_000 - 1000);
  await assert.rejects(f.tea.playTv(other.token, { url: LINK }), code('tv_busy'));
  await assert.rejects(f.tea.stopTv(other.token), code('tv_busy'));
  assert.equal((await f.tea.playTv(host.token, { url: 'https://youtu.be/dQw4w9WgXcQ' })).video.byId, host.id, 'your own video can be changed any time');
  f.tick(15 * 60_000);
  assert.equal((await f.tea.stopTv(other.token)).video, null);
});

test('the TV is free again once its owner has left the café, not on a short disconnect', async () => {
  const f = await cafe(), [host, other] = f.players;
  await f.tea.playTv(host.token, { url: LINK });
  f.tea.disconnect(host.id, 's0');
  await assert.rejects(f.tea.playTv(other.token, { url: LINK }), code('tv_busy'));
  f.tick(46_000);
  await f.tea.releaseDisconnected(host.id);
  assert.equal((await f.tea.playTv(other.token, { url: LINK })).video.byId, other.id);
});

test('three tries a minute', async () => {
  const f = await cafe(), [host] = f.players;
  for (let n = 0; n < 3; n++) await f.tea.playTv(host.token, { url: LINK });
  await assert.rejects(f.tea.playTv(host.token, { url: LINK }), code('tv_rate'));
  f.tick(60_000);
  await f.tea.playTv(host.token, { url: LINK });
});

test('two people pressing at the same moment: one wins', async () => {
  const release = [];
  const f = await cafe(2, () => new Promise(resolve => release.push(() => resolve({ title: 'Slow' }))));
  const results = f.players.map(player => f.tea.playTv(player.token, { url: LINK }));
  while (release.length < 2) await new Promise(resolve => setImmediate(resolve));
  release.forEach(go => go());
  const settled = await Promise.allSettled(results);
  assert.deepEqual(settled.map(row => row.status).sort(), ['fulfilled', 'rejected']);
  assert.equal(settled.find(row => row.status === 'rejected').reason.code, 'tv_busy');
});

test('a failed lookup leaves the TV as it was', async () => {
  let fail = false;
  const f = await cafe(2, async () => { if (fail) throw Object.assign(new Error('no'), { code: 'tv_not_embeddable', status: 422, tvError: true }); return { title: 'First' }; });
  const [host] = f.players;
  await f.tea.playTv(host.token, { url: LINK }); fail = true;
  await assert.rejects(f.tea.playTv(host.token, { url: 'https://youtu.be/dQw4w9WgXcQ' }), code('tv_not_embeddable'));
  assert.equal((await f.tea.tvState(host.token)).video.title, 'First');
});

test('the video ends by its length, or after three hours when the length is unknown', async () => {
  const f = await cafe(), [host, other] = f.players;
  const { video } = await f.tea.playTv(host.token, { url: LINK });
  await f.tea.tvDuration(other.token, { id: video.id, seconds: 1 });
  await f.tea.tvDuration(host.token, { id: 'old', seconds: 1 });
  await f.tea.tvDuration(host.token, { id: video.id, seconds: -5 });
  assert.equal((await f.tea.tvState(host.token)).video.duration, null);
  await f.tea.tvDuration(host.token, { id: video.id, seconds: 600 });
  await f.tea.tvDuration(host.token, { id: video.id, seconds: 1 });
  assert.equal((await f.tea.tvState(host.token)).video.duration, 600);
  f.tick(606_000);
  assert.equal((await f.tea.tvState(host.token)).video, null);
  await f.tea.playTv(host.token, { url: LINK });
  f.tick(3 * 3_600_000 - 1000);
  assert.ok((await f.tea.tvState(host.token)).video);
  f.tick(10_000);
  assert.equal((await f.tea.tvState(host.token)).video, null);
});

test('the admin can turn the TV off', async () => {
  const f = await cafe(), [host] = f.players;
  await f.tea.playTv(host.token, { url: LINK });
  assert.equal(f.tea.adminTv().video.videoId, ID);
  f.tea.adminStopTv();
  assert.equal(f.tea.adminTv().video, null);
  assert.equal(f.events.at(-1).data.video, null);
});

test('the TV has its own footprint and the café page may frame YouTube only', async () => {
  assert.equal(blocked(770, 150), true); assert.equal(blocked(770, 180), false); assert.equal(blocked(915, 150), false);
  const app = express(); app.use(createTeaRouter({ service: {}, isAdmin: () => false }));
  const server = await new Promise(resolve => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); });
  try {
    const csp = (await fetch(`http://127.0.0.1:${server.address().port}/tra-da`)).headers.get('content-security-policy');
    assert.match(csp, /frame-src https:\/\/www\.youtube-nocookie\.com(;|$)/);
    assert.match(csp, /script-src 'self';/);
    assert.match(csp, /img-src 'self' https:\/\/img\.vietqr\.io https:\/\/i\.ytimg\.com data:/);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('the admin page shows what is on and can turn it off with its session token', async () => {
  const f = await cafe(), [host] = f.players;
  await f.tea.playTv(host.token, { url: LINK });
  f.tea.adminOrders = async () => [];
  const app = express(), session = require('express-session');
  app.use(session({ secret: 'test-only', resave: false, saveUninitialized: false }));
  app.use(createTeaRouter({ service: f.tea, isAdmin: () => true }));
  const server = await new Promise(resolve => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); });
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const page = await fetch(base + '/tra-da/admin'), cookie = page.headers.get('set-cookie').split(';')[0], html = await page.text();
    assert.match(html, /Video aqz-KE-bpKQ/);
    const csrf = html.match(/name="csrf" value="([a-f0-9]+)"/)[1];
    const post = token => fetch(base + '/tra-da/admin/tv/stop', { method: 'POST', redirect: 'manual', headers: { cookie, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'csrf=' + token });
    assert.equal((await post('wrong')).status, 403);
    assert.ok(f.tea.adminTv().video);
    assert.equal((await post(csrf)).status, 302);
    assert.equal(f.tea.adminTv().video, null);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
