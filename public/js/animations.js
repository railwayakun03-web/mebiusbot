const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (!prefersReduced) {
  document.documentElement.classList.add('js-anim');
}

// 1. Scroll progress bar & sticky nav glass elevation & subtle hero parallax
const progressBar = document.getElementById('scrollProgress');
const navEl = document.querySelector('.nav');
const parallaxEls = Array.from(document.querySelectorAll('[data-parallax]'));
let ticking = false;

function onScrollFrame() {
  const y = window.scrollY || document.documentElement.scrollTop || 0;
  const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

  if (progressBar) {
    const pct = Math.min(100, Math.max(0, (y / docH) * 100));
    progressBar.style.transform = `scaleX(${pct / 100})`;
  }
  if (navEl) {
    navEl.classList.toggle('scrolled', y > 18);
  }
  if (!prefersReduced && parallaxEls.length && window.innerWidth > 960) {
    for (const el of parallaxEls) {
      const speed = Number.parseFloat(el.dataset.parallax || '0.08');
      const offset = Math.min(48, Math.max(-24, y * speed));
      el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    }
  }
  ticking = false;
}

window.addEventListener('scroll', () => {
  if (!ticking) {
    ticking = true;
    window.requestAnimationFrame(onScrollFrame);
  }
}, { passive: true });
onScrollFrame();

// 2. Smooth scroll-triggered reveal animations
const revealEls = Array.from(document.querySelectorAll('[data-reveal]'));
if (prefersReduced || !('IntersectionObserver' in window)) {
  revealEls.forEach((el) => el.classList.add('in-view'));
} else {
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          const el = entry.target;
          const delay = Number.parseInt(el.dataset.delay || '0', 10);
          if (delay > 0) el.style.transitionDelay = `${delay}ms`;
          el.classList.add('in-view');
          io.unobserve(el);
        }
      }
    },
    { threshold: 0.12, rootMargin: '0px 0px -32px 0px' }
  );
  revealEls.forEach((el) => io.observe(el));
}

// 3. Animated number counters
const counterEls = Array.from(document.querySelectorAll('[data-count]'));
function animateCount(el) {
  const target = Number.parseInt(el.dataset.count || '0', 10);
  if (!Number.isFinite(target) || prefersReduced) {
    el.textContent = String(target);
    return;
  }
  const dur = 950;
  const start = performance.now();
  function step(now) {
    const t = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = String(Math.round(target * eased));
    if (t < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

if ('IntersectionObserver' in window && !prefersReduced) {
  const cio = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          animateCount(e.target);
          cio.unobserve(e.target);
        }
      }
    },
    { threshold: 0.4 }
  );
  counterEls.forEach((el) => cio.observe(el));
} else {
  counterEls.forEach((el) => { el.textContent = el.dataset.count; });
}

// 4. Cursor-reactive glow highlight on feature cards (desktop)
if (!prefersReduced) {
  document.querySelectorAll('.card, .cat-pill').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
      card.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`);
    });
  });
}
