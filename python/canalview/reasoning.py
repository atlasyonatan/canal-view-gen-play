"""Depth-limited logical reasoning (guess depth), solvability test and grader."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import List, Optional, Tuple

from .rules import SH, WH, UNK, ambiguous_cells, fits_window


@dataclass
class Grade:
    solved: bool
    depth: int                                   # deepest assumption nesting needed
    steps: List[Tuple[int, int]] = field(default_factory=list)  # (depth, #spots)
    unknown_left: int = 0        # cells logic could not decide (the ambiguity, if allowed)
    # For every guess step, the "yield" of each working (refuting) guess: how many cells the
    # refutation decides on the spot (the forced cell plus what propagation then settles).
    yields: List[List[int]] = field(default_factory=list)

    @property
    def mean_yield(self) -> Optional[float]:
        """Average cells unlocked per refuting guess over the whole solve (None if no guesses)."""
        ys = [y for step in self.yields for y in step]
        return sum(ys) / len(ys) if ys else None

    @property
    def max_yield(self) -> Optional[int]:
        ys = [y for step in self.yields for y in step]
        return max(ys) if ys else None

    @property
    def probe_steps(self) -> int:
        return len(self.steps)

    @property
    def hardest_spots(self) -> Optional[int]:
        """At the deepest level used: the fewest 'good guess spots' available at any
        step (smaller = the clever spot is harder to find). None if depth == 0."""
        if self.depth == 0:
            return None
        return min(n for d, n in self.steps if d == self.depth)


class Reasoning:
    """Mixin for Puzzle: needs self.n, self.cols, self.propagate, self.solutions, self.initial_state."""

    # -- depth-limited logical reasoning ------------------------------------ #
    def reason(self, st: bytearray, depth: int) -> bool:
        """Deduce as much as possible using at most `depth` nested assumptions.
        Mutates st. Returns False iff a contradiction is derived."""
        if not self.propagate(st):
            return False
        if depth == 0:
            return True
        while True:
            if st.count(UNK) == 0:
                return True
            if depth > 1 and not self.reason(st, depth - 1):
                return False
            progress = False
            for i in range(self.n):
                if st[i] != UNK:
                    continue
                for v in (SH, WH):
                    t = bytearray(st)
                    t[i] = v
                    if not self.reason(t, depth - 1):
                        st[i] = 3 - v
                        if not self.propagate(st):
                            return False
                        progress = True
                        break
            if not progress:
                return True

    def closure(self, max_depth: int) -> Optional[bytearray]:
        """State after all deductions with <= max_depth nested assumptions
        (None if a contradiction is derived)."""
        st = self.initial_state()
        return st if self.reason(st, max_depth) else None

    def solves(self, max_depth: int, max_solutions: int = 1, max_diff: int = 0,
               window: int = 0) -> bool:
        """True iff logic with <= `max_depth` nested assumptions solves the puzzle, up to a
        tolerated ambiguity: the cells logic leaves undecided must be EXACTLY the cells on
        which the (at most `max_solutions`) solutions differ, there may be at most
        `max_diff` of them, and they must fit in one `window` x `window` square
        (window 0 = anywhere). Defaults (1, 0, 0) = fully solvable by logic, which also
        PROVES uniqueness."""
        st = self.closure(max_depth)
        if st is None:
            return False
        undecided = [i for i in range(self.n) if st[i] == UNK]
        if not undecided:
            return True
        if len(undecided) > max_diff or max_solutions < 2:
            return False
        if not fits_window(undecided, self.cols, window):
            return False
        sols = self.solutions(max_solutions + 1, start=st)
        if not 2 <= len(sols) <= max_solutions:
            return False
        # every undecided cell must be genuinely ambiguous; otherwise logic would still
        # have to guess deeper than max_depth to decide it.
        return ambiguous_cells(sols) == undecided

    def grade(self, max_depth: int = 3, allow_unknown: int = 0) -> Grade:
        """Solve step by step, always using the shallowest reasoning that makes
        progress, and record which depths were needed. `solved` means at most
        `allow_unknown` cells are left undecided (for puzzles with a tolerated ambiguity)."""
        st = self.initial_state()
        if not self.propagate(st):
            return Grade(False, 0)
        steps: List[Tuple[int, int]] = []
        yields: List[List[int]] = []
        while st.count(UNK):
            found = None
            for d in range(1, max_depth + 1):
                succ = []
                for i in range(self.n):
                    if st[i] != UNK:
                        continue
                    for v in (SH, WH):
                        t = bytearray(st)
                        t[i] = v
                        if not self.reason(t, d - 1):
                            succ.append((i, 3 - v))
                if succ:
                    found = (d, succ)
                    break
            if not found:
                break
            d, succ = found
            ys = []
            for i, v in succ:                       # yield of each refutation, measured alone
                t = bytearray(st); t[i] = v
                self.propagate(t)
                ys.append(st.count(UNK) - t.count(UNK))
            yields.append(ys)
            for i, v in succ:
                if st[i] == UNK:
                    st[i] = v
                elif st[i] != v:
                    return Grade(False, d, steps, yields=yields)
            if not self.propagate(st):
                return Grade(False, d, steps, yields=yields)
            steps.append((d, len(succ)))
        depth = max((d for d, _ in steps), default=0)
        left = st.count(UNK)
        return Grade(left <= allow_unknown, depth, steps, left, yields)
