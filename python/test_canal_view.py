"""Tests: every claim is cross-checked against exhaustive brute force on small boards."""
import random
import unittest
from functools import lru_cache

import itertools
from unittest import mock

import canalview.generator as canal_view_generate
from canal_view import (saturated_clues, open_share, clue_interest, Puzzle, generate, random_canal, run_total, verify,
                        minimum_clue_set, ambiguous_cells, ambiguity_box, fits_window,
                        SH, WH, UNK)


@lru_cache(maxsize=None)
def all_canals(R, C):
    """Every valid shaded set of an RxC board, by exhaustive enumeration."""
    n = R * C
    win = []
    for r in range(R - 1):
        for c in range(C - 1):
            i = r * C + c
            win.append((1 << i) | (1 << (i + 1)) | (1 << (i + C)) | (1 << (i + C + 1)))
    out = []
    for m in range(1, 1 << n):
        if any(m & w == w for w in win):
            continue
        start = (m & -m).bit_length() - 1
        seen = 1 << start
        stack = [start]
        while stack:
            i = stack.pop()
            r, c = divmod(i, C)
            for rr, cc in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
                if 0 <= rr < R and 0 <= cc < C:
                    j = rr * C + cc
                    if (m >> j) & 1 and not (seen >> j) & 1:
                        seen |= 1 << j
                        stack.append(j)
        if seen == m:
            out.append(bytes(SH if (m >> i) & 1 else WH for i in range(n)))
    return out


def brute_solutions(puzzle):
    return [s for s in all_canals(puzzle.rows, puzzle.cols)
            if all(s[i] == WH for i in puzzle.clues)
            and all(run_total(puzzle.rows, puzzle.cols, s, i) == v
                    for i, v in puzzle.clues.items())]


def random_puzzle(R, C, rng, density):
    canals = all_canals(R, C)
    sol = rng.choice(canals)
    white = [i for i in range(R * C) if sol[i] == WH]
    clues = {i: run_total(R, C, sol, i) for i in white if rng.random() < density}
    return Puzzle(R, C, clues), sol


class TestRules(unittest.TestCase):
    def test_verify_matches_enumeration(self):
        # `verify` (independent checker) must accept exactly the enumerated canals + clues
        rng = random.Random(1)
        for _ in range(30):
            p, _ = random_puzzle(4, 4, rng, 0.4)
            ok = {s for s in all_canals(4, 4) if verify(p, s)}
            self.assertEqual(ok, set(brute_solutions(p)))

    def test_enumeration_counts_sane(self):
        self.assertEqual(len(all_canals(1, 3)), 6)   # 1x3: non-empty connected subsets: 3+2+1


class TestSolverVsBruteForce(unittest.TestCase):
    def test_solution_counts(self):
        rng = random.Random(2)
        for (R, C) in [(3, 3), (3, 4), (4, 4), (3, 5), (4, 5)]:
            for density in (0.0, 0.15, 0.3, 0.6, 1.0):
                for _ in range(6):
                    p, _ = random_puzzle(R, C, rng, density)
                    brute = set(brute_solutions(p))
                    found = p.solutions(limit=10 ** 6)
                    self.assertEqual(set(found), brute, (R, C, p.clues))
                    self.assertEqual(len(found), len(set(found)))

    def test_unique_flag_and_deviation_ordering(self):
        rng = random.Random(3)
        for _ in range(60):
            p, sol = random_puzzle(4, 5, rng, rng.choice([0.2, 0.4, 0.7]))
            b = brute_solutions(p)
            self.assertEqual(p.is_unique(sol), len(b) == 1)


class TestPropagationSound(unittest.TestCase):
    """Property test: reveal a random subset of a true solution; propagation must never
    contradict it nor set a cell to a value differing from that solution -- as long as
    the solution is the ONLY completion consistent with the reveal+clues is not needed:
    deductions must hold in ALL solutions of the partial puzzle, so they must hold in
    the true one."""

    def test_propagate_sound(self):
        rng = random.Random(4)
        for (R, C) in [(4, 4), (4, 5), (3, 6)]:
            for _ in range(150):
                p, sol = random_puzzle(R, C, rng, rng.choice([0.2, 0.5, 0.9]))
                st = p.initial_state()
                for i in range(R * C):
                    if st[i] == UNK and rng.random() < rng.choice([0.0, 0.2, 0.5]):
                        st[i] = sol[i]
                self.assertTrue(p.propagate(st))
                for i in range(R * C):
                    if st[i] != UNK:
                        self.assertEqual(st[i], sol[i])

    def test_reason_sound_and_solves_implies_unique(self):
        rng = random.Random(5)
        for _ in range(120):
            p, sol = random_puzzle(4, 5, rng, rng.choice([0.15, 0.3, 0.5]))
            for d in (0, 1, 2):
                st = p.initial_state()
                self.assertTrue(p.reason(st, d))
                for i in range(p.n):
                    if st[i] != UNK:
                        self.assertEqual(st[i], sol[i])
                if p.solves(d):
                    self.assertEqual(len(brute_solutions(p)), 1)

    def test_depth_monotone(self):
        rng = random.Random(6)
        for _ in range(60):
            p, _ = random_puzzle(4, 5, rng, 0.3)
            res = [p.solves(d) for d in (0, 1, 2)]
            self.assertEqual(res, sorted(res))      # False... then True...


def brute_min_size(R, C, S):
    """Smallest clue subset (clue values taken from S) with exactly one solution, found by
    pure enumeration over subsets -- the idea of the Z3 'puzzleFromBoard' branch."""
    white = [i for i in range(R * C) if S[i] == WH]
    vals = {i: run_total(R, C, S, i) for i in white}
    kills = set()
    for T in all_canals(R, C):
        if T == S:
            continue
        k = 0
        for j, w in enumerate(white):
            if T[w] == SH or run_total(R, C, T, w) != vals[w]:
                k |= 1 << j
        kills.add(k)
    for size in range(len(white) + 1):
        for comb in itertools.combinations(range(len(white)), size):
            m = sum(1 << j for j in comb)
            if all(k & m for k in kills):
                return size


def all_clue_puzzle(R, C, S):
    return Puzzle(R, C, {i: run_total(R, C, S, i) for i in range(R * C) if S[i] == WH})


class TestMinimumClues(unittest.TestCase):
    def test_minimum_matches_exhaustive_subset_search(self):
        rng = random.Random(11)
        checked = 0
        for (R, C, reps) in [(3, 4, 30), (4, 4, 40), (4, 5, 10)]:
            canals = all_canals(R, C)
            for _ in range(reps):
                S = rng.choice(canals)
                if len(brute_solutions(all_clue_puzzle(R, C, S))) != 1:
                    continue                      # see test_invisible_cell below
                X, proven = minimum_clue_set(R, C, S, random.Random(rng.random()))
                self.assertTrue(proven)
                self.assertEqual(brute_solutions(Puzzle(R, C, X)), [S])
                self.assertEqual(len(X), brute_min_size(R, C, S))
                checked += 1
        self.assertGreater(checked, 40)

    def test_generate_minimum_never_worse_than_greedy(self):
        for seed in range(3):
            a = generate(6, 6, seed=seed, max_depth=None, minimum=True)
            b = generate(6, 6, seed=seed, max_depth=None)
            if a.solution == b.solution:
                self.assertLessEqual(len(a.puzzle.clues), len(b.puzzle.clues))
            self.assertEqual(a.puzzle.solutions(2), [a.solution])

    def test_minimum_requires_unbounded_depth(self):
        with self.assertRaises(ValueError):
            generate(5, 5, max_depth=1, minimum=True)


HEMPULI_12x12 = """
. . 5 . . . . . . . 5 .
4 . . . . . 1 . . . . .
. . . . 1 . 3 . 2 . . .
. . . 1 . . . . . . . .
. 2 . . . . . . . . 2 .
. . . . 4 . . . . . 3 .
. 6 . . . . . 3 . . . .
. 4 . . . . . . . . 1 .
. . . . . . . . 3 . . .
. . . 4 . 1 . 2 . . . .
. . . . . 1 . . . . . 2
. 0 . . . . . . . 3 . .
"""


class TestHempuliReferencePuzzle(unittest.TestCase):
    """A hard 12x12 puzzle from the wild that is NOT unique: 3 solutions, two of them one
    cell apart. Used as a calibration/regression fixture for the relaxed-uniqueness mode."""

    @classmethod
    def setUpClass(cls):
        cls.p = Puzzle.parse(HEMPULI_12x12)
        cls.sols = cls.p.solutions(10)

    def test_exhaustive_solutions(self):
        self.assertEqual(len(self.sols), 3)
        self.assertTrue(all(verify(self.p, s) for s in self.sols))
        diffs = sorted(sum(a != b for a, b in zip(x, y))
                       for i, x in enumerate(self.sols) for y in self.sols[i + 1:])
        self.assertEqual(diffs, [1, 4, 5])

    def test_ambiguity_is_one_local_fork_in_the_top_left(self):
        amb = ambiguous_cells(self.sols)
        self.assertEqual(sorted((i // 12, i % 12) for i in amb),
                         [(0, 0), (1, 2), (1, 3), (2, 2), (3, 0)])
        self.assertEqual(ambiguity_box(amb, 12), (4, 4))

    def test_needs_guess_depth_two(self):
        self.assertFalse(self.p.solves(1, 3, 5))
        self.assertTrue(self.p.solves(2, 3, 5))
        self.assertFalse(self.p.solves(2, 1, 0))          # strict uniqueness fails
        self.assertFalse(self.p.solves(2, 2, 5))          # needs room for 3 solutions
        self.assertTrue(self.p.solves(2, 3, 5, 4))        # ambiguity fits a 4x4 window
        self.assertFalse(self.p.solves(2, 3, 5, 3))       # ... but not a 3x3 one
        g = self.p.grade(2, allow_unknown=5)
        self.assertTrue(g.solved)
        self.assertEqual((g.depth, g.unknown_left), (2, 5))


def brute_amb(sols):
    return ambiguous_cells(sols) if len(sols) > 1 else []


class TestRelaxedUniqueness(unittest.TestCase):
    def test_fits_window(self):
        self.assertTrue(fits_window([0, 13, 26], 12, 3))      # (0,0),(1,1),(2,2)
        self.assertFalse(fits_window([0, 39], 12, 3))         # (0,0),(3,3): 4 wide
        self.assertTrue(fits_window([0, 39], 12, 4))
        self.assertTrue(fits_window([0, 143], 12, 0))         # 0 = anywhere

    def test_solves_relaxed_is_sound_vs_bruteforce(self):
        """If solves(d, K, D, W) holds then, per exhaustive enumeration: <= K solutions,
        they differ in <= D cells inside a WxW box, and logic left exactly those undecided."""
        rng = random.Random(21)
        hits = multi = 0
        for _ in range(300):
            p, _ = random_puzzle(4, 5, rng, rng.choice([0.1, 0.2, 0.3]))
            sols = brute_solutions(p)
            amb = brute_amb(sols)
            for d in (0, 1, 2):
                for K, D, W in ((2, 2, 0), (3, 4, 3), (4, 6, 2), (3, 5, 4)):
                    if p.solves(d, K, D, W):
                        hits += 1
                        self.assertLessEqual(len(sols), K)
                        self.assertLessEqual(len(amb), D)
                        self.assertTrue(fits_window(amb, p.cols, W))
                        st = p.closure(d)
                        self.assertEqual([i for i in range(p.n) if st[i] == UNK], amb)
                        multi += len(sols) > 1
        self.assertGreater(hits, 50)
        self.assertGreater(multi, 5)

    def test_undecided_cells_must_all_be_truly_ambiguous(self):
        """Regression for a gap in the first relaxed version: logic may leave a cell
        undecided that is FORCED in every solution (it just can't deduce it within the
        depth cap). Such puzzles must not count as solvable within that depth."""
        rng = random.Random(33)
        seen = 0
        for _ in range(600):
            p, _ = random_puzzle(4, 5, rng, rng.choice([0.1, 0.2, 0.3]))
            sols = brute_solutions(p)
            st = p.closure(0)
            undecided = [i for i in range(p.n) if st[i] == UNK]
            if len(sols) >= 2 and undecided and set(brute_amb(sols)) < set(undecided) \
                    and len(undecided) <= 12:
                seen += 1
                self.assertFalse(p.solves(0, len(sols), len(undecided), 0))
        self.assertGreater(seen, 5)

    def test_generate_relaxed_local(self):
        found_multi = 0
        for seed in range(6):
            gen = generate(7, 7, seed=seed, max_depth=1, max_solutions=3, max_diff=4,
                           ambiguity_window=3)
            p = gen.puzzle
            sols = p.solutions(10)
            self.assertIn(gen.solution, sols)
            self.assertLessEqual(len(sols), 3)
            self.assertEqual(set(sols), set(gen.solutions))
            amb = brute_amb(sols)
            self.assertLessEqual(len(amb), 4)
            self.assertTrue(fits_window(amb, 7, 3))              # the ambiguity is LOCAL
            self.assertTrue(p.solves(1, 3, 4, 3))
            for i in p.clues:                                    # minimality
                self.assertFalse(p.without(i).solves(1, 3, 4, 3))
            found_multi += len(sols) > 1
        self.assertGreater(found_multi, 0)        # relaxation actually gets used

    def test_window_knob_binds(self):
        """With a tight window every generated ambiguity is inside it; and the default
        (4) applies whenever max_solutions > 1."""
        for seed in range(8):
            g = generate(7, 7, seed=seed, max_depth=1, max_solutions=4, max_diff=8,
                         ambiguity_window=2)
            self.assertTrue(fits_window(brute_amb(g.puzzle.solutions(10)), 7, 2))
            d = generate(7, 7, seed=seed, max_depth=1, max_solutions=4, max_diff=8)
            self.assertTrue(fits_window(brute_amb(d.puzzle.solutions(10)), 7, 4))

    def test_generate_relaxed_exact_mode(self):
        used = 0
        for seed in range(10):
            gen = generate(6, 6, seed=seed, max_depth=None, max_solutions=2, max_diff=1,
                           ambiguity_window=2)
            sols = gen.puzzle.solutions(5)
            self.assertIn(gen.solution, sols)
            self.assertLessEqual(len(sols), 2)
            self.assertLessEqual(len(brute_amb(sols)), 1)
            used += len(sols) > 1
            for i in gen.puzzle.clues:                         # minimality w.r.t. criterion
                s2 = gen.puzzle.without(i).solutions(3)
                ok = (len(s2) <= 2 and len(brute_amb(s2)) <= 1)
                self.assertFalse(ok)
        self.assertGreater(used, 0)

    def test_exact_mode_max_diff_binds_without_window(self):
        # window off (0) so ONLY max_diff limits how many cells may be ambiguous
        used = 0
        for seed in range(12):
            gen = generate(6, 6, seed=seed, max_depth=None, max_solutions=3, max_diff=1,
                           ambiguity_window=0)
            sols = gen.puzzle.solutions(10)
            self.assertLessEqual(len(brute_amb(sols)), 1)
            used += len(sols) > 1
        self.assertGreater(used, 0)

    def test_exact_mode_window_binds(self):
        for seed in range(10):
            gen = generate(6, 6, seed=seed, max_depth=None, max_solutions=3, max_diff=6,
                           ambiguity_window=2)
            self.assertTrue(fits_window(brute_amb(gen.puzzle.solutions(10)), 6, 2))

    def test_min_depth_applies_to_the_relaxed_criterion(self):
        # min_depth=1: even allowing the tolerated ambiguity, pure deduction (depth 0)
        # must NOT be enough.
        for seed in range(8):
            gen = generate(7, 7, seed=seed, max_depth=1, min_depth=1,
                           max_solutions=3, max_diff=3)
            self.assertFalse(gen.puzzle.solves(0, 3, 3, 4))
            self.assertTrue(gen.puzzle.solves(1, 3, 3, 4))
            self.assertGreaterEqual(gen.grade.depth, 1)

    def test_relaxed_never_needs_more_clues_than_strict(self):
        for seed in range(4):
            a = generate(7, 7, seed=seed, max_depth=1)
            b = generate(7, 7, seed=seed, max_depth=1, max_solutions=3, max_diff=3)
            if a.solution == b.solution:
                self.assertLessEqual(len(b.puzzle.clues), len(a.puzzle.clues))

    def test_minimum_rejects_relaxed(self):
        with self.assertRaises(ValueError):
            generate(5, 5, max_depth=None, minimum=True, max_solutions=2)
        with self.assertRaises(ValueError):
            generate(5, 5, ambiguity_window=-1)


class TestInterestBias(unittest.TestCase):
    def test_interest_scoring(self):
        self.assertGreater(clue_interest(7, 7, 24, 1), clue_interest(7, 7, 24, 2))     # a 1 beats a 2
        self.assertGreater(clue_interest(7, 7, 24, 5), clue_interest(7, 7, 24, 3))     # big beats small
        self.assertGreater(clue_interest(7, 7, 0, 2), clue_interest(7, 7, 24, 2))      # corner beats centre

    def test_bias_enriches_consequential_clues_and_keeps_validity(self):
        def mean_interest(bias):
            tot = n = 0
            for seed in range(8):
                g = generate(7, 7, seed=seed, max_depth=1, interest_bias=bias)
                self.assertEqual(g.puzzle.solutions(2), [g.solution])              # still unique
                tot += sum(clue_interest(7, 7, i, v) for i, v in g.puzzle.clues.items()); n += len(g.puzzle.clues)
            return tot / n
        self.assertGreater(mean_interest(1.0), mean_interest(0.0))


class TestQualityFilters(unittest.TestCase):
    def test_saturated_detection(self):
        # the 8 in the bottom row of a 6x6 whose rays can hold exactly 8 cells is saturated
        p = Puzzle.parse(". 1 5 . . .\n. . . . 3 .\n3 . . . . 1\n. 4 . . . .\n. . . . . .\n. . . . 8 .")
        self.assertEqual(saturated_clues(p), [5 * 6 + 4])
        q = Puzzle.parse(". . . .\n. 2 . .\n. . . .\n. . . .")
        self.assertEqual(saturated_clues(q), [])

    def test_filters_are_enforced(self):
        for seed in range(6):
            g = generate(8, 8, seed=seed, max_depth=1, interest_bias=1.0, avoid_saturated=True, min_open=0.5)
            self.assertEqual(saturated_clues(g.puzzle), [])
            self.assertGreaterEqual(open_share(g.puzzle), 0.5)
            self.assertEqual(g.puzzle.solutions(2), [g.solution])

    def test_open_share_matches_definition(self):
        p = Puzzle.parse(". . . . .\n. 3 . . 1\n. . . 5 .\n. . . . .\n0 . 4 . .")
        free = [i for i in range(25) if i not in p.clues]; st = p.closure(0)
        self.assertAlmostEqual(open_share(p), sum(1 for i in free if st[i] == UNK) / len(free))


class TestInvisibleCellRegression(unittest.TestCase):
    """A cell whose whole row AND column are shaded is seen by no clue, so clueing every
    unshaded cell does NOT always give a unique puzzle. The generator must skip such
    canals instead of returning a puzzle with two solutions."""
    BAD = bytes([SH, SH, SH, SH,
                 SH, WH, SH, WH,
                 SH, SH, SH, WH,
                 SH, WH, WH, WH])

    def test_all_clue_puzzle_is_not_unique(self):
        p = all_clue_puzzle(4, 4, self.BAD)
        self.assertTrue(verify(p, self.BAD))
        self.assertEqual(len(p.solutions(10)), 2)
        self.assertEqual(len(brute_solutions(p)), 2)
        with self.assertRaises(ValueError):
            minimum_clue_set(4, 4, self.BAD, random.Random(0))

    def test_generate_skips_such_canals(self):
        real = canal_view_generate.random_canal
        calls = []

        def fake(*a, **k):
            calls.append(1)
            return bytearray(self.BAD) if len(calls) == 1 else real(*a, **k)

        for md in (0, 1, None):
            calls.clear()
            with mock.patch.object(canal_view_generate, "random_canal", fake):
                gen = generate(4, 4, seed=1, max_depth=md)
            self.assertGreaterEqual(gen.attempts, 2)
            self.assertEqual(gen.puzzle.solutions(2), [gen.solution])


class TestGenerator(unittest.TestCase):
    def check(self, gen, max_depth, min_depth):
        p = gen.puzzle
        self.assertTrue(verify(p, gen.solution))
        sols = p.solutions(2)
        self.assertEqual(sols, [gen.solution])                   # unique
        if max_depth is not None:
            self.assertTrue(p.solves(max_depth))
            self.assertLessEqual(gen.grade.depth, max_depth)
        if min_depth > 0:
            self.assertFalse(p.solves(min_depth - 1))
        for i in p.clues:                                        # minimality
            q = p.without(i)
            if max_depth is None:
                self.assertFalse(q.is_unique(gen.solution))
            else:
                self.assertFalse(q.solves(max_depth))

    def test_small_boards_vs_bruteforce(self):
        for seed in range(8):
            for md in (0, 1, None):
                gen = generate(4, 5, seed=seed, max_depth=md)
                self.assertEqual(brute_solutions(gen.puzzle), [gen.solution])
                self.check(gen, md, 0)

    def test_generic_sizes(self):
        for (R, C, md, mn) in [(5, 5, 0, 0), (6, 6, 1, 0), (6, 7, 1, 1), (7, 5, None, 0),
                               (8, 8, 1, 1)]:
            gen = generate(R, C, seed=R * 10 + C, max_depth=md, min_depth=mn)
            self.check(gen, md, mn)

    def test_max_spots_knob(self):
        for seed in range(4):
            gen = generate(7, 7, seed=seed, max_depth=1, max_spots=2)
            self.check(gen, 1, 1)
            self.assertTrue(gen.grade.solved)
            self.assertLessEqual(gen.grade.hardest_spots, 2)
            self.assertGreaterEqual(gen.grade.depth, 1)

    def test_canal_generator_valid(self):
        rng = random.Random(7)
        for _ in range(100):
            R, C = rng.randint(2, 9), rng.randint(2, 9)
            sol = random_canal(R, C, rng)
            self.assertTrue(verify(Puzzle(R, C, {}), sol))

    def test_z3_constants_export(self):
        gen = generate(6, 5, seed=2, max_depth=1)
        ns = {}
        exec(gen.puzzle.to_z3_constants(), ns)
        self.assertEqual((ns["WIDTH"], ns["HEIGHT"]), (5, 6))
        back = {y * 5 + x: v for (x, y), v in ns["CONSTANTS"].items()}
        self.assertEqual(back, gen.puzzle.clues)

    def test_text_roundtrip(self):
        gen = generate(6, 6, seed=1, max_depth=1)
        q = Puzzle.parse(gen.puzzle.render())
        self.assertEqual(q.clues, gen.puzzle.clues)


class TestNaming(unittest.TestCase):
    """Croc-style puzzle names: a fingerprint of every setting that shapes the puzzle."""
    BASE = dict(seed=5, max_depth=1, min_depth=1, interest_bias=0.7, fill_lo=0.5, fill_hi=0.6,
                avoid_saturated=True, min_open=0.7, max_spots=None, minimum=False, min_mean_yield=None,
                max_solutions=1, max_diff=0, ambiguity_window=0, loop_prob=0.15, snake=0.6)

    def test_wordlist(self):
        from canalview.naming import WORDS
        self.assertEqual(len(WORDS), 256)
        self.assertEqual(len(set(WORDS)), 256)
        self.assertTrue(all(w.isalpha() and w.islower() for w in WORDS))

    def test_format_and_determinism(self):
        from canalview import puzzle_name
        import re
        a = puzzle_name(10, 12, **self.BASE)
        self.assertEqual(a, puzzle_name(10, 12, **self.BASE))
        self.assertRegex(a, r"^10x12-[a-z]+-[a-z]+-[a-z]+$")

    def test_every_setting_changes_the_name(self):
        from canalview import puzzle_name
        base = puzzle_name(10, 10, **self.BASE)
        changed = dict(seed=6, max_depth=2, min_depth=0, interest_bias=0.71, fill_lo=0.49, fill_hi=0.61,
                       avoid_saturated=False, min_open=0.6, max_spots=2, minimum=True, min_mean_yield=3.0,
                       max_solutions=2, max_diff=1, ambiguity_window=3, loop_prob=0.2, snake=0.5)
        seen = {base}
        for k, v in changed.items():
            n = puzzle_name(10, 10, **{**self.BASE, k: v})
            self.assertNotIn(n, seen, k)       # differs from the base and from every other variant
            seen.add(n)
        self.assertNotEqual(puzzle_name(9, 10, **self.BASE)[5:], base[5:])
        self.assertNotEqual(puzzle_name(10, 9, **self.BASE)[5:], base[5:])

    def test_generate_reports_name_and_seed(self):
        g = generate(6, 6, seed=3, max_depth=1)
        self.assertEqual(g.seed, 3)
        self.assertRegex(g.name, r"^6x6-[a-z]+-[a-z]+-[a-z]+$")
        same = generate(6, 6, seed=3, max_depth=1)
        self.assertEqual(same.name, g.name)
        self.assertEqual(same.puzzle.clues, g.puzzle.clues)
        self.assertNotEqual(generate(6, 6, seed=3, max_depth=2).name, g.name)
        self.assertNotEqual(generate(6, 6, seed=4, max_depth=1).name, g.name)

    def test_defaults_and_explicit_defaults_share_a_name(self):
        a = generate(5, 5, seed=2, max_depth=1)
        b = generate(5, 5, seed=2, max_depth=1, max_diff=0, ambiguity_window=0, min_depth=0)
        self.assertEqual(a.name, b.name)

    def test_no_seed_draws_one_and_it_reproduces_the_puzzle(self):
        g = generate(6, 6, max_depth=1)
        self.assertIsInstance(g.seed, int)
        again = generate(6, 6, seed=g.seed, max_depth=1)
        self.assertEqual(again.name, g.name)
        self.assertEqual(again.puzzle.clues, g.puzzle.clues)

    def test_cli_json_carries_name_and_seed_and_board_stays_clean(self):
        import io, json as _json
        from contextlib import redirect_stdout, redirect_stderr
        from canalview.cli import main
        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            main(["generate", "--rows", "5", "--cols", "5", "--seed", "9", "--max-depth", "1", "--json"])
        d = _json.loads(out.getvalue())
        self.assertEqual(d["seed"], 9)
        self.assertIn(d["name"], err.getvalue())
        out2 = io.StringIO()
        with redirect_stdout(out2), redirect_stderr(io.StringIO()):
            main(["generate", "--rows", "5", "--cols", "5", "--seed", "9", "--max-depth", "1"])
        Puzzle.parse(out2.getvalue())          # plain board only: no name line in stdout


if __name__ == "__main__":
    unittest.main(verbosity=2)
