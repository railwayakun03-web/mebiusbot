import { inspectUrlMedia, downloadAnyViaAio, extractFirstUrl } from '../../services/downloader-service.js';
import { formatBytes } from '../../utils/helpers.js';
import { validationError } from '../../bot/error-handler.js';

const DOWNLOAD_ALIASES = new Set(['dl', 'aio', 'mediafire', 'mf', 'gdrive', 'gd', 'ghdl', 'spotify', 'sp', 'sfl']);
const AUTO_DL_HOSTS = /(tiktok\.com|vm\.tiktok\.com|vt\.tiktok\.com|instagram\.com|instagr\.am|facebook\.com|fb\.watch|fb\.com|twitter\.com|x\.com|pinterest\.|pin\.it|mediafire\.com|drive\.google\.com|docs\.google\.com|github\.com\/[^/]+\/[^/]+|open\.spotify\.com|sfl\.gl|youtube\.com|youtu\.be)/i;

export default {
  order: 59,
  name: 'media',
  category: 'downloader',
  description: 'Downloader all-in-one (TikTok, IG, FB, X, Pin, MediaFire, GDrive, GitHub, Spotify, sfl.gl) & deteksi media URL',
  usage: 'dl <url> | spotify <url> | mediafire <url> | gdrive <url> | ghdl <repo> | sfl <url> | media <url>',
  aliases: ['detectmedia', 'dl', 'aio', 'mediafire', 'mf', 'gdrive', 'gd', 'ghdl', 'spotify', 'sp', 'sfl'],
  async execute(ctx) {
    const url = extractFirstUrl(ctx.rawArgs || ctx.quotedText);
    if (!url) {
      throw validationError(
        `Masukkan URL untuk diunduh / diperiksa.\n` +
        `Contoh:\n• \`${ctx.prefix}dl https://github.com/octocat/Hello-World\`\n` +
        `• \`${ctx.prefix}spotify https://open.spotify.com/track/...\``
      );
    }

    const invoked = String(ctx.command || 'media').toLowerCase();
    const shouldDownload = DOWNLOAD_ALIASES.has(invoked) || (invoked === 'media' && AUTO_DL_HOSTS.test(url));

    if (shouldDownload) {
      const res = await downloadAnyViaAio(url);
      if (res.kind === 'link') {
        const lines = [
          `✅ *SafelinkU Bypass* (${res.provider})`,
          `• Tautan Akhir: ${res.finalUrl}`,
          res.hops?.length ? `• Langkah dilewati: ${res.hops.length}` : null,
        ].filter(Boolean);
        await ctx.reply(lines.join('\n'));
        return res;
      }

      if (res.kind === 'document') {
        const cap = [
          `✅ *${res.title || res.filename}* (${res.provider})`,
          res.sizeLabel ? `• Ukuran: ${res.sizeLabel}` : `• Ukuran: ${formatBytes(res.sizeBytes)}`,
          res.stars !== null && res.stars !== undefined ? `• Stars: ${res.stars} | Forks: ${res.forks ?? 0}` : null,
          res.description ? `• Info: ${String(res.description).slice(0, 120)}` : null,
        ].filter(Boolean).join('\n');
        await ctx.sendMedia({
          document: res.buffer,
          mimetype: res.mime || 'application/octet-stream',
          fileName: res.filename || 'file',
          caption: cap,
        });
        return { provider: res.provider, filename: res.filename, sizeBytes: res.sizeBytes };
      }

      if (res.kind === 'audio' || res.mime?.startsWith('audio/')) {
        const cap = `🎵 *${res.title || 'Audio'}*${res.artist ? ` — ${res.artist}` : ''} (${res.provider}) • ${formatBytes(res.sizeBytes)}`;
        await ctx.sendMedia({
          audio: res.buffer,
          mimetype: 'audio/mpeg',
          ptt: false,
          fileName: res.filename || 'audio.mp3',
          caption: cap,
        });
        return { provider: res.provider, title: res.title, sizeBytes: res.sizeBytes };
      }

      const cap = `✅ *Media Downloaded* (${res.provider})\n• Judul: ${res.title || '-'}\n• Ukuran: ${formatBytes(res.sizeBytes)}`;
      if (res.mime?.startsWith('image/')) {
        await ctx.sendMedia({ image: res.buffer, caption: cap });
      } else {
        await ctx.sendMedia({
          video: res.buffer,
          mimetype: 'video/mp4',
          caption: cap,
          ...(res.seconds ? { seconds: res.seconds } : {}),
          ...(res.width && res.height ? { width: res.width, height: res.height } : {}),
        });
      }
      return { provider: res.provider, sizeBytes: res.sizeBytes, mime: res.mime };
    }

    // Default MIME / HTTP inspection for generic URLs
    const info = await inspectUrlMedia(url);
    const lines = [
      '🔎 *DETEKSI MEDIA URL*',
      `• Status HTTP: ${info.status} (${info.ok ? 'OK' : 'ERROR'})`,
      `• Kategori: *${info.mediaCategory}*`,
      `• Content-Type: ${info.contentType}`,
      info.magicMime ? `• Magic Bytes MIME: ${info.magicMime}` : null,
      `• Ukuran: ${info.sizeFormatted}`,
      `• Latency: ${info.latencyMs} ms`,
      `• URL Akhir: ${info.finalUrl}`,
    ].filter(Boolean);
    await ctx.reply(lines.join('\n'));
    return info;
  },
};
