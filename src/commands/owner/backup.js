import { createEncryptedBackup } from '../../services/backup-service.js';
import { formatBytes } from '../../utils/helpers.js';

export default {
  order: 118,
  name: 'backup',
  category: 'owner',
  description: 'Membuat backup terenkripsi (AES-256-GCM) database & konfigurasi',
  usage: 'backup',
  aliases: ['bak'],
  ownerOnly: true,
  async execute(ctx) {
    const info = await createEncryptedBackup({ actor: ctx.senderName });
    await ctx.reply([
      '💾 *BACKUP TERENKRIPSI BERHASIL*',
      `• File: \`${info.filename}\``,
      `• Enkripsi: ${info.cipher}`,
      `• Ukuran DB: ${formatBytes(info.dbSizeBytes)}`,
      `• Ukuran Backup: ${formatBytes(info.encryptedSizeBytes)}`,
      `• SHA-256: \`${info.sha256.slice(0, 16)}...\``,
      '_File session WhatsApp sensitif tidak disertakan di arsip publik._',
    ].join('\n'));
    return info;
  },
};
