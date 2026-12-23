// "Ca đêm nhà B7": draws the night-shift lift. The server (features/tea/lift.js) decides everything;
// this only shows what it was told, on the camera that rendered the art (tools/lift-art/places.py).
window.TeaLiftUI = function ({ api, t, toast, myId, hasMates, send, askTable, onShow }) {
  const ART = '/assets/tea/lift/', V = '?v=2';
  const WIDTH = 1280, HEIGHT = 720, FOCAL = 22 / 36 * 1280, HORIZON = 324, EYE = 1.5;
  const FAR = 11, NEAR = 3.15, LANES = [-.3, .32, -.06, .2];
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
    <div class="lift-controls" hidden><p class="lift-votes"></p><div><button type="button" class="lift-hold" data-act="hold"></button><button type="button" class="lift-shut" data-act="shut"></button></div></div>
    <div class="lift-panel" hidden></div>`;
  const $ = selector => stage.querySelector(selector);
  const canvas = $('.lift-canvas'), ctx = canvas.getContext('2d');
  const panel = $('.lift-panel'), controls = $('.lift-controls'), videoBox = $('.lift-videos');
  const el = (tag, text, parent, cls) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (cls) node.className = cls; parent?.append(node); return node; };

  let showing = false, lift = null, offset = 0, frameId = 0, panelKind = '', quitArmed = 0;
  let watched = null, resultShown = null, death = null, slam = null, taken = null, heard = {}, steps = new Map();
  const images = new Map(), videos = new Map();
  const now = () => Date.now() + offset;
  const mine = () => lift?.players.find(player => player.id === myId());
  const active = () => lift?.status === 'active';

  // ---------------------------------------------------------------- assets
  function picture(name) {
    let image = images.get(name);
    if (!image) { image = new Image(); image.src = ART + name + '.webp' + V; images.set(name, image); image.decode?.().catch(() => {}); } // decoded now, not in the frame it jumps out
    return image;
  }
  const ready = image => image.complete && image.naturalWidth > 0;
  // Everything this night can show, fetched at the start so nothing pops in late and nothing gives a ghost away.
  function preload(row) {
    const sheets = new Set(['normal', 'panic', ...row.tells.map(tell => SHEET[tell])]);
    for (const kind of BACKDROPS) picture('bg-' + kind);
    picture('cabin'); picture('doors');
    for (const resident of row.cast) {
      picture('face-' + resident);
      for (const sheet of sheets) picture(resident + '-' + sheet);
    }
    for (const monster of Object.keys(MONSTERS)) { picture(monster); picture('face-' + monster); }
    for (const resident of [...row.cast, ...Object.keys(MONSTERS)]) {
      if (!videos.has(resident) && !calm) {
        const video = el('video', undefined, videoBox);
        video.muted = true; video.playsInline = true; video.preload = 'auto'; video.hidden = true;
        video.setAttribute('muted', ''); video.setAttribute('playsinline', '');
        video.src = ART + 'kill-' + resident + '.mp4' + V;
        videos.set(resident, video);
      }
    }
    for (const style of ['lunge', 'ceiling', 'behind', 'rush']) sound.load(style, ART + 'kill-' + style + '.mp3' + V);
  }
  const loaded = () => { const all = [...images.values()]; return all.length ? all.filter(image => image.complete).length / all.length : 1; };

  // ---------------------------------------------------------------- drawing
  const project = (x, height, depth) => [WIDTH / 2 + x * FOCAL / depth, HORIZON + (EYE - height) * FOCAL / depth];
  const walkDepth = (person, time) => NEAR + (FAR - NEAR) * Math.pow(1 - Math.max(0, Math.min(1, (time - person.appearsAt) / Math.max(1, person.arriveAt - person.appearsAt))), 1.7);
  // One frame of a sheet, standing on `foot` metres. turn is in radians; flip hangs it upside down from there.
  function sprite(name, frame, x, foot, depth, { turn = 0, flip = false, alpha = 1 } = {}) {
    const image = picture(name); if (!ready(image)) return;
    const [w, h] = MONSTERS[name] || [240, 504], scale = FOCAL / depth / 240, [px, py] = project(x, foot, depth);
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(px, py); ctx.rotate(turn); if (flip) ctx.scale(1, -1);
    ctx.drawImage(image, frame * w, 0, w, h, -w * scale / 2, -h * scale, w * scale, h * scale); ctx.restore();
  }
  function drawPerson(person, index, time) {
    const walk = Math.max(1, person.arriveAt - person.appearsAt);
    let progress = Math.min(1, (time - person.appearsAt) / walk), alpha = 1, lane = LANES[index % LANES.length];
    // Slow enough near the doors to be read before it matters.
    let depth = walkDepth(person, time);
    if (person.aboard) {
      const inside = (time - person.arriveAt) / 420;
      if (inside >= 1) return;
      depth = NEAR - inside * 1.2; lane *= 1 + inside * 1.6; alpha = 1 - inside;
    }
    // Until revealAt it is just the neighbour; then it is not.
    const look = time >= person.revealAt ? person.look : 'normal';
    const floats = look === 'floating', sheet = picture(person.resident + '-' + SHEET[look]);
    const raise = floats ? .2 + Math.sin(time / 420) * .025 : 0;
    const [x, ground] = project(lane, 0, depth);
    const height = 2.1 * FOCAL / depth, width = height * 240 / 504, top = project(lane, 2.1 + raise, depth)[1];
    ctx.globalAlpha = alpha * Math.min(1, .2 + progress * 1.6);
    if (look !== 'noshadow') {
      ctx.fillStyle = 'rgba(0,0,0,.5)';
      ctx.beginPath(); ctx.ellipse(x, ground, width * .27, width * .065, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (ready(sheet)) {
      const frame = floats || person.aboard ? 0 : Math.floor((time - person.appearsAt) / 130) % 6;
      ctx.drawImage(sheet, frame * 240, 0, 240, 504, x - width / 2, top, width, height);
    }
    ctx.globalAlpha = 1;
    if (!person.aboard && !floats) {
      const beat = Math.floor((time - person.appearsAt) / 390);
      if (steps.get(person.key) !== beat) { steps.set(person.key, beat); sound.step(.12 + .7 * progress * progress); }
    }
  }
  function doorsOpen(time) {
    if (!lift || lift.round < 0) return 0;
    if (lift.phase === 'open') return Math.max(0, Math.min(1, (time - lift.openAt) / 650));
    if (!lift.closedAt) return 0;
    return Math.max(0, 1 - (time - lift.closedAt) / 380);
  }
  function drawDoors(open) {
    const image = picture('doors'); if (!ready(image)) return;
    const slide = open * 200, half = WIDTH / 2;
    ctx.drawImage(image, 0, 0, half, HEIGHT, -slide, 0, half, HEIGHT);
    ctx.drawImage(image, half, 0, half, HEIGHT, half + slide, 0, half, HEIGHT);
  }
  function face(resident, x, y, height, alpha = 1) {
    const image = picture('face-' + resident); if (!ready(image)) return;
    ctx.globalAlpha = alpha; ctx.drawImage(image, x - height * .4, y - height / 2, height * .8, height); ctx.globalAlpha = 1;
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
  // Where it is `since` ms after it broke loose. A moment to come out, then it only gets faster.
  function rushAt(ambush, since) {
    const total = ambush.arriveAt - ambush.burstAt, out = Math.min(1, since / (total * .24));
    const run = Math.max(0, Math.min(1, (since - total * .24) / (total * .76))), start = { ceiling: 9.5, wall: 9, door: 7.6, floor: 6.6, blackout: 7 }[ambush.kind];
    return { out, run, depth: start + (NEAR - start) * Math.pow(run, 1.3) };
  }
  function drawAmbush(ambush, since) {
    const { out, run, depth } = rushAt(ambush, since), frame = Math.floor(since / 48) % 6, shiver = calm ? 0 : (Math.random() - .5) * .05;
    if (ambush.kind === 'ceiling') sprite('crawler', frame, Math.sin(since / 120) * .22 * (1 - run) + shiver, 2.68 - .42 * Math.pow(run, 3), depth, { flip: true, alpha: out });
    else if (ambush.kind === 'wall') { const reach = Math.pow(run, 4); sprite('crawler', frame, 1.24 * (1 - reach) + shiver, 1.35 * (1 - reach), depth, { turn: -Math.PI / 2 * (1 - reach), alpha: out }); }
    else if (ambush.kind === 'door') {
      ctx.save();
      // Never past the frame until it is out of the room.
      if (out < 1) { ctx.beginPath(); ctx.rect(0, 0, project(1.26, 0, depth)[0], HEIGHT); ctx.clip(); }
      sprite('runner', frame, 1.75 - .95 * out - .8 * Math.min(1, run * 1.7) + shiver, 0, depth); ctx.restore();
    } else if (ambush.kind === 'floor') {
      ctx.save();
      if (out < 1) { ctx.beginPath(); ctx.rect(0, 0, WIDTH, project(0, 0, depth)[1]); ctx.clip(); }
      sprite('crawler', out < 1 ? 0 : frame, shiver, -1.3 * (1 - out), depth); ctx.restore();
    } else if (out >= 1) sprite('runner', frame, .1 * (1 - run) + shiver, 0, depth);
  }
  // What it leaves in the corridor: the open door it came from, the puddle it came out of.
  function drawLair(kind, since) {
    if (kind === 'door') {
      const swing = Math.min(1, since / 90), corners = [[8.06, 2.08], [8.06, 0], [8.06 - .92 * swing, 0], [8.06 - .92 * swing, 2.08]];
      ctx.fillStyle = '#020203'; ctx.beginPath(); for (const [y, height] of corners) ctx.lineTo(...project(1.24, height, y)); ctx.fill();
    } else if (kind === 'floor') {
      const [x, y] = project(0, 0, 6.6), wide = 105 * Math.min(1, since / 180 + .3);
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
    const since = row.ambush ? row.closedAt - row.ambush.burstAt : -1;
    taken = { ...row.taken, at: time, lane: LANES[index % LANES.length], depth: Math.min(FAR, walkDepth(person, row.closedAt)), chase: since > 0 ? rushAt(row.ambush, since).depth : 9, beat: -1, grabbed: false, seen: false };
  }
  const takenAge = time => taken && lift?.round === taken.round && lift.phase === 'travel' ? time - taken.at : -1;
  function drawTaken(since) {
    if (since < 0 || since > LOOKED) return;
    const { kind, by, resident } = taken, panic = resident + '-panic';
    if (calm) { if (since < 1300) throughGlass(() => sprite(resident + '-normal', 0, taken.lane, 0, taken.depth, { alpha: 1 - since / 1300 })); return; }
    const run = Math.min(1, since / 480), x = taken.lane * (1 - run * .7), depth = taken.depth + (3.05 - taken.depth) * run;
    // It closes in behind them while they beat on the glass.
    const near = Math.min(1, since / GRAB), hunter = taken.chase + (3.75 - taken.chase) * Math.pow(near, 1.4), frame = Math.floor(since / 60) % 6;
    const monster = (place, options) => sprite(by, frame, place, kind === 'ceiling' ? 2.5 : 0, hunter, { flip: kind === 'ceiling', ...options });
    throughGlass(() => {
      if (kind === 'door' || kind === 'floor') drawLair(kind, 1000);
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
      } else if (kind === 'door') { const back = 3.05 + 4.55 * haul; sprite(panic, limp, x + jerk + (1.5 - x) * haul, 0, back, { turn: -.5 * haul }); sprite(by, frame, x + .25 + (1.5 - x) * haul, 0, back + .05); }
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
    const index = row.people.findIndex(person => person.key === row.slam.key), person = row.people[index], ambush = row.slam.key === 'ambush' ? row.ambush : null;
    if (!person && !MONSTERS[row.slam.resident]) return;
    const x = WIDTH / 2 + (Math.random() - .5) * 90, y = 250 + Math.random() * 130;
    const cracks = Array.from({ length: 11 }, (_, i) => {
      let angle = i / 11 * Math.PI * 2 + Math.random() * .4, length = 0;
      return [[x, y], ...Array.from({ length: 3 }, () => {
        length += 26 + Math.random() * 56; angle += (Math.random() - .5) * .5;
        return [x + Math.cos(angle) * length, y + Math.sin(angle) * length];
      })];
    });
    slam = { round: row.round, at: time, resident: row.slam.resident, look: person?.look, lane: person ? LANES[index % LANES.length] : 0, depth: person ? walkDepth(person, row.closedAt) : ambush ? rushAt(ambush, Math.max(0, row.closedAt - ambush.burstAt)).depth : 6, cracks, hit: false };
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
      ctx.drawImage(image, WIDTH / 2 + jolt - 280 * press, 40 + jolt + slide * slide / 520, 560 * press, 700);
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
  const shade = ctx.createRadialGradient(WIDTH / 2, HEIGHT / 2, 240, WIDTH / 2, HEIGHT / 2, 780);
  shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,.82)');
  const grainFill = ctx.createPattern(grain, 'repeat');

  function draw() {
    frameId = showing ? requestAnimationFrame(draw) : 0;
    if (!showing || document.hidden) return;
    const time = lift?.paused ? lift.serverNow : now();
    ctx.fillStyle = '#030405'; ctx.fillRect(0, 0, WIDTH, HEIGHT);
    if (death) return drawDeath();
    const open = doorsOpen(time), scared = scareAge(time), since = slamAge(time), burst = ambushAge(time), shutOut = takenAge(time);
    const shake = !calm && ((burst >= 0 && burst < 220) || (shutOut >= GRAB && shutOut < GRAB + 260) || (since >= HIT && since < HIT + 420) || (lift?.scare?.kind === 'bang' && scared >= 0 && scared < 420));
    ctx.save();
    if (shake) ctx.translate((Math.random() - .5) * 22, (Math.random() - .5) * 16);
    const backdrop = picture('bg-' + BACKDROPS[lift ? lift.floor % BACKDROPS.length : 0]);
    if (ready(backdrop)) ctx.drawImage(backdrop, 0, 0);
    // Once the doors are shut and it has let go, the lift is on its way.
    if (lift?.phase === 'travel' && open === 0 && time - lift.closedAt > (lift.taken ? LOOKED : lift.slam ? LET_GO : 420)) drawShaft(time);
    const people = lift?.phase === 'open' ? lift.people : [];
    const walking = people.map((person, index) => ({ person, index })).filter(({ person }) => !person.aboard && time >= person.appearsAt);
    const things = walking.map(({ person, index }) => ({ depth: walkDepth(person, time), run: () => drawPerson(person, index, time) }));
    if (burst >= 0) { drawLair(lift.ambush.kind, burst); things.push({ depth: rushAt(lift.ambush, burst).depth, run: () => drawAmbush(lift.ambush, burst) }); }
    for (const thing of things.sort((a, b) => b.depth - a.depth)) thing.run();
    if (burst >= 0 && blackedOut(lift.ambush, burst)) { ctx.fillStyle = 'rgba(0,0,0,.97)'; ctx.fillRect(0, 0, WIDTH, HEIGHT); }
    drawTaken(shutOut);
    drawSlamBody(since);
    // Something looking in from the shaft.
    if (lift?.scare?.kind === 'window' && scared >= 0 && scared < 700 && open < .1) throughGlass(() => face(lift.scare.face, WIDTH / 2 + 60, 300 + scared * .12, 430, calm ? .4 : .92));
    drawDoors(open);
    drawGlass(open, since, shutOut);
    const cabin = picture('cabin');
    if (ready(cabin)) ctx.drawImage(cabin, 0, 0);
    // Whoever has just stepped over the sill is now on this side of the wall.
    people.forEach((person, index) => { if (person.aboard) drawPerson(person, index, time); });
    ctx.fillStyle = '#ff4a3d'; ctx.font = '700 34px ui-monospace, Consolas, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(lift && lift.round >= 0 ? (lift.phase === 'travel' ? '▲ ' : '') + lift.floor : '—', WIDTH / 2, 69);
    if (!calm && lift?.scare?.kind === 'flash' && scared >= 0 && scared < 330) {
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, WIDTH, HEIGHT);
      face(lift.scare.face, WIDTH / 2 + (Math.random() - .5) * 26, HEIGHT * .56 + (Math.random() - .5) * 20, 1050 + scared);
    }
    ctx.restore();
    // The lamp: tired on some floors, never faster than three dips a second.
    if (!calm && lift && lift.floor % BACKDROPS.length === 1 && Math.sin(time / 190) + Math.sin(time / 73) > 1.55) { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, WIDTH, HEIGHT); }
    ctx.fillStyle = shade; ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.save(); ctx.globalAlpha = .055; const shift = calm ? 0 : Math.floor(time / 60) % 7 * 23;
    ctx.translate(shift, shift * 2); ctx.fillStyle = grainFill; ctx.fillRect(-shift, -shift * 2, WIDTH, HEIGHT); ctx.restore();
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
  function showStart() {
    const card = openPanel('start');
    el('h2', t('liftName'), card);
    for (const key of ['liftIntro', 'liftHow1', 'liftHow2', 'liftHow3', 'liftHow4']) el('p', t(key), card);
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
    el('h2', t('liftName'), card); el('p', t('liftWarn'), card, 'lift-warn'); for (const key of ['liftHow1', 'liftHow2', 'liftHow3', 'liftHow4']) el('p', t(key), card);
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
  function showResult(result) {
    if (!lift) return;
    resultShown = lift.id;
    const card = openPanel('result');
    card.dataset.outcome = result.outcome;
    if (result.outcome === 'dead') {
      el('h2', t('liftDied', { clock: result.clock, floor: result.floor }), card);
      if (result.look !== 'ambush') el('p', t('liftKiller', { name: t('liftWho_' + result.killer) }), card);
      el('p', t(result.look === 'ambush' ? 'liftAmbush' : result.cause === 'abandoned' ? 'liftAbandoned' : result.look === 'normal' ? 'liftLeftBehind' : 'liftTell_' + result.look), card, 'lift-warn');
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
    $('.lift-lost').textContent = t('liftLost', { left: lift.left, max: lift.leftMax });
    const table = lift.mode === 'table', pressable = Boolean(player) && lift.phase === 'open' && !lift.paused;
    const shutButton = $('.lift-shut'), holdButton = $('.lift-hold');
    shutButton.textContent = t(table ? 'liftCloseVote' : 'liftClose'); holdButton.textContent = t('liftHold');
    const choosing = Boolean(player) && lift.phase === 'open';
    shutButton.hidden = !choosing; holdButton.hidden = !choosing || !table;
    shutButton.disabled = holdButton.disabled = !pressable;
    shutButton.setAttribute('aria-pressed', String(player?.choice === 'close')); holdButton.setAttribute('aria-pressed', String(player?.choice === 'hold'));
    const votes = $('.lift-votes');
    votes.replaceChildren();
    if (lift.paused) el('span', t('liftPaused'), votes);
    else if (!player) el('span', t('liftWatching'), votes);
    if (table) {
      for (const p of lift.players) el('b', `${p.choice === 'close' ? '🔒' : p.choice === 'hold' ? '✋' : '…'} ${p.name}`, votes, p.away ? 'away' : '');
      if (lift.phase === 'open') el('em', t('liftNeed', { count: lift.players.filter(p => p.choice === 'close').length, need: lift.need }), votes);
    }
  }
  // Things that depend on the clock rather than on a message from the server.
  function tick(time) {
    if (panelKind === 'brief' || panelKind === 'change') {
      const left = Math.max(0, Math.ceil((lift.phaseUntil - time) / 1000)), node = panel.querySelector('.lift-countdown');
      const text = loaded() < 1 ? t('liftLoading', { percent: Math.round(loaded() * 100) }) : t(panelKind === 'change' ? 'liftResume' : 'liftBriefing', { seconds: left });
      if (node && node.textContent !== text) node.textContent = text;
    }
  }
  function followSound() {
    if (!active() || !showing) return;
    sound.motor(lift.phase === 'travel');
    sound.unease(.03 + .05 * Math.max(0, lift.round) / lift.rounds);
    if (lift.phase === 'open' && heard.open !== lift.round) { heard.open = lift.round; steps = new Map(); sound.ding(); sound.doors(); }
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
  function update(row) {
    if (!row) return;
    if (lift && row.id === lift.id && row.version < lift.version) return;
    const voter = row.players.some(player => player.id === myId());
    // A shift of mine shows itself; someone else's, or an old one, waits to be asked for.
    if (!showing) { if (row.status !== 'active' || !voter) return; show(true); }
    const fresh = lift?.id !== row.id, newSigns = !fresh && lift.tells.join() !== row.tells.join();
    lift = row; offset = row.serverNow - Date.now();
    if (newSigns) preload(row);
    if (row.status === 'active') {
      if (fresh) { stopDeath(); shut(); heard = {}; slam = taken = null; steps = new Map(); watched = row.id; preload(row); }
      if (panelKind === 'start' || panelKind === 'result') shut();
      if (stored('locly-lift-warned') !== '1') { if (panelKind !== 'warn') showWarning(); }
      else if (row.phase === 'brief') { if (panelKind !== 'brief') showBrief(); }
      else if (row.notice) { if (panelKind !== 'change') { showBrief(row.notice); sound.knock(); } }
      else if (panelKind === 'brief' || panelKind === 'change') shut();
      if (row.slam && slam?.round !== row.round) startSlam(row, now());
      if (row.taken && taken?.round !== row.round) startTaken(row, now());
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
    if (!active() || !mine() || lift.phase !== 'open' || panelKind) return;
    sound.unlock(); sound.button();
    send({ choice, round: lift.round }, reply => { if (reply?.ok) update(reply.lift); else if (reply) toast(reply.error); });
  }
  function setCalm(value) { calm = value; sound.calm = value; store('locly-lift-calm', value ? '1' : '0'); if (lift && active()) preload(lift); paintOverlays(); }

  stage.addEventListener('click', event => {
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
    if (!showing || (event.code !== 'Space' && event.code !== 'Enter') || event.repeat || document.querySelector('dialog[open]') || event.target.closest?.('button,input,textarea,select')) return;
    event.preventDefault(); press('close');
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) sound.silence(); else followSound(); });

  return { open, close, update, sync, render: () => { if (showing) paintOverlays(); }, showing: () => showing, busy: () => showing && active() };
};
