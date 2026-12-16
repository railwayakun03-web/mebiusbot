import { validateSafeHttpUrl } from '../../utils/url-safety.js';
import { extractFirstUrl } from '../../services/downloader-service.js';
import { validationError } from '../../bot/error-handler.js';

export default {
  order: 60,
  name: 'checkurl',
  category: 'downloader',
  description: 'Memeriksa validitas URL, keamanan SSRF, DNS & reachability',
  usage: 'checkurl <url>',
  aliases: ['cekurl'],
  async execute(ctx) {
    const raw = ctx.rawArgs.trim() || extractFirstUrl(ctx.quotedText);
    if (!raw) throw validationError(`Masukkan URL untuk diperiksa.\nContoh: \`${ctx.prefix}checkurl https://mebiusbot.dpdns.org\``);
    const check = await validateSafeHttpUrl(raw, { resolveDns: true });
    if (!check.valid) {
      await ctx.reply(`❌ *URL Tidak Valid / Diblokir*\n• Input: ${raw}\n• Alasan: ${check.reason}`);
      return { valid: false, reason: check.reason };
    }
    let httpStatus = 'Tidak diuji';
    let latencyMs = 0;
    try {
      const t0 = Date.now();
      const res = await fetch(check.url.toString(), { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(8000) });
      latencyMs = Date.now() - t0;
      httpStatus = `HTTP ${res.status}`;
    } catch (err) {
      httpStatus = `Gagal terhubung (${err.message})`;
    }
    const lines = [
      '✅ *HASIL PEMERIKSAAN URL*',
      `• Validitas Sintaks: VALID`,
      `• Protokol: ${check.url.protocol}`,
      `• Hostname: ${check.url.hostname}`,
      `• DNS IP Publik: ${check.ips.join(', ') || '-'}`,
      `• SSRF Guard: AMAN`,
      `• Respons HTTP: ${httpStatus}${latencyMs ? ` (${latencyMs} ms)` : ''}`,
    ];
    await ctx.reply(lines.join('\n'));
    return { valid: true, ips: check.ips, httpStatus, latencyMs };
  },
};
