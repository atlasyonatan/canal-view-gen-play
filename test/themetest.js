// The navbar's theme toggle (Auto -> Light -> Dark): on every page, saved under one key, applied from the <head>, followed by the notebook's pen colors.
const { JSDOM } = require('jsdom'), fs = require('fs'), path = require('path');
const BUILD = process.argv[2] || path.join(__dirname, '..', 'build');
const PAGES = ['index.html', 'canal_view_generator.html', 'canal_view_notebook.html', 'canal_view_rules.html'];
if (!PAGES.every(f => fs.existsSync(path.join(BUILD, f)))) { console.log('build/ not found (run `npm run build` first). Usage: node test/themetest.js [path/to/build]'); process.exit(1); }
let fails = 0, passes = 0;
const ok = (n, c) => { if (c) passes++; else { fails++; process.exitCode = 1; } console.log((c ? 'PASS' : 'FAIL') + '  ' + n); };
const load = async (f, o = {}) => {
  const html = fs.readFileSync(path.join(BUILD, f), 'utf8'), errs = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://example.org/' + f,
    beforeParse(w) {
      w.addEventListener('error', e => errs.push(e.message));
      for (const k in (o.storage || {})) w.localStorage.setItem(k, o.storage[k]);
      if (o.systemDark !== undefined) w.matchMedia = q => ({ matches: /prefers-color-scheme:\s*dark/.test(q) ? !!o.systemDark : false, media: q, addEventListener() {}, removeEventListener() {} });
    } });
  const w = dom.window;
  if (w.document.readyState !== 'complete') await new Promise(r => w.addEventListener('load', r));   // jsdom fires DOMContentLoaded after the constructor returns
  return { w, d: w.document, errs, html };
};
const attr = w => w.document.documentElement.getAttribute('data-theme');

(async () => {
for (const f of PAGES) {
  const { w, d, errs, html } = await load(f);
  const b = d.querySelector('.nav .themebtn');
  ok(`${f}: loads without script errors`, errs.length === 0);
  ok(`${f}: the theme script is in the <head>, before any style, so a saved choice is applied before the first paint`, html.indexOf('<script id="theme">') > 0 && html.indexOf('<script id="theme">') < html.indexOf('<style>') && d.head.querySelector('script#theme'));
  ok(`${f}: the navbar has a theme button after the links, visible and saying Auto at first`, b && !b.hidden && b.previousElementSibling.tagName == 'A' && b.querySelector('.tl').textContent == 'Auto' && /Auto/.test(b.getAttribute('aria-label')));
  ok(`${f}: Auto leaves data-theme off`, attr(w) === null);
  let events = 0; d.addEventListener('cvtheme', () => events++);
  b.click(); ok(`${f}: click 1 -> Light (data-theme=light, saved, label, one cvtheme event)`, attr(w) === 'light' && w.localStorage.getItem('cvn-theme') === 'light' && b.querySelector('.tl').textContent === 'Light' && events === 1 && /Switch to Dark/.test(b.title));
  b.click(); ok(`${f}: click 2 -> Dark`, attr(w) === 'dark' && w.localStorage.getItem('cvn-theme') === 'dark' && b.querySelector('.tl').textContent === 'Dark');
  b.click(); ok(`${f}: click 3 -> back to Auto (attribute removed, saved choice cleared)`, attr(w) === null && w.localStorage.getItem('cvn-theme') === null && b.querySelector('.tl').textContent === 'Auto');
  // the CSS: explicit dark and the media query carry the same colors, and light is forced by its own rule
  const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
  const ex = css.match(/:root\[data-theme=dark\]\{([^}]*);color-scheme:dark\}/), md = css.match(/@media\(prefers-color-scheme:dark\)\{:root:not\(\[data-theme\]\)\{([^}]*)\}\}/);
  ok(`${f}: explicit Dark and the device's dark use the same colors; explicit Light forces the light scheme`, ex && md && ex[1] === md[1] && /:root\[data-theme=light\]\{color-scheme:light\}/.test(css));
}

{ const { w } = await load('index.html', { storage: { 'cvn-theme': 'dark' } }); ok('a saved Dark is applied while the page loads', attr(w) === 'dark' && w.document.querySelector('.themebtn .tl').textContent === 'Dark'); }
{ const { w } = await load('canal_view_rules.html', { storage: { 'cvn-theme': 'sepia' } }); ok('an unknown saved value is ignored (Auto)', attr(w) === null); }
{ const { w } = await load('canal_view_generator.html'); w.localStorage.setItem('cvn-theme', 'light'); w.dispatchEvent(new w.StorageEvent('storage', { key: 'cvn-theme', newValue: 'light' }));
  ok('a change made in another tab is followed (storage event)', attr(w) === 'light' && w.document.querySelector('.themebtn .tl').textContent === 'Light'); }
{ const { w, d } = await load('index.html'); w.localStorage.setItem = () => { throw new Error('blocked'); }; d.querySelector('.themebtn').click();
  ok('when saving is blocked the toggle still works for this visit', attr(w) === 'light'); }

// the notebook: the choice beats the device for sets with a light and a dark variant, and repaints at once
const PEN = (w) => w.document.documentElement.style.getPropertyValue('--p0').trim().toLowerCase();
for (const sys of [true, false]) {
  const { w, d, errs } = await load('canal_view_notebook.html', { systemDark: sys, storage: { 'cvn-preset': 'safe' } });
  const b = d.querySelector('.themebtn'), L = '#060ab8', D = '#4f7cff';
  ok(`notebook (device ${sys ? 'dark' : 'light'}): Auto follows the device`, !errs.length && w.eval('isDark()') === sys && PEN(w) === (sys ? D : L));
  b.click(); ok(`notebook (device ${sys ? 'dark' : 'light'}): Light shows the light pens at once`, w.eval('isDark()') === false && PEN(w) === L);
  b.click(); ok(`notebook (device ${sys ? 'dark' : 'light'}): Dark shows the dark pens at once`, w.eval('isDark()') === true && PEN(w) === D);
  b.click(); ok(`notebook (device ${sys ? 'dark' : 'light'}): back to Auto follows the device again`, w.eval('isDark()') === sys && PEN(w) === (sys ? D : L));
}
console.log(fails ? `\n${fails} FAILED` : `\nall theme toggle tests passed (${passes})`);
process.exit(process.exitCode || 0);
})();
