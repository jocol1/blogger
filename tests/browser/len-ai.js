(async (page) => {
  // Exercise the six angles, retry and redraw without invoking the GPU or an external API.
  const assert = require('node:assert/strict');
  let images = 0, submitted;
  const views = [];
  await page.route('**/api/len/info', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...await response.json(), localAI: true,
      expressions:['Theo ảnh','Cười tít mắt','Mắt long lanh','Nháy mắt'] } });
  });
  await page.route('**/api/len/preview', async route => {
    images++;
    submitted = route.request().postDataBuffer().toString('utf8');
    await route.fulfill({ path:'public/len/view-front.webp', contentType:'image/webp' });
  });
  await page.route('**/api/len/view', async route => {
    const view = /name="view"\r\n\r\n(\w+)/.exec(route.request().postDataBuffer().toString('latin1'))[1];
    views.push(view);
    if (views.length === 2) return route.fulfill({ status:503, json:{error:'Thử lại'} });
    await route.fulfill({ path:view === 'sides' ? 'tests/browser/len-sides.webp' : `public/len/view-${view}.webp`, contentType:'image/webp' });
  });
  await page.goto('http://localhost:3617/len/tao');
  const shot = page.locator('#shot');
  const angle = () => page.locator('.stage output').innerText();
  await shot.waitFor();
  assert.equal(await page.locator('[name=renderMode]').inputValue(),'ai');
  assert.equal(await page.locator('.stage canvas').isVisible(),false);
  const seen = [];
  await page.locator('#views').focus();
  for (let i=0;i<6;i++) { seen.push(await angle()); await page.keyboard.press('ArrowRight'); }
  assert.deepEqual(seen,['Mặt trước','Bên trái','Mặt sau','Bên phải','Phía trên','Phía dưới']);
  assert.equal(await angle(),'Mặt trước');
  const face = page.locator('[name=expression]');
  const create = page.locator('#generator [type=submit]');
  assert.ok(await create.isDisabled());
  await page.locator('[data-do=example]').click();
  await page.locator('#original:visible').waitFor();
  await page.locator('[name=renderMode]').selectOption('chibi');
  assert.ok(await face.isHidden());
  await page.locator('#palette:visible').waitFor();
  await page.locator('.stage canvas:visible').waitFor();
  assert.equal(await shot.isVisible(),false);
  await page.locator('[name=renderMode]').selectOption('ai');
  await shot.waitFor();
  assert.equal(await page.locator('.stage canvas').isVisible(),false);
  await page.locator('input[type=file]').setInputFiles('public/len/photo.webp');
  await page.locator('[name=kind]').selectOption('Thú cưng');
  await face.selectOption('Cười tít mắt');
  await page.locator('#generator label').filter({hasText:'20 cm'}).click();
  await page.locator('[name=note]').fill('Mắt cười, má hồng');
  assert.equal(images,0);
  await create.click();
  const redraw = page.locator('#redraw');
  await redraw.waitFor();
  for(const value of ['photo.webp','Thú cưng','Cười tít mắt','name="size"\r\n\r\n20','Mắt cười, má hồng']){
    assert.ok(submitted.includes(value),value);
  }
  assert.equal(await redraw.innerText(),'Vẽ tiếp các góc còn thiếu');
  assert.equal(await page.locator('[data-shot]:enabled').count(),4);
  assert.equal(await page.locator('#result-actions').isVisible(),false);
  await redraw.click();
  await page.locator('#result-actions:visible').waitFor();
  assert.equal(images,1);
  assert.deepEqual(views,['sides','top','top','bottom']);
  const sheet = await page.locator('#download-result').evaluate(async a=>{
    const image = Object.assign(new Image(),{src:a.href});
    await image.decode();
    return [image.naturalWidth,image.naturalHeight];
  });
  assert.deepEqual(sheet,[1536,1024]);
  await page.locator('[data-shot=back]').click();
  assert.equal(await angle(),'Mặt sau');
  const before = await shot.getAttribute('src');
  await redraw.click();
  await page.waitForFunction(old=>document.querySelector('#shot').src!==old,before);
  await page.locator('#result-actions:visible').waitFor();
  assert.equal(views.at(-1),'sides');
  assert.equal(await angle(),'Mặt sau');
  await shot.scrollIntoViewIfNeeded();
  const box = await shot.boundingBox();
  await page.mouse.move(box.x+box.width*.7,box.y+box.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x+box.width*.7-90,box.y+box.height/2,{steps:6});
  await page.mouse.up();
  assert.equal(await angle(),'Bên phải');
  await page.locator('.drop input').setInputFiles('public/len/cat.webp');
  assert.equal(await page.locator('#result-actions').isVisible(),false);
  assert.equal(await page.locator('[name=note]').inputValue(),'Mắt cười, má hồng');
  assert.ok(await create.isEnabled());
  return 'Six angles, retry, redraw, contact sheet';
})
