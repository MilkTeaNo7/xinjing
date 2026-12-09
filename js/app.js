/* 心镜 · 界面与交互 */
(function () {
  'use strict';

  const DATA = window.PsyData;
  const ENGINE = window.PsyEngine;
  const T = (value) => (window.I18N ? window.I18N.t(value) : value);
  const isEnglish = () => Boolean(window.I18N && window.I18N.lang === 'en');
  // 界面固定文案按当前语言取一份，避免中文状态下夹着装饰性英文。
  const uiCopy = (zh, en) => (isEnglish() ? en : zh);
  // 结果块的小标题沿用英文数据键；中文状态只换成对应中文，不把英文漏到正文里。
  const EYEBROW_ZH = {
    PORTRAIT: '画像',
    STRENGTHS: '优势',
    'BLIND SPOTS': '盲点',
    'A SMALL REMINDER': '一个小提醒',
    'WATCH OUT': '留意',
    'TRY THIS': '可以试试',
    'YOUR MIX': '你的组合',
    DIRECTIONS: '方向',
    ENVIRONMENT: '环境',
    'NEXT STEP': '下一步',
    'WHAT THIS SCORE MEANS': '分数含义',
    SIGNALS: '值得注意的信号',
    'SMALL STEPS': '小步行动',
    PATTERNS: '模式',
    'A NOTE ON ANXIETY': '关于焦虑',
    'HOW MDQ IS SCORED': 'MDQ 如何计分',
    'SENSITIVITY & SPECIFICITY': '敏感性与特异性',
    SYMPTOMS: '症状',
    'NOT A CUTOFF SCORE': '不是截断分',
    'SYMPTOM CLUSTERS': '症状群',
    'ABOUT THESE QUESTIONS': '关于这些问题',
    'YOU NEED': '你需要',
    'ABOUT BDI-II': '关于 BDI-II',
    'ABOUT CES-D': '关于 CES-D',
    'ABOUT DASS-21': '关于 DASS-21',
    'ABOUT HAMD-17': '关于 HAMD-17',
    'ABOUT BAI': '关于 BAI',
    'STATE VS TRAIT': '状态与特质',
    'ABOUT PANIC': '关于惊恐',
    'ABOUT LSAS': '关于 LSAS',
    'ABOUT OCI-R': '关于 OCI-R',
    'ABOUT PSWQ': '关于 PSWQ'
  };

  function eyebrowFor(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    if (isEnglish()) return raw;
    if (/[\u4e00-\u9fa5]/.test(raw)) return raw;
    return EYEBROW_ZH[raw.toUpperCase()] || '';
  }

  if (!DATA || !ENGINE) {
    document.body.innerHTML = '<p style="padding:40px;font-family:sans-serif">页面资源加载失败，请刷新重试。</p>';
    return;
  }

  const STORAGE_KEY = 'xinjing.records.v1';
  const FACTOR_SELECT_KEY = 'xinjing.record-factor.v1';
  const API_BASE = '/api/records';
  const MAX_RECORDS = 200;
  const TEST_ICONS = {
    compass: 'icon-compass',
    layers: 'icon-layers',
    wave: 'icon-wave',
    link: 'icon-link',
    spark: 'icon-spark',
    pulse: 'icon-pulse',
    cloud: 'icon-cloud',
    eye: 'icon-eye',
    arrow: 'icon-arrow',
    download: 'icon-download',
    copy: 'icon-copy',
    check: 'icon-check',
    list: 'icon-list',
    clock: 'icon-clock',
    trash: 'icon-trash',
    refresh: 'icon-refresh'
  };
  const TONE_CHART = {
    ink: '#8cb7ff',
    lilac: '#b8a4f5',
    coral: '#f0a1a5',
    sage: '#8be3b0',
    butter: '#e7d574',
    sky: '#88d9e4'
  };
  const ATTACHMENT_BAR_COLORS = {
    secure: '#8be3b0',
    anxious: '#f0a1a5',
    avoidant: '#88d9e4',
    fearful: '#b8a4f5'
  };
  const TONE_NAMES = ['ink', 'lilac', 'coral', 'sage', 'butter', 'sky'];

  const state = {
    view: 'home',
    test: null,
    answers: [],
    index: 0,
    locked: false,
    finishing: false,
    advanceTimer: null,
    records: [],
    storageOk: true,
    dbOk: null,
    recordsSyncStarted: false,
    activeRecord: null,
    recordsDetailMode: null,
    filter: '筛查',
    initialized: false
  };

  const els = {};
  let toastTimer = null;

  /* ---------------- Utilities ---------------- */

  function $(selector, scope) {
    return (scope || document).querySelector(selector);
  }

  function $all(selector, scope) {
    return Array.from((scope || document).querySelectorAll(selector));
  }

  function pad(n, length) {
    return String(n).padStart(length || 2, '0');
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function testById(id) {
    return DATA.tests.find((item) => item.id === id) || null;
  }

  function iconSvg(name, className, viewBox) {
    const symbol = TEST_ICONS[name] || 'icon-spark';
    return `<svg class="${className || 'icon'}" viewBox="${viewBox || '0 0 32 32'}" aria-hidden="true"><use href="#${symbol}"></use></svg>`;
  }

  const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function formatDate(iso, withTime) {
    const date = iso ? new Date(iso) : new Date();
    if (Number.isNaN(date.getTime())) return T('刚刚');
    if (isEnglish()) {
      const base = `${MONTHS_EN[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
      return withTime ? `${base} · ${pad(date.getHours())}:${pad(date.getMinutes())}` : base;
    }
    const base = `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;
    return withTime ? `${base} ${pad(date.getHours())}:${pad(date.getMinutes())}` : base;
  }

  function formatRecordDate(iso) {
    const date = iso ? new Date(iso) : new Date();
    if (Number.isNaN(date.getTime())) return T('刚刚');
    if (isEnglish()) {
      return `${MONTHS_EN[date.getMonth()]} ${date.getDate()} · ${pad(date.getHours())}:${pad(date.getMinutes())}`;
    }
    return `${pad(date.getMonth() + 1)}月${pad(date.getDate())}日 · ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function showToast(message) {
    if (!els.toast) return;
    window.clearTimeout(toastTimer);
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');
    toastTimer = window.setTimeout(() => els.toast.classList.remove('is-visible'), 2800);
  }

  /* ---------------- Storage ---------------- */

  // 结果页需要展示同一份测试的每一次记录；记录页再用 latestPerTest 去重展示。
  function latestPerTest(records) {
    const seen = new Set();
    return records.filter((record) => {
      if (seen.has(record.testId)) return false;
      seen.add(record.testId);
      return true;
    });
  }

  // 没答完的测试不算结果：必须答案满额且每题都有有效值，否则不进入记录。
  function isCompleteRecord(record) {
    if (!record || typeof record.id !== 'string' || !record.result) return false;
    const test = testById(record.testId);
    if (!test) return false;
    const answers = record.answers;
    if (!Array.isArray(answers) || answers.length !== test.count) return false;
    // 逐题按索引检查，稀疏数组的空洞也会被当成未作答过滤掉。
    for (let i = 0; i < test.count; i += 1) {
      if (answers[i] === undefined || answers[i] === null) return false;
    }
    return true;
  }

  // 旧记录里存的是当时算出的 chart（例如 SCL-90 的雷达图）。
// 升级后只换渲染方式不够，必须用原答案重新计分，旧记录才会真正变成新的条形对比图。
  function upgradeRecord(record) {
    if (!isCompleteRecord(record)) return record;
    if (record.testId === 'scl90') {
      const chart = record.result && record.result.chart;
      if (!chart || chart.type !== 'ranking') {
        try {
          return { ...record, result: ENGINE.scoreTest('scl90', record.answers) };
        } catch (error) { /* 旧答案损坏时保留原记录，避免整页加载失败 */ }
      }
    }
    return record;
  }

  function loadRecords() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      state.storageOk = true;
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const records = parsed
        .filter(isCompleteRecord)
        .map(upgradeRecord)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, MAX_RECORDS);
      // 把升级后的结果写回本地，之后刷新或再次打开都不必重复计算。
      if (records.length) persistRecords(records);
      return records;
    } catch (error) {
      state.storageOk = false;
      return [];
    }
  }

  // 有些记录可能来自异步同步、旧标签页或 URL 直达，未必经过 loadRecords。
  // 打开详情前再兜底升级一次，保证同一份 SCL-90 不会一条是雷达图、一条是条形图。
  function upgradeRecordInState(record) {
    const upgraded = upgradeRecord(record);
    if (upgraded !== record) {
      const index = state.records.findIndex((item) => item.id === record.id);
      if (index >= 0) state.records[index] = upgraded;
      persistRecords(state.records);
      if (typeof pushRecordToServer === 'function') pushRecordToServer(upgraded);
    }
    return upgraded;
  }

  function persistRecords(records) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
      state.storageOk = true;
      return true;
    } catch (error) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records.slice(0, 10)));
        state.storageOk = true;
        state.records = records.slice(0, 10);
        return true;
      } catch (innerError) {
        state.storageOk = false;
        return false;
      }
    }
  }

  /* ---------------- SQLite sync (file-based local database) ---------------- */

  function updateRecordsDevice() {
    if (!els.recordsDevice) return;
    if (state.dbOk === false) {
      els.recordsDevice.textContent = state.storageOk
        ? T('数据库未连接 · 暂存浏览器')
        : T('本地存储不可用，仅本次打开有效');
      return;
    }
    els.recordsDevice.textContent = T('本地 SQLite · 仅此设备');
  }

  async function apiRequest(url, options) {
    const response = await window.fetch(url, {
      cache: 'no-store',
      credentials: 'same-origin',
      ...options
    });
    if (!response.ok) throw new Error(`API ${response.status}`);
    return response.json();
  }

  async function serverListRecords() {
    const data = await apiRequest(API_BASE);
    if (!data || !Array.isArray(data.records)) throw new Error('Invalid records response');
    return data.records;
  }

  function serverSaveRecords(records) {
    if (!records.length) return Promise.resolve();
    return apiRequest(API_BASE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records })
    });
  }

  function serverDeleteRecord(id) {
    return apiRequest(`${API_BASE}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      keepalive: true
    });
  }

  function serverClearRecords() {
    return apiRequest(API_BASE, { method: 'DELETE', keepalive: true });
  }

  function mergeRecords(serverRecords, localRecords) {
    const byId = new Map();
    serverRecords.concat(localRecords).map(upgradeRecord).forEach((record) => {
      if (!isCompleteRecord(record)) return;
      byId.set(record.id, record);
    });
    return Array.from(byId.values())
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, MAX_RECORDS);
  }

  function refreshRecordViews() {
    updateRecordBadge();
    updateRecordsDevice();
    const detailOpen = Boolean(
      state.view === 'records' &&
      state.activeRecord &&
      els.recordsDetail &&
      !els.recordsDetail.hidden
    );
    if (state.view === 'records' && !detailOpen) renderRecords();
    if (els.testGrid) renderTestCards(state.filter);
  }

  // 打开页面时把数据库记录和浏览器副本合并；本地多出来的旧记录自动补写进数据库。
  async function syncRecordsWithServer() {
    if (state.recordsSyncStarted) return;
    state.recordsSyncStarted = true;

    let serverRecords;
    try {
      serverRecords = await serverListRecords();
      state.dbOk = true;
    } catch (error) {
      state.dbOk = false;
      updateRecordsDevice();
      return;
    }

    const localRecords = state.records.slice();
    const serverIds = new Set(serverRecords.map((record) => record.id));
    const pending = localRecords.filter((record) => !serverIds.has(record.id));
    state.records = mergeRecords(serverRecords, localRecords);
    persistRecords(state.records);
    refreshRecordViews();

    if (pending.length) {
      try {
        await serverSaveRecords(pending);
        state.dbOk = true;
      } catch (error) {
        state.dbOk = false;
      }
      updateRecordsDevice();
    }
  }

  function pushRecordToServer(record) {
    if (typeof window.fetch !== 'function') return;
    serverSaveRecords([record])
      .then(() => {
        state.dbOk = true;
        updateRecordsDevice();
      })
      .catch(() => {
        state.dbOk = false;
        updateRecordsDevice();
      });
  }

  function deleteRecordFromServer(id) {
    if (typeof window.fetch !== 'function') return;
    serverDeleteRecord(id)
      .then(() => {
        state.dbOk = true;
        updateRecordsDevice();
      })
      .catch(() => {
        state.dbOk = false;
        updateRecordsDevice();
      });
  }

  function clearServerRecords() {
    if (typeof window.fetch !== 'function') return;
    serverClearRecords()
      .then(() => {
        state.dbOk = true;
        updateRecordsDevice();
      })
      .catch(() => {
        state.dbOk = false;
        updateRecordsDevice();
      });
  }

  function updateRecordBadge() {
    // 导航角标始终表示「按测试去重后的记录份数」。
    const listCount = latestPerTest(state.records).length;
    if (els.navRecordCount) {
      els.navRecordCount.hidden = listCount === 0;
      els.navRecordCount.textContent = listCount > 99 ? '99+' : String(listCount);
    }
    // 记录页顶部：展开某条结果时显示这份测试做过的次数，否则显示当前列表份数。
    const detailOpen = Boolean(state.activeRecord && els.recordsDetail && !els.recordsDetail.hidden);
    const count = detailOpen
      ? state.records.filter((record) => record.testId === state.activeRecord.testId).length
      : listCount;
    if (els.recordsTotal) els.recordsTotal.textContent = String(count);
    if (els.recordsTotalLabel) {
      if (isEnglish()) {
        els.recordsTotalLabel.textContent = detailOpen
          ? (count === 1 ? 'session' : 'sessions')
          : (count === 1 ? 'record' : 'records');
      } else {
        els.recordsTotalLabel.textContent = detailOpen ? '次记录' : '份记录';
      }
    }
  }

  /* ---------------- Home & test cards ---------------- */

  const WATERMARKS = {
    mbti: 'MBTI',
    bigfive: 'OCEAN',
    stress: 'MOOD',
    attachment: 'BOND',
    career: 'RIASEC',
    scl90: 'SCL90',
    phq9: 'PHQ9',
    pdq4: 'PDQ4+',
    gad7: 'GAD7',
    mdq: 'MDQ',
    itq: 'ITQ',
    bdi2: 'BDI-II',
    cesd: 'CES-D',
    dass21: 'DASS21',
    hamd: 'HAMD',
    bai: 'BAI',
    stai: 'STAI',
    pdss: 'PDSS',
    lsas: 'LSAS',
    ocir: 'OCI-R',
    pswq: 'PSWQ'
  };

  // 卡片右上角标签：规范量表英文简写（带连字符）
  const TEST_CODES = {
    mbti: 'MBTI',
    bigfive: 'OCEAN',
    stress: 'MOOD',
    attachment: 'BOND',
    career: 'RIASEC',
    scl90: 'SCL-90',
    phq9: 'PHQ-9',
    pdq4: 'PDQ-4+',
    gad7: 'GAD-7',
    mdq: 'MDQ',
    itq: 'ITQ',
    bdi2: 'BDI-II',
    cesd: 'CES-D',
    dass21: 'DASS-21',
    hamd: 'HAMD',
    bai: 'BAI',
    stai: 'STAI',
    pdss: 'PDSS',
    lsas: 'LSAS',
    ocir: 'OCI-R',
    pswq: 'PSWQ'
  };

  function renderTestCards(filter) {
    if (!els.testGrid) return;
    const activeFilter = filter || '筛查';
    state.filter = activeFilter;
    const matched = activeFilter === '全部'
      ? DATA.tests
      : DATA.tests.filter((test) => test.category === activeFilter);

    // 同一份测试可能有多条记录，用 Map 一次建好 testId → 最近一条，避免每张卡片都遍历 records
    const latestByTest = new Map();
    state.records.forEach((record) => {
      const known = latestByTest.get(record.testId);
      if (!known || new Date(record.createdAt).getTime() > new Date(known.createdAt).getTime()) {
        latestByTest.set(record.testId, record);
      }
    });

    // 只在当前筛选结果集内部重排：已测的排前面（最近做过的更靠前），未测的保持 DATA.tests 原始顺序。
    // 两组都用显式序号兜底，不依赖 sort 的稳定性实现。
    const sourceOrder = new Map(DATA.tests.map((test, index) => [test.id, index]));
    const ranked = matched.map((test) => {
      const latest = latestByTest.get(test.id) || null;
      return {
        test,
        order: sourceOrder.get(test.id),
        time: latest ? new Date(latest.createdAt).getTime() : 0,
        tested: Boolean(latest)
      };
    });
    ranked.sort((a, b) => {
      if (a.tested && b.tested) return b.time - a.time || a.order - b.order;
      if (a.tested) return -1;
      if (b.tested) return 1;
      return a.order - b.order;
    });
    const tests = ranked.map((item) => item.test);

    els.testGrid.classList.toggle('is-filtered', activeFilter !== '全部');
    els.testGrid.dataset.count = String(tests.length);
    if (els.discoverCount) {
      els.discoverCount.textContent = `${String(tests.length).padStart(2, '0')} ${uiCopy('个测试', 'ITEMS')}`;
    }
    els.testGrid.innerHTML = tests.map((test) => {
      const classes = ['test-card', `tone-${test.tone}`];
      const latest = latestByTest.get(test.id) || null;
      // 屏幕阅读器拿不到卡片内部文本（aria-label 会覆盖），已测时把最近一次结果一并念出来
      const ariaLabel = latest
        ? `${test.title}，${test.count} 道题，约 ${test.duration}，最近一次 ${latest.result.displayValue}，${formatDate(latest.createdAt)}`
        : `${test.title}，${test.count} 道题，约 ${test.duration}`;
      const latestHtml = latest
        ? `<div class="test-latest" title="${escapeHtml(latest.result.headline)}">
            <span class="test-latest-label">最近一次</span>
            <strong class="test-latest-value">${escapeHtml(latest.result.displayValue)}</strong>
            <time class="test-latest-date">${escapeHtml(formatDate(latest.createdAt))}</time>
            <span class="test-latest-headline">${escapeHtml(latest.result.headline)}</span>
          </div>`
        : '';
      const tags = test.tags.map((tag) => `<span>${escapeHtml(tag)}</span>`);
      return `
        <a class="${classes.join(' ')}" href="#/test/${test.id}" draggable="false" aria-label="${escapeHtml(ariaLabel)}">
          <span class="test-watermark" aria-hidden="true">${WATERMARKS[test.id] || test.no}</span>
          <div class="test-card-top">
            <span class="test-tag">${escapeHtml(test.category)}</span>
            <span class="test-number">${escapeHtml(TEST_CODES[test.id] || test.no)}</span>
            <span class="test-icon">${iconSvg(test.icon, '', '0 0 32 32')}</span>
          </div>
          <div class="test-card-body">
            <h3>${escapeHtml(test.title)}</h3>
            <p>${escapeHtml(test.description)}</p>
            <div class="test-tags">${tags.join('')}</div>
            ${latestHtml}
          </div>
          <div class="test-card-foot">
            <span><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#icon-list"></use></svg>${test.count} 题</span>
            <span class="test-arrow" aria-hidden="true">${uiCopy('打开', 'OPEN')} <svg class="icon" viewBox="0 0 24 24"><use href="#icon-arrow"></use></svg></span>
          </div>
        </a>`;
    }).join('');
  }

  function filterTests(filter) {
    renderTestCards(filter);
    $all('.filter', els.testFilters).forEach((button) => {
      const isActive = button.dataset.filter === filter;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    });
  }

  /* ---------------- Test intro & runner ---------------- */

  // 每份测试开始前三条提示：按作答方式、量表特点、结果用途分别定制
  const PREFLIGHT_TIPS = {
    mbti: [
      '回想大多数时候的你，而不是你希望成为的样子',
      '两个选项都不像时，选更接近的那个就好',
      '类型只是倾向，不是把你固定的标签'
    ],
    bigfive: [
      '描述日常行为，而不是你觉得自己「应该」怎样',
      '同一句话在不同场合答案不同，就取更常见的',
      '五个维度是连续的光谱，不是高低排名'
    ],
    stress: [
      '留意最近这段时间，身体的信号也算答案',
      '不必纠结分数，先诚实面对当下的负荷',
      '结果只描述这段时期，不代表你一直如此'
    ],
    attachment: [
      '想一段真实的关系，而不是理想中的相处',
      '按你通常的反应选，不用美化自己的样子',
      '模式可以调整，这份结果不是定论'
    ],
    career: [
      '选你愿意投入的事，而不是「应该」做的事',
      '凭兴趣和好奇判断，先不管能不能做到',
      '代码是地图不是方向，路可以自己走'
    ],
    scl90: [
      '回顾最近一周，症状出现得越频繁越符合',
      '按真实感受作答，难受不等于软弱',
      '这份结果只用于初步了解，不能替代诊断'
    ],
    phq9: [
      '只统计最近两周，别把更早的事算进来',
      '第 9 题关于自我伤害，请照实回答',
      '若有伤害自己的念头，请优先联系专业支持'
    ],
    pdq4: [
      '回想长期稳定的相处方式，而非一时情绪',
      '按一贯的自己作答，不用符合他人期待',
      '这是人格倾向筛查，不等于人格障碍诊断'
    ],
    gad7: [
      '留意最近两周，担忧出现了多少次',
      '区分「偶尔担心」和「停不下来的担忧」',
      '分数偏高只说明值得关注，不代表失控'
    ],
    mdq: [
      '回想是否有过明显不同于平常的一段时间',
      '那段时间需同时影响到生活或人际关系',
      '筛查阳性不等于诊断，请交由专业判断'
    ],
    itq: [
      '只回答创伤事件之后出现的反应',
      '若某些题目带来不适，可以暂停再回来',
      '你现在的反应是保护机制，不是你的错'
    ],
    bdi2: [
      '请根据过去两周作答，包括今天',
      '包含悲伤、自我评价与自伤念头，请照实回答',
      '出现自伤念头时，请尽快联系专业支持'
    ],
    cesd: [
      '回顾最近一周，按感受出现的频率作答',
      '有几题描述积极感受，反向计分请照实选',
      '总分 ≥16 是参考线，不是抑郁症诊断'
    ],
    dass21: [
      '按最近一周的真实体验，而非性格判断',
      '抑郁、焦虑、压力三块分开看，不用求一致',
      '三个分量表比总分更能说明你的状态'
    ],
    hamd: [
      '这份量表偏重临床观察，请尽量如实描述',
      '睡眠、食欲与躯体症状都算抑郁信号',
      '自评仅供参考，正式评估需由专业人员完成'
    ],
    bai: [
      '关注焦虑带来的身体感受，如心慌与出汗',
      '按最近一周出现程度作答，不用解释原因',
      '身体不适也可能来自焦虑，值得被看见'
    ],
    stai: [
      '前半问「此刻」，后半问「通常」，注意区分',
      '状态会波动，特质才是长期的倾向',
      '两部分分数分开看，不要混成一个结果'
    ],
    pdss: [
      '回想最近一次惊恐发作时的真实体验',
      '包括预期焦虑与回避行为，不只看发作当下',
      '严重程度会随治疗与时间变化'
    ],
    lsas: [
      '分别想象社交情境与公开表现两类场合',
      '恐惧和回避分开打分，别只算害怕的程度',
      '社交焦虑很常见，改变是可以发生的'
    ],
    ocir: [
      '按最近一个月的强迫思维与行为作答',
      '反复出现的念头或不舒服，都可以算',
      '筛查结果不代表强迫症诊断'
    ],
    pswq: [
      '关注长期、难以控制的担忧，而非偶发烦恼',
      '考量担忧的持续时间和是否难以停下',
      '结果描述担忧习惯，不是你的能力评价'
    ]
  };

  function clearAdvanceTimer() {
    if (state.advanceTimer) {
      window.clearTimeout(state.advanceTimer);
      state.advanceTimer = null;
    }
  }

  function showTestIntro(test) {
    clearAdvanceTimer();
    state.test = test;
    state.answers = new Array(test.count);
    state.index = 0;
    state.locked = false;
    state.finishing = false;
    state.activeRecord = null;

    els.introCard.className = `intro-card tone-${test.tone}`;
    if (els.viewTest) {
      TONE_NAMES.forEach((name) => els.viewTest.classList.remove(`tone-${name}`));
      els.viewTest.classList.add(`tone-${test.tone}`);
    }
    els.introNo.textContent = TEST_CODES[test.id] || test.no;
    els.introCategory.textContent = test.category;
    els.introTitle.textContent = test.title;
    els.introHeading.textContent = test.heading;
    els.introDesc.textContent = test.description;
    els.introTags.innerHTML = test.tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join('');
    const tips = PREFLIGHT_TIPS[test.id] || [
      '凭第一反应选择，不必反复权衡',
      '没有对错，也不存在「更好」的答案',
      '答案只保存在你的电脑上'
    ];
    els.introPoints.innerHTML = tips.map((tip, index) =>
      `<li><span>${pad(index + 1)}</span>${escapeHtml(tip)}</li>`
    ).join('');
    els.introNote.textContent = test.note;
    els.introIcon.innerHTML = iconSvg(test.icon, '', '0 0 32 32');
    els.introMeta.textContent = `${test.count} 道题`;
    renderIntroHistory(test);
    els.startTest.innerHTML = `启动测试 ${iconSvg('arrow', 'icon icon-sm', '0 0 24 24')}`;
    els.startTest.setAttribute('aria-label', `开始${test.title}`);

    els.testIntro.hidden = false;
    els.testRunner.hidden = true;
    els.testLoading.hidden = true;

    showView('test');
    window.scrollTo({ top: 0, behavior: 'auto' });
    setDocumentTitle([T(test.title), APP_NAME()]);
    window.setTimeout(() => {
      if (els.introTitle && state.view === 'test') els.introTitle.setAttribute('tabindex', '-1');
    }, 10);
  }

  function beginRun() {
    if (!state.test) return;
    clearAdvanceTimer();
    state.answers = new Array(state.test.count);
    state.index = 0;
    state.locked = false;
    state.finishing = false;

    els.testIntro.hidden = true;
    els.testLoading.hidden = true;
    els.testRunner.hidden = false;
    els.runnerTestName.textContent = state.test.title;
    els.questionTotal.textContent = String(state.test.count);
    setDocumentTitle([isEnglish() ? 'In progress' : '答题中', T(state.test.title), CHROME_NAME()]);
    window.scrollTo({ top: 0, behavior: 'auto' });
    renderQuestion();
  }

  const QUESTION_SECTIONS = {
    bigfive: {
      O: '开放性 · 好奇心与想象',
      C: '尽责性 · 秩序与完成',
      E: '外向性 · 能量与表达',
      A: '宜人性 · 共情与合作',
      N: '情绪敏感度 · 感受与警觉'
    },
    mbti: {
      EI: '能量 · 你如何充电',
      SN: '信息 · 你如何理解世界',
      TF: '决策 · 你如何做选择',
      JP: '节奏 · 你如何安排生活'
    },
    stai: {
      S: '此刻 · 状态焦虑',
      T: '长期 · 特质焦虑'
    },
    lsas: {
      PF: '操作类 · 害怕程度',
      PA: '操作类 · 回避程度',
      SF: '社交类 · 害怕程度',
      SA: '社交类 · 回避程度'
    }
  };

  function sectionLabelFor(test, question) {
    if (QUESTION_SECTIONS[test.id] && QUESTION_SECTIONS[test.id][question.dim || question.key]) {
      return QUESTION_SECTIONS[test.id][question.dim || question.key];
    }
    if (test.id === 'stress') return '最近两周 · 身心信号';
    if (test.id === 'attachment') return '亲密关系 · 日常模式';
    if (test.id === 'career') return '职业兴趣 · 活动偏好';
    if (test.id === 'scl90') return '最近一周 · 身心症状';
    if (test.id === 'phq9') return '过去两周 · 情绪与生活';
    if (test.id === 'pdq4') return '长期模式 · 是 / 否';
    if (test.id === 'bdi2') return '近两周 · 抑郁症状';
    if (test.id === 'cesd') return '近一周 · 情绪与感受';
    if (test.id === 'dass21') return '近一周 · 抑郁 / 焦虑 / 压力';
    if (test.id === 'hamd') return '近一周 · 抑郁症状';
    if (test.id === 'bai') return '近一周 · 焦虑信号';
    if (test.id === 'pdss') return '近一周 · 惊恐与回避';
    if (test.id === 'ocir') return '近一个月 · 强迫症状';
    if (test.id === 'pswq') return '长期 · 担忧倾向';
    return test.category;
  }

  function contextFor(test) {
    if (test.id === 'stress') return '回想过去两周的真实状态，不用刻意表现「还好」。';
    if (test.id === 'attachment') return '想象你在亲密关系里的大多数时候，而不是某一次特别好的或特别糟的经历。';
    if (test.id === 'career') return '先只考虑「你是否被它吸引」，暂时不用考虑擅长、收入或别人怎么看。';
    if (test.id === 'scl90') return '回想最近一周（包括今天），这些描述让你感到困扰的程度。';
    if (test.id === 'phq9') return '回想过去两周，这些情况出现了多少天；请按真实情况选择。';
    if (test.id === 'pdq4') return '请回想过去几年里大多数时候的你，而不是某个特殊阶段。';
    if (test.id === 'bdi2') return '回想过去两周（包括今天），这些描述让你困扰的程度。';
    if (test.id === 'cesd') return '回想最近一周，这些感受出现了多少天。';
    if (test.id === 'dass21') return '回想过去一周，这些情况与你的符合程度。';
    if (test.id === 'hamd') return '回想过去一周，按真实情况选择严重程度，不必参考「应该怎样」。';
    if (test.id === 'bai') return '回想过去一周，这些身体和想法上的焦虑信号。';
    if (test.id === 'stai') return '前 20 题按「此刻」作答，后 20 题按「大多数时候」作答。';
    if (test.id === 'pdss') return '回想过去一周的惊恐发作、担忧与回避；没有发作也请照实选择。';
    if (test.id === 'lsas') return '每个情境评两次：先「害怕程度」，再「回避程度」。';
    if (test.id === 'ocir') return '回想近一个月大多数时候的情况，而不是某一次特别焦虑的日子。';
    if (test.id === 'pswq') return '按你大多数时候的样子作答，而不是最近某一次特别焦虑的经历。';
    return '';
  }

  function renderQuestion() {
    if (!state.test) return;
    const test = state.test;
    const question = test.questions[state.index];
    const currentAnswer = state.answers[state.index];
    const isBinary = test.scaleType === 'binary';
    const options = isBinary
      ? (question.options || test.options)
      : (question.options || test.scale);

    els.questionIndex.textContent = String(state.index + 1);
    els.questionSection.textContent = sectionLabelFor(test, question);
    els.questionCounter.textContent = uiCopy(`第 ${pad(state.index + 1)} 题`, `Q.${pad(state.index + 1)}`);
    els.questionTitle.textContent = question.q || question.text;

    const context = question.context || contextFor(test);
    els.questionContext.hidden = !context;
    els.questionContext.textContent = context;
    const letterKeys = options.map((_, index) => String.fromCharCode(65 + index)).join(' / ');
    els.keyHint.textContent = isBinary
      ? `也可以按 ${letterKeys} 或数字键 1–${options.length} 选择`
      : `也可以按数字键 1–${options.length} 选择`;

    els.options.className = `options${isBinary ? ' is-binary' : ''}`;
    els.options.innerHTML = options.map((option, index) => {
      const value = option.value;
      const selected = currentAnswer !== undefined && String(currentAnswer) === String(value);
      const key = isBinary ? String.fromCharCode(65 + index) : String(index + 1);
      const hint = option.hint ? `<span class="option-hint">${escapeHtml(option.hint)}</span>` : '';
      const label = escapeHtml(option.label !== undefined ? option.label : option.text);
      return `
        <button class="option${hint ? ' has-hint' : ''}${selected ? ' is-selected' : ''}" type="button" role="radio" aria-checked="${selected ? 'true' : 'false'}" data-value="${escapeHtml(value)}">
          <span class="option-key" aria-hidden="true">${key}</span>
          <span class="option-text"><span class="option-label">${label}</span>${hint}</span>
          <svg class="option-check" viewBox="0 0 24 24" aria-hidden="true"><use href="#icon-check"></use></svg>
        </button>`;
    }).join('');

    els.questionCard.classList.remove('is-locked', 'is-changing');
    // Force the entrance animation to replay on every question.
    void els.questionCard.offsetWidth;
    els.questionCard.classList.add('is-changing');

    const progress = ((state.index + 1) / test.count) * 100;
    els.progressFill.style.width = `${progress}%`;
    els.progressDot.style.left = `${progress}%`;
    els.prevQuestion.disabled = state.index === 0;

    state.locked = false;

    window.setTimeout(() => {
      if (state.view === 'test' && !els.testRunner.hidden) {
        els.questionTitle.focus({ preventScroll: true });
      }
    }, 60);
  }

  function chooseAnswer(value, button) {
    if (state.locked || !state.test || state.finishing) return;
    state.locked = true;
    state.answers[state.index] = value;

    $all('.option', els.options).forEach((option) => {
      const isSelected = option === button;
      option.classList.toggle('is-selected', isSelected);
      option.setAttribute('aria-checked', isSelected ? 'true' : 'false');
    });
    els.questionCard.classList.add('is-locked');

    clearAdvanceTimer();
    const isLast = state.index >= state.test.count - 1;
    state.advanceTimer = window.setTimeout(() => {
      state.advanceTimer = null;
      if (!state.test || state.finishing) return;
      if (isLast) {
        finishTest();
      } else {
        state.index += 1;
        renderQuestion();
      }
    }, 290);
  }

  function previousQuestion() {
    if (!state.test || state.index <= 0) return;
    clearAdvanceTimer();
    state.locked = false;
    state.index -= 1;
    renderQuestion();
  }

  function createRecord(test, answers, result) {
    const now = new Date();
    const id = `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    return {
      id,
      testId: test.id,
      testName: test.title,
      createdAt: now.toISOString(),
      answers: answers.slice(),
      result
    };
  }

  function finishTest() {
    if (!state.test || state.finishing) return;
    const test = state.test;
    const missing = state.answers.findIndex((answer) => answer === undefined || answer === null);
    if (missing !== -1) {
      state.index = missing;
      state.locked = false;
      renderQuestion();
      showToast('还有一道题没有回答');
      return;
    }

    state.finishing = true;
    clearAdvanceTimer();
    state.locked = true;
    els.testRunner.hidden = true;
    els.testLoading.hidden = false;
    window.scrollTo({ top: 0, behavior: 'auto' });

    const answers = state.answers.slice();
    window.setTimeout(() => {
      try {
        const result = ENGINE.scoreTest(test.id, answers);
        const record = createRecord(test, answers, result);
        state.records = [record, ...state.records].slice(0, MAX_RECORDS);
        const saved = persistRecords(state.records);
        pushRecordToServer(record);
        state.activeRecord = record;
        updateRecordBadge();
        renderTestCards(state.filter);
        window.location.hash = `#/records/${record.id}`;
        if (!saved) {
          window.setTimeout(() => showToast('本地存储不可用，这份结果只会保留在本次打开中'), 700);
        }
      } catch (error) {
        state.finishing = false;
        state.locked = false;
        els.testLoading.hidden = true;
        els.testRunner.hidden = false;
        renderQuestion();
        showToast('结果生成失败，请再试一次');
        // Console output is helpful for local debugging; no data is sent anywhere.
        console.error(error);
      }
    }, 820);
  }

  /* ---------------- Views & routing ---------------- */

  function parseRoute() {
    const raw = window.location.hash || '#/home';
    if (raw === '#/discover' || raw === '#discover') return { view: 'discover' };
    if (raw === '#/about' || raw === '#about') return { view: 'about' };
    if (raw.startsWith('#/test/')) {
      const id = raw.slice(7).split(/[/?#]/)[0];
      return { view: 'test', id };
    }
    // 结果不再单独成页，统一在「我的记录」里展开；旧的结果页链接也走这里。
    // #/records/history/:id 先展示该测试的历史列表，再点其中一条才进详情。
    if (raw.startsWith('#/records/history/')) {
      const id = raw.slice('#/records/history/'.length).split(/[/?#]/)[0];
      return { view: 'records', id, history: true };
    }
    if (raw.startsWith('#/result/') || raw.startsWith('#/records/')) {
      const id = raw.slice(raw.indexOf('/', 2) + 1).split(/[/?#]/)[0];
      return { view: 'records', id };
    }
    if (raw === '#/records') return { view: 'records' };
    return { view: 'home' };
  }

  function showView(name) {
    $all('[data-view]').forEach((view) => {
      view.hidden = view.dataset.view !== name;
    });
    state.view = name;
    document.body.classList.toggle('is-testing', name === 'test');
    closeMenu();
    updateNavState(name);
  }

  const NAV_HREFS = {
    discover: '#/discover',
    records: '#/records',
    about: '#/about',
    // 测试流程与结果页归属于「测试库」入口
    test: '#/discover',
    result: '#/discover',
  };

  function updateNavState(name) {
    const activeHref = NAV_HREFS[name] || null;
    $all('.nav-link').forEach((link) => {
      if (activeHref && link.getAttribute('href') === activeHref) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  const VIEW_TITLES = {
    discover: '测试库 · 心镜 InnerScope',
    about: '关于心镜 · 心镜 InnerScope',
  };

  // 浏览器标签页标题无法走 DOM 翻译（内容是多段拼装），这里直接按语言生成。
  const APP_NAME = () => (isEnglish() ? 'InnerScope' : '心镜');
  const CHROME_NAME = () => (isEnglish() ? 'InnerScope' : '心镜');
  function setDocumentTitle(parts) {
    document.title = parts.filter(Boolean).join(' · ');
  }

  function routeSimpleView(name) {
    showView(name);
    if (name === 'discover') renderTestCards(state.filter);
    window.scrollTo(0, 0);
    document.title = T(VIEW_TITLES[name]);
  }

  function routeHome() {
    showView('home');
    updateRecordBadge();
    document.title = isEnglish()
      ? 'InnerScope · See yourself, a little at a time'
      : '心镜 · 看见自己，一次一点';
    window.scrollTo(0, 0);
  }

  function routeRecords(id, historyMode) {
    showView('records');
    if (els.recordsDetail) els.recordsDetail.hidden = true;
    if (els.recordsList) els.recordsList.hidden = false;
    renderRecords();
    if (id) {
      const record = state.records.find((item) => item.id === id);
      if (record) {
        if (historyMode) openRecordHistory(record);
        else openRecordDetail(record);
        window.scrollTo(0, 0);
        const test = testById(record.testId);
        setDocumentTitle([T(record.result.headline), T(test.title), CHROME_NAME()]);
        return;
      }
      showToast('这条记录已经找不到，可能已被清空');
      try {
        window.history.replaceState(null, '', '#/records');
      } catch (error) {
        window.location.hash = '#/records';
      }
    }
    state.activeRecord = null;
    state.recordsDetailMode = null;
    window.scrollTo(0, 0);
    document.title = isEnglish() ? 'My records · InnerScope' : '我的记录 · 心镜';
  }

  function handleRoute() {
    const route = parseRoute();

    if (route.view === 'home') {
      routeHome();
      return;
    }

    if (route.view === 'discover' || route.view === 'about') {
      routeSimpleView(route.view);
      return;
    }

    if (route.view === 'test') {
      const test = testById(route.id);
      if (!test) {
        window.location.hash = '#/home';
        return;
      }
      showTestIntro(test);
      return;
    }

    if (route.view === 'records') {
      routeRecords(route.id, Boolean(route.history));
      return;
    }
  }

  /* ---------------- Results ---------------- */

  function valueSizeClass(value) {
    const text = String(value || '');
    const hasChinese = /[\u4e00-\u9fa5]/.test(text);
    if (hasChinese || Array.from(text).length > 4) return 'value-long';
    if (Array.from(text).length > 2) return 'value-medium';
    return '';
  }

  function chartColorFor(tone) {
    return TONE_CHART[tone] || TONE_CHART.ink;
  }

  function radarChartSvg(chart, tone, ariaLabel) {
    const axes = chart.axes || [];
    const count = axes.length;
    if (!count) return '';

    const width = 480;
    const height = 432;
    const cx = 240;
    const cy = 206;
    const radius = 118;
    const color = chartColorFor(tone);
    const overColor = '#e8b878';
    const min = Number(chart.min);
    const max = Number(chart.max);
    const hasScale = Number.isFinite(min) && Number.isFinite(max) && max > min;
    const clamp = (value) => Math.max(0, Math.min(1, value));
    const valueOf = (axis) => {
      if (typeof axis.value === 'number') return axis.value;
      if (typeof axis.mean === 'number') return axis.mean;
      return null;
    };
    const scaleFor = (axis) => {
      const value = valueOf(axis);
      if (hasScale && Number.isFinite(value)) return clamp((value - min) / (max - min));
      return clamp((Number(axis.pct) || 0) / 100);
    };
    const referenceValue = chart.reference && Number.isFinite(Number(chart.reference.value))
      ? Number(chart.reference.value)
      : null;
    const referenceScale = referenceValue !== null && hasScale
      ? clamp((referenceValue - min) / (max - min))
      : chart.reference && Number.isFinite(Number(chart.reference.pct))
        ? clamp(Number(chart.reference.pct) / 100)
        : null;
    const hasReference = referenceScale !== null;
    const isOver = (axis) => {
      if (!hasReference) return false;
      const value = valueOf(axis);
      if (referenceValue !== null && Number.isFinite(value)) return value >= referenceValue;
      return scaleFor(axis) >= referenceScale - 0.0001;
    };

    const angleAt = (index) => -Math.PI / 2 + (index * Math.PI * 2) / count;
    const pointAt = (index, scale) => {
      const angle = angleAt(index);
      return {
        x: cx + Math.cos(angle) * radius * scale,
        y: cy + Math.sin(angle) * radius * scale
      };
    };
    const pointsString = (scale) => axes.map((axis, index) => {
      const point = pointAt(index, scale);
      return `${point.x.toFixed(1)},${point.y.toFixed(1)}`;
    }).join(' ');
    const polygonPath = (scale) => axes.map((axis, index) => {
      const point = pointAt(index, scale);
      return `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
    }).join(' ') + ' Z';

    const ringValues = [];
    [0.25, 0.5, 0.75, 1].forEach((level) => {
      const isReferenceRing = hasReference && Math.abs(level - referenceScale) < 0.0001;
      if (isReferenceRing) return;
      const ringValue = hasScale ? min + (max - min) * level : null;
      ringValues.push({ level, label: ringValue === null ? null : ringValue.toFixed(2) });
    });

    // 参考线之外的区域铺一层极淡的暖色，先让「超过界值」在视觉上有独立的领地。
    const riskBand = hasReference && referenceScale < 1
      ? `<path class="radar-risk" d="${polygonPath(1)} ${polygonPath(referenceScale)}" fill="rgba(232,184,120,0.045)" fill-rule="evenodd" />`
      : '';

    let grid = '';
    ringValues.forEach((ring) => {
      grid += `<polygon class="radar-ring" points="${pointsString(ring.level)}" fill="none" stroke="rgba(236,234,223,${ring.level === 1 ? 0.18 : 0.12})" stroke-width="${ring.level === 1 ? 1 : 0.8}" stroke-dasharray="${ring.level === 1 ? '0' : '3 4'}" />`;
      if (ring.label) {
        const y = cy - radius * ring.level;
        grid += `<text x="${(cx + 7).toFixed(1)}" y="${(y + 3).toFixed(1)}" class="radar-tick">${ring.label}</text>`;
      }
    });
    if (hasScale) {
      grid += `<text x="${(cx + 7).toFixed(1)}" y="${(cy + 3).toFixed(1)}" class="radar-tick">${min.toFixed(2)}</text>`;
    }
    axes.forEach((axis, index) => {
      const end = pointAt(index, 1);
      grid += `<line x1="${cx}" y1="${cy}" x2="${end.x.toFixed(1)}" y2="${end.y.toFixed(1)}" stroke="rgba(236,234,223,0.1)" stroke-width="0.8" />`;
    });

    const dataPoints = axes.map((axis, index) => {
      const point = pointAt(index, scaleFor(axis));
      return { ...point, over: isOver(axis) };
    });
    const dataPolygon = dataPoints.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');

    // 参考环：SCL-90 的 2 分阳性界值。它不是普通网格，必须一眼能看见。
    const referenceRing = hasReference
      ? `<polygon class="radar-reference" points="${pointsString(referenceScale)}" fill="none" stroke="rgba(232,184,120,0.9)" stroke-width="1.6" stroke-dasharray="6 4" />`
      : '';

    // 相邻两个因子都过线时，把两顶点之间的一段也画成橙色，整圈过线时会连成完整的橙色轮廓。
    const overSegments = axes.map((axis, index) => {
      const nextIndex = (index + 1) % count;
      if (!isOver(axis) || !isOver(axes[nextIndex])) return '';
      const a = dataPoints[index];
      const b = dataPoints[nextIndex];
      return `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${overColor}" stroke-width="2.4" stroke-linecap="round" />`;
    }).join('');

    // 过线因子从参考环向外长出一截橙色射线；即使只高出 0.01，也有明确的「越界」方向。
    const overSpokes = axes.map((axis, index) => {
      if (!isOver(axis) || !hasReference) return '';
      const outer = dataPoints[index];
      const inner = pointAt(index, referenceScale);
      if (Math.hypot(outer.x - inner.x, outer.y - inner.y) < 1) return '';
      return `<line x1="${inner.x.toFixed(1)}" y1="${inner.y.toFixed(1)}" x2="${outer.x.toFixed(1)}" y2="${outer.y.toFixed(1)}" stroke="${overColor}" stroke-width="2.6" stroke-linecap="round" />`;
    }).join('');

    const labelRadius = radius + 42;
    const labels = axes.map((axis, index) => {
      const angle = angleAt(index);
      const x = cx + Math.cos(angle) * labelRadius;
      let y = cy + Math.sin(angle) * labelRadius;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const anchor = Math.abs(cos) < 0.22 ? 'middle' : cos > 0 ? 'start' : 'end';
      if (sin < -0.65) y -= 16;
      if (sin > 0.65) y += 6;
      const valueText = axis.valueText !== undefined ? axis.valueText : `${Math.round(axis.pct)}%`;
      const overClass = isOver(axis) ? ' is-over' : '';
      return `
        <text x="${x.toFixed(1)}" y="${(y + 2).toFixed(1)}" text-anchor="${anchor}" class="radar-label${overClass}">
          <tspan x="${x.toFixed(1)}">${escapeHtml(axis.label)}</tspan>
          <tspan x="${x.toFixed(1)}" dy="23" class="radar-pct${overClass}">${escapeHtml(valueText)}</tspan>
        </text>`;
    }).join('');

    const dots = dataPoints.map((point) => point.over
      ? `<rect x="${(point.x - 3).toFixed(1)}" y="${(point.y - 3).toFixed(1)}" width="6" height="6" transform="rotate(45 ${point.x.toFixed(1)} ${point.y.toFixed(1)})" fill="${overColor}" stroke="#191c19" stroke-width="1.2" />`
      : `<circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="2.8" fill="${color}" stroke="#191c19" stroke-width="1" />`).join('');

    const overCount = axes.filter(isOver).length;
    const peak = axes.reduce((best, axis) => (valueOf(axis) > valueOf(best) ? axis : best), axes[0]);
    const topSummary = hasReference
      ? `<div class="radar-glance">
          <span class="radar-glance-count${overCount ? ' is-over' : ''}"><b>${overCount} / ${count}</b> ${escapeHtml(T('项达到 2.00 参考线'))}</span>
          <span class="radar-glance-peak">${escapeHtml(T('最高'))} <b>${escapeHtml(peak.label)}</b> ${escapeHtml(peak.valueText !== undefined ? peak.valueText : '')}</span>
        </div>`
      : '';
    const scaleText = hasScale ? T(`评分范围：${min.toFixed(2)} – ${max.toFixed(2)}`) : '';
    const legend = hasReference
      ? `<div class="radar-legend-row">
          <span><i class="radar-swatch" style="background:${overColor}"></i>${escapeHtml(T('达到或超过参考线'))}</span>
          <span><i class="radar-swatch" style="background:${color}"></i>${escapeHtml(T('低于参考线'))}</span>
          <span><i class="radar-dash"></i>${escapeHtml(T('2.00 阳性界值'))}</span>
        </div>`
      : '';

    return `
      <div class="chart-wrap radar-chart-wrap">
        ${topSummary}
        ${scaleText ? `<p class="radar-scale">${escapeHtml(scaleText)}</p>` : ''}
        <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(ariaLabel)}">
          ${riskBand}
          <line x1="${cx - radius}" y1="${cy}" x2="${cx + radius}" y2="${cy}" stroke="rgba(236,234,223,0.08)" stroke-width="0.8" />
          <line x1="${cx}" y1="${cy - radius}" x2="${cx}" y2="${cy + radius}" stroke="rgba(236,234,223,0.08)" stroke-width="0.8" />
          ${grid}
          ${referenceRing}
          <polygon points="${dataPolygon}" fill="${color}" fill-opacity="0.1" stroke="${color}" stroke-width="1.8" stroke-linejoin="round" />
          ${overSegments}
          ${overSpokes}
          ${dots}
          <circle cx="${cx}" cy="${cy}" r="2.5" fill="${color}" />
          ${labels}
        </svg>
        ${legend}
        ${hasReference ? `<p class="chart-note">${escapeHtml(T(chart.reference.note || '刻度为每项 1–5 分的均分；橙色因子已达到或超过 2.00 阳性界值。'))}</p>` : ''}
      </div>`;
  }

  // 横向条形对比：真实刻度 + 2 分参考线，比雷达图更能看出「离界值有多远」。
  function rankingChartHtml(chart, tone, ariaLabel) {
    const items = chart.items || [];
    if (!items.length) return '';
    const min = Number(chart.min) || 0;
    const max = Number(chart.max) || 5;
    const span = max - min || 1;
    const ref = Number(chart.reference);
    const toPct = (value) => {
      const ratio = (Number(value) - min) / span;
      return (Math.max(0, Math.min(1, ratio)) * 100).toFixed(1);
    };
    const baseColor = chartColorFor(tone);
    const overColor = '#e8b878';
    const ticks = [];
    const step = span / 4;
    for (let i = 0; i <= 4; i += 1) ticks.push((min + step * i).toFixed(2));
    const refLeft = Number.isFinite(ref) ? toPct(ref) : null;
    const refRatio = Number.isFinite(ref) ? Math.max(0, Math.min(1, (ref - min) / span)) : null;

    const rows = items.map((item) => {
      const over = item.over === true;
      const label = item.additional ? `${item.label}${T('（附加项目）')}` : item.label;
      return `
        <div class="rank-row">
          <span class="rank-name">${escapeHtml(label)}</span>
          <span class="rank-track">
            <span class="rank-fill" style="width:${toPct(item.value)}%;background:${over ? overColor : baseColor}"></span>
          </span>
          <span class="rank-value${over ? ' is-over' : ''}">${escapeHtml(item.display)}</span>
        </div>`;
    }).join('');

    return `
      <div class="rank-chart" role="img" aria-label="${escapeHtml(ariaLabel)}">
        <p class="rank-meta">${escapeHtml(T(`评分范围：${min.toFixed(2)} – ${max.toFixed(2)}`))}</p>
        <div class="rank-body${refRatio !== null ? ' has-ref' : ''}"${refRatio !== null ? ` style="--ref-ratio:${refRatio.toFixed(4)}"` : ''}>
          ${refRatio !== null ? `<span class="rank-ref-tag">${escapeHtml(T(`${ref.toFixed(2)} 参考线`))}</span>` : ''}
          ${rows}
        </div>
        <div class="rank-axis">
          <span></span>
          <span class="rank-ticks">${ticks.map((tick, index) => `<span style="left:${index * 25}%">${tick}</span>`).join('')}</span>
          <span></span>
        </div>
        <div class="rank-legend">
          <span><i class="rank-swatch" style="background:${overColor}"></i>${escapeHtml(T('达到或超过参考线'))}</span>
          <span><i class="rank-swatch" style="background:${baseColor}"></i>${escapeHtml(T('低于参考线'))}</span>
          ${refLeft !== null ? `<span><i class="rank-dash"></i>${escapeHtml(T(`${ref.toFixed(2)} 参考线`))}</span>` : ''}
        </div>
      </div>`;
  }

  function gaugeChartSvg(chart, tone) {
    const score = Number(chart.score) || 0;
    const max = Number(chart.max) || 36;
    const fraction = Math.max(0, Math.min(1, score / max));
    const ticks = Array.isArray(chart.ticks) && chart.ticks.length
      ? chart.ticks
      : [0, Math.round(max * 0.25), Math.round(max * 0.5), Math.round(max * 0.75), max];

    const pct = (fraction * 100).toFixed(2);
    const scoreLabel = chart.scoreLabel || '负荷指数';
    const ariaLabel = chart.ariaLabel || `状态得分 ${score} 分，满分 ${max} 分，${chart.bandLabel || ''}`;
    const labels = ticks.filter((tick) => tick >= 0 && tick <= max).map((tick) => {
      const left = ((tick / max) * 100).toFixed(2);
      return `<span style="left:${left}%">${tick}</span>`;
    }).join('');

    return `
      <div class="gauge-panel" role="img" aria-label="${escapeHtml(ariaLabel)}">
        <div class="gauge-main">
          <div>
            <span class="gauge-kicker">${escapeHtml(scoreLabel)} / TOTAL</span>
            <div class="gauge-value"><b>${score}</b><span>/ ${max}</span></div>
          </div>
          <div class="gauge-state">
            <span class="gauge-state-mark"></span>
            <strong>${escapeHtml(chart.bandLabel || '')}</strong>
          </div>
        </div>
        <div class="gauge-scale">
          <div class="gauge-track">
            <div class="gauge-fill" style="width:${pct}%"></div>
            <div class="gauge-marker" style="left:${pct}%"></div>
          </div>
          <div class="gauge-ticks">${labels}</div>
        </div>
      </div>`;
  }

  function mutedColorFor(tone) {
    return {
      ink: '#8cb7ff',
      lilac: '#b8a4f5',
      coral: '#f0a1a5',
      sage: '#8be3b0',
      butter: '#e7d574',
      sky: '#88d9e4'
    }[tone] || '#92978a';
  }

  function pairedChartHtml(dimensions) {
    return `<div class="paired-scale">${dimensions.map((dimension, index) => {
      const leftChosen = dimension.chosen === dimension.left.letter;
      const rightChosen = dimension.chosen === dimension.right.letter;
      const leftPct = dimension.left.pct;
      const rightPct = dimension.right.pct;
      // 中点出发的单向刻度：marker 处于右侧占比处，色块只画中点到 marker 的一段，
      // 让「偏向哪一侧、偏了多少」一眼可读。
      const marker = Math.max(0, Math.min(100, rightPct));
      const fillLeft = Math.min(50, marker);
      const fillWidth = Math.abs(marker - 50);
      return `
        <article class="paired-row">
          <div class="paired-top">
            <div class="paired-axis"><span>${pad(index + 1)}</span>${escapeHtml(dimension.label || `${dimension.left.letter}/${dimension.right.letter}`)}</div>
            <span class="paired-badge">${escapeHtml(dimension.chosen)}</span>
          </div>
          <div class="paired-poles">
            <span class="paired-side${leftChosen ? ' is-chosen' : ''}"><b>${dimension.left.letter}</b>${escapeHtml(dimension.left.name)}</span>
            <span class="paired-side${rightChosen ? ' is-chosen' : ''}">${escapeHtml(dimension.right.name)}<b>${dimension.right.letter}</b></span>
          </div>
          <div class="paired-track" aria-hidden="true">
            <span class="paired-fill" style="left:${fillLeft}%;width:${fillWidth}%"></span>
            <span class="paired-marker" style="left:${marker}%"></span>
          </div>
          <div class="paired-percent">
            <span class="${leftChosen ? 'is-chosen' : ''}">${leftPct}%</span>
            <span class="${rightChosen ? 'is-chosen' : ''}">${rightPct}%</span>
          </div>
          <p class="paired-note">${escapeHtml(dimension.note)}</p>
        </article>`;
    }).join('')}</div>`;
  }

  function attachmentBarsHtml(chart) {
    return `<div class="trait-bars">${chart.items.map((item) => {
      const color = item.color || ATTACHMENT_BAR_COLORS[item.key] || '#b9ad9d';
      const valueText = item.valueText !== undefined ? item.valueText : `${item.pct}%`;
      return `
        <div class="trait-bar${item.highlight ? ' is-highlight' : ''}">
          <span class="trait-code">${escapeHtml(item.label)}</span>
          <span class="trait-name">${escapeHtml(item.name)}</span>
          <div class="trait-track"><span style="width:${item.pct}%;--bar-color:${color}"></span></div>
          <span class="trait-pct">${escapeHtml(valueText)}</span>
        </div>`;
    }).join('')}</div>`;
  }

  function roleSuffixFor(index) {
    if (isEnglish()) return [' · Primary', ' · Secondary', ' · Supporting'][index] || '';
    return ` ${['· 主方向', '· 次方向', '· 辅助'][index] || ''}`;
  }

  function chartAria(test, result) {
    // 雷达图 aria-label：英文下用「title — dims」拼，避免出现「Title的…」这种中式英文。
    if (isEnglish()) return `${T(test.title)} — ${T(result.dimsTitle || '')}`.trim();
    return `${test.title}的${result.dimsTitle}`;
  }

  function renderChart(result, test) {
    const chart = result.chart;
    if (!chart) return '';
    if (chart.type === 'paired') return pairedChartHtml(result.dimensions);
    if (chart.type === 'ranking') return rankingChartHtml(chart, result.tone, chartAria(test, result));
    if (chart.type === 'radar') {
      return radarChartSvg(chart, result.tone, chartAria(test, result));
    }
    if (chart.type === 'gauge') return gaugeChartSvg(chart, result.tone);
    if (chart.type === 'bars') return attachmentBarsHtml(chart);
    return '';
  }

  function renderBlock(block, index) {
    const eyebrowText = eyebrowFor(block.eyebrow);
    const eyebrow = eyebrowText ? `<p class="block-eyebrow">${escapeHtml(eyebrowText)}</p>` : '';
    const title = block.title ? `<h2>${escapeHtml(block.title)}</h2>` : '';
    const intro = block.intro ? `<p class="block-intro">${escapeHtml(block.intro)}</p>` : '';
    const type = block.type;
    const cls = `result-block ${type} span-${block.span || 12}`;

    if (type === 'prose') {
      return `<article class="${cls}">${eyebrow}${title}<p>${escapeHtml(block.body)}</p></article>`;
    }
    if (type === 'duo') {
      return `<article class="${cls}">${eyebrow}${title}<div class="duo-grid">${block.items.map((item) => `
        <div class="duo-item"><span>${escapeHtml(item.label)}</span><p>${escapeHtml(item.body)}</p></div>`).join('')}</div></article>`;
    }
    if (type === 'tags') {
      return `<article class="${cls}">${eyebrow}${title}<div class="tag-cloud">${block.items.map((item) => `<span>${escapeHtml(item)}</span>`).join('')}</div></article>`;
    }
    if (type === 'list') {
      return `<article class="${cls}">${eyebrow}${title}<ol class="clean-list">${block.items.map((item, itemIndex) => `
        <li><span>${pad(itemIndex + 1)}</span><p>${escapeHtml(item)}</p></li>`).join('')}</ol></article>`;
    }
    if (type === 'tips') {
      return `<article class="${cls}">${eyebrow}${title}<ol class="tips-list">${block.items.map((item, itemIndex) => `
        <li><span>${pad(itemIndex + 1)}</span><p>${escapeHtml(item)}</p></li>`).join('')}</ol></article>`;
    }
    if (type === 'roles') {
      return `<article class="${cls}">${eyebrow}${title}${intro}<div class="roles-grid">${block.items.map((item, itemIndex) => `
        <div class="role-item">
          <div class="role-top"><span class="role-code">${escapeHtml(item.code)}</span><span class="role-pct">${item.pct}%</span></div>
          <h3>${escapeHtml(item.name)}${roleSuffixFor(itemIndex)}</h3>
          <div class="role-tags">${item.roles.map((role) => `<span>${escapeHtml(role)}</span>`).join('')}</div>
        </div>`).join('')}</div></article>`;
    }
    return '';
  }

  function orderedBlocks(result, testId) {
    const blocks = result.blocks.map((block) => ({ ...block }));
    if (testId === 'mbti' || testId === 'bigfive') {
      const order = { prose: 0, tags: 1, duo: 2, list: 3, tips: 4 };
      blocks.sort((a, b) => (order[a.type] ?? 9) - (order[b.type] ?? 9));
    }
    // 自动配对：相邻两块并排各占一半，落单的占满整行，避免任何测试出现大片空白。
    const FULL = new Set(['tips', 'roles', 'note']);
    let i = 0;
    while (i < blocks.length) {
      const block = blocks[i];
      const next = blocks[i + 1];
      if (!FULL.has(block.type) && next && !FULL.has(next.type)) {
        block.span = 6;
        next.span = 6;
        i += 2;
      } else {
        block.span = 12;
        i += 1;
      }
    }
    return blocks;
  }

  function summaryQuoteFor(testId) {
    if (testId === 'mbti') return '类型不是一间房，而是一扇窗。你可以从这扇窗看自己，也可以随时打开别的窗。';
    if (testId === 'bigfive') return '五个维度不是五条评分线，而是你用来回应世界的五种手势。';
    if (testId === 'stress') return '你不需要先变得足够好，才配得到休息。';
    if (testId === 'attachment') return '你现在的样子，已经是你在过去的关系里，能为自己找到的最好保护。';
    if (testId === 'career') return '先找到让你眼睛发亮的事，再把能力、机会和现实慢慢叠上去。';
    if (testId === 'scl90') return '症状是身体和情绪写给你的信，不是对你的判决。';
    if (testId === 'phq9') return '低潮不是你的错，也不该由你一个人处理。';
    if (testId === 'pdq4') return '人格不是牢笼，是你一路学会的生存方式；它可以被看见，也可以被调整。';
    if (testId === 'gad7') return '担忧不是你的敌人，它只是太用力地想保护你。';
    if (testId === 'mdq') return '那些「不一样的时候」，不需要被否认，也不需要被害怕。';
    if (testId === 'itq') return '创伤改变的是你的警报系统，而不是你这个人。';
    if (testId === 'bdi2') return '低潮不是你的错，也不该由你一个人处理。';
    if (testId === 'cesd') return '情绪不是天气，但也不是判决；它更像一段需要被照料的时期。';
    if (testId === 'dass21') return '抑郁、焦虑和压力常常一起来，也可以分别被照顾。';
    if (testId === 'hamd') return '自评能帮你整理感受，真正的评估仍需要一次认真的对话。';
    if (testId === 'bai') return '身体的警报很真实，但它不一定意味着危险。';
    if (testId === 'stai') return '此刻的紧张会过去，长期的担忧也可以被慢慢松动。';
    if (testId === 'pdss') return '惊恐是一次假警报，不必因此把生活越缩越小。';
    if (testId === 'lsas') return '你不需要变得外向，只需要拿回选择靠近或退后的自由。';
    if (testId === 'ocir') return '想法不等于意图，仪式也不是你必须独自对抗的东西。';
    if (testId === 'pswq') return '担忧不是你的敌人，它只是太用力地想保护你。';
    return '你不必成为某种人，你只需要更清楚地成为自己。';
  }

  function historyDimsHtml(record) {
    const dims = record.result && record.result.dimensions;
    if (!Array.isArray(dims) || !dims.length) return '';

    const items = dims.slice(0, 12).map((dimension) => {
      const name = dimension.short || dimension.name || dimension.label || dimension.code || '';
      if (!name) return '';
      let value = dimension.valueText;
      if (value === undefined || value === null || value === '') {
        if (typeof dimension.score === 'number') value = `${dimension.score} 分`;
        else if (typeof dimension.pct === 'number') value = `${dimension.pct}%`;
        else if (dimension.left && dimension.right) value = `${dimension.left.pct}% / ${dimension.right.pct}%`;
      }
      if (value === undefined || value === null || value === '') return '';
      const highlight = dimension.highlight === true
        || (typeof dimension.score === 'number' && dimension.score >= 2);
      const note = dimension.note || '';
      return `<span class="history-dim${highlight ? ' is-highlight' : ''}"${note ? ` title="${escapeHtml(note)}"` : ''}>${escapeHtml(String(name))} <b>${escapeHtml(String(value))}</b></span>`;
    }).filter(Boolean).join('');

    if (!items) return '';
    const more = dims.length > 12 ? `<span class="history-dim-more">+${dims.length - 12}</span>` : '';
    return `<span class="history-dims">${items}${more}</span>`;
  }

  // 某份测试的历史记录：结果页与测试介绍页共用同一份模板。
  // options.currentId 用于标出「当前」这次；测试介绍页没有当前记录，传空即可。
  function historySectionHtml(testId, options) {
    const opts = options || {};
    const test = testById(testId);
    if (!test) return '';
    const tone = opts.tone || test.tone;
    const items = state.records.filter((item) => item.testId === testId);
    if (!items.length) return '';

    const rows = items.map((item) => {
      const isCurrent = opts.currentId !== undefined && item.id === opts.currentId;
      // 历史卡片里主结果要足够醒目：中文短词（如「焦虑型」「筛查阳性」）按正常字号，
      // 只有真正过长的文本才降为小字，避免沿用结果页大数字的 valueSizeClass 规则。
      const isLongValue = Array.from(String(item.result.displayValue || '')).length > 6;
      return `
        <div class="history-row${isCurrent ? ' is-current' : ''}">
          <a class="history-link" href="#/records/${item.id}" aria-label="查看 ${escapeHtml(formatRecordDate(item.createdAt))} 的${escapeHtml(test.title)}结果">
            <span class="history-meta">
              <time datetime="${escapeHtml(item.createdAt)}">${escapeHtml(formatRecordDate(item.createdAt))}</time>
              <span class="history-state">${isCurrent ? '当前' : '查看 →'}</span>
            </span>
            <span class="history-main">
              <span class="history-value${isLongValue ? ' is-long' : ''}">${escapeHtml(item.result.displayValue)}</span>
              <span class="history-headline">${escapeHtml(item.result.headline)}</span>
            </span>
            ${historyDimsHtml(item)}
          </a>
          <button class="history-delete" type="button" data-delete-record="${item.id}" aria-label="删除这条记录" title="删除这次记录">
            ${iconSvg('trash', 'icon', '0 0 24 24')}<span>删除</span>
          </button>
        </div>`;
    }).join('');

    return `
      <section class="result-history tone-${tone}">
        <div class="history-head">
          <div>
            <p class="panel-eyebrow">${uiCopy('历史记录', 'LOCAL HISTORY / HISTORY')}</p>
            <h2>这份测试做过 ${items.length} 次</h2>
          </div>
          <p class="history-note">点开任意一次查看当时的结果；删除只影响这一条。</p>
        </div>
        <div class="history-list">${rows}</div>
      </section>`;
  }

  function renderIntroHistory(test) {
    if (!els.introHistory || !test) return;
    els.introHistory.innerHTML = historySectionHtml(test.id, { tone: test.tone });
  }

  // 结果正文模板：结果页与「我的记录」页内展开共用同一份渲染，保证两处内容一致。
  function buildResultHtml(record) {
    const test = testById(record.testId);
    const result = record.result;
    const tone = result.tone || test.tone;
    const valueClass = valueSizeClass(result.displayValue);
    const blocks = orderedBlocks(result, test.id);
    const tipsBlock = result.blocks.find((block) => block.type === 'tips' && block.items && block.items.length);
    const firstStep = tipsBlock ? tipsBlock.items[0] : '';
    const noteText = result.note || test.note;
    const noteBarHtml = noteText ? `<p class="result-note-bar">${escapeHtml(noteText)}</p>` : '';
    const isPairedChart = result.chart && result.chart.type === 'paired';
    // 测试名称作为小字标签，只保留测试内容本身，去掉「· 近两周」这类时间后缀。
    const testName = T(String(result.label || test.title).split(' · ')[0]);
    // 临床量表按结果严重程度着色（0 平稳 → 4 重度）；人格、关系类结果没有轻重之分，保持正文色。
    const severity = Number.isInteger(result.severity) && result.severity >= 0 && result.severity <= 4
      ? ` sev-${result.severity}`
      : '';

    return `
      <div class="result-report tone-${tone}">
        <div class="report-system-line">
          <span>[ ${uiCopy('结果 / 已就绪', 'OUTPUT / READY')} ]</span>
          <span>${uiCopy('本地存档', 'LOCAL ARCHIVE')} <i class="status-led status-led--mint"></i></span>
        </div>

        <section class="result-hero tone-${tone}">
          <div class="result-hero-copy">
            <p class="result-test-name">${escapeHtml(testName)}</p>
            <h1 class="result-headline${severity}" tabindex="-1">${escapeHtml(result.headline)}</h1>
            <p class="result-tagline">${escapeHtml(result.tagline)}</p>
            <time class="result-date" datetime="${escapeHtml(record.createdAt)}">${escapeHtml(formatDate(record.createdAt))}</time>
          </div>
          <div class="result-art" aria-hidden="true">
            <span class="result-art-ring"></span>
            <span class="result-number-line">
              <span class="result-value ${valueClass}">${escapeHtml(result.displayValue)}</span>
              ${result.displayUnit ? `<span class="result-unit">${escapeHtml(result.displayUnit)}</span>` : ''}
            </span>
            <span class="result-value-caption">${escapeHtml(result.displayCaption)}</span>
            <span class="result-spark">✦</span>
            <span class="result-art-plus plus-a">+</span>
            <span class="result-art-plus plus-b">+</span>
          </div>
        </section>

        <div class="result-actionbar">
          <button class="btn btn-ink" type="button" data-result-action="download">
            ${iconSvg('download', 'icon icon-sm', '0 0 24 24')}
            保存结果卡片
          </button>
          <button class="btn btn-ghost" type="button" data-result-action="retake">
            ${iconSvg('refresh', 'icon icon-sm', '0 0 24 24')}
            重新测试
          </button>
          <a class="btn btn-ghost" href="#/records">
            <svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><use href="#icon-list"></use></svg>
            其他记录
          </a>
        </div>

        <div class="result-analysis">
          <section class="panel result-chart-card">
            <p class="panel-eyebrow">${uiCopy('数据拓印', 'YOUR PATTERN / DATA IMPRINT')}</p>
            <h2>${escapeHtml(result.dimsTitle)}</h2>
            ${isPairedChart ? noteBarHtml : ''}
            ${renderChart(result, test)}
            ${isPairedChart ? '' : noteBarHtml}
          </section>
          <aside class="panel result-summary-card">
            <p class="panel-eyebrow">${uiCopy('摘要', 'IN SHORT / SUMMARY')}</p>
            <h2>这份结果想告诉你</h2>
            <p>${escapeHtml(result.summary)}</p>
            <p class="summary-quote">${escapeHtml(summaryQuoteFor(test.id))}</p>
            ${firstStep ? `<div class="summary-step"><span>${uiCopy('现在就可以', 'DO IT NOW / NEXT ACTION')}</span><p>${escapeHtml(firstStep)}</p></div>` : ''}
          </aside>
        </div>

        <div class="result-blocks layout-${test.id}">
          ${blocks.map(renderBlock).join('')}
        </div>
      </div>`;
  }

  // 结果正文里的交互：下载卡片 / 复制 / 重测 / 历史删除。
  // root 可以是结果页容器，也可以是记录页内展开的详情容器。
  function bindResultActions(root, record) {
    const downloadButton = $('[data-result-action="download"]', root);
    const copyButton = $('[data-result-action="copy"]', root);
    const retakeButton = $('[data-result-action="retake"]', root);
    if (downloadButton) downloadButton.addEventListener('click', () => downloadShareCard(record, downloadButton));
    if (copyButton) copyButton.addEventListener('click', () => copyResult(record, copyButton));
    if (retakeButton) retakeButton.addEventListener('click', () => {
      window.location.hash = `#/test/${record.testId}`;
    });

    const historyList = $('.result-history', root);
    if (historyList) {
      historyList.addEventListener('click', (event) => {
        const deleteButton = event.target.closest('[data-delete-record]');
        if (!deleteButton) return;
        event.preventDefault();
        event.stopPropagation();
        deleteRecord(deleteButton.dataset.deleteRecord);
      });
    }
  }

  function renderResult(record) {
    record = upgradeRecordInState(record);
    const test = testById(record.testId);
    els.resultContent.innerHTML = buildResultHtml(record);

    const savedNote = $('.saved-note');
    if (savedNote) {
      savedNote.innerHTML = state.storageOk
        ? '<svg class="icon icon-xs" viewBox="0 0 24 24" aria-hidden="true"><use href="#icon-check"></use></svg> 已保存到「我的记录」'
        : '仅保留在本次打开中';
    }

    renderNextTests(test.id);
    bindResultActions(els.resultContent, record);

    window.setTimeout(() => {
      const headline = $('.result-headline', els.resultContent);
      if (headline) headline.focus({ preventScroll: true });
    }, 80);
  }

  function renderNextTests(currentId) {
    const current = testById(currentId);
    const others = DATA.tests
      .filter((test) => test.id !== currentId)
      .sort((a, b) => {
        const aSame = current && a.category === current.category ? 1 : 0;
        const bSame = current && b.category === current.category ? 1 : 0;
        return bSame - aSame;
      })
      .slice(0, 3);
    els.nextTests.innerHTML = others.map((test) => `
      <a class="next-test tone-${test.tone}" href="#/test/${test.id}" draggable="false">
        <span>MODULE ${test.no} / ${escapeHtml(test.category)}</span>
        <h3>${escapeHtml(test.title)}</h3>
        <span>进入模块 ${iconSvg('arrow', 'icon', '0 0 24 24')}</span>
      </a>`).join('');
  }

  function buildCopyText(record) {
    const test = testById(record.testId);
    const result = record.result;
    return [
      `【心镜 · ${test.title}】`,
      `${result.displayValue}${result.displayUnit || ''}${result.displayCaption ? ` · ${result.displayCaption}` : ''}`,
      result.headline,
      '',
      result.summary,
      '',
      `—— 心镜 InnerScope · 答案只留在你这里`
    ].join('\n');
  }

  async function copyResult(record, button) {
    const text = buildCopyText(record);
    const original = button.innerHTML;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '-999px';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        textarea.remove();
      }
      button.innerHTML = '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><use href="#icon-check"></use></svg> 已复制';
      showToast('结果文字已复制到剪贴板');
      window.setTimeout(() => { button.innerHTML = original; }, 1800);
    } catch (error) {
      showToast('复制失败，请手动选择文字');
    }
  }

  /* ---------------- Share card ---------------- */

  // Canvas 矢量图标：透明底、纯色填充，缩放后依然清晰，不依赖 emoji 字体。
  function drawCanvasIcon(ctx, type, x, y, size, color) {
    ctx.save();
    ctx.translate(x, y);
    const s = size;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    switch (type) {
      case 'heart': {
        const r = s * 0.28;
        ctx.beginPath();
        ctx.arc(s * 0.32, s * 0.36, r, 0, Math.PI * 2);
        ctx.arc(s * 0.68, s * 0.36, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(s * 0.07, s * 0.44);
        ctx.lineTo(s * 0.93, s * 0.44);
        ctx.lineTo(s * 0.5, s * 0.97);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'spark': {
        ctx.beginPath();
        ctx.moveTo(s * 0.5, 0);
        ctx.quadraticCurveTo(s * 0.6, s * 0.4, s, s * 0.5);
        ctx.quadraticCurveTo(s * 0.6, s * 0.6, s * 0.5, s);
        ctx.quadraticCurveTo(s * 0.4, s * 0.6, 0, s * 0.5);
        ctx.quadraticCurveTo(s * 0.4, s * 0.4, s * 0.5, 0);
        ctx.fill();
        break;
      }
      case 'star': {
        ctx.beginPath();
        for (let i = 0; i < 10; i += 1) {
          const radius = i % 2 === 0 ? s * 0.5 : s * 0.22;
          const angle = -Math.PI / 2 + (i * Math.PI) / 5;
          const px = s / 2 + Math.cos(angle) * radius;
          const py = s / 2 + Math.sin(angle) * radius;
          i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'leaf': {
        ctx.beginPath();
        ctx.moveTo(s * 0.12, s * 0.88);
        ctx.bezierCurveTo(s * 0.05, s * 0.35, s * 0.4, s * 0.02, s * 0.94, s * 0.08);
        ctx.bezierCurveTo(s * 0.98, s * 0.62, s * 0.65, s * 0.95, s * 0.12, s * 0.88);
        ctx.fill();
        ctx.strokeStyle = '#f7f4ec';
        ctx.lineWidth = Math.max(1, s * 0.055);
        ctx.beginPath();
        ctx.moveTo(s * 0.16, s * 0.84);
        ctx.lineTo(s * 0.8, s * 0.2);
        ctx.stroke();
        break;
      }
      case 'wave': {
        ctx.lineWidth = Math.max(2, s * 0.14);
        for (let row = 0; row < 3; row += 1) {
          const baseY = s * (0.28 + row * 0.22);
          ctx.beginPath();
          ctx.moveTo(s * 0.08, baseY);
          ctx.bezierCurveTo(s * 0.28, baseY - s * 0.16, s * 0.42, baseY + s * 0.16, s * 0.62, baseY);
          ctx.bezierCurveTo(s * 0.78, baseY - s * 0.14, s * 0.86, baseY + s * 0.08, s * 0.94, baseY);
          ctx.stroke();
        }
        break;
      }
      case 'compass': {
        ctx.lineWidth = Math.max(2, s * 0.1);
        ctx.beginPath();
        ctx.arc(s / 2, s / 2, s * 0.42, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(s * 0.72, s * 0.28);
        ctx.lineTo(s * 0.58, s * 0.58);
        ctx.lineTo(s * 0.28, s * 0.72);
        ctx.lineTo(s * 0.42, s * 0.42);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'chat': {
        const r = s * 0.18;
        ctx.beginPath();
        ctx.moveTo(r, 0);
        ctx.arcTo(s, 0, s, s * 0.72, r);
        ctx.arcTo(s, s * 0.72, 0, s * 0.72, r);
        ctx.arcTo(0, s * 0.72, 0, 0, r);
        ctx.arcTo(0, 0, s, 0, r);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(s * 0.22, s * 0.68);
        ctx.lineTo(s * 0.18, s * 0.96);
        ctx.lineTo(s * 0.44, s * 0.68);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'bars': {
        const heights = [0.42, 0.72, 0.95];
        ctx.fillStyle = color;
        heights.forEach((h, i) => {
          ctx.fillRect(s * (0.1 + i * 0.3), s * (1 - h), s * 0.2, s * h);
        });
        break;
      }
      case 'dot':
      default: {
        ctx.beginPath();
        ctx.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
    }
    ctx.restore();
  }

  function wrapCanvasText(ctx, text, maxWidth, maxLines) {
    const chars = Array.from(String(text || ''));
    const lines = [];
    let line = '';
    chars.forEach((char) => {
      const testLine = line + char;
      if (ctx.measureText(testLine).width > maxWidth && line) {
        lines.push(line);
        line = char;
      } else {
        line = testLine;
      }
    });
    if (line) lines.push(line);
    if (lines.length > maxLines) {
      const limited = lines.slice(0, maxLines);
      let last = limited[limited.length - 1];
      while (ctx.measureText(`${last}…`).width > maxWidth && last.length) {
        last = last.slice(0, -1);
      }
      limited[limited.length - 1] = `${last}…`;
      return limited;
    }
    return lines;
  }

  function shareMetrics(record) {
    const result = record.result;
    const test = testById(record.testId);
    if (test.id === 'mbti') {
      return result.dimensions.map((dimension) => {
        const chosen = dimension.chosen === dimension.left.letter ? dimension.left : dimension.right;
        const other = dimension.chosen === dimension.left.letter ? dimension.right : dimension.left;
        return {
          label: `${dimension.label} · ${dimension.left.letter}/${dimension.right.letter}`,
          pct: chosen.pct,
          text: `${chosen.letter} ${chosen.pct}% · ${other.letter} ${other.pct}%`
        };
      });
    }
    if (test.id === 'career') {
      return [...result.dimensions].sort((a, b) => b.pct - a.pct).slice(0, 5).map((dimension) => ({
        label: `${dimension.code} · ${dimension.name}`,
        pct: dimension.pct,
        text: `${dimension.pct}%`
      }));
    }
    const dims = [...result.dimensions];
    if (['attachment', 'bigfive', 'scl90', 'phq9', 'pdq4',
      'bdi2', 'cesd', 'dass21', 'hamd', 'bai', 'stai', 'pdss', 'lsas', 'ocir', 'pswq'].includes(test.id)) {
      dims.sort((a, b) => b.pct - a.pct);
    }
    return dims.slice(0, 5).map((dimension) => ({
      label: dimension.name,
      pct: dimension.pct,
      text: dimension.valueText !== undefined ? dimension.valueText : `${dimension.pct}%`
    }));
  }

  async function downloadShareCard(record, button) {
    const test = testById(record.testId);
    const result = record.result;
    const original = button.innerHTML;
    button.disabled = true;
    button.innerHTML = T('生成中…');
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;

      // A4 纵向比例（210:297）。字号整体放大、分区用彩色图标引导，
      // 手机上缩小到一屏宽时正文依然能读清。
      const width = 840;
      const height = 1188;
      const exportScale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = width * exportScale;
      canvas.height = height * exportScale;
      const ctx = canvas.getContext('2d');
      ctx.scale(exportScale, exportScale);
      ctx.textBaseline = 'alphabetic';

      const darken = (hex, factor) => {
        const value = parseInt(hex.slice(1), 16);
        const r = Math.round(((value >> 16) & 255) * factor);
        const g = Math.round(((value >> 8) & 255) * factor);
        const b = Math.round((value & 255) * factor);
        return `rgb(${r}, ${g}, ${b})`;
      };
      const accent = darken(chartColorFor(result.tone || test.tone), 0.6);
      const palette = ['#2f8f83', '#d96a58', '#7b63b8', '#c08a2e', '#5f9a5b'];
      const uiFont = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Segoe UI", sans-serif';
      const margin = 60;
      const contentWidth = width - margin * 2;
      const ink = '#202620';
      const muted = '#556057';
      const dim = '#838b80';
      const rule = '#dcd8cd';

      ctx.fillStyle = '#f7f4ec';
      ctx.fillRect(0, 0, width, height);

      // 外框 + 顶部彩色分段条
      ctx.strokeStyle = rule;
      ctx.lineWidth = 1;
      ctx.strokeRect(23.5, 23.5, width - 47, height - 47);
      const stripeWidth = (width - 48) / palette.length;
      palette.forEach((color, i) => {
        ctx.fillStyle = color;
        ctx.fillRect(24 + i * stripeWidth, 24, stripeWidth - 2, 6);
      });

      // 页眉
      ctx.fillStyle = accent;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(margin, 62, 48, 48, 10);
      else ctx.rect(margin, 62, 48, 48);
      ctx.fill();
      drawCanvasIcon(ctx, 'heart', margin + 12, 74, 24, '#fffdf6');
      ctx.fillStyle = ink;
      ctx.font = `700 30px ${uiFont}`;
      ctx.fillText(T('心镜'), margin + 62, 91);
      ctx.fillStyle = dim;
      ctx.font = `600 13px ${uiFont}`;
      ctx.fillText(uiCopy('心镜 / 结果报告', 'INNER SCOPE / RESULT REPORT'), margin + 63, 111);
      ctx.textAlign = 'right';
      ctx.fillStyle = muted;
      ctx.font = `600 18px ${uiFont}`;
      ctx.fillText(formatDate(record.createdAt), width - margin, 88);
      ctx.fillStyle = dim;
      ctx.font = `500 13px ${uiFont}`;
      ctx.fillText(`MODULE ${test.no} / ${T(test.category)}`, width - margin, 111);
      ctx.textAlign = 'left';
      ctx.fillStyle = rule;
      ctx.fillRect(margin, 140, contentWidth, 1);

      // 主结果
      drawCanvasIcon(ctx, 'spark', margin, 164, 18, palette[3]);
      ctx.fillStyle = accent;
      ctx.font = `700 17px ${uiFont}`;
      ctx.fillText(`[ ${T(result.label)} ]`, margin + 28, 179);

      const value = T(String(result.displayValue));
      const hasChinese = /[\u4e00-\u9fa5]/.test(value);
      const valueSize = hasChinese ? 92 : Array.from(value).length >= 4 ? 116 : 148;
      ctx.fillStyle = accent;
      ctx.font = `700 ${valueSize}px ${uiFont}`;
      ctx.fillText(value, margin - 2, 310);
      const valueWidth = ctx.measureText(value).width;
      if (result.displayUnit) {
        ctx.fillStyle = muted;
        ctx.font = `600 28px ${uiFont}`;
        ctx.fillText(T(result.displayUnit), margin + valueWidth + 14, 306);
      }
      ctx.fillStyle = dim;
      ctx.font = `600 17px ${uiFont}`;
      ctx.fillText(`${T(result.displayCaption || '')} / ${test.count} QUESTIONS`, margin + 2, 348);

      // 标题与副标题：固定分区，超长文本按行数截断，避免挤占下方内容
      ctx.fillStyle = ink;
      ctx.font = `700 46px ${uiFont}`;
      wrapCanvasText(ctx, T(result.headline), contentWidth - 8, 2).forEach((line, index) => {
        ctx.fillText(line, margin, 412 + index * 54);
      });
      ctx.fillStyle = muted;
      ctx.font = `400 23px ${uiFont}`;
      wrapCanvasText(ctx, T(result.tagline), contentWidth - 8, 2).forEach((line, index) => {
        ctx.fillText(line, margin, 510 + index * 30);
      });

      ctx.fillStyle = rule;
      ctx.fillRect(margin, 572, contentWidth, 1);

      // 结论摘要
      drawCanvasIcon(ctx, 'chat', margin, 594, 22, palette[1]);
      ctx.fillStyle = palette[1];
      ctx.font = `700 16px ${uiFont}`;
      ctx.fillText(T('01 / 结论'), margin + 32, 612);
      ctx.fillStyle = ink;
      ctx.font = `700 28px ${uiFont}`;
      ctx.fillText(T('这份结果想告诉你'), margin, 652);
      ctx.fillStyle = muted;
      ctx.font = `400 22px ${uiFont}`;
      wrapCanvasText(ctx, T(result.summary), contentWidth - 8, 3).forEach((line, index) => {
        ctx.fillText(line, margin, 692 + index * 34);
      });

      ctx.fillStyle = rule;
      ctx.fillRect(margin, 792, contentWidth, 1);

      // 维度条：每行独立彩色圆点与进度条
      drawCanvasIcon(ctx, 'bars', margin, 814, 22, palette[0]);
      ctx.fillStyle = palette[0];
      ctx.font = `700 16px ${uiFont}`;
      ctx.fillText(T('02 / 维度'), margin + 32, 832);
      const metrics = shareMetrics(record);
      metrics.forEach((metric, index) => {
        const color = palette[index % palette.length];
        const rowY = 872 + index * 42;
        drawCanvasIcon(ctx, 'dot', margin, rowY - 13, 12, color);
        ctx.fillStyle = ink;
        ctx.font = `600 21px ${uiFont}`;
        ctx.fillText(T(metric.label), margin + 22, rowY);
        ctx.textAlign = 'right';
        ctx.fillStyle = muted;
        ctx.font = `600 19px ${uiFont}`;
        ctx.fillText(T(metric.text), width - margin, rowY);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#e4e0d5';
        ctx.fillRect(margin, rowY + 10, contentWidth, 8);
        ctx.fillStyle = color;
        ctx.fillRect(margin, rowY + 10, Math.max(4, contentWidth * (metric.pct / 100)), 8);
      });

      // 页脚
      ctx.fillStyle = rule;
      ctx.fillRect(margin, 1080, contentWidth, 1);
      const quote = T('你不需要被定义，允许自己复杂。');
      ctx.font = `600 21px ${uiFont}`;
      ctx.fillStyle = ink;
      ctx.textAlign = 'center';
      ctx.fillText(quote, width / 2, 1114);
      ctx.textAlign = 'left';
      const quoteWidth = ctx.measureText(quote).width;
      drawCanvasIcon(ctx, 'spark', (width - quoteWidth) / 2 - 28, 1098, 14, palette[3]);
      drawCanvasIcon(ctx, 'star', (width + quoteWidth) / 2 + 14, 1098, 14, palette[4]);
      ctx.fillStyle = ink;
      ctx.font = `700 15px ${uiFont}`;
      ctx.fillText(T('心镜 InnerScope'), margin, 1140);
      ctx.fillStyle = dim;
      ctx.font = `500 12px ${uiFont}`;
      ctx.fillText(uiCopy('答案只留在本机', 'ANSWERS STAY ON THIS DEVICE'), margin, 1157);
      ctx.textAlign = 'right';
      ctx.fillText(uiCopy('没有标准答案，按你的节奏。', 'NO RIGHT ANSWERS. TAKE YOUR TIME.'), width - margin, 1157);
      ctx.textAlign = 'left';

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Canvas export failed');
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      const safeTitle = `${T(test.title)}-${T(result.displayValue)}`.replace(/[\\/:*?"<>|]/g, '-');
      anchor.download = `${T('心镜')}-${safeTitle}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      showToast('结果卡片已生成');
    } catch (error) {
      console.error(error);
      showToast('卡片生成失败，请稍后再试');
    } finally {
      button.disabled = false;
      button.innerHTML = original;
    }
  }

  /* ---------------- Records ---------------- */

  function renderRecords() {
    updateRecordBadge();
    updateRecordsDevice();
    if (!els.recordsList) return;
    // 回到列表时重新露出页头（查看单条详情时会收起）。
    if (els.recordsHead) els.recordsHead.hidden = false;
    // 记录页按测试去重，每份测试只展示最近一次；完整历史在结果页查看。
    const records = latestPerTest(state.records);
    if (!records.length) {
      if (els.recordsRecent) els.recordsRecent.hidden = true;
      els.recordsList.innerHTML = `
        <div class="records-empty">
          <div class="records-empty-icon"><svg viewBox="0 0 32 32" aria-hidden="true"><use href="#icon-inbox"></use></svg></div>
          <h2>这里还空着</h2>
          <p>完成一份测试之后，它会安静地留在这里。只在这台设备上，只有你能看见。</p>
          <a class="btn btn-ink" href="#/discover">去挑一份测试 ${iconSvg('arrow', 'icon icon-sm', '0 0 24 24')}</a>
        </div>`;
      if (els.recordsActions) els.recordsActions.hidden = true;
      return;
    }

    if (els.recordsRecent) els.recordsRecent.hidden = false;
    els.recordsList.innerHTML = records.map((record) => {
      const test = testById(record.testId);
      const result = record.result;
      const tone = result.tone || test.tone;
      const valueClass = valueSizeClass(result.displayValue);
      return `
        <div class="record-card tone-${tone}">
          <a class="record-card-link" href="#/records/history/${record.id}" data-record-open="${record.id}">
            <div class="record-top">
              <div class="record-ident">
                <span class="record-code" data-record-filter="${escapeHtml(test.category)}" title="在测试库中查看「${escapeHtml(test.category)}」">${escapeHtml(TEST_CODES[test.id] || test.no)}</span>
                <span class="record-title" title="${escapeHtml(test.title)}">${escapeHtml(test.title)}</span>
              </div>
              <time datetime="${escapeHtml(record.createdAt)}">完成于 ${formatRecordDate(record.createdAt)}</time>
            </div>
            <div class="record-main">
              <span class="record-value${valueClass === 'value-long' ? ' is-long' : ''}">${escapeHtml(result.displayValue)}</span>
              <h2>${escapeHtml(result.headline)}</h2>
            </div>
          </a>
          <button class="record-delete" type="button" data-delete-record="${record.id}" aria-label="删除这条记录" title="删除这条记录">
            ${iconSvg('trash', 'icon', '0 0 24 24')}
          </button>
        </div>`;
    }).join('');
    if (els.recordsActions) els.recordsActions.hidden = false;
    renderRecordFactor();
  }

  // 「我的记录」页下方：按测试选择，展示该测试的历次因子对比表。
  function renderRecordFactor() {
    if (!els.recordFactor) return;
    const withDims = state.records.filter((record) =>
      record.result && Array.isArray(record.result.dimensions) && record.result.dimensions.length
    );
    const tests = [];
    const seen = new Set();
    withDims.forEach((record) => {
      if (!seen.has(record.testId)) {
        seen.add(record.testId);
        tests.push(record);
      }
    });
    if (!tests.length) {
      els.recordFactor.hidden = true;
      return;
    }
    els.recordFactor.hidden = false;
    let stored = '';
    try {
      stored = window.localStorage.getItem(FACTOR_SELECT_KEY) || '';
    } catch (_) { /* 隐私模式下忽略 */ }
    const current = els.recordFactorSelect.value || stored;
    els.recordFactorSelect.innerHTML = tests.map((record) => {
      const test = testById(record.testId);
      return `<option value="${escapeHtml(record.testId)}">${escapeHtml(test ? test.title : record.testId)}</option>`;
    }).join('');
    const testId = seen.has(current) ? current : tests[0].testId;
    els.recordFactorSelect.value = testId;
    try {
      window.localStorage.setItem(FACTOR_SELECT_KEY, testId);
    } catch (_) { /* 隐私模式下忽略 */ }

    const rows = withDims
      .filter((record) => record.testId === testId)
      .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    const latest = rows[rows.length - 1];
    const dims = latest.result.dimensions;
    // 末尾补一个空列吸收剩余宽度，让日期列紧贴因子名称列左侧排布。
    const tailSpacer = '<th class="factor-spacer" aria-hidden="true"></th>';
    const header = `<thead><tr><th class="factor-name" aria-label="${escapeHtml(T('因子名称'))}"></th>${rows.map((record) => {
      const parts = formatRecordDate(record.createdAt).split(' · ');
      const day = parts[0];
      const time = parts.slice(1).join(' · ');
      return `<th class="factor-date"><span class="factor-date-day">${escapeHtml(day)}</span>${time ? `<span class="factor-date-time">${escapeHtml(time)}</span>` : ''}</th>`;
    }).join('')}${tailSpacer}</tr></thead>`;
    const body = dims.map((dimension) => {
      const cells = rows.map((record, index) => {
        const dim = record.result.dimensions.find((item) => item.key === dimension.key);
        let value = '–';
        let numeric = null;
        if (dim) {
          if (dim.valueText !== undefined && dim.valueText !== null && dim.valueText !== '') value = dim.valueText;
          else if (typeof dim.score === 'number') value = `${dim.score}`;
          else if (typeof dim.pct === 'number') value = `${dim.pct}%`;
          if (typeof dim.score === 'number') numeric = dim.score;
          else if (typeof dim.pct === 'number') numeric = dim.pct;
          else numeric = parseFloat(value);
        }
        // 最新一列与上一列比较，只标上升 / 下降；持平不显示箭头。
        let arrow = '';
        if (index === rows.length - 1 && index > 0 && numeric !== null) {
          const prev = rows[index - 1].result.dimensions.find((item) => item.key === dimension.key);
          let prevNumeric = null;
          if (prev) {
            if (typeof prev.score === 'number') prevNumeric = prev.score;
            else if (typeof prev.pct === 'number') prevNumeric = prev.pct;
            else prevNumeric = parseFloat(prev.valueText);
          }
          if (prevNumeric !== null && !Number.isNaN(prevNumeric)) {
            if (numeric > prevNumeric) arrow = '↑';
            else if (numeric < prevNumeric) arrow = '↓';
          }
        }
        return `<td class="factor-cell">${escapeHtml(String(value))}${arrow ? `<span class="factor-arrow">${arrow}</span>` : ''}</td>`;
      }).join('');
      return `<tr><td class="factor-name">${escapeHtml(dimension.name || dimension.short || dimension.key)}</td>${cells}<td class="factor-spacer" aria-hidden="true"></td></tr>`;
    }).join('');
    els.recordFactorTable.innerHTML = `<table class="factor-table">${header}<tbody>${body}</tbody></table>`;
  }

  // 在「我的记录」页内展开某条结果：不切换到独立结果页，顶部导航与标题保持不变。
  // 先看这份测试的历史列表，点其中一条才进入详细结果。
  function openRecordHistory(record) {
    if (!record || !els.recordsDetail || !els.recordsDetailContent) return false;
    record = upgradeRecordInState(record);
    state.activeRecord = record;
    state.recordsDetailMode = 'history';
    const test = testById(record.testId);
    els.recordsDetailContent.innerHTML = historySectionHtml(record.testId, {
      tone: test ? test.tone : record.result.tone
    });
    bindResultActions(els.recordsDetailContent, record);
    if (els.recordsHead) els.recordsHead.hidden = true;
    if (els.recordFactor) els.recordFactor.hidden = true;
    if (els.recordsList) els.recordsList.hidden = true;
    if (els.recordsRecent) els.recordsRecent.hidden = true;
    if (els.recordsActions) els.recordsActions.hidden = true;
    els.recordsDetail.hidden = false;
    updateRecordBadge();
    return true;
  }

  function openRecordDetail(record) {
    if (!record || !els.recordsDetail || !els.recordsDetailContent) return false;
    record = upgradeRecordInState(record);
    state.activeRecord = record;
    state.recordsDetailMode = 'detail';
    els.recordsDetailContent.innerHTML = buildResultHtml(record);
    bindResultActions(els.recordsDetailContent, record);
    if (els.recordsHead) els.recordsHead.hidden = true;
    if (els.recordFactor) els.recordFactor.hidden = true;
    if (els.recordsList) els.recordsList.hidden = true;
    if (els.recordsRecent) els.recordsRecent.hidden = true;
    if (els.recordsActions) els.recordsActions.hidden = true;
    els.recordsDetail.hidden = false;
    updateRecordBadge();
    return true;
  }

  function closeRecordDetail() {
    if (!els.recordsDetail) return;
    els.recordsDetail.hidden = true;
    if (els.recordsDetailContent) els.recordsDetailContent.innerHTML = '';
    if (els.recordsList) els.recordsList.hidden = false;
    state.activeRecord = null;
    state.recordsDetailMode = null;
    updateRecordBadge();
    if (state.view === 'records') renderRecords();
  }

  function deleteRecord(id) {
    const target = state.records.find((record) => record.id === id);
    if (!target) return;
    if (!window.confirm('删除这次记录？删除后无法恢复。')) return;

    state.records = state.records.filter((record) => record.id !== id);
    persistRecords(state.records);
    deleteRecordFromServer(id);
    updateRecordBadge();
    renderTestCards(state.filter);

    if (state.activeRecord && state.activeRecord.id === id) {
      const next = state.records.find((record) => record.testId === target.testId);
      showToast('已删除这次记录');
      window.location.hash = next ? `#/records/history/${next.id}` : '#/records';
      return;
    }

    showToast('已删除这次记录');
    if (state.view === 'test' && state.test) {
      renderIntroHistory(state.test);
      return;
    }
    if (state.view === 'records') {
      // 详情里删的是同测试的另一条：按当前所处层级重绘，历史列表同步更新。
      if (els.recordsDetail && !els.recordsDetail.hidden && state.activeRecord) {
        const test = testById(state.activeRecord.testId);
        if (state.recordsDetailMode === 'history') {
          els.recordsDetailContent.innerHTML = historySectionHtml(state.activeRecord.testId, {
            tone: test ? test.tone : state.activeRecord.result.tone
          });
        } else {
          els.recordsDetailContent.innerHTML = buildResultHtml(state.activeRecord);
        }
        bindResultActions(els.recordsDetailContent, state.activeRecord);
      } else if (!els.recordsDetail || els.recordsDetail.hidden) {
        renderRecords();
      }
    }
  }

  function clearAllRecords() {
    state.records = [];
    state.activeRecord = null;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      state.storageOk = true;
    } catch (error) {
      state.storageOk = false;
    }
    clearServerRecords();
    updateRecordBadge();
    renderTestCards(state.filter);
    renderRecords();
    showToast('记录已清空');
  }

  /* ---------------- Menu & interactions ---------------- */

  function closeMenu() {
    if (!els.siteHeader) return;
    els.siteHeader.classList.remove('menu-open');
    if (els.menuToggle) els.menuToggle.setAttribute('aria-expanded', 'false');
  }

  function toggleMenu() {
    const isOpen = els.siteHeader.classList.toggle('menu-open');
    els.menuToggle.setAttribute('aria-expanded', String(isOpen));
    if (els.menuToggle) els.menuToggle.setAttribute('aria-label', isOpen ? '关闭菜单' : '打开菜单');
  }

  function updateHeaderOnScroll() {
    if (!els.siteHeader) return;
    els.siteHeader.classList.toggle('is-scrolled', window.scrollY > 16);
  }

  function bindEvents() {
    // 卡片是链接，浏览器拖拽时会生成半透明的原生拖影（文字被放大、看起来重叠）。
    // 这里只拦截拖拽动作，不影响按住鼠标拖选文字。
    document.addEventListener('dragstart', (event) => {
      if (event.target.closest('.test-card, .next-test, .record-card')) {
        event.preventDefault();
      }
    });

    document.addEventListener('click', (event) => {
      const recordCode = event.target.closest('.record-code[data-record-filter]');
      if (recordCode) {
        event.preventDefault();
        event.stopPropagation();
        filterTests(recordCode.dataset.recordFilter);
        window.location.hash = '#/discover';
        return;
      }
      if (event.target.closest('[data-back-records]')) {
        event.preventDefault();
        // 详情里返回时先回到这份测试的历史列表；历史列表里返回才回记录列表。
        if (state.recordsDetailMode === 'detail' && state.activeRecord) {
          window.location.hash = `#/records/history/${state.activeRecord.id}`;
        } else {
          window.location.hash = '#/records';
        }
        return;
      }
      // 记录卡片右下角的垃圾桶：删除这一条，不触发卡片本身的打开动作。
      const recordDelete = event.target.closest('[data-delete-record]');
      if (recordDelete) {
        event.preventDefault();
        event.stopPropagation();
        deleteRecord(recordDelete.dataset.deleteRecord);
        return;
      }
      // 记录卡片在页内展开：只改 hash，由路由负责先展开该测试的历史列表。
      const recordCard = event.target.closest('[data-record-open]');
      if (recordCard) {
        event.preventDefault();
        window.location.hash = `#/records/history/${recordCard.dataset.recordOpen}`;
        return;
      }
      if (event.target.closest('a[href^="#/"], .brand')) {
        closeMenu();
      }
    });

    if (els.menuToggle) {
      els.menuToggle.addEventListener('click', toggleMenu);
    }
    document.addEventListener('click', (event) => {
      if (!els.siteHeader.classList.contains('menu-open')) return;
      if (!event.target.closest('#site-header')) closeMenu();
    });

    if (els.testFilters) {
      els.testFilters.addEventListener('click', (event) => {
        const button = event.target.closest('.filter');
        if (!button) return;
        filterTests(button.dataset.filter || '筛查');
      });
    }

    // 卡片里可复制的文字：英文简写上的点击不跳转；「最近一次」块只有在选中了文字时才拦截跳转
    if (els.testGrid) {
      els.testGrid.addEventListener('click', (event) => {
        if (event.target.closest('.test-number')) {
          event.preventDefault();
          return;
        }
        const latest = event.target.closest('.test-latest');
        if (!latest) return;
        const selection = window.getSelection();
        if (selection && selection.toString().trim() && latest.contains(selection.anchorNode)) {
          event.preventDefault();
          event.stopPropagation();
        }
      }, true);
    }

    if (els.startTest) els.startTest.addEventListener('click', beginRun);

    if (els.recordFactorSelect) {
      els.recordFactorSelect.addEventListener('change', renderRecordFactor);
    }

    // 测试介绍页的历史记录同样支持删除，删完就地刷新。
    if (els.introHistory) {
      els.introHistory.addEventListener('click', (event) => {
        const deleteButton = event.target.closest('[data-delete-record]');
        if (!deleteButton) return;
        event.preventDefault();
        event.stopPropagation();
        deleteRecord(deleteButton.dataset.deleteRecord);
      });
    }
    if (els.prevQuestion) els.prevQuestion.addEventListener('click', previousQuestion);

    if (els.options) {
      els.options.addEventListener('click', (event) => {
        const button = event.target.closest('.option');
        if (!button || !state.test) return;
        const raw = button.dataset.value;
        const value = state.test.scaleType === 'binary' ? raw : Number(raw);
        chooseAnswer(value, button);
      });
    }

    if (els.quitTest) {
      els.quitTest.addEventListener('click', () => {
        const answered = state.answers.some((answer) => answer !== undefined && answer !== null);
        if (!answered) {
          goHomeFromTest();
          return;
        }
        if (typeof els.exitDialog.showModal === 'function') {
          els.exitDialog.returnValue = '';
          els.exitDialog.showModal();
        } else {
          goHomeFromTest();
        }
      });
    }

    if (els.exitDialog) {
      els.exitDialog.addEventListener('close', () => {
        if (els.exitDialog.returnValue === 'leave') goHomeFromTest();
      });
    }

    if (els.clearRecords) {
      els.clearRecords.addEventListener('click', () => {
        if (typeof els.clearDialog.showModal === 'function') {
          els.clearDialog.returnValue = '';
          els.clearDialog.showModal();
        } else if (window.confirm('确定清空所有记录吗？清空后无法恢复。')) {
          clearAllRecords();
        }
      });
    }

    if (els.clearDialog) {
      els.clearDialog.addEventListener('close', () => {
        if (els.clearDialog.returnValue === 'clear') clearAllRecords();
      });
    }

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeMenu();
      if (state.view !== 'test' || !state.test || els.testRunner.hidden) return;
      if (document.querySelector('dialog[open]')) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const escaped = event.target.closest('input, textarea, select, [contenteditable="true"]');
      if (escaped) return;

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        previousQuestion();
        return;
      }

      if (!state.locked) {
        let optionIndex = -1;
        if (/^[1-9]$/.test(event.key)) {
          optionIndex = Number(event.key) - 1;
        } else if (state.test.scaleType === 'binary' && /^[a-z]$/i.test(event.key)) {
          optionIndex = event.key.toUpperCase().charCodeAt(0) - 65;
        }
        if (optionIndex >= 0) {
          const buttons = $all('.option', els.options);
          const button = buttons[optionIndex];
          if (button) {
            event.preventDefault();
            const raw = button.dataset.value;
            const value = state.test.scaleType === 'binary' ? raw : Number(raw);
            chooseAnswer(value, button);
          }
        }
      }
    });

    window.addEventListener('scroll', updateHeaderOnScroll, { passive: true });
    window.addEventListener('hashchange', handleRoute);
    window.addEventListener('resize', () => {
      if (window.innerWidth > 960) closeMenu();
    });
  }

  function goHomeFromTest() {
    clearAdvanceTimer();
    state.finishing = false;
    state.locked = false;
    state.test = null;
    state.answers = [];
    if (window.location.hash === '#/home') {
      handleRoute();
    } else {
      window.location.hash = '#/home';
    }
  }

  /* ---------------- Init ---------------- */

  function cacheElements() {
    els.siteHeader = $('#site-header');
    els.menuToggle = $('#menu-toggle');
    els.navRecordCount = $('#nav-record-count');
    els.testFilters = $('#test-filters');
    els.testGrid = $('#test-grid');
    els.discoverCount = $('#discover-count');
    els.viewTest = $('#view-test');
    els.testIntro = $('#test-intro');
    els.testRunner = $('#test-runner');
    els.testLoading = $('#test-loading');
    els.introCard = $('#intro-card');
    els.introNo = $('#intro-no');
    els.introCategory = $('#intro-category');
    els.introTitle = $('#intro-title');
    els.introHeading = $('#intro-heading');
    els.introDesc = $('#intro-desc');
    els.introTags = $('#intro-tags');
    els.introPoints = $('#intro-points');
    els.introNote = $('#intro-note');
    els.introIcon = $('#intro-icon');
    els.introMeta = $('#intro-meta');
    els.introHistory = $('#intro-history');
    els.startTest = $('#start-test');
    els.quitTest = $('#quit-test');
    els.runnerTestName = $('#runner-test-name');
    els.questionIndex = $('#question-index');
    els.questionTotal = $('#question-total');
    els.questionSection = $('#question-section');
    els.questionCounter = $('#question-counter');
    els.questionTitle = $('#question-title');
    els.questionContext = $('#question-context');
    els.keyHint = $('#key-hint');
    els.questionCard = $('#question-card');
    els.options = $('#options');
    els.prevQuestion = $('#prev-question');
    els.progressFill = $('#progress-fill');
    els.progressDot = $('#progress-dot');
    els.resultContent = $('#result-content');
    els.nextTests = $('#next-tests');
    els.recordsList = $('#records-list');
    els.recordsRecent = $('#records-recent');
    els.recordsHead = $('.records-head');
    els.recordFactor = $('#record-factor');
    els.recordFactorSelect = $('#record-factor-select');
    els.recordFactorTable = $('#record-factor-table');
    els.recordsDetail = $('#records-detail');
    els.recordsDetailContent = $('#records-detail-content');
    els.recordsActions = $('#records-actions');
    els.recordsTotal = $('#records-total');
    els.recordsTotalLabel = $('#records-total-label');
    els.recordsDevice = $('#records-device');
    els.clearRecords = $('#clear-records');
    els.clearDialog = $('#clear-dialog');
    els.exitDialog = $('#exit-dialog');
    els.toast = $('#toast');
  }

  function init() {
    cacheElements();
    state.records = loadRecords();
    renderTestCards('筛查');
    updateRecordBadge();
    bindEvents();
    updateHeaderOnScroll();

    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    if (!window.location.hash) {
      try {
        window.history.replaceState(null, '', '#/home');
      } catch (error) {
        window.location.hash = '#/home';
      }
    }
    state.initialized = true;
    handleRoute();
    // 路由已按 hash 选好视图，这时才允许首屏显示，避免刷新时闪出默认页。
    document.documentElement.classList.add('app-ready');
    syncRecordsWithServer();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
