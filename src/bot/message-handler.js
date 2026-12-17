import { parseIncomingMessage, createMediaDownloader } from './message-parser.js';
import { checkCommandPermission, isOwnerUser, resolveGroupRoles } from './permissions.js';
import { handleCommandError } from './error-handler.js';
import { parseInteractiveMenuSelection, buildCategorySubmenuText, sendInteractiveMainMenu } from './interactive-handler.js';
import { shouldSuggestForTypo, buildTypoSuggestionMessage } from './command-suggester.js';
import { handleSoundStickerMessage } from '../services/sound-sticker-service.js';
import { getActiveGame, clearActiveGame } from './state-store.js';
import { registry } from './command-handler.js';
import {
  settingsRepo, usersRepo, groupsRepo, autoRepliesRepo, statsRepo, logsRepo, blockedRepo,
} from '../database/repositories.js';
import { isSafeRegex, jidToPhone } from '../utils/helpers.js';
import { logger } from '../utils/logger.js';
import { events } from '../services/events.js';

// Sliding window spam tracker
const spamTracker = new Map();

function trackAndCheckSpam(groupJid, senderJid, limit = 6, windowSec = 10) {
  const key = `${groupJid}:${senderJid}`;
  const now = Date.now();
  const windowMs = Math.max(3, windowSec) * 1000;
  const list = (spamTracker.get(key) || []).filter((t) => now - t < windowMs);
  list.push(now);
  spamTracker.set(key, list);
  if (spamTracker.size > 3000) {
    const oldest = spamTracker.keys().next().value;
    spamTracker.delete(oldest);
  }
  return list.length > limit;
}

function isSuspiciousBotMessage(msg) {
  const id = msg?.key?.id || '';
  if (/^BAE5[0-9A-F]{12}$/i.test(id)) return true;
  if (/^3EB0[0-9A-F]{18,}$/i.test(id) && !msg.key.fromMe) return true;
  return false;
}

async function applyModerationAction(sock, parsed, action, reasonText, roles) {
  try {
    if (action === 'delete' || action === 'kick') {
      if (roles?.isBotAdmin) {
        await sock.sendMessage(parsed.chatJid, { delete: parsed.raw.key });
      }
    }
    const warns = usersRepo.addWarning(parsed.senderJid, 1);
    if (action === 'kick' && roles?.isBotAdmin) {
      await sock.sendMessage(parsed.chatJid, {
        text: `🚫 @${parsed.senderPhone} dikeluarkan: ${reasonText}`,
        mentions: [parsed.senderJid],
      });
      await sock.groupParticipantsUpdate(parsed.chatJid, [parsed.senderJid], 'remove');
      return;
    }
    await sock.sendMessage(parsed.chatJid, {
      text: `⚠️ @${parsed.senderPhone} — ${reasonText} (Peringatan #${warns})`,
      mentions: [parsed.senderJid],
    });
  } catch (err) {
    logger.warn('moderation', 'action_failed', err.message);
  }
}

export async function runDirectCommand({ sock, parsed, cmdName, rawArgs = '', source = 'whatsapp', customReply = null, skipCooldown = false }) {
  const cmd = registry.get(cmdName);
  const start = Date.now();
  const prefix = settingsRepo.get('prefix', '.');
  const sendText = customReply || (async (text) => {
    statsRepo.increment('messages_sent', 1);
    return sock.sendMessage(parsed.chatJid, { text }, { quoted: parsed.raw });
  });

  if (!cmd) {
    // Smart typo recommender + subtle .menu / .allmenu / website promo
    if (shouldSuggestForTypo(cmdName, source === 'whatsapp' ? parsed.chatJid : '')) {
      const { text, suggestions } = buildTypoSuggestionMessage(cmdName, registry, prefix);
      await sendText(text);
      return { executed: false, found: false, suggested: true, suggestions };
    }
    return { executed: false, found: false };
  }

  const isOwner = isOwnerUser(parsed.senderJid, parsed.isFromMe) || source === 'test';
  const ctx = {
    sock,
    raw: parsed.raw,
    chatJid: parsed.chatJid,
    senderJid: parsed.senderJid,
    senderPhone: parsed.senderPhone,
    senderName: parsed.senderName,
    isGroup: parsed.isGroup,
    isFromMe: parsed.isFromMe,
    isOwner,
    prefix,
    command: cmd.name,
    rawArgs,
    args: rawArgs ? rawArgs.split(/\s+/).filter(Boolean) : [],
    quotedRaw: parsed.quotedRaw,
    quotedText: parsed.quotedText,
    quotedMedia: parsed.quotedMedia,
    quotedKey: parsed.quotedKey,
    directMedia: parsed.directMedia,
    mentionedJids: parsed.mentionedJids,
    timestampMs: parsed.timestampMs,
    source,
    skipCooldown,
    registry,
    reply: sendText,
    downloadMedia: parsed.downloadMedia || (sock ? createMediaDownloader(sock) : async () => null),
    sendMedia: async (content, opts = {}) => {
      statsRepo.increment('messages_sent', 1);
      return sock.sendMessage(parsed.chatJid, content, { quoted: parsed.raw, ...opts });
    },
    getBotStatus: parsed.getBotStatus || (() => ({ status: sock?.user ? 'ONLINE' : 'OFFLINE', uptimeMs: process.uptime() * 1000 })),
    requestRestart: parsed.requestRestart || (() => {}),
  };

  if (source !== 'test') {
    const perm = await checkCommandPermission(cmd, ctx);
    if (!perm.ok) {
      await ctx.reply(perm.reason);
      return { executed: false, found: true, denied: true, reason: perm.reason };
    }
  }

  statsRepo.increment('commands_total', 1);
  if (parsed.senderJid && parsed.senderJid !== 'self') {
    usersRepo.upsert({ jid: parsed.senderJid, name: parsed.senderName, isOwner });
    usersRepo.incrementCommands(parsed.senderJid);
  }

  try {
    const result = await cmd.execute(ctx);
    const durationMs = Date.now() - start;
    statsRepo.increment('commands_success', 1);
    if (cmd.category === 'sticker') statsRepo.increment('stickers_created', 1);
    if (cmd.category === 'audio') statsRepo.increment('audio_processed', 1);
    if (cmd.category === 'video') statsRepo.increment('video_processed', 1);
    if (cmd.category === 'image') statsRepo.increment('images_processed', 1);
    if (['sticker', 'audio', 'video', 'image'].includes(cmd.category)) statsRepo.increment('media_processed', 1);

    logsRepo.addCommandLog({
      command: cmd.name,
      category: cmd.category,
      sender_jid: parsed.senderJid,
      sender_name: parsed.senderName,
      chat_jid: parsed.chatJid,
      is_group: parsed.isGroup,
      args_preview: rawArgs,
      status: result?.needsConfiguration ? 'needs_config' : 'success',
      duration_ms: durationMs,
      source,
    });
    events.emit('command', {
      command: cmd.name,
      category: cmd.category,
      senderName: parsed.senderName,
      status: result?.needsConfiguration ? 'needs_config' : 'success',
      durationMs,
      timestamp: new Date().toISOString(),
    });
    return { executed: true, found: true, ok: true, result, durationMs };
  } catch (err) {
    const durationMs = Date.now() - start;
    const needsConfig = err?.code === 'NEEDS_CONFIGURATION';
    statsRepo.increment('commands_failed', 1);
    if (!needsConfig) statsRepo.increment('errors_count', 1);
    const userMsg = handleCommandError(cmd.name, err, ctx);
    await ctx.reply(userMsg);
    logsRepo.addCommandLog({
      command: cmd.name,
      category: cmd.category,
      sender_jid: parsed.senderJid,
      sender_name: parsed.senderName,
      chat_jid: parsed.chatJid,
      is_group: parsed.isGroup,
      args_preview: rawArgs,
      status: needsConfig ? 'needs_config' : 'error',
      duration_ms: durationMs,
      error_message: err?.message,
      source,
    });
    events.emit('command', {
      command: cmd.name,
      category: cmd.category,
      senderName: parsed.senderName,
      status: needsConfig ? 'needs_config' : 'error',
      durationMs,
      error: err?.message,
      timestamp: new Date().toISOString(),
    });
    return { executed: true, found: true, ok: false, error: err?.message, needsConfig, durationMs };
  }
}

export async function handleIncomingMessages(sock, upsert, getBotStatus) {
  if (!upsert?.messages || !Array.isArray(upsert.messages)) return;
  if (upsert.type && upsert.type !== 'notify') return;

  for (const msg of upsert.messages) {
    if (!msg?.message || !msg.key?.remoteJid) continue;
    if (msg.key.remoteJid === 'status@broadcast') continue;

    const prefix = settingsRepo.get('prefix', '.');
    const parsed = parseIncomingMessage(msg, prefix);
    parsed.getBotStatus = getBotStatus;

    // Avoid infinite loops from bot's own non-command messages
    if (parsed.isFromMe && !parsed.isCommand) continue;

    statsRepo.increment('messages_received', 1);
    logsRepo.addMessageLog({
      message_id: parsed.id,
      chat_jid: parsed.chatJid,
      sender_jid: parsed.senderJid,
      sender_name: parsed.senderName,
      is_group: parsed.isGroup,
      message_type: parsed.messageType,
      content_preview: parsed.text || (parsed.directMedia ? `[${parsed.directMedia.kind}]` : ''),
      has_media: Boolean(parsed.directMedia),
      is_from_me: parsed.isFromMe,
    });
    events.emit('message', {
      chatJid: parsed.chatJid,
      senderName: parsed.senderName,
      isGroup: parsed.isGroup,
      type: parsed.messageType,
      preview: (parsed.text || '').slice(0, 100),
      timestamp: new Date().toISOString(),
    });

    const isOwner = isOwnerUser(parsed.senderJid, parsed.isFromMe);
    if (!isOwner && blockedRepo.isBlocked(parsed.senderJid)) continue;

    // Auto-read (global or group override)
    const groupCfg = parsed.isGroup ? groupsRepo.ensure(parsed.chatJid) : null;
    const shouldAutoRead = groupCfg?.autoread_override != null
      ? groupCfg.autoread_override === 'on'
      : settingsRepo.getBool('autoread_global', false);
    if (shouldAutoRead && !parsed.isFromMe) {
      sock.readMessages([msg.key]).catch(() => {});
    }

    // Auto-react (global or group override)
    const shouldAutoReact = groupCfg?.autoreact_override != null
      ? groupCfg.autoreact_override === 'on'
      : settingsRepo.getBool('autoreact_global', false);
    if (shouldAutoReact && !parsed.isFromMe) {
      const emoji = groupCfg?.autoreact_emoji || settingsRepo.get('autoreact_emoji', '⚡');
      sock.sendMessage(parsed.chatJid, { react: { text: emoji, key: msg.key } }).catch(() => {});
    }

    // Group automation moderation (exempt admins/owner)
    if (parsed.isGroup && !parsed.isFromMe && !isOwner && groupCfg) {
      const anyModEnabled =
        groupCfg.antispam_enabled ||
        groupCfg.antlink_enabled ||
        groupCfg.antilinkgc_enabled ||
        groupCfg.antibot_enabled ||
        groupCfg.filter_enabled;

      if (anyModEnabled) {
        const roles = await resolveGroupRoles(sock, parsed.chatJid, parsed.senderJid).catch(() => null);
        if (!roles?.isAdmin) {
          // 1. Anti-spam
          if (groupCfg.antispam_enabled && trackAndCheckSpam(parsed.chatJid, parsed.senderJid, groupCfg.antispam_limit, groupCfg.antispam_window_sec)) {
            await applyModerationAction(sock, parsed, groupCfg.antispam_action, 'Terdeteksi spam pesan berlebihan.', roles);
            continue;
          }
          // 2. Anti-bot
          if (groupCfg.antibot_enabled && isSuspiciousBotMessage(msg)) {
            await applyModerationAction(sock, parsed, groupCfg.antibot_action, 'Terdeteksi aktivitas bot yang tidak diizinkan.', roles);
            continue;
          }
          // 3. Anti-link (any URL)
          if (groupCfg.antlink_enabled && /(https?:\/\/|www\.|chat\.whatsapp\.com\/)/i.test(parsed.text)) {
            await applyModerationAction(sock, parsed, groupCfg.antlink_action, 'Dilarang mengirim tautan di grup ini.', roles);
            continue;
          }
          // 4. Anti-linkgc (other WhatsApp group invite link)
          if (groupCfg.antilinkgc_enabled && /chat\.whatsapp\.com\/([A-Za-z0-9]{15,})/i.test(parsed.text)) {
            const matchCode = parsed.text.match(/chat\.whatsapp\.com\/([A-Za-z0-9]{15,})/i)?.[1];
            let ownCode = null;
            if (roles?.isBotAdmin) {
              ownCode = await sock.groupInviteCode(parsed.chatJid).catch(() => null);
            }
            if (!ownCode || matchCode !== ownCode) {
              await applyModerationAction(sock, parsed, groupCfg.antilinkgc_action, 'Dilarang mengirim tautan undangan grup lain.', roles);
              continue;
            }
          }
          // 5. Word/regex filter
          if (groupCfg.filter_enabled && Array.isArray(groupCfg.filter_words) && groupCfg.filter_words.length > 0 && parsed.text) {
            const matched = groupCfg.filter_words.find((w) => {
              if (typeof w === 'string' && w.startsWith('/') && w.endsWith('/')) {
                const pat = w.slice(1, -1);
                return isSafeRegex(pat) && new RegExp(pat, 'i').test(parsed.text);
              }
              return parsed.text.toLowerCase().includes(String(w).toLowerCase());
            });
            if (matched) {
              await applyModerationAction(sock, parsed, groupCfg.filter_action, `Pesan melanggar filter kata grup.`, roles);
              continue;
            }
          }
        }
      }
    }

    // Sound Sticker (.sa) session & reply audio replacement handler
    if (!parsed.isFromMe) {
      try {
        const handledSa = await handleSoundStickerMessage({ sock, parsed });
        if (handledSa) continue;
      } catch (saErr) {
        logger.error('media', 'sound_sticker_err', saErr.message);
        await sock.sendMessage(parsed.chatJid, { text: `Gagal memproses Sound Sticker: ${saErr.message}` }, { quoted: msg }).catch(() => {});
        continue;
      }
    }

    // Interactive menu callback handler
    const menuAction = parseInteractiveMenuSelection(parsed.text, parsed.interactive, parsed.chatJid);
    if (menuAction) {
      if (menuAction.action === 'category') {
        const sub = buildCategorySubmenuText(menuAction.categoryId, registry, prefix);
        if (sub) {
          await sock.sendMessage(parsed.chatJid, { text: sub }, { quoted: msg });
          continue;
        }
      } else if (menuAction.action === 'catalog') {
        await runDirectCommand({ sock, parsed, cmdName: 'sa', rawArgs: 'list' });
        continue;
      } else if (menuAction.action === 'home') {
        await runDirectCommand({ sock, parsed, cmdName: 'menu', rawArgs: '' });
        continue;
      } else if (menuAction.action === 'command' && menuAction.commandText) {
        const clean = menuAction.commandText.replace(new RegExp(`^\\${prefix}`), '').trim();
        const [cName, ...rest] = clean.split(/\s+/);
        await runDirectCommand({ sock, parsed, cmdName: cName, rawArgs: rest.join(' ') });
        continue;
      }
    }

    // Active game answer check (tebakgambar / tebakkata)
    const activeGame = getActiveGame(parsed.chatJid);
    if (activeGame && !parsed.isCommand && !parsed.isFromMe && parsed.text) {
      const guess = parsed.text.toLowerCase().trim();
      if (guess === activeGame.answer.toLowerCase()) {
        clearActiveGame(parsed.chatJid);
        usersRepo.upsert({ jid: parsed.senderJid, name: parsed.senderName });
        usersRepo.addScore(parsed.senderJid, activeGame.points || 20, true);
        await sock.sendMessage(parsed.chatJid, {
          text: `🎉 *BENAR!* @${parsed.senderPhone} menjawab *${activeGame.answer.toUpperCase()}*!\n+${activeGame.points || 20} poin ditambahkan ke profilmu.`,
          mentions: [parsed.senderJid],
        }, { quoted: msg });
        continue;
      }
    }

    // Command execution
    if (parsed.isCommand) {
      if (parsed.isGroup && !settingsRepo.getBool('allow_group_commands', true) && !isOwner) continue;
      if (!parsed.isGroup && !settingsRepo.getBool('allow_private_commands', true) && !isOwner) continue;
      await runDirectCommand({ sock, parsed, cmdName: parsed.command, rawArgs: parsed.rawArgs });
      continue;
    }

    // Auto-reply rules
    if (!parsed.isFromMe && parsed.text) {
      const rules = autoRepliesRepo.list({ enabledOnly: true });
      for (const rule of rules) {
        if (rule.scope === 'group' && !parsed.isGroup) continue;
        if (rule.scope === 'private' && parsed.isGroup) continue;
        if (rule.chat_jid && rule.chat_jid !== parsed.chatJid) continue;
        let hit = false;
        if (rule.match_type === 'exact') hit = parsed.text.toLowerCase() === rule.keyword.toLowerCase();
        else if (rule.match_type === 'regex' && isSafeRegex(rule.keyword)) hit = new RegExp(rule.keyword, 'i').test(parsed.text);
        else hit = parsed.text.toLowerCase().includes(rule.keyword.toLowerCase());
        if (hit) {
          autoRepliesRepo.hit(rule.id);
          statsRepo.increment('messages_sent', 1);
          await sock.sendMessage(parsed.chatJid, { text: rule.response }, { quoted: msg });
          break;
        }
      }
    }
  }
}

export { sendInteractiveMainMenu };
