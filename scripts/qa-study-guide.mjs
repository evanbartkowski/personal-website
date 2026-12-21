import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const base = process.env.PORTFOLIO_QA_URL || 'http://127.0.0.1:4173';
const executablePath = process.env.CHROME_PATH || join(process.env.LOCALAPPDATA, 'ms-playwright/chromium-1243/chrome-win64/chrome.exe');
const browser = await chromium.launch({ ...(existsSync(executablePath) ? { executablePath } : { channel: 'chrome' }), headless: true, args: ['--enable-unsafe-swiftshader'] });
const errors = [];

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  page.on('pageerror', err => errors.push(err.message));

  // Verify compact Blog page with no category filters and 1 featured entry
  await page.goto(`${base}/blog.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.navigationState === 'idle');
  assert.equal(await page.locator('.blog-filters, #post-count, .blog-hero').count(), 0);
  assert.equal(await page.locator('#blog-posts .blog-card').count(), 1);
  assert.equal(await page.locator('#blog-posts h2 a').textContent(), 'Microsoft Certified: Information Security Administrator Associate');
  const cardHeight = await page.locator('#blog-posts .blog-card').evaluate(el => el.getBoundingClientRect().height);
  assert.ok(cardHeight <= 140, `Expected compact blog card <=140px tall, got ${cardHeight}`);
  await page.screenshot({ path: '.artifacts/blog-compact-desktop.png' });

  // Navigate to SC-401 3-tab study hub
  await page.locator('#blog-posts h2 a').click();
  await page.waitForURL('**/blog/microsoft-information-security-administrator.html');
  await page.waitForFunction(() => document.documentElement.dataset.navigationState === 'idle');

  // Default tab is Overview
  assert.equal(await page.locator('#tab-overview').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('#overview').isVisible(), true);
  assert.equal(await page.locator('#study').isVisible(), false);
  assert.equal(await page.locator('#practice').isVisible(), false);
  const udemyHref = await page.locator('.study-inline-link[href*="udemy.com"]').getAttribute('href');
  assert.equal(udemyHref, 'https://www.udemy.com/course/sc-400-course-microsoft-information-protection-administrator/');
  await page.screenshot({ path: '.artifacts/sc401-overview-desktop.png', fullPage: true });

  // Switch to Study Guide tab
  await page.locator('#tab-study').click();
  await page.locator('.sg-shell').waitFor();
  assert.equal(await page.locator('#study').isVisible(), true);
  assert.equal(await page.locator('#overview').isVisible(), false);
  assert.equal(await page.locator('#study .quiz-card, #study .study-card-toggle').count(), 0);
  assert.equal(await page.locator('.sg-toc-group').count(), 8);

  // Test Study Guide interactive controls
  await page.locator('.sg-toc-head .sg-search-input').fill('Preservation');
  assert.ok(await page.locator('.sg-toc-topic-btn').count() >= 1);
  await page.locator('.sg-toc-head .sg-search-input').fill('');
  await page.locator('.sg-topic-actions button', { hasText: 'Bookmark' }).first().click();
  await page.locator('.sg-topic-actions button', { hasText: 'Mark Studied' }).first().click();
  assert.match(await page.locator('.sg-progress-label').textContent(), /1 of 15 topics studied/);
  await page.reload({ waitUntil: 'load' });
  await page.locator('.sg-shell').waitFor();
  assert.equal(await page.locator('#tab-study').getAttribute('aria-selected'), 'true');
  assert.match(await page.locator('.sg-progress-label').textContent(), /1 of 15 topics studied/);
  await page.getByRole('tab', { name: /Comparison Tables/ }).click();
  assert.equal(await page.locator('.sg-table-card').count(), 10);
  await page.getByRole('tab', { name: /Glossary/ }).click();
  await page.locator('.sg-glossary-controls .sg-search-input').fill('Preservation Lock');
  assert.equal(await page.locator('.sg-glossary-card').count(), 1);
  await page.getByRole('tab', { name: /Chapters/ }).click();
  await page.getByRole('button', { name: 'Reset Progress' }).click();
  await page.screenshot({ path: '.artifacts/sc401-study-desktop.png' });

  // Bridge from Study Guide chapter into Practice Questions tab
  await page.locator('.sg-practice-link').click();
  assert.equal(await page.locator('#tab-practice').getAttribute('aria-selected'), 'true');
  assert.equal(await page.locator('#practice').isVisible(), true);
  assert.equal(await page.locator('.quiz-topic-btn.active').getAttribute('data-quiz-topic'), 'Roles & Case Study');

  // Verify all 100 sequential questions (#1 - #100)
  await page.locator('.quiz-topic-btn', { hasText: 'All Topics' }).click();
  assert.equal(await page.locator('#quiz-progress-text').textContent(), 'Question 1 of 100');
  assert.equal(await page.locator('.quiz-nav-pill').count(), 100);
  assert.equal(await page.locator('.quiz-nav-pill').first().textContent(), '#1');
  assert.equal(await page.locator('.quiz-nav-pill').last().textContent(), '#100');

  // Answer Q1 multiple choice
  await page.locator('.quiz-option', { hasText: 'justification' }).click();
  await page.getByRole('button', { name: 'Check Answer' }).click();
  assert.match(await page.locator('.quiz-feedback-status').textContent(), /Correct Answer/);

  // Jump to multi-statement Yes/No Q15 (Teams meeting label)
  await page.locator('.quiz-nav-pill', { hasText: '#15' }).click();
  const stmtRows = page.locator('.quiz-statement-row');
  assert.equal(await stmtRows.count(), 3);
  await stmtRows.nth(0).getByRole('button', { name: 'Yes' }).click();
  await stmtRows.nth(1).getByRole('button', { name: 'No' }).click();
  await stmtRows.nth(2).getByRole('button', { name: 'Yes' }).click();
  await page.getByRole('button', { name: 'Check Answer' }).click();
  assert.match(await page.locator('.quiz-feedback-status').textContent(), /Correct Answer/);

  // Reset quiz cleanly
  await page.locator('#quiz-reset').click();
  assert.equal(await page.locator('#quiz-score-pill').textContent(), '0 Correct · 0 / 100 Checked');
  await page.screenshot({ path: '.artifacts/sc401-practice-desktop.png' });

  // Verify responsive widths across all 3 tabs
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const tab of ['#tab-overview', '#tab-study', '#tab-practice']) {
      await page.locator(tab).click();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `overflow at ${width}px on ${tab}`);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#tab-overview').click();
  await page.screenshot({ path: '.artifacts/sc401-mobile.png' });

  assert.deepEqual(errors, []);
  console.log('PASS: Compact Blog, SC-401 3-tab hub (Overview default, Study Guide, 100 sequential Practice Questions), cross-tab bridge, persistence, and responsive 320-1440px.');
} finally {
  await browser.close();
}
