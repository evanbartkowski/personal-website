function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function readStoredSet(key) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

function writeStoredSet(key, set) {
  try {
    window.localStorage.setItem(key, JSON.stringify([...set]));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function renderList(items, ordered = false) {
  const list = el(ordered ? 'ol' : 'ul', ordered ? 'sg-ordered-list' : 'sg-bullet-list');
  for (const item of items) {
    list.append(el('li', '', item));
  }
  return list;
}

function renderDiagram(diagram) {
  if (!diagram || !Array.isArray(diagram.nodes) || !diagram.nodes.length) return null;
  const wrap = el('section', 'sg-diagram-card');
  wrap.setAttribute('aria-label', diagram.title || 'Architecture Diagram');
  const head = el('div', 'sg-subpanel-head');
  head.append(el('span', 'sg-subpanel-tag', 'WORKFLOW DIAGRAM'), el('h4', '', diagram.title));
  wrap.append(head);

  const flow = el('div', 'sg-diagram-flow');
  diagram.nodes.forEach((node, idx) => {
    const box = el('div', 'sg-diagram-node');
    box.append(el('strong', 'sg-diagram-label', node.label), el('span', 'sg-diagram-detail', node.detail));
    flow.append(box);
    if (idx < diagram.nodes.length - 1) {
      const arrow = el('span', 'sg-diagram-arrow', '→');
      arrow.setAttribute('aria-hidden', 'true');
      flow.append(arrow);
    }
  });
  wrap.append(flow);
  return wrap;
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

export async function mountStudyGuideReader(container, dataUrl, { lifecycle, onPractice, storagePrefix = 'evan-study' } = {}) {
  if (!container) return;
  const on = lifecycle ? lifecycle.on : (target, type, fn, opts) => target.addEventListener(type, fn, opts);

  const response = await fetch(dataUrl, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Unable to load study guide data (${response.status})`);
  const guide = await response.json();
  if (lifecycle && !lifecycle.active) return;

  const chapters = Array.isArray(guide.chapters) ? guide.chapters : [];
  const allTopics = chapters.flatMap(ch => (ch.topics || []).map(t => ({ ...t, chapterId: ch.id, chapterTitle: ch.title, chapterNumber: ch.number })));
  const allTables = chapters.flatMap(ch => (ch.tables || []).map(t => ({ ...t, chapterNumber: ch.number, chapterTitle: ch.title })));
  const glossary = Array.isArray(guide.glossary) ? guide.glossary : [];
  const quickReview = Array.isArray(guide.quickReview) ? guide.quickReview : [];

  const readKey = `${storagePrefix}-${guide.id || 'guide'}-read-v1`;
  const bookmarkKey = `${storagePrefix}-${guide.id || 'guide'}-bookmarks-v1`;
  const readSet = readStoredSet(readKey);
  const bookmarkSet = readStoredSet(bookmarkKey);

  let mode = 'chapters'; // 'chapters' | 'tables' | 'glossary' | 'review'
  let activeChapterId = chapters[0]?.id || '';
  let activeTopicId = '';
  let tocQuery = '';
  let glossaryQuery = '';
  let glossaryCategory = 'all';
  let bookmarksOnly = false;
  const collapsedChapters = new Set();

  const shell = el('div', 'sg-shell');

  // Top Meta + Official Documentation & Progress Bar
  const topBanner = el('div', 'sg-top-banner');
  const metaLeft = el('div', 'sg-meta-info');
  metaLeft.append(
    el('span', 'sg-exam-pill', `${guide.examCode || 'SC-401'} STUDY GUIDE`),
    el('span', 'sg-reviewed-text', `Last Reviewed: ${guide.lastReviewed || 'December 21, 2026'}`),
  );
  if (Array.isArray(guide.officialLinks) && guide.officialLinks.length) {
    const docsRow = el('div', 'sg-top-docs');
    for (const link of guide.officialLinks) {
      const a = el('a', 'sg-doc-link', link.label);
      a.href = link.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.append(el('span', '', ' ↗'));
      docsRow.append(a);
    }
    metaLeft.append(docsRow);
  }

  const progressBox = el('div', 'sg-progress-box');
  const progressHead = el('div', 'sg-progress-head');
  const progressLabel = el('span', 'sg-progress-label');
  const bookmarkBadge = el('span', 'sg-bookmark-count');
  progressHead.append(progressLabel, bookmarkBadge);
  const progressTrack = el('div', 'sg-progress-track');
  const progressFill = el('div', 'sg-progress-fill');
  progressTrack.append(progressFill);
  progressBox.append(progressHead, progressTrack);
  topBanner.append(metaLeft, progressBox);

  // Mode Tabs Bar
  const modeBar = el('div', 'sg-mode-bar');
  modeBar.setAttribute('role', 'tablist');
  modeBar.setAttribute('aria-label', 'Study Guide Views');

  const modes = [
    { id: 'chapters', label: `Chapters (${chapters.length})` },
    { id: 'tables', label: `Comparison Tables (${allTables.length})` },
    { id: 'glossary', label: `Glossary (${glossary.length})` },
    { id: 'review', label: `Last-Minute Review (${quickReview.length})` },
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

  // Workspace Split: Sidebar TOC + Main Content
  const workspace = el('div', 'sg-workspace');
  const sidebar = el('details', 'sg-sidebar');
  const narrow = matchMedia('(max-width: 980px)');
  sidebar.open = !narrow.matches;
  on(narrow, 'change', () => { sidebar.open = !narrow.matches; });
  const drawerLabel = el('summary', 'sg-drawer-label', 'Contents, search & bookmarks');
  sidebar.append(drawerLabel);
  sidebar.setAttribute('aria-label', 'Table of Contents');

  const tocHeader = el('div', 'sg-toc-head');
  const tocSearch = document.createElement('input');
  tocSearch.type = 'search';
  tocSearch.className = 'sg-search-input';
  tocSearch.placeholder = 'Search chapters or topics...';
  tocSearch.setAttribute('aria-label', 'Search study guide table of contents');

  const tocTools = el('div', 'sg-toc-tools');
  const bookmarkFilterBtn = el('button', 'sg-tool-btn', 'Bookmarks Only');
  bookmarkFilterBtn.type = 'button';
  bookmarkFilterBtn.setAttribute('aria-pressed', 'false');

  const collapseAllBtn = el('button', 'sg-tool-btn', 'Collapse All');
  collapseAllBtn.type = 'button';

  const resetProgressBtn = el('button', 'sg-tool-btn sg-tool-danger', 'Reset Progress');
  resetProgressBtn.type = 'button';

  tocTools.append(bookmarkFilterBtn, collapseAllBtn, resetProgressBtn);
  tocHeader.append(el('span', 'sg-toc-kicker', 'TABLE OF CONTENTS'), tocSearch, tocTools);

  const tocList = el('nav', 'sg-toc-nav');
  tocList.setAttribute('aria-label', 'Study Guide Chapters');
  sidebar.append(tocHeader, tocList);

  const mainPane = el('div', 'sg-main');
  workspace.append(sidebar, mainPane);

  shell.append(topBanner, modeBar, workspace);
  container.replaceChildren(shell);

  on(tocSearch, 'input', () => {
    tocQuery = tocSearch.value.trim().toLowerCase();
    renderToc();
  });

  on(bookmarkFilterBtn, 'click', () => {
    bookmarksOnly = !bookmarksOnly;
    bookmarkFilterBtn.classList.toggle('is-active', bookmarksOnly);
    bookmarkFilterBtn.setAttribute('aria-pressed', String(bookmarksOnly));
    renderToc();
    if (mode === 'chapters') renderChapterView();
  });

  on(collapseAllBtn, 'click', () => {
    if (collapsedChapters.size === chapters.length) {
      collapsedChapters.clear();
      collapseAllBtn.textContent = 'Collapse All';
    } else {
      chapters.forEach(c => collapsedChapters.add(c.id));
      collapseAllBtn.textContent = 'Expand All';
    }
    renderToc();
  });

  on(resetProgressBtn, 'click', () => {
    readSet.clear();
    bookmarkSet.clear();
    writeStoredSet(readKey, readSet);
    writeStoredSet(bookmarkKey, bookmarkSet);
    renderProgress();
    renderToc();
    if (mode === 'chapters') renderChapterView();
  });

  function renderProgress() {
    const total = allTopics.length || 1;
    const completed = allTopics.filter(t => readSet.has(t.id)).length;
    const pct = Math.round((completed / total) * 100);
    progressLabel.textContent = `${completed} of ${total} topics studied (${pct}%)`;
    progressFill.style.width = `${pct}%`;
    bookmarkBadge.textContent = `${bookmarkSet.size} Bookmarked`;
  }

  function renderModeButtons() {
    for (const [id, btn] of modeButtons) {
      const active = id === mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }
  }

  function renderToc() {
    tocList.replaceChildren();
    let matchedCount = 0;

    for (const ch of chapters) {
      const chMatches = !tocQuery || ch.title.toLowerCase().includes(tocQuery) || ch.summary.toLowerCase().includes(tocQuery);
      const topics = (ch.topics || []).filter(t => {
        if (bookmarksOnly && !bookmarkSet.has(t.id)) return false;
        if (!tocQuery) return true;
        return (
          chMatches ||
          t.title.toLowerCase().includes(tocQuery) ||
          (t.definition && t.definition.toLowerCase().includes(tocQuery)) ||
          (Array.isArray(t.keyTerms) && t.keyTerms.some(k => k.toLowerCase().includes(tocQuery)))
        );
      });

      if (tocQuery && topics.length === 0 && (!chMatches || bookmarksOnly)) continue;
      if (bookmarksOnly && topics.length === 0) continue;

      matchedCount += topics.length;
      const isCollapsed = collapsedChapters.has(ch.id) && !tocQuery;
      const chGroup = el('div', 'sg-toc-group');
      if (ch.id === activeChapterId && mode === 'chapters') chGroup.classList.add('is-current');

      const chRow = el('div', 'sg-toc-chapter-row');
      const expandBtn = el('button', 'sg-toc-chevron', isCollapsed ? '▸' : '▾');
      expandBtn.type = 'button';
      expandBtn.setAttribute('aria-expanded', String(!isCollapsed));
      expandBtn.setAttribute('aria-label', `${isCollapsed ? 'Expand' : 'Collapse'} ${ch.title}`);
      on(expandBtn, 'click', () => {
        if (collapsedChapters.has(ch.id)) collapsedChapters.delete(ch.id);
        else collapsedChapters.add(ch.id);
        collapseAllBtn.textContent = collapsedChapters.size === chapters.length ? 'Expand All' : 'Collapse All';
        renderToc();
      });

      const chBtn = el('button', 'sg-toc-chapter-btn');
      chBtn.type = 'button';
      chBtn.append(
        el('span', 'sg-toc-num', ch.number),
        el('span', 'sg-toc-title', ch.title),
        el('span', 'sg-toc-count', ch.topics.filter(t => readSet.has(t.id)).length + '/' + ch.topics.length),
      );
      on(chBtn, 'click', () => {
        mode = 'chapters';
        activeChapterId = ch.id;
        activeTopicId = '';
        collapsedChapters.delete(ch.id);
        renderAll();
        if (narrow.matches) sidebar.open = false;
        mainPane.scrollIntoView({block: 'start'});
      });

      chRow.append(expandBtn, chBtn);
      chGroup.append(chRow);

      if (!isCollapsed && topics.length) {
        const subList = el('div', 'sg-toc-topics');
        for (const topic of topics) {
          const tBtn = el('button', 'sg-toc-topic-btn');
          tBtn.type = 'button';
          if (activeTopicId === topic.id && mode === 'chapters') tBtn.classList.add('is-active');

          const statusIcon = readSet.has(topic.id) ? '✓' : '·';
          const statusEl = el('span', `sg-toc-status ${readSet.has(topic.id) ? 'is-read' : ''}`, statusIcon);
          const titleEl = el('span', '', topic.title);
          tBtn.append(statusEl, titleEl);

          if (bookmarkSet.has(topic.id)) {
            tBtn.append(el('span', 'sg-toc-star', '★'));
          }

          on(tBtn, 'click', () => {
            mode = 'chapters';
            activeChapterId = ch.id;
            activeTopicId = topic.id;
            renderAll();
            if (narrow.matches) sidebar.open = false;
            const target = document.getElementById(`sg-topic-${topic.id}`);
            if (target) target.scrollIntoView({ block: 'start' });
          });

          subList.append(tBtn);
        }
        chGroup.append(subList);
      }

      tocList.append(chGroup);
    }

    if (matchedCount === 0) {
      tocList.append(el('p', 'sg-toc-empty', bookmarksOnly ? 'No bookmarked topics match your filter.' : 'No chapters or topics match that search.'));
    }
  }

  function buildTopicArticle(topic) {
    const isRead = readSet.has(topic.id);
    const isBookmarked = bookmarkSet.has(topic.id);
    const card = el('article', `sg-topic-card ${isRead ? 'is-read' : ''}`);
    card.id = `sg-topic-${topic.id}`;

    const head = el('div', 'sg-topic-head');
    const titleWrap = el('div', 'sg-topic-title-wrap');
    titleWrap.append(el('h3', '', topic.title));

    const actions = el('div', 'sg-topic-actions');
    const bookmarkBtn = el('button', `sg-action-pill ${isBookmarked ? 'is-bookmarked' : ''}`, isBookmarked ? '★ Bookmarked' : '☆ Bookmark');
    bookmarkBtn.type = 'button';
    bookmarkBtn.setAttribute('aria-pressed', String(isBookmarked));
    on(bookmarkBtn, 'click', () => {
      if (bookmarkSet.has(topic.id)) bookmarkSet.delete(topic.id);
      else bookmarkSet.add(topic.id);
      writeStoredSet(bookmarkKey, bookmarkSet);
      renderProgress();
      renderToc();
      renderChapterView();
    });

    const readBtn = el('button', `sg-action-pill ${isRead ? 'is-completed' : ''}`, isRead ? '✓ Studied' : 'Mark Studied');
    readBtn.type = 'button';
    readBtn.setAttribute('aria-pressed', String(isRead));
    on(readBtn, 'click', () => {
      if (readSet.has(topic.id)) readSet.delete(topic.id);
      else readSet.add(topic.id);
      writeStoredSet(readKey, readSet);
      renderProgress();
      renderToc();
      renderChapterView();
    });

    actions.append(bookmarkBtn, readBtn);
    head.append(titleWrap, actions);
    card.append(head);

    if (Array.isArray(topic.keyTerms) && topic.keyTerms.length) {
      const termsRow = el('div', 'sg-terms-row');
      for (const term of topic.keyTerms) termsRow.append(el('span', 'sg-term-chip', term));
      card.append(termsRow);
    }

    // Core educational content rendered cleanly without heavy nested boxes
    const addProse = (label, text) => {
      if (!text) return;
      const box = el('div', 'sg-prose-block');
      box.append(el('h4', 'sg-edu-label', label), el('p', 'sg-edu-text', text));
      card.append(box);
    };

    const addSteps = (label, items) => {
      if (!Array.isArray(items) || !items.length) return;
      const box = el('div', 'sg-prose-block sg-steps-block');
      box.append(el('h4', 'sg-edu-label', label), renderList(items, true));
      card.append(box);
    };

    addProse('Definition', topic.definition);
    addProse('Why it matters', topic.purpose);
    addProse('How it works', topic.howItWorks);
    addSteps('Configuration steps', topic.steps);
    addProse('Example', topic.enterpriseExample);

    const twoCol = el('div', 'sg-callout-grid');
    if (Array.isArray(topic.limitations) && topic.limitations.length) {
      const lim = el('div', 'sg-edu-block tone-warning');
      lim.append(el('h4', 'sg-edu-label', 'Limitations & prerequisites'), renderList(topic.limitations));
      twoCol.append(lim);
    }
    if (Array.isArray(topic.commonMistakes) && topic.commonMistakes.length) {
      const mis = el('div', 'sg-edu-block tone-mistake');
      mis.append(el('h4', 'sg-edu-label', 'Common mistakes'), renderList(topic.commonMistakes));
      twoCol.append(mis);
    }
    if (twoCol.childElementCount) card.append(twoCol);

    if (topic.licensing) {
      const lic = el('div', 'sg-edu-block tone-licensing');
      lic.append(el('h4', 'sg-edu-label', 'Licensing'), el('p', 'sg-edu-text', topic.licensing));
      card.append(lic);
    }
    if (Array.isArray(topic.examDistinctions) && topic.examDistinctions.length) {
      const ex = el('div', 'sg-edu-block tone-exam');
      ex.append(el('h4', 'sg-edu-label', 'Key distinctions'), renderList(topic.examDistinctions));
      card.append(ex);
    }

    if (topic.advancedConcept && topic.advancedConcept.content) {
      const details = el('details', 'sg-advanced');
      const summary = el('summary', 'sg-advanced-summary');
      summary.append(
        el('span', 'sg-advanced-badge', 'DEEP DIVE'),
        el('span', '', topic.advancedConcept.title || 'Advanced Concept Explanation'),
      );
      const body = el('p', 'sg-advanced-body', topic.advancedConcept.content);
      details.append(summary, body);
      card.append(details);
    }

    return card;
  }

  function renderChapterView() {
    mainPane.replaceChildren();
    const chIndex = Math.max(0, chapters.findIndex(c => c.id === activeChapterId));
    const chapter = chapters[chIndex];
    if (!chapter) return;

    const chHead = el('header', 'sg-chapter-header');
    const chEyebrow = el('div', 'sg-chapter-eyebrow');
    chEyebrow.append(
      el('span', 'sg-chapter-num', `CHAPTER ${chapter.number} OF ${String(chapters.length).padStart(2, '0')}`),
      el('span', 'sg-chapter-topic-count', `${(chapter.topics || []).length} TOPICS`),
    );
    chHead.append(chEyebrow, el('h3', 'sg-chapter-title', chapter.title), el('p', 'sg-chapter-summary', chapter.summary));
    mainPane.append(chHead);

    const visibleTopics = bookmarksOnly
      ? (chapter.topics || []).filter(t => bookmarkSet.has(t.id))
      : (chapter.topics || []);

    if (visibleTopics.length === 0 && bookmarksOnly) {
      mainPane.append(el('p', 'sg-empty-state', 'No bookmarked topics in this chapter. Select another chapter or turn off "Bookmarks Only".'));
    } else {
      for (const topic of visibleTopics) {
        mainPane.append(buildTopicArticle(topic));
      }
    }

    if (!bookmarksOnly) {
      const diagramNode = renderDiagram(chapter.diagram);
      if (diagramNode) mainPane.append(diagramNode);

      if (Array.isArray(chapter.tables) && chapter.tables.length) {
        for (const table of chapter.tables) mainPane.append(renderTable(table));
      }

      if (chapter.sectionSummary) {
        const sumCard = el('section', 'sg-summary-card');
        sumCard.append(el('span', 'sg-subpanel-tag', 'CHAPTER SUMMARY'), el('p', '', chapter.sectionSummary));
        mainPane.append(sumCard);
      }

      if (Array.isArray(chapter.docs) && chapter.docs.length) {
        const docsCard = el('section', 'sg-docs-card');
        docsCard.append(el('h4', '', 'Official Microsoft Learn Documentation'));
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
    }

    // Bridge directly to the matching Practice Questions topic tab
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
      bridge.append(el('span', '', 'Practice this topic →'), el('small', '', 'Related questions · ' + practiceSet));
      on(bridge, 'click', () => onPractice(practiceSet));
      mainPane.append(bridge);
    }

    // Prev / Next chapter navigation
    const pager = el('nav', 'sg-chapter-pager');
    pager.setAttribute('aria-label', 'Chapter Navigation');
    const prevCh = chIndex > 0 ? chapters[chIndex - 1] : null;
    const nextCh = chIndex < chapters.length - 1 ? chapters[chIndex + 1] : null;

    if (prevCh) {
      const prevBtn = el('button', 'sg-pager-btn is-prev');
      prevBtn.type = 'button';
      prevBtn.append(el('small', '', '← PREVIOUS CHAPTER'), el('span', '', `${prevCh.number}. ${prevCh.title}`));
      on(prevBtn, 'click', () => {
        activeChapterId = prevCh.id;
        activeTopicId = '';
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
      nextBtn.append(el('small', '', 'NEXT CHAPTER →'), el('span', '', `${nextCh.number}. ${nextCh.title}`));
      on(nextBtn, 'click', () => {
        activeChapterId = nextCh.id;
        activeTopicId = '';
        renderAll();
        container.scrollIntoView({ block: 'start' });
      });
      pager.append(nextBtn);
    }

    mainPane.append(pager);
  }

  function renderTablesView() {
    mainPane.replaceChildren();
    const head = el('header', 'sg-chapter-header');
    head.append(
      el('div', 'sg-chapter-eyebrow', `REFERENCE MATRICES · ${allTables.length} TABLES`),
      el('h3', 'sg-chapter-title', 'Side-by-Side Comparison Tables'),
      el('p', 'sg-chapter-summary', 'High-frequency SC-401 distinctions consolidated into side-by-side comparison matrices.'),
    );
    mainPane.append(head);

    for (const table of allTables) {
      const wrap = el('div', 'sg-table-group');
      wrap.append(el('div', 'sg-table-chapter-ref', `Chapter ${table.chapterNumber} · ${table.chapterTitle}`), renderTable(table));
      mainPane.append(wrap);
    }
  }

  function renderGlossaryView() {
    mainPane.replaceChildren();
    const categories = ['all', ...new Set(glossary.map(item => item.category))];
    const head = el('header', 'sg-chapter-header');
    head.append(
      el('div', 'sg-chapter-eyebrow', `TERMINOLOGY · ${glossary.length} TERMS`),
      el('h3', 'sg-chapter-title', 'Searchable SC-401 Glossary'),
      el('p', 'sg-chapter-summary', 'Filter key Microsoft Purview acronyms, PowerShell cmdlets, roles, and licensing boundaries.'),
    );

    const controls = el('div', 'sg-glossary-controls');
    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'sg-search-input';
    search.placeholder = 'Filter glossary terms, cmdlets, or definitions...';
    search.value = glossaryQuery;
    search.setAttribute('aria-label', 'Filter glossary terms');

    const catRow = el('div', 'sg-glossary-cats');
    for (const cat of categories) {
      const btn = el('button', `sg-cat-btn ${glossaryCategory === cat ? 'is-active' : ''}`, cat === 'all' ? 'All Categories' : cat);
      btn.type = 'button';
      on(btn, 'click', () => {
        glossaryCategory = cat;
        renderGlossaryGrid();
        catRow.querySelectorAll('.sg-cat-btn').forEach(b => b.classList.toggle('is-active', b === btn));
      });
      catRow.append(btn);
    }
    controls.append(search, catRow);
    mainPane.append(head, controls);

    const grid = el('div', 'sg-glossary-grid');
    mainPane.append(grid);

    const renderGlossaryGrid = () => {
      grid.replaceChildren();
      const filtered = glossary.filter(item => {
        if (glossaryCategory !== 'all' && item.category !== glossaryCategory) return false;
        if (!glossaryQuery) return true;
        return item.term.toLowerCase().includes(glossaryQuery) || item.definition.toLowerCase().includes(glossaryQuery);
      });
      if (!filtered.length) {
        grid.append(el('p', 'sg-empty-state', 'No glossary entries match the current filter.'));
        return;
      }
      for (const item of filtered) {
        const card = el('article', 'sg-glossary-card');
        const gHead = el('div', 'sg-glossary-head');
        gHead.append(el('h4', '', item.term), el('span', 'sg-term-chip', item.category));
        card.append(gHead, el('p', '', item.definition));
        grid.append(card);
      }
    };

    on(search, 'input', () => {
      glossaryQuery = search.value.trim().toLowerCase();
      renderGlossaryGrid();
    });

    renderGlossaryGrid();
  }

  function renderQuickReviewView() {
    mainPane.replaceChildren();
    const head = el('header', 'sg-chapter-header');
    head.append(
      el('div', 'sg-chapter-eyebrow', 'HIGH-YIELD CHEAT SHEET'),
      el('h3', 'sg-chapter-title', 'Condensed Last-Minute Exam Review'),
      el('p', 'sg-chapter-summary', 'Critical rule precedence orders, numerical retention limits, least-privilege roles, and PowerShell traps.'),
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
    renderProgress();
    renderModeButtons();
    renderToc();
    if (mode === 'tables') renderTablesView();
    else if (mode === 'glossary') renderGlossaryView();
    else if (mode === 'review') renderQuickReviewView();
    else renderChapterView();
  }

  renderAll();
}
