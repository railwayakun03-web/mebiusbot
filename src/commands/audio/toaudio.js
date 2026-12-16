import { processAudioBuffer } from '../../utils/media-handler.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 22,
  name: 'toaudio',
  category: 'audio',
  description: 'Mengekstrak trek audio dari video (tambah --vn untuk voice note)',
  usage: 'toaudio [--vn] (reply video)',
  aliases: ['extractaudio'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['video', 'audio'].includes(media.kind)) {
      throw validationError(`Reply video dengan \`${ctx.prefix}toaudio\`.`);
    }
    const asVoiceNote = ctx.args.includes('--vn');
    const outBuf = await processAudioBuffer(media.buffer, {
      ext: '.mp4',
      outputExt: asVoiceNote ? '.ogg' : '.mp3',
      ffmpegArgs: asVoiceNote
        ? ['-vn', '-c:a', 'libopus', '-b:a', '64k', '-ar', '48000', '-ac', '1']
        : ['-vn', '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '44100'],
    });
    await ctx.sendMedia({
      audio: outBuf,
      mimetype: asVoiceNote ? 'audio/ogg; codecs=opus' : 'audio/mpeg',
      ptt: asVoiceNote,
    });
    return { sizeBytes: outBuf.length, voiceNote: asVoiceNote, buffer: outBuf };
  },
};
