import sys, json, random, hashlib, time
import os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'python'))
from canalview import generate, puzzle_name
ref = {}
# --- RNG streams
rng_cases = []
for seed in (0, 1, 5, 47, 171, 208, 2**31, 2**32 - 1, 2**32, 2**40 + 7):
    r = random.Random(seed)
    c = {'seed': seed}
    c['random'] = [r.random() for _ in range(6)]
    c['below'] = [r.randrange(n) for n in (1, 2, 3, 7, 10, 100, 144, 1000, 65536, 100000) for _ in range(2)]
    xs = list(range(12)); r.shuffle(xs); c['shuffle'] = xs
    c['choice'] = [r.choice(list(range(50, 90))) for _ in range(5)]
    c['uniform'] = [r.uniform(0.5, 0.6) for _ in range(3)]
    c['round'] = [round(r.uniform(0.5, 0.6) * 100) for _ in range(3)]
    c['after'] = [r.random() for _ in range(700)][-3:]       # past one MT reload
    rng_cases.append(c)
ref['rng'] = rng_cases
# --- sha256
rr = random.Random(1); sha = []
for L in list(range(0, 140)) + [255, 256, 1000]:
    b = bytes(rr.randrange(256) for _ in range(L)); sha.append([b.hex(), hashlib.sha256(b).hexdigest()])
ref['sha'] = sha
# --- generation battery
battery = [
 dict(rows=6, cols=6, seed=3, max_depth=1),
 dict(rows=7, cols=7, seed=4, max_depth=2, min_depth=1, interest_bias=0.5, fill=(0.4, 0.5), avoid_saturated=True),
 dict(rows=6, cols=6, seed=9, max_depth=None),
 dict(rows=6, cols=7, seed=12, max_depth=1, min_depth=1, interest_bias=0.7, fill=(0.5, 0.6), avoid_saturated=True, min_open=0.5),
 dict(rows=8, cols=8, seed=171, max_depth=2, min_depth=1, interest_bias=0.8, fill=(0.5, 0.6), avoid_saturated=True, min_open=0.5),
 dict(rows=8, cols=8, seed=7, max_depth=1, interest_bias=0.3, min_open=0.5),
 dict(rows=10, cols=10, seed=208, max_depth=1, min_depth=1, interest_bias=0.7, fill=(0.5, 0.6), avoid_saturated=True, min_open=0.7),
 dict(rows=10, cols=10, seed=47, max_depth=1, min_depth=1, interest_bias=0.7, fill=(0.5, 0.6)),
 dict(rows=12, cols=12, seed=131, max_depth=1, min_depth=1, interest_bias=0.3, fill=(0.45, 0.55), avoid_saturated=True, min_open=0.6),
 dict(rows=9, cols=9, seed=2**32 + 5, max_depth=1, min_depth=1, interest_bias=0.7, fill=(0.5, 0.6), avoid_saturated=True, min_open=0.6),
]
gens = []
for kw in battery:
    t = time.time()
    try:
        g = generate(**kw)
        ys = [y for st in g.grade.yields for y in st]
        gens.append(dict(kw=kw, ok=True, name=g.name, seed=g.seed, text=g.puzzle.render(), solution=list(g.solution),
                         attempts=g.attempts, depth=g.grade.depth, probe=g.grade.probe_steps,
                         mean=(sum(ys)/len(ys) if ys else None), secs=round(time.time()-t, 1)))
    except RuntimeError:
        gens.append(dict(kw=kw, ok=False))
    print(kw['rows'], kw['cols'], kw['seed'], 'py %.1fs' % (time.time()-t), file=sys.stderr)
ref['gens'] = gens
# names without generating
names = []
for kw in battery + [dict(rows=10, cols=10, seed=1, max_depth=None, min_depth=0, interest_bias=0.0)]:
    kw = dict(kw)
    fill = kw.pop('fill', (0.38, 0.52))
    names.append(dict(kw=dict(kw, fill=list(fill)), name=puzzle_name(
        kw['rows'], kw['cols'], seed=kw['seed'], max_depth=kw.get('max_depth', 1), min_depth=kw.get('min_depth', 0),
        max_spots=None, minimum=False, min_mean_yield=None, interest_bias=kw.get('interest_bias', 0.0),
        avoid_saturated=kw.get('avoid_saturated', False), min_open=kw.get('min_open', 0.0), max_solutions=1, max_diff=0,
        ambiguity_window=0, fill_lo=fill[0], fill_hi=fill[1], loop_prob=0.15, snake=0.6)))
ref['names'] = names
json.dump(ref, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ref.json'), 'w'))
print('ok', file=sys.stderr)
