"""Exact checks behind docs/report.md, computed against the current strategy.

Unlike the sampled benchmarks in computer_strategy.py, everything here is an
exhaustive enumeration with rational arithmetic where the rules allow it:

    python backend/strategy_research.py --report docs/strategy-research.json
"""

from __future__ import annotations

import argparse
import json
import random
import sys
from fractions import Fraction
from functools import lru_cache
from itertools import permutations
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend import computer_strategy as strategy  # noqa: E402

CARDS = strategy.NUMBER_CARDS


def basic_enumeration() -> dict:
    """All 120 x 120 fixed orders, and adaptive play against a uniform opponent."""
    outcomes = {"win": 0, "draw": 0, "loss": 0}
    for mine in permutations(CARDS):
        for theirs in permutations(CARDS):
            diff = strategy.board_score_diff(mine, theirs)
            outcomes["win" if diff > 0 else "loss" if diff < 0 else "draw"] += 1

    @lru_cache(maxsize=None)
    def win_chance(mine, theirs, diff, best):
        """Chance to win when choosing each card freely against uniform draws."""
        if not mine:
            return Fraction(int(diff > 0))
        options = [
            sum(win_chance(tuple(c for c in mine if c != card), tuple(c for c in theirs if c != other),
                           diff + strategy.round_payoff(card, other), best)
                for other in theirs) / len(theirs)
            for card in mine
        ]
        return max(options) if best else min(options)

    return {
        "pairs": sum(outcomes.values()),
        **outcomes,
        "bestAdaptiveWinRateVsUniform": str(win_chance(CARDS, CARDS, 0, True)),
        "worstAdaptiveWinRateVsUniform": str(win_chance(CARDS, CARDS, 0, False)),
    }


def role_symmetry() -> dict:
    """Swapping the two seats must swap the resolved boards for every action pair."""
    left, right = (0, 1, 2, 3, 4), (5, 6, 7, 8, 9)
    actions = [(card, position) for card in strategy.FUNCTION_CARDS for position in range(1, 6)]
    failures = 0
    for mine in actions:
        for theirs in actions:
            cpu, player = strategy.resolve_function_actions(left, right, mine, theirs)
            mirrored_cpu, mirrored_player = strategy.resolve_function_actions(right, left, theirs, mine)
            failures += (cpu, player) != (mirrored_player, mirrored_cpu)
    return {"actionPairs": len(actions) ** 2, "failures": failures}


def bait_and_switch(habit=(1, 2, 3, 4, 5), habit_games=100, seed=12345) -> dict:
    """Train the expert on one habit, then find the best single-game betrayal.

    The memory is built by really playing the habit against the expert.  The
    win chance of every fixed order in the next game is then exact: it
    averages over the expert's whole mixed policy at each revealed prefix.
    """
    rng = random.Random(seed)
    observations = strategy.empty_observations()
    player = strategy._Opponent("habit", rng, habit)
    for _ in range(habit_games):
        cpu_board, player_board = strategy._play_numbers(player, "expert", observations, rng)
        strategy.record_number_sequence(observations, player_board, cpu_board)

    @lru_cache(maxsize=None)
    def policy(cpu_history, player_history):
        cpu_remaining = [card for card in CARDS if card not in cpu_history]
        player_remaining = [card for card in CARDS if card not in player_history]
        return tuple(strategy.expert_number_distribution(
            cpu_remaining, player_remaining,
            strategy.board_score_diff(cpu_history, player_history), len(cpu_history), observations,
            cpu_history=cpu_history, player_history=player_history,
        ).items())

    def chances(order, cpu_history=()):
        """(win, draw) chance of a fixed player order from this point on."""
        index = len(cpu_history)
        if index == 5:
            diff = strategy.board_score_diff(cpu_history, order)
            return float(diff < 0), float(diff == 0)
        win = draw = 0.0
        for card, probability in policy(cpu_history, order[:index]):
            next_win, next_draw = chances(order, cpu_history + (card,))
            win += probability * next_win
            draw += probability * next_draw
        return win, draw

    results = {order: chances(order) for order in permutations(CARDS)}
    best = max(results, key=lambda order: (results[order][0], results[order][1]))
    return {
        "habit": list(habit),
        "habitGames": habit_games,
        "seed": seed,
        "habitRepeatedWinRate": results[tuple(habit)][0],
        "bestBetrayal": list(best),
        "bestBetrayalWinRate": results[best][0],
        "bestBetrayalDrawRate": results[best][1],
        "ordersWithCertainWin": sum(win > 1 - 1e-12 for win, _ in results.values()),
        "reportedCounterOrder": [1, 2, 5, 3, 4],
        "reportedCounterWinRate": results[(1, 2, 5, 3, 4)][0],
        "equilibriumWinRate": 11 / 30,
    }


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--report", metavar="FILE", help="also write the JSON to FILE")
    parser.add_argument("--habit-games", type=int, default=100)
    parser.add_argument("--seed", type=int, default=12345)
    args = parser.parse_args(argv)
    result = {
        "basicEnumeration": basic_enumeration(),
        "roleSymmetry": role_symmetry(),
        "baitAndSwitch": bait_and_switch(habit_games=args.habit_games, seed=args.seed),
    }
    serialized = json.dumps(result, ensure_ascii=False, indent=2)
    print(serialized)
    if args.report:
        path = Path(args.report)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(serialized + "\n", encoding="utf-8")
        print(path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
