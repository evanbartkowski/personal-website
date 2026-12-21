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

  // Verify Blog contains only one link for Microsoft Certified: Information Security Administrator Associate
  await page.goto(`${base}/blog.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.navigationState === 'idle');
  assert.equal(await page.locator('#blog-posts .blog-card').count(), 1);
  assert.equal(await page.locator('#blog-posts h2 a').textContent(), 'Microsoft Certified: Information Security Administrator Associate');
  assert.equal(await page.locator('#blog-empty').isVisible(), false);
  await page.screenshot({ path: '.artifacts/blog-single-entry.png' });

  // Navigate via click to the study guide page
  await page.locator('#blog-posts h2 a').click();
  await page.waitForURL('**/blog/microsoft-information-security-administrator.html');
  await page.waitForFunction(() => document.documentElement.dataset.navigationState === 'idle');

  // Verify 3 sections: Overview (Exam Playbook + Udemy link), Study, Practice Questions
  assert.equal(await page.locator('#overview h2').textContent(), 'Overview');
  assert.equal(await page.locator('.study-overview-card').count(), 2);
  assert.equal(await page.locator('.study-roadmap-step').count(), 3);
  const udemyHref = await page.locator('.study-inline-link[href*="udemy.com"]').getAttribute('href');
  assert.equal(udemyHref, 'https://www.udemy.com/course/sc-400-course-microsoft-information-protection-administrator/');
  assert.equal(await page.locator('#study h2').textContent(), 'Study');
  assert.equal(await page.locator('#practice h2').textContent(), 'Practice Questions');

  // Verify Study Guide (#study) features & zero flashcards/quizzes inside #study
  await page.locator('.sg-shell').waitFor();
  assert.equal(await page.locator('#study .quiz-card, #study .study-card-toggle').count(), 0);
  assert.match(await page.locator('.sg-reviewed-text').textContent(), /December 21, 2026/);
  assert.ok(await page.locator('.sg-toc-group').count() === 8);

  // Search TOC & collapse/expand
  await page.locator('.sg-toc-head .sg-search-input').fill('Preservation');
  assert.ok(await page.locator('.sg-toc-topic-btn').count() >= 1);
  await page.locator('.sg-toc-head .sg-search-input').fill('');
  await page.getByRole('button', { name: 'Collapse All' }).click();
  assert.equal(await page.locator('.sg-toc-topic-btn').count(), 0);
  await page.getByRole('button', { name: 'Expand All' }).click();
  assert.ok(await page.locator('.sg-toc-topic-btn').count() >= 10);

  // Bookmark & Mark Studied persistence across reload
  await page.locator('.sg-topic-actions button', { hasText: 'Bookmark' }).first().click();
  await page.locator('.sg-topic-actions button', { hasText: 'Mark Studied' }).first().click();
  assert.match(await page.locator('.sg-progress-label').textContent(), /1 of 15 topics studied/);
  assert.equal(await page.locator('.sg-bookmark-count').textContent(), '1 Bookmarked');
  await page.reload({ waitUntil: 'load' });
  await page.locator('.sg-shell').waitFor();
  assert.match(await page.locator('.sg-progress-label').textContent(), /1 of 15 topics studied/);
  assert.equal(await page.locator('.sg-bookmark-count').textContent(), '1 Bookmarked');

  // Expand Deep Dive & test Chapter Next/Prev navigation
  await page.locator('.sg-advanced-summary').first().click();
  assert.equal(await page.locator('.sg-advanced-body').first().isVisible(), true);
  await page.locator('.sg-pager-btn.is-next').click();
  assert.equal(await page.locator('.sg-chapter-title').textContent(), 'Information Protection');
  await page.locator('.sg-pager-btn.is-prev').click();
  assert.equal(await page.locator('.sg-chapter-title').textContent(), 'Microsoft Purview Fundamentals');

  // Check Comparison Tables (10), Glossary, and Quick Review modes
  await page.getByRole('tab', { name: /Comparison Tables/ }).click();
  assert.equal(await page.locator('.sg-table-card').count(), 10);
  await page.getByRole('tab', { name: /Glossary/ }).click();
  await page.locator('.sg-glossary-controls .sg-search-input').fill('Preservation Lock');
  assert.equal(await page.locator('.sg-glossary-card').count(), 1);
  await page.getByRole('tab', { name: /Last-Minute Review/ }).click();
  assert.equal(await page.locator('.sg-review-card').count(), 4);
  await page.getByRole('tab', { name: /Chapters/ }).click();
  await page.getByRole('button', { name: 'Reset Progress' }).click();
  assert.match(await page.locator('.sg-progress-label').textContent(), /0 of 15 topics studied/);

  // Verify Practice Questions progress and Q56 multi-statement Yes/No
  await page.locator('#quiz-progress-text').waitFor();
  assert.equal(await page.locator('#quiz-progress-text').textContent(), 'Question 1 of 32');
  assert.match(await page.locator('.quiz-badge-id').textContent(), /#56/);

  const stmtRows = page.locator('.quiz-statement-row');
  assert.equal(await stmtRows.count(), 3);
  await stmtRows.nth(0).getByRole('button', { name: 'Yes' }).click();
  await stmtRows.nth(1).getByRole('button', { name: 'Yes' }).click();
  await stmtRows.nth(2).getByRole('button', { name: 'No' }).click();
  await page.getByRole('button', { name: 'Check Answer' }).click();
  assert.match(await page.locator('.quiz-feedback-status').textContent(), /Correct Answer/);
  assert.match(await page.locator('.quiz-feedback-explanation').textContent(), /Longest retention \(4 years\)/);

  // Next -> Q49 -> Q46 (Letter B)
  await page.getByRole('button', { name: 'Next →' }).click();
  assert.equal(await page.locator('#quiz-progress-text').textContent(), 'Question 2 of 32');
  await page.getByRole('button', { name: 'Next →' }).click();
  assert.equal(await page.locator('#quiz-progress-text').textContent(), 'Question 3 of 32');
  assert.match(await page.locator('.quiz-badge-id').textContent(), /#46/);
  await page.locator('.quiz-option', { hasText: 'Edit the policy, remove all the actions' }).click();
  await page.getByRole('button', { name: 'Check Answer' }).click();
  assert.match(await page.locator('.quiz-feedback-status').textContent(), /Correct Answer/);

  // Filter by Endpoint DLP (Q44, Q42, Q41, Q38 multi-select partial, Q53, Q54, Q55)
  await page.locator('.quiz-topic-btn', { hasText: 'Endpoint DLP' }).click();
  assert.equal(await page.locator('#quiz-progress-text').textContent(), 'Question 1 of 7');
  await page.locator('.quiz-option', { hasText: 'All of the above' }).click();
  await page.getByRole('button', { name: 'Check Answer' }).click();
  assert.match(await page.locator('.quiz-feedback-status').textContent(), /Correct Answer/);

  // Jump to Q38 multi-select partial
  await page.locator('.quiz-nav-pill', { hasText: '#38' }).click();
  assert.equal(await page.locator('#quiz-card .quiz-badge-partial').isVisible(), true);
  await page.locator('.quiz-option', { hasText: 'unallowed browsers' }).click();
  await page.locator('.quiz-option', { hasText: 'file path exclusions' }).click();
  await page.getByRole('button', { name: 'Check Answer' }).click();
  assert.match(await page.locator('.quiz-feedback-status').textContent(), /Correct Answer/);

  // Filter by Auditing (Q50, Q51, Q52)
  await page.locator('.quiz-topic-btn', { hasText: 'Auditing' }).click();
  assert.equal(await page.locator('#quiz-progress-text').textContent(), 'Question 1 of 3');
  await page.locator('.quiz-option', { hasText: 'Yes' }).click();
  await page.getByRole('button', { name: 'Check Answer' }).click();
  assert.match(await page.locator('.quiz-feedback-status').textContent(), /Correct Answer/);
  await page.getByRole('button', { name: 'Next →' }).click();
  await page.getByRole('button', { name: 'Next →' }).click();
  await page.getByRole('button', { name: 'View Final Score →' }).click();
  await page.locator('#quiz-results:not([hidden])').waitFor();
  assert.match(await page.locator('.quiz-results-score').textContent(), /1 \/ 3 Correct/);

  // Reset Quiz & verify clean state across All Topics
  await page.locator('#quiz-reset').click();
  await page.locator('.quiz-topic-btn', { hasText: 'All Topics' }).click();
  assert.equal(await page.locator('#quiz-progress-text').textContent(), 'Question 1 of 32');
  assert.equal(await page.locator('#quiz-score-pill').textContent(), '0 Correct · 0 / 32 Checked');

  await page.screenshot({ path: '.artifacts/study-guide-desktop.png', fullPage: true });

  // Mobile overflow check at 320px and 390px
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `overflow at ${width}px`);
  }
  await page.screenshot({ path: '.artifacts/study-guide-mobile.png' });

  assert.deepEqual(errors, []);
  console.log('PASS: Blog single link -> Overview (blank) / Study (grouped) / Practice Questions (MC, Yes/No statements, single Yes/No, filter, reset, final score, responsive 320-1440px).');
} finally {
  await browser.close();
}
