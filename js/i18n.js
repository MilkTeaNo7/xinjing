/* 心镜 InnerScope · 轻量运行时国际化
 * - 默认英文，右上角切换中/英，偏好写入 localStorage。
 * - 全量字典按「原中文 → 英文」索引；模板字符串拆出的静态片段用于兜底翻译拼接结果。
 * - 数据对象里的展示字段被就地翻译；category 等内部筛选值保持中文，避免破坏逻辑。
 */
(function (root) {
  'use strict';

  const DICT = root.I18N_EN || {};
  const FRAG = root.I18N_FRAGMENTS || {};
  const STORAGE_KEY = 'xinjing.lang.v1';
  // content 一并处理：<meta name="description"> 也属于页面可见文案的一部分。
  const ATTRS = ['title', 'aria-label', 'placeholder', 'alt', 'content'];
  const CJK = /[\u4e00-\u9fa5]/;

  let lang = 'en';
  try {
    lang = root.localStorage.getItem(STORAGE_KEY) === 'zh' ? 'zh' : 'en';
  } catch (error) { /* 隐私保护模式下用默认英文 */ }

  // 片段表：中文片段 → 英文。多轮替换，长片段优先；单个标点也允许（用于清理拼接后残留的全角标点）。
  const PUNCT = /^[。，；：、！？（）「」]$/;
  const fragKeys = Object.keys(FRAG)
    .filter((key) => PUNCT.test(key) || (CJK.test(key) && key.length >= 2))
    .sort((a, b) => b.length - a.length);

  // 带 ${...} / {_...} 的模板句：把动态部分当通配，反推出译文并回填变量。
  function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  const PLACEHOLDER = /\$\{[^}]+\}|\{[^}\s"']+\}/g;
  const HAS_PLACEHOLDER = /\$\{[^}]+\}|\{[^}\s"']+\}/;
  function buildPattern(key, anchored) {
    const names = key.match(PLACEHOLDER) || [];
    let masked = key;
    names.forEach((name) => { masked = masked.replace(name, '\u0000'); });
    const source = escapeRegex(masked).split('\u0000').join('(.*?)');
    const solid = masked.replace(/\u0000/g, '');
    return {
      re: new RegExp(anchored ? `^${source}$` : source),
      names,
      value: DICT[key],
      solid: solid.length,
      startsWild: masked.startsWith('\u0000'),
      endsWild: masked.endsWith('\u0000')
    };
  }
  const patternKeys = Object.keys(DICT)
    .filter((key) => HAS_PLACEHOLDER.test(key) && key.replace(PLACEHOLDER, '').length >= 2);

  // 整句模板：从头到尾匹配一条数据（最常见）。模板越长越具体，优先尝试。
  const patterns = patternKeys
    .map((key) => buildPattern(key, true))
    .sort((a, b) => b.solid - a.solid);
  // 片段模板：引擎把「前半句 + 模板句」拼起来时，整句锚定会失效，这里允许句中匹配。
  // 只接受「非通配部分够长、且不以通配开头或结尾」的模板，避免通配吞掉正文。
  const softPatterns = patternKeys
    .map((key) => buildPattern(key, false))
    .filter((pattern) => pattern.solid >= 6 && !pattern.startsWild && !pattern.endsWild)
    .sort((a, b) => b.solid - a.solid);

  function applyPattern(pattern, text, anchored) {
    const match = text.match(pattern.re);
    if (!match) return null;
    // 以通配开头的模板会把前面的正文整段吞进捕获组；捕获组会被原样放回，
    // 所以只在「中英混排」时拒绝（那通常说明通配吞掉的是句子而不是标签）。
    if (pattern.startsWild) {
      const head = match[1] || '';
      const latin = /[A-Za-z]/.test(head);
      if (latin && CJK.test(head)) return null;
    }
    let replaced = pattern.value;
    pattern.names.forEach((name, index) => {
      replaced = replaced.split(name).join(match[index + 1]);
    });
    if (anchored) return replaced;
    // 句中匹配：只替换命中的那一段，保留前后的英文。
    const start = match.index === undefined ? text.indexOf(match[0]) : match.index;
    return text.slice(0, start) + replaced + text.slice(start + match[0].length);
  }

  function applyFragments(text) {
    let out = text;
    // 多轮替换：前一轮译文可能暴露出后一轮才能匹配的中文片段。
    for (let pass = 0; pass < 4; pass += 1) {
      let changed = false;
      for (const key of fragKeys) {
        if (out.indexOf(key) !== -1) {
          out = out.split(key).join(FRAG[key]);
          changed = true;
        }
      }
      if (!changed) break;
    }
    return out;
  }

  // 引擎把多段译文直接拼接，句号后常常缺空格；顺手补上，同时不破坏 DSM-IV / ICD-11 这类缩写。
  function normalizeSpacing(text) {
    return text.replace(/(.)([.!?])([A-Za-z])/g, (match, before, punct, next) => {
      if (/[A-Z]/.test(before)) return match;   // U.S. 这类单字母缩写保持原样
      return `${before}${punct} ${next}`;
    });
  }

  function direct(value) {
    if (lang !== 'en' || typeof value !== 'string' || !value) return value;
    return Object.prototype.hasOwnProperty.call(DICT, value) ? DICT[value] : value;
  }

  // 先整句查字典；再整句模板；再句中模板；最后按片段兜底，处理引擎拼接出来的动态文案。
  // 片段收尾对「完全没有中文但残留全角标点」的串也要执行，否则「；」「、」会留在英文里。
  function t(value) {
    const hit = direct(value);
    if (lang !== 'en' || typeof hit !== 'string' || !hit) return hit;
    if (!CJK.test(hit)) return normalizeSpacing(applyFragments(hit));
    let out = hit;
    for (const pattern of patterns) {
      const replaced = applyPattern(pattern, out, true);
      if (replaced !== null) {
        out = replaced;
        break;
      }
    }
    for (let round = 0; round < 6 && CJK.test(out); round += 1) {
      let touched = false;
      for (const pattern of softPatterns) {
        const replaced = applyPattern(pattern, out, false);
        if (replaced === null) continue;
        out = replaced;
        touched = true;
        break;
      }
      if (!touched) break;
    }
    return normalizeSpacing(applyFragments(out));
  }

  // 就地翻译数据对象的字符串；保留结构键与筛选键。
  function localizeData(value, seen) {
    if (typeof value === 'string') return direct(value);
    if (Array.isArray(value)) return value.map((item) => localizeData(item, seen));
    if (!value || typeof value !== 'object') return value;
    const visited = seen || new WeakSet();
    if (visited.has(value)) return value;
    visited.add(value);
    Object.keys(value).forEach((key) => {
      if (key === 'category' || key === 'id' || key === 'key') return;
      if (typeof value[key] === 'function') return;
      value[key] = localizeData(value[key], visited);
    });
    return value;
  }

  function translateNode(node) {
    if (!node) return;
    if (node.nodeType === 3) {
      const raw = node.nodeValue;
      const trimmed = raw.trim();
      if (!CJK.test(trimmed)) return;
      const next = t(trimmed);
      if (next !== trimmed) node.nodeValue = raw.replace(trimmed, next);
      return;
    }
    if (node.nodeType !== 1) return;
    ATTRS.forEach((name) => {
      const current = node.getAttribute(name);
      if (!current || !CJK.test(current)) return;
      const next = t(current);
      if (next !== current) node.setAttribute(name, next);
    });
  }

  function translateTree(rootNode) {
    if (!rootNode) return;
    translateNode(rootNode);
    const walker = document.createTreeWalker(
      rootNode,
      NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
      null,
      false
    );
    let node;
    while ((node = walker.nextNode())) translateNode(node);
  }

  function syncToggle() {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    document.querySelectorAll('#lang-switch button[data-lang]').forEach((button) => {
      const active = button.dataset.lang === lang;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function setLang(next) {
    if (next !== 'en' && next !== 'zh') return;
    if (next === lang) return;
    try { root.localStorage.setItem(STORAGE_KEY, next); } catch (error) { /* ignore */ }
    root.location.reload();
  }

  function bindToggle() {
    const wrap = document.getElementById('lang-switch');
    if (!wrap) return;
    wrap.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-lang]');
      if (button) setLang(button.dataset.lang);
    });
  }

  function startObserver() {
    if (lang !== 'en' || typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver((records) => {
      if (lang !== 'en') return;
      records.forEach((record) => {
        if (record.type === 'childList') {
          record.addedNodes.forEach((node) => {
            if (node.nodeType === 1) translateTree(node);
            else translateNode(node);
          });
        } else if (record.type === 'characterData') {
          translateNode(record.target);
        } else if (record.type === 'attributes') {
          translateNode(record.target);
        }
      });
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS
    });
  }

  function init() {
    if (lang === 'en') {
      if (root.PsyData) localizeData(root.PsyData, new WeakSet());
      if (root.PsyEngine) localizeData(root.PsyEngine, new WeakSet());
      translateTree(document.documentElement);
    }
    syncToggle();
    bindToggle();
    startObserver();
  }

  root.I18N = {
    get lang() { return lang; },
    t,
    direct,
    localizeData,
    setLang
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
