// The generator keeps its last puzzle across page switches.
const { JSDOM } = require('jsdom'), fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'build', 'canal_view_generator.html'), 'utf8');
const open = saved => new JSDOM(html, { runScripts: 'dangerously', url: 'https://example.org/', beforeParse(w) { for (const k in saved) w.localStorage.setItem(k, saved[k]); } }).window;
const ok = (n, c) => { if (!c) process.exitCode = 1; console.log((c ? 'PASS' : 'FAIL') + '  ' + n); };
(async () => {
  const a = open({}), $ = (w, s) => w.document.querySelector(s);
  $(a, '#seed').value = '208'; $(a, '#go').click();
  for (let i = 0; i < 1000 && $(a, '#res').hidden; i++) await new Promise(r => setTimeout(r, 20));
  const b = open({ cvg: a.localStorage.getItem('cvg'), 'cvg-last': a.localStorage.getItem('cvg-last') });
  ok('same puzzle text, name, board and Play link after reopening', !$(b, '#res').hidden && $(b, '#txt').value === $(a, '#txt').value && $(b, '#name').textContent === $(a, '#name').textContent && $(b, '#board').innerHTML === $(a, '#board').innerHTML && $(b, '#play').href === $(a, '#play').href);
  $(a, '#sol').click(); $(b, '#sol').click();
  ok('the solution still shows on request', $(b, '#board').innerHTML === $(a, '#board').innerHTML);
  ok('broken saved data is ignored', $(open({ 'cvg-last': '{"r":{}}' }), '#res').hidden);
  process.exit();
})();
