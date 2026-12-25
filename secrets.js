// Global playful Easter eggs: DevTools greeting, Konami CRT theme,
// late-night / 5-minute idle ambiance, and rare subtle project cameos.

const KONAMI = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];
const THEME_KEY = 'portfolio-secret-theme-v1';
const IDLE_MS = 5 * 60 * 1000;

let mounted = false;
let pillTimer;
let pillEl;

function showPill(text, { duration = 4800, onClick } = {}) {
  clearTimeout(pillTimer);
  pillEl?.remove();
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'secret-status-pill';
  btn.setAttribute('role', 'status');
  const dot = document.createElement('span');
  dot.className = 'secret-dot';
  dot.setAttribute('aria-hidden', 'true');
  btn.append(dot, document.createTextNode(text));
  btn.addEventListener('click', () => {
    onClick?.();
    btn.remove();
    if (pillEl === btn) pillEl = undefined;
  });
  document.body.append(btn);
  pillEl = btn;
  if (duration > 0) {
    pillTimer = setTimeout(() => {
      btn.remove();
      if (pillEl === btn) pillEl = undefined;
    }, duration);
  }
}

export function setSecretTheme(mode) {
  const root = document.documentElement;
  if (mode === 'pipboy') {
    root.dataset.secretTheme = 'pipboy';
    try { sessionStorage.setItem(THEME_KEY, 'pipboy'); } catch {}
    showPill('CRT MODE ACTIVE · Konami or "crt" to exit', { duration: 5200 });
    return true;
  }
  delete root.dataset.secretTheme;
  try { sessionStorage.removeItem(THEME_KEY); } catch {}
  showPill('CRT mode disabled · back to deep space', { duration: 3600 });
  return false;
}

export function toggleSecretTheme() {
  return setSecretTheme(document.documentElement.dataset.secretTheme === 'pipboy' ? '' : 'pipboy');
}

function greetConsole() {
  if (window.__evanConsoleGreeted) return;
  window.__evanConsoleGreeted = true;
  try {
    console.log(
      '%c ★ EVAN BARTKOWSKI // SYSTEM ONLINE %c\n'
      + 'Looking under the hood? Respect.\n'
      + '• Press Ctrl/Cmd+K and type %coverride%c for the hidden dossier.\n'
      + '• Try %ccoffee%c, %cmatrix%c, %csudo hire-me%c, or %crm -rf /%c in the terminal.\n'
      + '• Enter the Konami Code for retro phosphor CRT mode.\n'
      + '• Curious crawlers can also read /robots.txt and /humans.txt.',
      'background:#0a1628;color:#7ee8ff;font:700 13px/1.6 ui-monospace,monospace;padding:4px 10px;border:1px solid #3c8ec2;border-radius:4px;',
      'color:#c6d9ea;font:400 12px/1.6 ui-monospace,monospace;',
      'color:#74ff9b;font-weight:700;', 'color:#c6d9ea;',
      'color:#ffd479;font-weight:700;', 'color:#c6d9ea;',
      'color:#ffd479;font-weight:700;', 'color:#c6d9ea;',
      'color:#ffd479;font-weight:700;', 'color:#c6d9ea;',
      'color:#ff8585;font-weight:700;', 'color:#c6d9ea;'
    );
  } catch {}
}

function mountCameos(motion) {
  let fishTimer, trainTimer;
  function spawnFish() {
    if (document.hidden || motion.matches || document.querySelector('.project-cameo-fish')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'project-cameo-fish';
    btn.setAttribute('aria-label', 'Rare Starlight Fishing silhouette');
    btn.title = 'Something drifted by from Starlight Fishing…';
    btn.innerHTML = '<svg viewBox="0 0 68 30" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true"><path d="M8 15c10-10 28-11 40-3 6-4 11-6 15-7-2 6-2 14 0 20-4-1-9-3-15-7-12 8-30 7-40-3Z"/><circle cx="19" cy="13" r="1.4" fill="currentColor" stroke="none"/><path d="M29 10q-4 5 0 10" stroke-opacity=".6"/></svg>';
    btn.addEventListener('click', () => {
      showPill('Rare catch! A silhouette from Starlight Fishing.', { duration: 4200 });
      btn.remove();
    });
    btn.addEventListener('animationend', () => btn.remove());
    document.body.append(btn);
  }
  function spawnTrain() {
    if (document.hidden || motion.matches || document.querySelector('.project-cameo-train')) return;
    const beam = document.createElement('div');
    beam.className = 'project-cameo-train';
    beam.setAttribute('aria-hidden', 'true');
    beam.addEventListener('animationend', () => beam.remove());
    document.body.append(beam);
  }
  function scheduleFish() {
    fishTimer = setTimeout(() => {
      spawnFish();
      scheduleFish();
    }, 95_000 + Math.random() * 140_000);
  }
  function scheduleTrain() {
    trainTimer = setTimeout(() => {
      spawnTrain();
      scheduleTrain();
    }, 130_000 + Math.random() * 180_000);
  }
  scheduleFish();
  scheduleTrain();
  return () => {
    clearTimeout(fishTimer);
    clearTimeout(trainTimer);
  };
}

export function mountSecrets() {
  if (mounted) return;
  mounted = true;
  greetConsole();

  // Restore session Konami CRT theme across soft navigations.
  try {
    if (sessionStorage.getItem(THEME_KEY) === 'pipboy') {
      document.documentElement.dataset.secretTheme = 'pipboy';
    }
  } catch {}

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let buffer = [];
  window.addEventListener('keydown', event => {
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target?.isContentEditable) return;
    const key = String(event.key || '').toLowerCase();
    // Global fullscreen toggle on F (ignored while holding modifiers or inside the arcade canvas).
    if (key === 'f' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
      if (!(event.target instanceof Element && event.target.closest('.terminal-game-canvas'))) {
        if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
        else if (document.webkitFullscreenElement) document.webkitExitFullscreen?.();
        else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
        else if (document.documentElement.webkitRequestFullscreen) document.documentElement.webkitRequestFullscreen();
      }
    }
    buffer.push(key);
    if (buffer.length > KONAMI.length) buffer.shift();
    if (buffer.length === KONAMI.length && buffer.every((val, idx) => val === KONAMI[idx])) {
      buffer = [];
      toggleSecretTheme();
    }
  });

  // Late-night (00:00-04:59 local) and 5-minute idle ambiance.
  let idleTimer;
  let nightShown = false;
  let isIdle = false;
  function applyMood() {
    const hour = new Date().getHours();
    const lateNight = hour >= 0 && hour < 5;
    if (isIdle) {
      document.documentElement.dataset.ambientMood = 'idle';
      const portrait = document.querySelector('#portrait');
      if (portrait) portrait.dataset.mood = 'sleepy';
      showPill('Still awake? Screensaver idle active.', { duration: 0 });
    } else if (lateNight) {
      document.documentElement.dataset.ambientMood = 'late-night';
      const portrait = document.querySelector('#portrait');
      if (portrait) portrait.dataset.mood = 'sleepy';
      if (!nightShown) {
        nightShown = true;
        const stamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        showPill(`${stamp} · Late-night shift active. Still awake?`, { duration: 7500 });
      }
    } else {
      delete document.documentElement.dataset.ambientMood;
      const portrait = document.querySelector('#portrait');
      if (portrait?.dataset.mood === 'sleepy') delete portrait.dataset.mood;
    }
  }
  function resetIdle() {
    if (isIdle) {
      isIdle = false;
      pillEl?.remove();
      pillEl = undefined;
      applyMood();
    }
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (!document.hidden) {
        isIdle = true;
        applyMood();
      }
    }, IDLE_MS);
  }
  for (const evt of ['pointerdown', 'keydown', 'wheel', 'touchstart']) {
    window.addEventListener(evt, resetIdle, { passive: true });
  }
  document.addEventListener('portfolio:pagechange', () => applyMood());
  applyMood();
  resetIdle();
  mountCameos(motion);
}
