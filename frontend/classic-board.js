window.createClassicBoard = (state) => {
  const rules = window.GameRules;
  const { numberCards: PLAYER_CARD_VALUES, functionCards: CARD_LABELS, cardValue, countBoardResult } = rules;
  const TOTAL_ROUNDS = PLAYER_CARD_VALUES.length;
  const cpuArea = document.getElementById("cpu-area");
  const playerArea = document.getElementById("player-area");
  const cpuFuncRow = document.getElementById("cpu-func-row");
  const playerFuncRow = document.getElementById("player-func-row");
  const roundOutcomeRow = document.getElementById("round-outcome-row");
  const playerHand = document.getElementById("player-hand");
  const roundTableBody = document.querySelector("#round-table tbody");
  const roundProgress = document.getElementById("round-progress");
  const funcPlacementSummary = document.getElementById("func-placement-summary");
  const resolveAdvancedBtn = document.getElementById("resolve-advanced-btn");
  const effectLog = document.getElementById("effect-log");
  const beforeCpu = document.getElementById("before-cpu");
  const beforePlayer = document.getElementById("before-player");
  const afterCpu = document.getElementById("after-cpu");
  const afterPlayer = document.getElementById("after-player");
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
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const {
    cardAccessibleName,
    createPlayingCardImage,
    functionCardDetails,
    functionCardLabel: cardText,
    appendFunctionCardFace,
  } = window.PlayingCards;

  const cardSource = (card, fallbackSource) => card?.source ?? fallbackSource;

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

  const resultLabel = (result) => {
    if (result === "WIN") return "勝";
    if (result === "LOSE") return "負";
    return "和";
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

  const renderFunctionPlacement = (cpuCard, cpuPos, playerCard, playerPos) => {
    buildFunctionRow();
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

  const renderSelectionPreview = () => {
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

  const markUsed = (button, text) => {
    const label = document.createElement("span");
    label.className = "card-used-label";
    label.textContent = text;
    button.classList.remove("selected");
    button.classList.add("used", "locked");
    button.disabled = true;
    button.appendChild(label);
  };

  const renderPlayerHand = () => {
    playerHand.replaceChildren(...PLAYER_CARD_VALUES.map((value) => {
      const card = document.createElement("button");
      card.className = "card";
      card.type = "button";
      card.dataset.value = String(value);
      card.draggable = true;
      card.setAttribute("aria-label", `${cardAccessibleName("player", value)}，點擊出牌`);
      card.appendChild(createPlayingCardImage("player", value));
      return card;
    }));
  };

  const markNumberUsed = (value, { handIndex, fromKeyboard }) => {
    const card = playerHand.children[handIndex];
    const moveFocus = fromKeyboard || document.activeElement === card;
    card.draggable = false;
    card.setAttribute("aria-label", `${cardAccessibleName("player", value)}，已出牌`);
    markUsed(card, "已出");
    if (moveFocus && state.round.playerRemaining.length) {
      const next = state.round.playerRemaining.find((candidate) => candidate > value) ?? state.round.playerRemaining[0];
      playerHand.querySelector(`[data-value="${next}"]`).focus({ preventScroll: true });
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
      <td>${state.isAdvanced ? `${majorRound}-${roundIndex + 1}` : roundIndex + 1}</td>
      <td>${cpuValue}</td>
      <td>${playerValue}</td>
      <td>${resultLabel(result)}</td>
    `;
    roundTableBody.appendChild(tr);
  };

  const renderAdvancedFunctionHand = () => {
    modalPlayerFuncHand.replaceChildren(...CARD_LABELS.map((card) => {
      const button = document.createElement("button");
      button.className = "card func-card";
      button.type = "button";
      button.dataset.card = card;
      button.setAttribute("aria-label", `${cardText(card)}：${functionCardDetails[card].caption}`);
      appendFunctionCardFace(button, card);
      if (!state.match.playerCards.includes(card)) {
        markUsed(button, "已用");
      } else if (!state.canChooseFunction) {
        button.disabled = true;
        button.classList.add("locked");
      }
      return button;
    }));
  };

  const renderAdvancedTargets = () => {
    modalPlayerFuncTargets.replaceChildren(...PLAYER_CARD_VALUES.map((_, index) => {
      const slot = document.createElement("button");
      const label = document.createElement("span");
      const content = document.createElement("span");
      slot.className = "func-target-slot";
      slot.type = "button";
      slot.dataset.pos = String(index + 1);
      slot.disabled = !state.canChooseFunction;
      slot.classList.toggle("locked", slot.disabled);
      label.className = "func-target-index";
      label.textContent = `位置 ${index + 1}`;
      content.className = "func-target-card";
      slot.append(label, content);
      return slot;
    }));
  };

  // 選牌和切換落點時保留原按鈕、鍵盤焦點與已翻開的牌面。
  const renderSelection = () => {
    const { selectedCard, selectedPos } = state.advanced;
    for (const button of modalPlayerFuncHand.children) {
      const selected = button.dataset.card === selectedCard;
      button.setAttribute("aria-pressed", String(selected));
      button.classList.toggle("selected", selected);
    }
    for (const slot of modalPlayerFuncTargets.children) {
      const selected = Number(slot.dataset.pos) === selectedPos;
      slot.setAttribute("aria-pressed", String(selected));
      slot.classList.toggle("selected", selected);
      slot.classList.toggle("armed", Boolean(selectedCard) && !slot.disabled);
      slot.querySelector(".func-target-card").textContent = selected
        ? (selectedCard ? cardText(selectedCard) : "已選")
        : "選擇";
    }
    renderSelectionPreview();
    updatePlacementSummary();
    resolveAdvancedBtn.disabled = !state.canChooseFunction || !selectedCard || !selectedPos;
  };

  const renderAdvancedCardOptions = () => {
    renderLanePreview(modalCurrentBoard, state.round.cpuBoard, state.round.playerBoard);
    modalCurrentScore.textContent = formatBoardScore(state.round.cpuBoard, state.round.playerBoard);
    renderCardChipRow(modalCpuCardsLeft, state.match.cpuCards, "enemy");
    renderCardChipRow(modalPlayerCardsLeft, state.match.playerCards, "player");
    renderAdvancedFunctionHand();
    renderAdvancedTargets();
    renderSelection();
  };

  const renderAdvancedEffects = (board, cpuAction, playerAction) => {
    const { card: cpuCard, position: cpuPos } = cpuAction;
    const { card: playerCard, position: playerPos } = playerAction;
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
    renderEffectPanel({
      logs, beforeCpuBoard: state.round.cpuBoard, beforePlayerBoard: state.round.playerBoard,
      afterCpuBoard: cpuBoard, afterPlayerBoard: playerBoard,
    });
  };

  const resetRound = () => {
    buildSlots();
    buildFunctionRow();
    clearEffectPanel();
    renderPlayerHand();
    renderBoardToArea([], []);
    renderOutcomeRow([], []);
    updateRoundProgress();
    if (state.isAdvanced) renderAdvancedCardOptions();
  };

  const renderTurn = ({ cpuValue, index }, playerValue, input) => {
    pushCardToArea(cpuArea, cpuValue, index, true);
    pushCardToArea(playerArea, playerValue, index);
    renderRoundRow(state.match.majorRound, index, cpuValue, playerValue, compareCards(cpuValue, playerValue));
    markNumberUsed(playerValue, input);
    renderOutcomeRow(state.round.cpuBoard, state.round.playerBoard, index);
    updateRoundProgress();
  };

  return {
    resetRound, renderTurn, renderSelection, renderAdvancedCardOptions, renderAdvancedEffects,
    clearHistory: () => roundTableBody.replaceChildren(),
  };
};
