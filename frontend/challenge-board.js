window.createChallengeBoard = (state) => {
  const rules = window.GameRules;
  const romanPositions = ["Ⅰ", "Ⅱ", "Ⅲ", "Ⅳ", "Ⅴ"];
  const cardFaceOptions = { aceAsNumber: true };
  const $ = (id) => document.getElementById(id);
  const statusEl = $("turn-status");
  const { createPlayingCardImage, functionCardDetails, functionCardLabel, appendFunctionCardFace } = window.PlayingCards;
  const arena = $("arena");
  const table = $("table");
  const lanesEl = $("lanes");
  const laneTemplate = $("lane-template");
  const handEl = $("hand");
  const functionControls = $("function-controls");
  const functionHand = $("function-hand");
  const functionPreview = $("function-preview");
  const resolveButton = $("resolve-function");
  const roundResult = $("round-result");
  const resultSeal = $("result-seal");
  const resultTitle = $("result-title");
  const resultDetail = $("result-detail");
  const advanceButton = $("advance-match");
  const resultLobbyBtn = $("result-lobby-btn");
  const scoreboard = $("scoreboard");
  const majorRoundEl = $("major-round");
  const majorPipsEl = $("major-pips");
  const opponentTallyEl = $("opponent-tally");
  const playerTallyEl = $("player-tally");
  const matchPointEl = $("match-point");
  const opponentStock = $("opponent-stock");
  const playerStock = $("player-stock");
  const introDialog = $("intro");

  const seals = {
    player: { glyph: "勝", tone: "win" },
    cpu: { glyph: "負", tone: "loss" },
    tie: { glyph: "和", tone: "tie" },
  };

  let laneViews = [];
  let lastCpuTally = -1;
  let lastPlayerTally = -1;

  const verdictsFor = (foeName) => ({
    "-1": { label: "勝", icon: "#icon-win", tone: "win", sentence: "你贏" },
    0: { label: "和", icon: "#icon-tie", tone: "tie", sentence: "平手" },
    1: { label: "負", icon: "#icon-loss", tone: "loss", sentence: `${foeName}贏` },
  });

  const renderCard = ({ source, value }) => {
    const card = createPlayingCardImage(source, value, cardFaceOptions);
    card.setAttribute("aria-hidden", "true");
    return card;
  };

  const renderCardBack = () => {
    const back = document.createElement("span");
    back.className = "card-back";
    return back;
  };

  const renderFlip = (card) => {
    const flip = document.createElement("span");
    const back = renderCardBack();
    flip.className = "flip";
    back.classList.add("flip-back");
    flip.append(renderCard(card), back);
    return flip;
  };

  const renderVerdictBadge = (el, verdict) => {
    el.replaceChildren();
    if (!verdict) return;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", verdict.icon);
    svg.append(use);
    const label = document.createElement("span");
    label.textContent = verdict.label;
    el.append(svg, label);
  };

  const renderStock = (container, initial, remaining) => {
    const available = [...remaining];
    container.replaceChildren(...initial.map((card) => {
      const chip = document.createElement("span");
      const index = available.indexOf(card);
      const used = index < 0;
      if (!used) available.splice(index, 1);
      chip.className = "token-chip";
      chip.dataset.card = card;
      chip.dataset.used = String(used);
      chip.setAttribute("role", "listitem");
      chip.setAttribute("aria-label", `${functionCardLabel(card)}${used ? " 已使用" : " 可用"}`);
      chip.textContent = card;
      return chip;
    }));
  };

  // 永遠只畫一張牌背。紀錄來自實際出牌，與牌庫順序、庫存張數無關。
  const renderPlayed = () => {
    const back = document.createElement("span");
    back.className = "secret-back";
    back.textContent = "♠";
    back.setAttribute("role", "listitem");
    back.setAttribute("aria-label", "手牌隱藏");
    const played = state.played.map(({ card, effect, round }) => {
      const chip = document.createElement("span");
      chip.className = "played-token";
      chip.textContent = card;
      chip.dataset.effect = effect;
      chip.setAttribute("role", "listitem");
      chip.title = `第 ${round} 大局 ${effect === "discard" ? "撕毀" : "發動"} ${functionCardLabel(card)}`;
      chip.setAttribute("aria-label", chip.title);
      return chip;
    });
    opponentStock.replaceChildren(back, ...played);
  };

  const animateFlipTile = (tile, value, prevValue) => {
    tile.textContent = String(value);
    if (prevValue !== -1 && value !== prevValue) {
      tile.classList.remove("is-flipping");
      void tile.offsetWidth;
      tile.classList.add("is-flipping");
    }
  };

  const renderTally = (cpuBoard, playerBoard) => {
    const score = rules.countBoardResult(cpuBoard, playerBoard);
    const { cpuWins: cpu, playerWins: player } = score;
    animateFlipTile(opponentTallyEl, cpu, lastCpuTally);
    animateFlipTile(playerTallyEl, player, lastPlayerTally);
    lastCpuTally = cpu;
    lastPlayerTally = player;
    return score;
  };

  const renderMatch = () => {
    majorRoundEl.textContent = state.match.majorRound === 4 ? "第 4 局加賽" : `第 ${state.match.majorRound} 大局`;
    const pipCount = Math.max(3, state.match.majorRound);
    majorPipsEl.replaceChildren(...Array.from({ length: pipCount }, (_, index) => {
      const pip = document.createElement("li");
      const result = state.majorResults[index];
      pip.className = "major-gem";
      if (result) {
        pip.dataset.result = result;
        pip.textContent = result === "player" ? "♠" : result === "cpu" ? "♦" : "–";
        pip.setAttribute("aria-label", `第 ${index + 1} 大局：${result === "player" ? "你贏" : result === "cpu" ? `${state.dealer.name}贏` : "平手"}`);
      } else {
        if (index === state.match.majorRound - 1 && state.phase !== "finished") {
          pip.setAttribute("aria-current", "step");
        }
        if (index === 3) pip.dataset.extra = "true";
        pip.setAttribute("aria-label", `第 ${index + 1} 大局：${index === state.match.majorRound - 1 ? "進行中" : "未開始"}`);
      }
      return pip;
    }));
    if (state.dealer.awakened) renderPlayed();
    else renderStock(opponentStock, state.match.deal.cpu.functions, state.match.cpuCards);
    renderStock(playerStock, state.match.deal.player.functions, state.match.playerCards);
  };

  const renderMatchPoint = () => {
    const side = state.phase === "number" ? state.matchPointSide : "";
    matchPointEl.hidden = !side;
    matchPointEl.dataset.side = side;
    matchPointEl.textContent = {
      final: "最終決勝局",
      both: "雙方賽點",
      player: "你的賽點",
      cpu: `${state.dealer.name}賽點`,
    }[side] ?? "";
    arena.dataset.tension = side;
    scoreboard.dataset.tension = side;
  };

  const renderLanes = (cpuBoard, playerBoard, { justPlayed = -1, preview = false, settled = null } = {}) => {
    const asCard = (card, source) => typeof card === "number" ? { value: card, source } : card;
    const verdicts = verdictsFor(state.dealer.name);
    laneViews.forEach((view, index) => {
      const cpuCard = asCard(cpuBoard[index], "cpu");
      const playerCard = asCard(playerBoard[index], "player");
      const isCurrent = state.phase === "number" && index === playerBoard.length;
      const isJustPlayed = index === justPlayed;
      view.lane.classList.toggle("just-played", isJustPlayed);
      view.lane.classList.toggle("is-preview", preview);
      view.cpuSlot.replaceChildren();
      view.playerSlot.replaceChildren();
      view.cpuSlot.className = "played-card played-card-opponent";
      view.playerSlot.className = "played-card played-card-player";

      if (isCurrent) {
        view.lane.setAttribute("aria-current", "step");
        view.cpuSlot.append(renderCardBack());
      } else {
        view.lane.removeAttribute("aria-current");
      }

      if (!cpuCard || !playerCard) {
        delete view.lane.dataset.outcome;
        renderVerdictBadge(view.result, null);
        view.lane.setAttribute("aria-label", `位置 ${index + 1}，${isCurrent ? `${state.dealer.name}已蓋牌，等你出牌` : "尚未出牌"}`);
        return;
      }

      const payoff = rules.roundPayoff(cpuCard.value, playerCard.value);
      const verdict = verdicts[payoff];
      view.cpuSlot.append(isJustPlayed ? renderFlip(cpuCard) : renderCard(cpuCard));
      view.playerSlot.append(renderCard(playerCard));
      renderVerdictBadge(view.result, verdict);
      view.lane.dataset.outcome = verdict.tone;
      if (payoff < 0) view.cpuSlot.classList.add("is-beaten");
      if (payoff > 0) view.playerSlot.classList.add("is-beaten");

      const baseCpu = settled?.cpuBoard ?? state.round.cpuBoard;
      const basePlayer = settled?.playerBoard ?? state.round.playerBoard;
      const changeClass = preview ? "is-changed-preview" : "is-changed";
      if ((preview || settled) && (cpuCard.source !== "cpu" || cpuCard.value !== baseCpu[index])) view.cpuSlot.classList.add(changeClass);
      if ((preview || settled) && (playerCard.source !== "player" || playerCard.value !== basePlayer[index])) view.playerSlot.classList.add(changeClass);

      view.lane.setAttribute(
        "aria-label",
        `位置 ${index + 1}，${state.dealer.name} ${cpuCard.value}，你 ${playerCard.value}，${verdict.label}${preview ? "（預演）" : ""}`,
      );
    });
  };

  const focusHand = () => handEl.querySelector("button:enabled")?.focus({ preventScroll: true });

  const renderSelection = (justPlayed = -1) => {
    const selection = state.selectedFunction;
    const ready = Boolean(selection.card && selection.position);

    [...functionHand.children].forEach((button, index) => {
      button.setAttribute("aria-pressed", String(index === state.selectedCardIndex));
    });

    const preview = ready
      ? rules.resolveDisplayBoard(state.round, {}, selection)
      : { cpuBoard: state.round.cpuBoard, playerBoard: state.round.playerBoard };
    renderLanes(preview.cpuBoard, preview.playerBoard, { preview: ready, justPlayed });
    const { cpuWins: cpu, playerWins: player } = renderTally(preview.cpuBoard, preview.playerBoard);

    laneViews.forEach((view, index) => {
      view.target.setAttribute("aria-pressed", String(index + 1 === selection.position));
    });

    resolveButton.disabled = !ready;
    resolveButton.textContent = selection.card ? `發動 ${functionCardLabel(selection.card)}` : "發動功能卡";

    if (ready) {
      functionPreview.textContent = `預演：你 ${player} 勝、${state.dealer.name} ${cpu} 勝（尚未揭曉對方功能卡）`;
    } else {
      functionPreview.textContent = "";
    }

    if (!selection.card) {
      statusEl.textContent = selection.position
        ? `已選第 ${romanPositions[selection.position - 1]} 路，請選一張功能卡`
        : "五路已定！先選一張功能卡，再點綠桌上的目標牌路";
    } else if (!selection.position) {
      const { caption } = functionCardDetails[selection.card];
      statusEl.textContent = `${functionCardLabel(selection.card)}（${caption}）：點擊綠桌上要放置的牌路`;
    } else {
      statusEl.textContent = `${functionCardLabel(selection.card)} 放置於第 ${romanPositions[selection.position - 1]} 路，按「發動」揭曉`;
    }
  };

  const showFunctionHand = (fromKeyboard, justPlayed) => {
    renderMatchPoint();
    handEl.hidden = true;
    functionControls.hidden = false;

    laneViews.forEach((view, index) => {
      view.target.hidden = false;
      view.target.setAttribute("aria-label", `把功能卡放在第 ${index + 1} 路`);
    });

    functionHand.replaceChildren(...state.match.playerCards.map((card, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "function-card";
      button.dataset.card = card;
      button.dataset.index = String(index);
      appendFunctionCardFace(button, card);
      return button;
    }));

    renderSelection(justPlayed);
    if (fromKeyboard) functionHand.firstElementChild?.focus();
  };

  const renderTurn = ({ index, cpuValue, payoff }, value, { handIndex, fromKeyboard }) => {
    const button = handEl.children[handIndex];
    if (button) {
      button.disabled = true;
      button.draggable = false;
      button.setAttribute("aria-label", `${value} 已出牌`);
    }

    const verdicts = verdictsFor(state.dealer.name);
    const outcome = `你出 ${value} 對 ${state.dealer.name} ${cpuValue}，${verdicts[payoff].sentence}`;
    if (state.phase === "function") {
      showFunctionHand(fromKeyboard, index);
      statusEl.textContent = `${outcome}。${statusEl.textContent}`;
      return;
    }

    renderLanes(state.round.cpuBoard, state.round.playerBoard, { justPlayed: index });
    renderTally(state.round.cpuBoard, state.round.playerBoard);
    statusEl.textContent = `${outcome}。${state.dealer.name}已蓋下一張牌`;
    if (fromKeyboard) focusHand();
  };

  const showPlacement = (action, side) => {
    const view = laneViews[action.position - 1];
    const marker = side === "cpu" ? view.cpuPlacement : view.playerPlacement;
    const label = action.order && state.pendingFunction.length > 1 ? `${action.order}·${action.card}` : action.card;
    marker.textContent = marker.hidden ? label : `${marker.textContent} ${label}`;
    marker.hidden = false;
  };

  const moveLabel = (move) => move.effect === "discard"
    ? "撕毀 JK" : move.card === "JK" ? "JK" : `${move.card}（${romanPositions[move.position - 1]}）`;
  const effectLabel = (event) => {
    const who = event.side === "player" ? "你" : state.dealer.name;
    const order = state.pendingFunction.length > 1 && event.order ? ` #${event.order}` : "";
    return `${who}${order} ${moveLabel(event)}`;
  };

  const beginResolution = ({ context, playerAction }) => {
    functionControls.hidden = true;
    laneViews.forEach((view) => { view.target.hidden = true; });
    // 先移除玩家單卡預演，再依真正的順位移動牌。
    renderLanes(context.cpuBoard, context.playerBoard);
    renderTally(context.cpuBoard, context.playerBoard);
    statusEl.textContent = `你選擇 ${moveLabel(playerAction)}，等待${state.dealer.name}翻牌…`;
  };

  const renderStep = (step, index, { context, board }) => {
    statusEl.textContent = `結算 ${index + 1}/${board.steps.length}　${effectLabel(step.event)}`;
    renderLanes(step.cpuBoard, step.playerBoard, { settled: context });
    renderTally(step.cpuBoard, step.playerBoard);
    showPlacement(step.event, step.event.side);
    table.classList.remove("is-settling");
    void table.offsetWidth;
    table.classList.add("is-settling");
  };

  const matchNavigation = (winner, allCleared) => {
    const { name, stageLabel, awakened } = state.dealer;
    if (winner !== "player") {
      const title = winner === "cpu" ? `${name}守下這張牌桌` : "全場平手";
      return { title, button: "再戰一場", action: "rematch" };
    }
    if (awakened) return { title: `覺醒通關！你擊敗了${name}`, button: "再戰覺醒", action: "rematch" };

    const next = state.nextStage;
    if (next?.isExtraStage) {
      return {
        title: `${stageLabel} 通關！⚠️ 不速之客踹門亂入——`,
        button: `迎戰 EXTRA 亂入：${next.name}`, action: "nextStage",
      };
    }
    if (next) {
      return {
        title: `${stageLabel} 通關！解鎖「${next.name}」`,
        button: `前往 ${next.stageLabel}：${next.name}`, action: "nextStage",
      };
    }
    const title = allCleared ? "五號館全五關制霸！" : `${stageLabel} 通關！你擊退了亂入者`;
    return { title, button: `再戰${name}`, action: "rematch" };
  };

  const renderRoundResult = ({ cpuActions, playerAction, order }, { cpuWins, playerWins, winner }, outcome, allCleared) => {
    renderMatch();
    renderMatchPoint();
    const { majorRound, majorScore, minorScore } = state.match;
    const finished = winner !== null;
    const seal = seals[outcome];
    const placements = `你：${moveLabel(playerAction)}｜${state.dealer.name}：${cpuActions.map(moveLabel).join("、")}。`;
    resultLobbyBtn.hidden = !finished;
    if (finished) {
      const { title, button, action } = matchNavigation(outcome, allCleared);
      majorRoundEl.textContent = "對局結束";
      resultTitle.textContent = title;
      advanceButton.textContent = button;
      advanceButton.dataset.action = action;
      resultDetail.textContent = majorScore.player === majorScore.cpu
        ? `${placements}大局 ${majorScore.player}:${majorScore.cpu}，累計勝路 ${minorScore.player}:${minorScore.cpu}。`
        : `${placements}最終大局比分 ${majorScore.player} 比 ${majorScore.cpu}。`;
    } else {
      resultTitle.textContent = {
        player: `你拿下第 ${majorRound} 大局`,
        cpu: `${state.dealer.name}拿下第 ${majorRound} 大局`,
        tie: `第 ${majorRound} 大局平手`,
      }[outcome];
      advanceButton.textContent = `開始第 ${majorRound + 1} 大局`;
      advanceButton.dataset.action = "nextRound";
      resultDetail.textContent = `${placements}本大局 ${playerWins} 比 ${cpuWins}。`;
    }

    resultSeal.textContent = seal.glyph;
    resultSeal.dataset.tone = seal.tone;
    statusEl.textContent = cpuActions.length > 1 ? `觸發順序　${order}` : "";
    roundResult.hidden = false;
    arena.dataset.outcome = seal.tone;
    resultSeal.style.animation = "none";
    void resultSeal.offsetWidth;
    resultSeal.style.animation = "";
  };

  const buildLanes = () => {
    lanesEl.replaceChildren();
    return romanPositions.map((label, index) => {
      const position = index + 1;
      const lane = laneTemplate.content.firstElementChild.cloneNode(true);
      const view = {
        lane,
        cpuSlot: lane.querySelector(".played-card-opponent"),
        playerSlot: lane.querySelector(".played-card-player"),
        result: lane.querySelector(".lane-verdict"),
        cpuPlacement: lane.querySelector(".badge-opponent"),
        playerPlacement: lane.querySelector(".badge-player"),
        target: lane.querySelector(".position-target"),
      };
      lane.querySelector(".lane-index").textContent = label;
      view.target.dataset.position = String(position);
      lanesEl.append(lane);
      return view;
    });
  };

  const startRound = () => {
    lastCpuTally = -1;
    lastPlayerTally = -1;
    delete arena.dataset.outcome;
    table.classList.remove("is-settling");
    statusEl.textContent = `${state.dealer.name}已蓋牌，點擊或拖曳一張數字牌出牌`;
    handEl.hidden = false;
    functionControls.hidden = true;
    roundResult.hidden = true;
    laneViews = buildLanes();

    handEl.replaceChildren(...state.round.playerRemaining.map((value) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "hand-card";
      button.dataset.value = String(value);
      button.draggable = true;
      button.setAttribute("aria-label", `出黑桃 ${value}`);
      button.append(renderCard({ source: "player", value }));
      return button;
    }));

    renderMatch();
    renderMatchPoint();
    renderLanes(state.round.cpuBoard, state.round.playerBoard);
    renderTally(state.round.cpuBoard, state.round.playerBoard);
  };

  const leaveTable = () => {
    if (introDialog.open) introDialog.close();
    arena.hidden = true;
  };

  const enterTable = (showIntro) => {
    arena.hidden = false;
    if (showIntro && !introDialog.open) introDialog.showModal();
  };

  return {
    enterTable, leaveTable, focusHand, startRound, renderTurn, renderSelection,
    beginResolution, renderStep, effectLabel, renderRoundResult,
    renderPhase: () => { arena.dataset.phase = state.phase; },
  };
};
