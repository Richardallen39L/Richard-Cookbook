'use strict';
/* ====================== top menu bar (File Edit View Make Tools Settings Help) ====================== */
(function () {
  const menus = $$('.menu'); let openM = null;
  const closeAll = () => { menus.forEach(m => { $('.mpanel', m).hidden = true; $('.mbtn', m).classList.remove('open'); }); openM = null; };
  const refresh = m => $$('[data-click]', m).forEach(b => { const t = document.getElementById(b.dataset.click); b.disabled = !t || t.disabled || t.hidden; });
  const open = m => { closeAll(); refresh(m); $('.mpanel', m).hidden = false; $('.mbtn', m).classList.add('open'); openM = m; };
  menus.forEach(m => {
    const b = $('.mbtn', m);
    b.onclick = e => { e.stopPropagation(); if (openM === m) closeAll(); else open(m); };
    b.onmouseenter = () => { if (openM && openM !== m) open(m); };
    m.addEventListener('click', e => {
      const it = e.target.closest('.mi'); if (!it || it.disabled) return; closeAll();
      if (it.dataset.click) { const t = document.getElementById(it.dataset.click); if (t) t.click(); }
      else if (it.dataset.settings) { V.stab = it.dataset.settings; go('settings'); }
    });
  });
  document.addEventListener('click', e => { if (!e.target.closest('.menu')) closeAll(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });
  const via = (a, b) => { $(a).onclick = () => $(b).click(); };
  via('#mi-new', '#b-new'); via('#mi-import', '#b-new'); via('#mi-search', '#b-search'); via('#mi-list', '#b-nav');
  via('#mi-back', '#nav-back'); via('#mi-fwd', '#nav-fwd');
  $('#mi-where').onclick = () => Library.openFinder();
  $('#mi-aiall').onclick = () => FB.batch();
  $('#mi-bulk').onclick = async () => { if (dirty && !(await confirmBox('<h3>Discard your changes?</h3>', 'Discard', true))) return; dirty = false; V.edit = false; V.draft = null; V.page = 'bulk'; render(); };
  $('#mi-about').onclick = () => toast('Richard Cookbook v' + VERSION + ', built on Recipe Book 4.0.0');
})();
