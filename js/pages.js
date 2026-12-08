'use strict';
/* ====================== notes ====================== */
const linkify = t => esc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
function newNote() {
  V.coll = 'notes'; V.page = 'note'; V.edit = true; dirty = false;
  V.draft = { id: 0, title: '', kind: 'Notes', body: '', file_path: '' };
  render();
}
function renderNote() {
  const m = $('#main');
  if (V.edit && V.draft) return renderNoteEditor();
  const n = S.notes.find(x => x.id === V.noteId) || S.notes[0];
  if (!n) { m.innerHTML = '<div class="empty">No notes yet.<br><br><button class="btn primary" id="first-note">＋ Add a note</button></div>'; $('#first-note').onclick = newNote; return; }
  V.noteId = n.id; m.style.setProperty('--cat', catColour(n.kind));
  m.innerHTML = `<div class="rhead"><h1>${esc(n.title)}</h1>
    <div class="actions noprint"><button class="btn small" id="n-edit">✎ Edit</button><button class="btn small" id="n-print">Print</button><button class="btn small danger" id="n-del">Delete</button></div>
    <div class="meta"><span class="pill">${esc(n.kind)}</span> &nbsp;Last saved ${esc(n.updated_at)}</div></div>
  ${n.file_path ? `<div class="card noprint"><h2>File</h2><div class="filebar"><code>${esc(linkName(n.file_path))}</code><button class="btn small primary" id="n-open">Open file</button><button class="btn small" id="n-folder">Show in folder</button></div></div>` : ''}
  ${n.body.trim() ? `<div class="card"><div class="nbody">${linkify(n.body)}</div></div>` : ''}`;
  addBackBar();
  $('#n-edit').onclick = () => { V.edit = true; V.draft = clone(n); dirty = false; renderNote(); };
  $('#n-print').onclick = () => window.print();
  if ($('#n-open')) { $('#n-open').onclick = () => openFile(n.file_path); $('#n-folder').onclick = () => openFile(n.file_path, true); }
  $('#n-del').onclick = async () => {
    if (!(await confirmBox('<h3>Delete “' + esc(n.title) + '”?</h3><p>This note is deleted for good (a backup copy of the database is made every day). The original file, if there is one, is not touched.</p>', 'Delete', true))) return;
    try { await api('DELETE', '/api/notes/' + n.id); await load(); V.noteId = null; toast('Deleted'); render(); } catch (e) { toast(e.message, true); }
  };
}
function renderNoteEditor() {
  const d = V.draft, m = $('#main'), isNew = !d.id;
  const kinds = Array.from(new Set(['Notes', 'Menus & events', 'Books & articles', 'Logs & workbooks', 'Correspondence'].concat(S.notes.map(n => n.kind)))).sort();
  m.innerHTML = `<div class="rhead"><h1>${isNew ? 'New note' : 'Edit: ' + esc(d.title)}</h1>
    <div class="actions"><button class="btn primary" id="ne-save">Save</button><button class="btn" id="ne-cancel">Cancel</button></div></div>
  <div class="card"><div class="form-grid">
    <label class="f">Title<input id="ne-title" value="${esc(d.title)}"></label>
    <label class="f">Group<input id="ne-kind" list="dl-kind" value="${esc(d.kind)}"></label>
    <label class="f">Linked file (a file name or path; Open file finds it in your Drive)<input id="ne-file" value="${esc(d.file_path)}" placeholder="e.g. Bacon and Sausage/Books/DJ-Rubs.pdf"></label></div>
    <datalist id="dl-kind">${kinds.map(k => '<option value="' + esc(k) + '">').join('')}</datalist>
    <label class="f">Text<textarea id="ne-body" rows="18">${esc(d.body)}</textarea></label>
    <p class="help">Keep the text of your own notes here. For books and articles that you do not want copied into the app, just link the file.</p></div>
  <div class="card"><h2>Link a file</h2><div class="dropzone" id="ne-drop">Drop a file here (any kind: .pdf, .docx, a photo…), or <button class="btn small" id="ne-choose" type="button">Choose file…</button> <button class="btn small" id="ne-photo" type="button">📷 Photo…</button>
    <input type="file" id="ne-fp" hidden><input type="file" id="ne-pp" accept="image/*" capture="environment" hidden></div>
    <label class="chk" style="display:inline-flex;gap:6px;align-items:center;margin-top:8px"><input type="checkbox" id="ne-copytext" style="width:auto"> Also copy its text into the note (.txt, .docx, .pdf; photos are read by text recognition)</label>
    <p class="help">A copy of the file goes into Drive (Recipe Book Data/files) and is linked to this note, replacing any linked file. The title is filled in from the file name if it is empty.</p></div>`;
  const mark = () => { dirty = true; };
  $('#ne-title').oninput = e => { d.title = e.target.value; mark(); }; $('#ne-kind').oninput = e => { d.kind = e.target.value; mark(); };
  $('#ne-file').oninput = e => { d.file_path = e.target.value; mark(); }; $('#ne-body').oninput = e => { d.body = e.target.value; mark(); };
  const useFile = async f => {
    if (!f) return;
    try {
      toast('Copying ' + f.name + ' to Drive…'); d.file_path = await storeSourceFile(f); $('#ne-file').value = d.file_path;
      if (!d.title.trim()) { d.title = f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim(); $('#ne-title').value = d.title; }
      if ($('#ne-copytext').checked) {
        const ext = (f.name.match(/\.[^.]+$/) || [''])[0].toLowerCase();
        if (!['.pdf', '.docx', '.txt', '.text', '.md'].concat(IMG_EXT).includes(ext)) toast('Linked. Text can only be copied from .txt, .docx, .pdf and photos.', true);
        else { const ex = await extractFile(f); d.body = (d.body.trim() ? d.body.replace(/\s+$/, '') + '\n\n' : '') + ex.text.trim(); $('#ne-body').value = d.body; toast('Linked, and the text copied in. Save the note to keep it.'); }
      } else toast('Linked. Save the note to keep it.');
      mark();
    } catch (e) { if (!e.silent) toast('The file was not linked: ' + e.message, true); }
  };
  { const dz = $('#ne-drop');
    $('#ne-choose').onclick = () => $('#ne-fp').click(); $('#ne-photo').onclick = () => $('#ne-pp').click();
    $('#ne-fp').onchange = $('#ne-pp').onchange = e => useFile(e.target.files[0]);
    ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('over'); }));
    dz.addEventListener('drop', e => useFile(e.dataTransfer && e.dataTransfer.files[0])); }
  $('#ne-cancel').onclick = async () => {
    if (dirty && !(await confirmBox('<h3>Discard your changes?</h3>', 'Discard', true))) return;
    dirty = false; V.edit = false; V.draft = null; render();
  };
  $('#ne-save').onclick = async () => {
    if (!d.title.trim()) { toast('Give the note a title first', true); return; }
    try {
      const out = d.id ? await api('PUT', '/api/notes/' + d.id, d) : await api('POST', '/api/notes', d);
      await load(); dirty = false; V.edit = false; V.draft = null; V.noteId = out.id; render(); toast('Saved');
    } catch (e) { toast(e.message, true); }
  };
}


/* ====================== tabs and categories (Settings) ====================== */
const tabCounts = () => { const c = {}; S.recipes.forEach(r => { const k = collOf(r); c[k] = (c[k] || 0) + 1; }); return c; };
async function saveTabs(list) {
  try { await api('PUT', '/api/settings', { tabs: list }); await load(); render(); toast('Tabs saved'); } catch (e) { toast(e.message, true); }
}
function drawTabsCard() {
  const card = $('#tabs-card'), tabs = clone(tabList()), cnt = tabCounts();
  card.innerHTML = `<h2>Tabs</h2>
    <p class="help">Each tab is its own recipe book. Edit a name or icon to rename it (the change saves when you leave the box), use ↑ ↓ to reorder, or add a new tab. Deleting a tab moves its recipes to the tab you choose. The Sausage tab (it has the salt checks) and the Notes tab cannot be deleted.</p>
    <table class="edit" style="max-width:820px"><tbody>${tabs.map((t, k) => `<tr data-k="${k}">
      <td><input class="tb-emoji" value="${esc(t.emoji || '')}" style="width:50px;text-align:center" maxlength="4" title="Icon (an emoji)"></td>
      <td><input class="tb-label" value="${esc(t.label)}" style="width:200px"></td>
      <td class="muted" style="white-space:nowrap">${cnt[t.id] || 0} recipes</td>
      <td style="white-space:nowrap"><button class="btn small tb-up" ${k ? '' : 'disabled'}>↑</button> <button class="btn small tb-dn" ${k < tabs.length - 1 ? '' : 'disabled'}>↓</button></td>
      <td>${t.id === 'sausage' ? '<span class="muted">built in</span>' : `<span ${cnt[t.id] ? '' : 'hidden'}>move recipes to <select class="tb-to">${tabs.filter(x => x.id !== t.id).map(x => `<option value="${esc(x.id)}" ${x.id === 'other' ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select></span> <button class="btn small danger tb-del">Delete tab</button>`}</td></tr>`).join('')}</tbody></table>
    <div class="row-inline" style="margin-top:12px"><input id="tb-new-emoji" placeholder="🍞" style="width:50px;text-align:center" maxlength="4" title="Icon (an emoji)"><input id="tb-new-label" placeholder="New tab name, e.g. Bread" style="width:230px"><button class="btn primary" id="tb-add">Add tab</button></div>`;
  $$('#tabs-card tr[data-k]').forEach(tr => {
    const k = +tr.dataset.k;
    $('.tb-emoji', tr).onchange = e => { tabs[k].emoji = e.target.value.trim(); saveTabs(tabs); };
    $('.tb-label', tr).onchange = e => { const v = e.target.value.trim(); if (!v) { toast('A tab needs a name', true); drawTabsCard(); return; } tabs[k].label = v; saveTabs(tabs); };
    $('.tb-up', tr).onclick = () => { [tabs[k - 1], tabs[k]] = [tabs[k], tabs[k - 1]]; saveTabs(tabs); };
    $('.tb-dn', tr).onclick = () => { [tabs[k + 1], tabs[k]] = [tabs[k], tabs[k + 1]]; saveTabs(tabs); };
    const del = $('.tb-del', tr);
    if (del) del.onclick = async () => {
      const t = tabs[k], to = $('.tb-to', tr).value, n = cnt[t.id] || 0, dest = tabs.find(x => x.id === to);
      if (!(await confirmBox('<h3>Delete the tab “' + esc(t.label) + '”?</h3><p>' + (n ? n + ' recipe' + (n === 1 ? '' : 's') + ' will be moved to “' + esc(dest.label) + '”. ' : 'It has no recipes. ') + 'Nothing else is lost.</p>', 'Delete tab', true))) return;
      try {
        await api('POST', '/api/tabs/delete', { id: t.id, to, tabs: tabs.filter((_, j) => j !== k) });
        if (V.coll === t.id) V.coll = to;
        await load(); render(); toast('Tab deleted');
      } catch (e) { toast(e.message, true); }
    };
  });
  $('#tb-add').onclick = () => {
    const label = $('#tb-new-label').value.trim(); if (!label) { toast('Give the new tab a name', true); return; }
    if (tabs.some(t => t.label.toLowerCase() === label.toLowerCase())) { toast('There is already a tab with that name', true); return; }
    tabs.push({ id: 't' + Date.now().toString(36), label, emoji: $('#tb-new-emoji').value.trim() });
    saveTabs(tabs);
  };
}
function drawCatsCard() {
  const card = $('#cats-card'), tabs = tabList();
  if (!V.catTab || !tabs.some(t => t.id === V.catTab)) V.catTab = tabs[0].id;
  const cats = categoriesFor(V.catTab), cnt = {};
  S.recipes.forEach(r => { if (collOf(r) === V.catTab) cnt[r.category || ''] = (cnt[r.category || ''] || 0) + 1; });
  card.innerHTML = `<h2>Categories</h2>
    <p class="help">Categories group the recipes in the list on the left of each tab. Pick a tab, then rename, delete or add categories. Renaming to the name of an existing category merges them.</p>
    <label class="f" style="max-width:260px">Tab<select id="ct-tab">${tabs.map(t => `<option value="${esc(t.id)}" ${t.id === V.catTab ? 'selected' : ''}>${esc((t.emoji ? t.emoji + ' ' : '') + t.label)}</option>`).join('')}</select></label>
    <table class="edit" style="max-width:760px;margin-top:10px"><tbody>${cats.map((c, k) => `<tr data-c="${esc(c)}">
      <td><input class="ct-name" value="${esc(c)}" style="width:220px"></td><td class="muted" style="white-space:nowrap">${cnt[c] || 0} recipes</td>
      <td><span ${cnt[c] ? '' : 'hidden'}>move recipes to <select class="ct-to"><option value="">(no category)</option>${cats.filter(x => x !== c).map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('')}</select></span> <button class="btn small danger ct-del">Delete</button></td></tr>`).join('') || '<tr><td class="muted">No categories in this tab yet.</td></tr>'}</tbody></table>
    ${cnt[''] ? `<p class="help">${cnt['']} recipe${cnt[''] === 1 ? ' has' : 's have'} no category.</p>` : ''}
    <div class="row-inline" style="margin-top:12px"><input id="ct-new" placeholder="New category name" style="width:230px"><button class="btn primary" id="ct-add">Add category</button></div>`;
  const act = async (body, msg) => { try { await api('POST', '/api/categories', Object.assign({ collection: V.catTab }, body)); await load(); render(); toast(msg); } catch (e) { toast(e.message, true); } };
  $('#ct-tab').onchange = e => { V.catTab = e.target.value; drawCatsCard(); };
  $$('#cats-card tr[data-c]').forEach(tr => {
    const c = tr.dataset.c;
    $('.ct-name', tr).onchange = e => { const v = e.target.value.trim(); if (!v) { toast('A category needs a name', true); drawCatsCard(); return; } if (v !== c) act({ action: 'rename', from: c, to: v }, 'Renamed'); };
    $('.ct-del', tr).onclick = async () => {
      const to = $('.ct-to', tr).value, n = cnt[c] || 0;
      if (!(await confirmBox('<h3>Delete the category “' + esc(c) + '”?</h3><p>' + (n ? n + ' recipe' + (n === 1 ? '' : 's') + ' will be moved to ' + (to ? '“' + esc(to) + '”' : 'no category') + '. ' : '') + 'No recipe is deleted.</p>', 'Delete category', true))) return;
      act({ action: 'delete', from: c, to }, 'Category deleted');
    };
  });
  $('#ct-add').onclick = () => { const v = $('#ct-new').value.trim(); if (!v) { toast('Give the category a name', true); return; } act({ action: 'add', to: v }, 'Category added'); };
}

/* ====================== search ====================== */
const SF_DEFAULT = () => ({ q: '', inName: true, inIng: true, inMethod: true, inNotes: true, tabs: {}, notes: true, cat: '', has: '', not: '', salt: '', fat: '', saltMin: '', saltMax: '', fatMin: '', fatMax: '', fav: false, sort: 'name' });
V.sf = SF_DEFAULT(); V.fromSearch = false;
function sfTokens(q) {
  const inc = [], exc = []; const rx = /(-?)"([^"]+)"|(-?)(\S+)/g; let m;
  while ((m = rx.exec(q || ''))) { const neg = m[1] || m[3], w = plain(m[2] || m[4]).trim(); if (w) (neg ? exc : inc).push(w); }
  return { inc, exc };
}
const sfList = s => plain(s).split(/[,;]/).map(x => x.trim()).filter(Boolean);
function hl(text, toks) {
  const t = String(text || ''), p = plain(t); if (!toks.length || p.length !== t.length) return esc(t);
  const mark = new Array(t.length).fill(false);
  toks.forEach(w => { let i = p.indexOf(w); while (i >= 0 && w) { for (let k = i; k < i + w.length; k++) mark[k] = true; i = p.indexOf(w, i + w.length); } });
  let out = '', open = false;
  for (let k = 0; k < t.length; k++) { if (mark[k] && !open) { out += '<mark>'; open = true; } if (!mark[k] && open) { out += '</mark>'; open = false; } out += esc(t[k]); }
  return out + (open ? '</mark>' : '');
}
function snippet(text, toks) {
  const t = String(text || ''), p = plain(t); if (p.length !== t.length) return '';
  for (const w of toks) { const i = p.indexOf(w); if (i >= 0) { const a = Math.max(0, i - 40), b = Math.min(t.length, i + w.length + 60); return (a ? '…' : '') + hl(t.slice(a, b), toks) + (b < t.length ? '…' : ''); } }
  return '';
}
const chipCls = { low: 'g', ok: 'g', med: 'a', high: 'r' };
function sfSaltLevel(r, an) {
  if (collOf(r) === 'sausage') { const s = calc(r, 1).status; return s === 'low' ? 'low' : s === 'ok' ? 'ok' : s === 'high' ? 'high' : ''; }
  const s = saltStatusOther(an, collOf(r)); return s === 'unk' ? 'low' : (s === 'na' ? '' : s);
}
function sfRun() {
  const f = V.sf, { inc, exc } = sfTokens(f.q), has = sfList(f.has), not = sfList(f.not);
  const num = x => (String(x).trim() === '' || isNaN(+x) ? null : +x);
  const sMin = num(f.saltMin), sMax = num(f.saltMax), fMin = num(f.fatMin), fMax = num(f.fatMax);
  const recipeOnly = !!(has.length || not.length || f.salt || f.fat || sMin != null || sMax != null || fMin != null || fMax != null || f.fav || f.cat);
  const res = [];
  S.recipes.forEach(r => {
    const c = collOf(r); if (f.tabs[c] === false) return;
    if (f.cat && (r.category || '') !== f.cat) return;
    if (f.fav && !r.favorite) return;
    const names = r.ingredients.map(i => plain(i.name));
    if (has.some(x => !names.some(n => n.includes(x)))) return;
    if (not.some(x => names.some(n => n.includes(x)))) return;
    const hay = [];
    if (f.inName) hay.push(plain(r.name + ' ' + (r.category || '')));
    if (f.inIng) hay.push(plain(r.ingredients.map(i => i.name + ' ' + (i.grp || '') + ' ' + (i.note || '')).join(' | ')));
    if (f.inMethod) hay.push(plain(r.method || ''));
    if (f.inNotes) hay.push(plain((r.notes || '') + ' ' + (r.source || '')));
    const H = hay.join(' ¦ ');
    if (inc.some(t => !H.includes(t)) || exc.some(t => H.includes(t))) return;
    const an = saltAnalysis(r, 1), sl = sfSaltLevel(r, an), fl = fatStatus(an.fatPct, c);
    const sp = c === 'sausage' ? calc(r, 1).pct : an.pct;
    if (f.salt && (sl === 'ok' ? 'med' : sl) !== f.salt) return;
    if (f.fat && fl !== f.fat) return;
    if (sMin != null && (sp == null || sp < sMin)) return; if (sMax != null && (sp == null || sp > sMax)) return;
    if (fMin != null && (an.fatPct == null || an.fatPct < fMin)) return; if (fMax != null && (an.fatPct == null || an.fatPct > fMax)) return;
    const toks = inc.concat(has);
    const ingHit = toks.length ? r.ingredients.filter(i => toks.some(t => plain(i.name).includes(t))).slice(0, 3).map(i => i.name) : [];
    let snip = ''; if (inc.length && !ingHit.length) snip = snippet(r.method || '', inc) || snippet(r.notes || '', inc);
    res.push({ kind: 'recipe', r, c, an, sp, sl, fl, ingHit, snip, toks: inc });
  });
  if (f.notes && f.tabs.notes !== false && !recipeOnly) S.notes.forEach(n => {
    const hay = []; if (f.inName) hay.push(plain(n.title + ' ' + n.kind)); if (f.inNotes) hay.push(plain(n.body + ' ' + n.file_path));
    const H = hay.join(' ¦ ');
    if (inc.some(t => !H.includes(t)) || exc.some(t => H.includes(t))) return;
    res.push({ kind: 'note', n, snip: inc.length ? snippet(n.body, inc) : '', toks: inc });
  });
  const key = { name: x => (x.kind === 'recipe' ? x.r.name : x.n.title).toLowerCase(), tab: x => (x.kind === 'recipe' ? TAB_ORDER(x.c) + x.r.name.toLowerCase() : '~' + x.n.title.toLowerCase()) };
  const num2 = (x, k) => x.kind === 'recipe' ? (k === 'salt' ? x.sp : x.an.fatPct) : null;
  const s = f.sort;
  res.sort((a, b) => {
    if (s === 'name' || s === 'tab') return key[s](a).localeCompare(key[s](b));
    const k = s.startsWith('salt') ? 'salt' : 'fat', va = num2(a, k), vb = num2(b, k), asc = s.endsWith('Asc');
    if (va == null && vb == null) return 0; if (va == null) return 1; if (vb == null) return -1; return asc ? va - vb : vb - va;
  });
  return res;
}
const TAB_ORDER = id => String(Math.max(0, COLLS.findIndex(x => x[0] === id)) + 10);
function sfDraw() {
  const f = V.sf, res = sfRun(), box = $('#sf-res'); if (!box) return;
  const { inc } = sfTokens(f.q), shown = res.slice(0, 250);
  $('#sf-count').textContent = res.length + (res.length === 1 ? ' result' : ' results') + (res.length > 250 ? ' (showing the first 250)' : '');
  box.innerHTML = shown.map(x => {
    if (x.kind === 'note') return '<a class="sr" style="--cat:' + catColour(x.n.kind) + '" data-note="' + x.n.id + '"><div><b>' + hl(x.n.title, inc) + '</b> <span class="pill">Note</span> <span class="pill">' + esc(x.n.kind) + '</span>' + (x.n.file_path ? ' <span class="pill">file</span>' : '') + '</div>' + (x.snip ? '<div class="sr-m">' + x.snip + '</div>' : '') + '</a>';
    const r = x.r, sc = x.c === 'sausage' ? chipCls[x.sl] || 'n' : chipCls[x.sl] || 'n', fc = chipCls[x.fl] || 'n';
    const saltChip = x.sp == null ? '<span class="chip n" title="No salt figure">Salt –</span>' : '<span class="chip ' + sc + '" title="' + (x.c === 'sausage' ? 'Total salt, % of meat and fat' : 'Salt, g per 100 g') + '">Salt ' + fmtNum(r2(x.sp), 2) + '%</span>';
    const fatChip = x.an.fatPct == null ? '<span class="chip n" title="No fat figure">Fat –</span>' : '<span class="chip ' + fc + '" title="Fat, g per 100 g">Fat ' + fmtNum(r1(x.an.fatPct), 1) + '%</span>';
    const more = x.ingHit.length ? '<span>' + x.ingHit.map(n => hl(n, x.toks.concat(sfList(f.has)))).join(' · ') + '</span>' : (x.snip ? '<span>' + x.snip + '</span>' : '');
    return '<a class="sr" style="--cat:' + catColour(r.category || 'x') + '" data-id="' + r.id + '"><div><b>' + hl(r.name, inc) + '</b> <span class="pill">' + esc(COLL_NAME[x.c] || x.c) + '</span>' + (r.category ? ' <span class="pill">' + esc(r.category) + '</span>' : '') + (r.favorite ? ' <span class="star">★</span>' : '') + '</div><div class="sr-m">' + saltChip + fatChip + more + '</div></a>';
  }).join('') || '<div class="empty">Nothing matches. Try fewer words or clear a filter.</div>';
}
function sfCatOptions() {
  const f = V.sf, st = new Set(); searchTabs().forEach(t => { if (f.tabs[t.id] !== false) categoriesFor(t.id).forEach(c => st.add(c)); });
  const cats = Array.from(st).sort((a, b) => a.localeCompare(b)); if (f.cat && !st.has(f.cat)) f.cat = '';
  return '<option value="">Any category</option>' + cats.map(c => '<option value="' + esc(c) + '" ' + (c === f.cat ? 'selected' : '') + '>' + esc(c) + '</option>').join('');
}
const searchTabs = () => tabList().concat([{ id: 'cheese', label: 'Cheese', emoji: '🧀' }]);
function renderSearch() {
  const m = $('#main'), f = V.sf;
  const chk = (id, label, on) => '<label class="chk"><input type="checkbox" id="' + id + '" ' + (on ? 'checked' : '') + '> ' + label + '</label>';
  const lvl = (id, sel) => '<select id="' + id + '"><option value="">Any</option><option value="low" ' + (sel === 'low' ? 'selected' : '') + '>Low</option><option value="med" ' + (sel === 'med' ? 'selected' : '') + '>Medium</option><option value="high" ' + (sel === 'high' ? 'selected' : '') + '>High</option></select>';
  const numIn = (id, v, ph) => '<input id="' + id + '" type="number" step="0.1" min="0" value="' + esc(v) + '" placeholder="' + ph + '" style="width:80px">';
  m.innerHTML = `<div class="rhead"><h1>Search</h1><div class="actions"><button class="btn" id="sf-clear">Clear all</button></div><div class="meta">Searches every tab and the notes. All the words you type must be found; put a phrase in "quotes" and a minus in front of a word to leave it out (for example <code>chicken -cream</code>).</div></div>
  <div class="card">
    <label class="f">Words<input id="sf-q" value="${esc(f.q)}" placeholder="e.g. venison pie, or &quot;red wine&quot; -vinegar" autocomplete="off" spellcheck="false"></label>
    <div class="sfrow"><span class="lbl">Look in</span>${chk('sf-in-name', 'names and categories', f.inName)}${chk('sf-in-ing', 'ingredients', f.inIng)}${chk('sf-in-method', 'method', f.inMethod)}${chk('sf-in-notes', 'notes and file names', f.inNotes)}</div>
    <div class="sfrow"><span class="lbl">Tabs</span>${searchTabs().map(t => chk('sf-tab-' + t.id, esc((t.emoji ? t.emoji + ' ' : '') + t.label), f.tabs[t.id] !== false)).join('')}${chk('sf-notes', '📝 Notes', f.notes)}</div>
    <div class="sfgrid">
      <label class="f">Category<select id="sf-cat">${sfCatOptions()}</select></label>
      <label class="f">Must contain ingredients<input id="sf-has" value="${esc(f.has)}" placeholder="e.g. garlic, lemon" autocomplete="off"></label>
      <label class="f">Must not contain<input id="sf-not" value="${esc(f.not)}" placeholder="e.g. cream, nuts" autocomplete="off"></label>
      <label class="f">Salt level ${lvl('sf-salt', f.salt)}</label>
      <label class="f">Fat level ${lvl('sf-fat', f.fat)}</label>
      <label class="f">Sort by<select id="sf-sort">${[['name', 'Name'], ['tab', 'Tab, then name'], ['saltDesc', 'Salt: highest first'], ['saltAsc', 'Salt: lowest first'], ['fatDesc', 'Fat: highest first'], ['fatAsc', 'Fat: lowest first']].map(o => '<option value="' + o[0] + '" ' + (f.sort === o[0] ? 'selected' : '') + '>' + o[1] + '</option>').join('')}</select></label>
    </div>
    <div class="sfrow"><span class="lbl">Salt %</span>from ${numIn('sf-smin', f.saltMin, 'any')} to ${numIn('sf-smax', f.saltMax, 'any')}
      <span class="lbl" style="margin-left:14px">Fat %</span>from ${numIn('sf-fmin', f.fatMin, 'any')} to ${numIn('sf-fmax', f.fatMax, 'any')}
      <span style="margin-left:14px">${chk('sf-fav', '★ Favourites only', f.fav)}</span></div>
    <p class="help" style="margin-bottom:0">Salt level on the Sausage tab compares each recipe with its own target range (low = below it, medium = within it). On the other tabs it uses the traffic-light limits in Settings. Salt % and Fat % use the same figures that appear at the top of each recipe. Notes are left out when a recipe-only filter is used.</p>
  </div>
  <div class="muted" id="sf-count" style="margin:4px 2px 8px"></div><div id="sf-res"></div>`;
  const bind = (id, k, kind) => { const el = $(id); el.oninput = el.onchange = () => { f[k] = kind === 'c' ? el.checked : el.value; if (k === 'q') {} sfDraw(); }; };
  bind('#sf-q', 'q'); bind('#sf-in-name', 'inName', 'c'); bind('#sf-in-ing', 'inIng', 'c'); bind('#sf-in-method', 'inMethod', 'c'); bind('#sf-in-notes', 'inNotes', 'c');
  bind('#sf-notes', 'notes', 'c'); bind('#sf-cat', 'cat'); bind('#sf-has', 'has'); bind('#sf-not', 'not'); bind('#sf-salt', 'salt'); bind('#sf-fat', 'fat'); bind('#sf-sort', 'sort');
  bind('#sf-smin', 'saltMin'); bind('#sf-smax', 'saltMax'); bind('#sf-fmin', 'fatMin'); bind('#sf-fmax', 'fatMax'); bind('#sf-fav', 'fav', 'c');
  searchTabs().forEach(t => { const el = $('#sf-tab-' + t.id); el.onchange = () => { f.tabs[t.id] = el.checked; $('#sf-cat').innerHTML = sfCatOptions(); sfDraw(); }; });
  $('#sf-clear').onclick = () => { V.sf = SF_DEFAULT(); renderSearch(); $('#sf-q').focus(); };
  $('#sf-res').onclick = e => {
    const a = e.target.closest('a[data-id],a[data-note]'); if (!a) return; V.fromSearch = true;
    if (a.dataset.id) go('recipe', +a.dataset.id); else { V.noteId = +a.dataset.note; go('note'); }
  };
  sfDraw(); if (!f.q) $('#sf-q').focus();
}
function addBackBar() {
  if (!V.fromSearch) return; const m = $('#main');
  m.insertAdjacentHTML('afterbegin', '<p class="backbar noprint"><a href="#" id="back-search">← Back to the search results</a></p>');
  $('#back-search').onclick = e => { e.preventDefault(); V.fromSearch = false; go('search'); };
}

/* ====================== salt report ====================== */
V.rs = { salt: { key: 'name', dir: 1 }, fat: { key: 'name', dir: 1 } }; V.salt = { tab: 'sausage' }; V.fat = { tab: 'all', level: '' };
const NUM_KEYS = new Set(['pct', 'level', 'total', 'fat', 'counted']);
function thSort(rep, key, label, cls) { const s = V.rs[rep]; return '<th class="sortable ' + (cls || '') + '" data-sort="' + rep + ':' + key + '" title="Click to sort">' + label + (s.key === key ? (s.dir > 0 ? ' ▲' : ' ▼') : '') + '</th>'; }
function bindSort(rep, redraw) {
  $$('th[data-sort^="' + rep + ':"]').forEach(th => th.onclick = () => {
    const k = th.dataset.sort.split(':')[1], s = V.rs[rep];
    const d = s.def || (s.def = { key: s.key, dir: s.dir }), first = NUM_KEYS.has(k) ? -1 : 1;
    if (s.key === k) { if (s.dir === first) s.dir = -first; else { s.key = d.key; s.dir = d.dir; } } else { s.key = k; s.dir = first; }
    redraw();
  });
}
function sortRows(rep, rows, get) {
  const s = V.rs[rep], g = get[s.key] || get.name;
  return rows.slice().sort((a, b) => {
    const x = g(a), y = g(b);
    if (x == null && y == null) return a.r.name.localeCompare(b.r.name);
    if (x == null) return 1; if (y == null) return -1;
    const c = typeof x === 'string' ? x.localeCompare(y) : x - y;
    return c * s.dir || a.r.name.localeCompare(b.r.name);
  });
}
const tabSelectHtml = (id, sel) => '<select id="' + id + '"><option value="all" ' + (sel === 'all' ? 'selected' : '') + '>All tabs</option>' + tabList().map(t => '<option value="' + esc(t.id) + '" ' + (sel === t.id ? 'selected' : '') + '>' + esc((t.emoji ? t.emoji + ' ' : '') + t.label) + '</option>').join('') + '</select>';
const LEVEL_RANK = { high: 3, med: 2, ok: 2, low: 1, na: 0 };
const LEVEL_TXT = { high: 'High', med: 'Medium', ok: 'OK', low: 'Low', na: '–' };
function saltRowsFor(tab) {
  return S.recipes.filter(r => tab === 'all' || collOf(r) === tab).map(r => {
    const c = collOf(r), an = saltAnalysis(r, 1);
    if (c === 'sausage') { const k = calc(r, 1); return { r, c, an, k, saus: true, pct: k.status === 'na' || k.status === 'unknown' || k.status === 'nodata' ? null : k.pct, lvl: { ok: 'ok', low: 'low', high: 'high' }[k.status] || 'na' }; }
    const s = saltStatusOther(an, c); return { r, c, an, saus: false, pct: an.pct, lvl: s === 'unk' ? 'low' : (s === 'na' ? 'na' : s), unk: s === 'unk' };
  });
}
function renderSalt() {
  const tab = V.salt.tab, all = saltRowsFor(tab), bad = all.filter(x => x.saus ? (x.lvl === 'low' || x.lvl === 'high') : x.lvl === 'high');
  const shown = sortRows('salt', V.onlyBad ? bad : all, { name: x => x.r.name.toLowerCase(), tab: x => TAB_ORDER(x.c), cat: x => (x.r.category || '').toLowerCase(), rule: x => x.saus ? x.r.salt_class : 'zzz', pct: x => x.pct, level: x => LEVEL_RANK[x.lvl] });
  const fixable = bad.filter(x => x.saus);
  const cnt = { low: 0, med: 0, high: 0, na: 0 }; all.forEach(x => cnt[x.lvl === 'ok' ? 'med' : x.lvl]++);
  const onlySaus = tab === 'sausage';
  $('#main').innerHTML = `
  <div class="rhead"><h1>Salt report</h1>
    <div class="actions"><label class="muted" style="margin-right:6px">Tab ${tabSelectHtml('s-tab', tab)}</label><button class="btn ${V.onlyBad ? 'on' : ''} small" id="s-only">${V.onlyBad ? 'Showing: ' + (onlySaus ? 'out of range' : 'high salt') + ' only' : 'Showing: all recipes'}</button>
      ${fixable.length ? '<button class="btn primary small" id="s-fixall">Fix all ' + fixable.length + ' out of range…</button>' : ''}</div></div>
  <p class="help">${onlySaus ? `Targets: fresh sausage ${targets().fresh.join('–')}% · cured / smoked ${targets().cured.join('–')}% (change them in Settings). Salt is measured against meat + fat (or the whole mix for puddings) and counts 93.75% of any Cure #1 and 89.75% of any Cure #2.
  <b>${cnt.med}</b> within target · <b>${bad.length}</b> out of range · ${all.length - cnt.med - bad.length} not checked.` : `Salt as grams per 100 g of the ingredients that have a weight, judged against the traffic-light limits in Settings (sausage recipes are judged against their own ranges). <b>${cnt.low}</b> low · <b>${cnt.med}</b> medium · <b>${cnt.high}</b> high · ${cnt.na} without a figure. Click a column heading to sort.`}</p>
  <div class="card"><table><thead><tr>${thSort('salt', 'name', 'Recipe')}${thSort('salt', 'tab', 'Tab')}${thSort('salt', 'cat', 'Category')}${thSort('salt', 'rule', 'Rule')}${thSort('salt', 'pct', 'Salt', 'num')}<th>Target</th>${thSort('salt', 'level', 'Status')}<th></th></tr></thead><tbody>
  ${shown.map(x => { const r = x.r; return `<tr><td><a href="#" data-open="${r.id}">${esc(r.name)}</a></td><td class="muted">${esc(COLL_NAME[x.c] || x.c)}</td><td class="muted">${esc(r.category || '')}</td>
    <td class="muted">${!x.saus || r.salt_class === 'none' ? '–' : r.salt_class === 'fresh' ? 'Fresh' : 'Cured / smoked'}</td>
    <td class="num">${x.saus ? (x.k.status === 'na' ? '–' : x.k.status === 'unknown' ? '?' : fmtPct(x.pct)) : (x.pct == null ? '–' : fmtNum(r2(x.pct), 2) + '%')}</td>
    <td class="muted" style="white-space:nowrap">${x.saus ? (x.k.target && r.salt_class !== 'none' ? x.k.target.join('–') + '%' : '') : '≤' + otherTargets(x.c).low + ' / >' + otherTargets(x.c).high}</td>
    <td>${x.saus ? (x.k.status === 'na' ? '<span class="muted">no rule</span>' : '<span class="badge ' + x.k.status + '">' + ({ ok: 'OK', low: 'Low', high: 'High', unknown: 'Cure salt unknown', nodata: 'No meat weight' }[x.k.status]) + '</span>') : (x.lvl === 'na' ? '<span class="muted">no figure</span>' : '<span class="badge ' + { low: 'lo', med: 'md', high: 'hi' }[x.lvl] + '">' + LEVEL_TXT[x.lvl] + (x.unk ? ' so far' : '') + '</span>')}</td>
    <td>${x.saus && (x.lvl === 'low' || x.lvl === 'high') ? '<button class="btn small" data-fix="' + r.id + '">Fix</button>' : ''}</td></tr>`; }).join('') || '<tr><td colspan="8" class="muted">Nothing to show here' + (V.onlyBad ? ': everything is within target.' : '.') + '</td></tr>'}
  </tbody></table></div>`;
  $('#s-tab').onchange = e => { V.salt.tab = e.target.value; renderSalt(); };
  $('#s-only').onclick = () => { V.onlyBad = !V.onlyBad; renderSalt(); };
  bindSort('salt', renderSalt);
  $$('[data-open]').forEach(a => a.onclick = e => { e.preventDefault(); go('recipe', +a.dataset.open); });
  $$('[data-fix]').forEach(b => b.onclick = async () => { await applyFix(recipeById(+b.dataset.fix)); if (V.page === 'salt') renderSalt(); });
  const fa = $('#s-fixall'); if (fa) fa.onclick = async () => {
    const list = fixable.map(x => ({ r: x.r, p: proposeSalt(x.r) })).filter(x => x.p && !x.p.error);
    const ok = await confirmBox('<h3>Fix ' + list.length + ' recipes?</h3><p>Each one gets just enough salt change to land inside its target range (' + list.map(x => esc(x.r.name)).slice(0, 6).join(', ') + (list.length > 6 ? ', …' : '') + '). A copy of every old version is kept, so you can undo any of them from its History.</p>', 'Fix ' + list.length, false);
    if (!ok) return;
    try {
      await api('POST', '/api/backup');
      for (const x of list) await api('PUT', '/api/recipes/' + x.r.id, x.p.recipe);
      await load(); renderList(); renderSalt(); toast('Updated ' + list.length + ' recipes');
    } catch (e) { toast(e.message, true); }
  };
}

/* ====================== fat report ====================== */
function renderFat() {
  const tab = V.fat.tab, lv = V.fat.level;
  const all = S.recipes.filter(r => tab === 'all' || collOf(r) === tab).map(r => { const c = collOf(r), an = saltAnalysis(r, 1), lvl = fatStatus(an.fatPct, c); return { r, c, an, pct: an.fatPct, lvl }; });
  const cnt = { low: 0, med: 0, high: 0, na: 0 }; all.forEach(x => cnt[x.lvl]++);
  const rows = sortRows('fat', all.filter(x => !lv || x.lvl === lv), { name: x => x.r.name.toLowerCase(), tab: x => TAB_ORDER(x.c), cat: x => (x.r.category || '').toLowerCase(), total: x => (x.pct == null ? null : x.an.total), fat: x => (x.pct == null ? null : x.an.fat), pct: x => x.pct, level: x => LEVEL_RANK[x.lvl], counted: x => x.an.counted / Math.max(x.an.lines, 1) });
  const lim = tab === 'all' ? '' : ' (low ≤ ' + fatTargets(tab).low + ', high > ' + fatTargets(tab).high + ' g per 100 g)';
  $('#main').innerHTML = `
  <div class="rhead"><h1>Fat report</h1>
    <div class="actions"><label class="muted" style="margin-right:6px">Tab ${tabSelectHtml('f-tab', tab)}</label>
      <label class="muted">Level <select id="f-level"><option value="">Any</option>${[['low', 'Low'], ['med', 'Medium'], ['high', 'High']].map(o => '<option value="' + o[0] + '" ' + (lv === o[0] ? 'selected' : '') + '>' + o[1] + '</option>').join('')}</select></label></div></div>
  <p class="help">Total fat as grams per 100 g of the ingredients that have a weight, judged against the limits in Settings${lim}. <b>${cnt.low}</b> low · <b>${cnt.med}</b> medium · <b>${cnt.high}</b> high · ${cnt.na} without a figure. Click a column heading to sort.</p>
  <div class="card"><table><thead><tr>${thSort('fat', 'name', 'Recipe')}${thSort('fat', 'tab', 'Tab')}${thSort('fat', 'cat', 'Category')}${thSort('fat', 'total', 'Weight counted (g)', 'num')}${thSort('fat', 'fat', 'Fat (g)', 'num')}${thSort('fat', 'pct', 'Fat %', 'num')}${thSort('fat', 'level', 'Level')}${thSort('fat', 'counted', 'Lines counted')}</tr></thead><tbody>
  ${rows.map(x => { const r = x.r, an = x.an; return `<tr><td><a href="#" data-open="${r.id}">${esc(r.name)}</a></td><td class="muted">${esc(COLL_NAME[x.c] || x.c)}</td><td class="muted">${esc(r.category || '')}</td>
    <td class="num">${x.pct == null ? '–' : fmtNum(Math.round(an.total), 0)}</td><td class="num">${x.pct == null ? '–' : fmtNum(r1(an.fat), 1)}</td><td class="num"><b>${x.pct == null ? '–' : fmtNum(r1(x.pct), 1) + '%'}</b></td>
    <td>${x.lvl === 'na' ? '<span class="muted">no figure</span>' : '<span class="badge ' + { low: 'lo', med: 'md', high: 'hi' }[x.lvl] + '">' + LEVEL_TXT[x.lvl] + '</span>'}</td><td class="muted">${an.counted} of ${an.lines}</td></tr>`; }).join('') || '<tr><td colspan="8" class="muted">Nothing matches.</td></tr>'}
  </tbody></table></div>`;
  $('#f-tab').onchange = e => { V.fat.tab = e.target.value; renderFat(); };
  $('#f-level').onchange = e => { V.fat.level = e.target.value; renderFat(); };
  bindSort('fat', renderFat);
  $$('[data-open]').forEach(a => a.onclick = e => { e.preventDefault(); go('recipe', +a.dataset.open); });
}

/* ====================== salt ranges page ====================== */
function renderRanges() {
  const t = targets(), fmtR = a => a[0] + ' - ' + a[1] + '%';
  const ruleOf = r => r.salt_class === 'none' ? 'none' : r.salt_class + '|' + r.salt_basis;
  const ruleText = k => {
    if (k === 'none') return { range: 'No salt range', note: 'brines, surface cures, recipes with no set amount' };
    const [c, b] = k.split('|');
    return { range: fmtR(t[c]), note: (c === 'fresh' ? 'fresh-sausage rule' : 'cured / smoked rule') + (b === 'total' ? ', measured on the whole mix' : '') };
  };
  const count = f => SR().filter(f).length;
  const cats = {}; SR().forEach(r => (cats[r.category || 'Uncategorised'] = cats[r.category || 'Uncategorised'] || []).push(r));
  let h = `<div class="rhead"><h1>Salt ranges</h1><div class="actions"><button class="btn small" id="rg-set">Change the ranges in Settings</button></div></div>
  <p class="help">The salt level each type of product is checked against, as a percentage of the meat + fat in the recipe (the whole mix for puddings). Each recipe is checked against the range for its type; you choose a recipe's type when you edit it.</p>
  <div class="card"><h2>The ranges</h2><table><thead><tr><th>Type of product</th><th>Salt range</th><th>Recipes</th></tr></thead><tbody>
    <tr><td><b>Fresh sausage</b></td><td><b>${fmtR(t.fresh)}</b></td><td>${count(r => r.salt_class === 'fresh')}</td></tr>
    <tr><td><b>Cured / smoked</b> <span class="muted">(including Cure #1 / #2 salt)</span></td><td><b>${fmtR(t.cured)}</b></td><td>${count(r => r.salt_class === 'cured')}</td></tr>
    <tr><td><b>No range</b> <span class="muted">(brines, surface cures)</span></td><td class="muted">none</td><td>${count(r => r.salt_class === 'none')}</td></tr>
  </tbody></table></div>
  <div class="card"><h2>By category</h2><table><thead><tr><th>Category</th><th>Salt range</th><th>Recipes</th></tr></thead><tbody>`;
  Object.keys(cats).sort((a, b) => a.localeCompare(b)).forEach(cat => {
    const groups = {}; cats[cat].forEach(r => (groups[ruleOf(r)] = groups[ruleOf(r)] || []).push(r));
    const keys = Object.keys(groups).sort();
    keys.forEach((k, n) => {
      const rt = ruleText(k);
      h += '<tr>' + (n === 0 ? '<td rowspan="' + keys.length + '" style="border-left:5px solid ' + catColour(cat) + ';font-weight:700;color:' + catColour(cat) + '">' + esc(cat) + '</td>' : '') +
        '<td style="white-space:nowrap"><b>' + esc(rt.range) + '</b>' + (k !== 'none' && k.endsWith('total') ? '<br><span class="muted" style="font-size:calc(12px*var(--ts,1))">whole mix</span>' : '') + '</td><td>' +
        groups[k].map(r => '<a href="#" data-open="' + r.id + '">' + esc(r.name) + '</a>').join(', ') + '</td></tr>';
    });
  });
  h += '</tbody></table></div>';
  $('#main').innerHTML = h;
  $('#rg-set').onclick = () => go('settings');
  $$('[data-open]').forEach(a => a.onclick = e => { e.preventDefault(); go('recipe', +a.dataset.open); });
}

/* ====================== reference tables ====================== */
function renderRefs() {
  const m = $('#main'), ts = S.ref_tables;
  if (!ts.length) { m.innerHTML = '<div class="rhead"><h1>Reference</h1><div class="actions"><button class="btn primary" id="r-new">＋ New table</button></div></div><div class="empty">No tables yet.</div>'; $('#r-new').onclick = newRef; return; }
  if (!ts.find(t => t.id === V.refTab)) V.refTab = ts[0].id;
  const t = clone(ts.find(x => x.id === V.refTab));
  m.innerHTML = `<div class="rhead"><h1>Reference</h1><div class="actions"><button class="btn primary small" id="r-new">＋ New table</button></div></div>
  <div class="tabs">${ts.map(x => '<button class="btn ' + (x.id === V.refTab ? 'on' : '') + '" data-tab="' + x.id + '">' + esc(x.name) + '</button>').join('')}</div>
  <div class="card">
    <div class="form-grid"><label class="f">Table name<input id="r-name" value="${esc(t.name)}"></label><label class="f">Note<input id="r-note" value="${esc(t.note)}"></label></div>
    <div class="tscroll"><table class="edit" id="r-grid"></table></div>
    <p class="row-inline" style="margin-top:10px"><button class="btn small" id="r-addrow">＋ Row</button><button class="btn small" id="r-addcol">＋ Column</button>
      <span class="spacer"></span><button class="btn small danger" id="r-del">Delete table</button><button class="btn primary" id="r-save">Save table</button></p>
  </div>`;
  const grid = () => {
    $('#r-grid').innerHTML = '<thead><tr>' + t.columns.map((c, j) => `<th><input data-h="${j}" value="${esc(c)}" style="font-weight:600"><button class="mvb" data-delcol="${j}" title="Remove column">✕</button></th>`).join('') + '<th></th></tr></thead><tbody>' +
      t.rows.map((r, i) => '<tr>' + t.columns.map((c, j) => `<td><input data-r="${i}" data-c="${j}" value="${esc(r[j] == null ? '' : r[j])}"></td>`).join('') + `<td><button class="mvb" data-delrow="${i}" title="Remove row">✕</button></td></tr>`).join('') + '</tbody>';
  };
  grid();
  $('#r-grid').oninput = e => {
    const el = e.target; dirty = true;
    if (el.dataset.h != null) t.columns[+el.dataset.h] = el.value; else if (el.dataset.r != null) { t.rows[+el.dataset.r][+el.dataset.c] = el.value; }
  };
  $('#r-grid').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.delrow != null) t.rows.splice(+b.dataset.delrow, 1);
    if (b.dataset.delcol != null) { const j = +b.dataset.delcol; t.columns.splice(j, 1); t.rows.forEach(r => r.splice(j, 1)); }
    dirty = true; grid();
  };
  $('#r-addrow').onclick = () => { t.rows.push(t.columns.map(() => '')); dirty = true; grid(); const ins = $$('#r-grid tbody tr:last-child input'); if (ins[0]) ins[0].focus(); };
  $('#r-addcol').onclick = () => { t.columns.push('New column'); t.rows.forEach(r => r.push('')); dirty = true; grid(); };
  $('#r-name').oninput = e => { t.name = e.target.value; dirty = true; };
  $('#r-note').oninput = e => { t.note = e.target.value; dirty = true; };
  $('#r-save').onclick = async () => { try { await api('PUT', '/api/ref_tables/' + t.id, t); dirty = false; await load(); renderRefs(); toast('Saved'); } catch (er) { toast(er.message, true); } };
  $('#r-del').onclick = async () => { if (await confirmBox('<h3>Delete the table “' + esc(t.name) + '”?</h3><p>This cannot be undone (apart from restoring a backup).</p>', 'Delete', true)) { await api('DELETE', '/api/ref_tables/' + t.id); await load(); V.refTab = null; dirty = false; renderRefs(); } };
  $('#r-new').onclick = newRef;
  $$('[data-tab]').forEach(b => b.onclick = async () => { if (dirty && !(await confirmBox('<h3>Discard your changes?</h3>', 'Discard', true))) return; dirty = false; V.refTab = +b.dataset.tab; renderRefs(); });
}
function drawSmartCard() {
  const c = $('#smart-card'); if (!c) return;
  const sm = S.smart || {}, on = !!(S.settings && S.settings.smart_import), model = S.smart_model || 'claude-sonnet-5-5';
  c.innerHTML = `<h2>Smart import (optional)</h2>
    <p class="help">Importing from a file always works on this computer. If you add an Anthropic API key you can also let Claude read the file, which copes better with untidy PDFs and web-page clutter. <b>When you use it, the text of the file you are importing is sent to Anthropic;</b> nothing is sent otherwise. Use is charged to your Anthropic account (typically a few pence per recipe). The key is stored encrypted for your Windows user in your profile folder, not in the recipe database, backups or exports.</p>
    <div class="form-grid" style="max-width:640px">
      <label class="f">API key${sm.has_key ? ' (saved, ends …' + esc(sm.last4) + ')' : ''}<input id="sm-key" type="password" autocomplete="off" placeholder="${sm.has_key ? 'Paste a new key to replace it' : 'sk-ant-…'}"></label>
      <label class="f">Model<input id="sm-model" value="${esc(model)}"></label></div>
    <p class="row-inline"><button class="btn small" id="sm-save">Save key</button>${sm.has_key ? ' <button class="btn small" id="sm-test">Test</button> <button class="btn small danger" id="sm-del">Remove key</button>' : ''}
      <label class="row-inline" style="text-transform:none;font-weight:400"><input type="checkbox" id="sm-on" ${on ? 'checked' : ''} ${sm.has_key ? '' : 'disabled'} style="width:auto"> Use Smart import by default</label></p>`;
  const refresh = async () => { await load(); drawSmartCard(); };
  $('#sm-save').onclick = async () => { const k = $('#sm-key').value.trim(); if (!k) { toast('Paste the key first', true); return; } try { await api('POST', '/api/smart/key', { key: k }); await refresh(); toast('Key saved'); } catch (e) { toast(e.message, true); } };
  $('#sm-model').onchange = async e => { try { await api('PUT', '/api/settings', { smart_model: e.target.value.trim() }); await refresh(); toast('Model saved'); } catch (er) { toast(er.message, true); } };
  $('#sm-on').onchange = async e => { try { await api('PUT', '/api/settings', { smart_import: e.target.checked }); await refresh(); } catch (er) { toast(er.message, true); } };
  if ($('#sm-test')) $('#sm-test').onclick = async () => { toast('Testing…'); try { const r = await api('POST', '/api/smart/test'); toast('Connected (' + r.model + ')'); } catch (e) { toast(e.message, true); } };
  if ($('#sm-del')) $('#sm-del').onclick = async () => { if (!(await confirmBox('<h3>Remove the API key?</h3><p>Smart import stops working until you add a key again.</p>', 'Remove', true))) return; try { await api('POST', '/api/smart/key', { key: '' }); await api('PUT', '/api/settings', { smart_import: false }); await refresh(); toast('Key removed'); } catch (e) { toast(e.message, true); } };
}
async function newRef() {
  try { const r = await api('POST', '/api/ref_tables', { name: 'New table ' + (S.ref_tables.length + 1), columns: ['Column 1', 'Column 2'], rows: [['', '']], note: '' }); await load(); V.page = 'refs'; V.refTab = r.id; render(); } catch (e) { toast(e.message, true); }
}

/* ====================== unit conversion: grams for solids, millilitres or litres for liquids ====================== */
const CONV_WEIGHT = { kg: 1000, oz: 28, lb: 454, tsp: 5, dssp: 10, tbsp: 15, cup: 236, stick: 113 };   // grams in one unit, for a solid with no row of its own in CONV_DENSITY
const CONV_VOL = { cl: 10, dl: 100, tsp: 5, dssp: 10, tbsp: 15, 'fl oz': 28, cup: 236, pint: 568, quart: 1136, gallon: 4546 };   // millilitres in one unit, for liquids
const CONV_LIQUIDS = 'water, milk, buttermilk, coconut milk, cream, stock, broth, bouillon, wine, beer, ale, cider, vinegar, juice, oil, sherry, brandy, rum, vodka, whisky, whiskey, gin, liqueur, port, mirin, sake, soy sauce, fish sauce, worcestershire, tabasco, passata, extract, essence';
// [words in the name (a comma means any of them), grams in a teaspoon, a tablespoon, a cup, a stick]; null = use the general figure
const CONV_DENSITY = [
  ['flour', 2.6, 8, 125], ['cornflour, cornstarch, corn starch, arrowroot', 2.7, 8, 128], ['icing sugar, powdered sugar, confectioners sugar', 2.5, 7.5, 120],
  ['brown sugar, muscovado, demerara', 4.4, 13, 213], ['sugar', 4.2, 12.5, 200], ['salt', 6, 18, 288],
  ['butter, margarine, ghee, lard, shortening', 4.7, 14, 227, 113], ['peanut butter, almond butter, nut butter', 5.3, 16, 256],
  ['honey, golden syrup, maple syrup, syrup, treacle, molasses', 7, 21, 340], ['oats, porridge', 2, 6, 90], ['rice', 3.9, 11.5, 185], ['cocoa', 2.7, 8, 85],
  ['ground almonds, almond flour', 2, 6, 95], ['breadcrumbs', 2, 6, 100],
  ['cheese, parmesan, cheddar, mozzarella, feta', 2, 6.5, 100], ['cream cheese, mascarpone, ricotta, cottage cheese', 4.8, 14.5, 230],
  ['yogurt, yoghurt, sour cream, soured cream, creme fraiche, mayonnaise', 5, 15, 245],
  ['baking powder', 4.6, 14, null], ['bicarbonate, baking soda', 5, 14, 220],
  ['cumin, paprika, cinnamon, turmeric, cayenne, chilli powder, chili powder, curry powder, mustard powder, nutmeg, allspice, cardamom, garam masala, mixed spice, five spice, ground coriander, ground ginger, black pepper, white pepper, ground pepper', 2.3, 7, null],
  ['seeds', 3, 9, 150], ['coriander, oregano, thyme, rosemary, basil, sage, mint, parsley, dill, chives, tarragon, herbs', 1.3, 4, 30], ['garlic, ginger', 3, 9, null],
  ['walnut, pecan, almond, hazelnut, cashew, pistachio, peanut, nuts', 2.6, 8, 125], ['chocolate chip', 3.5, 11, 170], ['raisin, sultana, currant, dried fruit', 3, 9.5, 150],
  ['lentil, split pea, chickpea, kidney bean, black bean, cannellini, haricot, borlotti, butter bean', 3.5, 11, 190], ['couscous, quinoa', 3.5, 10.5, 170], ['bulgur', 2.7, 8.5, 140], ['coconut', 1.8, 5.5, 85],
  ['onion', null, null, 160], ['carrot', null, null, 130], ['celery', null, null, 100], ['mushroom', null, null, 70], ['spinach', null, null, 30], ['tomato', null, null, 180],
  ['potato', null, null, 150], ['peas', null, null, 145], ['sweetcorn, corn', null, null, 165], ['red pepper, green pepper, yellow pepper, bell pepper, capsicum', null, null, 150], ['cabbage', null, null, 70]
];
const convDefaultDensity = () => CONV_DENSITY.map(r => ({ match: r[0], tsp: r[1], tbsp: r[2], cup: r[3], stick: r[4] == null ? null : r[4] }));
const convVol = () => (S && S.settings.conv_vol) || CONV_VOL;
const convDensRows = () => (S && S.settings.conv_density) || convDefaultDensity();
const convLiquidWords = () => (S && S.settings.conv_liquids != null) ? S.settings.conv_liquids : CONV_LIQUIDS;
const convName = n => String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const CONV_UNIT = {
  g: 'g', gram: 'g', grams: 'g', kg: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg', oz: 'oz', ounce: 'oz', ounces: 'oz', lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
  ml: 'ml', millilitre: 'ml', millilitres: 'ml', milliliter: 'ml', milliliters: 'ml', l: 'l', litre: 'l', litres: 'l', liter: 'l', liters: 'l', cl: 'cl', dl: 'dl',
  tsp: 'tsp', tsps: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp', tbsp: 'tbsp', tbsps: 'tbsp', tbs: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp',
  dssp: 'dssp', dsp: 'dssp', dessertspoon: 'dssp', dessertspoons: 'dssp', cup: 'cup', cups: 'cup', pint: 'pint', pints: 'pint', pt: 'pint', quart: 'quart', quarts: 'quart', qt: 'quart', qts: 'quart', gallon: 'gallon', gallons: 'gallon', gal: 'gallon', gals: 'gallon', ltr: 'l', ltrs: 'l',
  'fl oz': 'fl oz', floz: 'fl oz', 'fl. oz': 'fl oz', 'fluid ounce': 'fl oz', 'fluid ounces': 'fl oz', stick: 'stick', sticks: 'stick'
};
const convUnit = u => CONV_UNIT[String(u || '').trim().toLowerCase().replace(/\.$/, '')] || null;
const CONV_LABEL = { tsp: ['tsp', 'tsp'], dssp: ['dessertspoon', 'dessertspoons'], tbsp: ['tbsp', 'tbsp'], cup: ['cup', 'cups'], oz: ['oz', 'oz'], lb: ['lb', 'lb'], stick: ['stick', 'sticks'], pint: ['pint', 'pints'], quart: ['quart', 'quarts'], gallon: ['gallon', 'gallons'], 'fl oz': ['fl oz', 'fl oz'], kg: ['kg', 'kg'], cl: ['cl', 'cl'], dl: ['dl', 'dl'] };
function convFrac(x) {   // 1.5 -> 1½
  let w = Math.floor(x + 1e-9), f = x - w;
  if (f > 0.96) { w++; f = 0; }
  if (f < 0.04) return String(w);
  const F = [[0.125, '\u215B'], [0.25, '\u00BC'], [1 / 3, '\u2153'], [0.375, '\u215C'], [0.5, '\u00BD'], [0.625, '\u215D'], [2 / 3, '\u2154'], [0.75, '\u00BE'], [0.875, '\u215E']];
  const m = F.find(p => Math.abs(p[0] - f) < 0.03);
  return m ? (w ? String(w) : '') + m[1] : String(Math.round(x * 100) / 100);
}
function convIsLiquid(nm) {
  if (/\b(?:powder|cubes?|pots?|granules|paste|cheese|fraiche|sour cream|soured cream|clotted|ice cream|of tartar|bars?|chocolate|biscuits?|bread|cake)\b/.test(nm)) return false;
  const w = String(convLiquidWords()).split(/[,\n]/).map(x => convName(x).trim()).filter(Boolean).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return w.length ? new RegExp('\\b(?:' + w.join('|') + ')s?\\b').test(nm) : false;
}
function convDens(nm) {   // the row for this ingredient with the longest matching words, or null
  let best = null, bl = 0;
  convDensRows().forEach(r => String(r.match || '').split(',').map(x => convName(x).trim()).filter(Boolean).forEach(w => { if (w.length > bl && nm.indexOf(w) >= 0) { best = r; bl = w.length; } }));
  return best;
}
function convTidy(x, round) {
  if (!round) return Math.round(x * 100) / 100;
  if (x < 5) return Math.max(0.25, Math.round(x * 4) / 4);
  if (x < 20) return Math.round(x * 2) / 2;
  if (x < 50) return Math.round(x);
  return Math.round(x / 5) * 5;
}
function convertIngredient(i, round) {   // {amount, unit, was, generic} for an ingredient given in cups, spoons, ounces and so on, or null when it stays as it is
  if (i.amount == null || !isFinite(+i.amount) || +i.amount <= 0) return null;
  const u = convUnit(i.unit); if (!u || u === 'g' || u === 'ml' || u === 'l') return null;
  const a = +i.amount, nm = convName(i.name), liquid = convIsLiquid(nm), W = Object.assign({}, CONV_WEIGHT, units()), VO = convVol(), d = convDens(nm);
  let val, out = 'g', generic = false;
  if (u === 'cl' || u === 'dl') { val = a * (VO[u] || CONV_VOL[u]); out = 'ml'; }
  else if (u === 'kg') { val = a * 1000; out = liquid ? 'ml' : 'g'; }
  else if (u === 'oz' || u === 'lb') { val = a * (W[u] || CONV_WEIGHT[u]); out = liquid ? 'ml' : 'g'; }
  else if (u === 'stick') {
    if (!/\b(?:butter|margarine|ghee|lard|shortening)\b/.test(nm)) return null;   // a cinnamon stick or a celery stick stays as it is
    val = a * ((d && d.stick) || W.stick || CONV_WEIGHT.stick);
  }
  else if (u === 'pint' || u === 'quart' || u === 'gallon' || u === 'fl oz') { if (!liquid) return null; val = a * (VO[u] || CONV_VOL[u]); out = 'ml'; }
  else {   // tsp, dssp, tbsp, cup
    if (liquid) { val = a * (VO[u] || CONV_VOL[u]); out = 'ml'; }
    else {
      let per = d ? (d[u] != null ? +d[u] : (u === 'dssp' && d.tsp != null ? +d.tsp * 2 : null)) : null;
      if (!per) { per = W[u] || CONV_WEIGHT[u]; generic = true; }
      val = a * per;
    }
  }
  if (!(val > 0)) return null;
  val = convTidy(val, round);
  let amount = val, unit = out;
  if (out === 'ml' && val >= 1000) { amount = Math.round(val / 10) / 100; unit = 'l'; }
  const lab = CONV_LABEL[u] || [u, u];
  return { amount, unit, was: convFrac(a) + ' ' + (a > 1 ? lab[1] : lab[0]), generic };
}
function convertIngredients(list, doIt) {   // returns what changes; with doIt the ingredients are changed in place and the original amount goes in the note
  const round = !S || S.settings.conv_round !== false, out = [];
  (list || []).forEach(i => {
    const c = convertIngredient(i, round); if (!c) return;
    out.push({ name: i.name, from: convFrac(+i.amount) + ' ' + String(i.unit || ''), to: c.amount + ' ' + c.unit, generic: c.generic });
    if (doIt) { i.amount = c.amount; i.unit = c.unit; i.note = i.note ? i.note + '; was ' + c.was : 'was ' + c.was; }
  });
  return out;
}
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
async function convertAllOther() {   // preview, then convert every recipe in Other recipes; each is saved with a History version
  const plan = S.recipes.filter(r => r.collection === 'other').map(r => ({ r, ch: convertIngredients(r.ingredients, false) })).filter(p => p.ch.length);
  if (!plan.length) { toast('Nothing to convert: every amount in Other recipes is already in g or ml, or has no unit'); return; }
  const n = plan.reduce((a, p) => a + p.ch.length, 0), gen = plan.reduce((a, p) => a + p.ch.filter(c => c.generic).length, 0);
  const rows = plan.map(p => '<tr><td colspan="3"><b>' + esc(p.r.name) + '</b></td></tr>' + p.ch.map(c => '<tr><td style="padding-left:14px">' + esc(c.name) + '</td><td>' + esc(c.from.trim()) + '</td><td>' + (c.generic ? '\u2248 ' : '') + esc(c.to) + '</td></tr>').join('')).join('');
  const ok = await confirmBox('<h3>Convert ' + plural(n, 'amount') + ' in ' + plural(plan.length, 'recipe') + '?</h3><p>Solids become grams and liquids millilitres (litres from 1000 ml). The original amount is kept in each ingredient\u2019s note (for example \u201Cwas 1\u00BD cups\u201D). Each recipe is saved with a History version, so you can restore it.</p>' +
    '<div style="max-height:45vh;overflow:auto;border:1px solid var(--line,#ccc);padding:4px 8px"><table>' + rows + '</table></div>' +
    (gen ? '<p class="help">\u2248 marks a cup or spoon of something that has no row of its own in the tables, so the general figure was used. Check those.</p>' : ''), 'Convert');
  if (!ok) return;
  let done = 0;
  for (const p of plan) {
    try { const d = clone(p.r); convertIngredients(d.ingredients, true); await api('PUT', '/api/recipes/' + p.r.id, d); done++; } catch (e) { toast(p.r.name + ': ' + e.message, true); }
  }
  await load(); render(); toast(plural(done, 'recipe') + ' converted');
}

