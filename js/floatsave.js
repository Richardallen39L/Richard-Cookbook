'use strict';
/* 5.19.1 Floating Save while editing. When an editor's top Save button is scrolled out of sight (and its bottom one is not
   in sight either), a Save button floats at the bottom right and clicks the editor's own Save, so nothing is saved twice
   or differently. Works for the recipe editor, the cheese editor and notes. */
(function () {
  const PAIRS = [['e-save', 'e-save2'], ['sv', 'sv2'], ['ne-save', null]];
  const fab = document.createElement('button');
  fab.id = 'fab-save'; fab.type = 'button'; fab.className = 'btn primary'; fab.textContent = '💾 Save'; fab.title = 'Save (Ctrl+S)'; fab.hidden = true;
  document.body.appendChild(fab);
  let target = null, io = null; const seen = new Map();
  const shown = el => el && el.offsetParent !== null && !el.closest('.overlay');
  function find() { for (const [a, b] of PAIRS) { const t = document.getElementById(a); if (shown(t)) return [t, b ? document.getElementById(b) : null]; } return null; }
  function sync() {
    const f = find(), t = f ? f[0] : null;
    if (t === target && (!t || document.body.contains(t))) return;
    target = t; if (io) { io.disconnect(); io = null; } seen.clear(); fab.hidden = true; if (!t) return;
    io = new IntersectionObserver(es => { es.forEach(e => seen.set(e.target, e.isIntersecting)); fab.hidden = [...seen.values()].some(Boolean); });
    io.observe(t); if (f[1]) io.observe(f[1]);
  }
  fab.onclick = () => { if (target && document.body.contains(target)) target.click(); };
  let tm = 0; new MutationObserver(() => { clearTimeout(tm); tm = setTimeout(sync, 60); }).observe(document.body, { childList: true, subtree: true });
})();
