(() => {
  const strategy = window.ComputerStrategy;
  const MIND_READER_THRESHOLD = 0.15;

  const readingPlayer = (profile) =>
    profile === "mind_reader" &&
    strategy.getCampaignCounterWeight() >= MIND_READER_THRESHOLD;

  // Only adjust the expert's legal options. Sampling by total weight normalizes the distribution.
  const sampleDealerAction = (distribution, multiplier) => {
    const choices = distribution.filter(({ probability }) => probability > 0);
    const weights = choices.map((entry) => entry.probability * multiplier(entry));
    let roll = Math.random() * weights.reduce((total, weight) => total + weight, 0);
    for (let index = 0; index < choices.length; index += 1) {
      roll -= weights[index];
      if (roll < 0) return choices[index].action;
    }
    return choices.at(-1)?.action;
  };

  const safeExpertChoices = (distribution, threshold) => {
    const candidates = distribution.filter(({ probability }) => probability >= threshold);
    return candidates.length ? candidates : distribution;
  };

  const chooseNumberCard = (profile, context) => {
    if (!profile) return strategy.chooseNumberCard(context);

    const planningSeed = Math.floor(Math.random() * (window.COMPUTER_STRATEGY_POLICY.planningModulus - 1));
    const distribution = strategy.expertNumberDistribution({ ...context, planningSeed });
    if (profile === "wildcard") {
      return sampleDealerAction(safeExpertChoices(distribution, 0.05), ({ action }) => {
        const counter = { 1: 5, 2: 4 }[action];
        const canCounter = counter && context.playerRemaining.includes(counter);
        return (action === 3 ? 1 : 1.35) * (canCounter ? 1.15 : 1);
      });
    }
    return sampleMindReader(distribution, context.useCampaignHistory && readingPlayer(profile));
  };

  const sampleMindReader = (distribution, sharpen) => {
    return sampleDealerAction(distribution, ({ probability }) => sharpen ? probability ** 0.6 : 1);
  };

  const chooseFunctionAction = (profile, context) => {
    if (!profile) return strategy.chooseFunctionAction(context);

    const distribution = strategy.expertFunctionDistribution(context);
    if (profile === "wildcard") {
      return sampleDealerAction(safeExpertChoices(distribution, 0.06), ({ action }) =>
        ({ JK: 2.2, K: 1.6 }[action.card] ?? 1));
    }
    return sampleMindReader(distribution, context.useCampaignHistory && readingPlayer(profile));
  };

  const createStandard = ({ dealer, deal, history }) => {
    if (!window.GameDecks.isStandard(deal)) {
      throw new RangeError(`標準演算法無法處理關卡 ${dealer.id} 的起手牌`);
    }

    const stages = dealer.historyStages;
    const useCampaignHistory = Array.isArray(stages);
    const accepts = (record) => stages.includes(record.stageId)
      && window.GameDecks.isStandard(record.deal ?? window.GameDecks.standard);
    if (useCampaignHistory) strategy.loadCampaignHistory(history.listRounds().filter(accepts));
    return {
      chooseNumberCard: (context) => chooseNumberCard(dealer.aiProfile, { ...context, useCampaignHistory }),
      chooseFunctionAction: (context) => chooseFunctionAction(dealer.aiProfile, { ...context, useCampaignHistory }),
      readingPlayer: () => useCampaignHistory && readingPlayer(dealer.aiProfile),
      useCampaignHistory,
      observe: (record) => {
        if (useCampaignHistory && accepts(record)) strategy.learnCampaignRound(record);
      },
    };
  };

  const algorithms = new Map([
    ["standard", createStandard],
    ["hand", () => window.HandStrategy],
  ]);

  const register = (name, factory) => {
    if (typeof name !== "string" || !name.trim() || typeof factory !== "function" || algorithms.has(name)) {
      throw new TypeError("關卡演算法需要獨立名稱與建立函式");
    }
    algorithms.set(name, factory);
  };

  // 每場只建立一次，消耗最後一對重複牌也不會切換演算法。
  const create = (dealer, deal, history) => {
    const name = dealer.algorithm ?? (window.GameDecks.isStandard(deal) ? "standard" : "hand");
    const factory = algorithms.get(name);
    if (!factory) throw new RangeError(`未知的關卡演算法：${name}`);
    const opponent = factory({ dealer, deal, history });
    if (typeof opponent?.chooseNumberCard !== "function" || typeof opponent.chooseFunctionAction !== "function") {
      throw new TypeError(`${name} 需要提供數字牌與功能牌的選牌方法`);
    }
    return opponent;
  };

  window.DealerStrategy = { create, register };
})();
