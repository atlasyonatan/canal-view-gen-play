// The Rule check report: a snapshot taken at Finish, shown in its own box, with a spoiler button and one highlight at a time.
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
const lns = () => ov() ? [...ov().querySelectorAll('line')] : [], labels = () => ov() ? [...ov().querySelectorAll('text')].map(x => x.textContent) : [];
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
ok('the button opens the details and says Hide', btn('show').textContent === 'Hide' && /Canal is in \d+ pieces/.test(box()) && /Clue 3 sees 2 shaded cells/.test(box()));
ok('opening is logged as a rulecheck event with spoilers true', ev('ev.length') == n0 + 1 && ev('ev[ev.length-1].type') == 'rulecheck' && ev('ev[ev.length-1].spoilers') === true);
ok('the bullets are buttons with aria-pressed false', d.querySelectorAll('#rcBox .rcb[aria-pressed="false"]').length >= 3);

// the picture: the board as checked, small, in the report
ok('opened, the report shows the board as checked: 25 cells, the 3 shaded ones, the 5 clues', !!snap() && d.querySelectorAll('#rcBox .sn').length == 25 && d.querySelectorAll('#rcBox .sn.s').length == 3 && d.querySelectorAll('#rcBox .sn b').length == 5);
ok('...with a number in each clue cell', [...d.querySelectorAll('#rcBox .sn b')].map(x => x.textContent).join('') === '31504'.split('').join('') || [...d.querySelectorAll('#rcBox .sn b')].map(x => x.textContent).sort().join('') === '01345');
ok('...30px cells on a 5-column board', /--ss:30px/.test(snap().getAttribute('style')));
ok('nothing is drawn on it before a bullet is chosen', lns().length == 0 && labels().length == 0);

// overlays: one at a time, a toggle, not removed by clicking elsewhere, never on the play board
const ki = ev('rcItems().k.findIndex(x=>x.k==3)');
click('k:' + ki);
ok('a clue bullet: a ray up and a ray down, the counted cells numbered 1 and 2', lns().length == 2 && labels().join() === '1,2' && btn('k:' + ki).getAttribute('aria-pressed') === 'true');
const up = lns().find(l => num(l, 'y2') < num(l, 'y1'));
ok('...a ray starts at the edge of the clue ring, not at its center, and ends at the center of the last counted cell', up && num(up, 'x1') == 45 && Math.abs(num(up, 'y1') - (45 - 30 * .43)) < .01 && num(up, 'y2') == 15);
ok('...the rays are plain (no dash), and no red or other hue is used (ink only)', lns().every(l => !l.hasAttribute('stroke-dasharray')) && /\.snov line\{stroke:var\(--ink\)/.test(html));
ok('the play board has nothing drawn on it', onPlayBoard() == 0);
d.body.click(); $('#status').click(); d.querySelector('#grid .clue').click();
ok('clicking elsewhere does not remove the overlay', labels().join() === '1,2' && btn('k:' + ki).getAttribute('aria-pressed') === 'true');
click('p:0');
ok('another bullet switches the overlay (one at a time)', btn('p:0').getAttribute('aria-pressed') === 'true' && btn('k:' + ki).getAttribute('aria-pressed') === 'false' && labels().join() === '1');
click('p:all');
ok('the heading "Canal is in N pieces" shows all pieces at once, one number each', labels().join() === '1,2,3' && btn('p:all').getAttribute('aria-pressed') === 'true');
click('p:all');
ok('the same bullet again switches it off', lns().length == 0 && labels().length == 0);

// still working after the board changes, marked outdated, back to normal after undo; the picture never changes
click('k:' + ki); const picture = snap().outerHTML; ev('mark(16,1)');
ok('the report stays after a board change, marked outdated, with the same picture and overlay', !$('#rc').hidden && /Outdated/.test($('#rcOld').textContent) && snap().outerHTML === picture && labels().join() === '1,2');
ev('go(-1)');
ok('undo back to the checked board removes the outdated marker', $('#rcOld').textContent === '');
ev('mark(15,2)');
ok('dotting an unmarked cell is not a change (an unmarked cell counts as unshaded)', $('#rcOld').textContent === '');
ev('go(-1)');

// hiding the details removes the picture and the selection
click('show');
ok('Hide closes the details and the picture', !snap() && btn('show').textContent === 'Show what’s wrong' && !/Clue/.test(box()));
click('show');
ok('...and opening again starts with nothing selected and no bullet pressed', !!snap() && lns().length == 0 && d.querySelectorAll('#rcBox .rcb[aria-pressed="true"]').length == 0);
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

// canal pieces: a graph per piece, a line style and a number per piece
const B3 = '. . .\\n. . .\\n. . .';
start(B3, [0, 1, 2, 6, 7]); press(); click('show');
ok('two pieces are listed by size, each bullet starts with its number and a sample of its line', /Canal is in 2 pieces/.test(box()) && btn('p:0').textContent.startsWith('1') && btn('p:1').textContent.startsWith('2') && !btn('p:0').querySelector('svg line').hasAttribute('stroke-dasharray') && btn('p:1').querySelector('svg line').getAttribute('stroke-dasharray') === '6 3.5');
click('p:all');
const dashed = () => lns().filter(l => l.getAttribute('stroke-dasharray') === '6 3.5').length, plain = () => lns().filter(l => !l.hasAttribute('stroke-dasharray')).length;
ok('all pieces: 3 edges (2 + 1), piece 2 dashed, piece 1 solid, a number on the first cell of each', lns().length == 3 && plain() == 2 && dashed() == 1 && labels().join() === '1,2');
const circ = [...ov().querySelectorAll('circle')].map(c => [num(c, 'cx'), num(c, 'cy')]);
ok('...each number sits on the center of the first cell of its piece (row 1 col 1, row 3 col 1)', circ.length == 2 && circ[0][0] == 15 && circ[0][1] == 15 && circ[1][0] == 15 && circ[1][1] == 75);
click('p:1');
ok('one piece: only its edge, in its own style, with its own number (2)', lns().length == 1 && dashed() == 1 && labels().join() === '2');
ok('nothing on the play board', onPlayBoard() == 0);
start('. . .\\n. . .\\n. . .', [0, 1, 4, 8]); press(); click('show'); click('p:0');
ok('an L-shaped piece: 2 edges (the corner cell joins both)', lns().length == 2);
start('. . . .\\n. . . .\\n. . . .', [3, 7, 11, 10, 9, 8, 4, 1]); press(); click('show'); click('p:0');
ok('a C-shaped piece of 7 cells: 6 edges (the last cell of row 1 and the first of row 2 are in it but are not neighbors)', lns().length == 6 && labels().join() === '1');
// 2x2 block: an X across the four centers, no number
start(B3, [0, 1, 3, 4, 8]); press(); click('show');
ok('a 2x2 block bullet is listed with the extra piece', /2x2 shaded block/.test(box()) && /Canal is in 2 pieces/.test(box()));
click('b:0');
const X = lns();
ok('2x2: two lines, corner center to corner center, no numbers', X.length == 2 && labels().length == 0 && num(X[0], 'x1') == 15 && num(X[0], 'y1') == 15 && num(X[0], 'x2') == 45 && num(X[0], 'y2') == 45 && num(X[1], 'x1') == 45 && num(X[1], 'y1') == 15 && num(X[1], 'x2') == 15 && num(X[1], 'y2') == 45);
ok('...and thick enough to see (more than the 1.4px of the thin lines)', num(X[0], 'stroke-width') > 2);

// no clues, nothing shaded: valid by the rules
start('. . .\\n. . .'); press();
ok('an empty board with no clues is valid', box().startsWith('✓ Valid'));

// more than five items: the rest is one "more" bullet
start('. . . . . . . . .\\n. . . . . . . . .\\n. . . . . . . . .', [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24]); press(); click('show');
ok('more than five pieces: five bullets and one "N more pieces" bullet', /8 more pieces/.test(box()) && d.querySelectorAll('#rcBox [data-k^="p:"]').length == 7);   // + the heading
ok('...on a 9-column board the picture cells are still 30px', /--ss:30px/.test(snap().getAttribute('style')));
click('p:x');
ok('...which shows the rest at once, numbered 6 to 13', labels().join() === '6,7,8,9,10,11,12,13');
const ROW20 = Array(20).fill('.').join(' ');
start(ROW20 + '\\n' + ROW20, [0, 2]); press(); click('show');
ok('a 20-column board: the picture cells shrink to 14px so the picture fits', /--ss:14px/.test(snap().getAttribute('style')));

// loading: no report after a reload, Finish brings it back without a second finish event
start(BOARD, SOLUTION); press();
const f1 = finishes(); ev("restore({puzzle:text,events:JSON.parse(JSON.stringify(ev))})");
ok('after a reload there is no report and the board is finished', $('#rc').hidden === true && ev('done') === true);
press();
ok('Finish on the finished board shows the report again, without a new finish event', !$('#rc').hidden && box().includes('✓ Valid') && finishes() == f1);
start(BOARD, [1, 11, 21]); press(); click('show'); click('p:0');
ok('Clear or a new puzzle removes the report and its overlay', (start(), $('#rc').hidden === true && !ov()));

// look
ok('the picture is softened (a pale mix of the pen 0 blue) so the thin lines and numbers read on it', /\.sn\.s::before\{[^}]*color-mix\(in srgb,var\(--p0\) 35%,var\(--panel\)\)/.test(html));
ok('the overlay takes no clicks, and the old on-board outline is gone', /\.snov\{[^}]*pointer-events:none/.test(html) && !/hlSvg|\.hlo|#grid\.old/.test(html));
ok('no script errors during the whole run', errs.length == 0);
console.log(fails ? `\n${fails} FAILED` : `\nall Rule check tests passed (${passes})`); process.exit(fails ? 1 : 0);   // the page's timer would keep node alive
