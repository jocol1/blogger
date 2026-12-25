// What the 3D pictures of the café's small games share: the renderer, the drawn look, Auntie Ba and her street, and giving
// up pixels instead of frames on a phone that cannot keep up. Centimetres.
window.TeaArcadeScene = function (canvas) {
  'use strict';
  if (typeof THREE === 'undefined') return null;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: (devicePixelRatio || 1) < 1.8, powerPreference: 'high-performance' }); } catch { return null; }
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 16 / 9, 2, 700);
  scene.background = new THREE.Color('#1f3b3a'); scene.fog = new THREE.Fog('#1f3b3a', 190, 560);
  const sky = new THREE.HemisphereLight('#fff1d8', '#3a4a4a', 1.5), sun = new THREE.DirectionalLight('#ffe2b0', 2.1);
  sun.position.set(-30, 70, 40); scene.add(sky, sun);

  const GRAD = (() => { const t = new THREE.DataTexture(new Uint8Array([120, 200, 255]), 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
  const toon = (color, more) => new THREE.MeshToonMaterial({ color, gradientMap: GRAD, ...more }), INK = new THREE.MeshBasicMaterial({ color: '#1d1210', side: THREE.BackSide });
  const add = (parent, geometry, material, x = 0, y = 0, z = 0) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
  const cyl = (a, b, h, s = 18) => new THREE.CylinderGeometry(a, b, h, s), ball = (r, s = 12) => new THREE.SphereGeometry(r, s, s);
  function painted(w, h, paint, repeat) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
    const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
    if (repeat) { texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(...repeat); }
    return texture;
  }
  const cloth = repeat => painted(64, 64, (g, w) => { g.fillStyle = '#b8372f'; g.fillRect(0, 0, w, w); g.fillStyle = '#f0dcc0'; g.fillRect(0, 0, w / 2, w / 2); g.fillRect(w / 2, w / 2, w / 2, w / 2); g.fillStyle = 'rgba(184,55,47,.45)'; g.fillRect(0, 0, w / 2, w / 2); }, repeat);
  // The street behind her: lights out of focus, and her sign.
  const street = () => { return painted(1024, 512, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#0b1720'); sky.addColorStop(.5, '#1f3b3a'); sky.addColorStop(1, '#1f3b3a'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { const x = (i * 173) % w, y = h * .3 + (i * 97) % (h * .5), r = 6 + (i * 7) % 24, glow = g.createRadialGradient(x, y, 0, x, y, r); glow.addColorStop(0, ['#ffcf7a99', '#ff8a5a88', '#7ad0c088', '#fff0c099'][i % 4]); glow.addColorStop(.75, ['#ffcf7a55', '#ff8a5a44', '#7ad0c044', '#fff0c055'][i % 4]); glow.addColorStop(1, '#0000'); g.fillStyle = glow; g.fillRect(x - r, y - r, r * 2, r * 2); }
    g.fillStyle = '#c8322b'; g.fillRect(w / 2 - 210, 96, 420, 84); g.strokeStyle = '#ffe2a0'; g.lineWidth = 6; g.strokeRect(w / 2 - 204, 102, 408, 72); g.fillStyle = '#ffe9b8'; g.font = '900 46px "Segoe UI",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BÚN ĐẬU CÔ BA', w / 2, 140);
    // It fades into the evening on both sides, however wide the screen is.
    g.globalCompositeOperation = 'destination-out'; for (const side of [0, 1]) { const fade = g.createLinearGradient(side ? w : 0, 0, side ? w - 170 : 170, 0); fade.addColorStop(0, '#000'); fade.addColorStop(1, '#0000'); g.fillStyle = fade; g.fillRect(side ? w - 170 : 0, 0, 170, h); }
  }); };
  // Pictures of one person, by pose. loaded never fails: without them the game is still playable.
  function person(path, names) {
    const poses = {}, loader = new THREE.TextureLoader();
    return { poses, loaded: Promise.all(names.map(name => loader.loadAsync(`${path}-${name}.webp`).then(texture => { texture.colorSpace = THREE.SRGBColorSpace; poses[name] = texture; renderer.initTexture(texture); }).catch(() => {}))) };
  }

  let width = 0, height = 0, ratio = 0, slow = 0;
  const maxRatio = Math.min(1.75, devicePixelRatio || 1); let quality = maxRatio;
  // fov: what the camera should see at this width-to-height ratio.
  function fit(fov) {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h || (w === width && h === height && ratio === quality)) return false;
    width = w; height = h; ratio = quality; renderer.setPixelRatio(quality); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = fov(camera.aspect); camera.updateProjectionMatrix(); return true;
  }
  // A phone that cannot keep up gets fewer pixels, not fewer frames.
  function pace(dt) {
    if (dt > .024) slow = Math.min(60, slow + 1); else slow = Math.max(0, slow - .25);
    if (slow >= 40 && quality > .8) { quality = Math.max(.8, quality * .8); slow = 0; }
  }
  return { renderer, scene, camera, sky, sun, GRAD, INK, toon, add, cyl, ball, painted, cloth, street, person, fit, pace, quality: () => quality, height: () => height || 400 };
};
