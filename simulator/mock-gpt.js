// 模擬 GPT（gpt.js）：記錄呼叫、重複定義版位回傳 null、display 後非同步插入 iframe 並觸發 slotRenderEnded
(function () {
  var gt = window.googletag = window.googletag || { cmd: [] };
  var log = window.__gptLog = [];
  function now() { return Math.round(performance.now()); }
  var slots = {}, listeners = { slotRenderEnded: [] }, servicesEnabled = false, seq = 0;
  function pickSize(size) {
    var list = typeof size[0] === 'number' ? [size] : size;
    for (var i = 0; i < list.length; i++) if (!(list[i][0] === 1 && list[i][1] === 1)) return list[i];
    return list[0];
  }
  function Slot(path, size, id) {
    var n = ++seq;
    this.getAdUnitPath = function () { return path; };
    this.getSlotElementId = function () { return id; };
    this.getSlotId = function () { return { getId: function () { return path + '_' + n; } }; };
    this.addService = function () { return this; };
    this.defineSizeMapping = function () { return this; };
    this._size = pickSize(size);
  }
  gt.defineSlot = function (path, size, id) {
    if (slots[id]) { log.push({ t: now(), type: 'defineSlot_duplicate_returns_null', id: id }); return null; }
    var s = new Slot(path, size, id); slots[id] = s;
    log.push({ t: now(), type: 'defineSlot', id: id, path: path });
    return s;
  };
  gt.destroySlots = function (arr) {
    var ids = arr ? arr.map(function (s) { return s.getSlotElementId(); }) : Object.keys(slots);
    ids.forEach(function (id) { delete slots[id]; });
    log.push({ t: now(), type: 'destroySlots', count: ids.length });
    return true;
  };
  var pubads = {
    enableSingleRequest: function () { if (servicesEnabled) log.push({ t: now(), type: 'WARN_enableSingleRequest_after_enableServices' }); return true; },
    collapseEmptyDivs: function () {},
    addEventListener: function (type, fn) { (listeners[type] = listeners[type] || []).push(fn); return pubads; },
    removeEventListener: function (type, fn) { var a = listeners[type] || []; var i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); return true; },
    refresh: function () {}
  };
  gt.pubads = function () { return pubads; };
  gt.enableServices = function () { if (servicesEnabled) log.push({ t: now(), type: 'WARN_enableServices_again' }); servicesEnabled = true; };
  gt.sizeMapping = function () { return { addSize: function () { return this; }, build: function () { return []; } }; };
  gt.display = function (id) {
    var slot = slots[id];
    if (!slot) { log.push({ t: now(), type: 'display_undefined_slot', id: id }); return; }
    log.push({ t: now(), type: 'display', id: id });
    setTimeout(function () {
      if (slots[id] !== slot) { log.push({ t: now(), type: 'render_skipped_destroyed', id: id }); return; }
      var el = document.getElementById(id);
      if (!el) { log.push({ t: now(), type: 'render_div_missing', id: id }); return; }
      var f = document.createElement('iframe');
      f.width = slot._size[0]; f.height = slot._size[1]; f.setAttribute('data-mock-ad', id);
      el.appendChild(f);
      log.push({ t: now(), type: 'render', id: id, listeners: listeners.slotRenderEnded.length });
      listeners.slotRenderEnded.slice().forEach(function (fn) { fn({ slot: slot, isEmpty: false, size: slot._size }); });
    }, 150);
  };
  var q = gt.cmd;
  gt.cmd = { push: function () {
    for (var i = 0; i < arguments.length; i++) {
      try { arguments[i](); } catch (e) { log.push({ t: now(), type: 'cmd_error', msg: String(e && e.message || e) }); }
    }
    return 1;
  } };
  (q || []).forEach(function (f) { gt.cmd.push(f); });
})();
