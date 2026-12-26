const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '../public/tea/index.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '../public/tea/style.css'), 'utf8');
const js = fs.readFileSync(path.join(__dirname, '../public/tea/app.js'), 'utf8');

test('pixel café exposes bilingual character, menu, table chat and card controls', () => {
  for (const marker of ['cafe-canvas','profile-dialog','wallet-dialog','qr-dialog','chat-form','tl-start','Iced tea','Trà đá']) assert.match(`${html}${js}`, new RegExp(marker));
  assert.match(html, /Hiện chỉ nhận chuyển khoản ngân hàng Việt Nam/); assert.match(html, /socket\.io\/socket\.io\.min\.js/);
});

test('a first visit is in Vietnamese; English only for someone who has it saved', () => {
  const farm = fs.readFileSync(path.join(__dirname, '../public/tea/farm.js'), 'utf8');
  for (const [source, key] of [[js, 'LOCALE_KEY'], [farm, 'LANGUAGE']]) assert.ok(source.includes(`locale = localStorage.getItem(${key}) === 'en' ? 'en' : 'vi';`), key);
  assert.match(html, /<html lang="vi">/);
  assert.match(fs.readFileSync(path.join(__dirname, '../public/tea/farm.html'), 'utf8'), /<html lang="vi">/);
});

test('every element the café scripts look up by id is on the page or made by a script', () => {
  const dir = path.join(__dirname, '../public/tea'), scripts = fs.readdirSync(dir).filter(name => name.endsWith('.js')).map(name => fs.readFileSync(path.join(dir, name), 'utf8')).join('\n');
  for (const name of ['app.js', 'games-ui.js', 'game-invite.js', 'tienlen-ui.js', 'hub-ui.js']) {
    for (const [, id] of fs.readFileSync(path.join(dir, name), 'utf8').matchAll(/\$\$?\('#([a-z0-9-]+)/g)) {
      assert.ok(html.includes(`id="${id}"`) || new RegExp(`id ?= ?\\\\?['"]${id}\\b`).test(scripts), `${name} looks up #${id}`);
    }
  }
});

test('café draws in 3D from a same-origin Three.js and falls back to the pixel scene', () => {
  const scripts = [...html.matchAll(/<script src="([^"?]+)/g)].map(match => match[1]);
  const three = scripts.indexOf('/assets/tea/vendor/three.min.js'), scene = scripts.indexOf('/assets/tea/scene3d.js'), app = scripts.indexOf('/assets/tea/app.js');
  assert.ok(three >= 0 && three < scene && scene < app, 'three.min.js, then scene3d.js, then app.js');
  assert.match(js, /use3D = Boolean\(window\.TeaScene3D\?\.init\(canvas\)\)/); assert.match(js, /ctx = use3D \? null : canvas\.getContext\('2d'\)/);
  const scene3d = fs.readFileSync(path.join(__dirname, '../public/tea/scene3d.js'), 'utf8');
  assert.match(scene3d, /name\.textContent=guest\.nickname/); assert.doesNotMatch(scene3d, /innerHTML/);
});

test('tea client keeps wallet authentication out of URLs and renders chat as text', () => {
  assert.match(js, /'X-Wallet-Token': token/); assert.match(js, /socket=io\(\{auth:\{token,teaNetwork:1,teaStones:2\}\}\)/); assert.match(js, /text\.textContent=message\.text/);
  assert.doesNotMatch(js, /[?&]token=/);
});

test('mobile café follows the player view and keeps the activity panel usable', () => {
  assert.match(css, /@media\(max-width:900px\)/); assert.match(css, /position:fixed/); assert.match(css, /touch-action:none/); assert.match(css, /image-rendering:pixelated/);
});

test('table chat drawer sits at page level so every table game can open it', () => {
  const room = html.slice(html.indexOf('id="table-room"'), html.indexOf('</section>', html.indexOf('id="table-room"')));
  assert.doesNotMatch(room, /id="hub-chat"/, 'the drawer must not live inside the lobby, which games hide');
  assert.match(html, /<aside class="hub-chat" id="hub-chat"/); assert.match(html, /id="game-chat-fab"[^>]*data-open-chat/);
  const hub = fs.readFileSync(path.join(__dirname, '../public/tea/hub-ui.js'), 'utf8');
  assert.match(hub, /querySelectorAll\('\[data-open-chat\]'\)/); assert.match(hub, /classList\.toggle\('chat-open'/);
});
