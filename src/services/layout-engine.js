import { getDb } from '../database/index.js';
import { settingsRepo, usersRepo } from '../database/repositories.js';
import { config } from '../config.js';
import { formatDuration } from '../utils/helpers.js';

export const LAYOUT_SCOPES = [
  { id: 'default', label: 'Default Global' },
  { id: 'menu', label: '.menu' },
  { id: 'help', label: '.help' },
  { id: 'ping', label: '.ping' },
  { id: 'runtime', label: '.runtime' },
  { id: 'owner', label: '.owner' },
  { id: 'info', label: '.info' },
  { id: 'allmenu', label: '.allmenu' },
  { id: 'downloader', label: 'Downloader' },
  { id: 'sticker', label: 'Sticker' },
  { id: 'ai', label: 'AI Tools' },
  { id: 'game', label: 'Fun & Games' },
  { id: 'group', label: 'Group Management' },
  { id: 'welcome', label: 'Welcome Message' },
  { id: 'goodbye', label: 'Goodbye Message' },
  { id: 'error', label: 'Error Message' },
  { id: 'success', label: 'Success Message' },
];

export const BUILTIN_LAYOUTS = [
  { slug: 'classic_text', name: 'Classic Text', category: 'general', border_style: 'line', accent_color: '#dc2626', emoji_set: 'minimal', font_style: 'normal', spacing: 1, list_style: 'dash', header_text: '*{{botname}} — {{title}}*', footer_text: '{{date}} {{time}} • {{ownername}}', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'modern_minimal', name: 'Modern Minimal', category: 'general', border_style: 'clean', accent_color: '#0f172a', emoji_set: 'none', font_style: 'normal', spacing: 1, list_style: 'dot', header_text: '「 {{botname}} 」 {{title}}', footer_text: '_{{botname}} • {{runtime}}_', template: '{{header}}\n{{body}}\n\n{{footer}}' },
  { slug: 'premium_box', name: 'Premium Box', category: 'premium', border_style: 'double', accent_color: '#b91c1c', emoji_set: 'minimal', font_style: 'normal', spacing: 1, list_style: 'arrow', header_text: '╔══「 {{botname}} 」══╗\n║ {{title}}\n╚══════════════════╝', footer_text: '━━━━━━━━━━━━━━━━━━\n{{ownername}} • {{status}}', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'cyber_neon', name: 'Cyber Neon', category: 'stylized', border_style: 'neon', accent_color: '#e11d48', emoji_set: 'tech', font_style: 'mono', spacing: 1, list_style: 'chevron', header_text: '┏━━◈ {{botname}} // {{title}} ◈━━┓', footer_text: '┗━━[ {{status}} | {{time}} | {{ownername}} ]━━┛', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'terminal_style', name: 'Terminal Style', category: 'tech', border_style: 'terminal', accent_color: '#059669', emoji_set: 'none', font_style: 'mono', spacing: 1, list_style: 'prompt', header_text: '```bash\nmebius@prod:~$ ./{{command}} --status={{status}}```', footer_text: '```ini\nuptime={{runtime}} | users={{totalusers}} | cmds={{totalcommands}}```', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'glass_style', name: 'Glass Style', category: 'stylized', border_style: 'thin', accent_color: '#2563eb', emoji_set: 'minimal', font_style: 'normal', spacing: 1, list_style: 'dot', header_text: '┌─ *{{title}}*\n│ _{{botname}} • {{date}}_', footer_text: '└─ {{ownername}} • {{runtime}}', template: '{{header}}\n│\n{{body}}\n│\n{{footer}}' },
  { slug: 'elegant_business', name: 'Elegant Business', category: 'business', border_style: 'line', accent_color: '#1e293b', emoji_set: 'none', font_style: 'normal', spacing: 1, list_style: 'number', header_text: '*{{botname}}*\n_{{title}}_', footer_text: '──────────────────\n{{ownername}} | {{date}} {{time}}', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'dark_luxury', name: 'Dark Luxury', category: 'premium', border_style: 'double', accent_color: '#991b1b', emoji_set: 'minimal', font_style: 'bold', spacing: 2, list_style: 'diamond', header_text: '◆━━━ *{{botname}}* ━━━◆\n    _{{title}}_', footer_text: '◆ {{ownername}} • {{status}} ◆', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'anime_style', name: 'Anime Style', category: 'creative', border_style: 'kawaii', accent_color: '#db2777', emoji_set: 'soft', font_style: 'normal', spacing: 1, list_style: 'star', header_text: '『 {{botname}} 』 • {{title}}\nHalo *{{pushname}}*!', footer_text: '─ {{botname}} × {{ownername}} ({{time}})', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'gradient_header', name: 'Gradient Header', category: 'stylized', border_style: 'block', accent_color: '#dc2626', emoji_set: 'minimal', font_style: 'bold', spacing: 1, list_style: 'bullet', header_text: '▓▒░ *{{botname}}* ░▒▓\n› *{{title}}*', footer_text: '░▒▓ {{ownername}} • {{time}} ▓▒░', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'welcome_card', name: 'Welcome Card', category: 'group', border_style: 'rounded', accent_color: '#10b981', emoji_set: 'minimal', font_style: 'normal', spacing: 1, list_style: 'bullet', header_text: '╭━━「 SELAMAT DATANG 」━━╮\n┃ Hai, *{{pushname}}*!\n╰━━━━━━━━━━━━━━━━━━━━╯', footer_text: 'Bot: {{botname}} • {{date}} {{time}}', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'information_card', name: 'Information Card', category: 'info', border_style: 'rounded', accent_color: '#2563eb', emoji_set: 'minimal', font_style: 'normal', spacing: 1, list_style: 'pipe', header_text: '╭──「 INFORMASI 」──╮\n│ *{{title}}*\n╰─────────────────╯', footer_text: 'Sumber: {{botname}} • {{date}}', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'command_list', name: 'Command List', category: 'menu', border_style: 'rounded', accent_color: '#dc2626', emoji_set: 'minimal', font_style: 'normal', spacing: 1, list_style: 'prefix', header_text: '╭━━━「 {{botname}} MENU 」━━━╮\n┃ Prefix: {{prefix}} | Total: {{totalcommands}}\n┃ User: {{pushname}}\n╰━━━━━━━━━━━━━━━━━━━━━━╯', footer_text: 'Ketik {{prefix}}help <cmd> untuk detail • {{ownername}}', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'downloader_card', name: 'Downloader Card', category: 'media', border_style: 'rounded', accent_color: '#0284c7', emoji_set: 'minimal', font_style: 'normal', spacing: 1, list_style: 'arrow', header_text: '╭━━「 MEBIUS DOWNLOADER 」━━╮\n┃ {{title}}\n╰━━━━━━━━━━━━━━━━━━━━━━╯', footer_text: 'Diproses oleh {{botname}} • {{time}}', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'media_result_card', name: 'Media Result Card', category: 'media', border_style: 'thin', accent_color: '#7c3aed', emoji_set: 'minimal', font_style: 'normal', spacing: 1, list_style: 'dot', header_text: '┌──「 MEDIA RESULT 」\n│ {{title}}', footer_text: '└── {{botname}} • {{runtime}}', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'profile_card', name: 'Profile Card', category: 'info', border_style: 'rounded', accent_color: '#0f172a', emoji_set: 'minimal', font_style: 'normal', spacing: 1, list_style: 'pipe', header_text: '╭━━「 PROFIL PENGGUNA 」━━╮\n┃ Nama: {{pushname}}\n┃ ID: {{sender}}\n╰━━━━━━━━━━━━━━━━━━━━━╯', footer_text: '{{botname}} • Total User: {{totalusers}}', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'owner_card', name: 'Owner Card', category: 'info', border_style: 'double', accent_color: '#b91c1c', emoji_set: 'minimal', font_style: 'bold', spacing: 1, list_style: 'diamond', header_text: '╔══「 OWNER {{botname}} 」══╗\n║ {{ownername}}\n╚════════════════════╝', footer_text: 'Status Bot: {{status}} • {{date}}', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'system_status_card', name: 'System Status Card', category: 'system', border_style: 'rounded', accent_color: '#059669', emoji_set: 'none', font_style: 'mono', spacing: 1, list_style: 'pipe', header_text: '╭──「 SYSTEM STATUS 」──╮\n│ Status  : {{status}}\n│ Runtime : {{runtime}}\n│ Command : {{totalcommands}}\n╰─────────────────────╯', footer_text: '{{date}} {{time}} • {{botname}}', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'bot_statistics_card', name: 'Bot Statistics Card', category: 'system', border_style: 'line', accent_color: '#dc2626', emoji_set: 'none', font_style: 'normal', spacing: 1, list_style: 'pipe', header_text: '*STATISTIK {{botname}}*\nUsers: {{totalusers}} | Commands: {{totalcommands}}', footer_text: 'Uptime: {{runtime}} • {{ownername}}', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'music_player_card', name: 'Music Player Card', category: 'media', border_style: 'rounded', accent_color: '#e11d48', emoji_set: 'minimal', font_style: 'normal', spacing: 1, list_style: 'arrow', header_text: '╭──「 NOW PLAYING 」──╮\n│ {{title}}\n│ ◁  ❚❚  ▷   ━━●──\n╰───────────────────╯', footer_text: '{{botname}} Audio Engine • {{time}}', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'movie_info_card', name: 'Movie Information Card', category: 'info', border_style: 'double', accent_color: '#b45309', emoji_set: 'minimal', font_style: 'normal', spacing: 1, list_style: 'star', header_text: '╔══「 MOVIE INFO 」══╗\n║ {{title}}\n╚══════════════════╝', footer_text: '{{botname}} • {{date}}', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'weather_info_card', name: 'Weather Information Card', category: 'info', border_style: 'rounded', accent_color: '#0284c7', emoji_set: 'minimal', font_style: 'normal', spacing: 1, list_style: 'bullet', header_text: '╭──「 INFO CUACA 」──╮\n│ {{title}}\n╰──────────────────╯', footer_text: 'Waktu: {{date}} {{time}} • {{botname}}', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'interactive_menu', name: 'Interactive Menu', category: 'menu', border_style: 'rounded', accent_color: '#dc2626', emoji_set: 'minimal', font_style: 'bold', spacing: 1, list_style: 'number', header_text: '╭━━━「 {{botname}} BOT 」━━━╮\n┃ Status: {{status}} | v1.0\n┃ Commands: {{totalcommands}} | Prefix: {{prefix}}\n┃ Runtime: {{runtime}}\n╰━━━━━━━━━━━━━━━━━━━━━━╯', footer_text: 'Balas angka 1–12 atau ketik {{prefix}}menu <kategori>', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'compact_menu', name: 'Compact Menu', category: 'menu', border_style: 'clean', accent_color: '#334155', emoji_set: 'none', font_style: 'normal', spacing: 0, list_style: 'dot', header_text: '*{{botname}}* [{{status}}] • {{prefix}}', footer_text: '{{totalcommands}} cmd • {{runtime}}', template: '{{header}}\n{{body}}\n{{footer}}' },
  { slug: 'premium_ascii', name: 'Premium ASCII Layout', category: 'premium', border_style: 'ascii', accent_color: '#991b1b', emoji_set: 'none', font_style: 'mono', spacing: 1, list_style: 'pipe', header_text: '+------------------------------+\n| {{botname}} :: {{title}}\n+------------------------------+', footer_text: '+------------------------------+\n| {{ownername}} | {{date}}', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'futuristic_interface', name: 'Futuristic Interface', category: 'tech', border_style: 'neon', accent_color: '#6366f1', emoji_set: 'tech', font_style: 'mono', spacing: 1, list_style: 'chevron', header_text: '◢◤ {{botname}} // {{title}} ◥◣\n[SYS:{{status}}] [CMD:{{totalcommands}}]', footer_text: '◤◢ END TRANSMISSION • {{time}}', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'simple_whatsapp', name: 'Simple WhatsApp Style', category: 'general', border_style: 'clean', accent_color: '#16a34a', emoji_set: 'minimal', font_style: 'normal', spacing: 1, list_style: 'dash', header_text: '*{{title}}*', footer_text: '_{{botname}}_', template: '{{header}}\n{{body}}\n\n{{footer}}' },
  { slug: 'developer_signature', name: 'Developer Signature', category: 'business', border_style: 'line', accent_color: '#b91c1c', emoji_set: 'none', font_style: 'normal', spacing: 1, list_style: 'bullet', header_text: '*{{botname}}* — {{title}}\nby *{{ownername}}*', footer_text: '──────────────────\n© {{ownername}} • {{botname}} Automation', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'gaming_layout', name: 'Gaming Layout', category: 'creative', border_style: 'neon', accent_color: '#dc2626', emoji_set: 'tech', font_style: 'bold', spacing: 1, list_style: 'arrow', header_text: '【 {{botname}} ARENA 】\n» {{title}} «', footer_text: 'PLAYER: {{pushname}} • LVL {{totalcommands}} • {{status}}', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
  { slug: 'custom_layout', name: 'Custom Layout', category: 'custom', border_style: 'rounded', accent_color: '#dc2626', emoji_set: 'minimal', font_style: 'normal', spacing: 1, list_style: 'bullet', header_text: '╭─「 {{botname}} — {{title}} 」─╮', footer_text: '╰─ {{ownername}} • {{date}} {{time}} ─╯', template: '{{header}}\n\n{{body}}\n\n{{footer}}' },
];

export function seedBuiltinLayouts() {
  const db = getDb();
  const upsert = db.prepare(`
    INSERT OR IGNORE INTO message_layouts
    (slug, name, category, is_builtin, template, header_text, footer_text, border_style, accent_color, emoji_set, font_style, spacing, list_style, developer_name)
    VALUES (@slug, @name, @category, 1, @template, @header_text, @footer_text, @border_style, @accent_color, @emoji_set, @font_style, @spacing, @list_style, @developer_name)
  `);
  const tx = db.transaction(() => {
    for (const l of BUILTIN_LAYOUTS) {
      upsert.run({ ...l, developer_name: config.ownerName || 'BimzOfficial' });
    }
    const insAssign = db.prepare(`INSERT OR IGNORE INTO layout_assignments (scope, layout_slug) VALUES (?, ?)`);
    insAssign.run('default', 'interactive_menu');
    insAssign.run('menu', 'interactive_menu');
    insAssign.run('help', 'information_card');
    insAssign.run('ping', 'terminal_style');
    insAssign.run('runtime', 'system_status_card');
    insAssign.run('owner', 'owner_card');
    insAssign.run('info', 'bot_statistics_card');
    insAssign.run('allmenu', 'command_list');
    insAssign.run('downloader', 'downloader_card');
    insAssign.run('sticker', 'media_result_card');
    insAssign.run('ai', 'modern_minimal');
    insAssign.run('game', 'gaming_layout');
    insAssign.run('group', 'information_card');
    insAssign.run('welcome', 'welcome_card');
    insAssign.run('goodbye', 'simple_whatsapp');
    insAssign.run('error', 'classic_text');
    insAssign.run('success', 'simple_whatsapp');
  });
  tx();
}

export function listLayouts() {
  seedBuiltinLayouts();
  return getDb().prepare(`SELECT * FROM message_layouts ORDER BY is_builtin DESC, id ASC`).all();
}

export function getLayoutBySlug(slug) {
  seedBuiltinLayouts();
  return getDb().prepare(`SELECT * FROM message_layouts WHERE slug = ?`).get(slug) || null;
}

export function getAssignments() {
  seedBuiltinLayouts();
  const rows = getDb().prepare(`SELECT scope, layout_slug, updated_at FROM layout_assignments`).all();
  const map = {};
  for (const r of rows) map[r.scope] = r.layout_slug;
  return map;
}

export function setAssignment(scope, layoutSlug) {
  seedBuiltinLayouts();
  const validScope = LAYOUT_SCOPES.some((s) => s.id === scope);
  if (!validScope) throw new Error(`Scope "${scope}" tidak valid.`);
  const layout = getLayoutBySlug(layoutSlug);
  if (!layout) throw new Error(`Layout "${layoutSlug}" tidak ditemukan.`);
  getDb().prepare(`
    INSERT INTO layout_assignments (scope, layout_slug, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(scope) DO UPDATE SET layout_slug = excluded.layout_slug, updated_at = datetime('now')
  `).run(scope, layoutSlug);
  return { scope, layoutSlug };
}

export function saveLayout(data) {
  seedBuiltinLayouts();
  const slug = String(data.slug || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 48);
  if (!slug || slug.length < 2) throw new Error('Slug layout minimal 2 karakter.');
  const payload = {
    slug,
    name: String(data.name || slug).trim().slice(0, 60),
    category: String(data.category || 'custom').trim().slice(0, 30),
    template: String(data.template || '{{header}}\n\n{{body}}\n\n{{footer}}').slice(0, 4000),
    header_text: String(data.header_text ?? '').slice(0, 1000),
    footer_text: String(data.footer_text ?? '').slice(0, 500),
    border_style: String(data.border_style || 'rounded').slice(0, 30),
    accent_color: /^#[0-9a-fA-F]{6}$/.test(String(data.accent_color || '')) ? data.accent_color : '#dc2626',
    emoji_set: String(data.emoji_set || 'minimal').slice(0, 20),
    font_style: String(data.font_style || 'normal').slice(0, 20),
    spacing: Math.min(3, Math.max(0, Number.parseInt(data.spacing, 10) || 1)),
    list_style: String(data.list_style || 'bullet').slice(0, 20),
    developer_name: String(data.developer_name || 'BimzOfficial').slice(0, 50),
  };

  getDb().prepare(`
    INSERT INTO message_layouts
      (slug, name, category, is_builtin, template, header_text, footer_text, border_style, accent_color, emoji_set, font_style, spacing, list_style, developer_name, updated_at)
    VALUES
      (@slug, @name, @category, 0, @template, @header_text, @footer_text, @border_style, @accent_color, @emoji_set, @font_style, @spacing, @list_style, @developer_name, datetime('now'))
    ON CONFLICT(slug) DO UPDATE SET
      name = excluded.name,
      category = excluded.category,
      template = excluded.template,
      header_text = excluded.header_text,
      footer_text = excluded.footer_text,
      border_style = excluded.border_style,
      accent_color = excluded.accent_color,
      emoji_set = excluded.emoji_set,
      font_style = excluded.font_style,
      spacing = excluded.spacing,
      list_style = excluded.list_style,
      developer_name = excluded.developer_name,
      updated_at = datetime('now')
  `).run(payload);
  return getLayoutBySlug(slug);
}

export function resetBuiltinLayout(slug) {
  const def = BUILTIN_LAYOUTS.find((l) => l.slug === slug);
  if (!def) throw new Error('Hanya layout bawaan yang bisa di-reset.');
  getDb().prepare(`
    UPDATE message_layouts SET
      name = @name, category = @category, template = @template,
      header_text = @header_text, footer_text = @footer_text,
      border_style = @border_style, accent_color = @accent_color,
      emoji_set = @emoji_set, font_style = @font_style,
      spacing = @spacing, list_style = @list_style,
      updated_at = datetime('now')
    WHERE slug = @slug
  `).run(def);
  return getLayoutBySlug(slug);
}

export function deleteCustomLayout(slug) {
  const row = getLayoutBySlug(slug);
  if (!row) throw new Error('Layout tidak ditemukan.');
  if (row.is_builtin) throw new Error('Layout bawaan tidak dapat dihapus.');
  getDb().prepare(`DELETE FROM message_layouts WHERE slug = ?`).run(slug);
  getDb().prepare(`UPDATE layout_assignments SET layout_slug = 'classic_text' WHERE layout_slug = ?`).run(slug);
  return { deleted: slug };
}

export function resolveLayoutForScope(scope = 'default') {
  seedBuiltinLayouts();
  const assignments = getAssignments();
  const slug = assignments[scope] || assignments.default || 'classic_text';
  return getLayoutBySlug(slug) || getLayoutBySlug('classic_text') || BUILTIN_LAYOUTS[0];
}

function formatListItems(items, listStyle, prefix) {
  if (!Array.isArray(items) || !items.length) return '';
  return items
    .map((item, idx) => {
      switch (listStyle) {
        case 'number': return `${idx + 1}. ${item}`;
        case 'dash': return `- ${item}`;
        case 'dot': return `· ${item}`;
        case 'arrow': return `→ ${item}`;
        case 'chevron': return `› ${item}`;
        case 'diamond': return `◆ ${item}`;
        case 'star': return `★ ${item}`;
        case 'pipe': return `┃ ${item}`;
        case 'prompt': return `$ ${item}`;
        case 'prefix': return `${prefix}${item.replace(/^\./, '')}`;
        default: return `• ${item}`;
      }
    })
    .join('\n');
}

function applyPlaceholders(str, vars) {
  return String(str || '').replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_m, key) => {
    const k = key.toLowerCase();
    return k in vars ? String(vars[k]) : '';
  });
}

function applyFontStyle(text, style) {
  if (style === 'mono') return text; // mono already handled cleanly in templates
  return text;
}

export function renderWhatsAppMessage({
  scope = 'default',
  layoutSlug = null,
  title = 'INFO',
  body = '',
  items = [],
  command = 'menu',
  pushname = 'User',
  sender = '-',
  status = 'ONLINE',
  uptimeMs = process.uptime() * 1000,
  totalCommands = 120,
} = {}) {
  const layout = layoutSlug ? (getLayoutBySlug(layoutSlug) || resolveLayoutForScope(scope)) : resolveLayoutForScope(scope);
  const now = new Date();
  const tz = settingsRepo.get('timezone', config.timezone || 'Asia/Jakarta');
  let dateStr = now.toISOString().slice(0, 10);
  let timeStr = now.toISOString().slice(11, 16);
  try {
    dateStr = new Intl.DateTimeFormat('id-ID', { timeZone: tz, dateStyle: 'medium' }).format(now);
    timeStr = new Intl.DateTimeFormat('id-ID', { timeZone: tz, timeStyle: 'short' }).format(now);
  } catch {}

  const botName = settingsRepo.get('bot_name', config.botName || 'MEBIUS');
  const ownerName = layout.developer_name || settingsRepo.get('owner_name', config.ownerName || 'BimzOfficial');
  const prefix = settingsRepo.get('prefix', '.');
  let totalUsers = 0;
  try { totalUsers = usersRepo.count(); } catch {}

  const listText = formatListItems(items, layout.list_style, prefix);
  const combinedBody = [body, listText].filter(Boolean).join(layout.spacing >= 2 ? '\n\n' : '\n');

  const vars = {
    pushname,
    sender,
    botname: botName.toUpperCase(),
    ownername: ownerName,
    runtime: formatDuration(uptimeMs),
    date: dateStr,
    time: timeStr,
    prefix,
    command,
    totalusers: totalUsers,
    totalcommands: totalCommands,
    status,
    title,
    body: combinedBody,
    footer: '',
  };

  const renderedHeader = applyPlaceholders(layout.header_text, vars);
  const renderedFooter = applyPlaceholders(layout.footer_text, vars);
  vars.header = renderedHeader;
  vars.footer = renderedFooter;

  let output = applyPlaceholders(layout.template, vars);
  output = applyFontStyle(output, layout.font_style);
  output = output.replace(/\n{3,}/g, '\n\n').trim();
  return output;
}

export function exportLayoutsConfig() {
  return {
    version: '2.0',
    exportedAt: new Date().toISOString(),
    layouts: listLayouts(),
    assignments: getAssignments(),
  };
}

export function importLayoutsConfig(cfg) {
  if (!cfg || typeof cfg !== 'object') throw new Error('Format JSON konfigurasi tidak valid.');
  let importedLayouts = 0;
  let importedAssignments = 0;
  if (Array.isArray(cfg.layouts)) {
    for (const l of cfg.layouts) {
      if (l && l.slug && !l.is_builtin) {
        saveLayout(l);
        importedLayouts++;
      }
    }
  }
  if (cfg.assignments && typeof cfg.assignments === 'object') {
    for (const [scope, slug] of Object.entries(cfg.assignments)) {
      if (LAYOUT_SCOPES.some((s) => s.id === scope) && getLayoutBySlug(slug)) {
        setAssignment(scope, slug);
        importedAssignments++;
      }
    }
  }
  return { importedLayouts, importedAssignments };
}
