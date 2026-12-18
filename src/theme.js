// Theme: Auto (follows the device), Light or Dark. Pasted into the <head> of every page (build.js, <!--THEME-->) so the saved choice is applied before the first paint.
// Only an explicit choice sets <html data-theme>; Auto leaves it off and the CSS follows prefers-color-scheme. Saved under one key, so every page agrees.
(function () {
  var KEY = 'cvn-theme', de = document.documentElement, mode = 'auto', mq = null;
  var NAME = { auto: 'Auto', light: 'Light', dark: 'Dark' }, ICON = { auto: '\u25D0', light: '\u2600', dark: '\u263E' }, NEXT = { auto: 'light', light: 'dark', dark: 'auto' };
  try { mq = window.matchMedia('(prefers-color-scheme: dark)'); } catch (e) {}
  function load() { try { var v = localStorage.getItem(KEY); return v == 'light' || v == 'dark' ? v : 'auto'; } catch (e) { return 'auto'; } }
  function apply() { if (mode == 'auto') de.removeAttribute('data-theme'); else de.setAttribute('data-theme', mode); }
  function label() {
    var bs = document.querySelectorAll('.themebtn');
    for (var i = 0; i < bs.length; i++) {
      var b = bs[i], t = 'Theme: ' + NAME[mode] + (mode == 'auto' ? ' (follows your device)' : '') + '. Switch to ' + NAME[NEXT[mode]] + '.';
      b.hidden = false; b.setAttribute('data-mode', mode); b.setAttribute('aria-label', t); b.title = t;
      b.querySelector('.ti').textContent = ICON[mode]; b.querySelector('.tl').textContent = NAME[mode];
    }
  }
  function fire() { try { document.dispatchEvent(new CustomEvent('cvtheme', { detail: { mode: mode } })); } catch (e) {} }
  function set(m) {
    mode = m; apply(); label();
    try { if (m == 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, m); } catch (e) {}
    fire();
  }
  mode = load(); apply();
  window.cvTheme = { mode: function () { return mode; }, set: set, isDark: function () { return mode == 'dark' || (mode == 'auto' && !!(mq && mq.matches)); } };
  document.addEventListener('click', function (e) { var b = e.target && e.target.closest && e.target.closest('.themebtn'); if (b) set(NEXT[mode]); });
  window.addEventListener('storage', function (e) { if (e.key === KEY || e.key === null) { mode = load(); apply(); label(); fire(); } });   // another tab changed it
  if (document.readyState == 'loading') document.addEventListener('DOMContentLoaded', label); else label();
})();
