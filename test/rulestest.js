// The rules page's example boards, checked by an independent rule checker.
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'build', 'canal_view_rules.html'), 'utf8');
let fails = 0;
const ok = (n, c) => { if (!c) { fails++; process.exitCode = 1; } console.log((c ? 'PASS' : 'FAIL') + '  ' + n); };
const D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function check(b) {
  const g = b.split('/'), sh = (r, c) => !!g[r] && g[r][c] === '#', broken = {};
  const add = (k, cells) => { broken[k] = (broken[k] || []).concat(cells); };
  const seen = new Set(), groups = [];
  g.forEach((row, r) => [...row].forEach((v, c) => {
    if (/\d/.test(v)) {
      const view = [];
      for (const [y, x] of D) for (let i = r + y, j = c + x; sh(i, j); i += y, j += x) view.push(i + ',' + j);
      if (view.length !== +v) add('number', [r + ',' + c, ...view]);
    }
    if (sh(r, c) && sh(r + 1, c) && sh(r, c + 1) && sh(r + 1, c + 1)) add('pool', [[r, c], [r, c + 1], [r + 1, c], [r + 1, c + 1]].map(String));
    if (sh(r, c) && !seen.has(r + ',' + c)) {
      const group = [], todo = [[r, c]]; seen.add(r + ',' + c);
      while (todo.length) {
        const [i, j] = todo.pop(); group.push(i + ',' + j);
        for (const [y, x] of D) if (sh(i + y, j + x) && !seen.has((i + y) + ',' + (j + x))) { seen.add((i + y) + ',' + (j + x)); todo.push([i + y, j + x]); }
      }
      groups.push(group);
    }
  }));
  if (groups.length > 1) add('connected', groups.slice(1).flat());
  return broken;
}
const figs = [...html.matchAll(/<figure data-b="([^"]+)"(?: data-rule="(\w+)")?(?: data-bad="([^"]+)")?/g)];
ok('the page has the finished board and three valid/invalid pairs', figs.length === 7);
for (const [, b, rule = 'ok', bad] of figs) {
  const got = check(b), keys = Object.keys(got);
  if (rule === 'ok') ok(`${b} is valid`, keys.length === 0 && !bad);
  else ok(`${b} breaks only "${rule}" and outlines those cells`, String(keys) === rule && String(got[rule].sort()) === String(bad.split(' ').sort()));
}
