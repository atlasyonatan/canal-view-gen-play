"""Writes golden.json: reference data produced by the ORIGINAL PYTHON implementation.

The JS engine (src/engine.js) must reproduce all of it exactly (test/goldentest.js).
The Python implementation was removed from main; it lives at the git tag `python-final`.
To regenerate (only ever needed if the golden data should deliberately change):
    git checkout python-final -- python
    python3 test/fixtures/make_golden.py
    git rm -rf --cached python && rm -rf python
"""
import hashlib, json, os, random, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'python'))
from canalview import generate, puzzle_name, open_share, saturated_clues

def rng_case(seed):
    r = random.Random(seed); c = {'seed': seed}
    c['random'] = [r.random() for _ in range(6)]
    c['below'] = [r.randrange(n) for n in (1, 2, 3, 7, 10, 100, 144, 1000, 65536, 100000) for _ in range(2)]
    xs = list(range(12)); r.shuffle(xs); c['shuffle'] = xs
    c['choice'] = [r.choice(list(range(50, 90))) for _ in range(5)]
    c['uniform'] = [r.uniform(0.5, 0.6) for _ in range(3)]
    c['round'] = [round(r.uniform(0.5, 0.6) * 100) for _ in range(3)]
    c['after'] = [r.random() for _ in range(700)][-3:]          # past one Mersenne Twister reload
    return c

# (rows, cols, seed, max_depth, min_depth, interest_bias, fill_min, fill_max, avoid_saturated, min_open)
D = (0.38, 0.52)
PUZZLES = [
 (10, 10, 47, 1, 1, 0.7, 0.5, 0.6, False, 0.0),   # "C", the legendary one
 (10, 10, 208, 1, 1, 0.7, 0.5, 0.6, True, 0.7),   # 10x10 template recipe
 (10, 10, 101, 1, 1, 0.7, 0.5, 0.6, False, 0.0),  # played: giveaway puzzle
 (12, 12, 83, 1, 1, 0.3, 0.45, 0.55, True, 0.6),  # "D2"
 (12, 12, 131, 1, 1, 0.3, 0.45, 0.55, True, 0.6),
 (8, 8, 71, 2, 1, 0.8, 0.5, 0.6, True, 0.5),      # "B2"
 (8, 8, 171, 2, 1, 0.8, 0.5, 0.6, True, 0.5),
 (5, 5, 1, 0, 0, 0.0, *D, False, 0.0),
 (5, 5, 2, 1, 0, 0.0, *D, False, 0.0),
 (6, 6, 3, 1, 0, 0.0, *D, False, 0.0),
 (6, 6, 9, None, 0, 0.0, *D, False, 0.0),
 (6, 7, 12, 1, 1, 0.7, 0.5, 0.6, True, 0.5),
 (7, 7, 4, 2, 1, 0.5, 0.4, 0.5, True, 0.0),
 (7, 5, 75, None, 0, 0.0, *D, False, 0.0),
 (4, 5, 5, 0, 0, 0.0, *D, False, 0.0),
 (4, 5, 6, None, 0, 0.0, *D, False, 0.0),
 (8, 8, 7, 1, 0, 0.3, *D, False, 0.5),
 (9, 9, 2**32 + 5, 1, 1, 0.7, 0.5, 0.6, True, 0.6),
 (9, 9, 0, 1, 1, 0.7, 0.5, 0.6, False, 0.0),
 (6, 6, 77, 3, 0, 0.0, *D, False, 0.0),
 (7, 7, 20, 2, 2, 0.5, *D, False, 0.0),
 (10, 10, 300, 1, 0, 1.0, *D, False, 0.0),
 (10, 10, 301, 1, 0, 0.0, *D, False, 0.0),
 (8, 8, 11, 1, 0, 0.0, 0.3, 0.4, False, 0.0),
 (8, 8, 12, 1, 0, 0.0, 0.6, 0.7, False, 0.0),
 (11, 11, 5, 1, 1, 0.6, 0.5, 0.6, True, 0.6),
 (9, 6, 31, 1, 0, 0.5, *D, False, 0.0),
 (6, 9, 32, 1, 0, 0.5, *D, False, 0.0),
 (12, 12, 5, 1, 1, 0.3, 0.45, 0.55, True, 0.6),
 (5, 8, 2**40 + 7, 1, 0, 0.0, *D, False, 0.0),
 (14, 14, 1, 1, 1, 0.5, 0.45, 0.55, True, 0.6),
]

def settings(row):
    r, c, seed, md, mind, ib, flo, fhi, sat, mo = row
    return dict(rows=r, cols=c, seed=seed, max_depth=md, min_depth=mind, interest_bias=ib, fill_min=flo, fill_max=fhi,
                avoid_saturated=sat, min_open=mo, loops=0.15, snake=0.6)

def name_of(s):
    return puzzle_name(s['rows'], s['cols'], seed=s['seed'], max_depth=s['max_depth'], min_depth=s['min_depth'],
                       max_spots=None, minimum=False, min_mean_yield=None, interest_bias=s['interest_bias'],
                       avoid_saturated=s['avoid_saturated'], min_open=s['min_open'], max_solutions=1, max_diff=0,
                       ambiguity_window=0, fill_lo=s['fill_min'], fill_hi=s['fill_max'], loop_prob=s['loops'], snake=s['snake'])

out = {'about': 'Reference data from the original Python implementation (tag python-final). See make_golden.py.'}
out['rng'] = [rng_case(s) for s in (0, 1, 5, 47, 171, 208, 2**31, 2**32 - 1, 2**32, 2**40 + 7)]
rr = random.Random(1); sha = []
for L in (0, 1, 2, 3, 55, 56, 57, 63, 64, 65, 100, 119, 120, 127, 128, 129, 255, 256, 1000):
    b = bytes(rr.randrange(256) for _ in range(L)); sha.append([b.hex(), hashlib.sha256(b).hexdigest()])
out['sha'] = sha
puzzles = []
for row in PUZZLES:
    s = settings(row); t = time.time()
    try:
        g = generate(rows=s['rows'], cols=s['cols'], seed=s['seed'], max_depth=s['max_depth'], min_depth=s['min_depth'],
                     interest_bias=s['interest_bias'], fill=(s['fill_min'], s['fill_max']),
                     avoid_saturated=s['avoid_saturated'], min_open=s['min_open'])
        ys = [y for st in g.grade.yields for y in st]
        assert g.name == name_of(s)
        puzzles.append(dict(settings=s, ok=True, name=g.name, seed=g.seed, attempts=g.attempts, text=g.puzzle.render(),
                            solution=''.join('#' if x == 1 else '.' for x in g.solution), depth=g.grade.depth,
                            probe_steps=g.grade.probe_steps, mean_yield=(sum(ys) / len(ys) if ys else None),
                            open_share=open_share(g.puzzle), saturated=len(saturated_clues(g.puzzle)), clues=len(g.puzzle.clues)))
    except RuntimeError:
        puzzles.append(dict(settings=s, ok=False, name=name_of(s)))
    print('%2dx%-2d seed %-14d %5.1fs %s' % (s['rows'], s['cols'], s['seed'], time.time() - t, 'ok' if puzzles[-1]['ok'] else 'GAVE UP'), file=sys.stderr)
out['puzzles'] = puzzles
# names for settings that are not generated (every knob varied once)
base = settings(PUZZLES[1]); names = []
for k, v in dict(rows=9, cols=11, seed=7, max_depth=None, min_depth=0, interest_bias=0.0, fill_min=0.4, fill_max=0.7,
                 avoid_saturated=False, min_open=0.0, loops=0.2, snake=0.5).items():
    s = dict(base, **{k: v}); names.append(dict(settings=s, name=name_of(s)))
names.append(dict(settings=base, name=name_of(base)))
out['names'] = names
json.dump(out, open(os.path.join(HERE, 'golden.json'), 'w'), indent=None, separators=(',', ':'))
print('written', os.path.getsize(os.path.join(HERE, 'golden.json')), 'bytes', file=sys.stderr)
