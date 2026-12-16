import { processAudioBuffer } from '../../utils/media-handler.js';
import { clamp } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 23,
  name: 'bass',
  category: 'audio',
  description: 'Menambahkan efek bass boost pada audio',
  usage: 'bass [gain dB 1-20, default 10] (reply audio)',
  aliases: ['bassboost'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['audio', 'video'].includes(media.kind)) {
      throw validationError(`Reply audio/video dengan \`${ctx.prefix}bass [gain_dB]\`.`);
    }
    const gain = clamp(ctx.args[0] || 10, 1, 20, 10);
    const outBuf = await processAudioBuffer(media.buffer, {
      ext: media.kind === 'video' ? '.mp4' : '.ogg',
      outputExt: '.mp3',
      ffmpegArgs: ['-vn', '-af', `equalizer=f=60:width_type=h:width=60:g=${gain},equalizer=f=120:width_type=h:width=80:g=${Math.round(gain * 0.6)}`, '-c:a', 'libmp3lame', '-b:a', '192k'],
    });
    await ctx.sendMedia({ audio: outBuf, mimetype: 'audio/mpeg' });
    return { gainDb: gain, sizeBytes: outBuf.length, buffer: outBuf };
  },
};
