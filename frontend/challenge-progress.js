(() => {
  const storageKey = "one2five.campaign.v2";
  const local = window.location?.protocol === "file:" ||
    ["localhost", "127.0.0.1", "[::1]"].includes(window.location?.hostname);
  const debug = local && new URLSearchParams(window.location.search).get("debug") === "1";
  const records = (value) => value && typeof value === "object" && !Array.isArray(value) ? value : {};

  const load = () => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(storageKey));
      return {
        cleared: records(saved?.cleared),
        awakened: records(saved?.awakened),
        discoveries: records(saved?.discoveries),
        freePlay: Boolean(saved?.freePlay),
      };
    } catch {
      return { cleared: {}, awakened: {}, freePlay: false };
    }
  };

  const progress = debug ? { cleared: {}, awakened: {}, freePlay: true } : load();
  progress.discoveries ??= {};
  const save = () => {
    if (debug) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(progress));
    } catch {
      // 儲存空間不足或停用時，本頁仍保留本次進度。
    }
  };

  const allCleared = (dealers) => dealers.every((dealer) => Boolean(progress.cleared[dealer.id]));

  // 自由挑關只影響第一階段。前一桌覺醒通關後，才給下一桌的提示。
  const phase2Status = (dealers, id) => {
    const index = dealers.findIndex((dealer) => dealer.id === id);
    if (!dealers[index]?.phase2?.enabled) return "hidden";
    if (debug) return progress.awakened[id] ? "cleared" : "ready";
    if (!allCleared(dealers)) return "hidden";
    if (index > 0 && !progress.awakened[dealers[index - 1].id]) return "hidden";
    if (!progress.cleared[id].flawless) return "hint";
    return progress.awakened[id] ? "cleared" : "ready";
  };

  const visibleStages = (dealers) => dealers.flatMap((dealer, index) => {
    const previous = dealers[index - 1];
    const record = progress.cleared[dealer.id];
    const unlocked = progress.freePlay || !previous || Boolean(progress.cleared[previous.id])
      || Boolean(dealer.hiddenUntilUnlocked && record);
    return dealer.hiddenUntilUnlocked && !unlocked ? [] : [{ dealer, previous, record, unlocked }];
  });

  // 勝差優先，勝差相同時取玩家大局勝場較多的比分。
  const betterScore = (previous, player, cpu) => {
    const parts = /^(\d+):(\d+)$/.exec(previous);
    if (!parts) return true;
    const oldPlayer = Number(parts[1]);
    const oldCpu = Number(parts[2]);
    const margin = player - cpu;
    const oldMargin = oldPlayer - oldCpu;
    return margin > oldMargin || (margin === oldMargin && player > oldPlayer);
  };

  const recordWin = (id, { player, cpu }, awakened = false) => {
    const results = awakened ? progress.awakened : progress.cleared;
    const previous = results[id];
    results[id] = {
      wins: (previous?.wins ?? 0) + 1,
      flawless: Boolean(previous?.flawless || (player === 2 && cpu === 0)),
      bestScore: betterScore(previous?.bestScore, player, cpu) ? `${player}:${cpu}` : previous.bestScore,
    };
    save();
  };

  window.ChallengeProgress = {
    local,
    debug,
    get freePlay() { return progress.freePlay; },
    visibleStages,
    allCleared,
    phase2Status,
    get discoveries() { return { ...progress.discoveries }; },
    discover(...keys) {
      for (const key of keys) progress.discoveries[key] = true;
      save();
    },
    resetDiscoveries() {
      progress.discoveries = {};
      save();
    },
    recordWin,
    toggleFreePlay() {
      progress.freePlay = !progress.freePlay;
      save();
    },
    resetClears() {
      progress.cleared = {};
      progress.awakened = {};
      progress.discoveries = {};
      save();
    },
  };
})();
