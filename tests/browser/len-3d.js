(async (page) => {
  // The default chibi workflow must run locally even without AI services.
  await page.goto('http://localhost:3617/len/tao');
  const requests = [];
  page.on('request', req => {
    if (req.method() === 'POST' && req.url().includes('/api/len/')) requests.push(req.url());
  });
  const method=page.locator('[name=renderMode]');
  if(await method.count())await method.selectOption('chibi');
  await page.locator('#glb:visible').waitFor();
  const create=page.locator('#generator [type=submit]');
  const initial=await page.locator('#glb').getAttribute('href');
  await page.locator('[data-do=example]').click();
  await page.locator('#palette:visible').waitFor();
  const hair = page.locator('#palette [data-key=long]');
  if (!await hair.isChecked() || !await page.locator('#palette [data-key=hat]').isChecked())
    throw Error('Expected long hair and a hat from the example portrait');
  if (initial !== await page.locator('#glb').getAttribute('href')) throw Error('Example generated without submit');
  await create.click();
  await page.locator('#result-actions:visible').waitFor();
  if ((await page.locator('#model-note').innerText()).includes('Chưa nhận ra'))
    throw Error('No face found in the sample portrait');
  const first = await page.locator('#glb').getAttribute('href');
  await hair.uncheck();
  if (first !== await page.locator('#glb').getAttribute('href')) throw Error('Hair change auto-generated a model');
  await create.click();
  await page.locator('#result-actions:visible').waitFor();
  if (first === await page.locator('#glb').getAttribute('href')) throw Error('Hair change did not rebuild the GLB');
  if (requests.length) throw Error('Chibi generation submitted data to server');
  const canvas = page.locator('.stage canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  const angle = () => page.locator('.stage output').innerText();
  await page.mouse.move(box.x + box.width * .35, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .65, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  if (await angle() === '0°') throw Error('Dragging did not rotate the model');
  await page.locator('[data-view=reset]').click();
  for (let i=1; i<=8; i++) {
    await page.locator('[data-view=next]').click();
    if (await angle() !== (45*i % 360)+'°') throw Error('Incorrect orbit angle');
  }
  // A flat illustration with no photographic face, using a different palette.
  const art=await page.evaluate(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=200;
    canvas.height=300;
    const c=canvas.getContext('2d');
    function patch(color,x,y,w,h){
      c.fillStyle=color;
      c.fillRect(x,y,w,h);
    }
    patch('#fffaf0',0,0,200,300);
    patch('#28bf7a',35,10,130,10);
    patch('#782cce',63,38,74,57);
    patch('#f5b78d',70,95,60,45);
    patch('#ba2338',69,140,62,56);
    patch('#214977',84,196,25,94);
    patch('#214977',100,196,78,15);
    return canvas.toDataURL().split(',')[1];
  });
  await page.selectOption('[name=kind]','Búp bê');
  await page.locator('#generator button:enabled').waitFor();
  await page.locator('.drop input').setInputFiles({name:'art.png',mimeType:'image/png',buffer:Buffer.from(art,'base64')});
  await page.locator('#palette:visible').waitFor();
  for(const key of ['toon','hat','rotor','kick']){
    if(!await page.locator(`[data-key=${key}]`).isChecked())throw Error('Missing '+key);
  }
  await create.click();
  await page.locator('#model-note a').waitFor();
  const preview=await page.locator('#model-note a').getAttribute('href');
  const shirt=await page.locator('[data-key=shirt]').inputValue();
  if(!shirt.startsWith('#b'))throw Error('Wrong illustration shirt color');
  await page.goto('http://localhost:3617/len/tao'+preview);
  await page.reload();
  await page.locator('#result-actions:visible').waitFor();
  if((await page.locator('[data-key=shirt]').inputValue())!==shirt)throw Error('Lost shirt color on preview');
  if(requests.length)throw Error('Artwork sent to server');
  return '360°';
})
