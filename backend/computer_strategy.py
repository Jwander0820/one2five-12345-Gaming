"""Rule-based computer strategy for the 1-2-3-4-5 card game.

The browser cannot execute Python on GitHub Pages, so this module is the
canonical strategy definition and also exports the small policy manifest used
by the static JavaScript runtime.  There is no model training or server-side
state involved.
"""

from __future__ import annotations

import argparse
import json
import math
import random
from functools import lru_cache
from itertools import permutations
from pathlib import Path
from typing import Any, Iterable, Mapping, Sequence


NUMBER_CARDS = (1, 2, 3, 4, 5)
FUNCTION_CARDS = ("J", "Q", "K", "JK")
SCHEMA_VERSION = 1
OBSERVATION_DECAY = 0.98
OBSERVATION_CONFIDENCE_GAMES = 10
# Park-Miller generator: every product stays exact in a JavaScript double.
PLANNING_MODULUS = 2147483647
PLANNING_MULTIPLIER = 48271

# Scores are normalized before Gaussian noise is added.  The values below are
# deliberately readable and are verified by the balance simulation tests.
DIFFICULTY_PROFILES: dict[str, dict[str, float | int]] = {
    "beginner": {
        "lookahead": 1,
        "history_weight": 0.0,
        "random_rate": 0.55,
        "noise_sigma": 1.0,
        "blunder_rate": 0.12,
        "function_random_rate": 0.45,
        "function_noise_sigma": 0.90,
        "function_blunder_rate": 0.45,
        "worst_case_weight": 0.0,
        "reserve_weight": 0.0,
    },
    "intermediate": {
        "lookahead": 3,
        "history_weight": 0.30,
        "random_rate": 0.22,
        "noise_sigma": 0.42,
        "blunder_rate": 0.0,
        "function_random_rate": 0.70,
        "function_noise_sigma": 0.95,
        "function_blunder_rate": 0.0,
        "worst_case_weight": 0.0,
        "reserve_weight": 0.22,
    },
    "expert": {
        "lookahead": 5,
        "history_weight": 0.80,
        "random_rate": 0.0,
        "noise_sigma": 0.0,
        "blunder_rate": 0.0,
        "function_random_rate": 0.0,
        "function_noise_sigma": 0.0,
        "function_blunder_rate": 0.0,
        "worst_case_weight": 0.30,
        "reserve_weight": 0.36,
        "opponent_weight": 0.35,
        "opponent_weight_min": 0.08,
        "opponent_weight_max": 0.65,
        "exploit_cap": 0.90,
        "planning_exact_cards": 3,
        "planning_samples": 4,
    },
}

# Shared constants of the expert search and opponent model.  Exported so the
# browser runtime never keeps its own copy.
EXPERT_MODEL: dict[str, float] = {
    "match_equity_scale": 24.0,
    "round_win_prior": 0.47,
    "round_draw_prior": 0.06,
    "smoothing": 0.5,
    "fast_decay": 0.7,
    "score_decay": 0.9,
    "edge_fast_rate": 0.4,
    "trust_full_edge": 0.5,
    "trust_min_samples": 8.0,
    "function_trust_min_samples": 4.0,
    "function_sharpness": 0.35,
    "function_prior": 2.0,
}
NUMBER_EXPERTS = ("position", "recent", "after_own", "after_cpu", "reaction")
FUNCTION_EXPERTS = ("habit", "naive", "tactical")
REACTION_OUTCOMES = ("w", "d", "l")
RANK_CLASSES = ("low", "mid", "high")

FUNCTION_RESERVE_VALUE = {"J": 0.8, "Q": 0.8, "K": 1.2, "JK": 1.8}
# Resolves as "no card played": how a board looks to someone ignoring the reply.
NULL_ACTION = ("", 0)


def round_payoff(cpu_card: int, player_card: int) -> int:
    """Return +1 for a CPU win, -1 for a player win, otherwise 0."""

    if cpu_card == player_card:
        return 0
    if (cpu_card, player_card) in {(1, 5), (2, 4)}:
        return 1
    if (player_card, cpu_card) in {(1, 5), (2, 4)}:
        return -1
    return 1 if cpu_card > player_card else -1


def _terminal_utility(score_diff: int) -> float:
    if score_diff > 0:
        return 4.0 + score_diff * 0.2
    if score_diff < 0:
        return -4.0 + score_diff * 0.2
    return 0.0


@lru_cache(maxsize=None)
def _future_value(
    cpu_remaining: tuple[int, ...],
    player_remaining: tuple[int, ...],
    score_diff: int,
    depth: int,
) -> float:
    if not cpu_remaining:
        return _terminal_utility(score_diff)
    if depth <= 0:
        return score_diff * 0.6

    row_values: list[float] = []
    for cpu_card in cpu_remaining:
        continuations = []
        next_cpu = tuple(card for card in cpu_remaining if card != cpu_card)
        for player_card in player_remaining:
            next_player = tuple(card for card in player_remaining if card != player_card)
            continuations.append(
                _future_value(
                    next_cpu,
                    next_player,
                    score_diff + round_payoff(cpu_card, player_card),
                    depth - 1,
                )
            )
        row_values.append(sum(continuations) / len(continuations))
    return max(row_values)


def _empty_number_counts() -> list[dict[str, float]]:
    return [{str(card): 0.0 for card in NUMBER_CARDS} for _ in range(5)]


def _empty_function_counts() -> dict[str, Any]:
    return {
        "cards": {card: 0.0 for card in FUNCTION_CARDS},
        "positions": {str(position): 0.0 for position in range(1, 6)},
    }


def _empty_card_table() -> dict[str, dict[str, float]]:
    return {str(card): {str(next_card): 0.0 for next_card in NUMBER_CARDS} for card in NUMBER_CARDS}


def _empty_number_model() -> dict[str, Any]:
    return {
        "position_fast": _empty_number_counts(),
        "after_own": _empty_card_table(),
        "after_cpu": _empty_card_table(),
        "reaction": {outcome: {name: 0.0 for name in RANK_CLASSES} for outcome in REACTION_OUTCOMES},
        "scores": {name: 0.0 for name in NUMBER_EXPERTS},
        "edge": 0.0,
        "samples": 0.0,
        "edge_fast": 0.0,
    }


def _empty_function_experts() -> dict[str, Any]:
    return {"scores": {name: 0.0 for name in FUNCTION_EXPERTS},
            "edge": 0.0, "samples": 0.0, "edge_fast": 0.0}


def empty_observations() -> dict[str, Any]:
    return {
        "completed_sequences": 0,
        "number_counts": _empty_number_counts(),
        "number_model": _empty_number_model(),
        "function_counts": _empty_function_counts(),
        "function_contexts": {},
        "function_tactics": {"samples": 0.0, "advantage": 0.0},
        "function_experts": _empty_function_experts(),
    }


def _profile(difficulty: str) -> Mapping[str, float | int]:
    try:
        return DIFFICULTY_PROFILES[difficulty]
    except KeyError as exc:
        raise ValueError(f"Unknown difficulty: {difficulty}") from exc


def predict_number_distribution(
    player_remaining: Sequence[int],
    round_index: int,
    difficulty: str,
    observations: Mapping[str, Any] | None = None,
) -> dict[int, float]:
    """Blend a uniform prior with position-frequency observations."""

    remaining = tuple(sorted(set(player_remaining)))
    if not remaining:
        return {}

    profile = _profile(difficulty)
    uniform = 1.0 / len(remaining)
    history_cap = float(profile["history_weight"])
    if not observations or history_cap <= 0:
        return {card: uniform for card in remaining}

    counts_by_round = observations.get("number_counts", [])
    counts = counts_by_round[round_index] if round_index < len(counts_by_round) else {}
    smoothed = {card: float(counts.get(str(card), 0.0)) + 1.0 for card in remaining}
    smoothed_total = sum(smoothed.values())
    samples = sum(float(counts.get(str(card), 0.0)) for card in NUMBER_CARDS)
    confidence = min(1.0, samples / OBSERVATION_CONFIDENCE_GAMES)
    history_weight = history_cap * confidence
    return {
        card: (1.0 - history_weight) * uniform
        + history_weight * smoothed[card] / smoothed_total
        for card in remaining
    }


def score_number_actions(
    cpu_remaining: Sequence[int],
    player_remaining: Sequence[int],
    score_diff: int,
    round_index: int,
    difficulty: str,
    observations: Mapping[str, Any] | None = None,
) -> dict[int, float]:
    """Noisy-difficulty scoring: bounded lookahead against position habits."""

    cpu_cards = tuple(sorted(set(cpu_remaining)))
    player_cards = tuple(sorted(set(player_remaining)))
    if not cpu_cards or len(cpu_cards) != len(player_cards):
        raise ValueError("Both sides must have the same non-zero number of cards")

    profile = _profile(difficulty)
    depth = min(int(profile["lookahead"]), len(cpu_cards))
    prediction = predict_number_distribution(
        player_cards, round_index, difficulty, observations
    )
    scores: dict[int, float] = {}
    for cpu_card in cpu_cards:
        next_cpu = tuple(card for card in cpu_cards if card != cpu_card)
        score = 0.0
        for player_card, probability in prediction.items():
            next_player = tuple(card for card in player_cards if card != player_card)
            new_diff = score_diff + round_payoff(cpu_card, player_card)
            score += probability * _future_value(next_cpu, next_player, new_diff, depth - 1)
        scores[cpu_card] = score
    return scores


def _choose_from_scores(
    scores: Mapping[Any, float],
    difficulty: str,
    rng: random.Random,
    score_scale: float,
    phase: str = "number",
) -> Any:
    profile = _profile(difficulty)
    actions = list(scores)
    random_key = "function_random_rate" if phase == "function" else "random_rate"
    blunder_key = "function_blunder_rate" if phase == "function" else "blunder_rate"
    sigma_key = "function_noise_sigma" if phase == "function" else "noise_sigma"
    if rng.random() < float(profile[random_key]):
        return rng.choice(actions)

    if rng.random() < float(profile[blunder_key]):
        ordered = sorted(actions, key=scores.__getitem__)
        return rng.choice(ordered[: max(1, math.ceil(len(ordered) / 2))])

    sigma = float(profile[sigma_key])
    return max(
        actions,
        key=lambda action: scores[action] / score_scale + rng.gauss(0.0, sigma),
    )


def _draw(distribution: Mapping[Any, float], rng: random.Random) -> Any:
    roll = rng.random()
    cumulative = 0.0
    for action, probability in distribution.items():
        cumulative += probability
        if roll < cumulative:
            return action
    return next(reversed(distribution))


def choose_number_card(
    cpu_remaining: Sequence[int],
    player_remaining: Sequence[int],
    score_diff: int = 0,
    round_index: int = 0,
    difficulty: str = "intermediate",
    observations: Mapping[str, Any] | None = None,
    rng: random.Random | None = None,
    *,
    cpu_history: Sequence[int] = (),
    player_history: Sequence[int] = (),
    advanced_context: Mapping[str, Any] | None = None,
) -> int:
    rng = rng or random.Random()
    if difficulty == "expert":
        seed = rng.randrange(PLANNING_MODULUS - 1)
        return int(_draw(expert_number_distribution(
            cpu_remaining, player_remaining, score_diff, round_index, observations,
            cpu_history=cpu_history, player_history=player_history,
            advanced_context=advanced_context, planning_seed=seed,
        ), rng))
    scores = score_number_actions(
        cpu_remaining, player_remaining, score_diff, round_index, difficulty, observations,
    )
    return int(_choose_from_scores(scores, difficulty, rng, 5.0))


def _apply_jq(board: list[int], card: str, position: int) -> None:
    index = position - 1
    target = (index - 1) % 5 if card == "J" else (index + 1) % 5
    board[index], board[target] = board[target], board[index]


def resolve_function_actions(
    cpu_board: Sequence[int],
    player_board: Sequence[int],
    cpu_action: tuple[str, int],
    player_action: tuple[str, int],
) -> tuple[list[int], list[int]]:
    """Resolve actions in the same J/Q -> K -> JOKER order as the UI."""

    cpu = list(cpu_board)
    player = list(player_board)
    cpu_card, cpu_position = cpu_action
    player_card, player_position = player_action

    if player_card in {"J", "Q"}:
        _apply_jq(player, player_card, player_position)
    if cpu_card in {"J", "Q"}:
        _apply_jq(cpu, cpu_card, cpu_position)
    if player_card == "K":
        index = player_position - 1
        player[index], cpu[index] = cpu[index], player[index]
    if cpu_card == "K":
        index = cpu_position - 1
        player[index], cpu[index] = cpu[index], player[index]
    if player_card == "JK":
        player, cpu = cpu, player
    if cpu_card == "JK":
        player, cpu = cpu, player
    return cpu, player


def board_score_diff(cpu_board: Sequence[int], player_board: Sequence[int]) -> int:
    return sum(round_payoff(cpu, player) for cpu, player in zip(cpu_board, player_board))


def predict_function_distribution(
    player_cards: Sequence[str],
    difficulty: str,
    observations: Mapping[str, Any] | None = None,
) -> dict[tuple[str, int], float]:
    cards = tuple(card for card in FUNCTION_CARDS if card in player_cards)
    actions = [(card, position) for card in cards for position in range(1, 6)]
    if not actions:
        return {}

    profile = _profile(difficulty)
    history_cap = float(profile["history_weight"])
    if not observations or history_cap <= 0:
        probability = 1.0 / len(actions)
        return {action: probability for action in actions}

    # Condition habits on the legal hand. A player who uses J first and Q next
    # must not look uniform just because each card is used once per match.
    context_counts = observations.get("function_contexts", {}).get("|".join(cards), {})
    samples = sum(float(value) for value in context_counts.values())
    if difficulty == "expert" and samples > 0:
        weight = history_cap * min(1.0, samples / OBSERVATION_CONFIDENCE_GAMES)
        total = samples + len(actions)
        return {
            action: (1.0 - weight) / len(actions)
            + weight * (float(context_counts.get(f"{action[0]}:{action[1]}", 0.0)) + 1.0) / total
            for action in actions
        }

    function_counts = observations.get("function_counts", {})
    card_counts = function_counts.get("cards", {})
    position_counts = function_counts.get("positions", {})
    card_weights = {card: float(card_counts.get(card, 0.0)) + 1.0 for card in cards}
    position_weights = {
        position: float(position_counts.get(str(position), 0.0)) + 1.0
        for position in range(1, 6)
    }
    observed_samples = sum(float(card_counts.get(card, 0.0)) for card in FUNCTION_CARDS)
    history_weight = history_cap * min(
        1.0, observed_samples / OBSERVATION_CONFIDENCE_GAMES
    )
    learned_raw = {
        action: card_weights[action[0]] * position_weights[action[1]] for action in actions
    }
    learned_total = sum(learned_raw.values())
    uniform = 1.0 / len(actions)
    return {
        action: (1.0 - history_weight) * uniform
        + history_weight * learned_raw[action] / learned_total
        for action in actions
    }


def score_function_actions(
    cpu_board: Sequence[int],
    player_board: Sequence[int],
    cpu_cards: Sequence[str],
    player_cards: Sequence[str],
    cpu_major_score: int = 0,
    difficulty: str = "intermediate",
    observations: Mapping[str, Any] | None = None,
) -> dict[tuple[str, int], float]:
    profile = _profile(difficulty)
    cpu_actions = [
        (card, position)
        for card in FUNCTION_CARDS
        if card in cpu_cards
        for position in range(1, 6)
    ]
    player_distribution = predict_function_distribution(
        player_cards, difficulty, observations
    )
    if not cpu_actions or not player_distribution:
        raise ValueError("Both sides need at least one function card")

    worst_weight = float(profile["worst_case_weight"])
    scores: dict[tuple[str, int], float] = {}
    for cpu_action in cpu_actions:
        outcomes: list[tuple[float, float]] = []
        for player_action, probability in player_distribution.items():
            resolved_cpu, resolved_player = resolve_function_actions(
                cpu_board, player_board, cpu_action, player_action
            )
            diff = board_score_diff(resolved_cpu, resolved_player)
            major = 1 if diff > 0 else -1 if diff < 0 else 0
            clinch_bonus = 2.0 if major > 0 and cpu_major_score >= 1 else 0.0
            outcomes.append((12.0 * major + diff + clinch_bonus, probability))

        expected = sum(value * probability for value, probability in outcomes)
        worst = min(value for value, _ in outcomes)
        reserve_cost = 0.0
        if len(cpu_cards) > 1:
            reserve_cost = (
                float(profile["reserve_weight"])
                * FUNCTION_RESERVE_VALUE[cpu_action[0]]
            )
        scores[cpu_action] = (
            (1.0 - worst_weight) * expected + worst_weight * worst - reserve_cost
        )
    return scores


def choose_function_action(
    cpu_board: Sequence[int],
    player_board: Sequence[int],
    cpu_cards: Sequence[str],
    player_cards: Sequence[str],
    cpu_major_score: int = 0,
    difficulty: str = "intermediate",
    observations: Mapping[str, Any] | None = None,
    rng: random.Random | None = None,
    *,
    player_major_score: int = 0,
    minor_lead: int = 0,
) -> tuple[str, int]:
    if difficulty == "expert":
        return _draw(expert_function_distribution(
            cpu_board, player_board, cpu_cards, player_cards, cpu_major_score, observations,
            player_major_score=player_major_score, minor_lead=minor_lead,
        ), rng or random.Random())
    scores = score_function_actions(
        cpu_board,
        player_board,
        cpu_cards,
        player_cards,
        cpu_major_score,
        difficulty,
        observations,
    )
    return _choose_from_scores(
        scores, difficulty, rng or random.Random(), 17.0, phase="function"
    )


def _simplex(rows: Sequence[Sequence[float]]) -> list[float]:
    """Exact maximin mix of the row player for strictly positive payoffs.

    Solves the column player LP (max sum z, A z <= 1) from the slack basis;
    the row strategy is read from the dual values.  The Bland rule and explicit
    loops keep every pivot identical in Python and JavaScript.
    """
    m, n = len(rows), len(rows[0])
    width = n + m + 1
    table = []
    for i, row in enumerate(rows):
        line = list(row) + [0.0] * m + [1.0]
        line[n + i] = 1.0
        table.append(line)
    objective = [-1.0] * n + [0.0] * (m + 1)
    basis = [n + i for i in range(m)]
    for _ in range(400):
        enter = -1
        for j in range(n + m):
            if objective[j] < -1e-9:
                enter = j
                break
        if enter < 0:
            break
        leave = -1
        best = 0.0
        for i in range(m):
            pivot = table[i][enter]
            if pivot <= 1e-9:
                continue
            ratio = table[i][width - 1] / pivot
            if leave < 0 or ratio < best - 1e-12 or (ratio <= best + 1e-12 and basis[i] < basis[leave]):
                leave = i
                best = ratio
        if leave < 0:
            break
        pivot_row = table[leave]
        pivot = pivot_row[enter]
        for j in range(width):
            pivot_row[j] /= pivot
        for i in range(m):
            factor = table[i][enter]
            if i == leave or factor == 0.0:
                continue
            line = table[i]
            for j in range(width):
                line[j] -= factor * pivot_row[j]
        factor = objective[enter]
        for j in range(width):
            objective[j] -= factor * pivot_row[j]
        basis[leave] = enter
    weights = [max(0.0, objective[n + i]) for i in range(m)]
    total = 0.0
    for value in weights:
        total += value
    if total <= 0:
        return [1.0 / m] * m
    return [value / total for value in weights]


def _solve_matrix(matrix: Sequence[Sequence[float]], prune: bool = True) -> list[float]:
    """Exact mixed strategy of a simultaneous zero-sum matrix game.

    The opponent must counter the distribution, not the drawn move.  Identical
    actions (for example J on one slot and Q on its neighbour) share their
    probability evenly, and weakly dominated actions are dropped when pruning.
    """
    # Integer payoffs keep both runtimes on the same pivots.
    scaled = [tuple(math.floor(value * 1e8 + 0.5) for value in row) for row in matrix]
    groups: dict[tuple[int, ...], list[int]] = {}
    for i, row in enumerate(scaled):
        groups.setdefault(row, []).append(i)
    rows = list(groups)
    if prune:
        rows = [row for row in rows if not any(
            other != row and all(b >= a for a, b in zip(row, other)) for other in rows
        )]
    columns: list[tuple[int, ...]] = []
    seen = set()
    for j in range(len(scaled[0])):
        column = tuple(row[j] for row in rows)
        if column not in seen:
            seen.add(column)
            columns.append(column)
    if len(rows) == 1:
        solution = [1.0]
    else:
        low = min(min(column) for column in columns)
        solution = _simplex([[(column[i] - low) / 1e8 + 1.0 for column in columns]
                             for i in range(len(rows))])
    probabilities = [0.0] * len(matrix)
    for row, probability in zip(rows, solution):
        members = groups[row]
        for i in members:
            probabilities[i] = probability / len(members)
    return probabilities


def opponent_counter_weight(observations: Mapping[str, Any] | None = None) -> float:
    """Infer tactical response strength, rather than mistaking randomness for skill."""
    profile = _profile("expert")
    evidence = (observations or {}).get("function_tactics", {})
    samples = float(evidence.get("samples", 0.0))
    if samples <= 0:
        return float(profile["opponent_weight"])
    advantage = float(evidence.get("advantage", 0.0)) / samples
    skill = max(0.0, min(1.0, (advantage - 0.05) / 0.45))
    learned = float(profile["opponent_weight_min"]) + skill * (
        float(profile["opponent_weight_max"]) - float(profile["opponent_weight_min"])
    )
    confidence = min(1.0, samples / 16.0)
    return (1.0 - confidence) * float(profile["opponent_weight"]) + confidence * learned


def _match_after(cpu_major: int, player_major: int, major_round: int,
                 minor_lead: int, major: int) -> tuple[bool, float]:
    """Return (match finished, CPU equity in [-1, 1]) once a major round resolves.

    `minor_lead` is the cumulative small-point lead including this round.
    """
    cpu = cpu_major + (1 if major > 0 else 0)
    player = player_major + (1 if major < 0 else 0)
    sign = (minor_lead > 0) - (minor_lead < 0)
    if cpu >= 2 or player >= 2 or (major_round >= 3 and cpu != player) or major_round >= 4:
        return True, float((cpu > player) - (cpu < player) or sign)
    return False, _match_equity(cpu, player, major_round + 1, sign)


@lru_cache(maxsize=None)
def _match_equity(cpu_major: int, player_major: int, major_round: int, minor_sign: int) -> float:
    """Equity before a major round, with a neutral prior for unplayed rounds."""
    win = EXPERT_MODEL["round_win_prior"]
    draw = EXPERT_MODEL["round_draw_prior"]
    return (win * _match_after(cpu_major, player_major, major_round, minor_sign, 1)[1]
            + draw * _match_after(cpu_major, player_major, major_round, minor_sign, 0)[1]
            + win * _match_after(cpu_major, player_major, major_round, minor_sign, -1)[1])


def _match_context(cpu_cards: Sequence[str], cpu_major: int = 0, player_major: int = 0,
                   minor_lead: int = 0) -> tuple[int, int, int, int]:
    # One function card is spent per major round, so the hand size dates the round.
    return (int(cpu_major), int(player_major), min(4, max(1, 5 - len(cpu_cards))), int(minor_lead))


def _function_actions(cards: Sequence[str]) -> tuple[tuple[str, int], ...]:
    return tuple((card, position) for card in FUNCTION_CARDS if card in cards
                 for position in ([1] if card == "JK" else range(1, 6)))


_PAYOFF = tuple(tuple(round_payoff(cpu, player) if cpu and player else 0
                      for player in range(6)) for cpu in range(6))


@lru_cache(maxsize=None)
def _function_slots(cpu_actions, player_actions):
    """Where each resolved slot comes from; the rules only permute ten cards."""
    slots = []
    for action in cpu_actions:
        row = []
        for reply in player_actions:
            cpu, player = resolve_function_actions(range(5), range(5, 10), action, reply)
            row.append(tuple(zip(cpu, player)))
        slots.append(tuple(row))
    return tuple(slots)


@lru_cache(maxsize=4096)
def _function_diffs(cpu_board, player_board, cpu_actions, player_actions):
    cards = cpu_board + player_board
    return tuple(tuple(
        sum([_PAYOFF[cards[cpu]][cards[player]] for cpu, player in pairs]) for pairs in row
    ) for row in _function_slots(cpu_actions, player_actions))


def _action_share(cards: Sequence[str], action: tuple[str, int]) -> float:
    """Chance of an action when a card, then one of its positions, is drawn evenly."""
    return 1.0 / (len(cards) * (1 if action[0] == "JK" else 5))


def _function_model(cpu_cards, player_cards, observations):
    """Everything about the player's function play that does not depend on the board.

    The reply prediction mixes three experts, weighted by how well each has
    explained this player so far: the habit for this hand, a naive pick of the
    best own card for the board as it lies, and a tactical pick that also
    weighs the CPU replies.  The last two are evaluated per board.
    """
    actions = _function_actions(cpu_cards)
    replies = _function_actions(player_cards)
    if not actions or not replies:
        raise ValueError("Both sides need at least one function card")
    hand = [card for card in FUNCTION_CARDS if card in player_cards]
    uniform = [_action_share(hand, reply) for reply in replies]
    joint = (observations or {}).get("function_contexts", {}).get("|".join(hand), {})
    counts = []
    total = EXPERT_MODEL["function_prior"]
    for card, position in replies:
        count = 0.0
        for slot in (range(1, 6) if card == "JK" else (position,)):
            count += float(joint.get(f"{card}:{slot}", 0.0))
        counts.append(count)
        total += count
    habit = [(count + EXPERT_MODEL["function_prior"] * share) / total
             for count, share in zip(counts, uniform)]
    stored = (observations or {}).get("function_experts") or {}
    scores = stored.get("scores", {})
    hedge = [math.exp(max(-50.0, min(50.0, float(scores.get(name, 0.0))))) for name in FUNCTION_EXPERTS]
    trust = _trust(stored, EXPERT_MODEL["function_trust_min_samples"])
    # A well-predicted player is countered; an unread tactical one is defended against.
    weight = opponent_counter_weight(observations) * (1.0 - trust)
    cpu_uniform = [_action_share(cpu_cards, action) for action in actions]
    return actions, replies, uniform, habit, hedge, weight, cpu_uniform


def _trust(state: Mapping[str, Any], min_samples: float) -> float:
    """Share of a decision handed to exploitation: earned slowly, lost quickly."""
    samples = float(state.get("samples", 0.0))
    if samples <= 0:
        return 0.0
    level = min(float(state.get("edge", 0.0)) / samples, float(state.get("edge_fast", 0.0)))
    return (float(_profile("expert")["exploit_cap"])
            * max(0.0, min(1.0, level / EXPERT_MODEL["trust_full_edge"]))
            * min(1.0, samples / min_samples))


def _match_stake(match):
    """Map a round's small-point difference to (CPU utility, match finished)."""
    cpu_major, player_major, major_round, minor_lead = match
    scale = EXPERT_MODEL["match_equity_scale"]
    stakes: dict[int, tuple[float, bool]] = {}

    def stake(diff):
        if diff not in stakes:
            finished, equity = _match_after(
                cpu_major, player_major, major_round, minor_lead + diff, (diff > 0) - (diff < 0),
            )
            stakes[diff] = (scale * equity + diff, finished)
        return stakes[diff]

    return stake


def _function_utilities(diffs, actions, cpu_cards, match, stake=None):
    """Match-aware CPU utility of every (action, reply) cell, with and without reserve.

    A round is worth what it changes in match equity: losing at the player
    match point ends everything, a drawn round can already win the match, and
    reserve cost only applies while later rounds still exist.
    """
    stake = stake or _match_stake(match)
    reserve_weight = float(_profile("expert")["reserve_weight"]) if len(cpu_cards) > 1 else 0.0
    utilities = []
    bases = []
    for action, row in zip(actions, diffs):
        reserve = reserve_weight * FUNCTION_RESERVE_VALUE.get(action[0], 0.0)
        outcomes = []
        plain = []
        for diff in row:
            base, finished = stake(diff)
            plain.append(base)
            outcomes.append(base if finished else base - reserve)
        utilities.append(outcomes)
        bases.append(plain)
    return utilities, bases


def _soft_choice(values):
    """Sharp but not absolute preference for the highest values."""
    sharpness = EXPERT_MODEL["function_sharpness"]
    best = max(values)
    weights = [math.exp(sharpness * (value - best)) for value in values]
    total = 0.0
    for weight in weights:
        total += weight
    return [weight / total for weight in weights]


def _function_predictions(model, cpu_board, player_board, bases, stake):
    """Return (mixture, per-expert distributions) over the player's replies."""
    _, replies, uniform, habit, hedge, _, cpu_uniform = model
    tactical = []
    for j in range(len(replies)):
        value = 0.0
        for share, row in zip(cpu_uniform, bases):
            value -= share * row[j]
        tactical.append(value)
    alone = _function_diffs(tuple(cpu_board), tuple(player_board), (NULL_ACTION,), replies)[0]
    experts = [habit, _soft_choice([-stake(diff)[0] for diff in alone]), _soft_choice(tactical)]
    total = 1.0
    for weight in hedge:
        total += weight
    mixture = []
    for j in range(len(replies)):
        value = uniform[j]
        for weight, prediction in zip(hedge, experts):
            value += weight * prediction[j]
        mixture.append(value / total)
    return mixture, experts


def _evaluate_functions(cpu_board, player_board, cpu_cards, match, model, prune=True):
    actions, replies, weight = model[0], model[1], model[5]
    diffs = _function_diffs(tuple(cpu_board), tuple(player_board), actions, replies)
    stake = _match_stake(match)
    utilities, bases = _function_utilities(diffs, actions, cpu_cards, match, stake)
    prediction = _function_predictions(model, cpu_board, player_board, bases, stake)[0]
    matrix = []
    guaranteed = []
    for row, outcomes in zip(diffs, utilities):
        expected = 0.0
        for value, p in zip(outcomes, prediction):
            expected += value * p
        matrix.append([weight * value + (1.0 - weight) * expected for value in outcomes])
        guaranteed.append(min(row) > 0)
    has_forced_win = any(guaranteed)
    candidates = [i for i in range(len(actions)) if guaranteed[i] or not has_forced_win]
    selected = [matrix[i] for i in candidates]
    probabilities = _solve_matrix(selected, prune)
    value = math.inf
    for column in range(len(replies)):
        total = 0.0
        for p, row in zip(probabilities, selected):
            total += p * row[column]
        value = min(value, total)
    return {actions[i]: p for i, p in zip(candidates, probabilities) if p > 0}, value


def _score_function_reply(observations, card, position, context):
    """Charge each function expert, and their mixture, for the reply just seen."""
    model = _function_model(context["cpu_cards"], context["player_cards"], observations)
    actions, replies, uniform = model[0], model[1], model[2]
    match = _match_context(context["cpu_cards"], context.get("cpu_major_score", 0),
                           context.get("player_major_score", 0), context.get("minor_lead", 0))
    stake = _match_stake(match)
    cpu_board, player_board = tuple(context["cpu_board"]), tuple(context["player_board"])
    diffs = _function_diffs(cpu_board, player_board, actions, replies)
    bases = _function_utilities(diffs, actions, context["cpu_cards"], match, stake)[1]
    mixture, experts = _function_predictions(model, cpu_board, player_board, bases, stake)
    index = replies.index((card, 1 if card == "JK" else position))
    state = observations.setdefault("function_experts", _empty_function_experts())
    decay = EXPERT_MODEL["score_decay"]
    gain = math.log(mixture[index] / uniform[index])
    for name, prediction in zip(FUNCTION_EXPERTS, experts):
        state["scores"][name] = (float(state["scores"].get(name, 0.0)) * decay
                                 + math.log(prediction[index] / uniform[index]))
    state["edge"] = state["edge"] * decay + gain
    state["samples"] = state["samples"] * decay + 1.0
    state["edge_fast"] += EXPERT_MODEL["edge_fast_rate"] * (gain - state["edge_fast"])


def expert_function_distribution(
    cpu_board: Sequence[int],
    player_board: Sequence[int],
    cpu_cards: Sequence[str],
    player_cards: Sequence[str],
    cpu_major_score: int = 0,
    observations: Mapping[str, Any] | None = None,
    *,
    player_major_score: int = 0,
    minor_lead: int = 0,
) -> dict[tuple[str, int], float]:
    """Mix counterplay with exploitation of observed, legal opponent actions."""
    model = _function_model(cpu_cards, player_cards, observations)
    match = _match_context(cpu_cards, cpu_major_score, player_major_score, minor_lead)
    return _evaluate_functions(cpu_board, player_board, cpu_cards, match, model)[0]


def _rank_class(card, remaining):
    if card == remaining[-1]:
        return "high"
    return "low" if card == remaining[0] else "mid"


def _expert_predictions(observations, remaining, round_index, prev_player, prev_cpu):
    """One distribution per NUMBER_EXPERTS entry over the sorted remaining cards."""
    alpha = EXPERT_MODEL["smoothing"]
    model = observations.get("number_model") or {}

    def smooth(counts):
        values = [float(counts.get(str(card), 0.0)) + alpha for card in remaining]
        total = 0.0
        for value in values:
            total += value
        return [value / total for value in values]

    def row(rows):
        return rows[round_index] if round_index < len(rows) else {}

    predictions = [
        smooth(row(observations.get("number_counts", []))),
        smooth(row(model.get("position_fast", []))),
        smooth(model.get("after_own", {}).get(str(prev_player), {})),
        smooth(model.get("after_cpu", {}).get(str(prev_cpu), {})),
    ]
    counts = {}
    if prev_player and prev_cpu:
        outcome = REACTION_OUTCOMES[round_payoff(prev_cpu, prev_player) + 1]
        counts = model.get("reaction", {}).get(outcome, {})
    classes = [_rank_class(card, remaining) for card in remaining]
    total = 0.0
    for name in RANK_CLASSES:
        if name in classes:
            total += float(counts.get(name, 0.0)) + alpha
    predictions.append([(float(counts.get(name, 0.0)) + alpha) / total / classes.count(name)
                        for name in classes])
    return predictions


def _mix_predictions(scores, predictions, count):
    """Hedge over the experts; an implicit uniform expert keeps weight one."""
    weights = [math.exp(max(-50.0, min(50.0, float(scores.get(name, 0.0)))))
               for name in NUMBER_EXPERTS]
    total = 1.0
    for weight in weights:
        total += weight
    mixed = []
    for j in range(count):
        value = 1.0 / count
        for weight, prediction in zip(weights, predictions):
            value += weight * prediction[j]
        mixed.append(value / total)
    return mixed


def _score_round(state, observations, remaining, round_index, prev_player, prev_cpu, actual):
    """Charge every expert, and the mixture itself, for one revealed card."""
    count = len(remaining)
    if count < 2:
        return
    predictions = _expert_predictions(observations, remaining, round_index, prev_player, prev_cpu)
    index = remaining.index(actual)
    gain = math.log(_mix_predictions(state["scores"], predictions, count)[index] * count)
    for name, prediction in zip(NUMBER_EXPERTS, predictions):
        state["scores"][name] = float(state["scores"].get(name, 0.0)) + math.log(prediction[index] * count)
    state["edge"] += gain
    state["samples"] += 1.0
    state["edge_fast"] += EXPERT_MODEL["edge_fast_rate"] * (gain - state["edge_fast"])


def _score_sequence(state, observations, player_sequence, cpu_sequence):
    remaining = list(NUMBER_CARDS)
    for index, card in enumerate(player_sequence[:5]):
        if card not in remaining:
            break
        _score_round(
            state, observations, tuple(remaining), index,
            player_sequence[index - 1] if index else 0,
            cpu_sequence[index - 1] if index and len(cpu_sequence) >= index else 0,
            card,
        )
        remaining.remove(card)


def _number_predictor(observations, player_history=(), cpu_history=()):
    """Return (predict, trust) for the game in progress.

    Trust is the share of the decision handed to exploitation.  It is earned
    slowly from the measured edge of the mixture over a uniform guess and is
    lost quickly: the cards already revealed this game are scored first.
    """
    if not observations:
        return (lambda remaining, round_index, prev_player, prev_cpu:
                {card: 1.0 / len(remaining) for card in remaining}), 0.0
    stored = observations.get("number_model") or {}
    state = {
        "scores": {name: float(stored.get("scores", {}).get(name, 0.0)) for name in NUMBER_EXPERTS},
        "edge": float(stored.get("edge", 0.0)),
        "samples": float(stored.get("samples", 0.0)),
        "edge_fast": float(stored.get("edge_fast", 0.0)),
    }
    _score_sequence(state, observations, tuple(player_history), tuple(cpu_history))
    trust = _trust(state, EXPERT_MODEL["trust_min_samples"])
    cache: dict[tuple, dict[int, float]] = {}

    def predict(remaining, round_index, prev_player, prev_cpu):
        key = (remaining, round_index, prev_player, prev_cpu)
        if key not in cache:
            predictions = _expert_predictions(observations, remaining, round_index, prev_player, prev_cpu)
            cache[key] = dict(zip(remaining, _mix_predictions(state["scores"], predictions, len(remaining))))
        return cache[key]

    return predict, trust


@lru_cache(maxsize=None)
def _matching_value(cpu: tuple[int, ...], player: tuple[int, ...], score_diff: int) -> float:
    """Value when the remaining cards pair up uniformly: the basic-mode equilibrium."""
    total = 0.0
    count = 0
    for order in permutations(player):
        diff = score_diff
        for cpu_card, player_card in zip(cpu, order):
            diff += round_payoff(cpu_card, player_card)
        total += _terminal_utility(diff)
        count += 1
    return total / count


def _without(cards: tuple[int, ...], card: int) -> tuple[int, ...]:
    return tuple(value for value in cards if value != card)


def expert_number_distribution(
    cpu_remaining: Sequence[int],
    player_remaining: Sequence[int],
    score_diff: int = 0,
    round_index: int = 0,
    observations: Mapping[str, Any] | None = None,
    *,
    cpu_history: Sequence[int] = (),
    player_history: Sequence[int] = (),
    advanced_context: Mapping[str, Any] | None = None,
    planning_seed: int = 0,
) -> dict[int, float]:
    """Mixed number-card policy: equilibrium play, tilted by earned trust.

    Each cell of the card-versus-card matrix blends the equilibrium value of the
    resulting position with the value of exploiting the predicted habits, so a
    confident model shifts the mix toward the counter while an unproven or
    recently wrong model leaves the unexploitable mix untouched.
    """
    cpu_cards = tuple(sorted(set(cpu_remaining)))
    player_cards = tuple(sorted(set(player_remaining)))
    if not cpu_cards or len(cpu_cards) != len(player_cards):
        raise ValueError("Both sides must have the same non-zero number of cards")
    if advanced_context is not None:
        cpu_history = advanced_context["cpu_board"]
        player_history = advanced_context["player_board"]
    predict, trust = _number_predictor(observations, player_history, cpu_history)
    if advanced_context is not None:
        return _advanced_number_distribution(
            cpu_cards, player_cards, round_index, observations, advanced_context,
            predict, trust, planning_seed,
        )
    if len(cpu_cards) == 1 or trust <= 0:
        # Uniform play is the exact basic-mode equilibrium.
        return {card: 1.0 / len(cpu_cards) for card in cpu_cards}

    @lru_cache(maxsize=None)
    def exploit(cpu, player, diff, prev_player, prev_cpu):
        if not cpu:
            return _terminal_utility(diff)
        prediction = predict(player, round_index + len(cpu_cards) - len(cpu), prev_player, prev_cpu)
        best = -math.inf
        for cpu_card in cpu:
            total = 0.0
            for player_card in player:
                total += prediction[player_card] * exploit(
                    _without(cpu, cpu_card), _without(player, player_card),
                    diff + round_payoff(cpu_card, player_card), player_card, cpu_card,
                )
            best = max(best, total)
        return best

    prediction = predict(
        player_cards, round_index,
        player_history[-1] if len(player_history) else 0,
        cpu_history[-1] if len(cpu_history) else 0,
    )
    matrix = []
    for cpu_card in cpu_cards:
        next_cpu = _without(cpu_cards, cpu_card)
        children = [(_without(player_cards, player_card),
                     score_diff + round_payoff(cpu_card, player_card), player_card)
                    for player_card in player_cards]
        expected = 0.0
        for next_player, diff, player_card in children:
            expected += prediction[player_card] * exploit(next_cpu, next_player, diff, player_card, cpu_card)
        matrix.append([(1.0 - trust) * _matching_value(next_cpu, next_player, diff) + trust * expected
                       for next_player, diff, _ in children])
    return {card: p for card, p in zip(cpu_cards, _solve_matrix(matrix)) if p > 0}


def _advanced_number_distribution(cpu_cards, player_cards, round_index, observations,
                                  context, predict, trust, planning_seed):
    """Closed-loop search through the function phase.

    With few cards left the whole remaining tree is solved as nested matrix
    games.  Earlier, each first-card pairing is valued by seeded random
    completions of both hands, so no player order is privileged.
    """
    cpu_prefix = tuple(context["cpu_board"])
    player_prefix = tuple(context["player_board"])
    if (len(cpu_prefix) != round_index or len(player_prefix) != round_index
            or sorted(cpu_prefix + cpu_cards) != list(NUMBER_CARDS)
            or sorted(player_prefix + player_cards) != list(NUMBER_CARDS)):
        raise ValueError("Advanced search needs the revealed board prefixes and legal remaining cards")
    profile = _profile("expert")
    exact_cards = int(profile["planning_exact_cards"])
    samples = int(profile["planning_samples"])
    function_cards = context["cpu_cards"]
    model = _function_model(function_cards, context["player_cards"], observations)
    match = _match_context(function_cards, context.get("cpu_major_score", 0),
                           context.get("player_major_score", 0), context.get("minor_lead", 0))
    # Numbers are countered as hard as the function phase: a player who has
    # shown no tactical play is assumed to keep drawing from the prediction.
    share = 1.0 - opponent_counter_weight(observations) * (1.0 - trust)
    leaves: dict[tuple, float] = {}
    random_state = [planning_seed % (PLANNING_MODULUS - 1) + 1]

    def leaf(cpu_board, player_board):
        key = (cpu_board, player_board)
        if key not in leaves:
            leaves[key] = _evaluate_functions(cpu_board, player_board, function_cards,
                                              match, model, prune=False)[1]
        return leaves[key]

    def shuffled(cards):
        cards = list(cards)
        for i in range(len(cards) - 1, 0, -1):
            random_state[0] = random_state[0] * PLANNING_MULTIPLIER % PLANNING_MODULUS
            j = random_state[0] % (i + 1)
            cards[i], cards[j] = cards[j], cards[i]
        return tuple(cards)

    def rollout(cpu_board, player_board, cpu_rest, player_rest):
        total = 0.0
        for _ in range(samples):
            total += leaf(cpu_board + shuffled(cpu_rest), player_board + shuffled(player_rest))
        return total / samples

    def solve(cpu_board, player_board, cpu_rest, player_rest):
        if len(cpu_rest) == 1:
            return [1.0], leaf(cpu_board + cpu_rest, player_board + player_rest)
        prediction = predict(player_rest, len(cpu_board),
                             player_board[-1] if player_board else 0,
                             cpu_board[-1] if cpu_board else 0)
        exact = len(cpu_rest) <= exact_cards
        matrix = []
        for cpu_card in cpu_rest:
            values = []
            for player_card in player_rest:
                child = (cpu_board + (cpu_card,), player_board + (player_card,),
                         _without(cpu_rest, cpu_card), _without(player_rest, player_card))
                values.append(solve(*child)[1] if exact else rollout(*child))
            expected = 0.0
            for player_card, value in zip(player_rest, values):
                expected += prediction[player_card] * value
            matrix.append([(1.0 - share) * value + share * expected for value in values])
        probabilities = _solve_matrix(matrix, prune=False)
        value = math.inf
        for column in range(len(player_rest)):
            total = 0.0
            for p, row in zip(probabilities, matrix):
                total += p * row[column]
            value = min(value, total)
        return probabilities, value

    probabilities = solve(cpu_prefix, player_prefix, cpu_cards, player_cards)[0]
    return {card: p for card, p in zip(cpu_cards, probabilities) if p > 0}


def record_number_sequence(
    observations: dict[str, Any],
    sequence: Sequence[int],
    cpu_sequence: Sequence[int] = (),
) -> None:
    """Record one completed five-card order (and the CPU cards it faced)."""
    sequence = list(sequence[:5])
    cpu_sequence = list(cpu_sequence[:5])
    model = observations.setdefault("number_model", _empty_number_model())
    decay = EXPERT_MODEL["score_decay"]
    for name in NUMBER_EXPERTS:
        model["scores"][name] = float(model["scores"].get(name, 0.0)) * decay
    model["edge"] *= decay
    model["samples"] *= decay
    # Score with the tables as they stood before this game, then learn from it.
    _score_sequence(model, observations, sequence, cpu_sequence)

    counts = observations.setdefault("number_counts", _empty_number_counts())
    tables = [(counts, OBSERVATION_DECAY), (model["position_fast"], EXPERT_MODEL["fast_decay"])]
    tables += [(list(model[name].values()), OBSERVATION_DECAY)
               for name in ("after_own", "after_cpu", "reaction")]
    for rows, rate in tables:
        for row in rows:
            for key in row:
                row[key] = float(row[key]) * rate
    remaining = list(NUMBER_CARDS)
    for index, card in enumerate(sequence):
        counts[index][str(card)] += 1.0
        model["position_fast"][index][str(card)] += 1.0
        if index and card in remaining:
            previous = sequence[index - 1]
            model["after_own"][str(previous)][str(card)] += 1.0
            if len(cpu_sequence) >= index:
                cpu_previous = cpu_sequence[index - 1]
                model["after_cpu"][str(cpu_previous)][str(card)] += 1.0
                outcome = REACTION_OUTCOMES[round_payoff(cpu_previous, previous) + 1]
                model["reaction"][outcome][_rank_class(card, sorted(remaining))] += 1.0
        if card in remaining:
            remaining.remove(card)
    observations["completed_sequences"] = int(observations.get("completed_sequences", 0)) + 1


def record_function_action(
    observations: dict[str, Any], card: str, position: int,
    *, context: Mapping[str, Any] | None = None,
) -> None:
    if context is not None:
        # Score the experts on this reply before any table learns from it.
        _score_function_reply(observations, card, position, context)
        cpu_actions = _function_actions(context["cpu_cards"])
        player_actions = _function_actions(context["player_cards"])
        diffs = _function_diffs(tuple(context["cpu_board"]), tuple(context["player_board"]),
                                cpu_actions, player_actions)
        cpu_weights = [1.0 / (len(context["cpu_cards"]) * (1 if a[0] == "JK" else 5))
                       for a in cpu_actions]
        values = [sum(weight * (-12 * ((row[j] > 0) - (row[j] < 0)) - row[j])
                      for weight, row in zip(cpu_weights, diffs))
                  for j in range(len(player_actions))]
        average = sum(value / (len(context["player_cards"]) * (1 if a[0] == "JK" else 5))
                      for a, value in zip(player_actions, values))
        spread = max(abs(value - average) for value in values)
        evidence = observations.setdefault("function_tactics", {"samples": 0.0, "advantage": 0.0})
        evidence["samples"] *= OBSERVATION_DECAY
        evidence["advantage"] *= OBSERVATION_DECAY
        if spread > 1e-9:
            chosen = player_actions.index((card, 1 if card == "JK" else position))
            evidence["samples"] += 1.0
            evidence["advantage"] += (values[chosen] - average) / spread
        key = "|".join(c for c in FUNCTION_CARDS if c in context["player_cards"])
        joint = observations.setdefault("function_contexts", {}).setdefault(key, {})
        for action in list(joint):
            joint[action] *= OBSERVATION_DECAY
        action = f"{card}:{position}"
        joint[action] = joint.get(action, 0.0) + 1.0
    counts = observations.setdefault("function_counts", _empty_function_counts())
    for key in FUNCTION_CARDS:
        counts["cards"][key] = float(counts["cards"].get(key, 0.0)) * OBSERVATION_DECAY
    for key in range(1, 6):
        text_key = str(key)
        counts["positions"][text_key] = (
            float(counts["positions"].get(text_key, 0.0)) * OBSERVATION_DECAY
        )
    counts["cards"][card] = float(counts["cards"].get(card, 0.0)) + 1.0
    text_position = str(position)
    counts["positions"][text_position] = (
        float(counts["positions"].get(text_position, 0.0)) + 1.0
    )


def policy_manifest() -> dict[str, Any]:
    return {
        "schemaVersion": SCHEMA_VERSION,
        "observationDecay": OBSERVATION_DECAY,
        "observationConfidenceGames": OBSERVATION_CONFIDENCE_GAMES,
        "numberCards": list(NUMBER_CARDS),
        "functionCards": list(FUNCTION_CARDS),
        "functionReserveValue": FUNCTION_RESERVE_VALUE,
        "difficultyProfiles": DIFFICULTY_PROFILES,
        "expertModel": EXPERT_MODEL,
        "numberExperts": list(NUMBER_EXPERTS),
        "functionExperts": list(FUNCTION_EXPERTS),
        "planningModulus": PLANNING_MODULUS,
        "planningMultiplier": PLANNING_MULTIPLIER,
    }


def export_policy(output_directory: str | Path) -> Path:
    directory = Path(output_directory)
    directory.mkdir(parents=True, exist_ok=True)
    output = directory / "computer-strategy-policy.js"
    payload = json.dumps(policy_manifest(), ensure_ascii=False, separators=(",", ":"))
    output.write_text(
        "// Generated by backend/computer_strategy.py; do not edit.\n"
        f"window.COMPUTER_STRATEGY_POLICY={payload};\n",
        encoding="utf-8",
    )
    return output


# Scripted players for the headless benchmarks: (number habit, function habit).
# Several distinct habits keep the strategy from being tuned to one pattern.
OPPONENTS: dict[str, tuple[str, str]] = {
    "random": ("random", "random"),          # uniform everywhere
    "habit": ("habit", "habit"),             # one fixed order, fixed function plan
    "fixedNumbers": ("habit", "random"),     # predictable numbers only
    "switching": ("switching", "random"),    # keeps a habit, then replaces it
    "cycle": ("cycle", "habit"),             # rotates through three orders
    "noisy": ("noisy", "random"),            # a habit broken 30% of the time
    "greedy": ("random", "naive"),           # best own card for the board as it lies
    "reactive": ("reactive", "tactical"),    # counters the previous CPU game
    "exploiter": ("exploiter", "exploiter"), # knows the algorithm and its memory
}
SWITCH_EVERY = 12
NOISE_RATE = 0.3


class _Opponent:
    """One scripted player; it never sees the CPU choice of the current round."""

    def __init__(self, kind: str, rng: random.Random, sequence: Sequence[int]):
        if kind not in OPPONENTS:
            raise ValueError(f"Unknown opponent: {kind}")
        if sorted(sequence) != list(NUMBER_CARDS):
            raise ValueError("player_sequence must be a permutation of 1..5")
        self.numbers, self.functions = OPPONENTS[kind]
        self.rng = rng
        self.base = list(sequence)
        self.plan = list(sequence)
        self.games = 0
        self.last_cpu: list[int] | None = None

    def start(self) -> None:
        """Fix the order this player intends to use for the coming five cards."""
        if self.numbers == "switching" and self.games and self.games % SWITCH_EVERY == 0:
            self.plan = self.rng.sample(self.base, 5)
        elif self.numbers == "cycle":
            orders = (self.base, self.base[::-1], self.base[2:] + self.base[:2])
            self.plan = list(orders[self.games % len(orders)])
        elif self.numbers == "reactive":
            remaining = list(NUMBER_CARDS)
            self.plan = []
            for index in range(5):
                beats = [card for card in remaining
                         if self.last_cpu and round_payoff(self.last_cpu[index], card) < 0]
                card = min(beats) if beats else self.rng.choice(remaining)
                self.plan.append(card)
                remaining.remove(card)
        self.games += 1

    def number(self, cpu_remaining, player_remaining, score_diff, round_index, cpu_policy=None) -> int:
        if self.numbers == "exploiter" and cpu_policy is not None:
            policy = cpu_policy()
            cpu = tuple(sorted(cpu_remaining))
            player = tuple(sorted(player_remaining))
            # One-step best response; later rounds are valued at equilibrium.
            values = {
                card: sum(-p * _matching_value(
                    _without(cpu, cpu_card), _without(player, card),
                    score_diff + round_payoff(cpu_card, card),
                ) for cpu_card, p in policy.items())
                for card in player
            }
            best = max(values.values())
            return self.rng.choice([card for card in player if values[card] >= best - 1e-9])
        if self.numbers in {"random", "exploiter"}:
            return self.rng.choice(player_remaining)
        if self.numbers == "noisy" and self.rng.random() < NOISE_RATE:
            return self.rng.choice(player_remaining)
        card = self.plan[round_index]
        return card if card in player_remaining else self.rng.choice(player_remaining)

    def function(self, cpu_board, player_board, cpu_cards, player_cards, match, cpu_policy=None):
        if self.functions == "random":
            return self.rng.choice(player_cards), self.rng.randrange(1, 6)
        if self.functions == "habit":
            return player_cards[0], (match[2] - 1) % 4 + 1
        # A naive player only pictures its own card; the others weigh CPU replies.
        actions = (NULL_ACTION,) if self.functions == "naive" else _function_actions(cpu_cards)
        replies = _function_actions(player_cards)
        policy = cpu_policy() if self.functions == "exploiter" and cpu_policy is not None else None
        if self.functions == "naive":
            policy = {NULL_ACTION: 1.0}
        weights = [policy.get(action, 0.0) if policy is not None
                   else 1.0 / (len(cpu_cards) * (1 if action[0] == "JK" else 5))
                   for action in actions]
        diffs = _function_diffs(tuple(cpu_board), tuple(player_board), actions, replies)
        utilities = _function_utilities(diffs, actions, (), match)[1]
        values = [sum(weight * row[j] for weight, row in zip(weights, utilities))
                  for j in range(len(replies))]
        best = min(values)
        return self.rng.choice([reply for reply, value in zip(replies, values) if value <= best + 1e-9])


def _summary(games: int, cpu_wins: int, player_wins: int, draws: int) -> dict[str, float | int]:
    return {
        "games": games,
        "cpuWins": cpu_wins,
        "playerWins": player_wins,
        "draws": draws,
        "cpuWinRate": cpu_wins / games if games else 0.0,
        # Draws count half: the zero-sum score whose fair value is 0.5.
        "cpuScoreRate": (cpu_wins + draws / 2) / games if games else 0.0,
    }


def _play_numbers(player: _Opponent, difficulty: str, observations, rng: random.Random,
                  advanced_context: Mapping[str, Any] | None = None):
    """Play five hidden-simultaneous number rounds; return both revealed orders."""
    cpu_remaining = list(NUMBER_CARDS)
    player_remaining = list(NUMBER_CARDS)
    cpu_board: list[int] = []
    player_board: list[int] = []
    score_diff = 0
    player.start()
    for round_index in range(5):
        context = None
        if advanced_context is not None:
            context = {**advanced_context, "cpu_board": cpu_board, "player_board": player_board}
        policy = None
        if difficulty == "expert" and context is None:
            policy = lambda: expert_number_distribution(  # noqa: E731
                cpu_remaining, player_remaining, score_diff, round_index, observations,
                cpu_history=cpu_board, player_history=player_board,
            )
        player_card = player.number(cpu_remaining, player_remaining, score_diff, round_index, policy)
        cpu_card = choose_number_card(
            cpu_remaining, player_remaining, score_diff, round_index, difficulty,
            observations, rng, cpu_history=cpu_board, player_history=player_board,
            advanced_context=context,
        )
        cpu_board.append(cpu_card)
        player_board.append(player_card)
        score_diff += round_payoff(cpu_card, player_card)
        cpu_remaining.remove(cpu_card)
        player_remaining.remove(player_card)
    player.last_cpu = list(cpu_board)
    return cpu_board, player_board


def simulate_basic(
    games: int,
    difficulty: str,
    seed: int = 12345,
    opponent: str = "random",
    player_sequence: Sequence[int] = NUMBER_CARDS,
) -> dict[str, float | int]:
    """Repeated basic games; the CPU keeps learning across the whole series."""
    rng = random.Random(seed)
    player = _Opponent(opponent, rng, player_sequence)
    observations = empty_observations()
    cpu_wins = player_wins = draws = 0
    for _ in range(games):
        cpu_board, player_board = _play_numbers(player, difficulty, observations, rng)
        record_number_sequence(observations, player_board, cpu_board)
        diff = board_score_diff(cpu_board, player_board)
        cpu_wins += diff > 0
        player_wins += diff < 0
        draws += diff == 0
    return _summary(games, cpu_wins, player_wins, draws)


def simulate_advanced(
    games: int,
    difficulty: str,
    seed: int = 12345,
    opponent: str = "random",
    player_sequence: Sequence[int] = NUMBER_CARDS,
) -> dict[str, float | int]:
    """Repeated advanced matches without involving the browser UI."""
    rng = random.Random(seed)
    player = _Opponent(opponent, rng, player_sequence)
    observations = empty_observations()
    cpu_match_wins = player_match_wins = draws = 0

    for _ in range(games):
        cpu_functions = list(FUNCTION_CARDS)
        player_functions = list(FUNCTION_CARDS)
        cpu_major = player_major = cpu_minor = player_minor = 0
        major_round = 1

        while True:
            scores = {"cpu_major_score": cpu_major, "player_major_score": player_major,
                      "minor_lead": cpu_minor - player_minor}
            cpu_board, player_board = _play_numbers(player, difficulty, observations, rng, {
                "cpu_cards": cpu_functions, "player_cards": player_functions, **scores,
            })
            match = _match_context(cpu_functions, cpu_major, player_major, cpu_minor - player_minor)
            policy = None
            if difficulty == "expert":
                policy = lambda: expert_function_distribution(  # noqa: E731
                    cpu_board, player_board, cpu_functions, player_functions, cpu_major,
                    observations, player_major_score=player_major,
                    minor_lead=cpu_minor - player_minor,
                )
            player_action = player.function(
                cpu_board, player_board, cpu_functions, player_functions, match, policy,
            )
            cpu_action = choose_function_action(
                cpu_board, player_board, cpu_functions, player_functions, cpu_major,
                difficulty, observations, rng,
                player_major_score=player_major, minor_lead=cpu_minor - player_minor,
            )
            resolved_cpu, resolved_player = resolve_function_actions(
                cpu_board, player_board, cpu_action, player_action,
            )
            payoffs = [round_payoff(cpu, card) for cpu, card in zip(resolved_cpu, resolved_player)]
            cpu_minor += sum(value > 0 for value in payoffs)
            player_minor += sum(value < 0 for value in payoffs)
            diff = sum(payoffs)
            cpu_major += diff > 0
            player_major += diff < 0

            record_number_sequence(observations, player_board, cpu_board)
            record_function_action(observations, *player_action, context={
                "cpu_board": cpu_board, "player_board": player_board,
                "cpu_cards": cpu_functions, "player_cards": player_functions, **scores,
            })
            cpu_functions.remove(cpu_action[0])
            player_functions.remove(player_action[0])

            done_by_score = cpu_major >= 2 or player_major >= 2
            tie_after_three = major_round >= 3 and cpu_major == player_major
            if done_by_score or (major_round >= 3 and not tie_after_three) or major_round == 4:
                break
            major_round += 1

        if cpu_major > player_major or (
            cpu_major == player_major and cpu_minor > player_minor
        ):
            cpu_match_wins += 1
        elif player_major > cpu_major or player_minor > cpu_minor:
            player_match_wins += 1
        else:
            draws += 1

    return _summary(games, cpu_match_wins, player_match_wins, draws)


def simulate_basic_balance(games: int, difficulty: str, seed: int = 12345) -> dict[str, float | int]:
    return simulate_basic(games, difficulty, seed, "random")


def simulate_habit_balance(
    games: int,
    difficulty: str,
    seed: int = 12345,
    player_sequence: Sequence[int] = NUMBER_CARDS,
) -> dict[str, float | int]:
    """Simulate repeated matches against a player with a positional habit."""
    return simulate_basic(games, difficulty, seed, "habit", player_sequence)


def simulate_advanced_balance(
    games: int,
    difficulty: str,
    seed: int = 12345,
    habitual: bool = False,
    player_sequence: Sequence[int] = NUMBER_CARDS,
    fixed_numbers: bool = False,
) -> dict[str, float | int]:
    opponent = "habit" if habitual else "fixedNumbers" if fixed_numbers else "random"
    return simulate_advanced(games, difficulty, seed, opponent, player_sequence)


def simulate_advanced_habit_balance(
    games: int,
    difficulty: str,
    seed: int = 12345,
    player_sequence: Sequence[int] = NUMBER_CARDS,
) -> dict[str, float | int]:
    return simulate_advanced(games, difficulty, seed, "habit", player_sequence)


BASIC_OPPONENTS = ("random", "habit", "switching", "cycle", "noisy", "reactive", "exploiter")
SIMULATIONS = {"basic": simulate_basic, "advanced": simulate_advanced}


def _scenario_opponents(mode: str, difficulty: str) -> list[str]:
    names = list(BASIC_OPPONENTS if mode == "basic" else OPPONENTS)
    # Only the expert publishes a mixed policy that an exploiter can read.
    return [name for name in names if name != "exploiter" or difficulty == "expert"]


def simulate_benchmark_suite(games: int, seed: int = 12345) -> dict[str, Any]:
    """Run every mode/difficulty/opponent benchmark and return a JSON-ready report."""

    report: dict[str, Any] = {
        "gamesPerScenario": games,
        "seed": seed,
        "scenarios": {},
    }
    for difficulty in DIFFICULTY_PROFILES:
        report["scenarios"][difficulty] = {
            f"{mode}{name[0].upper()}{name[1:]}": simulate(games, difficulty, seed, name)
            for mode, simulate in SIMULATIONS.items()
            for name in _scenario_opponents(mode, difficulty)
        }
    return report


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--export", metavar="DIRECTORY", help="export static policy")
    parser.add_argument("--simulate", type=int, metavar="GAMES", help="run headless balance simulation")
    parser.add_argument(
        "--benchmark",
        choices=("suite", *(f"{mode}-{name}" for mode in SIMULATIONS for name in OPPONENTS
                            if mode == "advanced" or name in BASIC_OPPONENTS)),
        default="suite",
        help="simulation scenario (default: suite)",
    )
    parser.add_argument(
        "--difficulty", choices=tuple(DIFFICULTY_PROFILES), default="intermediate"
    )
    parser.add_argument("--seed", type=int, default=12345)
    parser.add_argument("--report", metavar="FILE", help="also write simulation JSON to FILE")
    return parser


def main(argv: Iterable[str] | None = None) -> int:
    args = _build_parser().parse_args(argv)
    if not args.export and args.simulate is None:
        _build_parser().print_help()
        return 0
    if args.export:
        print(export_policy(args.export))
    if args.simulate is not None:
        if args.benchmark == "suite":
            result = simulate_benchmark_suite(args.simulate, args.seed)
        else:
            mode, opponent = args.benchmark.split("-", 1)
            result = SIMULATIONS[mode](args.simulate, args.difficulty, args.seed, opponent)
        serialized = json.dumps(result, ensure_ascii=False, indent=2)
        print(serialized)
        if args.report:
            report_path = Path(args.report)
            report_path.parent.mkdir(parents=True, exist_ok=True)
            report_path.write_text(serialized + "\n", encoding="utf-8")
            print(report_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
