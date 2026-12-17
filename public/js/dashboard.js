import { apiRequest, setCsrfToken, toast, fmtDuration } from './api.js?v=3.8';
import { icon } from './icons.js?v=3.8';
import {
  renderDashboard, renderConnect, renderCommands, renderInteractive,
  renderStickerTools, renderAudioTools, renderAutomation, renderGroups,
  renderApiSettings, renderBotSettings, renderLogs, renderAbout,
} from './views.js?v=3.8';
import { renderLayoutStudio } from './layout-studio.js?v=3.8';
import { renderAllmenuDesigner } from './allmenu-designer.js?v=3.8';
import { renderTerminal, pushTerminalLine } from './terminal.js?v=3.8';
import { renderStickerLab, renderDatabaseCenter, renderSecurityCenter, renderApiHealthMonitor } from './overhaul-views.js?v=3.8';

const TAB_TITLES = {
  dashboard: 'Dashboard',
  connect: 'Connect WhatsApp',
  commands: 'Commands (121)',
  interactive: 'Interactive Menu',
  layouts: 'Message Layout Studio (30)',
  allmenu: 'Allmenu Layout Designer',
  'sticker-lab': 'Brat & Native Sound Sticker',
  sticker: 'Sticker Tools',
  audio: 'Audio Tools',
  automation: 'Automation',
  groups: 'Group Tools',
  terminal: 'Ubuntu 22.04 Realtime Terminal',
  api: 'API Settings & Gemini Studio',
  'api-health': 'API Health & Logs',
  database: 'Database & Storage',
  security: 'Security Center',
  settings: 'Bot Settings',
  logs: 'Logs',
  about: 'About MEBIUS',
};

const RENDERERS = {
  dashboard: renderDashboard,
  connect: renderConnect,
  commands: renderCommands,
  interactive: renderInteractive,
  layouts: renderLayoutStudio,
  allmenu: renderAllmenuDesigner,
  'sticker-lab': renderStickerLab,
  sticker: renderStickerTools,
  audio: renderAudioTools,
  automation: renderAutomation,
  groups: renderGroups,
  terminal: renderTerminal,
  api: renderApiSettings,
  'api-health': renderApiHealthMonitor,
  database: renderDatabaseCenter,
  security: renderSecurityCenter,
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
      void area.offsetWidth;
      area.classList.add('view-animated');
    } catch (err) {
      if (err.status === 401) {
        showLoginView('Sesi Anda telah berakhir. Silakan masuk kembali.');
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
      mq.innerHTML = `${hb.mediaQueue.active} <span style="font-size:0.9rem;color:#64748b;">(${hb.mediaQueue.pending} antre)</span>`;
    }
  });
  socket.on('bot:command', (ev) => {
    pushTerminalLine({ level: 'CMD', category: 'command', event: ev.command, message: `${ev.status} (${ev.durationMs}ms) dari ${ev.senderName || '-'}` });
    toast(`.${ev.command} : ${ev.status} (${ev.durationMs}ms)`, ev.status === 'success' ? 'ok' : 'info');
  });
  socket.on('bot:message', (ev) => {
    pushTerminalLine({ level: 'WA', category: ev.isGroup ? 'group' : 'dm', event: ev.type || 'msg', message: `${ev.senderName || '-'}: ${ev.preview || ''}` });
  });
  socket.on('system:log', (entry) => {
    pushTerminalLine({
      level: String(entry?.level || 'info').toUpperCase(),
      category: entry?.category || 'system',
      event: entry?.event || '',
      message: entry?.message || '',
      ts: entry?.timestamp || Date.now(),
    });
  });
  socket.on('system:restart', () => {
    pushTerminalLine({ level: 'WARN', category: 'system', event: 'restart', message: 'Server sedang restart... Menghubungkan ulang.' });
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
  const heading = document.getElementById('authHeading');
  const subtitle = document.getElementById('authSubtitle');
  const isReg = mode === 'register';

  setAuthAlert('');
  tabs.classList.toggle('is-register', isReg);
  loginBtn.classList.toggle('active', !isReg);
  loginBtn.setAttribute('aria-selected', String(!isReg));
  regBtn.classList.toggle('active', isReg);
  regBtn.setAttribute('aria-selected', String(isReg));
  loginForm.classList.toggle('hidden', isReg);
  regForm.classList.toggle('hidden', !isReg);

  if (heading) heading.textContent = isReg ? 'Buat Akun Baru' : 'Selamat Datang';
  if (subtitle) {
    subtitle.textContent = isReg
      ? 'Daftar dan langsung masuk ke dashboard MEBIUS'
      : 'Masuk ke control panel MEBIUS';
  }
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

function showLoginView(errMsg = '', initialTab = 'login') {
  document.getElementById('authLoadingView')?.classList.add('hidden');
  document.getElementById('loginView').classList.remove('hidden');
  document.getElementById('appShell').classList.add('hidden');
  if (initialTab === 'register' && allowRegistration) {
    switchAuthTab('register');
  } else {
    switchAuthTab('login');
  }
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
  const targetTab = RENDERERS[initialHash] ? initialHash : 'dashboard';
  state.navigate(targetTab);
}

function closeMobileSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebarBackdrop').classList.remove('open');
}

function setBtnLoading(btn, loading, idleLabel, busyLabel) {
  if (!btn) return;
  btn.disabled = loading;
  btn.innerHTML = loading
    ? `<span class="btn-spinner" aria-hidden="true"></span> ${busyLabel}`
    : idleLabel;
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

// Password show/hide toggles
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

// 4-segment password strength meter
const regPwInput = document.getElementById('regPassword');
if (regPwInput) {
  regPwInput.addEventListener('input', () => {
    const val = regPwInput.value || '';
    const segs = Array.from(document.querySelectorAll('#pwSegments .pw-seg'));
    const lbl = document.getElementById('pwStrengthLabel');
    let score = 0;
    if (val.length >= 8) score++;
    if (/[A-Z]/.test(val) && /[a-z]/.test(val)) score++;
    if (/\d/.test(val)) score++;
    if (/[^a-zA-Z0-9]/.test(val) || val.length >= 12) score++;

    const colors = ['#e2e8f0', '#dc2626', '#d97706', '#10b981', '#047857'];
    const labels = ['—', 'Lemah', 'Cukup', 'Kuat', 'Sangat Kuat'];
    const activeColor = val.length ? colors[Math.max(1, score)] : '#e2e8f0';

    segs.forEach((seg, idx) => {
      seg.style.background = val.length && idx < Math.max(1, score) ? activeColor : '#e2e8f0';
    });
    if (lbl) {
      lbl.textContent = val.length ? labels[Math.max(1, score)] : '—';
      lbl.style.color = val.length ? activeColor : '#64748b';
    }
  });
}

// Login submit (friendly inline validation, zero silent browser errors)
document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('loginBtn');
  setAuthAlert('');
  const username = document.getElementById('loginUsername').value.trim();
  const password = document.getElementById('loginPassword').value;
  const remember = Boolean(document.getElementById('loginRemember')?.checked);

  if (!username) {
    setAuthAlert('Username wajib diisi.', 'error');
    document.getElementById('loginUsername').focus();
    return;
  }
  if (!password) {
    setAuthAlert('Password wajib diisi.', 'error');
    document.getElementById('loginPassword').focus();
    return;
  }

  setBtnLoading(btn, true, 'Masuk ke Dashboard', 'Memverifikasi...');
  try {
    const res = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { username, password, remember },
    });
    setCsrfToken(res.csrfToken);
    document.getElementById('loginPassword').value = '';
    showAppShell(res.user);
    toast('Login berhasil. Selamat datang kembali.', 'ok');
  } catch (err) {
    setAuthAlert(err.message || 'Gagal masuk. Periksa username dan password Anda.', 'error');
  } finally {
    setBtnLoading(btn, false, 'Masuk ke Dashboard', 'Memverifikasi...');
  }
});

// Register submit (auto-logs in straight into Dashboard!)
document.getElementById('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('registerBtn');
  setAuthAlert('');
  const username = document.getElementById('regUsername').value.trim();
  const password = document.getElementById('regPassword').value;
  const confirmPassword = document.getElementById('regConfirm').value;
  const remember = Boolean(document.getElementById('regRemember')?.checked);

  if (username.length < 3) {
    setAuthAlert('Username minimal 3 karakter.', 'error');
    document.getElementById('regUsername').focus();
    return;
  }
  if (!/^[a-zA-Z0-9_.@-]+$/.test(username)) {
    setAuthAlert('Username hanya boleh huruf, angka, titik, strip, underscore, atau @.', 'error');
    document.getElementById('regUsername').focus();
    return;
  }
  if (password.length < 8) {
    setAuthAlert('Password minimal 8 karakter.', 'error');
    document.getElementById('regPassword').focus();
    return;
  }
  if (password !== confirmPassword) {
    setAuthAlert('Konfirmasi password tidak cocok dengan password baru.', 'error');
    document.getElementById('regConfirm').focus();
    return;
  }

  setBtnLoading(btn, true, 'Buat Akun &amp; Masuk', 'Membuat akun...');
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
    setAuthAlert(err.message || 'Gagal membuat akun baru.', 'error');
    if (err.status === 409) {
      document.getElementById('loginUsername').value = username;
    }
  } finally {
    setBtnLoading(btn, false, 'Buat Akun &amp; Masuk', 'Membuat akun...');
  }
});

// Logout
document.getElementById('logoutBtn').addEventListener('click', async () => {
  try {
    await apiRequest('/api/auth/logout', { method: 'POST' });
  } catch {}
  setCsrfToken('');
  showLoginView('', 'login');
  toast('Anda telah logout.');
});

window.addEventListener('hashchange', () => {
  const h = window.location.hash.replace('#', '').trim();
  if (!state.user) {
    if (h === 'register' && allowRegistration) switchAuthTab('register');
    else if (h === 'login') switchAuthTab('login');
    return;
  }
  if (RENDERERS[h] && h !== state.currentTab) state.navigate(h);
});

// Zero-401 session check via GET /api/auth/status (always HTTP 200)
(async () => {
  const initialHash = window.location.hash.replace('#', '').trim();
  try {
    const st = await apiRequest('/api/auth/status');
    applyRegistrationAvailability(st.allowRegistration !== false);
    if (st.authenticated && st.user) {
      setCsrfToken(st.csrfToken || '');
      showAppShell(st.user);
      return;
    }
    showLoginView('', initialHash === 'register' ? 'register' : 'login');
  } catch (err) {
    if (err.status === 404) {
      applyRegistrationAvailability(false);
      showLoginView('Backend API belum terhubung pada server ini.', 'login');
      return;
    }
    applyRegistrationAvailability(true);
    showLoginView('', initialHash === 'register' ? 'register' : 'login');
  }
})();
