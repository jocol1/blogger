'use strict';
const $ = selector => document.querySelector(selector);
const main = $('#main'), modal = $('#modal');
modal.addEventListener('close', () => {
  if (!modal.open) $('#content').replaceChildren();
});
const path = location.pathname.replace(/\/$/, '');
const asset = '/assets/len/';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => n.toLocaleString('vi-VN') + 'đ';
const icons = {
  spark:'M10 3 Q10 11 2 12 Q10 13 10 21 Q11 13 19 12 Q11 11 10 3Z M19 2v6m-3-3h6',
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
  arrow:'M3 12h17m-7-7 7 7-7 7',
  image:'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 17l6-6 7 7m-2-2 4-4 3 3M16 7v2m-1-1h2',
  shop:'M4 11v10h16V11M2 8l3-5h14l3 5q0 6-5 2-2 4-5 0-3 4-5 0-5 4-5-2ZM9 21v-6h6v6',
  heart:'M12 21C8 17 2 14 2 8a5 5 0 0 1 10-1A5 5 0 0 1 22 8c0 6-6 9-10 13Z',
  play:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM10 8l6 4-6 4Z',
  upload:'M12 16V3m-5 5 5-5 5 5M3 15v5h18v-5'
};
const icon = name => `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[name]}"/></svg>`;
const states = {open:'Đang tìm thợ',waiting:'Chờ thanh toán',making:'Đang làm',review:'Chờ bạn duyệt ảnh',ready:'Chờ gửi hàng',shipped:'Đang giao',done:'Đã nhận hàng',settled:'Đã trả tiền thợ',cancelled:'Đã hủy',disputed:'Đang xử lý khiếu nại',refunded:'Đã hoàn tiền'};
let info, loginNext, design, selectedOrder, toastTimer, pollTimer;
let saved = [];
try { saved = JSON.parse(localStorage.getItem('len-hearts')) || []; } catch {}
function notify(message) {
  const box = $('#toast');
  box.hidden = false;
  box.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>box.hidden = true, 4200);
}
async function api(resource, body) {
  const headers = {'X-Len':'1'};
  const options = {headers};
  if (body) {
    options.method = 'POST';
    if (body instanceof FormData) options.body = body;
    else {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
  }
  const response = await fetch('/api/len/' + resource, options);
  if (response.ok && ['preview','view'].includes(resource)) return response.blob();
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'Chưa kết nối được với tiệm.');
  return result;
}
const btn = (action, label, value='', cls='soft') => `<button type="button" class="${cls}" data-do="${action}" data-value="${esc(value)}">${label}</button>`;
const link = (url,label,cls='primary') => `<a class="${cls}" href="/len/${url}">${label}</a>`;
const heading = (title, sub='') => `<div class="heading"><h1>${title}</h1>${sub ? `<p>${sub}</p>`:''}</div>`;
const empty = (text,cta='') => `<div class="panel empty"><p>${text}</p>${cta}</div>`;
const field = (label, name, opts='required maxlength="100"') => `<label>${label}<input name="${name}" ${opts}></label>`;
const notes = (label, text='', opts='maxlength="350"') => `<label>${label}<textarea name="note" rows="3" ${opts}>${esc(text)}</textarea></label>`;
const form = (name, html, label, value='') => `<form data-name="${name}" data-value="${esc(value)}">${html}<p class="error" role="alert" hidden></p><button class="primary" type="submit">${label}</button></form>`;
const size = value => `<fieldset><legend>Kích thước</legend><div class="choices">${[10,15,20,30].map(n=>`<label><input type="radio" name="size" value="${n}" ${n===value?'checked':''}><span>${n} cm</span></label>`).join('')}</div></fieldset>`;
const src = key => Object.hasOwn(info.samples,key) ? asset + key + '.webp' : '/api/len/images/private/' + key;
const orderSrc = o => Object.hasOwn(info.samples,o.design) ? src(o.design) : '/api/len/images/order/' + o.id;
function show(title, html) {
  $('#content').innerHTML = `<h2 id="modal-title">${title}</h2>${html}<p class="error" id="dialog-error" role="alert" hidden></p>`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function login(next, register=false) {
  loginNext = next;
  const name=$('#content [name=name]')?.value||'';
  const secret=(label,key)=>field(label,key,`type="password" minlength="8" autocomplete="${register?'new':'current'}-password" required placeholder="Ít nhất 8 ký tự"`);
  show(register?'Đăng ký':'Đăng nhập', form('auth',
    field('Tên của bạn','name',`minlength="3" maxlength="32" autocomplete="username" autocapitalize="none" spellcheck="false" required placeholder="Ví dụ: Lộc Len" value="${esc(name)}"`)+
    secret('Mật khẩu','password')+(register?secret('Nhập lại mật khẩu','again'):'')+
    '<label class="check"><input type="checkbox" data-peek> Hiện mật khẩu</label>'+
    (register?'<small>Hãy nhớ mật khẩu vì tiệm chưa có cách lấy lại.</small>':''),
    register?'Đăng ký':'Đăng nhập',register?'yes':'no')+
    `<p class="switch">${register?'Đã có tài khoản?':'Chưa có tài khoản?'} ${btn('toggle',register?'Đăng nhập':'Đăng ký',register?'login':'register','plain')}</p>`);
  $('[data-peek]').onchange=e=>{
    for(const input of document.querySelectorAll('#content [name=password],#content [name=again]'))input.type=e.target.checked?'text':'password';
  };
}
async function refresh() {
  info = await api('info');
  $('#account').innerHTML = icon('user') + `<span>${esc(info.user?.name || (info.admin?'Quản trị':'Đăng nhập'))}</span>`;
}
function gallery(keys) {
  return `<div class="gallery">${keys.map(key => `<article>
    <button class="tile" data-do="preview" data-value="${key}"><img src="${src(key)}" alt=""><span>${info.samples[key]}${icon('arrow')}</span></button>
    <button class="fav" aria-label="Yêu thích ${info.samples[key]}" title="Yêu thích" aria-pressed="${saved.includes(key)}" data-do="fav" data-value="${key}">${icon('heart')}</button>
    </article>`).join('')}</div>`;
}
const collection = ['couple','cat','key','hero'];
function home() {
  main.innerHTML = `<section class="hero">
    <div class="visual">
      <img class="doll" fetchpriority="high" src="${src('hero')}" alt="Búp bê len đội mũ đỏ bên bạn Corgi">
      <div class="snap"><img src="${asset}photo.webp" alt="Ảnh minh họa cô gái và Corgi"><span>Ảnh gốc</span></div>
      <svg class="trail" viewBox="0 0 110 85" aria-hidden="true"><path d="M7 3C-4 40 45 65 51 39S6 42 30 64Q52 84 96 65M80 60l18 4-10 15"/></svg>
    </div>
    <div class="copy">
      <div class="kicker">${icon('spark')} Tiệm len cá nhân hóa</div>
      <h1>Từ ảnh xinh,<br><em>thành len yêu</em><svg class="love" viewBox="0 0 56 48" aria-hidden="true"><path d="M20 44C12 34-2 10 9 6Q21 3 24 23C34-3 52 0 49 13Q46 26 18 43"/></svg></h1>
      <p>Biến ảnh của bạn thành mẫu len bằng AI, rồi chọn thợ móc tay món quà độc nhất của riêng bạn.</p>
      <div class="row">${link('tao',icon('spark')+'Tạo mẫu len')}${btn('help',icon('play')+'Cách hoạt động','','plain')}</div>
    </div>
  </section>
  <section class="collection"><div class="bar"><h2>Mẫu len gợi ý</h2>${link('kham-pha','Xem tất cả '+icon('arrow'),'plain')}</div>${gallery(collection)}</section>`;
}
let draft, viewer, palette, shots;
// Clockwise around the toy, so stepping through the pictures feels like turning it.
const angles={front:'Mặt trước',left:'Bên trái',back:'Mặt sau',right:'Bên phải',top:'Phía trên',bottom:'Phía dưới'};
const sides=['left','back','right'];
const angleNames=Object.keys(angles);
const demoColors={skin:'#ffcdab',hair:'#562e26',shirt:'#fff0d6',accent:'#de3935',fur:'#da8b48',hat:true,long:true};
const imageTypes = ['image/jpeg','image/png','image/webp'];
function studio() {
  const byPhoto=info.localAI&&!dollPreview();
  const aiHint='AI chạy trên máy này, không tốn phí API. Sáu góc nhìn mất khoảng 1 đến 2 phút.';
  const presetHint='Chọn mẫu có sẵn và chỉnh màu theo ảnh ngay trong trình duyệt.';
  const aiTitle=info.localAI?'Tạo búp bê bằng AI':'Tạo ảnh AI 2D';
  main.innerHTML = heading('Tạo mẫu len từ ảnh','Chọn ảnh, chỉnh các tùy chọn rồi nhấn Tạo. Bạn sẽ xem được mẫu từ trước, sau, hai bên, trên và dưới.')+
  `<div class="workbench">
    <section class="panel setup">
      <h2>Ảnh của bạn</h2>
      <label class="drop"><input type="file" name="image" form="generator" accept="image/jpeg,image/png,image/webp">
        <span>${icon('upload')}<b>Chọn ảnh hoặc kéo thả</b>JPG, PNG, WebP · Tối đa 8 MB</span><img id="original" hidden alt="Ảnh đã chọn"></label>
      <div class="bar"><small id="file-name">Chưa chọn ảnh</small>${btn('example','Dùng ảnh ví dụ','','plain')}</div>`+
      form('generate', `<label>Kiểu mẫu<select name="kind">${info.kinds.map(k=>`<option>${k}</option>`).join('')}</select></label>
      ${info.ai||info.localAI?`<label>Cách tạo<select name="renderMode">
        <option value="ai" ${byPhoto?'selected':''}>${info.localAI?'AI theo ảnh · 6 góc nhìn':'AI 2D · 1 lượt'}</option>
        <option value="chibi" ${byPhoto?'':'selected'}>Chibi có sẵn · Đổi màu</option></select></label>`:''}
      ${info.localAI && info.expressions?.length ? `<label id="expression-field" ${byPhoto?'':'hidden'}>Nét mặt<select name="expression">${info.expressions.map(s=>`<option>${esc(s)}</option>`).join('')}</select></label>` : ''}
      <div id="palette" hidden></div>
      <details open><summary>Kích thước và ghi chú tạo mẫu</summary>
        ${size(15)}${notes('Ghi chú','',`maxlength="350" placeholder="${byPhoto?'Tả dáng và nét mặt để AI giữ sát ảnh. Ví dụ: Mặt nhìn nghiêng, nhấc một chân, miệng buồn…':'Ví dụ: Thêm nơ đỏ…'}"`)}</details>
      <small id="mode-hint">${byPhoto?aiHint:presetHint}</small>`,
      icon('spark')+(byPhoto?aiTitle:'Tạo chibi 3D')).replace('<form ','<form id="generator" ')+`
    </section>
    <section class="panel showcase">
      <div class="stage">
        <div class="stage-top"><b id="what">Mẫu ví dụ</b><output aria-label="Góc xoay">0°</output></div>
        <canvas tabindex="0" aria-label="Mẫu len 3D. Kéo để xoay, dùng phím mũi tên trái phải hoặc dấu cộng trừ."></canvas>
        <div class="viewer-tools">
          <button data-view="prev" aria-label="Xoay trái">↶</button><button data-view="next" aria-label="Xoay phải">↷</button>
          <button data-view="reset">Mặt trước</button><button data-view="out" aria-label="Thu nhỏ">−</button><button data-view="in" aria-label="Phóng to">+</button>
        </div>
        <div id="views" tabindex="0" role="group" aria-label="Các góc nhìn của mẫu len. Vuốt hoặc dùng phím mũi tên để đổi góc." hidden>
          <img id="shot" alt="" draggable="false">
          <div class="shots">${angleNames.map(k=>`<button type="button" data-shot="${k}" aria-label="${angles[k]}"><img alt="" hidden><span>${angles[k]}</span></button>`).join('')}</div>
        </div>
        <div id="working" role="status" hidden><b></b><small>Giữ trang này mở trong lúc chờ nhé.</small></div>
      </div>
      <div class="bar viewer-note"><span id="viewer-hint"></span>
        <a id="glb" class="plain" hidden download="len-oi.glb">Tải 3D ↓</a></div>
      <small id="model-note">${byPhoto?'AI ước đoán các phần khuất từ một ảnh.':'Mặt và dáng búp bê được cách điệu theo kiểu chibi.'}</small>
      <button type="button" class="soft" id="redraw" hidden></button>
      <div class="row" id="result-actions" hidden>${btn('save-draft','Lưu mẫu và tìm thợ','','primary')}<a id="download-result" class="soft" download="len-oi.webp">Tải ảnh mẫu</a></div>
    </section>
  </div>`;
  const drop = $('.drop');
  const input = $('.drop input');
  const generator=$('#generator');
  let objectUrl, readingColors;
  function markPrevious() {
    $('#generator .error').hidden = true;
    if (draft) {
      $('#what').textContent='Mẫu trước';
      $('#redraw').hidden=true;
      $('#model-note').textContent='Nhấn Tạo để áp dụng lựa chọn mới.';
      $('#result-actions').hidden=true;
    }
  }
  // Prepare editable swatches locally. Only a form submission builds a model.
  async function prepareOptions() {
    const file=input.files[0];
    $('#palette').hidden=true;
    updateCreateButton();
    if(!isChibi())return;
    if(palette)return showPalette(generator.elements.kind.value);
    if(!file||readingColors===file)return;
    readingColors=file;
    try {
      const {portrait}=await import('./portrait.js');
      const colors=await portrait(file);
      if(file!==input.files[0])return;
      palette={main:colors.main,pet:colors.pet,left:colors.pair[0],right:colors.pair[1],found:colors.found};
      if(isChibi())showPalette(generator.elements.kind.value);
    } catch {
      if(file===input.files[0]&&isChibi())failure(Error('Không đọc được màu từ ảnh. Hãy chọn ảnh khác.'),generator);
    } finally {
      if(readingColors===file)readingColors=null;
      updateCreateButton();
    }
  }
  function preview() {
    const f = input.files[0];
    markPrevious();
    palette=null;
    $('#palette').replaceChildren();
    URL.revokeObjectURL(objectUrl);
    if (!f || f.size > 8388608 || !imageTypes.includes(f.type)) {
      input.value = '';
      $('#original').hidden = true;
      $('#original').removeAttribute('src');
      $('#file-name').textContent = 'Chưa chọn ảnh';
      prepareOptions();
      if(f)notify('Chọn JPG, PNG hoặc WebP tối đa 8 MB.');
      return;
    }
    objectUrl = URL.createObjectURL(f);
    $('#original').hidden = false;
    $('#original').src = objectUrl;
    $('#file-name').textContent = f.name + ' · Bấm ảnh để đổi';
    prepareOptions();
  }
  input.onchange = preview;
  const views=$('#views');
  views.onclick=e=>{
    const name=e.target.closest('[data-shot]')?.dataset.shot;
    if(name)showShot(name);
  };
  views.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();
    stepShot(e.key==='ArrowRight'?1:-1);
  };
  let from;
  $('#shot').onpointerdown=e=>{from=e.clientX;e.target.setPointerCapture(e.pointerId);};
  $('#shot').onpointermove=e=>{
    if(from===undefined||Math.abs(e.clientX-from)<70)return;
    stepShot(e.clientX<from?1:-1);
    from=e.clientX;
  };
  $('#shot').onpointerup=$('#shot').onpointercancel=()=>{from=undefined;};
  $('#redraw').onclick=async()=>{
    $('#generator .error').hidden=true;
    try {await drawShots(missingShots().length?missingShots():sides.includes(shots.now)?sides:[shots.now]);}
    catch(error){failure(error,generator);}
  };
  generator.onchange=e=>{
    const modeChanged=['kind','renderMode'].includes(e.target.name);
    if(e.target.name==='expression')markPrevious();
    if(e.target.name==='renderMode'){
      if($('#expression-field'))$('#expression-field').hidden=isChibi();
      showStage().catch(err=>failure(err,generator));
      $('#mode-hint').textContent=isChibi()?presetHint:info.localAI?aiHint:'Ảnh sẽ gửi đến OpenAI khi bấm tạo. Mỗi lần tạo dùng 1 lượt.';
      $('#generator [type=submit]').textContent=isChibi()?'Tạo chibi 3D':aiTitle;
    }
    if(modeChanged){
      markPrevious();
      return prepareOptions();
    }
    const {key,person}=e.target.dataset;
    if(key&&palette){
      markPrevious();
      const target=palette[person];
      target[key]=e.target.type==='checkbox'?e.target.checked:e.target.value;
      if(key==='rotor'&&target.rotor)target.hat=true;
      if(key==='hat'&&!target.hat)target.rotor=false;
      if(['hat','rotor','toon'].includes(key))showPalette(generator.elements.kind.value);
    }
  };
  drop.ondragover = e => e.preventDefault();
  drop.ondrop = e => { e.preventDefault(); if(!input.disabled){input.files = e.dataTransfer.files; preview();} };
  input.disabled=true;
  $('[data-do=example]').disabled=true;
  $('#generator [type=submit]').disabled=true;
  initStage().catch(err=>failure(err,$('#generator'))).finally(()=>{
    input.disabled=false;
    $('[data-do=example]').disabled=false;
    updateCreateButton();
  });
}
// A preview link holds just the swatches and pose, never the source image.
const swatches=['hair','skin','shirt','pants','accent','blade'];
const extraColors={pants:'#273652',blade:'#ffcb27'};
const options=['long','hat','toon','rotor','kick'];
function dollPreview(){
  const match=location.hash.match(/^#chibi=([0-9a-f]{36})-([01]{6})$/i);
  if(!match)return;
  const [,colors,flags]=match;
  const main={...demoColors,dir:flags[5]==='1'?-1:1};
  swatches.forEach((key,i)=>main[key]='#'+colors.slice(i*6,i*6+6));
  options.forEach((key,i)=>main[key]=flags[i]==='1');
  return {main,pet:{...demoColors},left:main,right:{...demoColors},found:true};
}
async function initStage(){
  viewer=null;
  shots=null;
  palette=dollPreview();
  if(info.localAI&&!palette){
    shots={urls:Object.fromEntries(angleNames.map(k=>[k,asset+'view-'+k+'.webp'])),now:'front'};
    $('#what').textContent='Mẫu AI minh họa';
  }
  return showStage();
}
// The WebGL viewer only starts for the preset dolls.
async function showStage(){
  const flat=info.localAI&&!isChibi();
  $('#views').hidden=!flat;
  $('.stage canvas').hidden=$('.viewer-tools').hidden=flat;
  $('#viewer-hint').textContent=flat?'Vuốt ngang hoặc bấm ảnh nhỏ để đổi góc':'Kéo để xoay 360° · Cuộn hoặc chụm để thu phóng';
  if(flat){
    $('#glb').hidden=true;
    if(shots)showShot(shots.now);
    return;
  }
  $('.stage output').textContent='0°';
  $('#redraw').hidden=true;
  if(!viewer)await startViewer();
}
async function startViewer(){
  const {createViewer} = await import('./viewer.js');
  try { viewer=createViewer($('.stage')); }
  catch { throw Error('Trình duyệt chưa bật WebGL. Hãy mở bằng Chrome hoặc Edge để xem 3D.'); }
  const {makeChibi,chibiFile}=await import('./chibi.js');
  if(dollPreview()&&palette){
    $('#generator [name=kind]').value='Búp bê';
    await buildChibi({kind:'Búp bê',size:15,note:''});
    $('#what').textContent='Mẫu xem trước';
    return;
  }
  const model=makeChibi('Người và thú cưng',{main:demoColors});
  viewer.setChibi(model,false);
  setMesh(await chibiFile(model));
  $('#what').textContent='Mẫu ví dụ';
}
function isChibi(){
  return $('#generator [name=renderMode]')?.value!=='ai';
}
function updateCreateButton(){
  const input=$('.drop input');
  $('#generator [type=submit]').disabled=input.disabled || (isChibi() ? !palette : !input.files.length);
}
function setMesh(blob){
  const link=$('#glb');
  if(link.href)URL.revokeObjectURL(link.href);
  link.href=URL.createObjectURL(blob);
  link.hidden=false;
}
function progress(message) {
  const box=$('#working');
  box.hidden=!message;
  box.querySelector('b').textContent=message;
  lockForm(!!message);
}
function lockForm(locked) {
  for (const field of document.querySelectorAll('.setup input,.setup select,.setup button,.setup textarea')) field.disabled=locked;
  updateCreateButton();
}
function showPalette(kind){
  const fields={skin:'Da',hair:'Tóc',shirt:'Áo',pants:'Quần',accent:'Phụ kiện',blade:'Cánh quạt',fur:'Lông',hat:'Đội mũ',long:'Tóc dài',cat:'Mèo',toon:'Hoạt hình',rotor:'Chong chóng',kick:'Nhấc chân'};
  const controls=(person,keys)=>keys.map(key=>{
    const v=palette[person][key]??extraColors[key];
    const attrs=typeof v==='string'?`type="color" value="${v}"`:`type="checkbox" ${v?'checked':''}`;
    return `<label><input ${attrs} data-person="${person}" data-key="${key}">${fields[key]}</label>`;
  }).join('');
  const human=person=>{
    const p=palette[person];
    const keys=['hair','skin','shirt','pants','accent'];
    if(p.toon&&p.rotor)keys.push('blade');
    keys.push('long','hat','toon');
    if(p.toon)keys.push('rotor','kick');
    return controls(person,keys);
  };
  let html=kind==='Thú cưng'?controls('pet',['fur','accent','cat']):human('main');
  if(kind==='Người và thú cưng')html+=controls('main',['fur','cat']);
  if(kind==='Búp bê đôi')html=`<b>Bên trái</b>${human('left')}<b>Bên phải</b>${human('right')}`;
  $('#palette').innerHTML=html;
  $('#palette').hidden=false;
}
function setDraft(image,details){
  if(draft)URL.revokeObjectURL(draft.url);
  draft={image,details,url:URL.createObjectURL(image)};
  $('#download-result').href=draft.url;
  $('#result-actions').hidden=false;
}
async function buildChibi(obj){
  if(!palette)return;
  if(!viewer)throw Error('Hãy mở lại trang để tải trình xem 3D.');
  try {
    progress('Đang móc chibi…');
    const {makeChibi,chibiFile}=await import('./chibi.js');
    const {kind,note}=obj;
    const main=kind==='Thú cưng'?palette.pet:kind==='Búp bê đôi'?palette.left:palette.main;
    const model=makeChibi(kind,{main,pair:[palette.left,palette.right]});
    const [image,mesh]=await Promise.all([viewer.setChibi(model,true),chibiFile(model)]);
    if($('#palette').hidden)showPalette(kind);
    setDraft(image,{kind,note,size:Number(obj.size)});
    setMesh(mesh);
    $('#what').textContent='Chibi có sẵn';
    $('#model-note').textContent='Màu được ước tính từ ảnh. Bạn có thể chỉnh lại bằng các ô màu.';
    if(kind==='Búp bê'&&main.toon){
      const colors=swatches.map(k=>(main[k]||extraColors[k]).slice(1)).join('');
      const flags=options.map(k=>Number(!!main[k])).join('')+Number(main.dir===-1);
      const link=document.createElement('a');
      link.href='#chibi='+colors+'-'+flags;
      link.target='_blank';
      link.rel='noopener';
      link.className='plain';
      link.textContent='Mở mẫu ở thẻ mới ↗';
      $('#model-note').replaceChildren(link);
    }
    if(main.toon){
      $('#model-note').prepend('Bạn có thể chỉnh màu, mũ và tư thế. ');
    }else if(!palette.found&&kind!=='Thú cưng'){
      $('#model-note').textContent='Chưa nhận ra khuôn mặt nên mẫu lấy màu ở giữa ảnh. Bạn có thể chỉnh các ô màu hoặc thử ảnh chính diện.';
    }
    if(obj.image?.size&&innerWidth<800)$('.stage').scrollIntoView({block:'center',behavior:'smooth'});
  } finally {progress('');}
}
const missingShots=()=>angleNames.filter(k=>!shots.urls[k]);
function showShot(name){
  if(!shots?.urls[name])return;
  shots.now=name;
  $('#shot').src=shots.urls[name];
  $('#shot').alt='Mẫu len, '+angles[name].toLowerCase();
  $('.stage output').textContent=angles[name];
  for(const button of document.querySelectorAll('[data-shot]')){
    const key=button.dataset.shot,url=shots.urls[key],img=button.querySelector('img');
    img.hidden=!url;
    if(url&&img.getAttribute('src')!==url)img.src=url;
    button.disabled=!url;
    button.classList.toggle('drawing',!!shots.drawing?.includes(key));
    button.setAttribute('aria-pressed',key===name);
  }
  const redraw=$('#redraw');
  const missing=missingShots().length;
  redraw.hidden=!shots.front||!!shots.drawing||(!missing&&name==='front');
  redraw.textContent=missing?'Vẽ tiếp các góc còn thiếu':sides.includes(name)?'Vẽ lại ba góc quanh thân':'Vẽ lại '+angles[name].toLowerCase();
}
function stepShot(step){
  if(!shots)return;
  const ready=angleNames.filter(k=>shots.urls[k]);
  showShot(ready[(ready.indexOf(shots.now)+step+ready.length)%ready.length]);
}
const toBlob=canvas=>new Promise((done,fail)=>canvas.toBlob(blob=>blob?done(blob):fail(Error('Chưa ghép được bộ ảnh.')),'image/webp',.9));
// One picture with every angle, so the maker sees the hidden parts too.
async function contactSheet(set){
  const canvas=document.createElement('canvas');
  canvas.width=1536;
  canvas.height=1024;
  const pen=canvas.getContext('2d');
  pen.fillStyle='#fffaf3';
  pen.fillRect(0,0,1536,1024);
  for(const [i,key] of angleNames.entries()){
    const picture=await createImageBitmap(set.blobs[key]);
    const scale=512/Math.max(picture.width,picture.height),w=picture.width*scale,h=picture.height*scale;
    pen.drawImage(picture,i%3*512+(512-w)/2,(i/3|0)*512+(512-h)/2,w,h);
  }
  return toBlob(canvas);
}
// The server draws the three sides as one row, so they agree with each other.
async function cutRow(blob){
  const row=await createImageBitmap(blob),size=row.height;
  return Promise.all(sides.map((name,i)=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    canvas.getContext('2d').drawImage(row,i*size,0,size,size,0,0,size,size);
    return toBlob(canvas);
  }));
}
async function drawShots(names){
  const set=shots;
  const steps=[];
  if(names.some(k=>sides.includes(k)))steps.push(['sides',sides,'ba góc quanh thân']);
  for(const name of ['top','bottom'])if(names.includes(name))steps.push([name,[name],angles[name].toLowerCase()]);
  $('#result-actions').hidden=true;
  try {
    for(const [view,keys,label] of steps){
      set.drawing=keys;
      lockForm(true);
      showShot(set.now);
      $('#model-note').textContent=`Đang vẽ ${label}, khoảng ${view==='sides'&&['Búp bê đôi','Người và thú cưng'].includes(set.details.kind)?45:view==='sides'?20:15} giây… Bạn có thể xem các góc đã xong trong lúc chờ.`;
      // From above, a doll is mostly its back and an animal is as long as its side.
      const source=view!=='top'||set.details.kind==='Người và thú cưng'?'front':set.details.kind==='Thú cưng'?'left':'back';
      const data=new FormData();
      data.set('kind',set.details.kind);
      data.set('view',view);
      data.set('image',set.blobs[source],'toy.webp');
      const image=await api('view',data);
      const images=view==='sides'?await cutRow(image):[image];
      if(set!==shots)return;
      keys.forEach((name,i)=>{
        if(set.urls[name])URL.revokeObjectURL(set.urls[name]);
        set.urls[name]=URL.createObjectURL(images[i]);
        set.blobs[name]=images[i];
      });
    }
    set.drawing=null;
    setDraft(await contactSheet(set),set.details);
    $('#model-note').textContent='AI ước đoán các phần khuất từ một ảnh. Góc nào chưa ưng, bạn mở góc đó rồi bấm vẽ lại.';
  } catch(error){
    if(set===shots)$('#model-note').textContent='Bị dừng do lỗi: '+error.message+' Các góc đã vẽ vẫn còn, bấm nút bên dưới để vẽ tiếp.';
    throw error;
  } finally {
    set.drawing=null;
    if(set===shots&&$('#views')){
      lockForm(false);
      showShot(set.now);
      if(!missingShots().length&&draft)$('#result-actions').hidden=false;
    }
  }
}
async function buildDraft(obj,data) {
  if (!obj.image?.size) return $('.drop input').click();
  const details={kind:obj.kind,size:Number(obj.size),note:obj.note};
  const stage=$('.stage');
  $('#result-actions').hidden=true;
  $('#redraw').hidden=true;
  if (innerWidth<800) stage.scrollIntoView({block:'center',behavior:'smooth'});
  let front;
  try {
    progress('AI đang móc mẫu len từ ảnh…');
    front=await api('preview',data);
  } finally {progress('');}
  if(shots?.front)Object.values(shots.urls).forEach(url=>URL.revokeObjectURL(url));
  if(draft)URL.revokeObjectURL(draft.url);
  draft=null;
  shots={front,details,blobs:{front},urls:{front:URL.createObjectURL(front)},now:'front'};
  $('#what').textContent='Mẫu len của bạn';
  await drawShots(missingShots());
}
async function saveDraft() {
  if (!info.user) return login(saveDraft);
  if (!draft.saved) {
    const data = new FormData();
    const formData=new FormData($('#generator'));
    draft.details.size=Number(formData.get('size'));
    draft.details.note=formData.get('note');
    for (const [name,value] of Object.entries(draft.details)) data.set(name,value);
    data.set('image',draft.image,'result.webp');
    draft.saved = await api('imports',data);
  }
  design=draft.saved;
  requestOrder();
}
function sample(key) {
  return {id:key, kind:info.samples[key],size:key==='key'?10:15};
}
function previewDesign(d, demo=false) {
  design = d;
  show(esc(d.kind), `${demo?'<div class="pair"><img class="result" src="'+asset+'photo.webp" alt="Ảnh ví dụ">':''}<img class="result" src="${src(d.id)}" alt="Mẫu len">${demo?'</div><p>Đây là cặp ảnh ví dụ có sẵn. Ảnh riêng của bạn chưa được xử lý.</p>':''}<p>Ảnh mẫu dùng để tham khảo. Thợ sẽ xác nhận các chi tiết và báo giá trước khi làm.</p>
    <div class="row">${btn('request','Tìm thợ làm mẫu','','primary')}<a class="soft" download="len-oi.webp" href="${src(d.id)}">Tải ảnh</a></div>`);
}
function requestOrder() {
  if (!info.user) return login(requestOrder);
  show('Tìm thợ làm mẫu', `<div class="row"><img class="thumb" src="${src(design.id)}" alt="">${esc(design.kind)}</div>` +
    form('order',size(design.size)+notes('Ghi chú cho thợ',design.note)+
    '<small>Nhiều thợ sẽ nêu giá, thời gian và điểm mạnh để bạn chọn. Đừng ghi địa chỉ hoặc số điện thoại tại đây. Gửi yêu cầu miễn phí.</small>', 'Mời thợ ra giá'));
}
function guard() {
  if (info.user) return true;
  main.innerHTML = heading('Tài khoản Len Ơi') + empty('Đăng nhập để tiếp tục và lưu hoạt động của bạn.',btn('account','Đăng nhập','','primary'));
}
async function library() {
  const hearts = collection.filter(k => saved.includes(k));
  const rows = info.user ? await api('designs') : [];
  main.innerHTML = heading('Mẫu của tôi') + (rows.length ? `<div class="gallery">${rows.map(d=>`<button class="tile" data-do="own" data-value="${d.id}"><img src="${src(d.id)}" alt="">${esc(d.kind)} · ${d.size} cm</button>`).join('')}</div>` :
    empty(info.user ? 'Chưa có mẫu nào.' : 'Đăng nhập để xem mẫu đã tạo.',info.user?link('tao','Tạo mẫu mới'):btn('account','Đăng nhập'))) +
    `<h2>Yêu thích trên máy này</h2>${hearts.length?gallery(hearts):link('kham-pha','Tìm mẫu yêu thích','soft')}`;
  main.designs = rows;
}

const bidding=o=>o.bids?`${o.bids.count} thợ ra giá · Thấp nhất ${money(o.bids.low)}`:'Chưa có thợ ra giá';
function rowsHtml(rows) {
  return rows.map(o=>`<a class="panel order" href="/len/don/${o.id}"><img class="thumb" src="${orderSrc(o)}" alt=""><div><b>${esc(o.kind)} · ${o.size} cm</b><small>${o.id} · ${o.status==='open'?bidding(o)+(!o.mine&&o.offers.length?' · Bạn đã ra giá '+money(o.offers[0].price):''):money(o.assigned?o.net:(o.amount||0))}</small></div><strong>${states[o.status]}</strong>${icon('arrow')}</a>`).join('');
}
async function orders(workshop) {
  if (workshop && !info.user?.maker) {
    main.innerHTML = heading('Góc thợ',`Nhận yêu cầu, chủ động báo giá và hẹn ngày hoàn thành. Tiệm thu ${info.rate}% trên đơn hoàn tất.`)+
      `<section class="panel narrow"><h2>Đăng ký làm thợ</h2>` +
      (info.user?form('apply', field('Tên tiệm','name','required maxlength="50" minlength="2"')+
        `<label>Giới thiệu tay nghề và sản phẩm đã làm<textarea name="bio" required minlength="10" maxlength="350"></textarea></label>`+
        field('Liên hệ để tiệm xét duyệt (chỉ quản trị viên xem)','contact','required minlength="6" maxlength="100"'),'Gửi hồ sơ'):
        btn('account','Đăng nhập để đăng ký','','primary')) + '</section>';
    return;
  }
  if (!guard()) return;
  const maker = info.user.maker;
  if (workshop && maker.status!=='approved') {
    main.innerHTML = heading(esc(maker.name))+empty(maker.status==='pending'?'Hồ sơ đang chờ tiệm xét duyệt.':'Hồ sơ chưa được duyệt.',maker.status==='rejected'?btn('reapply','Gửi lại hồ sơ'):'');
    return;
  }
  const rows = await api('orders'+(workshop?'?workshop=1':''));
  if (workshop) {
    const sum = s=>money(rows.filter(o=>o.status===s).reduce((a,b)=>a+b.net,0));
    main.innerHTML = heading(esc(maker.name),`Chờ đối soát ${sum('done')} · Đã nhận ${sum('settled')}`)+
      '<h2>Đơn đã nhận</h2>'+(rowsHtml(rows.filter(o=>o.assigned))||empty('Chưa có đơn đã nhận.'))+
      '<h2>Đang tìm thợ</h2>'+(rowsHtml(rows.filter(o=>!o.assigned))||empty('Chưa có yêu cầu mới.'));
  } else {
    main.innerHTML = heading('Đơn hàng của tôi')+(rowsHtml(rows)||empty('Bạn chưa có đơn nào.',link('kham-pha','Chọn mẫu len')));
  }
}
function payment(p) {
  return `<div class="pay"><img src="${esc(p.qr)}" alt="QR chuyển khoản"><h3>${money(p.amount)}</h3>
    <b>${esc(p.bank)} · ${esc(p.account)}</b><br>${esc(p.name)}<p>Nội dung bắt buộc <b>${p.code}</b></p>
    <small>Chuyển đúng số tiền và mã, chỉ thanh toán một lần. Tiệm tự kiểm tra giao dịch.</small></div>`;
}
let bidOrder='price';
function quoteView(o,q) {
  const open=o.status==='open', rivals=open&&o.bids?.count>1;
  const tags=[rivals&&q.price===o.bids.low&&'Giá thấp nhất',rivals&&q.days===o.bids.fast&&'Nhanh nhất'].filter(Boolean);
  return `<article class="quote"><div class="bid-top"><h3>${esc(q.name)}</h3>${tags.map(t=>`<span class="tag">${t}</span>`).join('')}</div>
    <dl><div><dt>Giá</dt><dd>${money(q.price)}</dd></div><div><dt>Thời gian làm</dt><dd>${q.days} ngày</dd></div></dl>
    ${q.strength?`<b>Điểm mạnh</b><p>${esc(q.strength)}</p>`:''}
    ${q.note?`<b>Ghi chú cho mẫu này</b><p>${esc(q.note)}</p>`:''}
    <details><summary>Giới thiệu tay nghề</summary><p>${esc(q.bio)}</p></details>
    ${o.mine&&open?btn('choose','Chọn thợ này',q.id,'primary'):''}
    ${!o.mine?`<small>Hoa hồng ${money(q.fee)} · Thợ nhận ${money(q.net)}</small>`:''}</article>`;
}
function bidList(o) {
  const quotes=o.offers.filter(q=>!o.selected||q.id===o.selected);
  if(!quotes.length)return `<p>${o.mine?'Chưa có thợ ra giá. Trang tự cập nhật khi có thợ mới.':'Bạn chưa ra giá cho yêu cầu này.'}</p>`;
  const other=bidOrder==='price'?'days':'price';
  quotes.sort((a,b)=>a[bidOrder]-b[bidOrder]||a[other]-b[other]);
  const sorts=quotes.length>1?`<div class="sorts" role="group" aria-label="Sắp xếp">${[['price','Giá thấp trước'],['days','Nhanh trước']].map(([k,label])=>`<button type="button" class="soft" data-do="sort" data-value="${k}" aria-pressed="${k===bidOrder}">${label}</button>`).join('')}</div>`:'';
  return sorts+quotes.map(q=>quoteView(o,q)).join('');
}
function messages(o) {
  return (o.messages || []).map(m=>`<p><b>${m.author}</b> · ${esc(m.text)}</p>`).join('');
}
function chat(o) {
  const active = ['making','review','ready','shipped','disputed'].includes(o.status);
  if (!active && !o.messages?.length) return '';
  return `<section class="panel conversation"><h2>Trao đổi về đơn hàng</h2>
    <div id="messages" aria-live="polite">${messages(o)}</div>
    ${active?form('chat',field('Tin nhắn','text','required maxlength="500" placeholder="Trao đổi với khách hoặc thợ…"'),'Gửi tin'):''}</section>`;
}
function actions(o) {
  const { status:s, mine, assigned } = o;
  const admin = info.admin;
  let html = '';
  if (s==='open' && !mine && !admin) {
    const q=o.offers[0];
    html += `<h2>${q?'Sửa giá của bạn':'Ra giá'}</h2>`+form('quote', field('Số tiền bạn nhận làm (đ)','price',`type="number" inputmode="numeric" required min="1000" max="50000000" step="1000" value="${q?.price??''}"`)+
      `<small id="net">Hoa hồng ${o.rate}% · Phí giao hàng do khách trả khi nhận.</small>`+
      field('Thời gian thực hiện (ngày)','days',`type="number" inputmode="numeric" required min="1" max="180" value="${q?.days??''}"`)+
      `<label>Điểm mạnh của bạn<textarea name="strength" rows="3" required minlength="10" maxlength="300" placeholder="Ví dụ: 5 năm móc thú len, mũi móc đều, sửa miễn phí một lần">${esc(q?.strength||'')}</textarea></label>`+
      notes('Ghi chú cho mẫu này (không bắt buộc)',q?.note||'','maxlength="250"'),q?'Cập nhật giá':'Gửi giá')+(q?btn('act','Rút giá','withdraw','plain'):'');
  }
  if (s==='waiting') {
    html += o.payment ? payment(o.payment) : empty(info.live?'Chỉ bắt đầu làm sau khi tiệm xác nhận tiền.':'Chưa mở thanh toán thật. Không chuyển tiền cho đơn này.');
    if (admin && info.local) html += btn('act','Giả lập đã trả tiền (máy local)','demo');
  }
  if (s==='making' && assigned) html += form('proof',field('Ảnh thành phẩm','image','type="file" accept="image/jpeg,image/png,image/webp" required'),'Gửi khách duyệt');
  if (s==='review' && mine) html += btn('act','Duyệt và cho phép giao','approve','primary')+btn('message','Yêu cầu sửa','revise');
  if (s==='ready' && assigned) html += form('ship', field('Đơn vị vận chuyển và mã vận đơn','tracking','minlength="3" maxlength="100" required'),'Xác nhận gửi hàng');
  if (s==='shipped' && mine) html += btn('act','Tôi đã nhận hàng','complete','primary');
  if (mine && ['open','waiting'].includes(s)) html += btn('act','Hủy đơn','cancel','plain');
  if (mine && ['making','review','ready','shipped'].includes(s)) html += btn('message','Báo vấn đề','dispute','plain');
  if (s==='disputed' && admin) html += btn('act','Tiếp tục đơn','resume')+btn('reference','Ghi nhận đã hoàn tiền','refund');
  if (s==='done' && admin) html += btn('reference',`Ghi nhận đã trả ${money(o.net)} cho thợ`,'settle');
  return html;
}
async function detail(code) {
  const o = selectedOrder = await api('orders/'+encodeURIComponent(code));
  main.innerHTML = heading(states[o.status],o.id + (o.demo?' · Đơn thử nghiệm':''))+
    `<section class="studio panel"><div><img class="result" src="${orderSrc(o)}" alt="Mẫu đặt làm"><h2>${esc(o.kind)} · ${o.size} cm</h2><p>${esc(o.note)}</p>
    ${o.delivery?`<p>Giao tới ${esc(o.delivery)}</p>`:''}<small>Phí vận chuyển trả riêng khi nhận hàng.</small></div>
    <div><h2>${o.selected?'Thợ đã chọn':o.mine||info.admin?'Các thợ ra giá':'Đấu giá'}</h2>
    ${o.status==='open'?`<p class="bid-sum">${bidding(o)}${o.bids?` · Nhanh nhất ${o.bids.fast} ngày`:''}</p>`:''}
    <div id="bids">${bidList(o)}</div>
    ${o.proof?`<h3>Ảnh thành phẩm</h3><img class="result" src="/api/len/images/proof/${o.id}" alt="Thành phẩm">`:''}
    ${o.revision?`<p>Yêu cầu sửa gần nhất · ${esc(o.revision)}</p>`:''}
    ${o.tracking?`<p>Vận đơn · ${esc(o.tracking)}</p>`:''}
    ${o.issue?`<p>Phản ánh · ${esc(o.issue)}</p>`:''}
    ${o.contact?`<p>Liên hệ thợ · ${esc(o.contact)}</p>`:''}
    ${o.receipt?`<p>Giao dịch SePay · ${esc(o.receipt)}</p>`:''}
    ${o.payoutRef||o.refundRef?`<p>Mã đối soát · ${esc(o.payoutRef || o.refundRef)}</p>`:''}
    ${actions(o)}</div></section>${chat(o)}`;
  if ($('[name=price]')) $('[name=price]').oninput = e=>{
    const price = Number(e.target.value);
    $('#net').textContent = `Trừ ${o.rate}% hoa hồng, bạn nhận ${money(price-Math.round(price*o.rate/100))}.`;
  };
  const offers=[...o.offers];
  clearInterval(pollTimer);
  if ($('#messages')) $('#messages').scrollTop = $('#messages').scrollHeight;
  if (o.payment || $('form[data-name=chat]') || (o.mine && o.status==='open')) pollTimer = setInterval(async ()=>{
    if (document.hidden || modal.open) return;
    try {
      const updated = await api('orders/'+code);
      if (selectedOrder !== o || modal.open) return;
      if (updated.status !== o.status || JSON.stringify(updated.offers)!==JSON.stringify(offers)) return await detail(code);
      if (updated.messages?.length > (o.messages?.length || 0)) {
        o.messages = updated.messages;
        const box = $('#messages');
        box.innerHTML = messages(o);
        box.scrollTop = box.scrollHeight;
      }
    }
    catch { clearInterval(pollTimer); }
  },o.payment?8000:18000);
}
async function adminPage() {
  if (!info.admin) {
    main.innerHTML = heading('Quản trị tiệm')+empty('Dùng tài khoản quản trị chung rồi quay lại /len/admin.', '<a class="primary" href="/xin-tien/admin/login">Đăng nhập quản trị</a>');
    return;
  }
  const {orders,makers,purchases} = await api('admin');
  const total = (arr,k)=>money(arr.reduce((a,b)=>a+b[k],0));
  main.innerHTML = heading('Quản trị tiệm',`${info.local?'Dữ liệu thử nghiệm · ':''}Hoa hồng ${total(orders.filter(o=>['done','settled'].includes(o.status)),'fee')} · Chờ trả thợ ${total(orders.filter(o=>o.status==='done'),'net')} · Bán lượt ${total(purchases,'amount')}`)+
    `<h2>Hồ sơ thợ</h2>${makers.map(m=>`<div class="panel"><b>${esc(m.name)} · ${esc(m.id)}</b>
    <p>${esc(m.bio)} · ${esc(m.contact)}</p>${m.status==='pending'?btn('approve','Duyệt',m.id)+btn('reject','Từ chối',m.id):m.status==='approved'?'Đã duyệt':'Đã từ chối'}</div>`).join('')||empty('Chưa có hồ sơ.')}
    <h2>Đơn hàng</h2>${rowsHtml(orders)||empty('Chưa có đơn.')}`;
}
async function render() {
  clearInterval(pollTimer);
  const page = path.split('/')[2];
  document.querySelectorAll('nav a,.workshop').forEach(a=>a.classList.toggle('active',a.pathname===path));
  switch(page) {
    case 'tao': return studio();
    case 'kham-pha': main.innerHTML = heading('Bộ sưu tập','Chọn một mẫu để xem chi tiết hoặc gửi yêu cầu báo giá.')+gallery(collection)+
      `<div class="row center">${link('tao',icon('spark')+'Tạo mẫu từ ảnh')}${link('mau','Mẫu của tôi','soft')}</div>`; return;
    case 'mau': return library();
    case 'don-hang': return orders(false);
    case 'xuong': return orders(true);
    case 'don': if (info.admin||guard()) return detail(path.split('/')[3]); return;
    case 'admin': return adminPage();
    default: home();
  }
}

async function change(action, data={}) {
  if (data instanceof FormData) data.set('action',action);
  else data.action = action;
  await api('orders/'+selectedOrder.id,data);
  modal.close();
  await detail(selectedOrder.id);
}
async function example() {
  const input = $('.drop input');
  const blob = await (await fetch(asset+'photo.webp')).blob();
  const transfer = new DataTransfer();
  transfer.items.add(new File([blob],'Cô gái và Corgi.webp',{type:blob.type}));
  input.files = transfer.files;
  if (info.kinds.includes('Người và thú cưng')) $('#generator select').value='Người và thú cưng';
  input.onchange();
}
async function click(action, value, target) {
  switch(action) {
    case 'close': return modal.close();
    case 'menu': target.setAttribute('aria-expanded',$('#nav').classList.toggle('open')); return;
    case 'help':
      return show('Cách đặt làm',`<ol><li><b>Chọn mẫu.</b> Tạo ảnh len bằng AI hoặc chọn từ bộ sưu tập.</li><li><b>Để thợ đấu giá.</b> Gửi kích thước và ghi chú. Nhiều thợ nêu giá, thời gian và điểm mạnh để bạn so sánh.</li><li><b>Đặt làm.</b> Chọn thợ, điền nơi nhận rồi thanh toán khi tiệm mở bán.</li><li><b>Duyệt thành phẩm.</b> Xem ảnh thật trước khi gửi hàng. Xác nhận khi đã nhận hoặc báo vấn đề để tiệm hỗ trợ.</li></ol>${link('tao','Tạo mẫu từ ảnh')}`);
    case 'account':
      if (!info.user && !info.admin) return login(render);
      return show(info.admin?'Quản trị':esc(info.user.name),`<div class="stack">${info.admin?link('admin','Quản trị tiệm'):`
        <p>${info.localAI?'Tạo mẫu miễn phí trên máy này':info.ai?info.user.credits+' lượt tạo ảnh':'Xem mẫu len'}</p>${info.live&&info.ai?btn('packs','Mua thêm lượt'):''}
        ${link('mau','Mẫu của tôi')}${link('don-hang','Đơn hàng','soft')}${link('xuong','Góc thợ','soft')}`}${btn('logout','Đăng xuất','','plain')}</div>`);
    case 'toggle': return login(loginNext,value==='register');
    case 'logout': await api('logout',{}); location.href='/len'; return;
    case 'fav':
      saved = saved.includes(value)?saved.filter(k=>k!==value):[...saved,value];
      target.setAttribute('aria-pressed',saved.includes(value));
      localStorage.setItem('len-hearts',JSON.stringify(saved));
      if (path==='/len/mau') await library();
      return;
    case 'example': return example();
    case 'save-draft': return saveDraft();
    case 'preview': return previewDesign(sample(value));
    case 'own': return previewDesign(main.designs.find(d=>d.id===value));
    case 'sort': bidOrder=value; $('#bids').innerHTML=bidList(selectedOrder); return;
    case 'request': return requestOrder();
    case 'reapply': info.user.maker = null; return orders(true);
    case 'choose': {
      const q = selectedOrder.offers.find(q=>q.id===value);
      return show('Chọn '+esc(q.name),form('choose', `<p>${money(q.price)} · ${q.days} ngày · Chưa gồm phí giao</p><p>Sau khi chọn, các thợ khác không thể ra giá nữa.</p>
        <label>Người nhận, số điện thoại và địa chỉ<textarea name="delivery" required minlength="12" maxlength="350"></textarea></label>
        <small>Thông tin giao hàng chỉ gửi cho thợ khi tiệm đã nhận tiền.${info.local?' Đang chạy thử, hãy nhập dữ liệu giả.':''}</small>`, 'Xác nhận chọn thợ',value));
    }
    case 'act':
      return show(target.textContent, form('confirm',`<p>${value==='cancel'?'Chỉ hủy nếu bạn chưa chuyển khoản. ':''}Xác nhận thao tác trên đơn ${selectedOrder.id}?</p>`,'Xác nhận',value));
    case 'message':
      return show(target.textContent, form('message',notes('Nội dung','','required minlength="3" maxlength="250"'),'Gửi',value));
    case 'reference':
      return show(target.textContent, form('reference',field('Mã giao dịch ngân hàng đã thực hiện','reference','required minlength="3" maxlength="80"')+'<small>Chỉ ghi nhận đối soát. Hệ thống không tự chuyển tiền.</small>','Ghi nhận',value));
    case 'approve': case 'reject':
      await api('review',{uid:value,decision:action==='approve'?'approved':'rejected'}); return adminPage();
    case 'packs':
      if (!info.user) return login(()=>click('packs'));
      return show('Mua lượt tạo ảnh',`<div class="stack">${Object.entries(info.packs).map(([n,p])=>btn('buy',`${n} lượt · ${money(p)}`,n)).join('')}</div>`);
    case 'buy': {
      const before = info.user.credits;
      show('Thanh toán lượt',payment(await api('buy',{count:value})));
      const timer = setInterval(async ()=>{
        if (!modal.open || !$('.pay')) return clearInterval(timer);
        try {
          await refresh();
          if (info.user.credits>before) { clearInterval(timer); modal.close(); notify('Đã nhận lượt tạo ảnh.'); }
        } catch { clearInterval(timer); }
      },8000);
      return;
    }
  }
}
async function submit(f) {
  const data = new FormData(f);
  const obj = Object.fromEntries(data);
  const {name,value} = f.dataset;
  switch(name) {
    case 'auth': {
      const register=value==='yes';
      if (register && obj.password!==obj.again) throw Error('Hai lần nhập mật khẩu chưa giống nhau.');
      const {missing}=await api('auth',{name:obj.name,password:obj.password,register});
      if (missing) throw Error('Chưa có tài khoản tên này. Kiểm tra lại tên hoặc bấm Đăng ký.');
      await refresh(); modal.close();
      return loginNext();
    }
    case 'generate': {
      if (isChibi()) return buildChibi(obj);
      if (info.localAI) return buildDraft(obj,data);
      if (!info.ai) return $('.stage').scrollIntoView({behavior:'smooth'});
      if (!obj.image?.size) throw Error('Hãy chọn một bức ảnh.');
      if (!info.user) return login(()=>f.requestSubmit());
      if (!info.user.credits && info.live) return click('packs');
      f.querySelector('[type=submit]').textContent = 'Đang móc mẫu…';
      const result = await api('designs',data);
      await refresh();
      previewDesign(result);
      f.querySelector('small').textContent='Bạn còn '+info.user.credits+' lượt.';
      return;
    }
    case 'order': {
      const row = await api('orders',{...obj,design:design.id});
      location.href='/len/don/'+row.id; return;
    }
    case 'apply': await api('apply',obj); await refresh(); return orders(true);
    case 'choose': return change('choose',{...obj,quote:value});
    case 'quote': case 'ship': case 'chat': return change(name,obj);
    case 'proof': return change(name,data);
    case 'message': case 'reference': case 'confirm': return change(value,obj);
  }
}
function failure(err, f) {
  const box = (f?.isConnected && f.querySelector('.error')) || (modal.open && $('#dialog-error'));
  if (box) { box.hidden = false; box.textContent = err.message; }
  else notify(err.message);
}
document.addEventListener('click', async e=>{
  const b = e.target.closest('[data-do]');
  if (!b || b.disabled) return;
  b.disabled = true;
  try { await click(b.dataset.do,b.dataset.value,b); }
  catch(err) { failure(err); }
  finally { b.disabled = b.dataset.do==='example' && $('#working')?.hidden===false; }
});
document.addEventListener('submit', async e=>{
  e.preventDefault();
  const f = e.target;
  const b = f.querySelector('[type=submit]');
  if (b.disabled) return;
  const label = b.innerHTML;
  b.disabled = true;
  f.querySelector('.error').hidden = true;
  try { await submit(f); }
  catch(err) { failure(err,f); }
  finally { b.disabled = false; b.innerHTML = label; }
});
$('.workshop').insertAdjacentHTML('afterbegin',icon('shop'));
refresh().then(render).catch(err=>main.innerHTML=empty(esc(err.message),link('','Về trang chủ')));
