import { apiRequest, esc, fmtDuration, fmtBytes, toast, fileToDataUrl, setCsrfToken } from './api.js?v=3.6';
import { icon } from './icons.js?v=3.6';

const MENU_CATS = [
  { id: 'general', label: 'GENERAL' },
  { id: 'sticker', label: 'STICKER' },
  { id: 'audio', label: 'AUDIO' },
  { id: 'image', label: 'IMAGE' },
  { id: 'video', label: 'VIDEO' },
  { id: 'downloader', label: 'DOWNLOADER' },
  { id: 'group', label: 'GROUP' },
  { id: 'automation', label: 'AUTOMATION' },
  { id: 'fun', label: 'FUN' },
  { id: 'ai', label: 'AI TOOLS' },
  { id: 'utility', label: 'UTILITY' },
  { id: 'owner', label: 'OWNER' },
];

export async function renderDashboard(el, state) {
  const data = await apiRequest('/api/overview');
  state.overview = data;
  const wa = data.whatsapp;
  const tot = data.stats.totals;
  const daily = data.stats.daily || [];
  const maxCmd = Math.max(1, ...daily.map((d) => d.commands_total || 0));

  const chartBars = daily.length
    ? daily.map((d, i) => {
        const val = d.commands_total || 0;
        const h = Math.max(4, Math.round((val / maxCmd) * 90));
        const x = 18 + i * 38;
        return `<g>
          <rect x="${x}" y="${108 - h}" width="24" height="${h}" rx="5" fill="#dc2626" opacity="0.88"></rect>
          <text x="${x + 12}" y="126" font-size="9" text-anchor="middle" fill="#6b7280">${esc((d.stat_date || '').slice(5))}</text>
        </g>`;
      }).join('')
    : '<text x="200" y="70" font-size="12" text-anchor="middle" fill="#9ca3af">Belum ada data aktivitas</text>';

  el.innerHTML = `
    ${state.user?.mustChangePassword ? `<div class="alert alert-warn">${icon('alert', 'mb-icon-sm')}<div class="alert-body">Demi keamanan, segera ganti password default Anda di menu <strong>Bot Settings / Ganti Password</strong>.</div></div>` : ''}
    <div class="stat-grid">
      <div class="stat-card accent">
        <div class="label">Live Connection</div>
        <div class="value" id="ovWaStatus">${esc(String(wa.status || 'disconnected').toUpperCase())}</div>
        <div class="sub">${wa.phoneMasked ? `Nomor: ${esc(wa.phoneMasked)}` : 'Belum tertaut ke WhatsApp'}</div>
      </div>
      <div class="stat-card">
        <div class="label">Current Uptime</div>
        <div class="value" id="ovUptime">${fmtDuration(data.server.uptimeMs)}</div>
        <div class="sub">WA Connected: ${fmtDuration(wa.connectionUptimeMs)}</div>
      </div>
      <div class="stat-card">
        <div class="label">Commands (Success / Failed)</div>
        <div class="value">${tot.commands_success} <span style="font-size:1rem;color:#dc2626;">/ ${tot.commands_failed}</span></div>
        <div class="sub">Total command aktif: ${data.commandsCount}</div>
      </div>
      <div class="stat-card">
        <div class="label">Active Media Jobs</div>
        <div class="value" id="ovMediaJobs">${data.mediaQueue.active} <span style="font-size:0.9rem;color:#6b7280;">(${data.mediaQueue.pending} antre)</span></div>
        <div class="sub">Sticker: ${tot.stickers_created} · Audio: ${tot.audio_processed}</div>
      </div>
    </div>

    <div class="two-col">
      <div class="panel">
        <div class="panel-head">
          <h3>Aktivitas Command Harian (SQLite Real Data)</h3>
          <span class="badge badge-gray">14 Hari Terakhir</span>
        </div>
        <svg viewBox="0 0 560 140" style="width:100%;height:auto;background:#fafafa;border-radius:10px;border:1px solid #f0f2f5;">
          ${chartBars}
        </svg>
        <div class="flex-gap mt-12">
          <span class="badge badge-red">Pesan Masuk: ${tot.messages_received}</span>
          <span class="badge badge-green">Pesan Keluar: ${tot.messages_sent}</span>
          <span class="badge badge-gray">Pengguna: ${data.usersCount}</span>
          <span class="badge badge-gray">Grup: ${data.groupsCount}</span>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Ringkasan Aktivitas Terakhir</h3></div>
        <table>
          <tbody>
            <tr>
              <th>Last Command</th>
              <td>${data.lastCommand ? `<code>.${esc(data.lastCommand.command)}</code> · ${esc(data.lastCommand.status)} (${data.lastCommand.duration_ms}ms)<br><small class="muted">${esc(data.lastCommand.created_at)}</small>` : '<span class="muted">Belum ada command dijalankan</span>'}</td>
            </tr>
            <tr>
              <th>Last Message</th>
              <td>${data.lastMessage ? `${esc(data.lastMessage.sender_name || 'Pengguna')}: ${esc(data.lastMessage.content_preview || '[' + data.lastMessage.message_type + ']')}<br><small class="muted">${esc(data.lastMessage.created_at)}</small>` : '<span class="muted">Belum ada pesan diterima</span>'}</td>
            </tr>
            <tr>
              <th>Media Engines</th>
              <td>Sharp v${esc(data.mediaCapabilities.sharp)} · FFmpeg: <strong>${data.mediaCapabilities.ffmpeg ? 'READY' : 'MISSING'}</strong> · WebPMux: <strong>${data.mediaCapabilities.webpmux ? 'READY' : 'MISSING'}</strong></td>
            </tr>
            <tr>
              <th>Server Memory</th>
              <td>RSS: ${data.server.memoryRssMb} MB · Heap: ${data.server.memoryHeapMb} MB · Node ${esc(data.server.nodeVersion)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><h3>Aksi Cepat</h3></div>
      <div class="flex-gap">
        <button class="btn btn-primary btn-sm" data-goto="connect">${icon('link', 'mb-icon-sm')} Connect WhatsApp (MEBIUSBT)</button>
        <button class="btn btn-soft btn-sm" data-goto="commands">${icon('bolt', 'mb-icon-sm')} Jelajahi 120 Commands</button>
        <button class="btn btn-outline btn-sm" data-goto="sticker">${icon('image', 'mb-icon-sm')} Buka Sticker Tools</button>
        <button class="btn btn-outline btn-sm" data-goto="audio">${icon('music', 'mb-icon-sm')} Buka Audio Tools</button>
        <button class="btn btn-outline btn-sm" data-goto="api">${icon('key', 'mb-icon-sm')} Atur API Provider</button>
      </div>
    </div>
  `;

  el.querySelectorAll('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', () => state.navigate(btn.dataset.goto));
  });
}

export async function renderConnect(el, state) {
  const data = await apiRequest('/api/bot/status');
  const wa = data.whatsapp;
  const ap = wa.activePairing;

  el.innerHTML = `
    <div class="two-col">
      <div class="panel">
        <div class="pairing-box">
          <div class="pairing-ascii">╭━━━━━━━━━━━━━━━━━━╮
MEBIUS
WHATSAPP PAIRING
╰━━━━━━━━━━━━━━━━━━╯</div>
          <div class="badge badge-red" style="margin-bottom:10px;">PAIRING REQUEST: ${esc(wa.pairingLabel || 'MEBIUSBT')}</div>
          <p class="muted" style="font-size:0.84rem;margin:6px 0 16px;">
            Identitas browser: <strong>${esc(wa.browserIdentity)}</strong>
          </p>
          <form id="pairForm">
            <div class="field" style="text-align:left;">
              <label for="pairPhone">Enter WhatsApp Number</label>
              <input id="pairPhone" class="input mono" type="tel" required placeholder="+6281234567890" />
            </div>
            <button id="pairSubmitBtn" type="submit" class="btn btn-primary" style="width:100%;">REQUEST PAIRING CODE</button>
          </form>

          <div id="pairingResultWrap" class="${ap ? '' : 'hidden'}" style="margin-top:18px;">
            <div style="font-size:0.8rem;font-weight:700;color:#4b5563;">KODE PAIRING ASLI DARI WHATSAPP:</div>
            <div class="pairing-code-display" id="pairingCodeVal">${ap ? esc(ap.formattedCode || ap.code) : '—'}</div>
            <div class="flex-gap" style="justify-content:center;margin-bottom:10px;">
              <button type="button" id="copyPairingBtn" class="btn btn-soft btn-sm">${icon('copy', 'mb-icon-sm')} Salin Kode</button>
            </div>
            <div id="pairingNote" class="alert alert-warn" style="text-align:left;font-size:0.8rem;"><div class="alert-body">${ap ? esc(ap.note) : ''}</div></div>
          </div>

          <div id="pairErrWrap" class="alert alert-error hidden" style="margin-top:14px;text-align:left;"></div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <h3>Status Koneksi &amp; Kontrol Session</h3>
          <span class="badge ${wa.isConnected ? 'badge-green' : 'badge-red'}">${esc(String(wa.status).toUpperCase())}</span>
        </div>
        <table>
          <tbody>
            <tr><th>Status Socket</th><td><strong>${esc(wa.status)}</strong></td></tr>
            <tr><th>Session Tersimpan</th><td>${wa.hasSavedSession ? 'Ya (folder sessions/ terlindungi)' : 'Belum ada'}</td></tr>
            <tr><th>Nomor Tertaut</th><td>${wa.phoneMasked ? esc(wa.phoneMasked) : '—'}</td></tr>
            <tr><th>Nama Push</th><td>${wa.pushName ? esc(wa.pushName) : '—'}</td></tr>
            <tr><th>Reconnect Attempts</th><td>${wa.reconnectAttempts}</td></tr>
            <tr><th>Info Terakhir</th><td>${wa.lastDisconnectReason ? esc(wa.lastDisconnectReason) : '—'}</td></tr>
          </tbody>
        </table>

        <div class="flex-gap mt-12">
          <button id="btnConnectWa" class="btn btn-outline btn-sm">${icon('refresh', 'mb-icon-sm')} Connect / QR</button>
          <button id="btnDisconnectWa" class="btn btn-soft btn-sm">Disconnect</button>
          <button id="btnLogoutWa" class="btn btn-danger btn-sm">${icon('power', 'mb-icon-sm')} Logout &amp; Hapus Session</button>
        </div>

        ${wa.qrDataUrl ? `
          <div style="margin-top:18px;text-align:center;">
            <div class="badge badge-amber" style="margin-bottom:8px;">QR CODE PAIRING AKTIF</div>
            <img src="${wa.qrDataUrl}" alt="WhatsApp QR Code" style="margin:0 auto;border:1px solid #e5e7eb;border-radius:12px;width:240px;" />
          </div>
        ` : ''}

        <div class="alert alert-warn mt-12" style="font-size:0.82rem;">
          ${icon('info', 'mb-icon-sm')}
          <div class="alert-body">
            <strong>Catatan Penting MEBIUSBT:</strong><br/>
            MEBIUS mengirimkan permintaan kode kustom <code>MEBIUSBT</code> (8 karakter) melalui protokol resmi tautan perangkat WhatsApp. Apabila server WhatsApp menolak kode kustom, sistem otomatis meminta kode standar WhatsApp dan menampilkan kode asli dari server (tidak pernah dipalsukan).
            <ol style="margin:8px 0 0;padding-left:18px;">
              <li>Buka WhatsApp di HP, lalu pilih <strong>Perangkat Tertaut (Linked Devices)</strong></li>
              <li>Pilih <strong>Tautkan Perangkat</strong>, lalu <strong>Tautkan dengan nomor telepon</strong></li>
              <li>Masukkan kode 8 karakter yang tampil di atas</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  `;

  el.querySelector('#pairForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = el.querySelector('#pairSubmitBtn');
    const errWrap = el.querySelector('#pairErrWrap');
    errWrap.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Menghubungi WhatsApp...';
    try {
      const phone = el.querySelector('#pairPhone').value.trim();
      const res = await apiRequest('/api/bot/pair', { method: 'POST', body: { phone } });
      el.querySelector('#pairingResultWrap').classList.remove('hidden');
      el.querySelector('#pairingCodeVal').textContent = res.pairing.formattedCode || res.pairing.code;
      const pn = el.querySelector('#pairingNote .alert-body') || el.querySelector('#pairingNote');
      if (pn) pn.textContent = res.pairing.note;
      toast('Pairing code resmi diterima dari WhatsApp!', 'ok');
    } catch (err) {
      errWrap.textContent = err.message;
      errWrap.classList.remove('hidden');
      toast(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'REQUEST PAIRING CODE';
    }
  });

  const copyBtn = el.querySelector('#copyPairingBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      const raw = (el.querySelector('#pairingCodeVal').textContent || '').replace(/-/g, '').trim();
      navigator.clipboard?.writeText(raw).then(() => toast('Kode pairing disalin!', 'ok')).catch(() => toast('Gagal menyalin kode.'));
    });
  }

  el.querySelector('#btnConnectWa').addEventListener('click', async () => {
    try {
      await apiRequest('/api/bot/connect', { method: 'POST', body: { force: true } });
      toast('Koneksi WhatsApp dimulai. Tunggu QR/status.', 'ok');
      setTimeout(() => state.refreshCurrentTab(), 1800);
    } catch (err) { toast(err.message); }
  });

  el.querySelector('#btnDisconnectWa').addEventListener('click', async () => {
    try {
      await apiRequest('/api/bot/disconnect', { method: 'POST', body: { logout: false } });
      toast('Socket diputus (session tetap tersimpan).', 'ok');
      state.refreshCurrentTab();
    } catch (err) { toast(err.message); }
  });

  el.querySelector('#btnLogoutWa').addEventListener('click', async () => {
    if (!confirm('Hapus session WhatsApp tersimpan dan logout perangkat tertaut?')) return;
    try {
      await apiRequest('/api/bot/disconnect', { method: 'POST', body: { logout: true } });
      toast('Logout selesai & session dihapus.', 'ok');
      state.refreshCurrentTab();
    } catch (err) { toast(err.message); }
  });
}

export async function renderCommands(el) {
  const data = await apiRequest('/api/commands');
  const p = data.prefix || '.';
  const all = data.categories.flatMap((c) => c.commands);

  el.innerHTML = `
    <div class="panel">
      <div class="panel-head">
        <h3>Katalog ${data.total} Command MEBIUS</h3>
        <div class="flex-gap">
          <select id="cmdCatFilter" class="select" style="width:auto;min-width:160px;">
            <option value="all">Semua Kategori (${data.total})</option>
            ${data.categories.map((c) => `<option value="${esc(c.id)}">${esc(c.id.toUpperCase())} (${c.count})</option>`).join('')}
          </select>
          <input id="cmdSearch" class="input" type="search" placeholder="Cari command..." style="width:210px;" />
        </div>
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>#</th><th>Command</th><th>Kategori</th><th>Deskripsi</th><th>Label</th><th>Tes</th></tr>
          </thead>
          <tbody id="cmdTableBody"></tbody>
        </table>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><h3>Live Command Tester</h3><span class="badge badge-gray">Eksekusi Handler Asli</span></div>
      <form id="cmdTestForm" class="flex-gap" style="align-items:flex-end;">
        <div class="field mb-0" style="width:180px;">
          <label for="testCmdName">Command</label>
          <input id="testCmdName" class="input mono" placeholder="sa" value="sa" required />
        </div>
        <div class="field mb-0" style="flex:1;min-width:200px;">
          <label for="testCmdArgs">Argumen (opsional)</label>
          <input id="testCmdArgs" class="input" placeholder="Contoh: (25*4)+sqrt(144)" />
        </div>
        <button type="submit" class="btn btn-primary btn-sm">Jalankan</button>
      </form>
      <div id="cmdTestOut" class="console-out mt-12 hidden"></div>
      <div id="cmdTestImg" class="mt-12"></div>
    </div>
  `;

  const tbody = el.querySelector('#cmdTableBody');
  const drawRows = () => {
    const cat = el.querySelector('#cmdCatFilter').value;
    const q = el.querySelector('#cmdSearch').value.toLowerCase().trim();
    const list = all.filter((c) => (cat === 'all' || c.category === cat) && (!q || c.name.includes(q) || c.description.toLowerCase().includes(q)));
    tbody.innerHTML = list.map((c) => {
      const badges = [
        c.ownerOnly ? '<span class="badge badge-red">OWNER</span>' : '',
        c.adminOnly ? '<span class="badge badge-amber">ADMIN</span>' : '',
        c.needsConfig ? '<span class="badge badge-gray">API</span>' : '',
        c.requiresMedia ? '<span class="badge badge-gray">MEDIA</span>' : '',
      ].filter(Boolean).join(' ');
      const canQuickTest = !c.requiresMedia && !c.groupOnly && c.name !== 'restart';
      return `<tr>
        <td class="mono muted">${c.order}</td>
        <td><strong class="mono">${esc(p + c.name)}</strong>${c.aliases?.length ? `<br><small class="muted">alias: ${esc(c.aliases.join(', '))}</small>` : ''}</td>
        <td><span class="badge badge-gray">${esc(c.category)}</span></td>
        <td>${esc(c.description)}<br><small class="muted mono">${esc(p + c.usage)}</small></td>
        <td>${badges || '<span class="badge badge-green">PUBLIC</span>'}</td>
        <td>${canQuickTest ? `<button class="btn btn-soft btn-sm" data-run="${esc(c.name)}">Test</button>` : '<span class="muted">—</span>'}</td>
      </tr>`;
    }).join('') || '<tr><td colspan="6" class="muted">Tidak ada command yang cocok.</td></tr>';

    tbody.querySelectorAll('[data-run]').forEach((b) => {
      b.addEventListener('click', () => {
        el.querySelector('#testCmdName').value = b.dataset.run;
        el.querySelector('#cmdTestForm').dispatchEvent(new Event('submit', { cancelable: true }));
        el.querySelector('#cmdTestOut').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });
  };
  drawRows();
  el.querySelector('#cmdCatFilter').addEventListener('change', drawRows);
  el.querySelector('#cmdSearch').addEventListener('input', drawRows);

  el.querySelector('#cmdTestForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const out = el.querySelector('#cmdTestOut');
    const imgWrap = el.querySelector('#cmdTestImg');
    out.classList.remove('hidden');
    out.textContent = 'Menjalankan handler...';
    imgWrap.innerHTML = '';
    try {
      const command = el.querySelector('#testCmdName').value.replace(/^[.!#\/]/, '').trim();
      const args = el.querySelector('#testCmdArgs').value;
      const res = await apiRequest('/api/commands/test', { method: 'POST', body: { command, args } });
      out.textContent = `[${res.executionOk ? 'OK' : res.needsConfig ? 'NEEDS_CONFIG' : 'ERROR'}] .${res.command} (${res.durationMs}ms)\n\n${(res.outputs || []).join('\n\n')}`;
      if (res.mediaOutputs?.length) {
        imgWrap.innerHTML = res.mediaOutputs.map((m) => `<img src="${m.dataUrl}" style="max-width:280px;border:1px solid #e5e7eb;border-radius:10px;" />`).join('');
      }
    } catch (err) {
      out.textContent = `ERROR: ${err.message}`;
    }
  });
}

export async function renderInteractive(el) {
  const [{ settings }, { total }, { whatsapp }] = await Promise.all([
    apiRequest('/api/settings'),
    apiRequest('/api/commands'),
    apiRequest('/api/bot/status'),
  ]);
  const mode = settings.interactive_mode || 'auto';
  const liveLabel = String(whatsapp?.status || 'disconnected').toUpperCase();

  el.innerHTML = `
    <div class="two-col">
      <div class="panel">
        <div class="panel-head"><h3>Pengaturan Interactive WhatsApp</h3></div>
        <div class="field">
          <label for="interMode">Mode Pengiriman Menu</label>
          <select id="interMode" class="select">
            <option value="auto" ${mode === 'auto' ? 'selected' : ''}>AUTO (Native Flow / List Message / Teks Bernomor)</option>
            <option value="native" ${mode === 'native' ? 'selected' : ''}>Native Interactive Buttons</option>
            <option value="list" ${mode === 'list' ? 'selected' : ''}>Single-Select List Message</option>
            <option value="text" ${mode === 'text' ? 'selected' : ''}>Teks Bernomor Universal (1–12)</option>
          </select>
        </div>
        <button id="saveInterBtn" class="btn btn-primary btn-sm">Simpan Mode</button>
        <p class="muted mt-12" style="font-size:0.84rem;">
          Ketika pengguna menekan tombol kategori atau membalas angka 1–12 di WhatsApp Android, <code>src/bot/interactive-handler.js</code> membaca ID callback (<code>mebius:menu:&lt;kategori&gt;</code>) dan langsung mengirim submenu asli yang sesuai.
        </p>
      </div>

      <div class="panel">
        <div class="panel-head"><h3>Simulasi Preview Menu WhatsApp</h3></div>
        <div class="wa-preview">
          <div class="wa-bubble" id="waMenuBubble">╭━━━「 ${esc(settings.bot_name || 'MEBIUS')} BOT 」━━━╮
┃ Status: ${esc(liveLabel)}
┃ Version: v1.0.0
┃ Commands: ${total}
┃ Prefix: ${esc(settings.prefix || '.')}
╰━━━━━━━━━━━━━━━━━━╯</div>
          <div class="wa-btn-grid">
            ${MENU_CATS.map((c) => `<button class="wa-btn-chip" data-cat="${c.id}">[ ${c.label} ]</button>`).join('')}
          </div>
          <div id="waSubPreview" class="wa-bubble hidden" style="margin-top:10px;background:#dcf8c6;"></div>
        </div>
      </div>
    </div>
  `;

  el.querySelector('#saveInterBtn').addEventListener('click', async () => {
    try {
      const val = el.querySelector('#interMode').value;
      await apiRequest('/api/settings', { method: 'PATCH', body: { interactive_mode: val } });
      toast('Mode interactive menu disimpan!', 'ok');
    } catch (err) { toast(err.message); }
  });

  el.querySelectorAll('[data-cat]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const res = await apiRequest('/api/commands');
      const cat = res.categories.find((c) => c.id === btn.dataset.cat);
      const sub = el.querySelector('#waSubPreview');
      if (cat) {
        sub.classList.remove('hidden');
        sub.textContent = `Submenu ${cat.id.toUpperCase()} (${cat.count} cmds):\n` + cat.commands.map((c) => `• .${c.name} — ${c.description}`).join('\n');
      }
    });
  });
}

export async function renderStickerTools(el) {
  el.innerHTML = `
    <div class="two-col">
      <div class="panel">
        <div class="panel-head"><h3>Sticker Studio (Sharp + node-webpmux)</h3></div>
        <form id="stkForm">
          <div class="field">
            <label for="stkFile">Pilih Gambar (PNG/JPG/WebP)</label>
            <input id="stkFile" type="file" accept="image/*" class="input" required />
          </div>
          <div class="form-row">
            <div class="field"><label for="stkPack">Packname EXIF</label><input id="stkPack" class="input" value="MEBIUS Bot" /></div>
            <div class="field"><label for="stkAuthor">Author EXIF</label><input id="stkAuthor" class="input" value="BimzOfficial" /></div>
          </div>
          <div class="field">
            <label for="stkWm">Watermark Teks (opsional)</label>
            <input id="stkWm" class="input" placeholder="Kosongkan jika tanpa teks" />
          </div>
          <div class="field">
            <label class="switch"><input id="stkCircle" type="checkbox" /> Bentuk Lingkaran (.circle)</label>
          </div>
          <button id="stkBtn" type="submit" class="btn btn-primary btn-sm">Buat Sticker WebP</button>
        </form>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>Hasil Sticker WebP</h3></div>
        <div id="stkResult" style="text-align:center;min-height:220px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#f8f9fb;border:1px dashed #d1d5db;border-radius:12px;padding:18px;">
          <span class="muted">Unggah gambar lalu klik "Buat Sticker WebP".</span>
        </div>
      </div>
    </div>
  `;

  el.querySelector('#stkForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = el.querySelector('#stkFile').files?.[0];
    if (!file) return;
    const btn = el.querySelector('#stkBtn');
    const out = el.querySelector('#stkResult');
    btn.disabled = true; btn.textContent = 'Memproses...';
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await apiRequest('/api/media/sticker', {
        method: 'POST',
        body: {
          dataBase64: dataUrl,
          kind: 'image',
          packname: el.querySelector('#stkPack').value,
          author: el.querySelector('#stkAuthor').value,
          watermark: el.querySelector('#stkWm').value,
          circle: el.querySelector('#stkCircle').checked,
        },
      });
      out.innerHTML = `<img src="${res.dataUrl}" alt="Sticker" style="max-width:220px;margin-bottom:12px;filter:drop-shadow(0 4px 10px rgba(0,0,0,0.1));" />
        <div class="badge badge-green" style="margin-bottom:10px;">WebP • ${fmtBytes(res.sizeBytes)}</div>
        <a href="${res.dataUrl}" download="mebius-sticker.webp" class="btn btn-soft btn-sm">${icon('download', 'mb-icon-sm')} Unduh Sticker .webp</a>`;
      toast('Sticker WebP berhasil dibuat!', 'ok');
    } catch (err) {
      out.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
      toast(err.message);
    } finally {
      btn.disabled = false; btn.textContent = 'Buat Sticker WebP';
    }
  });
}

export async function renderAudioTools(el) {
  el.innerHTML = `
    <div class="two-col">
      <div class="panel">
        <div class="panel-head"><h3>Audio Processing Studio (FFmpeg)</h3></div>
        <form id="audForm">
          <div class="field">
            <label for="audFile">Pilih File Audio / Video</label>
            <input id="audFile" type="file" accept="audio/*,video/*" class="input" required />
          </div>
          <div class="form-row">
            <div class="field">
              <label for="audEffect">Efek Audio</label>
              <select id="audEffect" class="select">
                <option value="tomp3">Convert to MP3 (.tomp3)</option>
                <option value="bass">Bass Boost (.bass)</option>
                <option value="deep">Deep Voice (.deep)</option>
                <option value="nightcore">Nightcore (.nightcore)</option>
                <option value="slow">Slow Down (.slow)</option>
                <option value="fast">Speed Up (.fast)</option>
                <option value="reverse">Reverse (.reverse)</option>
                <option value="volume">Volume Gain (.volume)</option>
              </select>
            </div>
            <div class="field">
              <label for="audParam">Parameter (opsional)</label>
              <input id="audParam" class="input" placeholder="cth: 12 / 0.8 / 1.5" />
            </div>
          </div>
          <button id="audBtn" type="submit" class="btn btn-primary btn-sm">Proses Audio</button>
        </form>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>Hasil Audio MP3</h3></div>
        <div id="audResult" style="min-height:180px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#f8f9fb;border:1px dashed #d1d5db;border-radius:12px;padding:18px;">
          <span class="muted">Unggah file audio/video untuk memproses via FFmpeg.</span>
        </div>
      </div>
    </div>
  `;

  el.querySelector('#audForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = el.querySelector('#audFile').files?.[0];
    if (!file) return;
    const btn = el.querySelector('#audBtn');
    const out = el.querySelector('#audResult');
    btn.disabled = true; btn.textContent = 'Memproses FFmpeg...';
    try {
      const dataUrl = await fileToDataUrl(file);
      const extMatch = file.name.match(/\.[a-z0-9]{2,5}$/i);
      const res = await apiRequest('/api/media/audio', {
        method: 'POST',
        body: {
          dataBase64: dataUrl,
          ext: extMatch ? extMatch[0] : '.mp3',
          effect: el.querySelector('#audEffect').value,
          param: el.querySelector('#audParam').value,
        },
      });
      out.innerHTML = `<audio controls src="${res.dataUrl}" style="width:100%;max-width:340px;margin-bottom:12px;"></audio>
        <div class="badge badge-green" style="margin-bottom:10px;">MP3 • ${fmtBytes(res.sizeBytes)}</div>
        <a href="${res.dataUrl}" download="mebius-audio.mp3" class="btn btn-soft btn-sm">${icon('download', 'mb-icon-sm')} Unduh MP3</a>`;
      toast('Audio berhasil diproses!', 'ok');
    } catch (err) {
      out.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
      toast(err.message);
    } finally {
      btn.disabled = false; btn.textContent = 'Proses Audio';
    }
  });
}

export async function renderAutomation(el, state) {
  const [{ settings }, { items }] = await Promise.all([
    apiRequest('/api/settings'),
    apiRequest('/api/automation/auto-replies'),
  ]);

  el.innerHTML = `
    <div class="panel">
      <div class="panel-head"><h3>Pengaturan Automasi Global</h3></div>
      <div class="flex-gap" style="gap:20px;">
        <label class="switch"><input id="autoReadToggle" type="checkbox" ${settings.autoread_global === 'true' ? 'checked' : ''} /> Auto Read Pesan</label>
        <label class="switch"><input id="autoReactToggle" type="checkbox" ${settings.autoreact_global === 'true' ? 'checked' : ''} /> Auto React Pesan</label>
        <input id="autoReactEmoji" class="input" style="width:80px;text-align:center;" value="${esc(settings.autoreact_emoji || '⚡')}" />
        <button id="saveAutoGlobal" class="btn btn-primary btn-sm">Simpan</button>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><h3>Tambah Aturan Auto Reply</h3></div>
      <form id="arForm" class="form-row">
        <div class="field"><label>Keyword / Pola</label><input id="arKw" class="input" required placeholder="halo" /></div>
        <div class="field">
          <label>Match Type / Scope</label>
          <div class="flex-gap">
            <select id="arType" class="select" style="flex:1;"><option value="contains">contains</option><option value="exact">exact</option><option value="regex">regex</option></select>
            <select id="arScope" class="select" style="flex:1;"><option value="all">all</option><option value="group">group</option><option value="private">private</option></select>
          </div>
        </div>
        <div class="field" style="grid-column:1/-1;"><label>Balasan Otomatis</label><input id="arResp" class="input" required placeholder="Halo! Ketik .menu untuk melihat seluruh fitur MEBIUS." /></div>
        <div><button type="submit" class="btn btn-primary btn-sm">Tambah Auto Reply</button></div>
      </form>
    </div>

    <div class="panel">
      <div class="panel-head"><h3>Daftar Auto Reply (${items.length})</h3></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>ID</th><th>Keyword</th><th>Tipe</th><th>Balasan</th><th>Hit</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            ${items.map((r) => `<tr>
              <td class="mono">#${r.id}</td>
              <td><code>${esc(r.keyword)}</code></td>
              <td>${esc(r.match_type)} · ${esc(r.scope)}</td>
              <td>${esc(r.response)}</td>
              <td>${r.hit_count}</td>
              <td><span class="badge ${r.enabled ? 'badge-green' : 'badge-gray'}">${r.enabled ? 'ON' : 'OFF'}</span></td>
              <td class="flex-gap">
                <button class="btn btn-outline btn-sm" data-toggle="${r.id}" data-val="${r.enabled ? 0 : 1}">${r.enabled ? 'Matikan' : 'Aktifkan'}</button>
                <button class="btn btn-danger btn-sm" data-del="${r.id}">Hapus</button>
              </td>
            </tr>`).join('') || '<tr><td colspan="7" class="muted">Belum ada aturan auto reply.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;

  el.querySelector('#saveAutoGlobal').addEventListener('click', async () => {
    try {
      await apiRequest('/api/settings', {
        method: 'PATCH',
        body: {
          autoread_global: String(el.querySelector('#autoReadToggle').checked),
          autoreact_global: String(el.querySelector('#autoReactToggle').checked),
          autoreact_emoji: el.querySelector('#autoReactEmoji').value.trim() || '⚡',
        },
      });
      toast('Automasi global diperbarui!', 'ok');
    } catch (err) { toast(err.message); }
  });

  el.querySelector('#arForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/api/automation/auto-replies', {
        method: 'POST',
        body: {
          keyword: el.querySelector('#arKw').value,
          match_type: el.querySelector('#arType').value,
          scope: el.querySelector('#arScope').value,
          response: el.querySelector('#arResp').value,
        },
      });
      toast('Auto reply ditambahkan!', 'ok');
      state.refreshCurrentTab();
    } catch (err) { toast(err.message); }
  });

  el.querySelectorAll('[data-toggle]').forEach((b) => {
    b.addEventListener('click', async () => {
      await apiRequest(`/api/automation/auto-replies/${b.dataset.toggle}`, { method: 'PATCH', body: { enabled: b.dataset.val === '1' } });
      state.refreshCurrentTab();
    });
  });

  el.querySelectorAll('[data-del]').forEach((b) => {
    b.addEventListener('click', async () => {
      await apiRequest(`/api/automation/auto-replies/${b.dataset.del}`, { method: 'DELETE' });
      toast('Aturan dihapus.', 'ok');
      state.refreshCurrentTab();
    });
  });
}

export async function renderGroups(el, state) {
  const { groups, liveGroups, blockedUsers } = await apiRequest('/api/groups');

  el.innerHTML = `
    <div class="panel">
      <div class="panel-head"><h3>Pengaturan Grup (${groups.length})</h3><span class="badge badge-gray">Live WA Groups: ${liveGroups.length}</span></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Grup</th><th>Welcome</th><th>Goodbye</th><th>AntiSpam</th><th>AntiLink</th><th>AntiBot</th><th>Filter</th></tr></thead>
          <tbody>
            ${groups.map((g) => `<tr>
              <td><strong>${esc(g.name || g.jid)}</strong><br><small class="muted mono">${esc(g.jid)}</small></td>
              <td><input type="checkbox" data-gjid="${esc(g.jid)}" data-field="welcome_enabled" ${g.welcome_enabled ? 'checked' : ''} /></td>
              <td><input type="checkbox" data-gjid="${esc(g.jid)}" data-field="goodbye_enabled" ${g.goodbye_enabled ? 'checked' : ''} /></td>
              <td><input type="checkbox" data-gjid="${esc(g.jid)}" data-field="antispam_enabled" ${g.antispam_enabled ? 'checked' : ''} /></td>
              <td><input type="checkbox" data-gjid="${esc(g.jid)}" data-field="antlink_enabled" ${g.antlink_enabled ? 'checked' : ''} /></td>
              <td><input type="checkbox" data-gjid="${esc(g.jid)}" data-field="antibot_enabled" ${g.antibot_enabled ? 'checked' : ''} /></td>
              <td><input type="checkbox" data-gjid="${esc(g.jid)}" data-field="filter_enabled" ${g.filter_enabled ? 'checked' : ''} /></td>
            </tr>`).join('') || '<tr><td colspan="7" class="muted">Belum ada grup tercatat. Hubungkan WhatsApp dan gunakan bot di grup agar otomatis muncul di sini.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><h3>Pengguna Diblokir (${blockedUsers.length})</h3></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Nomor/JID</th><th>Alasan</th><th>Tanggal</th><th>Aksi</th></tr></thead>
          <tbody>
            ${blockedUsers.map((b) => `<tr>
              <td class="mono">${esc(b.phone || b.jid)}</td>
              <td>${esc(b.reason || '-')}</td>
              <td>${esc(b.created_at)}</td>
              <td><button class="btn btn-outline btn-sm" data-unblock="${esc(b.jid)}">Unblock</button></td>
            </tr>`).join('') || '<tr><td colspan="4" class="muted">Tidak ada pengguna yang diblokir.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>
  `;

  el.querySelectorAll('[data-gjid]').forEach((cb) => {
    cb.addEventListener('change', async () => {
      try {
        await apiRequest(`/api/groups/${encodeURIComponent(cb.dataset.gjid)}`, {
          method: 'PATCH',
          body: { [cb.dataset.field]: cb.checked ? 1 : 0 },
        });
        toast('Pengaturan grup diperbarui!', 'ok');
      } catch (err) { toast(err.message); }
    });
  });

  el.querySelectorAll('[data-unblock]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/api/blocked/${encodeURIComponent(btn.dataset.unblock)}`, { method: 'DELETE' });
      toast('Blokir pengguna dibuka.', 'ok');
      state.refreshCurrentTab();
    });
  });
}

export async function renderApiSettings(el, state) {
  const [{ providers }, modelsData, aiCfgRes] = await Promise.all([
    apiRequest('/api/providers'),
    apiRequest('/api/ai/models').catch(() => ({ gemini: [], presets: {} })),
    apiRequest('/api/ai/config').catch(() => ({ config: {} })),
  ]);
  const geminiModels = modelsData.gemini || [];
  const presets = modelsData.presets || {};
  const aiCfg = aiCfgRes.config || {};
  const geminiProv = providers.find((p) => p.provider_name === 'gemini') || { model: 'gemini-4-hydrogen' };
  const gens = ['Gemini 4', 'Gemini 3.x', 'Gemini 2.5', 'Gemini 2.0'];

  el.innerHTML = `
    <div class="alert alert-warn" style="font-size:0.84rem;">
      ${icon('lock', 'mb-icon-sm')}
      <div class="alert-body">Semua API Key dienkripsi dengan <strong>AES-256-GCM</strong> di SQLite dan <strong>tidak pernah dikembalikan dalam bentuk plaintext</strong> ke browser. Semua daftar model Gemini di bawah adalah model API nyata Google (2.0 &rarr; 4.x).</div>
    </div>

    <!-- REAL AI MODEL STUDIO & GEMINI 2.0 → 4 PICKER -->
    <div class="panel" style="margin-bottom:16px;">
      <div class="panel-header">
        <div>
          <h2>AI Engine &amp; Gemini Model Studio (Nyata 2.0 &rarr; 4)</h2>
          <p class="muted" style="font-size:0.82rem;margin:2px 0 0;">Pilih provider aktif, model nyata, level thinking (Gemini 4), atau tarik daftar model live langsung dari API key Anda.</p>
        </div>
        <button class="btn btn-primary btn-sm" id="aiCfgSaveBtn">${icon('check', 'mb-icon-sm')} Simpan Konfigurasi AI</button>
      </div>

      <div class="form-row" style="margin-bottom:12px;">
        <div class="field" style="margin-bottom:0;">
          <label>Provider AI Utama (Default Bot)</label>
          <select id="aiPrefProvider" class="input">
            <option value="" ${!aiCfg.preferredProvider ? 'selected' : ''}>Auto (prioritas yang aktif &amp; punya key)</option>
            <option value="gemini" ${aiCfg.preferredProvider === 'gemini' ? 'selected' : ''}>Google Gemini (2.0 &ndash; 4)</option>
            <option value="openai" ${aiCfg.preferredProvider === 'openai' ? 'selected' : ''}>OpenAI (GPT)</option>
            <option value="groq" ${aiCfg.preferredProvider === 'groq' ? 'selected' : ''}>Groq Cloud</option>
            <option value="openrouter" ${aiCfg.preferredProvider === 'openrouter' ? 'selected' : ''}>OpenRouter</option>
            <option value="ollama" ${aiCfg.preferredProvider === 'ollama' ? 'selected' : ''}>Ollama (Self-Hosted)</option>
            <option value="custom_ai" ${aiCfg.preferredProvider === 'custom_ai' ? 'selected' : ''}>Custom OpenAI-Compatible</option>
          </select>
        </div>
        <div class="field" style="margin-bottom:0;">
          <label>Thinking Level (khusus Gemini 4)</label>
          <select id="aiThinkingLevel" class="input">
            <option value="low" ${aiCfg.thinkingLevel === 'low' ? 'selected' : ''}>Low (Paling Cepat)</option>
            <option value="medium" ${!aiCfg.thinkingLevel || aiCfg.thinkingLevel === 'medium' ? 'selected' : ''}>Medium (Rekomendasi Seimbang)</option>
            <option value="high" ${aiCfg.thinkingLevel === 'high' ? 'selected' : ''}>High (Reasoning Dalam)</option>
            <option value="xhigh" ${aiCfg.thinkingLevel === 'xhigh' ? 'selected' : ''}>XHigh (Neon / Hydrogen)</option>
          </select>
        </div>
      </div>

      <div class="form-row" style="margin-bottom:12px;">
        <div class="field" style="margin-bottom:0;">
          <label>Temperature (0.0 &ndash; 2.0)</label>
          <input id="aiTemp" type="number" step="0.1" min="0" max="2" class="input" value="${esc(String(aiCfg.temperature ?? 0.7))}" />
        </div>
        <div class="field" style="margin-bottom:0;">
          <label>Max Output Tokens</label>
          <input id="aiMaxTokens" type="number" min="64" max="8192" class="input" value="${esc(String(aiCfg.maxTokens ?? 900))}" />
        </div>
      </div>

      <div class="field">
        <label>System Prompt Bot (.ai / .ask / dsb.)</label>
        <textarea id="aiSysPrompt" class="textarea" rows="2" style="min-height:64px;">${esc(aiCfg.systemPrompt || '')}</textarea>
      </div>

      <!-- GEMINI 2.0 -> 4 REAL MODEL CARDS -->
      <div style="border-top:1px solid #e2e8f0;padding-top:14px;margin-top:6px;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
          <div>
            <strong style="font-size:0.9rem;">Katalog Model Resmi Google Gemini (${geminiModels.length} model nyata)</strong>
            <div class="muted" style="font-size:0.76rem;">Klik model untuk memilih &middot; Model aktif Gemini saat ini: <code id="activeGeminiLbl">${esc(geminiProv.model || 'gemini-4-hydrogen')}</code></div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="fetchLiveGeminiBtn">${icon('refresh', 'mb-icon-sm')} Ambil Live dari API Key</button>
          </div>
        </div>

        <div id="liveModelsBox" class="alert alert-info hidden" style="font-size:0.78rem;margin-bottom:10px;"></div>

        ${gens.map((gen) => {
          const list = geminiModels.filter((m) => m.gen === gen);
          if (!list.length) return '';
          return `
            <div style="margin-bottom:12px;">
              <div style="font-size:0.72rem;font-weight:800;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;margin-bottom:6px;">${esc(gen)}</div>
              <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(248px,1fr));gap:8px;">
                ${list.map((m) => {
                  const selected = (geminiProv.model || '') === m.id;
                  const badgeCls = m.status === 'GA' ? 'badge-green' : m.status === 'Shut down' ? 'badge-red' : m.status.startsWith('Deprecated') ? 'badge-amber' : 'badge-gray';
                  return `
                    <button type="button" class="gm-card" data-pick-gemini="${esc(m.id)}"
                      style="text-align:left;padding:10px 12px;border-radius:12px;border:1.5px solid ${selected ? '#dc2626' : '#e2e8f0'};background:${selected ? '#fef2f2' : '#fff'};cursor:pointer;">
                      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:3px;">
                        <strong style="font-size:0.81rem;color:${selected ? '#991b1b' : '#0f172a'};">${esc(m.label)}</strong>
                        <span class="badge ${badgeCls}" style="font-size:0.62rem;padding:2px 6px;">${esc(m.status)}</span>
                      </div>
                      <div class="mono" style="font-size:0.7rem;color:#475569;margin-bottom:2px;">${esc(m.id)}</div>
                      <div style="font-size:0.71rem;color:#64748b;line-height:1.35;">${m.freeTier ? 'Free & Paid · ' : 'Paid · '}${esc(m.note)}</div>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          `;
        }).join('')}

        <!-- REAL PROMPT TESTER -->
        <div style="margin-top:14px;padding:12px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;">
          <div style="font-size:0.78rem;font-weight:800;color:#334155;margin-bottom:6px;">Uji Respons Model AI Secara Nyata</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input id="aiTestPrompt" class="input" style="flex:1;min-width:200px;" value="Sebutkan dalam 1 kalimat bahwa koneksi model AI berhasil." />
            <button type="button" class="btn btn-primary btn-sm" id="aiTestRunBtn">${icon('bolt', 'mb-icon-sm')} Test Prompt</button>
          </div>
          <div id="aiTestOut" class="hidden" style="margin-top:10px;font-size:0.82rem;padding:10px 12px;border-radius:10px;background:#fff;border:1px solid #e2e8f0;white-space:pre-wrap;"></div>
        </div>
      </div>
    </div>

    <div class="panel" style="margin-top:16px;">
      <div class="panel-header">
        <div>
          <h3 style="margin:0;">REST API Eksternal Terverifikasi (Fallback Fitur Bot)</h3>
          <p class="muted" style="font-size:0.82rem;margin:3px 0 0;">Masukkan API key di kartu provider <code>bimzv2</code> &amp; <code>yanzapi</code> di bawah (atau lewat variabel env <code>BIMZV2_API_KEY</code> &amp; <code>YANZAPI_API_KEY</code>). Kunci Gemini yang sudah aktif tidak diubah.</p>
        </div>
      </div>
      <div class="grid-2" style="gap:12px;font-size:0.82rem;">
        <div style="padding:12px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;">
          <strong style="color:#0f172a;">RESTAPIBIMZ v2</strong> <span class="muted">· apirestapibimzv2.vercel.app</span>
          <div style="margin-top:6px;line-height:1.55;color:#475569;">
            Endpoint aktif teruji:<br />
            <code>/api/downloader/tiktok</code> · <code>/api/search/youtube</code> · <code>/api/search/wikipedia</code> · <code>/api/info/weather</code> · <code>/api/tools/shorturl</code>
          </div>
        </div>
        <div style="padding:12px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;">
          <strong style="color:#0f172a;">yanz.api</strong> <span class="muted">· www.yanzapi.my.id</span>
          <div style="margin-top:6px;line-height:1.55;color:#475569;">
            <strong>13 endpoint downloader terpasang:</strong><br />
            <code>aio</code> · <code>tiktok</code> · <code>instagram</code> · <code>facebook</code> · <code>twitter</code> · <code>pinterest</code> · <code>mediafire</code> · <code>gdrive</code> · <code>github</code> · <code>spotify</code> · <code>spotify-audio</code> · <code>youtube</code> · <code>sfl</code><br />
            <span class="muted">+ <code>ai/deepai</code> · <code>tools/translate</code> · <code>info/gempa</code> · <code>info/cuaca</code> · <code>islami/sholat</code> · <code>tools/qrcode</code></span>
          </div>
        </div>
      </div>

      <!-- v3.5: Cobalt v11 Self-Hosted / Railway Instance Tester -->
      <div style="margin-top:12px;padding:14px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;font-size:0.82rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
          <div>
            <strong style="color:#0f172a;">Cobalt v11 (Self-Hosted / Railway)</strong>
            <span class="muted"> · folder <code>cobalt/Dockerfile</code> siap deploy sebagai service kedua di Railway</span>
          </div>
          <span class="badge badge-gray">tunnel · redirect · picker · local-processing</span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <input id="cobaltTestUrl" class="input" style="flex:1;min-width:220px;" placeholder="http://cobalt.railway.internal:9000 atau https://cobalt.domain.anda" />
          <input id="cobaltTestKey" class="input" style="width:190px;" type="password" placeholder="API Key (opsional)" />
          <button type="button" class="btn btn-primary btn-sm" id="cobaltTestBtn">${icon('bolt', 'mb-icon-sm')} Cek Instance Cobalt</button>
        </div>
        <div id="cobaltTestOut" class="hidden" style="margin-top:8px;font-size:0.79rem;padding:8px 10px;border-radius:8px;background:#fff;border:1px solid #e2e8f0;white-space:pre-wrap;"></div>
        <div class="muted" style="font-size:0.74rem;margin-top:6px;">
          Set <code>COBALT_API_URL</code> di Railway Variables (atau simpan di baris provider <code>cobalt</code> di bawah). Untuk Railway 2-service, lihat panduan singkat di <code>cobalt/README.md</code>.
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><h3>Konfigurasi API Provider</h3></div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Provider</th><th>Kategori</th><th>Endpoint / Model</th><th>API Key (Masked)</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            ${providers.map((p) => {
              const pList = presets[p.provider_name] || [];
              return `<tr>
                <td><strong>${esc(p.display_name)}</strong><br><small class="muted mono">${esc(p.provider_name)}</small></td>
                <td><span class="badge badge-gray">${esc(p.service_type)}</span></td>
                <td>
                  <input class="input mono" style="font-size:0.78rem;padding:6px 8px;margin-bottom:4px;" data-ep="${esc(p.provider_name)}" value="${esc(p.endpoint_url || '')}" placeholder="Endpoint URL" />
                  ${p.service_type === 'ai' ? `
                    <input list="dl-${esc(p.provider_name)}" class="input mono" style="font-size:0.78rem;padding:6px 8px;" data-model="${esc(p.provider_name)}" value="${esc(p.model || '')}" placeholder="Model ID (ketik bebas atau pilih)" />
                    ${pList.length ? `<datalist id="dl-${esc(p.provider_name)}">${pList.map((m) => `<option value="${esc(m.id)}">${esc(m.label)} (${esc(m.status)})</option>`).join('')}</datalist>` : ''}
                  ` : ''}
                </td>
                <td>
                  <input class="input mono" type="password" style="font-size:0.78rem;padding:6px 8px;" data-key="${esc(p.provider_name)}" placeholder="${p.has_key ? 'Tersimpan: ' + esc(p.key_preview) : 'Belum diisi'}" />
                </td>
                <td>
                  <span class="badge ${p.last_status === 'ok' || p.last_status === 'configured' ? 'badge-green' : p.last_status === 'error' ? 'badge-red' : 'badge-amber'}">${esc(p.last_status)}</span>
                  <label class="switch mt-12" style="font-size:0.76rem;"><input type="checkbox" data-en="${esc(p.provider_name)}" ${p.enabled ? 'checked' : ''} /> Aktif</label>
                </td>
                <td><button class="btn btn-primary btn-sm" data-save="${esc(p.provider_name)}">Simpan</button></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  // Save global AI config
  el.querySelector('#aiCfgSaveBtn').addEventListener('click', async () => {
    try {
      await apiRequest('/api/ai/config', {
        method: 'POST',
        body: {
          preferredProvider: el.querySelector('#aiPrefProvider').value,
          thinkingLevel: el.querySelector('#aiThinkingLevel').value,
          temperature: Number(el.querySelector('#aiTemp').value),
          maxTokens: Number(el.querySelector('#aiMaxTokens').value),
          systemPrompt: el.querySelector('#aiSysPrompt').value,
        },
      });
      toast('Konfigurasi AI global tersimpan!', 'ok');
    } catch (err) { toast(err.message, 'error'); }
  });

  // Click any Gemini 2.0-4 card to select & save directly to DB
  el.querySelectorAll('[data-pick-gemini]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const modelId = btn.dataset.pickGemini;
      const modelInput = el.querySelector('[data-model="gemini"]');
      if (modelInput) modelInput.value = modelId;
      el.querySelector('#activeGeminiLbl').textContent = modelId;
      el.querySelectorAll('[data-pick-gemini]').forEach((b) => {
        const active = b.dataset.pickGemini === modelId;
        b.style.borderColor = active ? '#dc2626' : '#e2e8f0';
        b.style.background = active ? '#fef2f2' : '#fff';
      });
      try {
        await apiRequest('/api/providers/gemini', { method: 'PATCH', body: { model: modelId } });
        toast(`Model Gemini aktif diubah ke "${modelId}"!`, 'ok');
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  // Fetch live models from Google Gemini API key
  el.querySelector('#fetchLiveGeminiBtn').addEventListener('click', async () => {
    const box = el.querySelector('#liveModelsBox');
    const btn = el.querySelector('#fetchLiveGeminiBtn');
    btn.disabled = true;
    try {
      const res = await apiRequest('/api/providers/gemini/models', { method: 'POST' });
      const dl = el.querySelector('#dl-gemini');
      if (dl && res.models?.length) {
        dl.innerHTML = res.models.map((m) => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('');
      }
      box.className = 'alert alert-success';
      box.innerHTML = `<div class="alert-body">Berhasil menarik <strong>${res.models.length}</strong> model live langsung dari Google Gemini API! Contoh: <code>${res.models.slice(0, 6).map((m) => esc(m.id)).join('</code>, <code>')}</code></div>`;
      toast(`${res.models.length} model live berhasil diambil dari Google API!`, 'ok');
    } catch (err) {
      box.className = 'alert alert-error';
      box.innerHTML = `<div class="alert-body">${esc(err.message)}</div>`;
    } finally {
      btn.disabled = false;
    }
  });

  // Live prompt test
  el.querySelector('#aiTestRunBtn').addEventListener('click', async () => {
    const outBox = el.querySelector('#aiTestOut');
    const btn = el.querySelector('#aiTestRunBtn');
    btn.disabled = true;
    outBox.classList.remove('hidden');
    outBox.textContent = 'Mengirim prompt nyata ke provider AI...';
    try {
      const prompt = el.querySelector('#aiTestPrompt').value.trim();
      const res = await apiRequest('/api/ai/test', { method: 'POST', body: { prompt } });
      outBox.textContent = `PASS (${res.provider} · model: ${res.reportedModel || res.model} · ${res.latencyMs} ms)\n\n${res.text}`;
      toast(`Tes AI berhasil (${res.latencyMs} ms)!`, 'ok');
    } catch (err) {
      outBox.textContent = `GAGAL / NEEDS CONFIG:\n${err.message}`;
    } finally {
      btn.disabled = false;
    }
  });

  // Live Cobalt v11 instance checker
  const cobaltBtn = el.querySelector('#cobaltTestBtn');
  if (cobaltBtn) {
    cobaltBtn.addEventListener('click', async () => {
      const out = el.querySelector('#cobaltTestOut');
      const urlVal = el.querySelector('#cobaltTestUrl')?.value.trim() || '';
      const keyVal = el.querySelector('#cobaltTestKey')?.value.trim() || '';
      cobaltBtn.disabled = true;
      out.classList.remove('hidden');
      out.textContent = 'Menghubungi instance Cobalt v11...';
      try {
        const res = await apiRequest('/api/cobalt/test', {
          method: 'POST',
          body: { url: urlVal, api_key: keyVal },
        });
        out.textContent = `ONLINE · Cobalt v${res.version} (${res.latencyMs} ms)\nURL: ${res.url}\nLayanan aktif (${res.services?.length || 0}): ${(res.services || []).join(', ') || '-'}`;
        toast('Instance Cobalt v11 ONLINE!', 'ok');
      } catch (err) {
        out.textContent = `BELUM TERHUBUNG:\n${err.message}`;
      } finally {
        cobaltBtn.disabled = false;
      }
    });
  }

  el.querySelectorAll('[data-save]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const name = btn.dataset.save;
      const body = {
        endpoint_url: el.querySelector(`[data-ep="${name}"]`)?.value ?? '',
        enabled: Boolean(el.querySelector(`[data-en="${name}"]`)?.checked),
      };
      const modelEl = el.querySelector(`[data-model="${name}"]`);
      if (modelEl) body.model = modelEl.value.trim();
      const keyEl = el.querySelector(`[data-key="${name}"]`);
      if (keyEl && keyEl.value.trim()) body.api_key = keyEl.value.trim();
      try {
        await apiRequest(`/api/providers/${encodeURIComponent(name)}`, { method: 'PATCH', body });
        toast(`Provider ${name} tersimpan!`, 'ok');
        state.refreshCurrentTab();
      } catch (err) { toast(err.message); }
    });
  });
}

export async function renderBotSettings(el, state) {
  const [{ settings }, { backups }] = await Promise.all([
    apiRequest('/api/settings'),
    apiRequest('/api/backups'),
  ]);

  el.innerHTML = `
    <div class="two-col">
      <div class="panel">
        <div class="panel-head"><h3>Pengaturan Umum Bot</h3></div>
        <form id="settingsForm">
          <div class="form-row">
            <div class="field"><label>Nama Bot</label><input class="input" name="bot_name" value="${esc(settings.bot_name || 'MEBIUS')}" /></div>
            <div class="field"><label>Prefix Command</label><input class="input mono" name="prefix" maxlength="3" value="${esc(settings.prefix || '.')}" /></div>
          </div>
          <div class="form-row">
            <div class="field"><label>Nama Owner</label><input class="input" name="owner_name" value="${esc(settings.owner_name || 'BimzOfficial')}" /></div>
            <div class="field"><label>Nomor Owner (digit)</label><input class="input mono" name="owner_number" value="${esc(settings.owner_number || '')}" placeholder="6281234567890" /></div>
          </div>
          <div class="form-row">
            <div class="field"><label>Sticker Packname</label><input class="input" name="sticker_packname" value="${esc(settings.sticker_packname || 'MEBIUS Bot')}" /></div>
            <div class="field"><label>Sticker Author</label><input class="input" name="sticker_author" value="${esc(settings.sticker_author || 'BimzOfficial')}" /></div>
          </div>
          <div class="form-row">
            <div class="field"><label>Pairing Label</label><input class="input mono" name="pairing_label" value="${esc(settings.pairing_label || 'MEBIUSBT')}" maxlength="8" /></div>
            <div class="field"><label>Zona Waktu</label><input class="input mono" name="timezone" value="${esc(settings.timezone || 'Asia/Jakarta')}" /></div>
          </div>
          <div class="field"><label>Bio Bot</label><input class="input" name="bot_bio" value="${esc(settings.bot_bio || '')}" /></div>
          <div class="field">
            <label class="switch"><input type="checkbox" name="maintenance_mode" ${settings.maintenance_mode === 'true' ? 'checked' : ''} /> Aktifkan Mode Maintenance</label>
          </div>
          <div class="field">
            <label class="switch"><input type="checkbox" name="allow_registration" ${settings.allow_registration !== 'false' ? 'checked' : ''} /> Izinkan pendaftaran akun baru di halaman login</label>
          </div>
          <div class="field"><label>Alasan Maintenance</label><input class="input" name="maintenance_reason" value="${esc(settings.maintenance_reason || '')}" /></div>
          <button type="submit" class="btn btn-primary btn-sm">Simpan Pengaturan</button>
        </form>
      </div>

      <div>
        <div class="panel">
          <div class="panel-head"><h3>Ganti Password Admin</h3></div>
          <form id="pwForm">
            <div class="field"><label>Password Saat Ini</label><input class="input" type="password" name="currentPassword" required /></div>
            <div class="field"><label>Password Baru (min 8 karakter)</label><input class="input" type="password" name="newPassword" minlength="8" required /></div>
            <button type="submit" class="btn btn-soft btn-sm">Perbarui Password</button>
          </form>
        </div>

        <div class="panel">
          <div class="panel-head">
            <h3>Backup Terenkripsi (AES-256-GCM)</h3>
            <button id="createBackupBtn" class="btn btn-primary btn-sm">Buat Backup Sekarang</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>File</th><th>Ukuran</th><th>Waktu</th></tr></thead>
              <tbody>
                ${backups.map((b) => `<tr><td class="mono">${esc(b.filename)}</td><td>${fmtBytes(b.sizeBytes)}</td><td>${esc(b.createdAt.slice(0, 19))}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Belum ada backup.</td></tr>'}
              </tbody>
            </table>
          </div>
          <hr style="border:none;border-top:1px solid #e5e7eb;margin:16px 0;" />
          <div class="flex-gap" style="justify-content:space-between;">
            <span class="muted" style="font-size:0.84rem;">Restart aman (auto-recovery container / PM2)</span>
            <button id="restartServerBtn" class="btn btn-danger btn-sm">${icon('refresh', 'mb-icon-sm')} Restart Bot</button>
          </div>
        </div>
      </div>
    </div>
  `;

  el.querySelector('#settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const body = Object.fromEntries(fd.entries());
    body.maintenance_mode = String(e.target.maintenance_mode.checked);
    body.allow_registration = String(e.target.allow_registration.checked);
    try {
      await apiRequest('/api/settings', { method: 'PATCH', body });
      toast('Pengaturan bot tersimpan!', 'ok');
    } catch (err) { toast(err.message); }
  });

  el.querySelector('#pwForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await apiRequest('/api/auth/change-password', { method: 'POST', body: Object.fromEntries(fd.entries()) });
      if (res.csrfToken) setCsrfToken(res.csrfToken);
      state.user.mustChangePassword = false;
      toast(res.message, 'ok');
      e.target.reset();
    } catch (err) { toast(err.message); }
  });

  el.querySelector('#createBackupBtn').addEventListener('click', async () => {
    try {
      const res = await apiRequest('/api/backups', { method: 'POST' });
      toast(`Backup dibuat: ${res.backup.filename}`, 'ok');
      state.refreshCurrentTab();
    } catch (err) { toast(err.message); }
  });

  el.querySelector('#restartServerBtn').addEventListener('click', async () => {
    if (!confirm('Restart proses server MEBIUS sekarang?')) return;
    try {
      await apiRequest('/api/bot/restart', { method: 'POST' });
      toast('Restart dijadwalkan...', 'ok');
    } catch (err) { toast(err.message); }
  });
}

export async function renderLogs(el) {
  let logType = 'system';
  el.innerHTML = `
    <div class="panel">
      <div class="panel-head">
        <h3>Log Sistem, Audit &amp; Aktivitas</h3>
        <div class="flex-gap">
          <button class="btn btn-primary btn-sm" data-lt="system">System</button>
          <button class="btn btn-outline btn-sm" data-lt="audit">Audit</button>
          <button class="btn btn-outline btn-sm" data-lt="commands">Commands</button>
          <button class="btn btn-outline btn-sm" data-lt="messages">Messages</button>
          <button class="btn btn-soft btn-sm" id="refreshLogsBtn">${icon('refresh', 'mb-icon-sm')} Muat Ulang</button>
        </div>
      </div>
      <div id="logsContainer" class="table-wrap"></div>
    </div>
  `;

  const load = async () => {
    const res = await apiRequest(`/api/logs?type=${logType}&limit=100`);
    const wrap = el.querySelector('#logsContainer');
    if (logType === 'commands') {
      wrap.innerHTML = `<table><thead><tr><th>Waktu</th><th>Command</th><th>Status</th><th>Durasi</th><th>Pengirim</th><th>Info</th></tr></thead><tbody>
        ${res.items.map((r) => `<tr><td class="mono">${esc(r.created_at)}</td><td class="mono">.${esc(r.command)}</td><td><span class="badge ${r.status === 'success' ? 'badge-green' : r.status === 'needs_config' ? 'badge-amber' : 'badge-red'}">${esc(r.status)}</span></td><td>${r.duration_ms}ms</td><td>${esc(r.sender_name || '-')}</td><td>${esc(r.error_message || r.args_preview || '')}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Belum ada log command.</td></tr>'}
      </tbody></table>`;
    } else if (logType === 'messages') {
      wrap.innerHTML = `<table><thead><tr><th>Waktu</th><th>Tipe</th><th>Pengirim</th><th>Pesan</th></tr></thead><tbody>
        ${res.items.map((r) => `<tr><td class="mono">${esc(r.created_at)}</td><td><span class="badge badge-gray">${esc(r.message_type)}</span></td><td>${esc(r.sender_name || '-')}</td><td>${esc(r.content_preview || '')}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Belum ada log pesan.</td></tr>'}
      </tbody></table>`;
    } else {
      wrap.innerHTML = `<table><thead><tr><th>Waktu</th><th>Level</th><th>Kategori</th><th>Event</th><th>Pesan</th><th>Actor</th></tr></thead><tbody>
        ${res.items.map((r) => `<tr><td class="mono">${esc(r.created_at)}</td><td><span class="badge ${r.level === 'error' ? 'badge-red' : r.level === 'warn' ? 'badge-amber' : 'badge-gray'}">${esc(r.level)}</span></td><td>${esc(r.category)}</td><td class="mono">${esc(r.event)}</td><td>${esc(r.message)}</td><td>${esc(r.actor)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Belum ada log.</td></tr>'}
      </tbody></table>`;
    }
  };

  el.querySelectorAll('[data-lt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      logType = btn.dataset.lt;
      el.querySelectorAll('[data-lt]').forEach((x) => { x.className = 'btn btn-outline btn-sm'; });
      btn.className = 'btn btn-primary btn-sm';
      load();
    });
  });
  el.querySelector('#refreshLogsBtn').addEventListener('click', load);
  await load();
}

export function renderAbout(el) {
  el.innerHTML = `
    <div class="two-col">
      <div class="panel">
        <div class="panel-head"><h3>Tentang MEBIUS</h3><span class="badge badge-red">v1.0.0</span></div>
        <p><strong>MEBIUS</strong> adalah sistem otomasi WhatsApp &amp; panel kontrol real-time bertema <em>Ultraman Mebius Red &amp; White</em> yang dirancang oleh <strong>BimzOfficial</strong>.</p>
        <table>
          <tbody>
            <tr><th>Domain Produksi</th><td class="mono">https://mebiusbot.dpdns.org</td></tr>
            <tr><th>Nameservers</th><td class="mono">dns1.digitalplat.org<br/>dns2.digitalplat.org</td></tr>
            <tr><th>Subnet Referensi</th><td class="mono">208.77.246.0/23 (IP publik VPS asli diisi saat deploy)</td></tr>
            <tr><th>Target OS</th><td>Ubuntu 22.04 LTS</td></tr>
            <tr><th>Stack</th><td>Node.js · Express · WhatsApp Engine · Socket.IO · SQLite · Sharp · FFmpeg · PM2 · Nginx</td></tr>
            <tr><th>Identitas Browser</th><td>Ubuntu 22.04 / Chrome / MEBIUS</td></tr>
            <tr><th>Pairing Request</th><td class="mono">MEBIUSBT</td></tr>
          </tbody>
        </table>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>Checklist Deployment Produksi</h3></div>
        <ol style="font-size:0.88rem;line-height:1.8;padding-left:20px;margin:0;">
          <li>Deploy di VPS Linux persisten (bukan serverless).</li>
          <li>Jalankan <code>bash deploy/install-ubuntu22.sh</code>.</li>
          <li>Atur DNS A record ke <strong>IPv4 VPS asli</strong> pada nameserver aktif.</li>
          <li>Salin <code>.env.example</code> ke <code>.env</code> dan isi <code>OWNER_NUMBER</code> &amp; API key.</li>
          <li>Jalankan <code>npm run migrate</code> &amp; <code>node scripts/create-admin.js</code>.</li>
          <li>Jalankan via PM2: <code>pm2 start ecosystem.config.cjs && pm2 save</code>.</li>
          <li>Aktifkan Nginx reverse proxy (<code>deploy/nginx-mebius.conf</code>) &amp; Let's Encrypt HTTPS.</li>
          <li>Buka <code>https://mebiusbot.dpdns.org/dashboard</code>, masuk tab Connect, lalu pairing <code>MEBIUSBT</code>.</li>
        </ol>
      </div>
    </div>
  `;
}
