'use strict';
/* ====================== state + navigation ====================== */
async function load() { S = await api('GET', '/api/state'); refreshTabs(); NORMS_EFF = effNorms(); try { IMP.setMeatExtra(S.settings.meat_words_extra); } catch (e) {} }
const recipeById = id => S.recipes.find(r => r.id === id);
async function go(page, id) {
  tableSort.reset();
  if (dirty && !(await confirmBox('<h3>Discard your changes?</h3><p>You have edits that have not been saved.</p>', 'Discard', true))) return;
  dirty = false; if (!V._keepRet) V.returnRec = null; V._keepRet = false; V.page = page; if (id !== undefined) V.id = id; V.edit = false; V.draft = null; V.returnTo = null;
  if (page === 'recipe' && V.id) { const rr = recipeById(V.id); if (rr) V.coll = collOf(rr); }
  if (page === 'note' && V.coll !== 'notes') V.coll = 'notes';
  render();
}
function showBanner() { const b = $('#banner'); if (b) b.hidden = true; }
/* ====================== back / forward between recipes ====================== */
const NAV = { h: [], i: -1, busy: false };
const navEntry = () => (V.edit ? null : V.page === 'recipe' && V.id ? { page: 'recipe', coll: V.coll, id: V.id } : V.page === 'note' && V.noteId ? { page: 'note', coll: 'notes', id: V.noteId } : null);
const navValid = e => e.page === 'note' ? !!S.notes.find(n => n.id === e.id) : !!(recipeById(e.id) && collOf(recipeById(e.id)) === e.coll);
const navName = e => e.page === 'note' ? ((S.notes.find(n => n.id === e.id) || {}).title || 'note') : ((recipeById(e.id) || {}).name || 'recipe');
function navRecord() {
  if (NAV.busy) return; const e = navEntry(); if (!e) return;
  const c = NAV.h[NAV.i]; if (c && c.page === e.page && c.id === e.id) return;
  NAV.h = NAV.h.slice(0, NAV.i + 1); NAV.h.push(e); if (NAV.h.length > 200) NAV.h.shift(); NAV.i = NAV.h.length - 1;
}
function navTarget(step) {
  const e = navEntry(), c = NAV.h[NAV.i], here = !!(e && c && e.page === c.page && e.id === c.id);
  let j = here ? NAV.i + step : (step < 0 ? NAV.i : NAV.i + 1);   // on another page (settings, search…) Back returns to the last recipe
  while (j >= 0 && j < NAV.h.length && !navValid(NAV.h[j])) j += step;
  return j >= 0 && j < NAV.h.length ? j : -1;
}
async function navGo(step) {
  const j = navTarget(step); if (j < 0) return;
  if (dirty && !(await confirmBox('<h3>Discard your changes?</h3><p>You have edits that have not been saved.</p>', 'Discard', true))) return;
  const e = NAV.h[j], sameTab = V.coll === e.coll;
  dirty = false; V.edit = false; V.draft = null; V.logEdit = null; V.fromSearch = false; V.returnTo = null; V.coll = e.coll; V.page = e.page;
  if (e.page === 'note') V.noteId = e.id; else V.id = e.id;
  if (!sameTab) { $('#q').value = ''; $('#filter').value = 'all'; }
  try { localStorage.setItem('rc.coll', V.coll); } catch (x) {}
  NAV.i = j; NAV.busy = true; try { render(); } finally { NAV.busy = false; }
}
function navButtons() {
  [['#nav-back', -1, 'Back'], ['#nav-fwd', 1, 'Forward']].forEach(([sel, st, w]) => {
    const el = $(sel); if (!el) return; const j = navTarget(st);
    el.disabled = j < 0; el.title = j < 0 ? w + ' (nothing further)' : w + ' to “' + navName(NAV.h[j]) + '”  (Alt+' + (st < 0 ? 'Left' : 'Right') + ')';
  });
}
/* 5.19.8: the browser names a saved PDF after the page title, so the title is the open recipe, cheese or note. It is set when
   the page is drawn, not when Print is pressed, so Ctrl+P and the tablet and phone print menus get it too. */
function setTitle(name) {
  const t = String(name || '').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();   // characters a file name cannot have
  document.title = t || 'Richard Cookbook v' + VERSION;
}
function render() {
  setTitle();
  showBanner();
  if (needWelcome()) { renderTabs(); renderList(); renderWelcome(); return; }
  { const op = $('#origpane'); if (op) op.remove(); if (V.page !== 'new') V.imp = null; }
  if (V.page === 'recipe' && V.id) { try { localStorage.setItem('rc.last.' + V.coll, V.id); localStorage.setItem('rc.coll', V.coll); } catch (e) {} }
  navRecord();
  renderTabs(); renderList();
  const m = $('#main'); m.scrollTop = 0; m.style.removeProperty('--cat'); m.classList.remove('savedmake');
  if (V.page === 'recipe' && V.id) { const rr = recipeById(V.id); if (rr && rr.collection === 'cheese') { V.coll = 'cheese'; V.page = 'cheese'; Cheese.select(rr.name); } }
  if (V.coll === 'cheese' && V.page === 'recipe') V.page = 'cheese';
  $('#app').classList.toggle('cheese', V.page === 'cheese');
  ({ cheese: renderCheese, recipe: renderRecipe, new: renderNew, refs: renderRefs, salt: renderSalt, ranges: renderRanges, settings: renderSettings, note: renderNote, library: () => Library.show(), bulk: () => BULK.show(), parties: () => Parties.show(), search: renderSearch, fat: renderFat }[V.page] || renderRecipe)();
  navButtons();
}

/* ====================== tabs ====================== */
function renderTabs() {
  document.querySelector('header.top h1').innerHTML = 'Richard Cookbook <small class="hver">v' + VERSION + '</small>';
  const on = c => V.coll === c && ['recipe','new','note','plog','cheese','library','parties'].includes(V.page), ALT = ['library', 'parties', 'notes'];
  const short = c => { const full = c[1], m = /^(\S+)\s+(.*)$/.exec(full), emo = m && !/[A-Za-z]/.test(m[1]) ? m[1] + ' ' : '', name = m && emo ? m[2] : full; return emo + ({ 'Dinner Parties': 'Parties' }[name] || name.split(/\s+/)[0].replace(/[&,]$/, '')); };
  const tb = document.querySelector('header .tbar'), tabs = $('#tabs');
  tabs.innerHTML = COLLS.map((c, k) => (ALT.includes(c[0]) && !ALT.includes((COLLS[k - 1] || [''])[0]) ? '<span class="tabsep"></span>' : '') + '<button class="btn tab' + (ALT.includes(c[0]) ? ' alt' : '') + (on(c[0]) ? ' on' : '') + '" data-coll="' + c[0] + '" title="' + esc(c[1]) + '">' + esc(short(c)) + '</button>').join('');
  if (tb && tb.scrollWidth > tb.clientWidth + 2)   // 5.15.0: not enough room: one drop-down instead of the row of tabs
    tabs.innerHTML = '<select id="tab-pick" aria-label="Tab">' + COLLS.map(c => '<option value="' + c[0] + '"' + (V.coll === c[0] ? ' selected' : '') + '>' + esc(c[1]) + '</option>').join('') + '</select>';
  $$('#tabs [data-coll]').forEach(b => b.onclick = () => setColl(b.dataset.coll));
  const tp = $('#tab-pick'); if (tp) tp.onchange = () => setColl(tp.value);
  $('#b-new').textContent = V.coll === 'notes' ? '＋ New note' : V.coll === 'cheese' ? '＋ New cheese' : V.coll === 'library' ? '＋ ✦ Add books' : V.coll === 'parties' ? '＋ New dinner party' : '＋ New recipe';
  $('#b-search').style.fontWeight = V.page === 'search' ? '800' : '';
  $('#b-ranges').hidden = V.coll !== 'sausage';
  $('#b-salt').style.fontWeight = V.page === 'salt' ? '800' : ''; $('#b-fat').style.fontWeight = V.page === 'fat' ? '800' : '';
}
async function setColl(c) {
  if (dirty && !(await confirmBox('<h3>Discard your changes?</h3><p>You have edits that have not been saved.</p>', 'Discard', true))) return;
  dirty = false; V.returnParty = null; V.returnRec = null; V.coll = c; V.edit = false; V.draft = null; V.logEdit = null; V.fromSearch = false; V.returnTo = null;
  $('#q').value = ''; $('#filter').value = 'all';
  try { localStorage.setItem('rc.coll', c); } catch (e) {}
  if (c === 'cheese') V.page = 'cheese';
  else if (c === 'library') V.page = 'library';
  else if (c === 'parties') V.page = 'parties';
  else if (c === 'notes') { V.page = 'note'; if (!S.notes.find(n => n.id === V.noteId)) V.noteId = (S.notes[0] || {}).id || null; }
  else {
    V.page = 'recipe'; let last = null; try { last = localStorage.getItem('rc.last.' + c); } catch (e) {}
    const lr = last && recipeById(+last);
    V.id = lr && collOf(lr) === c ? lr.id : (S.recipes.find(r => collOf(r) === c) || {}).id || null;
  }
  render();
}

/* ====================== sidebar list ====================== */
/* The dropdown under the filter box: All, Favourites, the salt option, then every category of the current tab (with counts). */
function buildFilter(notes) {
  const sel = $('#filter'), cur = sel.value, cnt = {};
  let cats;
  if (notes) { S.notes.forEach(n => { const k = n.kind || ''; cnt[k] = (cnt[k] || 0) + 1; }); cats = Object.keys(cnt); }
  else { S.recipes.forEach(r => { if (collOf(r) === V.coll) cnt[r.category || ''] = (cnt[r.category || ''] || 0) + 1; }); cats = categoriesFor(V.coll); if (cnt[''] && !cats.includes('')) cats.push(''); }
  cats = cats.slice().sort((a, b) => ((a === '') - (b === '')) || a.localeCompare(b));
  const top = [['all', 'All']]; if (!notes) top.push(['fav', '★ Favourites'], ['bad', V.coll === 'sausage' ? 'Salt out of range' : 'High salt'], ['ai', '✦ AI not yet checked'], ['dpm', '🍽 Party data missing'], ['dp', '🍽 Party data not checked']);
  const html = top.map(x => '<option value="' + x[0] + '">' + esc(x[1]) + '</option>').join('') +
    (cats.length ? '<optgroup label="Categories">' + cats.map(c => '<option value="cat:' + esc(c) + '">' + esc(c || 'Uncategorised') + ' (' + (cnt[c] || 0) + ')</option>').join('') + '</optgroup>' : '');
  if (sel.dataset.sig !== html) { sel.innerHTML = html; sel.dataset.sig = html; }
  sel.value = Array.from(sel.options).some(o => o.value === cur) ? cur : 'all';
  return sel.value;
}
function renderList() {
  if (FB.render()) return;   // 5.13.0: the recipe tabs use the filter bar
  if (V.coll === 'cheese') { $('#list').innerHTML = ''; $('#count').textContent = ''; return; }
  if (V.coll === 'library') return Library.renderList();
  if (V.coll === 'parties') return Parties.renderList();
  $('#q').placeholder = 'Filter this tab… (Enter = search everything)';
  if (V.coll === 'notes') return renderNoteList();
  const q = $('#q').value.trim().toLowerCase(), f = buildFilter(false), isCat = f.startsWith('cat:'), cat = isCat ? f.slice(4) : '';
  const inColl = S.recipes.filter(r => collOf(r) === V.coll);
  const base = (q && !isCat) ? S.recipes : inColl;
  const rs = base.filter(r => {
    if (f === 'fav' && !r.favorite) return false;
    if (f === 'ai' && !AIF.hasAi(r)) return false;
    if (f === 'dp' && !(DP.eligible(r) && DP.has(r) && r.dp.ai && !r.dp.na)) return false;
    if (f === 'dpm' && !(DP.eligible(r) && !DP.has(r))) return false;
    if (isCat && (r.category || '') !== cat) return false;
    if (f === 'bad') { if (collOf(r) === 'sausage') { const s = calc(r, 1).status; if (s !== 'low' && s !== 'high') return false; } else if (saltStatusOther(saltAnalysis(r, 1), collOf(r)) !== 'high') return false; }
    if (!q) return true;
    return r.name.toLowerCase().includes(q) || (r.category || '').toLowerCase().includes(q) || r.ingredients.some(i => i.name.toLowerCase().includes(q));
  });
  $('#count').textContent = (q && !isCat) ? rs.length + ' matches in all recipe tabs' : rs.length + ' of ' + inColl.length + ' recipes';
  const groups = {}; rs.forEach(r => { const g = r.category || 'Uncategorised'; (groups[g] = groups[g] || []).push(r); });
  let h = '';
  Object.keys(groups).sort((a, b) => a.localeCompare(b)).forEach(g => {
    h += '<h3 style="--cat:' + catColour(g) + '">' + esc(g) + '</h3>';
    groups[g].forEach(r => {
      h += '<a style="--cat:' + catColour(g) + '" data-id="' + r.id + '" class="' + (V.page === 'recipe' && V.id === r.id ? 'sel' : '') + '">' + dotFor(r) + '<span class="nm">' + esc(r.name) + '</span>' + (q && collOf(r) !== V.coll ? '<span class="pill coll">' + esc(COLL_NAME[collOf(r)]) + '</span>' : '') + (r.favorite ? '<span class="star">★</span>' : '') + '</a>';
    });
  });
  $('#list').innerHTML = h || '<div class="empty">No recipes match.</div>';
}
function renderNoteList() {
  const q = $('#q').value.trim().toLowerCase(), f = buildFilter(true), cat = f.startsWith('cat:') ? f.slice(4) : null;
  const ns = S.notes.filter(n => (cat === null || (n.kind || '') === cat) && (!q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q) || n.kind.toLowerCase().includes(q)));
  $('#count').textContent = ns.length + ' of ' + S.notes.length + ' notes';
  const groups = {}; ns.forEach(n => (groups[n.kind] = groups[n.kind] || []).push(n));
  let h = '';
  Object.keys(groups).sort((a, b) => a.localeCompare(b)).forEach(g => {
    h += '<h3 style="--cat:' + catColour(g) + '">' + esc(g) + '</h3>';
    groups[g].forEach(n => {
      h += '<a style="--cat:' + catColour(g) + '" data-note="' + n.id + '" class="' + (V.page === 'note' && V.noteId === n.id ? 'sel' : '') + '"><span class="nm">' + esc(n.title) + '</span>' + (n.file_path ? '<span class="pill">file</span>' : '') + '</a>';
    });
  });
  $('#list').innerHTML = h || '<div class="empty">No notes match.</div>';
}



/* cheese tab: see cheese.js */
function renderCheese() { Cheese.show(); if (V.fromSearch) addBackBar(); }

/* 5.15.0: redraw the tabs when the window changes size (they fold into a drop-down when there is no room) */
let _tabRT = 0; window.addEventListener('resize', () => { clearTimeout(_tabRT); _tabRT = setTimeout(() => { try { renderTabs(); } catch (e) {} }, 150); });
