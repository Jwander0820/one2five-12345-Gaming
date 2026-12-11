(() => {
  const cardValues = [1, 2, 3, 4, 5];
  const romanPositions = ["Ⅰ", "Ⅱ", "Ⅲ", "Ⅳ", "Ⅴ"];
  const cardFaceOptions = { aceAsNumber: true };
  const STORAGE_KEY = "one2five.campaign.v2";
  const FLIP_MS = 440;
  const MIND_READER_THRESHOLD = 0.15;

  const strategy = window.ComputerStrategy;
  const playingCards = window.PlayingCards;
  const catalog = window.ChallengeDealers;
  const history = window.ChallengeHistory;

  const $ = (id) => document.getElementById(id);
  const statusEl = $("turn-status");

  if (!strategy?.available || !playingCards || !catalog?.list?.length || !history) {
    if (statusEl) statusEl.textContent = "對戰系統未能載入，請重新整理。";
    return;
  }

  const { createPlayingCardImage, functionCardDetails, functionCardLabel, appendFunctionCardFace } = playingCards;
  const initialFunctionCards = Object.keys(functionCardDetails);
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const pause = (ms) => new Promise((resolve) => {
    setTimeout(resolve, reduceMotion.matches ? 0 : ms);
  });

  // DOM references
  const lobby = $("lobby");
  const lobbyKicker = $("lobby-kicker");
  const lobbyBanner = $("lobby-banner");
  const stageGrid = $("stage-grid");
  const freePlayToggle = $("free-play-toggle");
  const freePlayState = $("free-play-state");
  const exportHistoryBtn = $("export-history-btn");
  const resetProgressBtn = $("reset-progress-btn");

  const arena = $("arena");
  const roomBg = $("room-bg");
  const dealerStage = $("dealer");
  const tailAnchor = $("tail-anchor");
  const dealerTail = $("dealer-tail");
  const dealerArt = $("dealer-art");
  const dealerLine = $("dealer-line");
  const table = $("table");
  const lanesEl = $("lanes");
  const laneTemplate = $("lane-template");
  const handEl = $("hand");
  const functionControls = $("function-controls");
  const functionHand = $("function-hand");
  const functionPreview = $("function-preview");
  const resolveButton = $("resolve-function");
  const roundResult = $("round-result");
  const resultSeal = $("result-seal");
  const resultTitle = $("result-title");
  const resultDetail = $("result-detail");
  const advanceButton = $("advance-match");
  const resultLobbyBtn = $("result-lobby-btn");
  const backToLobbyBtn = $("back-to-lobby");

  const scoreboard = $("scoreboard");
  const scoreboardCrestUse = $("scoreboard-crest-use");
  const majorRoundEl = $("major-round");
  const majorPipsEl = $("major-pips");
  const scoreDealerCode = $("score-dealer-code");
  const opponentTallyEl = $("opponent-tally");
  const playerTallyEl = $("player-tally");
  const matchPointEl = $("match-point");
  const opponentStock = $("opponent-stock");
  const playerStock = $("player-stock");
  const dealerStockLabel = $("dealer-stock-label");

  const cutin = $("cutin");
  const cameoToast = $("cameo-toast");
  const cameoArt = $("cameo-art");
  const cameoBadge = $("cameo-badge");
  const cameoText = $("cameo-text");
  const introDialog = $("intro");
  const introStart = $("intro-start");
  const introBack = $("intro-back");
  const rulesDialog = $("rules-dialog");

  const seals = {
    player: { glyph: "勝", tone: "win" },
    cpu: { glyph: "負", tone: "loss" },
    tie: { glyph: "和", tone: "tie" },
  };

  // ---- Persistent campaign progress ----------------------------------------

  const loadProgress = () => {
    try {
      const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}");
      return {
        cleared: parsed.cleared && typeof parsed.cleared === "object" ? parsed.cleared : {},
        freePlay: Boolean(parsed.freePlay),
      };
    } catch (_err) {
      return { cleared: {}, freePlay: false };
    }
  };

  const progress = loadProgress();

  const saveProgress = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch (_err) {
      // Ignore storage quota / privacy mode errors cleanly.
    }
  };

  const isStageVisible = (dealer) =>
    !dealer.hiddenUntilUnlocked ||
    Boolean(progress.freePlay || progress.cleared.rouge || progress.cleared[dealer.id]);

  const isStageUnlocked = (index) => {
    if (progress.freePlay || index === 0) return true;
    const dealer = catalog.list[index];
    if (dealer?.hiddenUntilUnlocked) return isStageVisible(dealer);
    const prev = catalog.list[index - 1];
    return Boolean(prev && progress.cleared[prev.id]);
  };

  const allStagesCleared = () => catalog.list.every((dealer) => Boolean(progress.cleared[dealer.id]));

  // ---- Runtime match state -------------------------------------------------

  let activeDealer = catalog.defaultDealer;
  let laneViews = [];
  let lastLine = "";
  let reactTimer = 0;
  let lastCpuTally = -1;
  let lastPlayerTally = -1;
  let matchVersion = 0;
  let cameoTimer = 0;
  let cameoReturnFocus = null;
  const cameoQueue = [];
  const pendingTimers = new Set();
  const state = {};

  const verdictsFor = (foeName) => ({
    "-1": { label: "勝", icon: "#icon-win", tone: "win", sentence: "你贏" },
    0: { label: "和", icon: "#icon-tie", tone: "tie", sentence: "平手" },
    1: { label: "負", icon: "#icon-loss", tone: "loss", sentence: `${foeName}贏` },
  });

  // ---- Native dialog light-dismiss progressive enhancement -----------------

  if (rulesDialog && !("closedBy" in HTMLDialogElement.prototype)) {
    const isOutside = (event) => {
      const rect = rulesDialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };
    let pressedOutside = false;
    rulesDialog.addEventListener("pointerdown", (e) => { pressedOutside = isOutside(e); });
    rulesDialog.addEventListener("pointerup", (e) => {
      if (pressedOutside && isOutside(e)) rulesDialog.close();
    });
  }

  document.querySelectorAll("[data-open-rules]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!rulesDialog.open) rulesDialog.showModal();
    });
  });

  // ---- Asset preloading ----------------------------------------------------

  const preloaded = new Set();
  const cameoPortrait = ({ speakerId, mood }) => catalog.byId(speakerId)?.portraits?.[mood];

  const preloadDealerAssets = (dealer) => {
    const cameos = Object.values(dealer.cameoEvents ?? {}).map(cameoPortrait);
    const urls = [dealer.room, dealer.tail?.src, ...Object.values(dealer.portraits || {}), ...cameos].filter(Boolean);
    urls.forEach((src) => {
      if (preloaded.has(src)) return;
      preloaded.add(src);
      const img = new Image();
      img.src = src;
    });
  };

  // ---- Lobby rendering & navigation ----------------------------------------

  const renderLobby = () => {
    const savedRounds = history.listRounds().length;
    exportHistoryBtn.disabled = savedRounds === 0;
    exportHistoryBtn.textContent = savedRounds ? `匯出牌譜（${savedRounds} 大局）` : "匯出牌譜";
    freePlayToggle.setAttribute("aria-pressed", String(progress.freePlay));
    freePlayState.textContent = progress.freePlay ? "開" : "關";
    lobbyBanner.hidden = !allStagesCleared();
    lobbyKicker.textContent = isStageVisible(catalog.byId("jesta"))
      ? "THE FIFTH PARLOR · 1~5 五重心理博弈"
      : "THE FIFTH PARLOR · 四花色心理博弈";

    stageGrid.replaceChildren(...catalog.list.flatMap((dealer, index) => {
      if (!isStageVisible(dealer)) return [];
      const unlocked = isStageUnlocked(index);
      const record = progress.cleared[dealer.id];
      const li = document.createElement("li");
      li.className = "stage-card";
      li.classList.toggle("stage-card--intruder", Boolean(dealer.isExtraStage));
      li.dataset.locked = String(!unlocked);
      li.style.setProperty("--card-accent", dealer.theme.accent);

      const visual = document.createElement("div");
      visual.className = "stage-card-visual";

      const roomImg = document.createElement("img");
      roomImg.className = "stage-card-room";
      roomImg.src = dealer.room;
      roomImg.alt = "";
      roomImg.width = 1600;
      roomImg.height = 900;

      const vignette = document.createElement("div");
      vignette.className = "stage-card-vignette";

      const portrait = document.createElement("img");
      portrait.className = "stage-card-portrait";
      portrait.src = dealer.portraits.neutral;
      portrait.alt = unlocked ? `${dealer.name} 立繪` : "未解鎖的包廂莊家";
      portrait.width = 1040;
      portrait.height = 820;

      const tag = document.createElement("span");
      tag.className = "stage-card-tag";
      tag.textContent = dealer.isExtraStage ? dealer.stageLabel : `${dealer.stageLabel} · ${dealer.difficultyLabel}`;

      const stamp = document.createElement("span");
      stamp.className = "stage-card-stamp";
      if (!unlocked) {
        stamp.dataset.state = "locked";
        stamp.textContent = "尚未解鎖";
      } else if (record?.flawless) {
        stamp.textContent = "完勝 2:0";
      } else if (record) {
        stamp.textContent = "已通關";
      } else {
        stamp.hidden = true;
      }

      visual.append(roomImg, vignette, portrait, tag, stamp);
      if (dealer.isExtraStage) {
        const extra = document.createElement("span");
        extra.className = "stage-card-extra";
        extra.textContent = "EXTRA · 亂入";
        visual.append(extra);
      }

      const body = document.createElement("div");
      body.className = "stage-card-body";

      const head = document.createElement("div");
      head.className = "stage-card-head";
      const nameEl = document.createElement("h2");
      nameEl.textContent = unlocked ? dealer.name : "？？？";
      const codeEl = document.createElement("small");
      codeEl.textContent = unlocked ? dealer.codeName : "LOCKED";
      head.append(nameEl, codeEl);

      const titleEl = document.createElement("p");
      titleEl.className = "stage-card-title";
      titleEl.textContent = unlocked ? dealer.title : `通關 ${catalog.list[index - 1]?.stageLabel ?? "前一關"} 後開啟`;

      const hintEl = document.createElement("p");
      hintEl.className = "stage-card-hint";
      hintEl.textContent = unlocked ? dealer.lobbyHint : "開啟右上角「自由挑關」可直接搶先挑戰此包廂。";

      const meta = document.createElement("div");
      meta.className = "stage-card-meta";

      const recordEl = document.createElement("span");
      recordEl.className = "stage-card-record";
      recordEl.textContent = record
        ? `最佳紀錄：${record.bestScore}（勝 ${record.wins} 場）`
        : unlocked
          ? `包廂：${dealer.roomName}`
          : "需先擊敗前一關";

      const enterBtn = document.createElement("button");
      enterBtn.type = "button";
      enterBtn.className = "cta-brass stage-card-enter";
      enterBtn.disabled = !unlocked;
      enterBtn.textContent = record ? "再次挑戰" : unlocked ? "推門入座" : "未解鎖";
      enterBtn.addEventListener("click", () => enterStage(dealer.id, { showIntro: true }));

      meta.append(recordEl, enterBtn);
      body.append(head, titleEl, hintEl, meta);
      li.append(visual, body);
      return li;
    }));
  };

  const openLobby = () => {
    cancelPending();
    if (introDialog.open) introDialog.close();
    arena.hidden = true;
    lobby.hidden = false;
    const url = new URL(window.location.href);
    url.searchParams.delete("dealer");
    window.history.replaceState({}, "", url);
    renderLobby();
    lobby.querySelector(".stage-card-enter:enabled")?.focus({ preventScroll: true });
  };

  // ---- Dealer presentation & hidden-tail layer -----------------------------

  const cancelDealerLines = () => {
    pendingTimers.forEach(clearTimeout);
    pendingTimers.clear();
  };

  const cancelPending = () => {
    matchVersion += 1;
    cancelDealerLines();
    clearTimeout(reactTimer);
    dealerStage.dataset.react = "";
    arena.dataset.react = "";
    cutin.hidden = true;
    cameoQueue.length = 0;
    closeCameo();
  };

  const closeCameo = () => {
    clearTimeout(cameoTimer);
    cameoTimer = 0;
    cameoToast.hidden = true;
    delete cameoToast.dataset.leaving;
    cameoReturnFocus = null;
    presentNextCameo();
  };

  const presentNextCameo = () => {
    if (cameoTimer || !cameoQueue.length) return;
    const { event, showAt } = cameoQueue.shift();
    const show = () => {
      cameoReturnFocus = document.activeElement;
      cameoArt.src = cameoPortrait(event);
      cameoBadge.textContent = event.badge;
      cameoToast.hidden = false;
      cameoText.textContent = event.text;
      cameoTimer = setTimeout(() => {
        if (reduceMotion.matches || cameoToast.contains(document.activeElement)) {
          dismissCameo();
        } else {
          cameoToast.dataset.leaving = "true";
          cameoTimer = setTimeout(closeCameo, 160);
        }
      }, event.durationMs);
    };
    const delay = Math.max(0, showAt - performance.now());
    if (reduceMotion.matches || !delay) show();
    else cameoTimer = setTimeout(show, delay);
  };

  const dismissCameo = () => {
    if (cameoToast.contains(document.activeElement)) {
      const target = cameoReturnFocus?.matches("button, a[href], [tabindex]") &&
        !cameoReturnFocus.closest("[hidden], :disabled")
        ? cameoReturnFocus : backToLobbyBtn;
      target.focus({ preventScroll: true });
    }
    closeCameo();
  };

  const queueCameo = (key) => {
    const event = activeDealer.cameoEvents?.[key];
    if (!event || (event.oncePerMatch && state.firedCameos.has(key))) return;
    if (event.oncePerMatch) state.firedCameos.add(key);
    cameoQueue.push({ event, showAt: performance.now() + event.delayMs });
    presentNextCameo();
  };

  const portraitFor = (mood) => activeDealer.portraits?.[mood] ?? activeDealer.portraits?.neutral;

  const setMood = (mood) => {
    dealerStage.dataset.mood = mood;
    const src = portraitFor(mood);
    if (src && dealerArt.getAttribute("src") !== src) {
      dealerArt.src = src;
    }
  };

  const react = (type) => {
    clearTimeout(reactTimer);
    dealerStage.dataset.react = "";
    arena.dataset.react = "";
    void dealerStage.offsetWidth;
    dealerStage.dataset.react = type;
    arena.dataset.react = type;
    reactTimer = setTimeout(() => {
      dealerStage.dataset.react = "";
      arena.dataset.react = "";
    }, 820);
  };

  const pickLine = (event) => {
    const lines = activeDealer.lines?.[event] ?? [];
    if (!lines.length) return "";
    const choices = lines.length > 1 ? lines.filter((line) => line !== lastLine) : lines;
    lastLine = choices[Math.floor(Math.random() * choices.length)];
    return lastLine;
  };

  const speak = (event, mood = "neutral", reaction = "") => {
    setMood(mood);
    if (reaction) react(reaction);
    const line = pickLine(event);
    if (!line) return;
    dealerLine.textContent = line;
    dealerLine.classList.remove("is-new");
    void dealerLine.offsetWidth;
    dealerLine.classList.add("is-new");
  };

  const say = (event, ...args) => {
    cancelDealerLines();
    speak(event, ...args);
    queueCameo(event);
  };

  const sayIntro = () => say("intro", activeDealer.isExtraStage ? "smug" : "neutral");

  const sayLater = (delay, ...args) => {
    const timer = setTimeout(() => {
      pendingTimers.delete(timer);
      speak(...args);
    }, reduceMotion.matches ? 0 : delay);
    pendingTimers.add(timer);
  };

  const applyDealerTheme = (dealer) => {
    const root = document.documentElement;
    root.style.setProperty("--accent", dealer.theme.accent);
    root.style.setProperty("--accent-bright", dealer.theme.accentBright);
    root.style.setProperty("--accent-soft", dealer.theme.accentSoft);
    root.style.setProperty("--room-glow", dealer.theme.roomGlow);
    root.style.setProperty("--card-back-start", dealer.theme.cardBackStart);
    root.style.setProperty("--card-back-end", dealer.theme.cardBackEnd);

    roomBg.src = dealer.room;
    $("hud-stage").textContent = dealer.stageLabel;
    $("hud-dealer-name").textContent = dealer.name;
    $("hud-diff").textContent = dealer.difficultyLabel;
    dealerStockLabel.textContent = `${dealer.name}功能卡`;
    scoreDealerCode.textContent = dealer.codeName;
    dealerArt.alt = dealer.name;
    dealerStage.setAttribute("aria-label", `${dealer.name}（${dealer.title}）`);

    dealerStage.dataset.dealer = dealer.id;
    tailAnchor.dataset.dealer = dealer.id;
    tailAnchor.dataset.side = dealer.tail.side;
    if (dealer.tail?.src) dealerTail.src = dealer.tail.src;
    scoreboardCrestUse.setAttribute("href", `#crest-${dealer.crest}`);

    $("cutin-art").src = dealer.portraits.cutin ?? dealer.portraits.smug;
    $("cutin-who").textContent = dealer.name;

    $("intro-room").src = dealer.room;
    $("intro-art").src = dealer.portraits.neutral;
    $("intro-stage").textContent = `${dealer.stageLabel} · ${dealer.difficultyLabel}`;
    $("intro-name").textContent = dealer.name;
    $("intro-title").textContent = dealer.title;
    $("intro-line").textContent = dealer.tagline;
    $("intro-meta").textContent = `包廂：${dealer.roomName}｜進階規則，先贏兩大局通關`;
  };

  // ---- Diegetic board & scoreboard rendering -------------------------------

  const renderCard = ({ side, value }) => {
    const card = createPlayingCardImage(side, value, cardFaceOptions);
    card.setAttribute("aria-hidden", "true");
    return card;
  };

  const renderCardBack = () => {
    const back = document.createElement("span");
    back.className = "card-back";
    return back;
  };

  const renderFlip = (card) => {
    const flip = document.createElement("span");
    const back = renderCardBack();
    flip.className = "flip";
    back.classList.add("flip-back");
    flip.append(renderCard(card), back);
    return flip;
  };

  const renderVerdictBadge = (el, verdict) => {
    el.replaceChildren();
    if (!verdict) return;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", verdict.icon);
    svg.append(use);
    const label = document.createElement("span");
    label.textContent = verdict.label;
    el.append(svg, label);
  };

  const tally = (cpuBoard, playerBoard) => cpuBoard.reduce((counts, cpuCard, index) => {
    const payoff = strategy.roundPayoff(cpuCard.value, playerBoard[index].value);
    if (payoff > 0) counts.cpu += 1;
    if (payoff < 0) counts.player += 1;
    return counts;
  }, { cpu: 0, player: 0 });

  const renderStock = (container, remaining) => {
    container.replaceChildren(...initialFunctionCards.map((card) => {
      const chip = document.createElement("span");
      const used = !remaining.includes(card);
      chip.className = "token-chip";
      chip.dataset.card = card;
      chip.dataset.used = String(used);
      chip.setAttribute("role", "listitem");
      chip.setAttribute("aria-label", `${functionCardLabel(card)}${used ? " 已使用" : " 可用"}`);
      chip.textContent = card === "JK" ? "JK" : card;
      return chip;
    }));
  };

  const animateFlipTile = (tile, value, prevValue) => {
    tile.textContent = String(value);
    if (prevValue !== -1 && value !== prevValue) {
      tile.classList.remove("is-flipping");
      void tile.offsetWidth;
      tile.classList.add("is-flipping");
    }
  };

  const renderTally = (cpuBoard, playerBoard) => {
    const { cpu, player } = tally(cpuBoard, playerBoard);
    animateFlipTile(opponentTallyEl, cpu, lastCpuTally);
    animateFlipTile(playerTallyEl, player, lastPlayerTally);
    lastCpuTally = cpu;
    lastPlayerTally = player;
  };

  const matchPointSide = () => {
    if (state.majorRound >= 4) return "final";
    const player = state.playerMajorScore === 1;
    const cpu = state.cpuMajorScore === 1;
    if (player && cpu) return "both";
    if (player) return "player";
    if (cpu) return "cpu";
    return "";
  };

  const renderMatch = () => {
    majorRoundEl.textContent = state.majorRound === 4 ? "第 4 局加賽" : `第 ${state.majorRound} 大局`;
    const pipCount = Math.max(3, state.majorRound);
    majorPipsEl.replaceChildren(...Array.from({ length: pipCount }, (_, index) => {
      const pip = document.createElement("li");
      const result = state.majorResults[index];
      pip.className = "major-gem";
      if (result) {
        pip.dataset.result = result;
        pip.textContent = result === "player" ? "♠" : result === "cpu" ? "♦" : "–";
        pip.setAttribute("aria-label", `第 ${index + 1} 大局：${result === "player" ? "你贏" : result === "cpu" ? `${activeDealer.name}贏` : "平手"}`);
      } else {
        if (index === state.majorRound - 1 && state.phase !== "finished") {
          pip.setAttribute("aria-current", "step");
        }
        if (index === 3) pip.dataset.extra = "true";
        pip.setAttribute("aria-label", `第 ${index + 1} 大局：${index === state.majorRound - 1 ? "進行中" : "未開始"}`);
      }
      return pip;
    }));
    renderStock(opponentStock, state.cpuCards);
    renderStock(playerStock, state.playerCards);
  };

  const renderMatchPoint = () => {
    const side = state.phase === "number" ? matchPointSide() : "";
    matchPointEl.hidden = !side;
    matchPointEl.dataset.side = side;
    matchPointEl.textContent = {
      final: "最終決勝局",
      both: "雙方賽點",
      player: "你的賽點",
      cpu: `${activeDealer.name}賽點`,
    }[side] ?? "";
    arena.dataset.tension = side;
    scoreboard.dataset.tension = side;
  };

  const renderLanes = (cpuBoard, playerBoard, { justPlayed = -1, preview = false, settled = null } = {}) => {
    const verdicts = verdictsFor(activeDealer.name);
    laneViews.forEach((view, index) => {
      const cpuCard = cpuBoard[index];
      const playerCard = playerBoard[index];
      const isCurrent = state.phase === "number" && index === playerBoard.length;
      const isJustPlayed = index === justPlayed;
      view.lane.classList.toggle("just-played", isJustPlayed);
      view.lane.classList.toggle("is-preview", preview);
      view.cpuSlot.replaceChildren();
      view.playerSlot.replaceChildren();
      view.cpuSlot.className = "played-card played-card-opponent";
      view.playerSlot.className = "played-card played-card-player";

      if (isCurrent) {
        view.lane.setAttribute("aria-current", "step");
        view.cpuSlot.append(renderCardBack());
      } else {
        view.lane.removeAttribute("aria-current");
      }

      if (!cpuCard || !playerCard) {
        delete view.lane.dataset.outcome;
        renderVerdictBadge(view.result, null);
        view.lane.setAttribute("aria-label", `位置 ${index + 1}，${isCurrent ? `${activeDealer.name}已蓋牌，等你出牌` : "尚未出牌"}`);
        return;
      }

      const payoff = strategy.roundPayoff(cpuCard.value, playerCard.value);
      const verdict = verdicts[payoff];
      view.cpuSlot.append(isJustPlayed ? renderFlip(cpuCard) : renderCard(cpuCard));
      view.playerSlot.append(renderCard(playerCard));
      renderVerdictBadge(view.result, verdict);
      view.lane.dataset.outcome = verdict.tone;
      if (payoff < 0) view.cpuSlot.classList.add("is-beaten");
      if (payoff > 0) view.playerSlot.classList.add("is-beaten");

      const baseCpu = settled?.cpuBoard ?? state.cpuBoard;
      const basePlayer = settled?.playerBoard ?? state.playerBoard;
      const changeClass = preview ? "is-changed-preview" : "is-changed";
      if ((preview || settled) && cpuCard !== baseCpu[index]) view.cpuSlot.classList.add(changeClass);
      if ((preview || settled) && playerCard !== basePlayer[index]) view.playerSlot.classList.add(changeClass);

      view.lane.setAttribute(
        "aria-label",
        `位置 ${index + 1}，${activeDealer.name} ${cpuCard.value}，你 ${playerCard.value}，${verdict.label}${preview ? "（預演）" : ""}`,
      );
    });
  };

  // ---- Strategy & game flow ------------------------------------------------

  const strategyContext = () => ({
    mode: "advanced",
    difficulty: activeDealer.difficulty,
    useCampaignHistory: activeDealer.aiProfile === "mind_reader",
    cpuBoard: state.cpuBoard.map(({ value }) => value),
    playerBoard: state.playerBoard.map(({ value }) => value),
    cpuCards: state.cpuCards,
    playerCards: state.playerCards,
    cpuMajorScore: state.cpuMajorScore,
    playerMajorScore: state.playerMajorScore,
    minorLead: state.cpuMinorScore - state.playerMinorScore,
  });

  const readingPlayer = () =>
    activeDealer.aiProfile === "mind_reader" &&
    strategy.getCampaignCounterWeight() >= MIND_READER_THRESHOLD;

  // Only adjust the expert's legal options. Sampling by total weight normalizes the distribution.
  const sampleDealerAction = (distribution, multiplier) => {
    const choices = distribution.filter(({ probability }) => probability > 0);
    const weights = choices.map((entry) => entry.probability * multiplier(entry));
    let roll = Math.random() * weights.reduce((total, weight) => total + weight, 0);
    for (let index = 0; index < choices.length; index += 1) {
      roll -= weights[index];
      if (roll < 0) return choices[index].action;
    }
    return choices.at(-1)?.action;
  };

  const safeExpertChoices = (distribution, threshold) => {
    const candidates = distribution.filter(({ probability }) => probability >= threshold);
    return candidates.length ? candidates : distribution;
  };

  const chooseDealerNumberCard = () => {
    const context = {
      ...strategyContext(),
      cpuRemaining: state.cpuRemaining,
      playerRemaining: state.playerRemaining,
      scoreDiff: state.roundLead,
      roundIndex: state.playerBoard.length,
    };
    if (!activeDealer.aiProfile) return strategy.chooseNumberCard(context);

    const planningSeed = Math.floor(Math.random() * (window.COMPUTER_STRATEGY_POLICY.planningModulus - 1));
    const distribution = strategy.expertNumberDistribution({ ...context, planningSeed });
    if (activeDealer.aiProfile === "wildcard") {
      return sampleDealerAction(safeExpertChoices(distribution, 0.05), ({ action }) => {
        const counter = { 1: 5, 2: 4 }[action];
        const canCounter = counter && context.playerRemaining.includes(counter);
        return (action === 3 ? 1 : 1.35) * (canCounter ? 1.15 : 1);
      });
    }
    return sampleMindReader(distribution);
  };

  const sampleMindReader = (distribution) => {
    const sharpen = readingPlayer();
    return sampleDealerAction(distribution, ({ probability }) => sharpen ? probability ** 0.6 : 1);
  };

  const chooseDealerFunctionAction = (context) => {
    if (!activeDealer.aiProfile) return strategy.chooseFunctionAction(context);

    const distribution = strategy.expertFunctionDistribution(context);
    if (activeDealer.aiProfile === "wildcard") {
      return sampleDealerAction(safeExpertChoices(distribution, 0.06), ({ action }) =>
        ({ JK: 2.2, K: 1.6 }[action.card] ?? 1));
    }
    return sampleMindReader(distribution);
  };

  const prepareOpponent = () => {
    state.pendingNumber = chooseDealerNumberCard();
  };

  const selectedFunction = () => ({
    card: state.playerCards[state.selectedCardIndex],
    position: state.selectedPosition,
  });

  const updateFunctionSelection = (justPlayed = -1) => {
    const selection = selectedFunction();
    const ready = Boolean(selection.card && selection.position);
    if (ready && justPlayed < 0 && state.phase === "function") say("functionPick", "thinking");

    [...functionHand.children].forEach((button, index) => {
      button.setAttribute("aria-pressed", String(index === state.selectedCardIndex));
    });

    const preview = ready
      ? strategy.resolveFunctionActions(state.cpuBoard, state.playerBoard, {}, selection)
      : { cpuBoard: state.cpuBoard, playerBoard: state.playerBoard };
    renderLanes(preview.cpuBoard, preview.playerBoard, { preview: ready, justPlayed });
    renderTally(preview.cpuBoard, preview.playerBoard);

    laneViews.forEach((view, index) => {
      view.target.setAttribute("aria-pressed", String(index + 1 === selection.position));
    });

    resolveButton.disabled = !ready;
    resolveButton.textContent = selection.card ? `發動 ${functionCardLabel(selection.card)}` : "發動功能卡";

    if (ready) {
      const { cpu, player } = tally(preview.cpuBoard, preview.playerBoard);
      functionPreview.textContent = `預演：你 ${player} 勝、${activeDealer.name} ${cpu} 勝（尚未揭曉對方功能卡）`;
    } else {
      functionPreview.textContent = "";
    }

    if (!selection.card) {
      statusEl.textContent = selection.position
        ? `已選第 ${romanPositions[selection.position - 1]} 路，請選一張功能卡`
        : "五路已定！先選一張功能卡，再點綠桌上的目標牌路";
    } else if (!selection.position) {
      const { caption } = functionCardDetails[selection.card];
      statusEl.textContent = `${functionCardLabel(selection.card)}（${caption}）：點擊綠桌上要放置的牌路`;
    } else {
      statusEl.textContent = `${functionCardLabel(selection.card)} 放置於第 ${romanPositions[selection.position - 1]} 路，按「發動」揭曉`;
    }
  };

  const setPhase = (phase) => {
    state.phase = phase;
    arena.dataset.phase = phase;
  };

  const beginFunctionPhase = (fromKeyboard, justPlayed) => {
    setPhase("function");
    const context = strategyContext();
    state.pendingFunction = chooseDealerFunctionAction(context);
    sayLater(FLIP_MS + 620, "functionPhase", "thinking");
    renderMatchPoint();
    handEl.hidden = true;
    functionControls.hidden = false;

    laneViews.forEach((view, index) => {
      view.target.hidden = false;
      view.target.setAttribute("aria-label", `把功能卡放在第 ${index + 1} 路`);
    });

    functionHand.replaceChildren(...state.playerCards.map((card, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "function-card";
      button.dataset.card = card;
      appendFunctionCardFace(button, card);
      button.addEventListener("click", (event) => {
        if (state.phase !== "function") return;
        state.selectedCardIndex = index;
        updateFunctionSelection();
        if (event.detail === 0) {
          (state.selectedPosition ? resolveButton : laneViews[0].target).focus();
        }
      });
      return button;
    }));

    updateFunctionSelection(justPlayed);
    if (fromKeyboard) functionHand.firstElementChild?.focus();
  };

  const playCard = (value, button, fromKeyboard) => {
    if (state.phase !== "number" || !state.playerRemaining.includes(value)) return;

    const cpuCard = { value: state.pendingNumber, side: "cpu" };
    const playerCard = { value, side: "player" };
    const index = state.playerBoard.length;

    state.cpuBoard.push(cpuCard);
    state.playerBoard.push(playerCard);
    state.cpuRemaining = state.cpuRemaining.filter((card) => card !== cpuCard.value);
    state.playerRemaining = state.playerRemaining.filter((card) => card !== value);

    const payoff = strategy.roundPayoff(cpuCard.value, value);
    state.roundLead += payoff;
    if (button) {
      button.disabled = true;
      button.draggable = false;
      button.setAttribute("aria-label", `${value} 已出牌`);
    }

    const verdicts = verdictsFor(activeDealer.name);
    const outcome = `你出 ${value} 對 ${activeDealer.name} ${cpuCard.value}，${verdicts[payoff].sentence}`;
    const isUpset = payoff < 0 && ((value === 1 && cpuCard.value === 5) || (value === 2 && cpuCard.value === 4));

    if (payoff > 0) {
      const mindRead = state.mindReadLines < 2 && readingPlayer();
      if (mindRead) state.mindReadLines += 1;
      sayLater(FLIP_MS, mindRead ? "mindRead" : "cpuLane", "smug", "gloat");
    } else if (isUpset) {
      sayLater(FLIP_MS, "upsetLoss", "surprised", "hit");
    } else if (payoff < 0) {
      sayLater(FLIP_MS, "playerLane", "annoyed", "hit");
    } else {
      sayLater(FLIP_MS, "tieLane", "surprised");
    }

    if (!state.playerRemaining.length) {
      beginFunctionPhase(fromKeyboard, index);
      statusEl.textContent = `${outcome}。${statusEl.textContent}`;
      return;
    }

    renderLanes(state.cpuBoard, state.playerBoard, { justPlayed: index });
    renderTally(state.cpuBoard, state.playerBoard);
    statusEl.textContent = `${outcome}。${activeDealer.name}已蓋下一張牌`;
    prepareOpponent();
    if (fromKeyboard) handEl.querySelector("button:enabled")?.focus();
  };

  const showPlacement = (action, side) => {
    const view = laneViews[action.position - 1];
    const marker = side === "cpu" ? view.cpuPlacement : view.playerPlacement;
    marker.textContent = functionCardLabel(action.card);
    marker.hidden = false;
  };

  const showCutin = (card) => {
    $("cutin-card").textContent = functionCardLabel(card);
    $("cutin-line").textContent = pickLine("cutin");
    setMood("smug");
    cutin.hidden = false;
  };

  const recordStageClear = () => {
    const scoreText = `${state.playerMajorScore}:${state.cpuMajorScore}`;
    const flawless = state.playerMajorScore === 2 && state.cpuMajorScore === 0;
    const prev = progress.cleared[activeDealer.id];
    progress.cleared[activeDealer.id] = {
      wins: (prev?.wins ?? 0) + 1,
      flawless: Boolean(prev?.flawless || flawless),
      bestScore: prev?.flawless ? prev.bestScore : scoreText,
    };
    saveProgress();
  };

  const nextDealerAfter = (dealer) => {
    const idx = catalog.list.findIndex((item) => item.id === dealer.id);
    return idx >= 0 && idx + 1 < catalog.list.length ? catalog.list[idx + 1] : null;
  };

  const settleMajorRound = async (event) => {
    const playerAction = selectedFunction();
    if (state.phase !== "function" || !playerAction.card || !playerAction.position) return;
    const fromKeyboard = event.detail === 0;
    const match = matchVersion;

    const cpuAction = state.pendingFunction;
    const context = strategyContext();
    const before = { cpuBoard: state.cpuBoard, playerBoard: state.playerBoard };
    const mine = strategy.resolveFunctionActions(state.cpuBoard, state.playerBoard, {}, playerAction);
    const after = strategy.resolveFunctionActions(state.cpuBoard, state.playerBoard, cpuAction, playerAction);
    const { cpu: cpuWins, player: playerWins } = tally(after.cpuBoard, after.playerBoard);

    setPhase("settling");
    cancelDealerLines();
    functionControls.hidden = true;
    laneViews.forEach((view) => { view.target.hidden = true; });
    statusEl.textContent = `你發動 ${functionCardLabel(playerAction.card)}，等待${activeDealer.name}翻開功能卡…`;
    renderLanes(mine.cpuBoard, mine.playerBoard, { settled: before });
    renderTally(mine.cpuBoard, mine.playerBoard);
    showPlacement(playerAction, "player");
    await pause(620);
    if (match !== matchVersion) return;

    statusEl.textContent = `${activeDealer.name}發動 ${functionCardLabel(cpuAction.card)}（第 ${romanPositions[cpuAction.position - 1]} 路）`;
    showCutin(cpuAction.card);
    await pause(1150);
    if (match !== matchVersion) return;
    cutin.hidden = true;
    if (cpuAction.card === "JK") queueCameo("jokerCutin");

    renderLanes(after.cpuBoard, after.playerBoard, { settled: before });
    renderTally(after.cpuBoard, after.playerBoard);
    showPlacement(cpuAction, "cpu");
    table.classList.remove("is-settling");
    void table.offsetWidth;
    table.classList.add("is-settling");
    await pause(680);
    if (match !== matchVersion) return;

    const record = {
      id: `${state.matchId}.${state.majorRound}`,
      matchId: state.matchId,
      stageId: activeDealer.id,
      majorRound: state.majorRound,
      recordedAt: Date.now(),
      context: { ...context, cpuCards: [...context.cpuCards], playerCards: [...context.playerCards] },
      cpuAction,
      playerAction,
      cpuWins,
      playerWins,
    };
    history.saveRound(record);
    if (activeDealer.aiProfile === "mind_reader") strategy.learnCampaignRound(record);
    state.cpuMinorScore += cpuWins;
    state.playerMinorScore += playerWins;
    state.cpuMajorScore += Number(cpuWins > playerWins);
    state.playerMajorScore += Number(playerWins > cpuWins);
    const roundWinner = playerWins > cpuWins ? "player" : playerWins < cpuWins ? "cpu" : "tie";
    state.majorResults.push(roundWinner);
    state.cpuCards.splice(state.cpuCards.indexOf(cpuAction.card), 1);
    state.playerCards.splice(state.selectedCardIndex, 1);

    const winner = strategy.advancedMatchWinner(
      state.cpuMajorScore,
      state.playerMajorScore,
      state.majorRound,
      state.cpuMinorScore - state.playerMinorScore,
    );
    setPhase(winner === null ? "between" : "finished");
    renderMatch();
    renderMatchPoint();

    const placements =
      `你：${functionCardLabel(playerAction.card)}（${romanPositions[playerAction.position - 1]}）｜` +
      `${activeDealer.name}：${functionCardLabel(cpuAction.card)}（${romanPositions[cpuAction.position - 1]}）。`;

    let seal = seals[roundWinner];
    let title = {
      player: `你拿下第 ${state.majorRound} 大局`,
      cpu: `${activeDealer.name}拿下第 ${state.majorRound} 大局`,
      tie: `第 ${state.majorRound} 大局平手`,
    }[roundWinner];
    let detail = `${placements}本大局 ${playerWins} 比 ${cpuWins}。`;
    let nextActionMode = "nextRound";

    if (winner === null) {
      say(
        { player: "roundPlayer", cpu: "roundCpu", tie: "roundTie" }[roundWinner],
        { player: "annoyed", cpu: "smug", tie: "thinking" }[roundWinner],
        { player: "hit", cpu: "gloat", tie: "" }[roundWinner],
      );
      advanceButton.textContent = `開始第 ${state.majorRound + 1} 大局`;
      resultLobbyBtn.hidden = true;
    } else {
      const matchWinner = winner < 0 ? "player" : winner > 0 ? "cpu" : "tie";
      seal = seals[matchWinner];
      majorRoundEl.textContent = "對局結束";

      if (matchWinner === "player") {
        recordStageClear();
        const nextStage = nextDealerAfter(activeDealer);
        if (activeDealer.id === "rouge") {
          title = "STAGE 04 通關！⚠️ 不速之客踹門亂入——";
          advanceButton.textContent = "迎戰 EXTRA 亂入：潔絲塔";
        } else if (activeDealer.isExtraStage) {
          title = allStagesCleared() ? "五號館全五關制霸！" : "STAGE 05 通關！你擊退了亂入者";
          advanceButton.textContent = `再戰${activeDealer.name}`;
        } else if (nextStage) {
          title = `${activeDealer.stageLabel} 通關！解鎖「${nextStage.name}」`;
          advanceButton.textContent = `前往 ${nextStage.stageLabel}：${nextStage.name}`;
        }
        nextActionMode = nextStage ? "nextStage" : "rematch";
      } else if (matchWinner === "cpu") {
        title = `${activeDealer.name}守下這張牌桌`;
        advanceButton.textContent = "再戰一場";
        nextActionMode = "rematch";
      } else {
        title = "全場平手";
        advanceButton.textContent = "再戰一場";
        nextActionMode = "rematch";
      }

      detail = state.playerMajorScore === state.cpuMajorScore
        ? `${placements}大局 ${state.playerMajorScore}:${state.cpuMajorScore}，累計勝路 ${state.playerMinorScore}:${state.cpuMinorScore}。`
        : `${placements}最終大局比分 ${state.playerMajorScore} 比 ${state.cpuMajorScore}。`;

      say(
        { player: "matchPlayer", cpu: "matchCpu", tie: "matchTie" }[matchWinner],
        { player: "pleased", cpu: "smug", tie: "surprised" }[matchWinner],
        { player: "hit", cpu: "gloat", tie: "" }[matchWinner],
      );
      resultLobbyBtn.hidden = false;
    }

    advanceButton.dataset.action = nextActionMode;
    resultSeal.textContent = seal.glyph;
    resultSeal.dataset.tone = seal.tone;
    resultTitle.textContent = title;
    resultDetail.textContent = detail;
    statusEl.textContent = "";
    roundResult.hidden = false;
    arena.dataset.outcome = seal.tone;
    resultSeal.style.animation = "none";
    void resultSeal.offsetWidth;
    resultSeal.style.animation = "";
    if (fromKeyboard) advanceButton.focus();
  };

  const buildLanes = () => {
    lanesEl.replaceChildren();
    return cardValues.map((position) => {
      const lane = laneTemplate.content.firstElementChild.cloneNode(true);
      const view = {
        lane,
        cpuSlot: lane.querySelector(".played-card-opponent"),
        playerSlot: lane.querySelector(".played-card-player"),
        result: lane.querySelector(".lane-verdict"),
        cpuPlacement: lane.querySelector(".badge-opponent"),
        playerPlacement: lane.querySelector(".badge-player"),
        target: lane.querySelector(".position-target"),
      };
      lane.querySelector(".lane-index").textContent = romanPositions[position - 1];
      view.target.dataset.position = String(position);
      view.target.addEventListener("click", (event) => {
        if (state.phase !== "function") return;
        state.selectedPosition = position;
        updateFunctionSelection();
        if (event.detail === 0) {
          (state.selectedCardIndex === null ? functionHand.firstElementChild : resolveButton)?.focus();
        }
      });
      lanesEl.append(lane);
      return view;
    });
  };

  // Drag-and-drop onto green felt lanes
  lanesEl.addEventListener("dragover", (event) => {
    if (state.phase !== "number") return;
    event.preventDefault();
    const currentLane = laneViews[state.playerBoard.length]?.lane;
    currentLane?.classList.add("drop-hover");
  });

  lanesEl.addEventListener("dragleave", () => {
    laneViews.forEach(({ lane }) => lane.classList.remove("drop-hover"));
  });

  lanesEl.addEventListener("drop", (event) => {
    event.preventDefault();
    laneViews.forEach(({ lane }) => lane.classList.remove("drop-hover"));
    if (state.phase !== "number") return;
    const raw = Number(event.dataTransfer.getData("text/plain"));
    if (!Number.isInteger(raw) || !state.playerRemaining.includes(raw)) return;
    const btn = handEl.querySelector(`.hand-card[data-value="${raw}"]`);
    playCard(raw, btn, false);
  });

  const startMajorRound = () => {
    setPhase("number");
    state.cpuRemaining = [...cardValues];
    state.playerRemaining = [...cardValues];
    state.cpuBoard = [];
    state.playerBoard = [];
    state.roundLead = 0;
    state.mindReadLines = 0;
    state.selectedCardIndex = null;
    state.selectedPosition = null;
    lastCpuTally = -1;
    lastPlayerTally = -1;
    delete arena.dataset.outcome;
    table.classList.remove("is-settling");
    statusEl.textContent = `${activeDealer.name}已蓋牌，點擊或拖曳一張數字牌出牌`;
    handEl.hidden = false;
    functionControls.hidden = true;
    roundResult.hidden = true;
    laneViews = buildLanes();

    handEl.replaceChildren(...cardValues.map((value) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "hand-card";
      button.dataset.value = String(value);
      button.draggable = true;
      button.setAttribute("aria-label", `出黑桃 ${value}`);
      button.append(renderCard({ side: "player", value }));
      button.addEventListener("click", (event) => playCard(value, button, event.detail === 0));
      button.addEventListener("dragstart", (event) => {
        if (button.disabled || state.phase !== "number") {
          event.preventDefault();
          return;
        }
        button.classList.add("dragging");
        event.dataTransfer.setData("text/plain", String(value));
      });
      button.addEventListener("dragend", () => button.classList.remove("dragging"));
      return button;
    }));

    renderMatch();
    renderMatchPoint();
    renderLanes(state.cpuBoard, state.playerBoard);
    renderTally(state.cpuBoard, state.playerBoard);
    prepareOpponent();

    const side = matchPointSide();
    if (side === "final") say("tiebreak", "smug");
    else if (side === "player" || (side === "both" && activeDealer.cameoEvents?.playerMatchPoint)) {
      say("playerMatchPoint", "surprised");
    } else if (side === "cpu" || side === "both") say("dealerMatchPoint", "smug");
    else say("dealt", "thinking");
  };

  const resetMatch = () => {
    cancelPending();
    if (activeDealer.aiProfile === "mind_reader") {
      strategy.loadCampaignHistory(history.listRounds().filter(({ stageId }) => {
        const dealer = catalog.byId(stageId);
        return dealer && !dealer.isExtraStage;
      }));
    }
    state.matchId = window.crypto.randomUUID?.() ?? window.crypto.getRandomValues(new Uint32Array(4)).join("-");
    state.firedCameos = new Set();
    state.majorRound = 1;
    state.majorResults = [];
    state.cpuMajorScore = 0;
    state.playerMajorScore = 0;
    state.cpuMinorScore = 0;
    state.playerMinorScore = 0;
    state.cpuCards = [...initialFunctionCards];
    state.playerCards = [...initialFunctionCards];
    startMajorRound();
  };

  const enterStage = (dealerId, { showIntro = true } = {}) => {
    activeDealer = catalog.byId(dealerId) ?? catalog.defaultDealer;
    preloadDealerAssets(activeDealer);
    applyDealerTheme(activeDealer);
    lobby.hidden = true;
    arena.hidden = false;

    const url = new URL(window.location.href);
    url.searchParams.set("dealer", activeDealer.id);
    window.history.replaceState({}, "", url);

    resetMatch();
    if (showIntro) {
      if (!introDialog.open) introDialog.showModal();
    } else {
      sayIntro();
      handEl.querySelector("button:enabled")?.focus({ preventScroll: true });
    }
  };

  // ---- Event bindings ------------------------------------------------------

  freePlayToggle.addEventListener("click", () => {
    progress.freePlay = !progress.freePlay;
    saveProgress();
    renderLobby();
  });

  exportHistoryBtn.addEventListener("click", () => {
    const rounds = history.listRounds();
    if (!rounds.length) return;
    const file = new Blob([JSON.stringify({ schemaVersion: 1, rounds }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "one2five-campaign-history.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  resetProgressBtn.addEventListener("click", () => {
    progress.cleared = {};
    saveProgress();
    renderLobby();
  });

  backToLobbyBtn.addEventListener("click", openLobby);
  resultLobbyBtn.addEventListener("click", openLobby);
  $("cameo-close").addEventListener("click", dismissCameo);

  introStart.addEventListener("click", () => {
    if (introDialog.open) introDialog.close();
    sayIntro();
    handEl.querySelector("button:enabled")?.focus({ preventScroll: true });
  });

  introBack.addEventListener("click", () => {
    if (introDialog.open) introDialog.close();
    openLobby();
  });

  introDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    introStart.click();
  });

  resolveButton.addEventListener("click", settleMajorRound);

  advanceButton.addEventListener("click", (event) => {
    const mode = advanceButton.dataset.action;
    if (state.phase === "between" || mode === "nextRound") {
      state.majorRound += 1;
      startMajorRound();
      if (event.detail === 0) handEl.firstElementChild?.focus();
    } else if (mode === "nextStage") {
      const next = nextDealerAfter(activeDealer);
      if (next) enterStage(next.id, { showIntro: true });
      else openLobby();
    } else if (state.phase === "finished") {
      resetMatch();
      sayIntro();
      if (event.detail === 0) handEl.firstElementChild?.focus();
    }
  });

  catalog.list.filter(isStageVisible).forEach(preloadDealerAssets);

  // Deep links provide direct practice access regardless of lobby progress.
  const requested = new URLSearchParams(window.location.search).get("dealer");
  if (requested && catalog.byId(requested)) {
    enterStage(requested, { showIntro: true });
  } else {
    openLobby();
  }
})();
