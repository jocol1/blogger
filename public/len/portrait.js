const light=([r,g,b])=>.3*r+.59*g+.11*b;
const tint=(arr,fallback,k=.2)=>{
  const rgb=fallback.map((v,i)=>arr.length?v*k+(1-k)*arr.reduce((n,a)=>n+a[i],0)/arr.length:v);
  return '#'+rgb.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
};
// Drawings on plain paper often have no detectable face. Estimate their vertical
// proportions from the foreground instead of sampling a fixed rectangle.
function illustration(rgba,w,h){
  const paper=[];
  function rgb(i){
    const alpha=rgba[i+3]/255;
    return [0,1,2].map(j=>Math.round(255+(rgba[i+j]-255)*alpha));
  }
  for(let y=0;y<h;y+=3){
    for(let x=0;x<w;x+=3){
      if(x<w*.05||x>w*.95||y<h*.04||y>h*.96)paper.push(rgb(4*(y*w+x)));
    }
  }
  const bg=[0,1,2].map(k=>paper.map(c=>c[k]).sort((a,b)=>a-b)[paper.length>>1]);
  const diff=(c,b)=>Math.max(...c.map((v,i)=>Math.abs(v-b[i])));
  if(paper.filter(c=>diff(c,bg)<24).length<paper.length*.68)return;
  const pixels=[];
  for(let y=0;y<h;y++){
    for(let x=0;x<w;x++){
      const c=rgb((y*w+x)*4);
      if(diff(c,bg)<44)continue;
      const [r,g,b]=c;
      const skin=r>g&&g>b&&r-b>35&&r>150&&g>89&&r-g<110;
      pixels.push({x,y,c,skin,sat:Math.max(...c)-Math.min(...c),v:light(c)});
    }
  }
  if(pixels.length<w*h*.024||pixels.length>w*h*.69)return;
  const y0=pixels[Math.floor(pixels.length*.004)].y;
  const height=pixels[Math.floor(pixels.length*.996)].y-y0;
  if(height<h*.36)return;
  const band=(a,b)=>pixels.filter(p=>p.y>=y0+height*a&&p.y<y0+height*b);
  // Group shades within a hue, keeping outlines and skin out of the clothing.
  function pigment(points,threshold=38,includeWarm=false){
    const bins=new Map();
    for(const {c,sat,skin,v,x} of points){
      if((skin&&!includeWarm)||sat<threshold||v<12)continue;
      const angle=Math.atan2(1.732*(c[1]-c[2]),2*c[0]-c[1]-c[2]);
      const key=(Math.round(angle*6/Math.PI)+12)%12;
      if(!bins.has(key))bins.set(key,{colors:[],sum:0,left:w,right:0});
      const bin=bins.get(key);
      bin.colors.push(c);
      bin.sum+=sat;
      bin.left=Math.min(bin.left,x);
      bin.right=Math.max(bin.right,x);
    }
    return [...bins.values()].sort((a,b)=>b.sum-a.sum)[0];
  }
  const top=pigment(band(.12,.41),65);
  const blade=pigment(band(-.02,.104),65,true);
  const tee=pigment(band(.48,.65),30);
  const leg=pigment(band(.64,.823),17);
  const skin=band(.14,.5).filter(p=>p.skin).map(p=>p.c);
  const enough=bin=>bin&&bin.colors.length>pixels.length*.009;
  if(!enough(tee)||(!enough(leg)&&!enough(top))||skin.length<pixels.length*.012)return;
  const color=(bin,fallback)=>tint(bin.colors,fallback,.09);
  const rotor=!!(enough(top)&&enough(blade)&&blade.right-blade.left>height*.2&&
    diff(top.colors[0],blade.colors[0])>62);
  const hat=rotor||!!(enough(top)&&top.colors.length>pixels.length*.095&&
    band(.33,.51).some(p=>p.skin));
  const shins=band(.77,.87).map(p=>p.x).sort((a,b)=>a-b);
  const knee=band(.615,.729).map(p=>p.x).sort((a,b)=>a-b);
  let kick=false,dir=1;
  if(knee.length&&shins.length){
    const mid=shins[shins.length>>1];
    const reachLeft=mid-knee[Math.floor(knee.length*.04)];
    const reachRight=knee[Math.floor(knee.length*.96)]-mid;
    const span=shins[Math.floor(shins.length*.90)]-shins[Math.floor(shins.length*.1)];
    kick=Math.max(reachLeft,reachRight)>.19*height&&span<.19*height;
    dir=reachLeft>reachRight?-1:1;
  }
  const dark=band(.12,.47).filter(p=>p.v<64&&p.sat<34).map(p=>p.c);
  return {
    toon:true,rotor,kick,dir,hat,long:false,
    skin:tint(skin,[255,205,153],.42),hair:tint(dark,[38,26,28],.58),
    shirt:color(tee,[88,147,124]),pants:enough(leg)?color(leg,[57,72,113]):'#34405d',
    accent:hat?color(top,[63,88,197]):'#db493e',
    blade:rotor?tint(blade.colors.filter(c=>light(c)>140),[255,218,25],.18):'#ffcb27'
  };
}
let classifier;
async function loadClassifier(){
  const {default:pico}=await import('./vendor/pico.js');
  const res=await fetch('/assets/len/vendor/facefinder');
  if(!res.ok)throw Error('Không tải được bộ tìm khuôn mặt.');
  // pico.js reads the v3 classifier format. Newer cascades use a different layout.
  const bytes=new Int8Array(await res.arrayBuffer());
  if(bytes.length!==239632||bytes[0]!==3)throw Error('Dữ liệu tìm khuôn mặt không tương thích.');
  const cascade=pico.unpack_cascade(bytes);
  return (pixels,w,h)=>{
    const hits=pico.run_cascade({pixels,ncols:w,nrows:h,ldim:w},cascade,
      {shiftfactor:.08,scalefactor:1.1,minsize:28,maxsize:Math.min(w,h)});
    return pico.cluster_detections(hits,.2).filter(d=>d[3]>10).sort((a,b)=>b[3]-a[3]);
  };
}
// Sample colors in face-relative regions; no portrait or embedding leaves the browser.
export async function portrait(file){
  const source=await createImageBitmap(file);
  const c=document.createElement('canvas');
  const ratio=380/Math.max(source.width,source.height);
  const w=c.width=Math.max(1,Math.round(source.width*ratio));
  const h=c.height=Math.max(1,Math.round(source.height*ratio));
  const ctx=c.getContext('2d');
  ctx.drawImage(source,0,0,w,h);
  source.close();
  const data=ctx.getImageData(0,0,w,h).data;
  const gray=new Uint8Array(w*h);
  for(let i=0;i<gray.length;i++) gray[i]=(data[i*4]*2+data[i*4+1]*7+data[i*4+2])/10;
  let faces=[];
  try {
    const detect=await (classifier ||= loadClassifier());
    faces=detect(gray,w,h).slice(0,2);
  } catch {
    classifier=null; // Still allow center sampling and manual color selection.
  }
  function palette([cy,cx,r]){
    function sample(x,y,dx,dy) {
      const colors=[];
      for(let j=Math.max(0,Math.round(cy+y*r));j<Math.min(h,cy+(y+dy)*r);j+=2)
        for(let i=Math.max(0,Math.round(cx+x*r));i<Math.min(w,cx+(x+dx)*r);i+=2){
          const p=(j*w+i)*4;
          if(data[p+3]>120)colors.push([data[p],data[p+1],data[p+2]]);
        }
      return colors;
    }
    const head=sample(-.42,-.84,.84,.29);
    const top=head.filter(a=>Math.max(...a)-Math.min(...a)>65&&light(a)>50);
    const skin=sample(-.23,-.1,.46,.4).filter(([r,g,b])=>r>g&&g>b*.9&&r-b>8);
    const hair=[...sample(-.55,-.46,.15,.72),...sample(.4,-.46,.15,.72),...sample(-.35,-.57,.7,.17)].sort((a,b)=>light(a)-light(b));
    const sides=[sample(-.73,.22,.32,.48),sample(.41,.22,.32,.48)];
    const hairLevel=light(hair[Math.floor(hair.length*.2)]||[65,42,37]);
    const long=sides.some(side=>side.filter(a=>Math.abs(light(a)-hairLevel)<43).length>side.length*.20);
    const clothes=sample(-.63,.73,1.26,.56);
    // Use the most frequent shade to reduce the effect of hair and background.
    const buckets=new Map();
    for(const color of clothes){
      const bin=color.map(v=>Math.round(v/48)).join();
      if(!buckets.has(bin))buckets.set(bin,[]);
      buckets.get(bin).push(color);
    }
    const shirt=[...buckets.values()].sort((a,b)=>b.length-a.length)[0]||[];
    const hat=top.length>head.length*.28;
    return {
      skin:tint(skin,[255,212,180],.55),hair:tint(hair.slice(0,Math.ceil(hair.length*.37)),[92,52,32],.35),
      shirt:tint(shirt.length?shirt:sample(-.6,.44,1.2,.38),[255,223,192],.17),
      fur:tint(sample(-.44,-.42,.88,.85),[223,145,76],.48),
      accent:hat?tint(top,[210,54,45],.08):'#db493e',hat,
      long
    };
  }
  const center=[h*.39,w*.5,Math.min(w,h)*.43];
  const main=palette(faces[0]||center);
  const drawing=illustration(data,w,h);
  if(drawing&&(!faces.length||drawing.rotor))Object.assign(main,drawing);
  return {main,pair:faces.length===2?faces.sort((a,b)=>a[1]-b[1]).map(palette):[main, palette([h*.4,w*.72,center[2]])],
    pet:palette(center),found:faces.length>0||!!main.toon};
}
