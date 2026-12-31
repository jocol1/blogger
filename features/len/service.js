const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { qrUrl } = require('../donations/service');
const { createStore } = require('./store');
const { compact, editPhoto, LenError } = require('./images');
const { installed, renderLocal, renderView, viewNames, expressionNames } = require('./local');

const samples = { hero: 'Búp bê và Corgi', couple: 'Búp bê đôi', key: 'Móc khóa thỏ dâu', cat: 'Mèo mướp' };
const kinds = ['Búp bê', 'Búp bê đôi', 'Người và thú cưng', 'Thú cưng', 'Móc khóa'];
const packs = { 1: 5000, 5: 20000, 15: 50000 };
const id = prefix => prefix + crypto.randomBytes(6).toString('hex').toUpperCase();
async function drawLocally(draw, side) {
  try {
    return await compact(await draw(), side);
  } catch (error) {
    if (error instanceof LenError) throw error;
    console.error('Len local inference failed:', error.code, error.signal);
    throw new LenError('AI trên máy chưa tạo được ảnh len. Hãy thử lại khi máy rảnh hơn.', 503);
  }
}
function check(condition, message = 'Bạn không có quyền thực hiện thao tác này.', status = 403) {
  if (!condition) throw new LenError(message, status);
}
function clean(value, max, min = 0) {
  const s = typeof value === 'string' ? value.trim() : '';
  check(s.length >= min && s.length <= max, 'Nội dung cần từ ' + min + ' đến ' + max + ' ký tự.', 400);
  return s;
}
function number(value, min, max) {
  const n = Number(value);
  check(Number.isSafeInteger(n) && n >= min && n <= max, 'Giá trị không hợp lệ.', 400);
  return n;
}
function sizeOf(value) {
  check([10,15,20,30].includes(Number(value)), 'Kích thước không hợp lệ.', 400);
  return Number(value);
}
const valid = value => typeof value === 'string' && /^[A-Z0-9]{13,16}$/.test(value);
const newest = rows => rows.sort((a,b) => b.created - a.created);
const picture = (tx, key, data) => tx.set('pictures', { id: key, data: data.toString('base64') });

function createLenService({ db, config = {}, file, env = process.env, generate = editPhoto, now = Date.now } = {}) {
  const store = createStore(db, file);
  const key = env.LEN_OPENAI_API_KEY || env.OPENAI_API_KEY;
  const model = env.LEN_IMAGE_MODEL || 'gpt-image-2';
  const local = !db && env.NODE_ENV !== 'production';
  const localAI = local && env.LEN_LOCAL_AI !== 'false' && installed();
  const live = Boolean(db && env.LEN_PAYMENTS === 'true' && /^[A-Za-z0-9]+$/.test(config.bank)
    && /^\d+$/.test(config.account) && config.accountName && config.webhookKey);
  const rate = number(env.LEN_COMMISSION_PERCENT ?? 15, 0, 100);
  const free = number(env.LEN_FREE_CREDITS ?? 1, 0, 100);
  const getUser = async uid => {
    const user = uid && await store.get('users', uid);
    check(user, 'Đăng nhập để tiếp tục.', 401);
    return user;
  };
  const invoice = row => live && row.status === 'waiting' ? {
    account: config.account, bank: config.bank, name: config.accountName, code: row.id,
    amount: row.amount, qr: qrUrl(config, row.id, row.amount)
  } : null;
  function visible(order, user, admin) {
    return admin || user && (order.owner === user.id || order.maker === user.id ||
      (order.status === 'open' && user.maker?.status === 'approved'));
  }
  function view(order, user, admin) {
    check(visible(order, user, admin));
    const { owner, maker, delivery, offers, payoutRef, refundRef, receipt, ...row } = order;
    const mine = owner === user?.id;
    const assigned = maker === user?.id;
    // Rivals see how the bidding stands, never who bid what.
    const bids = order.status === 'open' && offers.length ? { count: offers.length,
      low: Math.min(...offers.map(q => q.price)), fast: Math.min(...offers.map(q => q.days)) } : undefined;
    return { ...row, mine, assigned, bids,
      offers: admin ? offers : (mine ? offers : offers.filter(q => q.uid === user?.id))
        .map(({uid, ...offer}) => offer),
      ...(admin ? { payoutRef, refundRef, receipt } : {}),
      delivery: admin || mine || (assigned && order.paidAt) ? delivery : undefined,
      payment: mine ? invoice(order) : null };
  }
  async function recordDesign(uid, data, kind, input, ticket) {
    const design = { id: id('D'), owner: uid, created: now(), kind, size: sizeOf(input.size), note: clean(input.note, 350) };
    return store.run(async tx => {
      const user = await tx.get('users', uid);
      if (ticket) {
        check(user.busy?.id === ticket, 'Lượt tạo đã hết hạn.', 409);
        user.busy = null;
        user.credits--;
        tx.set('users', user);
      }
      picture(tx, design.id, data);
      tx.set('designs', design);
      return design;
    });
  }
  return {
    async info(uid, admin, loopback = false) {
      const user = uid && await store.get('users', uid);
      return { ai: Boolean(key), localAI: loopback && localAI, live, local, rate, free, packs, kinds, samples, admin,
        expressions: loopback && localAI ? expressionNames : [],
        user: user ? { name: user.name, credits: user.credits, maker: user.maker } : null };
    },
    async auth(input, register) {
      check(db || local, 'Chưa kết nối cơ sở dữ liệu.', 503);
      const name = clean(input.name, 32, 3).normalize('NFC').replace(/\s+/g, ' ');
      // "Lộc Len" and "loclen" are the same account, so accents and spaces never lock anyone out.
      const plain = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\s]/g, '').replace(/đ/g, 'd');
      check(/^[a-z0-9._-]{3,}$/.test(plain), 'Tên cần ít nhất 3 chữ cái hoặc số.', 400);
      const password = input.password;
      check(typeof password === 'string' && password.length >= 8 && Buffer.byteLength(password) <= 72, 'Mật khẩu từ 8 ký tự, tối đa 72 byte.', 400);
      const uid = 'u_' + plain;
      if (register) {
        const hash = await bcrypt.hash(password, 12);
        await store.run(async tx => {
          check(!await tx.get('users', uid), 'Tên này đã có người dùng. Hãy chọn tên khác.', 409);
          tx.set('users', { id: uid, name, hash, credits: free, created: now() });
        });
      } else {
        const user = await store.get('users', uid);
        if (!user) return null;
        check(await bcrypt.compare(password, user.hash), 'Tên này đã có tài khoản nhưng mật khẩu chưa đúng.', 401);
      }
      return uid;
    },
    async localPreview(input, buffer) {
      check(localAI, 'Chưa cài mô hình trên máy này.', 503);
      check(kinds.includes(input.kind) && buffer, 'Chọn kiểu và ảnh để tạo mẫu.', 400);
      const size = sizeOf(input.size);
      const note = clean(input.note, 350);
      const photo = await compact(buffer);
      return drawLocally(() => renderLocal({photo, size, kind:input.kind, note, expression:input.expression}));
    },
    async localView(input, buffer) {
      check(localAI, 'Chưa cài mô hình trên máy này.', 503);
      check(viewNames.includes(input.view), 'Trang này là bản cũ. Hãy tải lại trang rồi tạo lại mẫu.', 400);
      check(kinds.includes(input.kind) && buffer, 'Chọn góc nhìn và ảnh len để tạo.', 400);
      const photo = await compact(buffer);
      return drawLocally(() => renderView({photo, kind:input.kind, view:input.view}), 1536);
    },
    async importDesign(uid, input, buffer) {
      await getUser(uid);
      check(kinds.includes(input.kind) && buffer, 'Chọn kiểu và ảnh mẫu len đã tạo.', 400);
      return recordDesign(uid, await compact(buffer, 1536), input.kind, input);
    },
    async createDesign(uid, input, buffer) {
      await getUser(uid);
      check(key, 'Tính năng AI chưa được cấu hình.', 503);
      check(kinds.includes(input.kind) && buffer, 'Chọn kiểu và ảnh để tạo mẫu.', 400);
      const size = sizeOf(input.size);
      const note = clean(input.note, 350);
      const photo = await compact(buffer);
      const ticket = id('G');
      await store.run(async tx => {
        const user = await tx.get('users', uid);
        check(user.credits > 0, 'Bạn đã hết lượt tạo ảnh.', 409);
        check(!user.busy || user.busy.until < now(), 'Đang tạo một mẫu khác.', 409);
        user.busy = { id: ticket, until: now() + 180000 };
        tx.set('users', user);
      });
      try {
        const image = await generate({ photo, key, model, size, note, kind: input.kind });
        return await recordDesign(uid, await compact(image), input.kind, input, ticket);
      } catch (error) {
        await store.run(async tx => {
          const user = await tx.get('users', uid);
          if (user.busy?.id === ticket) tx.set('users', { ...user, busy: null });
        });
        throw new LenError('Chưa tạo được ảnh. Bạn vẫn giữ nguyên lượt, hãy thử lại sau.', 502);
      }
    },
    async designs(uid) {
      await getUser(uid);
      return newest(await store.list('designs', 'owner', uid));
    },
    async apply(uid, input) {
      await getUser(uid);
      const maker = { name: clean(input.name, 50, 2), bio: clean(input.bio, 350, 10),
        contact: clean(input.contact, 100, 6), status: 'pending' };
      await store.run(async tx => {
        const user = await tx.get('users', uid);
        check(!user.maker || user.maker.status === 'rejected', 'Đã có hồ sơ.', 409);
        tx.set('users', { ...user, maker, makerStatus: maker.status });
      });
    },
    async review(uid, decision) {
      check(/^u_[a-z0-9._-]{3,32}$/.test(uid) && ['approved', 'rejected'].includes(decision));
      await store.run(async tx => {
        const user = await tx.get('users', uid);
        check(user?.maker?.status === 'pending', 'Hồ sơ đã được xử lý.', 409);
        user.maker.status = user.makerStatus = decision;
        tx.set('users', user);
      });
    },
    async dashboard() {
      const groups = await Promise.all(['pending','approved','rejected'].map(s => store.list('users','makerStatus',s)));
      const makers = groups.flat().map(u => ({ id: u.id, ...u.maker }));
      return { makers, orders: newest(await store.list('orders')), purchases: newest(await store.list('packs', 'status', 'paid')) };
    },
    async createOrder(uid, input) {
      await getUser(uid);
      const design = input.design;
      const sample = typeof design === 'string' && Object.hasOwn(samples, design);
      const order = { id: id('LENO'), created: now(), owner: uid, size: sizeOf(input.size),
        note: clean(input.note, 350), offers: [], rate, status: 'open' };
      check(sample || valid(design), 'Chọn mẫu đã lưu.', 400);
      return store.run(async tx => {
        const row = !sample && await tx.get('designs', design);
        check(sample || row?.owner === uid);
        order.kind = sample ? samples[design] : row.kind;
        order.design = design;
        tx.set('orders', order);
        return order.id;
      });
    },
    async orders(uid, workshop) {
      const user = await getUser(uid);
      if (workshop) check(user.maker?.status === 'approved');
      const rows = workshop ? [...await store.list('orders', 'status', 'open'), ...await store.list('orders', 'maker', uid)]
        .filter(o => o.owner !== uid && o.status !== 'cancelled') : await store.list('orders', 'owner', uid);
      return newest(rows).map(row => view(row, user, false));
    },
    async detail(uid, code, admin) {
      check(valid(code));
      const row = await store.get('orders', code);
      check(row, 'Không tìm thấy đơn.', 404);
      const result = view(row, uid && await store.get('users', uid), admin);
      if (admin && row.maker) result.contact = (await store.get('users', row.maker))?.maker?.contact;
      return result;
    },
    async image(uid, code, admin, field) {
      check(valid(code));
      let imageId = code;
      if (field === 'private') {
        const design = await store.get('designs', code);
        check(uid && design?.owner === uid);
      } else {
        const row = await this.detail(uid, code, admin);
        imageId = field === 'proof' ? row.proof : row.design;
        check(imageId && valid(imageId));
      }
      const photo = await store.get('pictures', imageId);
      check(photo, 'Không tìm thấy ảnh.', 404);
      return Buffer.from(photo.data, 'base64');
    },
    async act(uid, admin, code, input, buffer) {
      check(valid(code));
      const action = input.action;
      const proof = action === 'proof' && buffer ? await compact(buffer) : null;
      return store.run(async tx => {
        const order = await tx.get('orders', code);
        check(order, 'Không tìm thấy đơn.', 404);
        const mine = uid === order.owner;
        const assigned = uid && uid === order.maker;
        const at = (...states) => check(states.includes(order.status), 'Trạng thái đơn đã thay đổi, hãy tải lại.', 409);
        switch (action) {
          case 'quote': {
            at('open');
            const user = uid && await tx.get('users', uid);
            check(!mine && user?.maker?.status === 'approved');
            const price = number(input.price, 1000, 50000000);
            const fee = Math.round(price * order.rate / 100);
            const quote = { id: id('Q'), uid, name: user.maker.name, bio: user.maker.bio,
              price, fee, net: price - fee, days: number(input.days, 1, 180),
              strength: clean(input.strength, 300, 10), at: now(), note: clean(input.note, 250) };
            order.offers = order.offers.filter(q => q.uid !== uid);
            check(order.offers.length < 50, 'Đơn đã đủ báo giá.', 409);
            order.offers.push(quote);
            break;
          }
          case 'withdraw':
            at('open'); check(order.offers.some(q => q.uid === uid));
            order.offers = order.offers.filter(q => q.uid !== uid); break;
          case 'choose': {
            check(mine);
            at('open');
            const q = order.offers.find(q => q.id === input.quote);
            check(q, 'Báo giá đã thay đổi. Hãy xem lại.', 409);
            order.delivery = clean(input.delivery, 350, 12);
            Object.assign(order, { maker: q.uid, selected: q.id, amount: q.price, fee: q.fee, net: q.net, status: 'waiting' });
            break;
          }
          case 'cancel':
            check(mine); at('open','waiting'); order.status = 'cancelled'; break;
          case 'demo':
            check(admin && local); at('waiting');
            Object.assign(order, { status: 'making', paidAt: now(), demo: true }); break;
          case 'chat': {
            check(mine || assigned || admin);
            at('making','review','ready','shipped','disputed');
            const author = admin ? 'Tiệm' : mine ? 'Khách' : 'Thợ';
            order.messages ||= [];
            check(order.messages.length < 150, 'Đã đạt giới hạn 150 tin nhắn cho đơn này.', 409);
            order.messages.push({ author, text: clean(input.text, 500, 1), at: now() });
            break;
          }
          case 'proof':
            check(assigned); at('making'); check(proof, 'Thiếu ảnh thành phẩm.', 400);
            order.proof = 'P' + code.slice(4);
            picture(tx, order.proof, proof);
            order.status = 'review'; break;
          case 'revise':
            check(mine); at('review'); order.revision = clean(input.note, 250, 2); order.status = 'making'; break;
          case 'approve':
            check(mine); at('review'); order.status = 'ready'; break;
          case 'ship':
            check(assigned); at('ready'); order.tracking = clean(input.tracking, 100, 3); order.status = 'shipped'; break;
          case 'complete':
            check(mine); at('shipped'); order.status = 'done'; order.completedAt = now(); break;
          case 'dispute':
            check(mine); at('making','review','ready','shipped');
            order.issue = clean(input.note, 350, 3); order.previous = order.status; order.status = 'disputed'; break;
          case 'resume':
            check(admin); at('disputed'); order.status = order.previous; break;
          case 'refund':
            check(admin); at('disputed'); order.refundRef = clean(input.reference, 80, 3); order.status = 'refunded'; break;
          case 'settle':
            check(admin); at('done'); order.payoutRef = clean(input.reference, 80, 3); order.status = 'settled'; break;
          default: throw new LenError('Thao tác không hợp lệ.');
        }
        tx.set('orders', order);
      });
    },
    async buy(uid, count) {
      await getUser(uid);
      check(live && key && ['string','number'].includes(typeof count) && Object.hasOwn(packs, count), 'Chưa mở bán lượt.', 409);
      const row = { id: id('LENI'), owner: uid, count: Number(count), amount: packs[count], status: 'waiting', created: now() };
      await store.run(async tx => tx.set('packs', row));
      return invoice(row);
    },
    paymentCodes(payload) {
      const text = [payload.code, payload.content].join(' ').toUpperCase();
      return [...new Set(text.match(/\bLEN[OI][A-F0-9]{12}\b/g) || [])];
    },
    // Called within the existing SePay receipt transaction, after account and direction checks.
    async receive(tx, code, payload) {
      if (!live) return 'len_disabled';
      const pack = code.startsWith('LENI');
      const ref = db.collection(pack ? 'len_packs' : 'len_orders').doc(code);
      const row = (await tx.get(ref)).data();
      if (!row || row.status !== 'waiting' || row.amount !== payload.transferAmount) return 'len_review';
      if (pack) {
        const customer = db.collection('len_users').doc(row.owner);
        const user = (await tx.get(customer)).data();
        tx.update(customer, { credits: user.credits + row.count });
      }
      tx.update(ref, { paidAt: now(), receipt: payload.id, status: pack ? 'paid' : 'making' });
      return pack ? 'len_credits' : 'len_order';
    }
  };
}
module.exports = { createLenService };
