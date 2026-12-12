// 通關模式「夜幕五號館」關卡與荷官設定。
//
// 設計原則：
// - 表層呈現為神秘復古的地下撲克沙龍（頭上無角、賭館紋章道具）。
// - 裏設定（惡魔真身）透過桌後陰影微微晃動的獨立尾巴層、偶爾露餡的台詞
//   以及 phase2 欄位設定的覺醒事件呈現。
// - 立繪與背景皆讀自 frontend/assets/dealers/<id>/，未來若人工精修或重繪，
//   直接覆蓋同名圖檔即可無痛升級，無需更動程式。
(() => {
  const dealers = [
    {
      id: "tiko",
      stageNumber: "01",
      stageLabel: "STAGE 01",
      name: "緹可",
      codeName: "TIKO",
      title: "紅磚牌廊・見習荷官",
      roomName: "紅磚發條牌廊",
      tagline: "歡迎來到第一桌！先說好，我可不會放水喔！",
      lobbyHint: "直覺派新人，愛壓大牌，小心別被她的笑臉騙了。",
      difficulty: "beginner",
      difficultyLabel: "輕鬆",
      suit: "diamond",
      crest: "diamond",
      tail: {
        rings: 1,
        side: "left",
      },
      theme: {
        accent: "#ff5c6c",
        accentBright: "#ff8c78",
        accentSoft: "rgba(255, 92, 108, 0.36)",
        roomGlow: "rgba(255, 118, 92, 0.28)",
        cardBackStart: "#6e1b2c",
        cardBackEnd: "#240a12",
      },
      sheet: "../docs/character-sheets/tiko-sheet.jpg",
      phase2: {
        enabled: true,
        title: "紅磚牌廊・醒覺真身",
        hint: "「要是連一局都拿不到……我可就藏不住了。」",
        tagline: "發條停了。這次，換我用真正的模樣陪你玩。",
        deck: { cpu: { functions: ["J", "J", "J", "J"] } },
        lines: {
          intro: ["你還真回來啦！這回可要看仔細囉。"],
          cutin: ["發條再轉一圈！啊，我是不是說溜嘴了？", "嘿！你的眼睛跟得上嗎？"],
        },
      },
      lines: {
        intro: [
          "第一桌開局！坐好囉，我發牌可是很快的！",
          "別看我只是見習，贏過不少自大的客人喔！",
        ],
        dealt: [
          "蓋好囉～猜猜看，這次是不是大牌？",
          "輪到你了！別盯著我看太久嘛。",
          "嘿嘿，這張我超有信心的，出牌吧！",
        ],
        cpuLane: [
          "嘿嘿，大牌壓過去就是爽快！",
          "這路我收下囉——咦，你剛剛是在看我後面嗎？沒、沒什麼啦！",
          "太老實了吧？被我猜中囉！",
        ],
        playerLane: [
          "唔……竟然被你讀到了！",
          "咦咦？！那張牌也太奸詐了吧！",
          "哼，才讓一路而已，下一張我會贏回來！",
        ],
        upsetLoss: [
          "咦咦咦？！1 怎麼可以吃掉我的 5 啦！這不公平！",
          "哇啊——被小牌反殺了！！剛剛不算不算啦！",
        ],
        tieLane: [
          "哇，出到一樣的數字了！我們很有默契嘛！",
          "平手？你該不會偷看我的牌了吧？",
        ],
        functionPhase: [
          "五張牌出完囉——接下來才是翻盤的重頭戲！",
          "嘻嘻，我的秘藏功能卡已經捏在手裡囉。",
        ],
        functionPick: [
          "放那個位置？你確定不會後悔喔？",
          "嗯……讓我猜猜你想換哪一張。",
        ],
        cutin: [
          "看我的秘藏絕招——！",
          "桌上的牌，現在歸我調度啦！",
        ],
        roundPlayer: [
          "嗚哇，這大局算你的！下一局我可要認真了！",
          "可惡，差一點點！再來再來！",
        ],
        roundCpu: [
          "耶！這大局是我拿下！還撐得住嗎？",
          "哼哼，見習荷官也不是好惹的吧！",
        ],
        roundTie: [
          "居然打平了！好刺激，再比一局！",
        ],
        dealerMatchPoint: [
          "再贏一大局我就過關囉——要投降趁現在！",
        ],
        playerMatchPoint: [
          "唔……只差一局了嗎？不行，不能在這裡輸掉！",
        ],
        tiebreak: [
          "第四大局加賽！把最後的牌全部押上來吧！",
        ],
        matchPlayer: [
          "嗚哇～輸得心服口服！下桌的維斯帕很愛藏招，連桌底下都要小心喔！",
          "你好厲害！這枚通關火漆印給你，下一桌見真章啦！",
        ],
        matchCpu: [
          "今晚是我的勝利！不甘心的話隨時再來挑戰喔！",
          "嘿嘿，第一桌都過不了可不行呢～再來一局？",
        ],
        matchTie: [
          "居然整場平手？！好不甘心，快再跟我比一場啦！",
        ],
      },
    },
    {
      id: "vesper",
      stageNumber: "02",
      stageLabel: "STAGE 02",
      name: "維斯帕",
      codeName: "VESPER",
      title: "紫帷舞台・近景魔術師",
      roomName: "紫帷星象舞台",
      tagline: "魔術最迷人的瞬間，是你以為看穿了一切的那一秒。",
      lobbyHint: "冷靜權衡局勢，極度擅長在功能卡階段一口氣逆轉盤面。",
      difficulty: "intermediate",
      difficultyLabel: "標準",
      suit: "club",
      crest: "monocle",
      tail: {
        rings: 2,
        side: "right",
      },
      theme: {
        accent: "#a855f7",
        accentBright: "#d8b4fe",
        accentSoft: "rgba(168, 85, 247, 0.36)",
        roomGlow: "rgba(168, 85, 247, 0.26)",
        cardBackStart: "#492174",
        cardBackEnd: "#190c2b",
      },
      sheet: "../docs/character-sheets/vesper-sheet.jpg",
      phase2: {
        enabled: true,
        title: "紫帷舞台・幽火真身",
        hint: "「讓我連一幕都贏不了，才有資格看幕後。」",
        tagline: "謝幕之後，才輪到今晚真正的魔術。",
        deck: { cpu: { functions: ["Q", "Q", "Q", "Q"] } },
        algorithm: "vesper",
        lines: {
          intro: ["我已經替你想過幾種拆穿我的方法了。"],
          cutin: ["你盯著的地方，正是我要你看的。", "那一步，我也想到了。"],
        },
      },
      lines: {
        intro: [
          "請入座。我的魔術從來不用道具——只需要你的猶豫。",
          "聽說你贏了緹可？那麼，這場演出應該不會無聊。",
        ],
        dealt: [
          "牌已落定。請仔細看我的雙手，而不是陰影裡。",
          "換你了。你打算相信直覺，還是相信機率？",
          "這張牌是真餌，還是假象呢？",
        ],
        cpuLane: [
          "正如劇本所寫，這一路歸我了。",
          "手法很乾淨吧？可惜你的視線慢了半拍。",
          "漂亮的配合，感謝你的大方。",
        ],
        playerLane: [
          "……嘖，被你拆穿了一層手法。",
          "眼光不錯，竟然沒有上鉤。",
          "有意思，看來不能只靠基本戲法了。",
        ],
        upsetLoss: [
          "什——竟用小牌反咬？！單片鏡都差點滑下來了……",
          "失算了……你竟然敢在這裡押反殺。",
        ],
        tieLane: [
          "鏡像般的出牌。觀眾會喜歡這個巧合。",
          "平手？看來我們讀的是同一頁劇本。",
        ],
        functionPhase: [
          "數字牌只是暖場——現在，請選好你要被調包的那一路。",
          "重頭戲開始了。別眨眼，整排牌都會動起來。",
        ],
        functionPick: [
          "放在那裡……你真覺得我沒有留後手嗎？",
          "嗯，很有勇氣的擺法。我很期待結果。",
        ],
        cutin: [
          "手法只在桌上？別太天真了——交換開始！",
          "帽子底下可不只一隻兔子——翻轉吧！",
        ],
        roundPlayer: [
          "這幕算你精彩。但三幕劇才剛演完第一場。",
          "哼，別急著謝幕，好戲還在後頭。",
        ],
        roundCpu: [
          "謝幕掌聲。這大局的劇本歸我掌控。",
          "看見了嗎？牌面從一開始就在我的安排之中。",
        ],
        roundTie: [
          "勢均力敵的對白。那就加演下一幕吧。",
        ],
        dealerMatchPoint: [
          "最後一幕了。你還有辦法打破我的魔術嗎？",
        ],
        playerMatchPoint: [
          "……被逼到後台邊緣了呢。真是難纏的觀眾。",
        ],
        tiebreak: [
          "安可加賽。剩下的功能卡，一次見真章。",
        ],
        matchPlayer: [
          "精彩的拆台。館主已在玫瑰大廳等你……祝你全身而退。",
          "輸得毫無怨言。你的雙眼確實能看穿檯面下的把戲。",
        ],
        matchCpu: [
          "魔術落幕，今晚的贏家是我。想重看一遍手法嗎？",
          "還差一點火候呢。隨時歡迎你再買票入場。",
        ],
        matchTie: [
          "難得見到平局收場……看來這場秀得加演才行。",
        ],
      },
    },
    {
      id: "morga",
      stageNumber: "03",
      stageLabel: "STAGE 03",
      name: "莫爾迦",
      codeName: "MORGA",
      title: "玫瑰大廳・五號館館主",
      roomName: "蒼月玫瑰大廳",
      tagline: "每個走進五號館的人，都以為自己的選擇是自由的。",
      lobbyHint: "精確混合策略與習慣讀心，絕不輕易露出破綻的最終關主。",
      difficulty: "expert",
      difficultyLabel: "挑戰",
      suit: "spade",
      crest: "scale",
      tail: {
        rings: 3,
        side: "left",
      },
      theme: {
        accent: "#2dd4bf",
        accentBright: "#99f6e4",
        accentSoft: "rgba(45, 212, 191, 0.34)",
        roomGlow: "rgba(45, 212, 191, 0.22)",
        cardBackStart: "#183e46",
        cardBackEnd: "#0a171c",
      },
      sheet: "../docs/character-sheets/morga-sheet.jpg",
      phase2: {
        enabled: true,
        title: "玫瑰大廳・零和真身",
        hint: "「讓我的勝場停在零，天秤另一端就會現形。」",
        tagline: "玫瑰的刺藏在哪裡？再靠近一點。",
        deck: { cpu: { functions: ["K", "K", "K", "K"] } },
        algorithm: "morga",
        lines: {
          intro: ["哪一路你最有把握？我很好奇。"],
          cutin: ["你替我留了一張好牌。", "現在，看看天秤偏向哪邊。"],
        },
      },
      lines: {
        intro: [
          "能走到玫瑰大廳，代表你至少懂得計算。入座吧。",
          "這張綠桌只承認結果。讓我看看你的極限。",
        ],
        dealt: [
          "牌已定局。你的下一個動作，已在天秤上。",
          "請出牌。人類總是在無意間暴露自己的節奏。",
          "猶豫的時間，本身就是一種情報。",
        ],
        cpuLane: [
          "太整齊的習慣了。下一張，你還走老路嗎？",
          "天秤傾斜了。這一路，屬於我。",
          "意料之中的選擇。",
        ],
        playerLane: [
          "……跳脫習慣的一手。不錯。",
          "竟然故意打亂節奏……有點意思。",
          "嗯，這張牌值得記下來。",
        ],
        upsetLoss: [
          "……以弱噬強。你確實懂得五號館的鐵則。",
          "居然在這裡押了逆轉手……令人意外。",
        ],
        tieLane: [
          "零和對沖。雙方毫無進退。",
          "平手。我們的計算落在同一點。",
        ],
        functionPhase: [
          "五路已成。現在，輪到秘儀改寫結局。",
          "謹慎選擇你的功能卡——我早已算好你剩下的每一張。",
        ],
        functionPick: [
          "那個位置……是陷阱，還是孤注一擲？",
          "我記下了。看看誰的算盤打得更深。",
        ],
        cutin: [
          "這盤棋，該翻轉了。",
          "天秤歸零——由我重排局勢。",
        ],
        roundPlayer: [
          "拿下一大局了。很好，終於不再讓人犯睏。",
          "……你比前幾位客人銳利得多。繼續吧。",
        ],
        roundCpu: [
          "這一大局，我收下了。你的破綻太明顯。",
          "差距正在拉開。拿出你藏著的底牌吧。",
        ],
        roundTie: [
          "大局持平。天秤仍在劇烈搖晃。",
        ],
        dealerMatchPoint: [
          "再一局，今晚的籌碼——就由我全數收下。",
        ],
        playerMatchPoint: [
          "……竟然逼到這一步。很好，很久沒聞到這麼有趣的賭意了。",
        ],
        tiebreak: [
          "最終加賽。毫無保留地把一切押上桌來吧。",
        ],
        matchPlayer: [
          "完美的破局。今晚，這張綠桌暫且歸你……我們很快會再見面。",
          "哈哈……痛快。五號館的大門永遠為強者敞開。",
        ],
        matchCpu: [
          "勝負已分。等你想清楚自己的習慣再來挑戰吧。",
          "還不夠格帶走這張桌子。再來一場，或是離開？",
        ],
        matchTie: [
          "全場平手……真是罕見的平衡。我們勢必得再戰一次。",
        ],
      },
    },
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
      historyStages: ["tiko", "vesper", "morga", "rouge"],
      suit: "heart",
      crest: "heart-lock",
      tail: {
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
      sheet: "../docs/character-sheets/rouge-sheet.jpg",
      phase2: {
        enabled: true,
        title: "緋絲秘廳・提線真身",
        hint: "「要是我一局都沒贏，這些絲線會牽向哪裡呢？」",
        tagline: "門已經關上了。讓我看看，你究竟有多了解我。",
        deck: { cpu: { functions: ["JK", "JK", "JK", "JK"] } },
        algorithm: "rouge",
        functionPlay: { cardsPerRound: 1, allowDiscard: true },
        lines: {
          intro: ["你有沒有想過，猜中我的心思要付出什麼代價？"],
          repeat: ["怎麼了？很意外又看到這張牌嗎？"],
          firstTear: ["你是不是以為……我只會反轉一切？"],
          tearing: ["很抱歉，這一局，我什麼都不會做。"],
          afterTear: ["怎麼了？這不在你的計算之內嗎？"],
          discard: ["誰規定拿到好牌，就一定要打出去呢？", "哎呀，你好像很期待我用這張牌呢。"],
          refused: ["可惜，我沒說我要陪你一起翻呀。"],
          firstFlip: ["讓我們交換一下立場吧。"],
          flip: ["這次是真的喔。", "借我一下你的勝利吧。"],
          flipAgain: ["你以為我這次也會撕掉？"],
        },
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
    },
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
      sheet: "../docs/character-sheets/jesta-sheet.jpg",
      phase2: {
        enabled: true,
        title: "裂幕狂想・燃焰鬼牌真身",
        hint: "「想看壓軸？先試試讓本大人一局都贏不了呀！」",
        tagline: "燈光！掌聲！這次可別急著謝幕呀！",
        deck: { cpu: { functions: ["J", "Q", "K", "JK", "J", "Q", "K", "JK"] } },
        algorithm: "jesta",
        functionPlay: { minCards: 1, maxCards: 2, allowDiscard: false },
        cameoEvents: {},
        lines: {
          intro: ["睜大眼睛，眨眼就錯過囉！"],
          cutin: ["噹噹！輪到本大人的表演啦！", "這張先送你！"],
          single: ["怎麼啦？這樣就夠了呀～", "這張就能讓你大吃一驚囉！"],
          tease: ["第二張？嘻嘻，不給你看！", "對付你，這張就夠啦～"],
          surprise: ["欸？你以為這樣就結束了？"],
          double: ["誰說我只能出一張呀！"],
          encore: ["安可！", "再來一張！"],
        },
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
    },
  ].map((dealer) => {
    const art = window.GameAssets.dealerArt(dealer.id);
    return { ...dealer, room: art.room, portraits: art.portraits, tail: { ...dealer.tail, src: art.tail } };
  });

  const byId = (id) => dealers.find((dealer) => dealer.id === id);

  window.ChallengeDealers = {
    list: dealers,
    byId,
    awaken(dealer) {
      if (!dealer.phase2?.enabled) throw new RangeError("此包廂尚未開放覺醒");
      return {
        ...dealer, ...dealer.phase2, awakened: true, difficultyLabel: "覺醒",
        lines: { ...dealer.lines, ...dealer.phase2.lines },
      };
    },
    nextAfter(dealer) {
      const index = dealers.indexOf(dealer);
      return index >= 0 ? dealers[index + 1] ?? null : null;
    },
    defaultDealer: dealers[0],
  };
})();
