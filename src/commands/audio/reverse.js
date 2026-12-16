import { processAudioBuffer } from '../../utils/media-handler.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 28,
  name: 'reverse',
  category: 'audio',
  description: 'Membalik urutan pemutaran audio',
  usage: 'reverse (reply audio)',
  aliases: ['revaudio'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['audio', 'video'].includes(media.kind)) {
      throw validationError(`Reply audio/video dengan \`${ctx.prefix}reverse\`.`);
    }
    const outBuf = await processAudioBuffer(media.buffer, {
      ext: media.kind === 'video' ? '.mp4' : '.ogg',
      outputExt: '.mp3',
      ffmpegArgs: ['-vn', '-af', 'areverse', '-c:a', 'libmp3lame', '-b:a', '192k'],
    });
    await ctx.sendMedia({ audio: outBuf, mimetype: 'audio/mpeg' });
    return { sizeBytes: outBuf.length, buffer: outBuf };
  },
};
