// Streamlined single-column SC-401 Study Guide reader.
// Focused purely on high-signal exam notes, comparison tables, and quick review.

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function renderList(items, ordered = false) {
  const list = el(ordered ? 'ol' : 'ul', ordered ? 'sg-ordered-list' : 'sg-bullet-list');
  for (const item of items) list.append(el('li', '', item));
  return list;
}

function renderTable(table) {
  const card = el('section', 'sg-table-card');
  card.append(el('h4', 'sg-table-title', table.title));
  const scroller = el('div', 'sg-table-scroll');
  const tbl = el('table', 'sg-table');

  if (Array.isArray(table.headers) && table.headers.length) {
    const thead = document.createElement('thead');
    const tr = document.createElement('tr');
    for (const h of table.headers) tr.append(el('th', '', h));
    thead.append(tr);
    tbl.append(thead);
  }

  if (Array.isArray(table.rows) && table.rows.length) {
    const tbody = document.createElement('tbody');
    for (const row of table.rows) {
      const tr = document.createElement('tr');
      row.forEach((cell, idx) => {
        tr.append(el(idx === 0 ? 'th' : 'td', idx === 0 ? 'sg-table-rowhead' : '', cell));
      });
      tbody.append(tr);
    }
    tbl.append(tbody);
  }

  scroller.append(tbl);
  card.append(scroller);
  return card;
}

export async function mountStudyGuideReader(container, dataUrl, { lifecycle, onPractice } = {}) {
  if (!container) return;
  const on = lifecycle ? lifecycle.on : (target, type, fn, opts) => target.addEventListener(type, fn, opts);

  const response = await fetch(dataUrl, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Unable to load study guide data (${response.status})`);
  const guide = await response.json();
  if (lifecycle && !lifecycle.active) return;

  const chapters = Array.isArray(guide.chapters) ? guide.chapters : [];
  const allTables = chapters.flatMap(ch => (ch.tables || []).map(t => ({ ...t, chapterNumber: ch.number, chapterTitle: ch.title })));
  const quickReview = Array.isArray(guide.quickReview) ? guide.quickReview : [];

  let mode = 'chapters'; // 'chapters' | 'tables' | 'review'
  let activeChapterId = chapters[0]?.id || '';

  const shell = el('div', 'sg-shell sg-simple');

  // Simple centered view switcher — no categories, search, bookmarks, or progress bars.
  const modeBar = el('div', 'sg-mode-bar sg-simple-modes');
  modeBar.setAttribute('role', 'tablist');
  modeBar.setAttribute('aria-label', 'Study Guide Views');

  const modes = [
    { id: 'chapters', label: 'Chapters' },
    { id: 'tables', label: 'Comparison Tables' },
    { id: 'review', label: 'Last-Minute Review' },
  ];
  const modeButtons = new Map();
  for (const m of modes) {
    const btn = el('button', 'sg-mode-btn', m.label);
    btn.type = 'button';
    btn.setAttribute('role', 'tab');
    btn.dataset.mode = m.id;
    on(btn, 'click', () => {
      mode = m.id;
      renderAll();
    });
    modeBar.append(btn);
    modeButtons.set(m.id, btn);
  }

  // Compact horizontal chapter selector bar.
  const chapterNav = el('nav', 'sg-chapter-strip');
  chapterNav.setAttribute('aria-label', 'Study Guide Chapters');

  const mainPane = el('div', 'sg-main sg-simple-main');
  shell.append(modeBar, chapterNav, mainPane);
  container.replaceChildren(shell);

  function renderModeButtons() {
    for (const [id, btn] of modeButtons) {
      const active = id === mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }
  }

  function renderChapterStrip() {
    chapterNav.hidden = mode !== 'chapters';
    if (mode !== 'chapters') return;
    chapterNav.replaceChildren();
    for (const ch of chapters) {
      const active = ch.id === activeChapterId;
      const btn = el('button', `sg-chapter-pill${active ? ' is-active' : ''}`);
      btn.type = 'button';
      btn.setAttribute('aria-current', active ? 'true' : 'false');
      btn.append(el('span', 'sg-pill-num', ch.number), document.createTextNode(` ${ch.title}`));
      on(btn, 'click', () => {
        activeChapterId = ch.id;
        renderAll();
      });
      chapterNav.append(btn);
    }
  }

  function buildTopicArticle(topic) {
    const card = el('article', 'sg-topic-card sg-topic-simple');
    card.id = `sg-topic-${topic.id}`;
    card.append(el('h3', 'sg-simple-topic-title', topic.title));

    const addProse = (label, text) => {
      if (!text) return;
      const box = el('div', 'sg-prose-block');
      box.append(el('h4', 'sg-edu-label', label), el('p', 'sg-edu-text', text));
      card.append(box);
    };

    const addList = (label, items, ordered = false) => {
      if (!Array.isArray(items) || !items.length) return;
      const box = el('div', 'sg-prose-block');
      box.append(el('h4', 'sg-edu-label', label), renderList(items, ordered));
      card.append(box);
    };

    addProse('Definition', topic.definition);
    addProse('How it works', topic.howItWorks);
    addList('Configuration steps', topic.steps, true);
    addList('Common mistakes', topic.commonMistakes);
    addList('Key distinctions', topic.examDistinctions);

    return card;
  }

  function renderChapterView() {
    mainPane.replaceChildren();
    const chIndex = Math.max(0, chapters.findIndex(c => c.id === activeChapterId));
    const chapter = chapters[chIndex];
    if (!chapter) return;

    const chHead = el('header', 'sg-chapter-header sg-simple-header');
    chHead.append(
      el('div', 'sg-chapter-num', `CHAPTER ${chapter.number} OF ${String(chapters.length).padStart(2, '0')}`),
      el('h3', 'sg-chapter-title', chapter.title),
      el('p', 'sg-chapter-summary', chapter.summary),
    );
    mainPane.append(chHead);

    for (const topic of chapter.topics || []) {
      mainPane.append(buildTopicArticle(topic));
    }

    if (Array.isArray(chapter.tables) && chapter.tables.length) {
      for (const table of chapter.tables) mainPane.append(renderTable(table));
    }

    if (Array.isArray(chapter.docs) && chapter.docs.length) {
      const docsCard = el('section', 'sg-docs-card');
      docsCard.append(el('h4', '', 'Official Microsoft Learn'));
      const docLinks = el('div', 'sg-doc-links-grid');
      for (const doc of chapter.docs) {
        const a = el('a', 'sg-doc-pill', doc.label);
        a.href = doc.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.append(el('span', '', ' ↗'));
        docLinks.append(a);
      }
      docsCard.append(docLinks);
      mainPane.append(docsCard);
    }

    const practiceSet = {
      'purview-fundamentals': 'Roles & Case Study',
      'information-protection': 'Information Protection',
      'data-loss-prevention': 'DLP',
      'data-lifecycle-retention': 'Retention',
      'insider-risk-management': 'Insider Risk & AI',
      'auditing-investigations': 'Auditing & eDiscovery',
      'ai-security-copilot': 'Insider Risk & AI',
      'related-security-services': 'Roles & Case Study',
    }[chapter.id];
    if (practiceSet && onPractice) {
      const bridge = el('button', 'sg-practice-link');
      bridge.type = 'button';
      bridge.append(el('span', '', 'Practice this topic →'), el('small', '', practiceSet));
      on(bridge, 'click', () => onPractice(practiceSet));
      mainPane.append(bridge);
    }

    const pager = el('nav', 'sg-chapter-pager');
    pager.setAttribute('aria-label', 'Chapter Navigation');
    const prevCh = chIndex > 0 ? chapters[chIndex - 1] : null;
    const nextCh = chIndex < chapters.length - 1 ? chapters[chIndex + 1] : null;

    if (prevCh) {
      const prevBtn = el('button', 'sg-pager-btn is-prev');
      prevBtn.type = 'button';
      prevBtn.append(el('small', '', '← PREVIOUS'), el('span', '', `${prevCh.number}. ${prevCh.title}`));
      on(prevBtn, 'click', () => {
        activeChapterId = prevCh.id;
        renderAll();
        container.scrollIntoView({ block: 'start' });
      });
      pager.append(prevBtn);
    } else {
      pager.append(el('span'));
    }

    if (nextCh) {
      const nextBtn = el('button', 'sg-pager-btn is-next');
      nextBtn.type = 'button';
      nextBtn.append(el('small', '', 'NEXT →'), el('span', '', `${nextCh.number}. ${nextCh.title}`));
      on(nextBtn, 'click', () => {
        activeChapterId = nextCh.id;
        renderAll();
        container.scrollIntoView({ block: 'start' });
      });
      pager.append(nextBtn);
    }

    mainPane.append(pager);
  }

  function renderTablesView() {
    mainPane.replaceChildren();
    const head = el('header', 'sg-chapter-header sg-simple-header');
    head.append(
      el('h3', 'sg-chapter-title', 'Comparison Tables'),
      el('p', 'sg-chapter-summary', 'Key SC-401 distinctions side by side.'),
    );
    mainPane.append(head);

    for (const table of allTables) {
      const wrap = el('div', 'sg-table-group');
      wrap.append(el('div', 'sg-table-chapter-ref', `Chapter ${table.chapterNumber} · ${table.chapterTitle}`), renderTable(table));
      mainPane.append(wrap);
    }
  }

  function renderQuickReviewView() {
    mainPane.replaceChildren();
    const head = el('header', 'sg-chapter-header sg-simple-header');
    head.append(
      el('h3', 'sg-chapter-title', 'Last-Minute Review'),
      el('p', 'sg-chapter-summary', 'Precedence orders, limits, least-privilege roles, and cmdlets.'),
    );
    mainPane.append(head);

    const grid = el('div', 'sg-review-grid');
    for (const block of quickReview) {
      const card = el('section', 'sg-review-card');
      card.append(el('h4', '', block.heading), renderList(block.points || []));
      grid.append(card);
    }
    mainPane.append(grid);
  }

  function renderAll() {
    renderModeButtons();
    renderChapterStrip();
    if (mode === 'tables') renderTablesView();
    else if (mode === 'review') renderQuickReviewView();
    else renderChapterView();
  }

  renderAll();
}
