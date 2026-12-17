import { getMenuPromoLine } from '../services/menu-media-service.js';

/**
 * Lightweight Damerau-Levenshtein distance for catching transpositions ("tikotk" -> "tiktok"),
 * missing letters ("stkr" -> "sticker"), and extra letters ("almenu" -> "allmenu").
 */
function editDistance(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[m][n];
}

// Friendly overrides for multi-purpose aliases so suggestions match what the user actually searched
const ALIAS_DISPLAY_OVERRIDES = {
  allmenu: { label: 'allmenu', desc: 'Menampilkan katalog lengkap 121 perintah dalam 12 kategori' },
  catalog: { label: 'allmenu', desc: 'Menampilkan katalog lengkap 121 perintah dalam 12 kategori' },
  showall: { label: 'allmenu', desc: 'Menampilkan katalog lengkap 121 perintah dalam 12 kategori' },
  dl: { label: 'dl', desc: 'Downloader all-in-one (TikTok, IG, FB, X, Pin, GDrive, MediaFire)' },
  aio: { label: 'dl', desc: 'Downloader all-in-one (TikTok, IG, FB, X, Pin, GDrive, MediaFire)' },
  spotify: { label: 'spotify', desc: 'Cari dan unduh audio lagu dari Spotify' },
  sp: { label: 'spotify', desc: 'Cari dan unduh audio lagu dari Spotify' },
  mediafire: { label: 'mediafire', desc: 'Unduh file dari tautan MediaFire' },
  gdrive: { label: 'gdrive', desc: 'Unduh file dari tautan Google Drive' },
  stiker: { label: 'stiker', desc: 'Ubah gambar atau video pendek menjadi sticker WebP' },
};

// Natural Indonesian/English keyword intent map -> canonical command or alias names
const INTENT_MAP = [
  { match: /(stik|stkr|stck|webp|wm)/i, cmds: ['sticker', 'brat', 'stickerwm', 'toimg'] },
  { match: /(unduh|down|donlod|dl|vid|reel|clip)/i, cmds: ['dl', 'tiktok', 'instagram', 'facebook'] },
  { match: /(tikt|tok|fyp)/i, cmds: ['tiktok', 'dl'] },
  { match: /(insta|reel|ig)/i, cmds: ['instagram', 'dl'] },
  { match: /(faceb|fb|watch)/i, cmds: ['facebook', 'dl'] },
  { match: /(twit|tweet|xdl)/i, cmds: ['twitter', 'dl'] },
  { match: /(pint|pin)/i, cmds: ['pinterest', 'dl'] },
  { match: /(lagu|musik|song|mp3|spot|audio)/i, cmds: ['spotify', 'ytmp3', 'tomp3', 'bass'] },
  { match: /(yout|ytb|video)/i, cmds: ['youtube', 'ytmp4', 'ytmp3'] },
  { match: /(grup|group|kick|tag|hidetag)/i, cmds: ['tagall', 'hidetag', 'groupinfo', 'kick'] },
  { match: /(allm|alme|semua|katalog)/i, cmds: ['allmenu', 'menu', 'help'] },
  { match: /(^men|daftar|list|fitur|cmd|help)/i, cmds: ['menu', 'allmenu', 'help'] },
  { match: /(tanya|chat|gpt|gem|ai|jawab|cerita)/i, cmds: ['ai', 'ask', 'translate', 'summarize'] },
  { match: /(cuac|hujan|suhu|weather|gempa)/i, cmds: ['weather'] },
  { match: /(qr|barkod|scan|link|short)/i, cmds: ['qr', 'readqr', 'shortlink'] },
  { match: /(lucu|joke|pantun|quote|game|tebak)/i, cmds: ['joke', 'pantun', 'tebakkata', 'quotes'] },
];

function truncateClean(text, maxLen = 72) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > maxLen * 0.55 ? sliced.slice(0, lastSpace) : sliced).replace(/[,:;—\-/(\s]+$/, '')}...`;
}

// Prevent spam on chats sending "..." or rapid mistypes
const suggestCooldown = new Map();

export function shouldSuggestForTypo(rawCmdName, chatJid = '') {
  const clean = String(rawCmdName || '').toLowerCase().trim();
  // Require at least 2 ASCII alphanumeric chars (ignores "...", "..", ".!", etc.)
  if (clean.length < 2 || clean.length > 28 || !/^[a-z0-9]+$/.test(clean)) return false;

  if (chatJid) {
    const now = Date.now();
    const last = suggestCooldown.get(chatJid) || 0;
    if (now - last < 4000) return false;
    suggestCooldown.set(chatJid, now);
    if (suggestCooldown.size > 1500) {
      const oldest = suggestCooldown.keys().next().value;
      suggestCooldown.delete(oldest);
    }
  }
  return true;
}

export function findCommandSuggestions(rawCmdName, registry, limit = 4) {
  const input = String(rawCmdName || '').toLowerCase().trim();
  if (!input || !registry?.commands?.size) return [];

  const scored = new Map(); // display key -> { cmd, score, matchedLabel, customDesc }

  const registerCandidate = (cmd, score, matchedLabel) => {
    if (!cmd) return;
    const normLabel = String(matchedLabel || cmd.name).toLowerCase();
    const override = ALIAS_DISPLAY_OVERRIDES[normLabel];
    const displayKey = override ? override.label : cmd.name;
    const finalLabel = override ? override.label : (matchedLabel || cmd.name);
    const customDesc = override ? override.desc : '';
    const prev = scored.get(displayKey);
    if (!prev || score < prev.score) {
      scored.set(displayKey, { cmd, score, matchedLabel: finalLabel, customDesc });
    }
  };

  // 1. Score all unique commands & aliases by Damerau-Levenshtein + prefix/substring
  for (const cmd of registry.commands.values()) {
    const terms = [cmd.name, ...(Array.isArray(cmd.aliases) ? cmd.aliases : [])];
    for (const termRaw of terms) {
      const term = String(termRaw || '').toLowerCase();
      if (!term) continue;
      const dist = editDistance(input, term);
      const maxLen = Math.max(input.length, term.length);
      let score = dist / maxLen;

      if (term.startsWith(input) && input.length >= 2) score -= 0.35;
      else if (input.startsWith(term) && term.length >= 2) score -= 0.25;
      else if (term.includes(input) && input.length >= 3) score -= 0.22;
      else if (input.includes(term) && term.length >= 3) score -= 0.16;

      // Only include genuinely plausible matches
      const maxDist = maxLen <= 4 ? 2 : maxLen <= 7 ? 3 : 4;
      if (dist <= maxDist || score <= 0.45) {
        registerCandidate(cmd, score, termRaw);
      }
    }
  }

  // 2. Boost Indonesian/English intent keywords
  for (const rule of INTENT_MAP) {
    if (rule.match.test(input)) {
      rule.cmds.forEach((target, idx) => {
        const cmd = registry.get(target);
        if (cmd) registerCandidate(cmd, 0.2 + idx * 0.04, target);
      });
    }
  }

  return [...scored.values()]
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map(({ cmd, matchedLabel, customDesc }) => ({
      name: ALIAS_DISPLAY_OVERRIDES[String(matchedLabel || '').toLowerCase()] ? matchedLabel : cmd.name,
      matchedLabel: matchedLabel || cmd.name,
      description: customDesc || cmd.description || '',
      category: cmd.category || '',
      usage: cmd.usage || '',
    }));
}

export function buildTypoSuggestionMessage(rawCmdName, registry, prefix = '.') {
  const suggestions = findCommandSuggestions(rawCmdName, registry, 4);
  const promo = getMenuPromoLine();
  const lines = [
    `Perintah *${prefix}${rawCmdName}* tidak ditemukan.`,
  ];

  if (suggestions.length) {
    lines.push('');
    lines.push('Mungkin maksud kamu:');
    for (const s of suggestions) {
      const display = s.matchedLabel !== s.name ? `${prefix}${s.matchedLabel} (alias ${prefix}${s.name})` : `${prefix}${s.name}`;
      const desc = s.description ? ` — ${truncateClean(s.description, 72)}` : '';
      lines.push(`• *${display}*${desc}`);
    }
  }

  lines.push('');
  lines.push(`Ketik *${prefix}menu* untuk daftar kategori, atau *${prefix}allmenu* untuk semua perintah.`);
  lines.push(promo);
  return { text: lines.join('\n'), suggestions };
}
