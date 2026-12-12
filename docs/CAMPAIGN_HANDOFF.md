# 通關模式「夜幕五號館」開發節點與接續指南（Handoff Checkpoint）

> **更新日期**：2026-12-11  
> **目前階段**：五關一階段已實裝。前四關集齊 ♦ 緹可、♣ 維斯帕、♠ 莫爾迦、♥ 露玖，擊敗露玖後揭露 🃏 潔絲塔。五位角色各有六種表情、獨立尾圖、包廂背景與記分板紋章。

---

## 1. 已鎖定的核心設計決策（後續請勿偏離）

1. **牌桌視覺（承襲基礎模式）**：
   - 維持基礎模式經典**深綠絨布賭桌**（`#08251f` / `#123b32` / `#1a4b3f` ＋ `frontend/assets/table-felt.jpg`），不改酒紅桌布。
   - 採用**微笑雙弧線環抱式寬幅綠桌**（SVG 精準繪製胡桃木外框＋黃銅鑲邊＋左右寬廣綠布翼面），中央專心放置 **2×5 對戰牌面**，桌緣正上方不放置橫貫名牌條，讓角色腰部自然落於遠端木框之後。
2. **場景融入式道具 UI（Diegetic UI）**：
   - 左上：高對比銳利斜角 `STAGE 01 · 角色名` 關卡色條 ＋ 黃銅圓形 `?` 規則鈕（原生 `<dialog closedby="any">`）。
   - 綠桌左翼：直立式黃銅象牙 `J / Q / K / JK` 雙方功能卡立牌架。
   - 綠桌右翼：胡桃木黃銅**機械翻牌記分板**（頂部為復古賭館紋章：方塊／單片鏡／天秤、3+1 顆大局寶石燈、左右發光燈管、3D 翻頁比分牌）。
   - 螢幕底緣：第一人稱微扇形手持手牌（支援點擊與拖曳出牌），功能卡階段平滑切換為 4 張功能卡並在綠桌 2×5 上直接即時預演。
3. **世界觀與角色雙層設定（表設定 × 裏設定）**：
   - **正式鎖定畫風：方案 B「極粗墨線・高對比暗黑漫畫風（Graphic Comic Noir）」**（視覺基準圖見 `docs/character-sheets/style-lock-reference.jpg`）：
     - **角色**：厚實變粗外輪廓黑墨線＋鮮明雙層硬邊賽璐璐陰影＋強背光輪廓光（Rim Highlight），4 色上限色盤、幾何平面瞳孔、零油膩 AI 漸層。
     - **包廂背景**：大幅減法設計——**移除繁複細碎雕花與齒輪**，改以大塊粗黑墨線暗影拱門、簡潔絲絨簾幕剪影與高對比單色斜射窗光（珊瑚紅／幻影紫／深淵青）襯托角色。
     - **牌桌與道具**：保留經典深綠絨布弧形桌底，強化粗黑描邊漫畫線條與高對比實體道具感。
   - **表設定**：神秘復古地下撲克沙龍「**夜幕五號館（THE FIFTH PARLOR）**」。三位守關莊家第一階段**全面無惡魔角**、道具與稱號不外露魔族字眼。
   - **裏設定伏筆（四花色 × 尾環階級系統）**：透過獨立動畫圖層（`540×560` 2K 方案 B 精繪去背延伸根部 PNG，直接錨定於 `.dealer-figure` 人物座標系內）在弧形桌後暗影處微微搖晃的**隱藏惡魔尾**，以尾桿立體金環數量暗喻五號館階級、並以尾刃對應撲克四花色——**01 緹可 ♦ 1 金環緋紅菱形刃尾**（`tiko/tail.png`）、**02 維斯帕 ♣ 2 金環哥德梅花刃尾**（`vesper/tail.png`）、**03 莫爾迦 ♠ 3 金環黑曜青晶黑桃刃尾**（`morga/tail.png`），隨平常／思考／得意／吃驚自動朝外側擺動（`--tail-dir`），確保各視窗比例下根部穩固銜接腰際且不與肩披／對話框互遮，搭配三視圖右側「二階段黑影長角覺醒形態」供未來擴充。
4. **四花色與第五人亂入陣容**：
   - **STAGE 01｜緹可（TIKO）— ♦ 方塊** — 紅磚牌廊・見習荷官（`beginner` 輕鬆，珊瑚橘紅 `#ff5c6c`，耳狀髮束＋`1♦`/`5♦` 雙插牌小黑禮帽＋紅金翻領馬甲與左胸紅金方塊 `♦` 懷錶鏈別針＋紅寶石菱形蝴蝶結＋正側背同步不對稱吊帶襪，緋紅方塊紋章，**1 金環緋紅菱形刃尾**）。
   - **STAGE 02｜維斯帕（VESPER）— ♣ 梅花** — 紫帷舞台・近景魔術師（`intermediate` 標準，幻影紫 `#a855f7`，紫銀不對稱短髮＋**金框哥德三葉梅花 `♣` 單片紫晶鏡**＋紫晶梅花領巾胸針＋深靛紫金邊燕尾服與直條紋馬甲 `♣` 懷錶鏈／袖扣，`smug` 手持 `A♣` 牌扇、`surprised` 梅花單片鏡滑落無穿幫，梅花紫晶紋章，**2 金環紫黑哥德梅花刃尾**）。
   - **STAGE 03｜莫爾迦（MORGA）— ♠ 黑桃 × 天秤** — 玫瑰大廳・五號館館主（`expert` 挑戰，深淵青 `#2dd4bf`，冷銀長髮＋黑金黑桃 `♠` 角飾肩披肩＋高領雙盤天秤黑桃支點扣＋**黑琺瑯鑲金黑桃 `♠` 胸前雙扣**與雙股金鍊垂掛金天秤＋金黑桃紋長黑手套，黑桃天秤紋章，**3 金環黑曜青晶哥德黑桃刃尾**）。
   - **STAGE 04｜露玖（ROUGE）— ♥ 愛心（4 金環・緋絲秘廳・幕後館主）** — 緋金提線秘廳，尾端沿用定版的細長紅晶鎖孔刃，背景以暗金小愛心裝飾提線。採 `expert`＋`mind_reader`，入場讀取此瀏覽器的 STAGE 01–04 牌譜，有樣本且信任權重達到 0.15 時銳化分布。〔[定版設定表](./character-sheets/rouge-sheet.jpg)〕
   - **STAGE 05｜潔絲塔（JESTA）— 🃏 JOKER（5 金環・裂幕狂想・亂入第五人）** — 霓虹裂幕舞台，尾巴有 4 枚整齊金環及第 5 枚歪斜掛鈴金環。採 `expert`＋`wildcard`，加權極端牌與 `JK`／`K`。四種事件觸發露玖吐槽。〔[定版設定表](./character-sheets/jesta-sheet.jpg)〕
   - 一階段規格見 [STAGE04_05_SPEC.md](./STAGE04_05_SPEC.md)，探索紀錄見 [STAGE04_05_PLANNING.md](./STAGE04_05_PLANNING.md)。

---

## 2. 已完成檔案清單

### 正式 2K 三視圖角色設定表與風格基準圖（供後續精修／繪師接手基準）
- `docs/character-sheets/style-lock-reference.jpg`（**已定案：方案 B 極粗墨線・高對比暗黑漫畫風基準樣張**）
- `docs/character-sheets/tiko-sheet.jpg`
- `docs/character-sheets/vesper-sheet.jpg`
- `docs/character-sheets/morga-sheet.jpg`
- `docs/character-sheets/rouge-sheet.jpg`（**已定版：STAGE 04 露玖 ROUGE — ♥ 緋絲秘廳・幕後館主，白銀長直內紅純紅心版**）
- `docs/character-sheets/jesta-sheet.jpg`（**已定版：STAGE 05 潔絲塔 JESTA — 🃏 裂幕狂想・亂入第五人，單持純 JOKER＋紅黑雙鬼牌三視圖版**）
- 正式一階段移交規格書：`docs/STAGE04_05_SPEC.md`（概念探索留存見 `docs/STAGE04_05_PLANNING.md` 與 `docs/character-sheets/concepts/`）
- *(來源專案參考：Google Flow `Nano Banana 3` · 2K，專案連結 `https://flow.google.com/project/925f8b58-3d58-47e2-8082-a10e7d41eddd`)*

### 遊戲實戰素材（方案 B 統一版：已切圖、外圍與臂洞去背、去白邊抗鋸齒、統一 `1040×820` 頭部對齊置底 ＋ 獨立 2K 精繪 `tail.png`）
- `frontend/assets/dealers/tiko/`：厚黑描邊 v2 6 表情透明 PNG ＋ **1 金環精繪黑桃尾 `tail.png`** ＋ 方案 B 簡化珊瑚窗光 `room.jpg`
- `frontend/assets/dealers/vesper/`：厚黑描邊 v2 6 表情透明 PNG ＋ **2 金環精繪空心菱形尾 `tail.png`** ＋ 方案 B 簡化紫光劇場 `room.jpg`
- `frontend/assets/dealers/morga/`：厚黑描邊 v2 6 表情透明 PNG ＋ **3 金環精繪雙叉青晶尾 `tail.png`** ＋ 方案 B 簡化蒼青玫瑰窗大廳 `room.jpg`
- `frontend/assets/dealers/rouge/`、`frontend/assets/dealers/jesta/` 各有六種無角表情 `1040×820` 透明 PNG、`540×560` 尾圖與 `1600×900` 包廂 JPG。
- `frontend/assets/` 下的 JPG、JPEG、PNG 與 WebP 可隨專案提交。牌面、桌布、立繪與特寫路徑集中在 `frontend/game-assets.js`，替換範例見 [README](../README.md#替換遊戲素材)。

### 通關模式前端程式（已全面重構）
- `frontend/challenge-dealers.js` 管理五關角色資料、外觀、台詞及覺醒設定。五位關主都已啟用 `phase2`。
- `frontend/awakened-strategy.js` 註冊維斯帕、莫爾迦、露玖和潔絲塔的覺醒策略。緹可沿用特殊手牌策略。`frontend/challenge-debug.js` 提供本機測試面板。
- `frontend/challenge.html`：四關起始、第五關隱藏的選關大廳（`#lobby`），單屏對戰舞台（`#arena`）、記分板紋章、獨立尾巴（`#dealer-tail`）、露玖吐槽框與原生 `<dialog>`。
- `frontend/challenge.css`：完整桌機 `100dvh` 單屏排版、手機直向（`≤760px`）綠桌下移記分板／立牌重排、獨立尾巴與翻牌動畫、`@starting-style` top-layer 轉場與 `prefers-reduced-motion` 支援。
- `frontend/challenge.js` 管理對戰流程與 `?dealer=<id>` 入口。大廳卡片與自由挑關操作在 `frontend/challenge-lobby.js`，解鎖與 `one2five.campaign.v2` 存檔由 `frontend/challenge-progress.js` 處理。荷官出牌偏好由 `frontend/dealer-strategy.js` 處理，數字相剋與功能牌結算共用 `frontend/game-rules.js`。先過露玖即可由勝利視窗直達潔絲塔。
- `frontend/challenge-board.js` 負責牌桌和結算畫面，`frontend/challenge-controls.js` 綁定操作事件，數字牌操作共用 `frontend/card-input.js`。`frontend/challenge-presentation.js` 管理荷官演出與吐槽佇列。離桌或重新發牌時，對局流程會取消演出，並阻止舊局寫入牌譜。
- `frontend/challenge-history.js`：第一到第五關每次完成大局結算，將雙方出牌順序、結算前的功能牌庫存、所選功能牌與牌路、比分存入此瀏覽器的牌譜。大廳可匯出 JSON。露玖以其中第一到第四關的樣本建立專用觀察，既有通關勝場和基礎模式的統計維持各自的用途。舊通關存檔只有進度，從更新後完成的大局開始累積可回放的牌譜。

---

## 3. 已完成驗證紀錄

- **策略單元測試**：`node tests/test_computer_strategy_runtime.js` 通過。
- **瀏覽器實測（方案 B 統一版，桌機 `1440×900` ＋ 手機 `390×844`）**：
  - 三關選關大廳、Stage 01 緹可、Stage 02 維斯帕、Stage 03 莫爾迦皆完成實測：Console 錯誤 `0`、圖片／網路失敗 `0`（50/50 OK）。
  - 桌機 `1440×900` 完整單屏無捲動，對話氣泡、`!` 驚嘆號、汗滴、桌後隱藏尾巴、綠桌粗墨木框、左右道具與底部扇形手牌均零重疊。
  - 手機直向 `390×844` 單行頂部條無換行、記分板與 `J/Q/K/JK` 立牌移至 2×5 牌面下方綠桌區，零重疊與零捲軸。

### STAGE 04、05 驗收（2026-12-11）

**初版策略回歸。** `node tests/test_computer_strategy_runtime.js` 通過，`python -m pytest -q -p no:cacheprovider` 共 38 項全數通過。另以定值抽樣核對露玖的 0.15 門檻、潔絲塔的候選機率下限、極端牌／反殺牌及 `JK`／`K` 加權。當時只有露玖場次寫入觀察紀錄，後續已改為以本機通關牌譜供露玖取用。

**Chrome 本機 HTTP，兩個獨立的新瀏覽器情境。** 以固定亂數與合法出牌自動打通露玖 → 亂入結算 → 潔絲塔 → 全五關制霸，使用遊戲原有的策略分布與結算規則。兩邊各走完 4 次露玖吐槽，量測進場及定位後的位置。

| 檢查 | 桌機 1440×900 | 手機直向 390×844 |
| --- | --- | --- |
| Console 錯誤 | 0 | 0 |
| 圖片請求 HTTP 200 | 56 / 56（42 個不同網址） | 53 / 53（42 個不同網址） |
| 全部資源 HTTP 200 | 67 / 67 | 64 / 64 |
| 吐槽框與 2×5 牌面、手牌、功能牌操作區、結算按鈕、記分板交集 | 0，右下 | 0，HUD 下方靠右 |
| 對戰場景捲動 | 無 | 無 |
| 解鎖後大廳 | 四欄＋第五關全寬 | 單欄＋第五關全寬 |

- 起始大廳只顯示四關，原三關通關存檔直接解鎖露玖。驗證自由挑關開／關、`?dealer=rouge`／`?dealer=jesta`、露玖勝利後的亂入按鈕與第五關通關後的大廳橫幅。另在 `1000×900` 核對大廳為 2×2。
- 吐槽順序涵蓋入座、潔絲塔 `JK` Cut-in 結束、玩家賽點、擊敗潔絲塔。多個事件相接時依序顯示，保留各則停留時間。實測手動關閉、開場自動淡出、離開大廳時取消尚未顯示的吐槽、離場後舊 Cut-in 不會更新新對局。
- 在 `390×844` 另以 `prefers-reduced-motion: reduce` 走完全流程，確認吐槽立即顯示、動畫停用，牌面和結算正常。
- 緹可、維斯帕、莫爾迦各實測首大局出牌、功能牌預演與結算、進入下一大局。基礎模式驗證舊網址可導向 `index.html` 並打出一張普通牌。本機預覽的舊轉址入口會額外請求 `favicon.ico` 並收到 404，上表的資料取自通關頁。

---

## 4. 下次接續待辦清單（依建議優先順序）

1. **【試玩驗收】親自點玩三關手感與細節確認**：
   - 開啟 `frontend/challenge.html`（本機預覽伺服器）實際打完三關，確認台詞節奏、功能卡預演手感與三關視覺統一感。
2. **【美術精修與壓縮（可選）】立繪人工打磨與 WebP 輕量化**：
   - 若要縮減 GitHub Pages 傳輸體積，可將 `frontend/assets/dealers/*/*.png` 批次轉為透明 WebP 並同步更新 `challenge-dealers.js`。
   - 若日後依 `docs/character-sheets/*-sheet.jpg` 手繪細修，直接覆蓋同名圖檔即可無痛升級。
3. **【進階演出（可選）】音效與卡牌交換位移動畫**：
   - 加入輕量 Web Audio 合成音效（發牌、翻牌、翻牌記分板跳動、Cut-in 衝擊音、火漆印蓋章，附靜音開關）。
   - 功能卡結算時加入卡牌實際交換位移動畫（FLIP transition）。
4. **【二階段／裏關擴充】**
   - 五桌已開放選角事件，暫用原立繪搭配剪影。後續可依三視圖補上覺醒立繪。解鎖條件與設定見[牌組與關卡](GAME_MODES_AND_DECKS.md)，試玩重點見[平衡測試](AWAKENING_BALANCE.md)。
5. **【提交上線】Commit 並推送 GitHub Pages**：
   - `.gitignore` 白名單已設定好，檢視 `git status` 後即可提交。

---

## 5. 快速重啟預覽指令

```powershell
# 在專案根目錄執行，接著用瀏覽器開啟 http://127.0.0.1:8766/challenge.html
node -e "const h=require('http'),f=require('fs'),p=require('path');const r=p.resolve('frontend');const t={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'};h.createServer((q,s)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u.endsWith('/'))u+='index.html';const fp=p.join(r,u.replace(/^\/+/,''));if(!fp.startsWith(r)){s.writeHead(403);return s.end();}f.readFile(fp,(e,d)=>{if(e){s.writeHead(404);return s.end('not found');}s.writeHead(200,{'Content-Type':t[p.extname(fp)]||'application/octet-stream','Cache-Control':'no-store'});s.end(d);});}).listen(8766,'127.0.0.1',()=>console.log('http://127.0.0.1:8766/challenge.html'))"
```
