/* 心镜 · 界面与交互 */
(function () {
  'use strict';

  const DATA = window.PsyData;
  const ENGINE = window.PsyEngine;
  if (!DATA || !ENGINE) {
    document.body.innerHTML = '<p style="padding:40px;font-family:sans-serif">页面资源加载失败，请刷新重试。</p>';
    return;
  }

  const STORAGE_KEY = 'xinjing.records.v1';
  const MAX_RECORDS = 24;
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
    lock: 'icon-lock',
    list: 'icon-list',
    clock: 'icon-clock'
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
    activeRecord: null,
    filter: '全部',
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

  function formatDate(iso, withTime) {
    const date = iso ? new Date(iso) : new Date();
    if (Number.isNaN(date.getTime())) return '刚刚';
    const base = `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;
    return withTime ? `${base} ${pad(date.getHours())}:${pad(date.getMinutes())}` : base;
  }

  function formatRecordDate(iso) {
    const date = iso ? new Date(iso) : new Date();
    if (Number.isNaN(date.getTime())) return '刚刚';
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

  // 同一份测试只保留最近做的一次（入参需按时间倒序）
  function latestPerTest(records) {
    const seen = new Set();
    return records.filter((record) => {
      if (seen.has(record.testId)) return false;
      seen.add(record.testId);
      return true;
    });
  }

  function loadRecords() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      state.storageOk = true;
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return latestPerTest(parsed
        .filter((record) => record && typeof record.id === 'string' && testById(record.testId) && record.result)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()))
        .slice(0, MAX_RECORDS);
    } catch (error) {
      state.storageOk = false;
      return [];
    }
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

  function updateRecordBadge() {
    const count = state.records.length;
    if (els.navRecordCount) {
      els.navRecordCount.hidden = count === 0;
      els.navRecordCount.textContent = count > 99 ? '99+' : String(count);
    }
    if (els.recordsTotal) els.recordsTotal.textContent = String(count);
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
    epds: 'EPDS',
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
    epds: 'EPDS',
    bai: 'BAI',
    stai: 'STAI',
    pdss: 'PDSS',
    lsas: 'LSAS',
    ocir: 'OCI-R',
    pswq: 'PSWQ'
  };

  function renderTestCards(filter) {
    if (!els.testGrid) return;
    const activeFilter = filter || '全部';
    state.filter = activeFilter;
    const tests = activeFilter === '全部'
      ? DATA.tests
      : DATA.tests.filter((test) => test.category === activeFilter);

    els.testGrid.classList.toggle('is-filtered', activeFilter !== '全部');
    els.testGrid.dataset.count = String(tests.length);
    if (els.discoverCount) {
      els.discoverCount.textContent = `${String(tests.length).padStart(2, '0')} ITEMS`;
    }
    els.testGrid.innerHTML = tests.map((test) => {
      const classes = ['test-card', `tone-${test.tone}`];
      const latest = state.records.find((record) => record.testId === test.id);
      const latestHtml = latest
        ? `<div class="test-latest" title="${escapeHtml(latest.result.headline)}">
            <span class="test-latest-label">最近一次</span>
            <strong class="test-latest-value">${escapeHtml(latest.result.displayValue)}</strong>
            <time class="test-latest-date">${escapeHtml(formatDate(latest.createdAt))}</time>
            <span class="test-latest-headline">${escapeHtml(latest.result.headline)}</span>
          </div>`
        : '';
      return `
        <a class="${classes.join(' ')}" href="#/test/${test.id}" draggable="false" aria-label="${escapeHtml(test.title)}，${test.count} 道题，约 ${escapeHtml(test.duration)}">
          <span class="test-watermark" aria-hidden="true">${WATERMARKS[test.id] || test.no}</span>
          <div class="test-card-top">
            <span class="test-tag">${escapeHtml(test.category)}</span>
            <span class="test-number">${escapeHtml(TEST_CODES[test.id] || test.no)}</span>
            <span class="test-icon">${iconSvg(test.icon, '', '0 0 32 32')}</span>
          </div>
          <div class="test-card-body">
            <h3>${escapeHtml(test.title)}</h3>
            <p>${escapeHtml(test.description)}</p>
            <div class="test-tags">${test.tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join('')}${latestHtml}</div>
          </div>
          <div class="test-card-foot">
            <span><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#icon-clock"></use></svg>${escapeHtml(test.duration)}</span>
            <span><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#icon-list"></use></svg>${test.count} 题</span>
            <span class="test-arrow" aria-hidden="true">OPEN <svg class="icon" viewBox="0 0 24 24"><use href="#icon-arrow"></use></svg></span>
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
    epds: [
      '请回想产前或产后的真实情绪状态',
      '包括情绪低落、自责与兴趣减少等方面',
      '分数偏高时请主动告诉家人或医生'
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
      '答案只保存在你的浏览器里'
    ];
    els.introPoints.innerHTML = tips.map((tip, index) =>
      `<li><span>${pad(index + 1)}</span>${escapeHtml(tip)}</li>`
    ).join('');
    els.introNote.textContent = test.note;
    els.introIcon.innerHTML = iconSvg(test.icon, '', '0 0 32 32');
    els.introMeta.textContent = `${test.count} 道题 · 约 ${test.duration}`;
    els.startTest.innerHTML = `启动测试 ${iconSvg('arrow', 'icon icon-sm', '0 0 24 24')}`;
    els.startTest.setAttribute('aria-label', `开始${test.title}`);

    els.testIntro.hidden = false;
    els.testRunner.hidden = true;
    els.testLoading.hidden = true;

    showView('test');
    window.scrollTo({ top: 0, behavior: 'auto' });
    document.title = `${test.title} · 心镜 InnerScope`;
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
    document.title = `答题中 · ${state.test.title} · 心镜`;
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
    if (test.id === 'epds') return '近七天 · 孕产期情绪';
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
    if (test.id === 'epds') return '回想过去七天（包括今天），你真实的感受。';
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
    els.questionCounter.textContent = `Q.${pad(state.index + 1)}`;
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
        state.records = latestPerTest([record, ...state.records]).slice(0, MAX_RECORDS);
        const saved = persistRecords(state.records);
        state.activeRecord = record;
        updateRecordBadge();
        renderTestCards(state.filter);
        window.location.hash = `#/result/${record.id}`;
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
    if (raw.startsWith('#/result/')) {
      const id = raw.slice(9).split(/[/?#]/)[0];
      return { view: 'result', id };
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

  function routeSimpleView(name) {
    showView(name);
    if (name === 'discover') renderTestCards(state.filter);
    window.scrollTo(0, 0);
    document.title = VIEW_TITLES[name];
  }

  function routeHome() {
    showView('home');
    updateRecordBadge();
    document.title = '心镜 InnerScope · 看见自己，一次一点';
    window.scrollTo(0, 0);
  }

  function routeRecords() {
    state.activeRecord = null;
    showView('records');
    renderRecords();
    window.scrollTo(0, 0);
    document.title = '我的记录 · 心镜 InnerScope';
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
      routeRecords();
      return;
    }

    if (route.view === 'result') {
      const record = state.records.find((item) => item.id === route.id);
      if (!record) {
        showToast('这条记录已经找不到，可能已被清空');
        routeRecords();
        try {
          window.history.replaceState(null, '', '#/records');
        } catch (error) {
          window.location.hash = '#/records';
        }
        return;
      }
      state.activeRecord = record;
      showView('result');
      renderResult(record);
      window.scrollTo(0, 0);
      const test = testById(record.testId);
      document.title = `${record.result.headline} · ${test.title} · 心镜`;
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
    const width = 440;
    const height = 380;
    const cx = 220;
    const cy = 184;
    const radius = 112;
    const color = chartColorFor(tone);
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

    let grid = '';
    [0.25, 0.5, 0.75, 1].forEach((level) => {
      grid += `<polygon class="radar-ring" points="${pointsString(level)}" fill="none" stroke="rgba(236,234,223,0.14)" stroke-width="${level === 1 ? 1 : 0.8}" stroke-dasharray="${level === 1 ? '0' : '3 4'}" />`;
    });
    axes.forEach((axis, index) => {
      const end = pointAt(index, 1);
      grid += `<line x1="${cx}" y1="${cy}" x2="${end.x.toFixed(1)}" y2="${end.y.toFixed(1)}" stroke="rgba(236,234,223,0.1)" stroke-width="0.8" />`;
    });

    const dataPoints = axes.map((axis, index) => {
      const scale = Math.max(0, Math.min(100, Number(axis.pct) || 0)) / 100;
      const point = pointAt(index, scale);
      return { ...point, value: axis.pct };
    });
    const dataPolygon = dataPoints.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');

    const labelRadius = radius + 38;
    const labels = axes.map((axis, index) => {
      const angle = angleAt(index);
      const x = cx + Math.cos(angle) * labelRadius;
      let y = cy + Math.sin(angle) * labelRadius;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const anchor = Math.abs(cos) < 0.22 ? 'middle' : cos > 0 ? 'start' : 'end';
      if (sin < -0.65) y -= 8;
      if (sin > 0.65) y += 12;
      const valueText = axis.valueText !== undefined ? axis.valueText : `${Math.round(axis.pct)}%`;
      return `
        <text x="${x.toFixed(1)}" y="${(y + 2).toFixed(1)}" text-anchor="${anchor}" class="radar-label">
          <tspan x="${x.toFixed(1)}">${escapeHtml(axis.label)}</tspan>
          <tspan x="${x.toFixed(1)}" dy="13" class="radar-pct">${escapeHtml(valueText)}</tspan>
        </text>`;
    }).join('');

    const dots = dataPoints.map((point) => `<rect x="${(point.x - 2.5).toFixed(1)}" y="${(point.y - 2.5).toFixed(1)}" width="5" height="5" fill="${color}" stroke="#191c19" stroke-width="1" />`).join('');

    return `
      <div class="chart-wrap">
        <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(ariaLabel)}">
          <line x1="${cx - radius}" y1="${cy}" x2="${cx + radius}" y2="${cy}" stroke="rgba(236,234,223,0.09)" stroke-width="0.8" />
          <line x1="${cx}" y1="${cy - radius}" x2="${cx}" y2="${cy + radius}" stroke="rgba(236,234,223,0.09)" stroke-width="0.8" />
          ${grid}
          <polygon points="${dataPolygon}" fill="${color}" fill-opacity="0.1" stroke="${color}" stroke-width="2" stroke-linejoin="round" />
          ${dots}
          <circle cx="${cx}" cy="${cy}" r="2.5" fill="${color}" />
          ${labels}
        </svg>
      </div>`;
  }

  function gaugeChartSvg(chart, tone) {
    const score = Number(chart.score) || 0;
    const max = Number(chart.max) || 36;
    const fraction = Math.max(0, Math.min(1, score / max));
    const color = chart.color || chartColorFor(tone);
    const cx = 180;
    const cy = 184;
    const radius = 148;
    const segments = 20;
    const gap = 0.032;
    const pointAt = (angle, r) => ({
      x: cx + Math.cos(angle) * r,
      y: cy - Math.sin(angle) * r
    });
    let meter = '';
    for (let index = 0; index < segments; index += 1) {
      const startAngle = Math.PI - (index * Math.PI) / segments - gap;
      const endAngle = Math.PI - ((index + 1) * Math.PI) / segments + gap;
      const start = pointAt(startAngle, radius);
      const end = pointAt(endAngle, radius);
      const filled = (index + 0.5) / segments <= fraction;
      meter += `<path d="M ${start.x.toFixed(1)} ${start.y.toFixed(1)} A ${radius} ${radius} 0 0 1 ${end.x.toFixed(1)} ${end.y.toFixed(1)}" fill="none" stroke="${filled ? color : 'rgba(236,234,223,0.12)'}" stroke-width="12" stroke-linecap="butt" />`;
    }

    const ticks = Array.isArray(chart.ticks) && chart.ticks.length
      ? chart.ticks
      : [0, Math.round(max * 0.25), Math.round(max * 0.5), Math.round(max * 0.75), max];
    const tickSvg = ticks.filter((tick) => tick >= 0 && tick <= max).map((tick) => {
      const tickFraction = tick / max;
      const angle = Math.PI - tickFraction * Math.PI;
      const label = pointAt(angle, radius + 20);
      return `<text x="${label.x.toFixed(1)}" y="${(label.y + 3).toFixed(1)}" text-anchor="middle" class="gauge-tick">${tick}</text>`;
    }).join('');

    const dotAngle = Math.PI - fraction * Math.PI;
    const dot = pointAt(dotAngle, radius);
    const dotInner = pointAt(dotAngle, radius - 13);
    const dotOuter = pointAt(dotAngle, radius + 13);
    const scoreLabel = chart.scoreLabel || '负荷指数';
    const ariaLabel = chart.ariaLabel || `状态得分 ${score} 分，满分 ${max} 分，${chart.bandLabel || ''}`;

    return `
      <div class="chart-wrap gauge-wrap">
        <svg class="chart-svg" viewBox="0 0 360 232" role="img" aria-label="${escapeHtml(ariaLabel)}">
          <path d="M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}" fill="none" stroke="rgba(236,234,223,0.16)" stroke-width="1" stroke-dasharray="3 5" />
          ${meter}
          ${tickSvg}
          <line x1="${dotInner.x.toFixed(1)}" y1="${dotInner.y.toFixed(1)}" x2="${dotOuter.x.toFixed(1)}" y2="${dotOuter.y.toFixed(1)}" stroke="${color}" stroke-width="2" />
          <rect x="${(dot.x - 3).toFixed(1)}" y="${(dot.y - 3).toFixed(1)}" width="6" height="6" fill="${color}" />
          <text x="${cx}" y="${cy + 4}" text-anchor="middle" class="gauge-score-line" fill="${color}">
            <tspan class="gauge-score">${score}</tspan><tspan class="gauge-score-sub" fill="${mutedColorFor(tone)}"> / ${max}</tspan>
          </text>
          <text x="${cx}" y="${cy + 36}" text-anchor="middle" class="gauge-caption">${escapeHtml(scoreLabel)}${chart.bandLabel ? ' · ' + escapeHtml(chart.bandLabel) : ''}</text>
        </svg>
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
    return `<div class="paired-scale">${dimensions.map((dimension) => {
      const leftChosen = dimension.chosen === dimension.left.letter;
      const rightChosen = dimension.chosen === dimension.right.letter;
      return `
        <div class="paired-row">
          <div class="paired-head">
            <span class="paired-side${leftChosen ? ' is-chosen' : ''}"><b>${dimension.left.letter}</b>${escapeHtml(dimension.left.name)}</span>
            <span class="paired-mid">${dimension.left.pct}% · ${dimension.right.pct}%</span>
            <span class="paired-side${rightChosen ? ' is-chosen' : ''}">${escapeHtml(dimension.right.name)}<b>${dimension.right.letter}</b></span>
          </div>
          <div class="paired-track">
            <span class="${leftChosen ? 'is-chosen' : ''}" style="width:${dimension.left.pct}%"></span>
            <span class="${rightChosen ? 'is-chosen' : ''}" style="width:${dimension.right.pct}%"></span>
          </div>
          <p class="paired-note">${escapeHtml(dimension.note)}</p>
        </div>`;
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

  function renderChart(result, test) {
    const chart = result.chart;
    if (!chart) return '';
    if (chart.type === 'paired') return pairedChartHtml(result.dimensions);
    if (chart.type === 'radar') {
      return radarChartSvg(chart, result.tone, `${test.title}的${result.dimsTitle}`);
    }
    if (chart.type === 'gauge') return gaugeChartSvg(chart, result.tone);
    if (chart.type === 'bars') return attachmentBarsHtml(chart);
    return '';
  }

  function renderDimensions(result, test) {
    if (!result.dimensions || test.id === 'mbti') return '';
    const max = Math.max(...result.dimensions.map((dimension) => dimension.pct || 0));
    const topTypes = result.topTypes || [];
    // 条目多的量表（如 PSWQ 16 项）只列出重点，避免整列过长：
    // 有高亮项时取高亮，否则按分数取前 3 项。
    let list = result.dimensions;
    if (list.length > 8) {
      const highlighted = list.filter((dimension) => dimension.highlight);
      list = highlighted.length
        ? highlighted
        : [...list].sort((a, b) => (b.pct || 0) - (a.pct || 0)).slice(0, 3);
    }
    return `<div class="dimension-list">${list.map((dimension) => {
      const highlight = dimension.highlight !== undefined
        ? dimension.highlight
        : test.id === 'career'
          ? topTypes.includes(dimension.key)
          : test.id === 'bigfive' && dimension.pct === max;
      let note = dimension.note || '';
      if (test.id === 'bigfive') note = dimension.desc || '';
      if (test.id === 'career') note = dimension.desc || '';
      const label = dimension.labelText
        || `${dimension.name}${dimension.pct !== undefined ? ` ${dimension.pct}%` : ''}`;
      return `
        <div class="dimension-row${highlight ? ' is-highlight' : ''}">
          <span>${escapeHtml(label)}</span>
          <p>${escapeHtml(note)}</p>
        </div>`;
    }).join('')}</div>`;
  }

  function renderBlock(block, index) {
    const eyebrow = block.eyebrow ? `<p class="block-eyebrow">${escapeHtml(block.eyebrow)}</p>` : '';
    const title = block.title ? `<h2>${escapeHtml(block.title)}</h2>` : '';
    const intro = block.intro ? `<p class="block-intro">${escapeHtml(block.intro)}</p>` : '';
    const type = block.type;

    if (type === 'prose') {
      return `<article class="result-block prose">${eyebrow}${title}<p>${escapeHtml(block.body)}</p></article>`;
    }
    if (type === 'duo') {
      return `<article class="result-block duo">${eyebrow}${title}<div class="duo-grid">${block.items.map((item) => `
        <div class="duo-item"><span>${escapeHtml(item.label)}</span><p>${escapeHtml(item.body)}</p></div>`).join('')}</div></article>`;
    }
    if (type === 'tags') {
      return `<article class="result-block tags">${eyebrow}${title}<div class="tag-cloud">${block.items.map((item) => `<span>${escapeHtml(item)}</span>`).join('')}</div></article>`;
    }
    if (type === 'list') {
      return `<article class="result-block list">${eyebrow}${title}<ol class="clean-list">${block.items.map((item, itemIndex) => `
        <li><span>${pad(itemIndex + 1)}</span><p>${escapeHtml(item)}</p></li>`).join('')}</ol></article>`;
    }
    if (type === 'tips') {
      return `<article class="result-block tips">${eyebrow}${title}<ol class="tips-list">${block.items.map((item, itemIndex) => `
        <li><span>${pad(itemIndex + 1)}</span><p>${escapeHtml(item)}</p></li>`).join('')}</ol></article>`;
    }
    if (type === 'roles') {
      return `<article class="result-block roles">${eyebrow}${title}${intro}<div class="roles-grid">${block.items.map((item, itemIndex) => `
        <div class="role-item">
          <div class="role-top"><span class="role-code">${escapeHtml(item.code)}</span><span class="role-pct">${item.pct}%</span></div>
          <h3>${escapeHtml(item.name)} ${['· 主方向', '· 次方向', '· 辅助'][itemIndex] || ''}</h3>
          <div class="role-tags">${item.roles.map((role) => `<span>${escapeHtml(role)}</span>`).join('')}</div>
        </div>`).join('')}</div></article>`;
    }
    return '';
  }

  function orderedBlocks(result, testId) {
    const blocks = result.blocks.slice();
    if (testId === 'mbti' || testId === 'bigfive') {
      const order = { prose: 0, tags: 1, duo: 2, list: 3, tips: 4 };
      blocks.sort((a, b) => (order[a.type] ?? 9) - (order[b.type] ?? 9));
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
    if (testId === 'epds') return '成为母亲不等于必须独自承受；求助是照顾自己，也是照顾孩子。';
    if (testId === 'bai') return '身体的警报很真实，但它不一定意味着危险。';
    if (testId === 'stai') return '此刻的紧张会过去，长期的担忧也可以被慢慢松动。';
    if (testId === 'pdss') return '惊恐是一次假警报，不必因此把生活越缩越小。';
    if (testId === 'lsas') return '你不需要变得外向，只需要拿回选择靠近或退后的自由。';
    if (testId === 'ocir') return '想法不等于意图，仪式也不是你必须独自对抗的东西。';
    if (testId === 'pswq') return '担忧不是你的敌人，它只是太用力地想保护你。';
    return '你不必成为某种人，你只需要更清楚地成为自己。';
  }

  function renderResult(record) {
    const test = testById(record.testId);
    const result = record.result;
    const tone = result.tone || test.tone;
    const valueClass = valueSizeClass(result.displayValue);
    const blocks = orderedBlocks(result, test.id);
    const tipsBlock = result.blocks.find((block) => block.type === 'tips' && block.items && block.items.length);
    const firstStep = tipsBlock ? tipsBlock.items[0] : '';
    const noteText = result.note || test.note;
    const chips = [test.category, `${test.count} 道题`, test.duration];

    els.resultContent.innerHTML = `
      <div class="result-report tone-${tone}">
        <div class="report-system-line">
          <span>[ OUTPUT / READY ]</span>
          <span>MODULE ${test.no} · ${escapeHtml(test.category)} · ${formatDate(record.createdAt)}</span>
          <span>LOCAL ARCHIVE <i class="status-led status-led--mint"></i></span>
        </div>

        <section class="result-hero tone-${tone}">
          <div class="result-hero-copy">
            <p class="result-eyebrow">${escapeHtml(result.label)} · ${formatDate(record.createdAt)}</p>
            <h1 class="result-headline" tabindex="-1">${escapeHtml(result.headline)}</h1>
            <p class="result-tagline">${escapeHtml(result.tagline)}</p>
            <div class="result-chips">${chips.map((chip) => `<span>${escapeHtml(chip)}</span>`).join('')}</div>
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
          <button class="btn btn-ghost" type="button" data-result-action="copy">
            ${iconSvg('copy', 'icon icon-sm', '0 0 24 24')}
            复制结果
          </button>
          <a class="btn btn-ghost" href="#/records">
            <svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><use href="#icon-list"></use></svg>
            我的记录
          </a>
          <button class="text-link" type="button" data-result-action="retake">重新测一次 ↻</button>
        </div>

        <div class="result-analysis">
          <section class="panel result-chart-card">
            <p class="panel-eyebrow">YOUR PATTERN / 数据切片</p>
            <h2>${escapeHtml(result.dimsTitle)}</h2>
            ${noteText ? `<p class="result-note-bar">
              <svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><use href="#icon-lock"></use></svg>
              ${escapeHtml(noteText)}
            </p>` : ''}
            ${renderChart(result, test)}
            ${renderDimensions(result, test)}
          </section>
          <aside class="panel result-summary-card">
            <p class="panel-eyebrow">IN SHORT / 摘要</p>
            <h2>这份结果想告诉你</h2>
            <p>${escapeHtml(result.summary)}</p>
            <p class="summary-quote">${escapeHtml(summaryQuoteFor(test.id))}</p>
            ${firstStep ? `<div class="summary-step"><span>现在就可以 / NEXT ACTION</span><p>${escapeHtml(firstStep)}</p></div>` : ''}
          </aside>
        </div>

        <div class="result-blocks layout-${test.id}">
          ${blocks.map(renderBlock).join('')}
        </div>
      </div>`;

    const savedNote = $('.saved-note');
    if (savedNote) {
      savedNote.innerHTML = state.storageOk
        ? '<svg class="icon icon-xs" viewBox="0 0 24 24" aria-hidden="true"><use href="#icon-check"></use></svg> 已保存到「我的记录」'
        : '<svg class="icon icon-xs" viewBox="0 0 24 24" aria-hidden="true"><use href="#icon-lock"></use></svg> 仅保留在本次打开中';
    }

    renderNextTests(test.id);

    const downloadButton = $('[data-result-action="download"]', els.resultContent);
    const copyButton = $('[data-result-action="copy"]', els.resultContent);
    const retakeButton = $('[data-result-action="retake"]', els.resultContent);
    if (downloadButton) downloadButton.addEventListener('click', () => downloadShareCard(record, downloadButton));
    if (copyButton) copyButton.addEventListener('click', () => copyResult(record, copyButton));
    if (retakeButton) retakeButton.addEventListener('click', () => {
      window.location.hash = `#/test/${record.testId}`;
    });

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
      <a class="next-test tone-${test.tone}" href="#/test/${test.id}">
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
      return result.dimensions.map((dimension) => ({
        label: `${dimension.label} · ${dimension.left.letter}/${dimension.right.letter}`,
        pct: dimension.left.pct,
        text: `${dimension.left.letter} ${dimension.left.pct}% · ${dimension.right.letter} ${dimension.right.pct}%`
      }));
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
      'bdi2', 'cesd', 'dass21', 'hamd', 'epds', 'bai', 'stai', 'pdss', 'lsas', 'ocir', 'pswq'].includes(test.id)) {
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
    button.innerHTML = '生成中…';
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;

      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1440;
      const ctx = canvas.getContext('2d');
      const accent = chartColorFor(result.tone || test.tone);
      const uiFont = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", system-ui, sans-serif';
      const width = 1080;
      const height = 1440;
      const margin = 72;
      const contentWidth = width - margin * 2;
      const ink = '#f2f0e6';
      const muted = '#b4b9aa';
      const dim = '#92998a';

      ctx.fillStyle = '#141714';
      ctx.fillRect(0, 0, width, height);

      // Pixel-grid texture.
      ctx.fillStyle = 'rgba(236,234,223,0.055)';
      for (let y = 0; y < height; y += 6) {
        for (let x = 0; x < width; x += 6) {
          ctx.fillRect(x, y, 1, 1);
        }
      }

      // Accent wash.
      const glow = ctx.createRadialGradient(820, 160, 10, 820, 160, 520);
      glow.addColorStop(0, `${accent}20`);
      glow.addColorStop(1, `${accent}00`);
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, 760);

      // Hand-drawn-ish double frame.
      ctx.strokeStyle = 'rgba(236,234,223,0.32)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(34.5, 34.5, width - 69, height - 69);
      ctx.strokeStyle = 'rgba(236,234,223,0.12)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.strokeRect(47.5, 47.5, width - 95, height - 95);
      ctx.setLineDash([]);
      ctx.fillStyle = accent;
      ctx.font = `400 20px ${uiFont}`;
      ctx.fillText('+', 59, 71);
      ctx.textAlign = 'right';
      ctx.fillText('+', width - 59, 71);
      ctx.textAlign = 'left';
      ctx.fillText('+', 59, height - 58);
      ctx.textAlign = 'right';
      ctx.fillText('+', width - 59, height - 58);
      ctx.textAlign = 'left';

      // Pixel mascot mark.
      const markX = margin;
      const markY = 76;
      ctx.fillStyle = '#E8D471';
      ctx.fillRect(markX + 8, markY, 18, 2);
      ctx.fillRect(markX + 4, markY + 2, 26, 22);
      ctx.fillRect(markX + 8, markY + 24, 18, 8);
      ctx.fillStyle = '#242722';
      ctx.fillRect(markX + 8, markY + 5, 18, 16);
      ctx.fillStyle = '#8BE3B0';
      ctx.fillRect(markX + 11, markY + 9, 3, 5);
      ctx.fillRect(markX + 20, markY + 9, 3, 5);
      ctx.fillStyle = accent;
      ctx.fillRect(markX + 16, markY + 16, 3, 2);

      ctx.fillStyle = ink;
      ctx.font = `700 38px ${uiFont}`;
      ctx.fillText('心镜', margin + 48, 101);
      ctx.fillStyle = dim;
      ctx.font = `400 18px ${uiFont}`;
      ctx.fillText('INNER SCOPE / RESULT CARD', margin + 49, 119);

      ctx.textAlign = 'right';
      ctx.fillStyle = muted;
      ctx.font = `400 20px ${uiFont}`;
      ctx.fillText(formatDate(record.createdAt), width - margin, 97);
      ctx.fillStyle = dim;
      ctx.font = `400 18px ${uiFont}`;
      ctx.fillText(`MODULE ${test.no} / ${test.category}`, width - margin, 118);
      ctx.textAlign = 'left';

      ctx.strokeStyle = 'rgba(236,234,223,0.2)';
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(margin, 154);
      ctx.lineTo(width - margin, 154);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = accent;
      ctx.font = `400 20px ${uiFont}`;
      ctx.fillText(`[ ${result.label} ]`, margin, 207);

      const value = String(result.displayValue);
      const hasChinese = /[\u4e00-\u9fa5]/.test(value);
      const valueSize = hasChinese ? 108 : Array.from(value).length >= 4 ? 138 : 168;
      ctx.fillStyle = accent;
      ctx.font = `700 ${valueSize}px ${uiFont}`;
      ctx.fillText(value, margin - 2, 334);
      const valueWidth = ctx.measureText(value).width;
      if (result.displayUnit) {
        ctx.fillStyle = muted;
        ctx.font = `400 32px ${uiFont}`;
        ctx.fillText(result.displayUnit, margin + valueWidth + 12, 334);
      }
      ctx.fillStyle = dim;
      ctx.font = `400 22px ${uiFont}`;
      ctx.fillText(`${result.displayCaption || ''} / ${test.count} QUESTIONS`, margin + 2, 370);

      let y = 442;
      ctx.fillStyle = ink;
      ctx.font = `700 54px ${uiFont}`;
      const headlineLines = wrapCanvasText(ctx, result.headline, contentWidth - 20, 2);
      headlineLines.forEach((line) => {
        ctx.fillText(line, margin, y);
        y += 66;
      });

      y += 10;
      ctx.fillStyle = muted;
      ctx.font = `400 30px ${uiFont}`;
      const taglineLines = wrapCanvasText(ctx, result.tagline, contentWidth - 30, 2);
      taglineLines.forEach((line) => {
        ctx.fillText(line, margin, y);
        y += 40;
      });

      let dividerY = Math.max(y + 30, 706);
      ctx.strokeStyle = 'rgba(236,234,223,0.2)';
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(margin, dividerY);
      ctx.lineTo(width - margin, dividerY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = accent;
      ctx.font = `400 18px ${uiFont}`;
      ctx.fillText('// IN SHORT', margin, dividerY + 40);
      ctx.fillStyle = ink;
      ctx.font = `700 30px ${uiFont}`;
      ctx.fillText('这份结果想告诉你', margin, dividerY + 72);

      ctx.fillStyle = muted;
      ctx.font = `400 28px ${uiFont}`;
      const summaryLines = wrapCanvasText(ctx, result.summary, contentWidth - 20, 3);
      let summaryY = dividerY + 108;
      summaryLines.forEach((line) => {
        ctx.fillText(line, margin, summaryY);
        summaryY += 37;
      });

      const metrics = shareMetrics(record);
      const metricsY = Math.max(summaryY + 26, dividerY + 218);
      ctx.fillStyle = accent;
      ctx.font = `400 18px ${uiFont}`;
      ctx.fillText('// YOUR PATTERN', margin, metricsY);

      const rowHeight = 46;
      let metricY = metricsY + 40;
      metrics.forEach((metric) => {
        ctx.fillStyle = muted;
        ctx.font = `400 22px ${uiFont}`;
        ctx.fillText(metric.label, margin, metricY);
        ctx.textAlign = 'right';
        ctx.fillStyle = ink;
        ctx.font = `400 20px ${uiFont}`;
        ctx.fillText(metric.text, width - margin, metricY);
        ctx.textAlign = 'left';

        const trackY = metricY + 12;
        ctx.strokeStyle = 'rgba(236,234,223,0.22)';
        ctx.lineWidth = 1;
        ctx.strokeRect(margin + 0.5, trackY + 0.5, contentWidth - 1, 6);
        ctx.fillStyle = accent;
        ctx.fillRect(margin + 1, trackY + 1, Math.max(2, (contentWidth - 2) * (metric.pct / 100)), 5);
        metricY += rowHeight;
      });

      ctx.fillStyle = dim;
      ctx.font = `400 28px ${uiFont}`;
      ctx.textAlign = 'center';
      ctx.fillText('你不需要被定义，允许自己复杂。', width / 2, 1290);
      ctx.textAlign = 'left';

      ctx.strokeStyle = 'rgba(236,234,223,0.2)';
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(margin, 1330);
      ctx.lineTo(width - margin, 1330);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = ink;
      ctx.font = `700 22px ${uiFont}`;
      ctx.fillText('心镜 InnerScope', margin, 1371);
      ctx.fillStyle = dim;
      ctx.font = `400 16px ${uiFont}`;
      ctx.fillText('答案只留在你这里 / LOCAL ONLY', margin, 1391);

      ctx.textAlign = 'right';
      ctx.fillStyle = dim;
      ctx.font = `400 16px ${uiFont}`;
      ctx.fillText('NO RIGHT ANSWERS. TAKE YOUR TIME.', width - margin, 1391);
      ctx.textAlign = 'left';

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Canvas export failed');
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      const safeTitle = `${test.title}-${result.displayValue}`.replace(/[\\/:*?"<>|]/g, '-');
      anchor.download = `心镜-${safeTitle}.png`;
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
    if (!els.recordsList) return;
    const records = state.records;
    if (!records.length) {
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

    els.recordsList.innerHTML = records.map((record) => {
      const test = testById(record.testId);
      const result = record.result;
      const tone = result.tone || test.tone;
      const valueClass = valueSizeClass(result.displayValue);
      return `
        <a class="record-card tone-${tone}" href="#/result/${record.id}">
          <div class="record-top">
            <span class="record-code">${escapeHtml(TEST_CODES[test.id] || test.no)}</span>
            <time datetime="${escapeHtml(record.createdAt)}">完成于 ${formatRecordDate(record.createdAt)}</time>
          </div>
          <div class="record-main">
            <span class="record-value${valueClass === 'value-long' ? ' is-long' : ''}">${escapeHtml(result.displayValue)}</span>
            <div>
              <h2>${escapeHtml(result.headline)}</h2>
              <p>${escapeHtml(result.summary)}</p>
            </div>
          </div>
          <div class="record-foot">
            <span>重新看看这份结果</span>
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#icon-arrow"></use></svg>
          </div>
        </a>`;
    }).join('');
    if (els.recordsActions) els.recordsActions.hidden = false;
    if (els.recordsDevice) {
      els.recordsDevice.textContent = state.storageOk ? '仅保存在当前浏览器' : '本地存储不可用，仅本次打开有效';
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
    document.addEventListener('click', (event) => {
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
        filterTests(button.dataset.filter || '全部');
      });
    }

    // 卡片右上角的英文简写允许选中/拖动复制：落在它上面的点击不触发卡片跳转
    if (els.testGrid) {
      els.testGrid.addEventListener('click', (event) => {
        if (event.target.closest('.test-number')) event.preventDefault();
      }, true);
    }

    if (els.startTest) els.startTest.addEventListener('click', beginRun);
    if (els.prevQuestion) els.prevQuestion.addEventListener('click', previousQuestion);

    const randomTestButton = $('[data-random-test]');
    if (randomTestButton) {
      randomTestButton.addEventListener('click', () => {
        const test = DATA.tests[Math.floor(Math.random() * DATA.tests.length)];
        window.location.hash = `#/test/${test.id}`;
      });
    }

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
    els.recordsActions = $('#records-actions');
    els.recordsTotal = $('#records-total');
    els.recordsDevice = $('#records-device');
    els.clearRecords = $('#clear-records');
    els.clearDialog = $('#clear-dialog');
    els.exitDialog = $('#exit-dialog');
    els.toast = $('#toast');
  }

  function init() {
    cacheElements();
    state.records = loadRecords();
    renderTestCards('全部');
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
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
