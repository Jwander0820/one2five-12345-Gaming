import unittest
from collections import Counter
from itertools import permutations, product

from backend import game_logic


class TestProbability(unittest.TestCase):
    def test_all_basic_game_outcomes(self):
        orders = permutations(range(1, 6))
        outcomes = Counter(
            game_logic.process_game_result(first, second)
            for first, second in product(orders, repeat=2)
        )
        # 雙方各有 120 種出牌順序，勝率各為 11/30，和局率為 4/15。
        self.assertEqual(outcomes, {
            "Player 1 wins": 5280,
            "Player 2 wins": 5280,
            "It's a tie": 3840,
        })


if __name__ == '__main__':
    unittest.main()
