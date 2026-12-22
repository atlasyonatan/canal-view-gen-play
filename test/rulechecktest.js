// The Rule check report: a snapshot taken at Finish, shown in its own box, with a spoiler button, a switch per broken rule and clues that can be tapped.
const { JSDOM } = require('jsdom'), fs = require('fs'), path = require('path');
const PAGE = process.argv[2] || path.join(__dirname, '..', 'build', 'canal_view_notebook.html');
if (!fs.existsSync(PAGE)) { console.log('Notebook page not found (run `npm run build` first). Usage: node test/rulechecktest.js [path/to/canal_view_notebook.html]'); process.exit(1); }
const html = fs.readFileSync(PAGE, 'utf8');
let fails = 0, passes = 0; const ok = (n, c) => { c ? passes++ : fails++; console.log((c ? 'PASS' : 'FAIL') + '  ' + n) };
const errs = [];
const w = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.org/',
  beforeParse(win) { win.addEventListener('error', e => errs.push(e.message)); win.console.error = m => errs.push(String(m)) } }).window;
const d = w.document, $ = s => d.querySelector(s), ev = c => w.eval(c);
const BOARD = '. . . . .\\n. 3 . . 1\\n. . . 5 .\\n. . . . .\\n0 . 4 . .';
const SOLUTION = [0, 1, 2, 3, 4, 5, 10, 11, 12, 17, 18, 23, 24];
const start = (board = BOARD, shaded = [], dotted = []) => { ev(`load('${board}')`); shaded.forEach(c => ev(`mark(${c},1)`)); dotted.forEach(c => ev(`mark(${c},2)`)) };
const press = () => $('#bFin').click();
const box = () => $('#rcBox').textContent;
const btn = k => $(`#rcBox [data-k="${k}"]`), click = k => btn(k).click();
const finishes = () => ev("ev.filter(e=>e.type=='finish').length");
const snap = () => $('#rcBox .snap'), ov = () => $('#rcBox .snov');
const lns = c => ov() ? [...ov().querySelectorAll(c ? 'line.' + c : 'line')] : [], labels = () => ov() ? [...ov().querySelectorAll('text')].map(x => x.textContent) : [];
const dots = () => ov() ? ov().querySelectorAll('circle.snd').length : 0;
const pressed = k => btn(k).getAttribute('aria-pressed') === 'true';
const tinted = () => [...d.querySelectorAll('#rcBox .sn')].flatMap((x, i) => x.classList.contains('v') ? [i] : []);
const caption = () => $('#rcBox .rcc').textContent;
const onPlayBoard = () => d.querySelectorAll('#grid .c.hl, #grid svg').length;   // nothing is ever drawn on the play board
const num = (l, a) => +l.getAttribute(a);

ok('page loads without script errors', errs.length == 0);
start();
ok('no Rule check box before Finish', $('#rc').hidden === true);

// an invalid board: three shaded cells in a column, the 3 at (1,1) sees only the two before an unmarked cell
start(BOARD, [1, 11, 21]); press();
ok('Finish shows the Rule check box with the verdict "Invalid"', !$('#rc').hidden && box().includes('✗ Invalid'));
ok('the details are closed: only the spoiler button, no rule text, no picture', !!btn('show') && btn('show').textContent === 'Show what’s wrong' && !/Clue|piece|2x2/.test(box()) && !snap());
ok('unmarked cells are a plain note, not a violation, and the title is singular for one note', /<b>Note<\/b>/.test($('#rcBox').innerHTML) && /17 cells are unmarked\. The check counts them as unshaded\./.test(box()));
const n0 = ev('ev.length'); click('show');
ok('the button opens the details and says Hide', btn('show').textContent === 'Hide' && !!snap());
ok('opening is logged as a rulecheck event with spoilers true', ev('ev.length') == n0 + 1 && ev('ev[ev.length-1].type') == 'rulecheck' && ev('ev[ev.length-1].spoilers') === true);

// switches: one per broken rule, above the picture, all on
ok('a switch per broken rule, on: canal and clues, none for 2x2', /^Canal: 3 pieces$/.test(btn('p').textContent) && pressed('p') && /^Clues: \d wrong$/.test(btn('k').textContent) && pressed('k') && !btn('b'));
ok('the switches come before the picture, so they never move', !!($('#rcBox .rcsw').compareDocumentPosition(snap()) & w.Node.DOCUMENT_POSITION_FOLLOWING));
ok('the board as checked: 25 cells, the 3 shaded ones, the 5 clues', d.querySelectorAll('#rcBox .sn').length == 25 && d.querySelectorAll('#rcBox .sn.s').length == 3 && d.querySelectorAll('#rcBox .sn b').length == 5);
ok('...30px cells on a 5-column board', /--ss:30px/.test(snap().getAttribute('style')));
ok('the canal is drawn at once: three one-cell pieces are three dots', dots() == 3 && lns().length == 0);
const ki = ev('rcItems().k.findIndex(x=>x.k==3)'), K = 'k:' + ki;
ok('wrong clues are buttons on the picture, none chosen', d.querySelectorAll('#rcBox .sn button').length == ev('rcItems().k.length') && !d.querySelector('#rcBox .sn button[aria-pressed="true"]') && labels().length == 0 && tinted().length == 0 && /Tap a red clue/.test(caption()));
ok('...each says what it sees to a screen reader', btn(K).getAttribute('aria-label') === 'Clue 3 sees 2 shaded cells (row 2, col 2)');

// a tapped clue
click(K);
ok('tapping a clue tints and numbers the cells it counts, and says it in the caption', pressed(K) && tinted().join() === '1,11' && labels().join() === '1,2' && caption() === 'Clue 3 sees 2 shaded cells (row 2, col 2).');
ok('...with the canal still shown and no rays', dots() == 3 && lns().length == 0);
ok('nothing on the play board', onPlayBoard() == 0);
d.body.click(); $('#status').click(); d.querySelector('#grid .clue').click();
ok('clicking elsewhere keeps the clue chosen', pressed(K));
const other = 'k:' + (ki ? 0 : 1); click(other);
ok('another clue switches to it', pressed(other) && !pressed(K));
click(other);
ok('the same clue again clears it', !pressed(other) && tinted().length == 0 && labels().length == 0);
click('p');
ok('the canal switch hides the canal', !pressed('p') && dots() == 0);
click('p'); click(K); click('k');
ok('the clue switch removes the red clues and the chosen view', !pressed('k') && !d.querySelector('#rcBox .sn button') && tinted().length == 0 && caption() === 'Board as checked');
click('k');
ok('...and brings the clues back with none chosen', pressed('k') && !pressed(K));

// a tap leaves no focus behind (no ring round the clue); the keyboard keeps it
btn(K).dispatchEvent(new w.MouseEvent('click', { bubbles: true, detail: 1 }));
ok('a pointer tap does not focus the rebuilt button', pressed(K) && d.activeElement !== btn(K));
click(K);
ok('a keyboard press keeps the focus on it', d.activeElement === btn(K));

// still working after the board changes, marked outdated, back to normal after undo; the picture never changes
click(K); const picture = snap().outerHTML; ev('mark(16,1)');
ok('the report stays after a board change, marked outdated, with the same picture', !$('#rc').hidden && /Outdated/.test($('#rcOld').textContent) && snap().outerHTML === picture);
ev('go(-1)');
ok('undo back to the checked board removes the outdated marker', $('#rcOld').textContent === '');
ev('mark(15,2)');
ok('dotting an unmarked cell is not a change (an unmarked cell counts as unshaded)', $('#rcOld').textContent === '');
ev('go(-1)');

click('p'); click('show');
ok('Hide closes the details and the picture', !snap() && btn('show').textContent === 'Show what’s wrong' && !/Clue/.test(box()));
click('show');
ok('...and opening again starts with every switch on and no clue chosen', pressed('p') && pressed('k') && !d.querySelector('#rcBox .sn button[aria-pressed="true"]'));
click('show');

// a valid board: just the verdict
start(BOARD, SOLUTION); press();
ok('a valid board shows "Valid" and no explanation, no picture and no spoiler button', box().includes('✓ Valid') && !btn('show') && !snap() && !/Clue|piece|2x2|rule/i.test(box().replace('Rule check', '')));
ok('the unmarked note still shows for a valid board', /7 cells are unmarked/.test(box()));
start(BOARD, SOLUTION, [...Array(25).keys()].filter(c => ![6, 9, 13, 20, 22].includes(c) && !SOLUTION.includes(c))); press();
ok('no note at all when everything is marked and no world is open', box() === '✓ Valid');

// open guess world is a note, not part of the verdict
start(BOARD, SOLUTION); ev("apply({type:'guess',c:15,v:2});commit(true)"); ev('finish()');
ok('an open guess world is a note and the board is still valid', box().includes('✓ Valid') && /1 guess world is still open\. The check includes its marks\./.test(box()) && /<b>Notes<\/b>/.test($('#rcBox').innerHTML));

// canal: every piece at once, dotted, no piece numbers
const B3 = '. . .\\n. . .\\n. . .';
start(B3, [0, 1, 2, 6, 7]); press(); click('show');
ok('two pieces: 3 dotted edges, no numbers, no dots', /Canal: 2 pieces/.test(box()) && lns('snc').length == 3 && lns('snc').every(l => l.getAttribute('stroke-dasharray') === '1.2 3.6') && labels().length == 0 && dots() == 0);
start('. . . .\\n. . . .\\n. . . .', [3, 7, 11, 10, 9, 8, 4, 1]); press(); click('show');
ok('row ends are not joined to the next row: 6 edges in the long piece, the other cell is a dot', btn('p').textContent === 'Canal: 2 pieces' && lns('snc').length == 6 && dots() == 1);
// 2x2 blocks: a small X on each shared corner, all at once
start(B3, [0, 1, 3, 4, 8]); press(); click('show');
ok('a 2x2 and an extra piece: both switches, both drawn', btn('b').textContent === '2x2: 1 block' && pressed('b') && pressed('p') && lns('snx').length == 2 && lns('snc').length == 4 && dots() == 1);
const X = lns('snx');
ok('the X is small and centered on the corner the four cells share', num(X[0], 'x1') == 25 && num(X[0], 'y1') == 25 && num(X[0], 'x2') == 35 && num(X[0], 'y2') == 35 && num(X[1], 'x1') == 35 && num(X[1], 'x2') == 25 && num(X[0], 'stroke-width') > 2);
click('b');
ok('the 2x2 switch hides only the X', lns('snx').length == 0 && lns('snc').length == 4);
start(B3, [0, 1, 2, 3, 4, 5, 6, 7, 8]); press(); click('show');
ok('a 3x3 block of shaded cells: 4 X marks', btn('b').textContent === '2x2: 4 blocks' && lns('snx').length == 8 && !btn('p') && !btn('k'));

// no clues, nothing shaded: valid by the rules
start('. . .\\n. . .'); press();
ok('an empty board with no clues is valid', box().startsWith('✓ Valid'));

// many violations: still at most three switches; wide boards shrink the cells
const ROW20 = Array(20).fill('.').join(' ');
start(ROW20 + '\\n' + ROW20, [0, 2]); press(); click('show');
ok('a 20-column board: the picture cells shrink to 16px so the picture fits', /--ss:16px/.test(snap().getAttribute('style')));

// loading: no report after a reload, Finish brings it back without a second finish event
start(BOARD, SOLUTION); press();
const f1 = finishes(); ev("restore({puzzle:text,events:JSON.parse(JSON.stringify(ev))})");
ok('after a reload there is no report and the board is finished', $('#rc').hidden === true && ev('done') === true);
press();
ok('Finish on the finished board shows the report again, without a new finish event', !$('#rc').hidden && box().includes('✓ Valid') && finishes() == f1);
start(BOARD, [1, 11, 21]); press(); click('show');
ok('Clear or a new puzzle removes the report and its overlay', (start(), $('#rc').hidden === true && !ov()));

// look
ok('the picture is softened (a pale mix of the pen 0 blue) so the thin lines and numbers read on it', /\.sn\.s::before\{[^}]*color-mix\(in srgb,var\(--p0\) 35%,var\(--panel\)\)/.test(html));
ok('the overlay takes no clicks, and the old on-board outline is gone', /\.snov\{[^}]*pointer-events:none/.test(html) && !/hlSvg|\.hlo|#grid\.old/.test(html));
ok('no script errors during the whole run', errs.length == 0);
console.log(fails ? `\n${fails} FAILED` : `\nall Rule check tests passed (${passes})`); process.exit(fails ? 1 : 0);   // the page's timer would keep node alive
