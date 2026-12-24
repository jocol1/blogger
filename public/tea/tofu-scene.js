// The 3D board of "Đậu phụ né dao". Centimetres; the block stands still at the origin and the table slides past.
// Everything it draws is told to it each frame; the only things it remembers are pieces that are still falling.
window.TeaTofuScene = function (canvas) {
  'use strict';
  if (typeof THREE === 'undefined') return null;
  const M = window.TeaTofuMotion, R = window.TeaTofuRules, ART = '/assets/tea/tofu/', HIGH = 6;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: (devicePixelRatio || 1) < 1.8, powerPreference: 'high-performance' }); } catch { return null; }
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 16 / 9, 2, 700), world = new THREE.Group(), stage = new THREE.Group();
  scene.background = new THREE.Color('#1f3b3a'); scene.fog = new THREE.Fog('#1f3b3a', 190, 560); scene.add(world, stage);
  const sky = new THREE.HemisphereLight('#fff1d8', '#3a4a4a', 1.5), sun = new THREE.DirectionalLight('#ffe2b0', 2.1);
  sun.position.set(-30, 70, 40); scene.add(sky, sun);

  const GRAD = (() => { const t = new THREE.DataTexture(new Uint8Array([120, 200, 255]), 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
  const toon = (color, more) => new THREE.MeshToonMaterial({ color, gradientMap: GRAD, ...more }), INK = new THREE.MeshBasicMaterial({ color: '#1d1210', side: THREE.BackSide });
  const add = (parent, geometry, material, x = 0, y = 0, z = 0) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
  function painted(w, h, paint, repeat) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
    const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
    if (repeat) { texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(...repeat); }
    return texture;
  }

  // ---------------------------------------------------------------- the table
  const cloth = painted(64, 64, (g, w) => { g.fillStyle = '#b8372f'; g.fillRect(0, 0, w, w); g.fillStyle = '#f0dcc0'; g.fillRect(0, 0, w / 2, w / 2); g.fillRect(w / 2, w / 2, w / 2, w / 2); g.fillStyle = 'rgba(184,55,47,.45)'; g.fillRect(0, 0, w / 2, w / 2); }, [13, 34]);
  const table = add(world, new THREE.PlaneGeometry(170, 450), new THREE.MeshLambertMaterial({ map: cloth }), 0, -3.1, -185); table.rotation.x = -Math.PI / 2;
  const grain = painted(256, 512, (g, w, h) => {
    g.fillStyle = '#d9a869'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(120,70,30,${.06 + (i % 5) * .03})`; g.lineWidth = 1 + i % 3; const x = (i * 37) % w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 9, h * .3, x - 9, h * .7, x, h); g.stroke(); }
    for (let i = 0; i < 26; i++) { g.strokeStyle = 'rgba(90,48,20,.22)'; g.lineWidth = 1.4; const x = (i * 83) % w, y = (i * 131) % h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 40 - i * 3, y + 26); g.stroke(); }
  }, [1, 7]);
  add(world, new THREE.BoxGeometry(R.HALF * 2 + 2, 3, 336), [toon('#a8743f'), toon('#a8743f'), toon('#ffffff', { map: grain }), toon('#a8743f'), toon('#a8743f'), toon('#a8743f')], 0, -1.5, -146);
  // A line every half metre, so that the slide and the stages can be seen.
  for (let n = 1; n < 6; n++) add(world, new THREE.PlaneGeometry(R.HALF * 2, .5), new THREE.MeshBasicMaterial({ color: n < 5 ? '#7a4a24' : '#c8322b' }), 0, .04, -n * 60).rotation.x = -Math.PI / 2;
  const cyl = (a, b, h, s = 18) => new THREE.CylinderGeometry(a, b, h, s), ball = (r, s = 12) => new THREE.SphereGeometry(r, s, s);
  const dish = toon('#f4f0e6'), herb = toon('#4f9a3f'), herb2 = toon('#79b84a'), noodle = toon('#fbf7ea'), chilli = toon('#d8322a'), gold = toon('#e5a33c'), steel = toon('#aab8bd'), glass = toon('#8fc7b4');
  function plate(x, z, fill) { add(world, cyl(9.5, 6.5, 1.6, 26), dish, x, -2.3, z); fill(x, z); }
  const fills = [
    (x, z) => { for (let i = 0; i < 6; i++) add(world, new THREE.BoxGeometry(4, 3, 4), gold, x + (i % 3 - 1) * 4.4, i < 3 ? 0 : 2.6, z + (i % 2) * 3 - 1.5).rotation.y = i; },
    (x, z) => { for (let i = 0; i < 9; i++) { const leaf = add(world, new THREE.ConeGeometry(2.2, 6, 5), i % 2 ? herb : herb2, x + Math.sin(i * 2.4) * 4, .8, z + Math.cos(i * 2.4) * 4); leaf.rotation.set(Math.sin(i) * .9, i, Math.cos(i) * .9); } },
    (x, z) => { for (let i = 0; i < 7; i++) add(world, new THREE.TorusGeometry(2.4, .7, 6, 14), noodle, x + Math.sin(i * 2.1) * 3.6, -.6 + (i % 3) * .8, z + Math.cos(i * 2.1) * 3.6).rotation.x = Math.PI / 2 + .3 * Math.sin(i); },
    (x, z) => { for (let i = 0; i < 5; i++) { const c = add(world, new THREE.CapsuleGeometry(.7, 5, 3, 8), chilli, x + i * 1.6 - 3, -.4, z + (i % 2) * 2 - 1); c.rotation.set(Math.PI / 2, 0, i * .5); } },
  ];
  for (let n = 0; n < 15; n++) for (const side of [-1, 1]) {
    const z = -8 - n * 21 - (side > 0 ? 9 : 0), x = side * (31 + (n % 3) * 4);
    if ((n + (side > 0 ? 1 : 0)) % 3 === 2) { add(world, cyl(3.4, 2.7, 10), glass, x, 2, z); add(world, cyl(3, 3, .4), toon('#c98a3a'), x, 6.4, z); } else plate(x, z, fills[(n * 2 + (side > 0 ? 1 : 0)) % 4]);
  }
  const bulb = new THREE.MeshBasicMaterial({ color: '#ffd98a' });
  for (let n = 0; n < 9; n++) for (const side of [-1, 1]) add(world, ball(1.8), bulb, side * 58, 42 + (n % 2) * 3, -30 - n * 40);
  // The street behind her: lights out of focus, and her sign.
  const street = painted(1024, 512, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#0b1720'); sky.addColorStop(.5, '#1f3b3a'); sky.addColorStop(1, '#1f3b3a'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { const x = (i * 173) % w, y = h * .3 + (i * 97) % (h * .5), r = 6 + (i * 7) % 24, glow = g.createRadialGradient(x, y, 0, x, y, r); glow.addColorStop(0, ['#ffcf7a99', '#ff8a5a88', '#7ad0c088', '#fff0c099'][i % 4]); glow.addColorStop(.75, ['#ffcf7a55', '#ff8a5a44', '#7ad0c044', '#fff0c055'][i % 4]); glow.addColorStop(1, '#0000'); g.fillStyle = glow; g.fillRect(x - r, y - r, r * 2, r * 2); }
    g.fillStyle = '#c8322b'; g.fillRect(w / 2 - 210, 96, 420, 84); g.strokeStyle = '#ffe2a0'; g.lineWidth = 6; g.strokeRect(w / 2 - 204, 102, 408, 72); g.fillStyle = '#ffe9b8'; g.font = '900 46px "Segoe UI",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BÚN ĐẬU CÔ BA', w / 2, 140);
    // It fades into the evening on both sides, however wide the screen is.
    g.globalCompositeOperation = 'destination-out'; for (const side of [0, 1]) { const fade = g.createLinearGradient(side ? w : 0, 0, side ? w - 170 : 170, 0); fade.addColorStop(0, '#000'); fade.addColorStop(1, '#0000'); g.fillStyle = fade; g.fillRect(side ? w - 170 : 0, 0, 170, h); }
  });
  add(world, new THREE.PlaneGeometry(1000, 500), new THREE.MeshBasicMaterial({ map: street, fog: false, transparent: true, depthWrite: false }), 0, 150, -470);

  // ---------------------------------------------------------------- the woman with the knives
  const poses = {}, loader = new THREE.TextureLoader();
  const cook = add(world, new THREE.PlaneGeometry(75, 70), new THREE.MeshBasicMaterial({ transparent: true, fog: false, depthWrite: false }), 0, 30, -344); cook.visible = false;
  const loaded = Promise.all(['idle', 'raise', 'chop', 'shock', 'laugh'].map(name => loader.loadAsync(`${ART}cook-${name}.webp`).then(texture => { texture.colorSpace = THREE.SRGBColorSpace; poses[name] = texture; renderer.initTexture(texture); }).catch(() => {})));
  const bowl = new THREE.Group(); world.add(bowl); bowl.position.set(0, 0, -308);
  add(bowl, cyl(8, 5, 6, 26), toon('#e9e2d2'), 0, 3, 0); const sauce = add(bowl, cyl(7.3, 7.3, .5, 26), toon('#8a5a78'), 0, 5.7, 0);
  const pan = new THREE.Group(); stage.add(pan); pan.visible = false;
  add(pan, cyl(13, 10.5, 5, 30), toon('#2d2b2f'), 0, 0, 0); add(pan, cyl(12, 12, .4, 30), toon('#e3a02d'), 0, 2.4, 0); add(pan, new THREE.BoxGeometry(18, 1.6, 3), toon('#5a3520'), 21, 1.5, 0);
  // Drops: hot oil, or shrimp paste.
  const drops = Array.from({ length: 26 }, (_, n) => { const mesh = add(stage, ball(.55 + (n % 3) * .25, 7), toon('#ffffff')); mesh.visible = false; return mesh; });

  // ---------------------------------------------------------------- tofu
  const CREAM = new THREE.Color('#fff3d6'), SIDE = new THREE.Color('#efd9ad'), FRESH = new THREE.Color('#ffffff');
  // Extrudes a convex outline. Edges that a knife made are whiter. grow: a bit bigger all round, for the ink line.
  function solid(shape, geometry = new THREE.BufferGeometry(), grow = 0) {
    const cx = shape.reduce((sum, p) => sum + p[0], 0) / shape.length, cy = shape.reduce((sum, p) => sum + p[1], 0) / shape.length, position = [], color = [];
    const toward = (p, by) => { const dx = cx - p[0], dy = cy - p[1], d = Math.hypot(dx, dy) || 1, t = Math.min(.5, by / d); return [p[0] + dx * t, p[1] + dy * t]; };
    const base = grow ? shape.map(p => { const dx = p[0] - cx, dy = p[1] - cy, d = Math.hypot(dx, dy) || 1; return [p[0] + dx / d * grow * 1.35, p[1] + dy / d * grow * 1.35]; }) : shape;
    const high = HIGH + grow, rim = grow ? base : base.map(p => toward(p, .55)), edge = grow ? high : high - .5, low = grow ? -.1 : 0;
    const put = (tone, ...points) => { for (const [x, y, z] of points) { position.push(x, y, -z); color.push(tone.r, tone.g, tone.b); } };
    for (let i = 0; i < base.length; i++) {
      const j = (i + 1) % base.length, a = base[i], b = base[j], ra = rim[i], rb = rim[j], tone = shape[i][2] ? FRESH : SIDE;
      put(tone, [a[0], low, a[1]], [b[0], low, b[1]], [b[0], edge, b[1]], [a[0], low, a[1]], [b[0], edge, b[1]], [a[0], edge, a[1]]);
      if (!grow) put(CREAM, [a[0], edge, a[1]], [b[0], edge, b[1]], [rb[0], high, rb[1]], [a[0], edge, a[1]], [rb[0], high, rb[1]], [ra[0], high, ra[1]]);
      if (i && j) put(CREAM, [rim[0][0], high, rim[0][1]], [ra[0], high, ra[1]], [rb[0], high, rb[1]]);
    }
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    geometry.computeVertexNormals(); geometry.computeBoundingSphere();
    return geometry;
  }
  // The biggest place for a face: the middle, and how far the nearest edge is.
  function middle(shape) {
    let sum = 0, x = 0, y = 0;
    for (let i = 0; i < shape.length; i++) { const a = shape[i], b = shape[(i + 1) % shape.length], c = a[0] * b[1] - b[0] * a[1]; sum += c; x += (a[0] + b[0]) * c; y += (a[1] + b[1]) * c; }
    x /= 3 * sum; y /= 3 * sum; let room = 9;
    for (let i = 0; i < shape.length; i++) { const a = shape[i], b = shape[(i + 1) % shape.length], dx = b[0] - a[0], dy = b[1] - a[1]; room = Math.min(room, Math.abs((x - a[0]) * dy - (y - a[1]) * dx) / (Math.hypot(dx, dy) || 1)); }
    return { x, y, room };
  }
  function drawFace(mood) {
    return painted(256, 192, g => {
      const ink = '#2a1512'; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = ink;
      const line = (width, ...points) => { g.lineWidth = width; g.beginPath(); g.moveTo(...points[0]); for (const p of points.slice(1)) p.length > 2 ? g.quadraticCurveTo(...p) : g.lineTo(...p); g.stroke(); };
      const dot = (x, y, rx, ry, colour) => { g.fillStyle = colour; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };
      for (const side of [-1, 1]) {
        const x = 128 + side * 58;
        if (mood === 'hurt') { line(11, [x - 20, 48], [x + side * -2 + 14, 66], [x - 20, 86]); if (side < 0) { g.clearRect(x - 34, 34, 68, 66); line(11, [x - 20, 48], [x + 14, 66], [x - 20, 86]); } else { g.clearRect(x - 34, 34, 68, 66); line(11, [x + 20, 48], [x - 14, 66], [x + 20, 86]); } continue; }
        if (mood === 'happy') { line(11, [x - 24, 74], [x, 36, x + 24, 74]); dot(x + side * 14, 100, 15, 8, '#f2917f'); continue; }
        const big = mood === 'panic' || mood === 'cry' ? 1.2 : 1, small = mood === 'panic' ? .42 : mood === 'cry' ? .8 : mood === 'worried' ? .78 : 1;
        dot(x, 66, 27 * big, 32 * big, ink); dot(x, 67, 22 * big, 27 * big, '#fffdf6'); dot(x, 70, 17 * small, 22 * small, ink); dot(x - 6 * small, 61, 6 * small, 7 * small, '#fff'); dot(x + 6 * small, 79, 3 * small, 3 * small, '#fff');
        const tilt = mood === 'ok' ? -4 : mood === 'worried' ? 9 : 16; line(8, [x - side * 22, 22 - (mood === 'ok' ? -2 : 6)], [x + side * 24, 22 + tilt - (mood === 'ok' ? 4 : 2)]);
        if (mood === 'cry') { g.fillStyle = '#7ecbf0'; g.fillRect(x - 11, 92, 22, 92); g.fillStyle = '#c9ecfb'; g.fillRect(x - 5, 92, 6, 92); }
        if (mood !== 'cry') dot(x + side * 20, 108, 13, 7, '#f6b39f');
      }
      if (mood === 'ok') line(9, [106, 122], [128, 142, 150, 122]);
      if (mood === 'worried') line(9, [102, 132], [115, 118, 128, 132], [141, 146, 154, 130]);
      if (mood === 'hurt') line(9, [100, 126], [112, 112], [126, 128], [140, 112], [156, 126]);
      if (mood === 'panic' || mood === 'cry') { dot(128, 140, 27, 30, ink); dot(128, 146, 20, 21, '#a02a2a'); dot(128, 158, 13, 8, '#f08a80'); }
      if (mood === 'happy') { g.fillStyle = ink; g.beginPath(); g.moveTo(94, 108); g.quadraticCurveTo(128, 118, 162, 108); g.quadraticCurveTo(152, 164, 128, 164); g.quadraticCurveTo(104, 164, 94, 108); g.fill(); dot(128, 148, 17, 9, '#f08a80'); }
      if (mood === 'worried' || mood === 'panic') { g.fillStyle = '#7ecbf0'; g.beginPath(); g.moveTo(238, 8); g.quadraticCurveTo(256, 44, 238, 48); g.quadraticCurveTo(220, 44, 238, 8); g.fill(); }
    });
  }
  const faces = Object.fromEntries(['ok', 'worried', 'panic', 'cry', 'hurt', 'happy'].map(mood => [mood, drawFace(mood)]));
  const shadowMat = new THREE.MeshBasicMaterial({ color: '#3a1c0c', transparent: true, opacity: .34, depthWrite: false });
  const blocks = new Map();
  function label(name, colour) {
    const map = painted(256, 64, g => { g.font = '800 34px "Segoe UI",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 9; g.strokeStyle = '#1d1210'; g.strokeText(name.slice(0, 12), 128, 33); g.fillStyle = colour; g.fillText(name.slice(0, 12), 128, 33); });
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true })); sprite.scale.set(11, 2.75, 1); sprite.position.y = HIGH + 5; return sprite;
  }
  function makeBlock({ name, colour, ghost }) {
    const group = new THREE.Group(), body = new THREE.Group(), alpha = ghost ? { transparent: true, opacity: .5 } : {};
    const flesh = add(body, new THREE.BufferGeometry(), toon('#ffffff', { vertexColors: true, emissive: '#6b5a3a', emissiveIntensity: .25, ...alpha }));
    const ink = add(body, new THREE.BufferGeometry(), colour ? new THREE.MeshBasicMaterial({ color: colour, side: THREE.BackSide, ...alpha }) : INK);
    const face = add(body, new THREE.PlaneGeometry(1, .75), new THREE.MeshBasicMaterial({ map: faces.ok, transparent: true, depthWrite: false, ...alpha })); face.rotation.x = -Math.PI / 2 + .12;
    const shade = add(group, new THREE.CircleGeometry(1, 28), shadowMat, 0, .06, 0); shade.rotation.x = -Math.PI / 2;
    group.add(body); if (name) group.add(label(name, colour || '#ffffff')); stage.add(group);
    return { group, body, flesh, ink, face, shade, key: '', at: null, x: 0, squash: 0, hurtUntil: 0, lean: 0 };
  }
  const dispose = group => group.traverse(node => { node.geometry?.dispose(); if (node.material && node.material !== INK && node.material !== shadowMat) { if (node.isSprite) node.material.map.dispose(); node.material.dispose(); } });
  function reshape(block, shape) {
    const key = shape.map(p => p.join()).join('|'); if (key === block.key) return; block.key = key;
    solid(shape, block.flesh.geometry); solid(shape, block.ink.geometry, .42); block.spot = middle(shape);
    if (!block.at) block.at = { ...block.spot };
  }

  // ---------------------------------------------------------------- blades and marks, taken from a pool
  const edgeMat = new THREE.MeshToonMaterial({ color: '#d7e6ee', emissive: '#55707c', emissiveIntensity: .35, gradientMap: GRAD, transparent: true }), woodMat = new THREE.MeshToonMaterial({ color: '#7a4a2a', gradientMap: GRAD, transparent: true }), inkMat = new THREE.MeshBasicMaterial({ color: '#1d1210', side: THREE.BackSide, transparent: true });
  const blades = Array.from({ length: 22 }, () => {
    const group = new THREE.Group(), parts = [edgeMat.clone(), woodMat.clone(), inkMat.clone()];
    add(group, new THREE.BoxGeometry(.5, 15, 33), parts[0], 0, 7.5, 0); add(group, new THREE.BoxGeometry(1.7, 3, 13), parts[1], 0, 12.6, -22.5); add(group, new THREE.BoxGeometry(1.2, 15.8, 33.8), parts[2], 0, 7.5, 0);
    group.visible = false; stage.add(group); return { group, parts };
  });
  const flat = (w, h, colour) => { const mesh = add(stage, new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: colour, transparent: true, depthWrite: false, depthTest: false }), 0, .1, 0); mesh.rotation.order = 'YXZ'; mesh.rotation.x = -Math.PI / 2; mesh.visible = false; mesh.renderOrder = 1; return mesh; };
  const strips = Array.from({ length: 14 }, () => flat(1, 1, '#ff2a1a')), bands = Array.from({ length: 14 }, () => flat(1, 1, '#ffb01a')), zones = Array.from({ length: 12 }, () => flat(1, 1, '#ff3a24')), aim = flat(1, 1, '#ffe27a');
  let usedBlades = 0, usedStrips = 0, usedBands = 0, usedZones = 0;
  function lay(mesh, x, s, width, length, alpha, z = 0) { mesh.visible = true; mesh.position.x = x; mesh.position.z = z; mesh.rotation.y = -Math.atan(s); mesh.scale.set(width, length, 1); mesh.material.opacity = alpha; }
  function drawMark(item) {
    const seen = M.mark(item.dt, item.warn, item.seen, item.next), lane = M.lane(item.lines);
    if (seen && lane) {
      for (const [from, to] of [[-R.HALF, lane[0]], [lane[1], R.HALF]]) if (to > from && usedZones < zones.length) {
        lay(zones[usedZones++], (from + to) / 2, 0, to - from, 32, seen.alpha * .42);
        const edge = from === -R.HALF ? to : from; if (usedStrips < strips.length) lay(strips[usedStrips++], edge, 0, .55, 32, seen.alpha);
      }
    } else if (seen) for (const line of item.lines) {
      const length = 32 * Math.sqrt(1 + line.s * line.s);
      if (usedStrips < strips.length) lay(strips[usedStrips++], line.x, line.s, .7, length, seen.alpha);
      if (item.next && seen.band > .1) for (const side of [-1, 1]) if (usedBands < bands.length) lay(bands[usedBands++], line.x + side * (.35 + seen.band), line.s, .28, length, seen.alpha * .8);
    }
    const down = M.blade(item.dt); if (!down) return;
    for (const line of item.lines) {
      if (usedBlades >= blades.length) return;
      const { group, parts } = blades[usedBlades++], slides = line.side !== 0;
      group.visible = true; group.scale.y = item.lines.length > 2 ? .42 : item.lines.length > 1 ? .75 : 1; group.position.set(line.x + (slides ? line.side * down.away * .7 : 0), slides ? 0 : down.away, 0); group.rotation.set(0, -Math.atan(line.s), 0);
      for (const part of parts) part.opacity = down.alpha * (item.lines.length > 2 ? .8 : 1);
    }
  }

  // ---------------------------------------------------------------- pieces that fell
  const falling = [];
  function cut(id, x, fell, time) {
    const block = blocks.get(id); if (block) { block.hurtUntil = time + .55; block.squash = 1; }
    fell.forEach(({ shape, line }, n) => {
      const spot = middle(shape), centred = shape.map(([px, py, c]) => [px - spot.x, py - spot.y, c]), away = Math.sign(spot.x + x - line.x - line.s * spot.y) || 1, length = Math.hypot(1, line.s);
      const group = new THREE.Group(); add(group, solid(centred), toon('#ffffff', { vertexColors: true })); add(group, solid(centred, undefined, .35), INK); stage.add(group);
      falling.push({ group, time, x: x + spot.x, z: -spot.y, dir: [away / length, away * line.s / length], turn: away * (n % 2 ? .8 : 1) });
    });
    while (falling.length > 24) drop(0);
  }
  function drop(n) { const [gone] = falling.splice(n, 1); stage.remove(gone.group); dispose(gone.group); }

  // ---------------------------------------------------------------- the end of a run
  let ending = null;
  const FRY = 2.6, HOME = 2.8;
  function finish(kind, time, x) { ending = { kind, time, x }; drops.forEach(mesh => mesh.material.color.set(kind === 'fry' ? '#f7c04a' : '#8a5a78')); }
  function drawEnding(time, block) {
    const t = time - ending.time, fry = ending.kind === 'fry', land = fry ? .75 : .7;
    pan.visible = fry; const target = fry ? [ending.x > 0 ? -27 : 27, -2] : [0, -(R.LENGTH - 300) - 8.5];
    if (fry) { pan.position.set(target[0] * (1 + 1.4 * (1 - M.ease(t / .4))), 2.5, target[1]); pan.rotation.y = ending.x > 0 ? Math.PI : 0; }
    if (block) {
      const at = M.leap(t / land, [ending.x, 0], target, fry ? 26 : 22); block.group.visible = true;
      block.group.position.set(at.x, 0, at.z); block.body.position.y = at.y + (t > land ? (fry ? 4 + Math.sin(t * 9) * .5 : 5.4) : (fry ? 4 : 5.4) * M.ease(t / land)); block.body.rotation.x = -at.tip; block.shade.visible = t < land;
      block.flesh.material.color.lerpColors(new THREE.Color('#ffffff'), new THREE.Color(fry ? '#dd8a24' : '#c9a0b8'), M.ease((t - land) / .9));
    }
    const s = t - land;
    drops.forEach((mesh, n) => { const life = .55 + (n % 5) * .09, turn = fry ? Math.floor(Math.max(0, s) / life) : 0, u = s - turn * life, angle = n * 2.4 + turn, fast = 9 + (n % 4) * 4, high = 18 + (n * 7) % 16; mesh.visible = s > 0 && u < life && (fry || n < 26); if (mesh.visible) mesh.position.set(target[0] + Math.cos(angle) * fast * u, 6 + high * u - 45 * u * u, target[1] + Math.sin(angle) * fast * u - (fry ? 0 : 14 * u)); });
  }

  // ---------------------------------------------------------------- one frame
  let width = 0, height = 0, ratio = 0, struck = -9, dimmed = 0, last = 0, lookShift = 0;
  const maxRatio = Math.min(1.75, devicePixelRatio || 1); let quality = maxRatio, slow = 0;
  function fit() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h || (w === width && h === height && ratio === quality)) return;
    width = w; height = h; ratio = quality; renderer.setPixelRatio(quality); renderer.setSize(w, h, false); camera.aspect = w / h;
    // The whole width of the board stays in sight on a narrow screen.
    camera.fov = Math.max(54, Math.min(82, 2 * Math.atan(Math.tan(Math.PI * 27 / 180) * Math.max(1, 1.15 / camera.aspect)) * 180 / Math.PI)); camera.updateProjectionMatrix();
  }
  // state: { time (s), progress (cm), blocks: [{ id, x, shape, mood, name, colour, ghost, away }], marks: [{ dt, warn, seen, lines, next }], dark, pose, aim }
  function frame(state) {
    const { time } = state, dt = Math.min(.1, Math.max(0, time - last)); last = time; fit();
    // A phone that cannot keep up gets fewer pixels, not fewer frames.
    if (dt > .024) slow = Math.min(60, slow + 1); else slow = Math.max(0, slow - .25);
    if (slow >= 40 && quality > .8) { quality = Math.max(.8, quality * .8); slow = 0; }
    world.position.z = state.progress; const view = M.camera(state.progress), jolt = M.shake(time - struck) * (state.calm ? .15 : .55);
    lookShift += ((state.lean || 0) * .16 - lookShift) * (1 - Math.exp(-6 * dt));
    camera.position.set(lookShift, view.y + jolt, view.z); camera.lookAt(lookShift * 1.4, view.lookY, view.lookZ);
    dimmed += ((state.dark ? 1 : 0) - dimmed) * (1 - Math.exp(-7 * dt)); sky.intensity = M.mix(1.5, .3, dimmed); sun.intensity = M.mix(2.1, .32, dimmed); bulb.color.set('#ffd98a').multiplyScalar(M.mix(1, .25, dimmed));
    const pose = poses[state.pose] || poses.idle; if (pose) { if (cook.material.map !== pose) { cook.material.map = pose; cook.material.needsUpdate = !cook.visible; } cook.visible = true; }
    cook.material.color.setScalar(M.mix(1, .4, dimmed)); cook.scale.setScalar(view.cook); cook.position.y = 35 * view.cook - 5 + Math.sin(time * 2.2) * .6 + (state.pose === 'laugh' ? Math.abs(Math.sin(time * 9)) * 1.6 : 0); cook.position.x = state.pose === 'shock' ? Math.sin(time * 40) * .5 : 0;

    const here = new Set();
    for (const item of state.blocks) {
      here.add(item.id); let block = blocks.get(item.id); if (!block) blocks.set(item.id, block = makeBlock(item));
      if (item.shape) reshape(block, item.shape); if (!block.spot) { block.group.visible = false; continue; }
      const speed = dt ? (item.x - block.x) / dt : 0; block.x = item.x; block.lean += (M.clamp(speed / 66, -1, 1) - block.lean) * (1 - Math.exp(-14 * dt)); block.squash *= Math.exp(-7 * dt);
      const wobble = Math.sin(time * 34) * block.squash * .16, breathe = Math.sin(time * 5) * .012;
      block.group.visible = Boolean(item.shape); block.group.position.set(item.x, 0, 0); block.body.position.y = 0; block.shade.visible = true; block.flesh.material.color.set('#ffffff');
      block.body.rotation.set(0, 0, -block.lean * .13); block.body.scale.set(1 + wobble, 1 - wobble + breathe, 1 + wobble);
      const ease = 1 - Math.exp(-16 * dt); for (const key of ['x', 'y', 'room']) block.at[key] += (block.spot[key] - block.at[key]) * ease;
      const size = Math.max(2.4, block.at.room * 1.75); block.face.scale.set(size, size, 1); block.face.position.set(block.at.x, HIGH + .12, -block.at.y);
      const face = faces[time < block.hurtUntil && item.mood !== 'happy' ? 'hurt' : item.mood] || faces.ok; if (block.face.material.map !== face) block.face.material.map = face;
      block.shade.position.set(block.at.x + .8, .06, -block.at.y + .8); const reach = Math.max(1.5, block.at.room * 1.35 + 1); block.shade.scale.set(reach, reach, 1);
    }
    for (const [id, block] of blocks) if (!here.has(id)) { stage.remove(block.group); dispose(block.group); blocks.delete(id); }

    usedBlades = usedStrips = usedBands = usedZones = 0; for (const item of state.marks) drawMark(item);
    for (let n = usedBlades; n < blades.length; n++) blades[n].group.visible = false;
    for (const [pool, used] of [[strips, usedStrips], [bands, usedBands], [zones, usedZones]]) for (let n = used; n < pool.length; n++) pool[n].visible = false;
    aim.visible = false; if (state.aim) lay(aim, state.aim.x, state.aim.s, state.aim.wide || .7, 32 * Math.hypot(1, state.aim.s), .75);
    for (let n = falling.length - 1; n >= 0; n--) {
      const item = falling[n], at = M.piece(time - item.time, item.dir, item.turn); if (!at) { if (time > item.time) drop(n); continue; }
      item.group.position.set(item.x + at.x, at.y, item.z + at.z); item.group.rotation.set(0, at.spin, -at.tip * .6); item.group.scale.setScalar(Math.max(.001, at.size));
    }
    if (ending) drawEnding(time, blocks.get('me')); else { pan.visible = false; for (const mesh of drops) mesh.visible = false; }
    renderer.render(scene, camera);
  }
  // Where on the board a finger points, as centimetres sideways and ahead of the middle of the block.
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), point = new THREE.Vector3();
  function pick(clientX, clientY) {
    const box = canvas.getBoundingClientRect(); ray.setFromCamera({ x: (clientX - box.left) / box.width * 2 - 1, y: 1 - (clientY - box.top) / box.height * 2 }, camera);
    return ray.ray.intersectPlane(ground, point) ? { x: point.x, y: -point.z } : null;
  }
  const cmPerPixel = () => 2 * Math.tan(camera.fov * Math.PI / 360) * Math.hypot(camera.position.y, camera.position.z) / (height || 400);
  // Everything is drawn once before it is needed, so that the first blade does not cost a frame.
  function warm() {
    const show = [pan, ...drops, ...blades.map(blade => blade.group), ...strips, ...bands, ...zones, aim], were = show.map(mesh => mesh.visible); show.forEach(mesh => { mesh.visible = true; });
    for (const texture of Object.values(faces)) renderer.initTexture(texture); fit(); camera.position.set(0, 60, 90); camera.lookAt(0, 0, 0); renderer.render(scene, camera); show.forEach((mesh, n) => { mesh.visible = were[n]; });
  }
  function clear() { while (falling.length) drop(0); ending = null; struck = -9; for (const [id, block] of blocks) { stage.remove(block.group); dispose(block.group); blocks.delete(id); } }
  return { frame, cut, clear, warm, loaded, pick, cmPerPixel, finish, FRY, HOME, strike: time => { struck = time; }, quality: () => quality };
};
