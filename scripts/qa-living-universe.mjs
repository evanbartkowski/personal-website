import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const base = process.env.PORTFOLIO_QA_URL || 'http://127.0.0.1:4179';
const outDir = process.env.COSMOS_QA_DIR || 'C:/Users/evan/.gemini/antigravity/brain/68749d67-9c95-43a7-88ad-c4a5d6d82faa/scratch/cosmos-qa';
await mkdir(outDir, { recursive: true });

const executablePath = process.env.CHROME_PATH || join(process.env.LOCALAPPDATA, 'ms-playwright/chromium-1243/chrome-win64/chrome.exe');
const launchArgs = ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({
  ...(existsSync(executablePath) ? { executablePath } : { channel: 'chrome' }),
  headless: true,
  args: launchArgs,
});

const errors = [];
const consoleErrors = [];
const results = {};

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  await page.route('**/api/**', route => route.fulfill({ json: { available: false, recorded: false, trackingDisabled: true } }));
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });

  // 1. Verify WebGL2 engine active on Home and capture desktop hero & scrolled gas giant.
  await page.goto(base + '/');
  await page.waitForFunction(() => document.querySelector('.ambient-field')?.dataset.renderedFrames > '2' && window.__cosmosDebug);
  await page.waitForTimeout(350);
  const homeStats = await page.evaluate(() => window.__cosmosDebug.getStats());
  assert.ok(['webgl2', 'webgl'].includes(homeStats.engine), `expected WebGL engine, got ${homeStats.engine}`);
  results.homeStats = homeStats;
  await page.screenshot({ path: join(outDir, 'scene-home-top.png') });

  // Scroll to expose the WebGL ringed gas giant + moon + nebula clearly.
  await page.evaluate(() => scrollTo({ top: 920, behavior: 'instant' }));
  await page.waitForTimeout(450);
  await page.screenshot({ path: join(outDir, 'scene-home-planet.png') });

  // 2. Soft navigate to verify continuous universeTime across pages.
  const timeBeforeNav = await page.evaluate(() => window.__cosmosDebug.getStats().universeTime);
  const seedBeforeNav = await page.evaluate(() => window.__cosmosDebug.getStats().sessionSeed);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(120);
  await page.locator('.desktop-nav a[href="/experience.html"]').click();
  await page.waitForFunction(() => location.pathname === '/experience.html' && document.querySelector('.ambient-field')?.dataset.page === 'experience' && document.documentElement.dataset.navigationState === 'idle');
  await page.waitForTimeout(450);
  const expStats = await page.evaluate(() => window.__cosmosDebug.getStats());
  assert.ok(expStats.universeTime >= timeBeforeNav, `expected universeTime to persist across soft navigation (${timeBeforeNav} -> ${expStats.universeTime})`);
  assert.equal(expStats.sessionSeed, seedBeforeNav, 'expected sessionSeed to persist across soft navigation');
  results.continuity = { before: timeBeforeNav, after: expStats.universeTime, sessionSeed: expStats.sessionSeed };
  await page.screenshot({ path: join(outDir, 'scene-experience-blackhole.png') });

  // Capture pure sky-only close-ups of each hero body (hiding foreground UI temporarily for inspection).
  const captureSceneOnly = async (url, waitPage, scrollTop, file) => {
    await page.goto(base + url);
    await page.waitForFunction(p => document.querySelector('.ambient-field')?.dataset.page === p && Number(document.querySelector('.ambient-field')?.dataset.renderedFrames) > 1, waitPage);
    if (scrollTop) await page.evaluate(y => scrollTo({ top: y, behavior: 'instant' }), scrollTop);
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      for (const el of document.querySelectorAll('main, header, footer, .site-header, .vista, .music-player, .settings-panel')) el.style.visibility = 'hidden';
    });
    await page.waitForTimeout(240);
    const stats = await page.evaluate(() => {
      const canvas = document.querySelector('.ambient-field canvas');
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      let bright = 0;
      for (let i = 0; i < pixels.length; i += 16) {
        if (Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) * pixels[i + 3] / 255 > 32) bright++;
      }
      return { ...window.__cosmosDebug.getStats(), darkFraction: Number((1 - bright / (pixels.length / 16)).toFixed(4)) };
    });
    await page.screenshot({ path: join(outDir, file) });
    return stats;
  };

  results.skyHome = await captureSceneOnly('/', 'home', 900, 'sky-home-gas-giant.png');
  results.skyAbout = await captureSceneOnly('/about.html', 'about', 0, 'sky-about-moon.png');
  results.skyExperience = await captureSceneOnly('/experience.html', 'experience', 0, 'sky-experience-constellations.png');
  results.skyCredentials = await captureSceneOnly('/credentials.html', 'credentials', 560, 'sky-credentials-rocky-remnant.png');
  results.skyProjects = await captureSceneOnly('/projects.html', 'projects', 0, 'sky-projects-icy-galaxy.png');
  results.skyBlog = await captureSceneOnly('/blog.html', 'blog', 0, 'sky-blog-nebula.png');
  results.skyVoid = await captureSceneOnly('/404.html', 'lost', 0, 'sky-404-void.png');
  assert.equal(results.skyVoid.scene, 'uncharted-void', '404 page should render dedicated uncharted-void scene');

  for (const [k, s] of Object.entries(results)) {
    if (s.darkFraction !== undefined) {
      assert.ok(s.darkFraction > 0.85, `${k} sky should stay predominantly dark (got ${s.darkFraction})`);
    }
  }

  // 3. Render & capture ALL 12 rare celestial phenomena / easter eggs (solar & lunar eclipse + sunrise + ancient-probe).
  await page.goto(base + '/about.html');
  await page.waitForFunction(() => document.querySelector('.ambient-field')?.dataset.page === 'about' && window.__cosmosDebug);
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('main, header, footer, .site-header, .vista, .music-player, .settings-panel')) el.style.visibility = 'hidden';
  });
  const previews = [
    ['shooting-star', 0.55, 0.4],
    ['comet', 0.45, 0.4],
    ['shower', 0.42, 0.35],
    ['transit', 0.46, 0.45],
    ['sunrise', 0.62, 0.45],
    ['aurora', 0.50, 0.37],
    ['eclipse', 0.38, 0.30], // solar diamond-ring
    ['eclipse', 0.50, 0.78], // lunar blood eclipse
    ['alignment', 0.50, 0.42],
    ['pulsar', 0.50, 0.52],
    ['supernova', 0.48, 0.5],
    ['black-hole-lens', 0.50, 0.48],
    ['ancient-probe', 0.45, 0.5],
  ];
  for (const [name, progress, seed] of previews) {
    const label = name === 'eclipse' ? (seed > 0.58 ? 'eclipse-lunar' : 'eclipse-solar') : name;
    await page.evaluate(({ name, progress, seed }) => window.__cosmosDebug.previewEvent(name, progress, seed), { name, progress, seed });
    await page.waitForTimeout(80);
    await page.screenshot({ path: join(outDir, `event-${label}.png`) });
  }
  await page.evaluate(() => window.__cosmosDebug.previewEvent(null));

  // 4. Mobile 390x844 view.
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
  await mobile.route('**/api/**', route => route.fulfill({ json: { available: false, recorded: false, trackingDisabled: true } }));
  mobile.on('pageerror', error => errors.push(error.message));
  await mobile.goto(base + '/');
  await mobile.waitForFunction(() => Number(document.querySelector('.ambient-field')?.dataset.renderedFrames) > 1);
  await mobile.waitForTimeout(300);
  await mobile.screenshot({ path: join(outDir, 'mobile-home.png') });
  await mobile.goto(base + '/projects.html');
  await mobile.waitForFunction(() => Number(document.querySelector('.ambient-field')?.dataset.renderedFrames) > 1);
  await mobile.waitForTimeout(300);
  await mobile.screenshot({ path: join(outDir, 'mobile-projects.png') });
  await mobile.close();

  // 5. Forced Canvas2D fallback when WebGL is completely unavailable.
  const fallback = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'no-preference' });
  await fallback.route('**/api/**', route => route.fulfill({ json: { available: false, recorded: false, trackingDisabled: true } }));
  await fallback.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === 'webgl2' || type === 'webgl' || type === 'experimental-webgl') return null;
      return orig.call(this, type, ...args);
    };
  });
  fallback.on('pageerror', error => errors.push(error.message));
  await fallback.goto(base + '/experience.html');
  await fallback.waitForFunction(() => Number(document.querySelector('.ambient-field')?.dataset.renderedFrames) > 1 && window.__cosmosDebug);
  const fbStats = await fallback.evaluate(() => window.__cosmosDebug.getStats());
  assert.equal(fbStats.engine, 'canvas2d', 'must fall back cleanly to canvas2d when WebGL is unavailable');
  results.fallback = fbStats;
  await fallback.screenshot({ path: join(outDir, 'fallback-canvas2d-experience.png') });
  await fallback.close();

  assert.deepEqual(errors, [], `page errors: ${errors.join('; ')}`);
  assert.deepEqual(consoleErrors, [], `console errors: ${consoleErrors.join('; ')}`);
  console.log(JSON.stringify({ result: 'passed', outDir, results, errors, consoleErrors }, null, 2));
} finally {
  await browser.close();
}
