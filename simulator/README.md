# 換頁模擬器

在仿 Next.js 的單頁網站中，並排執行 repo 根目錄的原版代碼與 `v2/` 的新版代碼，
比較換頁、載入畫面、頁內錨點、快速連點時廣告的行為。

| 檔案 | 用途 |
|---|---|
| `build.js` | 讀取原版與 v2 的代碼，產生模擬網站 `page/site.html` |
| `gtm-sim.js` | 模擬 GTM：DOM Ready、記錄變更、自訂事件的觸發與代碼優先順序 |
| `mock-gpt.js` | 模擬 GPT：記錄呼叫、重複定義版位回傳 null、display 後插入假廣告 |
| `page/index.html` | 互動比較頁面，用 iframe 載入兩個版本的 `site.html` |
| `test.js` | 用無頭瀏覽器自動跑所有情境，新版有任何一項未通過就回傳錯誤碼 |

## 使用方式

改了原版或 `v2/` 的代碼後，先重新產生模擬網站：

```bash
node simulator/build.js
```

自動測試（需要 Playwright）：

```bash
node simulator/test.js
```

手動操作：用任何靜態伺服器開啟 `simulator/page/`，再打開 `index.html`，例如：

```bash
npx serve simulator/page
```

## 模擬的限制

- GTM 以同步依序執行代碼來模擬，真實 GTM 的時間點可能略有不同。
- 換頁用簡化的 DOM 操作模擬 React，真實網站的渲染次數與時間點會不同。
- 原版的 GTM 觸發條件是依作者記憶還原，原始 GTM 容器已找不到。
- 為了避免卡住瀏覽器，同一階段事件超過 12 次就判定為無限循環並停止。
