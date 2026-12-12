(() => {
  const rules = window.GameRules;
  if (!rules || !window.PlayingCards || !window.CardInput || !window.createClassicBoard ||
      !window.createClassicView || !window.bindClassicControls) {
    document.getElementById("hint").textContent = "對戰系統未能載入，請重新整理。";
    return;
  }

  const TOTAL_ROUNDS = rules.numberCards.length;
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
    round: null,
    match: null,
    playerRecord: { win: 0, lose: 0, draw: 0 },
    advanced: {
      selectedCard: null,
      selectedPos: null,
      matchFinished: false,
      pendingCpuAction: null,
    },
    get isAdvanced() { return this.mode === MODE.ADVANCED; },
    get hasProgress() { return this.round.playerBoard.length > 0 || this.match.majorRound > 1; },
    get resolutionVisible() { return this.isAdvanced && this.round.playerBoard.length === TOTAL_ROUNDS; },
    get settled() { return this.isAdvanced && this.match.settledRound === this.match.majorRound; },
    get canChooseFunction() { return this.resolutionVisible && !this.settled; },
  };

  const board = window.createClassicBoard(state);
  const view = window.createClassicView(state);

  const strategyAvailable = () => window.ComputerStrategy?.available === true;
  const randomChoice = (list) => list[Math.floor(Math.random() * list.length)];
  const playerTone = (cpuLead) => cpuLead < 0 ? "win" : cpuLead > 0 ? "lose" : "draw";
  const updateObservationStatus = () => {
    view.renderObservations(strategyAvailable() ? window.ComputerStrategy.getObservationSummary() : null);
  };

  const clearObservations = () => {
    if (strategyAvailable()) {
      window.ComputerStrategy.clearObservations();
      view.setHint("已清除電腦在此瀏覽器累積的出牌觀察紀錄。現有對局不受影響。");
    }
    updateObservationStatus();
  };

  const strategyContext = () => ({
    ...rules.strategyContext(state.match, state.round),
    difficulty: state.difficulty,
    mode: state.mode,
  });

  const prepareComputerNumberCard = () => {
    if (state.round.cpuRemaining.length === 0 || state.round.playerRemaining.length === 0) {
      state.round.pendingNumber = null;
      return;
    }
    const strategicCard = strategyAvailable()
      ? window.ComputerStrategy.chooseNumberCard(strategyContext())
      : null;
    state.round.pendingNumber = state.round.cpuRemaining.includes(strategicCard)
      ? strategicCard
      : randomChoice(state.round.cpuRemaining);
  };

  const prepareComputerFunctionAction = () => {
    if (!state.isAdvanced || state.match.cpuCards.length === 0) {
      state.advanced.pendingCpuAction = null;
      return;
    }
    const strategicAction = strategyAvailable()
      ? window.ComputerStrategy.chooseFunctionAction(strategyContext())
      : null;
    state.advanced.pendingCpuAction = rules.validActions([strategicAction], state.match.cpuCards)
      ? strategicAction
      : { card: randomChoice(state.match.cpuCards), position: Math.floor(Math.random() * TOTAL_ROUNDS) + 1 };
  };

  const clearAdvancedSelection = () => {
    state.advanced.selectedCard = null;
    state.advanced.selectedPos = null;
  };

  const chooseAdvancedCard = (card) => {
    if (!state.canChooseFunction || !state.match.playerCards.includes(card)) return;
    state.advanced.selectedCard = state.advanced.selectedCard === card ? null : card;
    board.renderSelection();
  };

  const chooseAdvancedPosition = (pos) => {
    if (!state.canChooseFunction || !Number.isInteger(pos) || pos < 1 || pos > TOTAL_ROUNDS) return;
    state.advanced.selectedPos = state.advanced.selectedPos === pos ? null : pos;
    board.renderSelection();
  };

  const startRound = () => {
    state.round = rules.createNumberRound();
    state.advanced.pendingCpuAction = null;
    clearAdvancedSelection();
    board.resetRound();
    view.startRound();
    prepareComputerNumberCard();
  };

  const startNextMajorRound = () => {
    if (!state.settled || state.advanced.matchFinished) return false;
    state.match.majorRound += 1;
    startRound();
    return true;
  };

  const settleAdvancedMajorRound = () => {
    if (!state.canChooseFunction) return;
    const cpuAction = state.advanced.pendingCpuAction;
    const playerAction = { card: state.advanced.selectedCard, position: state.advanced.selectedPos };
    if (!cpuAction || !rules.validActions([playerAction], state.match.playerCards)) return;

    const context = strategyContext();
    const resolved = rules.resolveDisplayBoard(state.round, cpuAction, playerAction);
    const result = rules.finishMajorRound(state.match, resolved, cpuAction, playerAction);
    state.advanced.pendingCpuAction = null;
    state.advanced.matchFinished = result.winner !== null;
    const tone = playerTone(result.winner ?? result.cpuWins - result.playerWins);
    if (state.advanced.matchFinished) state.playerRecord[tone] += 1;

    if (strategyAvailable()) {
      window.ComputerStrategy.recordNumberSequence(MODE.ADVANCED, context.playerBoard, context.cpuBoard);
      window.ComputerStrategy.recordFunctionAction(MODE.ADVANCED, playerAction.card, playerAction.position, context);
      updateObservationStatus();
    }

    clearAdvancedSelection();
    board.renderAdvancedEffects(resolved, cpuAction, playerAction);
    board.renderAdvancedCardOptions();
    view.showAdvancedResult(result, cpuAction, playerAction, tone);
  };

  const finalizeBasicGame = () => {
    const { cpuBoard, playerBoard } = state.round;
    const result = rules.countBoardResult(cpuBoard, playerBoard);
    const tone = playerTone(result.cpuWins - result.playerWins);
    state.playerRecord[tone] += 1;
    if (strategyAvailable()) {
      window.ComputerStrategy.recordNumberSequence(MODE.BASIC, playerBoard, cpuBoard);
      updateObservationStatus();
    }
    view.showBasicResult(result, tone);
  };

  const playRound = (playerValue, input) => {
    if (state.settled) return;
    const turn = rules.playNumber(state.round, playerValue);
    if (!turn) return;
    board.renderTurn(turn, playerValue, input);
    if (state.round.playerRemaining.length) {
      prepareComputerNumberCard();
      view.promptNextNumber();
    } else if (state.isAdvanced) {
      prepareComputerFunctionAction();
      board.renderAdvancedCardOptions();
      view.promptFunction();
    } else {
      finalizeBasicGame();
    }
  };

  const resetMatch = () => {
    state.match = rules.createMatch();
    state.advanced.matchFinished = false;
    board.clearHistory();
    startRound();
    updateObservationStatus();
    if (!strategyAvailable()) view.setHint("策略檔未載入，目前已切換為隨機出牌；遊戲仍可正常進行。");
  };

  const setMode = (mode) => {
    state.mode = mode;
    view.renderMode();
    resetMatch();
  };

  const applyDifficulty = (difficulty) => {
    state.difficulty = difficulty;
    view.renderDifficulty(difficulty);
    try {
      window.localStorage.setItem(DIFFICULTY_STORAGE_KEY, difficulty);
    } catch (_error) {
      // The game remains fully playable when browser storage is unavailable.
    }
  };

  const setDifficulty = (difficulty, label) => {
    if (!Object.values(DIFFICULTY).includes(difficulty)) return;
    const hadProgress = state.hasProgress;
    applyDifficulty(difficulty);
    resetMatch();
    view.setHint(hadProgress
      ? `已切換為${label}難度，並重新開始本場對局。`
      : `已切換為${label}難度。`);
  };

  window.bindClassicControls({
    state, view, playRound, chooseAdvancedCard, chooseAdvancedPosition, settleAdvancedMajorRound,
    startNextMajorRound, resetMatch, setMode, setDifficulty, clearObservations,
  });
  applyDifficulty(state.difficulty);
  setMode(MODE.BASIC);
  view.updateScoreboardView();
})();
