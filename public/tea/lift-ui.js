// "Ca đêm nhà B7": draws the night-shift lift. The server (features/tea/lift.js) decides everything;
// this only shows what it was told, on the camera that rendered the art (tools/lift-art/places.py).
// Where everybody is at each moment is worked out in lift-motion.js; here it is drawn, heard and written down.
window.TeaLiftUI = function ({ api, t, toast, myId, hasMates, send, connected = () => true, askTable, onShow }) {
  const ART = '/assets/tea/lift/', V = '?v=4', M = TeaLiftMotion;
  const WIDTH = 1280, HEIGHT = 720, FOCAL = 22 / 36 * 1280, HORIZON = 324, EYE = 1.5;
  const LANES = [-.45, .45, -.12, .3], SIDES = [-1, 1, -1, 1];
  // Shut on somebody this close to the sill and they still make it in (SLIP_MS in the rules).
  const SLIP = 250;
  // The doorway on screen, and the two panes of glass inside the frames.
  const DOOR = [444, 115, 392, 600], PANES = [[463, 141, 171, 506], [646, 141, 171, 506]];
  // From one landing to the next, in pixels: the doorway and the slab under it.
  const STOREY = 720;
  const MONSTERS = ['crawler', 'runner'];
  const BACKDROPS = ['plain', 'broken', 'flooded', 'shrine'];
  const SHEET = { normal: 'normal', noshadow: 'normal', floating: 'normal', backwards: 'back', eyes: 'eyes', smile: 'smile', neck: 'neck', faceless: 'faceless', longneck: 'longneck', veil: 'veil' };
  const sound = TeaLiftSound();
  const stored = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const store = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
  let calm = stored('locly-lift-calm') ? stored('locly-lift-calm') === '1' : matchMedia('(prefers-reduced-motion: reduce)').matches;
  let muted = stored('locly-lift-muted') === '1';
  sound.calm = calm; sound.muted = muted;

  const stage = document.querySelector('#lift-stage');
  stage.innerHTML = `
    <canvas class="lift-canvas" width="${WIDTH}" height="${HEIGHT}" aria-label="Night shift lift"></canvas>
    <div class="lift-videos"></div>
    <div class="lift-hud" hidden><b class="lift-clock"></b><span class="lift-home"></span><span class="lift-lost"></span><span class="lift-count"></span></div>
    <div class="lift-tools"><button type="button" data-act="sound"></button><button type="button" data-act="calm"></button><button type="button" data-act="quit"></button></div>
    <p class="lift-say" role="status" hidden></p>
    <div class="lift-controls" hidden><p class="lift-votes"></p><div><button type="button" class="lift-hold" data-act="hold"></button><button type="button" class="lift-shut" data-act="shut"></button></div></div>
    <div class="lift-panel" hidden></div>`;
  const $ = selector => stage.querySelector(selector);
  // Phones get a smaller picture: half the pixels to push, and it is on a small screen anyway.
  const LOW = matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory || 8) <= 4;
  let ratio = LOW ? .75 : 1;
  const canvas = $('.lift-canvas'), ctx = canvas.getContext('2d', { alpha: false });
  const panel = $('.lift-panel'), controls = $('.lift-controls'), videoBox = $('.lift-videos');
  const el = (tag, text, parent, cls) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (cls) node.className = cls; parent?.append(node); return node; };

  let showing = false, lift = null, frameId = 0, panelKind = '', quitArmed = 0;
  let watched = null, resultShown = null, death = null, slam = null, taken = null, leavers = null, heard = {}, steps = new Map(), openShown = 0;
  // My last press, the last thing that broke loose, and the line that says what just happened.
  let pressed = null, chaser = null, report = null, lessons = false;
  const images = new Map(), videos = new Map();
  // The server's clock as seen from here. Every message is late by a different amount; the least late one is the
  // truth, and the picture drifts towards it instead of jumping, or everyone in the corridor would twitch.
  let offset = 0, target = 0, samples = [], drawnAt = 0;
  function listen(serverNow) {
    samples.push(serverNow - performance.now()); if (samples.length > 12) samples.shift();
    target = Math.max(...samples);
    if (samples.length === 1 || Math.abs(target - offset) > 400) offset = target;
  }
  const now = () => performance.now() + offset;
  const mine = () => lift?.players.find(player => player.id === myId());
  const active = () => lift?.status === 'active';

  // ---------------------------------------------------------------- assets
  // Every file of the night is fetched up front, so nothing gives a ghost away; pictures are unpacked off to the side
  // when a call needs them and dropped after it, because a phone cannot hold a whole night of them at once.
  // k: how many pixels of the bitmap make one pixel of the original art.
  const files = new Map();
  function file(name) {
    let entry = files.get(name);
    if (!entry) {
      entry = { done: false, blob: null }; files.set(name, entry);
      entry.blob = fetch(ART + name + '.webp' + V).then(reply => { if (!reply.ok) throw new Error(name); return reply.blob(); });
      entry.blob.then(() => { entry.done = true; }, () => { entry.done = true; files.delete(name); });
    }
    return entry.blob;
  }
  const sheetOf = name => M.SHEETS[name] || M.SHEETS[name.split('-').pop()] || (/^(bg|face|cabin|doors)/.test(name) ? null : M.SHEETS.walk);
  const widthOf = name => { const sheet = sheetOf(name); return sheet ? sheet.w * sheet.cols : name.startsWith('face') ? 480 : WIDTH; };
  const heightOf = name => { const sheet = sheetOf(name); return sheet ? sheet.h * sheet.count / sheet.cols : name.startsWith('face') ? 600 : HEIGHT; };
  // Unpacking happens beside the page (lift-unpack.js). A browser that cannot do that unpacks here, as well as it can.
  let unpacker = null, asked = 0; const waiting = new Map();
  function startUnpacker() {
    if (unpacker !== null) return;
    unpacker = false;
    if (typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function') return;
    try {
      const worker = new Worker('/assets/tea/lift-unpack.js' + V);
      worker.onmessage = ({ data }) => { waiting.get(data.id)?.(data.source); waiting.delete(data.id); };
      worker.onerror = () => { unpacker = false; for (const done of waiting.values()) done(null); waiting.clear(); };
      unpacker = worker;
    } catch {}
  }
  async function unpack(name, blob) {
    startUnpacker();
    const scale = LOW ? .75 : 1;
    const source = unpacker && await new Promise(done => { waiting.set(++asked, done); unpacker.postMessage({ id: asked, blob, scale }); });
    if (source) return source;
    if (LOW) try { return await createImageBitmap(blob, { resizeWidth: Math.round(widthOf(name) * scale), resizeHeight: Math.round(heightOf(name) * scale), resizeQuality: 'medium' }); } catch {}
    return createImageBitmap(blob);
  }
  function picture(name) {
    let entry = images.get(name);
    if (entry) return entry;
    entry = { source: null, k: 1 }; images.set(name, entry);
    (async () => {
      const blob = await file(name);
      if (images.get(name) !== entry) return;
      const source = await unpack(name, blob);
      if (images.get(name) !== entry) return source.close?.(); // no longer wanted
      entry.source = source; entry.k = source.width / widthOf(name);
      ctx.drawImage(source, 0, 0, 1, 1); // hands it to the graphics card now rather than in the frame it jumps out
    })().catch(() => { if (images.get(name) === entry) images.delete(name); });
    return entry;
  }
  const ready = entry => entry.source !== null;
  const paint = (entry, sx, sy, sw, sh, dx, dy, dw, dh, on = ctx) => on.drawImage(entry.source, sx * entry.k, sy * entry.k, sw * entry.k, sh * entry.k, dx, dy, dw, dh);
  let core = new Set();
  function preload(row) {
    const sheets = new Set(['normal', 'run', 'panic', 'back', ...row.tells.map(tell => SHEET[tell])]);
    // Always at hand: the building, every face, and everybody walking normally.
    core = new Set(['cabin', 'doors', ...BACKDROPS.map(kind => 'bg-' + kind), ...row.cast.flatMap(id => [id + '-normal', 'face-' + id]), ...MONSTERS.map(name => 'face-' + name)]);
    for (const name of core) picture(name);
    for (const name of MONSTERS) file(name).catch(() => {});
    for (const resident of row.cast) for (const sheet of sheets) file(resident + '-' + sheet).catch(() => {});
    if (!calm) for (const name of [...row.cast, ...MONSTERS]) if (!fetched.has(name)) { fetched.add(name); fetch(film(name)).then(reply => reply.blob()).catch(() => fetched.delete(name)); }
    for (const style of ['lunge', 'ceiling', 'behind', 'rush']) sound.load(style, ART + 'kill-' + style + '.mp3' + V);
  }
  // What this call can show, unpacked while they are still at the far end of the corridor.
  function stageSheets(row) {
    const wanted = new Set(core); // in the order they can be needed
    if (row.ambush) wanted.add(row.ambush.by);
    for (const person of row.people) wanted.add(person.resident + '-' + SHEET[person.look]);
    for (const person of row.people) for (const sheet of [SHEET[person.look], 'run', 'panic', 'back']) wanted.add(person.resident + '-' + sheet);
    if (row.taken && MONSTERS.includes(row.taken.by)) wanted.add(row.taken.by);
    for (const [name, entry] of images) if (!wanted.has(name)) { images.delete(name); entry.source?.close?.(); }
    for (const name of wanted) picture(name);
  }
  const fetched = new Set(), film = name => ART + 'kill-' + name + '.mp4' + V;
  // Players only for whoever is in the corridor right now: a phone cannot hold a dozen at once.
  // Not while the doors are opening, and never two in one breath: making a player costs a frame.
  let filmTimer = 0;
  function stageFilms(row) {
    clearTimeout(filmTimer);
    const wanted = calm ? [] : [...row.people.map(person => person.resident), ...(row.ambush ? [row.ambush.by] : [])];
    for (const [name, video] of videos) if (!wanted.includes(name)) { videos.delete(name); video.removeAttribute('src'); video.load(); video.remove(); }
    const next = () => {
      const name = wanted.find(id => !videos.has(id)); if (!name || !showing) return;
      const video = el('video', undefined, videoBox);
      video.muted = true; video.playsInline = true; video.preload = 'auto'; video.hidden = true;
      video.setAttribute('muted', ''); video.setAttribute('playsinline', '');
      video.src = film(name); videos.set(name, video);
      filmTimer = setTimeout(next, 220);
    };
    filmTimer = setTimeout(next, 750);
  }
  const loaded = () => { const all = [...files.values()]; return all.length ? all.filter(entry => entry.done).length / all.length : 1; };

  // ---------------------------------------------------------------- drawing
  const project = (x, height, depth) => [WIDTH / 2 + x * FOCAL / depth, HORIZON + (EYE - height) * FOCAL / depth];
  // One frame of a sheet, standing on `foot` metres. turn is in radians; flip hangs it upside down from there.
  function sprite(name, frame, x, foot, depth, { turn = 0, flip = false, alpha = 1 } = {}) {
    let image = picture(name);
    // A slow phone may not have this pose yet: someone walking is wrong for a moment, someone vanishing is worse.
    if (!ready(image) && name.includes('-')) { name = name.split('-')[0] + '-normal'; image = picture(name); frame %= M.SHEETS.walk.count; }
    if (!ready(image) || alpha <= 0) return;
    const { w, h, cols } = sheetOf(name), scale = FOCAL / depth / 240, [px, py] = project(x, foot, depth);
    ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(px, py); ctx.rotate(turn); if (flip) ctx.scale(1, -1);
    paint(image, frame % cols * w, Math.floor(frame / cols) * h, w, h, -w * scale / 2, -h * scale, w * scale, h * scale); ctx.restore();
  }
  function shadow(x, depth, alpha = 1, wide = .24) {
    const [px, py] = project(x, 0, depth), size = wide * FOCAL / depth;
    ctx.save(); ctx.globalAlpha *= alpha * .62; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(px, py, size, size * .25, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  // When the doors started to shut, as far as this screen knows: my own press shows at once, before the server answers.
  function shutTime(time) {
    if (!lift || lift.round < 0) return null;
    if (lift.phase !== 'open') return lift.closedAt || null;
    if (lift.mode === 'solo' && pressed?.round === lift.round && !pressed.offline && time - pressed.at < 2000) return pressed.at;
    const auto = lift.ambush ? Infinity : Math.max(...lift.people.map(person => person.arriveAt)) + 3000;
    return time >= auto ? auto : null;
  }
  // Over the sill. The server says so a moment later; until then the clock does.
  const boarded = (person, time, shut) => person.aboard ? time >= person.arriveAt : lift.phase === 'open' && time >= person.arriveAt && (shut === null || person.arriveAt <= shut + (person.look === 'normal' ? SLIP : 0));
  const POSES = { walk: null, run: 'run', startle: 'panic', recoil: 'panic', pound: 'panic' };
  function drawPerson(person, index, time, shut, inside) {
    const lane = LANES[index], ambush = lift.ambush;
    // Until revealAt it is just the neighbour; then it is not.
    const look = time >= person.revealAt ? person.look : 'normal';
    if (look !== 'normal' && heard.reveal !== person.key) { heard.reveal = person.key; sound.reveal(); }
    let at = inside ? M.stepIn(person, lane, SIDES[index], time, ambush) : { x: lane, ...M.neighbour(person, time, ambush) };
    if (!at) return;
    // The doors are shut and they are not in: they stop at the glass.
    if (!inside && shut !== null && person.arriveAt > shut + SLIP) at.depth = Math.max(M.GLASS, at.depth);
    const floats = look === 'floating', sheet = person.resident + '-' + (POSES[at.pose] || SHEET[look]), alpha = M.fog(at.depth);
    if (look !== 'noshadow') shadow(at.x, at.depth, alpha);
    sprite(sheet, floats ? 0 : at.frame, at.x, floats ? .26 + Math.sin(time / 420) * .025 : 0, at.depth, { alpha });
    if (!inside && !floats && at.beat !== undefined && steps.get(person.key) !== at.beat) { steps.set(person.key, at.beat); sound.step(.12 + .7 * Math.pow(M.clamp((M.FAR - at.depth) / (M.FAR - M.NEAR)), 2)); }
  }
  function doorsOpen(time) {
    if (!lift || lift.round < 0) return 0;
    // They open when the news arrives, from shut, however late that was.
    const shut = shutTime(time), opened = at => M.doors(Math.max(0, at - Math.max(lift.openAt, openShown)));
    if (shut === null) return lift.phase === 'open' ? opened(time) : 0;
    return M.doorsShutting(time - shut, opened(shut));
  }
  function drawDoors(open) {
    const image = picture('doors'); if (!ready(image)) return;
    const slide = open * 200, half = WIDTH / 2;
    paint(image, 0, 0, half, HEIGHT, -slide, 0, half, HEIGHT);
    paint(image, half, 0, half, HEIGHT, half + slide, 0, half, HEIGHT);
  }
  function face(resident, x, y, height, alpha = 1) {
    const image = picture('face-' + resident); if (!ready(image)) return;
    ctx.save(); ctx.globalAlpha *= alpha; ctx.drawImage(image.source, x - height * .4, y - height / 2, height * .8, height); ctx.restore();
  }
  // Something with its face to the glass stands in front of all the light there is: nothing shows round it, and the neck
  // goes down into the dark instead of ending where the picture ends. Drawn about the origin.
  function looming(image, wide, height) {
    ctx.fillStyle = '#05060a'; ctx.fillRect(-WIDTH, -HEIGHT, WIDTH * 2, HEIGHT * 2);
    ctx.drawImage(image.source, -wide / 2, -height / 2, wide, height);
    const from = height * .3, sink = ctx.createLinearGradient(0, from, 0, height / 2);
    sink.addColorStop(0, 'rgba(5,6,10,0)'); sink.addColorStop(1, '#05060a');
    ctx.fillStyle = sink; ctx.fillRect(-wide / 2 - 1, from, wide + 2, height / 2 - from + 1);
  }
  function loom(resident, x, y, height, alpha) {
    const image = picture('face-' + resident); if (!ready(image) || alpha <= 0) return;
    ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y); looming(image, height * .8, height); ctx.restore();
  }
  // Frights between floors. Returns how long ago the current one began, or -1.
  function scareAge(time) {
    const scare = lift?.scare; if (!scare || lift.phase !== 'travel') return -1;
    const since = time - scare.at; if (since < 0 || since > 900) return -1;
    if (heard.scare !== scare.at) {
      heard.scare = scare.at;
      if (calm) sound.knock();
      else if (scare.kind === 'flash') sound.screech();
      else if (scare.kind === 'bang') sound.bang();
      else sound.knock();
      if (!calm && scare.kind !== 'window') navigator.vibrate?.(120);
    }
    return since;
  }
  // ---------------------------------------------------------------- what breaks loose
  function drawBody(body) {
    ctx.save();
    // Behind the door frame until it is out of the room; under the floor until it is out of the puddle.
    if (body.jamb) { const edge = project(body.jamb * 1.26, 0, body.depth)[0]; ctx.beginPath(); ctx.rect(body.jamb > 0 ? 0 : edge, -HEIGHT, body.jamb > 0 ? edge : WIDTH - edge, HEIGHT * 3); ctx.clip(); }
    if (body.sunk) { ctx.beginPath(); ctx.rect(0, -HEIGHT, WIDTH, HEIGHT + project(0, 0, body.depth)[1]); ctx.clip(); }
    if (body.foot < .3 && !body.sunk && !body.turn && body.alpha !== 0) shadow(body.x, body.depth, 1, .4);
    sprite(body.by, body.frame, body.x, body.foot, body.depth, body); ctx.restore();
  }
  // What it leaves in the corridor: the open door it came from, the puddle it came out of.
  function drawLair(kind, side, depth, since) {
    if (kind === 'door') {
      const swing = M.smooth(since / 130), far = depth + .46, corners = [[far, 2.08], [far, 0], [far - .92 * swing, 0], [far - .92 * swing, 2.08]];
      ctx.fillStyle = '#020203'; ctx.beginPath(); for (const [y, height] of corners) ctx.lineTo(...project(side * 1.24, height, y)); ctx.fill();
    } else if (kind === 'floor') {
      const [x, y] = project(0, 0, depth), wide = 690 / depth * M.smooth(since / 320);
      ctx.fillStyle = 'rgba(2,3,5,.94)'; ctx.beginPath(); ctx.ellipse(x, y, wide, wide * .2, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  function ambushAge(time) {
    const ambush = lift?.phase === 'open' ? lift.ambush : null, since = ambush ? time - ambush.burstAt : -1;
    if (since < 0) return -1;
    if (heard.ambush !== lift.round) { heard.ambush = lift.round; sound.burst(ambush.kind, (ambush.arriveAt - ambush.burstAt) / 1000); if (!calm) navigator.vibrate?.(70); }
    return since;
  }
  // The light goes, and is back the moment it has come out.
  const darkness = (ambush, since) => { if (ambush.kind !== 'blackout') return 0; const out = (ambush.arriveAt - ambush.burstAt) * M.OUT; return since < out ? 1 : Math.max(0, 1 - (since - out) / 90); };

  // ---------------------------------------------------------------- shut out
  const personAt = (row, index, time) => { const at = M.neighbour(row.people[index], time, chaser?.round === row.round ? chaser : null); return { x: LANES[index], depth: Math.max(M.GLASS, Math.min(M.FAR, at.depth)) }; };
  function startTaken(row, time) {
    const index = row.people.findIndex(person => person.key === row.taken.key);
    if (index < 0) return;
    const { kind, by, byKey } = row.taken, victim = personAt(row, index, time), loose = chaser?.round === row.round && time > chaser.burstAt ? chaser : null;
    const taker = byKey ? row.people.findIndex(person => person.key === byKey) : -1;
    const from = loose ? M.hunterShut(loose, time - loose.burstAt) : taker >= 0 ? { ...personAt(row, taker, time), foot: 0 } : null;
    const chase = from ? from.depth : Math.min(M.FAR + .6, victim.depth + 3.4), side = loose ? M.doorSide(loose) : 1;
    // Between them and the glass, or behind them.
    const plan = M.takenPlan({ ahead: Boolean(from && chase < victim.depth), depth: victim.depth, chase });
    const sheet = taker >= 0 ? row.people[taker].resident + '-' + SHEET[row.people[taker].look === 'backwards' ? 'normal' : row.people[taker].look] : by;
    taken = { round: row.round, at: time, kind, sheet, face: by, resident: row.taken.resident, x: victim.x, plan, from, side, lair: loose ? loose.start : null, cracks: plan.ahead ? shatter() : null, beat: -1 };
  }
  // Everyone else who was not let in turns and runs for it.
  function startLeavers(row, time) {
    const busy = [row.taken?.key, row.taken?.byKey, row.slam?.key];
    leavers = { round: row.round, at: time, all: row.people.map((person, index) => ({ person, index })).filter(({ person }) => !person.aboard && !busy.includes(person.key) && time >= person.appearsAt).map(({ person, index }) => ({ resident: person.resident, ...personAt(row, index, time) })) };
  }
  const ageOf = (scene, time) => scene && lift?.round === scene.round && lift.phase === 'travel' ? time - scene.at : -1;
  function drawLeavers(since) {
    if (since < 0) return;
    for (const { resident, x, depth } of leavers.all) {
      const at = M.flee(depth, since); if (!at) continue;
      const alpha = M.fog(at.depth); shadow(x, at.depth, alpha); sprite(resident + '-back', at.frame, x, 0, at.depth, { alpha });
    }
  }
  function drawTaken(since) {
    if (since < 0) return;
    const { plan, kind, sheet, resident, x, side, from } = taken, panic = resident + '-panic', prey = M.takenAt(plan, x);
    if (calm) { if (since < 1300) sprite(resident + '-normal', 0, x, 0, plan.depth, { alpha: 1 - since / 1300 }); return; }
    if (plan.ahead && since >= plan.strike && !taken.hit) { taken.hit = true; sound.slam(); navigator.vibrate?.([140, 40, 200]); }
    const room = kind === 'door' ? taken.lair ?? Math.min(7.6, prey.depth + 2.4) : 0;
    if (kind === 'door') drawLair(kind, side, room, taken.lair ? 1000 : since - plan.grab + 300);
    // The puddle it came out of closes; another opens under them.
    if (kind === 'floor') { if (taken.lair) drawLair(kind, side, taken.lair, 320 - Math.max(0, since - plan.grab + 500)); drawLair(kind, side, prey.depth, Math.min(since - plan.grab + 420, plan.gone + 420 - since)); }
    const body = (name, at) => { ctx.save(); if (at.clip) at.clip(); sprite(name, at.frame, at.x, at.foot, at.depth, at); ctx.restore(); };
    if (since < plan.grab) {
      const person = M.takenPerson(plan, x, since), hunter = { ...M.takenHunter(plan, kind, sheet, x, since, from) };
      const drawPrey = () => { shadow(person.x, person.depth); sprite(person.pose === 'run' ? resident + '-run' : panic, person.frame, person.x, 0, person.depth); };
      const drawHunter = () => { if (!hunter.flip && !hunter.turn) shadow(hunter.x, hunter.depth, hunter.alpha, .34); sprite(sheet, hunter.frame, hunter.x, hunter.foot, hunter.depth, hunter); };
      if (hunter.depth > person.depth) { drawHunter(); drawPrey(); } else { drawPrey(); drawHunter(); }
      if (person.pose === 'pound') { const beat = Math.floor((since - plan.reach) / 260); if (beat !== taken.beat) { taken.beat = beat; sound.pound(); } }
      if (!taken.cried && since >= (plan.ahead ? plan.back : plan.reach + 120)) { taken.cried = true; sound.scream((plan.gone - since) / 1000); }
      return;
    }
    if (!taken.grabbed) { taken.grabbed = true; sound.snap(); navigator.vibrate?.([60, 40, 160]); }
    if (since < plan.gone) {
      const t = (since - plan.grab) / (plan.gone - plan.grab), { person, hunter, clip } = M.haul(kind, plan, x, side, room, t, since);
      ctx.save(); ctx.beginPath();
      if (clip === 'ceiling') { const y = project(0, 2.72, prey.depth)[1]; ctx.rect(0, y, WIDTH, HEIGHT * 2); ctx.clip(); }
      else if (clip === 'floor') { ctx.rect(0, -HEIGHT, WIDTH, HEIGHT + project(0, 0, prey.depth)[1] + 6); ctx.clip(); }
      else if (clip === 'door') { const edge = project(side * 1.26, 0, person.depth)[0]; ctx.rect(side > 0 ? 0 : edge, -HEIGHT, side > 0 ? edge : WIDTH - edge, HEIGHT * 3); ctx.clip(); }
      const pair = [[sheet, { ...hunter, frame: M.SHEETS[sheet] ? M.loop(since / 420, 12) : M.loop(since / 900, 16) }], [panic, person]].sort((a, b) => b[1].depth - a[1].depth);
      for (const [name, at] of pair) sprite(name, at.frame, at.x, at.foot, at.depth, at);
      ctx.restore();
      return;
    }
    // Then it comes to see who shut the doors.
    const look = since - plan.look;
    if (look > 0) {
      if (!taken.seen) { taken.seen = true; sound.breath(); }
      loom(taken.face, WIDTH / 2 + 24 + Math.sin(look / 330) * 6, 356 - 26 * M.smooth(look / 420), 470 + 90 * M.smooth(look / 700), M.smooth(look / 260));
    }
  }
  const throughGlass = draw => { ctx.save(); ctx.beginPath(); ctx.rect(...DOOR); ctx.clip(); draw(); ctx.restore(); };
  // How long the lift stands still before it goes on: until whatever is happening at the glass is over.
  const heldFor = () => calm ? 1300 : taken?.round === lift.round ? taken.plan.end - 250 + taken.at - lift.closedAt : slam?.round === lift.round ? slam.plan.leave + slam.at - lift.closedAt : M.DOORS_MS + 120;
  function rideAt(time) {
    if (!lift || lift.phase === 'open' || !lift.nextFloor || lift.status !== 'active') return { passed: 0, moving: false, up: 1, floors: 0 };
    const floors = Math.abs(lift.nextFloor - lift.floor), up = Math.sign(lift.nextFloor - lift.floor), from = lift.round < 0 ? 0 : lift.closedAt + heldFor();
    return { ...M.ride(from, lift.phaseUntil, floors, time), up, floors };
  }
  const backdropOf = floor => picture('bg-' + BACKDROPS[floor % BACKDROPS.length]);
  // Everything on the other side of the doors. While the lift moves, all of it moves together: the landing it is
  // leaving, the slabs, the landings it passes, and the one it stops at.
  function drawOutside(time, ride, actors) {
    const landing = floor => { const image = backdropOf(floor); if (ready(image)) ctx.drawImage(image.source, 0, 0, WIDTH, HEIGHT); };
    if (!ride.passed) { landing(lift ? lift.floor : 1); actors(); return; }
    throughGlass(() => {
      ctx.fillStyle = '#0b0e11'; ctx.fillRect(...DOOR);
      for (let i = Math.max(0, Math.floor(ride.passed)); i <= Math.min(ride.floors, Math.ceil(ride.passed)); i++) {
        const y = (ride.passed - i) * STOREY * ride.up;
        ctx.save(); ctx.translate(0, y);
        ctx.save(); ctx.beginPath(); ctx.rect(...DOOR); ctx.clip(); landing(lift.floor + i * ride.up); if (i === 0) actors(); ctx.restore();
        // The slab above this landing.
        ctx.fillStyle = '#23292d'; ctx.fillRect(DOOR[0], DOOR[1] - (STOREY - DOOR[3]), DOOR[2], STOREY - DOOR[3]);
        ctx.fillStyle = '#39424a'; ctx.fillRect(DOOR[0], DOOR[1] - 8, DOOR[2], 8); ctx.fillRect(DOOR[0], DOOR[1] - (STOREY - DOOR[3]), DOOR[2], 4);
        ctx.restore();
      }
    });
  }

  function shatter() {
    const x = WIDTH / 2 + (Math.random() - .5) * 90, y = 250 + Math.random() * 130;
    return Array.from({ length: 11 }, (_, i) => {
      let angle = i / 11 * Math.PI * 2 + Math.random() * .4, length = 0;
      return [[x, y], ...Array.from({ length: 3 }, () => {
        length += 26 + Math.random() * 56; angle += (Math.random() - .5) * .5;
        return [x + Math.cos(angle) * length, y + Math.sin(angle) * length];
      })];
    });
  }
  // Shut out, it throws itself at the glass and stays there until the lift pulls away.
  function startSlam(row, time) {
    const index = row.people.findIndex(person => person.key === row.slam.key), person = row.people[index], loose = row.slam.key === 'ambush' && chaser?.round === row.round && time > chaser.burstAt ? chaser : null;
    if (!person && !MONSTERS.includes(row.slam.resident)) return;
    const body = loose ? M.hunterShut(loose, time - loose.burstAt) : null, from = person ? personAt(row, index, time) : { depth: body?.depth ?? M.FAR, x: body?.x ?? 0 };
    // One that was walking backwards turns round to do this.
    const look = person && time >= person.revealAt ? person.look : 'normal';
    slam = { round: row.round, at: time, resident: row.slam.resident, sheet: person ? row.slam.resident + '-' + SHEET[look === 'backwards' ? 'normal' : look] : row.slam.resident, from, body, plan: M.slamPlan(from.depth), cracks: shatter(), hits: 0 };
  }
  function drawSlamBody(since) {
    if (since < 0) return;
    const { plan, from, body, sheet } = slam, monster = MONSTERS.includes(sheet);
    if (calm) { if (since < 1200) sprite(sheet, 0, from.x, 0, from.depth, { alpha: 1 - since / 1200 }); return; }
    const due = [plan.strike, ...plan.bangs].filter(at => since >= at).length;
    if (due > slam.hits) { slam.hits = due; if (due === 1) { sound.slam(); navigator.vibrate?.([140, 40, 200]); } else sound.pound(); }
    const up = M.faceUp(plan, since);
    if (up < 1) {
      const at = M.slamBody(plan, from, since), t = M.clamp(since / plan.strike), stride = M.STRIDE[sheet] || 2, foot = (body?.foot || 0) * (1 - t), turn = (body?.turn || 0) * (1 - t);
      const hang = body?.flip ? { flip: true, foot: body.foot } : { foot, turn };
      if (!hang.flip) shadow(at.x, at.depth, 1, monster ? .4 : .24);
      sprite(sheet, M.loop(at.went / stride, monster ? 12 : 16), at.x, hang.foot, at.depth, hang);
    }
    if (up <= 0) return;
    // From where its head was to all over the glass, and then it does not keep still.
    const image = picture('face-' + slam.resident); if (!ready(image)) return;
    const head = body?.flip ? 1.1 : MONSTERS.includes(sheet) && sheet === 'crawler' ? 1 : 1.55, [, y] = project(0, head, M.GLASS), rest = since - plan.strike;
    const bang = plan.bangs.reduce((sum, at) => sum + (since >= at ? Math.exp(-(since - at) / 110) : 0), 0), press = 1 + .1 * Math.exp(-Math.max(0, rest - 60) / 260) + .06 * bang;
    const height = M.lerp(90, 700, up), wide = height * .8 * press;
    ctx.save(); ctx.globalAlpha *= M.clamp(up * 2.5); ctx.translate(WIDTH / 2 + Math.sin(rest / 380) * 7 * up, M.lerp(y, 392, up) + bang * 10); ctx.rotate(Math.sin(rest / 610) * .022 * up);
    looming(image, wide, height); ctx.restore();
  }
  function hand(x, y, turn) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.beginPath(); ctx.ellipse(0, 12, 27, 33, 0, 0, Math.PI * 2);
    for (const [dx, dy, a, long] of [[-24, -34, -.32, 27], [-8, -46, -.1, 33], [10, -45, .1, 32], [26, -34, .3, 26], [-40, 8, -1.15, 21]]) { ctx.moveTo(dx, dy); ctx.ellipse(dx, dy, 7.5, long, a, 0, Math.PI * 2); }
    ctx.fill(); ctx.restore();
  }
  function drawGlass(open, time) {
    const slide = open * 200;
    PANES.forEach(([x, y, w, h], index) => {
      const at = x + (index ? slide : -slide);
      ctx.save(); ctx.beginPath(); ctx.rect(...DOOR); ctx.clip(); ctx.beginPath(); ctx.rect(at, y, w, h); ctx.clip();
      ctx.fillStyle = 'rgba(150,190,205,.07)'; ctx.fillRect(at, y, w, h);
      ctx.fillStyle = 'rgba(225,240,248,.07)';
      for (const [from, wide] of [[30, 34], [86, 12]]) { ctx.beginPath(); ctx.moveTo(at + from, y); ctx.lineTo(at + from + wide, y); ctx.lineTo(at + from + wide - 120, y + h); ctx.lineTo(at + from - 120, y + h); ctx.fill(); }
      ctx.restore();
    });
    if (calm) return;
    // What was left on the glass stays there, and slides away with the doors when they next open.
    const scene = [slam, taken].find(value => value && (value.round === lift?.round ? lift.phase === 'travel' : value.round === lift?.round - 1 && lift.phase === 'open' && open < 1 && shutTime(time) === null));
    if (!scene) return;
    const age = time - scene.at, { plan } = scene, print = 'rgba(214,232,238,';
    [[-slide, DOOR[0], WIDTH / 2 - DOOR[0]], [slide, WIDTH / 2, DOOR[0] + DOOR[2] - WIDTH / 2]].forEach(([by, x, w]) => {
      ctx.save(); ctx.beginPath(); ctx.rect(...DOOR); ctx.clip(); ctx.translate(by, 0); ctx.beginPath(); ctx.rect(x, DOOR[1], w, DOOR[3]); ctx.clip();
      if (plan.reach && age > plan.reach) { // two hands that were on the outside, dragged down when they were pulled away
        const drag = M.smooth((age - plan.grab) / 600) * 80, at = scene.x * .35 * FOCAL / M.NEAR, seen = M.smooth((age - plan.reach) / 180);
        ctx.fillStyle = print + .32 * seen + ')'; hand(568 + at, 330 + drag, -.12); hand(706 + at, 344 + drag * .7, .16);
      }
      if (age >= plan.strike) {
        const creep = 46 * M.smooth((age - plan.strike - 900) / 1600);
        ctx.fillStyle = print + '.3)'; hand(528, 392 + creep, -.2); hand(752, 356 + creep, .24);
        ctx.strokeStyle = 'rgba(232,242,248,.75)'; ctx.lineWidth = 1.7; ctx.lineJoin = 'bevel';
        for (const line of scene.cracks) { ctx.beginPath(); line.forEach(([px, py], n) => n ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.stroke(); }
      }
      ctx.restore();
    });
  }
  const grain = document.createElement('canvas');
  grain.width = grain.height = 160;
  { const g = grain.getContext('2d'), data = g.createImageData(160, 160);
    for (let i = 0; i < data.data.length; i += 4) { const v = Math.random() * 255; data.data.set([v, v, v, 255], i); }
    g.putImageData(data, 0, 0); }
  // The cabin, the dark corners and the grain never move, so they are painted once and laid on top as one picture.
  let front = null;
  function bakeFront(cabin) {
    front = document.createElement('canvas'); front.width = canvas.width; front.height = canvas.height;
    const g = front.getContext('2d'); g.scale(ratio, ratio);
    g.drawImage(cabin.source, 0, 0, WIDTH, HEIGHT);
    const shade = g.createRadialGradient(WIDTH / 2, HEIGHT / 2, 240, WIDTH / 2, HEIGHT / 2, 780);
    shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,.82)');
    g.fillStyle = shade; g.fillRect(0, 0, WIDTH, HEIGHT);
    g.globalAlpha = .055; g.fillStyle = g.createPattern(grain, 'repeat'); g.fillRect(0, 0, WIDTH, HEIGHT);
  }
  function resize(value) { ratio = value; canvas.width = WIDTH * ratio; canvas.height = HEIGHT * ratio; front = null; }
  resize(ratio);
  // Too slow for a second and a half: fewer pixels. Better soft than stuttering when something runs at you.
  let slowness = 0;
  function pace(gap) {
    if (gap > 250) return; // the tab was away
    slowness += ((gap > 25 ? 1 : 0) - slowness) / 60;
    if (slowness > .6 && ratio > .5) { resize(ratio > .75 ? .75 : .5); slowness = 0; }
  }

  function draw(stamp) {
    frameId = showing ? requestAnimationFrame(draw) : 0;
    if (!showing || document.hidden) return;
    // The browser's own time for this frame: even steps, whatever else the page was doing.
    stamp ??= performance.now();
    const gap = Math.max(0, stamp - drawnAt); drawnAt = stamp; pace(gap);
    offset += Math.max(-gap * .05, Math.min(gap * .05, target - offset));
    const time = lift?.paused ? lift.serverNow : stamp + offset;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.globalAlpha = 1;
    ctx.fillStyle = '#030405'; ctx.fillRect(0, 0, WIDTH, HEIGHT);
    if (death) return drawDeath();
    const shut = shutTime(time), open = doorsOpen(time), scared = scareAge(time), burst = ambushAge(time), since = ageOf(slam, time), shutOut = ageOf(taken, time), ride = rideAt(time);
    if (heard.riding !== ride.moving) { heard.riding = ride.moving; if (active()) sound.motor(ride.moving); }
    ctx.save();
    if (!calm) {
      const knocks = [[burst, 7]];
      if (since >= 0) knocks.push([since - slam.plan.strike, 15], ...slam.plan.bangs.map(at => [since - at, 7]));
      if (shutOut >= 0) knocks.push([shutOut - taken.plan.grab, 10], [taken.plan.ahead ? shutOut - taken.plan.strike : -1, 15]);
      if (lift?.scare?.kind === 'bang') knocks.push([scared, 15]);
      let dx = 0, dy = 0; for (const [age, size] of knocks) { const [x, y] = M.quake(age, size); dx += x; dy += y; }
      ctx.translate(dx, dy);
    }
    const people = !lift || lift.phase === 'brief' ? [] : lift.people;
    // Whoever was stepping in as the doors shut finishes the step.
    const inside = people.map(person => lift.phase === 'open' ? boarded(person, time, shut) : person.aboard);
    let dark = 0;
    drawOutside(time, ride, () => {
      const things = [];
      if (lift?.phase === 'open') people.forEach((person, index) => { if (!inside[index] && time >= person.appearsAt) things.push({ depth: M.neighbour(person, time, lift.ambush).depth, run: () => drawPerson(person, index, time, shut, false) }); });
      if (burst >= 0) {
        const body = shut !== null && lift.ambush.arriveAt > shut ? M.hunterShut(lift.ambush, burst) : M.hunter(lift.ambush, burst);
        drawLair(lift.ambush.kind, M.doorSide(lift.ambush), lift.ambush.start, burst); things.push({ depth: body.depth, run: () => drawBody(body) }); dark = darkness(lift.ambush, burst);
      }
      for (const thing of things.sort((a, b) => b.depth - a.depth)) thing.run();
      drawLeavers(ageOf(leavers, time)); drawTaken(shutOut); drawSlamBody(since);
    });
    // The light dies while it takes them, and when it is back there is nobody there.
    if (shutOut >= 0 && !calm && taken.kind === 'blackout') { const t = shutOut - taken.plan.grab - 240; if (t > 0 && shutOut < taken.plan.look + 100) dark = Math.min(1, t / 40) * M.clamp((taken.plan.gone - shutOut) / 160); }
    if (dark > 0) { ctx.fillStyle = `rgba(0,0,0,${.97 * dark})`; ctx.fillRect(-40, -40, WIDTH + 80, HEIGHT + 80); }
    // Something looking in from the shaft.
    if (lift?.scare?.kind === 'window' && scared >= 0 && scared < 700 && open < .1) throughGlass(() => loom(lift.scare.face, WIDTH / 2 + 60 - 60 * M.smooth(scared / 160), 330, 470 + scared * .05, (calm ? .4 : .95) * M.smooth(scared / 90) * M.smooth((700 - scared) / 140)));
    drawDoors(open);
    drawGlass(open, time);
    const cabin = picture('cabin');
    if (ready(cabin)) { if (!front) bakeFront(cabin); ctx.drawImage(front, 0, 0, WIDTH, HEIGHT); }
    // Whoever has just stepped over the sill is now on this side of the wall.
    people.forEach((person, index) => { if (inside[index]) drawPerson(person, index, time, shut, true); });
    ctx.fillStyle = '#ff4a3d'; ctx.font = '700 34px ui-monospace, Consolas, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(lift && lift.round >= 0 ? (ride.moving ? ride.up > 0 ? '▲ ' : '▼ ' : '') + (lift.floor + ride.up * Math.round(ride.passed)) : '—', WIDTH / 2, 69);
    if (!calm && lift?.scare?.kind === 'flash' && scared >= 0 && scared < 330) {
      ctx.fillStyle = '#000'; ctx.fillRect(-40, -40, WIDTH + 80, HEIGHT + 80);
      face(lift.scare.face, WIDTH / 2, HEIGHT * .56, 980 + 160 * M.smooth(scared / 330));
    }
    ctx.restore();
    // The lamp: tired on some floors, sinking and coming back rather than blinking.
    if (!calm && lift && lift.phase === 'open' && lift.floor % BACKDROPS.length === 1) { const dip = M.smooth((Math.sin(time / 410) + Math.sin(time / 173) - 1.1) / .7); if (dip > 0) { ctx.fillStyle = `rgba(0,0,0,${.4 * dip * open})`; ctx.fillRect(0, 0, WIDTH, HEIGHT); } }
    // The lamp dips as something drops its disguise, and it is something else when the light is back.
    if (!calm && lift?.phase === 'open') for (const person of people) if (person.look !== 'normal') { const dip = 1 - Math.abs(time - person.revealAt) / 110; if (dip > 0) { ctx.fillStyle = `rgba(0,0,0,${.8 * dip})`; ctx.fillRect(0, 0, WIDTH, HEIGHT); } }
    // It is in here. The light goes, and the server has the last word.
    if (lift?.phase === 'open') {
      const intruder = people.find((person, index) => person.look !== 'normal' && inside[index]), loose = lift.ambush;
      const inAt = intruder ? intruder.arriveAt + 420 : loose && time >= loose.arriveAt && (shut === null || shut >= loose.arriveAt) ? loose.arriveAt : Infinity;
      if (time >= inAt) { ctx.fillStyle = `rgba(0,0,0,${(calm ? .8 : 1) * M.clamp((time - inAt) / (intruder ? 160 : 60))})`; ctx.fillRect(0, 0, WIDTH, HEIGHT); if (heard.inside !== lift.round) { heard.inside = lift.round; sound.silence(); sound.snap(); } }
    }
    tick(time);
  }

  // ---------------------------------------------------------------- the death scene
  // When each film's blow lands. "rush" has no quiet beginning: it is already on you.
  const HITS = { lunge: 3350, ceiling: 3350, behind: 4000, rush: 150 };
  function die(result) {
    const scene = death = { result, start: performance.now(), video: null, fallback: false, timers: [] };
    sound.silence(); paintOverlays();
    const later = (ms, run) => scene.timers.push(setTimeout(run, ms));
    if (calm) { sound.doors(); later(1600, endDeath); return; }
    const video = videos.get(result.killer);
    const fail = () => { if (death !== scene || scene.fallback) return; scene.fallback = true; if (scene.video) scene.video.hidden = true; scene.video = null; sound.play(result.kill); };
    if (video) {
      scene.video = video;
      video.onerror = fail;
      // Sound starts with the first frame that actually moves.
      video.onplaying = () => { if (death !== scene || scene.fallback || scene.heard) return; scene.heard = true; scene.start = performance.now(); video.hidden = false; sound.play(result.kill); };
      try { video.currentTime = 0; } catch {}
      video.play().catch(fail);
      later(1500, () => { if (!scene.heard) fail(); });
    } else fail();
    later(HITS[result.kill], () => navigator.vibrate?.([220, 60, 320]));
    later(result.kill === 'rush' ? 3300 : 6900, endDeath);
  }
  // Used when the film will not play: the face, the soundtrack, and black.
  function drawDeath() {
    const since = (performance.now() - death.start) / 1000;
    if (!death.fallback || calm) return;
    const hit = HITS[death.result.kill] / 1000, rush = death.result.kill === 'rush';
    if (rush && since < hit) return;
    if (!rush && since < 1.5) face(death.result.killer, WIDTH / 2, HEIGHT / 2, 260, .25);
    else if (!rush && since > 2 && since < 3.1) face(death.result.killer, WIDTH / 2, HEIGHT / 2, 480);
    else if (since > hit && since < (rush ? 2.1 : 5.3)) { const [x, y] = M.quake((since - hit) * 1000, 22); face(death.result.killer, WIDTH / 2 + x, HEIGHT * .58 + y, 700 + 300 * M.smooth((since - hit) / .12) + (since - hit) * 160); }
  }
  function stopDeath() {
    if (!death) return;
    death.timers.forEach(clearTimeout);
    if (death.video) { death.video.onplaying = death.video.onerror = null; death.video.pause(); death.video.hidden = true; }
    death = null;
  }
  function endDeath() { if (!death) return; const result = death.result; stopDeath(); sound.silence(); sound.ding(); showResult(result); }

  // ---------------------------------------------------------------- words on top
  function openPanel(kind) { panelKind = kind; panel.hidden = false; panel.dataset.kind = kind; panel.replaceChildren(); return el('div', undefined, panel, 'lift-card'); }
  function shut() { panelKind = ''; panel.hidden = true; panel.replaceChildren(); }
  function button(text, parent, run, cls) { const node = el('button', text, parent, cls); node.type = 'button'; node.onclick = () => { sound.unlock(); run(); }; return node; }
  function toggles(parent) { const row = el('label', undefined, parent, 'lift-check'), box = el('input', undefined, row); box.type = 'checkbox'; box.checked = calm; el('span', t('liftCalm'), row); box.onchange = () => setCalm(box.checked); }

  async function board(card) {
    const box = el('div', undefined, card, 'lift-board');
    try {
      const data = await api('/api/tea/lift/leaderboard');
      if (!box.isConnected) return;
      el('h3', t('liftBoard'), box);
      for (const [key, rows] of [['liftBoardSolo', data.solo], ['liftBoardTable', data.table]]) {
        if (!rows?.length) continue;
        const column = el('div', undefined, box); el('b', t(key), column);
        const list = el('ol', undefined, column);
        for (const row of rows.slice(0, 5)) { const item = el('li', undefined, list); el('span', row.name, item); el('em', String(row.best), item); }
      }
      if (!data.solo?.length && !data.table?.length) el('p', t('liftBoardEmpty'), box);
      if (data.me?.soloStreak) el('p', t('liftStreak', { streak: data.me.soloStreak }), box);
    } catch { box.remove(); }
  }
  function how(card) { const list = el('ol', undefined, card, 'lift-how'); for (const key of ['liftHow1', 'liftHow2', 'liftHow3', 'liftHow4', 'liftHow5']) el('li', t(key), list); }
  function startActions() {
    if (panelKind !== 'start') return;
    const row = panel.querySelector('.lift-actions'), together = hasMates();
    if (!row) return;
    const sig = [t('liftBack'), t('liftSolo'), t('liftTable'), together].join('|');
    if (row.dataset.options === sig) return;
    row.dataset.options = sig; row.replaceChildren();
    button(t('liftBack'), row, close);
    button(t('liftSolo'), row, startSolo, together ? '' : 'primary');
    button(t('liftTable'), row, () => {
      if (!hasMates()) return toast(t('arcadeTableHint'));
      close(); askTable();
    }, together ? 'primary' : '');
    const hint = panel.querySelector('.lift-table-hint');
    if (hint) { hint.textContent = t('arcadeTableHint'); hint.hidden = together; }
  }
  function showStart() {
    const card = openPanel('start');
    el('h2', t('liftName'), card);
    el('p', t('liftIntro'), card); how(card);
    el('p', t('liftWarn'), card, 'lift-warn');
    toggles(card);
    el('div', undefined, card, 'lift-actions');
    el('p', '', card, 'lift-table-hint'); startActions();
    board(card);
  }
  function showWarning() {
    const card = openPanel('warn');
    el('h2', t('liftName'), card); el('p', t('liftWarn'), card, 'lift-warn'); how(card);
    toggles(card);
    button(t('liftEnter'), el('div', undefined, card, 'lift-actions'), () => { store('locly-lift-warned', '1'); shut(); paintOverlays(); }, 'primary');
  }
  // The only times the signs are on screen: before the first call, and when one of them changes.
  function showBrief(notice) {
    const card = openPanel(notice ? 'change' : 'brief');
    panel.dataset.late = String(Boolean(notice && lift.taken));
    el('p', t(notice ? 'liftChanged' : 'liftTonight'), card);
    const list = el('ul', undefined, card);
    for (const tell of lift.tells) el('li', t('liftTell_' + tell), list, tell === notice?.in ? 'new' : '');
    if (notice) el('p', t('liftDropped', { tell: t('liftTell_' + notice.out) }), card);
    el('p', t(notice ? 'liftMemorise' : 'liftLeftBehind'), card, 'lift-warn');
    el('small', '', card, 'lift-countdown');
  }
  // What it really looked like, so the sign that was missed can be seen at leisure.
  function portrait(result, card) {
    const monster = result.look === 'ambush', entry = picture(monster ? 'face-' + result.killer : result.killer + '-' + SHEET[result.look]), { w, h } = M.SHEETS.walk;
    if (!ready(entry)) return;
    const small = el('canvas', undefined, card, 'lift-portrait'); small.width = monster ? 192 : 107; small.height = monster ? 240 : 336;
    const g = small.getContext('2d');
    if (monster) g.drawImage(entry.source, 0, 0, 192, 240); else paint(entry, 0, 0, w, h, 0, result.look === 'floating' ? -22 : 0, 107, 336, g);
  }
  function showResult(result) {
    if (!lift) return;
    resultShown = lift.id;
    const card = openPanel('result');
    card.dataset.outcome = result.outcome;
    if (result.outcome === 'dead') {
      el('h2', t('liftDied', { clock: result.clock, floor: result.floor }), card);
      portrait(result, card);
      const name = t('liftWho_' + result.killer);
      el('p', t('liftWhy_' + result.cause, { name, tell: result.cause === 'sign' ? t('liftTell_' + result.look) : '', round: (result.lostRound ?? 0) + 1 }), card, 'lift-why');
      const mineToo = pressed?.round === result.round;
      // Only if this screen watched that call: after a reload it does not know what was pressed.
      if (result.cause !== 'abandoned' && heard.open === result.round && mine()) el('p', t(!mineToo ? 'liftPressNone' : pressed.offline ? 'liftPressOffline' : pressed.at > result.at ? 'liftPressLate' : lift.mode === 'table' ? 'liftPressVotes' : 'liftPressNet', { seconds: mineToo ? (Math.max(50, pressed.at - result.at) / 1000).toFixed(2).replace('.', document.documentElement.lang === 'en' ? '.' : ',') : 0 }), card, 'lift-warn');
      el('p', t('liftNext_' + result.cause), card);
    } else el('h2', result.outcome === 'survived' ? t('liftSurvived') : t(result.reason === 'server_restart' ? 'liftRestart' : 'liftCanceled'), card);
    el('p', t('liftCount', { saved: result.saved }), card);
    if (result.held?.length) el('p', t('liftHeld', { names: result.held.join(', ') }), card);
    const row = el('div', undefined, card, 'lift-actions');
    button(t('liftBack'), row, close);
    button(t('liftAgain'), row, () => { lift = null; shut(); showStart(); }, 'primary');
    board(card);
  }

  function paintOverlays() {
    const live = active() && !death, player = mine();
    $('.lift-hud').hidden = !live;
    controls.hidden = !live || Boolean(panelKind);
    $('[data-act=sound]').textContent = muted ? '🔇' : '🔊';
    $('[data-act=sound]').setAttribute('aria-label', t('liftSound')); $('[data-act=sound]').setAttribute('aria-pressed', String(!muted));
    $('[data-act=calm]').textContent = (calm ? '✓ ' : '') + t('liftCalm'); $('[data-act=calm]').setAttribute('aria-pressed', String(calm));
    const quit = $('[data-act=quit]');
    quit.hidden = Boolean(death) || panelKind === 'start' || panelKind === 'result';
    quit.textContent = live && player ? t(quitArmed ? 'liftQuitSure' : 'liftQuit') : '✕';
    if (!live) return;
    $('.lift-clock').textContent = t('liftHud', { clock: lift.clock, floor: lift.round < 0 ? 1 : lift.floor });
    $('.lift-home').textContent = t('liftSaved', { saved: lift.saved });
    $('.lift-count').textContent = t('liftRound', { round: Math.max(0, lift.round) + 1, rounds: lift.rounds });
    $('.lift-lost').textContent = t('liftLost', { left: lift.left, max: lift.leftMax }); $('.lift-lost').classList.toggle('danger', lift.left >= lift.leftMax);
    const table = lift.mode === 'table', pressable = Boolean(player) && lift.phase === 'open' && !lift.paused;
    const shutButton = $('.lift-shut'), holdButton = $('.lift-hold');
    shutButton.textContent = t(table ? 'liftCloseVote' : 'liftClose'); holdButton.textContent = t('liftHold');
    shutButton.hidden = !player; holdButton.hidden = !player || !table;
    controls.classList.toggle('resting', lift.phase !== 'open');
    shutButton.disabled = holdButton.disabled = !pressable || (!table && pressed?.round === lift.round && !pressed.offline && !pressed.expired);
    shutButton.setAttribute('aria-pressed', String(player?.choice === 'close')); holdButton.setAttribute('aria-pressed', String(player?.choice === 'hold'));
    const votes = $('.lift-votes');
    votes.replaceChildren();
    if (!connected()) el('span', t('liftOffline'), votes);
    else if (lift.paused) el('span', t('liftPaused'), votes);
    else if (!player) el('span', t('liftWatching'), votes);
    if (table) {
      for (const p of lift.players) el('b', `${p.choice === 'close' ? '🔒' : p.choice === 'hold' ? '✋' : '…'} ${p.name}`, votes, p.away ? 'away' : '');
      if (lift.phase === 'open') el('em', t('liftNeed', { count: lift.players.filter(p => p.choice === 'close').length, need: lift.need }), votes);
    }
  }
  // Things that depend on the clock rather than on a message from the server.
  function tick(time) {
    if (lift?.phase === 'open' && pressed?.round === lift.round && !pressed.expired && time - pressed.at >= 2000) { pressed.expired = true; paintOverlays(); } // no answer: let them press again
    const line = !active() ? '' : report && time >= report.at && lift.round === report.round ? report.text : lift.phase === 'open' ? hint(time) : '';
    const say = $('.lift-say');
    if (say.textContent !== line) { say.textContent = line; say.hidden = !line; say.classList.toggle('bad', Boolean(line && report?.text === line && report.bad)); }
    if (panelKind === 'brief' || panelKind === 'change') {
      const left = Math.max(0, Math.ceil((lift.phaseUntil - time) / 1000)), node = panel.querySelector('.lift-countdown');
      const text = loaded() < 1 ? t('liftLoading', { percent: Math.round(loaded() * 100) }) : t(panelKind === 'change' ? 'liftResume' : 'liftBriefing', { seconds: left });
      if (node && node.textContent !== text) node.textContent = text;
    }
  }
  // The first two nights on this device say what to do at each step. After that you are on your own.
  function hint(time) {
    if (!lessons || shutTime(time) !== null) return '';
    if (lift.ambush && time >= lift.ambush.burstAt) return t(lift.ambush.ahead ? 'liftHintAhead' : 'liftHintChase');
    return lift.round === 0 ? t('liftHintFirst') : lift.round === 1 ? t('liftHintGhost') : '';
  }
  // What that call came to, in words.
  function tell(row) {
    const { home, left, ghost, forced, round } = row.report, name = id => t('liftWho_' + id), lines = [];
    if (home) lines.push(t('liftSayHome', { count: home }));
    if (left.length) lines.push(t(forced ? 'liftSayForced' : 'liftSayLeft', { name: left.map(name).join(', '), left: row.left, max: row.leftMax }));
    else if (ghost) lines.push(ghost.sign === 'ambush' ? t('liftSayAmbush') : t(ghost.sign === 'returned' ? 'liftSayReturned' : 'liftSayGhost', { name: name(ghost.resident), tell: t('liftTell_' + ghost.sign) }));
    if (left.length && !forced && row.left >= row.leftMax) lines.push(t('liftSayLast'));
    report = { round, text: lines.join(' '), bad: left.length > 0, at: calm ? row.closedAt + 350 : taken?.round === round ? taken.at + taken.plan.look : slam?.round === round ? slam.at + slam.plan.strike + 700 : row.closedAt + 350 };
  }
  function followSound() {
    if (!active() || !showing) return;
    sound.unease(.03 + .05 * Math.max(0, lift.round) / lift.rounds);
    if (lift.phase === 'open' && heard.open !== lift.round) { heard.open = lift.round; steps = new Map(); stageSheets(lift); stageFilms(lift); sound.ding(); sound.doors(); }
    if (lift.phase === 'travel' && heard.shut !== lift.round) { heard.shut = lift.round; sound.doors(); }
  }

  // ---------------------------------------------------------------- the server's word
  function show(value) {
    if (showing === value) return;
    showing = value; stage.hidden = !value; onShow(value);
    if (value) { drawnAt = performance.now(); if (!frameId) frameId = requestAnimationFrame(draw); return; }
    stopDeath(); sound.silence(); shut(); quitArmed = 0;
  }
  function close() { show(false); }
  // Counts the nights started on this device; the first two come with instructions.
  function learn(row) {
    const nights = Number(stored('locly-lift-nights')) || 0;
    if (row.phase === 'brief') { store('locly-lift-nights', String(nights + 1)); return nights < 2; }
    return nights <= 2;
  }
  function update(row) {
    if (!row) return;
    if (lift && row.id === lift.id && row.version < lift.version) return;
    const voter = row.players.some(player => player.id === myId());
    // A shift of mine shows itself; someone else's, or an old one, waits to be asked for.
    if (!showing) { if (row.status !== 'active' || !voter) return; show(true); }
    const fresh = lift?.id !== row.id, newSigns = !fresh && lift.tells.join() !== row.tells.join();
    if (fresh) samples = [];
    lift = row; listen(row.serverNow);
    if (row.phase === 'open' && openShown < row.openAt) openShown = now();
    if (row.ambush) { row.ambush.start = M.ambushStart(row.ambush, row.people[0]); chaser = { ...row.ambush, round: row.round }; }
    if (newSigns) preload(row);
    if (row.status === 'active') {
      if (fresh) { stopDeath(); shut(); heard = {}; slam = taken = leavers = pressed = chaser = report = null; steps = new Map(); openShown = 0; watched = row.id; preload(row); lessons = learn(row); }
      if (panelKind === 'start' || panelKind === 'result') shut();
      if (stored('locly-lift-warned') !== '1') { if (panelKind !== 'warn') showWarning(); }
      else if (row.phase === 'brief') { if (panelKind !== 'brief') showBrief(); }
      else if (row.notice) { if (panelKind !== 'change') { showBrief(row.notice); sound.knock(); } }
      else if (panelKind === 'brief' || panelKind === 'change') shut();
      if (row.phase === 'travel') {
        if (row.slam && slam?.round !== row.round) startSlam(row, now());
        if (row.taken && taken?.round !== row.round) startTaken(row, now());
        if (leavers?.round !== row.round) startLeavers(row, now());
      }
      if (row.report && report?.round !== row.round) tell(row);
      followSound(); paintOverlays();
      return;
    }
    if (resultShown === row.id || death) return;
    if (row.result.reason === 'left' && !voter) return close();
    if (watched !== row.id) return;
    shut(); sound.silence();
    if (row.result.outcome === 'dead') die(row.result);
    else { if (row.result.outcome === 'survived') sound.ding(); showResult(row.result); paintOverlays(); }
  }
  // After a reconnect the server is the only truth: a shift it no longer knows is over.
  function sync(row) {
    if (row) return update(row);
    if (showing && active()) { lift = null; toast(t('liftRestart')); close(); }
  }
  async function open() {
    if (showing && lift?.status === 'active') return;
    show(true); shut(); lift = null; paintOverlays();
    picture('bg-plain'); picture('cabin'); picture('doors');
    try {
      const data = await api('/api/tea/lift');
      if (!showing || lift) return;
      if (data.lift?.status === 'active') update(data.lift); else showStart();
    } catch (error) { toast(error.message); showStart(); }
    paintOverlays();
  }
  let starting = false;
  async function startSolo() {
    if (starting) return;
    starting = true; store('locly-lift-warned', '1');
    try { const data = await api('/api/tea/lift', { method: 'POST', body: '{}' }); update(data.lift); }
    catch (error) { toast(t(error.code) === error.code ? error.message : t(error.code)); }
    finally { starting = false; }
  }
  function press(choice) {
    if (!active() || !mine() || lift.phase !== 'open' || lift.paused || panelKind) return;
    const solo = lift.mode === 'solo', round = lift.round, at = Math.round(now());
    if (solo && pressed?.round === round && !pressed.offline && !pressed.expired) return;
    sound.unlock(); sound.button();
    const sent = send({ choice, round, at }, reply => { if (reply?.ok) update(reply.lift); else if (reply) toast(reply.error); }) !== false;
    if (choice === 'close') pressed = { round, at, offline: !sent }; else pressed = null;
    if (!sent) toast(t('liftOffline'));
    else if (solo) { heard.shut = round; sound.doors(); }
    paintOverlays();
  }
  function setCalm(value) { calm = value; sound.calm = value; store('locly-lift-calm', value ? '1' : '0'); if (lift && active()) preload(lift); paintOverlays(); }

  // The door buttons act on touch, not on letting go: that is a tenth of a second when it matters.
  stage.addEventListener('pointerdown', event => {
    const act = event.target.closest('.lift-controls [data-act]')?.dataset.act;
    if (!act || event.button) return;
    event.preventDefault(); press(act === 'shut' ? 'close' : 'hold');
  });
  stage.addEventListener('click', event => {
    if (event.detail && event.target.closest('.lift-controls')) return sound.unlock();
    const act = event.target.closest('[data-act]')?.dataset.act;
    if (act) sound.unlock();
    if (act === 'shut') press('close');
    else if (act === 'hold') press('hold');
    else if (act === 'sound') { muted = !muted; sound.muted = muted; store('locly-lift-muted', muted ? '1' : '0'); paintOverlays(); }
    else if (act === 'calm') setCalm(!calm);
    else if (act === 'quit') quit();
    else if (death && performance.now() - death.start > (death.result.kill === 'rush' ? 1500 : 3000)) endDeath();
  });
  async function quit() {
    if (!active() || !mine()) return close();
    if (!quitArmed) { quitArmed = setTimeout(() => { quitArmed = 0; paintOverlays(); }, 2500); return paintOverlays(); }
    clearTimeout(quitArmed); quitArmed = 0;
    try { await api('/api/tea/lift', { method: 'DELETE' }); close(); } catch (error) { toast(error.message); }
  }
  document.addEventListener('keydown', event => {
    if (!showing || (event.code !== 'Space' && event.code !== 'Enter') || document.querySelector('dialog[open]') || event.target.closest?.('input,textarea,select')) return;
    // During a call Space is always the door, even if the last thing touched was another button.
    if (event.target.closest?.('button') && (event.code === 'Enter' || !active() || panelKind)) return;
    if (event.repeat) return event.preventDefault();
    event.preventDefault(); press('close');
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) sound.silence(); else followSound(); });

  return { open, close, update, sync, render: () => { if (showing) { startActions(); paintOverlays(); } }, showing: () => showing, busy: () => showing && active() };
};
