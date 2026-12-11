(() => {
  const prefix = "one2five.campaign.round.v1.";
  const unsavedRounds = new Map();
  const functionCards = ["J", "Q", "K", "JK"];

  const isNumberOrder = (values) =>
    Array.isArray(values) && values.length === 5 &&
    values.every((value) => Number.isInteger(value) && value >= 1 && value <= 5) &&
    new Set(values).size === 5;

  const isFunctionAction = (action, available) =>
    Array.isArray(available) && available.length > 0 &&
    available.every((card) => functionCards.includes(card)) &&
    new Set(available).size === available.length &&
    available.includes(action?.card) &&
    Number.isInteger(action.position) && action.position >= 1 && action.position <= 5;

  const isRound = (round) => round && typeof round.id === "string" &&
    typeof round.stageId === "string" && Number.isFinite(round.recordedAt) &&
    isNumberOrder(round.context?.cpuBoard) && isNumberOrder(round.context?.playerBoard) &&
    isFunctionAction(round.cpuAction, round.context.cpuCards) &&
    isFunctionAction(round.playerAction, round.context.playerCards) &&
    [round.context.cpuMajorScore, round.context.playerMajorScore, round.context.minorLead].every(Number.isInteger);

  const saveRound = (round) => {
    if (!isRound(round)) return;
    // Each round has its own key, so two open tabs can save without overwriting a shared array.
    try {
      window.localStorage.setItem(prefix + round.id, JSON.stringify(round));
      unsavedRounds.delete(round.id);
    } catch {
      unsavedRounds.set(round.id, round);
    }
  };

  const listRounds = () => {
    const rounds = new Map(unsavedRounds);
    try {
      const storage = window.localStorage;
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (!key?.startsWith(prefix)) continue;
        try {
          const round = JSON.parse(storage.getItem(key));
          if (isRound(round) && key === prefix + round.id) rounds.set(round.id, round);
        } catch {
          // A damaged record does not prevent reading the rest.
        }
      }
    } catch {
      // Keep this page's in-memory records when storage is unavailable.
    }
    return [...rounds.values()].sort((a, b) => a.recordedAt - b.recordedAt || a.id.localeCompare(b.id));
  };

  window.ChallengeHistory = { saveRound, listRounds };
})();
