(() => {
  const rules = window.GameRules;
  const dealerStrategy = window.DealerStrategy;
  const romanPositions = ["Ⅰ", "Ⅱ", "Ⅲ", "Ⅳ", "Ⅴ"];
  const cardFaceOptions = { aceAsNumber: true };
  const progress = window.ChallengeProgress;
  const FLIP_MS = 440;

  const strategy = window.ComputerStrategy;
  const playingCards = window.PlayingCards;
  const catalog = window.ChallengeDealers;
  const testRounds = new Map();
  const history = progress?.debug ? {
    saveRound: (record) => testRounds.set(record.id, record),
    listRounds: () => [...testRounds.values()],
  } : window.ChallengeHistory;

  const $ = (id) => document.getElementById(id);
  const statusEl = $("turn-status");

  if (!rules || !dealerStrategy || !strategy?.available || !playingCards || !catalog?.list?.length || !progress || !window.ChallengeLobby || !history) {
    if (statusEl) statusEl.textContent = "對戰系統未能載入，請重新整理。";
    return;
  }

  const { createPlayingCardImage, functionCardDetails, functionCardLabel, appendFunctionCardFace } = playingCards;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const pause = (ms, dialogue = false) => new Promise((resolve) => {
    setTimeout(resolve, debug?.skip || (reduceMotion.matches && !dialogue) ? 0 : ms);
  });

  // DOM references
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

  const openLobby = () => {
    cancelPending();
    if (introDialog.open) introDialog.close();
    arena.hidden = true;
    const url = new URL(window.location.href);
    url.searchParams.delete("dealer");
    url.searchParams.delete("phase");
    window.history.replaceState({}, "", url);
    lobby.show();
  };

  // ---- Dealer presentation & hidden-tail layer -----------------------------

  const cancelDealerLines = () => {
    pendingTimers.forEach(clearTimeout);
    pendingTimers.clear();
  };

  const cancelPending = () => {
    matchVersion += 1;
    debug?.cancelStep();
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

    $("table-felt-image").setAttribute("href", window.GameAssets.tableFelt);
    roomBg.src = dealer.room;
    dealerArt.src = dealer.portraits.neutral;
    $("hud-stage").textContent = progress.debug ? `DEBUG · ${dealer.stageNumber}` : dealer.stageLabel;
    $("hud-dealer-name").textContent = dealer.name;
    $("hud-diff").textContent = dealer.difficultyLabel;
    dealerStockLabel.textContent = dealer.awakened ? `${dealer.name}・已出牌` : `${dealer.name}功能卡`;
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
    $("intro-stage").textContent = `${progress.debug ? "DEBUG · " : ""}${dealer.stageLabel} · ${dealer.difficultyLabel}`;
    $("intro-name").textContent = dealer.name;
    $("intro-title").textContent = dealer.title;
    $("intro-line").textContent = dealer.tagline;
    $("intro-meta").textContent = `包廂：${dealer.roomName}｜進階規則，先贏兩大局通關`;
  };

  // ---- Diegetic board & scoreboard rendering -------------------------------

  const renderCard = ({ source, value }) => {
    const card = createPlayingCardImage(source, value, cardFaceOptions);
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

  const renderStock = (container, initial, remaining) => {
    const available = [...remaining];
    container.replaceChildren(...initial.map((card) => {
      const chip = document.createElement("span");
      const index = available.indexOf(card);
      const used = index < 0;
      if (!used) available.splice(index, 1);
      chip.className = "token-chip";
      chip.dataset.card = card;
      chip.dataset.used = String(used);
      chip.setAttribute("role", "listitem");
      chip.setAttribute("aria-label", `${functionCardLabel(card)}${used ? " 已使用" : " 可用"}`);
      chip.textContent = card;
      return chip;
    }));
  };

  // 永遠只畫一張牌背。紀錄來自實際出牌，與牌庫順序、庫存張數無關。
  const renderPlayed = () => {
    const back = document.createElement("span");
    back.className = "secret-back";
    back.textContent = "♠";
    back.setAttribute("role", "listitem");
    back.setAttribute("aria-label", "手牌隱藏");
    const played = state.played.map(({ card, effect, round }) => {
      const chip = document.createElement("span");
      chip.className = "played-token";
      chip.textContent = card;
      chip.dataset.effect = effect;
      chip.setAttribute("role", "listitem");
      chip.title = `第 ${round} 大局 ${effect === "discard" ? "撕毀" : "發動"} ${functionCardLabel(card)}`;
      chip.setAttribute("aria-label", chip.title);
      return chip;
    });
    opponentStock.replaceChildren(back, ...played);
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
    const { cpuWins: cpu, playerWins: player } = rules.countBoardResult(cpuBoard, playerBoard);
    animateFlipTile(opponentTallyEl, cpu, lastCpuTally);
    animateFlipTile(playerTallyEl, player, lastPlayerTally);
    lastCpuTally = cpu;
    lastPlayerTally = player;
  };

  const matchPointSide = () => {
    if (state.match.majorRound >= 4) return "final";
    const player = state.match.majorScore.player === 1;
    const cpu = state.match.majorScore.cpu === 1;
    if (player && cpu) return "both";
    if (player) return "player";
    if (cpu) return "cpu";
    return "";
  };

  const renderMatch = () => {
    majorRoundEl.textContent = state.match.majorRound === 4 ? "第 4 局加賽" : `第 ${state.match.majorRound} 大局`;
    const pipCount = Math.max(3, state.match.majorRound);
    majorPipsEl.replaceChildren(...Array.from({ length: pipCount }, (_, index) => {
      const pip = document.createElement("li");
      const result = state.majorResults[index];
      pip.className = "major-gem";
      if (result) {
        pip.dataset.result = result;
        pip.textContent = result === "player" ? "♠" : result === "cpu" ? "♦" : "–";
        pip.setAttribute("aria-label", `第 ${index + 1} 大局：${result === "player" ? "你贏" : result === "cpu" ? `${activeDealer.name}贏` : "平手"}`);
      } else {
        if (index === state.match.majorRound - 1 && state.phase !== "finished") {
          pip.setAttribute("aria-current", "step");
        }
        if (index === 3) pip.dataset.extra = "true";
        pip.setAttribute("aria-label", `第 ${index + 1} 大局：${index === state.match.majorRound - 1 ? "進行中" : "未開始"}`);
      }
      return pip;
    }));
    if (activeDealer.awakened) renderPlayed();
    else renderStock(opponentStock, state.match.deal.cpu.functions, state.match.cpuCards);
    renderStock(playerStock, state.match.deal.player.functions, state.match.playerCards);
    debug?.render(state.match);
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
    const asCard = (card, source) => typeof card === "number" ? { value: card, source } : card;
    const verdicts = verdictsFor(activeDealer.name);
    laneViews.forEach((view, index) => {
      const cpuCard = asCard(cpuBoard[index], "cpu");
      const playerCard = asCard(playerBoard[index], "player");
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

      const payoff = rules.roundPayoff(cpuCard.value, playerCard.value);
      const verdict = verdicts[payoff];
      view.cpuSlot.append(isJustPlayed ? renderFlip(cpuCard) : renderCard(cpuCard));
      view.playerSlot.append(renderCard(playerCard));
      renderVerdictBadge(view.result, verdict);
      view.lane.dataset.outcome = verdict.tone;
      if (payoff < 0) view.cpuSlot.classList.add("is-beaten");
      if (payoff > 0) view.playerSlot.classList.add("is-beaten");

      const baseCpu = settled?.cpuBoard ?? state.round.cpuBoard;
      const basePlayer = settled?.playerBoard ?? state.round.playerBoard;
      const changeClass = preview ? "is-changed-preview" : "is-changed";
      if ((preview || settled) && (cpuCard.source !== "cpu" || cpuCard.value !== baseCpu[index])) view.cpuSlot.classList.add(changeClass);
      if ((preview || settled) && (playerCard.source !== "player" || playerCard.value !== basePlayer[index])) view.playerSlot.classList.add(changeClass);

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
    majorRound: state.match.majorRound,
    firstJoker: activeDealer.algorithm === "rouge" && !progress.discoveries.firstJokerPlayed,
    cpuBoard: state.round.cpuBoard,
    playerBoard: state.round.playerBoard,
    cpuCards: state.match.cpuCards,
    playerCards: state.match.playerCards,
    cpuMajorScore: state.match.majorScore.cpu,
    playerMajorScore: state.match.majorScore.player,
    minorLead: state.match.minorScore.cpu - state.match.minorScore.player,
  });

  const prepareOpponent = () => {
    state.round.pendingNumber = state.opponent.chooseNumberCard({
      ...strategyContext(),
      cpuRemaining: state.round.cpuRemaining,
      playerRemaining: state.round.playerRemaining,
      scoreDiff: state.round.scoreDiff,
      roundIndex: state.round.playerBoard.length,
    });
  };

  const selectedFunction = () => ({
    card: state.match.playerCards[state.selectedCardIndex],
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
      ? rules.resolveDisplayBoard(state.round, {}, selection)
      : { cpuBoard: state.round.cpuBoard, playerBoard: state.round.playerBoard };
    renderLanes(preview.cpuBoard, preview.playerBoard, { preview: ready, justPlayed });
    renderTally(preview.cpuBoard, preview.playerBoard);

    laneViews.forEach((view, index) => {
      view.target.setAttribute("aria-pressed", String(index + 1 === selection.position));
    });

    resolveButton.disabled = !ready;
    resolveButton.textContent = selection.card ? `發動 ${functionCardLabel(selection.card)}` : "發動功能卡";

    if (ready) {
      const { cpuWins: cpu, playerWins: player } = rules.countBoardResult(preview.cpuBoard, preview.playerBoard);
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
    const decision = state.opponent.chooseFunctionAction({ ...context, inspect: debug?.inspect });
    state.pendingFunction = rules.asActions(decision).map((move) => ({ effect: "activate", ...move }));
    if (!rules.validActions(state.pendingFunction, state.match.cpuCards, state.match.functionPlay)) {
      throw new RangeError("關主選擇了無效的功能牌");
    }
    if (debug) state.pendingFunction = debug.lockDecision(state.pendingFunction, state.match);
    sayLater(FLIP_MS + 620, "functionPhase", "thinking");
    renderMatchPoint();
    handEl.hidden = true;
    functionControls.hidden = false;

    laneViews.forEach((view, index) => {
      view.target.hidden = false;
      view.target.setAttribute("aria-label", `把功能卡放在第 ${index + 1} 路`);
    });

    functionHand.replaceChildren(...state.match.playerCards.map((card, index) => {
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
    if (state.phase !== "number") return;
    const turn = rules.playNumber(state.round, value);
    if (!turn) return;
    const { index, cpuValue, payoff } = turn;
    if (button) {
      button.disabled = true;
      button.draggable = false;
      button.setAttribute("aria-label", `${value} 已出牌`);
    }

    const verdicts = verdictsFor(activeDealer.name);
    const outcome = `你出 ${value} 對 ${activeDealer.name} ${cpuValue}，${verdicts[payoff].sentence}`;
    const isUpset = payoff < 0 && value < cpuValue;

    if (payoff > 0) {
      const mindRead = state.mindReadLines < 2 && state.opponent.readingPlayer?.();
      if (mindRead) state.mindReadLines += 1;
      sayLater(FLIP_MS, mindRead ? "mindRead" : "cpuLane", "smug", "gloat");
    } else if (isUpset) {
      sayLater(FLIP_MS, "upsetLoss", "surprised", "hit");
    } else if (payoff < 0) {
      sayLater(FLIP_MS, "playerLane", "annoyed", "hit");
    } else {
      sayLater(FLIP_MS, "tieLane", "surprised");
    }

    if (!state.round.playerRemaining.length) {
      beginFunctionPhase(fromKeyboard, index);
      statusEl.textContent = `${outcome}。${statusEl.textContent}`;
      return;
    }

    renderLanes(state.round.cpuBoard, state.round.playerBoard, { justPlayed: index });
    renderTally(state.round.cpuBoard, state.round.playerBoard);
    statusEl.textContent = `${outcome}。${activeDealer.name}已蓋下一張牌`;
    prepareOpponent();
    if (fromKeyboard) handEl.querySelector("button:enabled")?.focus();
  };

  const showPlacement = (action, side) => {
    const view = laneViews[action.position - 1];
    const marker = side === "cpu" ? view.cpuPlacement : view.playerPlacement;
    const label = action.order && state.pendingFunction.length > 1 ? `${action.order}·${action.card}` : action.card;
    marker.textContent = marker.hidden ? label : `${marker.textContent} ${label}`;
    marker.hidden = false;
  };

  const moveLabel = (move) => move.effect === "discard"
    ? "撕毀 JK" : move.card === "JK" ? "JK" : `${move.card}（${romanPositions[move.position - 1]}）`;
  const effectLabel = (event) => {
    const who = event.side === "player" ? "你" : activeDealer.name;
    const order = state.pendingFunction.length > 1 && event.order ? ` #${event.order}` : "";
    return `${who}${order} ${moveLabel(event)}`;
  };

  const revealCards = async (actions, playerAction, version) => {
    const seen = progress.discoveries;
    const special = activeDealer.algorithm;
    const dialogue = special === "rouge" || special === "jesta";
    const cue = async (card, verb, line, ms, visual = "") => {
      if (version !== matchVersion) return false;
      const quote = line ? pickLine(line) : "";
      const label = functionCardLabel(card);
      $("cutin-card").textContent = label;
      $("cutin-verb").textContent = verb;
      $("cutin-line").textContent = quote;
      statusEl.textContent = `${activeDealer.name}${verb} ${label}　${quote}`;
      cutin.dataset.visual = visual;
      cutin.hidden = false;
      setMood("smug");
      await pause(ms, dialogue);
      return version === matchVersion;
    };
    const first = actions[0];
    if (special === "rouge") {
      const repeat = seen.firstJokerPlayed && !seen.repeatJokerSeen;
      const tear = first.effect === "discard";
      const debut = tear && !seen.firstTearSeen;
      // 發動與棄演從相同的舉牌動作開始，第二張與首次撕牌合併為一段。
      if (!await cue("JK", "翻開", repeat && !debut ? "repeat" : null, repeat && !debut ? 1450 : 600, "hold")) return;
      if (repeat && !debut) progress.discover("repeatJokerSeen");
      if (debut) {
        if (!await cue("JK", "拿起", "firstTear", 1750, "hold")) return;
        if (!await cue("JK", "撕毀", "tearing", 1700, "tear")) return;
        if (!await cue("JK", "撕毀", "afterTear", 1450, "torn")) return;
        progress.discover("firstTearSeen", ...(repeat ? ["repeatJokerSeen"] : []));
      } else if (tear) {
        if (!await cue("JK", "撕毀", playerAction.card === "JK" ? "refused" : "discard", 1350, "tear")) return;
      } else {
        const line = !seen.firstJokerPlayed ? "firstFlip" : state.lastTear ? "flipAgain" : "flip";
        if (!await cue("JK", "發動", line, 1100, "flip")) return;
      }
      state.lastTear = tear;
    } else if (special === "jesta") {
      const debut = !seen.firstDoubleSeen;
      if (actions.length === 1) {
        if (!await cue(first.card, "翻開", debut ? "single" : "tease", 1150)) return;
      } else {
        if (!await cue(first.card, debut ? "翻開" : "①", debut ? "single" : "cutin", debut ? 1050 : 720)) return;
        if (debut && !await cue(first.card, "①", "surprise", 1300)) return;
        if (debut && !await cue(first.card, "①", "double", 950)) return;
        if (!await cue(actions[1].card, "②", debut ? "double" : "encore", debut ? 900 : 720, "second")) return;
        if (debut) progress.discover("firstDoubleSeen");
      }
    } else {
      if (!await cue(first.card, "翻開", "cutin", 1150)) return;
      if (first.card === "JK") queueCameo("jokerCutin");
    }
    cutin.hidden = true;
  };

  const settleMajorRound = async (event) => {
    const playerAction = selectedFunction();
    if (state.phase !== "function" || !playerAction.card || !playerAction.position) return;
    const fromKeyboard = event.detail === 0;
    const match = matchVersion;
    const cpuActions = state.pendingFunction;
    const context = strategyContext();
    const before = { cpuBoard: state.round.cpuBoard, playerBoard: state.round.playerBoard };
    const after = rules.resolveDisplayBoard(state.round, cpuActions, playerAction);
    setPhase("settling");
    cancelDealerLines();
    functionControls.hidden = true;
    laneViews.forEach((view) => { view.target.hidden = true; });
    // 先移除玩家單卡預演，再依真正的順位移動牌。
    renderLanes(before.cpuBoard, before.playerBoard);
    renderTally(before.cpuBoard, before.playerBoard);
    statusEl.textContent = `你選擇 ${moveLabel(playerAction)}，等待${activeDealer.name}翻牌…`;
    await pause(350);
    if (match !== matchVersion) return;
    await revealCards(cpuActions, playerAction, match);
    if (match !== matchVersion) return;

    const order = after.events.map(effectLabel).join(" → ");
    debug?.showOrder(order);
    for (const [i, step] of after.steps.entries()) {
      if (debug?.stepping) await debug.waitForStep();
      if (match !== matchVersion) return;
      statusEl.textContent = `結算 ${i + 1}/${after.steps.length}　${effectLabel(step.event)}`;
      renderLanes(step.cpuBoard, step.playerBoard, { settled: before });
      renderTally(step.cpuBoard, step.playerBoard);
      showPlacement(step.event, step.event.side);
      table.classList.remove("is-settling");
      void table.offsetWidth;
      table.classList.add("is-settling");
      await pause(590);
      if (match !== matchVersion) return;
      if (step.event.side === "cpu" && context.firstJoker) progress.discover("firstJokerPlayed");
    }

    const { cpuWins, playerWins, roundWinner, winner } = rules.finishMajorRound(
      state.match, after, cpuActions, playerAction,
    );
    state.played.push(...cpuActions.map((action) => ({ ...action, round: state.match.majorRound })));
    const record = {
      id: `${state.matchId}.${state.match.majorRound}`,
      matchId: state.matchId,
      stageId: activeDealer.id,
      stagePhase: activeDealer.awakened ? 2 : 1,
      majorRound: state.match.majorRound,
      recordedAt: Date.now(),
      deal: state.match.deal,
      context: { ...context, useCampaignHistory: Boolean(state.opponent.useCampaignHistory) },
      cpuActions,
      events: after.events,
      playerAction,
      cpuWins,
      playerWins,
    };
    history.saveRound(record);
    state.opponent.observe?.(record);
    state.majorResults.push(roundWinner);
    setPhase(winner === null ? "between" : "finished");
    renderMatch();
    renderMatchPoint();

    const placements = `你：${moveLabel(playerAction)}｜${activeDealer.name}：${cpuActions.map(moveLabel).join("、")}。`;

    let seal = seals[roundWinner];
    let title = {
      player: `你拿下第 ${state.match.majorRound} 大局`,
      cpu: `${activeDealer.name}拿下第 ${state.match.majorRound} 大局`,
      tie: `第 ${state.match.majorRound} 大局平手`,
    }[roundWinner];
    let detail = `${placements}本大局 ${playerWins} 比 ${cpuWins}。`;
    let nextActionMode = "nextRound";

    if (winner === null) {
      say(
        { player: "roundPlayer", cpu: "roundCpu", tie: "roundTie" }[roundWinner],
        { player: "annoyed", cpu: "smug", tie: "thinking" }[roundWinner],
        { player: "hit", cpu: "gloat", tie: "" }[roundWinner],
      );
      advanceButton.textContent = `開始第 ${state.match.majorRound + 1} 大局`;
      resultLobbyBtn.hidden = true;
    } else {
      const matchWinner = winner < 0 ? "player" : winner > 0 ? "cpu" : "tie";
      seal = seals[matchWinner];
      majorRoundEl.textContent = "對局結束";

      if (matchWinner === "player") {
        progress.recordWin(activeDealer.id, state.match.majorScore, activeDealer.awakened);
        const nextStage = activeDealer.awakened ? null : catalog.nextAfter(activeDealer);
        if (activeDealer.awakened) {
          title = `覺醒通關！你擊敗了${activeDealer.name}`;
          advanceButton.textContent = "再戰覺醒";
        } else if (nextStage?.isExtraStage) {
          title = `${activeDealer.stageLabel} 通關！⚠️ 不速之客踹門亂入——`;
          advanceButton.textContent = `迎戰 EXTRA 亂入：${nextStage.name}`;
        } else if (activeDealer.isExtraStage) {
          title = progress.allCleared(catalog.list) ? "五號館全五關制霸！" : `${activeDealer.stageLabel} 通關！你擊退了亂入者`;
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

      detail = state.match.majorScore.player === state.match.majorScore.cpu
        ? `${placements}大局 ${state.match.majorScore.player}:${state.match.majorScore.cpu}，累計勝路 ${state.match.minorScore.player}:${state.match.minorScore.cpu}。`
        : `${placements}最終大局比分 ${state.match.majorScore.player} 比 ${state.match.majorScore.cpu}。`;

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
    statusEl.textContent = cpuActions.length > 1 ? `觸發順序　${order}` : "";
    roundResult.hidden = false;
    arena.dataset.outcome = seal.tone;
    resultSeal.style.animation = "none";
    void resultSeal.offsetWidth;
    resultSeal.style.animation = "";
    if (fromKeyboard) advanceButton.focus();
  };

  const buildLanes = () => {
    lanesEl.replaceChildren();
    return romanPositions.map((label, index) => {
      const position = index + 1;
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
      lane.querySelector(".lane-index").textContent = label;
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
    const currentLane = laneViews[state.round.playerBoard.length]?.lane;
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
    if (!Number.isInteger(raw) || !state.round.playerRemaining.includes(raw)) return;
    const selector = `.hand-card:enabled[data-value="${raw}"]`;
    const btn = handEl.querySelector(selector + ".dragging") ?? handEl.querySelector(selector);
    playCard(raw, btn, false);
  });

  const startMajorRound = () => {
    debug?.beginRound(state.match);
    setPhase("number");
    state.round = rules.createNumberRound(state.match.deal);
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

    handEl.replaceChildren(...state.round.playerRemaining.map((value) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "hand-card";
      button.dataset.value = String(value);
      button.draggable = true;
      button.setAttribute("aria-label", `出黑桃 ${value}`);
      button.append(renderCard({ source: "player", value }));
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
    renderLanes(state.round.cpuBoard, state.round.playerBoard);
    renderTally(state.round.cpuBoard, state.round.playerBoard);
    prepareOpponent();

    const side = matchPointSide();
    if (side === "final") say("tiebreak", "smug");
    else if (side === "player" || (side === "both" && activeDealer.cameoEvents?.playerMatchPoint)) {
      say("playerMatchPoint", "surprised");
    } else if (side === "cpu" || side === "both") say("dealerMatchPoint", "smug");
    else say("dealt", "thinking");
  };

  const resetMatch = (scenario) => {
    cancelPending();
    state.matchId = window.crypto.randomUUID?.() ?? window.crypto.getRandomValues(new Uint32Array(4)).join("-");
    state.firedCameos = new Set();
    state.match = rules.createMatch(activeDealer.deck, activeDealer.functionPlay);
    state.opponent = dealerStrategy.create(activeDealer, state.match.deal, history);
    state.majorResults = [];
    state.played = [];
    state.lastTear = false;
    if (scenario && debug) debug.prepare(state, scenario);
    startMajorRound();
  };

  const enterStage = (dealerId, { showIntro = true, awakened = false } = {}) => {
    const dealer = catalog.byId(dealerId) ?? catalog.defaultDealer;
    if (awakened && !["ready", "cleared"].includes(progress.phase2Status(catalog.list, dealerId))) return;
    activeDealer = awakened ? catalog.awaken(dealer) : dealer;
    debug?.select(activeDealer);
    introDialog.classList.toggle("is-awakening", awakened);
    introStart.textContent = awakened ? "重新發牌" : "入座開局";
    preloadDealerAssets(activeDealer);
    applyDealerTheme(activeDealer);
    lobby.hide();
    arena.hidden = false;

    const url = new URL(window.location.href);
    url.searchParams.set("dealer", activeDealer.id);
    if (progress.debug && awakened) url.searchParams.set("phase", "2");
    else url.searchParams.delete("phase");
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

  const lobby = window.ChallengeLobby.create({ dealers: catalog.list, progress, history, enterStage });
  const debug = progress.debug ? window.ChallengeDebug.create({ catalog, progress, enterStage, resetMatch }) : null;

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
    if (state.phase === "between") {
      state.match.majorRound += 1;
      startMajorRound();
      if (event.detail === 0) handEl.firstElementChild?.focus();
    } else if (state.phase === "finished" && mode === "nextStage") {
      const next = catalog.nextAfter(activeDealer);
      if (next) enterStage(next.id, { showIntro: true });
      else openLobby();
    } else if (state.phase === "finished") {
      resetMatch();
      sayIntro();
      if (event.detail === 0) handEl.firstElementChild?.focus();
    }
  });

  // Deep links provide direct practice access regardless of lobby progress.
  const params = new URLSearchParams(window.location.search);
  const requested = catalog.byId(params.get("dealer"));
  const awakened = progress.debug && params.get("phase") === "2";
  if (requested && (!awakened || requested.phase2?.enabled)) {
    enterStage(requested.id, { awakened });
  } else {
    openLobby();
  }
})();
