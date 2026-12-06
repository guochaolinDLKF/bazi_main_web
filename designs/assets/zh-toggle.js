/* 简繁切换 —— 设计稿共用
 * 依赖：assets/opencc-cn2t.js（OpenCC 简→繁，UMD，全局 OpenCC；本地自托管，不走 CDN）
 *
 * 做法：
 *  1. 首次转换前把原文缓存进 WeakMap，之后永远从原文出发转换 —— 可逆、无累积误差。
 *  2. 文本节点 + title / alt / placeholder / aria-label / meta description 一起转。
 *  3. 带 data-no-convert 的元素内部不转（切换按钮自身用）。
 *  4. 偏好存 localStorage（ydzz-lang），默认简体。
 */
(function () {
  'use strict';

  var KEY = 'ydzz-lang';
  var conv = (window.OpenCC && window.OpenCC.Converter)
    ? window.OpenCC.Converter({ from: 'cn', to: 't' })
    : null;

  /* 领域词修正：OpenCC 转换结果在本产品语境下不合适的写法 */
  var FIX = [
    ['藏幹', '藏干'],     // 八字术语「藏干」指天干，不作「幹」
    ['平臺', '平台'],     // 软件「平台」的通行写法
    ['餘春臺', '余春臺'], // 《穷通宝鉴》作者姓「余」，不作「餘」
    ['纔', '才'],         // 通行繁体作「才」，「纔」为旧字形
    ['爲', '為'],         // 统一为通行繁体字形
    ['裏', '裡']
  ];

  function toTraditional(s) {
    if (!conv || !s) return s;
    var out = conv(s);
    for (var i = 0; i < FIX.length; i++) out = out.split(FIX[i][0]).join(FIX[i][1]);
    return out;
  }

  var textCache = new WeakMap();
  var attrCache = new WeakMap();
  var titleOrig = null;
  var ATTRS = ['title', 'alt', 'placeholder', 'aria-label'];

  function skipped(node) {
    var el = node.nodeType === 1 ? node : node.parentElement;
    while (el) {
      if (el.hasAttribute && el.hasAttribute('data-no-convert')) return true;
      var tag = el.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return true;
      el = el.parentElement;
    }
    return false;
  }

  function convertTextNodes(root, toT) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (n) {
      if (!n.nodeValue || !n.nodeValue.trim() || skipped(n)) return;
      if (!textCache.has(n)) textCache.set(n, n.nodeValue);
      var orig = textCache.get(n);
      n.nodeValue = toT ? toTraditional(orig) : orig;
    });
  }

  function convertAttrs(root, toT) {
    var sel = '[title],[alt],[placeholder],[aria-label],meta[name="description"]';
    var list = [];
    if (root.nodeType === 1 && root.matches(sel)) list.push(root);
    if (root.querySelectorAll) list = list.concat(Array.prototype.slice.call(root.querySelectorAll(sel)));
    list.forEach(function (el) {
      var names = el.tagName === 'META' ? ['content'] : ATTRS;
      var memo = attrCache.get(el) || {};
      names.forEach(function (name) {
        if (!el.hasAttribute(name)) return;
        if (!(name in memo)) memo[name] = el.getAttribute(name);
        el.setAttribute(name, toT ? toTraditional(memo[name]) : memo[name]);
      });
      attrCache.set(el, memo);
    });
  }

  function apply(lang) {
    var toT = lang === 'traditional';
    document.documentElement.lang = toT ? 'zh-Hant' : 'zh-Hans';
    if (titleOrig === null) titleOrig = document.title;
    document.title = toT ? toTraditional(titleOrig) : titleOrig;
    convertTextNodes(document.body, toT);
    convertAttrs(document.head, toT);
    convertAttrs(document.body, toT);
    syncUI(lang);
  }

  function syncUI(lang) {
    var boxes = document.querySelectorAll('.lang-switch');
    Array.prototype.forEach.call(boxes, function (box) {
      var btns = box.querySelectorAll('[data-lang]');
      Array.prototype.forEach.call(btns, function (b) {
        var on = b.getAttribute('data-lang') === lang;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });
  }

  function set(lang) {
    try { localStorage.setItem(KEY, lang); } catch (e) {}
    apply(lang);
  }

  function current() {
    var v = null;
    try { v = localStorage.getItem(KEY); } catch (e) {}
    return v === 'traditional' ? 'traditional' : 'simplified';
  }

  function init() {
    var boxes = document.querySelectorAll('.lang-switch');
    Array.prototype.forEach.call(boxes, function (box) {
      box.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-lang]') : null;
        if (!btn || !box.contains(btn)) return;
        set(btn.getAttribute('data-lang'));
      });
    });
    apply(current());
  }

  window.YdzzLang = { set: set, get: current, convert: toTraditional };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
