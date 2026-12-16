import sharp from 'sharp';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 17,
  name: 'crop',
  category: 'sticker',
  description: 'Memotong gambar (rasio square/16:9/4:5 atau piksel)',
  usage: 'crop [1:1|16:9|9:16|4:5|WxH]',
  aliases: [],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || (media.kind !== 'image' && media.kind !== 'sticker')) {
      throw validationError(`Kirim atau reply gambar dengan \`${ctx.prefix}crop 1:1\`.`);
    }
    const meta = await sharp(media.buffer).metadata();
    const origW = meta.width || 512;
    const origH = meta.height || 512;
    const spec = (ctx.args[0] || '1:1').toLowerCase();

    let targetW = Math.min(origW, origH);
    let targetH = targetW;

    if (/^\d+:\d+$/.test(spec)) {
      const [rw, rh] = spec.split(':').map(Number);
      if (!rw || !rh) throw validationError('Rasio tidak valid.');
      const targetRatio = rw / rh;
      const origRatio = origW / origH;
      if (origRatio > targetRatio) {
        targetH = origH;
        targetW = Math.max(1, Math.round(origH * targetRatio));
      } else {
        targetW = origW;
        targetH = Math.max(1, Math.round(origW / targetRatio));
      }
    } else if (/^\d+x\d+$/.test(spec)) {
      const [w, h] = spec.split('x').map(Number);
      targetW = Math.max(16, Math.min(origW, w));
      targetH = Math.max(16, Math.min(origH, h));
    } else {
      throw validationError('Format tidak valid. Gunakan contoh: `1:1`, `16:9`, `4:5`, atau `500x500`.');
    }

    const left = Math.floor((origW - targetW) / 2);
    const top = Math.floor((origH - targetH) / 2);
    const outBuf = await sharp(media.buffer).extract({ left, top, width: targetW, height: targetH }).png().toBuffer();
    await ctx.sendMedia({ image: outBuf, caption: `✂️ Gambar dipotong ke ${targetW}×${targetH}px (${spec}).` });
    return { width: targetW, height: targetH, sizeBytes: outBuf.length, mime: 'image/png', buffer: outBuf };
  },
};
