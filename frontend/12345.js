const rules = window.GameRules;
const { numberCards: PLAYER_CARD_VALUES, functionCards: CARD_LABELS, cardValue, countBoardResult } = rules;
const TOTAL_ROUNDS = PLAYER_CARD_VALUES.length;
const MODE = {
  BASIC: "basic",
  ADVANCED: "advanced",
};
const DIFFICULTY = {
  BEGINNER: "beginner",
  INTERMEDIATE: "intermediate",
  EXPERT: "expert",
};
const DIFFICULTY_STORAGE_KEY = "one2five.difficulty.v1";
// Lets the last card finish revealing before the result banner appears.
const RESULT_REVEAL_DELAY = 650;

const loadDifficulty = () => {
  try {
    const stored = window.localStorage.getItem(DIFFICULTY_STORAGE_KEY);
    return Object.values(DIFFICULTY).includes(stored) ? stored : DIFFICULTY.INTERMEDIATE;
  } catch (_error) {
    return DIFFICULTY.INTERMEDIATE;
  }
};

const state = {
  mode: MODE.BASIC,
  difficulty: loadDifficulty(),
  round: rules.createNumberRound(),
  scoreboard: {
    cpu: { win: 0, lose: 0, draw: 0 },
    player: { win: 0, lose: 0, draw: 0 },
  },
  match: rules.createMatch(),
  advanced: {
    selectedCard: null,
    selectedPos: null,
    modalOpen: false,
    awaitingNext: false,
    matchFinished: false,
    pendingCpuAction: null,
  },
};

let pendingMatchChange = null;

const gameShell = document.getElementById("game-shell");
const cpuArea = document.getElementById("cpu-area");
const playerArea = document.getElementById("player-area");
const cpuFuncRow = document.getElementById("cpu-func-row");
const playerFuncRow = document.getElementById("player-func-row");
const advancedBoardTools = document.getElementById("advanced-board-tools");
const roundOutcomeRow = document.getElementById("round-outcome-row");
const playerHand = document.getElementById("player-hand");
const roundTableBody = document.querySelector("#round-table tbody");
const finalResult = document.getElementById("final-result");
const hint = document.getElementById("hint");
const gameTitle = document.getElementById("game-title");
const gameSubtitle = document.getElementById("game-subtitle");
const rulesList = document.getElementById("rules-list");
const modeNote = document.getElementById("mode-note");
const roundProgress = document.getElementById("round-progress");
const resolutionPill = document.getElementById("resolution-pill");

const advancedControls = document.getElementById("advanced-controls");
const advancedIntro = document.getElementById("advanced-intro");
const advancedStatus = document.getElementById("advanced-status");
const cardsLeft = document.getElementById("cards-left");
const majorRoundPill = document.getElementById("major-round-pill");
const majorScorePill = document.getElementById("major-score-pill");
const minorScorePill = document.getElementById("minor-score-pill");
const openAdvancedModalBtn = document.getElementById("open-advanced-modal-btn");
const funcPlacementSummary = document.getElementById("func-placement-summary");
const resolveAdvancedBtn = document.getElementById("resolve-advanced-btn");
const nextMajorBtn = document.getElementById("next-major-btn");
const effectPanel = document.getElementById("effect-panel");
const effectLog = document.getElementById("effect-log");
const beforeCpu = document.getElementById("before-cpu");
const beforePlayer = document.getElementById("before-player");
const afterCpu = document.getElementById("after-cpu");
const afterPlayer = document.getElementById("after-player");

const advancedModal = document.getElementById("advanced-modal");
const closeAdvancedModalBtn = document.getElementById("close-advanced-modal-btn");
const advancedModalIntro = document.getElementById("advanced-modal-intro");
const modalPlayerFuncHand = document.getElementById("modal-player-func-hand");
const modalPlayerFuncTargets = document.getElementById("modal-player-func-targets");
const modalFuncPlacementSummary = document.getElementById("modal-func-placement-summary");
const modalCurrentBoard = document.getElementById("modal-current-board");
const modalCurrentScore = document.getElementById("modal-current-score");
const modalPreviewPanel = document.getElementById("modal-preview-panel");
const modalPreviewBoard = document.getElementById("modal-preview-board");
const modalPreviewScore = document.getElementById("modal-preview-score");
const modalPreviewNote = document.getElementById("modal-preview-note");
const modalCpuCardsLeft = document.getElementById("modal-cpu-cards-left");
const modalPlayerCardsLeft = document.getElementById("modal-player-cards-left");
const drawerScrim = document.getElementById("drawer-scrim");
const mobileInfoButtons = [...document.querySelectorAll("[data-panel-target]")];

const modeBasicBtn = document.getElementById("mode-basic");
const modeAdvancedBtn = document.getElementById("mode-advanced");
const restartBtn = document.getElementById("restart-btn");
const difficultyButtons = [...document.querySelectorAll("[data-difficulty]")];
const difficultyConfirmDialog = document.getElementById("difficulty-confirm-dialog");
const difficultyConfirmTitle = document.getElementById("difficulty-confirm-title");
const difficultyConfirmCopy = document.getElementById("difficulty-confirm-copy");
const cancelDifficultyBtn = document.getElementById("cancel-difficulty-btn");
const confirmDifficultyBtn = document.getElementById("confirm-difficulty-btn");
const clearObservationsBtn = document.getElementById("clear-observations-btn");
const observationStatus = document.getElementById("observation-status");

const resultBanner = document.getElementById("result-banner");
const resultKicker = document.getElementById("result-kicker");
const resultTitle = document.getElementById("result-title");
const resultDetail = document.getElementById("result-detail");
const resultScorePlayer = document.getElementById("result-score-player");
const resultScoreCpu = document.getElementById("result-score-cpu");
const playAgainBtn = document.getElementById("play-again-btn");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let celebrationTimer = null;
let modalTimer = null;

const infoPanels = [...document.querySelectorAll(".info-panel")];
const stackedInfoPanels = window.matchMedia("(max-width: 1100px)");
const {
  cardAccessibleName,
  createPlayingCardImage,
  functionCardDetails,
  functionCardLabel: cardText,
  appendFunctionCardFace,
} = window.PlayingCards;
const cardSource = (card, fallbackSource) =>
  typeof card === "object" && card !== null && card.source ? card.source : fallbackSource;
const renderCardIntoSlot = (slot, side, card) => {
  const value = cardValue(card);
  const source = cardSource(card, side);
  const hasCard = value !== undefined;
  const effects = (card?.effects ?? []).map((effect) => `${cardText(effect)}交換`);
  slot.replaceChildren();
  slot.classList.toggle("filled", hasCard);
  slot.classList.toggle("foreign-card", hasCard && source !== side);
  slot.classList.toggle("has-effects", effects.length > 0);
  slot.dataset.source = hasCard ? source : "";
  if (!hasCard) return;

  slot.appendChild(createPlayingCardImage(source, value));
  if (effects.length > 0) {
    const stack = document.createElement("span");
    stack.className = "card-effect-stack";
    stack.setAttribute("aria-label", `效果執行順序：${effects.join("、")}`);
    effects.forEach((effect, index) => {
      const badge = document.createElement("span");
      badge.className = "card-effect-badge";
      badge.textContent = effect.replace("交換", "⇄");
      badge.title = `第 ${index + 1} 個效果：${effect}`;
      stack.appendChild(badge);
    });
    slot.appendChild(stack);
  }
};

const compareCards = (cpu, player) => {
  const payoff = rules.roundPayoff(cardValue(cpu), cardValue(player));
  return payoff > 0 ? "LOSE" : payoff < 0 ? "WIN" : "DRAW";
};

const strategyAvailable = () => window.ComputerStrategy?.available === true;
const randomChoice = (list) => list[Math.floor(Math.random() * list.length)];

const difficultyLabel = (difficulty = state.difficulty) => ({
  [DIFFICULTY.BEGINNER]: "輕鬆",
  [DIFFICULTY.INTERMEDIATE]: "標準",
  [DIFFICULTY.EXPERT]: "挑戰",
})[difficulty];

const updateObservationStatus = () => {
  if (!observationStatus) return;
  if (!strategyAvailable()) {
    observationStatus.textContent = "策略檔未載入，目前使用隨機出牌。";
    return;
  }
  const summary = window.ComputerStrategy.getObservationSummary();
  const total = summary.basic + summary.advanced;
  observationStatus.textContent = total === 0
    ? "尚未累積完整對局。"
    : `已觀察普通 ${summary.basic} 局、進階 ${summary.advanced} 大局；資料只留在此瀏覽器。`;
};

const strategyContext = () => ({
  cpuBoard: state.round.cpuBoard,
  playerBoard: state.round.playerBoard,
  cpuCards: state.match.cpuCards,
  playerCards: state.match.playerCards,
  cpuMajorScore: state.match.majorScore.cpu,
  playerMajorScore: state.match.majorScore.player,
  minorLead: state.match.minorScore.cpu - state.match.minorScore.player,
  difficulty: state.difficulty,
  mode: state.mode,
});

const prepareComputerNumberCard = () => {
  if (state.round.cpuRemaining.length === 0 || state.round.playerRemaining.length === 0) {
    state.round.pendingNumber = null;
    return;
  }
  const strategicCard = strategyAvailable()
    ? window.ComputerStrategy.chooseNumberCard({
        cpuRemaining: state.round.cpuRemaining,
        playerRemaining: state.round.playerRemaining,
        scoreDiff: state.round.scoreDiff,
        roundIndex: state.round.playerBoard.length,
        ...strategyContext(),
      })
    : null;
  state.round.pendingNumber = state.round.cpuRemaining.includes(strategicCard)
    ? strategicCard
    : randomChoice(state.round.cpuRemaining);
};

const prepareComputerFunctionAction = () => {
  if (state.mode !== MODE.ADVANCED || state.match.cpuCards.length === 0) {
    state.advanced.pendingCpuAction = null;
    return;
  }
  const strategicAction = strategyAvailable()
    ? window.ComputerStrategy.chooseFunctionAction(strategyContext())
    : null;
  const isLegal = strategicAction
    && state.match.cpuCards.includes(strategicAction.card)
    && Number.isInteger(strategicAction.position)
    && strategicAction.position >= 1
    && strategicAction.position <= TOTAL_ROUNDS;
  state.advanced.pendingCpuAction = isLegal
    ? strategicAction
    : { card: randomChoice(state.match.cpuCards), position: Math.floor(Math.random() * TOTAL_ROUNDS) + 1 };
};

const resultLabel = (result) => {
  if (result === "WIN") return "勝";
  if (result === "LOSE") return "負";
  return "和";
};

const isAdvancedResolutionVisible = () =>
  state.mode === MODE.ADVANCED && state.round.playerBoard.length === TOTAL_ROUNDS;

const isAdvancedRoundSettled = () =>
  isAdvancedResolutionVisible() && (state.advanced.awaitingNext || state.advanced.matchFinished);

const isInteractionLocked = () =>
  state.mode === MODE.ADVANCED && (state.advanced.awaitingNext || state.advanced.matchFinished);

const clearAdvancedSelection = () => {
  state.advanced.selectedCard = null;
  state.advanced.selectedPos = null;
};

const openAdvancedModal = () => {
  if (!isAdvancedResolutionVisible() || isAdvancedRoundSettled()) return;
  state.advanced.modalOpen = true;
};

const closeAdvancedModal = (restoreFocus = false) => {
  state.advanced.modalOpen = false;
  if (advancedModal.open) advancedModal.close();
  if (restoreFocus) openAdvancedModalBtn.focus();
};

const createSlot = (className = "slot") => {
  const slot = document.createElement("div");
  slot.className = className;
  return slot;
};

const buildSlots = () => {
  cpuArea.innerHTML = "";
  playerArea.innerHTML = "";
  for (let i = 0; i < TOTAL_ROUNDS; i += 1) {
    const cpuSlot = createSlot();
    const playerSlot = createSlot();
    cpuSlot.dataset.position = String(i + 1);
    playerSlot.dataset.position = String(i + 1);
    cpuArea.appendChild(cpuSlot);
    playerArea.appendChild(playerSlot);
  }
};

const buildFunctionRow = () => {
  cpuFuncRow.innerHTML = "";
  playerFuncRow.innerHTML = "";
  for (let i = 0; i < TOTAL_ROUNDS; i += 1) {
    cpuFuncRow.appendChild(createSlot("func-slot"));
    playerFuncRow.appendChild(createSlot("func-slot"));
  }
};

const clearFunctionPlacement = () => {
  buildFunctionRow();
};

const renderFunctionPlacement = (cpuCard, cpuPos, playerCard, playerPos) => {
  clearFunctionPlacement();
  const cpuSlots = cpuFuncRow.querySelectorAll(".func-slot");
  const playerSlots = playerFuncRow.querySelectorAll(".func-slot");
  cpuSlots[cpuPos - 1].textContent = cardText(cpuCard);
  cpuSlots[cpuPos - 1].classList.add("active");
  playerSlots[playerPos - 1].textContent = cardText(playerCard);
  playerSlots[playerPos - 1].classList.add("active");
};

const renderBoardToArea = (cpuBoard, playerBoard) => {
  const cpuSlots = cpuArea.querySelectorAll(".slot");
  const playerSlots = playerArea.querySelectorAll(".slot");

  for (let i = 0; i < TOTAL_ROUNDS; i += 1) {
    const cpuValue = cpuBoard[i];
    const playerValue = playerBoard[i];

    renderCardIntoSlot(cpuSlots[i], "cpu", cpuValue);
    renderCardIntoSlot(playerSlots[i], "player", playerValue);
  }
};

// freshIndex marks the lane that was just played so its verdict waits for the flip.
const renderOutcomeRow = (cpuBoard, playerBoard, freshIndex = -1) => {
  const cpuSlots = cpuArea.querySelectorAll(".slot");
  const playerSlots = playerArea.querySelectorAll(".slot");
  roundOutcomeRow.innerHTML = "";

  for (let i = 0; i < TOTAL_ROUNDS; i += 1) {
    const chip = document.createElement("div");
    const index = document.createElement("span");
    const text = document.createElement("span");

    chip.className = "outcome-chip";
    index.className = "outcome-index";
    text.className = "outcome-text";
    index.textContent = `位置 ${i + 1}`;

    let result = null;
    if (playerBoard[i] !== undefined && cpuBoard[i] !== undefined) {
      result = compareCards(cpuBoard[i], playerBoard[i]);
      text.textContent = resultLabel(result);
      chip.classList.add(result.toLowerCase());
      chip.classList.toggle("fresh", i === freshIndex);
    } else {
      text.textContent = "待定";
      chip.classList.add("waiting");
    }

    // The winning card steps forward and the losing card dims.
    [[cpuSlots[i], "LOSE"], [playerSlots[i], "WIN"]].forEach(([slot, winsOn]) => {
      if (!slot) return;
      slot.classList.toggle("lane-fresh", i === freshIndex);
      slot.classList.toggle("lane-win", result === winsOn);
      slot.classList.toggle("lane-lose", result !== null && result !== "DRAW" && result !== winsOn);
    });

    chip.append(index, text);
    roundOutcomeRow.appendChild(chip);
  }
};

const createMiniCardChip = (card, fallbackSource) => {
  const chip = document.createElement("span");
  const value = cardValue(card);
  const source = cardSource(card, fallbackSource);
  const suit = document.createElement("span");
  const rank = document.createElement("span");

  chip.className = `mini-chip source-${source}`;
  suit.className = "mini-chip-suit";
  rank.className = "mini-chip-rank";
  suit.textContent = source === "player" ? "♠" : "♦";
  rank.textContent = value === 1 ? "A" : String(value);
  chip.title = cardAccessibleName(source, value);
  chip.append(suit, rank);
  return chip;
};

const renderMiniRow = (el, arr, fallbackSource) => {
  el.innerHTML = "";
  arr.forEach((card) => {
    el.appendChild(createMiniCardChip(card, fallbackSource));
  });
};

const clearEffectPanel = () => {
  effectLog.innerHTML = "<li>尚未執行功能卡效果。</li>";
  [beforeCpu, beforePlayer, afterCpu, afterPlayer].forEach((el) => {
    el.innerHTML = "";
  });
};

const renderEffectPanel = ({ logs, beforeCpuBoard, beforePlayerBoard, afterCpuBoard, afterPlayerBoard }) => {
  effectLog.innerHTML = "";
  logs.forEach((msg) => {
    const li = document.createElement("li");
    li.textContent = msg;
    effectLog.appendChild(li);
  });
  renderMiniRow(beforeCpu, beforeCpuBoard, "cpu");
  renderMiniRow(beforePlayer, beforePlayerBoard, "player");
  renderMiniRow(afterCpu, afterCpuBoard, "cpu");
  renderMiniRow(afterPlayer, afterPlayerBoard, "player");
};

const createLanePreviewCard = (card, fallbackSource) => {
  const slot = document.createElement("div");
  slot.className = `lane-preview-card ${fallbackSource}`;

  if (card === undefined) {
    slot.classList.add("empty");
    slot.textContent = "–";
    return slot;
  }

  const source = cardSource(card, fallbackSource);
  const image = createPlayingCardImage(source, cardValue(card));
  image.setAttribute("aria-hidden", "true");
  slot.classList.add(`source-${source}`);
  slot.appendChild(image);
  return slot;
};

const renderLanePreview = (el, cpuBoard, playerBoard) => {
  el.innerHTML = "";

  for (let i = 0; i < TOTAL_ROUNDS; i += 1) {
    const lane = document.createElement("article");
    const index = document.createElement("span");
    const outcome = document.createElement("span");
    const cpuCard = cpuBoard[i];
    const playerCard = playerBoard[i];
    const complete = cpuCard !== undefined && playerCard !== undefined;

    lane.className = "lane-preview";
    index.className = "lane-preview-index";
    outcome.className = "lane-preview-outcome";
    index.textContent = `第 ${i + 1} 局`;

    if (complete) {
      const result = compareCards(cpuCard, playerCard);
      const label = resultLabel(result);
      const cpuName = cardAccessibleName(cardSource(cpuCard, "cpu"), cardValue(cpuCard));
      const playerName = cardAccessibleName(cardSource(playerCard, "player"), cardValue(playerCard));
      outcome.textContent = label;
      outcome.classList.add(result.toLowerCase());
      lane.setAttribute("aria-label", `第 ${i + 1} 局，${cpuName}，${playerName}，玩家${label}`);
    } else {
      outcome.textContent = "待定";
      outcome.classList.add("waiting");
      lane.setAttribute("aria-label", `第 ${i + 1} 局，等待選擇功能卡與位置`);
    }

    lane.append(
      index,
      createLanePreviewCard(cpuCard, "cpu"),
      outcome,
      createLanePreviewCard(playerCard, "player"),
    );
    el.appendChild(lane);
  }
};

const formatBoardScore = (cpuBoard, playerBoard) => {
  const complete = cpuBoard.length === TOTAL_ROUNDS && playerBoard.length === TOTAL_ROUNDS;
  if (!complete) return "等待完成五回合";
  const { playerWins, cpuWins, draws } = countBoardResult(cpuBoard, playerBoard);
  return `玩家 ${playerWins}：${cpuWins} 電腦${draws ? ` · 和 ${draws}` : ""}`;
};

const renderCardChipRow = (el, cards, tone) => {
  el.innerHTML = "";

  if (!cards.length) {
    const chip = document.createElement("span");
    chip.className = "card-chip empty";
    chip.textContent = "無";
    el.appendChild(chip);
    return;
  }

  cards.forEach((card) => {
    const chip = document.createElement("span");
    chip.className = `card-chip ${tone}`;
    chip.textContent = cardText(card);
    el.appendChild(chip);
  });
};

const renderAdvancedDecisionContext = () => {
  renderLanePreview(modalCurrentBoard, state.round.cpuBoard, state.round.playerBoard);
  modalCurrentScore.textContent = formatBoardScore(state.round.cpuBoard, state.round.playerBoard);
  renderCardChipRow(modalCpuCardsLeft, state.match.cpuCards, "enemy");
  renderCardChipRow(modalPlayerCardsLeft, state.match.playerCards, "player");

  const { selectedCard, selectedPos } = state.advanced;
  const wasPending = modalPreviewPanel.classList.contains("pending");
  // The preview only takes space once there is something to preview.
  modalPreviewPanel.parentElement.classList.toggle("single", !selectedCard || !selectedPos);
  if (!selectedCard || !selectedPos) {
    modalPreviewPanel.classList.add("pending");
    modalPreviewScore.textContent = "等待選擇";
    modalPreviewNote.textContent = "選好功能卡與位置後顯示；正式結算仍會受到電腦功能牌影響。";
    renderLanePreview(modalPreviewBoard, [], []);
    return;
  }

  const preview = rules.resolveDisplayBoard(state.round, {}, { card: selectedCard, position: selectedPos });
  modalPreviewPanel.classList.remove("pending");
  modalPreviewScore.textContent = formatBoardScore(preview.cpuBoard, preview.playerBoard);
  modalPreviewNote.textContent =
    `${cardText(selectedCard)} 作用於位置 ${selectedPos}；僅預演你的功能牌，正式結算仍會受到電腦功能牌影響。`;
  renderLanePreview(modalPreviewBoard, preview.cpuBoard, preview.playerBoard);
  if (wasPending) {
    modalPreviewPanel.scrollIntoView({
      block: "nearest",
      behavior: reducedMotion.matches ? "auto" : "smooth",
    });
  }
};

const updateRoundProgress = () => {
  roundProgress.textContent = `回合 ${state.round.playerBoard.length} / ${TOTAL_ROUNDS}`;
};

const updateScoreboardView = () => {
  ["win", "lose", "draw"].forEach((result) => {
    document.getElementById(`cpu-${result}`).textContent = state.scoreboard.cpu[result];
    document.getElementById(`player-${result}`).textContent = state.scoreboard.player[result];
  });
};

const setHint = (message) => {
  hint.textContent = message;
};

const clearCelebration = () => {
  window.clearTimeout(celebrationTimer);
  celebrationTimer = null;
  document.querySelector(".celebration")?.remove();
};

// A short burst of suit marks from the result banner; pure transform/opacity.
const celebrate = (count) => {
  clearCelebration();
  const layer = document.createElement("div");
  const bounds = resultBanner.getBoundingClientRect();
  const originX = bounds.left + bounds.width / 2;
  const originY = bounds.top + bounds.height / 2;
  const glyphs = ["♠", "✦", "♦", "✦"];

  layer.className = "celebration";
  layer.setAttribute("aria-hidden", "true");
  for (let i = 0; i < count; i += 1) {
    const piece = document.createElement("span");
    const angle = Math.random() * Math.PI * 2;
    const distance = 90 + Math.random() * 230;
    piece.className = `celebration-piece tone-${i % 3}`;
    piece.textContent = glyphs[i % glyphs.length];
    piece.style.left = `${originX}px`;
    piece.style.top = `${originY}px`;
    piece.style.fontSize = `${12 + Math.random() * 15}px`;
    piece.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
    piece.style.setProperty("--dy", `${Math.sin(angle) * distance * 0.7 - 70}px`);
    piece.style.setProperty("--rot", `${(Math.random() * 2 - 1) * 540}deg`);
    piece.style.setProperty("--delay", `${Math.random() * 180}ms`);
    layer.appendChild(piece);
  }
  document.body.appendChild(layer);
  celebrationTimer = window.setTimeout(clearCelebration, 2200);
};

const hideResult = () => {
  clearCelebration();
  resultBanner.className = "result-banner hidden";
  document.body.classList.remove("round-over");
};

const showResult = ({
  tone,
  kicker,
  title,
  detail,
  playerScore,
  cpuScore,
  againLabel = null,
  particles = 0,
  delay = 0,
}) => {
  clearCelebration();
  resultBanner.className = `result-banner ${tone}`;
  resultBanner.style.setProperty("--result-delay", `${delay}ms`);
  resultKicker.textContent = kicker;
  resultTitle.textContent = title;
  resultDetail.textContent = detail;
  resultScorePlayer.textContent = playerScore;
  resultScoreCpu.textContent = cpuScore;
  playAgainBtn.classList.toggle("hidden", !againLabel);
  if (againLabel) playAgainBtn.textContent = againLabel;
  document.body.classList.add("round-over");

  if (particles > 0 && !reducedMotion.matches) {
    celebrationTimer = window.setTimeout(() => celebrate(particles), delay + 180);
  }
};

const updatePlacementSummary = () => {
  const { selectedCard, selectedPos } = state.advanced;
  const { playerCards } = state.match;
  let message = "尚未選擇功能卡與位置。";

  if (playerCards.length === 0) {
    message = "功能卡已全部使用完畢。";
  } else if (selectedCard && selectedPos) {
    message = `已選擇 ${cardText(selectedCard)} 放在位置 ${selectedPos}。`;
  } else if (selectedCard) {
    message = `已選擇 ${cardText(selectedCard)}，接著請選位置。`;
  } else if (selectedPos) {
    message = `已選擇位置 ${selectedPos}，接著請選 1 張功能卡。`;
  }

  funcPlacementSummary.textContent = message;
  modalFuncPlacementSummary.textContent = message;
};

const renderPlayerHand = () => {
  const focusedValue = playerHand.contains(document.activeElement)
    ? Number(document.activeElement.dataset.value)
    : null;
  playerHand.innerHTML = "";
  const locked = isInteractionLocked();

  PLAYER_CARD_VALUES.forEach((value) => {
    const card = document.createElement("button");
    const used = !state.round.playerRemaining.includes(value);

    card.className = "card";
    card.type = "button";
    card.dataset.value = String(value);
    card.setAttribute("aria-label", `${cardAccessibleName("player", value)}，${used ? "已出牌" : "點擊出牌"}`);
    card.appendChild(createPlayingCardImage("player", value));

    if (used) {
      const usedLabel = document.createElement("span");
      usedLabel.textContent = "已出";
      usedLabel.className = "card-used-label";
      card.classList.add("used", "locked");
      card.disabled = true;
      card.appendChild(usedLabel);
    } else {
      card.draggable = !locked;
      card.disabled = locked;

      if (locked) {
        card.classList.add("locked");
      } else {
        const addSelection = () => card.classList.add("selected");
        const removeSelection = () => {
          if (!card.matches(":focus")) card.classList.remove("selected");
        };

        card.addEventListener("pointerenter", addSelection);
        card.addEventListener("pointerleave", removeSelection);
        card.addEventListener("focus", addSelection);
        card.addEventListener("blur", () => card.classList.remove("selected"));
        card.addEventListener("click", () => {
          card.classList.add("selected");
          playRound(value);
        });
        card.addEventListener("dragstart", (event) => {
          card.classList.add("selected", "dragging");
          playerArea.classList.add("drop-active");
          event.dataTransfer.setData("text/plain", String(value));
        });
        card.addEventListener("dragend", () => {
          card.classList.remove("selected", "dragging");
          playerArea.classList.remove("drop-active");
        });
      }
    }

    playerHand.appendChild(card);
  });

  if (focusedValue !== null) {
    const nextValue = state.round.playerRemaining.find((value) => value > focusedValue) ?? state.round.playerRemaining[0];
    playerHand.querySelector(`[data-value="${nextValue}"]:not(:disabled)`)?.focus({ preventScroll: true });
  }
};

const pushCardToArea = (area, value, roundIndex, reveal = false) => {
  const slots = area.querySelectorAll(".slot");
  renderCardIntoSlot(slots[roundIndex], area === cpuArea ? "cpu" : "player", value);
  slots[roundIndex].classList.toggle("reveal", reveal);
};

const renderRoundRow = (majorRound, roundIndex, cpuValue, playerValue, result) => {
  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td>${state.mode === MODE.ADVANCED ? `${majorRound}-${roundIndex + 1}` : roundIndex + 1}</td>
    <td>${cpuValue}</td>
    <td>${playerValue}</td>
    <td>${resultLabel(result)}</td>
  `;
  roundTableBody.appendChild(tr);
};

const chooseAdvancedCard = (card) => {
  if (!state.match.playerCards.includes(card) || isInteractionLocked()) return;
  state.advanced.selectedCard = state.advanced.selectedCard === card ? null : card;
  renderAdvancedCardOptions();
};

const chooseAdvancedPosition = (pos) => {
  if (isInteractionLocked()) return;
  state.advanced.selectedPos = state.advanced.selectedPos === pos ? null : pos;
  renderAdvancedCardOptions();
};

const renderAdvancedFunctionHand = () => {
  const focusedCard = modalPlayerFuncHand.contains(document.activeElement)
    ? document.activeElement.dataset.card
    : null;
  modalPlayerFuncHand.innerHTML = "";
  const canInteract = isAdvancedResolutionVisible() && !isInteractionLocked();

  CARD_LABELS.forEach((card) => {
    const cardEl = document.createElement("button");
    const used = !state.match.playerCards.includes(card);

    cardEl.className = "card func-card";
    cardEl.type = "button";
    cardEl.dataset.card = card;
    cardEl.setAttribute("aria-label", `${cardText(card)}：${functionCardDetails[card].caption}`);
    cardEl.setAttribute("aria-pressed", String(state.advanced.selectedCard === card));
    appendFunctionCardFace(cardEl, card);

    if (used) {
      const usedLabel = document.createElement("span");
      usedLabel.textContent = "已用";
      usedLabel.className = "card-used-label";
      cardEl.classList.add("used", "locked");
      cardEl.disabled = true;
      cardEl.appendChild(usedLabel);
    } else {
      cardEl.classList.toggle("selected", state.advanced.selectedCard === card);
      cardEl.disabled = !canInteract;

      if (!canInteract) {
        cardEl.classList.add("locked");
      } else {
        cardEl.addEventListener("click", () => chooseAdvancedCard(card));
      }
    }

    modalPlayerFuncHand.appendChild(cardEl);
  });

  if (focusedCard) {
    modalPlayerFuncHand.querySelector(`[data-card="${focusedCard}"]:not(:disabled)`)?.focus({ preventScroll: true });
  }
};

const renderAdvancedTargets = () => {
  const focusedPos = modalPlayerFuncTargets.contains(document.activeElement)
    ? document.activeElement.dataset.pos
    : null;
  modalPlayerFuncTargets.innerHTML = "";
  const canInteract = isAdvancedResolutionVisible() && !isInteractionLocked();

  for (let pos = 1; pos <= TOTAL_ROUNDS; pos += 1) {
    const slot = document.createElement("button");
    const index = document.createElement("span");
    const content = document.createElement("span");
    const selected = state.advanced.selectedPos === pos;

    slot.className = "func-target-slot";
    slot.type = "button";
    slot.dataset.pos = String(pos);
    slot.setAttribute("aria-pressed", String(selected));
    index.className = "func-target-index";
    content.className = "func-target-card";
    index.textContent = `位置 ${pos}`;

    if (selected && state.advanced.selectedCard) {
      content.textContent = cardText(state.advanced.selectedCard);
      slot.classList.add("selected");
    } else if (selected) {
      content.textContent = "已選";
      slot.classList.add("selected");
    } else {
      content.textContent = "選擇";
    }

    if (state.advanced.selectedCard && canInteract) {
      slot.classList.add("armed");
    }

    if (!canInteract) {
      slot.classList.add("locked");
      slot.disabled = true;
    } else {
      slot.addEventListener("click", () => chooseAdvancedPosition(pos));
    }

    slot.append(index, content);
    modalPlayerFuncTargets.appendChild(slot);
  }

  if (focusedPos) {
    modalPlayerFuncTargets.querySelector(`[data-pos="${focusedPos}"]:not(:disabled)`)?.focus({ preventScroll: true });
  }
};

const renderAdvancedCardOptions = () => {
  renderAdvancedDecisionContext();
  renderAdvancedFunctionHand();
  renderAdvancedTargets();
  updatePlacementSummary();

  resolveAdvancedBtn.disabled =
    state.round.playerBoard.length !== TOTAL_ROUNDS ||
    state.match.playerCards.length === 0 ||
    !state.advanced.selectedCard ||
    !state.advanced.selectedPos ||
    state.advanced.awaitingNext ||
    state.advanced.matchFinished;
};

const updateAdvancedDashboard = () => {
  const major = state.match.majorScore;
  const minor = state.match.minorScore;

  majorRoundPill.textContent = `大局 ${state.match.majorRound} / 3+`;
  majorScorePill.textContent = `大局比數 玩家 ${major.player} : ${major.cpu} 電腦`;
  minorScorePill.textContent = `小分 玩家 ${minor.player} : ${minor.cpu} 電腦`;

  const label = state.match.playerCards.map((card) => cardText(card)).join(", ");
  cardsLeft.textContent = `剩餘功能卡：${label || "（無）"}`;
};

const syncUiState = () => {
  const resolutionVisible = isAdvancedResolutionVisible();
  const settled = isAdvancedRoundSettled();
  const awaitingResolution = state.mode === MODE.ADVANCED && resolutionVisible && !settled;

  if (!awaitingResolution) {
    closeAdvancedModal();
  }

  advancedControls.classList.toggle("hidden", !resolutionVisible);
  advancedControls.classList.toggle("awaiting-resolution", awaitingResolution);
  advancedBoardTools.classList.toggle("hidden", !settled);
  effectPanel.classList.toggle("hidden", !settled);

  resolutionPill.classList.toggle("hidden", !resolutionVisible);
  resolutionPill.classList.toggle("success", settled);
  if (resolutionVisible) {
    resolutionPill.textContent = settled ? "已完成功能卡結算" : "等待功能卡結算";
  }

  openAdvancedModalBtn.classList.toggle("hidden", !awaitingResolution);
  const shouldOpenModal = awaitingResolution && state.advanced.modalOpen;
  if (shouldOpenModal && !advancedModal.open) {
    if (typeof advancedModal.showModal === "function") advancedModal.showModal();
    else advancedModal.setAttribute("open", "");
    closeAdvancedModalBtn.focus();
  } else if (!shouldOpenModal && advancedModal.open) {
    advancedModal.close();
  }

  gameShell.classList.toggle("awaiting-resolution", awaitingResolution);
  gameShell.classList.toggle("resolution-visible", resolutionVisible);
  gameShell.classList.toggle("locked", isInteractionLocked());
  playerHand.classList.toggle("locked", isInteractionLocked());
  playerArea.classList.toggle("locked", isInteractionLocked());

  if (state.mode !== MODE.ADVANCED) {
    advancedIntro.textContent = "5 小局完成後會彈出功能卡視窗，讓你選卡與放置位置。";
    advancedModalIntro.textContent = "先選 1 張功能卡，再選位置。";
  } else if (!resolutionVisible) {
    advancedIntro.textContent = "完成 5 小局後，會自動跳出功能卡視窗。";
    advancedModalIntro.textContent = "先選 1 張功能卡，再選位置。";
  } else if (!settled) {
    advancedIntro.textContent = "功能卡尚未結算，可透過彈出視窗選卡與位置。";
    advancedModalIntro.textContent = "先選 1 張功能卡，再選位置；選好後會顯示效果預演。";
  } else if (state.advanced.matchFinished) {
    advancedIntro.textContent = "本場進階對局已完成，保留結算結果供你檢視。";
    advancedModalIntro.textContent = "本場進階對局已完成。";
  } else {
    advancedIntro.textContent = "已展示功能卡位置與盤面差異，準備進入下一大局。";
    advancedModalIntro.textContent = "此大局已完成功能卡結算。";
  }
};

const resetRound = () => {
  state.round = rules.createNumberRound();
  state.advanced.pendingCpuAction = null;
  state.advanced.awaitingNext = false;
  clearAdvancedSelection();
  hideResult();
  window.clearTimeout(modalTimer);

  buildSlots();
  clearFunctionPlacement();
  clearEffectPanel();
  renderPlayerHand();
  renderBoardToArea([], []);
  renderOutcomeRow([], []);
  updateRoundProgress();
  renderAdvancedCardOptions();
  syncUiState();
  prepareComputerNumberCard();
};

const finalizeAdvancedMatch = (winner) => {
  const { majorScore, minorScore } = state.match;
  state.advanced.matchFinished = true;
  closeAdvancedModal();

  const matchTone = winner < 0 ? "win" : winner > 0 ? "lose" : "draw";
  const decidedByMinor = majorScore.player === majorScore.cpu && winner !== 0;
  const victor = winner < 0 ? "玩家" : "電腦";
  const first = winner < 0 ? "player" : "cpu";
  const other = winner < 0 ? "cpu" : "player";
  let summary = "完全平手";
  if (winner !== 0) {
    summary = decidedByMinor
      ? `${victor}以小分勝（${minorScore[first]}:${minorScore[other]}）`
      : `${victor}勝利（大局 ${majorScore[first]}:${majorScore[other]}）`;
  }
  finalResult.textContent = `進階模式結束：${summary}`;
  finalResult.className = `final-result ${matchTone}`;
  state.scoreboard.player[matchTone] += 1;
  state.scoreboard.cpu[winner === 0 ? "draw" : winner > 0 ? "win" : "lose"] += 1;
  showResult({
    tone: matchTone,
    kicker: "進階對局結束",
    title: matchTone === "win"
      ? (decidedByMinor ? "你以小分獲勝！" : "你贏了這場對局！")
      : matchTone === "lose"
        ? (decidedByMinor ? "電腦以小分獲勝" : "電腦贏了這場對局")
        : "完全平手",
    detail: `比分為大局數 · 小分 你 ${minorScore.player} : ${minorScore.cpu} 電腦`,
    playerScore: majorScore.player,
    cpuScore: majorScore.cpu,
    againLabel: "再玩一場",
    particles: matchTone === "win" ? 34 : 0,
  });

  setHint("按「再玩一場」開始新的對局。");
  nextMajorBtn.classList.add("hidden");
  resolveAdvancedBtn.disabled = true;
  updateScoreboardView();
  syncUiState();
  playAgainBtn.focus({ preventScroll: true });
};

const startNextMajorRound = () => {
  if (!state.advanced.awaitingNext || state.advanced.matchFinished) return;

  state.match.majorRound += 1;
  state.advanced.awaitingNext = false;
  closeAdvancedModal();

  setHint(`現在請完成第 ${state.match.majorRound} 大局的 5 回合出牌。`);
  finalResult.textContent = `進階進行中：大局 玩家 ${state.match.majorScore.player} : 電腦 ${state.match.majorScore.cpu}`;
  finalResult.className = "final-result";
  advancedStatus.textContent = "完成 5 小局後，系統會跳出功能卡視窗。";

  nextMajorBtn.classList.add("hidden");
  resetRound();
  renderAdvancedCardOptions();
  updateAdvancedDashboard();
  syncUiState();
  playerHand.querySelector("button:not(:disabled)")?.focus();
};

const settleAdvancedMajorRound = () => {
  if (
    state.round.playerBoard.length < TOTAL_ROUNDS ||
    state.match.playerCards.length === 0 ||
    state.advanced.awaitingNext ||
    state.advanced.matchFinished
  ) {
    return;
  }

  const playerCard = state.advanced.selectedCard;
  const playerPos = state.advanced.selectedPos;
  if (!playerCard || !playerPos || !state.match.playerCards.includes(playerCard)) return;

  const cpuAction = state.advanced.pendingCpuAction ?? {
    card: randomChoice(state.match.cpuCards),
    position: Math.floor(Math.random() * TOTAL_ROUNDS) + 1,
  };
  const cpuCard = cpuAction.card;
  const cpuPos = cpuAction.position;
  state.advanced.pendingCpuAction = null;

  const beforePlayerBoard = state.round.playerBoard;
  const beforeCpuBoard = state.round.cpuBoard;
  const board = rules.resolveDisplayBoard(
    state.round, cpuAction, { card: playerCard, position: playerPos },
  );
  const { cpuBoard, playerBoard, events } = board;
  const logs = [
    `玩家將 ${cardText(playerCard)} 放在位置 ${playerPos}，電腦將 ${cardText(cpuCard)} 放在位置 ${cpuPos}。`,
    ...events.map(({ side, card, position }) => {
      const owner = side === "player" ? "玩家" : "電腦";
      if (card === "JK") return `${owner} JOKER 觸發，雙方整排牌連同花色互換。`;
      if (card === "K") return `${owner} K 觸發，雙方位置 ${position} 的實體牌與花色一併交換。`;
      return `${owner} ${card} 觸發，兩張換位牌已加上交換標記。`;
    }),
  ];
  renderFunctionPlacement(cpuCard, cpuPos, playerCard, playerPos);

  renderBoardToArea(cpuBoard, playerBoard);
  renderOutcomeRow(cpuBoard, playerBoard);
  renderEffectPanel({ logs, beforeCpuBoard, beforePlayerBoard, afterCpuBoard: cpuBoard, afterPlayerBoard: playerBoard });

  // The strategy scores this reply against the match situation it was chosen in.
  const context = strategyContext();
  const { playerWins, cpuWins, draws, winner } = rules.finishMajorRound(state.match, board, cpuCard, playerCard);
  if (strategyAvailable()) {
    window.ComputerStrategy.recordNumberSequence(MODE.ADVANCED, state.round.playerBoard, state.round.cpuBoard);
    window.ComputerStrategy.recordFunctionAction(MODE.ADVANCED, playerCard, playerPos, context);
    updateObservationStatus();
  }

  clearAdvancedSelection();
  closeAdvancedModal();

  state.advanced.awaitingNext = true;

  advancedStatus.textContent =
    `第 ${state.match.majorRound} 大局：玩家 ${cardText(playerCard)}(${playerPos})、` +
    `電腦 ${cardText(cpuCard)}(${cpuPos})。小局 ${playerWins}:${cpuWins}（和局 ${draws}）。`;

  if (playerWins > cpuWins) {
    finalResult.textContent = `第 ${state.match.majorRound} 大局結果：玩家勝 (${playerWins}:${cpuWins})`;
    finalResult.className = "final-result win";
  } else if (playerWins < cpuWins) {
    finalResult.textContent = `第 ${state.match.majorRound} 大局結果：電腦勝 (${cpuWins}:${playerWins})`;
    finalResult.className = "final-result lose";
  } else {
    finalResult.textContent = `第 ${state.match.majorRound} 大局結果：平手 (${playerWins}:${cpuWins})`;
    finalResult.className = "final-result draw";
  }

  const roundTone = playerWins > cpuWins ? "win" : playerWins < cpuWins ? "lose" : "draw";
  showResult({
    tone: roundTone,
    kicker: `第 ${state.match.majorRound} 大局結果`,
    title: roundTone === "win" ? "這一大局你贏了" : roundTone === "lose" ? "這一大局電腦獲勝" : "這一大局平手",
    detail:
      `玩家 ${cardText(playerCard)}（位置 ${playerPos}）、電腦 ${cardText(cpuCard)}（位置 ${cpuPos}）· ` +
      `大局比數 你 ${state.match.majorScore.player} : ${state.match.majorScore.cpu} 電腦`,
    playerScore: playerWins,
    cpuScore: cpuWins,
    particles: roundTone === "win" ? 12 : 0,
  });

  updateAdvancedDashboard();
  renderAdvancedCardOptions();
  syncUiState();

  if (winner !== null) {
    finalizeAdvancedMatch(winner);
  } else {
    setHint("現在請按「進入下一大局」。");
    nextMajorBtn.classList.remove("hidden");
    nextMajorBtn.focus();
  }
};

const finalizeBasicGame = () => {
  const { playerWins, cpuWins, draws } = countBoardResult(state.round.cpuBoard, state.round.playerBoard);

  if (strategyAvailable()) {
    window.ComputerStrategy.recordNumberSequence(MODE.BASIC, state.round.playerBoard, state.round.cpuBoard);
    updateObservationStatus();
  }

  if (playerWins > cpuWins) {
    finalResult.textContent = `本局結束：玩家勝利（${playerWins}:${cpuWins}）`;
    finalResult.className = "final-result win";
    state.scoreboard.player.win += 1;
    state.scoreboard.cpu.lose += 1;
  } else if (playerWins < cpuWins) {
    finalResult.textContent = `本局結束：電腦勝利（${cpuWins}:${playerWins}）`;
    finalResult.className = "final-result lose";
    state.scoreboard.player.lose += 1;
    state.scoreboard.cpu.win += 1;
  } else {
    finalResult.textContent = `本局結束：平手（${playerWins}:${cpuWins}）`;
    finalResult.className = "final-result draw";
    state.scoreboard.player.draw += 1;
    state.scoreboard.cpu.draw += 1;
  }

  const tone = playerWins > cpuWins ? "win" : playerWins < cpuWins ? "lose" : "draw";
  showResult({
    tone,
    kicker: "本局結果",
    title: tone === "win" ? "你贏了！" : tone === "lose" ? "電腦獲勝" : "平手",
    detail: `五回合：${playerWins} 勝 ${cpuWins} 負${draws ? ` ${draws} 和` : ""}`,
    playerScore: playerWins,
    cpuScore: cpuWins,
    againLabel: "再玩一局",
    particles: tone === "win" ? 30 : 0,
    delay: RESULT_REVEAL_DELAY,
  });

  setHint("按「再玩一局」開始新的一局。");
  updateScoreboardView();
  syncUiState();
  playAgainBtn.focus({ preventScroll: true });
};

const playRound = (playerValue) => {
  if (state.mode === MODE.ADVANCED && isInteractionLocked()) return;
  const turn = rules.playNumber(state.round, playerValue);
  if (!turn) return;
  const { cpuValue, index: roundIndex } = turn;

  pushCardToArea(cpuArea, cpuValue, roundIndex, true);
  pushCardToArea(playerArea, playerValue, roundIndex);

  const roundResult = compareCards(cpuValue, playerValue);
  renderRoundRow(state.match.majorRound, roundIndex, cpuValue, playerValue, roundResult);

  renderPlayerHand();
  renderOutcomeRow(state.round.cpuBoard, state.round.playerBoard, roundIndex);
  updateRoundProgress();
  syncUiState();

  if (state.round.playerBoard.length === TOTAL_ROUNDS) {
    if (state.mode === MODE.BASIC) {
      finalizeBasicGame();
    } else {
      prepareComputerFunctionAction();
      setHint("五回合完成，接著選擇功能卡與位置。");
      advancedStatus.textContent = "請在彈出視窗中選擇功能卡與放置位置。";
      renderAdvancedCardOptions();
      syncUiState();
      // Let the fifth card finish flipping before the dialog covers the table.
      window.clearTimeout(modalTimer);
      modalTimer = window.setTimeout(() => {
        openAdvancedModal();
        syncUiState();
      }, reducedMotion.matches ? 0 : RESULT_REVEAL_DELAY + 200);
    }
  } else {
    prepareComputerNumberCard();
    if (state.mode === MODE.ADVANCED) {
      setHint(`現在請完成第 ${state.match.majorRound} 大局的下一回合。`);
    } else {
      setHint("現在請選下一張數字牌。");
    }
  }
};

const resetMatch = () => {
  roundTableBody.innerHTML = "";
  finalResult.textContent = state.mode === MODE.ADVANCED ? "進階對局尚未完成。" : "本局尚未完成。";
  finalResult.className = "final-result";
  nextMajorBtn.classList.add("hidden");
  closeAdvancedModal();

  if (state.mode === MODE.ADVANCED) {
    state.match = rules.createMatch();
    clearAdvancedSelection();
    state.advanced.awaitingNext = false;
    state.advanced.matchFinished = false;
    state.advanced.pendingCpuAction = null;
    advancedStatus.textContent = "完成 5 小局後，系統會跳出功能卡視窗。";
    setHint("現在請完成第 1 大局的 5 回合出牌。");
  } else {
    advancedStatus.textContent = "";
    setHint("現在請選 1 張數字牌。");
  }

  resetRound();
  renderAdvancedCardOptions();
  updateAdvancedDashboard();
  syncUiState();
  updateObservationStatus();
  if (!strategyAvailable()) {
    setHint("策略檔未載入，目前已切換為隨機出牌；遊戲仍可正常進行。");
  }
};

const setMode = (mode) => {
  state.mode = mode;
  const isAdvanced = mode === MODE.ADVANCED;

  modeBasicBtn.classList.toggle("active", !isAdvanced);
  modeAdvancedBtn.classList.toggle("active", isAdvanced);
  modeBasicBtn.setAttribute("aria-pressed", String(!isAdvanced));
  modeAdvancedBtn.setAttribute("aria-pressed", String(isAdvanced));

  if (isAdvanced) {
    gameTitle.textContent = "1・2・3・4・5";
    gameSubtitle.textContent = "完成五回合，再用功能牌改寫盤面並完成結算。";
    modeNote.textContent = "每大局先完成 5 回合，再進入功能卡結算；功能卡整場各只能使用一次。";
    rulesList.innerHTML = `
      <li>每大局先完成 5 回合出牌，所有數字仍不可重複。</li>
      <li>數字較大者勝，但 1 勝過 5、2 勝過 4；相同數字平手。</li>
      <li>第 5 回合後會跳出功能卡視窗，選 1 張功能卡與要放置的位置。</li>
      <li>K 與 JOKER 會讓實體牌連同黑桃／方塊花色移動，牌所在列即為結算歸屬。</li>
      <li>三大局內比分高者勝；若平手則比較加開局與小分。</li>
    `;
  } else {
    gameTitle.textContent = "1・2・3・4・5";
    gameSubtitle.textContent = "完成五回合，依規則比較每路勝負與本局結果。";
    modeNote.textContent = "先完成 5 回合出牌，再查看每回合勝負與本局結果。";
    rulesList.innerHTML = `
      <li>每回合從玩家手牌出 1 張，五個數字各用一次。</li>
      <li>數字較大者勝，但 1 勝過 5、2 勝過 4；相同數字平手。</li>
      <li>主戰場會即時顯示每個位置的勝負結果。</li>
      <li>本局結束後，按「再玩一局」即可重新開始。</li>
    `;
  }

  resetMatch();
};

const matchHasProgress = () =>
  state.round.playerBoard.length > 0 ||
  (state.mode === MODE.ADVANCED && (
    state.match.majorRound > 1 ||
    state.advanced.awaitingNext ||
    state.advanced.matchFinished ||
    Object.values(state.match.majorScore).some((score) => score > 0)
  ));

const setDifficulty = (difficulty, restart = true) => {
  if (!Object.values(DIFFICULTY).includes(difficulty)) return;
  const changed = state.difficulty !== difficulty;
  const hadProgress = matchHasProgress();
  state.difficulty = difficulty;
  difficultyButtons.forEach((button) => {
    const active = button.dataset.difficulty === difficulty;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  try {
    window.localStorage.setItem(DIFFICULTY_STORAGE_KEY, difficulty);
  } catch (_error) {
    // The game remains fully playable when browser storage is unavailable.
  }
  if (restart && changed) {
    resetMatch();
    setHint(hadProgress
      ? `已切換為${difficultyLabel()}難度，並重新開始本場對局。`
      : `已切換為${difficultyLabel()}難度。`);
  }
};

const closeDifficultyConfirmation = () => {
  pendingMatchChange = null;
  if (difficultyConfirmDialog.open) difficultyConfirmDialog.close();
};

// Mode and difficulty changes share the same progress-preserving confirmation.
const confirmMatchChange = (kind, label, applyChange) => {
  if (!matchHasProgress()) {
    applyChange();
    return;
  }

  pendingMatchChange = applyChange;
  const progress = state.mode === MODE.ADVANCED
    ? `目前在第 ${state.match.majorRound} 大局，已完成 ${state.round.playerBoard.length} / ${TOTAL_ROUNDS} 回合`
    : `目前已完成 ${state.round.playerBoard.length} / ${TOTAL_ROUNDS} 回合`;
  difficultyConfirmTitle.textContent = `重新開始並切換${kind}？`;
  difficultyConfirmCopy.textContent =
    `${progress}。切換為「${label}」會清除這場對局進度。`;

  if (typeof difficultyConfirmDialog.showModal === "function") difficultyConfirmDialog.showModal();
  else difficultyConfirmDialog.setAttribute("open", "");
  cancelDifficultyBtn.focus();
};

const requestModeChange = (mode) => {
  if (!Object.values(MODE).includes(mode) || mode === state.mode) return;
  confirmMatchChange("模式", mode === MODE.ADVANCED ? "進階模式" : "普通模式", () => setMode(mode));
};

const requestDifficultyChange = (difficulty) => {
  if (!Object.values(DIFFICULTY).includes(difficulty) || difficulty === state.difficulty) return;
  confirmMatchChange("難度", difficultyLabel(difficulty), () => setDifficulty(difficulty));
};

playerArea.addEventListener("dragenter", (event) => {
  event.preventDefault();
  if (!isInteractionLocked()) playerArea.classList.add("drop-active");
});

playerArea.addEventListener("dragover", (event) => {
  event.preventDefault();
  if (!isInteractionLocked()) playerArea.classList.add("drop-active");
});

playerArea.addEventListener("dragleave", (event) => {
  const nextTarget = event.relatedTarget;
  if (!nextTarget || !playerArea.contains(nextTarget)) {
    playerArea.classList.remove("drop-active");
  }
});

playerArea.addEventListener("drop", (event) => {
  event.preventDefault();
  playerArea.classList.remove("drop-active");
  const value = Number(event.dataTransfer.getData("text/plain"));
  playRound(value);
});

infoPanels.forEach((panel) => {
  panel.addEventListener("toggle", () => {
    if (!stackedInfoPanels.matches || !panel.open) return;
    infoPanels.forEach((other) => {
      if (other !== panel) other.open = false;
    });
  });
});

const closeMobileInfoPanel = () => {
  infoPanels.forEach((panel) => panel.classList.remove("mobile-open"));
  mobileInfoButtons.forEach((button) => {
    button.classList.remove("active");
    button.setAttribute("aria-expanded", "false");
  });
  drawerScrim.classList.add("hidden");
};

const toggleMobileInfoPanel = (button) => {
  const panel = document.getElementById(button.dataset.panelTarget);
  const willOpen = !panel.classList.contains("mobile-open");
  closeMobileInfoPanel();
  if (!willOpen) return;

  panel.open = true;
  panel.classList.add("mobile-open");
  button.classList.add("active");
  button.setAttribute("aria-expanded", "true");
  drawerScrim.classList.remove("hidden");
  panel.querySelector("summary").focus();
};

mobileInfoButtons.forEach((button) => {
  const panelId = button.dataset.panelTarget;
  button.setAttribute("aria-controls", panelId);
  button.setAttribute("aria-expanded", "false");
  button.addEventListener("click", () => toggleMobileInfoPanel(button));
});

drawerScrim.addEventListener("click", closeMobileInfoPanel);

const restartMatch = () => {
  resetMatch();
  playerHand.querySelector("button:not(:disabled)")?.focus();
};
restartBtn.addEventListener("click", restartMatch);
playAgainBtn.addEventListener("click", restartMatch);
openAdvancedModalBtn.addEventListener("click", () => {
  openAdvancedModal();
  syncUiState();
});
closeAdvancedModalBtn.addEventListener("click", () => {
  closeAdvancedModal(true);
  syncUiState();
});
advancedModal.addEventListener("click", (event) => {
  if (event.target !== advancedModal) return;
  const panelBounds = advancedModal.querySelector(".modal-panel").getBoundingClientRect();
  const clickedOutside =
    event.clientX < panelBounds.left ||
    event.clientX > panelBounds.right ||
    event.clientY < panelBounds.top ||
    event.clientY > panelBounds.bottom;
  if (clickedOutside) {
    closeAdvancedModal(true);
    syncUiState();
  }
});
advancedModal.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeAdvancedModal(true);
  syncUiState();
});
resolveAdvancedBtn.addEventListener("click", settleAdvancedMajorRound);
nextMajorBtn.addEventListener("click", startNextMajorRound);
modeBasicBtn.addEventListener("click", () => requestModeChange(MODE.BASIC));
modeAdvancedBtn.addEventListener("click", () => requestModeChange(MODE.ADVANCED));
difficultyButtons.forEach((button) => {
  button.addEventListener("click", () => requestDifficultyChange(button.dataset.difficulty));
});
difficultyConfirmDialog.addEventListener("click", (event) => {
  if (event.target === difficultyConfirmDialog) closeDifficultyConfirmation();
});
difficultyConfirmDialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  closeDifficultyConfirmation();
});
cancelDifficultyBtn.addEventListener("click", closeDifficultyConfirmation);
confirmDifficultyBtn.addEventListener("click", () => {
  const applyChange = pendingMatchChange;
  closeDifficultyConfirmation();
  if (applyChange) {
    applyChange();
    playerHand.querySelector("button:not(:disabled)")?.focus();
  }
});
clearObservationsBtn.addEventListener("click", () => {
  if (!strategyAvailable()) {
    updateObservationStatus();
    return;
  }
  window.ComputerStrategy.clearObservations();
  updateObservationStatus();
  setHint("已清除電腦在此瀏覽器累積的出牌觀察紀錄。現有對局不受影響。");
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && difficultyConfirmDialog.open) {
    return;
  } else if (event.key === "Escape" && state.advanced.modalOpen) {
    closeAdvancedModal(true);
    syncUiState();
  } else if (event.key === "Escape") {
    closeMobileInfoPanel();
  }
});

setDifficulty(state.difficulty, false);
setMode(MODE.BASIC);
updateScoreboardView();
