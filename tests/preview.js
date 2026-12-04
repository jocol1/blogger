// Explicit, loopback-only UI test fixture. Never mounted by server.js.
const express = require('express');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const session = require('express-session');
const { createDonationRouter } = require('../features/donations/routes');
const { createChatRouter } = require('../features/chat/routes');
const { createPartyRouter } = require('../features/party/routes');
const { createTeaService } = require('../features/tea/service');
const { createTeaRouter, attachTeaSockets } = require('../features/tea/routes');
const { createCotuongRouter } = require('../features/cotuong/routes');
const { createGroceryPrices } = require('../features/tea/grocery-prices');
const { Server: SocketServer } = require('socket.io');
const { MemoryFirestore } = require('./helpers/memory-firestore');
if (process.env.NODE_ENV === 'production') throw new Error('Do not run the UI fixture in production.');
const db = new MemoryFirestore();
const imageFiles = new Map();
const bucket = { async getMetadata() { return [{ name: 'local-chat-preview' }]; }, file(name) { return { async save(buffer, options) { imageFiles.set(name, { buffer: Buffer.from(buffer), options }); }, async download() { const item = imageFiles.get(name); if (!item) throw new Error('not found'); return [Buffer.from(item.buffer)]; }, async delete() { imageFiles.delete(name); } }; } };
const config = { bank: 'MB', account: '0000000000', accountName: 'TEST ONLY - KHONG CHUYEN TIEN', webhookKey: 'local-preview-only' };
const app = express();
const server = http.createServer(app);
const io = new SocketServer(server, { maxHttpBufferSize: 32 * 1024 });
app.use(session({ secret: 'local-preview-session-secret', resave: false, saveUninitialized: false }));
let offline = false;
app.post('/__test/offline', express.json(), (req, res) => { offline = req.body.offline === true; res.json({ offline }); });
app.use('/api/donations', (req, res, next) => offline ? res.status(503).json({ error: 'Mất kết nối thử nghiệm.' }) : next());
app.get(['/an-xin', '/tra-tien', '/xin-tien'], (req, res) => {
  const html = fs.readFileSync(path.join(__dirname, '../public/an-xin/index.html'), 'utf8');
  res.send(html.replace('<body>', '<body><div class="notice" role="note">BẢN KIỂM THỬ CỤC BỘ · KHÔNG CHUYỂN TIỀN · DỮ LIỆU GIẢ LẬP</div>'));
});
let teaClockOffset = 0;
app.post('/__test/tea/advance', express.json(), (req, res) => {
  if (!Number.isInteger(req.body.ms) || req.body.ms < 0 || req.body.ms > 86_400_000) return res.sendStatus(400);
  teaClockOffset += req.body.ms; res.json({ advanced: req.body.ms });
});
// The TV's title lookup is faked so UI tests do not depend on YouTube.
const teaService = createTeaService({ db, config, now: () => Date.now() + teaClockOffset, youtube: async id => ({ title: 'Video thử ' + id }) });
attachTeaSockets(io, teaService);
// Price board: fixed fake supermarket data so UI tests stay offline. TEA_PRICES_LIVE=1 asks the real supermarkets instead.
const fakePrices = (extra, skip = '') => async keyword => {
  const names = { 'trứng gà': ['Trứng gà tươi hộp 10 quả', 'Hộp'], 'ba rọi heo': ['Ba rọi heo', 'Kg'], 'ức gà': ['Ức gà phi lê 500g', 'Gói'], 'cà rốt': ['Cà rốt', '1 KG'], 'khoai tây': ['Khoai tây', 'Kg'], 'cà chua': ['Cà chua', 'Kg'], 'đường': ['Đường tinh luyện 1kg', 'Gói'], 'muối tinh': ['Muối tinh 1kg', 'Gói'], 'nước mắm': ['Nước mắm Nhất vị 500ml', 'Chai'], 'sữa tươi 1l': ['Sữa tươi tiệt trùng hộp 1 lít', 'Hộp'], 'dầu ăn': ['Dầu ăn thực vật 1 lít', 'Chai'] };
  const hit = names[keyword]; if (!hit || keyword === skip) return [];
  return [{ name: hit[0], uom: hit[1], price: (hit[0].length * 700 % 40000) + 9000 + extra, listPrice: extra ? 0 : Math.round(((hit[0].length * 700 % 40000) + 9000) * 1.22), inStock: keyword !== 'cà rốt' || !extra, url: 'https://winmart.vn/products/' + encodeURIComponent(hit[0]) }];
};
// A yesterday snapshot is saved first so the board shows the day-over-day arrows; the store lives in memory.
let savedPrices = null;
const priceStore = { load: async () => savedPrices, save: async data => { savedPrices = data; } };
const groceryPrices = createGroceryPrices(process.env.TEA_PRICES_LIVE === '1' ? { store: priceStore } : { delayMs: 0, store: priceStore, fetchers: { winmart: fakePrices(0, 'muối tinh'), coop: fakePrices(1500) } });
if (process.env.TEA_PRICES_LIVE !== '1') createGroceryPrices({ now: () => Date.now() - 86_400_000, delayMs: 0, store: priceStore, log: {}, fetchers: { winmart: fakePrices(600, 'muối tinh'), coop: fakePrices(1900) } }).getPrices().then(() => groceryPrices.start());
app.use(createTeaRouter({ service: teaService, groceryPrices, isAdmin: req => req.session.user === 'admin' }));
app.use(createCotuongRouter());
app.use(createDonationRouter({ db, config, teaService }));
app.use(createChatRouter({ db, bucket, isAdmin: req => req.session.user === 'admin', authenticateAdmin: password => password === 'local-admin' }));
app.use(createPartyRouter({ db, secret: 'local-party-secret', isAdmin: req => req.session.user === 'admin', authenticateAdmin: password => password === 'local-admin' }));
server.listen(3101, '127.0.0.1', () => console.log('UI test fixture: http://127.0.0.1:3101/tra-da (fake data only)'));
