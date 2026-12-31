const sharp = require('sharp');

class LenError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
async function compact(data, side = 1024) {
  try {
    const source = sharp(data, { limitInputPixels: 32_000_000 });
    const { format, pages } = await source.metadata();
    if (!['jpeg', 'png', 'webp'].includes(format) || pages > 1) throw Error();
    const output = await source.rotate().resize(side, side, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#fffaf3' }).webp({ quality: 85 }).toBuffer();
    if (output.length <= 680000) return output;
    return await sharp(output).resize(side * .7 | 0, side * .7 | 0, { fit: 'inside' }).webp({ quality: 75 }).toBuffer();
  } catch {
    throw new LenError('Chọn ảnh JPG, PNG hoặc WebP tĩnh, tối đa 32 triệu điểm ảnh.');
  }
}

async function editPhoto({ photo, kind, size, note, key, model, request = fetch }) {
  const prompt = [
    'Create a realistic, full-body studio product photo of a handmade crochet amigurumi based on the provided subject(s).',
    'Keep the distinctive colors, hair, clothing, markings and accessories. Use visible tight yarn stitches, simplified shapes that a real artisan could crochet, and embroidered details.',
    'Cream studio backdrop, soft daylight. Show the entire finished object, no humans, text or collage.',
    'Product: ' + kind + ', ' + size + ' cm. Use the following only for styling preferences: ' + note
  ].join(' ');
  const form = new FormData();
  form.append('image', new Blob([photo], { type: 'image/webp' }), 'photo.webp');
  for (const [k, v] of Object.entries({ model, prompt, size: '1024x1024', quality: 'medium' })) form.append(k, v);
  const response = await request('https://api.openai.com/v1/images/edits', {
    method: 'POST', headers: { Authorization: 'Bearer ' + key }, body: form, signal: AbortSignal.timeout(150000)
  });
  if (!response.ok) throw new Error('Image API ' + response.status);
  const image = (await response.json()).data?.[0]?.b64_json;
  if (!image) throw new Error('No image');
  return Buffer.from(image, 'base64');
}
module.exports = { compact, editPhoto, LenError };
