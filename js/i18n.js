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
  const ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];
  const CJK = /[\u4e00-\u9fa5]/;

  let lang = 'en';
  try {
    lang = root.localStorage.getItem(STORAGE_KEY) === 'zh' ? 'zh' : 'en';
  } catch (error) { /* 隐私保护模式下用默认英文 */ }

  const fragKeys = Object.keys(FRAG)
    .filter((key) => CJK.test(key) && key.length >= 2)
    .sort((a, b) => b.length - a.length);

  // 带 ${...} 的模板句：把动态部分当通配，反推出译文并回填变量。
  function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  const patterns = Object.keys(DICT)
    .filter((key) => /\$\{[^}]+\}/.test(key) && key.replace(/\$\{[^}]+\}/g, '').length >= 2)
    .map((key) => {
      const names = key.match(/\$\{[^}]+\}/g) || [];
      let masked = key;
      names.forEach((name) => { masked = masked.replace(name, '\u0000'); });
      const source = escapeRegex(masked).split('\u0000').join('(.*?)');
      return { re: new RegExp(`^${source}$`), names, value: DICT[key] };
    });

  function direct(value) {
    if (lang !== 'en' || typeof value !== 'string' || !value) return value;
    return Object.prototype.hasOwnProperty.call(DICT, value) ? DICT[value] : value;
  }

  // 先整句查字典；查不到再按模板片段逐段替换，处理引擎拼接出来的动态文案。
  function t(value) {
    const hit = direct(value);
    if (hit !== value || lang !== 'en' || typeof hit !== 'string' || !CJK.test(hit)) return hit;
    let out = hit;
    for (const pattern of patterns) {
      const match = out.match(pattern.re);
      if (!match) continue;
      let replaced = pattern.value;
      pattern.names.forEach((name, index) => {
        replaced = replaced.split(name).join(match[index + 1]);
      });
      return replaced;
    }
    // 多轮替换：前一轮译文可能暴露出后一轮才能匹配的中文片段。
    for (let pass = 0; pass < 3; pass += 1) {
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
