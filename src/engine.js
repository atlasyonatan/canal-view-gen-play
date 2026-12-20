// Canal View engine: JavaScript port of the original Python implementation (git tag `python-final`).
// The same seed and settings still give the same puzzle and name; test/goldentest.js checks this against recorded Python data.
const CV = (function () {
'use strict';
const UNK = 0, SH = 1, WH = 2;

// ---------- Mersenne Twister, identical to CPython's random.Random(int) ----------
class PyRandom {
  constructor(seed) {
    this.mt = new Uint32Array(624); this.idx = 624;
    const key = []; let x = Math.abs(seed);
    do { key.push(x % 4294967296); x = Math.floor(x / 4294967296); } while (x > 0);
    this._initByArray(key);
  }
  _initGenrand(s) {
    const mt = this.mt; mt[0] = s >>> 0;
    for (let i = 1; i < 624; i++) mt[i] = (Math.imul(1812433253, mt[i - 1] ^ (mt[i - 1] >>> 30)) + i) >>> 0;
  }
  _initByArray(key) {
    const mt = this.mt, len = key.length; this._initGenrand(19650218);
    let i = 1, j = 0;
    for (let k = Math.max(624, len); k; k--) {
      mt[i] = ((mt[i] ^ Math.imul(mt[i - 1] ^ (mt[i - 1] >>> 30), 1664525)) + key[j] + j) >>> 0;
      i++; j++;
      if (i >= 624) { mt[0] = mt[623]; i = 1; }
      if (j >= len) j = 0;
    }
    for (let k = 623; k; k--) {
      mt[i] = ((mt[i] ^ Math.imul(mt[i - 1] ^ (mt[i - 1] >>> 30), 1566083941)) - i) >>> 0;
      i++;
      if (i >= 624) { mt[0] = mt[623]; i = 1; }
    }
    mt[0] = 0x80000000; this.idx = 624;
  }
  u32() {
    const mt = this.mt;
    if (this.idx >= 624) {
      let kk = 0, y;
      for (; kk < 624 - 397; kk++) {
        y = (mt[kk] & 0x80000000) | (mt[kk + 1] & 0x7fffffff);
        mt[kk] = mt[kk + 397] ^ (y >>> 1) ^ ((y & 1) ? 0x9908b0df : 0);
      }
      for (; kk < 623; kk++) {
        y = (mt[kk] & 0x80000000) | (mt[kk + 1] & 0x7fffffff);
        mt[kk] = mt[kk + (397 - 624)] ^ (y >>> 1) ^ ((y & 1) ? 0x9908b0df : 0);
      }
      y = (mt[623] & 0x80000000) | (mt[0] & 0x7fffffff);
      mt[623] = mt[396] ^ (y >>> 1) ^ ((y & 1) ? 0x9908b0df : 0);
      this.idx = 0;
    }
    let y = mt[this.idx++];
    y ^= y >>> 11; y ^= (y << 7) & 0x9d2c5680; y ^= (y << 15) & 0xefc60000; y ^= y >>> 18;
    return y >>> 0;
  }
  random() { const a = this.u32() >>> 5, b = this.u32() >>> 6; return (a * 67108864 + b) / 9007199254740992; }
  randbelow(n) {                       // CPython _randbelow_with_getrandbits (n < 2**32)
    if (!n) return 0;
    const k = 32 - Math.clz32(n); let r = this.u32() >>> (32 - k);
    while (r >= n) r = this.u32() >>> (32 - k);
    return r;
  }
  uniform(a, b) { return a + (b - a) * this.random(); }
  choice(seq) { return seq[this.randbelow(seq.length)]; }
  shuffle(x) { for (let i = x.length - 1; i >= 1; i--) { const j = this.randbelow(i + 1); const t = x[i]; x[i] = x[j]; x[j] = t; } }
}

function roundHalfEven(x) {            // Python round(x)
  const f = Math.floor(x), d = x - f;
  if (d < 0.5) return f; if (d > 0.5) return f + 1; return f % 2 === 0 ? f : f + 1;
}

// ---------- SHA-256 (sync; crypto.subtle is async and not always available) ----------
function sha256(msg) {
  const primes = []; for (let p = 2; primes.length < 64; p++) { let ok = true; for (const q of primes) { if (q * q > p) break; if (p % q === 0) { ok = false; break; } } if (ok) primes.push(p); }
  const frac = v => Math.floor((v - Math.floor(v)) * 4294967296);
  const K = primes.map(p => frac(Math.cbrt(p)));
  const H = primes.slice(0, 8).map(p => frac(Math.sqrt(p)));
  const l = msg.length, padLen = ((l + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(padLen); buf.set(msg); buf[l] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(padLen - 8, Math.floor(l / 0x20000000)); dv.setUint32(padLen - 4, (l << 3) >>> 0);
  const w = new Uint32Array(64);
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const t1 = (h + S1 + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  const out = new Uint8Array(32), o = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) o.setUint32(i * 4, H[i]);
  return out;
}

// ---------- puzzle names (same as canalview/naming.py) ----------
// ENGINE_VERSION: bump it whenever the generator would produce a different puzzle for the same seed and settings
// (random draws, clue order, acceptance rules). It is written into the [source] property so old puzzles stay traceable.
const ENGINE_VERSION = 3;       // 2: giveaway clues now include a number with only one open direction; 3: the cells around another 0 block a view too
const NAME_VERSION = 1;
const fmtNum = v => String(Number(Number(v).toPrecision(6)));      // 0.70 -> "0.7", same as Python's format(v, '.6g') in practice
const WORDS = `acorn amber anchor apple arrow aspen atlas aurora badger bamboo banjo barley basil beacon berry birch
bison bluff bottle bramble breeze bridge bronze brook buckle butter cactus candle canoe canyon carbon
castle cedar cherry chime cider cinder clover cobalt comet copper coral cotton cradle crane creek
crest cricket crystal cypress daisy dawn delta desert dolphin dragon drift dune eagle ember emerald
engine falcon feather fennel fern ferry fiddle finch fjord flame flint forest fossil fox frost galaxy
garden garnet geyser ginger glacier globe granite grove gull hammer harbor hazel heron hickory hollow
honey horizon iris island ivory jade jasmine jigsaw juniper kayak kettle kite lagoon lantern laurel
lava lemon lilac linen lotus lunar magnet maple marble meadow melon mesa meteor mint mirror moss
mountain nectar nickel nimbus oasis olive onyx orbit orchid otter oyster paddle panda pearl pebble
pepper pine planet plum pocket pollen poppy prairie prism pumpkin quartz quill rabbit raven reef
ridge river robin rocket saddle saffron sage sailor salmon sand sapphire shadow shell silver sketch
slate sparrow spruce squid stone storm summit sunset swan thistle thunder tiger timber topaz tulip
tundra turtle valley velvet violet walnut wave willow window winter wolf wren yarrow zephyr zenith
coconut compass cookie cosmos dingo eclipse ferret gadget hobbit igloo jungle koala lizard mango
muffin noodle octopus parrot pretzel puzzle rainbow sundial teapot tunnel unicorn vortex walrus
yogurt zebra riddle maze
badge bakery biscuit blossom bucket canvas cabin chestnut cloud domino dumpling fable flute
glider gravel harvest jelly sprout locket lullaby marmot mosaic napkin nutmeg paper
pillow pixel`.split(/\s+/);

function puzzleName(rows, cols, s) {
  const F = v => v == null ? '-' : fmtNum(v);
  const I = v => v == null ? '-' : String(v);
  const B = v => v ? '1' : '0';
  const e = {
    seed: I(s.seed), max_depth: I(s.maxDepth), min_depth: I(s.minDepth), max_spots: '-', minimum: B(false),
    min_mean_yield: '-', interest_bias: F(s.interestBias), avoid_saturated: B(s.avoidSaturated), min_open: F(s.minOpen),
    max_solutions: '1', max_diff: '0', ambiguity_window: '0', fill_lo: F(s.fill[0]), fill_hi: F(s.fill[1]),
    loop_prob: F(s.loopProb), snake: F(s.snake),
  };
  if (s.questionClues) e.question_clues = '1';          // only when on: every name made without it stays the same
  const key = `canal-view-name-v${NAME_VERSION}|rows=${rows}|cols=${cols}|` +
    Object.keys(e).sort().map(k => `${k}=${e[k]}`).join('|');
  const d = sha256(new TextEncoder().encode(key));
  return `${rows}x${cols}-` + [d[0], d[1], d[2]].map(b => WORDS[b]).join('-');
}

// ---------- geometry ----------
function makeGeo(rows, cols) {
  const R = rows, C = cols, n = R * C, nbrs = [];
  for (let i = 0; i < n; i++) {
    const r = (i / C) | 0, c = i % C, nb = [];
    if (r > 0) nb.push(i - C); if (r < R - 1) nb.push(i + C); if (c > 0) nb.push(i - 1); if (c < C - 1) nb.push(i + 1);
    nbrs.push(nb);
  }
  const windows = [];
  for (let r = 0; r < R - 1; r++) for (let c = 0; c < C - 1; c++) windows.push([r * C + c, r * C + c + 1, (r + 1) * C + c, (r + 1) * C + c + 1]);
  return { nbrs, windows };
}
const count = (st, v) => { let k = 0; for (let i = 0; i < st.length; i++) if (st[i] === v) k++; return k; };
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

function runTotal(rows, cols, sol, i) {
  const r0 = (i / cols) | 0, c0 = i % cols; let total = 0;
  for (const [dr, dc] of DIRS) { let r = r0 + dr, c = c0 + dc; while (r >= 0 && r < rows && c >= 0 && c < cols && sol[r * cols + c] === SH) { total++; r += dr; c += dc; } }
  return total;
}

// ---------- puzzle: propagation, exact search, guess-depth reasoning ----------
class Puzzle {
  constructor(rows, cols, clues, geo, qs) {
    this.rows = rows; this.cols = cols; this.n = rows * cols; this.clues = clues;     // clues: Map cell -> number
    this.qs = qs || new Set();                // cells holding a ? clue: unshaded, no number, but they still stop a view
    geo = geo || makeGeo(rows, cols); this.geo = geo; this.nbrs = geo.nbrs; this.windows = geo.windows;
    this.clueData = [];
    for (const [i, n] of clues) {
      const r0 = (i / cols) | 0, c0 = i % cols, rays = [];
      for (const [dr, dc] of DIRS) {
        const ray = []; let r = r0 + dr, c = c0 + dc;
        while (r >= 0 && r < rows && c >= 0 && c < cols) { ray.push(r * cols + c); r += dr; c += dc; }
        if (ray.length) rays.push(ray);
      }
      this.clueData.push({ i, n, rays });
    }
  }
  isUnique(reference) { return this.solutions(2, { prefer: reference }).length === 1; }
  static parse(text) {                     // plain board text: numbers are clues, ? is a ? clue, anything else is a free cell
    const rows = text.trim().split(/\r?\n/).filter(l => l.trim()).map(l => l.trim().split(/\s+/));
    const R = rows.length, C = rows[0].length;
    if (rows.some(r => r.length !== C)) throw new Error('ragged puzzle text');
    const clues = new Map(), qs = new Set();
    rows.forEach((row, r) => row.forEach((t, c) => { if (/^\d+$/.test(t)) clues.set(r * C + c, Number(t)); else if (t === '?') qs.add(r * C + c); }));
    return new Puzzle(R, C, clues, null, qs);
  }
  without(cell) { const m = new Map(this.clues), q = new Set(this.qs); m.delete(cell); q.delete(cell); return new Puzzle(this.rows, this.cols, m, this.geo, q); }
  hideNumber(cell) { const m = new Map(this.clues), q = new Set(this.qs); m.delete(cell); q.add(cell); return new Puzzle(this.rows, this.cols, m, this.geo, q); }   // number -> ?
  isClue(i) { return this.clues.has(i) || this.qs.has(i); }
  initialState() { const st = new Uint8Array(this.n); for (const i of this.clues.keys()) st[i] = WH; for (const i of this.qs) st[i] = WH; return st; }

  propagate(st) {
    for (;;) {
      if (!this._local(st)) return false;
      const ch = this._connectivity(st);
      if (ch < 0) return false;
      if (ch === 0) return true;
    }
  }
  _local(st) {
    const W = this.windows, CD = this.clueData;
    for (;;) {
      let changed = false;
      for (let q = 0; q < W.length; q++) {
        const w = W[q];
        const s = (st[w[0]] === SH) + (st[w[1]] === SH) + (st[w[2]] === SH) + (st[w[3]] === SH);
        if (s === 4) return false;
        if (s === 3) for (let t = 0; t < 4; t++) if (st[w[t]] === UNK) { st[w[t]] = WH; changed = true; }
      }
      for (let q = 0; q < CD.length; q++) {
        const n = CD[q].n, rays = CD[q].rays, m = rays.length, mns = [], mxs = [];
        let tmn = 0, tmx = 0;
        for (let k = 0; k < m; k++) {
          const ray = rays[k]; let mn = 0, mx = 0;
          for (let j = 0; j < ray.length; j++) { if (st[ray[j]] === SH) mn++; else break; }
          for (let j = 0; j < ray.length; j++) { if (st[ray[j]] !== WH) mx++; else break; }
          mns.push(mn); mxs.push(mx); tmn += mn; tmx += mx;
        }
        if (tmn > n || tmx < n) return false;
        for (let k = 0; k < m; k++) {
          const ray = rays[k];
          const lo = Math.max(mns[k], n - (tmx - mxs[k])), hi = Math.min(mxs[k], n - (tmn - mns[k]));
          if (lo > hi) return false;
          for (let j = mns[k]; j < lo; j++) if (st[ray[j]] === UNK) { st[ray[j]] = SH; changed = true; }
          if (lo === hi && hi < ray.length && st[ray[hi]] === UNK) { st[ray[hi]] = WH; changed = true; }
        }
      }
      if (!changed) return true;
    }
  }
  _connectivity(st) {                   // -1 contradiction, 0 no change, 1 changed
    const n = this.n;
    if (count(st, WH) === n) return -1;
    const S = count(st, SH); if (S === 0) return 0;
    const nbrs = this.nbrs, root = st.indexOf(SH);
    const disc = new Int32Array(n).fill(-1), low = new Int32Array(n), sub = new Int32Array(n);
    const parent = new Int32Array(n).fill(-1), ptr = new Int32Array(n), sepTotal = new Int32Array(n), sepGroups = new Int32Array(n);
    disc[root] = low[root] = 0; sub[root] = 1; let timer = 1; const stack = [root];
    while (stack.length) {
      const v = stack[stack.length - 1], nb = nbrs[v], p = ptr[v];
      if (p < nb.length) {
        ptr[v] = p + 1; const w = nb[p];
        if (st[w] === WH) continue;
        if (disc[w] === -1) { parent[w] = v; disc[w] = low[w] = timer; timer++; sub[w] = st[w] === SH ? 1 : 0; stack.push(w); }
        else if (w !== parent[v] && disc[w] < low[v]) low[v] = disc[w];
      } else {
        stack.pop(); const pv = parent[v];
        if (pv !== -1) {
          if (low[v] < low[pv]) low[pv] = low[v];
          sub[pv] += sub[v];
          if (low[v] >= disc[pv]) { sepTotal[pv] += sub[v]; if (sub[v] > 0) sepGroups[pv]++; }
        }
      }
    }
    if (sub[root] !== S) return -1;
    let changed = 0;
    for (let v = 0; v < n; v++) {
      if (st[v] !== UNK) continue;
      if (disc[v] === -1) { st[v] = WH; changed = 1; }
      else if (sepGroups[v] + (S - sepTotal[v] > 0 ? 1 : 0) >= 2) { st[v] = SH; changed = 1; }
    }
    return changed;
  }

  solutions(limit, opts) {
    opts = opts || {}; const out = [], nbrs = this.nbrs, n = this.n, prefer = opts.prefer, deviate = opts.deviate !== false;
    const rec = st => {
      if (out.length >= limit) return;
      if (!this.propagate(st)) return;
      let best = -1, bs = -1;
      for (let i = 0; i < n; i++) if (st[i] === UNK) {
        let sc = 0; const nb = nbrs[i];
        for (let k = 0; k < nb.length; k++) { const x = st[nb[k]]; sc += x === SH ? 2 : (x === WH ? 1 : 0); }
        if (sc > bs) { best = i; bs = sc; }
      }
      if (best < 0) { out.push(st.slice()); return; }
      let a = SH, b = WH;
      if (prefer) { const p = prefer[best]; if (deviate) { a = 3 - p; b = p; } else { a = p; b = 3 - p; } }
      for (const v of [a, b]) { const t = st.slice(); t[best] = v; rec(t); if (out.length >= limit) return; }
    };
    rec(opts.start ? opts.start.slice() : this.initialState());
    return out;
  }

  reason(st, depth) {
    if (!this.propagate(st)) return false;
    if (depth === 0) return true;
    for (;;) {
      if (count(st, UNK) === 0) return true;
      if (depth > 1 && !this.reason(st, depth - 1)) return false;
      let progress = false;
      for (let i = 0; i < this.n; i++) {
        if (st[i] !== UNK) continue;
        for (const v of [SH, WH]) {
          const t = st.slice(); t[i] = v;
          if (!this.reason(t, depth - 1)) { st[i] = 3 - v; if (!this.propagate(st)) return false; progress = true; break; }
        }
      }
      if (!progress) return true;
    }
  }
  closure(maxDepth) { const st = this.initialState(); return this.reason(st, maxDepth) ? st : null; }
  solves(maxDepth) { const st = this.closure(maxDepth); return st !== null && count(st, UNK) === 0; }   // strictly unique, no tolerated ambiguity

  grade(maxDepth, allowUnknown) {
    allowUnknown = allowUnknown || 0;
    const st = this.initialState();
    if (!this.propagate(st)) return { solved: false, depth: 0, steps: [], yields: [], unknownLeft: 0 };
    const steps = [], yields = [];
    while (count(st, UNK)) {
      let found = null;
      for (let d = 1; d <= maxDepth; d++) {
        const succ = [];
        for (let i = 0; i < this.n; i++) {
          if (st[i] !== UNK) continue;
          for (const v of [SH, WH]) { const t = st.slice(); t[i] = v; if (!this.reason(t, d - 1)) succ.push([i, 3 - v]); }
        }
        if (succ.length) { found = [d, succ]; break; }
      }
      if (!found) break;
      const [d, succ] = found, ys = [];
      for (const [i, v] of succ) { const t = st.slice(); t[i] = v; this.propagate(t); ys.push(count(st, UNK) - count(t, UNK)); }
      yields.push(ys);
      for (const [i, v] of succ) { if (st[i] === UNK) st[i] = v; else if (st[i] !== v) return { solved: false, depth: d, steps, yields, unknownLeft: 0 }; }
      if (!this.propagate(st)) return { solved: false, depth: d, steps, yields, unknownLeft: 0 };
      steps.push([d, succ.length]);
    }
    let depth = 0; for (const [d] of steps) depth = Math.max(depth, d);
    const left = count(st, UNK);
    return { solved: left <= allowUnknown, depth, steps, yields, unknownLeft: left };
  }

  render(solution) {
    let w = 1; for (const v of this.clues.values()) w = Math.max(w, String(v).length);
    const lines = [];
    for (let r = 0; r < this.rows; r++) {
      const toks = [];
      for (let c = 0; c < this.cols; c++) {
        const i = r * this.cols + c; let t;
        if (this.clues.has(i)) t = String(this.clues.get(i)); else if (this.qs.has(i)) t = '?'; else if (solution && solution[i] === SH) t = '#'; else t = '.';
        toks.push(t.padStart(w));
      }
      lines.push(toks.join(' '));
    }
    return lines.join('\n');
  }
}

// ---------- generator ----------
function randomCanal(rows, cols, rng, fill, loopProb, snake) {
  const n = rows * cols, C = cols, windowsOf = Array.from({ length: n }, () => []);
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
    const w = [r * C + c, r * C + c + 1, (r + 1) * C + c, (r + 1) * C + c + 1];
    for (const x of w) windowsOf[x].push(w.filter(y => y !== x));
  }
  const nbrs = makeGeo(rows, cols).nbrs;
  const target = Math.max(3, roundHalfEven(rng.uniform(fill[0], fill[1]) * n));
  const sh = new Uint8Array(n).fill(WH), start = rng.randbelow(n);
  sh[start] = SH; let last = start, cnt = 1;
  while (cnt < target) {
    const cands = [];
    for (let i = 0; i < n; i++) {
      if (sh[i] === SH) continue;
      let k = 0; for (const w of nbrs[i]) if (sh[w] === SH) k++;
      if (k === 0) continue;
      if (k > 1 && rng.random() >= loopProb) continue;
      if (windowsOf[i].some(o => o.every(y => sh[y] === SH))) continue;
      cands.push(i);
    }
    if (!cands.length) break;
    const near = cands.filter(i => nbrs[last].includes(i));
    const pool = (near.length && rng.random() < snake) ? near : cands;
    last = rng.choice(pool); sh[last] = SH; cnt++;
  }
  return sh;
}

function clueInterest(rows, cols, cell, value) {
  const r = (cell / cols) | 0, c = cell % cols;
  const s = value === 0 ? 0.3 : value === 1 ? 1.5 : value === 2 ? 0.0 : value === 3 ? 0.4 : Math.min(2.4, 1.2 + 0.2 * (value - 4));
  const onR = r === 0 || r === rows - 1, onC = c === 0 || c === cols - 1;
  return s + (onR && onC ? 1.0 : (onR || onC) ? 0.6 : 0.0);
}
// Giveaway ("saturated") clues: the number alone settles every cell the clue looks at. That is so when it needs every
// reachable cell, or when only one direction has any (the rest are blocked by a number or the edge). A 0 with room
// around it is not counted. A view is also blocked by the four cells around any OTHER 0, because those are known to be
// unshaded from the start (a 11 whose left and bottom neighbours touch a 0 only sees 8 + 3 cells: it is a giveaway).
function saturatedClues(p) {
  const bad = [], zeros = [];
  for (const [i, n] of p.clues) if (n === 0) zeros.push(i);
  for (const { i, n, rays } of p.clueData) {
    const near = new Set(); for (const z of zeros) if (z !== i) for (const w of p.nbrs[z]) near.add(w);
    let mx = 0, dirs = 0;
    for (const ray of rays) {
      let len = 0; while (len < ray.length && !p.isClue(ray[len]) && !near.has(ray[len])) len++;
      mx += len; if (len) dirs++;
    }
    if (n >= mx || (n > 0 && dirs === 1)) bad.push(i);
  }
  return bad;
}
function openShare(p) {
  const free = []; for (let i = 0; i < p.n; i++) if (!p.isClue(i)) free.push(i);
  const st = p.closure(0);
  if (st === null || !free.length) return 1.0;
  let k = 0; for (const i of free) if (st[i] === UNK) k++;
  return k / free.length;
}
function profile(p) {
  const vals = [...p.clues.values()].sort((a, b) => a - b);
  let edge = 0; for (const i of p.clues.keys()) { const r = (i / p.cols) | 0, c = i % p.cols; if (r === 0 || r === p.rows - 1 || c === 0 || c === p.cols - 1) edge++; }
  return { values: vals, big: vals.filter(v => v >= 4).length, ones: vals.filter(v => v === 1).length,
           small: vals.filter(v => v === 2 || v === 3).length, edge, questions: p.qs.size };
}
const exactOk = (p, ref) => p.isUnique(ref);
const acceptable = (p, maxDepth, ref) => maxDepth == null ? exactOk(p, ref) : p.solves(maxDepth);

function attempt(S, rng, canal) {
  const rows = S.rows, cols = S.cols, n = rows * cols;
  const sol = canal(rows, cols, rng, S.fill, S.loopProb, S.snake);
  const white = []; for (let i = 0; i < n; i++) if (sol[i] === WH) white.push(i);
  if (white.length < 2) return null;
  const clues = new Map(); for (const i of white) clues.set(i, runTotal(rows, cols, sol, i));
  let puzzle = new Puzzle(rows, cols, clues);
  if (!exactOk(puzzle, sol)) return null;                      // an invisible cell: not unique
  if (S.interestBias > 0) {
    const key = new Map();
    for (const i of white) key.set(i, S.interestBias * clueInterest(rows, cols, i, clues.get(i)) + (1 - S.interestBias) * 3 * rng.random());
    white.sort((a, b) => key.get(a) - key.get(b));            // stable: boring clues are offered for deletion first
  } else rng.shuffle(white);
  for (const i of white) {                                   // clue ladder: drop the clue; if that fails and ? clues are on, try hiding its number
    const trial = puzzle.without(i);
    if (acceptable(trial, S.maxDepth, sol)) { puzzle = trial; continue; }
    if (S.questionClues) { const hid = puzzle.hideNumber(i); if (acceptable(hid, S.maxDepth, sol)) puzzle = hid; }
  }
  if (S.avoidSaturated && saturatedClues(puzzle).length) return null;
  if (S.minOpen > 0 && openShare(puzzle) < S.minOpen) return null;
  if (S.minDepth > 0 && puzzle.solves(S.minDepth - 1)) return null;
  const cap = S.maxDepth != null ? S.maxDepth : Math.max(S.minDepth, 2);
  const grade = puzzle.grade(cap, 0);
  return { puzzle, sol, grade };
}

// Incremental generator: step() runs ONE attempt (so a worker or a timer loop can report progress / be stopped).
function makeGenerator(settings, deps) {          // deps.randomCanal: test hook to inject canals
  const canal = (deps && deps.randomCanal) || randomCanal;
  const S = Object.assign({ maxDepth: 1, minDepth: 0, interestBias: 0, fill: [0.38, 0.52], avoidSaturated: false,
                            minOpen: 0, loopProb: 0.15, snake: 0.6, questionClues: false, maxAttempts: 100 }, settings);
  if (S.maxDepth != null && S.minDepth > S.maxDepth) throw new Error('min depth is larger than max depth');
  if (!(S.rows >= 3 && S.cols >= 3)) throw new Error('board is too small');
  let seed = S.seed; if (seed == null || seed === '' || Number.isNaN(seed)) seed = Math.floor(Math.random() * 4294967296);
  S.seed = seed;
  const name = puzzleName(S.rows, S.cols, S), rng = new PyRandom(seed); let k = 0;
  return {
    seed, name, settings: S,
    step() {
      if (k >= S.maxAttempts) return { status: 'giveup', attempts: k };
      k++;
      const r = attempt(S, rng, canal);
      if (!r) return { status: 'retry', attempt: k };
      const p = r.puzzle, g = r.grade;
      const ys = [].concat(...g.yields);
      return { status: 'ok', attempts: k, seed, name, settings: S,
        rows: S.rows, cols: S.cols, text: p.render(), solutionText: p.render(r.sol),
        clues: [...p.clues.entries()], unknown: [...p.qs].sort((a, b) => a - b), solution: Array.from(r.sol),
        grade: { solved: g.solved, depth: g.depth, probeSteps: g.steps.length,
                 meanYield: ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : null },
        profile: profile(p), openShare: openShare(p), saturated: saturatedClues(p).length };
    },
  };
}

// Convenience for tests and the CLI: run attempts until a puzzle is found.
function generate(settings, deps) {
  const g = makeGenerator(settings, deps);
  for (;;) {
    const r = g.step();
    if (r.status === 'ok') return r;
    if (r.status === 'giveup') throw new Error(`no puzzle met the settings in ${r.attempts} attempts`);
  }
}

// ---------- properties: [key] sections appended under the board (format: see NOTES.md) ----------
// r = a finished step() result. [name] is always written; [description] is left out (the generator has no human text).
function propertySections(r, opts) {
  opts = Object.assign({ source: true, params: true, report: true }, opts);
  const S = r.settings, p = r.profile, sections = [['name', r.name]];
  if (opts.source) sections.push(['source', `generator: canal-view ${ENGINE_VERSION}`]);
  if (opts.params) sections.push(['spoiler:generator-params', [        // same keys as the CLI flags, so the settings can be reloaded
    `rows: ${S.rows}`, `cols: ${S.cols}`, `seed: ${r.seed}`, `max_depth: ${S.maxDepth == null ? 'any' : S.maxDepth}`,
    `min_depth: ${S.minDepth}`, `interest_bias: ${fmtNum(S.interestBias)}`, `fill_min: ${fmtNum(S.fill[0])}`,
    `fill_max: ${fmtNum(S.fill[1])}`, `avoid_saturated: ${S.avoidSaturated ? 'true' : 'false'}`, `min_open: ${fmtNum(S.minOpen)}`,
    `loops: ${fmtNum(S.loopProb)}`, `snake: ${fmtNum(S.snake)}`].concat(S.questionClues ? ['question_clues: true'] : []).join('\n')]);   // written only when on: absent = off
  if (opts.report) sections.push(['spoiler:generator-report', [
    `clues: ${r.clues.length + (r.unknown || []).length} of ${r.rows * r.cols}`,
    `guess depth: ${r.grade.solved ? r.grade.depth : r.grade.depth + '+ (logic alone does not finish)'}`,
    `clue values: ${p.values.join(' ')}`, `big clues (4 or more): ${p.big}`, `ones: ${p.ones}`, `twos and threes: ${p.small}`,
    `clues on the edge: ${p.edge}`, `giveaway clues: ${r.saturated}`,
    `open after plain deduction: ${Math.round(r.openShare * 100)}%`, `attempts: ${r.attempts}`].concat(S.questionClues ? [`? clues: ${(r.unknown || []).length}`] : []).join('\n')]);
  return sections.map(([k, t]) => `[${k}]\n${t}`).join('\n\n');
}
const withProperties = (r, opts) => r.text + '\n\n' + propertySections(r, opts);

return { PyRandom, sha256, puzzleName, Puzzle, makeGenerator, generate, randomCanal, runTotal, clueInterest, saturatedClues, openShare, profile,
         propertySections, withProperties, ENGINE_VERSION, WORDS, UNK, SH, WH };
})();
if (typeof module !== 'undefined') module.exports = CV;
