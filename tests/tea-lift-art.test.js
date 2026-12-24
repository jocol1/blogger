const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const lift = require('../features/tea/lift');

const art = path.join(__dirname, '../public/tea/lift');
const size = name => fs.statSync(path.join(art, name)).size;

test('every neighbour has a sheet for each look, a face and a death film; downloads stay small', () => {
  const sheets = ['normal', 'eyes', 'smile', 'neck', 'back', 'faceless', 'longneck', 'veil', 'run', 'panic'];
  for (const resident of lift.RESIDENTS) {
    for (const sheet of sheets) assert.ok(size(`${resident}-${sheet}.webp`) > 0, `${resident}-${sheet}`);
    assert.ok(size(`face-${resident}.webp`) > 0);
    assert.ok(size(`kill-${resident}.mp4`) > 0);
  }
  for (const monster of lift.MONSTERS) for (const name of [`${monster}.webp`, `face-${monster}.webp`, `kill-${monster}.mp4`]) assert.ok(size(name) > 0, name);
  for (const kill of [...lift.KILLS, 'rush']) assert.ok(size(`kill-${kill}.mp3`) > 0);
  for (const name of ['bg-plain', 'bg-broken', 'bg-flooded', 'bg-shrine', 'cabin', 'doors']) assert.ok(size(`${name}.webp`) > 0, name);
  const total = extension => fs.readdirSync(art).filter(name => name.endsWith(extension)).reduce((sum, name) => sum + size(name), 0);
  assert.ok(total('.webp') <= 11e6, `pictures ${total('.webp')}`);
  // What one phone downloads for one night: seven neighbours, five signs, the building and the faces.
  const heaviest = [...lift.RESIDENTS].map(id => sheets.reduce((sum, sheet) => sum + size(`${id}-${sheet}.webp`), 0)).sort((a, b) => b - a).slice(0, lift.CAST).reduce((sum, value) => sum + value, 0);
  assert.ok(heaviest <= 7e6, `one night ${heaviest}`);
  assert.ok(total('.mp4') <= 5e6, `films ${total('.mp4')}`);
});

// Width and height from the file itself, so a sheet laid out differently from what the game expects cannot slip in.
function dimensions(name) {
  const data = fs.readFileSync(path.join(art, name)), kind = data.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [1 + data.readUIntLE(24, 3), 1 + data.readUIntLE(27, 3)];
  if (kind === 'VP8L') { const bits = data.readUInt32LE(21); return [1 + (bits & 0x3fff), 1 + ((bits >> 14) & 0x3fff)]; }
  return [data.readUInt16LE(26) & 0x3fff, data.readUInt16LE(28) & 0x3fff];
}
test('every sheet is laid out the way the game cuts it up', () => {
  const { SHEETS } = require('../public/tea/lift-motion.js').TeaLiftMotion;
  const files = [...lift.MONSTERS.map(name => [name, name]), ...lift.RESIDENTS.flatMap(id => ['normal', 'eyes', 'smile', 'neck', 'back', 'faceless', 'longneck', 'veil', 'run', 'panic'].map(sheet => [`${id}-${sheet}`, sheet]))];
  for (const [name, sheet] of files) {
    const { w, h, cols, count } = SHEETS[sheet] || SHEETS.walk;
    assert.deepEqual(dimensions(name + '.webp'), [w * cols, h * count / cols], name);
  }
});

test('the page has words in both languages for every sign and every neighbour', () => {
  const window = { TeaGameWords: { en: {}, vi: {} } };
  new Function('window', fs.readFileSync(path.join(__dirname, '../public/tea/lift-words.js'), 'utf8'))(window);
  const { en, vi } = window.TeaGameWords;
  assert.deepEqual(Object.keys(en).sort(), Object.keys(vi).sort());
  for (const tell of lift.TELLS) assert.ok(vi['liftTell_' + tell], tell);
  for (const resident of lift.RESIDENTS) assert.ok(vi['liftWho_' + resident], resident);
});
