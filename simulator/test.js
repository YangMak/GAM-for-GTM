// 自動測試：用無頭瀏覽器對原版與新版跑「進入頁面 → 下一篇 → 頁內錨點 → 回頂端 → 快速連點兩次 → 下一篇」
// 用法：node simulator/build.js && node simulator/test.js   （需要 playwright：npm i -D playwright）
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const PAGE = path.join(__dirname, 'page');

const server = http.createServer((req, res) => {
  const file = path.join(PAGE, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(PAGE) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': file.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/plain' });
  fs.createReadStream(file).pipe(res);
});

(async () => {
  await new Promise(r => server.listen(0, r));
  const base = 'http://localhost:' + server.address().port;
  const browser = await chromium.launch();
  const steps = [['進入頁面', null], ['下一篇', 'next'], ['頁內錨點', 'hash'], ['回到頂端', 'hash'], ['快速連點兩次', 'rapid'], ['下一篇', 'next']];
  let failed = 0;
  for (const mode of ['normal', 'skeleton']) {
    for (const v of ['orig', 'proto']) {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.route(/^https?:\/\/(?!localhost)/, r => r.fulfill({ status: 204, body: '' })); // 不連外
      await page.addInitScript(() => {
        window.__msgs = [];
        window.addEventListener('message', e => { if (e.data && e.data.gamSim) window.__msgs.push(e.data); });
      });
      await page.goto(`${base}/site.html#${v}-${mode}`);
      console.log(`\n=== ${v === 'orig' ? '原版' : '新版'} / ${mode === 'normal' ? '一般換頁' : '先出現載入畫面'}`);
      for (const [label, cmd] of steps) {
        if (cmd) await page.evaluate(c => window.postMessage({ gamCmd: c }, '*'), cmd);
        await page.waitForTimeout(2300);
        const msgs = await page.evaluate(() => window.__msgs.splice(0));
        const check = (msgs.filter(m => m.e.type === 'check').pop() || {}).e;
        const loop = msgs.some(m => m.e.type === 'LOOP_CAP');
        const defs = msgs.filter(m => m.gamSim === 'gpt' && m.e.type === 'defineSlot').length;
        const ok = check && check.status === 'ok' && !loop;
        if (v === 'proto' && !ok) failed++;
        console.log(`  ${ok ? '✓' : '✗'} ${label.padEnd(8, '　')} banner=${check ? check.status : '沒有回報'} 畫面上廣告=${check ? check.ads : '?'} 定義版位=${defs}${loop ? ' 無限循環' : ''}`);
      }
      if (errors.length) { console.log('  JS 錯誤：', errors.join(' | ')); if (v === 'proto') failed++; }
      await page.close();
    }
  }
  await browser.close();
  server.close();
  console.log(failed ? `\n新版有 ${failed} 項未通過` : '\n新版全部通過');
  process.exit(failed ? 1 : 0);
})();
