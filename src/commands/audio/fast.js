import { processAudioBuffer, buildAtempoChain } from '../../utils/media-handler.js';
import { clamp } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 27,
  name: 'fast',
  category: 'audio',
  description: 'Mempercepat kecepatan audio',
  usage: 'fast [1.05-3.0, default 1.35] (reply audio)',
  aliases: ['speedaudio'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['audio', 'video'].includes(media.kind)) {
      throw validationError(`Reply audio/video dengan \`${ctx.prefix}fast [faktor]\`.`);
    }
    const factor = clamp(ctx.args[0] || 1.35, 1.05, 3.0, 1.35);
    const outBuf = await processAudioBuffer(media.buffer, {
      ext: media.kind === 'video' ? '.mp4' : '.ogg',
      outputExt: '.mp3',
      ffmpegArgs: ['-vn', '-af', buildAtempoChain(factor), '-c:a', 'libmp3lame', '-b:a', '192k'],
    });
    await ctx.sendMedia({ audio: outBuf, mimetype: 'audio/mpeg' });
    return { factor, sizeBytes: outBuf.length, buffer: outBuf };
  },
};
