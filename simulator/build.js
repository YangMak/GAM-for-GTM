// 產生瀏覽器可執行的模擬網站 simulator/page/site.html，用 iframe 的 #hash 選版本與情境，例如 #orig-skeleton、#proto-normal
const fs = require('fs'), path = require('path');
const ORIG = path.join(__dirname, '..'), PROTO = path.join(__dirname, '..', 'v2');
const read = (dir, f) => fs.readFileSync(path.join(dir, f), 'utf8');
const VERSIONS = {
  orig: {
    tags: {
      PreSetting: read(ORIG, 'GTM_PreSetting.html'), GAM_BASE: read(ORIG, 'GAM_BASE.html'),
      Middleware: read(ORIG, 'GAM_Middleware.html'), Anchor: read(ORIG, 'Ad_container/Anchor.html'),
      banner: read(ORIG, 'Ad_container/banner.html'), popup: read(ORIG, 'Ad_container/popup.html'),
      Display: read(ORIG, 'GAM_Display.html'),
    },
    // 依作者說明還原：記錄變更只跑 Middleware，onStartAdContainer 跑版位與 Display
    triggers: {
      'gtm.dom': [{ name: 'PreSetting', priority: 100 }, { name: 'GAM_BASE', priority: 90 }],
      'gtm.historyChange-v2': [{ name: 'Middleware', priority: 100 }],
      'onStartAdContainer': [{ name: 'Anchor', priority: 50 }, { name: 'banner', priority: 50 },
        { name: 'popup', priority: 50 }, { name: 'Display', priority: 0 }],
    },
    bannerSel: '[id^="kktv_slot_outer_"]:not(.kktv_author):not(.kktv_popup)', targetSel: 'main',
  },
  proto: {
    tags: {
      Core: read(PROTO, 'GAM_Core.html'), Navigate: read(PROTO, 'GAM_Navigate.html'),
      Anchor: read(PROTO, 'Ad_container/Anchor.html'), banner: read(PROTO, 'Ad_container/banner.html'),
      popup: read(PROTO, 'Ad_container/popup.html'),
    },
    // 版位故意排在核心前面，驗證先後順序不影響
    triggers: {
      'gtm.dom': [{ name: 'banner', priority: 100 }, { name: 'Core', priority: 90 },
        { name: 'Anchor', priority: 50 }, { name: 'popup', priority: 50 }],
      'gtm.historyChange-v2': [{ name: 'Navigate', priority: 100 }],
    },
    bannerSel: '.kktv_gam_banner', targetSel: '.article-body',
  },
};
const js = o => JSON.stringify(o).replace(/<\//g, '<\\/');
const gpt = fs.readFileSync(path.join(__dirname, 'mock-gpt.js'), 'utf8')
  .replace("var f = document.createElement('iframe');\n      f.width = slot._size[0]; f.height = slot._size[1]; f.setAttribute('data-mock-ad', id);",
    "var f = document.createElement('div'); f.className = 'mock-ad'; f.style.width = slot._size[0] + 'px'; f.style.height = slot._size[1] + 'px';\n      f.textContent = '模擬廣告 ' + slot._size[0] + '×' + slot._size[1];");
if (!gpt.includes('mock-ad')) throw new Error('mock-gpt patch failed');
const gtm = fs.readFileSync(path.join(__dirname, 'gtm-sim.js'), 'utf8');
const html = `<!DOCTYPE html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>模擬新聞網站</title>
<style>
body{margin:0;font:16px/1.6 system-ui,sans-serif;background:#fff;color:#121212}
#__next{max-width:640px;margin:0 auto;padding:16px 16px 160px}
header{font-weight:700;font-size:20px;border-bottom:3px solid #121212;padding-bottom:8px}
main{padding:8px 0;min-height:120px}main h1{font-size:24px;margin:12px 0 4px}
nav{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
nav a{display:inline-block;padding:8px 14px;background:#121212;color:#fff;text-decoration:none;border-radius:4px;font-size:14px}
nav a.alt{background:#fff;color:#121212;border:1px solid #121212}
#comments{margin-top:700px;padding:16px;background:#f3f3f3;border-radius:6px}
.sk{color:#888;background:#f1f1f1;padding:40px 12px;border-radius:6px}
.mock-ad{display:flex;align-items:center;justify-content:center;background:#e3ecf0;border:2px dashed #2e6f8e;color:#2e6f8e;font:600 14px system-ui;max-width:100%}
.kktv_author_close img,.kktv_popup_close img{display:none}
.kktv_author_close,.kktv_popup_close{cursor:pointer}
.kktv_author_close::after,.kktv_popup_close::after{content:"×";display:flex;width:34px;height:34px;margin:8px;align-items:center;justify-content:center;background:#121212;color:#fff;border-radius:50%;font:700 22px/1 system-ui}
</style>
<script id="gpt-sdk">${gpt}</script>
<script>
(function(){
  var emit = function (src, e) { try { parent.postMessage({ gamSim: src, e: e }, '*'); } catch (_) {} };
  window.__emit = emit;
  var hook = function (arr, src) { arr.push = function (e) { Array.prototype.push.call(this, e); emit(src, e); return this.length; }; };
  window.__hook = hook;
  hook(window.__gptLog, 'gpt');
  var VERSIONS = ${js(VERSIONS)};
  var m = /^#(orig|proto)-(normal|skeleton)$/.exec(location.hash) || [0, 'orig', 'normal'];
  var V = VERSIONS[m[1]];
  window.__V = V; window.__SKELETON = m[2] === 'skeleton';
  window.__TAGS = V.tags; window.__TRIGGERS = V.triggers;
  window.__gamDebug = function (msg) { emit('sim', { t: Math.round(performance.now()), type: 'core', msg: msg }); };
})();
</script>
<script>${gtm}</script>
<script>__hook(window.__simLog, 'sim');</script>
</head><body>
<div id="__next">
  <header id="top">模擬新聞</header>
  <main id="content"><article class="article-body"><h1>第 1 篇文章</h1><p>這是用 pushState 換頁的單頁網站，換頁時不會重新載入。</p></article></main>
  <nav><a href="#" id="nextLink">下一篇 →</a><a href="#comments" id="hashLink" class="alt">跳到留言（頁內錨點）</a></nav>
  <section id="comments"><b>留言區</b><p>這裡是頁內錨點 #comments 的位置。</p><a href="#top">回到頂端</a></section>
</div>
<script>
(function () {
  var n = 1, timers = [];
  var now = function () { return Math.round(performance.now()); };
  function article(k) { return '<article class="article-body"><h1>第 ' + k + ' 篇文章</h1><p>新文章內容由框架重新渲染，頁面沒有重新載入。</p></article>'; }
  function swapMain(html, cls) { // 模擬 React 卸載舊 main、在同一個位置掛上新 main
    var old = document.querySelector('#__next main'), el = document.createElement('main');
    el.id = 'content'; if (cls) el.className = cls; el.innerHTML = html;
    old.remove(); document.querySelector('#__next nav').before(el);
  }
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function doNext() {
    timers.forEach(clearTimeout); timers = []; // 像路由器一樣，新的換頁會中斷上一次還沒完成的渲染
    n++;
    var k = n;
    try { history.pushState({}, '', '?p=' + k); } catch (_) {}
    if (window.__SKELETON) {
      later(function () { swapMain('<p class="sk">載入中…</p>', 'skeleton'); }, 20);
      later(function () { swapMain(article(k)); }, 300);
    } else {
      later(function () { document.querySelector('#__next main').innerHTML = article(k); }, 80);
    }
  }
  function phase(kind) { window.__resetCap(); __emit('sim', { t: now(), type: 'phase', kind: kind, to: n + (kind === 'hash' ? 0 : kind === 'rapid' ? 2 : 1) }); }
  document.getElementById('nextLink').addEventListener('click', function (e) {
    e.preventDefault(); phase('next'); doNext(); setTimeout(report, 1000);
  });
  document.getElementById('hashLink').addEventListener('click', function () {
    phase('hash'); setTimeout(report, 1000);
  });
  window.addEventListener('message', function (ev) {
    var d = ev.data || {};
    if (d.gamCmd === 'next') document.getElementById('nextLink').click();
    if (d.gamCmd === 'hash') document.getElementById(location.hash === '#comments' ? 'backTop' : 'hashLink').click();
    if (d.gamCmd === 'rapid') { phase('rapid'); doNext(); setTimeout(doNext, 40); setTimeout(report, 1100); }
  });
  document.querySelector('#comments a').id = 'backTop';
  document.getElementById('backTop').addEventListener('click', function () { phase('hash'); setTimeout(report, 1000); });
  // 檢查 banner：存在、有廣告、緊接在目前文章的目標元素後面
  function report(retried) {
    var V = window.__V, b = document.querySelector(V.bannerSel), r = { t: now(), type: 'check', article: n };
    var visible = Array.prototype.filter.call(document.querySelectorAll('.mock-ad'), function (a) { return a.getClientRects().length > 0; }).length;
    r.ads = visible;
    if (!b) { r.status = 'missing'; }
    else if (!b.querySelector('.mock-ad') || !b.getClientRects().length) { r.status = 'empty'; }
    else {
      var prev = b.previousElementSibling;
      r.status = prev && prev.matches(V.targetSel) && !prev.classList.contains('skeleton') && prev.textContent.indexOf('第 ' + n + ' 篇') >= 0 ? 'ok' : 'misplaced';
    }
    __emit('sim', r);
    // 同一個瀏覽器裡另一邊若陷入循環會拖慢這邊，結果不對時 1 秒後再確認一次
    if (r.status !== 'ok' && retried !== true) setTimeout(function () { report(true); }, 1000);
  }
  window.addEventListener('load', function () { setTimeout(report, 1000); });
})();
</script>
</body></html>`;
fs.writeFileSync(path.join(__dirname, 'page', 'site.html'), html);
console.log('site.html', html.length, 'bytes');
