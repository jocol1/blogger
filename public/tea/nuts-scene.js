// The table of "Lạc với hạt dưa": a bamboo tray of six nuts in front, the row she wants behind it, and her behind that.
// Centimetres. It is told what happened and when; where everything is follows from the time alone, so nothing jumps.
window.TeaNutsScene = function (canvas) {
  'use strict';
  const kit = window.TeaArcadeScene(canvas); if (!kit) return null;
  const { renderer, scene, camera, INK, GRAD, toon, add, cyl, ball, painted } = kit, world = new THREE.Group(); scene.add(world); scene.fog = null; scene.background.set('#0b1720');
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
  // Lands a little too far and settles.
  const spring = t => { t = clamp(t); return 1 - Math.pow(1 - t, 3) * Math.cos(t * 7); };

  // ---------------------------------------------------------------- the table
  const SLOT = Array.from({ length: 6 }, (_, n) => ({ x: (n % 3 - 1) * 21, z: n < 3 ? 6 : 23 })), ROW_Z = -19.5, PITCH = 8.4, SHOWN = 8;
  const rowX = back => 26 - back * PITCH;
  const table = add(world, new THREE.PlaneGeometry(320, 140), new THREE.MeshLambertMaterial({ map: kit.cloth([24, 10.5]) }), 0, -3, 28); table.rotation.x = -Math.PI / 2;
  add(world, new THREE.BoxGeometry(320, 1.6, 1.6), toon('#7c1f1a'), 0, -3.2, -42);
  const weave = painted(128, 128, (g, w) => {
    g.fillStyle = '#d8ac62'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const flat = (i + j) % 2, x = i * 32, y = j * 32; g.fillStyle = flat ? '#e6c07a' : '#cb9a50'; g.fillRect(x + 1, y + 1, 30, 30); g.strokeStyle = 'rgba(110,66,24,.35)'; g.lineWidth = 2; for (let k = 8; k < 32; k += 8) { g.beginPath(); if (flat) { g.moveTo(x, y + k); g.lineTo(x + 32, y + k); } else { g.moveTo(x + k, y); g.lineTo(x + k, y + 32); } g.stroke(); } }
  }, [5, 3]);
  // A flat box with round corners.
  function slab(w, d, h, r) {
    const shape = new THREE.Shape(), x = w / 2, y = d / 2; shape.moveTo(-x + r, -y); shape.lineTo(x - r, -y); shape.quadraticCurveTo(x, -y, x, -y + r); shape.lineTo(x, y - r); shape.quadraticCurveTo(x, y, x - r, y); shape.lineTo(-x + r, y); shape.quadraticCurveTo(-x, y, -x, y - r); shape.lineTo(-x, -y + r); shape.quadraticCurveTo(-x, -y, -x + r, -y);
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 6 }); geometry.rotateX(-Math.PI / 2); return geometry;
  }
  const tray = new THREE.Group(); world.add(tray); const cane = toon('#9a6428');
  add(tray, slab(72, 42, 1.6, 9), INK, 0, -3.1, 14.5).scale.set(1.012, 1, 1.02); add(tray, slab(71, 41, 2, 9), cane, 0, -2.9, 14.5);
  const floor = add(tray, new THREE.PlaneGeometry(66, 36), new THREE.MeshLambertMaterial({ map: weave }), 0, -.8, 14.5); floor.rotation.x = -Math.PI / 2;
  const hollowMat = new THREE.MeshBasicMaterial({ color: '#7a4a1c', transparent: true, opacity: .2, depthWrite: false });
  for (const { x, z } of SLOT) { const hollow = add(tray, new THREE.CircleGeometry(7.6, 30), hollowMat, x, -.7, z); hollow.rotation.x = -Math.PI / 2; hollow.scale.set(1.18, .92, 1); }
  // The board the row lies on. The lit end is where the next nut goes.
  add(world, slab(SHOWN * PITCH + 7, 14.6, 1.5, 3), INK, 0, -3, ROW_Z).scale.set(1.01, 1, 1.05); add(world, slab(SHOWN * PITCH + 6, 13.8, 1.7, 3), toon('#7c4a26'), 0, -2.9, ROW_Z);
  const next = add(world, new THREE.PlaneGeometry(PITCH - 1.4, 11), new THREE.MeshBasicMaterial({ color: '#ffd76a', transparent: true, opacity: .4, depthWrite: false }), rowX(-1), -1.1, ROW_Z); next.rotation.x = -Math.PI / 2;
  // How long is left for this nut.
  const groove = add(world, new THREE.PlaneGeometry(70, 5), new THREE.MeshBasicMaterial({ color: '#1d1210' }), 0, 0, -9.2); groove.rotation.x = -Math.PI / 2;
  const fuse = add(world, new THREE.PlaneGeometry(1, 3.4), new THREE.MeshBasicMaterial({ color: '#8fe06a' }), 0, .1, -9.2); fuse.rotation.x = -Math.PI / 2;
  const glass = toon('#a8d8c8', { transparent: true, opacity: .38, depthWrite: false }), tea = toon('#c98a3a');
  for (const [x, z] of [[-56, 2], [57, -14]]) { add(world, cyl(5.6, 4.6, 15), glass, x, 4, z); add(world, cyl(5, 4.4, 10), tea, x, 2, z); }
  add(world, new THREE.PlaneGeometry(420, 210), new THREE.MeshBasicMaterial({ map: kit.street(), fog: false, transparent: true, depthWrite: false }), 0, 42, -150);
  const { poses, loaded } = kit.person('/assets/tea/nuts/owner', ['watch', 'point', 'scold', 'out', 'nod']);
  const owner = add(world, new THREE.PlaneGeometry(66, 66 * 58 / 71), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }), 0, 18, -46); owner.visible = false;

  // ---------------------------------------------------------------- nuts
  // Round things seen from outside, a bit bigger: the ink line. Works on geometry without hard edges.
  function thicker(geometry, by) { const out = geometry.clone(), p = out.attributes.position, n = out.attributes.normal; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * by, p.getY(i) + n.getY(i) * by, p.getZ(i) + n.getZ(i) * by); return out; }
  const turned = (points, part = Math.PI * 2) => { const geometry = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(Math.max(.001, r), y)), 20, 0, part); geometry.rotateZ(Math.PI / 2); return geometry; };
  const podAt = t => 3.5 * Math.sqrt(Math.max(0, Math.sin(Math.PI * t))) * (1 - .3 * Math.exp(-Math.pow((t - .52) / .13, 2))), pod = Array.from({ length: 25 }, (_, n) => [podAt(n / 24), (n / 24 - .5) * 15]);
  const net = painted(128, 128, (g, w) => { g.fillStyle = '#e8bd78'; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(150,92,36,.75)'; g.lineWidth = 4; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 16, 0); g.quadraticCurveTo(i * 16 + 7, 64, i * 16, 128); g.stroke(); } g.lineWidth = 3; for (let i = 0; i < 9; i++) for (let j = 0; j < 8; j++) { g.beginPath(); g.moveTo(j * 16, i * 15 + (j % 2) * 7); g.lineTo(j * 16 + 16, i * 15 + (j % 2) * 7 + 3); g.stroke(); } });
  function shapes() {
    const peanut = turned(pod);
    const seed = turned(Array.from({ length: 21 }, (_, n) => { const t = n / 20; return [4.6 * Math.pow(Math.sin(Math.PI * Math.pow(t, .72)), .8), (t - .5) * 13]; })); seed.scale(1, .42, 1); seed.computeVertexNormals();
    const curve = new THREE.CatmullRomCurve3([[-5.4, 0, 2.6], [-4.2, 0, -.6], [-1, 0, -2.6], [2.6, 0, -2], [5, 0, 1.2], [5.2, 0, 3.4]].map(p => new THREE.Vector3(...p))), cashew = new THREE.TubeGeometry(curve, 26, 2.35, 12);
    const p = cashew.attributes.position, centre = new THREE.Vector3();
    // The tube gets round ends by growing thin towards them.
    for (let ring = 0; ring <= 26; ring++) { const u = ring / 26, wide = Math.sqrt(clamp(1 - Math.pow(Math.abs(u * 2 - 1), 6))) * (1 + .22 * Math.sin(u * Math.PI)); curve.getPointAt(u, centre); for (let k = 0; k <= 12; k++) { const i = ring * 13 + k; p.setXYZ(i, centre.x + (p.getX(i) - centre.x) * wide, p.getY(i) * wide, centre.z + (p.getZ(i) - centre.z) * wide); } }
    cashew.computeVertexNormals();
    const stone = new THREE.SphereGeometry(4.9, 18, 12), q = stone.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), k = 1 + .13 * Math.sin(x * .9 + z * .7) + .08 * Math.sin(z * 1.3 - y); q.setXYZ(i, x * k * 1.12, y * k * .62, z * k * .84); } stone.computeVertexNormals();
    return { p: [peanut, toon('#ffffff', { map: net })], m: [seed, toon('#b3231c', { emissive: '#3a0606' })], c: [cashew, toon('#f0dcae')], s: [stone, toon('#8b8f93')] };
  }
  const KINDS = Object.fromEntries(Object.entries(shapes()).map(([kind, [body, paint]]) => [kind, { body, paint, ink: thicker(body, .42) }]));
  const stripe = add(new THREE.Group(), KINDS.m.body, new THREE.MeshBasicMaterial({ color: '#f6d9b0' })); stripe.scale.set(.86, 1.05, .2);
  const shadeMat = new THREE.MeshBasicMaterial({ color: '#3a1c0c', transparent: true, opacity: .3, depthWrite: false }), shadeShape = new THREE.CircleGeometry(1, 22);
  const spare = { p: [], m: [], c: [], s: [] };
  function take(kind) {
    const made = spare[kind].pop(); if (made) { made.group.visible = true; return made; }
    const { body, paint, ink } = KINDS[kind], group = new THREE.Group(), nut = new THREE.Group(); add(nut, body, paint); add(nut, ink, INK); if (kind === 'm') nut.add(stripe.clone());
    const shade = add(group, shadeShape, shadeMat, 0, 0, 0); shade.rotation.x = -Math.PI / 2; group.add(nut); world.add(group); return { kind, group, nut, shade };
  }
  const give = made => { made.group.visible = false; spare[made.kind].push(made); };

  // ---------------------------------------------------------------- where each nut is
  // item: { made, slot or index, from, t0, dur, high, jolt, gone }. It travels from `from` to its place from t0 on.
  let items = [], rowCount = 0, rowAt = 0, seeded = 1;
  const chance = () => (seeded = (seeded * 16807) % 2147483647) / 2147483647, tilt = () => (chance() - .5) * .9;
  const LIE = .3;
  function home(item) { return item.slot !== undefined ? { x: SLOT[item.slot].x, z: SLOT[item.slot].z, size: 1.12, turn: item.tilt } : { x: rowX(rowAt - 1 - item.index), z: ROW_Z, size: .72, turn: Math.PI / 2 }; }
  function where(item, time) {
    const goal = home(item), u = clamp((time - item.t0) / item.dur), { from } = item, k = ease(u), at = from ? { x: mix(from.x, goal.x, k), z: mix(from.z, goal.z, k), y: mix(from.y, 0, k) + item.high * 4 * u * (1 - u), size: mix(from.size, goal.size, k), turn: mix(from.turn, goal.turn, k), roll: item.roll * (1 - k) } : { ...goal, y: 0, roll: 0 };
    if (item.jolt !== undefined) { const t = time - item.jolt; if (t < .6) { at.y += 9 * Math.abs(Math.sin(t * 5.2)) * (1 - t / .6); at.x += Math.sin(t * 60) * 1.6 * (1 - t / .6); } }
    if (item.gone) { const t = Math.max(0, time - item.gone.t); at.x += item.gone.dx * t * (1 + t * 3); at.z += item.gone.dz * t; at.y += item.gone.up * t - 130 * t * t * (item.gone.up ? 1 : 0); at.roll += t * 9; at.size *= 1 - ease((t - .3) / .3); }
    return at;
  }
  function put(kind, place, from, time, dur, high) { items.push({ made: take(kind), ...place, tilt: tilt(), from, t0: time, dur, high, roll: from ? (chance() < .5 ? -1 : 1) * Math.PI * 2 : 0 }); }
  const inSlot = slot => items.find(item => item.slot === slot && !item.gone);
  function drop(slot, kind, time, wait = 0) { const { x, z } = SLOT[slot], side = Math.sign(x) || (slot < 3 ? -1 : 1); put(kind, { slot }, { x: x + side * 26, z: z + 10, y: 16, size: .7, turn: 2 }, time + wait, .2, 3); }
  // Everything as it is, at once. row: the kinds already laid this turn.
  function reset(trayNow, row, time, quietly) {
    for (const item of items) give(item.made); items = []; piles = []; glows = []; ending = null;
    [...trayNow].forEach((kind, slot) => { if (quietly) put(kind, { slot }, null, time, .1, 0); else drop(slot, kind, time, slot * .05); });
    rowCount = rowAt = row.length; [...row].forEach((kind, index) => { if (index >= row.length - SHOWN) put(kind, { index }, null, time, .1, 0); });
  }
  function placed(slot, fresh, time) {
    const item = inSlot(slot); if (item) { const at = where(item, time); delete item.slot; Object.assign(item, { index: rowCount, from: at, t0: time, dur: .19, high: 11, roll: Math.PI * 2, jolt: undefined }); }
    rowCount++; drop(slot, fresh, time);
  }
  function turn(trayNow, time) {
    items.forEach((item, n) => { if (item.gone) return; const at = where(item, time); item.gone = item.slot !== undefined ? { t: time + (n % 3) * .03, dx: (SLOT[item.slot].x || 5) * 3, dz: 60, up: 40 } : { t: time + (rowCount - item.index) * .02, dx: -150, dz: 0, up: 0 }; item.from = item.from && at; });
    rowCount = 0; rowAt = 0; [...trayNow].forEach((kind, slot) => drop(slot, kind, time, .45 + slot * .05));
  }
  function shake(order, time) { const were = [0, 1, 2, 3, 4, 5].map(inSlot); order.forEach((from, to) => { const item = were[from]; if (item) Object.assign(item, { slot: to, from: where(item, time), t0: time, dur: .26, high: 7 + (to % 3) * 3, roll: 0 }); }); struck = time; }
  let glows = [], piles = [], struck = -9;
  const glowPool = Array.from({ length: 7 }, () => { const mesh = add(world, new THREE.RingGeometry(7.6, 9.4, 34), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false }), 0, -.5, 0); mesh.rotation.x = -Math.PI / 2; mesh.visible = false; return mesh; });
  // She shouts: what was touched jumps, and every nut that would have been right lights up.
  function wrong(slot, right, time) { const item = slot === undefined ? null : inSlot(slot); if (item) item.jolt = time; glows = right.map(n => ({ slot: n, time, good: true })); if (item) glows.push({ slot, time, good: false }); struck = time; }

  // ---------------------------------------------------------------- shells
  const husk = turned(pod, Math.PI), huskMat = new THREE.MeshToonMaterial({ color: '#d9a566', map: net, gradientMap: GRAD, side: THREE.DoubleSide }), huskInk = thicker(husk, .45);
  const husks = Array.from({ length: 30 }, () => { const mesh = add(world, husk, huskMat); add(mesh, huskInk, INK); mesh.visible = false; return mesh; });
  function cover(slots, time, last) { piles.push(...slots.map((slot, n) => ({ slot, time: time + n * .05, last: last - n * .05 }))); struck = time; }
  function drawPiles(time) {
    let used = 0; piles = piles.filter(pile => time < pile.time + pile.last + .4);
    for (const { slot, time: from, last } of piles) for (let n = 0; n < 5 && used < husks.length; n++) {
      const mesh = husks[used++], fall = clamp((time - from - n * .015) / .16), away = ease((time - from - last) / .35), angle = n * 2.4;
      mesh.visible = time >= from; mesh.position.set(SLOT[slot].x + Math.sin(angle) * (n ? 5.2 : 0) + away * 90, 2 + n * 1.5 + (1 - fall) * 44, SLOT[slot].z + Math.cos(angle) * (n ? 4 : 0) + away * 10); mesh.rotation.set(-Math.PI / 2 + (n % 2 ? .5 : -.3), angle, Math.sin(n) * .3, 'YXZ'); mesh.scale.setScalar(1.12);
    }
    while (used < husks.length) husks[used++].visible = false;
  }

  // ---------------------------------------------------------------- thrown out
  const slipper = new THREE.Group(); world.add(slipper); slipper.visible = false;
  { // A honeycomb slipper, as every mother has.
    const comb = painted(128, 256, (g, w, h) => { g.fillStyle = '#f3e6c0'; g.fillRect(0, 0, w, h); g.fillStyle = '#b98f3e'; for (let y = 0; y < 15; y++) for (let x = 0; x < 8; x++) { g.beginPath(); g.arc(x * 18 + (y % 2) * 9, y * 18 + 6, 6, 0, 7); g.fill(); } });
    const sole = slab(13, 32, 3, 6); const uv = sole.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 13 + .5, uv.getY(i) / 32 + .5);
    add(slipper, sole, toon('#ffffff', { map: comb })); add(slipper, slab(14.2, 33.2, 4, 6.6), INK, 0, -.5, 0);
    const strap = add(slipper, new THREE.TorusGeometry(6.6, 1.9, 8, 18, Math.PI), toon('#e9d49a'), 0, 2, -5); strap.scale.set(1, .85, 2.1);
  }
  let ending = null; const OUT = 1.9, FULL = 1.6, HIT = .82;
  function finish(kind, time) { ending = { kind, time }; }

  // ---------------------------------------------------------------- one frame
  let last = 0; const view = aspect => Math.max(47, Math.min(74, 2 * Math.atan(Math.tan(Math.PI * 23.5 / 180) * Math.max(1, 1.42 / aspect)) * 180 / Math.PI)), eye = new THREE.Vector3(0, 60, 70), look = new THREE.Vector3(0, 6, -8);
  const good = new THREE.Color('#8fe06a'), bad = new THREE.Color('#ff3a24');
  // state: { time (s), left (0..1 of the time for this nut, null while nothing is asked), pose, calm }
  function frame(state) {
    const { time } = state, dt = Math.min(.1, Math.max(0, time - last)); last = time; kit.fit(view); kit.pace(dt);
    rowAt += (rowCount - rowAt) * (1 - Math.exp(-22 * dt)); if (Math.abs(rowCount - rowAt) < .002) rowAt = rowCount;
    const hit = ending?.kind === 'out' ? time - ending.time - HIT : -1;
    items = items.filter(item => { const done = (item.gone && time - item.gone.t > .62) || (item.index !== undefined && !item.gone && rowAt - item.index > SHOWN + .9); if (done) give(item.made); return !done; });
    for (const item of items) {
      const at = where(item, time), { group, nut, shade } = item.made; group.visible = time >= item.t0 || !item.from;
      let y = at.y; if (hit > 0 && item.slot !== undefined) y += Math.max(0, (70 + item.slot * 9) * hit - 120 * hit * hit);
      // The oldest in the row shrink away at the end of the board.
      const edge = item.index !== undefined && !item.gone ? clamp(SHOWN + .4 - (rowAt - 1 - item.index)) : 1, size = Math.max(.001, at.size * edge);
      group.position.set(at.x, 0, at.z); nut.position.y = y + 1.6 * size; nut.rotation.set(at.roll, at.turn, 0, 'YXZ'); nut.scale.setScalar(size); shade.position.set(.8, -.45, .8); const wide = 6 * size * (1 - Math.min(.6, y * .02)); shade.scale.set(wide * 1.1, wide * .8, 1);
    }
    glows = glows.filter(glow => time - glow.time < .75);
    glowPool.forEach((mesh, n) => { const glow = glows[n]; mesh.visible = Boolean(glow); if (!glow) return; const t = (time - glow.time) / .75; mesh.position.x = SLOT[glow.slot].x; mesh.position.z = SLOT[glow.slot].z; mesh.scale.set(1.16, .92, 1); mesh.material.color.copy(glow.good ? good : bad); mesh.material.opacity = 1 - ease((t - .6) / .4); });
    drawPiles(time);
    const asked = state.left !== null && state.left !== undefined, left = asked ? clamp(state.left) : 1; fuse.scale.x = Math.max(.001, 67 * left); fuse.position.x = -(67 - fuse.scale.x) / 2; fuse.material.color.lerpColors(bad, good, ease((left - .15) / .5)); fuse.visible = asked;
    next.position.x = rowX(rowAt - 1 - rowCount); next.material.opacity = asked ? .32 + .16 * Math.sin(time * 9) : .1;
    const pose = poses[state.pose] || poses.watch; if (pose) { if (owner.material.map !== pose) { owner.material.map = pose; if (!owner.visible) owner.material.needsUpdate = true; } owner.visible = true; }
    const shouting = state.pose === 'scold' || state.pose === 'out'; owner.scale.setScalar(shouting ? 1.04 : .95); owner.position.set(shouting && !state.calm ? Math.sin(time * 55) * .5 : 0, (shouting ? 20 : 17.5) + Math.sin(time * 2.1) * .35 + (state.pose === 'nod' ? Math.abs(Math.sin(time * 8)) * 1.5 : 0), -46);
    const jolt = clamp(1 - (time - struck) / .28), knock = state.calm ? 0 : Math.sin(time * 75) * jolt * jolt * 1.1; tray.position.x = knock * .4;
    camera.position.set(eye.x + knock * .5, eye.y, eye.z); camera.up.set(0, 1, 0); let lookY = look.y, roll = 0;
    slipper.visible = false;
    if (ending?.kind === 'out') {
      const t = time - ending.time, fly = clamp((t - .3) / (HIT - .3)); slipper.visible = t > .3 && t < HIT + .1;
      slipper.position.set(mix(-26, 0, fly), mix(34, 57, fly) + 12 * 4 * fly * (1 - fly), mix(-40, 58, fly)); slipper.rotation.set(t * 13, t * 5, .4);
      if (hit > 0) { const back = ease(hit / .8) * (state.calm ? .25 : 1); lookY += 95 * back; roll = .55 * back; camera.position.y -= 34 * back; camera.position.z += 26 * back; }
    }
    camera.lookAt(look.x, lookY, look.z); if (roll) camera.rotateZ(roll);
    renderer.render(scene, camera);
  }
  // Which slot a finger means: the nearest one on the screen, anywhere on or around the tray.
  const spot = new THREE.Vector3();
  function pick(clientX, clientY) {
    const box = canvas.getBoundingClientRect(); let best = -1, near = Infinity;
    SLOT.forEach(({ x, z }, n) => { spot.set(x, 0, z).project(camera); const dx = (spot.x + 1) / 2 * box.width + box.left - clientX, dy = (1 - spot.y) / 2 * box.height + box.top - clientY, d = Math.hypot(dx, dy * 1.2); if (d < near) { near = d; best = n; } });
    spot.set(21, 0, 6).project(camera); const wide = spot.x / 2 * box.width; return near < wide * .85 ? best : -1;
  }
  // Everything is drawn once before it is needed, so that the first shout does not cost a frame.
  function warm() {
    const all = ['p', 'm', 'c', 's'].map(take), show = [slipper, ...husks, ...glowPool, fuse], were = show.map(mesh => mesh.visible); show.forEach(mesh => { mesh.visible = true; });
    kit.fit(view); camera.position.copy(eye); camera.lookAt(look); renderer.render(scene, camera); show.forEach((mesh, n) => { mesh.visible = were[n]; }); all.forEach(give);
  }
  return { frame, reset, placed, turn, shake, wrong, cover, finish, warm, loaded, pick, clear: () => reset('', '', last, true), OUT, FULL, HIT, quality: kit.quality };
};
