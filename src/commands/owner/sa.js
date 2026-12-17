import { SA_PROMPT_MESSAGE, startSaSession, clearSaSession } from '../../services/sound-sticker-service.js';

export default {
  order: 120,
  name: 'sa',
  category: 'owner',
  description: 'Sound Sticker Engine (kirim foto/video + ganti audio) — gunakan .sa list untuk katalog lengkap command',
  usage: 'sa [cancel|list]',
  aliases: ['allmenu', 'showall', 'catalog', 'soundsticker'],
  ownerOnly: false,
  async execute(ctx) {
    const sub = String(ctx.args?.[0] || '').toLowerCase().trim();

    // Preserve legacy catalog behavior cleanly via .allmenu / .catalog / .sa list
    if (ctx.command === 'allmenu' || ctx.command === 'showall' || ctx.command === 'catalog' || sub === 'list' || sub === 'menu' || sub === 'all') {
      const text = ctx.registry.buildFullCatalogText(ctx.prefix);
      await ctx.reply(text);
      return { totalCommands: ctx.registry.commands.size, mode: 'catalog' };
    }

    if (sub === 'cancel' || sub === 'batal') {
      clearSaSession(ctx.chatJid, ctx.senderJid);
      await ctx.reply('Sesi Sound Sticker dibatalkan.');
      return { cancelled: true };
    }

    // Start persistent per-user Sound Sticker session
    if (ctx.source !== 'test') {
      startSaSession(ctx.chatJid, ctx.senderJid);
    }
    await ctx.reply(SA_PROMPT_MESSAGE);
    return { waitingMedia: true, mode: 'sound_sticker' };
  },
};
