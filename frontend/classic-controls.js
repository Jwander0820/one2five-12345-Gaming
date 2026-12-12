window.bindClassicControls = ({
  state, view, playRound, chooseAdvancedCard, chooseAdvancedPosition, settleAdvancedMajorRound,
  startNextMajorRound, resetMatch, setMode, setDifficulty, clearObservations,
}) => {
  const $ = (id) => document.getElementById(id);
  const { onButton, bindNumberHand } = window.CardInput;
  const TOTAL_ROUNDS = window.GameRules.numberCards.length;
  let pendingMatchChange = null;
  const playerArea = $("player-area");
  const playerHand = $("player-hand");
  const advancedModal = $("advanced-modal");
  const drawerScrim = $("drawer-scrim");
  const mobileInfoButtons = [...document.querySelectorAll("[data-panel-target]")];
  const difficultyButtons = [...document.querySelectorAll("[data-difficulty]")];
  const difficultyConfirmDialog = $("difficulty-confirm-dialog");
  const difficultyConfirmTitle = $("difficulty-confirm-title");
  const difficultyConfirmCopy = $("difficulty-confirm-copy");
  const cancelDifficultyBtn = $("cancel-difficulty-btn");
  const confirmDifficultyBtn = $("confirm-difficulty-btn");
  const infoPanels = [...document.querySelectorAll(".info-panel")];
  const stackedInfoPanels = window.matchMedia("(max-width: 1100px)");
  const focusHand = () => playerHand.querySelector("button:enabled")?.focus();

  bindNumberHand({
    hand: playerHand, dropZone: playerArea, play: playRound,
    highlight: () => state.round.playerRemaining.length ? playerArea : null,
    hoverClass: "drop-active",
  });
  playerHand.addEventListener("focusin", (event) => event.target.classList.add("selected"));
  playerHand.addEventListener("focusout", (event) => event.target.classList.remove("selected"));
  onButton($("modal-player-func-hand"), "button[data-card]", (button) => chooseAdvancedCard(button.dataset.card));
  onButton($("modal-player-func-targets"), "button[data-pos]", (button) => chooseAdvancedPosition(Number(button.dataset.pos)));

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
    focusHand();
  };
  $("restart-btn").addEventListener("click", restartMatch);
  $("play-again-btn").addEventListener("click", restartMatch);
  $("open-advanced-modal-btn").addEventListener("click", view.openAdvancedModal);
  const dismissModal = () => view.closeAdvancedModal(true);
  $("close-advanced-modal-btn").addEventListener("click", dismissModal);
  advancedModal.addEventListener("click", (event) => {
    if (event.target !== advancedModal) return;
    const panelBounds = advancedModal.querySelector(".modal-panel").getBoundingClientRect();
    const clickedOutside =
      event.clientX < panelBounds.left ||
      event.clientX > panelBounds.right ||
      event.clientY < panelBounds.top ||
      event.clientY > panelBounds.bottom;
    if (clickedOutside) dismissModal();
  });
  advancedModal.addEventListener("cancel", (event) => {
    event.preventDefault();
    dismissModal();
  });
  $("resolve-advanced-btn").addEventListener("click", settleAdvancedMajorRound);
  $("next-major-btn").addEventListener("click", () => {
    if (startNextMajorRound()) focusHand();
  });
  $("clear-observations-btn").addEventListener("click", clearObservations);

  const closeDifficultyConfirmation = () => {
    pendingMatchChange = null;
    if (difficultyConfirmDialog.open) difficultyConfirmDialog.close();
  };

  // Mode and difficulty changes share the same progress-preserving confirmation.
  const confirmMatchChange = (kind, label, applyChange) => {
    if (!state.hasProgress) {
      applyChange();
      return;
    }

    pendingMatchChange = applyChange;
    const progress = state.isAdvanced
      ? `目前在第 ${state.match.majorRound} 大局，已完成 ${state.round.playerBoard.length} / ${TOTAL_ROUNDS} 回合`
      : `目前已完成 ${state.round.playerBoard.length} / ${TOTAL_ROUNDS} 回合`;
    difficultyConfirmTitle.textContent = `重新開始並切換${kind}？`;
    difficultyConfirmCopy.textContent =
      `${progress}。切換為「${label}」會清除這場對局進度。`;

    if (typeof difficultyConfirmDialog.showModal === "function") difficultyConfirmDialog.showModal();
    else difficultyConfirmDialog.setAttribute("open", "");
    cancelDifficultyBtn.focus();
  };

  $("mode-basic").addEventListener("click", () => {
    if (state.isAdvanced) confirmMatchChange("模式", "普通模式", () => setMode("basic"));
  });
  $("mode-advanced").addEventListener("click", () => {
    if (!state.isAdvanced) confirmMatchChange("模式", "進階模式", () => setMode("advanced"));
  });
  difficultyButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const difficulty = button.dataset.difficulty;
      if (difficulty === state.difficulty) return;
      const label = button.querySelector(".difficulty-name").textContent;
      confirmMatchChange("難度", label, () => setDifficulty(difficulty, label));
    });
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
      focusHand();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || difficultyConfirmDialog.open) return;
    if (advancedModal.open) dismissModal();
    else closeMobileInfoPanel();
  });
};
