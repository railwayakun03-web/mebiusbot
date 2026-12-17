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

  buildFullCatalogText(prefix = '.', overrideConfig = null) {
    const cfg = overrideConfig ? normalizeAllmenuConfig(overrideConfig) : getAllmenuConfig();
    const catLabels = {
      general: 'GENERAL',
      sticker: 'STICKER MAKER',
      audio: 'AUDIO PROCESSING',
      image: 'IMAGE PROCESSING',
      video: 'VIDEO PROCESSING',
      downloader: 'DOWNLOADER',
      group: 'GROUP MANAGEMENT',
      automation: 'AUTOMATION',
      fun: 'FUN & GAMES',
      ai: 'AI TOOLS',
      utility: 'UTILITY',
      owner: 'OWNER & SYSTEM',
    };
    const sepMap = {
      line: '────────────────────',
      double: '════════════════════',
      dot: '· · · · · · · · · ·',
      space: '',
    };
    const sep = sepMap[cfg.groupSeparator] ?? sepMap.line;
    const enabled = Array.isArray(cfg.enabledCategories) && cfg.enabledCategories.length
      ? CATEGORY_ORDER.filter((c) => cfg.enabledCategories.includes(c))
      : CATEGORY_ORDER;

    const totalVisible = enabled.reduce((acc, c) => acc + this.getByCategory(c).length, 0);
    const title = String(cfg.headerTitle || 'MEBIUS COMMAND CENTER').trim();
    const footer = String(cfg.footerText || `Ketik {prefix}help <cmd> untuk detail • BimzOfficial`).replace(/\{prefix\}/g, prefix);

    const badgeOf = (c) => {
      if (!cfg.showBadges) return '';
      if (c.ownerOnly) return ' [O]';
      if (c.adminOnly) return ' [A]';
      if (c.needsConfig) return ' [API]';
      return '';
    };
    const aliasOf = (c) => {
      if (!cfg.showAliases || !c.aliases?.length) return '';
      return ` (${c.aliases.slice(0, 2).join(', ')})`;
    };
    const padRight = (str, len) => str.length >= len ? str : str + ' '.repeat(len - str.length);

    const lines = [];
    // Clean header matching chosen preset
    if (cfg.style === 'box_grid') {
      lines.push(`╭━━━「 *${title}* 」━━━╮`);
      lines.push(`┃ Prefix: *${prefix}*  •  Total: *${totalVisible}* cmd`);
      lines.push(`┃ Kategori: *${enabled.length}*  •  Style: Box Grid`);
      lines.push(`╰━━━━━━━━━━━━━━━━━━━━━━━━━╯`);
    } else if (cfg.style === 'cyber_index') {
      lines.push(`◢◤ *${title}* ◥◣`);
      lines.push(`\`[PREFIX:${prefix}] [CMD:${totalVisible}] [CAT:${enabled.length}]\``);
    } else if (cfg.style === 'compact_one_line') {
      lines.push(`*${title}* (${totalVisible} cmd · prefix \`${prefix}\`)`);
    } else if (cfg.style === 'minimal_list') {
      lines.push(`*${title}*`);
      lines.push(`_${totalVisible} commands • Prefix ${prefix}_`);
    } else if (cfg.style === 'numbered_table') {
      lines.push(`*${title}*`);
      lines.push(`Prefix: \`${prefix}\` | Total: *${totalVisible}* | Kategori: *${enabled.length}*`);
      lines.push('══════════════════════════');
    } else {
      // tree_clean (default — super neat, zero clutter!)
      lines.push(`┌──「 *${title}* 」`);
      lines.push(`│ Prefix : \`${prefix}\``);
      lines.push(`│ Total  : *${totalVisible}* command (${enabled.length} kategori)`);
      lines.push(`└──────────────────────`);
    }

    lines.push('');

    enabled.forEach((cat, idx) => {
      const cmds = this.getByCategory(cat);
      if (!cmds.length) return;
      const label = catLabels[cat] || cat.toUpperCase();
      const catNum = String(idx + 1).padStart(2, '0');

      if (cfg.style === 'box_grid') {
        lines.push(`╭─ *${catNum}. ${label}* (${cmds.length})`);
        if (cfg.showDescriptions) {
          for (const c of cmds) {
            lines.push(`│ • *${prefix}${c.name}*${aliasOf(c)}${badgeOf(c)}`);
            lines.push(`│   _${c.description}_`);
          }
        } else {
          for (let i = 0; i < cmds.length; i += 2) {
            const left = `${prefix}${cmds[i].name}${badgeOf(cmds[i])}`;
            const right = cmds[i + 1] ? `${prefix}${cmds[i + 1].name}${badgeOf(cmds[i + 1])}` : '';
            lines.push(right ? `│ \`${padRight(left, 14)}\`  \`${right}\`` : `│ \`${left}\``);
          }
        }
        lines.push(`╰────────────────────`);
      } else if (cfg.style === 'compact_one_line') {
        const joined = cmds.map((c) => `${prefix}${c.name}${badgeOf(c)}`).join(' · ');
        lines.push(`*${label}* (${cmds.length}): ${joined}`);
      } else if (cfg.style === 'cyber_index') {
        lines.push(`// *${catNum} ${label}* [${cmds.length}]`);
        if (cfg.showDescriptions) {
          for (const c of cmds) {
            lines.push(`› \`${prefix}${c.name}\`${aliasOf(c)}${badgeOf(c)} — ${c.description}`);
          }
        } else {
          lines.push(`› ${cmds.map((c) => `\`${prefix}${c.name}\`${badgeOf(c)}`).join('  ')}`);
        }
      } else if (cfg.style === 'minimal_list') {
        lines.push(`*${label}* · _${cmds.length}_`);
        if (cfg.showDescriptions) {
          for (const c of cmds) {
            lines.push(`  • ${prefix}${c.name}${aliasOf(c)}${badgeOf(c)} — _${c.description}_`);
          }
        } else {
          lines.push(`  ${cmds.map((c) => `${prefix}${c.name}${badgeOf(c)}`).join('  ·  ')}`);
        }
      } else if (cfg.style === 'numbered_table') {
        lines.push(`*[${catNum}] ${label}* (${cmds.length})`);
        for (const c of cmds) {
          const n = String(c.order || '•').padStart(3, ' ');
          const cmdLabel = `${prefix}${c.name}${badgeOf(c)}`;
          if (cfg.showDescriptions) {
            lines.push(`\`${n}.\` *${cmdLabel}*${aliasOf(c)} — ${c.description}`);
          } else {
            lines.push(`\`${n}.\` ${cmdLabel}${aliasOf(c)}`);
          }
        }
      } else {
        // tree_clean (default!)
        lines.push(`┌─ *${catNum}. ${label}* (${cmds.length})`);
        if (cfg.showDescriptions) {
          cmds.forEach((c, i) => {
            const branch = i === cmds.length - 1 ? '└' : '├';
            lines.push(`${branch}─ *${prefix}${c.name}*${aliasOf(c)}${badgeOf(c)} — _${c.description}_`);
          });
        } else {
          for (let i = 0; i < cmds.length; i += 2) {
            const isLast = i + 2 >= cmds.length;
            const branch = isLast ? '└' : '├';
            const left = `${prefix}${cmds[i].name}${badgeOf(cmds[i])}`;
            const right = cmds[i + 1] ? `${prefix}${cmds[i + 1].name}${badgeOf(cmds[i + 1])}` : '';
            lines.push(right ? `${branch}─ ${padRight(left, 15)} ${right}` : `${branch}─ ${left}`);
          }
        }
      }

      if (idx < enabled.length - 1) {
        if (sep && cfg.style !== 'box_grid' && cfg.style !== 'compact_one_line') {
          lines.push(sep);
        } else {
          lines.push('');
        }
      }
    });

    lines.push('');
    if (cfg.showBadges) {
      lines.push('_Ket: [O] Owner • [A] Admin • [API] Butuh API Key_');
    }
    lines.push(footer);
    // Always promote configured website domain in every .allmenu output
    const site = _settingsRepoRef ? String(_settingsRepoRef.get('bot_website', 'https://mebiusbot.dpdns.org') || 'https://mebiusbot.dpdns.org').trim() : 'https://mebiusbot.dpdns.org';
    if (site && !footer.includes(site.replace(/^https?:\/\//, ''))) {
      lines.push(`Website: ${site}`);
    }
    return lines.join('\n');
  }
}

export const ALLMENU_STYLES = [
  { id: 'tree_clean', label: 'Tree Clean (Rapi 2-Kolom)', desc: 'Struktur pohon Unicode 2 kolom — tidak berantakan di layar HP.' },
  { id: 'box_grid', label: 'Box Grid (Kotak Rounded)', desc: 'Kotak rapi per kategori dengan monospace grid 2 kolom.' },
  { id: 'minimal_list', label: 'Minimal List (Apple Style)', desc: 'Sangat bersih, spasi lega, mudah dipindai sekilas.' },
  { id: 'numbered_table', label: 'Numbered Table (Indeks #)', desc: 'Daftar bernomor 001–121 lurus dan terstruktur.' },
  { id: 'cyber_index', label: 'Cyber Index (Tech)', desc: 'Header // kategori dengan command monospace rapi.' },
  { id: 'compact_one_line', label: 'Compact (Super Ringkas)', desc: 'Semua 121 command muat setengah layar WhatsApp.' },
];

export const DEFAULT_ALLMENU_CONFIG = {
  style: 'tree_clean',
  showDescriptions: false,
  showAliases: false,
  showBadges: true,
  groupSeparator: 'space',
  headerTitle: 'MEBIUS COMMAND CENTER',
  footerText: 'Ketik {prefix}help <cmd> untuk detail • BimzOfficial',
  enabledCategories: [],
};

export function normalizeAllmenuConfig(raw = {}) {
  const validStyles = ALLMENU_STYLES.map((s) => s.id);
  const validSeps = ['line', 'double', 'dot', 'space'];
  return {
    style: validStyles.includes(raw.style) ? raw.style : DEFAULT_ALLMENU_CONFIG.style,
    showDescriptions: Boolean(raw.showDescriptions),
    showAliases: Boolean(raw.showAliases),
    showBadges: raw.showBadges !== undefined ? Boolean(raw.showBadges) : true,
    groupSeparator: validSeps.includes(raw.groupSeparator) ? raw.groupSeparator : 'space',
    headerTitle: String(raw.headerTitle || DEFAULT_ALLMENU_CONFIG.headerTitle).trim().slice(0, 60),
    footerText: String(raw.footerText || DEFAULT_ALLMENU_CONFIG.footerText).trim().slice(0, 140),
    enabledCategories: Array.isArray(raw.enabledCategories)
      ? raw.enabledCategories.filter((c) => CATEGORY_ORDER.includes(c))
      : [],
  };
}

let _settingsRepoRef = null;
export function attachSettingsRepoForAllmenu(repo) {
  _settingsRepoRef = repo;
}

export function getAllmenuConfig() {
  try {
    if (!_settingsRepoRef) return { ...DEFAULT_ALLMENU_CONFIG };
    const raw = _settingsRepoRef.get('allmenu_config', '');
    if (!raw) return { ...DEFAULT_ALLMENU_CONFIG };
    return normalizeAllmenuConfig(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_ALLMENU_CONFIG };
  }
}

export function saveAllmenuConfig(patch = {}, actor = 'admin') {
  const next = normalizeAllmenuConfig({ ...getAllmenuConfig(), ...patch });
  if (_settingsRepoRef) {
    _settingsRepoRef.set('allmenu_config', JSON.stringify(next), actor);
  }
  return next;
}

export const registry = new CommandRegistry();
export default registry;
