import { settingsRepo } from '../../database/repositories.js';
import { logger } from '../../utils/logger.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 111,
  name: 'setprefix',
  category: 'owner',
  description: 'Mengubah prefix command bot secara langsung & persisten',
  usage: 'setprefix <simbol_baru>',
  aliases: [],
  ownerOnly: true,
  async execute(ctx) {
    const newPrefix = ctx.args[0]?.trim();
    if (!newPrefix || newPrefix.length > 3 || /\s/.test(newPrefix)) {
      throw validationError('Prefix harus 1–3 karakter tanpa spasi. Contoh: `.`, `!`, `/`, `#`.');
    }
    const oldPrefix = settingsRepo.get('prefix', '.');
    settingsRepo.set('prefix', newPrefix, ctx.senderName);
    logger.audit('prefix_changed', `Prefix diubah dari "${oldPrefix}" menjadi "${newPrefix}"`, ctx.senderName);
    await ctx.reply(`✅ Prefix berhasil diubah: \`${oldPrefix}\` → \`${newPrefix}\`\nContoh baru: \`${newPrefix}menu\`, \`${newPrefix}sa\`.`);
    return { oldPrefix, newPrefix };
  },
};
