// Puzzle properties: [name]/[description]/... sections after the board, name line, Info dialog, spoiler sections.
const h = require('./harness')(), run = h.run, ok = h.ok, els = h.els;
const BOARD = '. . . . .\n. 3 . . 1\n. . . 5 .\n. . . . .\n0 . 4 . .';
const J = JSON.stringify, load = t => run('load(' + J(t) + ')');
const q = id => run(`document.querySelector('${id}')`);
const click = id => run(`document.querySelector('${id}').onclick()`);
const types = () => run('ev.map(e=>e.type)');
const props = t => run('(()=>{const p=parse(' + J(t) + ').props;return p.map(x=>(x.spoiler?"!":"")+x.key+"="+x.text)})()');
const FULL = BOARD + `

[name]
10x10-glacier-cypress-banjo

[description]
A calm puzzle.
Second line.

[source]
generator: canal-view 1
url: https://example.com/x

[spoiler:generator-params]
seed: 208
max_depth: 1

[spoiler:generator-report]
clues: 17
<b>not html</b> & "quotes"
`;

// ---- backwards compatibility: boards without sections behave exactly as before
load(BOARD);
ok('a plain board has no properties', run('P.props.length') === 0 && run('P.rows') === 5 && run('P.cols') === 5);
ok('...so no name line and no Info button', els['#pBar'].hidden === true && els['#bInfo'].hidden === true);
ok('the load event stores the board text unchanged', run('ev[0].board') === BOARD);
ok('code fences around a plain board still work', run('parse(' + J('```\n' + BOARD + '\n```') + ').rows') === 5);
ok('CRLF line endings still work', run('parse(' + J(BOARD.replace(/\n/g, '\r\n')) + ').cols') === 5);
ok('blank lines between rows are still ignored', run('parse(' + J(BOARD.replace(/\n/g, '\n\n')) + ').rows') === 5);
ok('rows of different length still fail with the old message', (() => { try { run('parse("1 .\\n. . .")'); return false } catch (e) { return /Rows differ in length/.test(e.message) } })());
ok('an empty paste still fails', (() => { try { run('parse("   ")'); return false } catch (e) { return /Nothing to import/.test(e.message) } })());
ok('only sections and no board rows is an error', (() => { try { run('parse("[name]\\nx")'); return false } catch (e) { return /No board rows/.test(e.message) } })());
ok('the generator JSON without a name has no properties', run('parse(' + J('{"rows":3,"cols":3,"clues":[[1,1,2]]}') + ').props.length') === 0);

// ---- name only: the name shows, no Info button
load(BOARD + '\n\n[name]\nMy puzzle');
ok('name is shown under the title', els['#pName'].textContent === 'My puzzle' && els['#pBar'].hidden === false);
ok('with only a name there is nothing to open: no Info button', els['#bInfo'].hidden === true);

// ---- full set
load(FULL);
ok('the board still parses with sections after it', run('P.rows') === 5 && run('P.cols') === 5 && run('P.cells[6]') === 3);
ok('five sections are read in order', J(props(FULL).map(s => s.split('=')[0])) === J(['name', 'description', 'source', '!generator-params', '!generator-report']));
ok('spoiler marker is parsed from the key', props(FULL)[3].startsWith('!generator-params=seed: 208'));
ok('multi-line text is kept', props(FULL)[1] === 'description=A calm puzzle.\nSecond line.');
ok('name line shows the generated name', els['#pName'].textContent === '10x10-glacier-cypress-banjo');
ok('Info button appears because there is more than a name', els['#bInfo'].hidden === false && els['#pBar'].hidden === false);
ok('nothing is shown until Info is clicked (no dialog content yet)', !/calm puzzle/.test(q('#inBody').innerHTML || ''));
ok('the load event keeps the sections, so logs carry name and settings', /\[spoiler:generator-params\]/.test(run('ev[0].board')) && /\[name\]/.test(run('ev[0].board')));

// ---- Info dialog
const n0 = run('ev.length'), h0 = run('hist.length');
click('#bInfo');
const body = q('#inBody').innerHTML;
ok('Info shows normal sections', /calm puzzle/.test(body) && /Second line/.test(body) && /generator: canal-view 1/.test(body));
ok('...and does NOT show spoiler sections', !/seed: 208/.test(body) && !/clues: 17/.test(body) && q('#inSp').innerHTML === '');
ok('title is the name', q('#inTitle').textContent === '10x10-glacier-cypress-banjo');
ok('spoiler box offers to reveal two sections', q('#inSpBox').hidden === false && q('#inSpBtn').textContent === 'Show 2 spoiler sections');
ok('opening Info is logged (no spoilers yet)', run('ev[ev.length-1].type') === 'info' && run('ev[ev.length-1].spoilers') === false && J(run('ev[ev.length-1].keys')) === J(['description', 'source']));
click('#inSpBtn');
const sp = q('#inSp').innerHTML;
ok('a second tap reveals the spoiler sections', /seed: 208/.test(sp) && /clues: 17/.test(sp));
ok('generator sections are labelled as made by the generator', (sp.match(/made by the generator/g) || []).length === 2 && !/made by the generator/.test(body));
ok('the reveal button goes away', q('#inSpBox').hidden === true);
ok('revealing is logged separately with the keys shown', run('ev[ev.length-1].type') === 'info' && run('ev[ev.length-1].spoilers') === true && J(run('ev[ev.length-1].keys')) === J(['generator-params', 'generator-report']));
ok('text is HTML-escaped', /&lt;b&gt;not html&lt;\/b&gt; &amp; &quot;quotes&quot;/.test(sp) && !/<b>not html/.test(sp));
ok('info events do not touch the undo history', run('hist.length') === h0 && run('ev.length') === n0 + 2);
click('#bInfo'); ok('reopening hides the spoilers again', q('#inSp').innerHTML === '' && q('#inSpBox').hidden === false);

// ---- info after Finish: logged, does not restart the timer
load(BOARD + '\n\n[name]\nx\n\n[description]\nd');
h.advance(2000); click('#bFin'); const e1 = run('elapsed()');
h.advance(60000); click('#bInfo');
ok('Info after Finish is logged', run('ev[ev.length-1].type') === 'info');
ok('...and does not restart the timer', run('done') === true && run('elapsed()') === e1);

// ---- parsing edge cases
const P0 = BOARD + '\n';
ok('header case is ignored: [Name] and [SPOILER:Generator-Params]', J(props(P0 + '[Name]\nA\n[SPOILER:Generator-Params]\nB')) === J(['name=A', '!generator-params=B']));
ok('empty sections are omitted', J(props(P0 + '[name]\n\n[description]\n  \n[source]\ns')) === J(['source=s']));
ok('a repeated key: the first one wins', J(props(P0 + '[name]\nfirst\n[name]\nsecond')) === J(['name=first']));
ok('an empty first section does not block a later one', J(props(P0 + '[name]\n\n[name]\nlater')) === J(['name=later']));
ok('unknown keys are kept', J(props(P0 + '[rules]\nhello')) === J(['rules=hello']));
ok('[1] or [x y] inside text are not headers', J(props(P0 + '[description]\nsee [1] and\n[x y]\nend')) === J(['description=see [1] and\n[x y]\nend']));
ok('indentation inside a section is preserved', J(props(P0 + '[description]\n  indented\n    more')) === J(['description=  indented\n    more']));
ok('a closing code fence after the last section is dropped', J(props('```\n' + P0 + '[name]\nN\n```')) === J(['name=N']));
ok('a spoiler-marked name is not used as the name line', (() => { load(P0 + '[spoiler:name]\nsecret'); return els['#pName'].textContent === '' && els['#bInfo'].hidden === false })());
ok('only the first line of a long name is shown on the name line', (() => { load(P0 + '[name]\nline one\nline two'); return els['#pName'].textContent === 'line one' })());
ok('no name but other sections: Info button alone', (() => { load(P0 + '[description]\nd'); return els['#pName'].textContent === '' && els['#bInfo'].hidden === false && els['#pBar'].hidden === false })());

// ---- generator JSON name becomes the name property
load('{"rows":3,"cols":3,"clues":[[1,1,2]],"name":"3x3-a-b-c","seed":7}');
ok('JSON import: name becomes the [name] property', els['#pName'].textContent === '3x3-a-b-c' && els['#bInfo'].hidden === true);

// ---- import dialog, save/restore, clear keep the properties
load(BOARD);
run("document.querySelector('#src').value=" + J(FULL)); click('#bLoad');
ok('Import board with sections loads board and properties', run('P.rows') === 5 && els['#pName'].textContent === '10x10-glacier-cypress-banjo' && els['#bInfo'].hidden === false);
const before = run('JSON.stringify({l:layers,hi,n:hist.length})'); run('globalThis.__s=' + run('logJSON()')); load(BOARD); run('restore(__s)');
ok('Save then Load from file restores the properties and the state', els['#pName'].textContent === '10x10-glacier-cypress-banjo' && els['#bInfo'].hidden === false && run('JSON.stringify({l:layers,hi,n:hist.length})') === before);
click('#bReset'); click('#cfOk');
ok('Clear keeps the puzzle and its properties', els['#pName'].textContent === '10x10-glacier-cypress-banjo' && run('ev.length') === 1);
run('globalThis.__old=' + J({ puzzle: BOARD, events: [{ type: 'load' }, { type: 'mark', c: 15, v: 1, ms: 1 }] })); run('restore(__old)');
ok('an old log (board only) restores with no name line', els['#pBar'].hidden === true && run('layers[0].m[15]') === 1);
h.done('properties');
