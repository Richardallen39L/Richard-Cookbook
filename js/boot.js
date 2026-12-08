'use strict';
$('#b-undo').onclick = () => Undo.undo(); $('#b-redo').onclick = () => Undo.redo();
$('#b-new').onclick = async () => { if (V.coll === 'cheese') { Cheese.newRecipe(); return; } if (V.coll === 'library') { Library.addBooks(); return; } if (V.coll === 'parties') { Parties.newEvent(); return; } if (dirty && !(await confirmBox('<h3>Discard your changes?</h3>', 'Discard', true))) return; if (V.coll === 'notes') newNote(); else newRecipe(); };
$('#b-salt').onclick = () => { V.fromSearch = false; V.salt.tab = TABIDS.has(V.coll) && V.coll !== 'notes' && V.coll !== 'library' && V.coll !== 'parties' ? V.coll : 'sausage'; go('salt'); };
$('#b-fat').onclick = () => { V.fromSearch = false; V.fat.tab = TABIDS.has(V.coll) && V.coll !== 'notes' && V.coll !== 'library' && V.coll !== 'parties' ? V.coll : 'all'; go('fat'); };
$('#b-ranges').onclick = () => go('ranges');
$('#b-search').onclick = () => { V.fromSearch = false; go('search'); };
$('#b-refs').onclick = () => go('refs');
$('#b-settings').onclick = () => go('settings');
(function () {
  const app = $('#app'), set = c => { app.classList.toggle('nc', c); try { localStorage.setItem('rc:nav', c ? '1' : '0'); } catch (e) {} };
  let c = false; try { c = localStorage.getItem('rc:nav') === '1'; } catch (e) {}
  set(c); $('#b-nav').onclick = () => set(!app.classList.contains('nc'));
})();
$('#b-quit').onclick = async () => {
  if (dirty && !confirm('You have unsaved changes on this page. Quit anyway?')) return;
  const t0 = Date.now();
  while ((Q.length || busy) && stat !== 'signin' && stat !== 'offline' && Date.now() - t0 < 8000) { if (!busy) flushQ(); await new Promise(r => setTimeout(r, 300)); }
  if (Q.length && !confirm(Q.length + ' change(s) are not saved to Drive yet. They stay on this device and are sent next time. Quit anyway?')) return;
  dirty = false;
  const left = Q.length;
  try { window.open('', '_self'); window.close(); } catch (e) {}
  setTimeout(() => {
    if (document.getElementById('quit-screen')) return;
    const o = document.createElement('div'); o.id = 'quit-screen';
    o.style.cssText = 'position:fixed;inset:0;z-index:999;background:var(--bg);color:var(--ink);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;padding:24px';
    o.innerHTML = '<h1 style="margin:0;color:var(--title)">Richard Cookbook is closed</h1><p style="max-width:520px;margin:0">' + (left ? left + ' change(s) are kept on this device and will be sent to Drive next time.' : 'Everything is saved.') + ' The browser does not let a page close its own tab, so close this tab or window now (Ctrl+W on a PC; on a tablet swipe the app away).</p><button class="btn primary" id="quit-back">Back to Richard Cookbook</button>';
    document.body.appendChild(o); $('#quit-back').onclick = () => o.remove();
  }, 400);
};
$('#q').oninput = () => renderList();
$('#q').onkeydown = e => { if (e.key === 'Enter' && $('#q').value.trim()) { e.preventDefault(); V.sf.q = $('#q').value.trim(); V.fromSearch = false; go('search'); } };
$('#filter').onchange = () => renderList();
let lastRenew = 0;   // the first tap after the Google sign-in has run out renews it (a tap is when the browser allows the sign-in window)
['pointerdown', 'keydown'].forEach(t => document.addEventListener(t, () => {
  if (!Drive.renew || Date.now() - lastRenew < 60000) return;
  const p = Drive.renew(); if (!p) return; lastRenew = Date.now();
  p.then(() => { if (stat === 'signin') syncNow().catch(() => {}); }).catch(() => {});
}, true));
$('#nav-back').onclick = () => navGo(-1); $('#nav-fwd').onclick = () => navGo(1);
document.addEventListener('keydown', e => { if (!e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return; if (e.target && e.target.tagName === 'TEXTAREA') return; e.preventDefault(); navGo(e.key === 'ArrowLeft' ? -1 : 1); });
['mousedown', 'mouseup'].forEach(t => window.addEventListener(t, e => { if (e.button !== 3 && e.button !== 4) return; e.preventDefault(); if (t === 'mouseup') navGo(e.button === 3 ? -1 : 1); }));
$('#list').onclick = e => { const a = e.target.closest('a[data-id],a[data-note],a[data-page]'); if (!a) return; V.fromSearch = false; if (a.dataset.id) go('recipe', +a.dataset.id); else if (a.dataset.note) { V.noteId = +a.dataset.note; go('note'); } else go(a.dataset.page); };
window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
(async function boot() {
  try {
    await load(); startView(); window.__rbReady = true; render();
    setStat('loading'); if (Drive.init) Drive.init();
    const had = S.recipes.length + S.notes.length;
    await syncNow(); scheduleCatalogue(3000);
    if (!had && (S.recipes.length + S.notes.length)) { startView(); render(); }
    else if (needWelcome()) renderWelcome();
  } catch (e) {
    $('#main').innerHTML = '<div class="empty">Could not load your recipes: ' + esc(e.message) + '</div>';
  }
  $('#sync').onclick = async () => { if (stat === 'signin') { try { await Drive.signIn(); await syncNow(); } catch (e) { toast('Sign-in did not complete', true); } } else showDiag(); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastPull > 30000) syncNow(); });
  window.addEventListener('online', () => syncNow());
  setInterval(() => { if (!document.hidden && !dirty && Date.now() - lastPull > 120000) syncNow(); }, 60000);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
