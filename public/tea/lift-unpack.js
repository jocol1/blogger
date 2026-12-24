// Runs beside the page: turns a downloaded picture into finished pixels, so that the page never stops to do it in the
// middle of a frame. One at a time and in the order asked, or a phone would try to unpack a whole corridor at once.
let last = Promise.resolve();
self.onmessage = ({ data: { id, blob, scale } }) => {
  last = last.then(async () => {
    try {
      const raw = await createImageBitmap(blob), width = Math.round(raw.width * scale), height = Math.round(raw.height * scale);
      // Drawn here, in plain memory: a bitmap straight from a file is only unpacked when it is first shown, which is too late.
      const canvas = new OffscreenCanvas(width, height), pen = canvas.getContext('2d', { willReadFrequently: true });
      pen.imageSmoothingQuality = 'medium'; pen.drawImage(raw, 0, 0, width, height); raw.close();
      const source = canvas.transferToImageBitmap();
      self.postMessage({ id, source }, [source]);
    } catch { self.postMessage({ id, source: null }); }
  });
};
