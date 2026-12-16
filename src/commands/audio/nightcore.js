import { processAudioBuffer, probeMediaBuffer } from '../../utils/media-handler.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 25,
  name: 'nightcore',
  category: 'audio',
  description: 'Menerapkan efek nightcore (tempo & pitch naik)',
  usage: 'nightcore (reply audio)',
  aliases: ['nc'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['audio', 'video'].includes(media.kind)) {
      throw validationError(`Reply audio/video dengan \`${ctx.prefix}nightcore\`.`);
    }
    const ext = media.kind === 'video' ? '.mp4' : '.ogg';
    const probe = await probeMediaBuffer(media.buffer, ext).catch(() => ({}));
    const sr = Number(probe?.streams?.find((s) => s.codec_type === 'audio')?.sample_rate || 44100);
    const boosted = Math.round(sr * 1.25);
    const outBuf = await processAudioBuffer(media.buffer, {
      ext,
      outputExt: '.mp3',
      ffmpegArgs: ['-vn', '-af', `asetrate=${boosted},aresample=${sr},atempo=1.06`, '-c:a', 'libmp3lame', '-b:a', '192k'],
    });
    await ctx.sendMedia({ audio: outBuf, mimetype: 'audio/mpeg' });
    return { sizeBytes: outBuf.length, buffer: outBuf };
  },
};
