import { apiRequest, setCsrfToken, toast, fmtDuration } from './api.js';
import {
  renderDashboard, renderConnect, renderCommands, renderInteractive,
  renderStickerTools, renderAudioTools, renderAutomation, renderGroups,
  renderApiSettings, renderBotSettings, renderLogs, renderAbout,
} from './views.js';

const TAB_TITLES = {
  dashboard: 'Dashboard',
  connect: 'Connect WhatsApp',
  commands: 'Commands (120)',
  interactive: 'Interactive Menu',
  sticker: 'Sticker Tools',
  audio: 'Audio Tools',
  automation: 'Automation',
  groups: 'Group Tools',
  api: 'API Settings',
  settings: 'Bot Settings',
  logs: 'Logs',
  about: 'About MEBIUS',
};

const RENDERERS = {
  dashboard: renderDashboard,
  connect: renderConnect,
  commands: renderCommands,
  interactive: renderInteractive,
  sticker: renderStickerTools,
  audio: renderAudioTools,
  automation: renderAutomation,
  groups: renderGroups,
  api: renderApiSettings,
  settings: renderBotSettings,
  logs: renderLogs,
  about: renderAbout,
};

let socket = null;
const state = {
  user: null,
  currentTab: 'dashboard',
  overview: null,
  navigate(tab) {
    if (!RENDERERS[tab]) tab = 'dashboard';
    state.currentTab = tab;
    window.location.hash = tab;
    closeMobileSidebar();
    document.querySelectorAll('#sidebarNav .nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    document.getElementById('topbarTitle').textContent = TAB_TITLES[tab] || 'Dashboard';
    state.refreshCurrentTab();
  },
  async refreshCurrentTab() {
    const area = document.getElementById('contentArea');
    const renderer = RENDERERS[state.currentTab] || renderDashboard;
    area.innerHTML = '<div class="panel"><span class="muted">Memuat data real-time...</span></div>';
    try {
      await renderer(area, state);
    } catch (err) {
      if (err.status === 401) {
        showLoginView('Sesi Anda telah berakhir. Silakan login kembali.');
        return;
      }
      area.innerHTML = `<div class="alert alert-error">Gagal memuat halaman: ${err.message}</div>`;
    }
  },
};

function updateWaBadge(statusObj) {
  const badge = document.getElementById('waTopBadge');
  if (!badge) return;
  const st = String(statusObj?.status || 'disconnected').toLowerCase();
  const isOnline = st === 'open';
  const isPending = ['pairing', 'qr', 'connecting'].includes(st);
  badge.className = `badge ${isOnline ? 'badge-green' : isPending ? 'badge-amber' : 'badge-red'}`;
  badge.innerHTML = `<span class="dot ${isOnline ? 'online' : isPending ? st : 'offline'}"></span> ${st.toUpperCase()}`;

  const ovStatus = document.getElementById('ovWaStatus');
  if (ovStatus) ovStatus.textContent = st.toUpperCase();
}

function connectSocket() {
  if (socket) {
    try { socket.disconnect(); } catch {}
    socket = null;
  }
  if (typeof window.io !== 'function') return;
  socket = window.io({ withCredentials: true });
  const wsBadge = document.getElementById('wsBadge');

  socket.on('connect', () => {
    if (wsBadge) { wsBadge.textContent = 'Live: ON'; wsBadge.className = 'badge badge-green'; }
  });
  socket.on('disconnect', () => {
    if (wsBadge) { wsBadge.textContent = 'Live: OFF'; wsBadge.className = 'badge badge-gray'; }
  });
  socket.on('bot:status', (payload) => {
    updateWaBadge(payload);
    if (state.currentTab === 'connect') state.refreshCurrentTab();
  });
  socket.on('bot:heartbeat', (hb) => {
    updateWaBadge({ status: hb.status });
    const up = document.getElementById('ovUptime');
    if (up) up.textContent = fmtDuration(hb.uptimeMs);
    const mq = document.getElementById('ovMediaJobs');
    if (mq && hb.mediaQueue) {
      mq.innerHTML = `${hb.mediaQueue.active} <span style="font-size:0.9rem;color:#6b7280;">(${hb.mediaQueue.pending} antre)</span>`;
    }
  });
  socket.on('bot:command', (ev) => {
    toast(`.${ev.command} → ${ev.status} (${ev.durationMs}ms)`, ev.status === 'success' ? 'ok' : 'info');
  });
  socket.on('system:restart', () => {
    toast('Server sedang restart... Menghubungkan ulang.', 'info');
  });
}

function showLoginView(errMsg = '') {
  document.getElementById('loginView').classList.remove('hidden');
  document.getElementById('appShell').classList.add('hidden');
  const alertEl = document.getElementById('loginAlert');
  if (errMsg) {
    alertEl.textContent = errMsg;
    alertEl.classList.remove('hidden');
  } else {
    alertEl.classList.add('hidden');
  }
  if (socket) { socket.disconnect(); socket = null; }
}

function showAppShell(user) {
  state.user = user;
  document.getElementById('currentUserName').textContent = user.username;
  document.getElementById('loginView').classList.add('hidden');
  document.getElementById('appShell').classList.remove('hidden');
  connectSocket();
  const initialHash = window.location.hash.replace('#', '').trim();
  state.navigate(RENDERERS[initialHash] ? initialHash : 'dashboard');
}

function closeMobileSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebarBackdrop').classList.remove('open');
}

document.getElementById('menuToggle').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('sidebarBackdrop').classList.toggle('open');
});
document.getElementById('sidebarBackdrop').addEventListener('click', closeMobileSidebar);

document.querySelectorAll('#sidebarNav .nav-item').forEach((btn) => {
  btn.addEventListener('click', () => state.navigate(btn.dataset.tab));
});

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('loginBtn');
  const alertEl = document.getElementById('loginAlert');
  alertEl.classList.add('hidden');
  btn.disabled = true;
  btn.textContent = 'Memverifikasi...';
  try {
    const username = document.getElementById('loginUsername').value.trim();
    const password = document.getElementById('loginPassword').value;
    const res = await apiRequest('/api/auth/login', { method: 'POST', body: { username, password } });
    setCsrfToken(res.csrfToken);
    document.getElementById('loginPassword').value = '';
    showAppShell(res.user);
    toast('Login berhasil!', 'ok');
  } catch (err) {
    alertEl.textContent = err.message;
    alertEl.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Masuk ke Dashboard';
  }
});

document.getElementById('logoutBtn').addEventListener('click', async () => {
  try {
    await apiRequest('/api/auth/logout', { method: 'POST' });
  } catch {}
  setCsrfToken('');
  showLoginView('');
  toast('Anda telah logout.');
});

window.addEventListener('hashchange', () => {
  if (!state.user) return;
  const h = window.location.hash.replace('#', '').trim();
  if (RENDERERS[h] && h !== state.currentTab) state.navigate(h);
});

// Check existing HTTP-only session on load
(async () => {
  try {
    const me = await apiRequest('/api/auth/me');
    setCsrfToken(me.csrfToken);
    showAppShell(me.user);
  } catch (err) {
    if (err.status === 404) {
      showLoginView('Frontend Dashboard aktif, namun Backend API/Bot Baileys/SQLite belum terhubung. Jalankan server MEBIUS di Railway atau VPS Ubuntu 22.04 (lihat RAILWAY_DEPLOY.md / DEPLOY.md).');
    } else {
      showLoginView('');
    }
  }
})();
