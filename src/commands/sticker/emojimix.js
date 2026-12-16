import { imageToSticker } from '../../utils/media-handler.js';
import { validationError } from '../../bot/error-handler.js';
import { config } from '../../config.js';

export default {
  order: 18,
  name: 'emojimix',
  category: 'sticker',
  description: 'Menggabungkan dua emoji menjadi sticker via Google Emoji Kitchen',
  usage: 'emojimix 😀+🔥',
  aliases: ['mix'],
  async execute(ctx) {
    const raw = ctx.rawArgs.trim();
    const parts = raw.includes('+') ? raw.split('+') : raw.split(/\s+/);
    const e1 = parts[0]?.trim();
    const e2 = parts[1]?.trim();
    if (!e1 || !e2) {
      throw validationError(`Masukkan 2 emoji dipisahkan tanda +.\nContoh: \`${ctx.prefix}emojimix 😂+🔥\``);
    }

    const url = `https://emojik.vercel.app/s/${encodeURIComponent(e1)}_${encodeURIComponent(e2)}?size=512`;
    const res = await fetch(url, { signal: AbortSignal.timeout(config.downloadTimeoutMs) });
    if (!res.ok) {
      throw new Error(`Kombinasi ${e1} + ${e2} tidak tersedia di Emoji Kitchen (HTTP ${res.status}). Coba pasangan emoji populer lain.`);
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) {
      throw new Error('Respons layanan Emoji Kitchen bukan gambar yang valid.');
    }
    const imgBuf = Buffer.from(await res.arrayBuffer());
    const stickerBuf = await imageToSticker(imgBuf, { packname: 'MEBIUS EmojiMix', author: 'BimzOfficial' });
    await ctx.sendMedia({ sticker: stickerBuf });
    return { sizeBytes: stickerBuf.length, mime: 'image/webp', buffer: stickerBuf };
  },
};
