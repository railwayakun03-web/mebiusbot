import { processVideoBuffer, probeMediaBuffer } from '../../utils/media-handler.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 46,
  name: 'reversevideo',
  category: 'video',
  description: 'Membalik urutan pemutaran video dan audio',
  usage: 'reversevideo (reply video pendek)',
  aliases: ['vreverse'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || media.kind !== 'video') {
      throw validationError(`Kirim atau reply video pendek (disarankan ≤15s) dengan \`${ctx.prefix}reversevideo\`.`);
    }
    const probe = await probeMediaBuffer(media.buffer, '.mp4').catch(() => ({}));
    const duration = Number(probe?.format?.duration || 0);
    if (duration > 20) {
      throw validationError(`Durasi video ${duration.toFixed(1)}s terlalu panjang untuk reverse (maks 20s agar RAM server aman).`);
    }
    const hasAudio = (probe.streams || []).some((s) => s.codec_type === 'audio');
    const args = hasAudio
      ? ['-vf', 'reverse', '-af', 'areverse', '-c:v', 'libx264', '-preset', 'veryfast', '-c:a', 'aac', '-movflags', '+faststart']
      : ['-vf', 'reverse', '-c:v', 'libx264', '-preset', 'veryfast', '-an', '-movflags', '+faststart'];
    const out = await processVideoBuffer(media.buffer, { ext: '.mp4', outputExt: '.mp4', ffmpegArgs: args });
    await ctx.sendMedia({ video: out, mimetype: 'video/mp4', caption: '⏪ Video berhasil dibalik.' });
    return { sizeBytes: out.length, buffer: out };
  },
};
