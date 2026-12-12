import json
import random
import unittest
from contextlib import redirect_stderr
from io import StringIO
from itertools import permutations
from pathlib import Path

from backend import computer_strategy as strategy


def habit_observations(sequence, games=20):
    observations = strategy.empty_observations()
    for _ in range(games):
        strategy.record_number_sequence(observations, sequence)
    return observations


class TestComputerStrategy(unittest.TestCase):
    def test_special_card_rules(self):
        self.assertEqual(strategy.round_payoff(1, 5), 1)
        self.assertEqual(strategy.round_payoff(5, 1), -1)
        self.assertEqual(strategy.round_payoff(2, 4), 1)
        self.assertEqual(strategy.round_payoff(4, 2), -1)
        self.assertEqual(strategy.round_payoff(5, 4), 1)
        self.assertEqual(strategy.round_payoff(3, 3), 0)

    def test_number_choice_is_legal_and_seeded(self):
        state = {
            "cpu_remaining": [1, 3, 5],
            "player_remaining": [2, 4, 5],
            "score_diff": -1,
            "round_index": 2,
            "difficulty": "expert",
        }
        first = strategy.choose_number_card(**state, rng=random.Random(99))
        second = strategy.choose_number_card(**state, rng=random.Random(99))
        self.assertEqual(first, second)
        self.assertIn(first, state["cpu_remaining"])

    def test_all_difficulties_keep_multiple_actions_possible(self):
        for difficulty in strategy.DIFFICULTY_PROFILES:
            observed = {
                strategy.choose_number_card(
                    strategy.NUMBER_CARDS,
                    strategy.NUMBER_CARDS,
                    difficulty=difficulty,
                    rng=random.Random(seed),
                )
                for seed in range(100)
            }
            self.assertGreaterEqual(len(observed), 2, difficulty)

    def test_history_prediction_only_uses_completed_observations(self):
        observations = habit_observations([1, 2, 3, 4, 5], 12)
        beginner = strategy.predict_number_distribution(
            strategy.NUMBER_CARDS, 0, "beginner", observations
        )
        expert = strategy.predict_number_distribution(
            strategy.NUMBER_CARDS, 0, "expert", observations
        )
        self.assertAlmostEqual(beginner[1], beginner[5])
        self.assertGreater(expert[1], expert[5])

    def test_function_resolution_order(self):
        cpu, player = strategy.resolve_function_actions(
            [1, 2, 3, 4, 5],
            [5, 4, 3, 2, 1],
            ("K", 1),
            ("Q", 1),
        )
        self.assertEqual(cpu, [4, 2, 3, 4, 5])
        self.assertEqual(player, [1, 5, 3, 2, 1])

    def test_function_choice_is_legal(self):
        action = strategy.choose_function_action(
            [1, 2, 3, 4, 5],
            [5, 4, 3, 2, 1],
            ["Q", "K"],
            ["J", "JK"],
            difficulty="expert",
            rng=random.Random(7),
        )
        self.assertIn(action[0], {"Q", "K"})
        self.assertIn(action[1], range(1, 6))

    def test_expert_without_evidence_plays_the_basic_equilibrium(self):
        # Uniform play cannot be exploited in basic mode, so it is the default
        # until the opponent model has earned trust.
        for observations in (None, strategy.empty_observations()):
            distribution = strategy.expert_number_distribution(
                [1, 3, 4, 5], [2, 3, 4, 5], 0, 1, observations,
            )
            self.assertEqual(set(distribution), {1, 3, 4, 5})
            for probability in distribution.values():
                self.assertAlmostEqual(probability, 0.25)

    def test_expert_counters_the_predicted_next_card(self):
        # Same position, different habit: the reply follows the predicted card.
        for sequence, counter in (([1, 2, 3, 4, 5], 3), ([1, 5, 2, 3, 4], 1)):
            distribution = strategy.expert_number_distribution(
                [1, 3, 4, 5], [2, 3, 4, 5], 0, 1, habit_observations(sequence),
                cpu_history=[2], player_history=[1],
            )
            self.assertGreater(distribution.get(counter, 0.0), 0.9, (sequence, distribution))

    def test_expert_does_not_throw_away_best_number_move(self):
        observations = habit_observations([1, 2, 3, 4, 5])
        for seed in range(100):
            self.assertEqual(strategy.choose_number_card(
                [1, 3, 5], [3, 4, 5], 0, 2, "expert", observations,
                random.Random(seed),
            ), 3)

    def test_expert_stops_exploiting_once_the_habit_breaks(self):
        observations = habit_observations([1, 2, 3, 4, 5], 40)
        _, trusted = strategy._number_predictor(observations, [1, 2], [2, 3])
        _, surprised = strategy._number_predictor(observations, [2, 5], [2, 3])
        self.assertGreater(trusted, 0.8)
        self.assertEqual(surprised, 0.0)
        # A bait-and-switch therefore meets the unexploitable mix, not a counter.
        distribution = strategy.expert_number_distribution(
            [1, 4, 5], [1, 3, 4], -2, 2, observations, cpu_history=[2, 3], player_history=[2, 5],
        )
        for probability in distribution.values():
            self.assertAlmostEqual(probability, 1 / 3)

    def test_expert_learns_conditional_habits(self):
        # This player has no positional habit, but always follows 5 with 1.
        rng = random.Random(4)
        observations = strategy.empty_observations()
        for _ in range(60):
            order = rng.sample([2, 3, 4], 3)
            cut = rng.randrange(4)
            sequence = order[:cut] + [5, 1] + order[cut:]
            strategy.record_number_sequence(observations, sequence, rng.sample(strategy.NUMBER_CARDS, 5))
        predict, trust = strategy._number_predictor(observations, [3, 5], [1, 2])
        self.assertGreater(predict((1, 2, 4), 2, 5, 2)[1], 0.8)
        self.assertGreater(trust, 0.0)

    def test_legacy_observations_without_the_number_model_still_work(self):
        observations = {"completed_sequences": 3, "number_counts": strategy._empty_number_counts()}
        distribution = strategy.expert_number_distribution(
            strategy.NUMBER_CARDS, strategy.NUMBER_CARDS, 0, 0, observations,
        )
        self.assertAlmostEqual(sum(distribution.values()), 1.0)
        strategy.record_number_sequence(observations, [1, 2, 3, 4, 5], [5, 4, 3, 2, 1])
        self.assertEqual(observations["completed_sequences"], 4)

    def test_mixed_solver_is_exact_and_excludes_dominated_moves(self):
        matrix = [[0, -1, 1], [1, 0, -1], [-1, 1, 0], [-2, -2, -2]]
        probabilities = strategy._solve_matrix(matrix)
        self.assertAlmostEqual(sum(probabilities), 1.0)
        self.assertEqual(probabilities[3], 0.0)
        # A pure move loses to a counter. The exact mix holds the value zero.
        for column in range(3):
            value = sum(p * row[column] for p, row in zip(probabilities, matrix))
            self.assertAlmostEqual(value, 0.0, places=9)

    def test_mixed_solver_matches_known_game_values(self):
        cases = (
            ([[3, -1], [-2, 4]], 1.0),
            ([[2, 0, 1], [1, 3, 0], [0, 1, 2]], 13 / 12),
            ([[5, 1], [3, 2], [0, 4]], 2.5),
            ([[1, 1], [1, 1]], 1.0),
        )
        for matrix, expected in cases:
            probabilities = strategy._solve_matrix(matrix)
            value = min(sum(p * row[column] for p, row in zip(probabilities, matrix))
                        for column in range(len(matrix[0])))
            self.assertAlmostEqual(value, expected, places=9, msg=str(matrix))

    def test_mixed_solver_cannot_be_beaten_on_random_matrices(self):
        rng = random.Random(31)
        for _ in range(200):
            rows, columns = rng.randrange(1, 8), rng.randrange(1, 8)
            matrix = [[rng.randrange(-9, 10) for _ in range(columns)] for _ in range(rows)]
            probabilities = strategy._solve_matrix(matrix, prune=rng.random() < 0.5)
            value = min(sum(p * row[column] for p, row in zip(probabilities, matrix))
                        for column in range(columns))
            # The column player's exact reply to the same game gives the upper bound.
            reply = strategy._solve_matrix([[-matrix[i][j] for i in range(rows)] for j in range(columns)])
            ceiling = max(sum(q * matrix[i][j] for j, q in enumerate(reply)) for i in range(rows))
            self.assertAlmostEqual(value, ceiling, places=7, msg=str(matrix))

    def test_equivalent_actions_share_probability(self):
        probabilities = strategy._solve_matrix([[1, -1], [1, -1], [-1, 1]])
        self.assertAlmostEqual(probabilities[0], probabilities[1])
        self.assertAlmostEqual(probabilities[2], 0.5)

    def test_expert_takes_guaranteed_match_clinching_function_move(self):
        cpu = [1, 2, 3, 4, 5]
        player = [1, 4, 2, 5, 3]
        distribution = strategy.expert_function_distribution(
            cpu, player, ["J", "K", "JK"], ["J"], cpu_major_score=1,
        )
        self.assertAlmostEqual(sum(distribution.values()), 1.0)
        for action in distribution:
            for position in range(1, 6):
                resolved = strategy.resolve_function_actions(cpu, player, action, ("J", position))
                self.assertGreater(strategy.board_score_diff(*resolved), 0)
        for seed in range(30):
            self.assertEqual(strategy.choose_function_action(
                cpu, player, ["J", "K", "JK"], ["J"], 1, "expert",
                rng=random.Random(seed),
            ), ("K", 4))

    def test_match_stakes_follow_the_real_ending_rules(self):
        after = strategy._match_after
        # Losing at the player's match point ends the match.
        self.assertEqual(after(0, 1, 2, 0, -1), (True, -1.0))
        # Leading 1-0 in round three, a drawn round already wins the match.
        self.assertEqual(after(1, 0, 3, 0, 0), (True, 1.0))
        # Round four with level majors is decided by cumulative small points.
        self.assertEqual(after(1, 1, 4, 2, 0), (True, 1.0))
        self.assertEqual(after(1, 1, 4, -1, 0), (True, -1.0))
        self.assertEqual(after(1, 1, 4, 0, 0), (True, 0.0))
        finished, equity = after(0, 0, 1, 0, 1)
        self.assertFalse(finished)
        self.assertGreater(equity, 0.4)
        self.assertAlmostEqual(strategy._match_equity(0, 0, 1, 0), 0.0)

    def test_expert_spends_cards_when_the_match_is_on_the_line(self):
        # JOKER is the only reply that cannot lose this round.  At 0-0 the CPU
        # still weighs keeping it; facing match point it must not hold back.
        cpu, player = [1, 2, 3, 4, 5], [2, 3, 4, 5, 1]
        cards = ["J", "Q", "JK"]

        def joker_share(player_major):
            distribution = strategy.expert_function_distribution(
                cpu, player, cards, ["J", "Q", "K"], 0, player_major_score=player_major,
            )
            return distribution.get(("JK", 1), 0.0)

        self.assertGreater(joker_share(1), joker_share(0) - 1e-9)
        self.assertGreater(joker_share(1), 0.5)

    def test_joker_positions_share_one_strategic_action(self):
        distribution = strategy.expert_function_distribution(
            [1, 2, 3, 4, 5], [5, 4, 3, 2, 1], ["JK"], ["JK"],
        )
        self.assertEqual(distribution, {("JK", 1): 1.0})

    def test_expert_keeps_forced_wins_across_all_player_boards(self):
        cpu = strategy.NUMBER_CARDS
        actions = [(card, position) for card in strategy.FUNCTION_CARDS for position in range(1, 6)]
        checked = 0
        for player in permutations(strategy.NUMBER_CARDS):
            worst = {
                action: min(strategy.board_score_diff(*strategy.resolve_function_actions(
                    cpu, player, action, ("J", position)
                )) for position in range(1, 6)) for action in actions
            }
            if max(worst.values()) <= 0:
                continue
            checked += 1
            distribution = strategy.expert_function_distribution(
                cpu, player, strategy.FUNCTION_CARDS, ["J"],
            )
            for action in distribution:
                self.assertGreater(worst[action], 0, (player, action))
        self.assertGreater(checked, 0)

    def test_python_matches_shared_browser_fixtures(self):
        fixtures = json.loads(Path(__file__).with_name("expert_strategy_fixtures.json").read_text())
        observations = strategy.empty_observations()
        for entry in fixtures["numberHistory"]:
            strategy.record_number_sequence(observations, entry["player"], entry["cpu"])
        for entry in fixtures["functionHistory"]:
            context = entry["context"]
            strategy.record_function_action(observations, entry["card"], entry["position"], context={
                "cpu_board": context["cpuBoard"], "player_board": context["playerBoard"],
                "cpu_cards": context["cpuCards"], "player_cards": context["playerCards"],
                "cpu_major_score": context["cpuMajorScore"],
                "player_major_score": context["playerMajorScore"],
                "minor_lead": context["minorLead"],
            })

        def check(actual, expected, label):
            self.assertEqual(set(actual), set(expected), label)
            for action, probability in actual.items():
                self.assertAlmostEqual(probability, expected[action], places=9, msg=label)

        for index, fixture in enumerate(fixtures["numbers"]):
            state = fixture["state"]
            check(strategy.expert_number_distribution(
                state["cpuRemaining"], state["playerRemaining"], state["scoreDiff"],
                state["roundIndex"], observations,
                cpu_history=state["cpuBoard"], player_history=state["playerBoard"],
            ), {int(card): p for card, p in fixture["distribution"].items()}, f"number {index}")
        for index, fixture in enumerate(fixtures["advancedNumbers"]):
            state = fixture["state"]
            check(strategy.expert_number_distribution(
                state["cpuRemaining"], state["playerRemaining"], 0, state["roundIndex"],
                observations, planning_seed=state["planningSeed"], advanced_context={
                    "cpu_board": state["cpuBoard"], "player_board": state["playerBoard"],
                    "cpu_cards": state["cpuCards"], "player_cards": state["playerCards"],
                    "cpu_major_score": state["cpuMajorScore"],
                    "player_major_score": state["playerMajorScore"],
                    "minor_lead": state["minorLead"],
                },
            ), {int(card): p for card, p in fixture["distribution"].items()}, f"advanced {index}")
        for index, fixture in enumerate(fixtures["functions"]):
            state = fixture["state"]
            check(strategy.expert_function_distribution(
                state["cpuBoard"], state["playerBoard"], state["cpuCards"],
                state["playerCards"], state["cpuMajorScore"], observations,
                player_major_score=state["playerMajorScore"], minor_lead=state["minorLead"],
            ), {
                (entry["action"]["card"], entry["action"]["position"]): entry["probability"]
                for entry in fixture["distribution"]
            }, f"function {index}")

    def test_advanced_number_search_accounts_for_remaining_function_cards(self):
        observations = habit_observations([1, 2, 3, 4, 5], 30)
        context = {"cpu_board": [1, 2, 4], "player_board": [1, 2, 3],
                   "cpu_cards": ["JK"], "player_cards": ["J"]}
        # Identical revealed numbers; changing only the remaining function card
        # reverses the correct choice. Both JOKERs cancel, a single JOKER flips.
        self.assertEqual(strategy.choose_number_card(
            [3, 5], [4, 5], round_index=3, difficulty="expert",
            observations=observations, advanced_context=context,
        ), 3)
        context["player_cards"] = ["JK"]
        self.assertEqual(strategy.choose_number_card(
            [3, 5], [4, 5], round_index=3, difficulty="expert",
            observations=observations, advanced_context=context,
        ), 5)

    def test_advanced_number_search_does_not_fix_the_player_order(self):
        # The opening must stay mixed and must not be one deterministic reply.
        context = {"cpu_board": [], "player_board": [],
                   "cpu_cards": list(strategy.FUNCTION_CARDS), "player_cards": list(strategy.FUNCTION_CARDS)}
        openings = set()
        for seed in range(12):
            distribution = strategy.expert_number_distribution(
                strategy.NUMBER_CARDS, strategy.NUMBER_CARDS, 0, 0, strategy.empty_observations(),
                advanced_context=context, planning_seed=seed,
            )
            self.assertAlmostEqual(sum(distribution.values()), 1.0)
            openings.add(max(distribution, key=distribution.get))
        self.assertGreaterEqual(len(openings), 2)

    def test_tactical_evidence_distinguishes_random_and_board_aware_actions(self):
        context = {"cpu_board": [3, 5, 4, 2, 1], "player_board": [1, 2, 3, 4, 5],
                   "cpu_cards": list(strategy.FUNCTION_CARDS), "player_cards": list(strategy.FUNCTION_CARDS)}
        random_observations = strategy.empty_observations()
        tactical_observations = strategy.empty_observations()
        rng = random.Random(93)
        for _ in range(300):
            strategy.record_function_action(random_observations, rng.choice(strategy.FUNCTION_CARDS),
                                            rng.randrange(1, 6), context=context)
            strategy.record_function_action(tactical_observations, "JK", 1, context=context)
        self.assertLess(strategy.opponent_counter_weight(random_observations), 0.15)
        self.assertGreater(strategy.opponent_counter_weight(tactical_observations), 0.60)
        distribution = strategy.expert_function_distribution(
            context["cpu_board"], context["player_board"], context["cpu_cards"],
            context["player_cards"], observations=random_observations,
        )
        self.assertLess(sum(p for (card, _), p in distribution.items() if card == "JK"), 0.05)
        # Recent behavior must also be able to undo an earlier tactical estimate.
        for _ in range(200):
            strategy.record_function_action(tactical_observations, rng.choice(strategy.FUNCTION_CARDS),
                                            rng.randrange(1, 6), context=context)
        self.assertLess(strategy.opponent_counter_weight(tactical_observations), 0.20)

    def test_function_habits_are_conditioned_on_available_cards(self):
        observations = strategy.empty_observations()
        context = {"cpu_board": [1, 2, 3, 4, 5], "player_board": [5, 4, 3, 2, 1],
                   "cpu_cards": list(strategy.FUNCTION_CARDS), "player_cards": list(strategy.FUNCTION_CARDS)}
        for _ in range(30):
            context["player_cards"] = list(strategy.FUNCTION_CARDS)
            strategy.record_function_action(observations, "J", 2, context=context)
            context["player_cards"] = ["Q", "K", "JK"]
            strategy.record_function_action(observations, "Q", 4, context=context)
        first = strategy.predict_function_distribution(strategy.FUNCTION_CARDS, "expert", observations)
        later = strategy.predict_function_distribution(["Q", "K", "JK"], "expert", observations)
        self.assertEqual(max(first, key=first.get), ("J", 2))
        self.assertEqual(max(later, key=later.get), ("Q", 4))
        self.assertAlmostEqual(sum(first.values()), 1)
        self.assertAlmostEqual(sum(later.values()), 1)

    def test_expert_reads_the_board_to_predict_function_replies(self):
        # This player has no card or position habit: it always plays whatever
        # is best for the board as it lies, which differs from board to board.
        rng = random.Random(8)
        observations = strategy.empty_observations()
        cards = list(strategy.FUNCTION_CARDS)
        replies = strategy._function_actions(cards)

        def greedy(cpu_board, player_board):
            alone = strategy._function_diffs(tuple(cpu_board), tuple(player_board),
                                             (strategy.NULL_ACTION,), replies)[0]
            return replies[alone.index(min(alone))]

        def predicted(cpu_board, player_board):
            model = strategy._function_model(cards, cards, observations)
            match = strategy._match_context(cards)
            stake = strategy._match_stake(match)
            diffs = strategy._function_diffs(tuple(cpu_board), tuple(player_board), model[0], replies)
            bases = strategy._function_utilities(diffs, model[0], cards, match, stake)[1]
            mixture = strategy._function_predictions(model, cpu_board, player_board, bases, stake)[0]
            # Several replies can tie for best; the prediction should cover them.
            alone = strategy._function_diffs(tuple(cpu_board), tuple(player_board),
                                             (strategy.NULL_ACTION,), replies)[0]
            return sum(p for p, diff in zip(mixture, alone) if diff == min(alone))

        fresh = [rng.sample(strategy.NUMBER_CARDS, 5) for _ in range(2)]
        before = predicted(*fresh)
        weight_before = strategy._function_model(cards, cards, observations)[5]
        for _ in range(12):
            cpu_board, player_board = (rng.sample(strategy.NUMBER_CARDS, 5) for _ in range(2))
            strategy.record_function_action(observations, *greedy(cpu_board, player_board), context={
                "cpu_board": cpu_board, "player_board": player_board,
                "cpu_cards": cards, "player_cards": cards,
            })
        # On a board never seen before, the reply is now expected...
        self.assertGreater(predicted(*fresh), before + 0.1)
        hedge = dict(zip(strategy.FUNCTION_EXPERTS, strategy._function_model(cards, cards, observations)[4]))
        self.assertGreater(hedge["naive"], 5.0)
        self.assertGreater(hedge["naive"], hedge["habit"])
        # ...and the CPU leans on that prediction instead of defending blindly.
        self.assertLess(strategy._function_model(cards, cards, observations)[5], weight_before / 2)

    def test_function_trust_is_withdrawn_when_predictions_fail(self):
        rng = random.Random(21)
        observations = strategy.empty_observations()
        cards = list(strategy.FUNCTION_CARDS)
        replies = strategy._function_actions(cards)

        def record(pick):
            cpu_board, player_board = (rng.sample(strategy.NUMBER_CARDS, 5) for _ in range(2))
            alone = strategy._function_diffs(tuple(cpu_board), tuple(player_board),
                                             (strategy.NULL_ACTION,), replies)[0]
            reply = replies[alone.index(pick(alone))]
            strategy.record_function_action(observations, *reply, context={
                "cpu_board": cpu_board, "player_board": player_board,
                "cpu_cards": cards, "player_cards": cards,
            })

        for _ in range(12):
            record(min)
        trusted = strategy._trust(observations["function_experts"], 4.0)
        # The same player now picks the worst card for the board every time.
        for _ in range(3):
            record(max)
        self.assertGreater(trusted, 0.4)
        self.assertEqual(strategy._trust(observations["function_experts"], 4.0), 0.0)

    def test_legacy_observations_without_function_experts_still_work(self):
        observations = {"function_contexts": {}, "function_tactics": {"samples": 0.0, "advantage": 0.0}}
        cards = list(strategy.FUNCTION_CARDS)
        context = {"cpu_board": [1, 2, 3, 4, 5], "player_board": [5, 4, 3, 2, 1],
                   "cpu_cards": cards, "player_cards": cards}
        strategy.record_function_action(observations, "K", 2, context=context)
        self.assertEqual(observations["function_experts"]["samples"], 1.0)
        distribution = strategy.expert_function_distribution(
            context["cpu_board"], context["player_board"], cards, cards, observations=observations,
        )
        self.assertAlmostEqual(sum(distribution.values()), 1.0)

    def test_advanced_expert_counters_board_reading_players(self):
        # The most human-like opponent: random numbers, best own card for the board.
        result = strategy.simulate_advanced(100, "expert", 4242, "greedy")
        self.assertGreater(result["cpuWinRate"], 0.80, result)

    def test_export_manifest_matches_profiles(self):
        manifest = strategy.policy_manifest()
        self.assertEqual(manifest["schemaVersion"], strategy.SCHEMA_VERSION)
        self.assertEqual(
            set(manifest["difficultyProfiles"]),
            {"beginner", "intermediate", "expert"},
        )
        self.assertEqual(manifest["expertModel"], strategy.EXPERT_MODEL)

    def test_difficulty_balance_against_repeatable_habit(self):
        rates = {
            difficulty: strategy.simulate_habit_balance(1000, difficulty, 12345)[
                "cpuWinRate"
            ]
            for difficulty in strategy.DIFFICULTY_PROFILES
        }
        self.assertGreater(rates["intermediate"], rates["beginner"] + 0.08)
        self.assertGreater(rates["expert"], rates["intermediate"] + 0.08)
        # Expert intentionally exploits a repeated sequence; no artificial cap.
        self.assertGreater(rates["expert"], 0.90)

    def test_expert_adapts_to_several_kinds_of_habit(self):
        # One habit must not be the only pattern the expert can read.
        floors = {"switching": 0.75, "cycle": 0.90, "noisy": 0.50}
        for opponent, floor in floors.items():
            result = strategy.simulate_basic(400, "expert", 2468, opponent)
            self.assertGreater(result["cpuWinRate"], floor, (opponent, result))

    def test_expert_is_not_beaten_by_opponents_that_counter_it(self):
        # Fair value is a 0.5 score; these opponents react to, or read, the policy.
        for opponent in ("reactive", "exploiter", "random"):
            result = strategy.simulate_basic(1500, "expert", 1357, opponent)
            self.assertGreater(result["cpuScoreRate"], 0.46, (opponent, result))

    def test_advanced_difficulty_balance_is_ordered(self):
        # The expert search is the slow one; the noisy difficulties need the
        # larger sample because their gap is only a few points.
        rates = {
            difficulty: strategy.simulate_advanced_habit_balance(
                200 if difficulty == "expert" else 600, difficulty, 24680
            )["cpuWinRate"]
            for difficulty in strategy.DIFFICULTY_PROFILES
        }
        self.assertLess(rates["beginner"], rates["intermediate"])
        self.assertLess(rates["intermediate"], rates["expert"])
        self.assertGreater(rates["expert"], 0.72)

    def test_advanced_expert_exploits_fixed_numbers_with_random_functions(self):
        # This was the failing opponent: predictable numbers, unpredictable
        # functions. Check another order too, so 12345 cannot be special-cased.
        for sequence in ([1, 2, 3, 4, 5], [5, 4, 3, 2, 1]):
            result = strategy.simulate_advanced_balance(
                100, "expert", 9309, player_sequence=sequence, fixed_numbers=True,
            )
            self.assertGreater(result["cpuWinRate"], 0.80, (sequence, result))

    def test_simulation_cli_rejects_negative_game_counts(self):
        errors = StringIO()
        with redirect_stderr(errors), self.assertRaises(SystemExit) as error:
            strategy.main(["--simulate", "-5", "--benchmark", "basic-random"])
        self.assertEqual(error.exception.code, 2)
        self.assertIn("--simulate must be non-negative", errors.getvalue())

    def test_headless_benchmark_suite_covers_every_mode(self):
        report = strategy.simulate_benchmark_suite(3, 123)
        self.assertEqual(report["gamesPerScenario"], 3)
        shared = {
            "basicRandom", "basicHabit", "basicSwitching", "basicCycle", "basicNoisy",
            "basicReactive", "advancedRandom", "advancedHabit", "advancedFixedNumbers",
            "advancedSwitching", "advancedCycle", "advancedNoisy", "advancedGreedy",
            "advancedReactive",
        }
        for difficulty in strategy.DIFFICULTY_PROFILES:
            expected = shared | ({"basicExploiter", "advancedExploiter"} if difficulty == "expert" else set())
            self.assertEqual(set(report["scenarios"][difficulty]), expected)
            for result in report["scenarios"][difficulty].values():
                self.assertEqual(result["cpuWins"] + result["playerWins"] + result["draws"], 3)


if __name__ == "__main__":
    unittest.main()
