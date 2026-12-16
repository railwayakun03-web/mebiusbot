import { processVideoBuffer } from '../../utils/media-handler.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 43,
  name: 'mp4',
  category: 'video',
  description: 'Mengonversi video/GIF/dokumen video ke format MP4 standar',
  usage: 'mp4 (reply video/document)',
  aliases: ['tomp4'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['video', 'document'].includes(media.kind)) {
      throw validationError(`Reply file video/GIF dengan \`${ctx.prefix}mp4\`.`);
    }
    const out = await processVideoBuffer(media.buffer, {
      ext: media.ext || '.mp4',
      outputExt: '.mp4',
      ffmpegArgs: [
        '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2',
        '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart',
      ],
    });
    await ctx.sendMedia({ video: out, mimetype: 'video/mp4', caption: '✅ Berhasil dikonversi ke MP4 (H.264/AAC).' });
    return { sizeBytes: out.length, mime: 'video/mp4', buffer: out };
  },
};
