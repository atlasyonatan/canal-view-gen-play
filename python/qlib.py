from canal_view import Puzzle, verify, run_total, SH, WH, UNK, ambiguous_cells
class QPuzzle(Puzzle):
    """'?' cells: unshaded, but with no count constraint (a roadblock)."""
    def __init__(self, rows, cols, clues, qcells=()):
        super().__init__(rows, cols, clues); self.q = set(qcells)
    def initial_state(self):
        st = super().initial_state()
        for i in self.q: st[i] = WH
        return st
    @staticmethod
    def parse(text):
        rows = [ln.split() for ln in text.strip().splitlines() if ln.strip()]
        R, C = len(rows), len(rows[0]); clues, q = {}, set()
        for r, row in enumerate(rows):
            for c, tok in enumerate(row):
                if tok.isdigit(): clues[r*C+c] = int(tok)
                elif tok == '?': q.add(r*C+c)
        return QPuzzle(R, C, clues, q)
    def render(self, sol=None):
        w = max(len(str(v)) for v in self.clues.values()); out = []
        for r in range(self.rows):
            toks = []
            for c in range(self.cols):
                i = r*self.cols+c
                t = str(self.clues[i]) if i in self.clues else '?' if i in self.q else ('#' if sol is not None and sol[i]==SH else '.')
                toks.append(t.rjust(w))
            out.append(' '.join(toks))
        return '\n'.join(out)
    def check(self, sol):
        return verify(self, sol) and all(sol[i] == WH for i in self.q)
