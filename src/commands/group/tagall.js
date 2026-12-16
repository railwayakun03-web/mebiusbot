import { jidToPhone } from '../../utils/helpers.js';

export default {
  order: 68,
  name: 'tagall',
  category: 'group',
  description: 'Menandai seluruh anggota grup dengan daftar mention',
  usage: 'tagall [pesan pengumuman]',
  aliases: ['everyone'],
  groupOnly: true,
  adminOnly: true,
  async execute(ctx) {
    const meta = ctx.groupRoles?.metadata || (await ctx.sock.groupMetadata(ctx.chatJid));
    const participants = meta.participants || [];
    const mentions = participants.map((p) => p.id);
    const header = ctx.rawArgs ? `📢 *PENGUMUMAN:*\n${ctx.rawArgs}\n\n` : `📢 *TAG ALL — ${meta.subject}*\n\n`;
    const list = participants.map((p, i) => `${i + 1}. @${jidToPhone(p.id)}`).join('\n');
    await ctx.sendMedia({ text: `${header}${list}`, mentions });
    return { mentionedCount: mentions.length };
  },
};
