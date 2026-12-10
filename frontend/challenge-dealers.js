// 通關模式「夜幕五號館」關卡與荷官設定。
//
// 設計原則：
// - 表層呈現為神秘復古的地下撲克沙龍（頭上無角、賭館紋章道具）。
// - 裏設定（惡魔真身）透過桌後陰影微微晃動的獨立尾巴層、偶爾露餡的台詞
//   以及預留的 phase2 欄位埋下伏筆，日後可直接擴充二階段覺醒或裏關。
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
        src: "./assets/dealers/tiko/tail.png",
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
      room: "./assets/dealers/tiko/room.jpg",
      sheet: "../docs/character-sheets/tiko-sheet.jpg",
      portraits: {
        neutral: "./assets/dealers/tiko/neutral.png",
        thinking: "./assets/dealers/tiko/thinking.png",
        smug: "./assets/dealers/tiko/smug.png",
        annoyed: "./assets/dealers/tiko/annoyed.png",
        surprised: "./assets/dealers/tiko/surprised.png",
        pleased: "./assets/dealers/tiko/pleased.png",
        cutin: "./assets/dealers/tiko/smug.png",
      },
      // 預留二階段／裏關覺醒設定（對照 docs/character-sheets/tiko-sheet.jpg 右側）
      phase2: {
        enabled: false,
        title: "紅磚牌廊・醒覺真身",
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
        src: "./assets/dealers/vesper/tail.png",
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
      room: "./assets/dealers/vesper/room.jpg",
      sheet: "../docs/character-sheets/vesper-sheet.jpg",
      portraits: {
        neutral: "./assets/dealers/vesper/neutral.png",
        thinking: "./assets/dealers/vesper/thinking.png",
        smug: "./assets/dealers/vesper/smug.png",
        annoyed: "./assets/dealers/vesper/annoyed.png",
        surprised: "./assets/dealers/vesper/surprised.png",
        pleased: "./assets/dealers/vesper/pleased.png",
        cutin: "./assets/dealers/vesper/smug.png",
      },
      phase2: {
        enabled: false,
        title: "紫帷舞台・幽火真身",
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
        src: "./assets/dealers/morga/tail.png",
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
      room: "./assets/dealers/morga/room.jpg",
      sheet: "../docs/character-sheets/morga-sheet.jpg",
      portraits: {
        neutral: "./assets/dealers/morga/neutral.png",
        thinking: "./assets/dealers/morga/thinking.png",
        smug: "./assets/dealers/morga/smug.png",
        annoyed: "./assets/dealers/morga/annoyed.png",
        surprised: "./assets/dealers/morga/surprised.png",
        pleased: "./assets/dealers/morga/pleased.png",
        cutin: "./assets/dealers/morga/smug.png",
      },
      phase2: {
        enabled: false,
        title: "玫瑰大廳・零和真身",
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
  ];

  const byId = (id) => dealers.find((dealer) => dealer.id === id);

  window.ChallengeDealers = {
    list: dealers,
    byId,
    defaultDealer: dealers[0],
  };
})();
