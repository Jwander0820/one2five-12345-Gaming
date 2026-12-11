(function attachComputerStrategy(global) {
  "use strict";

  const policy = global.COMPUTER_STRATEGY_POLICY;
  // A stale cached policy without the expert model must not crash the game.
  if (!policy?.expertModel) {
    global.ComputerStrategy = { available: false };
    return;
  }

  const STORAGE_KEY = `one2five.strategy.v${policy.schemaVersion}`;
  const NUMBER_CARDS = policy.numberCards;
  const FUNCTION_CARDS = policy.functionCards;

  const EXPERT = policy.expertModel;
  const NUMBER_EXPERTS = policy.numberExperts;
  const FUNCTION_EXPERTS = policy.functionExperts;
  // Resolves as "no card played": how a board looks to someone ignoring the reply.
  const NULL_ACTION = { card: "", position: 0 };
  const REACTION_OUTCOMES = ["w", "d", "l"];
  const RANK_CLASSES = ["low", "mid", "high"];

  const cardRow = () => Object.fromEntries(NUMBER_CARDS.map((card) => [String(card), 0]));
  const cardTable = () => Object.fromEntries(NUMBER_CARDS.map((card) => [String(card), cardRow()]));

  const emptyNumberModel = () => ({
    positionFast: Array.from({ length: 5 }, cardRow),
    afterOwn: cardTable(),
    afterCpu: cardTable(),
    reaction: Object.fromEntries(REACTION_OUTCOMES.map((outcome) =>
      [outcome, Object.fromEntries(RANK_CLASSES.map((name) => [name, 0]))])),
    scores: Object.fromEntries(NUMBER_EXPERTS.map((name) => [name, 0])),
    edge: 0,
    samples: 0,
    edgeFast: 0,
  });

  const emptyFunctionExperts = () => ({
    scores: Object.fromEntries(FUNCTION_EXPERTS.map((name) => [name, 0])),
    edge: 0,
    samples: 0,
    edgeFast: 0,
  });

  const emptyModeObservations = () => ({
    completedSequences: 0,
    numberCounts: Array.from({ length: 5 }, cardRow),
    numberModel: emptyNumberModel(),
    functionCounts: {
      cards: Object.fromEntries(FUNCTION_CARDS.map((card) => [card, 0])),
      positions: Object.fromEntries([1, 2, 3, 4, 5].map((position) => [String(position), 0])),
    },
    functionContexts: {},
    functionTactics: { samples: 0, advantage: 0 },
    functionExperts: emptyFunctionExperts(),
  });

  const emptyStore = () => ({
    schemaVersion: policy.schemaVersion,
    modes: {
      basic: emptyModeObservations(),
      advanced: emptyModeObservations(),
    },
  });

  const sanitizeMode = (candidate) => {
    const clean = emptyModeObservations();
    if (!candidate || typeof candidate !== "object") return clean;
    clean.completedSequences = Number.isFinite(candidate.completedSequences)
      ? Math.max(0, candidate.completedSequences)
      : 0;
    if (Array.isArray(candidate.numberCounts)) {
      clean.numberCounts.forEach((row, roundIndex) => {
        NUMBER_CARDS.forEach((card) => {
          const value = Number(candidate.numberCounts?.[roundIndex]?.[String(card)]);
          row[String(card)] = Number.isFinite(value) && value >= 0 ? value : 0;
        });
      });
    }
    FUNCTION_CARDS.forEach((card) => {
      const value = Number(candidate.functionCounts?.cards?.[card]);
      clean.functionCounts.cards[card] = Number.isFinite(value) && value >= 0 ? value : 0;
    });
    [1, 2, 3, 4, 5].forEach((position) => {
      const value = Number(candidate.functionCounts?.positions?.[String(position)]);
      clean.functionCounts.positions[String(position)] = Number.isFinite(value) && value >= 0 ? value : 0;
    });
    for (let mask = 1; mask < 16; mask += 1) {
      const cards = FUNCTION_CARDS.filter((_, i) => mask & (1 << i));
      const key = cards.join("|");
      const row = candidate.functionContexts?.[key];
      if (!row || typeof row !== "object") continue;
      clean.functionContexts[key] = {};
      for (const card of cards) for (let position = 1; position <= 5; position += 1) {
        const action = `${card}:${position}`;
        const value = Number(row[action]);
        if (Number.isFinite(value) && value >= 0) clean.functionContexts[key][action] = value;
      }
    }
    const samples = Number(candidate.functionTactics?.samples);
    const advantage = Number(candidate.functionTactics?.advantage);
    if (Number.isFinite(samples) && samples >= 0 && Number.isFinite(advantage)) {
      clean.functionTactics = { samples, advantage: Math.max(-samples, Math.min(samples, advantage)) };
    }
    // Stores written before the expert model existed simply start it empty.
    const copyEvidence = (target, source, names) => {
      names.forEach((name) => {
        const value = Number(source.scores?.[name]);
        if (Number.isFinite(value)) target.scores[name] = value;
      });
      for (const name of ["edge", "samples", "edgeFast"]) {
        const value = Number(source[name]);
        if (Number.isFinite(value) && (name !== "samples" || value >= 0)) target[name] = value;
      }
    };
    if (candidate.functionExperts && typeof candidate.functionExperts === "object") {
      copyEvidence(clean.functionExperts, candidate.functionExperts, FUNCTION_EXPERTS);
    }
    const model = candidate.numberModel;
    if (model && typeof model === "object") {
      const copyCounts = (target, source) => Object.keys(target).forEach((key) => {
        const value = Number(source?.[key]);
        if (Number.isFinite(value) && value >= 0) target[key] = value;
      });
      clean.numberModel.positionFast.forEach((row, index) => copyCounts(row, model.positionFast?.[index]));
      for (const name of ["afterOwn", "afterCpu", "reaction"]) {
        Object.keys(clean.numberModel[name]).forEach((key) =>
          copyCounts(clean.numberModel[name][key], model[name]?.[key]));
      }
      copyEvidence(clean.numberModel, model, NUMBER_EXPERTS);
    }
    return clean;
  };

  const loadStore = () => {
    try {
      const parsed = JSON.parse(global.localStorage.getItem(STORAGE_KEY));
      if (parsed?.schemaVersion !== policy.schemaVersion) return emptyStore();
      return {
        schemaVersion: policy.schemaVersion,
        modes: {
          basic: sanitizeMode(parsed.modes?.basic),
          advanced: sanitizeMode(parsed.modes?.advanced),
        },
      };
    } catch (_error) {
      return emptyStore();
    }
  };

  let observationStore = loadStore();
  let campaignObservations = emptyModeObservations();

  const saveStore = () => {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(observationStore));
      return true;
    } catch (_error) {
      return false;
    }
  };

  const profileFor = (difficulty) =>
    policy.difficultyProfiles[difficulty] ?? policy.difficultyProfiles.intermediate;

  const roundPayoff = (cpuCard, playerCard) => {
    if (cpuCard === playerCard) return 0;
    if ((cpuCard === 1 && playerCard === 5) || (cpuCard === 2 && playerCard === 4)) return 1;
    if ((playerCard === 1 && cpuCard === 5) || (playerCard === 2 && cpuCard === 4)) return -1;
    return cpuCard > playerCard ? 1 : -1;
  };

  const terminalUtility = (scoreDiff) => {
    if (scoreDiff > 0) return 4 + scoreDiff * 0.2;
    if (scoreDiff < 0) return -4 + scoreDiff * 0.2;
    return 0;
  };

  const futureValue = (cpuRemaining, playerRemaining, scoreDiff, depth, memo) => {
    if (cpuRemaining.length === 0) return terminalUtility(scoreDiff);
    if (depth <= 0) return scoreDiff * 0.6;
    const key = `${cpuRemaining.join("")}|${playerRemaining.join("")}|${scoreDiff}|${depth}`;
    if (memo.has(key)) return memo.get(key);

    let best = -Infinity;
    cpuRemaining.forEach((cpuCard) => {
      const nextCpu = cpuRemaining.filter((card) => card !== cpuCard);
      let total = 0;
      playerRemaining.forEach((playerCard) => {
        const nextPlayer = playerRemaining.filter((card) => card !== playerCard);
        total += futureValue(
          nextCpu,
          nextPlayer,
          scoreDiff + roundPayoff(cpuCard, playerCard),
          depth - 1,
          memo,
        );
      });
      best = Math.max(best, total / playerRemaining.length);
    });
    memo.set(key, best);
    return best;
  };

  const predictNumberDistribution = ({ playerRemaining, roundIndex, difficulty, observations }) => {
    const profile = profileFor(difficulty);
    const uniform = 1 / playerRemaining.length;
    const historyCap = profile.history_weight;
    if (!observations || historyCap <= 0) {
      return Object.fromEntries(playerRemaining.map((card) => [card, uniform]));
    }

    const counts = observations.numberCounts[roundIndex] ?? {};
    const samples = NUMBER_CARDS.reduce((sum, card) => sum + Number(counts[String(card)] ?? 0), 0);
    const confidence = Math.min(1, samples / policy.observationConfidenceGames);
    const historyWeight = historyCap * confidence;
    const smoothed = Object.fromEntries(
      playerRemaining.map((card) => [card, Number(counts[String(card)] ?? 0) + 1]),
    );
    const total = playerRemaining.reduce((sum, card) => sum + smoothed[card], 0);
    return Object.fromEntries(
      playerRemaining.map((card) => [
        card,
        (1 - historyWeight) * uniform + historyWeight * smoothed[card] / total,
      ]),
    );
  };

  // Noisy-difficulty scoring: bounded lookahead against position habits.
  const scoreNumberActions = ({
    cpuRemaining,
    playerRemaining,
    scoreDiff = 0,
    roundIndex = 0,
    difficulty = "intermediate",
    mode = "basic",
  }) => {
    const cpuCards = [...new Set(cpuRemaining)].sort();
    const playerCards = [...new Set(playerRemaining)].sort();
    if (cpuCards.length === 0 || cpuCards.length !== playerCards.length) return [];
    const profile = profileFor(difficulty);
    const depth = Math.min(profile.lookahead, cpuCards.length);
    const prediction = predictNumberDistribution({
      playerRemaining: playerCards,
      roundIndex,
      difficulty,
      observations: observationStore.modes[mode] ?? observationStore.modes.basic,
    });
    const memo = new Map();
    return cpuCards.map((cpuCard) => {
      const nextCpu = cpuCards.filter((card) => card !== cpuCard);
      let score = 0;
      playerCards.forEach((playerCard) => {
        const nextPlayer = playerCards.filter((card) => card !== playerCard);
        const diff = scoreDiff + roundPayoff(cpuCard, playerCard);
        score += prediction[playerCard] * futureValue(nextCpu, nextPlayer, diff, depth - 1, memo);
      });
      return { action: cpuCard, score };
    });
  };

  const gaussian = (rng) => {
    let first = 0;
    let second = 0;
    while (first === 0) first = rng();
    while (second === 0) second = rng();
    return Math.sqrt(-2 * Math.log(first)) * Math.cos(2 * Math.PI * second);
  };

  const chooseFromScores = (entries, difficulty, scoreScale, rng = Math.random, phase = "number") => {
    if (entries.length === 0) return null;
    const profile = profileFor(difficulty);
    const randomRate = phase === "function" ? profile.function_random_rate : profile.random_rate;
    const blunderRate = phase === "function" ? profile.function_blunder_rate : profile.blunder_rate;
    const noiseSigma = phase === "function" ? profile.function_noise_sigma : profile.noise_sigma;
    if (rng() < randomRate) return entries[Math.floor(rng() * entries.length)].action;

    const ordered = [...entries].sort((left, right) => left.score - right.score);
    if (rng() < blunderRate) {
      const lowerHalf = ordered.slice(0, Math.max(1, Math.ceil(ordered.length / 2)));
      return lowerHalf[Math.floor(rng() * lowerHalf.length)].action;
    }

    let best = entries[0].action;
    let bestScore = -Infinity;
    entries.forEach((entry) => {
      const noisyScore = entry.score / scoreScale + gaussian(rng) * noiseSigma;
      if (noisyScore > bestScore) {
        bestScore = noisyScore;
        best = entry.action;
      }
    });
    return best;
  };

  const draw = (distribution, rng) => {
    const roll = rng();
    let cumulative = 0;
    for (const entry of distribution) {
      cumulative += entry.probability;
      if (roll < cumulative) return entry.action;
    }
    return distribution.at(-1)?.action ?? null;
  };

  const chooseNumberCard = (state, rng = Math.random) => {
    const difficulty = state.difficulty ?? "intermediate";
    if (difficulty === "expert") {
      const planningSeed = Math.floor(rng() * (policy.planningModulus - 1));
      return draw(expertNumberDistribution({ ...state, planningSeed }), rng);
    }
    return chooseFromScores(scoreNumberActions(state), difficulty, 5, rng);
  };

  const applyJQ = (board, card, position) => {
    const index = position - 1;
    const target = card === "J" ? (index + 4) % 5 : (index + 1) % 5;
    [board[index], board[target]] = [board[target], board[index]];
  };

  const resolveFunctionActions = (cpuBoard, playerBoard, cpuAction, playerAction) => {
    let cpu = [...cpuBoard];
    let player = [...playerBoard];
    if (playerAction.card === "J" || playerAction.card === "Q") {
      applyJQ(player, playerAction.card, playerAction.position);
    }
    if (cpuAction.card === "J" || cpuAction.card === "Q") {
      applyJQ(cpu, cpuAction.card, cpuAction.position);
    }
    if (playerAction.card === "K") {
      const index = playerAction.position - 1;
      [player[index], cpu[index]] = [cpu[index], player[index]];
    }
    if (cpuAction.card === "K") {
      const index = cpuAction.position - 1;
      [player[index], cpu[index]] = [cpu[index], player[index]];
    }
    if (playerAction.card === "JK") [player, cpu] = [cpu, player];
    if (cpuAction.card === "JK") [player, cpu] = [cpu, player];
    return { cpuBoard: cpu, playerBoard: player };
  };

  const boardScoreDiff = (cpuBoard, playerBoard) =>
    cpuBoard.reduce((sum, cpuCard, index) => sum + roundPayoff(cpuCard, playerBoard[index]), 0);

  const predictFunctionDistribution = ({ playerCards, difficulty, observations }) => {
    const actions = playerCards.flatMap((card) =>
      [1, 2, 3, 4, 5].map((position) => ({ card, position })),
    );
    const profile = profileFor(difficulty);
    const uniform = 1 / actions.length;
    if (!observations || profile.history_weight <= 0) {
      return actions.map((action) => ({ action, probability: uniform }));
    }

    const key = FUNCTION_CARDS.filter((card) => playerCards.includes(card)).join("|");
    const joint = observations.functionContexts?.[key] ?? {};
    const jointSamples = Object.values(joint).reduce((sum, value) => sum + value, 0);
    if (difficulty === "expert" && jointSamples > 0) {
      const weight = profile.history_weight * Math.min(1, jointSamples / policy.observationConfidenceGames);
      return actions.map((action) => ({ action, probability: (1 - weight) * uniform
        + weight * ((joint[`${action.card}:${action.position}`] ?? 0) + 1) / (jointSamples + actions.length) }));
    }
    const cardCounts = observations.functionCounts.cards;
    const positionCounts = observations.functionCounts.positions;
    const samples = FUNCTION_CARDS.reduce((sum, card) => sum + Number(cardCounts[card] ?? 0), 0);
    const historyWeight = profile.history_weight
      * Math.min(1, samples / policy.observationConfidenceGames);
    const weighted = actions.map((action) => ({
      action,
      weight: (Number(cardCounts[action.card] ?? 0) + 1)
        * (Number(positionCounts[String(action.position)] ?? 0) + 1),
    }));
    const total = weighted.reduce((sum, entry) => sum + entry.weight, 0);
    return weighted.map((entry) => ({
      action: entry.action,
      probability: (1 - historyWeight) * uniform + historyWeight * entry.weight / total,
    }));
  };

  const scoreFunctionActions = ({
    cpuBoard,
    playerBoard,
    cpuCards,
    playerCards,
    cpuMajorScore = 0,
    difficulty = "intermediate",
    mode = "advanced",
  }) => {
    const profile = profileFor(difficulty);
    const cpuActions = cpuCards.flatMap((card) =>
      [1, 2, 3, 4, 5].map((position) => ({ card, position })),
    );
    const playerDistribution = predictFunctionDistribution({
      playerCards,
      difficulty,
      observations: observationStore.modes[mode] ?? observationStore.modes.advanced,
    });
    return cpuActions.map((cpuAction) => {
      const outcomes = playerDistribution.map(({ action: playerAction, probability }) => {
        const resolved = resolveFunctionActions(cpuBoard, playerBoard, cpuAction, playerAction);
        const diff = boardScoreDiff(resolved.cpuBoard, resolved.playerBoard);
        const major = diff > 0 ? 1 : diff < 0 ? -1 : 0;
        const clinchBonus = major > 0 && cpuMajorScore >= 1 ? 2 : 0;
        return { utility: 12 * major + diff + clinchBonus, probability };
      });
      const expected = outcomes.reduce(
        (sum, outcome) => sum + outcome.utility * outcome.probability,
        0,
      );
      const worst = Math.min(...outcomes.map((outcome) => outcome.utility));
      const reserveCost = cpuCards.length > 1
        ? profile.reserve_weight * policy.functionReserveValue[cpuAction.card]
        : 0;
      return {
        action: cpuAction,
        score: (1 - profile.worst_case_weight) * expected
          + profile.worst_case_weight * worst
          - reserveCost,
      };
    });
  };

  // Exact maximin mix of the row player for strictly positive payoffs: the
  // column player's LP (max sum z, A z <= 1) is solved from the slack basis and
  // the row strategy is read from the dual values. Bland's rule and explicit
  // loops keep every pivot identical to the Python reference.
  const simplex = (rows) => {
    const m = rows.length;
    const n = rows[0].length;
    const width = n + m + 1;
    const table = rows.map((row, i) => {
      const line = [...row, ...Array(m).fill(0), 1];
      line[n + i] = 1;
      return line;
    });
    const objective = [...Array(n).fill(-1), ...Array(m + 1).fill(0)];
    const basis = rows.map((_, i) => n + i);
    for (let step = 0; step < 400; step += 1) {
      let enter = -1;
      for (let j = 0; j < n + m; j += 1) {
        if (objective[j] < -1e-9) { enter = j; break; }
      }
      if (enter < 0) break;
      let leave = -1;
      let best = 0;
      for (let i = 0; i < m; i += 1) {
        const pivot = table[i][enter];
        if (pivot <= 1e-9) continue;
        const ratio = table[i][width - 1] / pivot;
        if (leave < 0 || ratio < best - 1e-12 || (ratio <= best + 1e-12 && basis[i] < basis[leave])) {
          leave = i;
          best = ratio;
        }
      }
      if (leave < 0) break;
      const pivotRow = table[leave];
      const pivot = pivotRow[enter];
      for (let j = 0; j < width; j += 1) pivotRow[j] /= pivot;
      for (let i = 0; i < m; i += 1) {
        const factor = table[i][enter];
        if (i === leave || factor === 0) continue;
        const line = table[i];
        for (let j = 0; j < width; j += 1) line[j] -= factor * pivotRow[j];
      }
      const factor = objective[enter];
      for (let j = 0; j < width; j += 1) objective[j] -= factor * pivotRow[j];
      basis[leave] = enter;
    }
    const weights = rows.map((_, i) => Math.max(0, objective[n + i]));
    let total = 0;
    for (const value of weights) total += value;
    return total <= 0 ? weights.map(() => 1 / m) : weights.map((value) => value / total);
  };

  // Exact mixed strategy of a simultaneous zero-sum matrix game. Identical
  // actions share their probability evenly; pruning drops weakly dominated ones.
  const solveMatrix = (matrix, prune = true) => {
    const scaled = matrix.map((row) => row.map((value) => Math.floor(value * 1e8 + 0.5)));
    const groups = new Map();
    scaled.forEach((row, i) => {
      const key = row.join(",");
      if (!groups.has(key)) groups.set(key, { row, members: [] });
      groups.get(key).members.push(i);
    });
    let rows = [...groups.values()];
    if (prune) {
      rows = rows.filter((entry) => !rows.some((other) =>
        other !== entry && other.row.every((value, k) => value >= entry.row[k])));
    }
    const columns = [];
    const seen = new Set();
    for (let j = 0; j < scaled[0].length; j += 1) {
      const column = rows.map((entry) => entry.row[j]);
      const key = column.join(",");
      if (!seen.has(key)) {
        seen.add(key);
        columns.push(column);
      }
    }
    let solution = [1];
    if (rows.length > 1) {
      let low = Infinity;
      for (const column of columns) for (const value of column) if (value < low) low = value;
      solution = simplex(rows.map((_, i) => columns.map((column) => (column[i] - low) / 1e8 + 1)));
    }
    const probabilities = Array(matrix.length).fill(0);
    rows.forEach((entry, index) => entry.members.forEach((i) => {
      probabilities[i] = solution[index] / entry.members.length;
    }));
    return probabilities;
  };

  const counterWeight = (observations) => {
    const profile = profileFor("expert");
    const { samples = 0, advantage = 0 } = observations?.functionTactics ?? {};
    if (samples <= 0) return profile.opponent_weight;
    const skill = Math.max(0, Math.min(1, (advantage / samples - 0.05) / 0.45));
    const learned = profile.opponent_weight_min
      + skill * (profile.opponent_weight_max - profile.opponent_weight_min);
    const confidence = Math.min(1, samples / 16);
    return (1 - confidence) * profile.opponent_weight + confidence * learned;
  };

  const functionActions = (cards) => FUNCTION_CARDS.filter((card) => cards.includes(card)).flatMap((card) =>
      (card === "JK" ? [1] : [1, 2, 3, 4, 5]).map((position) => ({ card, position })));

  // Only immutable rule outcomes are shared between decisions, never learned scores.
  const functionDiffCache = new Map();
  const functionDiffs = (cpuBoard, playerBoard, actions, replies) => {
    const key = `${cpuBoard.join("")}|${playerBoard.join("")}|${actions.map((a) => a.card).join("")}|${replies.map((a) => a.card).join("")}`;
    if (functionDiffCache.has(key)) return functionDiffCache.get(key);
    const diffs = actions.map((action) => replies.map((reply) => {
      const resolved = resolveFunctionActions(cpuBoard, playerBoard, action, reply);
      return boardScoreDiff(resolved.cpuBoard, resolved.playerBoard);
    }));
    if (functionDiffCache.size >= 4096) functionDiffCache.delete(functionDiffCache.keys().next().value);
    functionDiffCache.set(key, diffs);
    return diffs;
  };

  // Share of a decision handed to exploitation: earned slowly, lost quickly.
  const trustOf = (state, minSamples) => {
    if (!state || !(state.samples > 0)) return 0;
    const level = Math.min(state.edge / state.samples, state.edgeFast);
    return profileFor("expert").exploit_cap
      * Math.max(0, Math.min(1, level / EXPERT.trust_full_edge))
      * Math.min(1, state.samples / minSamples);
  };

  // Chance of an action when a card, then one of its positions, is drawn evenly.
  const actionShare = (cards, action) => 1 / (cards.length * (action.card === "JK" ? 1 : 5));

  // Everything about the player's function play that does not depend on the
  // board. The reply prediction mixes three experts, weighted by how well each
  // has explained this player: the habit for this hand, a naive pick of the
  // best own card for the board as it lies, and a tactical pick that also
  // weighs the CPU replies. The last two are evaluated per board.
  const functionModel = (cpuCards, playerCards, observations) => {
    const actions = functionActions(cpuCards);
    const replies = functionActions(playerCards);
    const hand = FUNCTION_CARDS.filter((card) => playerCards.includes(card));
    const uniform = replies.map((reply) => actionShare(hand, reply));
    const joint = observations?.functionContexts?.[hand.join("|")] ?? {};
    let total = EXPERT.function_prior;
    const counts = replies.map(({ card, position }) => {
      let count = 0;
      for (const slot of card === "JK" ? [1, 2, 3, 4, 5] : [position]) {
        count += Number(joint[`${card}:${slot}`] ?? 0);
      }
      total += count;
      return count;
    });
    const habit = counts.map((count, j) => (count + EXPERT.function_prior * uniform[j]) / total);
    const stored = observations?.functionExperts;
    const hedge = FUNCTION_EXPERTS.map((name) =>
      Math.exp(Math.max(-50, Math.min(50, Number(stored?.scores?.[name] ?? 0)))));
    // A well-predicted player is countered; an unread tactical one is defended against.
    const weight = counterWeight(observations) * (1 - trustOf(stored, EXPERT.function_trust_min_samples));
    const cpuUniform = actions.map((action) => actionShare(cpuCards, action));
    return { actions, replies, uniform, habit, hedge, weight, cpuUniform };
  };

  // CPU win (1), draw (0), player win (-1), or null while the match is in play.
  const advancedMatchWinner = (cpu, player, majorRound, minorLead) => {
    if (cpu >= 2 || player >= 2 || (majorRound >= 3 && cpu !== player) || majorRound >= 4) {
      return Math.sign(cpu - player) || Math.sign(minorLead);
    }
    return null;
  };

  // [match finished, CPU equity in -1..1] once a major round resolves.
  const matchAfter = (cpuMajor, playerMajor, majorRound, minorLead, major) => {
    const cpu = cpuMajor + (major > 0 ? 1 : 0);
    const player = playerMajor + (major < 0 ? 1 : 0);
    const winner = advancedMatchWinner(cpu, player, majorRound, minorLead);
    if (winner !== null) return [true, winner];
    return [false, matchEquity(cpu, player, majorRound + 1, Math.sign(minorLead))];
  };

  // Equity before a major round, with a neutral prior for unplayed rounds.
  const equityCache = new Map();
  const matchEquity = (cpuMajor, playerMajor, majorRound, minorSign) => {
    const key = `${cpuMajor}|${playerMajor}|${majorRound}|${minorSign}`;
    if (!equityCache.has(key)) {
      const win = EXPERT.round_win_prior;
      const drawn = EXPERT.round_draw_prior;
      equityCache.set(key, win * matchAfter(cpuMajor, playerMajor, majorRound, minorSign, 1)[1]
        + drawn * matchAfter(cpuMajor, playerMajor, majorRound, minorSign, 0)[1]
        + win * matchAfter(cpuMajor, playerMajor, majorRound, minorSign, -1)[1]);
    }
    return equityCache.get(key);
  };

  // One function card is spent per major round, so the hand size dates the round.
  const matchContext = (cpuCards, cpuMajor = 0, playerMajor = 0, minorLead = 0) =>
    [cpuMajor, playerMajor, Math.min(4, Math.max(1, 5 - cpuCards.length)), minorLead];

  // Map a round's small-point difference to [CPU utility, match finished].
  const matchStake = (match) => {
    const [cpuMajor, playerMajor, majorRound, minorLead] = match;
    const stakes = new Map();
    return (diff) => {
      if (!stakes.has(diff)) {
        const [finished, equity] = matchAfter(
          cpuMajor, playerMajor, majorRound, minorLead + diff, Math.sign(diff));
        stakes.set(diff, [EXPERT.match_equity_scale * equity + diff, finished]);
      }
      return stakes.get(diff);
    };
  };

  // Match-aware CPU utility of every (action, reply) cell, with and without
  // reserve: losing at the player's match point ends everything, a drawn round
  // can already win the match, and reserve cost only applies while later
  // rounds still exist.
  const functionUtilities = (diffs, actions, cpuCards, stake) => {
    const reserveWeight = cpuCards.length > 1 ? profileFor("expert").reserve_weight : 0;
    const bases = [];
    const utilities = actions.map((action, i) => {
      const reserve = reserveWeight * (policy.functionReserveValue[action.card] ?? 0);
      const plain = [];
      const outcomes = diffs[i].map((diff) => {
        const [base, finished] = stake(diff);
        plain.push(base);
        return finished ? base : base - reserve;
      });
      bases.push(plain);
      return outcomes;
    });
    return { utilities, bases };
  };

  // Sharp but not absolute preference for the highest values.
  const softChoice = (values) => {
    const best = Math.max(...values);
    const weights = values.map((value) => Math.exp(EXPERT.function_sharpness * (value - best)));
    let total = 0;
    for (const weight of weights) total += weight;
    return weights.map((weight) => weight / total);
  };

  // { mixture, experts } over the player's replies for this board.
  const functionPredictions = (model, cpuBoard, playerBoard, bases, stake) => {
    const { replies, uniform, habit, hedge, cpuUniform } = model;
    const tactical = replies.map((_, j) => {
      let value = 0;
      for (let i = 0; i < bases.length; i += 1) value -= cpuUniform[i] * bases[i][j];
      return value;
    });
    const alone = functionDiffs(cpuBoard, playerBoard, [NULL_ACTION], replies)[0];
    const experts = [habit, softChoice(alone.map((diff) => -stake(diff)[0])), softChoice(tactical)];
    let total = 1;
    for (const weight of hedge) total += weight;
    const mixture = replies.map((_, j) => {
      let value = uniform[j];
      hedge.forEach((weight, k) => { value += weight * experts[k][j]; });
      return value / total;
    });
    return { mixture, experts };
  };

  const columnFloor = (probabilities, rows) => {
    let value = Infinity;
    for (let column = 0; column < rows[0].length; column += 1) {
      let total = 0;
      for (let i = 0; i < rows.length; i += 1) total += probabilities[i] * rows[i][column];
      value = Math.min(value, total);
    }
    return value;
  };

  const evaluateFunctions = (cpuBoard, playerBoard, cpuCards, match, model, prune = true) => {
    const { actions, replies, weight } = model;
    const diffs = functionDiffs(cpuBoard, playerBoard, actions, replies);
    const stake = matchStake(match);
    const { utilities, bases } = functionUtilities(diffs, actions, cpuCards, stake);
    const prediction = functionPredictions(model, cpuBoard, playerBoard, bases, stake).mixture;
    const guaranteed = [];
    const matrix = utilities.map((outcomes, i) => {
      let expected = 0;
      outcomes.forEach((value, j) => { expected += value * prediction[j]; });
      guaranteed.push(Math.min(...diffs[i]) > 0);
      return outcomes.map((value) => weight * value + (1 - weight) * expected);
    });
    const hasForcedWin = guaranteed.some(Boolean);
    const candidates = actions.map((_, i) => i).filter((i) => !hasForcedWin || guaranteed[i]);
    const selected = candidates.map((i) => matrix[i]);
    const probabilities = solveMatrix(selected, prune);
    const distribution = candidates.map((i, index) => ({ action: actions[i], probability: probabilities[index] }))
      .filter((entry) => entry.probability > 0);
    return { distribution, value: columnFloor(probabilities, selected) };
  };

  const expertFunctionDistribution = ({
    cpuBoard, playerBoard, cpuCards, playerCards,
    cpuMajorScore = 0, playerMajorScore = 0, minorLead = 0, mode = "advanced", useCampaignHistory = false,
  }) => {
    const observations = useCampaignHistory ? campaignObservations
      : observationStore.modes[mode] ?? observationStore.modes.advanced;
    const model = functionModel(cpuCards, playerCards, observations);
    if (!model.actions.length || !model.replies.length) return [];
    return evaluateFunctions(cpuBoard, playerBoard, cpuCards,
      matchContext(cpuCards, cpuMajorScore, playerMajorScore, minorLead), model).distribution;
  };

  const permutations = (cards) => cards.length === 0 ? [[]] : cards.flatMap((card) =>
    permutations(cards.filter((value) => value !== card)).map((tail) => [card, ...tail]));

  const rankClass = (card, remaining) =>
    card === remaining.at(-1) ? "high" : card === remaining[0] ? "low" : "mid";

  // One distribution per NUMBER_EXPERTS entry over the sorted remaining cards.
  const expertPredictions = (observations, remaining, roundIndex, prevPlayer, prevCpu) => {
    const alpha = EXPERT.smoothing;
    const model = observations.numberModel;
    const smooth = (counts = {}) => {
      const values = remaining.map((card) => Number(counts[String(card)] ?? 0) + alpha);
      let total = 0;
      for (const value of values) total += value;
      return values.map((value) => value / total);
    };
    const predictions = [
      smooth(observations.numberCounts[roundIndex]),
      smooth(model.positionFast[roundIndex]),
      smooth(model.afterOwn[String(prevPlayer)]),
      smooth(model.afterCpu[String(prevCpu)]),
    ];
    const counts = prevPlayer && prevCpu
      ? model.reaction[REACTION_OUTCOMES[roundPayoff(prevCpu, prevPlayer) + 1]] : {};
    const classes = remaining.map((card) => rankClass(card, remaining));
    let total = 0;
    for (const name of RANK_CLASSES) {
      if (classes.includes(name)) total += Number(counts[name] ?? 0) + alpha;
    }
    predictions.push(classes.map((name) => (Number(counts[name] ?? 0) + alpha) / total
      / classes.filter((value) => value === name).length));
    return predictions;
  };

  // Hedge over the experts; an implicit uniform expert keeps weight one.
  const mixPredictions = (scores, predictions, count) => {
    const weights = NUMBER_EXPERTS.map((name) =>
      Math.exp(Math.max(-50, Math.min(50, Number(scores[name] ?? 0)))));
    let total = 1;
    for (const weight of weights) total += weight;
    return Array.from({ length: count }, (_, j) => {
      let value = 1 / count;
      weights.forEach((weight, k) => { value += weight * predictions[k][j]; });
      return value / total;
    });
  };

  // Charge every expert, and the mixture itself, for one revealed card.
  const scoreRound = (state, observations, remaining, roundIndex, prevPlayer, prevCpu, actual) => {
    const count = remaining.length;
    if (count < 2) return;
    const predictions = expertPredictions(observations, remaining, roundIndex, prevPlayer, prevCpu);
    const index = remaining.indexOf(actual);
    const gain = Math.log(mixPredictions(state.scores, predictions, count)[index] * count);
    NUMBER_EXPERTS.forEach((name, k) => {
      state.scores[name] = Number(state.scores[name] ?? 0) + Math.log(predictions[k][index] * count);
    });
    state.edge += gain;
    state.samples += 1;
    state.edgeFast += EXPERT.edge_fast_rate * (gain - state.edgeFast);
  };

  const scoreSequence = (state, observations, playerSequence, cpuSequence) => {
    const remaining = [...NUMBER_CARDS];
    for (let index = 0; index < Math.min(5, playerSequence.length); index += 1) {
      const card = playerSequence[index];
      if (!remaining.includes(card)) break;
      scoreRound(state, observations, [...remaining], index,
        index ? playerSequence[index - 1] : 0,
        index && cpuSequence.length >= index ? cpuSequence[index - 1] : 0,
        card);
      remaining.splice(remaining.indexOf(card), 1);
    }
  };

  // Trust is the share of a decision handed to exploitation. It is earned
  // slowly from the mixture's measured edge over a uniform guess and lost
  // quickly: the cards already revealed this game are scored before deciding.
  const numberPredictor = (observations, playerHistory = [], cpuHistory = []) => {
    const stored = observations.numberModel;
    const state = {
      scores: { ...stored.scores }, edge: stored.edge, samples: stored.samples, edgeFast: stored.edgeFast,
    };
    scoreSequence(state, observations, playerHistory, cpuHistory);
    const trust = trustOf(state, EXPERT.trust_min_samples);
    const cache = new Map();
    const predict = (remaining, roundIndex, prevPlayer, prevCpu) => {
      const key = `${remaining.join("")}|${roundIndex}|${prevPlayer}|${prevCpu}`;
      if (!cache.has(key)) {
        const mixed = mixPredictions(state.scores,
          expertPredictions(observations, remaining, roundIndex, prevPlayer, prevCpu), remaining.length);
        cache.set(key, Object.fromEntries(remaining.map((card, i) => [card, mixed[i]])));
      }
      return cache.get(key);
    };
    return { predict, trust };
  };

  // Value when the remaining cards pair up uniformly: the basic-mode equilibrium.
  const matchingCache = new Map();
  const matchingValue = (cpu, player, scoreDiff) => {
    const key = `${cpu.join("")}|${player.join("")}|${scoreDiff}`;
    if (!matchingCache.has(key)) {
      let total = 0;
      let count = 0;
      for (const order of permutations(player)) {
        let diff = scoreDiff;
        cpu.forEach((cpuCard, i) => { diff += roundPayoff(cpuCard, order[i]); });
        total += terminalUtility(diff);
        count += 1;
      }
      matchingCache.set(key, total / count);
    }
    return matchingCache.get(key);
  };

  const without = (cards, card) => cards.filter((value) => value !== card);

  // Mixed number-card policy: equilibrium play, tilted by earned trust. Each
  // cell of the card-versus-card matrix blends the equilibrium value of the
  // resulting position with the value of exploiting the predicted habits.
  const expertNumberDistribution = ({
    cpuRemaining, playerRemaining, scoreDiff = 0, roundIndex = 0, mode = "basic",
    cpuBoard = [], playerBoard = [], cpuCards: cpuFunctions, playerCards: playerFunctions,
    cpuMajorScore = 0, playerMajorScore = 0, minorLead = 0, planningSeed = 0, useCampaignHistory = false,
  }) => {
    const cpuCards = [...new Set(cpuRemaining)].sort();
    const playerCards = [...new Set(playerRemaining)].sort();
    if (cpuCards.length === 0 || cpuCards.length !== playerCards.length) return [];
    const observations = useCampaignHistory ? campaignObservations
      : observationStore.modes[mode] ?? observationStore.modes.basic;
    const { predict, trust } = numberPredictor(observations, playerBoard, cpuBoard);
    const entries = (probabilities) => cpuCards
      .map((card, i) => ({ action: card, probability: probabilities[i] }))
      .filter((entry) => entry.probability > 0);
    if (mode === "advanced" && cpuFunctions && playerFunctions) {
      return entries(advancedNumberProbabilities(cpuCards, playerCards, roundIndex, observations, {
        cpuBoard, playerBoard, cpuCards: cpuFunctions, playerCards: playerFunctions,
        cpuMajorScore, playerMajorScore, minorLead,
      }, predict, trust, planningSeed));
    }
    // Uniform play is the exact basic-mode equilibrium.
    if (cpuCards.length === 1 || trust <= 0) return entries(cpuCards.map(() => 1 / cpuCards.length));

    const memo = new Map();
    const exploit = (cpu, player, diff, prevPlayer, prevCpu) => {
      if (cpu.length === 0) return terminalUtility(diff);
      const key = `${cpu.join("")}|${player.join("")}|${diff}|${prevPlayer}|${prevCpu}`;
      if (memo.has(key)) return memo.get(key);
      const prediction = predict(player, roundIndex + cpuCards.length - cpu.length, prevPlayer, prevCpu);
      let best = -Infinity;
      for (const cpuCard of cpu) {
        let total = 0;
        for (const playerCard of player) {
          total += prediction[playerCard] * exploit(without(cpu, cpuCard), without(player, playerCard),
            diff + roundPayoff(cpuCard, playerCard), playerCard, cpuCard);
        }
        best = Math.max(best, total);
      }
      memo.set(key, best);
      return best;
    };
    const prediction = predict(playerCards, roundIndex, playerBoard.at(-1) ?? 0, cpuBoard.at(-1) ?? 0);
    const matrix = cpuCards.map((cpuCard) => {
      const nextCpu = without(cpuCards, cpuCard);
      const children = playerCards.map((playerCard) => ({
        nextPlayer: without(playerCards, playerCard),
        diff: scoreDiff + roundPayoff(cpuCard, playerCard),
        playerCard,
      }));
      let expected = 0;
      for (const { nextPlayer, diff, playerCard } of children) {
        expected += prediction[playerCard] * exploit(nextCpu, nextPlayer, diff, playerCard, cpuCard);
      }
      return children.map(({ nextPlayer, diff }) =>
        (1 - trust) * matchingValue(nextCpu, nextPlayer, diff) + trust * expected);
    });
    return entries(solveMatrix(matrix));
  };

  // Closed-loop search through the function phase. With few cards left the
  // whole remaining tree is solved as nested matrix games; earlier, each
  // first-card pairing is valued by seeded random completions of both hands,
  // so no player order is privileged.
  const advancedNumberProbabilities = (cpuCards, playerCards, roundIndex, observations, context, predict, trust, planningSeed) => {
    if (context.cpuBoard.length !== roundIndex || context.playerBoard.length !== roundIndex
      || [...context.cpuBoard, ...cpuCards].sort().join("") !== "12345"
      || [...context.playerBoard, ...playerCards].sort().join("") !== "12345") {
      throw new Error("Advanced search needs revealed prefixes and legal remaining cards");
    }
    const profile = profileFor("expert");
    const model = functionModel(context.cpuCards, context.playerCards, observations);
    const match = matchContext(context.cpuCards, context.cpuMajorScore, context.playerMajorScore, context.minorLead);
    // Numbers are countered as hard as the function phase: a player who has
    // shown no tactical play is assumed to keep drawing from the prediction.
    const share = 1 - counterWeight(observations) * (1 - trust);
    const leaves = new Map();
    let randomState = planningSeed % (policy.planningModulus - 1) + 1;

    const leaf = (cpuBoard, playerBoard) => {
      const key = `${cpuBoard.join("")}|${playerBoard.join("")}`;
      if (!leaves.has(key)) {
        leaves.set(key, evaluateFunctions(cpuBoard, playerBoard, context.cpuCards, match, model, false).value);
      }
      return leaves.get(key);
    };
    const shuffled = (source) => {
      const cards = [...source];
      for (let i = cards.length - 1; i > 0; i -= 1) {
        randomState = randomState * policy.planningMultiplier % policy.planningModulus;
        const j = randomState % (i + 1);
        [cards[i], cards[j]] = [cards[j], cards[i]];
      }
      return cards;
    };
    const rollout = (cpuBoard, playerBoard, cpuRest, playerRest) => {
      let total = 0;
      for (let sample = 0; sample < profile.planning_samples; sample += 1) {
        const cpuTail = shuffled(cpuRest);
        total += leaf([...cpuBoard, ...cpuTail], [...playerBoard, ...shuffled(playerRest)]);
      }
      return total / profile.planning_samples;
    };
    const solve = (cpuBoard, playerBoard, cpuRest, playerRest) => {
      if (cpuRest.length === 1) {
        return { probabilities: [1], value: leaf([...cpuBoard, ...cpuRest], [...playerBoard, ...playerRest]) };
      }
      const prediction = predict(playerRest, cpuBoard.length, playerBoard.at(-1) ?? 0, cpuBoard.at(-1) ?? 0);
      const exact = cpuRest.length <= profile.planning_exact_cards;
      const matrix = cpuRest.map((cpuCard) => {
        const values = playerRest.map((playerCard) => {
          const child = [[...cpuBoard, cpuCard], [...playerBoard, playerCard],
            without(cpuRest, cpuCard), without(playerRest, playerCard)];
          return exact ? solve(...child).value : rollout(...child);
        });
        let expected = 0;
        playerRest.forEach((playerCard, j) => { expected += prediction[playerCard] * values[j]; });
        return values.map((value) => (1 - share) * value + share * expected);
      });
      const probabilities = solveMatrix(matrix, false);
      return { probabilities, value: columnFloor(probabilities, matrix) };
    };
    return solve(context.cpuBoard, context.playerBoard, cpuCards, playerCards).probabilities;
  };

  const chooseFunctionAction = (state, rng = Math.random) => {
    if (state.difficulty === "expert") {
      return draw(expertFunctionDistribution(state), rng);
    }
    return chooseFromScores(
      scoreFunctionActions(state),
      state.difficulty ?? "intermediate",
      17,
      rng,
      "function",
    );
  };

  // Record one completed five-card order and the CPU cards it faced.
  const learnNumberSequence = (observations, sequence, cpuSequence = []) => {
    const model = observations.numberModel;
    const played = sequence.slice(0, 5);
    const faced = cpuSequence.slice(0, 5);
    NUMBER_EXPERTS.forEach((name) => { model.scores[name] = Number(model.scores[name] ?? 0) * EXPERT.score_decay; });
    model.edge *= EXPERT.score_decay;
    model.samples *= EXPERT.score_decay;
    // Score with the tables as they stood before this game, then learn from it.
    scoreSequence(model, observations, played, faced);

    const tables = [[observations.numberCounts, policy.observationDecay], [model.positionFast, EXPERT.fast_decay]];
    for (const name of ["afterOwn", "afterCpu", "reaction"]) {
      tables.push([Object.values(model[name]), policy.observationDecay]);
    }
    for (const [rows, rate] of tables) {
      for (const row of rows) for (const key of Object.keys(row)) row[key] = Number(row[key]) * rate;
    }
    const remaining = [...NUMBER_CARDS];
    played.forEach((card, index) => {
      observations.numberCounts[index][String(card)] += 1;
      model.positionFast[index][String(card)] += 1;
      const fresh = remaining.includes(card);
      if (index && fresh) {
        const previous = played[index - 1];
        model.afterOwn[String(previous)][String(card)] += 1;
        if (faced.length >= index) {
          const cpuPrevious = faced[index - 1];
          model.afterCpu[String(cpuPrevious)][String(card)] += 1;
          model.reaction[REACTION_OUTCOMES[roundPayoff(cpuPrevious, previous) + 1]][rankClass(card, remaining)] += 1;
        }
      }
      if (fresh) remaining.splice(remaining.indexOf(card), 1);
    });
    observations.completedSequences += 1;
  };

  const recordNumberSequence = (mode, sequence, cpuSequence) => {
    learnNumberSequence(observationStore.modes[mode] ?? observationStore.modes.basic, sequence, cpuSequence);
    saveStore();
  };

  // Charge each function expert, and their mixture, for the reply just seen.
  const scoreFunctionReply = (observations, card, position, context) => {
    const model = functionModel(context.cpuCards, context.playerCards, observations);
    const { actions, replies, uniform } = model;
    const stake = matchStake(matchContext(context.cpuCards, context.cpuMajorScore ?? 0,
      context.playerMajorScore ?? 0, context.minorLead ?? 0));
    const diffs = functionDiffs(context.cpuBoard, context.playerBoard, actions, replies);
    const { bases } = functionUtilities(diffs, actions, context.cpuCards, stake);
    const { mixture, experts } = functionPredictions(model, context.cpuBoard, context.playerBoard, bases, stake);
    const index = replies.findIndex((reply) => reply.card === card
      && reply.position === (card === "JK" ? 1 : position));
    if (index < 0) return;
    const state = observations.functionExperts;
    const decay = EXPERT.score_decay;
    const gain = Math.log(mixture[index] / uniform[index]);
    FUNCTION_EXPERTS.forEach((name, k) => {
      state.scores[name] = Number(state.scores[name] ?? 0) * decay + Math.log(experts[k][index] / uniform[index]);
    });
    state.edge = state.edge * decay + gain;
    state.samples = state.samples * decay + 1;
    state.edgeFast += EXPERT.edge_fast_rate * (gain - state.edgeFast);
  };

  const learnFunctionAction = (observations, card, position, context) => {
    if (context) {
      // Score the experts on this reply before any table learns from it.
      scoreFunctionReply(observations, card, position, context);
      const actions = functionActions(context.cpuCards);
      const replies = functionActions(context.playerCards);
      const diffs = functionDiffs(context.cpuBoard, context.playerBoard, actions, replies);
      const cpuWeights = actions.map((action) => 1 / (context.cpuCards.length * (action.card === "JK" ? 1 : 5)));
      const values = replies.map((_, j) => diffs.reduce((sum, row, i) => sum + cpuWeights[i]
        * (-12 * Math.sign(row[j]) - row[j]), 0));
      const average = values.reduce((sum, value, j) => sum
        + value / (context.playerCards.length * (replies[j].card === "JK" ? 1 : 5)), 0);
      const spread = Math.max(...values.map((value) => Math.abs(value - average)));
      const evidence = observations.functionTactics;
      evidence.samples *= policy.observationDecay;
      evidence.advantage *= policy.observationDecay;
      if (spread > 1e-9) {
        const chosen = replies.findIndex((action) => action.card === card
          && action.position === (card === "JK" ? 1 : position));
        evidence.samples += 1;
        evidence.advantage += (values[chosen] - average) / spread;
      }
      const key = FUNCTION_CARDS.filter((value) => context.playerCards.includes(value)).join("|");
      const joint = observations.functionContexts[key] ??= {};
      Object.keys(joint).forEach((action) => { joint[action] *= policy.observationDecay; });
      const action = `${card}:${position}`;
      joint[action] = (joint[action] ?? 0) + 1;
    }
    FUNCTION_CARDS.forEach((key) => {
      observations.functionCounts.cards[key] =
        Number(observations.functionCounts.cards[key] ?? 0) * policy.observationDecay;
    });
    [1, 2, 3, 4, 5].forEach((key) => {
      observations.functionCounts.positions[String(key)] =
        Number(observations.functionCounts.positions[String(key)] ?? 0) * policy.observationDecay;
    });
    observations.functionCounts.cards[card] += 1;
    observations.functionCounts.positions[String(position)] += 1;
  };

  const recordFunctionAction = (mode, card, position, context = null) => {
    learnFunctionAction(observationStore.modes[mode] ?? observationStore.modes.advanced, card, position, context);
    saveStore();
  };

  const learnCampaignRound = ({ context, playerAction }) => {
    learnNumberSequence(campaignObservations, context.playerBoard, context.cpuBoard);
    learnFunctionAction(campaignObservations, playerAction.card, playerAction.position, context);
  };

  const loadCampaignHistory = (rounds) => {
    campaignObservations = emptyModeObservations();
    rounds.forEach(learnCampaignRound);
  };

  const clearObservations = () => {
    observationStore = emptyStore();
    try {
      global.localStorage.removeItem(STORAGE_KEY);
    } catch (_error) {
      return false;
    }
    return true;
  };

  const getObservationSummary = () => ({
    basic: observationStore.modes.basic.completedSequences,
    advanced: observationStore.modes.advanced.completedSequences,
  });

  global.ComputerStrategy = Object.freeze({
    available: true,
    schemaVersion: policy.schemaVersion,
    difficulties: Object.freeze(Object.keys(policy.difficultyProfiles)),
    chooseNumberCard,
    chooseFunctionAction,
    scoreNumberActions,
    scoreFunctionActions,
    expertFunctionDistribution,
    expertNumberDistribution,
    getOpponentCounterWeight: (mode = "advanced") => counterWeight(observationStore.modes[mode]),
    getCampaignCounterWeight: () => campaignObservations.completedSequences ? counterWeight(campaignObservations) : 0,
    loadCampaignHistory,
    learnCampaignRound,
    resolveFunctionActions,
    advancedMatchWinner,
    roundPayoff,
    recordNumberSequence,
    recordFunctionAction,
    clearObservations,
    getObservationSummary,
  });
})(window);
