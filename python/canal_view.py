#!/usr/bin/env python3
"""
Canal View: generator, solver and difficulty grader (pure Python, no dependencies).

Rules
-----
* Shade some empty cells so that all shaded cells form ONE orthogonally connected group.
* Clue cells can't be shaded.
* No 2x2 block may be fully shaded.
* A clue's number = total length of the contiguous shaded runs that start right next
  to the clue and extend in each of the 4 directions (a run stops at an unshaded
  cell, another clue, or the grid edge). The shaded set must be non-empty.

Design
------
* Cell states in a bytearray: UNK=0, SH=1 (shaded), WH=2 (unshaded).
* `Puzzle.propagate` = sound constraint propagation (clue run bounds, 2x2, connectivity
  via articulation points / unreachable cells).
* `Puzzle.reason(st, depth)` = propagation plus proof-by-contradiction probing with up to
  `depth` NESTED assumptions ("guess depth").  depth 0 = pure deduction.
* `Puzzle.solutions` = exact DFS + propagation (used for max_depth=None uniqueness).
* `generate` = build a random canal first, then start from "every unshaded cell is a
  clue" (trivially unique) and greedily delete clues while the puzzle stays solvable
  within the allowed guess depth.  No random puzzle is generated-and-tested for
  uniqueness: uniqueness is maintained by construction (a depth-limited logic solve
  is a proof of uniqueness; for max_depth=None an exact search is used).

This file is a thin entry point; the code lives in the `canalview` package
(rules, reasoning, puzzle, generate, cli). Everything is re-exported here so that
`python canal_view.py generate ...` and `from canal_view import Puzzle, generate, ...` still work.
"""
from canalview import *  # noqa: F401,F403
from canalview import (UNK, SH, WH, SearchLimit, run_total, verify, ambiguous_cells, fits_window,
                       ambiguity_box, Grade, Puzzle, random_canal, min_hitting_set, minimum_clue_set,
                       clue_interest, saturated_clues, open_share, clue_profile, Generated, generate)
from canalview.cli import main as _main

if __name__ == "__main__":
    _main()
