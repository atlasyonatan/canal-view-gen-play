// Runs the REAL notebook page script in a stub DOM. Usage: const h = require('./harness')();  h.run('code in page scope')
const vm = require('vm'), fs = require('fs'), path = require('path');
module.exports = function (opts) {
  opts = opts || {};                  // optional: { location, history } for the page's link handling (absent = like the old stub, no location); { storage } = a working localStorage; { matchMedia } = a replacement for the stub (default: every query matches, no addEventListener)
  const PAGE = [process.env.NOTEBOOK, process.argv[2], path.join(__dirname, '..', 'build', 'canal_view_notebook.html')].filter(Boolean).find(p => fs.existsSync(p));
  if (!PAGE) { console.log('Notebook page not found (run `npm run build` first). Usage: node test/<test>.js [path/to/canal_view_notebook.html]'); process.exit(1); }
  const js = fs.readFileSync(PAGE, 'utf8').match(/<script>([\s\S]*)<\/script>/)[1];
  const handlers = {}, winHandlers = {}, shown = {}; let now = 1e12;
  const stub = new Proxy(function () {}, { get: (t, k) => k === 'style' ? { setProperty() {}, removeProperty() {} } : k === 'classList' ? { toggle() {} } : k === 'dataset' ? {} : stub, apply: () => stub, set: () => true });
  const els = {};
  const el = id => els[id] || (els[id] = new Proxy({ addEventListener: (n, f) => { handlers[id + ':' + n] = f }, style: { setProperty() {} }, classList: { toggle() {} }, add() {},
    showModal() { shown[id] = (shown[id] || 0) + 1 },
    set innerHTML(v) { this._h = v }, get innerHTML() { return this._h || '' }, set value(v) { this._v = v }, get value() { return this._v || '' } },
    { get: (t, k) => k in t ? t[k] : stub, set: (t, k, v) => { t[k] = v; return true } }));
  const ctx = { document: { querySelector: el, addEventListener() {}, createElement: () => stub, body: stub, documentElement: { style: { setProperty() {}, removeProperty() {} } } },
    localStorage: opts.storage ? { getItem: k => k in opts.storage ? opts.storage[k] : null, setItem(k, v) { opts.storage[k] = String(v) }, removeItem(k) { delete opts.storage[k] } } : { getItem: () => null, setItem() {}, removeItem() {} },   // optional { storage: {} } = a working localStorage getComputedStyle: () => ({ getPropertyValue: () => '#123456' }),
    innerWidth: 1400, innerHeight: 900, addEventListener(n, f) { (winHandlers[n] = winHandlers[n] || []).push(f) }, setInterval() {}, setTimeout() {}, clearTimeout() {}, Option: function () {},
    navigator: opts.navigator || {}, location: opts.location, history: opts.history, confirm: () => true, prompt: () => null, alert() {}, console, Date: class extends Date { static now() { return now } }, matchMedia: opts.matchMedia || (() => ({ matches: true })) };
  vm.createContext(ctx); vm.runInContext(js, ctx);
  let fails = 0, passes = 0;
  return { run: c => vm.runInContext(c, ctx), els, handlers, winHandlers, shown, advance: ms => { now += ms }, page: PAGE,
    ok: (n, c) => { if (c) passes++; else fails++; console.log((c ? 'PASS' : 'FAIL') + '  ' + n) },
    done: label => { console.log(fails ? `\n${fails} FAILED` : `\nall ${label} tests passed (${passes})`); if (fails) process.exitCode = 1 } };
};
