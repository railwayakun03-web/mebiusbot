import { apiRequest, escapeHtml, toast } from './api.js?v=3.6';

const termState = {
  lines: [],
  paused: false,
  autoScroll: true,
  filterLevel: 'ALL',
  search: '',
  maxLines: 350,
  onRender: null,
};

export function pushTerminalLine({ level = 'INFO', category = 'system', event = '', message = '', ts = null }) {
  const stamp = ts ? new Date(ts) : new Date();
  const timeStr = stamp.toTimeString().slice(0, 8);
  termState.lines.push({
    time: timeStr,
    level: String(level || 'INFO').toUpperCase(),
    category: String(category || 'system'),
    event: String(event || ''),
    message: String(message || ''),
  });
  if (termState.lines.length > termState.maxLines) {
    termState.lines.splice(0, termState.lines.length - termState.maxLines);
  }
  if (!termState.paused && typeof termState.onRender === 'function') {
    termState.onRender();
  }
}

export async function renderTerminal(container) {
  // Seed initial real logs from SQLite if buffer is empty
  if (termState.lines.length === 0) {
    try {
      const recent = await apiRequest('/api/logs?type=system&limit=60');
      const items = (recent.items || []).reverse();
      for (const r of items) {
        pushTerminalLine({
          level: (r.level || 'info').toUpperCase(),
          category: r.category || 'system',
          event: r.event || '',
          message: r.message || '',
          ts: r.created_at,
        });
      }
    } catch {
      // ignore if empty
    }
  }

  container.innerHTML = `
    <div class="term-window">
      <div class="term-titlebar">
        <div class="term-dots">
          <span class="term-dot red"></span>
          <span class="term-dot amber"></span>
          <span class="term-dot green"></span>
        </div>
        <div class="term-title">root@mebius-server: ~ (Ubuntu 22.04.4 LTS &middot; Realtime Log Stream)</div>
        <div class="term-controls">
          <button class="term-mini-btn ${termState.autoScroll ? 'active' : ''}" id="termAutoBtn">Auto-Scroll</button>
          <button class="term-mini-btn ${termState.paused ? 'active' : ''}" id="termPauseBtn">${termState.paused ? 'Resume' : 'Pause'}</button>
          <button class="term-mini-btn" id="termCopyBtn">Copy</button>
          <button class="term-mini-btn" id="termClearBtn">Clear</button>
        </div>
      </div>

      <div class="term-filterbar">
        <div class="term-pills" id="termLevelPills">
          ${['ALL', 'INFO', 'WARN', 'ERROR', 'AUDIT', 'CMD', 'WA'].map((lv) => `<button class="term-pill ${termState.filterLevel === lv ? 'active' : ''}" data-lv="${lv}">${lv}</button>`).join('')}
        </div>
        <input type="search" id="termSearch" class="term-search" placeholder="Filter log..." value="${escapeHtml(termState.search)}" />
      </div>

      <div class="term-screen" id="termScreen" role="log" aria-live="polite"></div>

      <form class="term-prompt-row" id="termCmdForm" autocomplete="off">
        <span class="term-prompt">root@mebius</span><span class="term-colon">:</span><span class="term-path">~</span><span class="term-hash">#</span>
        <input type="text" id="termCmdInput" class="term-input" placeholder="Ketik perintah (help, status, layouts, db, date, clear)..." />
      </form>
    </div>
  `;

  const screen = container.querySelector('#termScreen');

  function getFiltered() {
    const q = termState.search.trim().toLowerCase();
    return termState.lines.filter((ln) => {
      if (termState.filterLevel !== 'ALL' && ln.level !== termState.filterLevel) return false;
      if (q && !(`${ln.level} ${ln.category} ${ln.event} ${ln.message}`).toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function renderLines() {
    if (!document.body.contains(screen)) {
      termState.onRender = null;
      return;
    }
    const items = getFiltered();
    const banner = `<div class="term-banner">Welcome to Ubuntu 22.04.4 LTS — MEBIUS Live Telemetry Stream (Real Backend Socket.IO Events)</div>`;
    const rows = items.map((ln) => {
      const cls = ln.level === 'ERROR' ? 'lv-err' : ln.level === 'WARN' ? 'lv-warn' : ln.level === 'AUDIT' ? 'lv-audit' : ln.level === 'CMD' ? 'lv-cmd' : ln.level === 'WA' ? 'lv-wa' : 'lv-info';
      return `<div class="term-line"><span class="term-ts">${ln.time}</span> <span class="term-lv ${cls}">[${escapeHtml(ln.level)}]</span> <span class="term-cat">${escapeHtml(ln.category)}${ln.event ? '/' + escapeHtml(ln.event) : ''}:</span> <span class="term-msg">${escapeHtml(ln.message)}</span></div>`;
    }).join('');
    screen.innerHTML = banner + (rows || '<div class="term-line muted">Menunggu event log real-time dari server...</div>');
    if (termState.autoScroll) {
      screen.scrollTop = screen.scrollHeight;
    }
  }

  termState.onRender = renderLines;

  container.querySelectorAll('.term-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      termState.filterLevel = btn.dataset.lv;
      container.querySelectorAll('.term-pill').forEach((b) => b.classList.toggle('active', b === btn));
      renderLines();
    });
  });

  container.querySelector('#termSearch').addEventListener('input', (e) => {
    termState.search = e.target.value;
    renderLines();
  });

  container.querySelector('#termAutoBtn').addEventListener('click', (e) => {
    termState.autoScroll = !termState.autoScroll;
    e.currentTarget.classList.toggle('active', termState.autoScroll);
  });

  container.querySelector('#termPauseBtn').addEventListener('click', (e) => {
    termState.paused = !termState.paused;
    e.currentTarget.textContent = termState.paused ? 'Resume' : 'Pause';
    e.currentTarget.classList.toggle('active', termState.paused);
    if (!termState.paused) renderLines();
  });

  container.querySelector('#termCopyBtn').addEventListener('click', async () => {
    const txt = getFiltered().map((l) => `${l.time} [${l.level}] ${l.category}/${l.event}: ${l.message}`).join('\n');
    try {
      await navigator.clipboard.writeText(txt);
      toast(`${getFiltered().length} baris log disalin.`, 'ok');
    } catch {
      toast('Gagal menyalin ke clipboard.', 'error');
    }
  });

  container.querySelector('#termClearBtn').addEventListener('click', () => {
    termState.lines = [];
    renderLines();
  });

  // Safe built-in inspection commands (NO arbitrary RCE!)
  container.querySelector('#termCmdForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const inp = container.querySelector('#termCmdInput');
    const raw = inp.value.trim();
    if (!raw) return;
    inp.value = '';
    pushTerminalLine({ level: 'CMD', category: 'shell', event: 'exec', message: `# ${raw}` });
    const cmd = raw.toLowerCase();

    if (cmd === 'clear') {
      termState.lines = [];
      renderLines();
      return;
    }
    if (cmd === 'help') {
      pushTerminalLine({ level: 'INFO', category: 'shell', message: 'Perintah aman: help | status | layouts | db | date | uname -a | clear' });
      return;
    }
    if (cmd === 'date') {
      pushTerminalLine({ level: 'INFO', category: 'shell', message: new Date().toISOString() });
      return;
    }
    if (cmd === 'uname -a') {
      pushTerminalLine({ level: 'INFO', category: 'shell', message: 'Linux mebius-server Ubuntu 22.04.4 LTS (Safe Read-Only Diagnostics)' });
      return;
    }
    if (cmd === 'status') {
      try {
        const ov = await apiRequest('/api/overview');
        pushTerminalLine({ level: 'INFO', category: 'bot', message: `WA=${ov.whatsapp?.status || 'disconnected'} | cmds=${ov.commandsCount ?? 0} | msgs=${ov.stats?.totals?.messages_received ?? 0} | mem=${ov.server?.memoryRssMb ?? '-'}MB` });
      } catch (err) {
        pushTerminalLine({ level: 'ERROR', category: 'bot', message: err.message });
      }
      return;
    }
    if (cmd === 'layouts') {
      try {
        const res = await apiRequest('/api/layouts');
        const assignCount = Array.isArray(res.assignments) ? res.assignments.length : Object.keys(res.assignments || {}).length;
        pushTerminalLine({ level: 'INFO', category: 'layout', message: `Total layout: ${res.layouts.length} (${assignCount} assignment aktif)` });
      } catch (err) {
        pushTerminalLine({ level: 'ERROR', category: 'layout', message: err.message });
      }
      return;
    }
    if (cmd === 'db') {
      try {
        const d = await apiRequest('/api/system/db-stats');
        pushTerminalLine({ level: 'INFO', category: 'sqlite', message: `size=${Math.round(d.fileSizeBytes / 1024)}KB | journal=${d.walMode} | tables=${d.tables.length} | backups=${d.backups}` });
      } catch (err) {
        pushTerminalLine({ level: 'ERROR', category: 'sqlite', message: err.message });
      }
      return;
    }
    pushTerminalLine({ level: 'WARN', category: 'shell', message: `Perintah dibatasi untuk keamanan: "${raw}". Ketik "help" untuk daftar perintah.` });
  });

  renderLines();
}
