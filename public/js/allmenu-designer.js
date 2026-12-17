import { apiRequest, escapeHtml, toast } from './api.js?v=3.8';
import { icon } from './icons.js?v=3.8';

function waFormatToHtml(raw) {
  let s = escapeHtml(String(raw || ''));
  s = s.replace(/```([\s\S]*?)```/g, '<pre class="wa-code">$1</pre>');
  s = s.replace(/`([^`\n]+)`/g, '<code class="wa-inline-code">$1</code>');
  s = s.replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>');
  s = s.replace(/_([^_\n]+)_/g, '<em>$1</em>');
  return s.replace(/\n/g, '<br>');
}

const CAT_LABELS = {
  general: 'General',
  sticker: 'Sticker Maker',
  audio: 'Audio Tools',
  image: 'Image Tools',
  video: 'Video Tools',
  downloader: 'Downloader',
  group: 'Group Tools',
  automation: 'Automation',
  fun: 'Fun & Games',
  ai: 'AI Tools',
  utility: 'Utility',
  owner: 'Owner & System',
};

export async function renderAllmenuDesigner(container) {
  const [data, mmRes] = await Promise.all([
    apiRequest('/api/allmenu-config'),
    apiRequest('/api/menu-media').catch(() => ({ state: {} })),
  ]);
  let cfg = { ...(data.config || {}) };
  let mm = { ...(mmRes.state || {}) };
  const styles = data.styles || [];
  const categories = data.categories || Object.keys(CAT_LABELS);

  container.innerHTML = `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h2>Desainer &amp; Media .allmenu / .menu</h2>
          <p class="muted" style="font-size:0.84rem;margin:3px 0 0;">Atur tata letak <code>.allmenu</code> &amp; <code>.catalog</code>, pasang foto galeri dan audio untuk menu WhatsApp, plus promosi website resmi.</p>
        </div>
        <button class="btn btn-primary btn-sm" id="amSaveBtn">${icon('check', 'mb-icon-sm')} Simpan ke Bot</button>
      </div>

      <div style="display:grid;grid-template-columns:minmax(0,1.15fr) minmax(300px,0.85fr);gap:20px;align-items:start;" class="am-grid">
        <div>
          <label style="display:block;font-size:0.78rem;font-weight:800;color:#475569;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:8px;">Pilih Preset Tata Letak (6 Gaya Rapi)</label>
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:18px;" id="amStyleGrid">
            ${styles.map((st) => `
              <button type="button" class="am-style-card ${cfg.style === st.id ? 'active' : ''}" data-style="${escapeHtml(st.id)}"
                style="text-align:left;padding:12px 14px;border-radius:14px;border:1.5px solid ${cfg.style === st.id ? '#dc2626' : '#e2e8f0'};background:${cfg.style === st.id ? '#fef2f2' : '#fff'};cursor:pointer;transition:all 0.16s ease;">
                <div style="font-weight:800;font-size:0.86rem;color:${cfg.style === st.id ? '#991b1b' : '#0f172a'};margin-bottom:3px;">${escapeHtml(st.label)}</div>
                <div style="font-size:0.76rem;color:#64748b;line-height:1.4;">${escapeHtml(st.desc)}</div>
              </button>
            `).join('')}
          </div>

          <div class="form-row" style="margin-bottom:12px;">
            <div class="field" style="margin-bottom:0;">
              <label>Judul Header</label>
              <input id="amHeaderTitle" class="input" maxlength="60" value="${escapeHtml(cfg.headerTitle || 'MEBIUS COMMAND CENTER')}" />
            </div>
            <div class="field" style="margin-bottom:0;">
              <label>Pemisah Antar Kategori</label>
              <select id="amSeparator" class="input">
                <option value="space" ${cfg.groupSeparator === 'space' ? 'selected' : ''}>Spasi Kosong (Paling Bersih)</option>
                <option value="line" ${cfg.groupSeparator === 'line' ? 'selected' : ''}>Garis Tipis (─────)</option>
                <option value="double" ${cfg.groupSeparator === 'double' ? 'selected' : ''}>Garis Ganda (═════)</option>
                <option value="dot" ${cfg.groupSeparator === 'dot' ? 'selected' : ''}>Titik Halus (· · · ·)</option>
              </select>
            </div>
          </div>

          <div class="field">
            <label>Teks Footer (gunakan <code>{prefix}</code> untuk prefix dinamis)</label>
            <input id="amFooterText" class="input" maxlength="140" value="${escapeHtml(cfg.footerText || 'Ketik {prefix}help <cmd> untuk detail • BimzOfficial')}" />
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:14px;padding:12px 14px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;margin-bottom:16px;">
            <label class="switch"><input type="checkbox" id="amShowDesc" ${cfg.showDescriptions ? 'checked' : ''} /> Tampilkan Deskripsi (Off = Paling Rapi)</label>
            <label class="switch"><input type="checkbox" id="amShowAliases" ${cfg.showAliases ? 'checked' : ''} /> Tampilkan Alias</label>
            <label class="switch"><input type="checkbox" id="amShowBadges" ${cfg.showBadges !== false ? 'checked' : ''} /> Tampilkan Badge [O]/[A]/[API]</label>
          </div>

          <div class="field" style="margin-bottom:0;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <label style="margin:0;">Kategori yang Ditampilkan</label>
              <button type="button" class="btn btn-ghost btn-sm" id="amResetCatsBtn" style="font-size:0.76rem;">Tampilkan Semua (12)</button>
            </div>
            <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;" id="amCatChecks">
              ${categories.map((cat) => {
                const checked = !cfg.enabledCategories?.length || cfg.enabledCategories.includes(cat);
                return `
                  <label class="switch" style="font-size:0.78rem;padding:7px 10px;border-radius:10px;background:#fff;border:1px solid #e2e8f0;">
                    <input type="checkbox" data-am-cat="${escapeHtml(cat)}" ${checked ? 'checked' : ''} />
                    ${escapeHtml(CAT_LABELS[cat] || cat)}
                  </label>
                `;
              }).join('')}
            </div>
          </div>
        </div>

        <!-- LIVE WHATSAPP SMARTPHONE PREVIEW -->
        <div class="ls-phone-col" style="position:sticky;top:76px;">
          <div class="ls-phone-frame">
            <div class="ls-phone-notch"></div>
            <div class="ls-wa-topbar">
              <div class="ls-wa-avatar">M</div>
              <div>
                <div class="ls-wa-name">MEBIUS Bot</div>
                <div class="ls-wa-status">Preview Langsung .allmenu</div>
              </div>
            </div>
            <div class="ls-wa-chat" style="max-height:500px;overflow-y:auto;">
              <div class="ls-wa-date">HARI INI</div>
              <div class="ls-wa-bubble ls-wa-in">.allmenu<span class="ls-wa-time">14:22 &#10003;&#10003;</span></div>
              <div class="ls-wa-bubble ls-wa-out" style="max-width:96%;">
                <div id="amWaPreview" class="ls-wa-msg-text" style="font-size:0.72rem;line-height:1.45;font-family:var(--mono);">${waFormatToHtml(data.preview || '')}</div>
                <span class="ls-wa-time">14:22</span>
              </div>
            </div>
            <div class="ls-wa-inputbar">Ketik pesan...</div>
          </div>
          <div style="display:flex;justify-content:space-between;margin-top:10px;font-size:0.76rem;color:#64748b;">
            <span id="amCharCount">${(data.preview || '').length} karakter</span>
            <span>Otomatis aktif di WA</span>
          </div>
        </div>
      </div>
    </div>

    <!-- v3.3: Media Galeri + Audio + Promosi Website untuk .menu & .allmenu -->
    <div class="panel" style="margin-top:18px;">
      <div class="panel-header">
        <div>
          <h3 style="margin:0;">Banner Gambar, Audio &amp; Promo Website (.menu &amp; .allmenu)</h3>
          <p class="muted" style="font-size:0.82rem;margin:3px 0 0;">Setiap kali pengguna memanggil <code>.menu</code> atau <code>.allmenu</code>, bot menyertakan gambar galeri, audio, dan alamat website Anda.</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="mmSaveSettingsBtn">Simpan Promo &amp; Toggle</button>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin-bottom:16px;">
        <div class="field" style="margin:0;">
          <label>Domain Website yang Dipromosikan</label>
          <input class="input" id="mmWebsiteUrl" value="${escapeHtml(mm.websiteUrl || 'https://mebiusbot.dpdns.org')}" placeholder="https://mebiusbot.dpdns.org" />
        </div>
        <div class="field" style="margin:0;">
          <label>Kalimat Promo (gunakan <code>{website}</code>)</label>
          <input class="input" id="mmPromoText" value="${escapeHtml(mm.promoText || 'Website resmi: {website}')}" />
        </div>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:14px;padding:12px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;margin-bottom:16px;font-size:0.84rem;">
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="mmMenuImg" ${mm.menuImage !== false ? 'checked' : ''} /> Gambar di .menu</label>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="mmMenuAud" ${mm.menuAudio !== false ? 'checked' : ''} /> Audio di .menu</label>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="mmAllImg" ${mm.allmenuImage !== false ? 'checked' : ''} /> Gambar di .allmenu</label>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="mmAllAud" ${mm.allmenuAudio !== false ? 'checked' : ''} /> Audio di .allmenu</label>
        <label style="display:flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="mmPtt" ${mm.audioPtt ? 'checked' : ''} /> Kirim audio sebagai Voice Note (PTT)</label>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;">
        <!-- Upload Gambar Galeri -->
        <div style="border:1px solid #e2e8f0;border-radius:14px;padding:16px;background:#f8fafc;min-width:0;">
          <div style="font-size:0.86rem;font-weight:700;margin-bottom:8px;">Gambar Banner (dari Galeri)</div>
          <div id="mmImgPreviewWrap" style="margin-bottom:10px;">
            ${mm.hasImage ? `<img src="${escapeHtml(mm.imageUrl)}" alt="Banner Menu" style="width:100%;max-height:160px;object-fit:cover;border-radius:10px;border:1px solid #e2e8f0;" />` : `<div class="muted" style="font-size:0.8rem;padding:24px 12px;text-align:center;border:1px dashed #cbd5e1;border-radius:10px;background:#fff;">Belum ada gambar banner</div>`}
          </div>
          <input type="file" id="mmImgFile" accept="image/png,image/jpeg,image/webp" class="input" style="font-size:0.8rem;padding:8px;width:100%;" />
          <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm btn-primary" id="mmUploadImgBtn" style="flex:1;min-width:110px;">Upload Gambar</button>
            <button type="button" class="btn btn-sm btn-ghost" id="mmDelImgBtn" ${mm.hasImage ? '' : 'disabled'} style="min-width:86px;">Hapus</button>
          </div>
          <div class="muted" style="font-size:0.72rem;margin-top:6px;">Format PNG, JPG, atau WebP (maks. 5 MB)</div>
        </div>

        <!-- Upload Audio -->
        <div style="border:1px solid #e2e8f0;border-radius:14px;padding:16px;background:#f8fafc;min-width:0;">
          <div style="font-size:0.86rem;font-weight:700;margin-bottom:8px;">Audio Menu (dari File)</div>
          <div id="mmAudPreviewWrap" style="margin-bottom:10px;">
            ${mm.hasAudio ? `<audio controls src="${escapeHtml(mm.audioUrl)}" style="width:100%;height:40px;"></audio><div class="muted" style="font-size:0.74rem;margin-top:4px;">${Math.round((mm.audioBytes || 0) / 1024)} KB · Ogg/Opus</div>` : `<div class="muted" style="font-size:0.8rem;padding:24px 12px;text-align:center;border:1px dashed #cbd5e1;border-radius:10px;background:#fff;">Belum ada file audio</div>`}
          </div>
          <input type="file" id="mmAudFile" accept="audio/*" class="input" style="font-size:0.8rem;padding:8px;width:100%;" />
          <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm btn-primary" id="mmUploadAudBtn" style="flex:1;min-width:110px;">Upload Audio</button>
            <button type="button" class="btn btn-sm btn-ghost" id="mmDelAudBtn" ${mm.hasAudio ? '' : 'disabled'} style="min-width:86px;">Hapus</button>
          </div>
          <div class="muted" style="font-size:0.72rem;margin-top:6px;">Format MP3, OGG, WAV, M4A (maks. 10 MB, dikonversi ke Opus)</div>
        </div>
      </div>
    </div>
  `;

  function collectDraft() {
    const selectedCats = [...container.querySelectorAll('[data-am-cat]:checked')].map((el) => el.dataset.amCat);
    return {
      style: cfg.style,
      headerTitle: container.querySelector('#amHeaderTitle').value.trim(),
      groupSeparator: container.querySelector('#amSeparator').value,
      footerText: container.querySelector('#amFooterText').value.trim(),
      showDescriptions: container.querySelector('#amShowDesc').checked,
      showAliases: container.querySelector('#amShowAliases').checked,
      showBadges: container.querySelector('#amShowBadges').checked,
      enabledCategories: selectedCats.length === categories.length ? [] : selectedCats,
    };
  }

  let previewTimer = null;
  function refreshPreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(async () => {
      try {
        const draft = collectDraft();
        const res = await apiRequest('/api/allmenu-preview', { method: 'POST', body: draft });
        container.querySelector('#amWaPreview').innerHTML = waFormatToHtml(res.preview || '');
        container.querySelector('#amCharCount').textContent = `${(res.preview || '').length} karakter`;
      } catch (err) {
        toast(err.message, 'error');
      }
    }, 140);
  }

  container.querySelectorAll('.am-style-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      cfg.style = btn.dataset.style;
      container.querySelectorAll('.am-style-card').forEach((b) => {
        const active = b.dataset.style === cfg.style;
        b.style.borderColor = active ? '#dc2626' : '#e2e8f0';
        b.style.background = active ? '#fef2f2' : '#fff';
        const titleEl = b.querySelector('div');
        if (titleEl) titleEl.style.color = active ? '#991b1b' : '#0f172a';
      });
      refreshPreview();
    });
  });

  ['#amHeaderTitle', '#amFooterText'].forEach((sel) => {
    container.querySelector(sel).addEventListener('input', refreshPreview);
  });
  ['#amSeparator', '#amShowDesc', '#amShowAliases', '#amShowBadges'].forEach((sel) => {
    container.querySelector(sel).addEventListener('change', refreshPreview);
  });
  container.querySelectorAll('[data-am-cat]').forEach((cb) => {
    cb.addEventListener('change', refreshPreview);
  });
  container.querySelector('#amResetCatsBtn').addEventListener('click', () => {
    container.querySelectorAll('[data-am-cat]').forEach((cb) => { cb.checked = true; });
    refreshPreview();
  });

  container.querySelector('#amSaveBtn').addEventListener('click', async () => {
    const btn = container.querySelector('#amSaveBtn');
    btn.disabled = true;
    try {
      const draft = collectDraft();
      const res = await apiRequest('/api/allmenu-config', { method: 'POST', body: draft });
      cfg = res.config;
      container.querySelector('#amWaPreview').innerHTML = waFormatToHtml(res.preview || '');
      container.querySelector('#amCharCount').textContent = `${(res.preview || '').length} karakter`;
      toast('Layout .allmenu berhasil disimpan & langsung aktif di WhatsApp!', 'ok');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  // ---- v3.3 Menu Media + Website Promo handlers ----
  function syncMediaPreviews(nextState) {
    mm = { ...nextState };
    const iw = container.querySelector('#mmImgPreviewWrap');
    const aw = container.querySelector('#mmAudPreviewWrap');
    if (iw) {
      iw.innerHTML = mm.hasImage
        ? `<img src="${escapeHtml(mm.imageUrl)}" alt="Banner Menu" style="width:100%;max-height:110px;object-fit:cover;border-radius:8px;border:1px solid #e2e8f0;" />`
        : `<div class="muted" style="font-size:0.75rem;padding:16px 8px;text-align:center;border:1px dashed #cbd5e1;border-radius:8px;">Belum ada gambar</div>`;
    }
    if (aw) {
      aw.innerHTML = mm.hasAudio
        ? `<audio controls src="${escapeHtml(mm.audioUrl)}" style="width:100%;height:34px;"></audio><div class="muted" style="font-size:0.68rem;margin-top:2px;">${Math.round((mm.audioBytes || 0) / 1024)} KB · Opus</div>`
        : `<div class="muted" style="font-size:0.75rem;padding:16px 8px;text-align:center;border:1px dashed #cbd5e1;border-radius:8px;">Belum ada audio</div>`;
    }
    const delImg = container.querySelector('#mmDelImgBtn');
    const delAud = container.querySelector('#mmDelAudBtn');
    if (delImg) delImg.disabled = !mm.hasImage;
    if (delAud) delAud.disabled = !mm.hasAudio;
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Gagal membaca file.'));
      reader.readAsDataURL(file);
    });
  }

  container.querySelector('#mmSaveSettingsBtn')?.addEventListener('click', async () => {
    const btn = container.querySelector('#mmSaveSettingsBtn');
    btn.disabled = true;
    try {
      const res = await apiRequest('/api/menu-media/settings', {
        method: 'PATCH',
        body: {
          websiteUrl: container.querySelector('#mmWebsiteUrl').value.trim(),
          promoText: container.querySelector('#mmPromoText').value.trim(),
          menuImage: container.querySelector('#mmMenuImg').checked,
          menuAudio: container.querySelector('#mmMenuAud').checked,
          allmenuImage: container.querySelector('#mmAllImg').checked,
          allmenuAudio: container.querySelector('#mmAllAud').checked,
          audioPtt: container.querySelector('#mmPtt').checked,
        },
      });
      syncMediaPreviews(res.state);
      toast('Pengaturan promo website & toggle media disimpan!', 'ok');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  container.querySelector('#mmUploadImgBtn')?.addEventListener('click', async () => {
    const input = container.querySelector('#mmImgFile');
    if (!input.files?.length) return toast('Pilih gambar dari galeri dulu.', 'error');
    const btn = container.querySelector('#mmUploadImgBtn');
    btn.disabled = true;
    try {
      const dataBase64 = await fileToBase64(input.files[0]);
      const res = await apiRequest('/api/menu-media/upload', { method: 'POST', body: { kind: 'image', dataBase64 } });
      syncMediaPreviews(res.state);
      input.value = '';
      toast('Gambar banner menu tersimpan!', 'ok');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  container.querySelector('#mmUploadAudBtn')?.addEventListener('click', async () => {
    const input = container.querySelector('#mmAudFile');
    if (!input.files?.length) return toast('Pilih file audio dulu.', 'error');
    const btn = container.querySelector('#mmUploadAudBtn');
    btn.disabled = true;
    try {
      const dataBase64 = await fileToBase64(input.files[0]);
      const res = await apiRequest('/api/menu-media/upload', { method: 'POST', body: { kind: 'audio', dataBase64 } });
      syncMediaPreviews(res.state);
      input.value = '';
      toast('Audio menu dikonversi ke Opus & tersimpan!', 'ok');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  container.querySelector('#mmDelImgBtn')?.addEventListener('click', async () => {
    try {
      const res = await apiRequest('/api/menu-media/image', { method: 'DELETE' });
      syncMediaPreviews(res.state);
      toast('Gambar menu dihapus.', 'ok');
    } catch (err) { toast(err.message, 'error'); }
  });

  container.querySelector('#mmDelAudBtn')?.addEventListener('click', async () => {
    try {
      const res = await apiRequest('/api/menu-media/audio', { method: 'DELETE' });
      syncMediaPreviews(res.state);
      toast('Audio menu dihapus.', 'ok');
    } catch (err) { toast(err.message, 'error'); }
  });
}
