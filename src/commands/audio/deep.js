import { processAudioBuffer, probeMediaBuffer } from '../../utils/media-handler.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 24,
  name: 'deep',
  category: 'audio',
  description: 'Mengubah audio menjadi efek suara berat/deep voice',
  usage: 'deep (reply audio)',
  aliases: ['deepvoice'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['audio', 'video'].includes(media.kind)) {
      throw validationError(`Reply audio/video dengan \`${ctx.prefix}deep\`.`);
    }
    const ext = media.kind === 'video' ? '.mp4' : '.ogg';
    const probe = await probeMediaBuffer(media.buffer, ext).catch(() => ({}));
    const sr = Number(probe?.streams?.find((s) => s.codec_type === 'audio')?.sample_rate || 44100);
    const targetRate = Math.max(8000, Math.round(sr * 0.78));
    const outBuf = await processAudioBuffer(media.buffer, {
      ext,
      outputExt: '.mp3',
      ffmpegArgs: ['-vn', '-af', `asetrate=${targetRate},aresample=${sr},atempo=1.15`, '-c:a', 'libmp3lame', '-b:a', '192k'],
    });
    await ctx.sendMedia({ audio: outBuf, mimetype: 'audio/mpeg' });
    return { sampleRate: sr, sizeBytes: outBuf.length, buffer: outBuf };
  },
};
