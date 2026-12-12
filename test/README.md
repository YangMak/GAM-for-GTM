# 真實 GPT 測試頁

用真的 Google 廣告代碼（gpt.js）測試 GGA 這 7 段代碼。共有兩個測試頁：

| 測試頁 | 廣告代碼由誰執行 | 用途 |
|---|---|---|
| A. `simulated-gtm.html` | 測試頁自己照 GTM 的觸發順序執行 repo 裡的 7 段代碼 | 只驗證代碼本身 |
| B. `real-gtm.html` | 你的 GTM 容器 | 驗證 GTM 裡的代碼和觸發條件設定 |

兩頁用的是同一個仿 Next.js 的換頁網站和檢查面板。**A 正常、B 有問題，就是 GTM 設定的問題。**

## 1. 開啟測試頁

測試頁要透過本機伺服器開啟，直接雙擊 HTML 檔讀不到代碼，GPT 也無法正常運作。

在 repo 資料夾（有 `GAM_BASE.html` 的那一層）執行下面任一個指令：

```bash
npx serve
```

```bash
python3 -m http.server
```

然後用瀏覽器打開：

- `npx serve`：
  - A：`http://localhost:3000/test/simulated-gtm.html`
  - B：`http://localhost:3000/test/real-gtm.html`
- `python3 -m http.server`：把上面網址的 `3000` 換成 `8000`。

> 測試前請關閉廣告封鎖器，或把 localhost 加入白名單，否則 gpt.js 和 GTM 會被擋掉。

## 2. 測試頁 A：模擬 GTM

打開就會自動執行，不需要設定。面板上方可以切換兩個設定：

- **廣告來源**：
  - **Google 公開測試版位**（預設）：把 defslot 換成 `/6355419/Travel/Europe/France/Paris`，一定會回傳 300×250 的測試廣告。anchor 的尺寸（320×50、320×100）可能拿到空廣告，外框會被隱藏，這是正常的。
  - **原檔的 defslot**：使用代碼裡你自己的 GAM 版位。從 localhost 發出的請求，可能因為網域沒有授權而回傳空廣告。
- **banner 的 dom**：`.article-body`（建議）或 `main`（原檔）。選 `main` 時，「先出現載入畫面」的情境會讓 banner 跑到文章上面，這是已知的限制。

這些設定只影響這次執行，不會修改 repo 裡的檔案。

## 3. 測試頁 B：用你的 GTM

### 3-1. 在 GTM 新增代碼

建議開一個測試用的工作區。在「代碼」新增 7 個「自訂 HTML」代碼，把各檔案的內容整段貼上。

| 代碼 | 觸發條件 | 代碼觸發優先順序 |
|---|---|---|
| GTM_PreSetting | DOM 已就緒（所有網頁） | 100 |
| GAM_BASE | DOM 已就緒（所有網頁） | 90 |
| GAM_Middleware | 記錄變更（History Change） | 不用設定 |
| Ad_container/banner | 自訂事件 `onStartAdContainer` | 50 |
| Ad_container/Anchor | 自訂事件 `onStartAdContainer` | 50 |
| Ad_container/popup | 自訂事件 `onStartAdContainer` | 50 |
| GAM_Display | 自訂事件 `onStartAdContainer` | 0 |

- 「代碼觸發優先順序」在每個代碼的「進階設定」裡，數字大的先執行。
- 自訂事件的名稱要完全一樣：`onStartAdContainer`，大小寫要一致。
- 三種觸發條件都要先在「觸發條件」頁面建立。只需要建一次，就能給多個代碼共用。

### 3-2. 測試時建議修改的地方

- **defslot**：第一次測試時，三個版位的 defslot 都先改成 `/6355419/Travel/Europe/France/Paris`，確認會出現廣告後，再換回你自己的版位。
- **banner 的 dom**：改成 `'.article-body'`。測試網站的文章本文就是這個元素。

### 3-3. 設定容器 ID 並開啟測試頁

1. 打開 `test/real-gtm.html`，把開頭這一行改成你的容器 ID，然後存檔：

   ```js
   var GTM_ID = 'GTM-XXXXXXX'; // ← 改成你的 GTM 容器 ID
   ```

   容器 ID 只從這一行讀取，頁面上和網址都不能更改，避免有人傳一個連結，讓測試頁載入來源不明的 GTM。

2. 開啟測試頁，兩種方式擇一：
   - **用預覽模式（不用發布）**：在 GTM 按「預覽」，網址填 B 的網址，例如 `http://localhost:3000/test/real-gtm.html`。Tag Assistant 會開啟測試頁，並顯示每個事件觸發了哪些代碼。
   - **容器已發布**：直接打開 B 的網址。

## 4. 測試情境與檢查重點

面板上的「測試情境」按鈕，會模擬使用者在 Next.js 網站上的操作。

| 情境 | 按鈕 | 應該看到 |
|---|---|---|
| 進入頁面 | （打開頁面） | 3 個外框都在，「iframe」欄都顯示尺寸；console 沒有 GPT 錯誤 |
| 換頁 | 下一篇 | 舊廣告被移除、新廣告出現；「GAM_Middleware 判斷為換頁」加 1；外框數和 GPT 版位數都還是 3 個 |
| 頁內錨點 | 頁內錨點、回到頂端 | 廣告不變；「不重建」加 1 |
| 快速換頁 | 快速連點兩次 | 最後只剩一組廣告；沒有「defineSlot 失敗」的紀錄 |
| 換頁前先出現載入畫面 | 勾選「換頁時先出現『載入中』畫面」，再按下一篇 | banner 位置顯示「在第 N 篇文章旁」 |
| 瀏覽器上一頁 | 瀏覽器的上一頁按鈕 | 和「下一篇」相同 |

面板說明：

- **狀態檢查**：綠色是正常，紅色是有問題，黃色是等待中或可以接受的情況（例如空廣告）。
- **事件紀錄**：依時間列出各來源的紀錄：
  - GTM：dataLayer 事件、模擬 GTM 執行了哪個代碼；
  - GGA：代碼裡 `utils.log` 的訊息；
  - GPT：版位請求、回應、渲染完成；
  - 錯誤／警告：console 的錯誤和警告。
- **打開 GPT 偵錯面板**：Google 內建的 Publisher Console，可以看到每個版位的請求細節。

另外也可以打開瀏覽器的開發者工具（F12），在 Elements 頁籤裡確認每個 `gga_slot_outer_` 底下有沒有 iframe。

## 5. 回報結果

每個情境跑完後，按面板上的「複製全部紀錄」，把內容貼給 Claude；或是把面板截圖給 Claude。

A、B 都跑的話，請標明是哪一頁的結果。

## 6. 安全注意事項

- **拿到檔案的人可以改自己那份的 ID**：改過的檔案只會在他自己的電腦上執行，影響不到你的 repo、GTM 和媒體網站。
- **repo 的寫入權限**：只給信任的人。合併修改前先看過內容，特別是 `real-gtm.html` 的 `GTM_ID`，以及會載入外部程式的地方。
- **GTM 容器才是最需要保護的**：GGA 上線後，能在容器裡發布的人，就能在所有媒體網站上執行任意 JS。建議做到這幾點：
  - GTM 帳號開啟兩步驟驗證；
  - 「發布」權限只給少數人；
  - 定期檢查容器的使用者清單和版本紀錄。
