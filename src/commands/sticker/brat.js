import { generateBratSticker } from '../../utils/media-handler.js';

export default {
  order: 121,
  name: 'brat',
  category: 'sticker',
  description: 'Membuat stiker Brat latar putih tulisan hitam tebal (WebP 512×512 tanpa watermark)',
  usage: 'brat <teks>',
  aliases: ['bratstiker', 'bratsticker'],
  cooldownMs: 3000,
  async execute(ctx) {
    const text = (ctx.rawArgs || ctx.quotedText || '').trim();
    if (!text) {
      await ctx.reply(
        `Ketik teks untuk stiker Brat.\nContoh: *${ctx.prefix}brat halo semua*`
      );
      return { waitingText: true };
    }
    const stickerBuf = await generateBratSticker(text);
    if (ctx.source === 'test') {
      await ctx.reply(`[BRAT OK] WebP ${stickerBuf.length} bytes dibuat untuk: "${text.slice(0, 60)}"`);
      return { sizeBytes: stickerBuf.length, format: 'webp', text };
    }
    await ctx.sendMedia({ sticker: stickerBuf });
    return { sizeBytes: stickerBuf.length, format: 'webp' };
  },
};
