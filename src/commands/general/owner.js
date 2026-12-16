import { settingsRepo } from '../../database/repositories.js';
import { config } from '../../config.js';
import { maskPhone } from '../../utils/crypto.js';

export default {
  order: 5,
  name: 'owner',
  category: 'general',
  description: 'Informasi pemilik dan developer MEBIUS bot',
  usage: 'owner',
  aliases: ['creator'],
  async execute(ctx) {
    const ownerName = settingsRepo.get('owner_name', config.ownerName);
    const ownerNumber = (settingsRepo.get('owner_number', config.ownerNumber) || '').replace(/[^\d]/g, '');
    const lines = [
      '╭━━━「 OWNER MEBIUS 」━━━╮',
      `┃ Nama: ${ownerName}`,
      `┃ Developer: ${config.developer}`,
      `┃ Nomor: ${ownerNumber ? maskPhone(ownerNumber) : 'Belum diatur (OWNER_NUMBER)'}`,
      `┃ Domain: https://${config.domain}`,
      '╰━━━━━━━━━━━━━━━━━━━━━━╯',
      ownerNumber ? `\nGunakan *${ctx.prefix}report <pesan>* untuk melapor langsung ke owner.` : '',
    ].filter(Boolean);

    await ctx.reply(lines.join('\n'));

    if (ownerNumber && ctx.sock?.sendMessage && ctx.source === 'whatsapp') {
      const vcard = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `FN:${ownerName}`,
        `ORG:${config.botName} Automation;`,
        `TEL;type=CELL;type=VOICE;waid=${ownerNumber}:+${ownerNumber}`,
        'END:VCARD',
      ].join('\n');
      await ctx.sock.sendMessage(ctx.chatJid, { contacts: { displayName: ownerName, contacts: [{ vcard }] } }, { quoted: ctx.raw }).catch(() => {});
    }
    return { ownerName, hasNumber: Boolean(ownerNumber) };
  },
};
