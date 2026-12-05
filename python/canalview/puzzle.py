"""Puzzle: constraint propagation (clue bounds, 2x2, connectivity), exact search, text/json."""
from __future__ import annotations

import json
from typing import Dict, List, Optional

from .reasoning import Reasoning
from .rules import UNK, SH, WH, SearchLimit


class Puzzle(Reasoning):
    def __init__(self, rows: int, cols: int, clues: Dict[int, int]):
        self.rows, self.cols, self.n = rows, cols, rows * cols
        self.clues = dict(clues)
        R, C = rows, cols
        self.nbrs: List[List[int]] = []
        for i in range(self.n):
            r, c = divmod(i, C)
            nb = []
            if r > 0:
                nb.append(i - C)
            if r < R - 1:
                nb.append(i + C)
            if c > 0:
                nb.append(i - 1)
            if c < C - 1:
                nb.append(i + 1)
            self.nbrs.append(nb)
        self.windows = [(r * C + c, r * C + c + 1, (r + 1) * C + c, (r + 1) * C + c + 1)
                        for r in range(R - 1) for c in range(C - 1)]
        self._clue_data = []
        for i, n in self.clues.items():
            r0, c0 = divmod(i, C)
            rays = []
            for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                ray = []
                r, c = r0 + dr, c0 + dc
                while 0 <= r < R and 0 <= c < C:
                    ray.append(r * C + c)
                    r += dr
                    c += dc
                if ray:
                    rays.append(tuple(ray))
            self._clue_data.append((i, n, tuple(rays)))

    # -- construction helpers ------------------------------------------------ #
    def without(self, cell: int) -> "Puzzle":
        clues = dict(self.clues)
        del clues[cell]
        return Puzzle(self.rows, self.cols, clues)

    def initial_state(self) -> bytearray:
        st = bytearray(self.n)
        for i in self.clues:
            st[i] = WH
        return st

    # -- propagation -------------------------------------------------------- #
    def propagate(self, st: bytearray) -> bool:
        """Run all deductions to a fixpoint. Returns False on contradiction."""
        while True:
            if not self._local(st):
                return False
            ch = self._connectivity(st)
            if ch < 0:
                return False
            if ch == 0:
                return True

    def _local(self, st: bytearray) -> bool:
        windows, clue_data = self.windows, self._clue_data
        while True:
            changed = False
            for a, b, c, d in windows:
                s = (st[a] == SH) + (st[b] == SH) + (st[c] == SH) + (st[d] == SH)
                if s == 4:
                    return False
                if s == 3:
                    for x in (a, b, c, d):
                        if st[x] == UNK:
                            st[x] = WH
                            changed = True
            for _, n, rays in clue_data:
                mns, mxs = [], []
                for ray in rays:
                    mn = 0
                    for x in ray:
                        if st[x] == SH:
                            mn += 1
                        else:
                            break
                    mx = 0
                    for x in ray:
                        if st[x] != WH:
                            mx += 1
                        else:
                            break
                    mns.append(mn)
                    mxs.append(mx)
                tmn, tmx = sum(mns), sum(mxs)
                if tmn > n or tmx < n:
                    return False
                for k, ray in enumerate(rays):
                    lo = max(mns[k], n - (tmx - mxs[k]))
                    hi = min(mxs[k], n - (tmn - mns[k]))
                    if lo > hi:
                        return False
                    for j in range(mns[k], lo):
                        if st[ray[j]] == UNK:
                            st[ray[j]] = SH
                            changed = True
                    if lo == hi and hi < len(ray) and st[ray[hi]] == UNK:
                        st[ray[hi]] = WH
                        changed = True
            if not changed:
                return True

    def _connectivity(self, st: bytearray) -> int:
        """-1 contradiction, 0 no change, 1 changed."""
        n = self.n
        if st.count(WH) == n:
            return -1                      # canal must be non-empty
        S = st.count(SH)
        if S == 0:
            return 0
        nbrs = self.nbrs
        root = st.index(SH)
        disc = [-1] * n
        low = [0] * n
        sub = [0] * n
        parent = [-1] * n
        ptr = [0] * n
        sep_total = [0] * n
        sep_groups = [0] * n
        disc[root] = low[root] = 0
        sub[root] = 1
        timer = 1
        stack = [root]
        while stack:
            v = stack[-1]
            nb = nbrs[v]
            p = ptr[v]
            if p < len(nb):
                ptr[v] = p + 1
                w = nb[p]
                if st[w] == WH:
                    continue
                if disc[w] == -1:
                    parent[w] = v
                    disc[w] = low[w] = timer
                    timer += 1
                    sub[w] = 1 if st[w] == SH else 0
                    stack.append(w)
                elif w != parent[v] and disc[w] < low[v]:
                    low[v] = disc[w]
            else:
                stack.pop()
                pv = parent[v]
                if pv != -1:
                    if low[v] < low[pv]:
                        low[pv] = low[v]
                    sub[pv] += sub[v]
                    if low[v] >= disc[pv]:
                        sep_total[pv] += sub[v]
                        if sub[v] > 0:
                            sep_groups[pv] += 1
        if sub[root] != S:
            return -1                      # a shaded cell is cut off from the rest
        changed = 0
        for v in range(n):
            if st[v] != UNK:
                continue
            if disc[v] == -1:              # unreachable from the canal -> can't be shaded
                st[v] = WH
                changed = 1
            elif sep_groups[v] + (1 if S - sep_total[v] > 0 else 0) >= 2:
                st[v] = SH                 # articulation point between shaded cells
                changed = 1
        return changed

    # -- exact search ------------------------------------------------------- #
    def solutions(self, limit: int = 2, prefer: Optional[bytes] = None,
                  node_limit: Optional[int] = None, deviate: bool = True,
                  assume: Optional[Dict[int, int]] = None,
                  start: Optional[bytearray] = None) -> List[bytes]:
        """Up to `limit` solutions via DFS+propagation.
        prefer   reference solution that steers value order: with deviate=True each
                 branch tries the DEVIATING value first (finds a second solution fast);
                 with deviate=False it tries the reference value first (finds solutions
                 CLOSE to the reference).
        assume   {cell: value} forced before searching.
        start    partially solved state to continue from (default: just the clues)."""
        out: List[bytes] = []
        nodes = [0]
        nbrs = self.nbrs

        def rec(st: bytearray):
            if len(out) >= limit:
                return
            nodes[0] += 1
            if node_limit is not None and nodes[0] > node_limit:
                raise SearchLimit()
            if not self.propagate(st):
                return
            best, best_score = -1, -1
            for i in range(self.n):
                if st[i] == UNK:
                    sc = 0
                    for w in nbrs[i]:
                        sc += 2 if st[w] == SH else (1 if st[w] == WH else 0)
                    if sc > best_score:
                        best, best_score = i, sc
            if best < 0:
                out.append(bytes(st))
                return
            order = (SH, WH)
            if prefer is not None:
                p = prefer[best]
                order = (3 - p, p) if deviate else (p, 3 - p)
            for v in order:
                t = bytearray(st)
                t[best] = v
                rec(t)
                if len(out) >= limit:
                    return

        st0 = bytearray(start) if start is not None else self.initial_state()
        for i, v in (assume or {}).items():
            if st0[i] not in (UNK, v):
                return []
            st0[i] = v
        rec(st0)
        return out

    def is_unique(self, reference: Optional[bytes] = None, node_limit=None) -> bool:
        return len(self.solutions(2, prefer=reference, node_limit=node_limit)) == 1

    # -- text / json -------------------------------------------------------- #
    def render(self, solution: Optional[bytes] = None) -> str:
        w = max([len(str(v)) for v in self.clues.values()] + [1])
        lines = []
        for r in range(self.rows):
            toks = []
            for c in range(self.cols):
                i = r * self.cols + c
                if i in self.clues:
                    t = str(self.clues[i])
                elif solution is not None and solution[i] == SH:
                    t = "#"
                else:
                    t = "."
                toks.append(t.rjust(w))
            lines.append(" ".join(toks))
        return "\n".join(lines)

    @staticmethod
    def parse(text: str) -> "Puzzle":
        rows = [ln.split() for ln in text.strip().splitlines() if ln.strip()]
        R, C = len(rows), len(rows[0])
        if any(len(r) != C for r in rows):
            raise ValueError("ragged puzzle text")
        clues = {}
        for r, row in enumerate(rows):
            for c, tok in enumerate(row):
                if tok.isdigit():
                    clues[r * C + c] = int(tok)
        return Puzzle(R, C, clues)

    def to_z3_constants(self) -> str:
        """Clues in the `CONSTANTS` format of canal_view_z3/solve.py: keys are
        (x, y) = (column, row), values are the clue numbers."""
        lines = [f"WIDTH, HEIGHT = {self.cols}, {self.rows}", "CONSTANTS = {"]
        for i, v in sorted(self.clues.items(), key=lambda kv: (kv[0] // self.cols, kv[0] % self.cols)):
            lines.append(f"    ({i % self.cols}, {i // self.cols}): {v},")
        lines.append("}")
        return "\n".join(lines)

    def to_json(self) -> str:
        return json.dumps({"rows": self.rows, "cols": self.cols,
                           "clues": [[i // self.cols, i % self.cols, v]
                                     for i, v in sorted(self.clues.items())]})
