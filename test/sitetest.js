// Site tests: build/ is what gets published (GitHub Pages serves it under /<repo-name>/) and what is copied for local use.
// So it must be exactly the expected files, link to its own files only with relative links, and use no network.
const fs = require('fs'), path = require('path');
const BUILD = process.argv[2] || path.join(__dirname, '..', 'build');
if (!fs.existsSync(BUILD)) { console.log('build/ not found (run `npm run build` first). Usage: node test/sitetest.js [path/to/build]'); process.exit(1); }
let fails = 0, passes = 0;
const ok = (n, c) => { if (c) passes++; else { fails++; process.exitCode = 1; } console.log((c ? 'PASS' : 'FAIL') + '  ' + n); };
const FILES = ['canal_view_generator.html', 'canal_view_notebook.html', 'canal_view_rules.html', 'index.html'];
const files = fs.readdirSync(BUILD).sort();
const page = f => fs.readFileSync(path.join(BUILD, f), 'utf8');

ok('build/ holds exactly index.html and the three pages (no stale or extra files)', JSON.stringify(files) === JSON.stringify(FILES.slice().sort()));

// every URL-carrying attribute of every page
const attrs = html => [...html.matchAll(/\s(href|src|action|poster|data|srcset|formaction)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].map(m => [m[1].toLowerCase(), m[2] !== undefined ? m[2] : m[3]]);
for (const f of FILES.filter(x => files.includes(x))) {
  const html = page(f), a = attrs(html);
  const bad = a.filter(([, v]) => !(v.startsWith('#') || v.startsWith('data:') || /^[^:/?#]+(\?[^#]*)?(#.*)?$/.test(v)));
  ok(`${f}: every link and resource is a plain relative name, an in-page #anchor or a data: URI (works under any sub-path, offline)` + (bad.length ? ' [' + bad.map(x => x.join('=')).join(', ') + ']' : ''), bad.length === 0);
  ok(`${f}: no external stylesheet, font or @import, no script src, no <link> or <img src> to a file`, !/@import|url\(\s*["']?(https?:|\/)/i.test(html) && !/<script[^>]*\ssrc\s*=/i.test(html) && !/<link[\s>]/i.test(html) && !a.some(([k, v]) => (k === 'src' || k === 'srcset' || k === 'poster') && !v.startsWith('data:')));
  ok(`${f}: no network calls (fetch, XMLHttpRequest, WebSocket, importScripts, sendBeacon, EventSource)`, !/\b(fetch\s*\(|XMLHttpRequest|WebSocket|importScripts|sendBeacon|EventSource)/.test(html));
  ok(`${f}: has a <title> and a mobile viewport`, /<title>[^<]+<\/title>/i.test(html) && /<meta[^>]+name=["']viewport["']/i.test(html));
  const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]);
  ok(`${f}: every <style> block has balanced braces (a cut-off rule once swallowed the touch sizes)`, css.length > 0 && css.every(c => (c.match(/\{/g) || []).length === (c.match(/\}/g) || []).length));
}

// links between the files resolve to files that are really there
if (files.includes('index.html')) {
  const targets = attrs(page('index.html')).filter(([k]) => k === 'href').map(([, v]) => v.split(/[?#]/)[0]);
  ok('index.html links to all three pages', FILES.slice(0, 3).every(f => targets.includes(f)));
  ok('every index.html link points at a file in build/', targets.length > 0 && targets.every(t => files.includes(t)));
}
for (const f of FILES) ok(`${f}: nav bar links all four pages and marks its own`, FILES.every(t => page(f).includes(`<a href="${t}"`)) && page(f).includes(`<a href="${f}" aria-current="page"`));
const play = attrs(page('canal_view_generator.html')).filter(([k, v]) => k === 'href' && /canal_view_notebook\.html/.test(v)).map(x => x[1]);
ok('the generator links to the notebook as a sibling file (the Play link)', play.length > 0 && play.every(v => v.split(/[?#]/)[0] === 'canal_view_notebook.html') && files.includes('canal_view_notebook.html'));
ok('notebook: buttons and selects get bigger touch targets on coarse pointers', /@media\(pointer:coarse\)\{button,select\{padding:10px 14px;font-size:15px\}/.test(page('canal_view_notebook.html')));
const code = page('canal_view_generator.html');
ok('...and the Play link is rebuilt from that same sibling name in the script', /'canal_view_notebook\.html#p='/.test(code));

console.log(fails ? `\n${fails} FAILED` : `\nall site tests passed (${passes})`);
