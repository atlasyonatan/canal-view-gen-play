// Links into the notebook: canal_view_notebook.html#puzzle=<URL-encoded puzzle text> (what the generator's Play link opens).
// Runs the REAL notebook page script in the stub DOM of test/harness.js, with a fake location and history.
const make = require('./harness'), J = JSON.stringify;
const h0 = make(), ok = h0.ok;

const BOARD = '. . . . .\n. 3 . . 1\n. . . 5 .\n. . . . .\n0 . 4 . .';
// text with every character that is special in a URL, plus a [description] and a spoiler section
const TXT = BOARD + '\n\n[name]\n5x5-test-name-here\n\n[description]\n100% fun + more & "quotes" # not a fragment, ½ ü é, a?b=c\n\n[spoiler:generator-params]\nrows: 5\ncols: 5\nseed: 12';
const link = t => '#puzzle=' + encodeURIComponent(t);

function boot(hash) {                                   // a fresh notebook page opened at ...#hash
  const loc = { hash: hash, pathname: '/build/canal_view_notebook.html', search: '?x=1' };
  const hist = { calls: [], fail: false, replaceState(a, b, url) { if (this.fail) throw new Error('SecurityError'); this.calls.push([a, b, url]); loc.hash = ''; } };
  const h = make({ location: loc, history: hist });
  return { h, loc, hist, box: () => h.els['#src'].value, msg: () => h.els['#impMsg'].textContent, shown: () => h.shown['#imp'] || 0, run: h.run };
}

// ---- the page is opened by the link
{
  const b = boot(link(TXT));
  ok('opening the link shows the Import dialog once', b.shown() === 1);
  ok('the box holds the puzzle text exactly (%, +, &, #, ?, =, quotes, unicode, newlines all survive)', b.box() === TXT);
  ok('no error message', b.msg() === '');
  ok('nothing is loaded until the player presses Load: the sample board is still there', b.run('P.rows') === 11 && b.run('ev.length') === 1);
  ok('the fragment is cleared from the address (path and query kept), so a reload does not reopen the dialog', J(b.hist.calls) === J([[null, '', '/build/canal_view_notebook.html?x=1']]) && b.loc.hash === '');
  b.h.els['#bLoad'].onclick();
  ok('Load loads the board with its properties', b.run('P.rows') === 5 && b.run('P.cols') === 5 && b.run('text') === TXT.trim());
  ok('the properties come through: name, description, spoiler section', J(b.run('P.props.map(p=>[p.key,p.spoiler])')) === J([['name', false], ['description', false], ['generator-params', true]]) && b.run('P.props[0].text') === '5x5-test-name-here');
}

// ---- a half-solved puzzle is not replaced without the notebook's own confirmation
{
  const b = boot(link(TXT));
  b.run('mark(P.cells.findIndex(c=>c===null),1)');      // progress on a free cell: ev now holds more than the load event
  ok('(setup) the mark was recorded', b.run('ev.length') === 2);
  b.h.els['#bLoad'].onclick();
  ok('Load with progress asks first and keeps the current board', /^Replace the current board\?/.test(b.h.els['#cfText'].textContent) && b.run('P.rows') === 11);
  b.h.els['#cfOk'].onclick();
  ok('...and replaces it after the player confirms', b.run('P.rows') === 5);
}

// ---- unreadable and unrelated fragments
{
  const bad = boot('#puzzle=%E0%A4%A');
  ok('a broken URL encoding opens Import empty with a message and does not throw', bad.shown() === 1 && bad.box() === '' && bad.msg() === 'The link did not contain a readable puzzle.');
  const empty = boot('#puzzle=');
  ok('an empty puzzle opens Import empty with the same message', empty.shown() === 1 && empty.box() === '' && empty.msg() === 'The link did not contain a readable puzzle.');
  const blank = boot(link('  \n '));
  ok('a blank puzzle is treated as empty too', blank.shown() === 1 && blank.msg() === 'The link did not contain a readable puzzle.');
  for (const hash of ['', '#', '#foo', '#puzzles=1', '#x=#puzzle=a']) {
    const o = boot(hash);
    ok(`fragment "${hash}" does nothing: no dialog, address untouched`, o.shown() === 0 && o.hist.calls.length === 0 && o.run('P.rows') === 11);
  }
}

// ---- a link clicked while the notebook is already open (hashchange, no reload)
{
  const b = boot('');
  ok('the page listens for hashchange', (b.h.winHandlers.hashchange || []).length === 1);
  b.loc.hash = link(TXT);
  b.h.winHandlers.hashchange[0]();
  ok('hashchange opens Import prefilled and clears the fragment', b.shown() === 1 && b.box() === TXT && b.hist.calls.length === 1);
  b.h.winHandlers.hashchange[0]();
  ok('the cleared fragment is not handled a second time', b.shown() === 1 && b.hist.calls.length === 1);
  b.h.els['#imp'].showModal = () => { throw new Error('InvalidStateError: already open'); };   // the dialog is already open
  b.loc.hash = link(BOARD);
  let threw = false; try { b.h.winHandlers.hashchange[0](); } catch { threw = true; }
  ok('with Import already open the box is refilled and nothing throws', !threw && b.box() === BOARD);
}

// ---- address bar cannot be rewritten (some browsers refuse history.replaceState on file: URLs)
{
  const loc = { hash: link(TXT), pathname: '/x.html', search: '' };
  const h = make({ location: loc, history: { replaceState() { throw new Error('SecurityError'); } } });
  ok('when replaceState fails the fragment is cleared through location.hash instead, and the dialog still opens', loc.hash === '' && h.els['#src'].value === TXT && h.shown['#imp'] === 1);
  const h2 = make({ location: { hash: link(TXT), pathname: '/x.html', search: '' } });
  ok('without any history object the dialog still opens', h2.els['#src'].value === TXT);
}

let shareDone;
// ---- Share puzzle: copies a link to this notebook that opens Import with the loaded puzzle and its properties
{
  const bootShare = o => {                              // o: { hash, protocol, blocked }
    o = o || {};
    const loc = { hash: o.hash || '', pathname: '/site/canal_view_notebook.html', search: '?x=1', protocol: o.protocol || 'https:',
      get href() { return (this.protocol === 'file:' ? 'file://' : 'https://example.org') + this.pathname + this.search + this.hash; } };
    const copied = [], nav = { clipboard: { writeText: async t => { if (o.blocked) throw new Error('blocked'); copied.push(t); } } };
    const h = make({ location: loc, history: { replaceState() { loc.hash = ''; } }, navigator: nav });
    return { h, loc, copied, run: h.run, msg: () => h.els['#msg'].textContent, share: () => h.els['#bShare'].onclick() };
  };
  const BASE = 'https://example.org/site/canal_view_notebook.html?x=1#puzzle=';
  const b = bootShare({ hash: link(TXT) });
  b.h.els['#bLoad'].onclick();
  shareDone = (async () => {
    await b.share();
    ok('Share copies a link to this notebook with the loaded puzzle, properties included (name, description, spoiler sections)', b.copied.length === 1 && b.copied[0] === BASE + encodeURIComponent(TXT.trim()));
    ok('...exactly one # in the link, and the toast says it was copied', b.copied[0].split('#').length === 2 && b.msg() === 'Puzzle link copied.');
    const again = boot(b.copied[0].slice(b.copied[0].indexOf('#')));
    ok('opening the shared link gives Import the same puzzle text, all sections intact', again.shown() === 1 && again.box() === TXT.trim());
    b.run('mark(P.cells.findIndex(c=>c===null),1)');
    await b.share();
    ok('the solving progress is not part of the link, only the puzzle', b.copied.length === 2 && b.copied[1] === b.copied[0]);
    const s = bootShare({ hash: '#foo' });
    await s.share();
    ok('the sample board shares too, and the current fragment is replaced, not appended', s.copied.length === 1 && s.copied[0] === BASE + encodeURIComponent(s.run('text')) && !s.copied[0].includes('#foo') && s.copied[0].split('#').length === 2);
    const f = bootShare({ protocol: 'file:' });
    await f.share();
    ok('opened from a local file the link is a file: link and the toast warns that it only opens on this device', f.copied.length === 1 && f.copied[0].startsWith('file:///site/canal_view_notebook.html?x=1#puzzle=') && /only opens on this device/.test(f.msg()));
    const x = bootShare({ blocked: true });
    let threw = false; try { await x.share(); } catch { threw = true; }
    ok('when copying is blocked nothing is copied, the toast says so and nothing throws', !threw && x.copied.length === 0 && x.msg() === 'Copy blocked on this browser.');
      })();
}

// ---- stub DOMs (the other tests) have no location at all
{
  const h = make();
  ok('without a location the page starts normally and ignores links', h.run('P.rows') === 11 && !h.shown['#imp']);
}
shareDone.then(() => h0.done('link'));
