'use strict';
/* ---- start-up, sync and the welcome screen ---- */
const needWelcome = () => !!S && !S.recipes.length && !S.notes.length && !(S.trash || []).length;
function renderWelcome() {
  const m = $('#main'); let h;
  if (stat === 'signin') h = '<h2>Sign in to Google Drive</h2><div class="card"><p>Your recipes are kept in your own Google Drive. Sign in to load them.</p><button class="btn primary" id="w-si">Sign in with Google</button></div>';
  else if (stat === 'loading' || stat === 'saving') h = '<h2>Loading from Drive…</h2>';
  else if (stat === 'offline') h = '<h2>Can’t reach Drive</h2><div class="card"><p>There is no saved copy on this device yet. Check the connection and reload.</p></div>';
  else h = '<h2>Welcome to Richard Cookbook</h2><div class="card"><p>The Drive folder <b>Recipe Book Data</b> has no recipes yet. To bring your recipes in, choose the export file made by Recipe Book 2.7 on your PC (Settings → <i>Export everything</i>).</p><input type="file" id="w-file" accept=".json,application/json"><p class="help">Cheese recipes in the file are left out (they now live in Cheese Book). Pâté making-log entries become notes.</p></div>';
  m.innerHTML = h;
  if ($('#w-si')) $('#w-si').onclick = async () => { try { await Drive.signIn(); await syncNow(); } catch (e) { toast('Sign-in did not complete: ' + (e.message || e), true); } };
  if ($('#w-file')) $('#w-file').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const r = importAll(JSON.parse(await f.text())); await load(); startView(); render(); toast('Imported ' + r.recipes + ' recipes and ' + r.notes + ' notes' + (r.skipped.cheese ? ' (' + r.skipped.cheese + ' cheese recipes left out)' : '')); }
    catch (er) { toast(er.message, true); }
  };
}
function startView() {
  let c = null, last = null; try { c = localStorage.getItem('rc.coll'); } catch (e) {}
  V.coll = COLLS.some(x => x[0] === c) ? c : 'sausage'; V.page = 'recipe';
  try { last = localStorage.getItem('rc.last.' + V.coll); } catch (e) {}
  if (V.coll === 'cheese') V.page = 'cheese';
  else if (V.coll === 'library') V.page = 'library';
  else if (V.coll === 'parties') V.page = 'parties';
  else if (V.coll === 'notes') { V.page = 'note'; V.noteId = (S.notes[0] || {}).id || null; }
  else { const lr = last && recipeById(+last); V.id = lr && collOf(lr) === V.coll ? lr.id : (S.recipes.find(r => collOf(r) === V.coll) || {}).id || null; }
}
let lastPull = 0;
async function syncNow() {
  const ch = await pull(); lastPull = Date.now();
  if (ch) { await load(); if (!dirty && !V.edit) render(); }
  if (stat !== 'signin' && stat !== 'offline') await flushQ();
}

/* ---- click a column heading to sort any list: 1st click A-Z, 2nd Z-A, 3rd back to the original order ---- */
const tableSort = (function () {
  const states = {}; let queued = false;
  const OK_EDIT = new Set(['n-grid', 'cu-grid', 'u-grid']);
  const isNum = s => /^\s*[-+]?(\d[\d,]*\.?\d*|\.\d+)\s*%?\s*$/.test(s);
  const cellVal = c => { if (!c) return ''; const i = c.querySelector('input,select,textarea'); const v = i ? i.value : c.textContent; const t = String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); return /^[–—-]$/.test(t) ? '' : t; };
  const eligible = t => {
    if (t.dataset.nosort != null || t.querySelector('th.sortable,[rowspan]')) return false;
    if (t.classList.contains('edit') && !OK_EDIT.has(t.id)) return false;
    return !!t.tHead && t.tBodies.length === 1 && t.tHead.rows.length === 1;
  };
  const keyOf = t => { const card = t.closest('.card'), h2 = card && card.querySelector('h2'); return (t.id || '') + '|' + (h2 ? h2.textContent : '') + '|' + [...t.tHead.rows[0].cells].map(c => c.textContent.trim()).join('/'); };
  function order(run, st) {
    if (!st) return run.slice().sort((a, b) => a.dataset.i - b.dataset.i);
    const vals = run.map(r => cellVal(r.cells[st.col])), ne = vals.filter(v => v !== '');
    const numeric = ne.length > 0 && ne.every(isNum), key = v => numeric ? parseFloat(v.replace(/[,%\s]/g, '')) : v;
    return run.map((r, i) => ({ r, v: vals[i], i })).sort((a, b) => {
      if (a.v === '' || b.v === '') return a.v === b.v ? a.r.dataset.i - b.r.dataset.i : (a.v === '' ? 1 : -1);
      const x = key(a.v), y = key(b.v), c = numeric ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' });
      return (c * st.dir) || (a.r.dataset.i - b.r.dataset.i);
    }).map(o => o.r);
  }
  function apply(t, st) {
    const tb = t.tBodies[0], out = []; let run = [];
    const flush = () => { if (run.length) { out.push(...order(run, st)); run = []; } };
    for (const r of [...tb.rows]) { if (r.classList.contains('grp') || [...r.cells].some(c => c.colSpan > 1)) { flush(); out.push(r); } else run.push(r); }
    flush(); out.forEach(r => tb.appendChild(r));
  }
  function paint(t, st) { [...t.tHead.rows[0].cells].forEach((th, c) => { th.classList.remove('s-asc', 's-desc'); if (st && st.col === c) th.classList.add(st.dir > 0 ? 's-asc' : 's-desc'); }); }
  function setup(t) {
    t.dataset.sk = '1';
    if (!eligible(t)) return;
    [...t.tBodies[0].rows].forEach((r, i) => { r.dataset.i = i; });
    const key = keyOf(t); t.dataset.skey = key;
    [...t.tHead.rows[0].cells].forEach((th, c) => { if (!th.textContent.trim() || th.querySelector('input,select,button')) return; th.classList.add('srt'); th.dataset.c = c; th.title = 'Click to sort: A–Z, then Z–A, then the original order'; });
    if (states[key]) apply(t, states[key]); paint(t, states[key]);
  }
  const scan = () => { queued = false; document.querySelectorAll('table').forEach(t => { if (t.dataset.sk && t._sh === t.tHead && t._sb === t.tBodies[0]) return; setup(t); t._sh = t.tHead; t._sb = t.tBodies[0]; }); };
  document.addEventListener('click', e => {
    const th = e.target.closest && e.target.closest('th.srt'); if (!th) return;
    const t = th.closest('table'), key = t.dataset.skey, c = +th.dataset.c, cur = states[key];
    const nx = (!cur || cur.col !== c) ? { col: c, dir: 1 } : cur.dir === 1 ? { col: c, dir: -1 } : null;
    if (nx) states[key] = nx; else delete states[key];
    apply(t, nx); paint(t, nx);
  });
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(scan); } }).observe(document.body, { childList: true, subtree: true });
  return { reset() { Object.keys(states).forEach(k => delete states[k]); } };
})();
function toast(msg, err) {
  const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), err ? 6000 : 2600);
}
function modal(html, buttons) {
  return new Promise(resolve => {
    const o = document.createElement('div'); o.className = 'overlay';
    o.innerHTML = '<div class="modal">' + html + '<div class="row"></div></div>';
    const row = $('.row', o);
    const onKey = e => { if (e.key === 'Escape') close(null); };
    const close = v => { o.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    buttons.forEach(b => {
      const el = document.createElement('button'); el.className = 'btn ' + (b.cls || ''); el.textContent = b.label;
      el.onclick = () => close(typeof b.value === 'function' ? b.value(o) : b.value); row.appendChild(el);
    });
    document.addEventListener('keydown', onKey);
    o.addEventListener('mousedown', e => { if (e.target === o) close(null); });
    document.body.appendChild(o);
    const first = $('button.primary,button.danger', o); if (first) first.focus();
  });
}
const confirmBox = (html, yes, danger) => modal(html, [{label:'Cancel',value:false},{label:yes||'OK',value:true,cls:danger?'danger':'primary'}]);

