import { processVideoBuffer, probeMediaBuffer, buildAtempoChain } from '../../utils/media-handler.js';
import { clamp } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 45,
  name: 'speedvideo',
  category: 'video',
  description: 'Mengatur kecepatan pemutaran video (0.25x s/d 4x)',
  usage: 'speedvideo <0.25-4.0, default 1.5> (reply video)',
  aliases: ['vspeed'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || media.kind !== 'video') {
      throw validationError(`Kirim atau reply video dengan \`${ctx.prefix}speedvideo 1.5\`.`);
    }
    const speed = clamp(ctx.args[0] || 1.5, 0.25, 4.0, 1.5);
    const probe = await probeMediaBuffer(media.buffer, '.mp4').catch(() => ({}));
    const hasAudio = (probe.streams || []).some((s) => s.codec_type === 'audio');
    const pts = (1 / speed).toFixed(4);
    const args = hasAudio
      ? ['-filter_complex', `[0:v]setpts=${pts}*PTS[v];[0:a]${buildAtempoChain(speed)}[a]`, '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-c:a', 'aac', '-movflags', '+faststart']
      : ['-vf', `setpts=${pts}*PTS`, '-c:v', 'libx264', '-preset', 'veryfast', '-an', '-movflags', '+faststart'];
    const out = await processVideoBuffer(media.buffer, { ext: '.mp4', outputExt: '.mp4', ffmpegArgs: args });
    await ctx.sendMedia({ video: out, mimetype: 'video/mp4', caption: `✅ Kecepatan video diatur ke ${speed}x.` });
    return { speed, sizeBytes: out.length, buffer: out };
  },
};
