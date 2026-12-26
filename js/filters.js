'use strict';
/* ====================== Filter bar for the recipe tabs (5.13.0) ======================
   Like a shop catalogue: one box to type in, a row of drop-down buttons (Course, Origin, Main ingredient, Category,
   More, Sort), and the filters in force as chips you can ✕ off, with Clear filters. Ticks in one drop-down mean
   "any of these"; different drop-downs all have to match. "All tabs" widens the list to every recipe tab.
   Course comes from a recipe's dinner-party data; Origin (a country) and Main ingredient (one group, the principal
   ingredient) are recipe fields, set in the editor or filled in by the AI for all recipes from Tools (marked ✦).
   Cheese recipes are left out for now. The Search page is unchanged. */
const FB = (function () {
  /* 5.15.1: the main-ingredient groups are yours to edit (Settings > Organisation); [key, name, hint for the AI] */
  const MAIN_DEF = [['meat', 'Meat', 'beef, pork, lamb, veal, mixed meats, sausages, charcuterie, offal'], ['poultry', 'Poultry and game', 'poultry, game birds, venison and other game'], ['fish', 'Fish and seafood', 'fish and shellfish'],
    ['veg', 'Vegetables, pulses and grains', 'vegetables, pulses, grains, pasta, rice, savoury bread'], ['dairy', 'Cheese, eggs and dairy', 'cheese, eggs, milk'], ['sweet', 'Sweet things and baking', 'desserts, cakes, sweet baking, preserves']];
  const mains = () => { const m = S && S.settings && Array.isArray(S.settings.mains) && S.settings.mains.length ? S.settings.mains : null; return m ? m.map(x => [x.k, x.label, x.hint || '']) : MAIN_DEF; };
  const REGIONS = [['British Isles', ['British', 'English', 'Scottish', 'Welsh', 'Irish', 'Cornish']], ['France', ['French', 'Breton', 'Alsatian', 'Provençal']], ['Italy', ['Italian', 'Sicilian']], ['Iberia', ['Spanish', 'Portuguese', 'Catalan', 'Basque']],
    ['Low Countries', ['Dutch', 'Belgian']], ['Central Europe', ['German', 'Austrian', 'Swiss', 'Polish', 'Czech', 'Slovak', 'Hungarian']], ['Nordic and Baltic', ['Swedish', 'Danish', 'Norwegian', 'Finnish', 'Icelandic', 'Estonian', 'Latvian', 'Lithuanian', 'Nordic']],
    ['Eastern Europe', ['Russian', 'Ukrainian', 'Belarusian', 'Romanian', 'Moldovan']], ['Balkans and Greece', ['Greek', 'Bulgarian', 'Serbian', 'Croatian', 'Slovenian', 'Bosnian', 'Albanian', 'Macedonian']],
    ['Middle East and Caucasus', ['Turkish', 'Armenian', 'Georgian', 'Azerbaijani', 'Lebanese', 'Syrian', 'Iranian', 'Persian', 'Israeli', 'Jewish', 'Iraqi']], ['Africa', ['Moroccan', 'Tunisian', 'Algerian', 'Egyptian', 'Ethiopian', 'South African', 'West African']],
    ['South Asia', ['Indian', 'Pakistani', 'Bangladeshi', 'Sri Lankan', 'Nepalese', 'Anglo-Indian']], ['East and South-East Asia', ['Chinese', 'Japanese', 'Korean', 'Thai', 'Vietnamese', 'Malaysian', 'Indonesian', 'Filipino']], ['Americas', ['American', 'Mexican', 'Canadian', 'Caribbean', 'Brazilian', 'Argentinian', 'Peruvian']]];
  const regionOf = c => { const x = REGIONS.find(r => r[1].some(n => n.toLowerCase() === String(c).toLowerCase())); return x ? x[0] : 'Elsewhere'; };
  const COUNTRIES = REGIONS.flatMap(r => r[1]);
  /* 5.15.3: recipes the AI fill-in failed on, kept on this device until a later run succeeds for them */
  const FAILK = 'rc.ai.fail';
  const fails = () => { try { return JSON.parse(localStorage.getItem(FAILK) || '{}') || {}; } catch (e) { return {}; } };
  const setFail = (id, err) => { const f = fails(); if (err) f[id] = { err: String(err).slice(0, 200), at: new Date().toISOString().slice(0, 16).replace('T', ' ') }; else delete f[id]; try { localStorage.setItem(FAILK, JSON.stringify(f)); } catch (e) {} };
  const st = { course: new Set(), origin: new Set(), main: new Set(), cat: new Set(), more: new Set(), sort: 'az', all: false, open: '' };
  const MORE = () => [['dish', 'Dishes only (no blends, stocks, cures…)'], ['aifail', '✦ AI fill-in failed'], ['fav', '★ Favourites'], ['bad', V.coll === 'sausage' ? 'Salt out of range' : 'High salt'], ['ai', '✦ AI not yet checked'], ['dpm', 'Party data missing'], ['dpc', 'Party data not checked'], ['made', 'Has makes'], ['book', 'From a book in the Library'], ['nofb', 'Origin or main ingredient missing']];
  const SORTS = [['az', 'A–Z by category'], ['name', 'A–Z'], ['changed', 'Recently changed'], ['made', 'Recently made']];
  const mainName = k => (mains().find(m => m[0] === k) || [k, k])[1];
  const isRecipeTab = () => TABIDS.has(V.coll) && !['cheese', 'library', 'parties', 'notes'].includes(V.coll);
  let lastMade = null;
  const made = () => { if (lastMade) return lastMade; lastMade = {}; Store.keys('makes/').filter(isMakePath).forEach(p => { const h = Store.get(p); if (h && h.rid && (!lastMade[h.rid] || h.start > lastMade[h.rid])) lastMade[h.rid] = h.start; }); setTimeout(() => { lastMade = null; }, 2000); return lastMade; };

  /* does r pass every group except `skip` (used for the counts in each drop-down) */
  function pass(r, skip) {
    const p = r.dp || {};
    if (skip !== 'course' && st.course.size && !(p.courses || []).some(c => st.course.has(c))) return false;
    if (skip !== 'origin' && st.origin.size && !st.origin.has(r.origin || '')) return false;
    if (skip !== 'main' && st.main.size && !st.main.has(mains().some(m => m[0] === r.main) ? r.main : '')) return false;
    if (skip !== 'cat' && st.cat.size && !st.cat.has(r.category || '')) return false;
    if (skip !== 'more') for (const m of st.more) {
      if (m === 'dish' && r.dp && r.dp.na) return false;
      if (m === 'aifail' && !fails()[r.id]) return false;
      if (m === 'fav' && !r.favorite) return false;
      if (m === 'ai' && !AIF.hasAi(r)) return false;
      if (m === 'dpm' && DP.has(r)) return false;
      if (m === 'dpc' && !(DP.has(r) && r.dp.ai && !r.dp.na)) return false;
      if (m === 'made' && !made()[r.id]) return false;
      if (m === 'book' && !r.book) return false;
      if (m === 'nofb' && r.origin && mains().some(x => x[0] === r.main)) return false;
      if (m === 'bad') { if (collOf(r) === 'sausage') { const s = calc(r, 1).status; if (s !== 'low' && s !== 'high') return false; } else if (saltStatusOther(saltAnalysis(r, 1), collOf(r)) !== 'high') return false; }
    }
    return true;
  }
  const scope = () => S.recipes.filter(r => r.collection !== 'cheese' && (st.all ? true : collOf(r) === V.coll));
  function list(q) {
    const rs = scope().filter(r => pass(r) && (!q || r.name.toLowerCase().includes(q) || (r.category || '').toLowerCase().includes(q) || (r.origin || '').toLowerCase().includes(q) || r.ingredients.some(i => i.name.toLowerCase().includes(q))));
    if (st.sort === 'changed') rs.sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
    else if (st.sort === 'made') { const m = made(); rs.sort((a, b) => (m[b.id] || 0) - (m[a.id] || 0) || a.name.localeCompare(b.name)); }
    else rs.sort((a, b) => a.name.localeCompare(b.name));
    return rs;
  }
  const active = () => st.course.size + st.origin.size + st.main.size + st.cat.size + st.more.size;

  /* ---------- the bar ---------- */
  function options(g) {
    const base = scope().filter(r => pass(r, g)), cnt = {};
    const add = k => { cnt[k] = (cnt[k] || 0) + 1; };
    if (g === 'course') { base.forEach(r => ((r.dp && r.dp.courses) || []).forEach(add)); return DP.COURSES.map(c => [c[0], c[1], cnt[c[0]] || 0]); }
    if (g === 'main') { base.forEach(r => add(r.main || '')); const M = mains(), known = new Set(M.map(m => m[0])), lost = Object.keys(cnt).filter(k => k && !known.has(k)).reduce((a, k) => a + cnt[k], 0);
      return M.map(m => [m[0], m[1], cnt[m[0]] || 0]).concat(cnt[''] || lost ? [['', 'Not set', (cnt[''] || 0) + lost]] : []); }
    if (g === 'origin') { base.forEach(r => add(r.origin || '')); return Object.keys(cnt).sort((a, b) => (a === '') - (b === '') || regionOf(a).localeCompare(regionOf(b)) || a.localeCompare(b)).map(k => [k, k || 'Not set', cnt[k], k ? regionOf(k) : 'Not set']); }
    if (g === 'cat') { base.forEach(r => add(r.category || '')); return Object.keys(cnt).sort((a, b) => (a === '') - (b === '') || a.localeCompare(b)).map(k => [k, k || 'Uncategorised', cnt[k]]); }
    if (g === 'more') { const all = scope().filter(r => pass(r, 'more')); return MORE().map(m => { const save = new Set(st.more); st.more = new Set([m[0]]); const n = all.filter(r => pass(r)).length; st.more = save; return [m[0], m[1], n]; }); }
    return [];
  }
  const LABEL = { course: 'Course', origin: 'Origin', main: 'Main ingredient', cat: 'My groups', more: 'More' };
  function bar() {
    let el = document.getElementById('fbar');
    if (!el) { el = document.createElement('div'); el.id = 'fbar'; document.getElementById('frow').appendChild(el); }
    const btn = g => { const n = st[g].size; return '<button class="fbtn' + (n ? ' on' : '') + (st.open === g ? ' open' : '') + '" data-fg="' + g + '">' + LABEL[g] + (n ? ' (' + n + ')' : '') + ' ▾</button>'; };
    let h = '<div class="frow">' + ['course', 'origin', 'main', 'cat', 'more'].map(btn).join('') +
      '<button class="fbtn' + (st.open === 'sort' ? ' open' : '') + '" data-fg="sort">Sort ▾</button>' +
      '<label class="fall"><input type="checkbox" id="fb-all"' + (st.all ? ' checked' : '') + '> All tabs</label></div>';
    let pop = '';
    if (st.open) {
      let h = '<div class="fpop">';
      if (st.open === 'sort') h += SORTS.map(s => '<label><input type="radio" name="fb-sort" value="' + s[0] + '"' + (st.sort === s[0] ? ' checked' : '') + '> ' + s[1] + '</label>').join('');
      else { let reg = null; options(st.open).forEach(o => { if (o[3] && o[3] !== reg) { reg = o[3]; h += '<div class="freg">' + esc(reg) + '</div>'; } h += '<label' + (o[2] ? '' : ' class="f0"') + '><input type="checkbox" data-fv="' + esc(o[0]) + '"' + (st[st.open].has(o[0]) ? ' checked' : '') + '> ' + esc(o[1]) + ' <span class="fn">' + o[2] + '</span></label>'; }); }
      h += '<div class="fpopx"><button class="btn small" id="fb-done">Done</button></div></div>'; pop = h;
    }
    const chips = [];
    ['course', 'origin', 'main', 'cat', 'more'].forEach(g => st[g].forEach(v => {
      const t = g === 'course' ? (v === 'main' ? 'Main course' : (DP.COURSES.find(c => c[0] === v) || [v, v])[1]) : g === 'main' ? (v ? mainName(v) : 'Main ingredient not set') : g === 'more' ? (MORE().find(m => m[0] === v) || [v, v])[1] : g === 'cat' ? (v || 'Uncategorised') : (v || 'Origin not set');
      chips.push('<span class="fchip" data-cg="' + g + '" data-cv="' + esc(v) + '">' + esc(t) + ' ✕</span>');
    }));
    if (st.sort !== 'az') chips.push('<span class="fchip fsort" data-cg="sort">' + esc((SORTS.find(s => s[0] === st.sort) || ['', ''])[1]) + ' ✕</span>');
    if (chips.length) h += '<div class="fchips">' + chips.join('') + '<a id="fb-clear">Clear filters</a></div>';
    /* 5.20.1: a tick redraws the drop-down; keep it scrolled where it was, with the ticked line under the pointer even if the chips row grew */
    const old = el.querySelector('.fpop'), keep = old && el.dataset.pop === st.open ? old.scrollTop : 0, foc = old && old.contains(document.activeElement) ? document.activeElement : null;
    const same = foc && (foc.dataset.fv != null ? i => i.dataset.fv === foc.dataset.fv : foc.name === 'fb-sort' ? i => i.value === foc.value : null), y = same ? foc.getBoundingClientRect().top : 0;
    el.innerHTML = h + pop;   // the drop-down opens below the chips, so they stay clickable
    el.dataset.pop = st.open;
    const now = el.querySelector('.fpop');
    if (now && keep) now.scrollTop = keep;
    if (now && same) { const i = [...now.querySelectorAll('input')].find(same); if (i) { i.focus({ preventScroll: true }); now.scrollTop += i.getBoundingClientRect().top - y; } }
  }
  document.addEventListener('click', e => {
    const el = document.getElementById('fbar'); if (!el || el.hidden) return;
    const b = e.target.closest('[data-fg]'); if (b && el.contains(b)) { st.open = st.open === b.dataset.fg ? '' : b.dataset.fg; renderList(); return; }
    const c = e.target.closest('.fchip'); if (c && el.contains(c)) { if (c.dataset.cg === 'sort') st.sort = 'az'; else st[c.dataset.cg].delete(c.dataset.cv); renderList(); return; }
    if (e.target.id === 'fb-clear') { ['course', 'origin', 'main', 'cat', 'more'].forEach(g => st[g].clear()); st.sort = 'az'; st.open = ''; renderList(); return; }
    if (e.target.id === 'fb-done') { st.open = ''; renderList(); return; }
    if (st.open && !el.contains(e.target)) { st.open = ''; renderList(); }
  });
  document.addEventListener('change', e => {
    const el = document.getElementById('fbar'); if (!el || !el.contains(e.target)) return;
    if (e.target.id === 'fb-all') st.all = e.target.checked;
    else if (e.target.name === 'fb-sort') st.sort = e.target.value;
    else if (e.target.dataset.fv != null) { const S2 = st[st.open]; e.target.checked ? S2.add(e.target.dataset.fv) : S2.delete(e.target.dataset.fv); }
    renderList();
  });

  /* ---------- the list ---------- */
  function render() {
    const el = document.getElementById('fbar'), sel = document.getElementById('filter'), tools = document.querySelector('#frow .tools');
    if (!isRecipeTab()) { if (el) el.hidden = true; sel.hidden = false; tools.hidden = V.coll === 'cheese'; return false; }
    tools.hidden = true; $('#q').value = ''; bar(); document.getElementById('fbar').hidden = false;   // 5.15.0: recipe tabs use the drop-downs; finding by name is the Search button
    const q = $('#q').value.trim().toLowerCase(), rs = list(q), total = scope().length;
    $('#count').textContent = rs.length + ' of ' + total + ' recipes' + (st.all ? ' in all tabs' : '');
    const F = st.more.has('aifail') ? fails() : null;
    const item = (r, g) => '<a style="--cat:' + catColour(g || r.category || 'x') + '" data-id="' + r.id + '" class="' + (V.page === 'recipe' && V.id === r.id ? 'sel' : '') + '"' + (F && F[r.id] ? ' title="' + esc('AI fill-in failed ' + F[r.id].at + ': ' + F[r.id].err) + '"' : '') + '>' + dotFor(r) + '<span class="nm">' + esc(r.name) + '</span>' +
      (collOf(r) !== V.coll ? '<span class="pill coll">' + esc(COLL_NAME[collOf(r)] || '') + '</span>' : '') + (r.favorite ? '<span class="fav">★</span>' : '') + (AIF.hasAi(r) ? '<span class="aimk" title="' + esc('AI not yet checked: ' + AIF.pending(r).join(', ')) + '">✦</span>' : '') + '</a>';
    let h = '';
    if (st.sort === 'az') {
      const groups = {}; rs.forEach(r => { const g = r.category || 'Uncategorised'; (groups[g] = groups[g] || []).push(r); });
      Object.keys(groups).sort((a, b) => a.localeCompare(b)).forEach(g => { h += '<h3 style="--cat:' + catColour(g) + '">' + esc(g) + '</h3>' + groups[g].map(r => item(r, g)).join(''); });
    } else h = rs.map(r => item(r)).join('');
    $('#list').innerHTML = h || '<div class="empty">No recipes match.' + (active() ? ' <a id="fb-clear2" style="cursor:pointer;text-decoration:underline">Clear filters</a>' : '') + '</div>';
    const c2 = document.getElementById('fb-clear2'); if (c2) c2.onclick = () => document.getElementById('fb-clear') && document.getElementById('fb-clear').click();
    return true;
  }

  /* ---------- editor fields ---------- */
  function editorHtml(d) {
    const a = d.ai_fill || {}, mk = k => a[k] ? AIF.mark(a[k], ' Change it, or click to confirm.') : '';
    return '<label class="f" style="position:relative">Origin ' + '<span data-aio="origin">' + mk('origin') + '</span><input id="e-origin" value="' + esc(d.origin || '') + '" placeholder="e.g. Polish" autocomplete="off"><div id="e-osug" class="osug" hidden></div></label>' +
      '<label class="f">Main ingredient <span data-aio="main">' + mk('main') + '</span><select id="e-main"><option value="">(not set)</option>' + mains().map(m => '<option value="' + esc(m[0]) + '"' + (d.main === m[0] ? ' selected' : '') + '>' + esc(m[1]) + '</option>').join('') + '</select></label>';
  }
  function bindEditor(d, markDirty) {
    const o = document.getElementById('e-origin'), m = document.getElementById('e-main'); if (!o) return;
    const clear = k => { if (d.ai_fill) delete d.ai_fill[k]; const s = document.querySelector('[data-aio="' + k + '"]'); if (s) s.innerHTML = ''; };
    /* 5.15.0: an alphabetical list that narrows to the origins starting with what you type */
    const box = document.getElementById('e-osug'); let hi = -1, items = [];
    const all = Array.from(new Set(COUNTRIES.concat(S.recipes.map(r => r.origin).filter(Boolean)))).sort((a, b) => a.localeCompare(b));
    const show = () => { const v = o.value.trim().toLowerCase(); items = all.filter(c => !v || c.toLowerCase().startsWith(v)); hi = -1;
      box.innerHTML = items.map((c, k) => '<div data-k="' + k + '">' + esc(c) + '</div>').join('') || '<div class="muted">No match: what you typed is kept</div>'; box.hidden = false; };
    const pick = c => { o.value = c; d.origin = c; clear('origin'); markDirty(); box.hidden = true; };
    o.onfocus = show;
    o.oninput = () => { d.origin = o.value.trim(); clear('origin'); markDirty(); show(); };
    o.onkeydown = e => { if (box.hidden) return; const n = items.length;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hi = (hi + (e.key === 'ArrowDown' ? 1 : n - 1)) % Math.max(n, 1); box.querySelectorAll('[data-k]').forEach((x, k) => x.classList.toggle('hi', k === hi)); const h = box.querySelector('.hi'); if (h) h.scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'Enter' && hi >= 0) { e.preventDefault(); pick(items[hi]); } else if (e.key === 'Escape') box.hidden = true; };
    box.onmousedown = e => { const x = e.target.closest('[data-k]'); if (x) { e.preventDefault(); pick(items[+x.dataset.k]); } };
    o.onblur = () => setTimeout(() => { box.hidden = true; }, 120);
    m.onchange = () => { d.main = m.value; clear('main'); markDirty(); };
    document.querySelectorAll('[data-aio]').forEach(s => s.onclick = e => { if (e.target.closest('.aimk')) { e.preventDefault(); clear(s.dataset.aio); markDirty(); } });
  }

  /* ---------- the AI, for all recipes ---------- */
  async function classify(r) {
    const res = await Library.ai.call({ model: Library.ai.model(), max_tokens: 200,
      system: 'You classify recipes for a British home cook. Reply with ONE JSON object only.',
      messages: [{ role: 'user', content: JSON.stringify({ recipe: r.name, category: r.category || '', notes: (r.notes || '').slice(0, 400), ingredients: r.ingredients.slice(0, 30).map(i => [i.amount, i.unit, i.name].filter(x => x != null && x !== '').join(' ')) }) +
        '\n\nReply {"origin": string (the country the dish comes from, as an adjective in UK English: "British", "French", "Polish", "Swedish"…; "International" only if it truly has none), "main": one of ' + mains().map(m => '"' + m[0] + '" (' + (m[2] || m[1]) + ')').join(', ') + ' — ONE group, by the principal ingredient or what the recipe is (a sauce or pickle goes by what it is, if a group fits)}' }] });
    const t = (res.content || []).filter(b => b.type === 'text').map(b => b.text || '').join(''), s = t.indexOf('{'), e = t.lastIndexOf('}');
    let j = null; try { j = JSON.parse(t.slice(s, e + 1)); } catch (x) {} if (!j) throw new Error('the AI did not return a usable answer');
    return { origin: String(j.origin || '').trim(), main: mains().some(m => m[0] === j.main) ? j.main : '' };
  }
  /* 5.15.2: one tool for everything the AI fills in across the recipes; each part only where it is missing */
  async function batch() {
    if (!AIR.hasKey()) { toast('This needs an API key: Settings, AI and Library', true); return; }
    const okMain = r => mains().some(m => m[0] === r.main), recs = S.recipes.filter(r => r.collection !== 'cheese');
    const needDp = r => !DP.has(r), needFin = r => DP.has(r) && !r.dp.na && !r.dp.fin_asked && !r.dp.stop && !r.dp.hold && !r.dp.fin_where, needFb = r => !r.origin || !okMain(r);
    const nDp = recs.filter(needDp).length, nFin = recs.filter(needFin).length, nFb = recs.filter(needFb).length;
    if (!nDp && !nFin && !nFb) { toast('Nothing is missing: every recipe has its AI data'); return; }
    const tick = (id, n, t) => '<label class="chk" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="' + id + '" style="width:auto"' + (n ? ' checked' : ' disabled') + '> ' + t + ' <b style="margin-left:auto">' + n + '</b></label>';
    const pick = await modal('<h3>Fill in missing AI data</h3><p>For recipes on every tab except cheese-making. Only what is missing is filled in, marked ✦ for you to check; nothing you have entered is changed.</p>' +
      tick('ai-x-dp', nDp, 'Dinner-party data (courses, times, oven and hob, making ahead)') + tick('ai-x-fin', nFin, 'Making ahead fields, for recipes whose party data lacks them') + tick('ai-x-fb', nFb, 'Origin and main ingredient') +
      '<p class="help">Each recipe is saved as it is done (History keeps the earlier version). About a penny a recipe for each part. You can stop at any time.</p>',
      [{ label: 'Cancel', value: null }, { label: 'Start', cls: 'primary', value: o => ({ dp: o.querySelector('#ai-x-dp').checked, fin: o.querySelector('#ai-x-fin').checked, fb: o.querySelector('#ai-x-fb').checked }) }]);
    if (!pick || !(pick.dp || pick.fin || pick.fb)) return;
    const todo = recs.filter(r => (pick.dp && needDp(r)) || (pick.fin && needFin(r)) || (pick.fb && needFb(r)));
    const pr = document.createElement('div'); pr.className = 'overlay'; pr.innerHTML = '<div class="modal"><h3>Filling in AI data</h3><p id="fb-p">Starting…</p><div class="row"><button class="btn" id="fb-stop">Stop</button></div></div>';
    document.body.appendChild(pr); let stop = false; pr.querySelector('#fb-stop').onclick = () => { stop = true; pr.querySelector('#fb-stop').disabled = true; pr.querySelector('#fb-p').textContent += ' (stopping after the ones in progress)'; };
    let n = 0, bad = 0, na = 0; const q = todo.slice(), failed = [], at = new Date().toISOString().slice(0, 10), num = v => v == null || v === '' || !isFinite(+v) ? null : +v;
    await Promise.all([0, 1, 2].map(async () => {
      while (q.length && !stop) {
        const r = q.shift();
        try {
          const cur = S.recipes.find(x => x.id === r.id); if (!cur) continue; const body = clone(cur); body.ai_fill = body.ai_fill || {};
          if (pick.fb && needFb(cur)) { const c = await classify(cur); if (!cur.origin && c.origin) { body.origin = c.origin; body.ai_fill.origin = { at }; } if (!okMain(cur) && c.main) { body.main = c.main; body.ai_fill.main = { at }; } }
          if (pick.dp && needDp(cur)) { const x = await DP.ask(cur); body.dp = x.dp; if (x.dp && x.dp.na) na++; }
          else if (pick.fin && needFin(cur)) { const j = await DP.askFin(cur), d = body.dp;
            d.stop = String(j.stop || '').trim(); d.hold = String(j.hold || '').trim(); d.fin_where = String(j.fin_where || ''); d.fin_c = num(j.fin_c); d.fin_min = num(j.fin_min); d.fin_asked = true; if (d.stop || d.hold || d.fin_where) d.ai_fin = { at }; }
          if (!Object.keys(body.ai_fill).length) delete body.ai_fill;
          await api('PUT', '/api/recipes/' + r.id, body); n++; setFail(r.id, null);
        } catch (e) { bad++; failed.push({ id: r.id, name: r.name, err: e.message || String(e) }); setFail(r.id, e.message || e); if (/API 40[13]|No API key/.test(e.message || '')) stop = true; }
        pr.querySelector('#fb-p').textContent = 'Done ' + n + ' of ' + todo.length + (bad ? ', ' + bad + ' failed' : '') + '…';
      }
    }));
    pr.remove(); await load(); render();
    const done = modal('<h3>AI data filled in</h3><p>' + n + ' recipe' + (n === 1 ? '' : 's') + ' done' + (na ? ' (' + na + ' marked as not a dinner-party dish)' : '') + (q.length ? '; ' + q.length + ' not done (stopped)' : '') + (bad ? '; ' + bad + ' failed' : '') + '.</p>' +
      (failed.length ? '<p><b>Failed</b> (click one to open it):</p><ul class="faillist">' + failed.map(f => '<li><a data-go="' + f.id + '">' + esc(f.name) + '</a> <span class="muted">' + esc(f.err) + '</span></li>').join('') + '</ul><p class="help">They are also listed under More ▾ › ✦ AI fill-in failed until a later run succeeds. Run this again to retry them.</p>' : '') +
      '<p class="help">More ▾ › ✦ AI not yet checked, Party data not checked, and Origin or main ingredient missing help you work through the rest.</p>', [{ label: 'OK', cls: 'primary', value: true }]);
    const ov = [...document.querySelectorAll('.overlay')].pop();
    if (ov) ov.querySelectorAll('[data-go]').forEach(a => a.onclick = () => { const id = +a.dataset.go; ov.querySelector('button.primary').click(); setTimeout(() => go('recipe', id), 50); });
    await done;
  }

  /* ---------- Settings > Organisation: the main-ingredient groups ---------- */
  function settingsCard() {
    const M = mains(), cnt = {}; S.recipes.forEach(r => { if (r.main) cnt[r.main] = (cnt[r.main] || 0) + 1; });
    return '<h2>Main ingredient groups</h2><p class="help">The groups in the Main ingredient drop-down, and the choices the AI picks from. Rename freely: recipes keep their group. A recipe whose group you delete shows as Not set (Tools › Fill in the filters puts it in a group again).</p>' +
      '<table class="edit"><thead><tr><th>Name</th><th>What goes in it (tells the AI)</th><th>Recipes</th><th></th></tr></thead><tbody>' +
      M.map((m, k) => '<tr data-mk="' + esc(m[0]) + '"><td><input data-ml="' + k + '" value="' + esc(m[1]) + '"></td><td><input data-mh="' + k + '" value="' + esc(m[2]) + '" style="min-width:280px"></td><td class="num">' + (cnt[m[0]] || 0) + '</td><td><button class="mvb" data-md="' + k + '" title="Delete this group">✕</button></td></tr>').join('') +
      '</tbody></table><p class="row-inline"><button class="btn small" id="mg-add">＋ Add a group</button><button class="btn small primary" id="mg-save">Save groups</button></p>';
  }
  function bindSettingsCard(card) {
    let M = mains().map(m => ({ k: m[0], label: m[1], hint: m[2] }));
    const redraw = () => { S.settings.mains = M; card.innerHTML = settingsCard(); bindSettingsCard(card); };
    card.querySelectorAll('[data-ml]').forEach(i => i.oninput = () => { M[+i.dataset.ml].label = i.value; });
    card.querySelectorAll('[data-mh]').forEach(i => i.oninput = () => { M[+i.dataset.mh].hint = i.value; });
    card.querySelectorAll('[data-md]').forEach(b => b.onclick = async () => { const g = M[+b.dataset.md], n = S.recipes.filter(r => r.main === g.k).length;
      if (n && !(await confirmBox('<h3>Delete “' + esc(g.label) + '”?</h3><p>' + n + ' recipe' + (n === 1 ? '' : 's') + ' will show as Not set.</p>', 'Delete', true))) return; M.splice(+b.dataset.md, 1); redraw(); });
    card.querySelector('#mg-add').onclick = () => { M.push({ k: 'g' + Date.now().toString(36), label: 'New group', hint: '' }); redraw(); const ins = card.querySelectorAll('[data-ml]'); const last = ins[ins.length - 1]; if (last) { last.focus(); last.select(); } };
    card.querySelector('#mg-save').onclick = async () => { M = M.filter(m => m.label.trim()).map(m => ({ k: m.k, label: m.label.trim(), hint: m.hint.trim() })); if (!M.length) { toast('Keep at least one group', true); return; }
      try { await api('PUT', '/api/settings', { mains: M }); await load(); toast('Main ingredient groups saved'); card.innerHTML = settingsCard(); bindSettingsCard(card); } catch (e) { toast(e.message, true); } };
  }
  return { render, editorHtml, bindEditor, batch, mains, mainName, regionOf, settingsCard, bindSettingsCard };
})();
