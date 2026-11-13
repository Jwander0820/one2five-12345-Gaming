"""Regenerate tests/expert_strategy_fixtures.json from the Python reference.

Both runtimes replay the same recorded history and must reproduce these expert
distributions, which keeps frontend/computer_strategy.js in step with
backend/computer_strategy.py.  Run after changing expert behaviour:

    python tests/generate_expert_fixtures.py
"""

from __future__ import annotations

import json
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend import computer_strategy as strategy  # noqa: E402

FUNCTIONS = list(strategy.FUNCTION_CARDS)


def snake_context(context: dict) -> dict:
    """Fixture contexts use the browser's key names; Python uses snake_case."""
    return {
        "cpu_board": context["cpuBoard"], "player_board": context["playerBoard"],
        "cpu_cards": context["cpuCards"], "player_cards": context["playerCards"],
        "cpu_major_score": context["cpuMajorScore"],
        "player_major_score": context["playerMajorScore"], "minor_lead": context["minorLead"],
    }


def build() -> dict:
    rng = random.Random(20261113)
    # A mostly habitual player with a few deviations, so trust is partial and
    # the context experts (previous card, reaction to the last result) have data.
    number_history = []
    for game in range(24):
        player = [1, 2, 3, 4, 5] if game % 5 else rng.sample(strategy.NUMBER_CARDS, 5)
        number_history.append({"player": player, "cpu": rng.sample(strategy.NUMBER_CARDS, 5)})
    # Function replies come with the board they answered: mostly the best own
    # card for that board, sometimes a random one, across two hand sizes.
    function_history = []
    for game in range(14):
        hand = FUNCTIONS if game % 3 else ["Q", "K", "JK"]
        context = {
            "cpuBoard": rng.sample(strategy.NUMBER_CARDS, 5),
            "playerBoard": rng.sample(strategy.NUMBER_CARDS, 5),
            "cpuCards": FUNCTIONS if game % 3 else ["J", "Q", "K"], "playerCards": hand,
            "cpuMajorScore": game % 2, "playerMajorScore": 0 if game % 3 else 1,
            "minorLead": game % 4 - 1,
        }
        replies = strategy._function_actions(hand)
        alone = strategy._function_diffs(tuple(context["cpuBoard"]), tuple(context["playerBoard"]),
                                         (strategy.NULL_ACTION,), replies)[0]
        card, position = rng.choice(replies) if game % 4 == 0 else replies[alone.index(min(alone))]
        function_history.append({"card": card, "position": position, "context": context})

    observations = strategy.empty_observations()
    for entry in number_history:
        strategy.record_number_sequence(observations, entry["player"], entry["cpu"])
    for entry in function_history:
        strategy.record_function_action(
            observations, entry["card"], entry["position"], context=snake_context(entry["context"]),
        )

    def remaining(board):
        return [card for card in strategy.NUMBER_CARDS if card not in board]

    numbers = []
    for cpu_board, player_board in (
        ([], []), ([3], [1]), ([3, 4], [1, 2]), ([5, 3], [2, 5]),
        ([2, 3, 4], [1, 2, 3]), ([4, 1, 2], [3, 1, 5]),
    ):
        state = {
            "cpuRemaining": remaining(cpu_board), "playerRemaining": remaining(player_board),
            "scoreDiff": strategy.board_score_diff(cpu_board, player_board),
            "roundIndex": len(cpu_board), "cpuBoard": cpu_board, "playerBoard": player_board,
            "difficulty": "expert", "mode": "basic",
        }
        distribution = strategy.expert_number_distribution(
            state["cpuRemaining"], state["playerRemaining"], state["scoreDiff"],
            state["roundIndex"], observations, cpu_history=cpu_board, player_history=player_board,
        )
        numbers.append({"state": state, "distribution": {str(k): v for k, v in distribution.items()}})

    advanced_numbers = []
    for cpu_board, player_board, cpu_cards, player_cards, scores, seed in (
        ([], [], FUNCTIONS, FUNCTIONS, (0, 0, 0), 11),
        ([3], [1], FUNCTIONS, FUNCTIONS, (0, 0, 0), 12),
        ([3, 5], [4, 2], ["J", "K", "JK"], ["Q", "K", "JK"], (0, 1, -1), 13),
        ([2, 4], [1, 2], ["Q", "JK"], ["J", "K"], (1, 1, 2), 14),
        ([1, 2, 4], [1, 2, 3], ["JK"], ["J"], (1, 1, 0), 15),
        ([5, 1, 3, 2], [1, 2, 3, 4], ["K", "JK"], ["J", "Q"], (1, 0, 3), 16),
    ):
        state = {
            "cpuRemaining": remaining(cpu_board), "playerRemaining": remaining(player_board),
            "roundIndex": len(cpu_board), "cpuBoard": cpu_board, "playerBoard": player_board,
            "cpuCards": cpu_cards, "playerCards": player_cards,
            "cpuMajorScore": scores[0], "playerMajorScore": scores[1], "minorLead": scores[2],
            "planningSeed": seed, "difficulty": "expert", "mode": "advanced",
        }
        distribution = strategy.expert_number_distribution(
            state["cpuRemaining"], state["playerRemaining"], 0, state["roundIndex"], observations,
            advanced_context={
                "cpu_board": cpu_board, "player_board": player_board,
                "cpu_cards": cpu_cards, "player_cards": player_cards,
                "cpu_major_score": scores[0], "player_major_score": scores[1], "minor_lead": scores[2],
            },
            planning_seed=seed,
        )
        advanced_numbers.append({"state": state, "distribution": {str(k): v for k, v in distribution.items()}})

    functions = []
    for cpu_board, player_board, cpu_cards, player_cards, scores in (
        ([1, 2, 3, 4, 5], [5, 4, 3, 2, 1], FUNCTIONS, FUNCTIONS, (0, 0, 0)),
        ([3, 5, 4, 1, 2], [1, 3, 4, 5, 2], FUNCTIONS, FUNCTIONS, (0, 0, 0)),
        ([2, 5, 1, 4, 3], [4, 1, 5, 3, 2], ["J", "Q", "JK"], ["Q", "K", "JK"], (0, 1, -2)),
        ([1, 2, 3, 4, 5], [1, 4, 2, 5, 3], ["J", "K", "JK"], ["J", "Q", "K"], (1, 0, 2)),
        ([4, 3, 5, 1, 2], [2, 3, 1, 5, 4], ["Q", "K"], ["J", "JK"], (1, 1, 0)),
        ([5, 4, 1, 2, 3], [3, 5, 4, 1, 2], ["K"], ["Q"], (1, 1, -1)),
    ):
        state = {
            "cpuBoard": cpu_board, "playerBoard": player_board,
            "cpuCards": cpu_cards, "playerCards": player_cards,
            "cpuMajorScore": scores[0], "playerMajorScore": scores[1], "minorLead": scores[2],
        }
        distribution = strategy.expert_function_distribution(
            cpu_board, player_board, cpu_cards, player_cards, scores[0], observations,
            player_major_score=scores[1], minor_lead=scores[2],
        )
        functions.append({"state": state, "distribution": [
            {"action": {"card": card, "position": position}, "probability": probability}
            for (card, position), probability in distribution.items()
        ]})

    return {
        "numberHistory": number_history, "functionHistory": function_history,
        "numbers": numbers, "advancedNumbers": advanced_numbers, "functions": functions,
    }


if __name__ == "__main__":
    output = Path(__file__).with_name("expert_strategy_fixtures.json")
    # One entry per line keeps the regenerated file reviewable.
    sections = [
        f' "{name}": [\n' + ",\n".join("  " + json.dumps(entry, separators=(",", ":")) for entry in entries) + "\n ]"
        for name, entries in build().items()
    ]
    output.write_text("{\n" + ",\n".join(sections) + "\n}\n", encoding="utf-8")
    print(output)
