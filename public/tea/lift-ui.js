// "Ca đêm nhà B7": draws the night-shift lift. The server (features/tea/lift.js) decides everything;
// this only shows what it was told, on the camera that rendered the art (tools/lift-art/places.py).
window.TeaLiftUI = function ({ api, t, toast, myId, hasMates, send, connected = () => true, askTable, onShow }) {
  const ART = '/assets/tea/lift/', V = '?v=3';
  const WIDTH = 1280, HEIGHT = 720, FOCAL = 22 / 36 * 1280, HORIZON = 324, EYE = 1.5;
  const FAR = 11, NEAR = 3.1, LANES = [-.45, .45, 0, .2];
  // Shut on somebody this close to the sill and they still make it in (SLIP_MS in the rules).
  const SLIP = 250;
  // The doorway on screen, and the two panes of glass inside the frames.
  const DOOR = [444, 115, 392, 600], PANES = [[463, 141, 171, 506], [646, 141, 171, 506]];
  const HIT = 320, LET_GO = 1500;
  const BACKDROPS = ['plain', 'broken', 'flooded', 'shrine'];
  const SHEET = { normal: 'normal', noshadow: 'normal', floating: 'normal', backwards: 'back', eyes: 'eyes', smile: 'smile', neck: 'neck', faceless: 'faceless', longneck: 'longneck', veil: 'veil' };
  // The two things that break loose: their frame sizes, at 240 pixels to the metre like everyone else's.
  const MONSTERS = { crawler: [480, 312], runner: [360, 504] };
  // Shut out: runs to the glass, beats on it, is taken, and then something looks in at you.
  const GRAB = 1150, GONE = 1950, LOOKED = 2900;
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
  let watched = null, resultShown = null, death = null, slam = null, taken = null, heard = {}, steps = new Map();
  // My last press, the last thing that broke loose, and the line that says what just happened.
  let pressed = null, chaser = null, report = null, lessons = false;
  const images = new Map(), videos = new Map();
  // The server's clock as seen from here. Every message is late by a different amount; the least late one is the
  // truth, and the picture drifts towards it instead of jumping, or everyone in the corridor would twitch.
  let offset = 0, target = 0, samples = [], drawnAt = 0;
  function listen(serverNow) {
    samples.push(serverNow - Date.now()); if (samples.length > 12) samples.shift();
    target = Math.max(...samples);
    if (samples.length === 1 || Math.abs(target - offset) > 400) offset = target;
  }
  const now = () => Date.now() + offset;
  const mine = () => lift?.players.find(player => player.id === myId());
  const active = () => lift?.status === 'active';

  // ---------------------------------------------------------------- assets
  // Decoded and shrunk once, up front, and kept as bitmaps, so nothing has to be unpacked in the frame it jumps out.
  // k: how many pixels of the bitmap make one pixel of the original art.
  function picture(name) {
    let entry = images.get(name);
    if (entry) return entry;
    entry = { source: null, k: 1, done: false }; images.set(name, entry);
    const image = new Image();
    image.onload = async () => {
      let source = image;
      try { source = await createImageBitmap(image, LOW ? { resizeWidth: Math.round(image.naturalWidth * .75), resizeHeight: Math.round(image.naturalHeight * .75), resizeQuality: 'medium' } : {}); } catch {}
      if (images.get(name) !== entry) return source.close?.(); // no longer wanted
      entry.source = source; entry.k = source.width / image.naturalWidth; entry.done = true;
      ctx.drawImage(source, 0, 0, 1, 1); // hands it to the graphics card now rather than later
    };
    image.onerror = () => { entry.done = true; };
    image.src = ART + name + '.webp' + V;
    return entry;
  }
  const ready = entry => entry.source !== null;
  const paint = (entry, sx, sy, sw, sh, dx, dy, dw, dh, on = ctx) => on.drawImage(entry.source, sx * entry.k, sy * entry.k, sw * entry.k, sh * entry.k, dx, dy, dw, dh);
  // Everything this night can show, fetched at the start so nothing pops in late and nothing gives a ghost away.
  function preload(row, fresh) {
    const sheets = new Set(['normal', 'panic', ...row.tells.map(tell => SHEET[tell])]);
    const wanted = new Set(['cabin', 'doors', ...BACKDROPS.map(kind => 'bg-' + kind)]);
    for (const resident of row.cast) { wanted.add('face-' + resident); for (const sheet of sheets) wanted.add(resident + '-' + sheet); }
    for (const monster of Object.keys(MONSTERS)) { wanted.add(monster); wanted.add('face-' + monster); }
    // Last night's people make room for tonight's.
    if (fresh) for (const [name, entry] of images) if (!wanted.has(name)) { images.delete(name); entry.source?.close?.(); }
    for (const name of wanted) picture(name);
    if (!calm) for (const name of [...row.cast, ...Object.keys(MONSTERS)]) if (!fetched.has(name)) { fetched.add(name); fetch(film(name)).then(reply => reply.blob()).catch(() => fetched.delete(name)); }
    for (const style of ['lunge', 'ceiling', 'behind', 'rush']) sound.load(style, ART + 'kill-' + style + '.mp3' + V);
  }
  const fetched = new Set(), film = name => ART + 'kill-' + name + '.mp4' + V;
  // Players only for whoever is in the corridor right now: a phone cannot hold a dozen at once.
  function stageFilms(row) {
    const wanted = calm ? [] : [...row.people.map(person => person.resident), ...(row.ambush ? [row.ambush.by] : [])];
    for (const [name, video] of videos) if (!wanted.includes(name)) { videos.delete(name); video.removeAttribute('src'); video.load(); video.remove(); }
    for (const name of wanted) if (!videos.has(name)) {
      const video = el('video', undefined, videoBox);
      video.muted = true; video.playsInline = true; video.preload = 'auto'; video.hidden = true;
      video.setAttribute('muted', ''); video.setAttribute('playsinline', '');
      video.src = film(name); videos.set(name, video);
    }
  }
  const loaded = () => { const all = [...images.values()]; return all.length ? all.filter(entry => entry.done).length / all.length : 1; };

  // ---------------------------------------------------------------- drawing
  const project = (x, height, depth) => [WIDTH / 2 + x * FOCAL / depth, HORIZON + (EYE - height) * FOCAL / depth];
  // Nearly the same pace all the way, so "at the door" looks like at the door and not half a second early.
  const walkDepth = (person, time) => NEAR + (FAR - NEAR) * Math.pow(1 - Math.max(0, Math.min(1, (time - person.appearsAt) / Math.max(1, person.arriveAt - person.appearsAt))), 1.25);
  // One frame of a sheet, standing on `foot` metres. turn is in radians; flip hangs it upside down from there.
  function sprite(name, frame, x, foot, depth, { turn = 0, flip = false, alpha = 1 } = {}) {
    const image = picture(name); if (!ready(image)) return;
    const [w, h] = MONSTERS[name] || [240, 504], scale = FOCAL / depth / 240, [px, py] = project(x, foot, depth);
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(px, py); ctx.rotate(turn); if (flip) ctx.scale(1, -1);
    paint(image, frame * w, 0, w, h, -w * scale / 2, -h * scale, w * scale, h * scale); ctx.restore();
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
  function drawPerson(person, index, time, shut, inside) {
    const progress = Math.min(1, (time - person.appearsAt) / Math.max(1, person.arriveAt - person.appearsAt));
    let alpha = 1, lane = LANES[index % LANES.length], depth = walkDepth(person, time);
    if (inside) {
      const gone = (time - person.arriveAt) / 420;
      if (gone >= 1) return;
      depth = NEAR - gone * 1.2; lane *= 1 + gone * 1.6; alpha = 1 - gone;
    } else if (shut !== null && person.arriveAt > shut + SLIP) depth = Math.max(3.35, depth);
    // Until revealAt it is just the neighbour; then it is not.
    const look = time >= person.revealAt ? person.look : 'normal';
    if (look !== 'normal' && heard.reveal !== person.key) { heard.reveal = person.key; heard.blink = time; sound.reveal(); }
    const floats = look === 'floating', sheet = picture(person.resident + '-' + SHEET[look]);
    const raise = floats ? .26 + Math.sin(time / 420) * .025 : 0;
    const [x, ground] = project(lane, 0, depth);
    const height = 2.1 * FOCAL / depth, width = height * 240 / 504, top = project(lane, 2.1 + raise, depth)[1];
    ctx.globalAlpha = alpha * Math.min(1, .2 + progress * 1.6);
    if (look !== 'noshadow') {
      ctx.fillStyle = 'rgba(0,0,0,.66)';
      ctx.beginPath(); ctx.ellipse(x, ground, width * .34, width * .085, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (ready(sheet)) {
      const frame = floats || inside ? 0 : Math.floor((time - person.appearsAt) / 130) % 6;
      paint(sheet, frame * 240, 0, 240, 504, x - width / 2, top, width, height);
    }
    ctx.globalAlpha = 1;
    if (!inside && !floats) {
      const beat = Math.floor((time - person.appearsAt) / 390);
      if (steps.get(person.key) !== beat) { steps.set(person.key, beat); sound.step(.12 + .7 * progress * progress); }
    }
  }
  function doorsOpen(time) {
    if (!lift || lift.round < 0) return 0;
    const shut = shutTime(time), opened = at => Math.max(0, Math.min(1, (at - lift.openAt) / 650));
    if (shut === null) return lift.phase === 'open' ? opened(time) : 0;
    return Math.max(0, opened(shut) - (time - shut) / 380);
  }
  function drawDoors(open) {
    const image = picture('doors'); if (!ready(image)) return;
    const slide = open * 200, half = WIDTH / 2;
    paint(image, 0, 0, half, HEIGHT, -slide, 0, half, HEIGHT);
    paint(image, half, 0, half, HEIGHT, half + slide, 0, half, HEIGHT);
  }
  function face(resident, x, y, height, alpha = 1) {
    const image = picture('face-' + resident); if (!ready(image)) return;
    ctx.globalAlpha = alpha; ctx.drawImage(image.source, x - height * .4, y - height / 2, height * .8, height); ctx.globalAlpha = 1;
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
  // In front of the neighbour: it will be here first, shut the doors now. Behind them: let them in, then shut.
  function ambushStart(ambush, people) {
    if (!ambush.ahead) return { ceiling: 9.5, wall: 9, door: 7.6, floor: 6.6, blackout: 7 }[ambush.kind];
    return ambush.kind === 'door' ? 5 : Math.max(4.6, Math.min(6.5, walkDepth(people[0], ambush.burstAt) - .9));
  }
  const doorSide = ambush => ambush.ahead ? -1 : 1;
  // Where it is `since` ms after it broke loose. A moment to come out, then it only gets faster.
  function rushAt(ambush, since) {
    const total = ambush.arriveAt - ambush.burstAt, out = Math.min(1, since / (total * .24));
    const run = Math.max(0, Math.min(1, (since - total * .24) / (total * .76))), start = ambush.start;
    return { out, run, depth: start + (NEAR - start) * Math.pow(run, 1.3) };
  }
  function drawAmbush(ambush, since) {
    const { out, run, depth } = rushAt(ambush, since), frame = Math.floor(since / 48) % 6, shiver = calm ? 0 : (Math.random() - .5) * .05;
    if (ambush.kind === 'ceiling') sprite('crawler', frame, Math.sin(since / 120) * .22 * (1 - run) + shiver, 2.68 - .42 * Math.pow(run, 3), depth, { flip: true, alpha: out });
    else if (ambush.kind === 'wall') { const reach = Math.pow(run, 4); sprite('crawler', frame, 1.24 * (1 - reach) + shiver, 1.35 * (1 - reach), depth, { turn: -Math.PI / 2 * (1 - reach), alpha: out }); }
    else if (ambush.kind === 'door') {
      ctx.save();
      // Never past the frame until it is out of the room.
      const side = doorSide(ambush), jamb = project(side * 1.26, 0, depth)[0];
      if (out < 1) { ctx.beginPath(); ctx.rect(side > 0 ? 0 : jamb, 0, side > 0 ? jamb : WIDTH - jamb, HEIGHT); ctx.clip(); }
      sprite('runner', frame, side * (1.75 - .95 * out - .8 * Math.min(1, run * 1.7)) + shiver, 0, depth); ctx.restore();
    } else if (ambush.kind === 'floor') {
      ctx.save();
      if (out < 1) { ctx.beginPath(); ctx.rect(0, 0, WIDTH, project(0, 0, depth)[1]); ctx.clip(); }
      sprite('crawler', out < 1 ? 0 : frame, shiver, -1.3 * (1 - out), depth); ctx.restore();
    } else if (out >= 1) sprite('runner', frame, .1 * (1 - run) + shiver, 0, depth);
  }
  // What it leaves in the corridor: the open door it came from, the puddle it came out of.
  function drawLair(ambush, since) {
    const { kind, start } = ambush;
    if (kind === 'door') {
      const swing = Math.min(1, since / 90), far = start + .46, corners = [[far, 2.08], [far, 0], [far - .92 * swing, 0], [far - .92 * swing, 2.08]];
      ctx.fillStyle = '#020203'; ctx.beginPath(); for (const [y, height] of corners) ctx.lineTo(...project(doorSide(ambush) * 1.24, height, y)); ctx.fill();
    } else if (kind === 'floor') {
      const [x, y] = project(0, 0, start), wide = 690 / start * Math.min(1, since / 180 + .3);
      ctx.fillStyle = 'rgba(2,3,5,.94)'; ctx.beginPath(); ctx.ellipse(x, y, wide, wide * .2, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  function ambushAge(time) {
    const ambush = lift?.phase === 'open' ? lift.ambush : null, since = ambush ? time - ambush.burstAt : -1;
    if (since < 0) return -1;
    if (heard.ambush !== lift.round) { heard.ambush = lift.round; sound.burst(ambush.kind, (ambush.arriveAt - ambush.burstAt) / 1000); if (!calm) navigator.vibrate?.(70); }
    return since;
  }
  const blackedOut = (ambush, since) => ambush.kind === 'blackout' && since < (ambush.arriveAt - ambush.burstAt) * .24;

  function startTaken(row, time) {
    const index = row.people.findIndex(person => person.key === row.taken.key), person = row.people[index];
    if (!person) return;
    const from = chaser?.round === row.round ? chaser : { kind: row.taken.kind, ahead: false, start: ambushStart({ kind: row.taken.kind }) };
    const since = from.burstAt ? time - from.burstAt : -1;
    taken = { from, ...row.taken, at: time, lane: LANES[index % LANES.length], depth: Math.max(3.35, Math.min(FAR, walkDepth(person, time))), chase: since > 0 ? Math.max(3.75, rushAt(from, since).depth) : 9, beat: -1, grabbed: false, seen: false };
  }
  const takenAge = time => taken && lift?.round === taken.round && lift.phase === 'travel' ? time - taken.at : -1;
  function drawTaken(since) {
    if (since < 0 || since > LOOKED) return;
    const { kind, by, resident, from } = taken, side = doorSide(from), panic = resident + '-panic';
    if (calm) { if (since < 1300) throughGlass(() => sprite(resident + '-normal', 0, taken.lane, 0, taken.depth, { alpha: 1 - since / 1300 })); return; }
    const run = Math.min(1, since / 480), x = taken.lane * (1 - run * .7), depth = taken.depth + (3.05 - taken.depth) * run;
    // It closes in behind them while they beat on the glass.
    const near = Math.min(1, since / GRAB), hunter = taken.chase + (3.75 - taken.chase) * Math.pow(near, 1.4), frame = Math.floor(since / 60) % 6;
    const monster = (place, options) => sprite(by, frame, place, kind === 'ceiling' ? 2.5 : 0, hunter, { flip: kind === 'ceiling', ...options });
    throughGlass(() => {
      if (kind === 'door' || kind === 'floor') drawLair(from, 1000);
      if (since < GRAB) {
        if (kind !== 'blackout' || since > 300) monster(kind === 'wall' ? .5 * (1 - near) : .12, { alpha: Math.min(1, since / 200) });
        if (run < 1) { sprite(resident + '-normal', Math.floor(since / 60) % 6, x, 0, depth); return; }
        const beat = Math.floor((since - 480) / 125);
        if (beat !== taken.beat) { taken.beat = beat; sound.pound(); if (beat === 1) sound.scream((GONE - since) / 1000); }
        sprite(panic, beat % 4, x, 0, 3.05);
        return;
      }
      if (!taken.grabbed) { taken.grabbed = true; sound.snap(); navigator.vibrate?.([60, 40, 160]); }
      const pull = Math.min(1, (since - GRAB) / (GONE - GRAB)), hard = Math.max(0, (pull - .3) / .7), haul = hard * hard, jerk = (Math.random() - .5) * .07 * (1 - haul);
      if (pull >= 1) return;
      if (kind === 'blackout') { // the light goes, and when it comes back there is nobody there
        if (pull < .35) { sprite(panic, 4, x + jerk, 0, 3.05); sprite(by, frame, x + .1, 0, 3.2, { alpha: .9 }); }
        return;
      }
      const limp = pull > .6 ? 5 : 4;
      if (kind === 'ceiling') { sprite(by, frame, x, 2.5 + haul * 2.6, 3.2, { flip: true }); sprite(panic, 4, x + jerk, haul * 2.8, 3.05); }
      else if (kind === 'floor') {
        ctx.beginPath(); ctx.rect(0, 0, WIDTH, project(0, 0, 3.12)[1]); ctx.clip();
        sprite(panic, 4, x + jerk, -2.2 * haul, 3.12); sprite(by, frame, x, -1.3 * haul, 3.05);
      } else if (kind === 'door') { const back = 3.05 + (from.start - 3.05) * haul, room = (side * 1.5 - x) * haul; sprite(panic, limp, x + jerk + room, 0, back, { turn: -.5 * side * haul }); sprite(by, frame, x + .25 * side + room, 0, back + .05); }
      else { const back = 3.05 + 9 * haul; sprite(panic, limp, x + jerk, 0, back, { turn: .35 * haul }); sprite(by, frame, x, 0, back - .04, { alpha: .95 }); }
    });
    if (kind === 'blackout' && since > GRAB + 280 && since < GONE + 150) { ctx.fillStyle = '#000'; ctx.fillRect(...DOOR); }
    // Then it comes to see who shut the doors.
    const look = since - GONE - 200;
    if (look > 0) {
      if (!taken.seen) { taken.seen = true; sound.breath(); }
      throughGlass(() => face(by, WIDTH / 2 + 30, 330, 520 + look * .12, Math.min(1, look / 120) * Math.min(1, (LOOKED - since) / 160)));
    }
  }

  const throughGlass = draw => { ctx.save(); ctx.beginPath(); ctx.rect(...DOOR); ctx.clip(); draw(); ctx.restore(); };

  // The doors are glass, so the shaft goes by behind them while the lift moves.
  function drawShaft(time) {
    ctx.fillStyle = '#06080b'; ctx.fillRect(...DOOR);
    const roll = (time * .55) % 250;
    for (let y = DOOR[1] - 250 + roll; y < DOOR[1] + DOOR[3]; y += 250) {
      ctx.fillStyle = '#2a3034'; ctx.fillRect(DOOR[0], y, DOOR[2], 30);
      ctx.fillStyle = '#3d464b'; ctx.fillRect(DOOR[0], y, DOOR[2], 4);
      ctx.fillStyle = 'rgba(255,214,150,.32)'; ctx.fillRect(WIDTH / 2 - 26, y + 108, 52, 7);
    }
  }

  // Shut out, it throws itself at the glass and stays there while the lift pulls away.
  function startSlam(row, time) {
    const index = row.people.findIndex(person => person.key === row.slam.key), person = row.people[index], ambush = row.slam.key === 'ambush' && chaser?.round === row.round ? chaser : null;
    if (!person && !MONSTERS[row.slam.resident]) return;
    const x = WIDTH / 2 + (Math.random() - .5) * 90, y = 250 + Math.random() * 130;
    const cracks = Array.from({ length: 11 }, (_, i) => {
      let angle = i / 11 * Math.PI * 2 + Math.random() * .4, length = 0;
      return [[x, y], ...Array.from({ length: 3 }, () => {
        length += 26 + Math.random() * 56; angle += (Math.random() - .5) * .5;
        return [x + Math.cos(angle) * length, y + Math.sin(angle) * length];
      })];
    });
    slam = { round: row.round, at: time, resident: row.slam.resident, look: person?.look, lane: person ? LANES[index % LANES.length] : 0, depth: Math.max(3.35, person ? walkDepth(person, time) : ambush ? rushAt(ambush, Math.max(0, time - ambush.burstAt)).depth : 6), cracks, hit: false };
  }
  const slamAge = time => slam && lift?.round === slam.round && lift.phase === 'travel' ? time - slam.at : -1;
  function drawSlamBody(since) {
    if (since < 0) return;
    // One that was walking backwards turns round to do this.
    const sheet = MONSTERS[slam.resident] ? slam.resident : slam.resident + '-' + SHEET[slam.look === 'backwards' ? 'normal' : slam.look];
    if (calm) {
      if (since < 1200) sprite(sheet, 0, slam.lane, 0, slam.depth, { alpha: 1 - since / 1200 });
      return;
    }
    if (!slam.hit && since >= HIT) { slam.hit = true; sound.slam(); navigator.vibrate?.([140, 40, 200]); }
    if (since < HIT) {
      const rush = Math.pow(since / HIT, 3);
      throughGlass(() => sprite(sheet, Math.floor(since / 55) % 6, slam.lane * (1 - rush), 0, slam.depth + (3.02 - slam.depth) * rush));
      return;
    }
    const slide = Math.max(0, since - LET_GO), jolt = since < HIT + 260 ? (Math.random() - .5) * 34 : 0;
    if (slide < 700) throughGlass(() => {
      const image = picture('face-' + slam.resident); if (!ready(image)) return;
      // Squashed a little wider than it is tall, the way a face is against a pane.
      const press = 1 + .14 * Math.min(1, (since - HIT) / 90);
      ctx.drawImage(image.source, WIDTH / 2 + jolt - 280 * press, 40 + jolt + slide * slide / 520, 560 * press, 700);
    });
  }
  function hand(x, y, turn) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.beginPath(); ctx.ellipse(0, 12, 27, 33, 0, 0, Math.PI * 2);
    for (const [dx, dy, a, long] of [[-24, -34, -.32, 27], [-8, -46, -.1, 33], [10, -45, .1, 32], [26, -34, .3, 26], [-40, 8, -1.15, 21]]) { ctx.moveTo(dx, dy); ctx.ellipse(dx, dy, 7.5, long, a, 0, Math.PI * 2); }
    ctx.fill(); ctx.restore();
  }
  function drawGlass(open, since, shutOut) {
    const slide = open * 200;
    PANES.forEach(([x, y, w, h], index) => {
      const at = x + (index ? slide : -slide);
      ctx.save(); ctx.beginPath(); ctx.rect(...DOOR); ctx.clip(); ctx.beginPath(); ctx.rect(at, y, w, h); ctx.clip();
      ctx.fillStyle = 'rgba(150,190,205,.07)'; ctx.fillRect(at, y, w, h);
      ctx.fillStyle = 'rgba(225,240,248,.07)';
      for (const [from, wide] of [[30, 34], [86, 12]]) { ctx.beginPath(); ctx.moveTo(at + from, y); ctx.lineTo(at + from + wide, y); ctx.lineTo(at + from + wide - 120, y + h); ctx.lineTo(at + from - 120, y + h); ctx.fill(); }
      ctx.restore();
    });
    if (calm || open > 0) return;
    if (shutOut > 620) { // two hands that were on the outside, dragged down when they were pulled away
      const drag = Math.min(1, Math.max(0, shutOut - GRAB) / 500) * 70;
      ctx.fillStyle = 'rgba(214,232,238,.32)'; hand(560, 330 + drag, -.12); hand(706, 344 + drag * .7, .16);
    }
    if (since < HIT) return;
    // Left on the glass until the doors next open.
    const creep = Math.min(46, Math.max(0, since - LET_GO) / 22);
    ctx.fillStyle = 'rgba(214,232,238,.3)'; hand(528, 392 + creep, -.2); hand(752, 356 + creep, .24);
    ctx.strokeStyle = 'rgba(232,242,248,.75)'; ctx.lineWidth = 1.7; ctx.lineJoin = 'bevel';
    ctx.save(); ctx.beginPath(); ctx.rect(...DOOR); ctx.clip();
    for (const line of slam.cracks) { ctx.beginPath(); line.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.stroke(); }
    ctx.restore();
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

  function draw() {
    frameId = showing ? requestAnimationFrame(draw) : 0;
    if (!showing || document.hidden) return;
    const gap = performance.now() - drawnAt; drawnAt += gap; pace(gap);
    offset += Math.max(-gap * .05, Math.min(gap * .05, target - offset));
    const time = lift?.paused ? lift.serverNow : now();
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.globalAlpha = 1;
    ctx.fillStyle = '#030405'; ctx.fillRect(0, 0, WIDTH, HEIGHT);
    if (death) return drawDeath();
    const shut = shutTime(time), open = doorsOpen(time), scared = scareAge(time), since = slamAge(time), burst = ambushAge(time), shutOut = takenAge(time);
    const shake = !calm && ((burst >= 0 && burst < 220) || (shutOut >= GRAB && shutOut < GRAB + 260) || (since >= HIT && since < HIT + 420) || (lift?.scare?.kind === 'bang' && scared >= 0 && scared < 420));
    ctx.save();
    if (shake) ctx.translate((Math.random() - .5) * 22, (Math.random() - .5) * 16);
    const backdrop = picture('bg-' + BACKDROPS[lift ? lift.floor % BACKDROPS.length : 0]);
    if (ready(backdrop)) ctx.drawImage(backdrop.source, 0, 0, WIDTH, HEIGHT);
    // Once the doors are shut and it has let go, the lift is on its way.
    if (lift?.phase === 'travel' && open === 0 && time - lift.closedAt > (lift.taken ? LOOKED : lift.slam ? LET_GO : 420)) drawShaft(time);
    // Whoever was stepping in as the doors shut finishes the step.
    const people = !lift ? [] : lift.phase === 'open' ? lift.people : time - lift.closedAt < 900 ? lift.people.map(person => person.aboard ? person : null) : [];
    const inside = people.map(person => Boolean(person) && boarded(person, time, shut));
    const things = [];
    people.forEach((person, index) => { if (person && !inside[index] && time >= person.appearsAt) things.push({ depth: walkDepth(person, time), run: () => drawPerson(person, index, time, shut, false) }); });
    if (burst >= 0) {
      const at = shut === null ? burst : Math.min(burst, (lift.ambush.arriveAt - lift.ambush.burstAt) * .96);
      drawLair(lift.ambush, burst); things.push({ depth: rushAt(lift.ambush, at).depth, run: () => drawAmbush(lift.ambush, at) });
    }
    for (const thing of things.sort((a, b) => b.depth - a.depth)) thing.run();
    if (burst >= 0 && blackedOut(lift.ambush, burst)) { ctx.fillStyle = 'rgba(0,0,0,.97)'; ctx.fillRect(0, 0, WIDTH, HEIGHT); }
    drawTaken(shutOut);
    drawSlamBody(since);
    // Something looking in from the shaft.
    if (lift?.scare?.kind === 'window' && scared >= 0 && scared < 700 && open < .1) throughGlass(() => face(lift.scare.face, WIDTH / 2 + 60, 300 + scared * .12, 430, calm ? .4 : .92));
    drawDoors(open);
    drawGlass(open, since, shutOut);
    const cabin = picture('cabin');
    if (ready(cabin)) { if (!front) bakeFront(cabin); ctx.drawImage(front, 0, 0, WIDTH, HEIGHT); }
    // Whoever has just stepped over the sill is now on this side of the wall.
    people.forEach((person, index) => { if (inside[index]) drawPerson(person, index, time, shut, true); });
    ctx.fillStyle = '#ff4a3d'; ctx.font = '700 34px ui-monospace, Consolas, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(lift && lift.round >= 0 ? (lift.phase === 'travel' ? '▲ ' : '') + lift.floor : '—', WIDTH / 2, 69);
    if (!calm && lift?.scare?.kind === 'flash' && scared >= 0 && scared < 330) {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, WIDTH, HEIGHT);
      face(lift.scare.face, WIDTH / 2 + (Math.random() - .5) * 26, HEIGHT * .56 + (Math.random() - .5) * 20, 1050 + scared);
    }
    ctx.restore();
    // The lamp: tired on some floors, never faster than three dips a second.
    if (!calm && lift && lift.floor % BACKDROPS.length === 1 && Math.sin(time / 190) + Math.sin(time / 73) > 1.55) { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, WIDTH, HEIGHT); }
    // One blink of the lamp as something drops its disguise.
    if (!calm && time - heard.blink >= 0 && time - heard.blink < 80) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(0, 0, WIDTH, HEIGHT); }
    // It is in here. The light goes, and the server has the last word.
    if (lift?.phase === 'open') {
      const intruder = lift.people.find((person, index) => person.look !== 'normal' && inside[index]);
      const inAt = intruder ? intruder.arriveAt + 300 : lift.ambush && time >= lift.ambush.arriveAt && (shut === null || shut >= lift.ambush.arriveAt) ? lift.ambush.arriveAt : Infinity;
      if (time >= inAt) { ctx.fillStyle = calm ? 'rgba(0,0,0,.8)' : '#000'; ctx.fillRect(0, 0, WIDTH, HEIGHT); if (heard.inside !== lift.round) { heard.inside = lift.round; sound.silence(); sound.snap(); } }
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
    else if (since > hit && since < (rush ? 2.1 : 5.3)) face(death.result.killer, WIDTH / 2 + (Math.random() - .5) * 30, HEIGHT * .58 + (Math.random() - .5) * 24, 1000 + (since - hit) * 160);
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
  function showStart() {
    const card = openPanel('start');
    el('h2', t('liftName'), card);
    el('p', t('liftIntro'), card); how(card);
    el('p', t('liftWarn'), card, 'lift-warn');
    toggles(card);
    const row = el('div', undefined, card, 'lift-actions');
    button(t('liftBack'), row, close);
    if (hasMates()) button(t('liftTable'), row, () => { close(); askTable(); });
    button(t('liftSolo'), row, startSolo, 'primary');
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
    const monster = result.look === 'ambush', entry = picture(monster ? 'face-' + result.killer : result.killer + '-' + SHEET[result.look]);
    if (!ready(entry)) return;
    const small = el('canvas', undefined, card, 'lift-portrait'); small.width = monster ? 192 : 160; small.height = monster ? 240 : 336;
    const g = small.getContext('2d');
    if (monster) g.drawImage(entry.source, 0, 0, 192, 240); else paint(entry, 0, 0, 240, 504, 0, result.look === 'floating' ? -22 : 0, 160, 336, g);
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
    const choosing = Boolean(player) && lift.phase === 'open';
    shutButton.hidden = !choosing; holdButton.hidden = !choosing || !table;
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
    report = { round, text: lines.join(' '), bad: left.length > 0, at: row.closedAt + (row.taken && !calm ? LOOKED : row.slam && !calm ? 1000 : 350) };
  }
  function followSound() {
    if (!active() || !showing) return;
    sound.motor(lift.phase === 'travel');
    sound.unease(.03 + .05 * Math.max(0, lift.round) / lift.rounds);
    if (lift.phase === 'open' && heard.open !== lift.round) { heard.open = lift.round; steps = new Map(); stageFilms(lift); sound.ding(); sound.doors(); }
    if (lift.phase === 'travel' && heard.shut !== lift.round) { heard.shut = lift.round; sound.doors(); }
  }

  // ---------------------------------------------------------------- the server's word
  function show(value) {
    if (showing === value) return;
    showing = value; stage.hidden = !value; onShow(value);
    if (value) { if (!frameId) frameId = requestAnimationFrame(draw); return; }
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
    if (row.ambush) { row.ambush.start = ambushStart(row.ambush, row.people); chaser = { ...row.ambush, round: row.round }; }
    if (newSigns) preload(row);
    if (row.status === 'active') {
      if (fresh) { stopDeath(); shut(); heard = {}; slam = taken = pressed = chaser = report = null; steps = new Map(); watched = row.id; preload(row, true); lessons = learn(row); }
      if (panelKind === 'start' || panelKind === 'result') shut();
      if (stored('locly-lift-warned') !== '1') { if (panelKind !== 'warn') showWarning(); }
      else if (row.phase === 'brief') { if (panelKind !== 'brief') showBrief(); }
      else if (row.notice) { if (panelKind !== 'change') { showBrief(row.notice); sound.knock(); } }
      else if (panelKind === 'brief' || panelKind === 'change') shut();
      if (row.slam && slam?.round !== row.round) startSlam(row, now());
      if (row.taken && taken?.round !== row.round) startTaken(row, now());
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

  return { open, close, update, sync, render: () => { if (showing) paintOverlays(); }, showing: () => showing, busy: () => showing && active() };
};
