import fs from 'fs';
import path from 'path';
import { runCommandTests } from './test-commands.js';
import { runMediaTests } from './test-media.js';
import { runInteractiveTests } from './test-interactive.js';
import { runSecurityTests } from './test-security.js';
import { runApiTests } from './test-api.js';
import { ROOT_DIR } from '../src/config.js';

const skipApi = process.argv.includes('--no-api');
const allResults = [
  ...(await runSecurityTests()),
  ...(await runInteractiveTests()),
  ...(await runCommandTests()),
  ...(await runMediaTests()),
];

if (!skipApi) {
  allResults.push(...(await runApiTests()));
}

// Explicit honest items that cannot be verified without external VPS / DNS / real WhatsApp phone / API keys
const externalChecks = [
  { section: 'Pairing (Live WA)', test: 'Pairing WhatsApp asli & kode MEBIUSBT dari server WhatsApp', status: 'NEEDS CONFIGURATION', detail: 'Membutuhkan nomor WhatsApp aktif milik operator untuk verifikasi Perangkat Tertaut.' },
  { section: 'Pairing (Live WA)', test: 'Session persistence setelah pairing & WA logout nyata', status: 'NEEDS CONFIGURATION', detail: 'Dijalankan setelah perangkat tertaut pertama kali di VPS.' },
  { section: 'Koneksi (Live WA)', test: 'Auto reconnect saat internet VPS terputus', status: 'NEEDS CONFIGURATION', detail: 'Klasifikasi reconnect telah PASS di unit test; uji jaringan nyata dilakukan di VPS.' },
  { section: 'Deployment', test: 'DNS propagation mebiusbot.dpdns.org (dns1/dns2.digitalplat.org)', status: 'NEEDS CONFIGURATION', detail: 'Membutuhkan IPv4 publik asli VPS dari subnet 208.77.246.0/23 pada panel DNS.' },
  { section: 'Deployment', test: 'Nginx reverse proxy HTTPS 443 -> localhost:3000 & Let\'s Encrypt SSL', status: 'NEEDS CONFIGURATION', detail: 'Config siap di deploy/nginx-mebius.conf; dijalankan di Ubuntu 22.04 setelah DNS aktif.' },
  { section: 'Deployment', test: 'PM2 24/7 persistence setelah reboot VPS', status: 'NEEDS CONFIGURATION', detail: 'ecosystem.config.cjs siap; jalankan pm2 save && pm2 startup di VPS.' },
];

const reportRows = [...allResults, ...externalChecks];
const pass = reportRows.filter((r) => r.status === 'PASS').length;
const fail = reportRows.filter((r) => r.status === 'FAIL').length;
const needsCfg = reportRows.filter((r) => r.status === 'NEEDS CONFIGURATION').length;

console.log('\n================ MEBIUS TEST SUMMARY ================');
for (const r of reportRows) {
  const badge = r.status === 'PASS' ? 'PASS' : r.status === 'FAIL' ? 'FAIL' : 'NEEDS CONFIGURATION';
  console.log(`[${badge.padEnd(19)}] [${r.section}] ${r.test} — ${r.detail}`);
}
console.log('=====================================================');
console.log(`PASS: ${pass} | FAIL: ${fail} | NEEDS CONFIGURATION: ${needsCfg}`);

const md = [
  '# Laporan Hasil Pengujian MEBIUS',
  '',
  `**Tanggal:** ${new Date().toISOString()}`,
  `**Total:** ${reportRows.length} pengujian — **PASS:** ${pass} | **FAIL:** ${fail} | **NEEDS CONFIGURATION:** ${needsCfg}`,
  '',
  '> Catatan kejujuran pengujian: Item yang membutuhkan VPS Ubuntu 22.04 nyata, DNS/IP publik asli, nomor WhatsApp fisik, atau API key eksternal tetap diberi status `NEEDS CONFIGURATION` dan TIDAK diubah menjadi `PASS`.',
  '',
  '| Bagian | Pengujian | Status | Keterangan |',
  '|---|---|---|---|',
  ...reportRows.map((r) => `| ${r.section} | ${r.test.replace(/\|/g, '/')} | **${r.status}** | ${String(r.detail || '').replace(/\|/g, '/').replace(/\n/g, ' ')} |`),
  '',
].join('\n');

fs.writeFileSync(path.join(ROOT_DIR, 'tests', 'TEST_REPORT.md'), md);
console.log(`Report saved to tests/TEST_REPORT.md`);
process.exit(fail > 0 ? 1 : 0);
