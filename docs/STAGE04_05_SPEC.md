# 夜幕五號館｜第四、五關（露玖 ROUGE × 潔絲塔 JESTA）一階段實作移交規格書

> **文件版本**：v1.0（定案移交版）  
> **建立日期**：2026-12-11  
> **適用專案**：`one2five-12345-Gaming`（通關模式「夜幕五號館 THE FIFTH PARLOR」）  
> **適用對象**：後續接手實作之工程師、美術人員或 AI 開發代理  
> **上游視覺基準**：[`docs/character-sheets/style-lock-reference.jpg`](./character-sheets/style-lock-reference.jpg)、[`docs/character-sheets/rouge-sheet.jpg`](./character-sheets/rouge-sheet.jpg)、[`docs/character-sheets/jesta-sheet.jpg`](./character-sheets/jesta-sheet.jpg)  
> **相關交接總覽**：[`docs/CAMPAIGN_HANDOFF.md`](./CAMPAIGN_HANDOFF.md)

---

## 1. 專案總覽與實作範圍邊界（Scope Lock）

### 1.1 五關完整陣容藍圖（湊齊 1~5「夜幕五號館」）

本遊戲核心機制為 1~5 撲克心理博弈，本次規格將原有三關制正式擴充為 **5 位守關角色**：前四關對應撲克四大花色（♦ ♣ ♠ ♥）營造「四大天王」結構，第五關由狂氣亂入的 **JOKER 女角**踹門破格登場，完整呼應「1~5」與「夜幕五號館」主題。

| 關卡 | `id` | 中文名 / 代號 | 稱號 | 花色 / 階級（尾環） | 主色系 | AI 定位 | 實作狀態 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| STAGE 01 | `tiko` | 緹可（TIKO） | 紅磚牌廊・見習荷官 | ♦ 方塊 · 1 金環 | `#ff5c6c` 珊瑚橘紅 | `beginner`（輕鬆） | 已上線 |
| STAGE 02 | `vesper` | 維斯帕（VESPER） | 紫帷舞台・近景魔術師 | ♣ 梅花 · 2 金環 | `#a855f7` 幻影紫 | `intermediate`（標準） | 已上線 |
| STAGE 03 | `morga` | 莫爾迦（MORGA） | 玫瑰大廳・五號館館主 *(表面)* | ♠ 黑桃 · 3 金環 | `#2dd4bf` 深淵青 | `expert`（挑戰） | 已上線 |
| **STAGE 04** | **`rouge`** | **露玖（ROUGE）** | **緋絲秘廳・幕後館主** | **♥ 愛心 · 4 金環** | **`#e11d48` 深緋紅** | **`expert` ＋ `mind_reader`（真館主）** | **本規格目標** |
| **STAGE 05** | **`jesta`** | **潔絲塔（JESTA）** | **裂幕狂想・亂入第五人** | **🃏 JOKER · 破格 5 金環** | **`#ec4899` 霓虹玫紅** | **`expert` ＋ `wildcard`（EXTRA 亂入）** | **本規格目標** |

### 1.2 明確範圍邊界（移交必讀）

> [!IMPORTANT]
> - **僅實作一階段（表設定・無惡魔角）**：兩位新角色本次皆只製作與實裝**第一階段造型**（頭上無角，裏設定僅透過桌後獨立晃動惡魔尾與台詞埋伏筆）。二階段長角變身（`phase2`）**本次不做**，僅在 `challenge-dealers.js` 保留 `phase2: { enabled: false, title: "..." }` 欄位備日後擴充。
> - **純標準 12345 進階規則（零魔改底層規則）**：兩關完全沿用現行進階規則——每大局雙方各出 `1–5` 五張數字牌（大勝小，但 `1 勝 5`、`2 勝 4`，同點平手）＋ 整場共用一次之 `J / Q / K / JK` 四張功能卡（結算順位 `J/Q → K → JK`，同順位玩家優先）＋ 先贏兩大局通關（平手加賽第 4 局，再平比累計勝路）。
> - **三大體驗差異化主軸**：① AI 策略性格分層（露玖強化即時讀心／潔絲塔高波動博弈）、② 大廳「四大天王 → 第五人亂入」的結構級隱藏解鎖、③ Stage 05 招牌「四大天王有第五個是常識吧！」連動**右下角露玖吐槽小框框（Cameo Toast）**。
> - **向後相容承諾**：不得破壞既有基礎模式（`12345.html`）、前 3 關（`tiko` / `vesper` / `morga`）行為、以及 `tests/test_computer_strategy_runtime.js` 與 Python 策略測試套件。

### 1.3 現有程式碼影響範圍地圖

| 檔案路徑 | 角色定位 | 後續移交動作 |
| :--- | :--- | :--- |
| `frontend/challenge-dealers.js` | 關卡資料、色票、台詞庫 | 新增 `rouge` 與 `jesta` 設定物件（含 `aiProfile`、`cameoEvents`、`hiddenUntilUnlocked`） |
| `frontend/challenge.html` | 選關大廳、對戰舞台、SVG 紋章 | 新增 `#crest-heart-lock`、`#crest-jester-mask` 紋章與 `<aside class="cameo-toast">` 元件；更新文案支援 4→5 關 |
| `frontend/challenge.css` | 桌機單屏與手機直向樣式 | 擴充 `.stage-grid` 支援 4 關（2×2）與第 5 關亂入全寬卡片；新增 `.cameo-toast` 桌機／手機樣式與 `rouge`/`jesta` 尾巴錨點定位 |
| `frontend/challenge.js` | 大廳解鎖、對戰流程、策略呼叫 | 實作 `mind_reader`／`wildcard` 輕量策略包裝層、隱藏第 5 關解鎖與亂入結算按鈕、`cameo-toast` 觸發排程與清理 |
| `frontend/assets/dealers/rouge/` | Stage 04 實戰美術目錄 | 放入 6 表情去背 PNG ＋ 獨立 `tail.png` ＋ 簡化方案 B `room.jpg` |
| `frontend/assets/dealers/jesta/` | Stage 05 實戰美術目錄 | 放入 6 表情去背 PNG ＋ 獨立 `tail.png` ＋ 簡化方案 B `room.jpg` |
| `frontend/computer_strategy.js`、`frontend/playing-cards.js`、`backend/*` | 核心規則與底層求解器 | **維持零改動**（透過公開 API 包裝即可達成，無需重跑 policy 生成器） |

---

## 2. STAGE 04｜露玖（ROUGE）角色與關卡規格

### 2.1 角色核心檔案

- **ID / 關卡號**：`id: "rouge"` / `STAGE 04`
- **中英文名**：**露玖** / **ROUGE**（源自法文「深紅」，俐落高貴，與 `TIKO / VESPER / MORGA` 音節一致）
- **頭銜**：`緋絲秘廳・幕後館主`
- **包廂名稱**：`緋金提線秘廳`
- **花色與階級**：**♥ 愛心（純紅心，完全不含 Joker 元素）** · **4 金環紅晶愛心鎖孔刃尾**（放置於人物右側 `side: "right"`，與 Stage 03 莫爾迦 `left` 錯開）
- **記分板紋章**：`crest: "heart-lock"`（裂紋金框紅寶石愛心鎖孔，見第 7.5 節 SVG 規格）
- **定版設定表**：[`docs/character-sheets/rouge-sheet.jpg`](./character-sheets/rouge-sheet.jpg)（瓷白／珍珠銀長直姬髮＋鮮紅內層挑染＋雙愛心金髮夾、黑紅金歌德提線禮服、裂紋紅心胸前蝴蝶結、雙手金線懸掛純 `A♥` 與 `Q♥`；原黑長直變體珍藏於 [`docs/character-sheets/concepts/stage04-concept-d-black.jpg`](./character-sheets/concepts/stage04-concept-d-black.jpg)）
- **人物性格與演出基調**：
  - 凌駕於表面館主莫爾迦之上的**五號館真正主人**。語氣始終溫婉從容、帶著俯視全局的瓷偶般微笑，宛如優雅地牽動著指尖金線。
  - 面對玩家按部就班的習慣出牌會溫柔地「拆穿節奏」；被小牌反殺（`1 勝 5` / `2 勝 4`）或遭逼至賽點時會短暫露出銳利威壓；即使落敗也保持館主的從容氣度。
  - **在 Stage 05 擔任隱藏吐槽役**：因真正主場被潔絲塔踹門搶走，會在右下角吐槽小框框露出難得的無奈與微慍。

### 2.2 主題色票（CSS Custom Properties）

```js
theme: {
  accent: "#e11d48",                 // 深緋紅（與 Stage 01 珊瑚橘紅 #ff5c6c 明確拉開）
  accentBright: "#fda4af",           // 緋粉高光
  accentSoft: "rgba(225, 29, 72, 0.36)",
  roomGlow: "rgba(225, 29, 72, 0.24)",
  cardBackStart: "#5c1026",          // 深酒紅絲絨牌背起點
  cardBackEnd: "#1a060d",            // 暗黑酒紅牌背終點
}
```

### 2.3 `challenge-dealers.js` 完整設定範例（可直接套用）

```js
{
  id: "rouge",
  stageNumber: "04",
  stageLabel: "STAGE 04",
  name: "露玖",
  codeName: "ROUGE",
  title: "緋絲秘廳・幕後館主",
  roomName: "緋金提線秘廳",
  tagline: "莫爾迦只是替我守門的司儀。真正的賭局，現在才剛拉起第一條金線。",
  lobbyHint: "五號館真正的幕後主人。會即時捕捉你的出牌節奏並精準收網，切忌重複套路。",
  difficulty: "expert",
  difficultyLabel: "真館主",
  aiProfile: "mind_reader",
  suit: "heart",
  crest: "heart-lock",
  tail: {
    src: "./assets/dealers/rouge/tail.png",
    rings: 4,
    side: "right",
  },
  theme: {
    accent: "#e11d48",
    accentBright: "#fda4af",
    accentSoft: "rgba(225, 29, 72, 0.36)",
    roomGlow: "rgba(225, 29, 72, 0.24)",
    cardBackStart: "#5c1026",
    cardBackEnd: "#1a060d",
  },
  room: "./assets/dealers/rouge/room.jpg",
  sheet: "../docs/character-sheets/rouge-sheet.jpg",
  portraits: {
    neutral: "./assets/dealers/rouge/neutral.png",
    thinking: "./assets/dealers/rouge/thinking.png",
    smug: "./assets/dealers/rouge/smug.png",
    annoyed: "./assets/dealers/rouge/annoyed.png",
    surprised: "./assets/dealers/rouge/surprised.png",
    pleased: "./assets/dealers/rouge/pleased.png",
    cutin: "./assets/dealers/rouge/smug.png",
  },
  phase2: {
    enabled: false,
    title: "緋絲秘廳・提線真身",
  },
  lines: {
    intro: [
      "能穿過莫爾迦的大廳來到這裡，我對你確實有些興趣了。請入座吧。",
      "歡迎來到五號館最深處。把你的籌碼與習慣，都交給這張綠桌吧。",
    ],
    dealt: [
      "牌已懸上金線。你打算沿用剛才的節奏，還是替自己換個劇本？",
      "請出牌吧。指尖的猶豫，比牌面更誠實喔。",
      "下一路，你會選擇安全，還是試著扯斷我的線呢？",
    ],
    cpuLane: [
      "正如絲線所牽引的，這一路歸我了。",
      "很溫順的一步呢。可惜都在我的掌心之中。",
      "輕輕一拉，局勢就傾向我這邊了。",
    ],
    mindRead: [
      "呵呵……你上一局也在這裡選了相同的節奏呢。",
      "重複的習慣，會自己把線頭纏到我指尖上喔。",
      "猜中了。你的下一步，比你以為的更好讀懂。",
    ],
    playerLane: [
      "……喔？刻意避開了平常的節奏呢。",
      "不錯的剪斷。看來不能只靠慣性推算你了。",
      "這一路讓給你吧，算作給聰明客人的回禮。",
    ],
    upsetLoss: [
      "竟敢用小牌逆咬……呵呵，這份膽識我收下了。",
      "唔……連這根線也被你硬生生扯斷了呢。",
    ],
    tieLane: [
      "步調完全重合了呢。真是令人愉悅的默契。",
      "平手。看來我們同時盯上了同一個破綻。",
    ],
    functionPhase: [
      "五張數字牌只是布線——現在，才要決定整排牌的歸屬。",
      "選好你的秘儀吧。我已經把你的後手都算進棋譜裡了。",
    ],
    functionPick: [
      "指向那一路……是真心要翻盤，還是做給我看的假動作呢？",
      "有趣的位置。讓我看看你的牌能不能逃過收網。",
    ],
    cutin: [
      "絲線收緊——這盤局的結局，由我重寫。",
      "輕輕一勾，牌面就會乖乖回到它該去的地方。",
    ],
    roundPlayer: [
      "拿下一大局了呢。很好，你確實配得上這張主桌。",
      "……看來我得把指尖的線再收緊一些了。",
    ],
    roundCpu: [
      "這一大局，我收下了。你的呼吸節奏已經完全被我記住了喔。",
      "劇本很順利呢。下一局，你還藏著什麼驚喜？",
    ],
    roundTie: [
      "勢均力敵的一幕。那麼，我們繼續下一段演出吧。",
    ],
    dealerMatchPoint: [
      "再收下最後一局，今晚的五號館就依舊完美無缺了。",
    ],
    playerMatchPoint: [
      "被客人逼到退無可退……呵呵，真是久違的悸動呢。",
    ],
    tiebreak: [
      "第四大局加賽。把你藏在袖子裡最後一張底牌亮出來吧。",
    ],
    matchPlayer: [
      "精彩絕倫的破局。今晚，五號館真正主人的席位……暫且讓給你了。",
      "呵呵……徹底敗給你了呢。看來這張綠桌終於迎來了能扯斷金線的客人。",
    ],
    matchCpu: [
      "勝負已定。等你學會藏好自己的習慣，隨時歡迎再來緋絲秘廳坐坐。",
      "別氣餒，能與我打到這裡的客人已經屈指可數了。再來一局嗎？",
    ],
    matchTie: [
      "居然能與我戰成全場平手……這條金線，得再續一場才行呢。",
    ],
  },
}
```

---

## 3. STAGE 05｜潔絲塔（JESTA）角色與關卡規格

### 3.1 角色核心檔案

- **ID / 關卡號**：`id: "jesta"` / `STAGE 05`
- **中英文名**：**潔絲塔** / **JESTA**（源自 Jester，活潑帶狂氣、具獨立角色識別度）
- **頭銜**：`裂幕狂想・亂入第五人`
- **包廂名稱**：`霓虹裂幕舞台`
- **花色與階級**：**🃏 JOKER（破格第五人・彩色紅小丑＋黑白暗黑小丑雙鬼牌意象）** · **5 金環雙叉玫紅小丑星刃尾**（4 整齊金環＋第 5 歪斜懸掛金鈴環，放置於 `side: "left"`；詳見第 7.3 節）
- **記分板紋章**：`crest: "jester-mask"`（微笑金色小丑假面＋雙鈴，見第 7.5 節 SVG 規格）
- **解鎖屬性**：`hiddenUntilUnlocked: true`、`isExtraStage: true`（未通關 `rouge` 且「自由挑關」關閉時於大廳完全隱藏）
- **定版設定表**：[`docs/character-sheets/jesta-sheet.jpg`](./character-sheets/jesta-sheet.jpg)（霓虹玫紅×墨黑高弧雙馬尾、傾斜迷你黑金小丑王冠插 `JOKER` 牌、微笑金面具領結、黑白菱格內裡長燕尾、單指夾持純 `JOKER` 王牌、雙鬼牌特寫）
- **人物性格與演出基調**：
  - 不講武德、把整座五號館當成個人秀場的**狂氣破格亂入者**。台詞節奏跳脫、愛打破第四面牆玩梗、挑釁感極強，但被反殺時又會瞬間炸毛或露出蚊香眼大慌張，反差萌極高。
  - **招牌開局梗**：登場必定得意宣稱「**四大天王有第五個，這不是常識嗎？**」，隨即觸發**右下角露玖吐槽小框框**：「**……我才是五號館真正的主人喔。**」

### 3.2 主題色票（CSS Custom Properties）

```js
theme: {
  accent: "#ec4899",                 // 霓虹玫紅（與露玖深緋紅 #e11d48、維斯帕幻影紫 #a855f7 區隔）
  accentBright: "#f9a8d4",           // 亮粉高光
  accentSoft: "rgba(236, 72, 153, 0.38)",
  roomGlow: "rgba(236, 72, 153, 0.28)",
  cardBackStart: "#5b1544",          // 紫紅馬戲暗幕牌背起點
  cardBackEnd: "#170815",            // 漆黑紫紅牌背終點
}
```

### 3.3 `challenge-dealers.js` 完整設定範例（可直接套用）

```js
{
  id: "jesta",
  stageNumber: "05",
  stageLabel: "STAGE 05",
  name: "潔絲塔",
  codeName: "JESTA",
  title: "裂幕狂想・亂入第五人",
  roomName: "霓虹裂幕舞台",
  tagline: "嘿咻！打完四張花色就想收工？四大天王有第五個，這不是常識嗎——！",
  lobbyHint: "踹門亂入的破格第五人！熱愛極端反殺牌與大膽砸出 JOKER 翻桌，節奏極難捉摸。",
  difficulty: "expert",
  difficultyLabel: "EXTRA 亂入",
  aiProfile: "wildcard",
  hiddenUntilUnlocked: true,
  isExtraStage: true,
  suit: "joker",
  crest: "jester-mask",
  tail: {
    src: "./assets/dealers/jesta/tail.png",
    rings: 5,
    side: "left",
  },
  theme: {
    accent: "#ec4899",
    accentBright: "#f9a8d4",
    accentSoft: "rgba(236, 72, 153, 0.38)",
    roomGlow: "rgba(236, 72, 153, 0.28)",
    cardBackStart: "#5b1544",
    cardBackEnd: "#170815",
  },
  room: "./assets/dealers/jesta/room.jpg",
  sheet: "../docs/character-sheets/jesta-sheet.jpg",
  portraits: {
    neutral: "./assets/dealers/jesta/neutral.png",
    thinking: "./assets/dealers/jesta/thinking.png",
    smug: "./assets/dealers/jesta/smug.png",
    annoyed: "./assets/dealers/jesta/annoyed.png",
    surprised: "./assets/dealers/jesta/surprised.png",
    pleased: "./assets/dealers/jesta/pleased.png",
    cutin: "./assets/dealers/jesta/smug.png",
  },
  phase2: {
    enabled: false,
    title: "裂幕狂想・燃焰鬼牌真身",
  },
  // 右下角露玖吐槽小框框連動事件表（詳見第 6 節）
  cameoEvents: {
    intro: {
      speakerId: "rouge",
      badge: "露玖 · 真館主",
      mood: "annoyed",
      delayMs: 450,
      durationMs: 4400,
      text: "……我才是五號館真正的主人喔。",
      oncePerMatch: true,
    },
    jokerCutin: {
      speakerId: "rouge",
      badge: "露玖 · 真館主",
      mood: "annoyed",
      delayMs: 350,
      durationMs: 3800,
      text: "別隨便把我的綠桌整個掀翻啊……",
      oncePerMatch: true,
    },
    playerMatchPoint: {
      speakerId: "rouge",
      badge: "露玖 · 真館主",
      mood: "neutral",
      delayMs: 500,
      durationMs: 3800,
      text: "看來亂入搶位也是要看實力的呢。",
      oncePerMatch: true,
    },
    matchPlayer: {
      speakerId: "rouge",
      badge: "露玖 · 真館主",
      mood: "pleased",
      delayMs: 550,
      durationMs: 4600,
      text: "呼……終於安靜了。今晚多謝你幫忙收拾場子。",
      oncePerMatch: true,
    },
  },
  lines: {
    intro: [
      "四大天王有第五個，這不是常識嗎！五號館的壓軸主角登場啦——！",
    ],
    dealt: [
      "蓋好囉～猜猜我是拍大牌、還是埋了專門吃你的小陷阱？",
      "規則什麼的乖乖照打多無聊，快出牌讓我嚇嚇你吧！",
      "嘻嘻，這張牌連我自己都覺得超瘋的，接招吧！",
    ],
    cpuLane: [
      "哇哈哈！中計啦！剛剛的表情我記下來了喔！",
      "這一路歸 JOKER 大人收下～鈴鈴響起來！",
      "太保守啦！照乖乖牌打法可贏不了我喔！",
    ],
    playerLane: [
      "呿——竟然沒上鉤？你這個人怎麼這麼難騙啦！",
      "哼，才讓給你一路而已，等下連本帶利翻回來！",
      "咦，竟然被你躲過了？下次我可要玩更大囉！",
    ],
    upsetLoss: [
      "嗚哇啊啊？！用反殺招打小丑本人也太犯規了吧！！",
      "等等等等！那是我的招牌戲法耶，怎麼反被你陰了？！",
    ],
    tieLane: [
      "喔喔！跟我想到同一張去了？你其實也有點瘋嘛！",
      "平手！這種默契讓我有點起雞皮疙瘩耶～",
    ],
    functionPhase: [
      "數字牌暖場結束——接下來才是把整張桌子掀翻的馬戲重頭戲！",
      "嘻嘻嘻，猜猜我現在手裡捏著的，是不是那張王牌？",
    ],
    functionPick: [
      "點那一路？嘿嘿，你確定等下盤面不會整個乾坤大挪移？",
      "嗯哼～放好就別後悔喔，我的手已經癢得不得了啦！",
    ],
    cutin: [
      "歡迎來到鬼牌時間——整張牌桌歸我玩弄啦！！",
      "叮鈴鈴～以為局勢定下來了嗎？全部給我翻面吧！",
    ],
    roundPlayer: [
      "咕嗚……這大局算你走運！下一局我絕對不講武德了喔！",
      "可惡可惡！不准得意啦，好戲才演到一半而已！",
    ],
    roundCpu: [
      "耶呼——這大局我搶走啦！怎麼樣，心跳加速了吧？",
      "安可安可！觀眾們，這就是壓軸第五人的實力啦！",
    ],
    roundTie: [
      "居然打平？！太好玩了，再加演一場更瘋的！",
    ],
    dealerMatchPoint: [
      "最後一局囉！準備好把『五號館制霸』的頭銜雙手奉上吧！",
    ],
    playerMatchPoint: [
      "唔唔……只差一局就能把我趕下台？才、才不會讓你得逞咧！",
    ],
    tiebreak: [
      "第四大局終極加賽！把最後的底牌全都砸上桌來吧！！",
    ],
    matchPlayer: [
      "嗚哇啊啊啊——居然真的輸給正統派玩家了！不算不算，明天我還要再踹門啦！",
      "轉圈圈……頭好暈……好啦好啦，今晚的『1～5 真冠軍』先借你當一下！",
    ],
    matchCpu: [
      "哇哈哈！果然壓軸還是歸我 JOKER 大人！不服氣就馬上再來挑戰吧！",
      "贏啦贏啦～四大天王？現在這間館是我的遊樂場啦！",
    ],
    matchTie: [
      "整場平手？！這比誰贏都還戲劇化耶，快再來一場分個生死啦！",
    ],
  },
}
```

---

## 4. 純標準 12345 規則下的 AI 策略分層規格

### 4.1 設計原則

現有 `frontend/computer_strategy.js` 已完整實作並暴露下列公開 API（`window.ComputerStrategy`）：
- `expertNumberDistribution(state)` → 回傳 `[{ action: 1..5, probability: number }, ...]`
- `expertFunctionDistribution(state)` → 回傳 `[{ action: { card, position }, probability: number }, ...]`
- `recordNumberSequence(mode, playerSequence, cpuSequence)`
- `recordFunctionAction(mode, card, position, context)`
- `getOpponentCounterWeight(mode)` → 回傳 `0..1` 之間的反制信任權重
- `roundPayoff(cpuCard, playerCard)`

**架構決策**：不修改 `backend/computer_strategy.py` 與 `computer-strategy-policy.js`，亦不更動 `beginner` / `intermediate` / `expert` 原有函式行為；僅在 `frontend/challenge.js` 新增輕量級策略轉接函式 `chooseDealerNumberCard()` 與 `chooseDealerFunctionAction()`，依 `activeDealer.aiProfile` 進行分流。

### 4.2 STAGE 04 露玖：`aiProfile: "mind_reader"`（強化即時讀心）

1. **即時觀察紀錄（原本 `challenge.js` 未呼叫，露玖場次正式啟用）**：
   - 每大局 5 路數字牌揭露完畢（進入 `beginFunctionPhase` 前）：呼叫 `strategy.recordNumberSequence("advanced", playerValues, cpuValues)`。
   - 每大局功能卡結算完成（`settleMajorRound` 扣除卡片前）：呼叫 `strategy.recordFunctionAction("advanced", playerAction.card, playerAction.position, functionCtx)`。
   - **資料隔離建議**：為避免通關練習紀錄過度汙染基礎模式玩家檔案，工程實作時可選：
     - **簡捷方案（推薦 M2 先行）**：直接沿用 `"advanced"` 觀察槽（因為通關模式本身即為進階規則，讀心記憶跨局延續反而更有「真館主一直在默默觀察你」的宿命感）。
     - **隔離方案（可選）**：若日後希望重設通關進度時同步清掉露玖讀心記憶，於 `resetProgressBtn` 額外提供或自動呼叫 `strategy.clearObservations()`。
2. **讀心銳化抽樣（Temperature Sharpening）**：
   - 取得 `dist = strategy.expertNumberDistribution({ ...ctx, planningSeed })`（功能卡則取 `strategy.expertFunctionDistribution(ctx)`）。
   - 讀取 `cw = strategy.getOpponentCounterWeight("advanced")`。
   - 當 `cw >= 0.15`（代表已偵測到玩家習慣傾向）時，將機率分布進行指數銳化：
     $$p'_i = \frac{p_i^{\gamma}}{\sum_j p_j^{\gamma}}, \quad \gamma = 1.6$$
   - 效果：讓露玖在抓到玩家節奏時更果斷壓中最高勝率反制手，降低隨機飄移感。
3. **讀心專屬台詞觸發（`mindRead` 事件）**：
   - 在 `playCard` 結算單路時，若同時滿足：`activeDealer.aiProfile === "mind_reader"`、`payoff > 0`（露玖贏下該路）、`strategy.getOpponentCounterWeight("advanced") >= 0.15`，且當大局尚未說過過多次 `mindRead`（建議以 50% 機率或每大局最多 2 次替換原本 `cpuLane`），改呼叫 `sayLater(FLIP_MS, "mindRead", "smug", "gloat")`，讓玩家明確體感「被她讀透了」。

### 4.3 STAGE 05 潔絲塔：`aiProfile: "wildcard"`（高波動博弈）

潔絲塔的核心不是「亂出送頭的笨蛋」，而是「**保有專家下限、但專挑最戲劇化風險手的狂氣賭徒**」：

1. **數字牌高波動偏置（愛壓極端牌與反殺牌）**：
   - 取得專家基礎分布 `dist = strategy.expertNumberDistribution({ ...ctx, planningSeed })`。
   - 先過濾明顯送頭選項：保留 `probability >= 0.05` 的安全候選集（若全小於則保留全部）。
   - 對安全候選集中屬於極端牌或反殺核心牌 `{1, 2, 4, 5}` 的項目，權重乘以 `1.35`（中庸牌 `3` 維持 `1.0`）；若玩家尚未出 `5` 且候選為 `1`，或玩家尚未出 `4` 且候選為 `2`，額外再乘以 `1.15`（愛賭以弱噬強！）。
   - 重新歸一化後依機率抽樣。
2. **功能卡狂氣偏置（偏愛 `JK` 全盤翻桌與 `K` 單路劫殺）**：
   - 取得專家基礎分布 `dist = strategy.expertFunctionDistribution(ctx)`。
   - 保留 `probability >= 0.06` 的合理候選集（確保不會在必輸無效局面亂交王牌）。
   - 針對候選動作套用戲劇倍率：
     - `action.card === "JK"`：權重乘以 `2.2`（大幅提高大膽翻桌頻率，即使第 1 大局也敢直接砸出 `JK`！）
     - `action.card === "K"`：權重乘以 `1.6`（偏好直接搶奪對手牌面的侵略感）
     - `action.card === "J" || action.card === "Q"`：維持 `1.0`
   - 重新歸一化後依機率抽樣。
3. **切記**：潔絲塔場次**不**呼叫 `recordNumberSequence` / `recordFunctionAction`（把讀心特色完整留給露玖）。

### 4.4 測試相容性要求

- 現有單元測試 `node tests/test_computer_strategy_runtime.js` 與 `pytest` 必須維持 100% 通過。
- 若為 `mind_reader` / `wildcard` 撰寫純函式（例如抽出至輔助函式 `applyAiProfileBias(dist, profile, meta)`），建議於 `tests/` 補上對應單元測試驗證機率總和為 `1`、零機率送頭手不會被拉高、以及 `JK` / 極端牌權重確實提升。

---

## 5. 選關大廳「四大天王 → 第五人亂入」與解鎖流程規格

### 5.1 關卡解鎖與亂入狀態流

```mermaid
flowchart TD
    Start["進入選關大廳"] --> CheckReveal{"已通關 rouge OR 自由挑關=開?"}
    CheckReveal -- 否 --> Show4["大廳呈現 4 張包廂卡 (2×2)\n副標：THE FIFTH PARLOR · 四花色心理博弈\nStage 05 潔絲塔完全隱藏"]
    CheckReveal -- 是 --> Show5["大廳呈現 4 張四花色卡 (2×2)\n＋ 下方全寬破格卡片：STAGE 05 潔絲塔 (EXTRA 亂入)\n副標：THE FIFTH PARLOR · 五號館五重博弈"]

    Show4 --> PlayS4["挑戰並擊敗 STAGE 04 露玖"]
    PlayS4 --> S4Win["Stage 04 結算視窗\n顯示『已擊敗幕後真館主』\n主按鈕觸發亂入預告：⚠️ 迎戰亂入者：潔絲塔"]
    S4Win --> EnterS5["直達 STAGE 05 潔絲塔 VS 開場\n(同時正式永久解鎖大廳第 5 卡)"]
    EnterS5 --> ClearS5["擊敗 STAGE 05 潔絲塔"]
    ClearS5 --> AllClear["大廳亮起『五號館全五關制霸』橫幅"]
```

### 5.2 大廳排版與 CSS 規格（`challenge.css` / `challenge.js`）

1. **可見關卡過濾**：
   - 新增輔助函式 `isStageVisible(dealer)`：若 `!dealer.hiddenUntilUnlocked` 永遠為 `true`；若 `dealer.hiddenUntilUnlocked === true`（即 `jesta`），則於 `progress.freePlay || Boolean(progress.cleared["rouge"]) || Boolean(progress.cleared[dealer.id])` 時回傳 `true`。
2. **大廳格線升級（取代原 3 欄固定）**：
   - 桌機寬螢幕（`> 980px`）：前 4 關（`tiko` / `vesper` / `morga` / `rouge`）改為 **`repeat(2, minmax(0, 1fr))`**（經典 2×2 四大花色對稱排佈，卡片視覺高度適度收斂至 `minmax(220px, 34dvh)` 讓 2×2 在一般筆電與桌機更易一覽）或 `repeat(4, minmax(0, 1fr))`（寬螢幕四張一字排開）。
   - **推薦定案版型**：桌機 `≥ 1180px` 採 **4 欄一字排開（四張四花色剛好一排！）**，中螢幕 `761px–1179px` 採 **2×2**，手機 `≤ 760px` 採 **單欄**；當第 5 關 `jesta` 解鎖顯示時，賦予 `.stage-card--intruder` 並設定 **`grid-column: 1 / -1`**，化身為橫跨底部的「**EXTRA 亂入橫幅卡**」（左側寬幅角色＋霓虹裂幕圖，右側標題、台詞簡介與入座按鈕，配傾斜霓虹玫紅貼紙標籤 `EXTRA · 亂入`），在視覺上一眼就能感受到「硬擠進四花色陣容的破格第五人」！
3. **大廳文字動態更新**：
   - `.lobby-kicker`：未揭露第 5 關時顯示 `THE FIFTH PARLOR · 四花色心理博弈`；揭露後改顯示 `THE FIFTH PARLOR · 1~5 五重心理博弈`。
   - `#lobby-banner`（全制霸橫幅）：僅在全部 5 關皆通關時顯示，標題改為 `五號館全五關制霸`，內文改為 `你已征服四大花色莊家並擊退亂入的第五人潔絲塔，現在可隨時重溫任意包廂，或等待日後「二階段覺醒」開啟。`
4. **Stage 04 勝利結算的亂入銜接（`challenge.js`）**：
   - 當 `activeDealer.id === "rouge"` 且 `matchWinner === "player"` 時：
     - `resultTitle` 顯示：`STAGE 04 通關！⚠️ 不速之客踹門亂入——`
     - `advanceButton` 顯示：`迎戰 EXTRA 亂入：潔絲塔`（`nextActionMode = "nextStage"`，點擊直接 `enterStage("jesta", { showIntro: true })`）。
5. **進度與深連結相容性**：
   - 沿用既有 `STORAGE_KEY = "one2five.campaign.v2"`，不清空既有玩家 Stage 01–03 的通關紀錄（已打完莫爾迦的舊玩家重新開啟頁面即自動解鎖 Stage 04 露玖！）。
   - 支援網址捷徑 `?dealer=rouge` 與 `?dealer=jesta` 直接進場測試。

---

## 6. 右下角「真館主吐槽小框框（Cameo Toast）」演出規格

本元件為第五關核心記憶點，採**純資料驅動＋零額外繪圖成本**設計。

### 6.1 互動時序（必觸發名場面）

```mermaid
sequenceDiagram
    participant P as 玩家
    participant J as 潔絲塔主氣泡 (#dealer-line)
    participant T as 吐槽小框框 (#cameo-toast)

    P->>J: 點擊 VS 開場「入座開局」
    J->>J: 切換 mood=smug，喊出「四大天王有第五個，這不是常識嗎！五號館的壓軸主角登場啦——！」
    Note over J,T: 延遲 450ms（prefers-reduced-motion 時為 0ms）
    T->>T: 滑入顯示露玖 annoyed 頭像＋角標「露玖 · 真館主」＋「……我才是五號館真正的主人喔。」
    Note over T: 停留 4400ms 後平滑淡出（或玩家點擊立即關閉）
```

### 6.2 完整觸發事件表

| 事件 Key | 觸發時機 | 潔絲塔主反應 | 露玖頭像 | 右下角吐槽內容 | 延遲 / 停留 | 頻率限制 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`intro`**（必實作） | Stage 05 入座開局後（呼叫 `say("intro", ...)` 時） | `smug`：「四大天王有第五個，這不是常識嗎……」 | `rouge/annoyed.png` | **「……我才是五號館真正的主人喔。」** | 450ms / 4400ms | 每場 1 次 |
| `jokerCutin` | 潔絲塔首次發動 `JK` 全盤互換 Cut-in 結束後 | `smug` 翻桌台詞 | `rouge/annoyed.png` | 「別隨便把我的綠桌整個掀翻啊……」 | 350ms / 3800ms | 每場 1 次 |
| `playerMatchPoint` | 玩家進入聽牌賽點開局時 | `surprised` 嘴硬台詞 | `rouge/neutral.png` | 「看來亂入搶位也是要看實力的呢。」 | 500ms / 3800ms | 每場 1 次 |
| `matchPlayer` | 玩家擊敗潔絲塔結算時 | `surprised` / `pleased` 崩潰台詞 | `rouge/pleased.png` | 「呼……終於安靜了。今晚多謝你幫忙收拾場子。」 | 550ms / 4600ms | 每場 1 次 |

### 6.3 建議 HTML 結構與 CSS 避讓規範

放置於 `frontend/challenge.html` 的 `<main class="arena">` 末尾（在 `</section>` `#hand-dock` 之後）：

```html
<!-- Stage 05 Bottom-Right Cameo Toast (True Owner Rouge's witty interjection) -->
<aside class="cameo-toast" id="cameo-toast" aria-live="polite" hidden>
  <div class="cameo-avatar">
    <img id="cameo-art" src="./assets/dealers/rouge/annoyed.png" alt="露玖" width="1040" height="820" />
  </div>
  <div class="cameo-body">
    <span class="cameo-badge" id="cameo-badge">露玖 · 真館主</span>
    <p class="cameo-text" id="cameo-text"></p>
  </div>
  <button class="cameo-close" id="cameo-close" type="button" aria-label="關閉吐槽訊息">×</button>
</aside>
```

**視覺與版面防重疊規範**：
- **畫風一致性**：粗黑漫畫邊框（`3px solid var(--ink)`）、硬邊投影（`0 6px 0 var(--ink)`）、左緣深緋紅識別色條（`#e11d48`）、微微內凹古銅細線，完全融入方案 B 暗黑漫畫美學。
- **頭像複用零成本裁切**：`.cameo-avatar` 為 `56px × 56px` 圓角方框（`overflow: hidden; border: 2.5px solid var(--ink); background: #1e0b14`），內部 `<img>` 設 `width: 100%; height: 100%; object-fit: cover; object-position: 50% 12%; transform: scale(1.45); transform-origin: 50% 16%;`（直接聚焦 `1040×820` 半身立繪的臉部特寫）。
- **桌機定位（`> 760px`）**：`position: fixed; right: clamp(16px, 2.2vw, 28px); bottom: clamp(16px, 2.4vh, 26px); max-width: min(320px, 28vw); z-index: 35;`（位於底部手牌區右側空白處、記分板正下方，完全不遮擋 2×5 牌面、記分板與底部扇形手牌；`z-index` 低於 `#cutin` 與 `<dialog>`）。
- **手機直向定位（`≤ 760px`）**：改為 `top: calc(env(safe-area-inset-top) + 58px); right: 10px; bottom: auto; max-width: min(260px, 72vw);`（停靠於右上角 HUD 之下，絕不壓住下方 2×5 綠桌與記分板）。
- **動畫與狀態清理**：
  - 進場採輕量滑入＋微彈跳動畫；`@media (prefers-reduced-motion: reduce)` 下停用位移改為立即顯隱。
  - `cancelPending()`、`openLobby()`、`resetMatch()` 皆必須清除 `cameoTimer` 並隱藏 `#cameo-toast`；每場開始時重設 `state.firedCameos = new Set()`。
  - 在 `preloadDealerAssets(jesta)` 時一併預載露玖的 `annoyed.png` / `neutral.png` / `pleased.png`，避免吐槽彈出時頭像閃白。

---

## 7. 美術素材製作與交付規格（移交美術／Google Flow 指南）

### 7.1 風格鐵律（方案 B 鎖定）

- **畫風參考基準**：[`docs/character-sheets/style-lock-reference.jpg`](./character-sheets/style-lock-reference.jpg)（極粗變寬黑墨線＋雙層硬邊賽璐璐陰影＋強背光輪廓光＋幾何平面瞳孔＋零油膩 AI 漸層）。
- **表設定鐵律**：全部 6 張一階段實戰立繪**嚴禁出現惡魔角**（惡魔角僅屬於未來二階段）。
- **切圖與去背標準**：對齊既定 `tiko` / `vesper` / `morga` 規格——外圍與手臂內洞完整透明去背、抗鋸齒去白邊、**`1040×820` 透明 PNG**，人物腰部自然置底銜接綠桌弧形木框、頭部位置高度跨 6 張完全對齊（確保表情切換時不抖動）。

### 7.2 交付檔案清單

```text
frontend/assets/dealers/
├── rouge/
│   ├── neutral.png    (1040×820 透明 PNG｜從容微笑，雙手優雅輕交或微抬指尖)
│   ├── thinking.png   (1040×820 透明 PNG｜指尖微勾細金線輕點下巴，冷靜打量)
│   ├── smug.png       (1040×820 透明 PNG｜微傾首得意笑，指尖金線懸起一張 Q♥ 或 A♥)
│   ├── annoyed.png    (1040×820 透明 PNG｜冷峻微皺眉、眼神銳利帶壓迫感，兼作 Stage 05 吐槽頭像)
│   ├── surprised.png  (1040×820 透明 PNG｜瞳孔微縮略感意外，仍保高雅儀態)
│   ├── pleased.png    (1040×820 透明 PNG｜溫柔釋懷笑意，兼作 Stage 05 勝場吐槽頭像)
│   ├── tail.png       (540×560  透明 PNG｜延伸根部，明確 4 金環紅晶愛心鎖孔尾)
│   └── room.jpg       (1600×900 JPG｜方案 B 簡化包廂：深緋紅斜射窗光＋絲絨簾幕＋極簡金線暗影拱門)
└── jesta/
    ├── neutral.png    (1040×820 透明 PNG｜雙手叉腰或單指夾純 JOKER 牌的得意開朗笑)
    ├── thinking.png   (1040×820 透明 PNG｜歪頭瞇眼、用 JOKER 牌輕點臉頰打鬼主意)
    ├── smug.png       (1040×820 透明 PNG｜眨眼吐舌狂氣大笑，單手亮出紅／黑 JOKER 王牌)
    ├── annoyed.png    (1040×820 透明 PNG｜鼓臉皺眉不爽瞪人，雙馬尾微炸)
    ├── surprised.png  (1040×820 透明 PNG｜招牌蚊香眼大驚慌失色，雙手慌張舉起)
    ├── pleased.png    (1040×820 透明 PNG｜不甘心又帶點佩服的燦爛歪頭笑)
    ├── tail.png       (540×560  透明 PNG｜延伸根部，5 金環〔4 整齊＋第 5 歪斜金鈴環〕雙叉玫紅小丑星刃尾)
    └── room.jpg       (1600×900 JPG｜方案 B 簡化包廂：霓虹玫紅斜射聚光燈＋暗黑馬戲帳幕簾影)
```

### 7.3 尾巴環數精修鎖定筆記（移交美術特別注意）

1. **露玖 `rouge/tail.png`（4 金環鎖定）**：
   - [`rouge-sheet.jpg`](./character-sheets/rouge-sheet.jpg) 的全身草稿中尾巴曾生成 3 環；繪製獨立 `540×560` 實戰尾巴時，**務必精準鎖定為 4 個等距立體金環**＋紅晶愛心鎖孔刃尖，完整對齊 1→2→3→4 四花色階級系統。
   - 延伸根部朝左下方自然收尾（對應 `side: "right"`，從人物右後腰探出擺動）。
2. **潔絲塔 `jesta/tail.png`（破格第 5 環規格）**：
   - **推薦定案規格**：**5 金環**——尾桿上套有 4 個整齊立體金環，加上最靠尾尖的第 5 個**歪斜且掛著小金鈴的惡作劇金環**，尾端為雙叉玫紅金框小丑星刃，視覺上完美湊齊 1~5 並暗喻「自己亂加一環搶第 5 位」的人設。
   - **可選微調備註**：若美術執行方希望 100% 沿用 [`jesta-sheet.jpg`](./character-sheets/jesta-sheet.jpg) 右下特寫的 **3 整齊＋1 歪斜金鈴環** 亦可接受，惟建議優先採用 5 金環版本以呼應 1~5 階級彩蛋。
   - 延伸根部朝右下方自然收尾（對應 `side: "left"`，從人物左後腰探出擺動）。

### 7.4 包廂背景（`room.jpg`）減法原則

沿用 `CAMPAIGN_HANDOFF.md` 已鎖定的方案 B 背景減法規範：**禁止繁複細碎雕花、雜亂物件或高飽和背景細節**。
- **`rouge/room.jpg`**：大面積深黑墨線高挑哥德拱門＋酒紅天鵝絨厚重帷幕剪影＋兩側高對比**深緋紅斜射窗光**＋幾縷極細的暗金幾何垂線點綴，中央留暗襯托露玖白銀長直髮。
- **`jesta/room.jpg`**：暗黑馬戲舞台帷幕拱框剪影＋兩道斜切**霓虹玫紅舞台光束**＋極簡黑白菱格邊框光影，中央留暗襯托潔絲塔玫紅雙馬尾。

### 7.5 記分板復古 SVG 紋章規格（`frontend/challenge.html`）

比照現有 `#crest-diamond`、`#crest-monocle`、`#crest-scale`（`viewBox="0 0 80 36"`，復古暗底盾弧＋古銅金描邊 `#d9b66c` / `#e8cf90`）：
- **`#crest-heart-lock`（露玖）**：深酒紅盾底（`#3a0d19`）＋中央立體深緋紅寶石愛心（`#e11d48`），金框鑲邊，愛心中央鏤空一枚精緻黑色／金色**鑰匙孔**剪影，呼應裂心蝴蝶結與愛心鎖孔尾。
- **`#crest-jester-mask`（潔絲塔）**：深紫黑盾底（`#280e24`）＋中央**微笑古銅金小丑半面具**（`#e8cf90` 配暗墨線笑口與雙眼），左右上緣延伸兩枚迷你玫紅金鈴（`#ec4899` / `#ffe082`）。

---

## 8. 工程移交里程碑（Milestones）與驗收清單

建議接手團隊依以下 4 個獨立可驗收里程碑推進：

### Milestone 1：美術素材與 SVG 紋章交付
- [ ] 依 `rouge-sheet.jpg` / `jesta-sheet.jpg` 產出兩角色各 6 張 `1040×820` 去背立繪（一階段無角、頭線統一對齊）。
- [ ] 產出 `rouge/tail.png`（明確 4 金環愛心鎖孔尾）與 `jesta/tail.png`（5 金環含歪斜金鈴小丑星刃尾），尺寸 `540×560`。
- [ ] 產出 `rouge/room.jpg` 與 `jesta/room.jpg`（`1600×900` 方案 B 簡化光影背景）。
- [ ] 確認 `.gitignore` 白名單（`!frontend/assets/dealers/**/*.png` / `.jpg`）正常追蹤所有新素材。
- [ ] 於 `frontend/challenge.html` 新增 `#crest-heart-lock` 與 `#crest-jester-mask` SVG `<symbol>`。

### Milestone 2：角色資料與 AI 策略分層實作
- [ ] 於 `frontend/challenge-dealers.js` 加入第 2、3 節之 `rouge` 與 `jesta` 完整設定。
- [ ] 於 `frontend/challenge.js` 實作 `mind_reader`（即時紀錄＋銳化抽樣＋`mindRead` 台詞觸發）與 `wildcard`（極端牌加權＋`JK`/`K` 高波動偏置）。
- [ ] 執行 `node tests/test_computer_strategy_runtime.js` 與既有 Python 測試確認零回歸。

### Milestone 3：選關大廳 4→5 亂入流程與解鎖邏輯
- [ ] 調整 `frontend/challenge.css` `.stage-grid` 支援 4 關（寬螢幕 4 欄 / 中螢幕 2×2 / 手機單欄）與第 5 關全寬亂入卡 `.stage-card--intruder`。
- [ ] 實作 `isStageVisible()` 隱藏解鎖機制、Stage 04 擊敗後的亂入預告結算按鈕、`freePlay` 全開與 `?dealer=rouge|jesta` 深連結。
- [ ] 確認舊版 `localStorage` 紀錄（僅含 Stage 01–03）無痛升級，已過莫爾迦者直接解鎖露玖。

### Milestone 4：右下角吐槽小框框（Cameo Toast）與雙裝置實機驗收
- [ ] 於 `challenge.html` / `challenge.css` / `challenge.js` 完成 `#cameo-toast` 元件與 4 組觸發事件（特別驗證 `intro` 必觸發名場面）。
- [ ] 執行瀏覽器實測（桌機 `1440×900` ＋ 手機直向 `390×844`）：
  - [ ] Console 錯誤 `0`、全部圖片與資源 `200 OK`。
  - [ ] 桌機 `1440×900` 單屏無捲動，露玖／潔絲塔立繪、對話氣泡、桌後尾巴、`#cameo-toast`、記分板與底部扇形手牌均**零重疊**。
  - [ ] 手機 `390×844` 直向 `#cameo-toast` 停靠右上安全區，不遮蓋 2×5 綠桌與操作按鈕。
  - [ ] 開啟系統 `prefers-reduced-motion` 時吐槽框與翻牌轉場皆平滑無異常。
  - [ ] 完整打通 Stage 04 → 亂入結算 → Stage 05 → 五關全制霸橫幅流程，並回寫驗收紀錄至 `docs/CAMPAIGN_HANDOFF.md`。
