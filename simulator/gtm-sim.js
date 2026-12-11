// 模擬 GTM：依事件和優先順序把自訂 HTML 代碼注入 <body>，dataLayer.push 進佇列依序處理
(function () {
  var log = window.__simLog = [];
  var TAGS = window.__TAGS; // 由測試程式在頁面載入前注入
  var TRIGGERS = window.__TRIGGERS;
  var MAX_EVENTS = 12, total = 0, queue = [], busy = false;
  function now() { return Math.round(performance.now()); }
  function runTag(name) {
    log.push({ t: now(), type: 'tag', name: name });
    var tpl = document.createElement('div');
    tpl.innerHTML = TAGS[name];
    Array.prototype.slice.call(tpl.childNodes).forEach(function (node) {
      if (node.nodeType !== 1) return;
      if (node.tagName === 'SCRIPT') {
        var s = document.createElement('script');
        if (node.id) s.id = node.id;
        s.text = node.text;
        document.body.appendChild(s);
      } else {
        document.body.appendChild(node);
      }
    });
  }
  function fire(eventName) {
    (TRIGGERS[eventName] || []).slice()
      .sort(function (a, b) { return b.priority - a.priority; })
      .forEach(function (tag) { runTag(tag.name); });
  }
  function drain() {
    busy = true;
    while (queue.length) {
      var o = queue.shift();
      if (o && o.event) {
        total++;
        if (total > MAX_EVENTS) { log.push({ t: now(), type: 'LOOP_CAP' }); queue.length = 0; break; }
        log.push({ t: now(), type: 'event', name: o.event });
        fire(o.event);
      }
    }
    busy = false;
  }
  window.__resetCap = function () { total = 0; };
  window.dataLayer = window.dataLayer || [];
  var orig = window.dataLayer.push.bind(window.dataLayer);
  window.dataLayer.push = function (o) { orig(o); queue.push(o); if (!busy) drain(); };
  window.addEventListener('error', function (e) { log.push({ t: now(), type: 'jsError', msg: e.message }); });
  // 模擬 GTM「記錄變更」觸發條件：pushState 一呼叫就推送事件
  // 真實 GTM 的「記錄變更」在 pushState、replaceState、#錨點變動時都會觸發
  ['pushState', 'replaceState'].forEach(function (fn) {
    var orig = history[fn];
    history[fn] = function () { var r = orig.apply(this, arguments); window.dataLayer.push({ event: 'gtm.historyChange-v2' }); return r; };
  });
  window.addEventListener('hashchange', function () { window.dataLayer.push({ event: 'gtm.historyChange-v2' }); });
  document.addEventListener('DOMContentLoaded', function () { window.dataLayer.push({ event: 'gtm.dom' }); });
})();
