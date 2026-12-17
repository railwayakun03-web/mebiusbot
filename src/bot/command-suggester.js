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

// Natural Indonesian/English keyword intent map -> canonical command names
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
  { match: /(grup|group|kick|ban|tag|hidetag)/i, cmds: ['tagall', 'hidetag', 'groupinfo', 'kick'] },
  { match: /(men|daftar|list|fitur|cmd|help|ban)/i, cmds: ['menu', 'allmenu', 'help'] },
  { match: /(tanya|chat|gpt|gem|ai|jawab|cerita)/i, cmds: ['ai', 'ask', 'translate', 'summarize'] },
  { match: /(cuaca|hujan|suhu|weather|gempa)/i, cmds: ['weather'] },
  { match: /(qr|barkod|scan|link|short)/i, cmds: ['qr', 'readqr', 'shortlink'] },
  { match: /(lucu|joke|pantun|quote|game|tebak)/i, cmds: ['joke', 'pantun', 'tebakkata', 'quotes'] },
];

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

  const scored = new Map(); // canonical cmd.name -> { cmd, score, matchedLabel }

  const registerCandidate = (cmd, score, matchedLabel) => {
    if (!cmd) return;
    const prev = scored.get(cmd.name);
    if (!prev || score < prev.score) {
      scored.set(cmd.name, { cmd, score, matchedLabel });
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
      for (const target of rule.cmds) {
        const cmd = registry.get(target);
        if (cmd) registerCandidate(cmd, 0.22, target);
      }
    }
  }

  return [...scored.values()]
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map(({ cmd, matchedLabel }) => ({
      name: cmd.name,
      matchedLabel: matchedLabel || cmd.name,
      description: cmd.description || '',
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
      const desc = s.description ? ` — ${s.description.slice(0, 68)}` : '';
      lines.push(`• *${display}*${desc}`);
    }
  }

  lines.push('');
  lines.push(`Ketik *${prefix}menu* untuk melihat daftar kategori, atau *${prefix}allmenu* untuk semua perintah.`);
  lines.push(promo);
  return { text: lines.join('\n'), suggestions };
}
