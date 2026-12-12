window.createClassicView = (state) => {
  // Lets the last card finish revealing before the result banner appears.
  const RESULT_REVEAL_DELAY = 650;
  const gameShell = document.getElementById("game-shell");
  const playerArea = document.getElementById("player-area");
  const advancedBoardTools = document.getElementById("advanced-board-tools");
  const playerHand = document.getElementById("player-hand");
  const finalResult = document.getElementById("final-result");
  const hint = document.getElementById("hint");
  const gameTitle = document.getElementById("game-title");
  const gameSubtitle = document.getElementById("game-subtitle");
  const rulesList = document.getElementById("rules-list");
  const modeNote = document.getElementById("mode-note");
  const resolutionPill = document.getElementById("resolution-pill");

  const advancedControls = document.getElementById("advanced-controls");
  const advancedIntro = document.getElementById("advanced-intro");
  const advancedStatus = document.getElementById("advanced-status");
  const cardsLeft = document.getElementById("cards-left");
  const majorRoundPill = document.getElementById("major-round-pill");
  const majorScorePill = document.getElementById("major-score-pill");
  const minorScorePill = document.getElementById("minor-score-pill");
  const openAdvancedModalBtn = document.getElementById("open-advanced-modal-btn");
  const nextMajorBtn = document.getElementById("next-major-btn");
  const effectPanel = document.getElementById("effect-panel");
  const advancedModal = document.getElementById("advanced-modal");
  const closeAdvancedModalBtn = document.getElementById("close-advanced-modal-btn");
  const advancedModalIntro = document.getElementById("advanced-modal-intro");
  const modeBasicBtn = document.getElementById("mode-basic");
  const modeAdvancedBtn = document.getElementById("mode-advanced");
  const difficultyButtons = [...document.querySelectorAll("[data-difficulty]")];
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
  const { functionCardLabel: cardText } = window.PlayingCards;

  const renderObservations = (summary) => {
    if (!observationStatus) return;
    if (!summary) {
      observationStatus.textContent = "策略檔未載入，目前使用隨機出牌。";
      return;
    }
    const total = summary.basic + summary.advanced;
    observationStatus.textContent = total === 0
      ? "尚未累積完整對局。"
      : `已觀察普通 ${summary.basic} 局、進階 ${summary.advanced} 大局；資料只留在此瀏覽器。`;
  };

  const winningScore = (player, cpu) => `${Math.max(player, cpu)}:${Math.min(player, cpu)}`;

  const updateScoreboardView = () => {
    const opposite = { win: "lose", lose: "win", draw: "draw" };
    for (const [result, count] of Object.entries(state.playerRecord)) {
      document.getElementById(`player-${result}`).textContent = count;
      document.getElementById(`cpu-${opposite[result]}`).textContent = count;
    }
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

  const updateAdvancedDashboard = () => {
    const major = state.match.majorScore;
    const minor = state.match.minorScore;

    majorRoundPill.textContent = `大局 ${state.match.majorRound} / 3+`;
    majorScorePill.textContent = `大局比數 玩家 ${major.player} : ${major.cpu} 電腦`;
    minorScorePill.textContent = `小分 玩家 ${minor.player} : ${minor.cpu} 電腦`;

    const label = state.match.playerCards.map((card) => cardText(card)).join(", ");
    cardsLeft.textContent = `剩餘功能卡：${label || "（無）"}`;
  };

  const closeAdvancedModal = (restoreFocus = false) => {
    window.clearTimeout(modalTimer);
    if (advancedModal.open) advancedModal.close();
    if (restoreFocus) openAdvancedModalBtn.focus();
  };

  const openAdvancedModal = () => {
    window.clearTimeout(modalTimer);
    if (!state.canChooseFunction || advancedModal.open) return;
    if (typeof advancedModal.showModal === "function") advancedModal.showModal();
    else advancedModal.setAttribute("open", "");
    closeAdvancedModalBtn.focus();
  };

  const syncUiState = () => {
    const { resolutionVisible, settled, canChooseFunction: awaitingResolution } = state;
    if (!awaitingResolution) closeAdvancedModal();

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

    gameShell.classList.toggle("awaiting-resolution", awaitingResolution);
    gameShell.classList.toggle("resolution-visible", resolutionVisible);
    gameShell.classList.toggle("locked", settled);
    playerHand.classList.toggle("locked", settled);
    playerArea.classList.toggle("locked", settled);

    if (!state.isAdvanced) {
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

  const startRound = () => {
    hideResult();
    nextMajorBtn.classList.add("hidden");
    finalResult.className = "final-result";
    if (state.match.majorRound === 1) {
      finalResult.textContent = state.isAdvanced ? "進階對局尚未完成。" : "本局尚未完成。";
    } else {
      finalResult.textContent = `進階進行中：大局 玩家 ${state.match.majorScore.player} : 電腦 ${state.match.majorScore.cpu}`;
    }
    advancedStatus.textContent = state.isAdvanced ? "完成 5 小局後，系統會跳出功能卡視窗。" : "";
    setHint(state.isAdvanced ? `現在請完成第 ${state.match.majorRound} 大局的 5 回合出牌。` : "現在請選 1 張數字牌。");
    updateAdvancedDashboard();
    syncUiState();
  };

  const promptNextNumber = () => {
    setHint(state.isAdvanced ? `現在請完成第 ${state.match.majorRound} 大局的下一回合。` : "現在請選下一張數字牌。");
  };

  const promptFunction = () => {
    setHint("五回合完成，接著選擇功能卡與位置。");
    advancedStatus.textContent = "請在彈出視窗中選擇功能卡與放置位置。";
    syncUiState();
    // 第五張翻完才自動開啟。手動開關或重開對局都會取消排程。
    window.clearTimeout(modalTimer);
    modalTimer = window.setTimeout(openAdvancedModal, reducedMotion.matches ? 0 : RESULT_REVEAL_DELAY + 200);
  };

  const showMatchResult = (winner, matchTone) => {
    const { majorScore, minorScore } = state.match;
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
    updateScoreboardView();
    playAgainBtn.focus({ preventScroll: true });
  };

  const showAdvancedResult = ({ playerWins, cpuWins, draws, winner }, cpuAction, playerAction, tone) => {
    const { card: cpuCard, position: cpuPos } = cpuAction;
    const { card: playerCard, position: playerPos } = playerAction;
    advancedStatus.textContent =
      `第 ${state.match.majorRound} 大局：玩家 ${cardText(playerCard)}(${playerPos})、` +
      `電腦 ${cardText(cpuCard)}(${cpuPos})。小局 ${playerWins}:${cpuWins}（和局 ${draws}）。`;

    updateAdvancedDashboard();
    syncUiState();
    if (winner !== null) {
      showMatchResult(winner, tone);
      return;
    }
    const label = { win: "玩家勝", lose: "電腦勝", draw: "平手" }[tone];
    finalResult.textContent = `第 ${state.match.majorRound} 大局結果：${label} (${winningScore(playerWins, cpuWins)})`;
    finalResult.className = `final-result ${tone}`;
    showResult({
      tone,
      kicker: `第 ${state.match.majorRound} 大局結果`,
      title: tone === "win" ? "這一大局你贏了" : tone === "lose" ? "這一大局電腦獲勝" : "這一大局平手",
      detail:
        `玩家 ${cardText(playerCard)}（位置 ${playerPos}）、電腦 ${cardText(cpuCard)}（位置 ${cpuPos}）· ` +
        `大局比數 你 ${state.match.majorScore.player} : ${state.match.majorScore.cpu} 電腦`,
      playerScore: playerWins,
      cpuScore: cpuWins,
      particles: tone === "win" ? 12 : 0,
    });

    setHint("現在請按「進入下一大局」。");
    nextMajorBtn.classList.remove("hidden");
    nextMajorBtn.focus();
  };

  const showBasicResult = ({ playerWins, cpuWins, draws }, tone) => {
    const label = { win: "玩家勝利", lose: "電腦勝利", draw: "平手" }[tone];
    finalResult.textContent = `本局結束：${label}（${winningScore(playerWins, cpuWins)}）`;
    finalResult.className = `final-result ${tone}`;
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
    playAgainBtn.focus({ preventScroll: true });
  };

  const renderMode = () => {
    const { isAdvanced } = state;
    gameTitle.textContent = "1・2・3・4・5";
    modeBasicBtn.classList.toggle("active", !isAdvanced);
    modeAdvancedBtn.classList.toggle("active", isAdvanced);
    modeBasicBtn.setAttribute("aria-pressed", String(!isAdvanced));
    modeAdvancedBtn.setAttribute("aria-pressed", String(isAdvanced));

    if (isAdvanced) {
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
      gameSubtitle.textContent = "完成五回合，依規則比較每路勝負與本局結果。";
      modeNote.textContent = "先完成 5 回合出牌，再查看每回合勝負與本局結果。";
      rulesList.innerHTML = `
        <li>每回合從玩家手牌出 1 張，五個數字各用一次。</li>
        <li>數字較大者勝，但 1 勝過 5、2 勝過 4；相同數字平手。</li>
        <li>主戰場會即時顯示每個位置的勝負結果。</li>
        <li>本局結束後，按「再玩一局」即可重新開始。</li>
      `;
    }
  };

  const renderDifficulty = (difficulty) => {
    difficultyButtons.forEach((button) => {
      const active = button.dataset.difficulty === difficulty;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  };

  return {
    renderMode, renderDifficulty, renderObservations, updateScoreboardView, setHint,
    startRound, promptNextNumber, promptFunction, showBasicResult, showAdvancedResult,
    openAdvancedModal, closeAdvancedModal,
  };
};
