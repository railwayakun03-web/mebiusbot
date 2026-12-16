import { providersRepo } from '../database/repositories.js';
import { validateSafeHttpUrl } from '../utils/url-safety.js';

export async function removeBackground(imageBuffer) {
  const provider = providersRepo.getResolved('removebg');
  if (!provider || (!provider.apiKey && !provider.endpoint_url?.includes('rembg') && !provider.enabled)) {
    const err = new Error(
      '⚠️ *REMOVEBG — NEEDS CONFIGURATION*\n\n' +
      'API penghapus background belum dipasang. MEBIUS tidak menghasilkan output palsu.\n' +
      'Cara konfigurasi:\n' +
      '1. Daftar di remove.bg untuk API key gratis/berbayar, atau jalankan server rembg self-hosted.\n' +
      '2. Buka Dashboard → API Settings → *Remove.bg / Rembg API* lalu masukkan API key / Endpoint.\n' +
      'Atau isi `REMOVEBG_API_KEY` (atau `REMOVEBG_ENDPOINT`) di `.env` lalu restart bot.'
    );
    err.code = 'NEEDS_CONFIGURATION';
    throw err;
  }

  const endpoint = provider.endpoint_url || 'https://api.remove.bg/v1.0/removebg';
  const isRemoveBgCloud = /api\.remove\.bg/i.test(endpoint);
  if (isRemoveBgCloud && !provider.apiKey) {
    const err = new Error('REMOVEBG_API_KEY belum diisi untuk api.remove.bg. Konfigurasikan di Dashboard → API Settings.');
    err.code = 'NEEDS_CONFIGURATION';
    throw err;
  }
  if (!isRemoveBgCloud) {
    const check = await validateSafeHttpUrl(endpoint);
    if (!check.valid) throw new Error(`REMOVEBG_ENDPOINT tidak valid: ${check.reason}`);
  }

  const form = new FormData();
  const blob = new Blob([imageBuffer], { type: 'image/png' });
  form.append(isRemoveBgCloud ? 'image_file' : 'file', blob, 'input.png');
  if (isRemoveBgCloud) form.append('size', 'auto');

  const headers = {};
  if (provider.apiKey) headers['X-Api-Key'] = provider.apiKey;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: form,
    signal: AbortSignal.timeout(30000),
  });

  if (!res.ok) {
    providersRepo.update('removebg', { last_status: 'error' });
    const txt = await res.text().catch(() => '');
    throw new Error(`RemoveBG gagal (HTTP ${res.status}): ${txt.slice(0, 180)}`);
  }

  const outBuf = Buffer.from(await res.arrayBuffer());
  providersRepo.update('removebg', { last_status: 'ok' });
  return { buffer: outBuf, provider: isRemoveBgCloud ? 'remove.bg' : endpoint };
}
