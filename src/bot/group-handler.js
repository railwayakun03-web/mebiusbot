import { groupsRepo } from '../database/repositories.js';
import { jidToPhone } from '../utils/helpers.js';
import { logger } from '../utils/logger.js';

export async function handleGroupParticipantsUpdate(sock, update) {
  try {
    const { id: groupJid, participants, action } = update || {};
    if (!groupJid || !Array.isArray(participants) || participants.length === 0) return;

    let metadata = null;
    try {
      metadata = await sock.groupMetadata(groupJid);
    } catch {
      metadata = null;
    }

    const groupName = metadata?.subject || groupJid;
    const count = metadata?.participants?.length || 0;
    const cfg = groupsRepo.ensure(groupJid, groupName);

    if (action === 'add' && cfg.welcome_enabled) {
      for (const participant of participants) {
        const pJid = typeof participant === 'string' ? participant : participant?.id;
        if (!pJid) continue;
        const phone = jidToPhone(pJid);
        const text = (cfg.welcome_message || 'Selamat datang {user} di {group}!')
          .replace(/\{user\}/gi, `@${phone}`)
          .replace(/\{group\}/gi, groupName)
          .replace(/\{count\}/gi, String(count));
        await sock.sendMessage(groupJid, { text, mentions: [pJid] });
      }
      logger.info('group', 'welcome_sent', `Welcome terkirim di ${groupName} (${participants.length} anggota).`);
    }

    if (action === 'remove' && cfg.goodbye_enabled) {
      for (const participant of participants) {
        const pJid = typeof participant === 'string' ? participant : participant?.id;
        if (!pJid) continue;
        const phone = jidToPhone(pJid);
        const text = (cfg.goodbye_message || 'Sampai jumpa {user}!')
          .replace(/\{user\}/gi, `@${phone}`)
          .replace(/\{group\}/gi, groupName)
          .replace(/\{count\}/gi, String(count));
        await sock.sendMessage(groupJid, { text, mentions: [pJid] });
      }
      logger.info('group', 'goodbye_sent', `Goodbye terkirim di ${groupName} (${participants.length} anggota).`);
    }
  } catch (err) {
    logger.error('group', 'participant_update_error', err.message);
  }
}
