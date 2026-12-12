import unittest

from backend import game_logic


class TestGameLogic(unittest.TestCase):
    def test_winning_orders_in_either_seat(self):
        cases = (
            ("README 基本規則範例", [5, 4, 2, 3, 1], [3, 2, 1, 4, 5]),
            ("1 勝過 5", [1, 2, 3, 4, 5], [5, 3, 4, 1, 2]),
            ("2 勝過 4", [1, 2, 3, 4, 5], [1, 4, 3, 5, 2]),
        )
        for rule, winner, loser in cases:
            with self.subTest(rule=rule):
                self.assertEqual(game_logic.process_game_result(winner, loser), "Player 1 wins")
                self.assertEqual(game_logic.process_game_result(loser, winner), "Player 2 wins")

    def test_tied_orders(self):
        first = [1, 2, 3, 4, 5]
        self.assertEqual(game_logic.process_game_result(first, first), "It's a tie")
        self.assertEqual(game_logic.process_game_result(first, [2, 1, 4, 3, 5]), "It's a tie")


if __name__ == '__main__':
    unittest.main()
