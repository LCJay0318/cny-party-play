# 🧧 團圓派對｜過年手機桌遊平台（《誰是臥底》過年派對版）

免下載 App、免共用電視／電腦、**完全不用綁定信用卡（\$0 免費方案）**！  
房主用手機開房後，親友直接掃描房主手機上的 **QR Code** 或點 **LINE 群組連結** 即可進房，每支手機即時同步公開戰況與專屬秘密詞。

---

## ✨ 已內建的完整平台核心功能

1. **房間大廳與進房分享**：4 碼房號、離線高清晰 SVG QR Code（支援點擊全螢幕放大）、一鍵分享到 LINE / 複製帶房號邀請連結。
2. **斷線重連與房主移交**：切回 LINE 講電話後重開網頁自動重連；房主若意外離線，在線玩家可一鍵接管房主權限繼續遊戲。
3. **秘密配牌防偷窺**：每位玩家的秘密詞存在各自專屬節點（搭配 Firebase 安全規則僅本人可讀），支援「點擊翻開／蓋起紅包詞卡」與遊戲中「偷看我的詞」。
4. **即時回合狀態機**：看詞確認進度 → 隨機發言順序與倒數計時（支援口頭講或選填文字線索）→ 全員匿名投票 → 開票明細與平票 PK → 勝負判定與**過年紅包累計積分榜**。
5. **同房免重掃再來一局**：一局結束後直接原班人馬開下一局，積分自動累計。
6. **雙連線模式**：
   - **Firebase Spark 免費雲端模式**：全家各自手機 4G/5G/Wi-Fi 跨裝置穩定同步。
   - **本機試玩模式 + AI 測試機器人**：免設定帳號即可單人或開多分頁直接試玩全流程。

---

## 🚀 免費上線教學（完全免綁信用卡，約 5 分鐘）

### 步驟 1：建立免費 Firebase Spark 專案（即時同步資料庫）

1. 前往 [Firebase Console](https://console.firebase.google.com/?utm_source=antigravity) 登入 Google 帳號，點「**新增專案**」（預設就是免費 Spark 方案，**不需要綁定信用卡**）。
2. **開啟匿名登入**（讓每支手機自動取得安全識別碼，不用註冊帳號）：
   - 左側選單 → **Build** → **Authentication** → 點「開始使用」→ **Sign-in method** → 啟用「**匿名（Anonymous）**」並儲存。
3. **建立 Realtime Database**：
   - 左側選單 → **Build** → **Realtime Database** → 點「建立資料庫」→ 地區建議選 **Singapore (`asia-southeast1`)**（離台灣最近、延遲最低）→ 先選鎖定模式建立即可。
4. **貼上安全規則**（保護每人秘密詞不被其他人偷看）：
   - 切到 Realtime Database 的 **Rules（規則）** 分頁，把本專案根目錄的 [`database.rules.json`](./database.rules.json) 內容完整複製貼上，按下「**發布（Publish）**」。
5. **取得設定值**：
   - 點左上角齒輪 → **專案設定（Project settings）** → 拉到最下方新增一個 **網頁應用程式（Web App `</>`）** → 複製畫面上的 `firebaseConfig`。
   - 將 `apiKey`、`authDomain`、`databaseURL`、`projectId`、`storageBucket`、`messagingSenderId`、`appId` 貼進本專案的 [`firebase-config.js`](./firebase-config.js) 並存檔。
   - *(也可以先不改檔，直接打開網頁點右上角 ⚙️ 貼入測試！)*

---

### 步驟 2：免費託管純靜態網頁（二選一，皆免綁卡）

本專案是 **100% 純靜態網頁（零建置步驟、全相對路徑）**，直接上傳整個資料夾即可：

- **方法 A：GitHub Pages（最推薦）**
  1. 把 `cny-party-play` 資料夾推上你的 GitHub Repository。
  2. 進入 Repo → **Settings** → **Pages** → Source 選 `Deploy from a branch` → 選 `main` 與 `/ (root)` → Save。
  3. 1 分鐘後即可獲得免費 HTTPS 網址（`https://<你的帳號>.github.io/<專案名>/`），過年直接分享給全家！
- **方法 B：Cloudflare Pages / Firebase Hosting**
  - **Cloudflare Pages**：登入免費帳號 → Workers & Pages → Create → Upload assets → 直接拖曳整個 `cny-party-play` 資料夾上傳，30 秒取得免費 HTTPS 網址。
  - **Firebase Hosting**：在 Spark 免費專案內直接使用 `firebase deploy --only hosting`。

---

## 🧩 專案結構與未來擴充其他桌遊

```text
cny-party-play/
├── index.html                   # 單頁行動端入口
├── firebase-config.js           # 貼上你的免費 Firebase Spark 設定（只需改這 1 檔）
├── database.rules.json          # Realtime Database 安全規則（防偷看秘密詞）
├── css/styles.css               # 台灣年節宣紙＆朱紅漆器設計系統
└── js/
    ├── app.js                   # 主畫面與互動流程控制器
    ├── config.js                # 設定讀取與連線模式管理
    ├── transport/
    │   ├── interface.js         # 統一房間傳輸層介面
    │   ├── firebase-rtdb.js     # Firebase Spark 即時同步 + 在線偵測
    │   └── local-channel.js     # 本機多分頁 BroadcastChannel 同步
    ├── games/
    │   ├── registry.js          # 遊戲合輯註冊表（擴充新遊戲入口）
    │   └── undercover/
    │       ├── words.js         # 台灣過年 / 美食 / 生活精選詞庫（58 組）
    │       └── engine.js        # 《誰是臥底》狀態機、投票結算與紅包計分
    └── utils/
        ├── qrcode.js            # 零依賴高清晰 SVG QR Code 產生器
        └── sound.js             # Web Audio API 節慶音效合成器
```

日後想在同一個大廳加入《印加寶藏》、《語破天機》或《阿瓦隆》，只需在 `js/games/` 新增對應遊戲模組並於 `js/games/registry.js` 註冊，即可直接沿用現有的 QR Code 開房、即時同步、斷線重連與紅包排行榜系統！
