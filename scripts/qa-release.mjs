import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';

const base = process.env.PORTFOLIO_QA_URL || 'http://127.0.0.1:4173';
const executablePath = process.env.CHROME_PATH || join(process.env.LOCALAPPDATA || '', 'ms-playwright/chromium-1243/chrome-win64/chrome.exe');
const browser = await chromium.launch({ ...(existsSync(executablePath) ? { executablePath } : { channel: 'chrome' }), args: ['--enable-unsafe-swiftshader'] });
const errors = [];
try {
  const page = await browser.newPage({viewport: {width: 1440, height: 900}, reducedMotion: 'reduce'});
  page.setDefaultTimeout(9500);
  page.on('pageerror', e => errors.push(e.message));
  // This smoke test can run against either host without writing analytics, chat, or the system clipboard.
  await page.route('**/api/**', route => route.fulfill({status:503, json:{}}));
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: {async writeText(value) {window.copied = value;}},
  }));
  const ready = () => page.waitForFunction(() => document.documentElement.dataset.navigationState === 'idle');
  const go = async path => {await page.goto(base + path); await ready();};
  const reload = async () => {await page.reload(); await ready();};
  const click = selector => page.locator(selector).click();
  const button = name => page.getByRole('button', {name, exact:true}).click();
  await go('/');
  const version = await page.locator('html').getAttribute('data-build-version');
  await expect(page.locator('#universe')).toBeHidden();
  await click('.atlas-link');
  const proofs = page.locator('.proof-links .credential-proof');
  await expect(proofs).toHaveCount(6);
  const titles = new Set();
  for (const proof of await proofs.all()) {
    await proof.click();
    await expect(page.locator('#certificate-dialog')).toBeVisible();
    titles.add(await page.locator('#certificate-dialog-title').innerText());
    await page.keyboard.press('Escape');
  }
  assert.equal(titles.size, 6);
  for (const section of ['.hero-socials', '.footer-socials']) {
    await page.evaluate(() => {window.copied = null;});
    await click(section + ' .copy-email');
    await expect(page.locator('#toast.show')).toHaveText('Email copied.');
    assert.equal(await page.evaluate(() => window.copied), 'evan.bartkowski@icloud.com');
  }
  await click('.latest-guide');
  await page.waitForURL('**/blog/microsoft-information-security-administrator.html');
  await ready();
  await expect(page.locator('main')).toBeFocused();
  await click('.header-actions .chat-launch');
  await expect(page.locator('#chat-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await click('.header-actions .terminal-launch');
  await page.locator('#terminal-input').fill('stargaze');
  await page.locator('#terminal-input').press('Enter');
  await expect(page.locator('.terminal-distinction')).toHaveText('Stargazer');
  await page.keyboard.press('Escape');
  await page.setViewportSize({width: 375,height:812});
  await expect(page.locator('.sg-sidebar')).not.toHaveAttribute('open');
  await page.locator('.sg-topic-actions button', {hasText:'Mark Studied'}).first().click();
  await expect(page.locator('.sg-toc-count').first()).toHaveText('1/2');
  const topics = ['Roles','Sensitive Info Types','DLP','Retention','Case Study','Auditing','Compliance','Endpoint DLP'];
  for (const [index,topic] of topics.entries()) {
    await click('.sg-drawer-label');
    await page.locator('.sg-toc-chapter-btn').nth(index).click();
    await expect(page.locator('.sg-sidebar')).not.toHaveAttribute('open');
    await click('.sg-practice-link');
    await expect(page.locator('.quiz-topic-btn.active')).toHaveAttribute('data-quiz-topic', topic);
    await expect(page.locator('#practice')).toBeFocused();
    assert.equal(await page.locator('.skip-link').evaluate(node=>getComputedStyle(node).clipPath), 'inset(50%)');
  }
  await click('[data-quiz-topic="all"]');
  await page.locator('.quiz-yn-btn').first().click();
  await reload();
  await expect(page.locator('.terminal-distinction')).toHaveText('Stargazer');
  await expect(page.locator('.quiz-yn-btn').first()).toHaveAttribute('aria-pressed','true');
  await click('[data-quiz-topic="Auditing"]');
  await page.locator('.quiz-option',{hasText:'No'}).click();
  await button('Check Answer');
  await button('Next →');
  await reload();
  await expect(page.locator('#quiz-progress-text')).toHaveText('Question 2 of 3');
  await expect(page.locator('.quiz-nav-pill.is-incorrect')).toHaveCount(1);
  await button('Next →');
  await button('View Final Score →');
  await reload();
  await button('Retry Incorrect Questions');
  await reload();
  await expect(page.locator('#quiz-progress-text')).toHaveText('Question 1 of 1');
  await expect(page.locator('.quiz-badge-id')).toContainText('#50');
  await page.locator('.quiz-option',{hasText:'Yes'}).click();
  await button('Check Answer');
  await button('View Final Score →');
  await expect(page.locator('.quiz-results-score')).toHaveText('1 / 1 Correct');
  await expect(page.getByText('Retry Incorrect Questions')).toHaveCount(0);
  await click('[data-quiz-topic="all"]');
  await expect(page.locator('.quiz-yn-btn').first()).toHaveAttribute('aria-pressed','true');
  await click('#quiz-reset');
  await reload();
  await expect(page.locator('#quiz-score-pill')).toHaveText('0 Correct · 0 / 32 Checked');
  await go('/projects.html');
  for (const filter of ['live','wip','all']) {
    await click('[data-filter="' + filter + '"]');
    await expect(page.locator('.project-card:not([hidden])')).toHaveCount(filter==='all'?8:3);
  }
  for (const title of await page.locator('.project-title-row [data-project]').all()) {
    await title.click();
    await expect(page.locator('#project-dialog .project-highlights li')).toHaveCount(2);
    await page.keyboard.press('Escape');
  }
  await go('/blog.html');
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip-link')).toBeFocused();
  await expect(page.locator('.skip-link')).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.locator('.skip-link')).not.toBeFocused();
  await click('.header-actions .chat-launch');
  await expect(page.locator('#chat-dialog')).toBeVisible();
  assert.deepEqual(errors, []);
  console.log('Portfolio release checks passed', base, version);
} finally {
  await browser.close();
}
