(() => {
  const decks = window.GameDecks;
  const { numbers: numberCards, functions: functionCards } = decks.standard.player;
  const cardValue = (card) => card?.value ?? card;

  // 正值表示電腦勝，負值表示玩家勝。
  const roundPayoff = (cpu, player) => {
    if (cpu === player) return 0;
    if ((cpu === 1 && player === 5) || (cpu === 2 && player === 4)) return 1;
    if ((player === 1 && cpu === 5) || (player === 2 && cpu === 4)) return -1;
    return cpu > player ? 1 : -1;
  };

  const createNumberRound = (deal = decks.standard) => ({
    cpuRemaining: [...deal.cpu.numbers], playerRemaining: [...deal.player.numbers],
    cpuBoard: [], playerBoard: [], pendingNumber: null, scoreDiff: 0,
  });

  const playNumber = (round, playerValue) => {
    const cpuValue = round.pendingNumber;
    if (!round.playerRemaining.includes(playerValue) || !round.cpuRemaining.includes(cpuValue)) return null;

    const index = round.playerBoard.length;
    const payoff = roundPayoff(cpuValue, playerValue);
    round.cpuRemaining = decks.spendOne(round.cpuRemaining, cpuValue);
    round.playerRemaining = decks.spendOne(round.playerRemaining, playerValue);
    round.cpuBoard.push(cpuValue);
    round.playerBoard.push(playerValue);
    round.scoreDiff += payoff;
    round.pendingNumber = null;
    return { index, cpuValue, payoff };
  };

  const countBoardResult = (cpuBoard, playerBoard) => {
    const score = { cpuWins: 0, playerWins: 0, draws: 0 };
    for (let i = 0; i < Math.min(cpuBoard.length, playerBoard.length); i += 1) {
      const payoff = roundPayoff(cardValue(cpuBoard[i]), cardValue(playerBoard[i]));
      if (payoff > 0) score.cpuWins += 1;
      else if (payoff < 0) score.playerWins += 1;
      else score.draws += 1;
    }
    return score;
  };

  const singlePlay = Object.freeze({ cardsPerRound: 1, allowDiscard: false });
  // 舊關卡的固定張數等同上下限相同。
  const cardLimits = (play) => ({
    min: play.minCards ?? play.cardsPerRound,
    max: play.maxCards ?? play.cardsPerRound,
  });
  const asActions = (value) => Array.isArray(value) ? value : [value];
  const validActions = (actions, available, play = singlePlay) => {
    const { min, max } = cardLimits(play);
    if (!Array.isArray(actions) || !(actions.length >= min && actions.length <= max)) return false;
    return Array.from(actions).every((action) => functionCards.includes(action?.card) &&
      Number.isInteger(action.position) && action.position >= 1 && action.position <= numberCards.length &&
      (action.effect === undefined || action.effect === "activate" ||
        (action.effect === "discard" && play.allowDiscard && action.card === "JK"))) &&
      decks.containsCards(available, actions.map(({ card }) => card));
  };

  // 各順位依序掃過玩家、關主的出牌。搜尋不需要建立事件或中間盤面。
  const priority = { J: 0, Q: 0, K: 1, JK: 2 };
  const resolveFunctionActions = (cpuBoard, playerBoard, cpuAction, playerAction, onEffect) => {
    let cpu = [...cpuBoard];
    let player = [...playerBoard];
    const actions = asActions(cpuAction);
    for (let rank = 0; rank < 3; rank++) {
      for (let slot = -1; slot < actions.length; slot++) {
        const action = slot < 0 ? playerAction : actions[slot];
        if (priority[action.card] !== rank || action.effect === "discard") continue;
        const i = action.position - 1;
        const side = slot < 0 ? "player" : "cpu";
        let affected;
        if (rank === 0) {
          const board = slot < 0 ? player : cpu;
          const j = (i + (action.card === "J" ? -1 : 1) + board.length) % board.length;
          if (onEffect) affected = [board[i], board[j]];
          [board[i], board[j]] = [board[j], board[i]];
        } else if (rank === 1) {
          if (onEffect) affected = [player[i], cpu[i]];
          [player[i], cpu[i]] = [cpu[i], player[i]];
        } else {
          if (onEffect) affected = [...player, ...cpu];
          [player, cpu] = [cpu, player];
        }
        onEffect?.(side, action, affected, cpu, player, slot);
      }
    }
    return { cpuBoard: cpu, playerBoard: player };
  };

  const resolveDisplayBoard = (round, cpuAction, playerAction) => {
    const physicalCards = (values, source) => values.map((value) => ({ value, source, effects: [] }));
    const snapshot = (cards) => cards.map((card) => ({ ...card, effects: [...card.effects] }));
    const events = [];
    const steps = [];
    const board = resolveFunctionActions(
      physicalCards(round.cpuBoard, "cpu"), physicalCards(round.playerBoard, "player"),
      cpuAction, playerAction, (side, action, affected, cpu, player, slot) => {
        const event = { side, ...action };
        if (side === "cpu" && Array.isArray(cpuAction)) event.order = slot + 1;
        events.push(event);
        affected.forEach((card) => card.effects.push(action.card));
        steps.push({ event, cpuBoard: snapshot(cpu), playerBoard: snapshot(player) });
      },
    );
    return { ...board, events, steps };
  };

  const advancedMatchWinner = (cpu, player, majorRound, minorLead) => {
    if (cpu >= 2 || player >= 2 || (majorRound >= 3 && cpu !== player) || majorRound >= 4) {
      return Math.sign(cpu - player) || Math.sign(minorLead);
    }
    return null;
  };

  const createMatch = (config, functionPlay = singlePlay) => {
    const deal = config ? decks.create(config) : decks.standard;
    const { min, max } = cardLimits(functionPlay);
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || min > max) {
      throw new RangeError("每大局出牌張數範圍不合法");
    }
    if (deal.cpu.functions.length < 4 * max) {
      throw new RangeError("關主需有足夠四大局的功能牌");
    }
    return {
      deal,
      functionPlay,
      settledRound: 0,
      majorRound: 1,
      majorScore: { cpu: 0, player: 0, draw: 0 },
      minorScore: { cpu: 0, player: 0, draw: 0 },
      cpuCards: [...deal.cpu.functions],
      playerCards: [...deal.player.functions],
    };
  };

  const finishMajorRound = (match, board, cpuAction, playerAction) => {
    if (match.majorRound === match.settledRound) throw new RangeError("本大局已經結算");
    // 基礎對戰及既有呼叫端只傳已經結算過的牌名。
    const legacy = (action) => typeof action === "string" ? { card: action, position: 1 } : action;
    const actions = asActions(legacy(cpuAction));
    const player = legacy(playerAction);
    if (board.cpuBoard.length !== match.deal.cpu.numbers.length || board.playerBoard.length !== match.deal.player.numbers.length ||
        !validActions(actions, match.cpuCards, match.functionPlay) || !validActions([player], match.playerCards)) {
      throw new RangeError("大局結算需要完整盤面、合法的出牌數量、效果與落點");
    }
    const cpuCards = actions.reduce((cards, action) => decks.spendOne(cards, action.card), match.cpuCards);
    const playerCards = decks.spendOne(match.playerCards, player.card);
    const { cpuWins, playerWins, draws } = countBoardResult(board.cpuBoard, board.playerBoard);
    const roundWinner = cpuWins > playerWins ? "cpu" : playerWins > cpuWins ? "player" : "tie";
    match.majorScore[roundWinner === "tie" ? "draw" : roundWinner] += 1;
    match.minorScore.cpu += cpuWins;
    match.minorScore.player += playerWins;
    match.minorScore.draw += draws;
    match.cpuCards = cpuCards;
    match.playerCards = playerCards;
    match.settledRound = match.majorRound;
    const winner = advancedMatchWinner(
      match.majorScore.cpu, match.majorScore.player, match.majorRound,
      match.minorScore.cpu - match.minorScore.player,
    );
    return { cpuWins, playerWins, draws, roundWinner, winner };
  };

  window.GameRules = Object.freeze({
    numberCards, functionCards, cardValue, roundPayoff, createNumberRound, playNumber,
    countBoardResult, resolveFunctionActions, resolveDisplayBoard, advancedMatchWinner,
    createMatch, finishMajorRound, validActions, asActions, singlePlay, cardLimits,
  });
})();
