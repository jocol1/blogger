const express = require('express');
const path = require('node:path');
const multer = require('multer');
const { LenError } = require('./images');

function createLenRouter(service) {
  const router = express.Router();
  const assets = path.join(__dirname, '../../public/len');
  const three = path.dirname(require.resolve('three'));
  router.get('/assets/len/three.js', (req,res) => res.sendFile(path.join(three,'three.module.min.js')));
  for (const file of ['loaders/GLTFLoader.js','utils/BufferGeometryUtils.js','controls/OrbitControls.js','exporters/GLTFExporter.js','utils/TextureUtils.js']) {
    router.get('/assets/len/' + file, (req,res) => res.sendFile(path.resolve(three,'../examples/jsm',file)));
  }
  router.use('/assets/len', express.static(assets, { index: false }));
  router.get(['/len', '/len/tao', '/len/kham-pha', '/len/mau', '/len/don-hang', '/len/don/:code', '/len/xuong', '/len/admin'], (req, res) => {
    res.set({
      'Cache-Control': 'no-cache', 'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'self'; script-src 'self' 'sha256-LbojKX+8t1Cp7M2WpLjijJGo2jOfKSlkJTq61m+VNko='; img-src 'self' blob: data: https://img.vietqr.io; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    }).sendFile(path.join(assets, 'index.html'));
  });

  const api = express.Router();
  const upload = multer({ storage: multer.memoryStorage(), limits: { files: 1, fileSize: 8 * 1024 * 1024, fields: 8, fieldSize: 2048 } }).single('image');
  const limits = new Map();
  const limit = (group, max) => (req, res, next) => {
    const now = Date.now();
    const key = group + req.ip;
    if (limits.size > 5000) for (const [k, row] of limits) if (row.until <= now) limits.delete(k);
    let row = limits.get(key);
    if (!row || row.until <= now) {
      row = { count: 0, until: now + 3600000 };
      limits.set(key, row);
    }
    if (++row.count > max) return next(new LenError('Quá nhiều yêu cầu. Vui lòng thử lại sau.', 429));
    next();
  };
  api.use((req, res, next) => {
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    req.uid = req.session.lenUser;
    req.admin = req.session.user === 'admin';
    if (req.method !== 'GET' && req.get('X-Len') !== '1') return res.sendStatus(403);
    next();
  }, express.json({ limit: '8kb' }));
  const run = fn => (req, res, next) => Promise.resolve().then(() => fn(req, res))
    .then(data => { if (!res.headersSent) res.json(data ?? { ok: true }); }).catch(next);
  const auth = (req, res, next) => req.uid || req.admin ? next() : next(new LenError('Hãy đăng nhập.', 401));
  const admin = (req, res, next) => req.admin ? next() : next(new LenError('Cần quyền quản trị.', 403));
  const loopback = req => ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
    && ['localhost','127.0.0.1','[::1]'].includes(req.hostname) && !req.get('X-Forwarded-For');
  api.get('/info', run(req => service.info(req.uid, req.admin, loopback(req))));
  api.post('/view', (req,res,next) => loopback(req) ? next() : res.sendStatus(403),
    limit('view', 60), upload, run(async (req,res) => {
      res.type('image/webp').send(await service.localView(req.body, req.file?.buffer));
    }));
  api.post('/preview', (req,res,next) => loopback(req) ? next() : res.sendStatus(403),
    limit('preview', 15), upload, run(async (req,res) => {
      res.type('image/webp').send(await service.localPreview(req.body, req.file?.buffer));
    }));
  api.post('/imports', auth, limit('import', 15), upload, run(req =>
    service.importDesign(req.uid, req.body, req.file?.buffer)));
  api.post('/auth', limit('auth', 20), run(async req => {
    const uid = await service.auth(req.body, req.body.register === true);
    if (!uid) return { missing: true };
    await new Promise((resolve, reject) => req.session.regenerate(e => e ? reject(e) : resolve()));
    req.session.lenUser = uid;
    req.session.cookie.maxAge = 30 * 24 * 60 * 60 * 1000;
  }));
  api.post('/logout', run(async req => {
    await new Promise((resolve, reject) => req.session.destroy(e => e ? reject(e) : resolve()));
  }));
  api.get('/designs', auth, run(req => service.designs(req.uid)));
  api.post('/designs', auth, limit('ai', 15), upload, run(req => service.createDesign(req.uid, req.body, req.file?.buffer)));
  api.get('/images/:field(private|proof|order)/:code', auth, run(async (req, res) => {
    const image = await service.image(req.uid, req.params.code, req.admin, req.params.field);
    res.type('image/webp').send(image);
  }));
  api.post('/apply', auth, run(req => service.apply(req.uid, req.body)));
  api.get('/admin', admin, run(() => service.dashboard()));
  api.post('/review', admin, run(req => service.review(req.body.uid, req.body.decision)));
  api.post('/buy', auth, limit('buy', 30), run(req => service.buy(req.uid, req.body.count)));
  api.get('/orders', auth, run(req => service.orders(req.uid, req.query.workshop === '1')));
  api.post('/orders', auth, limit('order', 30), run(async req => ({ id: await service.createOrder(req.uid, req.body) })));
  api.get('/orders/:code', auth, run(req => service.detail(req.uid, req.params.code, req.admin)));
  api.post('/orders/:code', auth, limit('actions', 150), upload, run(req =>
    service.act(req.uid, req.admin, req.params.code, req.body, req.file?.buffer)));
  api.use((err, req, res, next) => {
    if (err instanceof LenError) return res.status(err.status).json({ error: err.message });
    if (err instanceof multer.MulterError || err.status === 413) return res.status(413).json({ error: 'Ảnh tối đa 8 MB và nội dung cần ngắn hơn.' });
    if (err.status === 400) return res.status(400).json({ error: 'Dữ liệu không hợp lệ.' });
    console.error('Len:', err.name, err.code || '');
    res.status(500).json({ error: 'Chưa xử lý được. Vui lòng thử lại.' });
  });
  router.use('/api/len', api);
  return router;
}
module.exports = { createLenRouter };
