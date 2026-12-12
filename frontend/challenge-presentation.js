window.createChallengePresentation = ({ state, catalog, progress, pause }) => {
  const FLIP_MS = 440;
  const $ = (id) => document.getElementById(id);
  const statusEl = $("turn-status");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const arena = $("arena");
  const roomBg = $("room-bg");
  const dealerStage = $("dealer");
  const tailAnchor = $("tail-anchor");
  const dealerTail = $("dealer-tail");
  const dealerArt = $("dealer-art");
  const dealerLine = $("dealer-line");
  const backToLobbyBtn = $("back-to-lobby");
  const scoreboardCrestUse = $("scoreboard-crest-use");
  const scoreDealerCode = $("score-dealer-code");
  const dealerStockLabel = $("dealer-stock-label");

  const cutin = $("cutin");
  const cameoToast = $("cameo-toast");
  const cameoArt = $("cameo-art");
  const cameoBadge = $("cameo-badge");
  const cameoText = $("cameo-text");
  const introDialog = $("intro");
  const introStart = $("intro-start");
  let lastLine = "";
  let reactTimer = 0;
  let cameoTimer = 0;
  let cameoReturnFocus = null;
  const cameoQueue = [];
  const pendingTimers = new Set();
  const { functionCardLabel } = window.PlayingCards;
  const firedCameos = new Set();
  let lastTear = false;
  let mindReadLines = 0;

  const preloaded = new Set();
  const cameoPortrait = ({ speakerId, mood }) => catalog.byId(speakerId)?.portraits?.[mood];

  const preloadDealerAssets = (dealer) => {
    const cameos = Object.values(dealer.cameoEvents ?? {}).map(cameoPortrait);
    const urls = [dealer.room, dealer.tail?.src, ...Object.values(dealer.portraits || {}), ...cameos].filter(Boolean);
    urls.forEach((src) => {
      if (preloaded.has(src)) return;
      preloaded.add(src);
      const img = new Image();
      img.src = src;
    });
  };

  const cancelDealerLines = () => {
    pendingTimers.forEach(clearTimeout);
    pendingTimers.clear();
  };

  const cancel = () => {
    firedCameos.clear();
    lastTear = false;
    cancelDealerLines();
    clearTimeout(reactTimer);
    dealerStage.dataset.react = "";
    arena.dataset.react = "";
    cutin.hidden = true;
    cameoQueue.length = 0;
    closeCameo();
  };

  const closeCameo = () => {
    clearTimeout(cameoTimer);
    cameoTimer = 0;
    cameoToast.hidden = true;
    delete cameoToast.dataset.leaving;
    cameoReturnFocus = null;
    presentNextCameo();
  };

  const presentNextCameo = () => {
    if (cameoTimer || !cameoQueue.length) return;
    const { event, showAt } = cameoQueue.shift();
    const show = () => {
      cameoReturnFocus = document.activeElement;
      cameoArt.src = cameoPortrait(event);
      cameoBadge.textContent = event.badge;
      cameoToast.hidden = false;
      cameoText.textContent = event.text;
      cameoTimer = setTimeout(() => {
        if (reduceMotion.matches || cameoToast.contains(document.activeElement)) {
          dismissCameo();
        } else {
          cameoToast.dataset.leaving = "true";
          cameoTimer = setTimeout(closeCameo, 160);
        }
      }, event.durationMs);
    };
    const delay = Math.max(0, showAt - performance.now());
    if (reduceMotion.matches || !delay) show();
    else cameoTimer = setTimeout(show, delay);
  };

  const dismissCameo = () => {
    if (cameoToast.contains(document.activeElement)) {
      const target = cameoReturnFocus?.matches("button, a[href], [tabindex]") &&
        !cameoReturnFocus.closest("[hidden], :disabled")
        ? cameoReturnFocus : backToLobbyBtn;
      target.focus({ preventScroll: true });
    }
    closeCameo();
  };

  const queueCameo = (key) => {
    const event = state.dealer.cameoEvents?.[key];
    if (!event || (event.oncePerMatch && firedCameos.has(key))) return;
    if (event.oncePerMatch) firedCameos.add(key);
    cameoQueue.push({ event, showAt: performance.now() + event.delayMs });
    presentNextCameo();
  };

  const portraitFor = (mood) => state.dealer.portraits?.[mood] ?? state.dealer.portraits?.neutral;

  const setMood = (mood) => {
    dealerStage.dataset.mood = mood;
    const src = portraitFor(mood);
    if (src && dealerArt.getAttribute("src") !== src) {
      dealerArt.src = src;
    }
  };

  const react = (type) => {
    clearTimeout(reactTimer);
    dealerStage.dataset.react = "";
    arena.dataset.react = "";
    void dealerStage.offsetWidth;
    dealerStage.dataset.react = type;
    arena.dataset.react = type;
    reactTimer = setTimeout(() => {
      dealerStage.dataset.react = "";
      arena.dataset.react = "";
    }, 820);
  };

  const pickLine = (event) => {
    const lines = state.dealer.lines?.[event] ?? [];
    if (!lines.length) return "";
    const choices = lines.length > 1 ? lines.filter((line) => line !== lastLine) : lines;
    lastLine = choices[Math.floor(Math.random() * choices.length)];
    return lastLine;
  };

  const speak = (event, mood = "neutral", reaction = "") => {
    setMood(mood);
    if (reaction) react(reaction);
    const line = pickLine(event);
    if (!line) return;
    dealerLine.textContent = line;
    dealerLine.classList.remove("is-new");
    void dealerLine.offsetWidth;
    dealerLine.classList.add("is-new");
  };

  const say = (event, ...args) => {
    cancelDealerLines();
    speak(event, ...args);
    queueCameo(event);
  };

  const sayIntro = () => say("intro", state.dealer.isExtraStage ? "smug" : "neutral");

  const sayLater = (delay, ...args) => {
    const timer = setTimeout(() => {
      pendingTimers.delete(timer);
      speak(...args);
    }, reduceMotion.matches ? 0 : delay);
    pendingTimers.add(timer);
  };

  const showDealer = () => {
    const dealer = state.dealer;
    preloadDealerAssets(dealer);
    introDialog.classList.toggle("is-awakening", Boolean(dealer.awakened));
    introStart.textContent = dealer.awakened ? "重新發牌" : "入座開局";
    const root = document.documentElement;
    root.style.setProperty("--accent", dealer.theme.accent);
    root.style.setProperty("--accent-bright", dealer.theme.accentBright);
    root.style.setProperty("--accent-soft", dealer.theme.accentSoft);
    root.style.setProperty("--room-glow", dealer.theme.roomGlow);
    root.style.setProperty("--card-back-start", dealer.theme.cardBackStart);
    root.style.setProperty("--card-back-end", dealer.theme.cardBackEnd);

    $("table-felt-image").setAttribute("href", window.GameAssets.tableFelt);
    roomBg.src = dealer.room;
    dealerArt.src = dealer.portraits.neutral;
    $("hud-stage").textContent = progress.debug ? `DEBUG · ${dealer.stageNumber}` : dealer.stageLabel;
    $("hud-dealer-name").textContent = dealer.name;
    $("hud-diff").textContent = dealer.difficultyLabel;
    dealerStockLabel.textContent = dealer.awakened ? `${dealer.name}・已出牌` : `${dealer.name}功能卡`;
    scoreDealerCode.textContent = dealer.codeName;
    dealerArt.alt = dealer.name;
    dealerStage.setAttribute("aria-label", `${dealer.name}（${dealer.title}）`);

    dealerStage.dataset.dealer = dealer.id;
    tailAnchor.dataset.dealer = dealer.id;
    tailAnchor.dataset.side = dealer.tail.side;
    if (dealer.tail?.src) dealerTail.src = dealer.tail.src;
    scoreboardCrestUse.setAttribute("href", `#crest-${dealer.crest}`);

    $("cutin-art").src = dealer.portraits.cutin ?? dealer.portraits.smug;
    $("cutin-who").textContent = dealer.name;

    $("intro-room").src = dealer.room;
    $("intro-art").src = dealer.portraits.neutral;
    $("intro-stage").textContent = `${progress.debug ? "DEBUG · " : ""}${dealer.stageLabel} · ${dealer.difficultyLabel}`;
    $("intro-name").textContent = dealer.name;
    $("intro-title").textContent = dealer.title;
    $("intro-line").textContent = dealer.tagline;
    $("intro-meta").textContent = `包廂：${dealer.roomName}｜進階規則，先贏兩大局通關`;
  };

  const startRound = (side) => {
    mindReadLines = 0;
    if (side === "final") say("tiebreak", "smug");
    else if (side === "player" || (side === "both" && state.dealer.cameoEvents?.playerMatchPoint)) {
      say("playerMatchPoint", "surprised");
    } else if (side === "cpu" || side === "both") say("dealerMatchPoint", "smug");
    else say("dealt", "thinking");
  };

  const reactToTurn = (value, { payoff, cpuValue }, readingPlayer) => {
    const isUpset = payoff < 0 && value < cpuValue;

    if (payoff > 0) {
      const mindRead = mindReadLines < 2 && readingPlayer;
      if (mindRead) mindReadLines += 1;
      sayLater(FLIP_MS, mindRead ? "mindRead" : "cpuLane", "smug", "gloat");
    } else if (isUpset) {
      sayLater(FLIP_MS, "upsetLoss", "surprised", "hit");
    } else if (payoff < 0) {
      sayLater(FLIP_MS, "playerLane", "annoyed", "hit");
    } else {
      sayLater(FLIP_MS, "tieLane", "surprised");
    }

    if (state.phase === "function") sayLater(FLIP_MS + 620, "functionPhase", "thinking");
  };

  const reactToResult = (outcome, finished) => {
    if (finished) {
      say(...{
        player: ["matchPlayer", "pleased", "hit"],
        cpu: ["matchCpu", "smug", "gloat"],
        tie: ["matchTie", "surprised", ""],
      }[outcome]);
    } else {
      say(...{
        player: ["roundPlayer", "annoyed", "hit"],
        cpu: ["roundCpu", "smug", "gloat"],
        tie: ["roundTie", "thinking", ""],
      }[outcome]);
    }
  };

  const revealCards = async (actions, playerAction, isCurrent) => {
    const seen = progress.discoveries;
    const special = state.dealer.algorithm;
    const dialogue = special === "rouge" || special === "jesta";
    const cue = async (card, verb, line, ms, visual = "") => {
      if (!isCurrent()) return false;
      const quote = line ? pickLine(line) : "";
      const label = functionCardLabel(card);
      $("cutin-card").textContent = label;
      $("cutin-verb").textContent = verb;
      $("cutin-line").textContent = quote;
      statusEl.textContent = `${state.dealer.name}${verb} ${label}　${quote}`;
      cutin.dataset.visual = visual;
      cutin.hidden = false;
      setMood("smug");
      await pause(ms, dialogue);
      return isCurrent();
    };
    const first = actions[0];
    if (special === "rouge") {
      const repeat = seen.firstJokerPlayed && !seen.repeatJokerSeen;
      const tear = first.effect === "discard";
      const debut = tear && !seen.firstTearSeen;
      // 發動與棄演從相同的舉牌動作開始，第二張與首次撕牌合併為一段。
      if (!await cue("JK", "翻開", repeat && !debut ? "repeat" : null, repeat && !debut ? 1450 : 600, "hold")) return;
      if (repeat && !debut) progress.discover("repeatJokerSeen");
      if (debut) {
        if (!await cue("JK", "拿起", "firstTear", 1750, "hold")) return;
        if (!await cue("JK", "撕毀", "tearing", 1700, "tear")) return;
        if (!await cue("JK", "撕毀", "afterTear", 1450, "torn")) return;
        progress.discover("firstTearSeen", ...(repeat ? ["repeatJokerSeen"] : []));
      } else if (tear) {
        if (!await cue("JK", "撕毀", playerAction.card === "JK" ? "refused" : "discard", 1350, "tear")) return;
      } else {
        const line = !seen.firstJokerPlayed ? "firstFlip" : lastTear ? "flipAgain" : "flip";
        if (!await cue("JK", "發動", line, 1100, "flip")) return;
      }
      lastTear = tear;
    } else if (special === "jesta") {
      const debut = !seen.firstDoubleSeen;
      if (actions.length === 1) {
        if (!await cue(first.card, "翻開", debut ? "single" : "tease", 1150)) return;
      } else {
        if (!await cue(first.card, debut ? "翻開" : "①", debut ? "single" : "cutin", debut ? 1050 : 720)) return;
        if (debut && !await cue(first.card, "①", "surprise", 1300)) return;
        if (debut && !await cue(first.card, "①", "double", 950)) return;
        if (!await cue(actions[1].card, "②", debut ? "double" : "encore", debut ? 900 : 720, "second")) return;
        if (debut) progress.discover("firstDoubleSeen");
      }
    } else {
      if (!await cue(first.card, "翻開", "cutin", 1150)) return;
      if (first.card === "JK") queueCameo("jokerCutin");
    }
    cutin.hidden = true;
  };

  return {
    showDealer, sayIntro, startRound, reactToTurn, reactToResult, revealCards,
    reactToSelection: () => say("functionPick", "thinking"),
    dismissCameo, cancelDealerLines, cancel,
  };
};
