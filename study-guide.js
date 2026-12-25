import { createPageLifecycle } from './page-lifecycle.js';
import { mountStudyGuideReader } from './study-guide-reader.js';
import { createArrow } from './arrows.js';

const TOPIC_ORDER = [
  'Information Protection',
  'Sensitive Info Types',
  'DLP',
  'Endpoint DLP',
  'Retention',
  'Insider Risk & AI',
  'Auditing & eDiscovery',
  'Roles & Case Study',
];

function createNode(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

// Formats inline classification lists (e.g. "ordered as Public (0), General (1), Confidential (2), and Highly Confidential (3).")
// and case-study headers into crisp scannable bullets inside question cards.
function formatQuestionText(raw) {
  const wrap = createNode('div', 'quiz-question-text');
  const text = String(raw || '').trim();
  const caseMatch = /^(Case Study\s*[—–-]\s*[^\n:]+):\s*([\s\S]+)$/.exec(text);
  let body = text;
  if (caseMatch) {
    wrap.append(createNode('div', 'quiz-case-banner', caseMatch[1]));
    body = caseMatch[2].trim();
  }
  const orderedMatch = /^([\s\S]*?(?:ordered as|labeled as|defined as|classified as|levels?:|tiers?:))\s+((?:[^,.()]+\(\d+\),\s*){2,}(?:and\s+)?[^,.()]+\(\d+\))\.\s*([\s\S]*)$/i.exec(body);
  if (orderedMatch) {
    wrap.append(createNode('p', 'quiz-q-lead', orderedMatch[1].trim()));
    const list = createNode('ul', 'quiz-q-bullets');
    const items = orderedMatch[2].split(/,\s*(?:and\s+)?|\s+and\s+/).map(s => s.trim()).filter(Boolean);
    for (const item of items) list.append(createNode('li', '', item));
    wrap.append(list);
    if (orderedMatch[3].trim()) wrap.append(createNode('p', 'quiz-q-prompt', orderedMatch[3].trim()));
    return wrap;
  }
  const parts = body.split(/\n+/).map(s => s.trim()).filter(Boolean);
  if (parts.length > 1) {
    parts.forEach((p, idx) => wrap.append(createNode('p', idx === parts.length - 1 ? 'quiz-q-prompt' : 'quiz-q-lead', p)));
  } else {
    wrap.append(createNode('p', 'quiz-q-prompt', body));
  }
  return wrap;
}

function getChoiceList(question) {
  if (!Array.isArray(question.options)) return [];
  const options = [...question.options];
  if (
    question.type === 'multiplechoice' &&
    typeof question.correct === 'string' &&
    question.correct === 'All of the above' &&
    !options.includes('All of the above')
  ) {
    options.push('All of the above');
  }
  return options;
}

function resolveOptionLetterMatch(option, expected) {
  if (option === expected) return true;
  if (typeof expected === 'string' && /^[A-Z]$/i.test(expected.trim())) {
    const prefix = `${expected.trim().toUpperCase()}.`;
    return option.trim().toUpperCase().startsWith(prefix);
  }
  return false;
}

function formatCorrectAnswer(question) {
  if (Array.isArray(question.statements) && Array.isArray(question.correct)) {
    return question.statements
      .map((statement, idx) => `${idx + 1}. ${question.correct[idx]} — ${statement}`)
      .join(' | ');
  }
  if (Array.isArray(question.correct)) {
    return question.correct.join(', ');
  }
  if (question.type === 'multiplechoice' && /^[A-Z]$/i.test(String(question.correct).trim())) {
    const matched = getChoiceList(question).find(opt => resolveOptionLetterMatch(opt, question.correct));
    if (matched) return matched;
  }
  return String(question.correct);
}

function evaluateAnswer(question, selection) {
  if (question.type === 'yesno' && Array.isArray(question.statements)) {
    if (!Array.isArray(selection) || selection.length !== question.statements.length) return false;
    return question.correct.every((expected, index) => selection[index] === expected);
  }
  if (question.type === 'multiselect' || Array.isArray(question.correct)) {
    const expected = Array.isArray(question.correct) ? question.correct : [question.correct];
    const picked = Array.isArray(selection) ? selection : [];
    if (picked.length !== expected.length) return false;
    return expected.every(val => picked.some(item => resolveOptionLetterMatch(item, val)));
  }
  if (question.type === 'yesno') {
    return selection === question.correct;
  }
  if (typeof selection !== 'string') return false;
  return resolveOptionLetterMatch(selection, question.correct);
}

function hasSelection(question, selection) {
  if (question.type === 'yesno' && Array.isArray(question.statements)) {
    return (
      Array.isArray(selection) &&
      selection.length === question.statements.length &&
      selection.every(val => val === 'Yes' || val === 'No')
    );
  }
  if (question.type === 'multiselect') {
    return Array.isArray(selection) && selection.length > 0;
  }
  return typeof selection === 'string' && selection.length > 0;
}

function sortTopics(topics) {
  return [...topics].sort((a, b) => {
    const ia = TOPIC_ORDER.indexOf(a);
    const ib = TOPIC_ORDER.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
}

export function mountStudyGuidePage() {
  const lifecycle = createPageLifecycle();
  const { one: $, on } = lifecycle;

  let allQuestions = [];
  let activeTopic = 'all';
  let filteredQuestions = [];
  let currentIndex = 0;
  let showFinalScore = false;
  const selections = new Map(); // id -> string | string[]
  const checked = new Map(); // id -> boolean (whether answer has been checked)
  const correctness = new Map(); // id -> boolean

  const storageKey = 'evan-study-sc401-quiz-v2';
  let retryIds = null;

  const TAB_IDS = ['overview', 'study', 'practice'];
  function activateTab(tabId, { focusTab = false, updateHash = true } = {}) {
    const targetId = TAB_IDS.includes(tabId) ? tabId : 'overview';
    for (const id of TAB_IDS) {
      const btn = $(`#tab-${id}`);
      const panel = $(`#${id}`);
      const selected = id === targetId;
      if (btn) {
        btn.classList.toggle('is-active', selected);
        btn.setAttribute('aria-selected', String(selected));
        btn.tabIndex = selected ? 0 : -1;
        if (selected && focusTab) btn.focus({ preventScroll: true });
      }
      if (panel) panel.hidden = !selected;
    }
    if (updateHash && location.hash !== `#${targetId}`) {
      history.replaceState(history.state, '', targetId === 'overview' ? location.pathname + location.search : `#${targetId}`);
    }
  }

  for (const id of TAB_IDS) {
    const btn = $(`#tab-${id}`);
    if (!btn) continue;
    on(btn, 'click', () => activateTab(id));
    on(btn, 'keydown', event => {
      const idx = TAB_IDS.indexOf(id);
      let next;
      if (event.key === 'ArrowRight') next = TAB_IDS[(idx + 1) % TAB_IDS.length];
      else if (event.key === 'ArrowLeft') next = TAB_IDS[(idx - 1 + TAB_IDS.length) % TAB_IDS.length];
      else if (event.key === 'Home') next = TAB_IDS[0];
      else if (event.key === 'End') next = TAB_IDS[TAB_IDS.length - 1];
      if (!next) return;
      event.preventDefault();
      activateTab(next, { focusTab: true });
    });
  }
  for (const switchBtn of document.querySelectorAll('[data-switch-tab]')) {
    on(switchBtn, 'click', () => {
      activateTab(switchBtn.dataset.switchTab);
      const tabBar = $('.study-tabs');
      if (tabBar) tabBar.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
  const initialHash = location.hash.replace(/^#/, '');
  activateTab(TAB_IDS.includes(initialHash) ? initialHash : 'overview', { updateHash: false });

  function saveProgress() {
    if (!allQuestions.length || !lifecycle.active) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        topic: activeTopic, current: filteredQuestions[currentIndex]?.id, final: showFinalScore,
        selections: Object.fromEntries(selections), checked: [...checked.keys()],
        retry: retryIds && [...retryIds],
      }));
    } catch { /* Keep practice usable when storage is blocked. */ }
  }

  function restoreProgress() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch { return; }
    if (!saved || typeof saved !== 'object') return;
    if (allQuestions.some(q => q.topic === saved.topic)) activeTopic = saved.topic;
    for (const q of allQuestions) {
      const value = saved.selections?.[q.id];
      const options = q.type === 'yesno' ? ['Yes', 'No'] : getChoiceList(q);
      const valid = Array.isArray(q.statements)
        ? Array.isArray(value) && value.length === q.statements.length && value.every(v => v === '' || options.includes(v))
        : q.type === 'multiselect'
          ? Array.isArray(value) && new Set(value).size === value.length && value.every(v => options.includes(v))
          : options.includes(value);
      if (!valid) continue;
      selections.set(q.id, value);
      if (Array.isArray(saved.checked) && saved.checked.includes(q.id) && hasSelection(q, value)) {
        checked.set(q.id, true);
        correctness.set(q.id, evaluateAnswer(q, value));
      }
    }
    if (Array.isArray(saved.retry)) {
      const ids = allQuestions.filter(q => saved.retry.includes(q.id)).map(q => q.id);
      if (ids.length) retryIds = new Set(ids);
    }
    applyFilter();
    currentIndex = Math.max(0, filteredQuestions.findIndex(q => q.id === saved.current));
    showFinalScore = saved.final === true;
  }

  function applyFilter() {
    filteredQuestions = retryIds ? allQuestions.filter(q => retryIds.has(q.id))
      : activeTopic === 'all'
      ? [...allQuestions]
      : allQuestions.filter(q => q.topic === activeTopic);
    if (currentIndex >= filteredQuestions.length) currentIndex = 0;
  }

  function setActiveTopic(topic) {
    retryIds = null;
    activeTopic = topic;
    currentIndex = 0;
    showFinalScore = false;
    applyFilter();
    renderTopicFilters();
    renderQuiz();
  }

  function renderTopicFilters() {
    const bar = $('#quiz-topic-filters');
    if (!bar) return;
    bar.replaceChildren();

    const counts = new Map();
    for (const q of allQuestions) counts.set(q.topic, (counts.get(q.topic) || 0) + 1);
    const topics = ['all', ...sortTopics(counts.keys())];

    for (const topic of topics) {
      const count = topic === 'all' ? allQuestions.length : counts.get(topic);
      const label = topic === 'all' ? 'All Topics' : topic;
      const btn = createNode('button', `quiz-topic-btn${!retryIds && activeTopic === topic ? ' active' : ''}`);
      btn.type = 'button';
      btn.dataset.quizTopic = topic;
      btn.setAttribute('aria-pressed', String(!retryIds && activeTopic === topic));
      btn.append(document.createTextNode(`${label} `), createNode('span', '', String(count)));
      on(btn, 'click', () => setActiveTopic(topic));
      bar.append(btn);
    }
    if (retryIds) bar.prepend(createNode('span', 'quiz-retrying', 'Retrying incorrect questions · ' + retryIds.size));
  }

  function renderNavigator() {
    const nav = $('#quiz-navigator');
    if (!nav) return;
    nav.replaceChildren();

    filteredQuestions.forEach((q, idx) => {
      const isChecked = checked.get(q.id);
      const isRight = correctness.get(q.id);
      const classes = ['quiz-nav-pill'];
      if (!showFinalScore && idx === currentIndex) classes.push('current');
      if (isChecked && isRight) classes.push('is-correct');
      else if (isChecked && !isRight) classes.push('is-incorrect');

      const pill = createNode('button', classes.join(' '), `#${q.id}`);
      pill.type = 'button';
      pill.setAttribute('aria-label', `Jump to Question ${idx + 1} (ID ${q.id})`);
      on(pill, 'click', () => {
        showFinalScore = false;
        currentIndex = idx;
        renderQuiz();
      });
      nav.append(pill);
    });
  }

  function renderFinalScore() {
    const resultsEl = $('#quiz-results');
    const cardEl = $('#quiz-card');
    if (!resultsEl || !cardEl) return;

    cardEl.hidden = true;
    resultsEl.hidden = false;
    resultsEl.replaceChildren();

    const total = filteredQuestions.length;
    const correctCount = filteredQuestions.filter(q => correctness.get(q.id) === true).length;
    const pct = total ? Math.round((correctCount / total) * 100) : 0;

    const hero = createNode('div', 'quiz-results-hero');
    const left = createNode('div');
    left.append(
      createNode('span', 'blog-kicker', retryIds ? 'RETRY SUMMARY' : activeTopic === 'all' ? 'PRACTICE EXAM SUMMARY' : `${activeTopic.toUpperCase()} TOPIC SUMMARY`),
      createNode('div', 'quiz-results-score', `${correctCount} / ${total} Correct`),
      createNode('p', 'quiz-results-sub', `You answered ${correctCount} out of ${total} questions correctly across the selected set.`),
    );
    const pctBadge = createNode('div', 'quiz-results-pct', `${pct}%`);
    hero.append(left, pctBadge);
    resultsEl.append(hero);

    const byTopic = new Map();
    for (const q of filteredQuestions) {
      if (!byTopic.has(q.topic)) byTopic.set(q.topic, { total: 0, right: 0 });
      const entry = byTopic.get(q.topic);
      entry.total++;
      if (correctness.get(q.id) === true) entry.right++;
    }

    const breakdown = createNode('div', 'quiz-topic-breakdown');
    for (const topic of sortTopics(byTopic.keys())) {
      const stat = byTopic.get(topic);
      const box = createNode('div', 'quiz-topic-stat');
      box.append(
        createNode('small', '', topic.toUpperCase()),
        createNode('strong', '', `${stat.right} / ${stat.total} Correct`),
      );
      breakdown.append(box);
    }
    resultsEl.append(breakdown);

    const actions = createNode('div', 'quiz-results-actions');
    const reviewBtn = createNode('button', 'quiz-btn quiz-btn-secondary');
    reviewBtn.append(createArrow('l'), ' Review Questions');
    reviewBtn.type = 'button';
    on(reviewBtn, 'click', () => {
      showFinalScore = false;
      currentIndex = 0;
      renderQuiz();
    });

    const resetBtn = createNode('button', 'quiz-btn quiz-btn-primary', 'Reset Quiz');
    resetBtn.type = 'button';
    on(resetBtn, 'click', resetQuiz);

    actions.append(reviewBtn);
    const missed = filteredQuestions.filter(q => correctness.get(q.id) === false);
    if (missed.length) {
      const retry = createNode('button', 'quiz-btn quiz-btn-accent', 'Retry Incorrect Questions');
      retry.type = 'button';
      on(retry, 'click', () => {
        retryIds = new Set(missed.map(q => q.id));
        for (const id of retryIds) {
          checked.delete(id);
          correctness.delete(id);
          selections.delete(id);
        }
        currentIndex = 0;
        showFinalScore = false;
        applyFilter();
        renderTopicFilters();
        renderQuiz();
        cardEl.scrollIntoView({block: 'start'});
      });
      actions.append(retry);
    }
    actions.append(resetBtn);
    resultsEl.append(actions);
  }

  function renderQuiz() {
    saveProgress();
    const progressText = $('#quiz-progress-text');
    const scorePill = $('#quiz-score-pill');
    const progressFill = $('#quiz-progress-fill');
    const track = $('.quiz-progress-track');
    const cardEl = $('#quiz-card');
    const resultsEl = $('#quiz-results');
    if (!cardEl || !resultsEl) return;

    const total = filteredQuestions.length;
    const checkedCount = filteredQuestions.filter(q => checked.get(q.id)).length;
    const correctCount = filteredQuestions.filter(q => correctness.get(q.id) === true).length;

    if (progressText) {
      progressText.textContent = showFinalScore
        ? `Checked ${checkedCount} of ${total}`
        : `Question ${total ? currentIndex + 1 : 0} of ${total}`;
    }
    if (scorePill) {
      scorePill.textContent = `${correctCount} Correct · ${checkedCount} / ${total} Checked`;
    }
    if (track && progressFill) {
      const val = showFinalScore ? total : (total ? currentIndex + 1 : 0);
      track.setAttribute('aria-valuemax', String(total));
      track.setAttribute('aria-valuenow', String(val));
      progressFill.style.width = total ? `${(val / total) * 100}%` : '0%';
    }

    renderNavigator();

    if (!total) {
      cardEl.hidden = false;
      resultsEl.hidden = true;
      cardEl.replaceChildren(createNode('p', 'quiz-question-text', 'No questions found for this topic.'));
      return;
    }

    if (showFinalScore) {
      renderFinalScore();
      return;
    }

    cardEl.hidden = false;
    resultsEl.hidden = true;
    cardEl.replaceChildren();

    const q = filteredQuestions[currentIndex];
    const isChecked = checked.get(q.id) === true;
    const currentSelection = selections.get(q.id);

    const badges = createNode('div', 'quiz-card-badges');
    badges.append(
      createNode('span', 'quiz-badge-id', `QUESTION #${q.id}`),
      createNode('span', 'quiz-badge-topic', q.topic),
      createNode('span', 'quiz-badge-type', q.type === 'yesno' ? (Array.isArray(q.statements) ? 'Yes / No Statements' : 'Yes / No') : q.type === 'multiselect' ? 'Multi-Select' : 'Multiple Choice'),
    );
    if (q.partial) badges.append(createNode('span', 'quiz-badge-partial', 'Partial Reconstruction'));
    cardEl.append(badges);

    cardEl.append(formatQuestionText(q.question));

    let warningEl = null;

    if (q.type === 'yesno' && Array.isArray(q.statements)) {
      const statementWrap = createNode('div', 'quiz-statements');
      const selectedArr = Array.isArray(currentSelection)
        ? [...currentSelection]
        : new Array(q.statements.length).fill('');

      q.statements.forEach((statementText, sIdx) => {
        const row = createNode('div', 'quiz-statement-row');
        if (isChecked) {
          row.classList.add(selectedArr[sIdx] === q.correct[sIdx] ? 'correct' : 'incorrect');
        }
        row.append(createNode('div', 'quiz-statement-text', statementText));

        const controls = createNode('div', 'quiz-statement-controls');
        for (const choice of ['Yes', 'No']) {
          const btn = createNode('button', 'quiz-yn-btn', choice);
          btn.type = 'button';
          btn.setAttribute('aria-pressed', String(selectedArr[sIdx] === choice));
          if (selectedArr[sIdx] === choice) btn.classList.add('selected');
          if (isChecked) {
            if (choice === q.correct[sIdx]) btn.classList.add('correct');
            else if (selectedArr[sIdx] === choice) btn.classList.add('incorrect');
          }
          on(btn, 'click', () => {
            if (checked.get(q.id)) return;
            selectedArr[sIdx] = choice;
            selections.set(q.id, [...selectedArr]);
            renderQuiz();
          });
          controls.append(btn);
        }
        row.append(controls);
        statementWrap.append(row);
      });
      cardEl.append(statementWrap);
    } else if (q.type === 'yesno') {
      const optionsWrap = createNode('div', 'quiz-options');
      for (const choice of ['Yes', 'No']) {
        const isSelected = currentSelection === choice;
        const btn = createNode('button', 'quiz-option');
        btn.type = 'button';
        btn.setAttribute('aria-pressed', String(isSelected));
        if (isSelected) btn.classList.add('selected');
        if (isChecked) {
          if (choice === q.correct) btn.classList.add('correct');
          else if (isSelected) btn.classList.add('incorrect');
        }
        btn.append(createNode('span', 'quiz-option-marker', choice[0]), createNode('span', '', choice));
        on(btn, 'click', () => {
          if (checked.get(q.id)) return;
          selections.set(q.id, choice);
          renderQuiz();
        });
        optionsWrap.append(btn);
      }
      cardEl.append(optionsWrap);
    } else if (q.type === 'multiselect') {
      const optionsWrap = createNode('div', 'quiz-options');
      const selectedList = Array.isArray(currentSelection) ? [...currentSelection] : [];
      const expectedList = Array.isArray(q.correct) ? q.correct : [q.correct];

      getChoiceList(q).forEach((optText, optIdx) => {
        const isSelected = selectedList.includes(optText);
        const btn = createNode('button', 'quiz-option is-multi');
        btn.type = 'button';
        btn.setAttribute('aria-pressed', String(isSelected));
        if (isSelected) btn.classList.add('selected');
        if (isChecked) {
          const optIsCorrect = expectedList.some(exp => resolveOptionLetterMatch(optText, exp));
          if (optIsCorrect) btn.classList.add('correct');
          else if (isSelected) btn.classList.add('incorrect');
        }
        btn.append(
          createNode('span', 'quiz-option-marker', isSelected ? '✓' : String(optIdx + 1)),
          createNode('span', '', optText),
        );
        on(btn, 'click', () => {
          if (checked.get(q.id)) return;
          const next = isSelected ? selectedList.filter(item => item !== optText) : [...selectedList, optText];
          selections.set(q.id, next);
          renderQuiz();
        });
        optionsWrap.append(btn);
      });
      cardEl.append(optionsWrap);
    } else {
      const optionsWrap = createNode('div', 'quiz-options');
      getChoiceList(q).forEach((optText, optIdx) => {
        const isSelected = currentSelection === optText;
        const btn = createNode('button', 'quiz-option');
        btn.type = 'button';
        btn.setAttribute('aria-pressed', String(isSelected));
        if (isSelected) btn.classList.add('selected');
        if (isChecked) {
          if (resolveOptionLetterMatch(optText, q.correct)) btn.classList.add('correct');
          else if (isSelected) btn.classList.add('incorrect');
        }
        const badgeChar = String.fromCharCode(65 + optIdx);
        btn.append(createNode('span', 'quiz-option-marker', badgeChar), createNode('span', '', optText));
        on(btn, 'click', () => {
          if (checked.get(q.id)) return;
          selections.set(q.id, optText);
          renderQuiz();
        });
        optionsWrap.append(btn);
      });
      cardEl.append(optionsWrap);
    }

    warningEl = createNode('p', 'quiz-warning');
    warningEl.hidden = true;
    cardEl.append(warningEl);

    if (isChecked) {
      const right = correctness.get(q.id) === true;
      const feedback = createNode('div', `quiz-feedback ${right ? 'correct' : 'incorrect'}`);
      feedback.append(createNode('div', 'quiz-feedback-status', right ? '✓ Correct Answer' : '✕ Incorrect'));
      const answerLine = createNode('p', 'quiz-feedback-answer');
      answerLine.append(createNode('strong', '', 'Correct Answer: '), document.createTextNode(formatCorrectAnswer(q)));
      const expLine = createNode('p', 'quiz-feedback-explanation');
      expLine.append(createNode('strong', '', 'Explanation: '), document.createTextNode(q.explanation));
      feedback.append(answerLine, expLine);
      cardEl.append(feedback);
    }

    const actions = createNode('div', 'quiz-actions');
    const leftGroup = createNode('div', 'quiz-actions-left');
    const rightGroup = createNode('div', 'quiz-actions-right');

    const prevBtn = createNode('button', 'quiz-btn quiz-btn-secondary');
    prevBtn.append(createArrow('l'), ' Previous');
    prevBtn.type = 'button';
    prevBtn.disabled = currentIndex === 0;
    on(prevBtn, 'click', () => {
      if (currentIndex > 0) {
        currentIndex--;
        renderQuiz();
      }
    });

    const checkBtn = createNode('button', 'quiz-btn quiz-btn-primary', isChecked ? 'Checked ✓' : 'Check Answer');
    checkBtn.type = 'button';
    checkBtn.disabled = isChecked;
    on(checkBtn, 'click', () => {
      const picked = selections.get(q.id);
      if (!hasSelection(q, picked)) {
        warningEl.textContent = Array.isArray(q.statements)
          ? 'Select Yes or No for every statement before checking your answer.'
          : 'Please select an answer option first.';
        warningEl.hidden = false;
        return;
      }
      checked.set(q.id, true);
      correctness.set(q.id, evaluateAnswer(q, picked));
      renderQuiz();
    });

    const isLast = currentIndex === total - 1;
    const nextBtn = createNode(
      'button',
      `quiz-btn ${isLast ? 'quiz-btn-accent' : 'quiz-btn-secondary'}`,
    );
    nextBtn.append(isLast ? 'View Final Score ' : 'Next ', createArrow('r'));
    nextBtn.type = 'button';
    on(nextBtn, 'click', () => {
      if (!isLast) {
        currentIndex++;
        renderQuiz();
      } else {
        showFinalScore = true;
        renderQuiz();
      }
    });

    leftGroup.append(prevBtn);
    rightGroup.append(checkBtn, nextBtn);
    actions.append(leftGroup, rightGroup);
    cardEl.append(actions);
  }

  function resetQuiz() {
    selections.clear();
    checked.clear();
    correctness.clear();
    retryIds = null;
    applyFilter();
    renderTopicFilters();
    currentIndex = 0;
    showFinalScore = false;
    renderQuiz();
  }

  const resetTop = $('#quiz-reset');
  if (resetTop) on(resetTop, 'click', resetQuiz);

  async function initialize() {
    const studyContainer = $('#study-topics-container');
    const studyTask = mountStudyGuideReader(studyContainer, '/data/sc401-study-guide.json', {
      lifecycle,
      async onPractice(topic) {
        await quizTask;
        if (!lifecycle.active) return;
        activateTab('practice');
        if (allQuestions.some(q => q.topic === topic)) setActiveTopic(topic);
        const practice = $('#practice');
        if (practice) {
          practice.tabIndex = -1;
          practice.focus({ preventScroll: true });
          practice.scrollIntoView({ block: 'start' });
        }
      },
    })
      .catch(() => {
        if (studyContainer) studyContainer.textContent = 'Could not load SC-401 study guide.';
      });

    const quizTask = (async () => {
      try {
        const response = await fetch('/data/sc401-questions.json', { cache: 'no-store' });
        if (!response.ok) throw new Error('Unable to load SC-401 questions');
        const data = await response.json();
        if (!lifecycle.active) return;
        allQuestions = Array.isArray(data) ? data : [];
        restoreProgress();
        applyFilter();
        renderTopicFilters();
        renderQuiz();
      } catch (error) {
        const cardEl = $('#quiz-card');
        if (cardEl) cardEl.textContent = 'Could not load SC-400 / SC-401 practice questions.';
      }
    })();

    await Promise.all([studyTask, quizTask]);
  }

  const ready = initialize();

  return {
    ready,
    beforeLeave() { return true; },
    dispose() { lifecycle.dispose(); },
  };
}
