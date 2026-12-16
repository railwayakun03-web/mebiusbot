import { processAudioBuffer } from '../../utils/media-handler.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 21,
  name: 'tomp3',
  category: 'audio',
  description: 'Mengonversi audio/voice note/video menjadi MP3',
  usage: 'tomp3 (reply audio/video)',
  aliases: ['mp3'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['audio', 'video', 'document'].includes(media.kind)) {
      throw validationError(`Reply file audio, voice note, atau video dengan \`${ctx.prefix}tomp3\`.`);
    }
    const ext = media.kind === 'video' ? '.mp4' : '.ogg';
    const mp3 = await processAudioBuffer(media.buffer, {
      ext,
      outputExt: '.mp3',
      ffmpegArgs: ['-vn', '-codec:a', 'libmp3lame', '-b:a', '192k', '-ar', '44100'],
    });
    await ctx.sendMedia({ audio: mp3, mimetype: 'audio/mpeg', ptt: false });
    return { sizeBytes: mp3.length, mime: 'audio/mpeg', buffer: mp3 };
  },
};
