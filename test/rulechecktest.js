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
const box = () => $('#rcBox').textContent, hl = () => d.querySelectorAll('#grid .c.hl').length;
const btn = k => $(`#rcBox [data-k="${k}"]`), click = k => btn(k).click();
const finishes = () => ev("ev.filter(e=>e.type=='finish').length");

ok('page loads without script errors', errs.length == 0);
start();
ok('no Rule check box before Finish', $('#rc').hidden === true);

// an invalid board: three shaded cells in a column, the 3 at (1,1) sees only the two before an unmarked cell
start(BOARD, [1, 11, 21]); press();
ok('Finish shows the Rule check box with the verdict "Invalid"', !$('#rc').hidden && box().includes('✗ Invalid'));
ok('the details are closed: only the spoiler button, no rule text', !!btn('show') && btn('show').textContent === 'Show what’s wrong' && !/Clue|piece|2x2/.test(box()));
ok('unmarked cells are a plain note, not a violation, and the title is singular for one note', /<b>Note<\/b>/.test($('#rcBox').innerHTML) && /17 cells are unmarked\. The check counts them as unshaded\./.test(box()));
ok('nothing is highlighted while closed', hl() == 0);
const n0 = ev('ev.length'); click('show');
ok('the button opens the details and says Hide', btn('show').textContent === 'Hide' && /Canal is in \d+ pieces/.test(box()) && /Clue 3 sees 2 shaded cells/.test(box()));
ok('opening is logged as a rulecheck event with spoilers true', ev('ev.length') == n0 + 1 && ev('ev[ev.length-1].type') == 'rulecheck' && ev('ev[ev.length-1].spoilers') === true);
ok('the bullets are buttons with aria-pressed false', d.querySelectorAll('#rcBox .rcb[aria-pressed="false"]').length >= 3);

// highlights: one at a time, a toggle, not removed by clicking elsewhere
const ki = ev('rcItems().k.findIndex(x=>x.k==3)');
click('k:' + ki);
ok('a clue bullet highlights the clue and the shaded cells it counts (3 cells)', hl() == 3 && ev('rcItems().k[' + ki + '].cells.length') == 3 && btn('k:' + ki).getAttribute('aria-pressed') === 'true');
ok('...the clue cell itself is among them', d.querySelector('#grid .c.k.hl') && d.querySelector('#grid .c.k.hl').textContent.trim() == '3');
d.body.click(); $('#status').click(); d.querySelector('#grid .clue').click();
ok('clicking elsewhere does not remove the highlight', hl() == 3 && btn('k:' + ki).getAttribute('aria-pressed') === 'true');
click('p:0');
ok('another bullet switches the highlight (one at a time)', btn('p:0').getAttribute('aria-pressed') === 'true' && btn('k:' + ki).getAttribute('aria-pressed') === 'false' && hl() == ev('rcItems().p[0].cells.length'));
click('p:0');
ok('the same bullet again switches it off', hl() == 0);

// still working after the board changes, marked outdated, back to normal after undo
click('k:' + ki); ev('mark(16,1)');
ok('the report stays after a board change, marked outdated, highlight still shown', !$('#rc').hidden && /Outdated/.test($('#rcOld').textContent) && $('#grid').classList.contains('old') && hl() == 3);
ev('go(-1)');
ok('undo back to the checked board removes the outdated marker', $('#rcOld').textContent === '' && !$('#grid').classList.contains('old'));
ev('mark(15,2)');
ok('dotting an unmarked cell is not a change (an unmarked cell counts as unshaded)', $('#rcOld').textContent === '');
ev('go(-1)');

// hiding the details clears the highlight
click('show');
ok('Hide closes the details and clears the highlight', hl() == 0 && btn('show').textContent === 'Show what’s wrong' && !/Clue/.test(box()));

click('show');
ok('...and opening again starts with nothing highlighted and no bullet pressed', hl() == 0 && d.querySelectorAll('#rcBox .rcb[aria-pressed="true"]').length == 0);
click('show');

// a valid board: just the verdict
start(BOARD, SOLUTION); press();
ok('a valid board shows "Valid" and no explanation and no spoiler button', box().includes('✓ Valid') && !btn('show') && !/Clue|piece|2x2|rule/i.test(box().replace('Rule check', '')));
ok('the unmarked note still shows for a valid board', /7 cells are unmarked/.test(box()));
start(BOARD, SOLUTION, [...Array(25).keys()].filter(c => ![6, 9, 13, 20, 22].includes(c) && !SOLUTION.includes(c))); press();
ok('no note at all when everything is marked and no world is open', box() === '✓ Valid');

// open guess world is a note, not part of the verdict
start(BOARD, SOLUTION); ev("apply({type:'guess',c:15,v:2});commit(true)"); ev('finish()');
ok('an open guess world is a note and the board is still valid', box().includes('✓ Valid') && /1 guess world is still open\. The check includes its marks\./.test(box()) && /<b>Notes<\/b>/.test($('#rcBox').innerHTML));

// pieces and blocks
start(BOARD, [...SOLUTION, 14]); press(); click('show');
ok('a separate shaded cell is a second piece, listed by size', /Canal is in 2 pieces/.test(box()) && btn('p:0').textContent.startsWith('13 cells') && btn('p:1').textContent.startsWith('1 cell '));
click('p:1');
ok('a piece bullet highlights exactly that piece', hl() == 1);
start('. . .\\n. . .\\n. . .', [0, 1, 3, 4, 8]); press(); click('show');
ok('a 2x2 block bullet highlights its four cells (and the extra piece is listed)', /2x2 shaded block/.test(box()) && (click('b:0'), hl() == 4) && /Canal is in 2 pieces/.test(box()));

// one outline round the whole set: an SVG path of the edges that face a cell outside the set
const svg = () => d.querySelector('#grid .hlo'), pth = () => svg().querySelector('path').getAttribute('d');
const edges = () => (pth().match(/M/g) || []).length, S3 = () => +svg().getAttribute('width') / 3;
start('. . .\\n. . .\\n. . .', [0, 1, 8]); press(); click('show');
ok('no outline element while nothing is highlighted', !svg());
click('p:0');
ok('a two-cell piece: 6 edge segments (the shared side has none)', edges() == 6);
ok('...an edge on the grid border is moved 1.5px inward, so it is not drawn over the border', pth().includes(`M1.5 1.5L${S3()} 1.5`) && pth().includes(`M1.5 1.5L1.5 ${S3()}`));
click('p:1');
ok('a single cell: 4 edge segments', edges() == 4);
start('. . .\\n. . .\\n. . .', [0, 3, 8]); press(); click('show'); click('p:0');
ok('a vertical two-cell piece: 6 edge segments', edges() == 6);
start('. . .\\n. . .\\n. . .', [0, 1, 4, 8]); press(); click('show'); click('p:0');
ok('an L-shaped piece: 8 edge segments', edges() == 8);
ok('...and its inside corner is one shared point: the two lines that meet there end at the same coordinates', pth().includes(`M1.5 ${S3()}L${S3()} ${S3()}`) && pth().includes(`M${S3()} ${S3()}L${S3()} ${2 * S3()}`));
ok('the outline takes no clicks, and is faint when the report is outdated', /\.hlo\{[^}]*pointer-events:none/.test(html) && /#grid\.old \.hlo\{opacity:\.35\}/.test(html));
ok('the line has round caps (they close the corners) and the quiet --mute color, not --ink', /\.hlo path\{[^}]*stroke:var\(--mute\)[^}]*stroke-linecap:round/.test(html));
ok('cells in the set keep the hl class', d.querySelectorAll('#grid .c.hl').length == 3);

// no clues, nothing shaded: valid by the rules
start('. . .\\n. . .'); press();
ok('an empty board with no clues is valid', box().startsWith('✓ Valid'));

// more than five items: the rest is one "more" bullet
start('. . . . . . . . .\\n. . . . . . . . .\\n. . . . . . . . .', [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24]); press(); click('show');
ok('more than five pieces: five bullets and one "N more pieces" bullet', /8 more pieces/.test(box()) && d.querySelectorAll('#rcBox [data-k^="p:"]').length == 6);
click('p:x');
ok('...which highlights the rest at once', hl() == 8);

// loading: no report after a reload, Finish brings it back without a second finish event
start(BOARD, SOLUTION); press();
const f1 = finishes(); ev("restore({puzzle:text,events:JSON.parse(JSON.stringify(ev))})");
ok('after a reload there is no report and the board is finished', $('#rc').hidden === true && ev('done') === true);
press();
ok('Finish on the finished board shows the report again, without a new finish event', !$('#rc').hidden && box().includes('✓ Valid') && finishes() == f1);
start(BOARD, [1, 11, 21]); press(); click('show'); click('p:0');
ok('Clear or a new puzzle removes the report and its highlight', (start(), $('#rc').hidden === true && hl() == 0));
ok('no script errors during the whole run', errs.length == 0);
console.log(fails ? `\n${fails} FAILED` : `\nall Rule check tests passed (${passes})`); process.exit(fails ? 1 : 0);   // the page's timer would keep node alive
