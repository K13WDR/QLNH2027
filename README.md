# 冬季登山裝備與分帳 — 離線優先 PWA

一款專為冬季高海拔登山隊打造的 **Offline-First Progressive Web App（離線優先 PWA）**，前端為純靜態檔案（可部署於 GitHub Pages），後端以 **Google Apps Script (GAS)** 直接串接現有的 Google 試算表作為資料庫。

---

## 核心特色

- **離線優先（IndexedDB + Optimistic UI）**：無訊號的山屋或營地依然能打勾、填裝備、記帳；每筆異動即時寫入本機並以「列級／欄位級 Patch」排入 `syncQueue`，恢復訊號時自動或手動同步，**絕不整表覆蓋**。
- **六車專屬莫蘭迪色系連動**：依車輛 `色系標籤`（`藍` / `綠` / `橘` / `紫` / `粉` / `青`）套用柔和卡片色與隊員徽章，貫穿 4 大頁籤。
- **行動端單手友善**：底部固定 4 大頁籤、大按鈕、高對比深色／清爽亮色切換，清楚區分「可互動編輯區」與「自動計算唯讀區」。
- **零門檻 Mock 展示模式**：未填入 `VITE_GAS_URL` 時自動載入內建範例資料（2 車、4 人、60 項個人裝備目錄、28 項團體公裝、5 筆分帳），可直接在本地完整驗收。

---

## 專案結構

```text
├── gas/
│   └── Code.gs                       # Google Apps Script 後端 API（單檔）
├── web/                              # Vite + React + TypeScript + Tailwind + PWA
│   ├── src/
│   │   ├── types/schema.ts           # 嚴格對應 7 張試算表欄位
│   │   ├── constants/colors.ts       # 六車莫蘭迪色系（亮／暗雙模式）
│   │   ├── constants/mockData.ts     # 內建完整展示資料（含 60 項個裝目錄與 28 項公裝）
│   │   ├── db/idb.ts                 # IndexedDB 儲存層（7 表 + syncQueue + meta）
│   │   ├── services/api.ts           # GAS 通訊（text/plain;charset=utf-8 防 CORS preflight）
│   │   ├── services/syncEngine.ts    # Optimistic UI 與欄位級 Patch 佇列合併
│   │   ├── utils/settlement.ts       # 車資整合、淨額總表（總和=0）與貪婪最少轉帳配對
│   │   └── components/tabs/          # 四大核心功能頁籤
│   └── .env.example
└── .github/workflows/deploy.yml      # GitHub Pages 自動部署工作流
```

---

## 一、Google 試算表結構需求

請確認您的 Google 試算表包含以下 **12 張分頁**，且第 1 列欄位名稱完全一致（順序可彈性調整，GAS 會依標題名稱動態對應；執行 `setupMissingSheets()` 可自動補建缺少的分頁與新欄位，不會覆蓋既有資料）：

1. **`行程資訊`**：`行程ID`, `行程名稱`, `出發日期`, `結束日期`, `天數`, `總集合地點`, `緊急聯絡人`, `備註`, `預計下山時間`, `留守寬限分鐘`, `平安報備狀態`, `平安報備時間`, `留守逾時已通知`, `山區地點`, `山區緯度`, `山區經度`, `總集合地圖連結`, `訂餐綁定睡袋`, `平安報備者ID`, `領隊ID`, `個資清除天數`, `個資已清除`
2. **`車輛`**：`車輛ID`, `車輛名稱`, `色系標籤`, `集合出發地點`, `主駕駛ID`, `副駕駛ID`, `座位上限`, `油錢過路停車總計`, `備註`, `集合地圖連結`, `車資代付者ID`
3. **`人員`**：`人員ID`, `姓名`, `出發地`, `搭乘車輛ID`, `角色備註`, `手機`, `緊急聯絡人`, `緊急聯絡人關係`, `緊急連絡人手機`, `銀行代碼`, `匯款帳號`, `血型同意分享`, `血型`, `性別`, `年紀`, `綽號`, `藥物過敏`, `慢性病史`, `個人PIN雜湊`
4. **`團體裝備`**：`公裝ID`, `分類`, `裝備項目`, `雪季必備`, `需求數量`, `規格備註`, `裝備負責人ID`, `攜帶車輛ID`, `攜帶狀態`, `已帶出`, `已帶回`, `單件重量g`
5. **`個人裝備目錄`**（唯讀主檔，60 項）：`目錄ID`, `分類`, `裝備項目`, `雪季必備`, `預設規格備註`
6. **`個人裝備填寫`**：`紀錄ID`, `人員ID`, `目錄ID`, `主裝備`, `備用裝備`, `已打包確認`, `備註`, `主裝備重量g`, `備用裝備重量g`, `不攜帶`, `自訂裝備名稱`, `自訂分類`
7. **`分帳明細`**：`帳目ID`, `日期`, `代付者ID`, `項目名稱`, `費用類別`, `金額`, `分攤方式`, `指定分攤人員ID清單`, `備註`, `收據照片`
   - `分攤方式`：`"全體均分"` 或 `"指定分攤"`
   - `指定分攤人員ID清單`：以 `" , "` 分隔（例：`"M01 , M02"`）
8. **`留言板`**：`留言ID`, `時間`, `發布者ID`, `類別`, `內容`, `置頂`, `圖片`
9. **`行程記錄`**：`記錄ID`, `類型`, `天數或標籤`, `標題`, `內容說明`, `連結網址`, `建立者ID`, `更新時間`
10. **`餐食規劃`**：`餐食ID`, `天數`, `餐別`, `用餐方式`, `餐點內容`, `食材清單`, `採買攜帶人ID`, `攜帶車輛ID`, `預估重量g`, `已準備`, `備註`
11. **`訂餐租借`**：`人員ID`, `是否訂餐`, `訂餐餐別備註`, `飲食習慣`, `是否租睡袋`, `租借晚數與備註`, `訂餐金額`, `訂餐付款人ID`, `租睡袋金額`, `租睡袋付款人ID`
12. **`還款紀錄`**：`還款ID`, `付款人ID`, `收款人ID`, `金額`, `時間`, `確認狀態`, `備註`

### 選用進階：鎖屏／關 App 外部即時推播（零伺服器成本）
若希望手機完全關閉 PWA 或鎖屏待機時也能秒收新留言推播，只需在 Apps Script「**專案設定 → 指令碼屬性**」新增以下任一組參數，並手動執行一次 `testPushWebhook()` 完成一次性外部連線授權即可：
- **ntfy.sh（最簡單免費）**：設定 `NTFY_TOPIC`（任意私密主題名，隊員手機安裝 ntfy App 訂閱該主題）
- **Telegram Bot**：設定 `TELEGRAM_BOT_TOKEN` 與 `TELEGRAM_CHAT_ID`
- **LINE Messaging API**：設定 `LINE_CHANNEL_ACCESS_TOKEN` 與 `LINE_TO_ID`

---

## 二、Google Apps Script (GAS) 部署步驟（試算表可維持私人不公開！）

> **權限與安全說明**：您不需要公開試算表，也不需要提供 Google 帳號密碼給前端或任何人。透過將腳本綁定在試算表並以「您的身分」執行，試算表本身可以維持完全私人狀態，API 存取則由 `PASSCODE` 通關密語把關。

1. 開啟您已建立的 Google 試算表。
2. 點擊上方選單 **「擴充功能」→「Apps Script」**。
3. 刪除編輯器中預設的 `myFunction`，將本專案 [`gas/Code.gs`](./gas/Code.gs) 的全部內容貼上並按 `Ctrl + S` 儲存。
4. **設定通關密語（必填！未設定時後端會拒絕所有存取）**：
   - 點擊左側齒輪 **「專案設定」** → 拉到最下方 **「指令碼屬性」** → 按「新增指令碼屬性」。
   - 屬性名稱填 `PASSCODE`，值填入您自訂的高強度隊伍密語，按下儲存（請勿使用曾出現在公開文件或原始碼中的字串，並建議每趟行程更換一次密語）。
   - **安全機制**：`Code.gs` 不內建預設密語；若未於指令碼屬性設定 `PASSCODE`，所有 `doGet`/`doPost` 請求一律回傳 `PASSCODE_NOT_CONFIGURED` 拒絕存取。
5. **安裝試算表變更與留守逾時觸發器（建議）**：
   - 在 Apps Script 編輯器上方函式選單執行一次 `installSafetyAndEditTriggers()` 並完成授權，即可同時啟用：
     1. 直接手動編輯試算表時自動更新 `LAST_UPDATED`（讓前端輕量 `checkOnly` 輪詢即時偵測）
     2. 每 15 分鐘定時檢查 `checkOverdueSafetyAlerts()`：若超過「預計下山時間 + 留守寬限分鐘」仍未標記「已平安下山」，自動透過現有推播通知留守人；回報平安下山後即停止通知。
6. **（可選）檢查缺少的分頁**：若試算表還沒建齊分頁，可在編輯器上方函式選單選擇 `setupMissingSheets` 並按「執行」（只會補建缺少的分頁與第 1 列標題，不會覆蓋既有資料）。
6. **部署為網頁應用程式**：
   - 點擊右上角 **「部署」→「新增部署」**。
   - 類型選擇 **「網頁應用程式（Web app）」**。
   - **執行身分（Execute as）**：選擇 **「我（Me）」**。
   - **誰可以存取（Who has access）**：選擇 **「任何人（Anyone）」**。
   - 點選「部署」→ 依畫面授權自己的 Google 帳號（若出現「Google 尚未驗證這個應用程式」，點「進階」→「前往...（不安全）」允許即可，因為這是您自己寫的腳本）。
7. 複製產生的 **網頁應用程式 URL**（結尾為 `/exec`）。

> 若未來修改了 `Code.gs`，請點「部署」→「管理部署作業」→ 編輯並選「**新版本**」後重新部署，URL 會維持不變。

---

## 三、本地開發與驗收

```bash
cd web
npm install
npm run dev
```

- 預設尚未建立 `.env` 時，開啟瀏覽器會自動進入 **「展示模式（Mock Data）」**，可直接測試 4 大頁籤、莫蘭迪六車色系、離線斷網同步佇列與分帳轉帳演算法。
- 若要在本地直接串接 GAS，可在 `web/.env` 填入：
  ```env
  VITE_GAS_URL=https://script.google.com/macros/s/你的部署ID/exec
  ```
  或直接在 App 右上角「齒輪設定」中輸入 GAS URL 與通關密語即可即時切換！

---

## 四、部署至 GitHub Pages

本專案已內建 GitHub Actions 工作流 [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml)，且 `vite.config.ts` 已設定 `base: './'`，免手動修改子路徑。

1. 在 GitHub 建立一個新的 Repository（Public Repo 可免費啟用 GitHub Pages），並將本專案推至 `main` 分支：
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Winter mountaineering offline PWA"
   git branch -M main
   git remote add origin https://github.com/<你的帳號>/<Repo名稱>.git
   git push -u origin main
   ```
2. 前往 GitHub Repo 的 **Settings → Pages**：
   - **Build and deployment → Source** 選擇 **GitHub Actions**。
3. **（建議）設定 GAS 網址變數**：
   - 前往 **Settings → Secrets and variables → Actions → Variables** 頁籤。
   - 按 **New repository variable**：
     - Name：`VITE_GAS_URL`
     - Value：貼上步驟二複製的 GAS 網頁應用程式 URL（`/exec` 結尾）。
   - > **注意**：請不要把 `PASSCODE` 放進前端環境變數！`PASSCODE` 應由隊員首次打開網站時自行輸入並記存在各自的手機本機中。
4. 前往 **Actions** 頁籤，重新觸發 `Deploy PWA to GitHub Pages`（或再次 push），待部署完成後即會產生公開網址 `https://<你的帳號>.github.io/<Repo名稱>/`。
5. 手機以 Safari（iOS）或 Chrome（Android）開啟網址後，選擇「**加入主畫面**」即可像原生 App 般離線使用！
