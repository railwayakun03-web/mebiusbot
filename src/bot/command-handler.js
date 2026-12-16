import fs from 'fs';
import path from 'path';
import { pathToFileURL, fileURLToPath } from 'url';
import { logger } from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const COMMANDS_ROOT = path.resolve(__dirname, '..', 'commands');

export const CATEGORY_ORDER = [
  'general', 'sticker', 'audio', 'image', 'video', 'downloader',
  'group', 'automation', 'fun', 'ai', 'utility', 'owner',
];

export class CommandRegistry {
  constructor() {
    this.commands = new Map(); // primary name -> command obj
    this.aliases = new Map(); // alias -> primary name
    this.loaded = false;
  }

  async loadAll(commandsRoot = COMMANDS_ROOT) {
    this.commands.clear();
    this.aliases.clear();

    if (!fs.existsSync(commandsRoot)) {
      throw new Error(`Direktori commands tidak ditemukan: ${commandsRoot}`);
    }

    const categories = fs
      .readdirSync(commandsRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort((a, b) => {
        const ia = CATEGORY_ORDER.indexOf(a);
        const ib = CATEGORY_ORDER.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });

    for (const category of categories) {
      const catDir = path.join(commandsRoot, category);
      const files = fs.readdirSync(catDir).filter((f) => f.endsWith('.js')).sort();
      for (const file of files) {
        const fullPath = path.join(catDir, file);
        const mod = await import(`${pathToFileURL(fullPath).href}?v=${Date.now()}`);
        const cmd = mod.default || mod.command;
        if (!cmd || !cmd.name || typeof cmd.execute !== 'function') {
          logger.warn('command', 'invalid_command_file', `Melewati file command tidak valid: ${category}/${file}`);
          continue;
        }
        const name = String(cmd.name).toLowerCase();
        if (this.commands.has(name)) {
          throw new Error(`Duplikasi nama command terdeteksi: "${name}" di ${category}/${file}`);
        }
        const normalized = {
          ...cmd,
          name,
          category: cmd.category || category,
          aliases: Array.isArray(cmd.aliases) ? cmd.aliases.map((a) => a.toLowerCase()) : [],
          file: `${category}/${file}`,
        };
        this.commands.set(name, normalized);
        for (const alias of normalized.aliases) {
          if (!this.commands.has(alias) && !this.aliases.has(alias)) {
            this.aliases.set(alias, name);
          }
        }
      }
    }

    this.loaded = true;
    logger.info('command', 'registry_loaded', `Auto-loader memuat ${this.commands.size} command unik (${this.aliases.size} alias).`);
    return this.commands.size;
  }

  get(nameOrAlias) {
    const key = String(nameOrAlias || '').toLowerCase();
    if (this.commands.has(key)) return this.commands.get(key);
    const target = this.aliases.get(key);
    return target ? this.commands.get(target) : null;
  }

  getAll() {
    return Array.from(this.commands.values()).sort((a, b) => (a.order || 999) - (b.order || 999));
  }

  getByCategory(category) {
    return this.getAll().filter((c) => c.category === category);
  }

  getCatalogSummary() {
    const grouped = {};
    for (const cat of CATEGORY_ORDER) grouped[cat] = [];
    for (const cmd of this.getAll()) {
      if (!grouped[cmd.category]) grouped[cmd.category] = [];
      grouped[cmd.category].push({
        order: cmd.order || 0,
        name: cmd.name,
        category: cmd.category,
        description: cmd.description || '',
        usage: cmd.usage || cmd.name,
        aliases: cmd.aliases,
        ownerOnly: Boolean(cmd.ownerOnly),
        adminOnly: Boolean(cmd.adminOnly),
        botAdminRequired: Boolean(cmd.botAdminRequired),
        groupOnly: Boolean(cmd.groupOnly),
        needsConfig: Boolean(cmd.needsConfig),
        requiresMedia: Boolean(cmd.requiresMedia),
        file: cmd.file,
      });
    }
    return {
      total: this.commands.size,
      categories: CATEGORY_ORDER.map((cat) => ({
        id: cat,
        count: (grouped[cat] || []).length,
        commands: grouped[cat] || [],
      })),
    };
  }

  buildFullCatalogText(prefix = '.') {
    const labels = {
      general: 'A. GENERAL (1–10)',
      sticker: 'B. STICKER MAKER (11–20)',
      audio: 'C. AUDIO PROCESSING (21–30)',
      image: 'D. IMAGE PROCESSING (31–40)',
      video: 'E. VIDEO PROCESSING (41–50)',
      downloader: 'F. DOWNLOADER (51–60)',
      group: 'G. GROUP MANAGEMENT (61–70)',
      automation: 'H. AUTOMATION (71–80)',
      fun: 'I. FUN & ENTERTAINMENT (81–90)',
      ai: 'J. AI TOOLS (91–100)',
      utility: 'K. UTILITY (101–110)',
      owner: 'L. OWNER & SYSTEM (111–120)',
    };
    const lines = [
      '╭━━━「 MEBIUS — FULL CATALOG 」━━━╮',
      `┃ Total Command Aktif: ${this.commands.size}`,
      `┃ Prefix Saat Ini: ${prefix}`,
      '╰━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╯',
      '',
    ];
    for (const cat of CATEGORY_ORDER) {
      const cmds = this.getByCategory(cat);
      lines.push(`*${labels[cat] || cat.toUpperCase()}*`);
      for (const c of cmds) {
        const num = c.order ? `${c.order}. ` : '• ';
        const tag = c.ownerOnly ? ' [OWNER]' : c.adminOnly ? ' [ADMIN]' : c.needsConfig ? ' [API]' : '';
        lines.push(`${num}${prefix}${c.name} — ${c.description}${tag}`);
      }
      lines.push('');
    }
    lines.push(`Ketik *${prefix}help <command>* untuk detail penggunaan. Developer: BimzOfficial.`);
    return lines.join('\n');
  }
}

export const registry = new CommandRegistry();
export default registry;
