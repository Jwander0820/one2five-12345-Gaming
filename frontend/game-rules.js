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

  // 策略搜尋只搬動牌。需要顯示效果時，由呼叫端記錄每次搬動的實體牌。
  const resolveFunctionActions = (cpuBoard, playerBoard, cpuAction, playerAction, onEffect) => {
    let cpu = [...cpuBoard];
    let player = [...playerBoard];

    const shift = (board, action, side) => {
      if (action.card !== "J" && action.card !== "Q") return;
      const i = action.position - 1;
      const j = (i + (action.card === "J" ? -1 : 1) + board.length) % board.length;
      onEffect?.(side, action, [board[i], board[j]]);
      [board[i], board[j]] = [board[j], board[i]];
    };
    const cross = (action, side) => {
      if (action.card !== "K") return;
      const i = action.position - 1;
      onEffect?.(side, action, [player[i], cpu[i]]);
      [player[i], cpu[i]] = [cpu[i], player[i]];
    };
    const flip = (action, side) => {
      if (action.card !== "JK") return;
      onEffect?.(side, action, [...player, ...cpu]);
      [player, cpu] = [cpu, player];
    };
    shift(player, playerAction, "player");
    shift(cpu, cpuAction, "cpu");
    cross(playerAction, "player");
    cross(cpuAction, "cpu");
    flip(playerAction, "player");
    flip(cpuAction, "cpu");
    return { cpuBoard: cpu, playerBoard: player };
  };

  const resolveDisplayBoard = (round, cpuAction, playerAction) => {
    const physicalCards = (values, source) => values.map((value) => ({ value, source, effects: [] }));
    const events = [];
    const board = resolveFunctionActions(
      physicalCards(round.cpuBoard, "cpu"), physicalCards(round.playerBoard, "player"),
      cpuAction, playerAction, (side, action, affected) => {
        events.push({ side, ...action });
        affected.forEach((card) => card.effects.push(action.card));
      },
    );
    return { ...board, events };
  };

  const advancedMatchWinner = (cpu, player, majorRound, minorLead) => {
    if (cpu >= 2 || player >= 2 || (majorRound >= 3 && cpu !== player) || majorRound >= 4) {
      return Math.sign(cpu - player) || Math.sign(minorLead);
    }
    return null;
  };

  const createMatch = (config) => {
    const deal = config ? decks.create(config) : decks.standard;
    return {
      deal,
      settledRound: 0,
      majorRound: 1,
      majorScore: { cpu: 0, player: 0, draw: 0 },
      minorScore: { cpu: 0, player: 0, draw: 0 },
      cpuCards: [...deal.cpu.functions],
      playerCards: [...deal.player.functions],
    };
  };

  const finishMajorRound = (match, board, cpuCard, playerCard) => {
    if (match.majorRound === match.settledRound) throw new RangeError("本大局已經結算");
    if (board.cpuBoard.length !== match.deal.cpu.numbers.length || board.playerBoard.length !== match.deal.player.numbers.length ||
        !match.cpuCards.includes(cpuCard) || !match.playerCards.includes(playerCard)) {
      throw new RangeError("大局結算需要完整盤面與雙方尚未使用的功能卡");
    }
    const { cpuWins, playerWins, draws } = countBoardResult(board.cpuBoard, board.playerBoard);
    const roundWinner = cpuWins > playerWins ? "cpu" : playerWins > cpuWins ? "player" : "tie";
    match.majorScore[roundWinner === "tie" ? "draw" : roundWinner] += 1;
    match.minorScore.cpu += cpuWins;
    match.minorScore.player += playerWins;
    match.minorScore.draw += draws;
    match.cpuCards = decks.spendOne(match.cpuCards, cpuCard);
    match.playerCards = decks.spendOne(match.playerCards, playerCard);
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
    createMatch, finishMajorRound,
  });
})();
