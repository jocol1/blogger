const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../public/tea/tofu-rules').TeaTofuRules;
const { write, STAGES, STAGE, END, REACT } = require('../features/tea/tofu-beats');

const seeded = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// Someone who heads for the next safe place `react` ticks after its mark shows, but not before the current blade is down.
function played(beats, react, from = 0) {
  const run = R.start(beats, from), end = END; let target = run.beats[run.next]?.at ? 0 : 0;
  const targets = [];
  for (let n = 0; !run.done; n++) {
    const beat = run.beats[run.next];
    if (beat && run.tick >= beat.at - beat.warn + react) target = beat.safe;
    if (n % R.EVERY === 0) targets.push(R.round(target));
    R.step(run, targets.at(-1), end);
  }
  return { run, targets };
}

test('a blade divides a block without gaining or losing any of it', () => {
  const rng = seeded(4);
  for (let n = 0; n < 4000; n++) {
    let shape = R.block();
    for (let k = 0; k < 5 && shape; k++) {
      const line = { x: rng() * 12 - 6, s: rng() * 2 - 1, side: [0, -1, 1][k % 3] }, before = R.area(shape), [a, b] = R.split(shape, 1, line);
      assert.ok(Math.abs(before - (a ? R.area(a) : 0) - (b ? R.area(b) : 0)) < 1e-6);
      const { shape: left, fell } = R.cut(shape, 1, line);
      if (line.side === 0 && fell) assert.ok(R.area(fell) <= R.area(left) + 1e-9, 'the smaller part falls');
      if (a && b) assert.ok(a.some(point => point[2] === 1) && b.some(point => point[2] === 1), 'both halves show a fresh edge');
      shape = left;
    }
  }
});

test('a blade that misses leaves the block whole; one through the middle takes half', () => {
  assert.equal(R.percent(R.chop(R.block(), 0, [{ x: 5.01, s: 0, side: 0 }]).shape), 100);
  assert.ok(Math.abs(R.percent(R.chop(R.block(), 0, [{ x: 0, s: .5, side: 0 }]).shape) - 50) < 1e-9);
  // Scissors leave what is in the gap, whatever its size.
  const { shape } = R.chop(R.block(), 0, [{ x: -1, s: 0, side: -1 }, { x: 1, s: 0, side: 1 }]);
  assert.ok(Math.abs(R.percent(shape) - 20) < 1e-9);
  assert.equal(R.chop(R.block(), 9, [{ x: 2, s: 0, side: 1 }]).shape, null);
});

test('every run can be finished whole by someone who needs a quarter of a second to react', () => {
  for (let seed = 1; seed <= 1000; seed++) {
    const beats = write(seeded(seed)), { run } = played(beats, REACT);
    assert.equal(run.done, 'home', `run ${seed} ended at ${run.tick}`);
    assert.ok(run.left > 99.9, `run ${seed} left ${run.left}`);
  }
});

test('beats come in order, each stage has its own, and the mark is always seen first', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const beats = write(seeded(seed));
    assert.ok(beats.length > 50 && beats.length < 110, `${beats.length} beats`);
    beats.forEach((beat, n) => {
      if (n) assert.ok(beat.at > beats[n - 1].at);
      assert.equal(beat.kind, STAGES[beat.stage]); assert.equal(Math.floor(beat.at / STAGE), beat.stage);
      assert.ok(beat.warn >= 24 && beat.at - beat.warn > 0); assert.ok(beat.lines.length);
    });
  }
});

test('standing still anywhere does not work, and neither does being slow', () => {
  let lived = 0, slow = 0; const runs = 200;
  for (let seed = 1; seed <= runs; seed++) {
    const beats = write(seeded(seed));
    for (let x = -11; x <= 11; x += 1) if (R.replay(beats, Array(END / R.EVERY + 1).fill(x), 0, END).done === 'home') lived++;
    slow += played(beats, REACT + 14).run.left;
  }
  assert.ok(lived / (runs * 23) < .02, `standing still lived ${lived} of ${runs * 23}`);
  assert.ok(slow / runs < 60, `a slow hand still keeps ${slow / runs}`);
});

test('the server replays exactly what was played, and only what could be typed', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const beats = JSON.parse(JSON.stringify(write(seeded(seed)))), { run, targets } = played(beats, REACT + 8), text = R.pack(targets);
    const again = R.replay(beats, R.unpack(text), 0, END);
    assert.equal(again.left, run.left); assert.equal(again.done, run.done); assert.equal(again.tick, run.tick);
    assert.ok(text.length < 7000);
  }
  for (const bad of ['0', 'zz', 'A0', 5, null]) assert.equal(R.unpack(bad), null);
});
