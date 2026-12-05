"""Canal View: generator, solver and difficulty grader (pure Python, no dependencies).

Modules
-------
rules       constants, SearchLimit, run_total, verify (independent rule checker), ambiguity helpers
reasoning   Grade, Reasoning mixin (reason / closure / solves / grade = guess-depth logic)
puzzle      Puzzle: propagation, exact search, render/parse/json/z3
naming      puzzle_name (croc-style name = fingerprint of all settings)
generator   random_canal, minimum_clue_set, clue filters, generate
cli         command line (generate / solve)
"""
import sys

sys.setrecursionlimit(10000)

from .rules import (UNK, SH, WH, SearchLimit, run_total, verify, ambiguous_cells,  # noqa: E402
                    fits_window, ambiguity_box)
from .reasoning import Grade  # noqa: E402
from .puzzle import Puzzle  # noqa: E402
from .naming import puzzle_name  # noqa: E402
from .generator import (random_canal, min_hitting_set, minimum_clue_set, clue_interest,  # noqa: E402
                       saturated_clues, open_share, clue_profile, Generated, generate)
from .cli import main  # noqa: E402
