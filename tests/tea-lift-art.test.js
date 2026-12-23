const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const lift = require('../features/tea/lift');

const art = path.join(__dirname, '../public/tea/lift');
const size = name => fs.statSync(path.join(art, name)).size;

test('every neighbour has a sheet for each look, a face and a death film; downloads stay small', () => {
  const sheets = ['normal', 'eyes', 'smile', 'neck', 'back', 'faceless', 'longneck', 'veil', 'panic'];
  for (const resident of lift.RESIDENTS) {
    for (const sheet of sheets) assert.ok(size(`${resident}-${sheet}.webp`) > 0, `${resident}-${sheet}`);
    assert.ok(size(`face-${resident}.webp`) > 0);
    assert.ok(size(`kill-${resident}.mp4`) > 0);
  }
  for (const monster of lift.MONSTERS) for (const name of [`${monster}.webp`, `face-${monster}.webp`, `kill-${monster}.mp4`]) assert.ok(size(name) > 0, name);
  for (const kill of [...lift.KILLS, 'rush']) assert.ok(size(`kill-${kill}.mp3`) > 0);
  for (const name of ['bg-plain', 'bg-broken', 'bg-flooded', 'bg-shrine', 'cabin', 'doors']) assert.ok(size(`${name}.webp`) > 0, name);
  const total = extension => fs.readdirSync(art).filter(name => name.endsWith(extension)).reduce((sum, name) => sum + size(name), 0);
  assert.ok(total('.webp') <= 4e6, `pictures ${total('.webp')}`);
  assert.ok(total('.mp4') <= 5e6, `films ${total('.mp4')}`);
});

test('the page has words in both languages for every sign and every neighbour', () => {
  const window = { TeaGameWords: { en: {}, vi: {} } };
  new Function('window', fs.readFileSync(path.join(__dirname, '../public/tea/lift-words.js'), 'utf8'))(window);
  const { en, vi } = window.TeaGameWords;
  assert.deepEqual(Object.keys(en).sort(), Object.keys(vi).sort());
  for (const tell of lift.TELLS) assert.ok(vi['liftTell_' + tell], tell);
  for (const resident of lift.RESIDENTS) assert.ok(vi['liftWho_' + resident], resident);
});
