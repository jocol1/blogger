const test = require('node:test');
const assert = require('node:assert/strict');
const lift = require('../features/tea/lift');
const { TeaLiftMotion: M } = require('../public/tea/lift-motion.js');

const seeded = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const STEP = 8, FOCAL = 782;
// Every call of many nights, played well enough to see them all.
function calls(run, nights = 150) {
  for (let seed = 1; seed <= nights; seed++) {
    const players = seed % 2 ? ['a'] : ['a', 'b'], row = lift.create({ players, names: {}, tableId: 't', at: 1000, rng: seeded(seed) });
    while (row.status === 'active') {
      lift.step(row, row.phaseUntil); if (row.status !== 'active') break;
      const view = lift.view(row, row.openAt);
      if (view.ambush) view.ambush.start = M.ambushStart(view.ambush, view.people[0]);
      run(view, `seed ${seed} round ${row.round}`, row);
      const at = row.ambush?.doomed ? row.ambush.burstAt + 500 : Math.max(row.openAt + 10, ...row.people.filter(p => !p.ghost).map(p => p.arriveAt));
      for (const id of players) if (row.phase === 'open') lift.vote(row, id, { choice: 'close', round: row.round }, at);
    }
  }
}
// Follows something through time and fails if it ever covers more ground in one step than `speed` m/s allows.
function smoothly(from, until, place, speed, label) {
  let last = null;
  for (let at = from; at <= until; at += STEP) {
    const here = place(at); if (!here) { last = null; continue; }
    for (const value of Object.values(here)) assert.ok(typeof value !== 'number' || Number.isFinite(value), `${label}: ${JSON.stringify(here)}`);
    if (last) for (const key of ['depth', 'x', 'foot']) if (here[key] !== undefined && last[key] !== undefined) assert.ok(Math.abs(here[key] - last[key]) <= speed * STEP / 1000 + 1e-6, `${label}: ${key} jumped from ${last[key]} to ${here[key]} at ${at - from} ms`);
    last = here;
  }
}

test('neighbours never jump, are at the doors exactly when the rules say, and out of the way soon after', () => {
  const poses = new Set();
  calls((view, label) => view.people.forEach((person, index) => {
    const ambush = view.ambush, until = ambush?.ahead ? ambush.arriveAt : person.arriveAt;
    smoothly(person.appearsAt, until, at => { const here = M.neighbour(person, at, ambush); poses.add(here.pose); return here; }, 7, label);
    if (!ambush?.ahead) {
      assert.ok(Math.abs(M.neighbour(person, person.arriveAt, ambush).depth - M.NEAR) < .02, label);
      const lane = index % 2 ? .45 : -.45, side = Math.sign(lane), first = M.stepIn(person, lane, side, person.arriveAt, ambush);
      assert.ok(Math.abs(first.depth - M.NEAR) < .02 && Math.abs(first.x - lane) < .01, 'they walk on from where they were');
      smoothly(person.arriveAt, person.arriveAt + M.STEP_IN, at => M.stepIn(person, lane, side, at, ambush), 9, label);
      const clear = M.stepIn(person, lane, side, person.arriveAt + 380, ambush);
      assert.ok((Math.abs(clear.x) - .3) * FOCAL / clear.depth > 196, `${label}: nobody blocks the view of what is behind them`);
      const last = M.stepIn(person, lane, side, person.arriveAt + M.STEP_IN - 1, ambush);
      assert.ok((Math.abs(last.x) - .35) * FOCAL / last.depth > 640, 'gone past the edge of the picture, not faded away');
    }
  }));
  assert.deepEqual([...poses].sort(), ['recoil', 'run', 'startle', 'walk']);
});

test('nobody walks through what broke loose: in front of them they stop, behind them they run', () => {
  calls((view, label) => {
    const { ambush, people } = view; if (!ambush) return;
    smoothly(ambush.burstAt, ambush.arriveAt, at => M.hunter(ambush, at - ambush.burstAt), 14, label);
    assert.ok(Math.abs(M.hunter(ambush, ambush.arriveAt - ambush.burstAt).depth - M.NEAR) < .01, 'here exactly when the rules say');
    for (const person of people) for (let at = ambush.burstAt; at < Math.min(person.arriveAt, ambush.arriveAt); at += STEP) {
      const gap = M.neighbour(person, at, ambush).depth - M.hunter(ambush, at - ambush.burstAt).depth;
      assert.ok(ambush.ahead ? gap > .5 : gap < -.15, `${label} ${ambush.kind}: gap ${gap}`);
    }
  });
});

test('feet move with the floor: a stride is always the same length', () => {
  const person = { appearsAt: 0, arriveAt: 4000 }, frames = [];
  for (let at = 0; at < 4000; at += 4) { const { frame, depth } = M.neighbour(person, at, null); if (frames.at(-1)?.frame !== frame) frames.push({ frame, depth }); }
  for (let i = 1; i < frames.length; i++) assert.equal(frames[i].frame, (frames[i - 1].frame + 1) % 16, 'no pose is skipped');
  for (let i = 2; i < frames.length; i++) assert.ok(Math.abs(frames[i - 1].depth - frames[i].depth - M.STRIDE.walk / 16) < .02);
  assert.ok(frames.length / 4 > 16, 'enough poses a second to read as walking');
});

test('shut out: whatever happens at the glass is one unbroken movement', () => {
  for (const kind of [...Object.keys(lift.AMBUSHES), 'ghost']) for (const ahead of [true, false]) for (const depth of [3.3, 4.5, 6, 8.5]) {
    if (kind === 'ghost' && ahead) continue;
    const by = lift.AMBUSHES[kind] || 'xoi-eyes', chase = ahead ? Math.max(M.GLASS, depth - 1.6) : depth + 1.5, hang = kind === 'ceiling';
    const from = { x: .1, foot: hang ? 2.6 : 0, turn: 0 }, plan = M.takenPlan({ ahead, depth, chase }), label = `${kind} ${ahead ? 'ahead' : 'behind'} from ${depth} m`, room = ahead ? 5 : 7.6, side = ahead ? -1 : 1;
    const at = since => { if (since < plan.grab) return M.takenPerson(plan, .45, since); return since < plan.gone ? M.haul(kind, plan, .45, side, room, (since - plan.grab) / (plan.gone - plan.grab), since).person : null; };
    const by_ = since => { if (since < plan.grab) return M.takenHunter(plan, kind, by, .45, since, from); return since < plan.gone ? M.haul(kind, plan, .45, side, room, (since - plan.grab) / (plan.gone - plan.grab), since).hunter : null; };
    smoothly(0, plan.gone, at, 26, `${label}, neighbour`); smoothly(0, plan.gone, by_, 26, `${label}, hunter`);
    assert.ok(plan.end + M.DOORS_MS < lift.TRAVEL_MS + lift.TAKEN_MS - 900, `${label}: over before the lift has to move`);
    if (ahead) assert.ok(M.takenPerson(plan, .45, plan.grab - 1).depth > depth, 'they back away from it, never past it');
  }
  for (const depth of [3.3, 5, 9]) {
    const plan = M.slamPlan(depth); smoothly(0, plan.strike, at => M.slamBody(plan, { depth, x: .45 }, at), 26, `slam from ${depth}`);
    assert.ok(Math.abs(M.slamBody(plan, { depth, x: .45 }, plan.strike).depth - M.GLASS) < .01);
    assert.ok(plan.leave < lift.TRAVEL_MS + lift.SLAM_MS - 1200);
  }
});

test('the ride leaves gently, stops gently and is there when the doors open', () => {
  for (const floors of [1, 2, 3]) {
    let last = 0, fastest = 0;
    for (let at = 0; at <= 3900; at += STEP) { const { passed } = M.ride(1200, 3900, floors, at); assert.ok(passed >= last - 1e-9); fastest = Math.max(fastest, passed - last); last = passed; }
    assert.equal(last, floors); assert.ok(fastest < floors * STEP / 600, 'never a cut');
  }
});

test('the lift only ever goes to a floor nearby, and says which while it travels', () => {
  calls((view, label, row) => {
    assert.equal(view.nextFloor, null, 'where it goes next is not known while the doors are open');
    assert.ok(row.next !== row.floor && Math.abs(row.next - row.floor) <= lift.HOP && row.next >= 1 && row.next <= lift.FLOORS, label);
  }, 60);
  const row = lift.create({ players: ['a'], names: {}, tableId: 't', at: 0, rng: seeded(5) }), told = lift.view(row, 0).nextFloor;
  lift.step(row, row.phaseUntil); assert.equal(row.floor, told);
});
