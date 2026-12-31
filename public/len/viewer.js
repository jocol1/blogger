import * as THREE from 'three';
import { GLTFLoader } from './loaders/GLTFLoader.js';
import { OrbitControls } from './controls/OrbitControls.js';

// Work in the model's local coordinates so the knit stays attached as the camera moves.
const yarnVertex = `
  attribute vec4 color;
  varying vec3 rgb, local, normalLocal, normalView;
  void main() {
    rgb = color.rgb;
    local = position;
    normalLocal = normal;
    normalView = normalMatrix * normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }
`;
const yarnFragment = `
  varying vec3 rgb, local, normalLocal, normalView;
  float stitch(vec2 point) {
    vec2 p=point*vec2(26.,34.);
    float transition=smoothstep(.22,.74,length(fwidth(p)));
    p.y+=0.036*sin(1.8*p.x);
    p.x+=floor(p.y)*.5;
    vec2 cell=fract(p)-.5;
    float x=abs(cell.x);
    float d=(x-.265)+cell.y*.28;
    float roll=sqrt(max(0.,1.-pow(min(1.,abs(d)*3.65),2.)));
    float thread=sin(69.*d-11.*cell.y)*(1.-smoothstep(.04,.16,length(fwidth(p))));
    float loop=1.-smoothstep(.31,.50,abs(cell.y+.25*(x-.25)));
    float h=.69+.27*roll+.16*loop+.055*thread+.07*sin(d*13.);
    return mix(mix(1.,h,.39),1.,transition);
  }
  void main(){
    vec3 n=normalize(normalView);
    vec3 w=pow(abs(normalize(normalLocal)),vec3(5.));
    w/=max(.001,w.x+w.y+w.z);
    float fabric=dot(w,vec3(stitch(local.zy),stitch(local.xz),stitch(local.xy)));
    // Broad studio light, soft fill under the chin and a fine edge of yarn.
    float key=dot(n,normalize(vec3(-.52,.76,.65)));
    float light=.815+.255*smoothstep(-.56,1.,key)+.032*n.y;
    float rim=pow(1.-clamp(n.z,0.,1.),3.);
    float backlight=max(0.,dot(n,normalize(vec3(.77,.5,-.18))));
    vec3 c=clamp((rgb-.5)*1.035+.516,0.,1.);
    vec3 fuzz=vec3(1.,.86,.71)*rim*(.06+.12*backlight);
    gl_FragColor=vec4(c*fabric*light+fuzz,1.);
  }
`;

export function createViewer(stage) {
  const canvas = stage.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, alpha:true });
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio));
  const scene = new THREE.Scene();
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  const key=new THREE.DirectionalLight(0xfff6ee,2.15);
  key.position.set(-3,5,6);
  key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-1.7,right:1.7,top:1.7,bottom:-1.7,near:4,far:13});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias=.009;
  key.shadow.bias=-.00035;
  const rim=new THREE.DirectionalLight(0xffe4ce,1.75);
  rim.position.set(3,3,-4);
  scene.add(key,rim,new THREE.HemisphereLight(0xfff8f5,0xffddd7,1.95));
  const camera = new THREE.PerspectiveCamera(32,1,.02,60);
  camera.position.set(0,.12,4.55);
  const orbit = new OrbitControls(camera, canvas);
  orbit.enablePan=false;
  orbit.minDistance=2.25;
  orbit.maxDistance=7;
  orbit.minPolarAngle=.16;
  orbit.maxPolarAngle=Math.PI-.16;
  orbit.rotateSpeed=.78;
  orbit.zoomSpeed=.65;
  const loader = new GLTFLoader();
  const material = new THREE.ShaderMaterial({vertexShader:yarnVertex,fragmentShader:yarnFragment});
  const display = stage.querySelector('output');
  let model, disposed=false;
  function draw() {
    renderer.render(scene,camera);
    const degrees = (Math.round(orbit.getAzimuthalAngle()*180/Math.PI)+360)%360;
    display.textContent=degrees+'°';
  }
  orbit.addEventListener('change',draw);
  const observer = new ResizeObserver(()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w,h,false);
    camera.aspect=w/h;
    camera.setViewOffset(w,h,0,h*.04,w,h);
    camera.fov=34/Math.min(1,camera.aspect);
    camera.updateProjectionMatrix();
    draw();
  });
  observer.observe(canvas);
  function rotate(angle) {
    camera.position.applyAxisAngle(new THREE.Vector3(0,1,0),angle);
    orbit.update();
  }
  function home() {
    camera.position.set(0,.12,4.55);
    orbit.update();
    draw();
  }
  function act(name) {
    if(name==='reset') home();
    else if(name==='prev'||name==='next') rotate((name==='prev'?-1:1)*Math.PI/4);
    else if(name==='in'||name==='out'){
      camera.position.multiplyScalar(name==='in'?.81:1.23);
      orbit.update();
    }
  }
  stage.onclick = event=>{
    const action=event.target.closest('[data-view]')?.dataset.view;
    if (action) act(action);
  };
  canvas.onkeydown = event=>{
    const a={ArrowLeft:'prev',ArrowRight:'next',Home:'reset','+':'in','-':'out'}[event.key];
    if (a) { event.preventDefault(); act(a); }
  };
  function clear() {
    if (!model) return;
    const materials=new Set();
    model.traverse(m=>{
      m.geometry?.dispose();
      if(m.material && m.material!==material) materials.add(m.material);
    });
    materials.forEach(m=>m.dispose());
    scene.remove(model);
  }
  return {
    setChibi(object,preview){
      clear();
      model=object;
      scene.add(model);
      renderer.shadowMap.needsUpdate=true;
      home();
      if(!preview) return;
      const oldSize=renderer.getSize(new THREE.Vector2());
      const aspect=camera.aspect, fov=camera.fov;
      try {
        const width=960/renderer.getPixelRatio();
        renderer.setSize(width,width,false);
        camera.clearViewOffset();
        camera.aspect=1;
        camera.fov=31;
        camera.updateProjectionMatrix();
        renderer.setClearColor(0xfff4e6,1);
        draw();
        return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Không lưu được ảnh mẫu.')),'image/webp',.94));
      } finally {
        renderer.setSize(oldSize.x,oldSize.y,false);
        camera.setViewOffset(oldSize.x,oldSize.y,0,oldSize.y*.04,oldSize.x,oldSize.y);
        camera.aspect=aspect;
        camera.fov=fov;
        camera.updateProjectionMatrix();
        renderer.setClearColor(0,0);
        draw();
      }
    },
    async openLocal(file) {
      // Read only the indexed, vertex-coloured geometry exported by the local
      // AI. Never follow URLs, materials or other resources in an opened file.
      if(file.size>32*1024*1024)throw Error('GLB size');
      const bytes=await file.arrayBuffer();
      const data=new DataView(bytes);
      const uint=i=>data.getUint32(i,true);
      const size=uint(12);
      if(uint(0)!==0x46546c67||uint(4)!==2||uint(8)!==bytes.byteLength||
        size>65536||uint(16)!==0x4e4f534a||uint(24+size)!==0x004e4942)throw Error('GLB header');
      const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,size)));
      const prim=doc.meshes[0].primitives[0];
      function attribute(index,type,component,ArrayType,dim){
        const attr=doc.accessors[index];
        const view=doc.bufferViews[attr.bufferView];
        const offset=(view.byteOffset??0)+(attr.byteOffset??0);
        if(attr.type!==type||attr.componentType!==component||view.buffer!==0||
          !Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(attr.count)||
          attr.count<=0||attr.count>3500000)throw Error('GLB attribute');
        return new ArrayType(bytes,28+size+offset,attr.count*dim);
      }
      const positions=attribute(prim.attributes.POSITION,'VEC3',5126,Float32Array,3);
      const colors=attribute(prim.attributes.COLOR_0,'VEC4',5121,Uint8Array,4);
      const indices=attribute(prim.indices,'SCALAR',5125,Uint32Array,1);
      if(indices.length%3||colors.length/4!==positions.length/3||
        indices.some(i=>i>=positions.length/3)||positions.some(v=>!Number.isFinite(v)||Math.abs(v)>2))
        throw Error('GLB mesh');
      const geo=new THREE.BufferGeometry();
      geo.setIndex(new THREE.BufferAttribute(indices,1));
      geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
      geo.setAttribute('color',new THREE.BufferAttribute(colors,4,true));
      geo.computeVertexNormals();
      clear();
      model=new THREE.Mesh(geo,material);
      scene.add(model);
      home();
    },
    async set(blob) {
      const {scene:object}=await loader.parseAsync(await blob.arrayBuffer(),'');
      if (disposed) return;
      clear();
      model=object;
      model.traverse(m=>{
        if (!m.isMesh) return;
        m.geometry.computeVertexNormals();
        m.material.dispose();
        m.material=material;
      });
      scene.add(model);
      home();
    },
    dispose(){
      disposed=true;
      observer.disconnect();
      orbit.dispose();
      clear();
      key.shadow.dispose();
      material.dispose();
      renderer.dispose();
    }
  };
}
