const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const sharp = require('sharp');
const { LenError } = require('./images');
const execute = promisify(execFile);
const root = process.env.LEN_ENGINE_DIR ? path.resolve(process.env.LEN_ENGINE_DIR) : path.resolve(__dirname, '../../engine/len');
const cli = path.join(root,'bin','sd-cli.exe');
const weights = ['klein.gguf','qwen.gguf','vae.safetensors'].map(name=>path.join(root,name));
const installed = () => process.platform === 'win32' && [cli,...weights].every(p=>fs.existsSync(p));
const products = {
  'Búp bê':'one full-body chibi crochet doll of the same character. Recreate the headwear, hairstyle, clothing, shoes and accessories in matching colors. Preserve the pose. A human doll has exactly two arms, two legs and two feet, each in its original position',
  'Người và thú cưng':'exactly one human doll on the left hugging one pet animal on the right. The person keeps a human face, the pet keeps its animal face. Keep the original composition and pose',
  'Búp bê đôi':'a matching pair of two full-body amigurumi dolls standing together',
  'Thú cưng':'this exact animal as a crochet plush. Keep its species, pose and ear shape. Carefully reproduce the original fur colors and all distinctive stripes or spots across the forehead, cheeks, body, legs and tail in contrasting yarn',
  'Móc khóa':'a miniature full-body crochet bag charm of the same character. Keep its head, body, arms, legs, clothing, headwear with everything attached to it, and accessories in matching colors. Everything that sits on top of the headwear stays in place, and a small plain round loop of gold metal is fastened next to it for hanging'
};
const expressions = {
  'Theo ảnh':'Preserve the expression, direction of gaze and mouth shape from the reference, simplified into charming embroidery.',
  'Cười tít mắt':'Both eyes are closed happy upward crescent stitches, with a joyful curved smile and rosy cheeks.',
  'Mắt long lanh':'Bright dark round safety eyes with tiny white catchlights, a gentle stitched smile and soft pink cheeks.',
  'Nháy mắt':'Playful wink, one embroidered eye closed in an arc, the other eye open with a tiny catchlight, a cheerful smile.'
};

function dollPrompt({kind, size, note = '', expression = 'Theo ảnh'}) {
  if (!Object.hasOwn(expressions, expression)) throw new LenError('Hãy chọn nét mặt trong danh sách.');
  const style = note.replace(/[<>\x00-\x1f]/g,' ').trim();
  return [
    'Turn the same subject into handmade amigurumi. Make ' + products[kind] + '.',
    expressions[expression],
    style ? 'Priority details from the maker: ' + style + '.' : '',
    'Match the original colors, markings and gesture. A charming round chibi head with a tiny stitched mouth. Everything is crocheted, including the face. Short plump limbs, tidy rows of fine stitches.',
    'One centered studio product photo of the entire ' + size + ' cm toy, clear margins on all sides, soft even light, plain light gray background without props or text.'
  ].filter(Boolean).join(' ');
}
// The side and the back share one picture. Drawn separately they disagree about hems, seams and colors.
const subjects = {
  'Móc khóa':['toy with its small round gold metal loop on top, visible in every photo','the toy'],
  'Búp bê đôi':['pair of toys, always both together and complete','the pair'],
  'Người và thú cưng':['scene with exactly one person and exactly one pet, always together','the person and the pet']
};
// Pose words leak into the picture, so a long low animal is only described as one when the photo shows it.
function viewPrompt(view, kind, low) {
  const [subject, name] = subjects[kind] || ['toy','the toy'];
  const same = ' It is the same ' + subject + ' with the same yarn colors, markings, clothes and accessories. Add nothing new. ';
  const light = 'soft even light, plain light gray background.';
  if (view === 'sides') return 'A turnaround sheet of this exact crocheted ' + subject + ': two photos of the same single subject in one wide picture, side by side with a wide gap, at the same scale and height. On the left, ' + name + ' in side profile facing left. On the right, ' + name + ' seen from ' +
    (low ? 'behind at an angle, the rear close to the camera, the long low body on the ground, the head pointing away' : 'directly behind') + ', no face. ' +
    'Every edge, seam, hem and color border has the same shape and height in both photos and matches the reference photo. Same pose.' + same + 'No lines, no text, ' + light;
  if (view === 'top' && low) return 'Photo of this crocheted animal toy lying stretched out on the floor, taken from the ceiling looking straight down. The crown of the head, the long back and the tail are visible from above. The face cannot be seen.' + same + 'Everything in frame, ' + light;
  if (view === 'top') return 'High-angle photo of this crocheted ' + subject + ', taken from above and slightly behind, looking down at the crown of the head, the shoulders and the back. The face cannot be seen.' + same + 'Everything in frame, ' + light;
  return (kind === 'Thú cưng'
    ? 'Photo of the underside of this crocheted animal toy. The toy is lying on its back with its paws up and the camera looks straight down at its belly, its chest and the pads of its paws.'
    : 'Photo of the underside of this crocheted ' + subject + '. It is lying on its back and the camera is at its feet, so the soles are large in the foreground and the body is foreshortened behind them.') + same + 'Everything in frame, ' + light;
}
// Two figures melt together on a shared sheet, so groups are drawn one side at a time.
const groups = {
  'Người và thú cưng':['scene','the person and the pet together',"The back of the person's head and body and the back of the pet are visible, no faces.",'It is the same scene with exactly one person and exactly one pet, and the pet stays an animal'],
  'Búp bê đôi':['pair','both of them together','They are still side by side and touching. Two backs of heads and two backs are visible, no faces.','It is the same pair of toys, both complete']
};
function groupPrompts(kind) {
  const [subject, both, behind, same] = groups[kind];
  const around = side => `Walk a quarter of the way around this crocheted ${subject} and photograph ${both} from their ${side} side at an angle.`;
  return [around('left'), `Walk around this crocheted ${subject} and photograph ${both} from directly behind. ${behind}`, around('right')]
    .map(camera => `${camera} Only the camera moves. ${same}: same pose, same yarn colors, same markings, same clothes and accessories, same proportions and size. Keep everything that is there and add nothing new. Everything in frame, soft even light, plain light gray background.`);
}
const viewSizes = { sides:[1024,512], top:[512,512], bottom:[512,512] };
let active = false;

// Only paths and constant options enter argv. The customer's note stays in the prompt file.
const draw = (input, text, output, [width, height] = [640,640]) => execute(cli, [
  '--diffusion-model',weights[0], '--llm',weights[1], '--vae',weights[2],
  '-r',input,'--prompt-file',text,'-o',output,'-W',String(width),'-H',String(height),
  '--cfg-scale','1','--sampling-method','euler','--steps','4','-s','-1',
  '--offload-to-cpu','--max-vram','3.8','--mmap','--attn-type','off,diffusion=flash','-t','8'
],{cwd:path.dirname(output), windowsHide:true, timeout:480000, maxBuffer:2*1024*1024});

async function job(photo, prompt, size) {
  if (active) throw new LenError('Máy đang tạo một mẫu khác. Bạn thử lại sau một lát nhé.', 429);
  active = true;
  let dir;
  try {
    dir = await fs.promises.mkdtemp(path.join(root, 'job-'));
    const input = path.join(dir,'input.png');
    const output = path.join(dir,'output.png');
    const text = path.join(dir,'prompt.txt');
    await sharp(photo).resize(640,640,{fit:'inside'}).png().toFile(input);
    await fs.promises.writeFile(text,prompt);
    await draw(input,text,output,size);
    return await fs.promises.readFile(output);
  } finally {
    try {
      if (dir) await fs.promises.rm(dir, {recursive:true,force:true,maxRetries:3});
    } finally {
      active = false;
    }
  }
}
const renderLocal = async ({ photo, ...options }) => job(photo, dollPrompt(options));

// Cut the pair where the columns are plainest and pad both to a square. The far side is the near one mirrored:
// asked for both, the model often draws them facing the same way.
async function splitRow(row) {
  const { data, info:{ width, height } } = await sharp(row).greyscale().raw().toBuffer({ resolveWithObject:true });
  const busy = x => {
    let sum = 0;
    for (let y = 1; y < height; y++) sum += Math.max(0, Math.abs(data[y*width+x] - data[(y-1)*width+x]) - 3);
    return sum;
  };
  // The model may change the backdrop between photos. Such an edge runs through most rows.
  const edge = x => {
    const steps = [];
    for (let y = 0; y < height; y += 4) steps.push(data[y*width+x+3] - data[y*width+x-3]);
    return Math.abs(steps.sort((a,b) => a-b)[steps.length >> 1]);
  };
  const gap = middle => {
    const reach = Math.round(width * .09);
    let border = middle;
    for (let x = middle-reach; x <= middle+reach; x++) if (edge(x) > edge(border)) border = x;
    if (edge(border) >= 3) return border;
    let best = middle, score = Infinity;
    for (let x = middle-reach; x <= middle+reach; x++) {
      let value = Math.abs(x-middle) * .05;
      for (let i = -4; i <= 4; i++) value += busy(x+i);
      if (value < score) { score = value; best = x; }
    }
    return best;
  };
  const cuts = [0, gap(width >> 1), width];
  const [side, back] = await Promise.all([0,1].map(async i => {
    // A few pixels less on both sides, in case the model drew a divider.
    const left = cuts[i] + 5, wide = cuts[i+1] - cuts[i] - 10, pad = Math.max(0, height - wide);
    const piece = await sharp(row).extract({ left, top:0, width:wide, height })
      .extend({ left:pad >> 1, right:pad - (pad >> 1), extendWith:'copy' }).png().toBuffer();
    return sharp(piece).resize(height, height, { fit:'contain', background:'#d3d4d8' }).png().toBuffer();
  }));
  return joinRow([side, back, await sharp(side).flop().png().toBuffer()]);
}
const joinRow = pieces => sharp({ create:{ width:1536, height:512, channels:3, background:'#d3d4d8' } })
  .composite(pieces.map((input, i) => ({ input, left:i*512, top:0 }))).webp({ quality:90 }).toBuffer();
async function renderView({ photo, kind, view }) {
  if (!Object.hasOwn(viewSizes, view)) throw new LenError('Góc nhìn không hợp lệ.');
  if (view === 'sides' && Object.hasOwn(groups, kind)) {
    const pieces = [];
    for (const prompt of groupPrompts(kind)) pieces.push(await job(photo, prompt, [512,512]));
    return joinRow(pieces);
  }
  const { info } = await sharp(photo).trim({ threshold:40 }).toBuffer({ resolveWithObject:true });
  const low = kind === 'Thú cưng' && info.width > info.height * 1.2;
  const image = await job(photo, viewPrompt(view, kind, low), viewSizes[view]);
  return view === 'sides' ? splitRow(image) : sharp(image).webp({ quality:90 }).toBuffer();
}
module.exports = { installed, renderLocal, renderView, dollPrompt, viewPrompt, groupPrompts, splitRow, viewNames:Object.keys(viewSizes), expressionNames:Object.keys(expressions) };
