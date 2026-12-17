import { apiRequest, escapeHtml, toast } from './api.js?v=3.4';
import { icon } from './icons.js?v=3.4';

function waFormatToHtml(raw) {
  let s = escapeHtml(String(raw || ''));
  s = s.replace(/```([\s\S]*?)```/g, '<pre class="wa-code">$1</pre>');
  s = s.replace(/`([^`\n]+)`/g, '<code class="wa-inline-code">$1</code>');
  s = s.replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>');
  s = s.replace(/_([^_\n]+)_/g, '<em>$1</em>');
  return s.replace(/\n/g, '<br>');
}

export async function renderLayoutStudio(container) {
  const data = await apiRequest('/api/layouts');
  let layouts = data.layouts || [];
  let assignMap = Array.isArray(data.assignments)
    ? Object.fromEntries(data.assignments.map((a) => [a.scope, a.layout_slug]))
    : { ...(data.assignments || {}) };
  const scopes = (data.scopes || []).map((s) => ({
    id: s.id || s.scope,
    label: s.label || s.id || s.scope,
  }));

  let selectedSlug = assignMap.menu || layouts[0]?.slug || 'classic_text';
  let activeCat = 'all';
  let search = '';
  let previewScope = 'menu';

  const categories = ['all', ...new Set(layouts.map((l) => l.category))];

  container.innerHTML = `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h2>Message Layout Studio</h2>
          <p class="muted" style="font-size:0.84rem;margin:4px 0 0;">30 template pesan WhatsApp asli tersimpan di SQLite &amp; terhubung langsung ke output command bot (<code>.menu</code>, <code>.ping</code>, <code>.runtime</code>, <code>.owner</code>).</p>
        </div>
        <div class="ls-toolbar-btns">
          <button class="btn btn-outline btn-sm" id="lsExportBtn">${icon('download', 'mb-icon-sm')} Export JSON</button>
          <label class="btn btn-outline btn-sm" style="cursor:pointer;">
            ${icon('database', 'mb-icon-sm')} Import JSON
            <input type="file" id="lsImportInput" accept=".json" style="display:none;" />
          </label>
          <button class="btn btn-primary btn-sm" id="lsNewCustomBtn">${icon('bolt', 'mb-icon-sm')} Layout Baru</button>
        </div>
      </div>

      <div class="ls-filters">
        <input type="search" id="lsSearch" class="input" placeholder="Cari layout (mis: cyber, minimal, anime, terminal)..." style="max-width:300px;" />
        <div class="ls-cat-pills" id="lsCatPills">
          ${categories.map((c) => `<button class="ls-pill ${c === 'all' ? 'active' : ''}" data-cat="${escapeHtml(c)}">${c === 'all' ? `Semua (${layouts.length})` : escapeHtml(c)}</button>`).join('')}
        </div>
      </div>

      <div class="ls-grid">
        <div class="ls-list" id="lsCardList"></div>

        <div class="ls-phone-col">
          <div class="ls-phone-frame">
            <div class="ls-phone-notch"></div>
            <div class="ls-wa-topbar">
              <div class="ls-wa-avatar">M</div>
              <div>
                <div class="ls-wa-name">MEBIUS Bot</div>
                <div class="ls-wa-status">Online &middot; Live Preview</div>
              </div>
            </div>
            <div class="ls-wa-chat">
              <div class="ls-wa-date">HARI INI</div>
              <div class="ls-wa-bubble ls-wa-in" id="lsWaInBubble">.menu<span class="ls-wa-time">14:21 &#10003;&#10003;</span></div>
              <div class="ls-wa-bubble ls-wa-out">
                <div id="lsWaPreviewBody" class="ls-wa-msg-text">Memuat pratinjau...</div>
                <span class="ls-wa-time" id="lsWaTime">14:21</span>
              </div>
            </div>
            <div class="ls-wa-inputbar">Ketik pesan...</div>
          </div>
          <div class="ls-assign-box">
            <label style="font-size:0.78rem;font-weight:700;color:#475569;display:block;margin-bottom:6px;">TERAPKAN LAYOUT INI KE SCOPE:</label>
            <div style="display:flex;gap:8px;">
              <select id="lsAssignScope" class="input" style="flex:1;"></select>
              <button class="btn btn-primary btn-sm" id="lsAssignBtn">Terapkan</button>
            </div>
          </div>
        </div>

        <div class="ls-editor">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <strong id="lsEditorHeading">Editor Layout</strong>
            <span class="badge badge-gray" id="lsEditorBadge">built-in</span>
          </div>
          <div class="form-group">
            <label>Nama Layout</label>
            <input id="lsName" class="input" placeholder="Nama tampilan layout" />
          </div>
          <div class="form-row-2">
            <div class="form-group">
              <label>Slug ID</label>
              <input id="lsSlug" class="input" placeholder="nama_layout" />
            </div>
            <div class="form-group">
              <label>Kategori</label>
              <select id="lsCategory" class="input">
                <option value="general">general</option>
                <option value="premium">premium</option>
                <option value="stylized">stylized</option>
                <option value="tech">tech</option>
                <option value="business">business</option>
                <option value="creative">creative</option>
                <option value="group">group</option>
                <option value="info">info</option>
                <option value="menu">menu</option>
                <option value="media">media</option>
                <option value="system">system</option>
                <option value="custom">custom</option>
              </select>
            </div>
          </div>
          <div class="form-group">
            <label>Header Text</label>
            <textarea id="lsHeader" class="input ls-mono" rows="2"></textarea>
          </div>
          <div class="form-group">
            <label>Body Template</label>
            <textarea id="lsTemplate" class="input ls-mono" rows="6"></textarea>
          </div>
          <div class="form-group">
            <label>Footer Text</label>
            <textarea id="lsFooter" class="input ls-mono" rows="2"></textarea>
          </div>
          <div class="ls-placeholders">
            Placeholder: <code>{{botname}}</code> <code>{{title}}</code> <code>{{body}}</code> <code>{{header}}</code> <code>{{footer}}</code> <code>{{date}}</code> <code>{{time}}</code> <code>{{ownername}}</code> <code>{{status}}</code> <code>{{runtime}}</code>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;">
            <button class="btn btn-primary btn-sm" id="lsSaveBtn">Simpan</button>
            <button class="btn btn-outline btn-sm" id="lsDupBtn">Duplikat</button>
            <button class="btn btn-outline btn-sm" id="lsResetBtn">Reset Bawaan</button>
            <button class="btn btn-ghost btn-sm" id="lsDeleteBtn" style="color:#dc2626;">Hapus</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const cardList = container.querySelector('#lsCardList');
  const previewBody = container.querySelector('#lsWaPreviewBody');
  const inBubble = container.querySelector('#lsWaInBubble');
  const scopeSelect = container.querySelector('#lsAssignScope');
  container.querySelector('#lsWaTime').textContent = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

  function renderScopeOptions() {
    scopeSelect.innerHTML = scopes.map((s) => {
      const assigned = assignMap[s.id] || 'classic_text';
      const mark = assigned === selectedSlug ? ' • Aktif' : ` (${assigned})`;
      return `<option value="${escapeHtml(s.id)}" ${s.id === previewScope ? 'selected' : ''}>${escapeHtml(s.label)}${escapeHtml(mark)}</option>`;
    }).join('');
  }

  function getSelected() {
    return layouts.find((l) => l.slug === selectedSlug) || layouts[0];
  }

  function renderCards() {
    const q = search.trim().toLowerCase();
    const filtered = layouts.filter((l) => {
      if (activeCat !== 'all' && l.category !== activeCat) return false;
      if (q && !(`${l.name} ${l.slug} ${l.category}`).toLowerCase().includes(q)) return false;
      return true;
    });
    if (!filtered.length) {
      cardList.innerHTML = '<div class="muted" style="padding:16px;">Tidak ada layout yang cocok.</div>';
      return;
    }
    cardList.innerHTML = filtered.map((l) => {
      const assignedScopes = Object.entries(assignMap).filter(([, slug]) => slug === l.slug).map(([sc]) => sc);
      return `
        <button type="button" class="ls-card ${l.slug === selectedSlug ? 'active' : ''}" data-slug="${escapeHtml(l.slug)}">
          <div class="ls-card-top">
            <span class="ls-card-name">${escapeHtml(l.name)}</span>
            <span class="badge ${l.is_builtin ? 'badge-gray' : 'badge-red'}">${l.is_builtin ? escapeHtml(l.category) : 'custom'}</span>
          </div>
          <div class="ls-card-desc"><code>${escapeHtml(l.slug)}</code> &middot; ${escapeHtml(l.border_style || 'line')}</div>
          ${assignedScopes.length ? `<div class="ls-card-tags">${assignedScopes.slice(0, 3).map((s) => `<span>${escapeHtml(s)}</span>`).join('')}${assignedScopes.length > 3 ? `<span>+${assignedScopes.length - 3}</span>` : ''}</div>` : ''}
        </button>
      `;
    }).join('');
    cardList.querySelectorAll('.ls-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedSlug = btn.dataset.slug;
        syncEditor();
        renderCards();
        renderScopeOptions();
        refreshPreview();
      });
    });
  }

  function syncEditor() {
    const l = getSelected();
    if (!l) return;
    container.querySelector('#lsEditorHeading').textContent = l.name;
    const badge = container.querySelector('#lsEditorBadge');
    badge.textContent = l.is_builtin ? 'built-in' : 'custom';
    badge.className = `badge ${l.is_builtin ? 'badge-gray' : 'badge-red'}`;
    container.querySelector('#lsName').value = l.name || '';
    container.querySelector('#lsSlug').value = l.slug || '';
    container.querySelector('#lsCategory').value = l.category || 'custom';
    container.querySelector('#lsHeader').value = l.header_text || '';
    container.querySelector('#lsTemplate').value = l.template || '';
    container.querySelector('#lsFooter').value = l.footer_text || '';
    container.querySelector('#lsResetBtn').disabled = !l.is_builtin;
    container.querySelector('#lsDeleteBtn').disabled = Boolean(l.is_builtin);
  }

  let previewTimer = null;
  async function refreshPreview(useDraft = false) {
    inBubble.innerHTML = `.${escapeHtml(previewScope === 'default' ? 'menu' : previewScope)}<span class="ls-wa-time">14:21 &#10003;&#10003;</span>`;
    try {
      const payload = { scope: previewScope, slug: selectedSlug };
      if (useDraft) {
        payload.overrideDraft = {
          header_text: container.querySelector('#lsHeader').value,
          template: container.querySelector('#lsTemplate').value,
          footer_text: container.querySelector('#lsFooter').value,
        };
      }
      const res = await apiRequest('/api/layouts/preview', { method: 'POST', body: payload });
      previewBody.innerHTML = waFormatToHtml(res.rendered);
    } catch (err) {
      previewBody.textContent = `Gagal pratinjau: ${err.message}`;
    }
  }

  function scheduleDraftPreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => refreshPreview(true), 220);
  }

  ['#lsHeader', '#lsTemplate', '#lsFooter'].forEach((sel) => {
    container.querySelector(sel).addEventListener('input', scheduleDraftPreview);
  });

  container.querySelector('#lsSearch').addEventListener('input', (e) => {
    search = e.target.value;
    renderCards();
  });

  container.querySelectorAll('.ls-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      activeCat = pill.dataset.cat;
      container.querySelectorAll('.ls-pill').forEach((p) => p.classList.toggle('active', p === pill));
      renderCards();
    });
  });

  scopeSelect.addEventListener('change', (e) => {
    previewScope = e.target.value;
    refreshPreview();
  });

  container.querySelector('#lsAssignBtn').addEventListener('click', async () => {
    const scope = scopeSelect.value;
    try {
      const res = await apiRequest('/api/layouts/assign', { method: 'POST', body: { scope, layout_slug: selectedSlug } });
      assignMap = { ...(res.assignments || {}) };
      renderCards();
      renderScopeOptions();
      toast(`Layout "${selectedSlug}" diterapkan ke scope "${scope}".`, 'ok');
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  container.querySelector('#lsSaveBtn').addEventListener('click', async () => {
    try {
      const res = await apiRequest('/api/layouts', {
        method: 'POST',
        body: {
          slug: container.querySelector('#lsSlug').value,
          name: container.querySelector('#lsName').value,
          category: container.querySelector('#lsCategory').value,
          header_text: container.querySelector('#lsHeader').value,
          template: container.querySelector('#lsTemplate').value,
          footer_text: container.querySelector('#lsFooter').value,
        },
      });
      layouts = res.layouts || layouts;
      selectedSlug = res.layout.slug;
      syncEditor();
      renderCards();
      renderScopeOptions();
      refreshPreview();
      toast(`Layout "${res.layout.name}" tersimpan!`, 'ok');
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  container.querySelector('#lsDupBtn').addEventListener('click', () => {
    const cur = getSelected();
    if (!cur) return;
    container.querySelector('#lsSlug').value = `${cur.slug}_copy`;
    container.querySelector('#lsName').value = `${cur.name} (Salinan)`;
    container.querySelector('#lsCategory').value = 'custom';
    toast('Edit lalu klik Simpan untuk menyimpan salinan layout baru.', 'info');
  });

  container.querySelector('#lsNewCustomBtn').addEventListener('click', () => {
    container.querySelector('#lsSlug').value = `custom_${Date.now().toString(36).slice(-4)}`;
    container.querySelector('#lsName').value = 'Layout Kustom Baru';
    container.querySelector('#lsCategory').value = 'custom';
    container.querySelector('#lsHeader').value = '「 {{botname}} • {{title}} 」';
    container.querySelector('#lsTemplate').value = '{{header}}\n\n{{body}}\n\n{{footer}}';
    container.querySelector('#lsFooter').value = '— {{botname}} | {{time}}';
    scheduleDraftPreview();
    toast('Template baru siap diedit. Klik Simpan.', 'info');
  });

  container.querySelector('#lsResetBtn').addEventListener('click', async () => {
    try {
      const res = await apiRequest(`/api/layouts/${encodeURIComponent(selectedSlug)}/reset`, { method: 'POST' });
      layouts = res.layouts || layouts;
      syncEditor();
      refreshPreview();
      toast('Layout bawaan direset ke default.', 'ok');
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  container.querySelector('#lsDeleteBtn').addEventListener('click', async () => {
    try {
      const res = await apiRequest(`/api/layouts/${encodeURIComponent(selectedSlug)}`, { method: 'DELETE' });
      layouts = res.layouts || [];
      assignMap = { ...(res.assignments || {}) };
      selectedSlug = layouts[0]?.slug || 'classic_text';
      syncEditor();
      renderCards();
      renderScopeOptions();
      refreshPreview();
      toast('Layout kustom berhasil dihapus.', 'ok');
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  container.querySelector('#lsExportBtn').addEventListener('click', async () => {
    try {
      const cfg = await apiRequest('/api/layouts/export');
      const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'mebius-layouts-config.json';
      a.click();
      toast('Konfigurasi layout diekspor ke JSON.', 'ok');
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  container.querySelector('#lsImportInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      const res = await apiRequest('/api/layouts/import', { method: 'POST', body: json });
      layouts = res.layouts || layouts;
      assignMap = { ...(res.assignments || {}) };
      syncEditor();
      renderCards();
      renderScopeOptions();
      refreshPreview();
      toast(`Import selesai: ${res.imported} layout, ${res.assigned} assignment.`, 'ok');
    } catch (err) {
      toast(`Import gagal: ${err.message}`, 'error');
    }
    e.target.value = '';
  });

  renderScopeOptions();
  renderCards();
  syncEditor();
  refreshPreview();
}
