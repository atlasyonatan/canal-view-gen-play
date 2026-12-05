"""Shared constants and the independent reference rules (used by tests and for final verification)."""
from __future__ import annotations

from typing import TYPE_CHECKING, List, Tuple

if TYPE_CHECKING:
    from .puzzle import Puzzle

UNK, SH, WH = 0, 1, 2


class SearchLimit(Exception):
    pass


def run_total(rows: int, cols: int, sol, i: int) -> int:
    """Sum of contiguous shaded runs leaving cell i in the four directions."""
    r0, c0 = divmod(i, cols)
    total = 0
    for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        r, c = r0 + dr, c0 + dc
        while 0 <= r < rows and 0 <= c < cols and sol[r * cols + c] == SH:
            total += 1
            r += dr
            c += dc
    return total


def verify(puzzle: "Puzzle", sol) -> bool:
    """Straight-from-the-rules check of a full assignment (1=shaded, 2=unshaded)."""
    R, C = puzzle.rows, puzzle.cols
    if any(v not in (SH, WH) for v in sol):
        return False
    shaded = [i for i in range(R * C) if sol[i] == SH]
    if not shaded:
        return False
    for i in puzzle.clues:
        if sol[i] == SH:
            return False
    for r in range(R - 1):
        for c in range(C - 1):
            i = r * C + c
            if sol[i] == sol[i + 1] == sol[i + C] == sol[i + C + 1] == SH:
                return False
    for i, n in puzzle.clues.items():
        if run_total(R, C, sol, i) != n:
            return False
    seen = {shaded[0]}
    stack = [shaded[0]]
    while stack:
        i = stack.pop()
        r, c = divmod(i, C)
        for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            rr, cc = r + dr, c + dc
            if 0 <= rr < R and 0 <= cc < C:
                j = rr * C + cc
                if sol[j] == SH and j not in seen:
                    seen.add(j)
                    stack.append(j)
    return len(seen) == len(shaded)


def ambiguous_cells(sols) -> List[int]:
    """Cells on which the given solutions do not all agree."""
    return [i for i in range(len(sols[0])) if len({x[i] for x in sols}) > 1]


def fits_window(cells, cols: int, window: int) -> bool:
    """True iff all cells fit inside one window x window square (window 0 = no limit)."""
    if not window or not cells:
        return True
    rs = [c // cols for c in cells]
    cs = [c % cols for c in cells]
    return max(rs) - min(rs) < window and max(cs) - min(cs) < window


def ambiguity_box(cells, cols: int) -> Tuple[int, int]:
    """(height, width) of the bounding box of the given cells."""
    rs = [c // cols for c in cells]
    cs = [c % cols for c in cells]
    return max(rs) - min(rs) + 1, max(cs) - min(cs) + 1
