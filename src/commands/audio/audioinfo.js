import { probeMediaBuffer } from '../../utils/media-handler.js';
import { formatBytes, formatDuration } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 30,
  name: 'audioinfo',
  category: 'audio',
  description: 'Membaca metadata teknis file audio menggunakan FFprobe',
  usage: 'audioinfo (reply audio)',
  aliases: ['ainfo'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || !['audio', 'video', 'document'].includes(media.kind)) {
      throw validationError(`Reply file audio dengan \`${ctx.prefix}audioinfo\`.`);
    }
    const probe = await probeMediaBuffer(media.buffer, media.ext || '.mp3');
    const stream = (probe.streams || []).find((s) => s.codec_type === 'audio');
    if (!stream) throw validationError('File tidak memiliki trek audio yang valid.');
    const fmt = probe.format || {};
    const durationSec = Number(fmt.duration || stream.duration || 0);
    const bitrateKbps = fmt.bit_rate ? Math.round(Number(fmt.bit_rate) / 1000) : 0;
    const tags = fmt.tags || {};

    const lines = [
      '🎵 *INFORMASI METADATA AUDIO*',
      `• Format: ${fmt.format_long_name || fmt.format_name || 'N/A'}`,
      `• Codec: ${stream.codec_name || 'N/A'} (${stream.codec_long_name || ''})`,
      `• Durasi: ${formatDuration(durationSec * 1000)} (${durationSec.toFixed(2)}s)`,
      `• Bitrate: ${bitrateKbps ? bitrateKbps + ' kbps' : 'N/A'}`,
      `• Sample Rate: ${stream.sample_rate || 'N/A'} Hz`,
      `• Channel: ${stream.channels || 'N/A'} (${stream.channel_layout || 'default'})`,
      `• Ukuran: ${formatBytes(media.buffer.length)}`,
      tags.title ? `• Judul: ${tags.title}` : null,
      tags.artist ? `• Artis: ${tags.artist}` : null,
      tags.album ? `• Album: ${tags.album}` : null,
    ].filter(Boolean);

    await ctx.reply(lines.join('\n'));
    return { codec: stream.codec_name, durationSec, sampleRate: Number(stream.sample_rate || 0), channels: stream.channels };
  },
};
