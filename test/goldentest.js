// Golden tests: the engine must reproduce, exactly, data recorded from the original Python implementation
// (test/fixtures/golden.json, made by make_golden.py): random streams, SHA-256, names and 31 complete puzzles.
const { assert, CV, T, done, settingsFromParams } = require('./lib.js');
const fs = require('fs'), path = require('path');
const G = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'golden.json'), 'utf8'));
const hex = u => Array.from(u, b => b.toString(16).padStart(2, '0')).join('');

T('Mersenne Twister streams match CPython random.Random (10 seeds, incl. above 2**32, past a state reload)', () => {
  for (const c of G.rng) {
    const r = new CV.PyRandom(c.seed), take = (n, f) => Array.from({ length: n }, f);
    assert.deepStrictEqual(take(6, () => r.random()), c.random, 'random ' + c.seed);
    const below = []; for (const n of [1, 2, 3, 7, 10, 100, 144, 1000, 65536, 100000]) for (let k = 0; k < 2; k++) below.push(r.randbelow(n));
    assert.deepStrictEqual(below, c.below, 'randbelow ' + c.seed);
    const xs = [...Array(12).keys()]; r.shuffle(xs); assert.deepStrictEqual(xs, c.shuffle, 'shuffle ' + c.seed);
    const pool = [...Array(40).keys()].map(i => i + 50); assert.deepStrictEqual(take(5, () => r.choice(pool)), c.choice, 'choice ' + c.seed);
    assert.deepStrictEqual(take(3, () => r.uniform(0.5, 0.6)), c.uniform, 'uniform ' + c.seed);
    const round = x => { const f = Math.floor(x), d = x - f; return d < 0.5 ? f : d > 0.5 ? f + 1 : (f % 2 ? f + 1 : f); };
    assert.deepStrictEqual(take(3, () => round(r.uniform(0.5, 0.6) * 100)), c.round, 'round ' + c.seed);
    assert.deepStrictEqual(take(700, () => r.random()).slice(-3), c.after, 'after reload ' + c.seed);
  }
});
T('SHA-256 matches hashlib on padding-boundary lengths', () => {
  for (const [m, h] of G.sha) assert.strictEqual(hex(CV.sha256(Uint8Array.from(m.match(/../g) || [], x => parseInt(x, 16)))), h, 'length ' + m.length / 2);
});
T('names match for every recorded setting (one knob varied at a time)', () => {
  for (const n of G.names) { const S = settingsFromParams(n.settings); assert.strictEqual(CV.puzzleName(S.rows, S.cols, S), n.name, JSON.stringify(n.settings)); }
});
G.puzzles.forEach(g => {
  const s = g.settings;
  T(`puzzle ${s.rows}x${s.cols} seed ${s.seed} depth ${s.max_depth === null ? 'any' : s.min_depth + '-' + s.max_depth} bias ${s.interest_bias}${s.avoid_saturated ? ' sat' : ''}${s.min_open ? ' open' + s.min_open : ''}: identical to Python`, () => {
    const r = CV.generate(settingsFromParams(s));
    assert.strictEqual(r.name, g.name); assert.strictEqual(r.seed, g.seed);
    assert.strictEqual(r.text, g.text);
    assert.strictEqual(r.solution.map(x => x === 1 ? '#' : '.').join(''), g.solution);
    assert.strictEqual(r.attempts, g.attempts);
    assert.strictEqual(r.clues.length, g.clues);
    assert.strictEqual(r.grade.depth, g.depth); assert.strictEqual(r.grade.probeSteps, g.probe_steps);
    if (g.mean_yield === null) assert.strictEqual(r.grade.meanYield, null); else assert.ok(Math.abs(r.grade.meanYield - g.mean_yield) < 1e-9);
    assert.ok(Math.abs(r.openShare - g.open_share) < 1e-12); assert.strictEqual(r.saturated, g.saturated);
  });
});
done('golden');
