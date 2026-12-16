import { probeMediaBuffer } from '../../utils/media-handler.js';
import { formatBytes, formatDuration } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 47,
  name: 'videoinfo',
  category: 'video',
  description: 'Menampilkan informasi teknis video menggunakan FFprobe',
  usage: 'videoinfo (reply video)',
  aliases: ['vinfo'],
  requiresMedia: true,
  async execute(ctx) {
    const media = await ctx.downloadMedia(ctx);
    if (!media || media.kind !== 'video') {
      throw validationError(`Reply file video dengan \`${ctx.prefix}videoinfo\`.`);
    }
    const probe = await probeMediaBuffer(media.buffer, '.mp4');
    const vStream = (probe.streams || []).find((s) => s.codec_type === 'video');
    const aStream = (probe.streams || []).find((s) => s.codec_type === 'audio');
    if (!vStream) throw validationError('File tidak mengandung trek video valid.');
    const fmt = probe.format || {};
    const duration = Number(fmt.duration || vStream.duration || 0);
    const fpsParts = String(vStream.r_frame_rate || '0/1').split('/').map(Number);
    const fps = fpsParts[1] ? (fpsParts[0] / fpsParts[1]).toFixed(2) : 'N/A';

    const lines = [
      '🎬 *INFORMASI METADATA VIDEO*',
      `• Container: ${fmt.format_name || 'N/A'}`,
      `• Resolusi: ${vStream.width}×${vStream.height}`,
      `• Codec Video: ${vStream.codec_name} (${vStream.pix_fmt || 'N/A'})`,
      `• Frame Rate: ${fps} fps`,
      `• Durasi: ${formatDuration(duration * 1000)} (${duration.toFixed(2)}s)`,
      `• Bitrate Total: ${fmt.bit_rate ? Math.round(Number(fmt.bit_rate) / 1000) + ' kbps' : 'N/A'}`,
      `• Audio: ${aStream ? `${aStream.codec_name} ${aStream.sample_rate}Hz (${aStream.channels}ch)` : 'Tidak ada (mute)'}`,
      `• Ukuran: ${formatBytes(media.buffer.length)}`,
    ];
    await ctx.reply(lines.join('\n'));
    return { width: vStream.width, height: vStream.height, codec: vStream.codec_name, duration, hasAudio: Boolean(aStream) };
  },
};
