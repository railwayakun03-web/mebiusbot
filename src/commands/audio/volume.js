import { processAudioBuffer } from '../../utils/media-handler.js';
import { clamp } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 29,
  name: 'volume',
  category: 'audio',
  description: 'Mengatur level volume audio (faktor, %, atau dB)',
  usage: 'volume <0.2-5.0 | 150% | +6dB | -3dB> (reply audio)',
  aliases: ['vol'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['audio', 'video'].includes(media.kind)) {
      throw validationError(`Reply audio/video dengan \`${ctx.prefix}volume 1.5\` atau \`+6dB\`.`);
    }
    const raw = (ctx.args[0] || '1.5').trim();
    let volFilter;
    if (/^[+-]?\d+(?:\.\d+)?db$/i.test(raw)) {
      const db = clamp(parseFloat(raw), -24, 24, 0);
      volFilter = `volume=${db}dB`;
    } else if (/^\d+(?:\.\d+)?%$/.test(raw)) {
      const f = clamp(parseFloat(raw) / 100, 0.1, 5.0, 1.0);
      volFilter = `volume=${f.toFixed(2)}`;
    } else if (/^\d+(?:\.\d+)?$/.test(raw)) {
      const f = clamp(parseFloat(raw), 0.1, 5.0, 1.5);
      volFilter = `volume=${f.toFixed(2)}`;
    } else {
      throw validationError('Format volume tidak valid. Contoh: `1.5`, `150%`, `+6dB`, `-4dB`.');
    }

    const outBuf = await processAudioBuffer(media.buffer, {
      ext: media.kind === 'video' ? '.mp4' : '.ogg',
      outputExt: '.mp3',
      ffmpegArgs: ['-vn', '-af', volFilter, '-c:a', 'libmp3lame', '-b:a', '192k'],
    });
    await ctx.sendMedia({ audio: outBuf, mimetype: 'audio/mpeg' });
    return { filter: volFilter, sizeBytes: outBuf.length, buffer: outBuf };
  },
};
