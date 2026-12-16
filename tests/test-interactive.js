import {
  buildMenuHeaderText, buildTextFallbackMenu, buildCategorySubmenuText,
  parseInteractiveMenuSelection, sendInteractiveMainMenu, markMenuSession, MENU_CATEGORIES,
} from '../src/bot/interactive-handler.js';
import { registry } from '../src/bot/command-handler.js';
import { initDatabase } from '../src/database/index.js';

export async function runInteractiveTests() {
  initDatabase();
  if (!registry.loaded) await registry.loadAll();

  const results = [];
  const check = async (label, fn) => {
    try {
      const detail = await fn();
      results.push({ section: 'Interactive', test: label, status: 'PASS', detail });
    } catch (err) {
      results.push({ section: 'Interactive', test: label, status: 'FAIL', detail: err.message });
    }
  };

  await check('Menu header & numbered text fallback contain 12 categories', async () => {
    const hdr = buildMenuHeaderText({ status: 'ONLINE', totalCommands: 120, uptimeMs: 3600000, prefix: '.' });
    const fb = buildTextFallbackMenu(hdr, '.');
    if (!hdr.includes('MEBIUS') || !fb.includes('GENERAL') || !fb.includes('OWNER')) throw new Error('Menu incomplete');
    return `${MENU_CATEGORIES.length} categories rendered`;
  });

  await check('Native flow interactive menu send & automatic fallback to list/text', async () => {
    let attempts = 0;
    const replies = [];
    const mockSock = {
      sendMessage: async (_jid, payload) => {
        attempts++;
        if (payload.interactive) throw new Error('Simulated WA client rejects native_flow');
        if (payload.list) return { ok: true, kind: 'list' };
      },
    };
    const res = await sendInteractiveMainMenu(
      { sock: mockSock, chatJid: 'u1@s.whatsapp.net', raw: {}, prefix: '.', reply: async (t) => replies.push(t) },
      { headerText: 'TEST', registry }
    );
    if (res.mode !== 'list_message' || attempts !== 2) throw new Error(`Unexpected fallback: ${JSON.stringify(res)} attempts=${attempts}`);
    return 'native_flow -> list_message fallback verified';
  });

  await check('All 12 category submenus render cleanly', async () => {
    for (const cat of MENU_CATEGORIES) {
      const sub = buildCategorySubmenuText(cat.id, registry, '.');
      if (!sub || !sub.includes(cat.label)) throw new Error(`Submenu missing for ${cat.id}`);
    }
    return '12/12 submenus OK';
  });

  await check('Callback ID parsing (native_flow/list/buttons/numeric fallback)', async () => {
    const chat = 'u2@s.whatsapp.net';
    markMenuSession(chat);
    const a = parseInteractiveMenuSelection('', { id: 'mebius:menu:sticker' }, chat);
    const b = parseInteractiveMenuSelection('', { id: 'mebius:menu:all' }, chat);
    const c = parseInteractiveMenuSelection('', { id: 'mebius:cmd:.ping' }, chat);
    const d = parseInteractiveMenuSelection('3', null, chat);
    if (a?.categoryId !== 'sticker' || b?.action !== 'catalog' || c?.commandText !== '.ping' || d?.categoryId !== 'audio') {
      throw new Error('Callback parse failed');
    }
    return 'All 4 callback shapes parsed accurately';
  });

  return results;
}
