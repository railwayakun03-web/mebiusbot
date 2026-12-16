import { imageToSticker, videoToAnimatedSticker } from '../../utils/media-handler.js';
import { settingsRepo } from '../../database/repositories.js';
import { validationError } from '../../bot/error-handler.js';

export async function runStickerConversion(ctx) {
  const media = await ctx.downloadMedia(ctx);
  if (!media) {
    throw validationError(`Kirim atau reply gambar/video pendek (maks 8 detik) dengan caption \`${ctx.prefix}${ctx.command}\`.`);
  }
  const [customPack, customAuthor] = ctx.rawArgs ? ctx.rawArgs.split('|').map((s) => s.trim()) : [];
  const packname = customPack || settingsRepo.get('sticker_packname', 'MEBIUS Bot');
  const author = customAuthor || settingsRepo.get('sticker_author', 'BimzOfficial');

  let webpBuf;
  if (media.kind === 'image' || media.kind === 'sticker') {
    webpBuf = await imageToSticker(media.buffer, { packname, author });
  } else if (media.kind === 'video') {
    webpBuf = await videoToAnimatedSticker(media.buffer, { packname, author, ext: '.mp4' });
  } else {
    throw validationError('Format media harus berupa gambar, GIF, atau video pendek.');
  }

  await ctx.sendMedia({ sticker: webpBuf });
  return { sizeBytes: webpBuf.length, packname, author, mime: 'image/webp', buffer: webpBuf };
}

export default {
  order: 11,
  name: 'sticker',
  category: 'sticker',
  description: 'Mengubah gambar atau video pendek menjadi sticker WebP',
  usage: 'sticker [pack | author]',
  aliases: ['stiker'],
  requiresMedia: true,
  execute: runStickerConversion,
};
