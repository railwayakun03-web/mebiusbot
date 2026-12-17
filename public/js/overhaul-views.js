import { apiRequest, escapeHtml, toast } from './api.js?v=3.4';
import { icon } from './icons.js?v=3.4';

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('Gagal membaca file.'));
    r.readAsDataURL(file);
  });
}

// ---- STICKER LAB (.BRAT + .SA SOUND STICKER) ----
export async function renderStickerLab(container) {
  const saData = await apiRequest('/api/tools/sa-sessions').catch(() => ({ sessions: [] }));
  const sessions = saData.sessions || [];

  container.innerHTML = `
    <div class="grid-2">
      <!-- .BRAT GENERATOR -->
      <div class="panel">
        <div class="panel-header">
          <div>
            <h2>Generator Stiker .brat</h2>
            <p class="muted" style="font-size:0.83rem;margin:2px 0 0;">512&times;512 WebP asli, latar putih, teks hitam tebal, auto-wrap, tanpa watermark.</p>
          </div>
          <span class="badge badge-green">Live Engine</span>
        </div>
        <div class="form-group">
          <label>Teks Stiker Brat</label>
          <textarea id="bratInput" class="input" rows="3" maxlength="260" placeholder="Contoh: halo semua"></textarea>
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-primary btn-sm" id="bratGenBtn">${icon('image', 'mb-icon-sm')} Generate WebP</button>
          <a id="bratDownloadBtn" class="btn btn-outline btn-sm hidden" download="mebius-brat.webp">${icon('download', 'mb-icon-sm')} Download .webp</a>
        </div>
        <div id="bratPreviewWrap" class="lab-preview hidden">
          <img id="bratImg" alt="Preview Stiker Brat" style="width:240px;height:240px;border:1px solid #e2e8f0;border-radius:12px;background:#fff;" />
          <div id="bratMeta" class="muted" style="font-size:0.8rem;margin-top:8px;"></div>
        </div>
      </div>

      <!-- .SA NATIVE SOUND STICKER ENGINE -->
      <div class="panel">
        <div class="panel-header">
          <div>
            <h2>Native Sound Sticker (.sa)</h2>
            <p class="muted" style="font-size:0.83rem;margin:2px 0 0;">Menghasilkan <strong>Stiker WebP 512&times;512 asli + Audio mono Ogg/Opus</strong> (&le;1 MB, &le;30d) — bukan video MP4.</p>
          </div>
          <span class="badge badge-green">Native WebP + Opus</span>
        </div>
        <div class="alert alert-success" style="margin-bottom:12px;font-size:0.8rem;">
          ${icon('check', 'mb-icon-sm')}
          <div class="alert-body">Engine menggunakan protokol <strong>Sound Sticker resmi WhatsApp</strong> (pasangan <code>stickerMessage</code> WebP EXIF + <code>audioMessage</code> 2-pass Ogg/Opus 48 kHz mono). Di WhatsApp langsung dikirim sebagai stiker bersuara yang bisa diketuk untuk menyalakan suara.</div>
        </div>
        <div class="form-group">
          <label>1. Pilih Foto, Video, atau Stiker WebP (wajib)</label>
          <input type="file" id="saMediaFile" accept="image/*,video/*,.webp" class="input" />
        </div>
        <div class="form-group">
          <label>2. Tambah / Ganti Audio (opsional MP3 / WAV / OGG / M4A)</label>
          <input type="file" id="saAudioFile" accept="audio/*" class="input" />
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button class="btn btn-primary btn-sm" id="saBuildBtn">${icon('music', 'mb-icon-sm')} Buat Sound Sticker</button>
          <a id="saDownloadWebp" class="btn btn-outline btn-sm hidden" download="mebius-sound-sticker.webp">${icon('download', 'mb-icon-sm')} Download .webp</a>
          <a id="saDownloadOgg" class="btn btn-outline btn-sm hidden" download="mebius-sticker-sound.ogg">${icon('download', 'mb-icon-sm')} Download .ogg</a>
        </div>
        <div id="saPreviewWrap" class="lab-preview hidden" style="text-align:center;">
          <img id="saStickerImg" alt="Preview Stiker WebP" style="width:200px;height:200px;object-fit:contain;border-radius:14px;background:repeating-conic-gradient(#f1f5f9 0% 25%, #fff 0% 50%) 50% / 16px 16px;border:1px solid #e2e8f0;margin:0 auto 10px;" />
          <audio id="saAudioEl" controls class="hidden" style="width:100%;max-width:300px;margin:0 auto 8px;"></audio>
          <div id="saMeta" class="muted" style="font-size:0.79rem;margin-top:6px;"></div>
        </div>
      </div>
    </div>

    <div class="panel" style="margin-top:16px;">
      <div class="panel-header"><h3>Sesi Aktif .sa di WhatsApp (${sessions.length})</h3></div>
      ${sessions.length ? `
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Sender</th><th>Step</th><th>Tipe Media</th><th>Expire</th></tr></thead>
          <tbody>
            ${sessions.map((s) => `<tr><td>${escapeHtml(s.sender_jid)}</td><td><span class="badge badge-gray">${escapeHtml(s.step)}</span></td><td>${escapeHtml(s.media_type || '-')}</td><td>${escapeHtml(s.expires_at)}</td></tr>`).join('')}
          </tbody>
        </table></div>
      ` : '<p class="muted" style="font-size:0.86rem;">Belum ada sesi <code>.sa</code> WhatsApp aktif saat ini.</p>'}
    </div>
  `;

  // Brat action
  container.querySelector('#bratGenBtn').addEventListener('click', async () => {
    const text = container.querySelector('#bratInput').value.trim();
    if (!text) return toast('Masukkan teks untuk stiker Brat.', 'error');
    const btn = container.querySelector('#bratGenBtn');
    btn.disabled = true;
    try {
      const res = await apiRequest('/api/tools/brat', { method: 'POST', body: { text } });
      container.querySelector('#bratImg').src = res.dataUrl;
      container.querySelector('#bratMeta').textContent = `WebP 512×512 · ${(res.sizeBytes / 1024).toFixed(1)} KB · Tanpa watermark`;
      const dl = container.querySelector('#bratDownloadBtn');
      dl.href = res.dataUrl;
      dl.classList.remove('hidden');
      container.querySelector('#bratPreviewWrap').classList.remove('hidden');
      toast('Stiker Brat berhasil dibuat!', 'ok');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  // Native Sound Sticker action
  container.querySelector('#saBuildBtn').addEventListener('click', async () => {
    const mediaFile = container.querySelector('#saMediaFile').files?.[0];
    const audioFile = container.querySelector('#saAudioFile').files?.[0];
    if (!mediaFile) return toast('Pilih foto, video, atau stiker terlebih dahulu.', 'error');
    const btn = container.querySelector('#saBuildBtn');
    btn.disabled = true;
    btn.textContent = 'Mengonversi WebP + Opus...';
    try {
      const mediaBase64 = await fileToBase64(mediaFile);
      const audioBase64 = audioFile ? await fileToBase64(audioFile) : null;
      const mediaType = mediaFile.type === 'image/webp' || mediaFile.name.toLowerCase().endsWith('.webp')
        ? 'sticker'
        : mediaFile.type.startsWith('video/')
          ? 'video'
          : 'image';
      const res = await apiRequest('/api/tools/sound-sticker', {
        method: 'POST',
        body: { mediaBase64, mediaType, audioBase64 },
      });
      container.querySelector('#saStickerImg').src = res.stickerDataUrl;
      const dlWebp = container.querySelector('#saDownloadWebp');
      dlWebp.href = res.stickerDataUrl;
      dlWebp.classList.remove('hidden');

      const audioEl = container.querySelector('#saAudioEl');
      const dlOgg = container.querySelector('#saDownloadOgg');
      if (res.soundDataUrl) {
        audioEl.src = res.soundDataUrl;
        audioEl.classList.remove('hidden');
        dlOgg.href = res.soundDataUrl;
        dlOgg.classList.remove('hidden');
      } else {
        audioEl.classList.add('hidden');
        dlOgg.classList.add('hidden');
      }

      const soundInfo = res.hasSound
        ? `Audio Opus ${res.soundBitrate || '32k'} · ${(res.soundBytes / 1024).toFixed(1)} KB · ${res.soundDuration}s · OggS/OpusHead VALID`
        : 'Tanpa audio (lampirkan audio atau gunakan video bersuara)';
      container.querySelector('#saMeta').textContent =
        `WebP 512×512${res.animated ? ' Animasi' : ''} (${(res.stickerBytes / 1024).toFixed(1)} KB) · ${soundInfo}`;
      container.querySelector('#saPreviewWrap').classList.remove('hidden');
      toast(res.hasSound ? 'Native Sound Sticker WebP + Opus siap!' : 'Stiker WebP siap (tambahkan audio untuk suara).', 'ok');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = `${icon('music', 'mb-icon-sm')} Buat Sound Sticker`;
    }
  });
}

// ---- DATABASE & STORAGE ----
export async function renderDatabaseCenter(container) {
  const data = await apiRequest('/api/system/db-stats');
  container.innerHTML = `
    <div class="stats-grid">
      <div class="stat-card"><div class="label">Ukuran SQLite</div><div class="value">${(data.fileSizeBytes / 1024).toFixed(1)} KB</div><div class="sub">${escapeHtml(data.dbPath.split('/').pop())}</div></div>
      <div class="stat-card"><div class="label">Journal Mode</div><div class="value">${escapeHtml(String(data.walMode).toUpperCase())}</div><div class="sub">Concurrency Ready</div></div>
      <div class="stat-card"><div class="label">Total Tabel</div><div class="value">${data.tables.length}</div><div class="sub">Migrasi aditif aman</div></div>
      <div class="stat-card"><div class="label">Backup / Temp</div><div class="value">${data.backups} / ${data.tempFiles}</div><div class="sub">Terenkripsi / Sementara</div></div>
    </div>

    <div class="panel">
      <div class="panel-header">
        <h2>Distribusi Baris Tabel SQLite</h2>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-outline btn-sm" id="dbVacuumBtn">${icon('refresh', 'mb-icon-sm')} VACUUM Optimize</button>
          <button class="btn btn-primary btn-sm" id="dbBackupNowBtn">${icon('database', 'mb-icon-sm')} Backup Sekarang</button>
        </div>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Nama Tabel</th><th>Jumlah Baris</th></tr></thead>
          <tbody>
            ${data.tables.map((t) => `<tr><td><code>${escapeHtml(t.table)}</code></td><td><strong>${t.rows}</strong></td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelector('#dbVacuumBtn').addEventListener('click', async () => {
    try {
      const r = await apiRequest('/api/system/db-vacuum', { method: 'POST' });
      toast(r.message, 'ok');
      renderDatabaseCenter(container);
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  container.querySelector('#dbBackupNowBtn').addEventListener('click', async () => {
    try {
      await apiRequest('/api/backups', { method: 'POST' });
      toast('Backup terenkripsi berhasil dibuat!', 'ok');
      renderDatabaseCenter(container);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

// ---- SECURITY CENTER ----
export async function renderSecurityCenter(container) {
  const data = await apiRequest('/api/system/security');
  const p = data.posture || {};
  const checks = [
    ['HttpOnly Session Cookie', p.httpOnlyCookie],
    ['SameSite=Lax Protection', p.sameSite === 'Lax'],
    ['CSRF Double-Token Header', p.csrfProtection],
    ['Rate Limiter Auth & Pairing', p.rateLimiting],
    ['Enkripsi API Key AES-256', p.apiKeyEncryption],
    ['Helmet Security Headers', p.helmetHeaders],
    ['Registrasi Publik Terbuka', p.registrationEnabled],
  ];

  container.innerHTML = `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h2>Security Center</h2>
          <p class="muted" style="font-size:0.84rem;margin:2px 0 0;">Status kontrol keamanan aktif &middot; Sesi aktif saat ini: <strong>${p.activeSessions || 0}</strong></p>
        </div>
        <span class="badge badge-green">${icon('shield', 'mb-icon-sm')} Terproteksi</span>
      </div>
      <div class="sec-grid">
        ${checks.map(([label, ok]) => `
          <div class="sec-item ${ok ? 'ok' : 'warn'}">
            ${icon(ok ? 'check' : 'alert', 'mb-icon-sm')}
            <span>${escapeHtml(label)}</span>
            <strong>${ok ? 'AKTIF' : 'OFF'}</strong>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="grid-2" style="margin-top:16px;">
      <div class="panel">
        <div class="panel-header"><h3>Akun Control Panel (${data.users.length})</h3></div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>ID</th><th>Username</th><th>Role</th><th>Login Terakhir</th></tr></thead>
          <tbody>
            ${data.users.map((u) => `<tr><td>${u.id}</td><td><strong>${escapeHtml(u.username)}</strong></td><td><span class="badge badge-gray">${escapeHtml(u.role)}</span></td><td style="font-size:0.78rem;">${escapeHtml(u.last_login_at || '-')}</td></tr>`).join('')}
          </tbody>
        </table></div>
      </div>

      <div class="panel">
        <div class="panel-header"><h3>Audit Trail Terbaru</h3></div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Event</th><th>Pesan</th><th>Aktor</th></tr></thead>
          <tbody>
            ${(data.recentAudits || []).map((a) => `<tr><td><code>${escapeHtml(a.event)}</code></td><td style="font-size:0.8rem;">${escapeHtml(a.message)}</td><td>${escapeHtml(a.actor || '-')}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Belum ada audit log.</td></tr>'}
          </tbody>
        </table></div>
      </div>
    </div>
  `;
}

// ---- API HEALTH & LOGS PANEL ----
export async function renderApiHealthMonitor(container) {
  const [provRes, logRes] = await Promise.all([
    apiRequest('/api/providers'),
    apiRequest('/api/api-logs?limit=40'),
  ]);
  const providers = provRes.providers || [];
  const logs = logRes.items || [];

  container.innerHTML = `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h2>API Health Check &amp; Verifikasi Live</h2>
          <p class="muted" style="font-size:0.83rem;margin:2px 0 0;">Uji koneksi nyata ke provider REST API langsung dari backend (API key tidak pernah dikirim ke browser).</p>
        </div>
      </div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Provider</th><th>Kategori</th><th>Key?</th><th>Status Terakhir</th><th>Aksi</th></tr></thead>
        <tbody>
          ${providers.map((p) => {
            const pName = p.provider_name || p.name;
            return `
            <tr>
              <td><strong>${escapeHtml(p.display_name || pName)}</strong><div class="muted" style="font-size:0.72rem;"><code>${escapeHtml(pName)}</code></div></td>
              <td><span class="badge badge-gray">${escapeHtml(p.service_type)}</span></td>
              <td>${p.has_key ? '<span class="badge badge-green">Terenkripsi</span>' : '<span class="badge badge-gray">Keyless / Kosong</span>'}</td>
              <td id="hc-status-${escapeHtml(pName)}">${p.last_status === 'ok' ? '<span class="badge badge-green">OK</span>' : p.last_status === 'error' ? '<span class="badge badge-red">Error</span>' : '<span class="badge badge-gray">Belum diuji</span>'}</td>
              <td><button class="btn btn-outline btn-sm hc-test-btn" data-name="${escapeHtml(pName)}">Test Live</button></td>
            </tr>
          `;
          }).join('')}
        </tbody>
      </table></div>
    </div>

    <div class="panel" style="margin-top:16px;">
      <div class="panel-header"><h3>Log Request API Terbaru (${logs.length})</h3></div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Waktu</th><th>Provider</th><th>Method</th><th>HTTP</th><th>Latency</th><th>Hasil</th></tr></thead>
        <tbody>
          ${logs.map((l) => `<tr><td style="font-size:0.75rem;">${escapeHtml(l.created_at)}</td><td><code>${escapeHtml(l.provider_name)}</code></td><td>${escapeHtml(l.method)}</td><td>${l.status_code ?? '-'}</td><td>${l.latency_ms} ms</td><td>${l.ok ? '<span class="badge badge-green">OK</span>' : `<span class="badge badge-red" title="${escapeHtml(l.error_message || '')}">ERR</span>`}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Belum ada request API yang tercatat. Klik "Test Live" di atas untuk menguji.</td></tr>'}
        </tbody>
      </table></div>
    </div>
  `;

  container.querySelectorAll('.hc-test-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const name = btn.dataset.name;
      btn.disabled = true;
      btn.textContent = 'Menguji...';
      try {
        const res = await apiRequest(`/api/providers/${encodeURIComponent(name)}/test`, { method: 'POST' });
        const r = res.result;
        const cell = container.querySelector(`#hc-status-${name}`);
        if (cell) {
          cell.innerHTML = `<span class="badge ${r.ok ? 'badge-green' : 'badge-amber'}">${r.ok ? 'LIVE' : 'WARN'}</span> <span style="font-size:0.75rem;color:#475569;">${escapeHtml(r.detail)} (${r.latencyMs}ms)</span>`;
        }
        toast(`${name}: ${r.detail}`, r.ok ? 'ok' : 'info');
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Test Live';
      }
    });
  });
}
