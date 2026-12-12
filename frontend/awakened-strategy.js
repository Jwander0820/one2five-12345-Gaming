// 覺醒策略只讀已揭開的數字、剩餘牌、比分與先前的牌譜。
(() => {
  const rules = window.GameRules;
  const { register } = window.DealerStrategy;
  const { chooseBest, chooseNumberCard } = window.HandStrategy;
  const action = (card, position, effect = "activate") => ({ card, position, effect });
  const laneCount = rules.numberCards.length;
  const placements = (cards) => [...new Set(cards)].flatMap((card) =>
    Array.from({ length: card === "JK" ? 1 : laneCount }, (_, i) => action(card, i + 1)));

  // 每張實體牌等機率。合併相同回覆時保留副本權重，JK 只算一個落點。
  const replyDistribution = ({ playerCards }, sample) => {
    const copies = new Map();
    for (const card of playerCards) copies.set(card, (copies.get(card) ?? 0) + 1);
    const jokers = copies.get("JK") ?? 0;
    const others = playerCards.length - jokers;
    const prior = jokers / playerCards.length;
    // 露玖有觀察資料且玩家可選擇是否出 JK 時，以四筆假想觀察平滑。
    const rate = sample && jokers > 0 && others > 0
      ? (sample.flips + 4 * prior) / (sample.count + 4) : prior;
    const replies = placements(playerCards).map((reply) => ({
      reply, probability: reply.card === "JK" ? rate : (1 - rate) * copies.get(reply.card) / others / laneCount,
    }));
    return { replies, rate };
  };

  const evaluate = (context, actions, replies) => {
    let mean = 0;
    let worst = Infinity;
    let result = 0;
    let match = 0;
    let certainWin = true;
    for (const { reply, probability } of replies) {
      const board = rules.resolveFunctionActions(context.cpuBoard, context.playerBoard, actions, reply);
      const { cpuWins, playerWins } = rules.countBoardResult(board.cpuBoard, board.playerBoard);
      const margin = cpuWins - playerWins;
      const winner = rules.advancedMatchWinner(
        context.cpuMajorScore + Number(margin > 0), context.playerMajorScore + Number(margin < 0),
        context.majorRound, context.minorLead + margin,
      );
      mean += probability * margin;
      result += probability * Math.sign(margin);
      match += probability * (winner ?? 0);
      worst = Math.min(worst, margin);
      if (winner !== 1) certainWin = false;
    }
    return { actions, mean, worst, result, match, certainWin };
  };

  const choose = (context, options, rng) => {
    context.inspect?.(options);
    return chooseBest(options, (option) => Math.round(option.score * 1e7), rng).actions;
  };

  register("vesper", () => ({
    chooseNumberCard,
    chooseFunctionAction(context, rng = Math.random) {
      const { replies } = replyDistribution(context);
      const options = placements(context.cpuCards).map((move) => {
        const value = evaluate(context, [move], replies);
        return { ...value, score: value.worst * 12 + value.mean };
      });
      return choose(context, options, rng);
    },
  }));

  register("morga", () => ({
    chooseNumberCard({ cpuBoard, playerBoard, cpuRemaining, playerRemaining }, rng = Math.random) {
      // K 必須用掉。若先前都贏了，就要計入交換最弱一路的代價。
      const previous = cpuBoard.map((card, i) => rules.roundPayoff(card, playerBoard[i]));
      return chooseBest(cpuRemaining, (card) => playerRemaining.reduce((sum, other) => {
        const margin = rules.roundPayoff(card, other);
        return sum + margin - 2 * Math.min(margin, ...previous);
      }, 0), rng);
    },
    chooseFunctionAction(context, rng = Math.random) {
      const { replies } = replyDistribution(context);
      const options = placements(context.cpuCards).map((move) => {
        const value = evaluate(context, [move], replies);
        return { ...value, score: 1000 * value.result + value.mean };
      });
      return choose(context, options, rng);
    },
  }));

  // 只在玩家還可選 JK 的大局學習，按功能階段前的領先方與雙方賽點分組。
  const situation = (context) => {
    const { cpuWins, playerWins } = rules.countBoardResult(context.cpuBoard, context.playerBoard);
    return [Math.sign(playerWins - cpuWins), context.playerMajorScore, context.cpuMajorScore].join("/");
  };

  register("rouge", ({ dealer, history }) => {
    const samples = new Map();
    const observe = ({ stageId, context, playerAction }) => {
      if (!dealer.historyStages.includes(stageId) || !context.playerCards.includes("JK") ||
          context.playerCards.every((card) => card === "JK")) return;
      const key = situation(context);
      const sample = samples.get(key) ?? { flips: 0, count: 0 };
      sample.count++;
      if (playerAction.card === "JK") sample.flips++;
      samples.set(key, sample);
    };
    history.listRounds().forEach(observe);
    return {
      observe,
      readingPlayer: () => samples.size > 0,
      chooseNumberCard(context, rng = Math.random) {
        const { cpuRemaining, playerRemaining, scoreDiff } = context;
        return chooseBest(cpuRemaining, (card) => playerRemaining.reduce((sum, other) => {
          const diff = scoreDiff + rules.roundPayoff(card, other);
          return sum + (context.firstJoker ? -diff : Math.abs(diff));
        }, 0), rng);
      },
      chooseFunctionAction(context, rng = Math.random) {
        const { replies, rate } = replyDistribution(context, samples.get(situation(context)));
        const options = (context.firstJoker ? ["activate"] : ["activate", "discard"]).map((effect) => {
          const value = evaluate(context, [action("JK", 1, effect)], replies);
          return { ...value, rate, score: 10 * value.match + 3 * value.result + value.mean };
        });
        context.inspect?.(options);
        if (options.length === 1) return options[0].actions;
        const difference = options[0].score - options[1].score;
        const chance = Math.abs(difference) >= 1.5 ? Number(difference > 0) : 1 / (1 + Math.exp(-2 * difference));
        return options[rng() < chance ? 0 : 1].actions;
      },
    };
  });

  // 用十個不同的牌位計算排列。玩家的換位只動自己那排，K 與 JK 在各自
  // 順位內可交換，因此相同的關主排列及消耗對任一玩家回覆都等價。
  const jestaCache = new Map();
  const jestaMoves = (cards) => {
    const key = [...cards].sort().join(",");
    if (jestaCache.has(key)) return jestaCache.get(key);
    const moves = new Map();
    const add = (actions, remaining) => {
      const board = rules.resolveFunctionActions([1, 2, 3, 4, 5], [6, 7, 8, 9, 10], actions, {});
      const identity = [board.cpuBoard, board.playerBoard, [...remaining].sort()].join("/");
      if (moves.has(identity)) return;
      const types = new Set(remaining);
      const reserve = types.size + Number(types.has("K")) + Number(types.has("JK"));
      moves.set(identity, { actions, reserve });
    };
    for (const first of placements(cards)) {
      const rest = window.GameDecks.spendOne(cards, first.card);
      add([first], rest);
      for (const second of placements(rest)) {
        add([first, second], window.GameDecks.spendOne(rest, second.card));
      }
    }
    const options = [...moves.values()];
    jestaCache.set(key, options);
    return options;
  };

  register("jesta", () => ({
    chooseNumberCard,
    chooseFunctionAction(context, rng = Math.random) {
      const { replies } = replyDistribution(context);
      const saveCards = context.majorRound < 4 && !context.playerMajorScore && !context.cpuMajorScore;
      const options = jestaMoves(context.cpuCards).map(({ actions, reserve }) => {
        const value = evaluate(context, actions, replies);
        // 有後續大局時，在戰果相近的候選間為省下一張牌保留少量價值。
        const bonus = saveCards ? 0.15 * reserve + (actions.length === 1 ? 0.1 : 0) : 0;
        const score = (value.certainWin ? 1000 : 0) + 100 * value.match +
          10 * value.result + value.worst + 0.35 * value.mean + bonus;
        return { ...value, bonus, score };
      });
      return choose(context, options, rng);
    },
  }));
})();
