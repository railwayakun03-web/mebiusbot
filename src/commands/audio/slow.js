import { processAudioBuffer, buildAtempoChain } from '../../utils/media-handler.js';
import { clamp } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 26,
  name: 'slow',
  category: 'audio',
  description: 'Memperlambat kecepatan audio',
  usage: 'slow [0.4-0.95, default 0.8] (reply audio)',
  aliases: ['slowmoaudio'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['audio', 'video'].includes(media.kind)) {
      throw validationError(`Reply audio/video dengan \`${ctx.prefix}slow [faktor]\`.`);
    }
    const factor = clamp(ctx.args[0] || 0.8, 0.4, 0.95, 0.8);
    const outBuf = await processAudioBuffer(media.buffer, {
      ext: media.kind === 'video' ? '.mp4' : '.ogg',
      outputExt: '.mp3',
      ffmpegArgs: ['-vn', '-af', buildAtempoChain(factor), '-c:a', 'libmp3lame', '-b:a', '192k'],
    });
    await ctx.sendMedia({ audio: outBuf, mimetype: 'audio/mpeg' });
    return { factor, sizeBytes: outBuf.length, buffer: outBuf };
  },
};
