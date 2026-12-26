const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const express = require('express');
const { TeaError } = require('./service');
const MENU = require('../../public/tea/menu');
const { toCsv: groceryCsv } = require('./grocery-prices');
const { createImageCache } = require('./price-images');
const { commonCart, PRESETS, presetIds } = require('../../public/tea/prices-cart');

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

function createTeaRouter({ service, isAdmin, groceryPrices, imageFetch = fetch, imageResize, images = createImageCache({ fetchImage: imageFetch, ...(imageResize ? { resize: imageResize } : {}) }) }) {
  const router = express.Router();
  const assets = path.join(__dirname, '../../public/tea');
  const json = express.json({ limit: '24kb' });
  const token = req => req.get('X-Wallet-Token');
  const asyncRoute = fn => (req, res, next) => Promise.resolve().then(() => fn(req, res)).catch(next);
  const adminOnly = (req, res, next) => isAdmin?.(req) ? next() : res.redirect('/xin-tien/admin/login?next=tea');
  const csrf = req => req.session.csrf ||= crypto.randomBytes(24).toString('hex');
  const checkCsrf = (req, res, next) => {
    const expected = Buffer.from(String(req.session.csrf || '')); const actual = Buffer.from(String(req.body.csrf || ''));
    if (!expected.length || expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return res.status(403).send('Invalid admin session.');
    next();
  };
  const page = body => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pixel Tea Café admin</title><style>body{margin:0;background:#201914;color:#f7ead0;font:15px/1.5 system-ui,sans-serif}.wrap{max-width:1080px;margin:32px auto;padding:0 18px}.card{background:#34271e;border:2px solid #6d4c31;border-radius:12px;padding:18px;margin:14px 0}a{color:#ffd166}button,input{font:inherit;padding:10px 13px;border-radius:7px;border:1px solid #946d48}button{background:#e76f51;color:white;font-weight:800}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:12px}.muted{color:#cdbb9a}.paid{color:#8bd450}</style></head><body><main class="wrap">${body}</main></body></html>`;

  // Three.js powers the 3D café. It comes from node_modules (CSP allows only 'self') and is gzipped once, on first request.
  let three = null;
  router.get('/assets/tea/vendor/three.min.js', (req, res, next) => {
    try {
      if (!three) { const raw = fs.readFileSync(path.join(path.dirname(require.resolve('three')), 'three.min.js')); three = { raw, gzip: zlib.gzipSync(raw, { level: 9 }) }; }
    } catch (error) { return next(error); }
    const gzip = /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''));
    res.set({ 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=604800', Vary: 'Accept-Encoding', ...(gzip ? { 'Content-Encoding': 'gzip' } : {}) });
    res.send(gzip ? three.gzip : three.raw);
  });
  router.use('/assets/tea', express.static(assets, { index: false, maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));
  router.get('/', (req, res) => res.redirect(302, '/tra-da'));
  router.get('/.well-known/assetlinks.json', (req, res) => {
    res.type('application/json').set('Cache-Control', 'public, max-age=300').sendFile(path.join(assets, 'assetlinks.json'));
  });
  router.get('/download/locly-tea.apk', (req, res) => {
    res.set('Cache-Control', 'no-store').redirect(302, 'https://github.com/jocol1/blogger/releases/latest/download/locly-tea.apk');
  });
  router.get('/tra-da.webmanifest', (req, res) => {
    res.type('application/manifest+json').set('Cache-Control', 'public, max-age=300').sendFile(path.join(assets, 'manifest.webmanifest'));
  });
  router.get('/tra-da-sw.js', (req, res) => {
    res.type('application/javascript').set({ 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/tra-da' }).sendFile(path.join(assets, 'sw.js'));
  });
  router.get('/tra-da', (req, res) => {
    res.set('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https://img.vietqr.io https://i.ytimg.com data:; connect-src 'self' ws: wss:; frame-src https://www.youtube-nocookie.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
    res.sendFile(path.join(assets, 'index.html'));
  });
  router.get('/tra-da/farm', (req, res) => {
    res.set('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
    res.sendFile(path.join(assets, 'farm.html'));
  });
  // Standalone price page. The link-preview tags carry today's headline, so a shared link already shows the answer.
  const PRICE_CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'";
  const previewText = new WeakMap(); // snapshot -> description, so a crowd does not recompute it
  let pageTemplate = null;
  const priceTemplate = () => process.env.NODE_ENV === 'production' ? (pageTemplate ??= fs.readFileSync(path.join(assets, 'prices.html'), 'utf8')) : fs.readFileSync(path.join(assets, 'prices.html'), 'utf8');
  const syncedAt = iso => new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso));
  function pricePreview(req) {
    const host = String(req.get('host') || 'locly.lol'), origin = `${/^(localhost|127\.|\[::1\])/.test(host) ? 'http' : 'https'}://${host}`;
    const snapshot = groceryPrices?.current();
    if (snapshot && previewText.has(snapshot)) return { origin, description: previewText.get(snapshot) };
    let description = `So giá ${snapshot?.items.length ?? 70} món thực phẩm và đồ gia dụng ở WinMart, Co.op, Kingfoodmart, LOTTE Mart. Tự cập nhật 8h sáng mỗi ngày.`;
    if (snapshot) {
      const result = commonCart(snapshot, presetIds(snapshot, PRESETS[0]), snapshot.stores.filter(store => !store.referenceOnly).map(store => store.id));
      if (result.best && result.items.length >= 3) description = `Hôm nay giỏ cơ bản ${result.items.length} món rẻ nhất ở ${result.best.store.name}: ${new Intl.NumberFormat('vi-VN').format(Math.round(result.best.total))}đ. ${description}`;
    }
    if (snapshot) { description += ` (giá đồng bộ lúc ${syncedAt(snapshot.checkedAt)})`; previewText.set(snapshot, description); }
    return { origin, description };
  }
  router.get('/gia', (req, res) => {
    const { origin, description } = pricePreview(req), title = 'Hôm nay mua ở đâu rẻ nhất? · Bảng giá siêu thị';
    const tags = [['name', 'description', description], ['property', 'og:type', 'website'], ['property', 'og:title', title], ['property', 'og:description', description], ['property', 'og:url', `${origin}/gia`], ['property', 'og:image', `${origin}/assets/tea/og-prices.png`], ['property', 'og:image:width', '1200'], ['property', 'og:image:height', '630'], ['name', 'twitter:card', 'summary_large_image']]
      .map(([kind, name, value]) => `<meta ${kind}="${name}" content="${esc(value)}">`).join('\n  ');
    res.set({ 'Content-Security-Policy': PRICE_CSP, 'Cache-Control': 'no-cache' }).type('html').send(priceTemplate().replace('<!--PREVIEW-->', tags));
  });
  router.get('/so-sanh-gia', (req, res) => res.redirect(302, '/gia' + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '')));
  router.use('/api/tea', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  // Public supermarket prices. Never waits on the supermarkets: 202 while the first snapshot is still being built.
  // Everything a crowd asks for is prepared once per snapshot (it changes once a day), so serving it costs a memory read.
  const rendered = new WeakMap();
  function renderSnapshot(snapshot) {
    let r = rendered.get(snapshot);
    if (!r) {
      const { baseline, catalogKey, hasErrors, ...pub } = snapshot; // server-side bookkeeping the page never uses
      const json = Buffer.from(JSON.stringify(pub));
      r = { json, etag: `W/"${crypto.createHash('sha1').update(json).digest('base64url').slice(0, 22)}"`, csv: null, photos: null };
      rendered.set(snapshot, r);
    }
    return r;
  }
  // Public supermarket prices. Never waits on the supermarkets: 202 while the very first snapshot is still being built.
  router.get('/api/tea/prices', (req, res) => {
    const snapshot = groceryPrices?.current();
    if (!snapshot) return res.status(groceryPrices ? 202 : 503).set('Retry-After', '5').json({ loading: Boolean(groceryPrices) });
    const r = renderSnapshot(snapshot);
    // ETag + a short public lifetime: browsers revalidate for a 304, shared caches can absorb a burst.
    res.set({ ETag: r.etag, 'Cache-Control': 'public, max-age=30, stale-while-revalidate=120' }).type('json').send(r.json);
  });
  // Product thumbnails, relayed so the page CSP stays 'self'. Only photos in the current snapshot are served (no open
  // proxy); each is fetched once, shrunk to a tiny WebP and cached in memory (see price-images.js).
  router.get('/api/tea/prices/img', asyncRoute(async (req, res) => {
    const wanted = String(req.query.u || ''), snapshot = groceryPrices?.current();
    if (!snapshot || wanted.length > 600) return res.status(404).end();
    const r = renderSnapshot(snapshot);
    r.photos ??= new Set(snapshot.items.flatMap(item => Object.values(item.perStore).map(cell => cell.image).filter(Boolean)));
    let url; try { url = new URL(wanted); } catch { url = null; }
    if (!r.photos.has(wanted) || !url || url.protocol !== 'https:') return res.status(404).end();
    const image = await images.get(wanted);
    if (!image) return res.status(502).set('Cache-Control', 'public, max-age=60').end();
    res.set({ ETag: image.etag, 'Cache-Control': 'public, max-age=86400, immutable', 'Content-Type': image.type, 'X-Content-Type-Options': 'nosniff' }).send(image.body);
  }));
  router.get('/api/tea/prices.csv', (req, res) => {
    const snapshot = groceryPrices?.current();
    if (!snapshot) return res.status(503).type('text/plain').send('Price board is still loading, try again in a minute.');
    const r = renderSnapshot(snapshot);
    r.csv ??= Buffer.from(groceryCsv(snapshot));
    res.type('text/csv; charset=utf-8').set('Content-Disposition', 'attachment; filename="bang-gia-sieu-thi.csv"').send(r.csv);
  });
  router.get('/api/tea/farm', asyncRoute(async (req, res) => res.json(await service.farmState(token(req)))));
  router.post('/api/tea/farm/enter', json, asyncRoute(async (req, res) => res.json(await service.enterFarm(token(req)))));
  router.post('/api/tea/farm/actions', json, asyncRoute(async (req, res) => res.json(await service.farmAction(token(req), req.body))));
  router.get('/api/tea/config', asyncRoute(async (req, res) => { const ready = service.paymentReady(); res.json({ ready, menu: await service.menu(), bankTransferOnly: true, ...(ready ? { bank: service.config.bank, account: service.config.account, accountName: service.config.accountName } : {}) }); }));
  router.get('/api/tea/profile', asyncRoute(async (req, res) => res.json(await service.profile(token(req)))));
  router.put('/api/tea/profile', json, asyncRoute(async (req, res) => res.json(await service.saveProfile(token(req), req.body))));
  router.get('/api/tea/state', asyncRoute(async (req, res) => { await service.walletIdFor(token(req)); res.json(await service.publicState()); }));
  router.post('/api/tea/seats/:seatId', json, asyncRoute(async (req, res) => res.json(await service.seat(token(req), req.params.seatId))));
  router.post('/api/tea/seats/:seatId/ask', json, asyncRoute(async (req, res) => res.status(201).json(await service.askToSit(token(req), req.params.seatId))));
  router.get('/api/tea/seat-requests', asyncRoute(async (req, res) => res.json(await service.seatRequestsFor(token(req)))));
  router.post('/api/tea/seat-requests/:id/respond', json, asyncRoute(async (req, res) => res.json(await service.respondSeatRequest(token(req), req.params.id, req.body.accepted === true))));
  router.delete('/api/tea/seat', asyncRoute(async (req, res) => res.json(await service.leave(token(req)))));
  router.get('/api/tea/chat', asyncRoute(async (req, res) => res.json(await service.chats(token(req), req.query.after))));
  router.post('/api/tea/chat', json, asyncRoute(async (req, res) => res.status(201).json(await service.chat(token(req), req.body))));
  router.post('/api/tea/orders', json, asyncRoute(async (req, res) => res.status(201).json(await service.order(token(req), req.body))));
  router.get('/api/tea/order', asyncRoute(async (req, res) => res.json(await service.currentOrder(token(req)))));
  router.get('/api/tea/order/qr', asyncRoute(async (req, res) => {
    const order = (await service.currentOrder(token(req))).order;
    if (!order || order.status !== 'pending') return res.status(409).json({ error: 'No pending order.', code: 'no_pending_order' });
    let imageUrl;
    try { imageUrl = new URL(order.qrUrl); } catch { return res.status(503).json({ error: 'QR download is unavailable.', code: 'qr_unavailable' }); }
    const expectedPath = `/image/${encodeURIComponent(service.config.bank)}-${encodeURIComponent(service.config.account)}-compact2.png`;
    if (imageUrl.protocol !== 'https:' || imageUrl.hostname !== 'img.vietqr.io' || imageUrl.pathname !== expectedPath || imageUrl.searchParams.get('addInfo') !== order.code || imageUrl.searchParams.get('amount') !== String(order.price) || imageUrl.searchParams.get('accountName') !== service.config.accountName) return res.status(503).json({ error: 'QR download is unavailable.', code: 'qr_unavailable' });
    let image;
    try {
      const upstream = await fetch(imageUrl, { redirect: 'error', signal: AbortSignal.timeout(8000) });
      const length = Number(upstream.headers.get('content-length') || 0);
      if (!upstream.ok || !String(upstream.headers.get('content-type') || '').toLowerCase().startsWith('image/png') || length > 2_000_000) throw new Error('QR image unavailable');
      const reader = upstream.body?.getReader();
      if (!reader) throw new Error('QR image unavailable');
      const chunks = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > 2_000_000) {
          await reader.cancel();
          throw new Error('QR image too large');
        }
        chunks.push(Buffer.from(value));
      }
      image = Buffer.concat(chunks, total);
    } catch { return res.status(503).json({ error: 'QR download is temporarily unavailable.', code: 'qr_unavailable' }); }
    if (image.length < 8 || image.length > 2_000_000 || !image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return res.status(503).json({ error: 'QR download is temporarily unavailable.', code: 'qr_unavailable' });
    res.set({ 'Content-Type': 'image/png', 'Content-Disposition': `attachment; filename="locly-${order.code}.png"`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' });
    res.send(image);
  }));
  router.delete('/api/tea/order', asyncRoute(async (req, res) => res.json(await service.cancelOrder(token(req)))));
  router.post('/api/tea/items/consume', json, asyncRoute(async (req, res) => res.json(await service.consume(token(req), req.body))));
  // Retired card games answer clearly, for pages still running an older version.
  router.all(['/api/tea/cards', '/api/tea/cards/*', '/api/tea/card-games/*'], (req, res) => res.status(410).json({ error: 'This table game has been removed.', code: 'game_removed' }));
  router.post('/api/tea/tienlen', json, asyncRoute(async (req, res) => res.status(201).json(await service.startTienLen(token(req), req.body))));
  router.get('/api/tea/tienlen/current', asyncRoute(async (req, res) => res.json(await service.tienLenState(token(req)))));
  router.post('/api/tea/tienlen/action', json, asyncRoute(async (req, res) => res.json(await service.tienLenAction(token(req), req.body))));
  router.post('/api/tea/games', json, asyncRoute(async (req,res)=>res.status(201).json({game:await service.startTableGame(token(req),req.body)})));
  router.post('/api/tea/game-invites', json, asyncRoute(async (req, res) => res.status(201).json({ invite: await service.inviteGame(token(req), req.body) })));
  router.get('/api/tea/game-invites/current', asyncRoute(async (req, res) => res.json(await service.currentGameInvite(token(req)))));
  router.post('/api/tea/game-invites/:id/respond', json, asyncRoute(async (req, res) => res.json({ invite: await service.respondGameInvite(token(req), req.params.id, req.body.accepted === true) })));
  router.post('/api/tea/game-invites/:id/start', json, asyncRoute(async (req, res) => res.status(201).json(await service.startGameInvite(token(req), req.params.id))));
  router.delete('/api/tea/game-invites/:id', asyncRoute(async (req, res) => res.json({ invite: await service.cancelGameInvite(token(req), req.params.id) })));
  router.get('/api/tea/xiangqi/leaderboard', asyncRoute(async (req,res)=>res.json(await service.xiangqiLeaderboard(token(req)))));
  router.get('/api/tea/games/:key', asyncRoute(async (req,res)=>res.json(await service.tableGameState(token(req),req.params.key))));
  router.post('/api/tea/games/:key/action', json, asyncRoute(async (req,res)=>res.json({game:await service.tableGameAction(token(req),{...req.body,key:req.params.key})})));
  router.get('/api/tea/tv', asyncRoute(async (req, res) => res.json(await service.tvState(token(req)))));
  router.post('/api/tea/tv', json, asyncRoute(async (req, res) => res.status(201).json(await service.playTv(token(req), req.body))));
  router.delete('/api/tea/tv', asyncRoute(async (req, res) => res.json(await service.stopTv(token(req)))));
  router.post('/api/tea/tv/duration', json, asyncRoute(async (req, res) => res.json(await service.tvDuration(token(req), req.body))));
  router.get('/api/tea/lift', asyncRoute(async (req, res) => res.json(await service.liftState(token(req)))));
  router.post('/api/tea/lift', json, asyncRoute(async (req, res) => res.status(201).json({ lift: await service.startLift(token(req)) })));
  router.delete('/api/tea/lift', asyncRoute(async (req, res) => res.json(await service.quitLift(token(req)))));
  router.get('/api/tea/lift/leaderboard', asyncRoute(async (req, res) => res.json(await service.liftLeaderboard(token(req)))));
  for (const key of service.arcadeKeys || []) {
    router.get(`/api/tea/${key}`, asyncRoute(async (req, res) => res.json(await service.playState(key, token(req)))));
    router.post(`/api/tea/${key}`, json, asyncRoute(async (req, res) => res.status(201).json({ run: await service.startPlay(key, token(req), req.body) })));
    router.delete(`/api/tea/${key}`, asyncRoute(async (req, res) => res.json(await service.quitPlay(key, token(req)))));
    router.get(`/api/tea/${key}/leaderboard`, asyncRoute(async (req, res) => res.json(await service.playLeaderboard(key, token(req)))));
    router.post(`/api/tea/${key}/:id/finish`, json, asyncRoute(async (req, res) => res.json({ result: await service.finishPlay(key, token(req), req.params.id, req.body) })));
  }
  router.get('/api/tea/fights/current', asyncRoute(async (req, res) => res.json(await service.fightState(token(req)))));
  router.post('/api/tea/fights', json, asyncRoute(async (req, res) => res.status(201).json({ fight: await service.challengeFight(token(req), req.body.opponentId) })));
  router.post('/api/tea/fights/:id/respond', json, asyncRoute(async (req, res) => res.json({ fight: await service.respondFight(token(req), req.params.id, req.body.accepted === true) })));
  router.post('/api/tea/fights/:id/hit', json, asyncRoute(async (req, res) => res.json({ fight: await service.hitFight(token(req), req.params.id, req.body, req.get('X-Tea-Socket-ID')) })));
  router.post('/api/tea/fights/:id/quit', json, asyncRoute(async (req, res) => res.json({ fight: await service.forfeitFight(token(req), req.params.id) })));

  router.get('/tra-da/admin', adminOnly, asyncRoute(async (req, res) => {
    const [rows, prices] = await Promise.all([service.adminOrders(), service.menu()]); const key = csrf(req);
    const tv = service.adminTv().video;
    const tvCard = `<section class="card"><h2>Café TV</h2>${tv ? `<p>${esc(tv.title || tv.videoId)} · by ${esc(tv.byName)} · <a href="https://www.youtube.com/watch?v=${encodeURIComponent(tv.videoId)}" target="_blank" rel="noopener noreferrer">open on YouTube</a></p><form method="post" action="/tra-da/admin/tv/stop"><input type="hidden" name="csrf" value="${key}"><button>Turn the TV off</button></form>` : '<p class="muted">The TV is off.</p>'}</section>`;
    const cards = rows.map(row => `<article class="card"><strong>${esc(row.kind === 'tea' ? 'Iced tea' : 'Snack plate')}</strong> · <span class="${row.status === 'paid' ? 'paid' : ''}">${esc(row.status)}</span><p>${esc(row.code)} · ${Number(row.price).toLocaleString('vi-VN')}đ · received ${Number(row.paidAmount).toLocaleString('vi-VN')}đ</p><p class="muted">${esc(row.createdAt)} · wallet ${esc(row.walletId)}</p>${row.status === 'paid' ? `<form method="post" action="/tra-da/admin/orders/${encodeURIComponent(row.id)}/redeliver"><input type="hidden" name="csrf" value="${key}"><button>Send waiter again</button></form>` : ''}</article>`).join('') || '<div class="card">No café orders yet.</div>';
    res.send(page(`<p><a href="/tra-da">← Café</a> · <a href="/xin-tien/admin">Wallet admin</a></p><h1>Pixel Tea Café</h1><section class="card"><h2>Prices for new orders</h2><form method="post" action="/tra-da/admin/prices"><input type="hidden" name="csrf" value="${key}">${Object.entries(MENU).map(([kind,item])=>`<label>${esc(item.en)} <input name="${kind}" type="number" min="1000" max="1000000" step="1" value="${esc(prices[kind])}"></label>`).join(' ')} <button>Save</button></form></section>${tvCard}<div class="grid">${cards}</div>`));
  }));
  router.post('/tra-da/admin/prices', adminOnly, express.urlencoded({ extended: false, limit: '8kb' }), checkCsrf, asyncRoute(async (req, res) => { await service.updatePrices(req.body); res.redirect('/tra-da/admin'); }));
  router.post('/tra-da/admin/orders/:id/redeliver', adminOnly, express.urlencoded({ extended: false, limit: '8kb' }), checkCsrf, asyncRoute(async (req, res) => { await service.redeliver(req.params.id); res.redirect('/tra-da/admin'); }));

  router.post('/tra-da/admin/tv/stop', adminOnly, express.urlencoded({ extended: false, limit: '8kb' }), checkCsrf, asyncRoute(async (req, res) => { service.adminStopTv(); res.redirect('/tra-da/admin'); }));

  router.use((error, req, res, next) => {
    if (error instanceof TeaError || error.farmError || error.tableGameError || error.tienLenError || error.brawlError || error.liftError || error.arcadeError || error.tvError) return res.status(error.status).json({ error: error.message, code: error.code });
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.', code: 'bad_json' });
    console.error('Tea café operation failed:', error.code || error.name);
    res.status(503).json({ error: 'The café connection is taking a break. Please try again.', code: 'storage_error' });
  });
  return router;
}

function attachTeaSockets(io, service) {
  service.attachIO(io);
  io.use(async (socket, next) => {
    try { socket.data.tea = await service.connect(socket.handshake.auth?.token, socket); next(); }
    catch (error) { next(new Error(error.code || 'unauthorized')); }
  });
  io.on('connection', socket => {
    socket.emit('tea:ready', socket.data.tea);
    socket.broadcast.emit('tea:state-request');
    socket.on('tea:move', input => service.move(socket.data.walletId, input, socket.id));
    socket.on('tea:fight-input', (input, acknowledge) => {
      try {
        const fight = service.fightInput(socket.data.walletId, socket.id, input);
        if (typeof acknowledge === 'function') acknowledge({ ok: true, fight });
      } catch (error) {
        const payload = { ok: false, error: error.message, code: error.code || 'fight_unavailable' };
        if (typeof acknowledge === 'function') acknowledge(payload);
        else if (error.report !== false) socket.emit('tea:fight-error', payload);
      }
    });
    socket.on('tea:lift-vote', (input, acknowledge) => {
      try {
        const lift = service.voteLift(socket.data.walletId, socket.id, input);
        if (typeof acknowledge === 'function') acknowledge({ ok: true, lift });
      } catch (error) {
        if (typeof acknowledge === 'function') acknowledge({ ok: false, error: error.message, code: error.code || 'lift_unavailable' });
      }
    });
    for (const key of service.arcadeKeys || []) socket.on(`tea:${key}-input`, (input, acknowledge) => {
      try { service.playInput(key, socket.data.walletId, socket.id, input); if (typeof acknowledge === 'function') acknowledge({ ok: true }); }
      catch (error) { if (typeof acknowledge === 'function') acknowledge({ ok: false, error: error.message, code: error.code || 'arcade_unavailable' }); }
    });
    socket.on('disconnect', () => service.disconnect(socket.data.walletId, socket.id));
  });
}

module.exports = { createTeaRouter, attachTeaSockets };
