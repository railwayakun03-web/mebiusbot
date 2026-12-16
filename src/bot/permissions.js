import { settingsRepo, blockedRepo } from '../database/repositories.js';
import { jidToPhone } from '../utils/helpers.js';
import { config } from '../config.js';

const cooldownMap = new Map();

export function isOwnerUser(senderJid, isFromMe = false) {
  if (isFromMe) return true;
  const owner = (settingsRepo.get('owner_number', config.ownerNumber) || '').replace(/[^\d]/g, '');
  if (!owner) return false;
  return jidToPhone(senderJid) === owner;
}

export function checkCooldown(senderJid, commandName, cooldownMs = null) {
  const ms = cooldownMs ?? (Number(settingsRepo.get('command_cooldown_ms', config.commandCooldownMs)) || 1200);
  const key = `${senderJid}:${commandName}`;
  const now = Date.now();
  const last = cooldownMap.get(key) || 0;
  if (now - last < ms) {
    return { allowed: false, retryAfterMs: ms - (now - last) };
  }
  cooldownMap.set(key, now);
  if (cooldownMap.size > 2000) {
    const cutoff = now - 60000;
    for (const [k, t] of cooldownMap.entries()) {
      if (t < cutoff) cooldownMap.delete(k);
    }
  }
  return { allowed: true, retryAfterMs: 0 };
}

export async function resolveGroupRoles(sock, chatJid, senderJid) {
  if (!sock || !chatJid.endsWith('@g.us')) {
    return { isGroup: false, isAdmin: false, isBotAdmin: false, metadata: null };
  }
  const metadata = await sock.groupMetadata(chatJid);
  const participants = metadata?.participants || [];
  const senderNum = jidToPhone(senderJid);
  const botNum = jidToPhone(sock.user?.id || '');
  const botLid = sock.user?.lid ? jidToPhone(sock.user.lid) : '';

  const senderEntry = participants.find((p) => jidToPhone(p.id) === senderNum || (p.phoneNumber && jidToPhone(p.phoneNumber) === senderNum));
  const botEntry = participants.find((p) => {
    const pid = jidToPhone(p.id);
    return pid === botNum || (botLid && pid === botLid) || (p.phoneNumber && jidToPhone(p.phoneNumber) === botNum);
  });

  const isAdmin = Boolean(senderEntry && (senderEntry.admin === 'admin' || senderEntry.admin === 'superadmin'));
  const isBotAdmin = Boolean(botEntry && (botEntry.admin === 'admin' || botEntry.admin === 'superadmin'));
  return { isGroup: true, isAdmin, isBotAdmin, metadata };
}

export async function checkCommandPermission(cmd, ctx) {
  const { senderJid, isFromMe, isGroup, chatJid, sock } = ctx;
  const isOwner = ctx.isOwner ?? isOwnerUser(senderJid, isFromMe);

  if (!isOwner && blockedRepo.isBlocked(senderJid)) {
    return { ok: false, reason: '⛔ Akses kamu saat ini diblokir oleh owner bot.' };
  }

  if (settingsRepo.getBool('maintenance_mode', false) && !isOwner && cmd.name !== 'status' && cmd.name !== 'runtime') {
    const reason = settingsRepo.get('maintenance_reason', 'Sistem sedang dalam pemeliharaan.');
    return { ok: false, reason: `🛠️ *MEBIUS MAINTENANCE MODE*\n${reason}\n\nHanya owner yang dapat menjalankan command saat ini.` };
  }

  if (cmd.ownerOnly && !isOwner) {
    return { ok: false, reason: '⛔ Command ini hanya dapat dijalankan oleh *Owner Bot*.' };
  }

  if (cmd.groupOnly && !isGroup) {
    return { ok: false, reason: '👥 Command ini hanya dapat digunakan di dalam *Grup WhatsApp*.' };
  }

  if (cmd.privateOnly && isGroup) {
    return { ok: false, reason: '🔒 Command ini hanya dapat digunakan di *Chat Pribadi*.' };
  }

  if (cmd.adminOnly || cmd.botAdminRequired) {
    if (!isGroup) {
      return { ok: false, reason: '👥 Command ini hanya berlaku di dalam grup.' };
    }
    const roles = ctx.groupRoles || (await resolveGroupRoles(sock, chatJid, senderJid));
    ctx.groupRoles = roles;
    if (cmd.adminOnly && !roles.isAdmin && !isOwner) {
      return { ok: false, reason: '🛡️ Command ini hanya dapat dijalankan oleh *Admin Grup* atau Owner.' };
    }
    if (cmd.botAdminRequired && !roles.isBotAdmin) {
      return { ok: false, reason: '⚠️ *MEBIUS Bot* harus menjadi *Admin Grup* terlebih dahulu untuk menjalankan fitur ini.' };
    }
  }

  if (!isOwner && !ctx.skipCooldown) {
    const cd = checkCooldown(senderJid, cmd.name, cmd.cooldownMs);
    if (!cd.allowed) {
      return { ok: false, reason: `⏳ Tunggu ${(cd.retryAfterMs / 1000).toFixed(1)} detik sebelum menjalankan \`.${cmd.name}\` lagi.` };
    }
  }

  return { ok: true };
}
