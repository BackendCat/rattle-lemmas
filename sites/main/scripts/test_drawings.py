import unittest
from unittest.mock import patch

import drawings


class TruthTable(unittest.TestCase):
    def test_large_table_is_skipped_before_enumeration(self):
        names = " ".join(f"a{i}" for i in range(30))
        statement = f"({names} : Bool) \u2192 a0 \u2261 a0"
        with patch.object(drawings.itertools, "product", side_effect=AssertionError):
            with self.assertRaises(drawings.NoPicture):
                drawings.logic(statement)

    def test_small_table_checks_every_assignment(self):
        with patch.object(drawings, "MAX_CASES", 4):
            drawings.logic("(a b : Bool) \u2192 a || b \u2261 b || a")
            with self.assertRaisesRegex(drawings.NoPicture, "SIDES DIFFER"):
                drawings.logic("(a b : Bool) \u2192 a || b \u2261 true")


if __name__ == "__main__":
    unittest.main()
