import * as T from 'three';
import { GLTFExporter } from './exporters/GLTFExporter.js';

// A repeating tile of interlocking cotton loops, shared by all knit pieces.
function yarnMap(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=192;
  const c=canvas.getContext('2d');
  c.fillStyle='#b7b7b7';c.fillRect(0,0,192,192);c.lineCap='round';
  for(let y=-96;y<=288;y+=96){
    for(let x=-96+(y%192===0?0:48);x<=288;x+=96){
      for(const s of [-1,1]){
        for(let i=0;i<8;i++){
          const g=[122,151,178,198,211,222,231,242][i];
          c.strokeStyle='rgb('+[g,g,g].join(',')+')';
          c.lineWidth=43-i*4;
          c.beginPath();
          c.moveTo(x+s*33-i*.48,y-19-i);
          c.bezierCurveTo(x+s*48-i*.5,y+11-i,x+s*18-i*.42,y+33-i,x+s*7-i*.45,y+58-i);
          c.stroke();
        }
      }
    }
  }
  const pixels=c.getImageData(0,0,192,192);
  let seed=743;
  for(let i=0;i<pixels.data.length;i+=4){
    seed=seed*16807%2147483647;
    pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=pixels.data[i]+(seed/2147483647-.5)*34;
  }
  c.putImageData(pixels,0,0);
  const map=new T.CanvasTexture(canvas);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;
  return map;
}
const textile=yarnMap();
const ink='#41222a',cream='#fff0d8',rose='#fa8780',boots='#a05633';
function group(parent,x=0,y=0,z=0){
  const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;
}
export function makeChibi(kind,colors){
  const root=new T.Group(),mats=new Map();
  function part(g,geo,col,x,y,z,type='knit'){
    const key=col+type;
    if(!mats.has(key)){
      const m=new T.MeshStandardMaterial({color:col,roughness:type==='bead'?.2:.88});
      if(type==='knit'){
        m.map=textile;m.bumpMap=textile;m.bumpScale=.0035;m.color.multiplyScalar(1.15);
        m.color.setRGB(...m.color.toArray().map(c=>Math.min(c,1)));
      }
      if(type==='shine'){m.emissive.set('#fff');m.emissiveIntensity=.78;}
      mats.set(key,m);
    }
    const mesh=new T.Mesh(geo,mats.get(key));
    mesh.position.set(x,y,z);
    mesh.castShadow=mesh.receiveShadow=type==='knit'||type==='hair';
    g.add(mesh);return mesh;
  }
  function tile(geo,a,b){
    const uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*Math.max(3,Math.round(a)),uv.getY(i)*Math.max(2,Math.round(b)));
    return geo;
  }
  function ell(g,col,x,y,z,a,b,d,type='knit'){
    const n=Math.max(a,b,d)>.25?56:24;
    const geo=tile(new T.SphereGeometry(1,n,n/2),32*(a+d),38*b);
    const m=part(g,geo,col,x,y,z,type);
    m.scale.set(a,b,d);return m;
  }
  function cord(g,col,r,points,type='thread'){
    const line=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    return part(g,new T.TubeGeometry(line,points.length*4,r,10,false),col,0,0,0,type);
  }
  function ring(g,col,x,y,z,r,t,depth=1){
    const geo=tile(new T.TorusGeometry(r,t,16,60),68*r,80*t);
    const m=part(g,geo,col,x,y,z);m.rotation.x=Math.PI/2;m.scale.y=depth;return m;
  }
  function eyes(g,x,y,z,r){
    for(const s of [-1,1]){
      ell(g,'#29131b',s*x,y,z,r*1.07,r*1.16,r*.76,'bead');
      ell(g,'#ffffff',s*x-r*.28,y+r*.38,z+r*.69,r*.24,r*.24,r*.115,'shine');
      ell(g,'#fff0e1',s*x+r*.29,y-r*.27,z+r*.71,r*.1,r*.1,r*.06,'shine');
    }
  }
  function flower(g,x,y,z){
    const f=group(g,x,y,z);f.rotation.z=.3;
    for(let i=0;i<5;i++){
      const a=i*2*Math.PI/5;
      ell(f,'#fff4ce',Math.sin(a)*.049,Math.cos(a)*.049,0,.031,.042,.02).rotation.z=-a;
    }
    ell(f,'#ffb842',0,0,.016,.032,.032,.025);
  }
  // The cartoon pose uses joint positions so sleeves, cuffs, hands and shoes
  // stay connected as the arms and legs change orientation.
  function limb(parent,col,a,b,r){
    const start=new T.Vector3(...a),end=new T.Vector3(...b);
    const dir=end.clone().sub(start);
    const mid=start.lerp(end,.5);
    const geo=tile(new T.CapsuleGeometry(r,dir.length(),8,24),64*r,13*(dir.length()+2*r));
    const obj=part(parent,geo,col,mid.x,mid.y,mid.z);
    obj.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize());
    return obj;
  }
  function helmet(head,p){
    const blue=p.accent,gold=p.blade||'#ffcf22';
    const shell=group(head,0,.038,-.042);
    shell.rotation.x=-.61;
    const arc=1.79;
    const dome=part(shell,tile(new T.SphereGeometry(1,64,36,0,Math.PI*2,0,arc),39,13),blue,0,0,0);
    dome.scale.set(.675,.656,.683);
    const edge=.656*Math.cos(arc),rad=.675*Math.sin(arc);
    const lining=part(shell,tile(new T.RingGeometry(.376,rad,64,5),12,12),'#273453',0,edge-.008,0);
    lining.rotation.x=Math.PI/2;
    lining.scale.y=1.012;
    ring(shell,'#22264a',0,edge-.023,0,rad,.023,1.012);
    ring(shell,blue,0,edge+.006,0,rad,.032,1.012);
    for(const s of [-1,1]){
      const pad=group(head,s*.595,-.082,.005);
      pad.rotation.y=s*1.32;
      ell(pad,blue,0,0,0,.161,.173,.094);
      ell(pad,'#283469',0,0,.084,.092,.098,.024,'thread');
      ell(pad,p.skin,0,0,.099,.063,.07,.023);
    }
    if(!p.rotor)return;
    const rotor=group(head,0,.676,-.057);
    ell(rotor,gold,0,.017,0,.108,.064,.104);
    limb(rotor,gold,[0,.033,0],[0,.208,0],.033);
    const prop=group(rotor,0,.198,0);
    prop.rotation.z=.29;
    prop.rotation.y=-.57;
    prop.rotation.x=.25;
    for(const s of [-1,1]){
      const blade=ell(prop,gold,s*.379,0,0,.393,.053,.127);
      blade.rotation.x=s*.31;
    }
    ell(prop,'#d88917',0,0,0,.099,.076,.099);
    ell(prop,gold,0,.051,0,.077,.062,.076);
  }
  function cartoonFace(h,p){
    ell(h,p.skin,0,0,.03,.549,.519,.508);
    ell(h,p.hair,0,.051,-.122,.58,.55,.479);
    if(!p.hat)ell(h,p.hair,0,.344,.012,.53,.272,.452);
    for(const s of [-1,1]){
      if(!p.hat)ell(h,p.skin,s*.524,-.102,.053,.089,.108,.075);
      ell(h,p.hair,s*.477,.141,.17,.117,.269,.152).rotation.z=s*.35;
      ell(h,rose,s*.326,-.171,.405,.068,.032,.016,'thread').rotation.y=s*.59;
      const eye=group(h,s*.179,-.032,.493);
      eye.rotation.y=s*.31;
      ell(eye,'#301e20',0,0,0,.135,.168,.052,'thread');
      ell(eye,'#fffaf0',0,.002,.009,.122,.154,.055,'shine');
      ell(eye,'#201726',.026,-.029,.045,.066,.09,.034,'bead');
      ell(eye,'#ffffff',.008,.007,.076,.021,.022,.01,'shine');
      ell(eye,'#ffffff',.054,-.052,.074,.009,.009,.006,'shine');
      cord(h,p.hair,.013,[[s*.115,.174,.502],[s*.175,.198,.475],[s*.244,.182,.454]]);
    }
    ell(h,p.skin,0,-.144,.529,.056,.047,.067);
    cord(h,ink,.011,[[-.078,-.218,.486],[-.018,-.24,.482],[.04,-.231,.485],[.083,-.202,.498]]);
    for(let i=-3;i<=3;i++){
      const x=i*.096;
      const bang=ell(h,p.hair,x+.018,.283+.008*Math.abs(i),.378-.9*x*x,.078,.11+.026*Math.cos(i*1.71),.071,'hair');
      bang.rotation.z=.52-i*.088;
    }
    for(let i=0;i<3;i++){
      const tuft=part(h,new T.ConeGeometry(.066,.245,20),p.hair,.429,.155-i*.053,.365,'hair');
      tuft.rotation.z=-1.19-i*.3;
      tuft.rotation.x=.36;
    }
    if(p.long){
      for(let i=-7;i<=7;i++){
        const a=i*Math.PI/14;
        const x=.478*Math.sin(a),z=-.475*Math.cos(a)-.048;
        cord(h,p.hair,.112,[[x,.084,z],[x*1.06,-.295,z-.04],[x,-.576,z+.008],[x*1.1,-.754,z-.015]],'hair');
        ell(h,p.hair,x*1.1,-.754,z-.015,.11,.124,.112,'hair');
      }
    }
    if(p.hat)helmet(h,p);
  }
  function sneaker(parent,at,angle,turn){
    const shoe=group(parent,...at);
    shoe.rotation.set(0,turn,angle,'ZYX');
    const white='#ffefcd',red='#eb4740';
    ell(shoe,'#673628',0,-.066,.052,.133,.057,.251);
    ell(shoe,white,0,-.047,.052,.141,.068,.255);
    ell(shoe,white,0,.015,.049,.132,.118,.235);
    ell(shoe,red,0,.042,-.092,.135,.083,.092);
    ring(shoe,white,0,.097,-.047,.105,.025,1.05);
    for(const s of [-1,1]){
      cord(shoe,red,.019,[[s*.115,.041,-.06],[s*.133,.013,.022],[s*.115,.026,.148]]);
    }
    for(let i=0;i<3;i++){
      const z=.053+i*.047;
      cord(shoe,cream,.015,[[-.072,.116-i*.009,z],[0,.139-i*.009,z],[.072,.116-i*.009,z]]);
    }
  }
  function cartoon(g,p){
    const body=group(g);
    const pants=p.pants||'#273652';
    const step=p.kick;
    if(p.dir===-1)body.scale.x=-1;
    const h=group(body,.03,1.818,0);
    h.rotation.y=step?.625:0;
    h.rotation.z=step?-.105:0;
    h.rotation.x=step?.105:0;
    cartoonFace(h,p);
    ell(body,p.skin,0,1.298,0,.124,.157,.127);
    ell(body,pants,0,.669,0,.259,.161,.217);
    const tee=ell(body,p.shirt,0,.999,0,.303,.389,.239);
    tee.rotation.z=.055;
    ring(body,p.shirt,.01,.774,0,.241,.032,.82);
    ring(body,p.shirt,-.011,1.253,0,.174,.027,.88);
    for(const s of [-1,1]){
      const reach=step&&s===1;
      const shoulder=[s*.223,1.174,0];
      const elbow=step?[s*.506,reach?1.08:1.141,reach?.131:-.116]:[s*.356,.951,0];
      const wrist=step?[s*.767,reach?1.141:.956,reach?.209:-.034]:[s*.396,.756,.063];
      const sleeve=shoulder.map((v,i)=>v*.36+elbow[i]*.64);
      limb(body,p.skin,shoulder,elbow,.073);
      limb(body,p.skin,elbow,wrist,.067);
      limb(body,p.shirt,shoulder,sleeve,.116);
      const hand=group(body,...wrist);
      hand.rotation.z=step?(reach?.17:.67):-s*1.24;
      ell(hand,p.skin,s*.038,0,0,.109,.085,.084);
      ell(hand,p.skin,s*.015,.074,.042,.047,.068,.042).rotation.z=s*.31;
      if(step){
        for(const i of [-1,0,1]){
          ell(hand,p.skin,s*(.131-.015*Math.abs(i)),.055*i,0,.067,.031,.043).rotation.z=s*i*.37;
        }
      }
      const lift=step&&s===1;
      const hip=[s*.116,.637,0];
      const knee=lift?[.409,.814,.214]:[s*.148,.419,.022];
      const ankle=lift?[.684,.664,.356]:[s*.154,.175,-.009];
      limb(body,pants,hip,knee,.111);
      limb(body,pants,knee,ankle,.103);
      sneaker(body,lift?[.779,.629,.383]:[s*.154,.123,.025],lift?.88:0,lift?1.31:s*.179);
    }
  }
  function child(g,p){
    if(p.toon)return cartoon(g,p);
    const {hair,skin,shirt,accent}=p;
    const h=group(g,0,1.406,0);
    ell(h,skin,0,0,.022,.566,.505,.495);
    eyes(h,.199,-.045,.475,.058);
    for(const s of [-1,1]){
      ell(h,rose,s*.305,-.123,.432,.073,.035,.013,'thread').rotation.y=s*.56;
      ell(h,skin,s*.547,-.068,-.011,.07,.088,.06);
      cord(h,hair,.011,[[s*.153,.082,.492],[s*.2,.095,.48],[s*.251,.084,.46]]);
    }
    cord(h,ink,.0105,[[-.059,-.139,.497],[-.031,-.161,.493],[0,-.166,.493],[.031,-.161,.493],[.059,-.139,.497]]);
    // Cap, soft fringe and individual locks of yarn.
    ell(h,hair,0,.065,-.146,.605,.545,.467);
    ell(h,hair,0,.351,.012,.548,.251,.455);
    for(const s of [-1,1]){
      ell(h,hair,s*.483,.165,.128,.121,.293,.218).rotation.z=s*.30;
      for(let k=0;k<5;k++){
        const f=k*.058;
        cord(h,hair,.042,[[s*(.09+f*.63),.487,.16],[s*(.17+f),.376-f*.31,.35-f*.38],
          [s*(.32+f*.75),.249-f*.48,.36-f*.51],[s*(.427+f*.48),.142-f*.49,.281-f*.52]],'hair');
      }
    }
    for(let i=-3;i<=3;i++){
      const x=i*.075;
      ell(h,hair,x+.022,.319+Math.abs(x)*.13,.442-x*x,.071,.147+.022*Math.cos(i*1.65),.079,'hair').rotation.z=-.31+i*.065;
    }
    if(p.long){
      for(let i=-8;i<=8;i++){
        const a=i*Math.PI/15;
        const x=.523*Math.sin(a), z=-.46*Math.cos(a)-.046;
        const end=-.73+.08*Math.sin(i*4);
        const wave=[[x*.85,.22,z*.92],[x*1.01,-.045,z-.026],[x*1.06,-.25,z+.028],
          [x*.99,-.415,z+.08],[x*1.08,-.58,z+.047],[x*.96,end,z+.07]];
        cord(h,hair,.105,wave,'hair');
        ell(h,hair,x*.96,end,z+.07,.105,.111,.107,'hair');
        if(Math.abs(i)>5){
          const strand='#'+new T.Color(hair).multiplyScalar(1.28).getHexString();
          for(const f of [-.043,.016,.062]){
            cord(h,strand,.012,wave.map(([u,v,w])=>[u+Math.sign(i)*f,v,w+.089]),'hair');
          }
        }
      }
    }
    if(p.hat){
      const cap=group(h,-.026,.365,-.054);
      cap.rotation.z=.105;cap.rotation.x=-.11;
      ell(cap,accent,0,.117,0,.651,.251,.602);
      ring(cap,accent,0,.018,0,.528,.048,.98);
      ell(cap,accent,0,.361,0,.052,.057,.05);
      flower(cap,.344,.104,.524);
    }else if(p.long) flower(h,.425,.176,.349);
    for(const s of [-1,1]){
      ell(g,p.pants||'#587190',s*.161,.276,0,.145,.204,.145);
      ell(g,boots,s*.164,.13,.049,.159,.133,.21);
      ring(g,boots,s*.161,.206,0,.13,.029);
      ell(g,'#713e30',s*.164,.061,.049,.154,.061,.205);
      const arm=group(g,s*.366,.75,0);
      arm.rotation.z=s*.32;arm.rotation.x=-.58;
      ell(arm,shirt,0,-.047,0,.133,.228,.139);
      ring(arm,shirt,0,-.176,0,.102,.027);
      ell(arm,skin,0,-.243,0,.103,.12,.11);
    }
    ell(g,p.pants||'#587190',0,.411,0,.311,.118,.232);
    const sweater=ell(g,shirt,0,.681,0,.37,.38,.295);
    const pos=sweater.geometry.attributes.position;
    for(let i=0;i<pos.count;i++){
      const y=pos.getY(i);
      if(y>=0)continue;
      // Gather the fabric at the ribbed hem.
      const w=1+.16*y*y;
      pos.setXYZ(i,pos.getX(i)*w,.62*y,pos.getZ(i)*w);
    }
    sweater.geometry.computeVertexNormals();
    ring(g,shirt,0,.525,0,.315,.032,.817);
    ring(g,accent,0,.951,0,.272,.053,.91);
    for(const y of [.81,.708,.61]) ell(g,boots,0,y,.292,.026,.026,.015,'thread');
    if(!p.hat){
      cord(g,accent,.048,[[-.16,.948,.225],[-.194,.875,.245],[-.209,.767,.258],[-.251,.71,.256]],'hair');
      ell(g,accent,-.251,.71,.256,.048,.046,.048,'hair');
    }
  }
  function animal(g,p){
    const fur=p.fur,cat=p.cat;
    const h=group(g,0,.88,0);
    ell(h,fur,0,0,0,.491,.408,.415);
    for(const s of [-1,1]){
      const ear=group(h,s*.324,.297,-.038);
      ear.rotation.z=-s*.4;
      if(cat){
        const tip=part(ear,new T.ConeGeometry(.186,.41,36),fur,0,.024,0);
        tip.scale.z=.6;
        const inner=part(ear,new T.ConeGeometry(.116,.264,36),'#f19d83',0,.025,.053);
        inner.scale.z=.58;
        for(const dy of [-.031,.031])
          cord(h,ink,.006,[[s*.235,-.143+dy,.38],[s*.331,-.145+dy*1.3,.35],[s*.413,-.139+dy*1.8,.315]]);
      }else{
        ell(ear,fur,0,0,0,.142,.236,.095);
        ell(ear,'#f19d83',0,.034,.051,.094,.153,.057);
      }
      ell(h,cream,s*.135,-.136,.297,.207,.165,.106);
      ell(h,rose,s*.283,-.097,.339,.05,.024,.012,'thread').rotation.y=s*.6;
      ell(g,fur,s*.236,.165,.022,.152,.141,.176);
      ell(g,cream,s*.17,.093,.211,.107,.09,.126);
      ell(g,fur,s*.159,.24,.173,.097,.175,.105);
    }
    ell(h,cream,0,.037,.375,.081,.272,.05);
    ell(h,cream,0,-.13,.379,.192,.132,.102);
    eyes(h,.187,.011,.385,.052);
    ell(h,cat?rose:ink,0,-.076,.485,.056,.041,.028,'bead');
    for(const s of [-1,1]){
      cord(h,ink,.009,[[0,-.101,.48],[s*.016,-.148,.485],[s*.052,-.157,.48],[s*.085,-.136,.47]]);
    }
    if(!cat)ell(h,'#ec7c7f',0,-.18,.466,.042,.046,.018,'thread');
    ell(g,fur,0,.322,0,.288,.314,.269);
    ell(g,cream,0,.335,.181,.19,.258,.115);
    ring(g,p.accent,0,.521,0,.269,.045);
    ell(g,'#fcb03e',0,.492,.291,.051,.058,.029);
    cord(g,fur,.062,[[0,.21,-.21],[.21,.16,-.292],[.385,.232,-.27],[.427,.376,-.18]],'hair');
    ell(g,cream,.427,.376,-.18,.074,.098,.07);
  }
  const p=colors.main;
  if(kind==='Thú cưng') animal(root,p);
  else if(kind==='Búp bê đôi'){
    for(const s of [-1,1]){
      const a=group(root,s*.629);
      a.rotation.y=-s*.18;
      child(a,s<0?p:colors.pair[1]);
    }
  }else if(kind==='Người và thú cưng'){
    const a=group(root,-.245);child(a,p);
    const b=group(root,.507,0,.298);b.scale.setScalar(.728);b.rotation.y=-.15;animal(b,p);
  }else{
    child(root,p);
    if(kind==='Móc khóa'){
      const y=p.toon?(p.hat?(p.rotor?2.77:2.46):2.42):(p.hat?2.16:1.99);
      part(root,new T.TorusGeometry(.166,.021,16,50),'#ce9034',0,y+.16,0,'thread');
      ring(root,'#ce9034',0,y-.01,0,.056,.016).rotation.x=.68;
    }
  }
  const bounds=new T.Box3().setFromObject(root);
  const center=bounds.getCenter(new T.Vector3()),extent=bounds.getSize(new T.Vector3());
  const scale=Math.min(2.05/extent.y,2.3/extent.x);
  root.scale.setScalar(scale);
  root.position.copy(center).multiplyScalar(-scale);
  return root;
}

export async function chibiFile(model){
  const bytes=await new GLTFExporter().parseAsync(model,{binary:true,onlyVisible:true});
  return new Blob([bytes],{type:'model/gltf-binary'});
}
