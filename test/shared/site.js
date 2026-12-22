/**
 * 測試頁共用：仿 Next.js 的換頁網站 + 檢查面板
 *
 * 用法：在 <body> 最後同步呼叫 GGATest.mount({ ... })，讓網站內容在 DOM Ready 之前就存在，
 * GTM 的「DOM 已就緒」觸發時，版位代碼才找得到 main、.article-body 這些目標元素。
 *
 * 這個檔案不執行任何廣告代碼，只負責：
 *   1. 用 history.pushState 換頁（不重新整理），模擬 Next.js 的換頁行為
 *   2. 讀取 dataLayer、GGA 的 log、GPT 的事件，顯示在右邊的檢查面板
 */
(function (w, d) {
  'use strict';

  var T0 = Date.now();
  var logLines = [];
  var state = {
    article: 1,
    skeleton: false,
    timers: [],
    slotEvents: {},       // div id -> 'requested' | 'received' | { empty, size }
    middlewareNav: 0,     // GAM_Middleware 判斷為換頁的次數
    middlewareSkip: 0,    // GAM_Middleware 判斷不用重建的次數
    dlSeen: 0
  };

  function $(sel, root) { return (root || d).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || d).querySelectorAll(sel)); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function sec() { return ((Date.now() - T0) / 1000).toFixed(2) + 's'; }

  /** 事件紀錄：src 是 GTM / GGA / GPT / 頁面 / 錯誤 / 警告 */
  function log(src, msg) {
    var line = { t: sec(), src: src, msg: String(msg) };
    logLines.push(line);
    var box = $('#gga-log');
    if (!box) return;
    var div = d.createElement('div');
    div.className = src;
    div.innerHTML = '<span class="src">' + esc(src) + '</span> ' + esc(line.t) + '  ' + esc(line.msg);
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  /* ---------------- 收集資訊 ---------------- */

  // GGA 代碼的 utils.log 會呼叫 window.__gamDebug
  w.__gamDebug = function (msg) {
    msg = String(msg);
    if (msg.indexOf('換頁：') === 0) state.middlewareNav++;
    if (msg.indexOf('不重建廣告') >= 0) state.middlewareSkip++;
    log('GGA', msg);
  };

  // console.error / console.warn（GPT 的警告也會從這裡出來）
  ['error', 'warn'].forEach(function (k) {
    var orig = w.console && w.console[k];
    if (!orig) return;
    w.console[k] = function () {
      try { log(k === 'error' ? '錯誤' : '警告', Array.prototype.map.call(arguments, String).join(' ')); } catch (_) {}
      return orig.apply(this, arguments);
    };
  });
  w.addEventListener('error', function (e) {
    if (e.message) log('錯誤', e.message + (e.filename ? '（' + e.filename.split('/').pop() + ':' + e.lineno + '）' : ''));
  });

  // dataLayer：GTM 載入後會換掉 dataLayer.push，所以用輪詢讀新的項目，不攔截 push
  w.dataLayer = w.dataLayer || [];
  function pollDataLayer() {
    var dl = w.dataLayer || [];
    for (; state.dlSeen < dl.length; state.dlSeen++) {
      var item = dl[state.dlSeen];
      if (item && item.event) log('GTM', 'dataLayer 事件：' + item.event);
    }
  }

  // GPT 事件：googletag.cmd 會在 gpt.js 載入後執行
  w.googletag = w.googletag || { cmd: [] };
  w.googletag.cmd.push(function () {
    var pubads = w.googletag.pubads();
    pubads.addEventListener('slotRequested', function (e) {
      state.slotEvents[e.slot.getSlotElementId()] = 'requested';
      log('GPT', 'slotRequested：' + e.slot.getSlotElementId());
    });
    pubads.addEventListener('slotResponseReceived', function (e) {
      state.slotEvents[e.slot.getSlotElementId()] = 'received';
      log('GPT', 'slotResponseReceived：' + e.slot.getSlotElementId());
    });
    pubads.addEventListener('slotRenderEnded', function (e) {
      state.slotEvents[e.slot.getSlotElementId()] = { empty: e.isEmpty, size: e.size };
      log('GPT', 'slotRenderEnded：' + e.slot.getSlotElementId() + (e.isEmpty ? ' → 空廣告' : ' → ' + (e.size ? e.size.join('×') : '?')));
    });
  });

  /* ---------------- 仿 Next.js 網站 ---------------- */

  function articleHtml(k) {
    return '<article class="article-body"><h1>第 ' + k + ' 篇文章</h1>' +
      '<p>這是測試用的單頁式網站。按「下一篇」會用 history.pushState 換網址，再由框架把新文章渲染進 main，頁面不會重新整理。</p>' +
      '<p>這篇是第 ' + k + ' 篇。banner 廣告應該出現在這段文章的正下方（依照版位代碼的 dom 和 place 設定）。</p></article>';
  }

  function siteHtml() {
    return '<header class="site-header" id="top">測試新聞網</header>' +
      '<main id="content">' + articleHtml(state.article) + '</main>' +
      '<nav class="site-nav"><a href="#" id="nextLink">下一篇 →</a>' +
      '<a href="#comments" class="alt">跳到留言（頁內錨點）</a></nav>' +
      '<section id="comments"><b>留言區</b><p>這裡是頁內錨點 #comments 的位置。</p>' +
      '<a href="#top">回到頂端（頁內錨點）</a></section>';
  }

  // 像 React 一樣卸載舊的 main、掛上新的 main。
  // React 會把新元素插在「下一個由 React 管理的元素」（這裡是 nav）前面，
  // 所以插在舊 main 後面的廣告，會跑到新 main 的上面。
  function swapMain(html, cls) {
    var old = $('#__next main'), el = d.createElement('main');
    el.id = 'content';
    if (cls) el.className = cls;
    el.innerHTML = html;
    old.remove();
    $('#__next .site-nav').before(el);
  }

  function later(fn, ms) { state.timers.push(setTimeout(fn, ms)); }

  // 換網址時保留目前的查詢參數（測試設定、GTM 預覽模式的參數），只改 p
  function urlFor(k) {
    var params = new URLSearchParams(location.search);
    params.set('p', k);
    return location.pathname + '?' + params.toString();
  }

  // 把第 k 篇渲染進 main（push 為 true 時先換網址，像點連結；false 時像按瀏覽器上一頁）
  function showArticle(k, push) {
    state.timers.forEach(clearTimeout); // 像路由器一樣，新的換頁會中斷上一次還沒完成的渲染
    state.timers = [];
    state.article = k;
    if (push) history.pushState({ p: k }, '', urlFor(k));
    if (state.skeleton) {
      later(function () { swapMain('<p class="skeleton-box">載入中…</p>', 'skeleton'); }, 20);
      later(function () { swapMain(articleHtml(k)); }, 400);
    } else {
      later(function () { $('#__next main').innerHTML = articleHtml(k); }, 80);
    }
  }

  function goNext() { showArticle(state.article + 1, true); }

  /* ---------------- 檢查面板 ---------------- */

  function panelHtml(opts) {
    return '<section><h2>' + esc(opts.title) + '</h2><p class="sub">' + opts.subtitle + '</p></section>' +
      (opts.settingsHtml ? '<section><h3>設定</h3>' + opts.settingsHtml + '</section>' : '') +
      '<section><h3>測試情境</h3>' +
      '<div class="row"><button id="t-next">下一篇</button><button id="t-rapid">快速連點兩次</button>' +
      '<button id="t-hash" class="alt">頁內錨點</button><button id="t-top" class="alt">回到頂端</button></div>' +
      '<div class="row"><label><input type="checkbox" id="t-skeleton"> 換頁時先出現「載入中」畫面</label></div>' +
      '<div class="row"><button id="t-console" class="alt">打開 GPT 偵錯面板</button>' +
      '<button id="t-close" class="alt">關閉蓋版廣告</button></div></section>' +
      '<section><h3>狀態檢查</h3><table id="gga-status"></table><div id="gga-notices"></div></section>' +
      '<section><h3>廣告外框（gga_slot_outer_）</h3><table id="gga-outers"></table></section>' +
      '<section><h3>GPT 版位（googletag.pubads().getSlots()）</h3><table id="gga-slots"></table></section>' +
      '<section><h3>事件紀錄</h3><div class="row"><button id="t-copy" class="alt">複製全部紀錄</button>' +
      '<button id="t-clear" class="alt">清空</button></div><div id="gga-log"></div></section>';
  }

  function adType(el) {
    if (el.classList.contains('gga_anchor')) return 'anchor';
    if (el.classList.contains('gga_popup')) return 'popup';
    return 'banner';
  }

  // banner 的位置：前一個元素（place: after）或父元素（append/prepend）裡要有目前這一篇的標題
  function bannerPlace(el) {
    var near = el.previousElementSibling || el.parentElement;
    if (!near) return { ok: false, text: '找不到相鄰元素' };
    var desc = near.tagName.toLowerCase() + (near.id ? '#' + near.id : '') + (near.className ? '.' + String(near.className).split(' ').join('.') : '');
    if (near.classList.contains('skeleton')) return { ok: false, text: '在「載入中」畫面旁邊（' + desc + '）' };
    var ok = near.textContent.indexOf('第 ' + state.article + ' 篇') >= 0;
    return { ok: ok, text: (ok ? '在第 ' + state.article + ' 篇文章旁' : '不在目前文章旁') + '（' + desc + '）' };
  }

  function iframeInfo(el) {
    var f = el.querySelector('iframe');
    if (!f) return null;
    var r = f.getBoundingClientRect();
    return Math.round(r.width) + '×' + Math.round(r.height);
  }

  function getSlots() {
    try { return w.googletag && w.googletag.apiReady ? w.googletag.pubads().getSlots() : null; } catch (_) { return null; }
  }

  function cell(cls, text) { return '<td class="' + cls + '">' + esc(text) + '</td>'; }

  function render() {
    pollDataLayer();
    var gt = w.googletag || {};
    var outers = $$('[id^="gga_slot_outer_"]');
    var slots = getSlots();
    var count = { banner: 0, anchor: 0, popup: 0 };
    outers.forEach(function (el) { count[adType(el)]++; });
    var dl = w.dataLayer || [];
    var starts = dl.filter(function (x) { return x && x.event === 'onStartAdContainer'; }).length;
    var elapsed = Date.now() - T0;

    // ---- 狀態檢查 ----
    var rows = [];
    var src = state.opts.sourceStatus ? state.opts.sourceStatus() : null;
    if (src) rows.push(['代碼來源', src.cls, src.text]);
    rows.push(['gpt.js', gt.apiReady ? 'ok' : (elapsed > 8000 ? 'bad' : 'wait'),
      gt.apiReady ? '已載入' : (elapsed > 8000 ? '沒有載入（被廣告封鎖器擋掉、網路問題，或 GTM_PreSetting 沒執行）' : '載入中…')]);
    rows.push(['GTM_PreSetting', w.ggaUtils ? 'ok' : 'bad', w.ggaUtils ? '已執行（window.ggaUtils）' : '還沒執行']);
    rows.push(['GAM_BASE', w.GGA ? 'ok' : 'bad', w.GGA ? '已執行（window.GGA）' : '還沒執行']);
    rows.push(['onStartAdContainer', starts ? 'ok' : 'bad', '共推送 ' + starts + ' 次（進入頁面 1 次 + 每次換頁 1 次）']);
    rows.push(['GAM_Middleware', 'ok', '判斷為換頁 ' + state.middlewareNav + ' 次、不重建 ' + state.middlewareSkip + ' 次']);
    ['banner', 'anchor', 'popup'].forEach(function (k) {
      rows.push([k + ' 外框數', count[k] === 1 ? 'ok' : (count[k] > 1 ? 'bad' : 'wait'), count[k] + ' 個' + (count[k] > 1 ? '（重複了）' : count[k] === 0 ? '（沒有，或還在等待目標元素）' : '')]);
    });
    if (slots) rows.push(['GPT 版位數', slots.length === outers.length ? 'ok' : 'bad', slots.length + ' 個（外框 ' + outers.length + ' 個，兩者應該相同）']);
    var banner = outers.filter(function (el) { return adType(el) === 'banner'; })[0];
    if (banner) { var bp = bannerPlace(banner); rows.push(['banner 位置', bp.ok ? 'ok' : 'bad', bp.text]); }
    $('#gga-status').innerHTML = rows.map(function (r) { return '<tr><th>' + esc(r[0]) + '</th>' + cell(r[1], r[2]) + '</tr>'; }).join('');

    var notices = state.opts.notices ? state.opts.notices() : [];
    $('#gga-notices').innerHTML = notices.map(function (n) { return '<p class="notice ' + (n.bad ? 'bad' : '') + '">' + n.html + '</p>'; }).join('');

    // ---- 廣告外框 ----
    $('#gga-outers').innerHTML = '<tr><th>類型</th><th>顯示</th><th>廣告 div id</th><th>iframe</th></tr>' + (outers.length ? outers.map(function (el) {
      var id = el.id.replace('gga_slot_outer_', '');
      var ev = state.slotEvents[id], ifr = iframeInfo(el), cs = getComputedStyle(el), shown = cs.display !== 'none' && cs.visibility !== 'hidden';
      var st = ifr ? cell('ok', '有 ' + ifr) :
        ev && typeof ev === 'object' && ev.empty ? cell('wait', '空廣告（外框已隱藏）') :
        ev ? cell('wait', ev === 'requested' ? '已送出請求' : '已收到回應') : cell('wait', '等待中');
      return '<tr><td>' + adType(el) + '</td>' + cell(shown ? 'ok' : 'wait', shown ? '顯示' : '隱藏') + '<td>' + esc(id) + '</td>' + st + '</tr>';
    }).join('') : '<tr><td colspan="4">目前沒有廣告外框</td></tr>');

    // ---- GPT 版位 ----
    $('#gga-slots').innerHTML = '<tr><th>廣告單元路徑</th><th>div id</th></tr>' + (slots ? (slots.length ? slots.map(function (s) {
      return '<tr><td>' + esc(s.getAdUnitPath()) + '</td><td>' + esc(s.getSlotElementId()) + '</td></tr>';
    }).join('') : '<tr><td colspan="2">GPT 裡沒有版位</td></tr>') : '<tr><td colspan="2">gpt.js 還沒載入</td></tr>');
  }

  function bind(id, fn) { $(id).addEventListener('click', fn); }

  w.GGATest = {
    log: log,
    lines: logLines,
    /**
     * opts.title / opts.subtitle / opts.settingsHtml：面板上方的標題與設定區（settingsHtml 可含 HTML）
     * opts.sourceStatus()：回傳 { cls: 'ok'|'bad'|'wait', text } 顯示代碼來源狀態
     * opts.notices()：回傳 [{ bad: bool, html }] 顯示提示
     */
    mount: function (opts) {
      state.opts = opts;
      var p = parseInt(new URLSearchParams(location.search).get('p'), 10);
      if (p > 0) state.article = p;

      var site = d.createElement('div');
      site.id = '__next';
      site.innerHTML = siteHtml();
      var panel = d.createElement('aside');
      panel.id = 'gga-test';
      panel.innerHTML = panelHtml(opts);
      d.body.insertBefore(site, d.body.firstChild);
      d.body.appendChild(panel);

      $('#nextLink').addEventListener('click', function (e) { e.preventDefault(); log('頁面', '點擊「下一篇」→ 第 ' + (state.article + 1) + ' 篇'); goNext(); });
      bind('#t-next', function () { $('#nextLink').click(); });
      bind('#t-rapid', function () {
        log('頁面', '快速連點兩次「下一篇」');
        goNext(); setTimeout(goNext, 40);
      });
      bind('#t-hash', function () { log('頁面', '點擊頁內錨點 #comments'); location.hash = 'comments'; });
      bind('#t-top', function () { log('頁面', '點擊頁內錨點 #top'); location.hash = 'top'; });
      $('#t-skeleton').addEventListener('change', function (e) {
        state.skeleton = e.target.checked;
        log('頁面', '換頁時先出現載入畫面：' + (state.skeleton ? '開' : '關'));
      });
      bind('#t-console', function () {
        if (w.googletag && w.googletag.apiReady && w.googletag.openConsole) w.googletag.openConsole();
        else log('警告', 'gpt.js 還沒載入，無法打開偵錯面板');
      });
      bind('#t-close', function () {
        $$('.gga_popup').forEach(function (el) { el.style.display = 'none'; });
      });
      bind('#t-copy', function () {
        var text = logLines.map(function (l) { return l.t + '\t' + l.src + '\t' + l.msg; }).join('\n');
        var status = $('#gga-status').innerText;
        var all = '【狀態檢查】\n' + status + '\n\n【事件紀錄】\n' + text;
        (navigator.clipboard ? navigator.clipboard.writeText(all) : Promise.reject())
          .then(function () { log('頁面', '已複製狀態與事件紀錄'); }, function () { log('警告', '無法複製，請手動選取紀錄'); });
      });
      bind('#t-clear', function () { logLines.length = 0; $('#gga-log').innerHTML = ''; });

      // 瀏覽器上一頁／下一頁：網址的 p 變了才重新渲染文章（只有 #錨點 變動時不動）
      w.addEventListener('popstate', function () {
        var k = parseInt(new URLSearchParams(location.search).get('p'), 10) || 1;
        log('頁面', '瀏覽器上一頁／下一頁：' + location.search + location.hash);
        if (k !== state.article) showArticle(k, false);
      });

      log('頁面', '測試頁開啟：' + location.pathname + location.search);
      render();
      setInterval(render, 500);
    }
  };
})(window, document);
