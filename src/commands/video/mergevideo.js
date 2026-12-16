import { mergeTwoVideos } from '../../utils/media-handler.js';
import { setPendingMergeClip, takePendingMergeClip } from '../../bot/state-store.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 50,
  name: 'mergevideo',
  category: 'video',
  description: 'Menggabungkan 2 video menjadi satu MP4 (kirim 1 per 1 atau via API)',
  usage: 'mergevideo (kirim video 1 lalu video 2; ketik "reset" untuk batal)',
  aliases: ['joinvideo'],
  requiresMedia: true,
  async execute(ctx) {
    const key = `${ctx.chatJid}:${ctx.senderJid}`;
    if (ctx.args[0]?.toLowerCase() === 'reset') {
      takePendingMergeClip(key);
      await ctx.reply('✅ Antrean video merge dibersihkan.');
      return { reset: true };
    }

    // Support direct two-buffer invocation for API/automated tests
    if (Array.isArray(ctx.extraMediaBuffers) && ctx.extraMediaBuffers.length === 2) {
      const merged = await mergeTwoVideos(ctx.extraMediaBuffers[0], ctx.extraMediaBuffers[1]);
      await ctx.sendMedia({ video: merged, mimetype: 'video/mp4', caption: '✅ 2 video berhasil digabungkan.' });
      return { sizeBytes: merged.length, buffer: merged };
    }

    const media = await ctx.downloadMedia(ctx);
    if (!media || media.kind !== 'video') {
      throw validationError(`Kirim atau reply video pertama dengan \`${ctx.prefix}mergevideo\`, lalu ulangi pada video kedua.`);
    }

    const firstClip = takePendingMergeClip(key);
    if (!firstClip) {
      setPendingMergeClip(key, media.buffer, '.mp4');
      await ctx.reply(`🎬 *Video #1 disimpan!* (berlaku 5 menit)\nSekarang kirim atau reply *video #2* dengan caption \`${ctx.prefix}mergevideo\` untuk menggabungkan keduanya.`);
      return { stage: 1, waitingForSecond: true };
    }

    const merged = await mergeTwoVideos(firstClip.buffer, media.buffer);
    await ctx.sendMedia({ video: merged, mimetype: 'video/mp4', caption: '✅ Kedua video berhasil digabungkan menjadi satu MP4!' });
    return { stage: 2, sizeBytes: merged.length, buffer: merged };
  },
};
