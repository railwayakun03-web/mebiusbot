import { processVideoBuffer } from '../../utils/media-handler.js';
import { formatBytes } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 41,
  name: 'compress',
  category: 'video',
  description: 'Mengompres ukuran video ke H.264/AAC MP4 yang lebih ringan',
  usage: 'compress [low|medium|high] (reply video)',
  aliases: ['compressvideo'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || media.kind !== 'video') {
      throw validationError(`Kirim atau reply video dengan \`${ctx.prefix}compress [low|medium|high]\`.`);
    }
    const mode = (ctx.args[0] || 'medium').toLowerCase();
    const crf = mode === 'high' ? 34 : mode === 'low' ? 24 : 29;
    const out = await processVideoBuffer(media.buffer, {
      ext: '.mp4',
      outputExt: '.mp4',
      ffmpegArgs: [
        '-vf', "scale='min(720,iw)':-2",
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf),
        '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart',
      ],
    });
    const ratio = media.buffer.length ? Math.round((1 - out.length / media.buffer.length) * 100) : 0;
    await ctx.sendMedia({
      video: out,
      mimetype: 'video/mp4',
      caption: `✅ Video dikompres (${formatBytes(media.buffer.length)} → ${formatBytes(out.length)}, hemat ${ratio}%).`,
    });
    return { originalBytes: media.buffer.length, outputBytes: out.length, crf, buffer: out };
  },
};
