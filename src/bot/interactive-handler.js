import { settingsRepo } from '../database/repositories.js';
import { renderWhatsAppMessage } from '../services/layout-engine.js';
import { getMenuPromoLine, getMenuMediaConfig, getMenuMediaFilePath } from '../services/menu-media-service.js';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';
import fs from 'fs';

export const MENU_CATEGORIES = [
  { id: 'general', num: '1', label: 'GENERAL', title: 'General', icon: '⚡', desc: 'Menu, ping, info, profil & laporan' },
  { id: 'sticker', num: '2', label: 'STICKER', title: 'Sticker Maker', icon: '🖼️', desc: 'Sticker, circle, crop, WM & emojimix' },
  { id: 'audio', num: '3', label: 'AUDIO', title: 'Audio Processing', icon: '🎵', desc: 'MP3, bass, deep, nightcore & efek' },
  { id: 'image', num: '4', label: 'IMAGE', title: 'Image Processing', icon: '🎨', desc: 'Blur, sharpen, flip, rotate & removebg' },
  { id: 'video', num: '5', label: 'VIDEO', title: 'Video Processing', icon: '🎬', desc: 'Compress, GIF, mute, speed & merge' },
  { id: 'downloader', num: '6', label: 'DOWNLOADER', title: 'Downloader', icon: '⬇️', desc: 'TikTok, X, Pinterest, IG, FB & YT' },
  { id: 'group', num: '7', label: 'GROUP', title: 'Group Management', icon: '👥', desc: 'Open/close, add, kick, tagall & link' },
  { id: 'automation', num: '8', label: 'AUTOMATION', title: 'Automation', icon: '🤖', desc: 'Auto read/react/reply, anti-spam/link' },
  { id: 'fun', num: '9', label: 'FUN', title: 'Fun & Games', icon: '🎮', desc: 'Joke, pantun, tebak gambar & kata' },
  { id: 'ai', num: '10', label: 'AI TOOLS', title: 'AI Tools', icon: '🧠', desc: 'AI chat, translate, ringkas & kode' },
  { id: 'utility', num: '11', label: 'UTILITY', title: 'Utility', icon: '🧰', desc: 'Kalkulator, QR, cuaca, kurs & sandi' },
  { id: 'owner', num: '12', label: 'OWNER', title: 'Owner & System', icon: '👑', desc: 'Prefix, maintenance, backup & sistem' },
];

export function buildMenuHeaderText({ status = 'ONLINE', totalCommands = 121, uptimeMs = 0, prefix = '.', pushname = 'User', sender = '-' } = {}) {
  const promo = getMenuPromoLine();
  return renderWhatsAppMessage({
    scope: 'menu',
    title: 'MENU UTAMA',
    command: 'menu',
    pushname,
    sender,
    status,
    uptimeMs,
    totalCommands,
    body: `Pilih kategori menu di bawah untuk melihat command (prefix *${prefix}*):\n${promo}`,
  });
}

export function buildTextFallbackMenu(headerText, prefix = '.') {
  const promo = getMenuPromoLine();
  const lines = [headerText, ''];
  for (const cat of MENU_CATEGORIES) {
    lines.push(`${cat.num}. ${cat.icon} *${cat.label}* — ${cat.desc}`);
  }
  lines.push('');
  lines.push(`Balas angka *1–12*, ketik *${prefix}menu <kategori>*, atau *${prefix}allmenu* untuk katalog lengkap.`);
  lines.push(promo);
  return lines.join('\n');
}

export function buildCategorySubmenuText(categoryId, registry, prefix = '.') {
  const cat = MENU_CATEGORIES.find((c) => c.id === categoryId);
  if (!cat) return null;
  const cmds = registry
    .getByCategory(categoryId)
    .sort((a, b) => (a.order || 999) - (b.order || 999));

  const lines = [
    `╭━━━「 ${cat.icon} ${cat.label} 」━━━╮`,
    `┃ Total: ${cmds.length} command`,
    `╰━━━━━━━━━━━━━━━━━━╯`,
    '',
  ];
  for (const cmd of cmds) {
    const badge = cmd.ownerOnly ? ' [OWNER]' : cmd.adminOnly ? ' [ADMIN]' : cmd.needsConfig ? ' [API]' : '';
    lines.push(`• *${prefix}${cmd.name}*${badge}\n  ${cmd.description}${cmd.usage ? `\n  _Pakai: ${prefix}${cmd.usage}_` : ''}`);
  }
  lines.push('');
  lines.push(`Ketik *${prefix}menu* untuk kembali atau *${prefix}allmenu* untuk semua command.`);
  lines.push(getMenuPromoLine());
  return lines.join('\n');
}

// Tracks chats awaiting numeric submenu selection (with TTL)
const menuSessions = new Map();

export function markMenuSession(chatJid, ttlMs = 3 * 60 * 1000) {
  menuSessions.set(chatJid, Date.now() + ttlMs);
  if (menuSessions.size > 500) {
    const oldest = menuSessions.keys().next().value;
    menuSessions.delete(oldest);
  }
}

export function isMenuSessionActive(chatJid) {
  const exp = menuSessions.get(chatJid);
  if (!exp) return false;
  if (Date.now() > exp) {
    menuSessions.delete(chatJid);
    return false;
  }
  return true;
}

export function parseInteractiveMenuSelection(text, interactive = null, chatJid = '') {
  // 1. Real Baileys button / list / native_flow callback ID
  const rawId = String(interactive?.id || interactive?.params?.id || '').trim();
  if (rawId.startsWith('mebius:menu:')) {
    const catId = rawId.replace('mebius:menu:', '').toLowerCase();
    if (catId === 'all') return { action: 'catalog' };
    if (catId === 'home') return { action: 'home' };
    if (MENU_CATEGORIES.some((c) => c.id === catId)) return { action: 'category', categoryId: catId };
  }
  if (rawId.startsWith('mebius:cmd:')) {
    return { action: 'command', commandText: rawId.replace('mebius:cmd:', '') };
  }

  // 2. Numeric reply fallback when menu was recently sent
  const trimmed = String(text || '').trim();
  if (/^(?:[1-9]|1[0-2])$/.test(trimmed) && isMenuSessionActive(chatJid)) {
    const cat = MENU_CATEGORIES.find((c) => c.num === trimmed);
    if (cat) return { action: 'category', categoryId: cat.id };
  }
  return null;
}

export async function sendInteractiveMainMenu(ctx, { headerText, registry }) {
  const { sock, chatJid, reply, prefix } = ctx;
  const mode = settingsRepo.get('interactive_mode', 'auto');
  markMenuSession(chatJid);

  const sections = [
    {
      title: 'Kategori Command (A–F)',
      rows: MENU_CATEGORIES.slice(0, 6).map((c) => ({
        id: `mebius:menu:${c.id}`,
        title: `${c.icon} ${c.label}`,
        description: c.desc,
      })),
    },
    {
      title: 'Kategori Command (G–L)',
      rows: [
        ...MENU_CATEGORIES.slice(6).map((c) => ({
          id: `mebius:menu:${c.id}`,
          title: `${c.icon} ${c.label}`,
          description: c.desc,
        })),
        {
          id: 'mebius:menu:all',
          title: '📚 SEMUA 121 COMMAND (.allmenu)',
          description: 'Tampilkan katalog lengkap 121 command',
        },
      ],
    },
  ];

  const fallbackText = buildTextFallbackMenu(headerText, prefix);
  const mediaCfg = getMenuMediaConfig();
  const menuImg = mediaCfg.menuImage ? getMenuMediaFilePath('image') : null;
  const menuAud = mediaCfg.menuAudio ? getMenuMediaFilePath('audio') : null;
  const promoLine = getMenuPromoLine();

  async function sendOptionalMenuAudio() {
    if (!menuAud || !sock || typeof sock.sendMessage !== 'function') return;
    try {
      await sock.sendMessage(
        chatJid,
        {
          audio: fs.readFileSync(menuAud.path),
          mimetype: menuAud.mime || 'audio/ogg; codecs=opus',
          ptt: Boolean(mediaCfg.audioPtt),
        },
        { quoted: ctx.raw }
      );
    } catch (err) {
      logger.warn('interactive', 'menu_audio_failed', err.message);
    }
  }

  if (!sock || typeof sock.sendMessage !== 'function' || mode === 'text') {
    if (menuImg && sock && typeof sock.sendMessage === 'function') {
      await sock.sendMessage(chatJid, { image: fs.readFileSync(menuImg.path), caption: fallbackText }, { quoted: ctx.raw });
    } else {
      await reply(fallbackText);
    }
    await sendOptionalMenuAudio();
    return { mode: 'text_fallback', sent: true, sentImage: Boolean(menuImg), sentAudio: Boolean(menuAud) };
  }

  // If custom banner image is configured for .menu, send it cleanly above interactive menu
  if (menuImg) {
    try {
      await sock.sendMessage(
        chatJid,
        { image: fs.readFileSync(menuImg.path), caption: `MEBIUS • ${promoLine}` },
        { quoted: ctx.raw }
      );
    } catch (err) {
      logger.warn('interactive', 'menu_image_failed', err.message);
    }
  }

  // Strategy 1: Baileys 7.2.3 native interactive single_select + quick_reply buttons
  if (mode === 'auto' || mode === 'native') {
    try {
      await sock.sendMessage(
        chatJid,
        {
          interactive: {
            header: { title: `${settingsRepo.get('bot_name', config.botName)} CONTROL PANEL` },
            body: headerText,
            footer: `${promoLine} | Fallback: balas 1–12`,
            nativeFlow: {
              buttons: [
                {
                  type: 'single_select',
                  title: '📂 Pilih Kategori Menu',
                  sections,
                },
                {
                  type: 'quick_reply',
                  id: 'mebius:menu:all',
                  text: '📚 Semua Command',
                },
                {
                  type: 'quick_reply',
                  id: 'mebius:cmd:.ping',
                  text: '⚡ Ping Bot',
                },
              ],
            },
          },
        },
        { quoted: ctx.raw }
      );
      await sendOptionalMenuAudio();
      return { mode: 'interactive_native_flow', sent: true, sentImage: Boolean(menuImg), sentAudio: Boolean(menuAud) };
    } catch (err) {
      logger.warn('interactive', 'native_flow_fallback', `Native interactive fallback ke list: ${err.message}`);
    }
  }

  // Strategy 2: Legacy single-select listMessage (supported on many WhatsApp Android clients)
  if (mode === 'auto' || mode === 'list') {
    try {
      await sock.sendMessage(
        chatJid,
        {
          list: {
            title: `${settingsRepo.get('bot_name', config.botName)} MENU`,
            body: headerText,
            buttonText: 'Pilih Kategori',
            footer: `${promoLine} | Balas 1–12`,
            sections,
          },
        },
        { quoted: ctx.raw }
      );
      await sendOptionalMenuAudio();
      return { mode: 'list_message', sent: true, sentImage: Boolean(menuImg), sentAudio: Boolean(menuAud) };
    } catch (err) {
      logger.warn('interactive', 'list_fallback', `List message fallback ke text: ${err.message}`);
    }
  }

  // Strategy 3: Guaranteed universal numbered text fallback
  await reply(fallbackText);
  await sendOptionalMenuAudio();
  return { mode: 'text_fallback', sent: true, sentImage: Boolean(menuImg), sentAudio: Boolean(menuAud) };
}
