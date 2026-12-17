import { fmtDuration } from './api.js?v=3.5';

async function loadHealth() {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    const dot = document.getElementById('liveDot');
    const txt = document.getElementById('liveBadgeText');
    const cmd = document.getElementById('metaCommands');
    const up = document.getElementById('metaUptime');
    const foot = document.getElementById('footDomain');

    if (dot) {
      dot.className = `dot ${data.isConnected ? 'online' : 'offline'}`;
    }
    if (txt) {
      txt.textContent = data.isConnected
        ? 'BOT ONLINE · WHATSAPP TERHUBUNG'
        : 'SERVER AKTIF · SIAP PAIRING MEBIUSBT';
    }
    if (cmd) cmd.textContent = String(data.commandsCount ?? 120);
    if (up) up.textContent = fmtDuration(data.uptimeMs);
    if (foot && data.domain) foot.textContent = data.domain;
  } catch {
    const txt = document.getElementById('liveBadgeText');
    if (txt) txt.textContent = 'MODE PREVIEW · BACKEND BELUM TERHUBUNG';
  }
}

// Interactive command category filter chips
const filterChips = document.querySelectorAll('.filter-chip[data-filter]');
const catCards = document.querySelectorAll('#commandCatalog [data-group]');
filterChips.forEach((chip) => {
  chip.addEventListener('click', () => {
    const target = chip.dataset.filter;
    filterChips.forEach((c) => c.classList.toggle('active', c === chip));
    catCards.forEach((card) => {
      const show = target === 'all' || card.dataset.group === target;
      card.classList.toggle('hidden', !show);
      if (show) card.classList.add('in-view');
    });
  });
});

loadHealth();
setInterval(loadHealth, 30000);
