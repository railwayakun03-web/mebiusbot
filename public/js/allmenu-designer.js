import { apiRequest, escapeHtml, toast } from './api.js?v=3.2';
import { icon } from './icons.js?v=3.2';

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
  const data = await apiRequest('/api/allmenu-config');
  let cfg = { ...(data.config || {}) };
  const styles = data.styles || [];
  const categories = data.categories || Object.keys(CAT_LABELS);

  container.innerHTML = `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h2>Allmenu Layout Designer</h2>
          <p class="muted" style="font-size:0.84rem;margin:3px 0 0;">Rapikan tampilan <code>.allmenu</code>, <code>.catalog</code>, dan <code>.sa list</code> di WhatsApp supaya tersusun rapi dan tidak berantakan.</p>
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
}
