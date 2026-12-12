// 僅本機 debug=1 會建立面板。改變情境時一律重開對局，取消舊動畫。
(() => {
  const rules = window.GameRules;

  const scenarios = [];
  for (let round = 1; round <= 4; round++) {
    for (const player of [0, 1]) {
      for (const cpu of [0, 1]) {
        const draw = round - 1 - player - cpu;
        if (draw >= 0 && (round < 4 || player === cpu)) scenarios.push({ round, player, cpu, draw });
      }
    }
  }

  // 跳局預設按配牌順序扣牌；勝局 3:2、平局 2:2，保留小分決勝。
  const prepare = (state, { round, player, cpu, draw, prior }) => {
    const match = state.match;
    const spent = prior ?? rules.cardLimits(match.functionPlay).min;
    match.majorRound = round;
    match.settledRound = round - 1;
    match.majorScore = { player, cpu, draw };
    match.minorScore = { player: (round - 1) * 2 + player, cpu: (round - 1) * 2 + cpu, draw };
    state.majorResults = [...Array(player).fill("player"), ...Array(cpu).fill("cpu"), ...Array(draw).fill("tie")];
    for (let i = 1; i < round; i++) {
      match.playerCards.shift();
      for (const card of match.cpuCards.splice(0, spent)) {
        state.played.push({ card, round: i, effect: "activate" });
      }
    }
  };

  const describe = (actions) => actions.map(({ card, position, effect }) =>
    effect === "discard" ? "撕毀 JK" : card === "JK" ? "JK" : card + "@" + position).join(" → ");

  const create = ({ catalog, progress, enterStage, resetMatch }) => {
    if (!progress.debug) return null;
    const panel = document.getElementById("debug-template").content.firstElementChild.cloneNode(true);
    document.getElementById("arena").append(panel);
    const field = (name) => panel.querySelector("#debug-" + name);
    let dealer, currentMatch, resume;
    const stage = field("stage");
    const choices = field("round");
    const next = field("next");
    const steps = field("steps");
    const output = field("choice");
    const stock = field("stock");
    for (const entry of catalog.list) {
      stage.add(new Option(entry.name + " · 一階", entry.id));
      if (entry.phase2.enabled) stage.add(new Option(entry.name + " · 覺醒", entry.id + "-2"));
    }
    scenarios.forEach(({ round, cpu, player }, i) =>
      choices.add(new Option(`第 ${round} 局　你 ${player} : ${cpu} 關主`, i)));
    for (const i of [1, 2]) {
      for (const card of rules.functionCards) field("card-" + i).add(new Option(card, card));
      for (let pos = 1; pos <= 5; pos++) field("pos-" + i).add(new Option("第 " + pos + " 路", pos));
    }
    field("card-2").value = "Q";
    const cancelStep = () => {
      next.disabled = true;
      resume?.();
      resume = null;
    };
    const render = (match) => {
      currentMatch = match;
      field("hand").hidden = !stock.checked;
      field("hand").textContent = stock.checked ? "關主剩餘　" + (match.cpuCards.join(" · ") || "無") : "";
    };
    const count = field("count");
    const updatePicks = () => {
      for (const i of [1, 2]) field("card-" + i).closest("label").hidden = i > Number(count.value);
    };
    count.onchange = updatePicks;
    const resetOverride = () => {
      field("rouge-action").value = "";
      field("prior").value = "1";
      count.value = "0";
      updatePicks();
    };
    const setOpening = (repeat) => {
      progress.resetDiscoveries();
      resetOverride();
      if (repeat) progress.discover("firstJokerPlayed");
      choices.selectedIndex = repeat ? 1 : 0;
      resetMatch(scenarios[choices.selectedIndex]);
    };
    stage.onchange = () => {
      const [id, phase] = stage.value.split("-");
      enterStage(id, { awakened: phase === "2", showIntro: false });
    };
    field("deal").onclick = () => {
      const scenario = scenarios[choices.selectedIndex];
      if (scenario.round > 1 && dealer.algorithm === "rouge") {
        progress.discover("firstJokerPlayed");
        if (scenario.round > 2) progress.discover("repeatJokerSeen");
      }
      // 合成的歷史只影響牌庫，不能取代真正的首次雙卡演出。
      const prior = dealer.algorithm === "jesta" ? Number(field("prior").value) : undefined;
      resetMatch({ ...scenario, prior });
    };
    field("first").onclick = () => setOpening(false);
    field("repeat").onclick = () => setOpening(true);
    stock.onchange = () => render(currentMatch);
    field("skip").onchange = () => document.body.classList.toggle("debug-skip", field("skip").checked);
    next.onclick = cancelStep;
    steps.onchange = () => { if (!steps.checked) cancelStep(); };

    return {
      prepare, render, cancelStep,
      get skip() { return field("skip").checked; },
      get stepping() { return steps.checked; },
      waitForStep: () => new Promise((resolve) => {
        resume = resolve;
        panel.open = true;
        next.disabled = false;
        next.scrollIntoView({ block: "nearest" });
      }),
      select(active) {
        dealer = active;
        stage.value = active.id + (active.awakened ? "-2" : "");
        choices.selectedIndex = 0;
        field("rouge").hidden = dealer.algorithm !== "rouge";
        field("jesta").hidden = dealer.algorithm !== "jesta";
        field("prior-label").hidden = dealer.algorithm !== "jesta";
        field("first").hidden = !["rouge", "jesta"].includes(dealer.algorithm);
        resetOverride();
      },
      beginRound(match) {
        choices.value = String(scenarios.findIndex(({ round, cpu, player }) =>
          round === match.majorRound && cpu === match.majorScore.cpu && player === match.majorScore.player));
        output.textContent = "";
        field("order").textContent = "";
        field("candidates").textContent = "";
        field("candidates").parentElement.hidden = true;
        field("rouge").disabled = field("jesta").disabled = false;
      },
      inspect(options) {
        field("candidates").parentElement.hidden = false;
        const lines = [...options].sort((a, b) => b.score - a.score).map((item) => {
          const extra = item.rate === undefined ? "" : ` 猜 JK ${Math.round(item.rate * 100)}%`;
          return `${describe(item.actions)}   ${item.score.toFixed(2)} / ${item.mean.toFixed(2)} / ${item.worst}${extra}`;
        });
        field("candidates").textContent = "行動　評分 / 平均勝路差 / 最差勝路差\n" + lines.join("\n");
      },
      lockDecision(auto, match) {
        const effect = field("rouge-action").value;
        let forced;
        if (dealer.algorithm === "rouge" && effect) forced = [{ card: "JK", position: 1, effect }];
        if (dealer.algorithm === "jesta" && count.value !== "0") {
          forced = [1, 2].slice(0, Number(count.value)).map((i) => ({
            card: field("card-" + i).value, position: Number(field("pos-" + i).value), effect: "activate",
          }));
        }
        field("rouge").disabled = field("jesta").disabled = true;
        const valid = rules.validActions(forced, match.cpuCards, match.functionPlay);
        const label = valid ? "指定 " + describe(forced) : "指定無效，已改用 AI";
        output.textContent = "AI 選擇 " + describe(auto) + (forced ? "｜" + label : "");
        return valid ? forced : auto;
      },
      showOrder(order) { field("order").textContent = "觸發順序　" + order; },
    };
  };

  window.ChallengeDebug = { create };
})();
