import { settingsRepo } from '../../database/repositories.js';
import { renderWhatsAppMessage } from '../../services/layout-engine.js';
import { config } from '../../config.js';
import { maskPhone } from '../../utils/crypto.js';

export default {
  order: 5,
  name: 'owner',
  category: 'general',
  description: 'Informasi pemilik dan developer MEBIUS bot (menggunakan Message Layout Studio)',
  usage: 'owner',
  aliases: ['creator'],
  async execute(ctx) {
    const ownerName = settingsRepo.get('owner_name', config.ownerName);
    const ownerNumber = (settingsRepo.get('owner_number', config.ownerNumber) || '').replace(/[^\d]/g, '');
    const botStatus = ctx.getBotStatus();
    const text = renderWhatsAppMessage({
      scope: 'owner',
      title: 'OWNER & DEVELOPER',
      command: 'owner',
      pushname: ctx.senderName || 'User',
      sender: ctx.senderPhone || '-',
      status: botStatus.status || 'ONLINE',
      uptimeMs: botStatus.uptimeMs || process.uptime() * 1000,
      totalCommands: ctx.registry?.commands?.size || 121,
      items: [
        `Nama: ${ownerName}`,
        `Developer: ${config.developer}`,
        `Nomor: ${ownerNumber ? maskPhone(ownerNumber) : 'Belum diatur (OWNER_NUMBER)'}`,
        `Domain: https://${config.domain}`,
      ],
      body: ownerNumber ? `Gunakan *${ctx.prefix}report <pesan>* untuk melapor langsung ke owner.` : '',
    });

    await ctx.reply(text);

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
