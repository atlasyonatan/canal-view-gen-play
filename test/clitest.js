// CLI tests: run the REAL `node cli/cv.js generate ...` in a child process and check stdout, stderr and exit codes.
// The notebook's real parser (test/harness.js) checks that what the CLI prints can be imported.
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const CV = require('../src/engine.js'), { verify, settingsFromParams } = require('./lib.js');
const h = require('./harness')(), run = h.run, ok = h.ok;
const G = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'golden.json'), 'utf8'));
const CLI = path.join(__dirname, '..', 'cli', 'cv.js');
const J = JSON.stringify;

const cv = (...args) => { const r = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' }); return { code: r.status, out: r.stdout, err: r.stderr }; };
const parse = t => JSON.parse(run('(()=>{const p=parse(' + J(t) + ');return JSON.stringify({rows:p.rows,cols:p.cols,cells:p.cells,props:p.props})})()'));
const flagsOf = s => ['generate', '--rows', s.rows, '--cols', s.cols, '--seed', s.seed, '--max-depth', s.max_depth === null ? 'any' : s.max_depth,
  '--min-depth', s.min_depth, '--interest-bias', s.interest_bias, '--fill-min', s.fill_min, '--fill-max', s.fill_max,
  ...(s.avoid_saturated ? ['--avoid-saturated'] : []), '--min-open', s.min_open, '--loops', s.loops, '--snake', s.snake].map(String);
const C208 = G.puzzles.find(g => g.settings.seed === 208 && g.settings.rows === 10);

// ---- the template recipe: board + sections on stdout, meta info on stderr
{
  const r = cv(...flagsOf(C208.settings));
  const want = CV.withProperties(CV.generate(settingsFromParams(C208.settings))) + '\n';
  ok('seed-208 recipe: exit 0', r.code === 0);
  ok('stdout is exactly withProperties(engine result) and one newline', r.out === want);
  ok('stdout starts with the board recorded from the Python reference (golden)', r.out.startsWith(C208.text + '\n\n[name]\n' + C208.name + '\n'));
  ok('stderr carries name, seed and profile, and no board', r.err.startsWith(`name: ${C208.name}   seed: 208\n`) && /clue values: 0 0 1 1 4 4 4 5 5 6 7 7 7 8 8 10 12 /.test(r.err)
    && /clues: 17\/100   guess depth: 1   open after plain deduction: 73%   giveaway clues: 0   attempts: 1\n$/.test(r.err) && !r.err.includes('['));
  const p = parse(r.out);
  ok('the notebook imports stdout: 10x10, 17 clues, sections name/source/generator-params/generator-report',
    p.rows === 10 && p.cols === 10 && p.cells.filter(x => x !== null).length === 17 && p.props.map(x => x.key).join() === 'name,source,generator-params,generator-report'
    && p.props.filter(x => x.spoiler).map(x => x.key).join() === 'generator-params,generator-report' && p.props[0].text === C208.name);
}

// ---- golden: every recorded Python puzzle (all knobs, depth "any", seeds above 2**32) comes out of the CLI unchanged
{
  let bad = [];
  for (const g of G.puzzles) {
    const r = cv(...flagsOf(g.settings));
    if (r.code !== 0 || !r.out.startsWith(g.text + '\n\n[name]\n' + g.name + '\n') || !r.err.startsWith(`name: ${g.name}   seed: ${g.settings.seed}\n`)) bad.push(`${g.settings.rows}x${g.settings.cols} seed ${g.settings.seed}`);
  }
  ok(`all ${G.puzzles.length} golden puzzles are reproduced by the CLI flags (same board, name and seed)` + (bad.length ? ': ' + bad.join(', ') : ''), bad.length === 0);
}

// ---- defaults, flag spellings, determinism, drawn seeds
{
  const d = cv('generate', '--seed', '5'), e = CV.generate({ rows: 8, cols: 8, seed: 5, maxDepth: 1, minDepth: 0, interestBias: 0, fill: [0.38, 0.52], avoidSaturated: false, minOpen: 0 });
  ok('defaults are 8x8, max depth 1, min depth 0, bias 0, fill 0.38-0.52, loops 0.15, snake 0.6', d.code === 0 && d.out === CV.withProperties(e) + '\n');
  const a = cv('generate', '--rows=6', '--cols=6', '--seed=9', '--max-depth=any'), b = cv('generate', '--rows', '6', '--cols', '6', '--seed', '9', '--max-depth', 'any');
  ok('--flag=value and --flag value are the same', a.code === 0 && a.out === b.out && a.err === b.err && /max_depth: any/.test(a.out));
  ok('the same command twice gives identical stdout and stderr', cv('generate', '--seed', '7').out === cv('generate', '--seed', '7').out && cv('generate', '--seed', '7').err === cv('generate', '--seed', '7').err);
  const big = cv('generate', '--rows', '5', '--cols', '5', '--seed', '9007199254740991');
  ok('the largest safe seed is accepted and reported', big.code === 0 && /seed: 9007199254740991\n/.test(big.err) && /seed: 9007199254740991\n/.test(big.out));
  const r1 = cv('generate', '--rows', '6', '--cols', '6'), seed = /seed: (\d+)\n/.exec(r1.err)[1], r2 = cv('generate', '--rows', '6', '--cols', '6', '--seed', seed);
  ok('without --seed one is drawn, reported on stderr and written under generator-params', r1.code === 0 && new RegExp(`\\nseed: ${seed}\\n`).test(r1.out));
  ok('...and passing that seed again gives the same puzzle, name and output', r2.out === r1.out && r2.err.replace(/attempts: \d+/, '') === r1.err.replace(/attempts: \d+/, ''));
}

// ---- property options
{
  const base = ['generate', '--rows', '6', '--cols', '6', '--seed', '9'];
  const keys = r => parse(r.out).props.map(x => x.key).join();
  ok('all sections by default', keys(cv(...base)) === 'name,source,generator-params,generator-report');
  ok('--no-source', keys(cv(...base, '--no-source')) === 'name,generator-params,generator-report');
  ok('--no-params', keys(cv(...base, '--no-params')) === 'name,source,generator-report');
  ok('--no-report', keys(cv(...base, '--no-report')) === 'name,source,generator-params');
  const none = cv(...base, '--no-source', '--no-params', '--no-report');
  ok('with all three off only [name] is left', none.code === 0 && keys(none) === 'name' && none.out === CV.withProperties(CV.generate({ rows: 6, cols: 6, seed: 9 }), { source: false, params: false, report: false }) + '\n');
  ok('the options change nothing on stderr', cv(...base).err === none.err);
}

// ---- --json
{
  const r = cv('generate', '--rows', '6', '--cols', '6', '--seed', '9', '--max-depth', 'any', '--json'), text = cv('generate', '--rows', '6', '--cols', '6', '--seed', '9', '--max-depth', 'any');
  let j = null; try { j = JSON.parse(r.out); } catch { }
  ok('--json: stdout is one JSON line', r.code === 0 && r.out.endsWith('\n') && r.out.trim().split('\n').length === 1 && j !== null);
  ok('--json: rows, cols, sorted [r,c,v] clues, name and seed', j && Object.keys(j).join() === 'rows,cols,clues,name,seed' && j.rows === 6 && j.cols === 6 && j.seed === 9 && j.name === '6x6-compass-pepper-biscuit'
    && J(j.clues) === J([[0, 3, 6], [2, 0, 2], [2, 1, 0], [2, 4, 4], [4, 3, 3], [5, 2, 2]]));
  const pj = parse(r.out), pt = parse(text.out);
  ok('--json: the notebook imports it to the same board as the text output, with the name as [name]', J(pj.cells) === J(pt.cells) && pj.rows === pt.rows && pj.props.length === 1 && pj.props[0].key === 'name' && pj.props[0].text === j.name);
  ok('--json: the same meta info on stderr', r.err === text.err);
  ok('--json ignores the --no-* flags', cv('generate', '--rows', '6', '--cols', '6', '--seed', '9', '--max-depth', 'any', '--json', '--no-params').out === r.out);
}

// ---- --solution
{
  const args = ['generate', '--rows', '8', '--cols', '8', '--seed', '71', '--max-depth', '2', '--min-depth', '1', '--interest-bias', '0.8', '--fill-min', '0.5', '--fill-max', '0.6', '--avoid-saturated', '--min-open', '0.5'];
  const a = cv(...args), b = cv(...args, '--solution'), jb = cv(...args, '--solution', '--json');
  ok('--solution leaves stdout unchanged (still importable)', b.code === 0 && b.out === a.out);
  ok('--solution adds "solution:" and the board to stderr', b.err.startsWith(a.err) && b.err.slice(a.err.length).startsWith('\nsolution:\n'));
  const lines = b.err.slice(a.err.length + '\nsolution:\n'.length).trimEnd().split('\n'), board = parse(b.out);
  const sol = lines.join(' ').trim().split(/\s+/).map(t => t === '#' ? CV.SH : CV.WH);
  const puz = new CV.Puzzle(board.rows, board.cols, new Map(board.cells.map((v, i) => [i, v]).filter(([, v]) => v !== null)));
  ok('the printed solution is a valid solution of the printed puzzle (independent rule checker) and keeps its clues',
    lines.length === 8 && sol.length === 64 && verify(puz, sol) && lines.join(' ').trim().split(/\s+/).every((t, i) => (board.cells[i] === null) === (t === '#' || t === '.')));
  ok('--solution works with --json too (JSON on stdout, solution on stderr)', jb.code === 0 && JSON.parse(jb.out).name === CV.generate(settingsFromParams({ rows: 8, cols: 8, seed: 71, max_depth: 2, min_depth: 1, interest_bias: 0.8, fill_min: 0.5, fill_max: 0.6, avoid_saturated: true, min_open: 0.5, loops: 0.15, snake: 0.6 })).name && jb.err.includes('\nsolution:\n'));
}

// ---- ? clues: --question-clues
{
  const base = ['generate', '--rows', '8', '--cols', '8', '--seed', '71', '--max-depth', '2', '--min-depth', '1', '--interest-bias', '0.8', '--fill-min', '0.5', '--fill-max', '0.6', '--avoid-saturated', '--min-open', '0.5'];
  const S = { rows: 8, cols: 8, seed: 71, maxDepth: 2, minDepth: 1, interestBias: 0.8, fill: [0.5, 0.6], avoidSaturated: true, minOpen: 0.5 };
  const off = cv(...base), on = cv(...base, '--question-clues'), e = CV.generate(Object.assign({ questionClues: true }, S));
  ok('--question-clues: stdout is exactly withProperties of the engine result with the setting on', on.code === 0 && on.out === CV.withProperties(e) + '\n' && e.unknown.length >= 1);
  ok('--question-clues: the board holds the ? and the settings section records question_clues: true', on.out.split('\n\n[')[0].includes('?') && /\nquestion_clues: true\n/.test(on.out) && /\n\? clues: \d+\n/.test(on.out));
  ok('--question-clues: stderr tells how many ? clues, and clues counts numbers and ?', new RegExp(`clues: ${e.clues.length + e.unknown.length}/64   \\? clues: ${e.unknown.length}   guess depth`).test(on.err));
  ok('without the flag nothing changes: no ? in the board, no mention in the sections or on stderr', off.code === 0 && !off.out.split('\n\n[')[0].includes('?') && !/question_clues|\? clues/.test(off.out + off.err));
  const q = parse(on.out);
  ok('the notebook imports the output with the ? cells', q.cells.filter(x => x === '?').length === e.unknown.length && q.cells.filter(x => typeof x === 'number').length === e.clues.length);
  const jq = cv(...base, '--question-clues', '--json'), jo = JSON.parse(jq.out), jf = JSON.parse(cv(...base, '--json').out);
  ok('--json adds unknown:[[r,c]..] for the ? cells (the notebook\'s own key) and the notebook imports it', jq.code === 0 && jo.unknown.length === e.unknown.length
    && jo.unknown.every(([r, c], k) => r * 8 + c === e.unknown[k]) && parse(jq.out).cells.filter(x => x === '?').length === e.unknown.length);
  ok('--json without the flag has no unknown key', !('unknown' in jf) && Object.keys(jf).join() === 'rows,cols,clues,name,seed');
  ok('--question-clues takes no value and is listed in --help', cv('generate', '--question-clues=1').code === 2 && /--question-clues/.test(cv('--help').out));
}

// ---- help, give-up and bad usage
{
  const help = cv('--help');
  ok('--help prints the usage on stdout, exit 0', help.code === 0 && help.out.startsWith('usage: node cli/cv.js generate') && help.err === '' && cv('generate', '--help').out === help.out && cv('-h').out === help.out);
  const giveup = cv('generate', '--rows', '3', '--cols', '3', '--seed', '4', '--min-depth', '2', '--max-depth', '2');
  ok('no puzzle within 100 attempts: exit 1, nothing on stdout, a message with name and seed on stderr',
    giveup.code === 1 && giveup.out === '' && /^no puzzle met the settings in 100 attempts \(name 3x3-[a-z]+-[a-z]+-[a-z]+, seed 4\)/.test(giveup.err));
  const bad = {
    'no command': [[], /usage:/], 'unknown command': [['solve'], /unknown command "solve"/], 'unknown flag': [['generate', '--rows2', '5'], /unknown flag --rows2/],
    'unexpected argument': [['generate', '5'], /unexpected argument "5"/], 'missing value': [['generate', '--rows'], /--rows needs a value/],
    'rows not a number': [['generate', '--rows', 'x'], /--rows must be a whole number/], 'rows fractional': [['generate', '--rows', '5.5'], /--rows must be a whole number/],
    'rows negative': [['generate', '--rows', '-4'], /--rows must be a whole number/], 'rows too small': [['generate', '--rows', '2'], /at least 3/], 'cols too small': [['generate', '--cols', '2'], /at least 3/],
    'seed fractional': [['generate', '--seed', '1.5'], /--seed must be a whole number/], 'seed negative': [['generate', '--seed', '-1'], /--seed must be a whole number/],
    'seed too large': [['generate', '--seed', '9007199254740993'], /--seed is too large/], 'max depth word': [['generate', '--max-depth', 'deep'], /--max-depth must be a whole number/],
    'min depth above max': [['generate', '--min-depth', '2'], /--min-depth is larger than --max-depth/], 'bias above 1': [['generate', '--interest-bias', '1.5'], /--interest-bias must be from 0 to 1/],
    'min open negative': [['generate', '--min-open', '-0.1'], /--min-open must be from 0 to 1/], 'loops not a number': [['generate', '--loops', 'lots'], /--loops must be a number/],
    'snake empty': [['generate', '--snake', ''], /--snake must be a number/], 'fill max above 1': [['generate', '--fill-max', '1.2'], /--fill-max must be from 0 to 1/],
    'fill min above max': [['generate', '--fill-min', '0.6', '--fill-max', '0.5'], /--fill-min is larger than --fill-max/], 'flag with a value that takes none': [['generate', '--json=yes'], /--json does not take a value/],
  };
  for (const [what, [args, re]] of Object.entries(bad)) {
    const r = cv(...args);
    ok(`bad usage (${what}): exit 2, empty stdout, message on stderr`, r.code === 2 && r.out === '' && re.test(r.err));
  }
}
h.done('CLI');
