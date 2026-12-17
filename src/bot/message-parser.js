import { getContentType, getInteractiveResponse, downloadMediaMessage } from '@whiskeysockets/baileys';
import { isGroupJid, jidToPhone } from '../utils/helpers.js';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

export function unwrapMessageContent(rawMsg) {
  let m = rawMsg;
  for (let i = 0; i < 6 && m; i++) {
    if (m.ephemeralMessage?.message) { m = m.ephemeralMessage.message; continue; }
    if (m.viewOnceMessage?.message) { m = m.viewOnceMessage.message; continue; }
    if (m.viewOnceMessageV2?.message) { m = m.viewOnceMessageV2.message; continue; }
    if (m.documentWithCaptionMessage?.message) { m = m.documentWithCaptionMessage.message; continue; }
    if (m.audioStickerMessage?.message) { m = m.audioStickerMessage.message; continue; }
    break;
  }
  return m || {};
}

export function getMediaInfo(messageContent) {
  if (!messageContent) return null;
  const type = getContentType(messageContent);
  if (!type) return null;
  const map = {
    imageMessage: { kind: 'image', ext: '.jpg', defaultMime: 'image/jpeg' },
    videoMessage: { kind: 'video', ext: '.mp4', defaultMime: 'video/mp4' },
    audioMessage: { kind: 'audio', ext: '.ogg', defaultMime: 'audio/ogg' },
    stickerMessage: { kind: 'sticker', ext: '.webp', defaultMime: 'image/webp' },
    documentMessage: { kind: 'document', ext: '.bin', defaultMime: 'application/octet-stream' },
  };
  if (!map[type]) return null;
  const node = messageContent[type];
  const fileLength = Number(node?.fileLength?.low ?? node?.fileLength ?? 0);
  return {
    type,
    kind: map[type].kind,
    mime: node?.mimetype || map[type].defaultMime,
    ext: map[type].ext,
    fileName: node?.fileName || '',
    fileLength,
    isAnimated: Boolean(node?.isAnimated),
    hasSound: Boolean(node?.audioMessage || messageContent?.audioStickerMessage),
    isPtt: Boolean(node?.ptt),
    seconds: Number(node?.seconds || 0),
    node,
  };
}

export function parseIncomingMessage(msg, prefix = '.') {
  const key = msg?.key || {};
  const chatJid = key.remoteJid || '';
  const isGroup = isGroupJid(chatJid);
  const senderJid = isGroup ? (key.participant || msg.participant || chatJid) : (key.fromMe ? 'self' : chatJid);
  const senderPhone = jidToPhone(senderJid);
  const senderName = msg.pushName || senderPhone || 'Pengguna';
  const content = unwrapMessageContent(msg.message);
  const messageType = getContentType(content) || 'unknown';

  // Interactive response detection (Baileys 7.2.3 native)
  let interactive = null;
  try {
    interactive = getInteractiveResponse(msg) || null;
  } catch {
    interactive = null;
  }

  let text = '';
  if (content.conversation) text = content.conversation;
  else if (content.extendedTextMessage?.text) text = content.extendedTextMessage.text;
  else if (content.imageMessage?.caption) text = content.imageMessage.caption;
  else if (content.videoMessage?.caption) text = content.videoMessage.caption;
  else if (content.documentMessage?.caption) text = content.documentMessage.caption;
  else if (interactive?.id) text = interactive.id;
  else if (interactive?.text) text = interactive.text;

  // Quoted message
  const contextInfo = content[messageType]?.contextInfo || content.extendedTextMessage?.contextInfo || null;
  const quotedRaw = contextInfo?.quotedMessage ? unwrapMessageContent(contextInfo.quotedMessage) : null;
  const quotedText = quotedRaw
    ? (quotedRaw.conversation || quotedRaw.extendedTextMessage?.text || quotedRaw.imageMessage?.caption || quotedRaw.videoMessage?.caption || '')
    : '';
  const quotedMedia = quotedRaw ? getMediaInfo(quotedRaw) : null;
  const directMedia = getMediaInfo(content);
  const mentionedJids = Array.isArray(contextInfo?.mentionedJid) ? contextInfo.mentionedJid : [];

  const trimmed = String(text || '').trim();
  let isCommand = false;
  let command = '';
  let rawArgs = '';
  let args = [];

  if (prefix && trimmed.startsWith(prefix) && trimmed.length > prefix.length) {
    const withoutPrefix = trimmed.slice(prefix.length).trim();
    const firstSpace = withoutPrefix.search(/\s/);
    if (firstSpace === -1) {
      command = withoutPrefix.toLowerCase();
      rawArgs = '';
      args = [];
    } else {
      command = withoutPrefix.slice(0, firstSpace).toLowerCase();
      rawArgs = withoutPrefix.slice(firstSpace + 1).trim();
      args = rawArgs.split(/\s+/).filter(Boolean);
    }
    if (/^[a-z0-9_-]{1,24}$/i.test(command)) {
      isCommand = true;
    }
  }

  return {
    raw: msg,
    id: key.id || '',
    chatJid,
    senderJid,
    senderPhone,
    senderName,
    isGroup,
    isFromMe: Boolean(key.fromMe),
    messageType,
    content,
    text: trimmed,
    interactive,
    prefix,
    isCommand,
    command,
    rawArgs,
    args,
    directMedia,
    quotedRaw,
    quotedText,
    quotedMedia,
    quotedKey: contextInfo?.stanzaId ? { remoteJid: chatJid, id: contextInfo.stanzaId, participant: contextInfo.participant } : null,
    mentionedJids,
    timestampMs: Number(msg.messageTimestamp || 0) ? Number(msg.messageTimestamp) * 1000 : Date.now(),
  };
}

export function createMediaDownloader(sock) {
  return async (parsed, target = 'auto') => {
    let mediaInfo = null;
    let fakeMsg = null;

    if (target === 'direct' || (target === 'auto' && parsed.directMedia)) {
      mediaInfo = parsed.directMedia;
      fakeMsg = parsed.raw;
    } else if (target === 'quoted' || (target === 'auto' && parsed.quotedMedia)) {
      mediaInfo = parsed.quotedMedia;
      fakeMsg = { key: parsed.quotedKey || parsed.raw.key, message: parsed.quotedRaw };
    }
    if (!mediaInfo || !fakeMsg) return null;

    const maxBytes = config.maxUploadSizeMb * 1024 * 1024;
    if (mediaInfo.fileLength && mediaInfo.fileLength > maxBytes) {
      throw new Error(`Ukuran media (${(mediaInfo.fileLength / 1048576).toFixed(2)} MB) melebihi batas maksimal ${config.maxUploadSizeMb} MB.`);
    }

    const buffer = await downloadMediaMessage(
      fakeMsg,
      'buffer',
      {},
      { logger, reuploadRequest: sock?.updateMediaMessage }
    );
    if (buffer.length > maxBytes) {
      throw new Error(`Ukuran media (${(buffer.length / 1048576).toFixed(2)} MB) melebihi batas maksimal ${config.maxUploadSizeMb} MB.`);
    }
    return { buffer, ...mediaInfo };
  };
}
