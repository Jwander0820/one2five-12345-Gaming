(() => {
  const rules = window.GameRules;
  const dealerStrategy = window.DealerStrategy;
  const progress = window.ChallengeProgress;
  const strategy = window.ComputerStrategy;
  const catalog = window.ChallengeDealers;
  const testRounds = new Map();
  const history = progress?.debug ? {
    saveRound: (record) => testRounds.set(record.id, record),
    listRounds: () => [...testRounds.values()],
  } : window.ChallengeHistory;

  if (!rules || !dealerStrategy || !strategy?.available || !window.PlayingCards || !window.GameAssets || !catalog?.list?.length ||
      !progress || !window.ChallengeLobby || !history || !window.CardInput || !window.createChallengeBoard ||
      !window.createChallengePresentation || !window.bindChallengeControls || (progress.debug && !window.ChallengeDebug)) {
    const statusEl = document.getElementById("turn-status");
    if (statusEl) statusEl.textContent = "對戰系統未能載入，請重新整理。";
    return;
  }

  const state = {
    dealer: catalog.defaultDealer,
    phase: "lobby",
    get selectedFunction() {
      return { card: this.match.playerCards[this.selectedCardIndex], position: this.selectedPosition };
    },
    get matchPointSide() {
      if (this.match.majorRound >= 4) return "final";
      const player = this.match.majorScore.player === 1;
      const cpu = this.match.majorScore.cpu === 1;
      if (player && cpu) return "both";
      if (player) return "player";
      if (cpu) return "cpu";
      return "";
    },
  };

  let matchVersion = 0;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const pause = (ms, dialogue = false) => new Promise((resolve) => {
    setTimeout(resolve, debug?.skip || (reduceMotion.matches && !dialogue) ? 0 : ms);
  });

  const table = window.createChallengeBoard(state);
  const presentation = window.createChallengePresentation({ state, catalog, progress, pause });

  const setPhase = (phase) => {
    state.phase = phase;
    table.renderPhase();
  };

  const cancelPending = () => {
    matchVersion += 1;
    debug?.cancelStep();
    presentation.cancel();
  };

  const openLobby = () => {
    cancelPending();
    setPhase("lobby");
    table.leaveTable();
    const url = new URL(window.location.href);
    url.searchParams.delete("dealer");
    url.searchParams.delete("phase");
    window.history.replaceState({}, "", url);
    lobby.show();
  };

  const strategyContext = () => ({
    ...rules.strategyContext(state.match, state.round),
    mode: "advanced",
    difficulty: state.dealer.difficulty,
    firstJoker: state.dealer.algorithm === "rouge" && !progress.discoveries.firstJokerPlayed,
  });

  const prepareOpponent = () => {
    state.round.pendingNumber = state.opponent.chooseNumberCard(strategyContext());
  };

  const updateSelection = () => {
    if (state.selectedCardIndex !== null && state.selectedPosition) presentation.reactToSelection();
    table.renderSelection();
  };

  const selectCard = (index) => {
    if (state.phase !== "function" || !state.match.playerCards[index]) return;
    state.selectedCardIndex = index;
    updateSelection();
  };

  const selectPosition = (position) => {
    if (state.phase !== "function" || !Number.isInteger(position) || position < 1 || position > rules.numberCards.length) return;
    state.selectedPosition = position;
    updateSelection();
  };

  const beginFunctionPhase = () => {
    setPhase("function");
    const context = strategyContext();
    const decision = state.opponent.chooseFunctionAction({ ...context, inspect: debug?.inspect });
    state.pendingFunction = rules.asActions(decision).map((move) => ({ effect: "activate", ...move }));
    if (!rules.validActions(state.pendingFunction, state.match.cpuCards, state.match.functionPlay)) {
      throw new RangeError("關主選擇了無效的功能牌");
    }
    if (debug) state.pendingFunction = debug.lockDecision(state.pendingFunction, state.match);
  };

  const playCard = (value, input) => {
    if (state.phase !== "number") return;
    const turn = rules.playNumber(state.round, value);
    if (!turn) return;
    if (!state.round.playerRemaining.length) beginFunctionPhase();
    presentation.reactToTurn(value, turn, turn.payoff > 0 && state.opponent.readingPlayer?.());
    table.renderTurn(turn, value, input);
    if (state.phase === "number") prepareOpponent();
  };

  const animateResolution = async (resolution, isCurrent) => {
    const { context, cpuActions, playerAction, board, order } = resolution;
    setPhase("settling");
    presentation.cancelDealerLines();
    table.beginResolution(resolution);
    await pause(350);
    if (!isCurrent()) return;
    await presentation.revealCards(cpuActions, playerAction, isCurrent);
    if (!isCurrent()) return;

    debug?.showOrder(order);
    for (const [i, step] of board.steps.entries()) {
      if (debug?.stepping) await debug.waitForStep();
      if (!isCurrent()) return;
      table.renderStep(step, i, resolution);
      await pause(590);
      if (!isCurrent()) return;
      if (step.event.side === "cpu" && context.firstJoker) progress.discover("firstJokerPlayed");
    }
  };

  const recordRound = ({ context, cpuActions, playerAction, board }, { cpuWins, playerWins, roundWinner, winner }) => {
    state.played.push(...cpuActions.map((action) => ({ ...action, round: state.match.majorRound })));
    const record = {
      id: `${state.matchId}.${state.match.majorRound}`,
      matchId: state.matchId,
      stageId: state.dealer.id,
      stagePhase: state.dealer.awakened ? 2 : 1,
      majorRound: state.match.majorRound,
      recordedAt: Date.now(),
      deal: state.match.deal,
      context: { ...context, useCampaignHistory: Boolean(state.opponent.useCampaignHistory) },
      cpuActions,
      events: board.events,
      playerAction,
      cpuWins,
      playerWins,
    };
    history.saveRound(record);
    state.opponent.observe?.(record);
    state.majorResults.push(roundWinner);
    if (winner === -1) progress.recordWin(state.dealer.id, state.match.majorScore, state.dealer.awakened);
  };

  const settleMajorRound = async () => {
    if (state.phase !== "function") return false;
    const playerAction = state.selectedFunction;
    if (!rules.validActions([playerAction], state.match.playerCards)) return false;
    const version = matchVersion;
    const isCurrent = () => version === matchVersion;
    const cpuActions = state.pendingFunction;
    const context = strategyContext();
    const board = rules.resolveDisplayBoard(context, cpuActions, playerAction);
    const order = board.events.map(table.effectLabel).join(" → ");
    const resolution = { context, cpuActions, playerAction, board, order };

    await animateResolution(resolution, isCurrent);
    // 演出中離桌或重新發牌時，舊局不能扣牌、寫入牌譜或改變新桌。
    if (!isCurrent()) return false;
    const result = rules.finishMajorRound(state.match, board, cpuActions, playerAction);
    recordRound(resolution, result);
    const finished = result.winner !== null;
    state.nextStage = result.winner === -1 && !state.dealer.awakened ? catalog.nextAfter(state.dealer) : null;
    setPhase(finished ? "finished" : "between");
    debug?.render(state.match);
    const outcome = finished ? (result.winner < 0 ? "player" : result.winner > 0 ? "cpu" : "tie") : result.roundWinner;
    table.renderRoundResult(resolution, result, outcome, progress.allCleared(catalog.list));
    presentation.reactToResult(outcome, finished);
    return true;
  };

  const startMajorRound = () => {
    debug?.beginRound(state.match);
    setPhase("number");
    state.round = rules.createNumberRound(state.match.deal);
    state.selectedCardIndex = null;
    state.selectedPosition = null;
    state.pendingFunction = null;
    table.startRound();
    debug?.render(state.match);
    prepareOpponent();
    presentation.startRound(state.matchPointSide);
  };

  const resetMatch = (scenario) => {
    cancelPending();
    state.matchId = window.crypto.randomUUID?.() ?? window.crypto.getRandomValues(new Uint32Array(4)).join("-");
    state.match = rules.createMatch(state.dealer.deck, state.dealer.functionPlay);
    state.opponent = dealerStrategy.create(state.dealer, state.match.deal, history);
    state.majorResults = [];
    state.played = [];
    state.nextStage = null;
    if (scenario && debug) debug.prepare(state, scenario);
    startMajorRound();
  };

  const startIntro = () => {
    presentation.sayIntro();
    table.focusHand();
  };

  const enterStage = (dealerId, { showIntro = true, awakened = false } = {}) => {
    const dealer = catalog.byId(dealerId) ?? catalog.defaultDealer;
    if (awakened && !["ready", "cleared"].includes(progress.phase2Status(catalog.list, dealerId))) return;
    state.dealer = awakened ? catalog.awaken(dealer) : dealer;
    debug?.select(state.dealer);
    presentation.showDealer();
    lobby.hide();

    const url = new URL(window.location.href);
    url.searchParams.set("dealer", state.dealer.id);
    if (progress.debug && awakened) url.searchParams.set("phase", "2");
    else url.searchParams.delete("phase");
    window.history.replaceState({}, "", url);

    resetMatch();
    table.enterTable(showIntro);
    if (!showIntro) startIntro();
  };

  const advance = (fromKeyboard) => {
    if (state.phase === "between") {
      state.match.majorRound += 1;
      startMajorRound();
    } else if (state.phase === "finished") {
      if (state.nextStage) {
        enterStage(state.nextStage.id);
        return;
      }
      resetMatch();
      presentation.sayIntro();
    } else {
      return;
    }
    if (fromKeyboard) table.focusHand();
  };

  const lobby = window.ChallengeLobby.create({ dealers: catalog.list, progress, history, enterStage });
  const debug = progress.debug ? window.ChallengeDebug.create({ catalog, progress, enterStage, resetMatch }) : null;
  window.bindChallengeControls({
    state, playCard, selectCard, selectPosition, settleMajorRound, advance, openLobby, startIntro,
    dismissCameo: presentation.dismissCameo,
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
