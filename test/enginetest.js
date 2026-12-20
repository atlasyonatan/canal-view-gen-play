// Engine tests ported from the original Python suite (every claim cross-checked against exhaustive brute force on small boards).
const L = require('./lib.js'), { assert, CV, SH, WH, UNK, T, done, key, keys, allCanals, bruteSolutions, randomPuzzle, allCluePuzzle, verify } = L;
const fs = require('fs'), path = require('path');
const count = (st, v) => { let k = 0; for (const x of st) if (x === v) k++; return k; };
const pick = (rng, a) => a[rng.randbelow(a.length)];
const sol = r => Uint8Array.from(r.solution);
const gen = (s, deps) => CV.generate(Object.assign({ rows: 6, cols: 6 }, s), deps);

// ---------------------------------------------------------------- rules and solver vs brute force
T('verify (independent checker) accepts exactly the enumerated canals that satisfy the clues', () => {
  const rng = new CV.PyRandom(1);
  for (let k = 0; k < 30; k++) {
    const [p] = randomPuzzle(4, 4, rng, 0.4);
    assert.deepStrictEqual(keys(allCanals(4, 4).filter(s => verify(p, s))), keys(bruteSolutions(p)));
  }
});
T('enumeration sanity: a 1x3 board has 6 non-empty connected shaded sets', () => assert.strictEqual(allCanals(1, 3).length, 6));
T('solver finds exactly the brute-force solutions (5 sizes x 5 densities x 6)', () => {
  const rng = new CV.PyRandom(2);
  for (const [R, C] of [[3, 3], [3, 4], [4, 4], [3, 5], [4, 5]]) for (const d of [0.0, 0.15, 0.3, 0.6, 1.0]) for (let k = 0; k < 6; k++) {
    const [p] = randomPuzzle(R, C, rng, d), found = p.solutions(1e6);
    assert.deepStrictEqual(keys(found), keys(bruteSolutions(p)), `${R}x${C} ${[...p.clues]}`);
    assert.strictEqual(found.length, keys(found).size);
  }
});
T('isUnique agrees with brute force (60 random 4x5 puzzles)', () => {
  const rng = new CV.PyRandom(3);
  for (let k = 0; k < 60; k++) { const [p, s] = randomPuzzle(4, 5, rng, pick(rng, [0.2, 0.4, 0.7])); assert.strictEqual(p.isUnique(s), bruteSolutions(p).length === 1); }
});

// ---------------------------------------------------------------- soundness of propagation and guess-depth reasoning
T('propagation is sound: revealing part of a true solution never contradicts it', () => {
  const rng = new CV.PyRandom(4);
  for (const [R, C] of [[4, 4], [4, 5], [3, 6]]) for (let k = 0; k < 150; k++) {
    const [p, s] = randomPuzzle(R, C, rng, pick(rng, [0.2, 0.5, 0.9])), st = p.initialState();
    for (let i = 0; i < R * C; i++) if (st[i] === UNK && rng.random() < pick(rng, [0.0, 0.2, 0.5])) st[i] = s[i];
    assert.ok(p.propagate(st));
    for (let i = 0; i < R * C; i++) if (st[i] !== UNK) assert.strictEqual(st[i], s[i]);
  }
});
T('reason is sound at depths 0-2, and solves(d) implies a unique solution', () => {
  const rng = new CV.PyRandom(5);
  for (let k = 0; k < 120; k++) {
    const [p, s] = randomPuzzle(4, 5, rng, pick(rng, [0.15, 0.3, 0.5]));
    for (const d of [0, 1, 2]) {
      const st = p.initialState(); assert.ok(p.reason(st, d));
      for (let i = 0; i < p.n; i++) if (st[i] !== UNK) assert.strictEqual(st[i], s[i]);
      if (p.solves(d)) assert.strictEqual(bruteSolutions(p).length, 1);
    }
  }
});
T('solvability is monotone in guess depth (false... then true...)', () => {
  const rng = new CV.PyRandom(6);
  for (let k = 0; k < 60; k++) { const [p] = randomPuzzle(4, 5, rng, 0.3), r = [0, 1, 2].map(d => p.solves(d)); assert.deepStrictEqual(r, [...r].sort()); }
});

// ---------------------------------------------------------------- a hard real puzzle that is NOT unique (calibration fixture)
const hem = CV.Puzzle.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'hempuli-12x12.txt'), 'utf8'));
T('Hempuli 12x12: exactly 3 solutions, all valid, pairwise differences 1, 4, 5', () => {
  const sols = hem.solutions(10); assert.strictEqual(sols.length, 3);
  assert.ok(sols.every(s => verify(hem, s)));
  const diffs = []; for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) diffs.push(sols[i].reduce((a, v, k) => a + (v !== sols[j][k]), 0));
  assert.deepStrictEqual(diffs.sort((a, b) => a - b), [1, 4, 5]);
});
T('Hempuli 12x12: the ambiguity is one local fork; depth 2 reduces the puzzle to exactly it, depth 1 cannot', () => {
  const sols = hem.solutions(10), amb = []; for (let i = 0; i < hem.n; i++) if (new Set(sols.map(s => s[i])).size > 1) amb.push(i);
  assert.deepStrictEqual(amb.map(i => [Math.floor(i / 12), i % 12]), [[0, 0], [1, 2], [1, 3], [2, 2], [3, 0]]);
  const left = st => { const u = []; st.forEach((v, i) => { if (v === UNK) u.push(i); }); return u; };
  assert.deepStrictEqual(left(hem.closure(2)), amb);                    // nothing but the true ambiguity is left
  assert.ok(left(hem.closure(1)).length > amb.length);                  // depth 1 leaves more than the ambiguity
  assert.strictEqual(hem.solves(2), false);                             // strict uniqueness fails
  const g = hem.grade(2, 5); assert.ok(g.solved); assert.deepStrictEqual([g.depth, g.unknownLeft], [2, 5]);
});

// ---------------------------------------------------------------- clue interest, quality filters
T('clue interest: a 1 beats a 2, big beats small, corner beats centre', () => {
  assert.ok(CV.clueInterest(7, 7, 24, 1) > CV.clueInterest(7, 7, 24, 2));
  assert.ok(CV.clueInterest(7, 7, 24, 5) > CV.clueInterest(7, 7, 24, 3));
  assert.ok(CV.clueInterest(7, 7, 0, 2) > CV.clueInterest(7, 7, 24, 2));
});
T('interest bias enriches consequential clues and keeps puzzles unique (7x7, 8 seeds)', () => {
  const mean = bias => { let tot = 0, n = 0;
    for (let seed = 0; seed < 8; seed++) { const g = gen({ rows: 7, cols: 7, seed, maxDepth: 1, interestBias: bias }), p = CV.Puzzle.parse(g.text);
      assert.deepStrictEqual(p.solutions(2).map(key), [key(sol(g))]);
      for (const [i, v] of p.clues) { tot += CV.clueInterest(7, 7, i, v); n++; } }
    return tot / n; };
  assert.ok(mean(1.0) > mean(0.0));
});
T('saturated clue detection', () => {
  const p = CV.Puzzle.parse('. 1 5 . . .\n. . . . 3 .\n3 . . . . 1\n. 4 . . . .\n. . . . . .\n. . . . 8 .');
  assert.deepStrictEqual(CV.saturatedClues(p), [5 * 6 + 4]);
  assert.deepStrictEqual(CV.saturatedClues(CV.Puzzle.parse('. . . .\n. 2 . .\n. . . .\n. . . .')), []);
});
T('giveaway clue: a number with only one open direction is settled by itself (the reported 10x4 board)', () => {
  const p = CV.Puzzle.parse('. . 3 5\n. . . .\n. . . .\n6 . . .\n. . . .\n. . 4 .\n. . . .\n. . 1 .\n. . . .\n. . . .');
  assert.deepStrictEqual(CV.saturatedClues(p), [3]);                                  // the top right 5: number to its left, edges above and right
  assert.deepStrictEqual(CV.saturatedClues(CV.Puzzle.parse('. . . .\n. 1 . .\n. . . .\n. . . .')), []);   // 1 with room all around
  assert.deepStrictEqual(CV.saturatedClues(CV.Puzzle.parse('3 . . .\n. . . .\n. . . .\n. . . .')), []);   // a corner clue has two directions
  assert.deepStrictEqual(CV.saturatedClues(CV.Puzzle.parse('. 2 . .\n. . . .\n. . . .\n. . . .')), []);   // an edge clue has three
  assert.deepStrictEqual(CV.saturatedClues(CV.Puzzle.parse('1 2 . .\n. . . .\n. . . .\n. . . .')), [0]);   // the 1 can only look down; the 2 still looks down and right
  assert.deepStrictEqual(CV.saturatedClues(CV.Puzzle.parse('. . . .\n. 0 . .\n. . . .\n. . . .')), []);   // a 0 with room is not counted (as before)
  // ENGINE_VERSION 3: the four cells around ANOTHER 0 are unshaded from the start, so they end a view. This is the 11 of 10x10-falcon-ferret-eagle:
  // the 0 settles the cells left of the 11 and below it, so the 11 only has 8 cells up and 3 to the right.
  const falcon = CV.Puzzle.parse('. . . 7 . . . . . .\n. . . . . 4 . . . .\n? . . . . 5 . . . .\n. . . . . . . . 7 .\n. . . . . . . 10 . .\n. 6 2 . . 6 . . . 7\n. . . . 8 . . . . .\n7 . . . . . . . 7 .\n. . . . . . 11 . . .\n. . . 3 . 0 . . . .');
  assert.deepStrictEqual(CV.saturatedClues(falcon), [86], 'the 11 is a giveaway; the 0 itself and every other clue are not');
  assert.deepStrictEqual(CV.saturatedClues(CV.Puzzle.parse('. . . . .\n. . . . .\n. . 4 . .\n. . . . .\n. . . . 0')), []);       // a 0 far from the 4 changes nothing
  assert.deepStrictEqual(CV.saturatedClues(CV.Puzzle.parse('. . . 0 .\n. . . . .\n. . . . .\n. . . . .\n. . . . .')), []);       // a lone 0: its own cells never block it
});
T('giveaway clue = exactly one way to split the number over the open directions (all clues of random boards)', () => {
  const ways = (n, L) => { const f = (k, left) => k === L.length ? (left === 0 ? 1 : 0) : Array.from({ length: L[k] + 1 }, (_, a) => f(k + 1, left - a)).reduce((x, y) => x + y, 0); return f(0, n); };
  const rng = new CV.PyRandom(7); let seen = 0, giveaways = 0;
  for (let t = 0; t < 300; t++) {
    const R = 4 + rng.randbelow(4), C = 4 + rng.randbelow(4), clues = new Map();
    for (let i = 0; i < R * C; i++) if (rng.random() < 0.3) clues.set(i, rng.randbelow(7));
    const p = new CV.Puzzle(R, C, clues), bad = new Set(CV.saturatedClues(p));
    for (const { i, n, rays } of p.clueData) {
      const zeroAround = new Set(); for (const [z, v] of clues) if (v === 0 && z !== i) for (const w of p.nbrs[z]) zeroAround.add(w);      // known unshaded: they end a view like a clue
      const L = rays.map(ray => { let k = 0; while (k < ray.length && !clues.has(ray[k]) && !zeroAround.has(ray[k])) k++; return k; });
      if (n > L.reduce((x, y) => x + y, 0)) continue;                     // not a satisfiable clue
      const forced = ways(n, L) === 1 && !(n === 0 && L.some(x => x > 0));
      assert.strictEqual(bad.has(i), forced, `board ${t} clue ${n} at ${i} lengths ${L}`); seen++; if (forced) giveaways++;
    }
  }
  assert.ok(seen > 1000 && giveaways > 50, 'the check must see both kinds');
});
T('avoid-saturated and min-open filters are enforced, puzzles stay unique (8x8, 6 seeds)', () => {
  for (let seed = 0; seed < 6; seed++) {
    const g = gen({ rows: 8, cols: 8, seed, maxDepth: 1, interestBias: 1.0, avoidSaturated: true, minOpen: 0.5 }), p = CV.Puzzle.parse(g.text);
    assert.deepStrictEqual(CV.saturatedClues(p), []); assert.ok(CV.openShare(p) >= 0.5);
    assert.deepStrictEqual(p.solutions(2).map(key), [key(sol(g))]);
  }
});
T('open share equals its definition (undecided free cells after plain deduction / free cells)', () => {
  const p = CV.Puzzle.parse('. . . . .\n. 3 . . 1\n. . . 5 .\n. . . . .\n0 . 4 . .');
  const free = []; for (let i = 0; i < 25; i++) if (!p.clues.has(i)) free.push(i);
  const st = p.closure(0); assert.ok(Math.abs(CV.openShare(p) - free.filter(i => st[i] === UNK).length / free.length) < 1e-12);
});

// ---------------------------------------------------------------- regression: a cell no clue can see
const BAD = Uint8Array.from([SH, SH, SH, SH, SH, WH, SH, WH, SH, SH, SH, WH, SH, WH, WH, WH]);
T('invisible-cell regression: clueing every unshaded cell is NOT unique for this canal', () => {
  const p = allCluePuzzle(4, 4, BAD);
  assert.ok(verify(p, BAD)); assert.strictEqual(p.solutions(10).length, 2); assert.strictEqual(bruteSolutions(p).length, 2);
});
T('the generator skips such canals instead of returning a puzzle with two solutions (depth 0, 1, any)', () => {
  for (const md of [0, 1, null]) {
    let calls = 0; const real = CV.randomCanal;
    const g = CV.generate({ rows: 4, cols: 4, seed: 1, maxDepth: md }, { randomCanal: (...a) => ++calls === 1 ? Uint8Array.from(BAD) : real(...a) });
    assert.ok(g.attempts >= 2, 'attempts ' + g.attempts);
    assert.deepStrictEqual(CV.Puzzle.parse(g.text).solutions(2).map(key), [key(sol(g))]);
  }
});

// ---------------------------------------------------------------- generator invariants
function check(g, maxDepth, minDepth) {
  const p = CV.Puzzle.parse(g.text), s = sol(g);
  assert.ok(verify(p, s));
  assert.deepStrictEqual(p.solutions(2).map(key), [key(s)]);                         // unique
  if (maxDepth !== null) { assert.ok(p.solves(maxDepth)); assert.ok(g.grade.depth <= maxDepth); }
  if (minDepth > 0) assert.ok(!p.solves(minDepth - 1));
  for (const i of p.clues.keys()) {                                                  // minimality: every clue is needed
    const q = p.without(i);
    if (maxDepth === null) assert.ok(!q.isUnique(s), 'clue ' + i + ' is removable'); else assert.ok(!q.solves(maxDepth), 'clue ' + i + ' is removable');
  }
}
T('small boards (4x5): generated puzzles equal the brute-force truth (8 seeds x depth 0, 1, any)', () => {
  for (let seed = 0; seed < 8; seed++) for (const md of [0, 1, null]) {
    const g = gen({ rows: 4, cols: 5, seed, maxDepth: md });
    assert.deepStrictEqual(bruteSolutions(CV.Puzzle.parse(g.text)).map(key), [key(sol(g))]); check(g, md, 0);
  }
});
T('generic sizes: valid, unique, within the depth limits, minimal', () => {
  for (const [R, C, md, mn] of [[5, 5, 0, 0], [6, 6, 1, 0], [6, 7, 1, 1], [7, 5, null, 0], [8, 8, 1, 1]])
    check(gen({ rows: R, cols: C, seed: R * 10 + C, maxDepth: md, minDepth: mn }), md, mn);
});
T('random canals are always valid (100 random sizes 2..9)', () => {
  const rng = new CV.PyRandom(7);
  for (let k = 0; k < 100; k++) { const R = 2 + rng.randbelow(8), C = 2 + rng.randbelow(8);
    assert.ok(verify(new CV.Puzzle(R, C, new Map()), CV.randomCanal(R, C, rng, [0.38, 0.52], 0.15, 0.6))); }
});
T('render then parse round-trips the clues', () => {
  const g = gen({ seed: 1, maxDepth: 1 }); assert.deepStrictEqual([...CV.Puzzle.parse(g.text).clues], g.clues);
  assert.throws(() => CV.Puzzle.parse('1 .\n. . .'), /ragged/);
});
T('min depth larger than max depth is refused; too-small boards are refused', () => {
  assert.throws(() => CV.makeGenerator({ rows: 6, cols: 6, maxDepth: 1, minDepth: 2 }), /min depth/);
  assert.throws(() => CV.makeGenerator({ rows: 2, cols: 6 }), /too small/);
});
T('giving up: when max attempts is too small the generator says so', () => {
  const g = CV.makeGenerator({ rows: 7, cols: 7, seed: 4, maxDepth: 2, minDepth: 1, interestBias: 0.5, fill: [0.4, 0.5], avoidSaturated: true, maxAttempts: 1 });
  const r = g.step(); assert.ok(r.status === 'retry' || r.status === 'ok'); if (r.status === 'retry') assert.strictEqual(g.step().status, 'giveup');
});

// ---------------------------------------------------------------- names and seeds
const BASE = { seed: 5, maxDepth: 1, minDepth: 1, interestBias: 0.7, fill: [0.5, 0.6], avoidSaturated: true, minOpen: 0.7, loopProb: 0.15, snake: 0.6 };
T('word list: 256 distinct lowercase words', () => { assert.strictEqual(CV.WORDS.length, 256); assert.strictEqual(new Set(CV.WORDS).size, 256); assert.ok(CV.WORDS.every(w => /^[a-z]+$/.test(w))); });
T('names: format and determinism', () => {
  const a = CV.puzzleName(10, 12, BASE); assert.strictEqual(a, CV.puzzleName(10, 12, BASE)); assert.match(a, /^10x12-[a-z]+-[a-z]+-[a-z]+$/);
});
T('names: every setting changes the name', () => {
  const base = CV.puzzleName(10, 10, BASE), seen = new Set([base]);
  const changed = { seed: 6, maxDepth: 2, minDepth: 0, interestBias: 0.71, fill: [0.49, 0.6], avoidSaturated: false, minOpen: 0.6, loopProb: 0.2, snake: 0.5 };
  for (const [k, v] of Object.entries(changed)) { const n = CV.puzzleName(10, 10, Object.assign({}, BASE, { [k]: v })); assert.ok(!seen.has(n), k); seen.add(n); }
  assert.ok(!seen.has(CV.puzzleName(10, 10, Object.assign({}, BASE, { fill: [0.5, 0.61] }))), 'fill max');
  assert.ok(!seen.has(CV.puzzleName(10, 10, Object.assign({}, BASE, { maxDepth: null }))), 'any depth');
  assert.notStrictEqual(CV.puzzleName(9, 10, BASE).slice(5), base.slice(6)); assert.notStrictEqual(CV.puzzleName(10, 9, BASE).slice(6), base.slice(6));
});
T('generate reports name and seed; same settings give the same puzzle and name', () => {
  const g = gen({ rows: 6, cols: 6, seed: 3, maxDepth: 1 }); assert.strictEqual(g.seed, 3); assert.match(g.name, /^6x6-[a-z]+-[a-z]+-[a-z]+$/);
  const again = gen({ rows: 6, cols: 6, seed: 3, maxDepth: 1 }); assert.strictEqual(again.name, g.name); assert.strictEqual(again.text, g.text);
  assert.notStrictEqual(gen({ rows: 6, cols: 6, seed: 3, maxDepth: 2 }).name, g.name); assert.notStrictEqual(gen({ rows: 6, cols: 6, seed: 4, maxDepth: 1 }).name, g.name);
});
T('defaults and the same values given explicitly share a name', () => {
  const a = gen({ rows: 5, cols: 5, seed: 2, maxDepth: 1 });
  const b = gen({ rows: 5, cols: 5, seed: 2, maxDepth: 1, minDepth: 0, interestBias: 0, fill: [0.38, 0.52], avoidSaturated: false, minOpen: 0, loopProb: 0.15, snake: 0.6 });
  assert.strictEqual(a.name, b.name);
});
T('no seed given: one is drawn, reported, and reproduces the puzzle', () => {
  const g = gen({ rows: 6, cols: 6, maxDepth: 1 }); assert.ok(Number.isInteger(g.seed) && g.seed >= 0);
  const again = gen({ rows: 6, cols: 6, seed: g.seed, maxDepth: 1 }); assert.strictEqual(again.name, g.name); assert.strictEqual(again.text, g.text);
});
// ---------------------------------------------------------------- ? clues (unshaded, no number, but they still stop a view)
const bruteQ = p => allCanals(p.rows, p.cols).filter(s => verify(p, s) && [...p.qs].every(i => s[i] === WH));    // independent checker + every ? unshaded
const withQs = (p, s, rng, prob) => { const qs = new Set(); for (let i = 0; i < p.n; i++) if (s[i] === WH && !p.clues.has(i) && rng.random() < prob) qs.add(i); return new CV.Puzzle(p.rows, p.cols, p.clues, null, qs); };
T('? cells: the solver finds exactly the brute-force solutions (5 sizes x 5 densities x 6, with ? on a share of the unclued white cells)', () => {
  const rng = new CV.PyRandom(21); let withSome = 0;
  for (const [R, C] of [[3, 3], [3, 4], [4, 4], [3, 5], [4, 5]]) for (const d of [0.0, 0.15, 0.3, 0.6, 1.0]) for (let k = 0; k < 6; k++) {
    const [p0, s] = randomPuzzle(R, C, rng, d), p = withQs(p0, s, rng, 0.5); if (p.qs.size) withSome++;
    assert.deepStrictEqual(keys(p.solutions(1e6)), keys(bruteQ(p)), `${R}x${C} clues ${[...p.clues]} ? ${[...p.qs]}`);
    assert.ok(p.qs.size === 0 || bruteQ(p).some(x => key(x) === key(s)), 'the real canal still fits');
  }
  assert.ok(withSome > 50, 'enough boards actually had a ? (' + withSome + ')');
});
T('? cells: propagation is sound (a ? is unshaded from the start and nothing true is ever contradicted)', () => {
  const rng = new CV.PyRandom(22);
  for (const [R, C] of [[4, 4], [4, 5], [3, 6]]) for (let k = 0; k < 120; k++) {
    const [p0, s] = randomPuzzle(R, C, rng, pick(rng, [0.2, 0.5])), p = withQs(p0, s, rng, 0.5), st = p.initialState();
    for (const i of p.qs) assert.strictEqual(st[i], WH);
    for (let i = 0; i < R * C; i++) if (st[i] === UNK && rng.random() < pick(rng, [0.0, 0.2, 0.5])) st[i] = s[i];
    assert.ok(p.propagate(st));
    for (let i = 0; i < R * C; i++) if (st[i] !== UNK) assert.strictEqual(st[i], s[i]);
  }
});
T('? cells: a ? ends a clue\'s view, so a number whose only room is blocked by ? cells is a giveaway', () => {
  const a = CV.Puzzle.parse('2 ? .\n. . .\n. . .'), b = CV.Puzzle.parse('2 . .\n. . .\n. . .');
  assert.deepStrictEqual(CV.saturatedClues(a), [0]);          // right is blocked, only down is open and 2 needs both cells
  assert.deepStrictEqual(CV.saturatedClues(b), []);
});
T('? cells: render and parse round-trip, and the profile and open share leave ? cells out of the free cells', () => {
  const p = CV.Puzzle.parse('3 ? .\n. . 1\n? . .');
  assert.deepStrictEqual([...p.clues], [[0, 3], [5, 1]]); assert.deepStrictEqual([...p.qs].sort(), [1, 6]);
  assert.strictEqual(p.render(), '3 ? .\n. . 1\n? . .');
  assert.strictEqual(CV.profile(p).questions, 2);
  assert.strictEqual(CV.openShare(CV.Puzzle.parse('. ? .\n. . .\n. . .')), 1);         // nothing is known yet: every FREE cell is open, the ? is not a free cell
  assert.ok(p.isClue(1) && p.isClue(0) && !p.isClue(2));
  const q = p.hideNumber(0); assert.ok(!q.clues.has(0) && q.qs.has(0) && p.clues.has(0), 'hideNumber makes a new puzzle');
  assert.ok(!q.without(0).qs.has(0) && !q.without(0).clues.has(0), 'without also removes a ?');
});
T('? clues setting: off is the default and changes nothing, on changes the name and is written into the settings', () => {
  const a = gen({ rows: 6, cols: 6, seed: 3, maxDepth: 1 }), off = gen({ rows: 6, cols: 6, seed: 3, maxDepth: 1, questionClues: false });
  assert.strictEqual(off.name, a.name); assert.strictEqual(off.text, a.text); assert.deepStrictEqual(a.unknown, []);
  assert.ok(!/question_clues|\? clues/.test(CV.withProperties(a)), 'nothing about ? clues is written when the setting is off');
  const on = gen({ rows: 6, cols: 6, seed: 3, maxDepth: 1, questionClues: true });
  assert.notStrictEqual(on.name, a.name);
  assert.strictEqual(on.name, gen({ rows: 6, cols: 6, seed: 3, maxDepth: 1, questionClues: true }).name);
  const t = CV.withProperties(on); assert.ok(t.includes('question_clues: true') && t.includes(`? clues: ${on.unknown.length}`));
});
function checkQ(g, maxDepth, minDepth) {
  const p = CV.Puzzle.parse(g.text), s = sol(g);
  assert.deepStrictEqual([...p.qs].sort((x, y) => x - y), g.unknown);
  assert.ok(g.unknown.every(i => s[i] === WH), 'a ? is never shaded in the solution');
  assert.ok(verify(p, s));
  assert.deepStrictEqual(p.solutions(2).map(key), [key(s)]);                          // unique, with the ? cells known to be unshaded
  if (maxDepth !== null) { assert.ok(p.solves(maxDepth)); assert.ok(g.grade.depth <= maxDepth); }
  if (minDepth > 0) assert.ok(!p.solves(minDepth - 1));
  const need = q => maxDepth === null ? !q.isUnique(s) : !q.solves(maxDepth);
  for (const i of p.clues.keys()) {                                                    // the ladder is exhausted: a number cannot go, and cannot shrink to a ?
    assert.ok(need(p.without(i)), 'clue ' + i + ' is removable'); assert.ok(need(p.hideNumber(i)), 'clue ' + i + ' could be a ?');
  }
  for (const i of p.qs) assert.ok(need(p.without(i)), '? ' + i + ' is removable');
}
T('? clues on: small boards (4x5) equal the brute-force truth, with ? cells unshaded (8 seeds x depth 0, 1, any)', () => {
  for (let seed = 0; seed < 8; seed++) for (const md of [0, 1, null]) {
    const g = gen({ rows: 4, cols: 5, seed, maxDepth: md, questionClues: true });
    assert.deepStrictEqual(bruteQ(CV.Puzzle.parse(g.text)).map(key), [key(sol(g))]); checkQ(g, md, 0);
  }
});
T('? clues on: generic sizes are valid, unique, within the depth limits and cannot lose another clue', () => {
  for (const [R, C, md, mn] of [[5, 5, 0, 0], [6, 6, 1, 0], [6, 7, 1, 1], [7, 5, null, 0], [8, 8, 1, 1]])
    checkQ(gen({ rows: R, cols: C, seed: R * 10 + C, maxDepth: md, minDepth: mn, questionClues: true }), md, mn);
});
T('? clues on: the setting really produces ? cells (several recipes, at least one ? in most of 12 seeds)', () => {
  let some = 0;
  for (let seed = 60; seed < 72; seed++) {
    const g = gen({ rows: 8, cols: 8, seed, maxDepth: 2, minDepth: 1, interestBias: 0.8, fill: [0.5, 0.6], avoidSaturated: true, minOpen: 0.5, questionClues: true });
    checkQ(g, 2, 1); if (g.unknown.length) some++;
  }
  assert.ok(some >= 6, 'seeds with a ?: ' + some);
});

done('engine');
