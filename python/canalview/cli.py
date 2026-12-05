"""Command line: `generate` and `solve`."""
from __future__ import annotations

import argparse
import json
import sys

from .generator import generate, clue_profile
from .puzzle import Puzzle
from .rules import ambiguous_cells, ambiguity_box


def main(argv=None):
    ap = argparse.ArgumentParser(description="Canal View generator / solver")
    sub = ap.add_subparsers(dest="cmd", required=True)
    g = sub.add_parser("generate", help="generate a puzzle")
    g.add_argument("--rows", type=int, default=8)
    g.add_argument("--cols", type=int, default=8)
    g.add_argument("--seed", type=int, default=None)
    g.add_argument("--max-depth", default="1",
                   help="max guess depth (integer) or 'any' for just-unique")
    g.add_argument("--min-depth", type=int, default=0,
                   help="require at least this many nested guesses")
    g.add_argument("--max-spots", type=int, default=None,
                   help="at the hardest step at most N (cell,assumption) probes work; "
                        "small N = the clever guess is rare/hard to spot")
    g.add_argument("--fill-min", type=float, default=0.38)
    g.add_argument("--fill-max", type=float, default=0.52)
    g.add_argument("--loops", type=float, default=0.15)
    g.add_argument("--snake", type=float, default=0.6)
    g.add_argument("--solution", action="store_true", help="also print the solution")
    g.add_argument("--min-yield", type=float, default=None, metavar="Y",
                   help="average cells a refuting guess must settle immediately (e.g. 3.0)")
    g.add_argument("--interest-bias", type=float, default=0.0, metavar="B",
                   help="0..1: prefer keeping 1s, big numbers and edge clues (default 0 = random)")
    g.add_argument("--avoid-saturated", action="store_true",
                   help="reject puzzles with a clue that forces all of its cells at the start")
    g.add_argument("--min-open", type=float, default=0.0, metavar="F",
                   help="at least this fraction of free cells must stay undecided after pure deduction")
    g.add_argument("--max-solutions", type=int, default=1,
                   help="tolerate up to N solutions (default 1 = strictly unique)")
    g.add_argument("--max-diff", type=int, default=None,
                   help="with --max-solutions>1: solutions may differ only within this many "
                        "cells (default 3)")
    g.add_argument("--ambiguity-window", type=int, default=None, metavar="W",
                   help="with --max-solutions>1: the ambiguous cells must fit in one WxW "
                        "square (default 4; 0 = anywhere)")
    g.add_argument("--minimum", action="store_true",
                   help="exact minimum clue count (needs --max-depth any)")
    g.add_argument("--json", action="store_true")
    g.add_argument("--constants", action="store_true",
                   help="print clues as a CONSTANTS dict for canal_view_z3/solve.py")
    s = sub.add_parser("solve", help="solve a puzzle read from stdin (text format)")
    s.add_argument("--limit", type=int, default=2, help="max number of solutions to find")
    s.add_argument("--grade", type=int, default=None, metavar="DEPTH",
                   help="also report the logical difficulty (guess depth up to DEPTH)")
    a = ap.parse_args(argv)

    if a.cmd == "generate":
        md = None if a.max_depth == "any" else int(a.max_depth)
        gen = generate(a.rows, a.cols, seed=a.seed, max_depth=md, min_depth=a.min_depth,
                       max_spots=a.max_spots, minimum=a.minimum, min_mean_yield=a.min_yield,
                       interest_bias=a.interest_bias, avoid_saturated=a.avoid_saturated, min_open=a.min_open,
                       max_solutions=a.max_solutions, max_diff=a.max_diff,
                       ambiguity_window=a.ambiguity_window, fill=(a.fill_min, a.fill_max), loop_prob=a.loops, snake=a.snake)
        if a.json:
            d = json.loads(gen.puzzle.to_json())
            d.update(name=gen.name, seed=gen.seed)
            print(json.dumps(d))
        else:
            print(gen.puzzle.to_z3_constants() if a.constants else gen.puzzle.render())
        gr = gen.grade
        multi = len(gen.solutions) > 1
        amb = ambiguous_cells(gen.solutions)
        box = ""
        if amb:
            h, w = ambiguity_box(amb, gen.puzzle.cols)
            box = f", within a {h}x{w} box"
        print(f"\nname: {gen.name}   seed: {gen.seed}", file=sys.stderr)
        print(clue_profile(gen.puzzle), file=sys.stderr)
        print(f"clues: {len(gen.puzzle.clues)}/{gen.puzzle.n}   "
              f"guess depth needed: {gr.depth}"
              + ("" if gr.solved else " (beyond graded depth)")
              + f"   probe steps: {gr.probe_steps}"
              + (f"   rarest good spot: {gr.hardest_spots}" if gr.hardest_spots else "")
              + (f"   mean yield per refutation: {gr.mean_yield:.1f} (max {gr.max_yield})" if gr.mean_yield is not None else "")
              + f"   attempts: {gen.attempts}"
              + (f"   solutions: {len(gen.solutions)} (differ in {len(amb)} cells{box})"
                 if multi else ""), file=sys.stderr)
        if a.solution:
            for k, sol in enumerate(gen.solutions, 1):
                print(f"\nsolution {k}:\n" + gen.puzzle.render(sol) if multi
                      else "\nsolution:\n" + gen.puzzle.render(sol))
    else:
        p = Puzzle.parse(sys.stdin.read())
        sols = p.solutions(a.limit)
        if not sols:
            print("no solution")
        for k, sol in enumerate(sols, 1):
            print(f"solution {k}:\n{p.render(sol)}\n")
        print("unique" if len(sols) == 1 else f"{len(sols)} solutions found", file=sys.stderr)
        if a.grade is not None and sols:
            amb = ambiguous_cells(sols)
            box = "" if not amb else " (within a %dx%d box)" % ambiguity_box(amb, p.cols)
            gr = p.grade(a.grade, allow_unknown=len(amb))
            print(f"clues: {len(p.clues)}/{p.n}   guess depth needed: {gr.depth}"
                  + ("" if gr.solved else f" (not reduced to the ambiguity within depth {a.grade})")
                  + f"   probe steps: {gr.probe_steps}   undecided by logic: {gr.unknown_left}"
                  + f"   ambiguous cells: {len(amb)}{box}", file=sys.stderr)
