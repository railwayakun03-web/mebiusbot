import { apiRequest, setCsrfToken, toast, fmtDuration } from './api.js';
import { icon } from './icons.js';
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
let allowRegistration = true;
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
      area.classList.remove('view-animated');
      void area.offsetWidth; // trigger reflow for smooth tab animation
      area.classList.add('view-animated');
    } catch (err) {
      if (err.status === 401) {
        showLoginView('Sesi Anda telah berakhir. Silakan login kembali.');
        return;
      }
      area.innerHTML = `<div class="alert alert-error">${icon('alert', 'mb-icon-sm')}<div class="alert-body">Gagal memuat halaman: ${err.message}</div></div>`;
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
    toast(`.${ev.command} : ${ev.status} (${ev.durationMs}ms)`, ev.status === 'success' ? 'ok' : 'info');
  });
  socket.on('system:restart', () => {
    toast('Server sedang restart... Menghubungkan ulang.', 'info');
  });
}

function setAuthAlert(msg = '', kind = 'error') {
  const errEl = document.getElementById('loginAlert');
  const okEl = document.getElementById('loginSuccess');
  errEl.classList.add('hidden');
  okEl.classList.add('hidden');
  if (!msg) return;
  const target = kind === 'success' ? okEl : errEl;
  target.innerHTML = `${icon(kind === 'success' ? 'check' : 'alert', 'mb-icon-sm')}<div class="alert-body">${msg}</div>`;
  target.classList.remove('hidden');
}

function switchAuthTab(mode) {
  if (mode === 'register' && !allowRegistration) return;
  const tabs = document.getElementById('authTabs');
  const loginBtn = document.getElementById('tabLoginBtn');
  const regBtn = document.getElementById('tabRegisterBtn');
  const loginForm = document.getElementById('loginForm');
  const regForm = document.getElementById('registerForm');
  const isReg = mode === 'register';

  setAuthAlert('');
  tabs.classList.toggle('is-register', isReg);
  loginBtn.classList.toggle('active', !isReg);
  loginBtn.setAttribute('aria-selected', String(!isReg));
  regBtn.classList.toggle('active', isReg);
  regBtn.setAttribute('aria-selected', String(isReg));
  loginForm.classList.toggle('hidden', isReg);
  regForm.classList.toggle('hidden', !isReg);
  document.getElementById('authSubtitle').textContent = isReg
    ? 'Buat akun baru dan langsung masuk ke panel MEBIUS'
    : 'Masuk untuk mengakses control panel MEBIUS';
}

function applyRegistrationAvailability(enabled) {
  allowRegistration = Boolean(enabled);
  const tabs = document.getElementById('authTabs');
  const regTabBtn = document.getElementById('tabRegisterBtn');
  const hint = document.getElementById('switchToRegisterHint');
  tabs.classList.toggle('single', !allowRegistration);
  regTabBtn.classList.toggle('hidden', !allowRegistration);
  if (hint) hint.classList.toggle('hidden', !allowRegistration);
  if (!allowRegistration) switchAuthTab('login');
}

function showLoginView(errMsg = '') {
  document.getElementById('authLoadingView')?.classList.add('hidden');
  document.getElementById('loginView').classList.remove('hidden');
  document.getElementById('appShell').classList.add('hidden');
  setAuthAlert(errMsg, 'error');
  if (socket) { socket.disconnect(); socket = null; }
}

function showAppShell(user) {
  state.user = user;
  document.getElementById('authLoadingView')?.classList.add('hidden');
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

// Sidebar & Mobile Drawer
document.getElementById('menuToggle').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('sidebarBackdrop').classList.toggle('open');
});
document.getElementById('sidebarBackdrop').addEventListener('click', closeMobileSidebar);
document.querySelectorAll('#sidebarNav .nav-item').forEach((btn) => {
  btn.addEventListener('click', () => state.navigate(btn.dataset.tab));
});

// Auth tabs
document.getElementById('tabLoginBtn').addEventListener('click', () => switchAuthTab('login'));
document.getElementById('tabRegisterBtn').addEventListener('click', () => switchAuthTab('register'));
document.getElementById('goRegisterLink')?.addEventListener('click', () => switchAuthTab('register'));
document.getElementById('goLoginLink')?.addEventListener('click', () => switchAuthTab('login'));

// Password show/hide toggles (SVG icons, zero emojis)
document.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const input = document.getElementById(btn.dataset.togglePw);
    if (!input) return;
    const isHidden = input.type === 'password';
    input.type = isHidden ? 'text' : 'password';
    btn.innerHTML = icon(isHidden ? 'eyeOff' : 'eye', 'mb-icon-sm');
    btn.setAttribute('aria-label', isHidden ? 'Sembunyikan password' : 'Tampilkan password');
  });
});

// Password strength meter for Create Account
const regPwInput = document.getElementById('regPassword');
if (regPwInput) {
  regPwInput.addEventListener('input', () => {
    const val = regPwInput.value || '';
    const fill = document.getElementById('pwStrengthFill');
    const lbl = document.getElementById('pwStrengthLabel');
    let score = 0;
    if (val.length >= 8) score++;
    if (/[A-Z]/.test(val) && /[a-z]/.test(val)) score++;
    if (/\d/.test(val)) score++;
    if (/[^a-zA-Z0-9]/.test(val) || val.length >= 12) score++;

    if (!val.length) {
      fill.style.width = '0%';
      lbl.textContent = '—';
      lbl.style.color = '#6b7280';
    } else if (score <= 1) {
      fill.style.width = '28%';
      fill.style.background = '#dc2626';
      lbl.textContent = 'Lemah';
      lbl.style.color = '#b91c1c';
    } else if (score === 2) {
      fill.style.width = '54%';
      fill.style.background = '#d97706';
      lbl.textContent = 'Cukup';
      lbl.style.color = '#b45309';
    } else if (score === 3) {
      fill.style.width = '78%';
      fill.style.background = '#059669';
      lbl.textContent = 'Kuat';
      lbl.style.color = '#047857';
    } else {
      fill.style.width = '100%';
      fill.style.background = '#047857';
      lbl.textContent = 'Sangat Kuat';
      lbl.style.color = '#065f46';
    }
  });
}

// Login submit
document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('loginBtn');
  setAuthAlert('');
  btn.disabled = true;
  btn.textContent = 'Memverifikasi...';
  try {
    const username = document.getElementById('loginUsername').value.trim();
    const password = document.getElementById('loginPassword').value;
    const remember = Boolean(document.getElementById('loginRemember')?.checked);
    const res = await apiRequest('/api/auth/login', { method: 'POST', body: { username, password, remember } });
    setCsrfToken(res.csrfToken);
    document.getElementById('loginPassword').value = '';
    showAppShell(res.user);
    toast('Login berhasil. Selamat datang kembali.', 'ok');
  } catch (err) {
    setAuthAlert(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Masuk ke Dashboard';
  }
});

// Create Account submit (auto-logs in directly to dashboard)
document.getElementById('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('registerBtn');
  setAuthAlert('');
  const username = document.getElementById('regUsername').value.trim();
  const password = document.getElementById('regPassword').value;
  const confirmPassword = document.getElementById('regConfirm').value;
  const remember = Boolean(document.getElementById('regRemember')?.checked);

  if (password !== confirmPassword) {
    setAuthAlert('Konfirmasi password tidak cocok.', 'error');
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Membuat akun...';
  try {
    const res = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: { username, password, confirmPassword, remember },
    });
    setCsrfToken(res.csrfToken);
    e.target.reset();
    showAppShell(res.user);
    toast(`Akun "${res.user.username}" berhasil dibuat dan langsung masuk.`, 'ok');
  } catch (err) {
    setAuthAlert(err.message, 'error');
    if (err.status === 409) {
      setTimeout(() => {
        document.getElementById('loginUsername').value = username;
      }, 50);
    }
  } finally {
    btn.disabled = false;
    btn.textContent = 'Buat Akun & Masuk';
  }
});

// Logout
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

// Instant auto-login if active HTTP-only session cookie exists
(async () => {
  try {
    const me = await apiRequest('/api/auth/me');
    setCsrfToken(me.csrfToken);
    showAppShell(me.user);
    return;
  } catch (err) {
    if (err.status === 404) {
      applyRegistrationAvailability(false);
      showLoginView('Frontend Dashboard aktif, namun Backend API/Bot Baileys/SQLite belum terhubung.');
      return;
    }
  }

  try {
    const st = await apiRequest('/api/auth/status');
    applyRegistrationAvailability(st.allowRegistration !== false);
  } catch {
    applyRegistrationAvailability(true);
  }
  showLoginView('');
})();
