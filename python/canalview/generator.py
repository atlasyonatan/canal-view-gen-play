"""Generation: random canal -> clue every unshaded cell -> greedy clue deletion."""
from __future__ import annotations

import random
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

from .naming import puzzle_name
from .puzzle import Puzzle
from .reasoning import Grade
from .rules import UNK, SH, WH, run_total, ambiguous_cells, fits_window


def random_canal(rows: int, cols: int, rng: random.Random,
                 fill=(0.38, 0.52), loop_prob: float = 0.15, snake: float = 0.6) -> bytearray:
    """Random connected, 2x2-free shaded set (1=shaded, 2=unshaded).
    fill      target fraction of shaded cells (range)
    loop_prob chance a cell touching 2+ shaded neighbours may be added (creates loops)
    snake     chance to extend from the most recently added cell (long meanders)"""
    n = rows * cols
    C = cols
    windows_of: List[List[Tuple[int, int, int]]] = [[] for _ in range(n)]
    for r in range(rows - 1):
        for c in range(cols - 1):
            w = (r * C + c, r * C + c + 1, (r + 1) * C + c, (r + 1) * C + c + 1)
            for x in w:
                windows_of[x].append(tuple(y for y in w if y != x))
    probe = Puzzle(rows, cols, {})
    nbrs = probe.nbrs
    target = max(3, round(rng.uniform(*fill) * n))
    sh = bytearray([WH]) * n
    start = rng.randrange(n)
    sh[start] = SH
    last, count = start, 1
    while count < target:
        cands = []
        for i in range(n):
            if sh[i] == SH:
                continue
            k = sum(1 for w in nbrs[i] if sh[w] == SH)
            if k == 0:
                continue
            if k > 1 and rng.random() >= loop_prob:
                continue
            if any(all(sh[y] == SH for y in others) for others in windows_of[i]):
                continue
            cands.append(i)
        if not cands:
            break
        near = [i for i in cands if i in nbrs[last]]
        pool = near if (near and rng.random() < snake) else cands
        last = rng.choice(pool)
        sh[last] = SH
        count += 1
    return sh


def _bits(mask: int):
    while mask:
        low = mask & -mask
        yield low.bit_length() - 1
        mask ^= low


def min_hitting_set(sets: List[int], rng: random.Random, node_limit: int = 200000):
    """Smallest bitmask hitting every set in `sets` (branch & bound).
    Returns (mask, proven_optimal)."""
    sets = sorted(set(sets), key=lambda m: bin(m).count("1"))
    kept: List[int] = []
    for m in sets:                       # drop supersets: hitting the subset hits them too
        if not any(k & m == k for k in kept):
            kept.append(m)
    if not kept:
        return 0, True
    # greedy upper bound
    chosen, rem = 0, kept
    while rem:
        cnt: Dict[int, int] = {}
        for m in rem:
            for e in _bits(m):
                cnt[e] = cnt.get(e, 0) + 1
        e = max(cnt, key=cnt.get)
        chosen |= 1 << e
        rem = [m for m in rem if not (m >> e) & 1]
    best = [chosen, bin(chosen).count("1")]
    nodes = [0]
    exhausted = [False]

    def lower_bound(rem, forbidden):
        used, k = 0, 0
        for m in sorted((x & ~forbidden for x in rem), key=lambda x: bin(x).count("1")):
            if m & used == 0:
                used |= m
                k += 1
        return k

    def rec(chosen, size, rem, forbidden):
        if exhausted[0]:
            return
        nodes[0] += 1
        if nodes[0] > node_limit:
            exhausted[0] = True
            return
        if not rem:
            if size < best[1]:
                best[0], best[1] = chosen, size
            return
        if size + lower_bound(rem, forbidden) >= best[1]:
            return
        pick = min(rem, key=lambda m: bin(m & ~forbidden).count("1"))
        avail = pick & ~forbidden
        if avail == 0:
            return
        elems = list(_bits(avail))
        rng.shuffle(elems)
        f = forbidden
        for e in elems:
            bit = 1 << e
            rec(chosen | bit, size + 1, [m for m in rem if not m & bit], f)
            f |= bit

    rec(0, 0, kept, 0)
    return best[0], not exhausted[0]


def minimum_clue_set(rows: int, cols: int, sol: bytes, rng: random.Random,
                     batch: int = 40, node_limit: int = 200000):
    """Exact MINIMUM number of clues (for the given solution) that make it unique.
    Implicit hitting set: a clue set is sufficient iff it 'kills' every alternative
    canal T (a clue kills T if the cell is shaded in T or sees a different total).
    Alternatives are found lazily with the exact solver, then a minimum hitting set
    over the kill-sets found so far is recomputed until no alternative survives.
    Returns ({cell: value}, proven_optimal)."""
    n = rows * cols
    white = [i for i in range(n) if sol[i] == WH]
    value = {i: run_total(rows, cols, sol, i) for i in white}
    if not Puzzle(rows, cols, value).is_unique(sol):
        raise ValueError("even clueing every unshaded cell is not unique for this canal")
    wmask = sum(1 << i for i in white)
    constraints: List[int] = []
    proven = True
    while True:
        mask, ok = min_hitting_set(constraints, rng, node_limit)
        proven = proven and ok
        X = {i: value[i] for i in _bits(mask)}
        puzzle = Puzzle(rows, cols, X)
        order = [c for c in range(n) if c not in X]
        rng.shuffle(order)
        flipped = set()
        new = 0
        for c in order:
            if c in flipped:
                continue
            alts = puzzle.solutions(1, prefer=sol, deviate=False, assume={c: 3 - sol[c]})
            if not alts:
                continue
            T = alts[0]
            kill = 0
            for w in white:
                if T[w] == SH or run_total(rows, cols, T, w) != value[w]:
                    kill |= 1 << w
            assert kill & wmask and not (kill & mask), "inconsistent alternative"
            constraints.append(kill)
            flipped.update(i for i in range(n) if T[i] != sol[i])
            new += 1
            if new >= batch:
                break
        if new == 0:
            return X, proven


def clue_interest(rows: int, cols: int, cell: int, value: int) -> float:
    """How 'consequential' a clue is to a human solver (heuristic, from player feedback):
    1s and big numbers have wide effects from little information, edge and corner clues are
    tight, while small numbers like 2 leave too many possibilities."""
    r, c = divmod(cell, cols)
    s = {0: 0.3, 1: 1.5, 2: 0.0, 3: 0.4}.get(value, min(2.4, 1.2 + 0.2 * (value - 4)))
    on_r, on_c = r in (0, rows - 1), c in (0, cols - 1)
    return s + (1.0 if on_r and on_c else 0.6 if on_r or on_c else 0.0)


def saturated_clues(puzzle: "Puzzle") -> List[int]:
    """Clues whose number equals the most their four rays can possibly hold (rays end at the edge
    or at another clue). Such a clue forces every ray cell shaded before any reasoning: a giveaway."""
    bad = []
    for i, n, rays in puzzle._clue_data:
        mx = 0
        for ray in rays:
            for x in ray:
                if x in puzzle.clues:
                    break
                mx += 1
        if n >= mx:
            bad.append(i)
    return bad


def open_share(puzzle: "Puzzle") -> float:
    """Fraction of the free cells that pure deduction (no guessing) leaves undecided."""
    free = [i for i in range(puzzle.n) if i not in puzzle.clues]
    st = puzzle.closure(0)
    return 1.0 if st is None or not free else sum(1 for i in free if st[i] == UNK) / len(free)


def clue_profile(puzzle: "Puzzle") -> str:
    vals = sorted(puzzle.clues.values())
    big = sum(v >= 4 for v in vals); ones = vals.count(1); small = sum(v in (2, 3) for v in vals)
    edge = sum(1 for i in puzzle.clues if i // puzzle.cols in (0, puzzle.rows - 1) or i % puzzle.cols in (0, puzzle.cols - 1))
    return f"clue values {vals} | big(>=4) {big}, ones {ones}, twos/threes {small}, on edge {edge}"


@dataclass
class Generated:
    puzzle: Puzzle
    solution: bytes                 # the canal the puzzle was built from
    grade: Grade
    attempts: int
    solutions: List[bytes] = field(default_factory=list)   # ALL solutions (1 if unique)
    seed: int = 0                   # the seed actually used (drawn at random if none was given)
    name: str = ""                  # human-readable fingerprint of all settings (see naming.py)


def _exact_ok(p: Puzzle, reference: bytes, max_solutions: int, max_diff: int,
              window: int = 0) -> bool:
    """Exact check: at most max_solutions solutions, agreeing everywhere except on at most
    max_diff cells that fit in one window x window square."""
    sols = p.solutions(max_solutions + 1, prefer=reference)
    if not 1 <= len(sols) <= max_solutions:
        return False
    amb = ambiguous_cells(sols) if len(sols) > 1 else []
    return len(amb) <= max_diff and fits_window(amb, p.cols, window)


def _acceptable(p: Puzzle, max_depth: Optional[int], reference: bytes,
                max_solutions: int = 1, max_diff: int = 0, window: int = 0) -> bool:
    if max_depth is None:
        return _exact_ok(p, reference, max_solutions, max_diff, window)
    return p.solves(max_depth, max_solutions, max_diff, window)


def generate(rows: int, cols: int, *, seed=None, max_depth: Optional[int] = 1,
             min_depth: int = 0, max_spots: Optional[int] = None, minimum: bool = False,
             min_mean_yield: Optional[float] = None, interest_bias: float = 0.0,
             avoid_saturated: bool = False, min_open: float = 0.0,
             max_solutions: int = 1, max_diff: Optional[int] = None,
             ambiguity_window: Optional[int] = None,
             fill=(0.38, 0.52), loop_prob: float = 0.15,
             snake: float = 0.6, max_attempts: int = 100) -> Generated:
    """Generate a puzzle (uniquely solvable unless max_solutions > 1).
    max_depth  largest guess depth the solver may need (None = any, just unique)
    min_depth  puzzle must NOT be solvable with fewer nested assumptions than this
               (min_depth=1 guarantees at least one 'clever guess' is required).
    max_spots  "clever spot" knob: at the hardest logical step, at most this many
               (cell, assumption) probes may succeed. 1-3 = the good guess is hard to
               find; large = many cells work. Implies at least one guess is required.
    minimum    use the exact MINIMUM number of clues for the canal (implicit hitting
               set) instead of a merely irredundant set. Only with max_depth=None: the
               fewest clues usually need deeper guessing than a small cap allows.
    avoid_saturated  reject puzzles containing a clue that forces all its cells at the start.
    min_open   reject puzzles where pure deduction leaves fewer than this fraction of the free
               cells undecided (0.5 = at least half of the board must still be open: a "tight
               opening", no giveaway).
    interest_bias  0..1: prefer keeping consequential clues (1s, big numbers, edges) by trying to
               delete boring ones first. 0 = random deletion order (the old behaviour).
    min_mean_yield  guesses must pay off: on average each refuting guess must settle at
               least this many cells immediately (see Grade.mean_yield). Implies min_depth >= 1.
    max_solutions  tolerate up to this many solutions (1 = strictly unique).
    max_diff   with max_solutions > 1: all solutions must agree except on at most this
               many cells ("very similar solutions"). Default 3 when max_solutions > 1.
               Depth-limited logic must reduce the puzzle to exactly that ambiguity.
    ambiguity_window  the ambiguous cells must all fit inside one W x W square, so the
               non-uniqueness is one local fork, not scattered over the board. Default 4
               when max_solutions > 1; 0 = anywhere.
    """
    if max_depth is not None and min_depth > max_depth:
        raise ValueError("min_depth > max_depth")
    if minimum and max_depth is not None:
        raise ValueError("minimum=True requires max_depth=None")
    if max_solutions < 1:
        raise ValueError("max_solutions must be >= 1")
    if max_diff is None:
        max_diff = 3 if max_solutions > 1 else 0
    if ambiguity_window is None:
        ambiguity_window = 4 if max_solutions > 1 else 0
    if ambiguity_window < 0:
        raise ValueError("ambiguity_window must be >= 0")
    if max_solutions > 1 and minimum:
        raise ValueError("minimum=True requires max_solutions=1")
    if max_spots is not None or min_mean_yield is not None:
        min_depth = max(min_depth, 1)
    if seed is None:                    # draw one, so the puzzle (and its name) can be reproduced
        seed = random.SystemRandom().randrange(2 ** 32)
    name = puzzle_name(rows, cols, seed=seed, max_depth=max_depth, min_depth=min_depth,
                       max_spots=max_spots, minimum=minimum, min_mean_yield=min_mean_yield,
                       interest_bias=interest_bias, avoid_saturated=avoid_saturated,
                       min_open=min_open, max_solutions=max_solutions, max_diff=max_diff,
                       ambiguity_window=ambiguity_window, fill_lo=fill[0], fill_hi=fill[1],
                       loop_prob=loop_prob, snake=snake)
    rng = random.Random(seed)
    for attempt in range(1, max_attempts + 1):
        sol = random_canal(rows, cols, rng, fill, loop_prob, snake)
        white = [i for i in range(rows * cols) if sol[i] == WH]
        if len(white) < 2:
            continue
        clues = {i: run_total(rows, cols, sol, i) for i in white}
        puzzle = Puzzle(rows, cols, clues)          # all unshaded cells clued
        if not _exact_ok(puzzle, bytes(sol), max_solutions, max_diff, ambiguity_window):
            # Not always unique! A cell whose whole row AND column are shaded is seen by
            # no clue, so it could be unshaded without changing any number. Skip canal.
            continue
        if minimum:
            clues, _exact = minimum_clue_set(rows, cols, bytes(sol), rng)
            puzzle = Puzzle(rows, cols, clues)
        else:
            if interest_bias > 0:
                key = {i: interest_bias * clue_interest(rows, cols, i, clues[i])
                          + (1 - interest_bias) * 3 * rng.random() for i in white}
                white.sort(key=key.get)              # boring clues are offered for deletion first
            else:
                rng.shuffle(white)
            for i in white:                          # greedy minimisation
                trial = puzzle.without(i)
                if _acceptable(trial, max_depth, bytes(sol), max_solutions, max_diff,
                               ambiguity_window):
                    puzzle = trial
        if avoid_saturated and saturated_clues(puzzle):
            continue                                 # a clue that gives the game away
        if min_open > 0 and open_share(puzzle) < min_open:
            continue                                 # too much given by plain deduction
        if min_depth > 0 and puzzle.solves(min_depth - 1, max_solutions, max_diff, ambiguity_window):
            continue                                 # too easy -> new canal
        cap = max_depth if max_depth is not None else max(min_depth, 2)
        grade = puzzle.grade(cap, allow_unknown=max_diff if max_solutions > 1 else 0)
        if max_spots is not None and (not grade.solved or grade.hardest_spots is None
                                      or grade.hardest_spots > max_spots):
            continue                                 # good guess spot not rare enough
        if min_mean_yield is not None and (grade.mean_yield is None or grade.mean_yield < min_mean_yield):
            continue                                 # refutations unlock too little
        if max_solutions == 1:
            all_sols = [bytes(sol)]
        else:
            st = puzzle.closure(cap) if max_depth is not None else None
            all_sols = puzzle.solutions(max_solutions + 1, prefer=bytes(sol), start=st)
        return Generated(puzzle, bytes(sol), grade, attempt, all_sols, seed, name)
    raise RuntimeError("no puzzle met the constraints; relax min_depth/max_depth or fill")
