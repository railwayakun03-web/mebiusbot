import {
  SA_PROMPT_MESSAGE,
  startSaSession,
  clearSaSession,
  processAndSendSa,
} from '../../services/sound-sticker-service.js';
import { sendMenuWithMedia } from '../../services/menu-media-service.js';

export default {
  order: 120,
  name: 'sa',
  category: 'owner',
  description: 'Sound Sticker asli WhatsApp (WebP + Audio Opus native via Baileys terbaru) — .allmenu untuk katalog lengkap',
  usage: 'sa [reply foto/video/stiker | cancel | list]',
  aliases: ['allmenu', 'showall', 'catalog', 'soundsticker'],
  ownerOnly: false,
  async execute(ctx) {
    const sub = String(ctx.args?.[0] || '').toLowerCase().trim();

    // Neat, customizable full catalog via .allmenu / .catalog / .sa list (with optional gallery image + audio!)
    if (ctx.command === 'allmenu' || ctx.command === 'showall' || ctx.command === 'catalog' || sub === 'list' || sub === 'menu' || sub === 'all') {
      const text = ctx.registry.buildFullCatalogText(ctx.prefix);
      await sendMenuWithMedia(ctx, text, 'allmenu');
      return { totalCommands: ctx.registry.commands.size, mode: 'catalog' };
    }

    if (sub === 'cancel' || sub === 'batal') {
      clearSaSession(ctx.chatJid, ctx.senderJid);
      await ctx.reply('Sesi Sound Sticker dibatalkan.');
      return { cancelled: true };
    }

    // Immediate processing if user attaches or replies to a photo, video, or sticker
    const targetMedia = ['image', 'video', 'sticker'].includes(ctx.directMedia?.kind)
      ? { kind: ctx.directMedia.kind, target: 'direct' }
      : ['image', 'video', 'sticker'].includes(ctx.quotedMedia?.kind)
        ? { kind: ctx.quotedMedia.kind, target: 'quoted' }
        : null;

    if (targetMedia && ctx.source !== 'test' && ctx.sock) {
      const dl = await ctx.downloadMedia(ctx, targetMedia.target);
      if (!dl?.buffer) {
        await ctx.reply('Gagal mengunduh media. Coba kirim ulang foto, video, atau stiker.');
        return { error: 'download_failed' };
      }
      startSaSession(ctx.chatJid, ctx.senderJid);
      const { built } = await processAndSendSa({
        sock: ctx.sock,
        parsed: ctx,
        mediaBuffer: dl.buffer,
        mediaType: targetMedia.kind,
      });
      return {
        mode: 'native_sound_sticker',
        hasSound: built.hasSound,
        stickerBytes: built.stickerBytes,
        soundBytes: built.soundBytes,
        animated: built.animated,
      };
    }

    // Otherwise start interactive per-user Sound Sticker session
    if (ctx.source !== 'test') {
      startSaSession(ctx.chatJid, ctx.senderJid);
    }
    await ctx.reply(SA_PROMPT_MESSAGE);
    return { waitingMedia: true, mode: 'sound_sticker' };
  },
};
