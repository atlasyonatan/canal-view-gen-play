// Links into the notebook: canal_view_notebook.html#p=<compact puzzle text> (what the generator's Play link and Share puzzle make);
// the older #puzzle=<URL-encoded puzzle text> must keep opening too.
// Runs the REAL notebook page script in the stub DOM of test/harness.js, with a fake location and history.
const make = require('./harness'), J = JSON.stringify;
const h0 = make(), ok = h0.ok;

const BOARD = '. . . . .\n. 3 . . 1\n. . . 5 .\n. . . . .\n0 . 4 . .';
// text with every character that is special in a URL, plus a [description] and a spoiler section
const TXT = BOARD + '\n\n[name]\n5x5-test-name-here\n\n[description]\n100% fun + more & "quotes" # not a fragment, ½ ü é, a?b=c, a/b, 3+4\n\n[spoiler:generator-params]\nrows: 5\ncols: 5\nseed: 12';
const enc = t => h0.run('linkEncode(' + J(t) + ')');      // the page's own encoder; the format itself is pinned by the golden checks below
const link = t => '#p=' + enc(t), oldLink = t => '#puzzle=' + encodeURIComponent(t);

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
  ok('a broken URL encoding does not throw: Import opens with what could be read, and Load says what is wrong', bad.shown() === 1 && bad.box() === '%E0%A4%A' && bad.msg() === '' && (bad.h.els['#bLoad'].onclick(), bad.msg() !== '') && bad.run('P.rows') === 11);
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

// ---- links made by earlier versions (%XX escapes), also damaged on the way: phones and chat apps turn %25 back into a bare %
{
  const REPORT = '\n\n[spoiler:generator-report]\nopen after plain deduction: 80%\nattempts: 3';
  const T = '. . 3\n. 1 .\n\n[name]\nx-y-z' + REPORT;
  const legacy = t => encodeURIComponent(h0.run('boardStyle(' + J(t) + ',true)')).replace(/%20/g, '+').replace(/%0A/g, '/').replace(/%3A/g, ':').replace(/%3F/g, '?').replace(/%2C/g, ',');   // the encoder before ~XX
  const good = legacy(T), bare = good.replace(/%25/g, '%');
  const want = h0.run('boardStyle(' + J(T) + ',false)');
  ok('(setup) the intact old link has %25 and the damaged one a bare % before a /', /80%25\//.test(good) && /80%\//.test(bare));
  ok('an old-style #p= link opens the puzzle', boot('#p=' + good).box() === want);
  ok('...also when its %25 arrived as a bare %, without an error', boot('#p=' + bare).box() === want && boot('#p=' + bare).msg() === '');
  const oldBare = '#puzzle=' + encodeURIComponent(T).replace(/%25/g, '%');   // 80%%0Aattempts
  ok('an old #puzzle= link with a bare % before %0A opens, with the text intact', /80%%0A/.test(oldBare) && boot(oldBare).box() === T && boot(oldBare).msg() === '');
  ok('a % at the very end of an old link does not throw', boot('#p=..1/..%').shown() === 1 && boot('#puzzle=1%20.%').box() === '1 .%');
  ok('well-formed escapes next to a stray % still decode (unicode, %0A, %20)', boot('#puzzle=%C3%BC%20%25x%0A%').box() === 'ü %x\n%');
}

// ---- links made now hold no % at all (a phone cannot unescape or re-escape what is not there), other characters are ~XX
{
  const T = '. . 3\n. 1 .\n\n[name]\nx-y-z\n\n[description]\n100% fun + more & "q" # a?b=c, a/b ~ ½ ü é 3+4\n\n[spoiler:generator-report]\nopen after plain deduction: 80%\nattempts: 3';
  const e = enc(T);
  ok('no % in the link, whatever the text holds', !e.includes('%') && e.includes('~25') && e.includes('~5Bname~5D'));
  ok('only characters that survive any app are used: letters, digits, + / ~ and . - _ ! * \' ( ) : ? ,', /^[A-Za-z0-9.\-_!*'():?,+\/~]*$/.test(e));
  ok('the text comes back exactly, ~ % + / & # = quotes and unicode included', boot('#p=' + e).box() === h0.run('boardStyle(' + J(T) + ',false)') && boot('#p=' + e).msg() === '');
  ok('golden: ~ itself is ~7E, % is ~25, a slash in the text is ~2F, ü is ~C3~BC', enc('. 1\n. 2\n\n[x]\n~%/ü') === '.1/.2//~5Bx~5D/~7E~25~2F~C3~BC');
  ok('a stray ~ and a ~ before non-hex letters are left as they are', boot('#p=.1/.2//~5Bx~5D/a~b~zz~').box() === '. 1\n. 2\n\n[x]\na~b~zz~');
  ok('a ~ run that is not valid UTF-8 does not throw and is left as written', boot('#p=.1/.2//~5Bx~5D/~C3~28').shown() === 1);
  const share = boot('').run('(()=>{text=' + J(T) + ';return shareLink()})()');
  ok('the notebook\'s Share link holds no % either and opens the same puzzle', !share.split('#')[1].includes('%') && boot('#' + share.split('#')[1]).box() === h0.run('boardStyle(' + J(T) + ',false)'));
}

// ---- the link format itself (pinned, independent of the page's encoder)
{
  const SMALL = '. . 3 5\n. 12 . .\n\n[name]\nx-y-z';
  ok('golden: compact board, + for a space, / for a line break, (12) for two digits, [ ] as ~5B ~5D, : kept', enc(SMALL) === '..35/.(12)../' + '/~5Bname~5D/x-y-z');
  ok('...no spaces, no percent-encoded spaces or line breaks anywhere', !/%20|%0A|\s/.test(enc(TXT)) && !/\s/.test(enc(TXT)));
  ok('a board-only link that would end in a dot gets a closing / (chat apps cut a link at trailing punctuation)', enc('. 1\n. .') === '.1/../' && enc('. 1\n. 2') === '.1/.2' && enc('. 1\n. ?') === '.1/.?/');
  ok('the shorter link round-trips: the Import box gets the board spaced and aligned again, sections untouched', boot(link(SMALL)).box() === ' .  .  3  5\n . 12  .  .\n\n[name]\nx-y-z');
  const lens = [TXT, SMALL, BOARD];
  ok('every text survives encode -> decode -> spaced style as the same puzzle', lens.every(t => { const d = h0.run('boardStyle(linkDecode(linkEncode(' + J(t) + ')),false)'); return h0.run('JSON.stringify(parse(' + J(d) + '))') === h0.run('JSON.stringify(parse(' + J(t) + '))'); }));
  ok('a generator-style padded board is restored exactly', (() => { const t = ' 4  .  . 12\n .  7  .  .\n\n[name]\nn-n-n'; return h0.run('boardStyle(linkDecode(linkEncode(' + J(t) + ')),false)') === t; })());
  ok('the closing / added to a link that ends in punctuation leaves no stray line break behind', h0.run('linkDecode(linkEncode(' + J('. 1\n. .') + '))') === '.1\n..' && h0.run('linkDecode(linkEncode(' + J('. 1\n. .\n\n[name]\nend.') + '))') === '.1\n..\n\n[name]\nend.');
  ok('JSON puzzle text is left alone', h0.run('linkDecode(linkEncode(' + J('{"rows":2,"cols":2,"clues":[[0,0,1]]}') + '))') === '{"rows":2,"cols":2,"clues":[[0,0,1]]}');
  const BUG = '. . 3 5\n. . . .\n. . . .\n6 . . .\n. . . .\n. . 4 .\n. . . .\n. . 1 .\n. . . .\n. . . .\n\n[name]\n10x4-island-badge-zephyr\n\n[source]\ngenerator: canal-view 1\n\n[spoiler:generator-params]\nrows: 10\ncols: 4\nseed: 2221836396\nmax_depth: 1\nmin_depth: 1\ninterest_bias: 0\nfill_min: 0.4\nfill_max: 0.6\navoid_saturated: true\nmin_open: 0.7\nloops: 0.15\nsnake: 0.6\n\n[spoiler:generator-report]\nclues: 5 of 40\nguess depth: 1\nclue values: 1 3 4 5 6\nbig clues (4 or more): 3\nones: 1\ntwos and threes: 1\nclues on the edge: 3\ngiveaway clues: 0\nopen after plain deduction: 71%\nattempts: 4';
  ok('the 10x4 puzzle from the bug report: 854 characters as an old link, now at most 550, and it comes back exactly', encodeURIComponent(BUG).length === 854 && enc(BUG).length <= 550 && boot(link(BUG)).box() === BUG);
}

// ---- boards without spaces between the cells (Import accepts them too)
{
  const P = t => JSON.parse(h0.run('JSON.stringify(parse(' + J(t) + '))'));
  const spaced = P('. . 3 5\n. 12 . ?\n0 . . 1'), compact = P('..35\n.(12).?\n0..1');
  ok('rows without spaces give the same board as rows with spaces', J(compact.cells) === J(spaced.cells) && compact.rows === 3 && compact.cols === 4 && spaced.cells[5] === 12 && spaced.cells[7] === '?');
  ok('a row mixing both styles across rows is fine, and sections still follow', P('..35\n. . . .\n\n[name]\nq').props[0].text === 'q' && P('..35\n. . . .').cols === 4);
  ok('digits next to each other are separate cells (10 needs brackets)', J(P('10\n01').cells) === J([1, 0, 0, 1]) && J(P('(10)1.\n..2').cells.slice(0, 3)) === J([10, 1, null]));
  ok('any other character is a blank cell, as before', J(P('.#-x\n....').cells.slice(0, 4)) === J([null, null, null, null]));
  ok('rows with spaces are unchanged: a lone number token is a whole cell', P('10 5\n. .').cells[0] === 10);
  ok('a code fence around no-space rows is ignored', P('```\n..35\n....\n```').cols === 4);
  let err = ''; try { P('.\n.'); } catch (e) { err = e.message; }
  ok('one column is still not a board', /not supported/.test(err));
  err = ''; try { P('..35\n...'); } catch (e) { err = e.message; }
  ok('uneven rows are still reported', /Rows differ in length/.test(err));
}

// ---- links made before the change still open
{
  const b = boot(oldLink(TXT));
  ok('an old #puzzle= link opens Import with the text exactly as it was written', b.shown() === 1 && b.box() === TXT && b.hist.calls.length === 1);
  const o2 = boot(oldLink('3 . 12\n. . .'));
  ok('...and its board is NOT re-aligned (the old format is taken literally)', o2.box() === '3 . 12\n. . .');
}

// ---- the log starts with the share link
{
  const mk = o => { const loc = { hash: '', pathname: '/site/canal_view_notebook.html', search: '', protocol: 'https:', href: 'https://example.org/site/canal_view_notebook.html' + (o || '') };
    const h = make({ location: loc, history: { replaceState() { loc.hash = ''; } }, navigator: {} }); return h; };
  const h = mk('#puzzle=stale');
  h.run('load(' + J(TXT) + ')');
  const lg = JSON.parse(h.run('logJSON()'));
  ok('link is the very first field of the log', Object.keys(lg)[0] === 'link' && h.run('logJSON()').startsWith('{"link":"'));
  ok('...it is this notebook plus #p= and the compact puzzle, with the old fragment replaced', lg.link === 'https://example.org/site/canal_view_notebook.html#p=' + enc(TXT.trim()));
  ok('...the rest of the log is as before', lg.app === 'canal-view-notebook' && lg.v === 2 && lg.puzzle === TXT.trim() && Array.isArray(lg.events) && lg.events[0].type === 'load');
  h.run('mark(P.cells.findIndex(c=>c===null),1)');
  ok('progress does not change the link', JSON.parse(h.run('logJSON()')).link === lg.link);
  const re = boot(lg.link.slice(lg.link.indexOf('#')));
  ok('opening the log link gives Import the same puzzle', re.shown() === 1 && re.box() === TXT.trim());
  const saved = h.run('logJSON()'); h.run('globalThis.__l=' + saved); h.run('restore(__l)');
  ok('a log with a link loads as before (the link is only for opening the puzzle)', h.run('ev.length') === 2 && h.run('text') === TXT.trim());
  const plain = make();
  ok('without a location (stub DOM) the link is relative, and nothing throws', JSON.parse(plain.run('logJSON()')).link.startsWith('canal_view_notebook.html#p='));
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
  const BASE = 'https://example.org/site/canal_view_notebook.html?x=1#p=';
  const b = bootShare({ hash: link(TXT) });
  b.h.els['#bLoad'].onclick();
  shareDone = (async () => {
    await b.share();
    ok('Share copies a link to this notebook with the loaded puzzle, properties included (name, description, spoiler sections)', b.copied.length === 1 && b.copied[0] === BASE + enc(TXT.trim()));
    ok('...exactly one # in the link, and the toast says it was copied', b.copied[0].split('#').length === 2 && b.msg() === 'Puzzle link copied.');
    const again = boot(b.copied[0].slice(b.copied[0].indexOf('#')));
    ok('opening the shared link gives Import the same puzzle text, all sections intact', again.shown() === 1 && again.box() === TXT.trim());
    b.run('mark(P.cells.findIndex(c=>c===null),1)');
    await b.share();
    ok('the solving progress is not part of the link, only the puzzle', b.copied.length === 2 && b.copied[1] === b.copied[0]);
    const s = bootShare({ hash: '#foo' });
    await s.share();
    ok('the sample board shares too, and the current fragment is replaced, not appended', s.copied.length === 1 && s.copied[0] === BASE + enc(s.run('text')) && !s.copied[0].includes('#foo') && s.copied[0].split('#').length === 2);
    const f = bootShare({ protocol: 'file:' });
    await f.share();
    ok('opened from a local file the link is a file: link and the toast warns that it only opens on this device', f.copied.length === 1 && f.copied[0].startsWith('file:///site/canal_view_notebook.html?x=1#p=') && /only opens on this device/.test(f.msg()));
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
