export default {
  order: 2,
  name: 'help',
  category: 'general',
  description: 'Bantuan penggunaan bot dan detail command',
  usage: 'help [nama_command]',
  aliases: ['bantuan'],
  async execute(ctx) {
    const target = ctx.args[0]?.toLowerCase().replace(new RegExp(`^\\${ctx.prefix}`), '');
    if (target) {
      const cmd = ctx.registry.get(target);
      if (!cmd) {
        await ctx.reply(`Command *${ctx.prefix}${target}* tidak ditemukan. Ketik *${ctx.prefix}sa* untuk katalog lengkap.`);
        return { found: false };
      }
      const flags = [
        cmd.ownerOnly ? 'Owner Only' : null,
        cmd.adminOnly ? 'Admin Grup' : null,
        cmd.botAdminRequired ? 'Bot Admin Wajib' : null,
        cmd.groupOnly ? 'Khusus Grup' : null,
        cmd.requiresMedia ? 'Membutuhkan Media' : null,
        cmd.needsConfig ? 'Membutuhkan API Provider' : null,
      ].filter(Boolean);
      const lines = [
        `📖 *BANTUAN COMMAND: ${ctx.prefix}${cmd.name}*`,
        `• No: #${cmd.order}`,
        `• Kategori: ${cmd.category.toUpperCase()}`,
        `• Fungsi: ${cmd.description}`,
        `• Cara pakai: \`${ctx.prefix}${cmd.usage || cmd.name}\``,
        cmd.aliases?.length ? `• Alias: ${cmd.aliases.map((a) => `${ctx.prefix}${a}`).join(', ')}` : null,
        flags.length ? `• Syarat: ${flags.join(' | ')}` : '• Syarat: Semua pengguna',
      ].filter(Boolean);
      await ctx.reply(lines.join('\n'));
      return { found: true, command: cmd.name };
    }

    const p = ctx.prefix;
    const text = [
      '╭━━━「 PANDUAN MEBIUS 」━━━╮',
      `┃ Prefix aktif: *${p}*`,
      `┃ Total command: *${ctx.registry.commands.size}*`,
      '╰━━━━━━━━━━━━━━━━━━━━━━╯',
      '',
      `1. *${p}menu* — Menu interaktif berdasarkan kategori`,
      `2. *${p}sa* — Katalog lengkap seluruh 120 command`,
      `3. *${p}help <cmd>* — Contoh: \`${p}help sticker\``,
      '4. Untuk fitur media (sticker/audio/image/video), kirim atau *reply (quote)* file media dengan caption command.',
      '5. Fitur berlabel *[API]* memerlukan konfigurasi API di Dashboard → API Settings.',
    ].join('\n');
    await ctx.reply(text);
    return { ok: true };
  },
};
