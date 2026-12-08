'use strict';
/* ====================== Dinner Parties tab (5.10.0) ======================
   An event: name, date and time, people at the table, service style (à la russe or à la française) and its courses.
   Each course has a type, one country (a blend across the menu, one per course, not fusion), an optional service
   override, and its dishes: recipes from RC (scaled to the table) or dishes still to find (with the book to look in).
   Drinks: wine style and a non-alcoholic pairing per course, from the AI; bottles = people x bottles per head (1.5).
   Rules from your answers: hot mains are not plated for more than 6; cold starters and desserts can be plated for 12;
   dessert comes before cheese unless flipped; per-guest notes start blank. A recipe put in a menu counts as checked.
   Events are kept in Drive (Recipe Book Data/parties/<id>.json). The cooking plan comes in 5.11, shopping in 5.12. */
const Parties = (function () {
  const TYPES = [['canape', 'Canapés'], ['starter', 'Starter'], ['soup', 'Soup'], ['fish', 'Fish course'], ['sorbet', 'Sorbet / palate cleanser'], ['main', 'Main course'], ['dessert', 'Dessert'], ['cheese', 'Cheese'], ['coffee', 'Coffee and petits fours'], ['table', 'The table (à la française)']];
  const SVC = [['', 'As the event'], ['plated', 'Plated'], ['platter', 'Platters / dishes on the table']];
  const COUNTRIES = ['British', 'English', 'Scottish', 'Welsh', 'Irish', 'French', 'Italian', 'Spanish', 'Portuguese', 'German', 'Austrian', 'Swiss', 'Dutch', 'Belgian', 'Danish', 'Swedish', 'Norwegian', 'Finnish', 'Estonian', 'Latvian', 'Lithuanian', 'Polish', 'Czech', 'Hungarian', 'Greek', 'Turkish', 'Armenian', 'Lebanese', 'Moroccan', 'Indian', 'Chinese', 'Japanese', 'Thai', 'Mexican'];
  const P = { sel: null };
  const path = id => 'parties/' + id + '.json';
  const all = () => Store.keys('parties/').filter(k => k.endsWith('.json')).map(k => Store.get(k)).filter(e => e && e.id);
  const byId = id => Store.get(path(id));
  const tname = t => (TYPES.find(x => x[0] === t) || [t, t])[1];
  const uid = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const fmtDate = s => { if (!s) return 'no date yet'; const d = new Date(s); return isNaN(d) ? s : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  let saveT = 0;
  const save = e => { e.updated = new Date().toISOString().slice(0, 19); clearTimeout(saveT); saveT = setTimeout(() => { Store.put(path(e.id), e); }, 400); };
  const saveNow = e => { clearTimeout(saveT); e.updated = new Date().toISOString().slice(0, 19); Store.put(path(e.id), e); };

  function newEvent() {
    const d = new Date(); d.setDate(d.getDate() + 14); d.setHours(19, 30, 0, 0);
    const iso = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    const e = { id: 'p' + Date.now(), name: 'Dinner party', date: iso, covers: 6, style: 'russe', perHead: 1.5, guests: [], drinksNote: '', created: new Date().toISOString().slice(0, 19),
      courses: ['starter', 'main', 'dessert', 'cheese'].map(t => ({ id: uid(), type: t, label: tname(t), country: '', service: '', items: [], drink: null })) };
    saveNow(e); P.sel = e.id; renderList(); show();
  }

  /* ---------- the sidebar ---------- */
  function renderList() {
    const sel = $('#filter'), html = '<option value="all">All dinner parties</option><option value="up">Coming up</option><option value="past">Past</option>';
    if (sel.dataset.sig !== html) { sel.innerHTML = html; sel.dataset.sig = html; sel.value = 'all'; }
    $('#q').placeholder = 'Filter the dinner parties…';
    const q = ($('#q').value || '').trim().toLowerCase(), f = sel.value, now = new Date().toISOString().slice(0, 16);
    const L = all().filter(e => (!q || (e.name + ' ' + e.courses.map(c => c.country).join(' ')).toLowerCase().includes(q)) && (f === 'all' || (f === 'up' ? (e.date || '') >= now : (e.date || '') < now)))
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    $('#count').textContent = L.length + ' dinner part' + (L.length === 1 ? 'y' : 'ies');
    $('#list').innerHTML = L.map(e => '<a class="' + (P.sel === e.id ? 'sel' : '') + '" data-party="' + esc(e.id) + '"><span class="nm">' + esc(e.name) + '<br><span class="muted" style="font-size:.85em">' + esc(fmtDate(e.date)) + ' · ' + e.covers + '</span></span></a>').join('') || '<div class="empty">None yet. Use ＋ New dinner party.</div>';
  }
  document.getElementById('list').addEventListener('click', e => { const a = e.target.closest('a[data-party]'); if (!a) return; P.sel = a.dataset.party; renderList(); show(); });

  /* ---------- recipes, servings and scaling ---------- */
  const servesOf = r => (r && r.dp && r.dp.serves) || (r ? saltAnalysis(r, 1).serves : null) || null;
  const factorFor = (r, covers) => { const s = servesOf(r); return s ? covers / s : null; };
  const fmtF = f => f == null ? '' : '×' + (Math.round(f * 100) / 100);
  function openScaled(id, covers) {
    const r = recipeById(id); if (!r) return; const f = factorFor(r, covers);
    if (f) { const s = getScale(r), ref = r.ingredients.find(i => i.name === s.ing) || r.ingredients.find(i => i.amount > 0); if (ref && ref.amount > 0) { s.mode = 'ing'; s.ing = ref.name; s.target = Math.round(ref.amount * f * 100) / 100; } }
    V.returnParty = P.sel; go('recipe', id);
  }
  /* a recipe put in a menu counts as checked (your rule) */
  async function markChecked(r) {
    if (!r || !r.dp || r.dp.checked) return;
    const b = clone(r); b.dp = Object.assign({}, b.dp, { checked: true }); delete b.dp.ai;
    try { await api('PUT', '/api/recipes/' + r.id, b); await load(); } catch (e) {}
  }

  /* ---------- warnings for one course ---------- */
  function warnings(e, c) {
    const W = [], svc = c.service || (e.style === 'francaise' ? 'platter' : 'plated');
    c.items.forEach(it => {
      if (it.kind !== 'recipe') return; const r = recipeById(it.rid); if (!r) { W.push('A recipe in this course has been deleted.'); return; }
      const p = r.dp || {};
      if (!servesOf(r)) W.push('“' + r.name + '”: how many it serves is not known, so it cannot be scaled. Set Serves in its Dinner party section.');
      if (!r.dp) W.push('“' + r.name + '” has no dinner-party data yet.');
      if (svc === 'plated' && (c.type === 'main' || p.courses && p.courses.includes('main')) && (p.serve === 'hot' || p.serve === 'warm' || !p.serve) && e.covers > 6) W.push('You plate hot mains for 6 at most: this is for ' + e.covers + '. Serve “' + r.name + '” on platters or from the dish.');
      if (svc === 'plated' && p.plate === 'platter') W.push('“' + r.name + '” is a platter or dish-only recipe, but the course is plated.');
      if (svc === 'plated' && e.covers > 12) W.push('Plating for more than 12.');
    });
    return W;
  }
  function dayChecks(e) {
    const W = [], recs = []; e.courses.forEach(c => c.items.forEach(it => { if (it.kind === 'recipe') { const r = recipeById(it.rid); if (r) recs.push(r); } }));
    const ovenDay = Array.from(new Set(recs.filter(r => r.dp && r.dp.oven_c && !(r.dp.ahead_days > 0)).map(r => r.dp.oven_c)));
    if (ovenDay.length > 1) W.push('On the day the oven is wanted at ' + ovenDay.sort((a, b) => a - b).join(', ') + '°C. The cooking plan (5.11) will sort the order, and the combi oven can take one of them.');
    const rings = recs.filter(r => r.dp && r.dp.hob_rings && r.dp.last_min).reduce((a, r) => a + r.dp.hob_rings, 0);
    if (rings > 4) W.push('Last-minute hob work needs ' + rings + ' rings: more than your 4 gas rings, so the induction rings may be needed.');
    const ahead = recs.filter(r => r.dp && r.dp.ahead_days > 0); if (ahead.length) W.push(ahead.length + ' dish' + (ahead.length === 1 ? '' : 'es') + ' can be made ahead (up to ' + Math.max(...ahead.map(r => r.dp.ahead_days)) + ' days).');
    return W;
  }

  /* ---------- the event page ---------- */
  function show() {
    const m = $('#main'); $('#app').classList.remove('cheese'); m.scrollTop = 0;
    const e = P.sel && byId(P.sel);
    if (!e) {
      const n = all().length;
      m.innerHTML = '<div class="rhead"><h1>🍽 Dinner Parties</h1><div class="actions"><button class="btn primary" id="pt-new">＋ New dinner party</button></div></div>' +
        '<div class="card"><h2>' + (n ? 'Pick a dinner party' : 'No dinner parties yet') + '</h2><p>' + (n ? 'Choose one from the list on the left, or start a new one.' : 'Start one with ＋ New dinner party: the date, how many at the table, the style of service, and a menu built course by course from your recipes and books.') + '</p></div>';
      $('#pt-new').onclick = newEvent; return;
    }
    const bottles = Math.round(e.covers * (e.perHead || 1.5) * 10) / 10;
    let h = '<div class="rhead"><h1>🍽 ' + esc(e.name) + '</h1><div class="actions"><button class="btn small danger" id="pt-del">Delete</button></div><div class="meta">' + esc(fmtDate(e.date)) + ' · ' + e.covers + ' at the table · ' + (e.style === 'francaise' ? 'à la française' : 'à la russe') + '</div></div>' +
      '<div class="card"><div class="form-grid"><label class="f">Name<input id="pt-name" value="' + esc(e.name) + '"></label><label class="f">Date and time<input type="datetime-local" id="pt-date" value="' + esc(e.date || '') + '"></label>' +
      '<label class="f">People at the table (including you)<input id="pt-cov" type="number" min="1" max="14" value="' + e.covers + '"></label>' +
      '<label class="f">Service<select id="pt-style"><option value="russe"' + (e.style !== 'francaise' ? ' selected' : '') + '>À la russe: course by course</option><option value="francaise"' + (e.style === 'francaise' ? ' selected' : '') + '>À la française: many dishes on the table at once</option></select></label></div></div>';
    e.courses.forEach((c, k) => {
      const W = warnings(e, c), next = e.courses[k + 1];
      h += '<div class="card ptc" data-c="' + c.id + '"><div class="row-inline" style="gap:10px;align-items:flex-end">' +
        '<span class="ptmv"><button class="mvb" data-pa="up" data-k="' + k + '" title="Move this course up">▲</button><button class="mvb" data-pa="down" data-k="' + k + '" title="Move this course down">▼</button></span>' +
        '<label class="f" style="min-width:150px">Course<select data-cf="type">' + TYPES.map(t => '<option value="' + t[0] + '"' + (c.type === t[0] ? ' selected' : '') + '>' + t[1] + '</option>').join('') + '</select></label>' +
        '<label class="f" style="flex:1;min-width:140px">Heading<input data-cf="label" value="' + esc(c.label) + '"></label>' +
        '<label class="f" style="min-width:140px">Country<input data-cf="country" list="pt-countries" value="' + esc(c.country) + '" placeholder="e.g. Polish"></label>' +
        '<label class="f" style="min-width:150px">Service<select data-cf="service">' + SVC.map(s => '<option value="' + s[0] + '"' + ((c.service || '') === s[0] ? ' selected' : '') + '>' + s[1] + '</option>').join('') + '</select></label>' +
        '<button class="btn small danger" data-pa="cdel" title="Remove this course">✕</button></div>';
      h += c.items.length ? '<ul class="ptitems">' + c.items.map((it, j) => {
        if (it.kind === 'recipe') {
          const r = recipeById(it.rid); if (!r) return '<li class="muted">(deleted recipe) <button class="mvb" data-pa="idel" data-j="' + j + '">✕</button></li>';
          const f = factorFor(r, e.covers), s = servesOf(r);
          return '<li><a data-open="' + r.id + '"><b>' + esc(r.name) + '</b></a> <span class="muted">' + (s ? 'serves ' + s + ' → ' + e.covers + ' (' + fmtF(f) + ')' : 'serves ?') + '</span>' + (r.dp ? '<br><span class="help">' + esc(DP.summary(r)) + '</span>' : '') +
            ' <button class="mvb" data-pa="idel" data-j="' + j + '" title="Take out of the menu">✕</button></li>';
        }
        return '<li><b>' + esc(it.text) + '</b> <span class="pill">to find</span>' + (it.book ? ' <span class="muted">look in ' + esc(Library.bookTitle({ book: it.book }) || 'a book') + '</span>' : '') + (it.why ? '<br><span class="help">' + esc(it.why) + '</span>' : '') + ' <button class="mvb" data-pa="idel" data-j="' + j + '" title="Take out of the menu">✕</button></li>';
      }).join('') + '</ul>' : '<p class="muted">No dishes yet.</p>';
      h += '<p class="row-inline"><button class="btn small" data-pa="addr">＋ Add a recipe</button><button class="btn small" data-pa="addt">＋ Add a dish still to find</button>' + (AIR.hasKey() ? '<button class="btn small" data-pa="ideas">✦ Ideas for this course</button>' : '') + '</p>';
      if (c.drink) h += '<p class="help">🍷 ' + esc(c.drink.wine || '') + (c.drink.share ? ' (about ' + c.drink.share + ' bottle' + (c.drink.share === 1 ? '' : 's') + ')' : '') + (c.drink.nonalc ? '<br>🥤 ' + esc(c.drink.nonalc) : '') + '</p>';
      if (W.length) h += W.map(w => '<p class="sigwarn">⚠ ' + esc(w) + '</p>').join('');
      h += '</div>';
      if (next && ((c.type === 'dessert' && next.type === 'cheese') || (c.type === 'cheese' && next.type === 'dessert'))) h += '<p class="row-inline" style="margin:-8px 0 12px"><button class="btn small" data-flip="' + k + '">⇅ ' + (c.type === 'dessert' ? 'Cheese before dessert' : 'Dessert before cheese') + '</button></p>';
    });
    h += '<p class="row-inline"><select id="pt-addtype">' + TYPES.map(t => '<option value="' + t[0] + '">' + t[1] + '</option>').join('') + '</select><button class="btn small" id="pt-addc">＋ Add a course</button></p>';
    h += '<datalist id="pt-countries">' + COUNTRIES.map(c => '<option value="' + c + '">').join('') + '</datalist>';
    /* drinks */
    h += '<div class="card"><h2>Drinks</h2><div class="form-grid"><label class="f">Bottles of wine per head<input id="pt-ph" inputmode="decimal" value="' + esc(e.perHead || 1.5) + '"></label><div class="f"><span>Total</span><b style="font-size:1.2em">about ' + bottles + ' bottles</b></div></div>' +
      (AIR.hasKey() ? '<p><button class="btn small" id="pt-drinks">✦ Suggest wine styles and non-alcoholic pairings</button> <span class="help">Styles by course, not particular bottles. Shown under each course.</span></p>' : '') +
      (e.drinksNote ? '<p class="help">' + esc(e.drinksNote) + '</p>' : '') + '</div>';
    /* guests */
    h += '<div class="card"><h2>Guests</h2>' + (e.guests.length ? '<table class="edit"><thead><tr><th>Name</th><th>Note</th><th></th></tr></thead><tbody>' + e.guests.map((g, j) => '<tr><td><input data-gn="' + j + '" value="' + esc(g.name) + '"></td><td><input data-gt="' + j + '" value="' + esc(g.note) + '" style="min-width:240px"></td><td><button class="mvb" data-gdel="' + j + '">✕</button></td></tr>').join('') + '</tbody></table>' : '<p class="muted">No names yet (optional).</p>') +
      '<p><button class="btn small" id="pt-gadd">＋ Add a guest</button></p></div>';
    /* checks */
    h += e.courses.some(c => c.items.some(it => it.kind === 'recipe')) ? Plan.html(e) + Shop.html(e) : '<div class="card"><h2>Cooking plan</h2><p class="muted">Add some recipes to the menu and the plan and shopping list appear here.</p></div>';
    h += Shop.reviewHtml(e);
    m.innerHTML = h; bind(e);
  }

  function bind(e) {
    const g = id => document.getElementById(id), redraw = () => { save(e); renderList(); show(); };
    g('pt-name').oninput = ev => { e.name = ev.target.value; save(e); renderList(); document.querySelector('.rhead h1').textContent = '🍽 ' + e.name; };
    g('pt-date').onchange = ev => { e.date = ev.target.value; redraw(); };
    g('pt-cov').onchange = ev => { e.covers = Math.max(1, Math.min(14, parseInt(ev.target.value, 10) || 6)); redraw(); };
    g('pt-style').onchange = ev => { e.style = ev.target.value; redraw(); };
    g('pt-ph').onchange = ev => { const v = parseFloat(ev.target.value); e.perHead = isFinite(v) && v >= 0 ? v : 1.5; redraw(); };
    g('pt-del').onclick = async () => { if (!(await confirmBox('<h3>Delete “' + esc(e.name) + '”?</h3><p>The recipes are not touched.</p>', 'Delete', true))) return; clearTimeout(saveT); Store.del(path(e.id)); P.sel = null; renderList(); show(); };
    g('pt-addc').onclick = () => { const t = g('pt-addtype').value; e.courses.push({ id: uid(), type: t, label: tname(t), country: '', service: '', items: [], drink: null }); redraw(); };
    g('pt-gadd').onclick = () => { e.guests.push({ name: '', note: '' }); redraw(); };
    if (g('pt-drinks')) g('pt-drinks').onclick = () => drinks(e);
    Plan.bind(e, redraw); Shop.bind(e, redraw); Shop.bindReview(e);
    document.querySelectorAll('[data-gn],[data-gt]').forEach(i => i.oninput = () => { const j = +(i.dataset.gn || i.dataset.gt); e.guests[j][i.dataset.gn != null ? 'name' : 'note'] = i.value; save(e); });
    document.querySelectorAll('[data-gdel]').forEach(b => b.onclick = () => { e.guests.splice(+b.dataset.gdel, 1); redraw(); });
    document.querySelectorAll('[data-flip]').forEach(b => b.onclick = () => { const k = +b.dataset.flip; [e.courses[k], e.courses[k + 1]] = [e.courses[k + 1], e.courses[k]]; redraw(); });
    document.querySelectorAll('[data-open]').forEach(a => a.onclick = () => openScaled(+a.dataset.open, e.covers));
    document.querySelectorAll('.ptc').forEach(card => {
      const c = e.courses.find(x => x.id === card.dataset.c);
      card.querySelectorAll('[data-cf]').forEach(i => { i.oninput = i.onchange = ev => { const f = i.dataset.cf; c[f] = i.value; if (f === 'type' && ev.type === 'change') { if (!c.label || TYPES.some(t => t[1] === c.label)) c.label = tname(c.type); redraw(); } else save(e); if (f === 'service' && ev.type === 'change') redraw(); }; });
      card.querySelectorAll('[data-pa]').forEach(b => b.onclick = async () => {
        const a = b.dataset.pa, k = e.courses.indexOf(c);
        if (a === 'up' || a === 'down') { const j = a === 'up' ? k - 1 : k + 1; if (j < 0 || j >= e.courses.length) return; [e.courses[k], e.courses[j]] = [e.courses[j], e.courses[k]]; redraw(); const fb = document.querySelector('.ptc[data-c="' + c.id + '"] [data-pa="' + a + '"]'); if (fb) { fb.focus(); fb.scrollIntoView({ block: 'nearest' }); } return; }
        if (a === 'cdel') { if (c.items.length && !(await confirmBox('<h3>Remove the ' + esc(c.label) + ' course?</h3>', 'Remove', true))) return; e.courses.splice(k, 1); redraw(); return; }
        if (a === 'idel') { c.items.splice(+b.dataset.j, 1); redraw(); return; }
        if (a === 'addr') { const rid = await pickRecipe(c); if (rid) { c.items.push({ kind: 'recipe', rid }); redraw(); markChecked(recipeById(rid)); } return; }
        if (a === 'addt') { const it = await askDish(); if (it) { c.items.push(it); redraw(); } return; }
        if (a === 'ideas') ideas(e, c);
      });
    });
  }

  /* ---------- choosing a recipe ---------- */
  async function pickRecipe(c) {
    const wanted = c.type === 'table' ? null : c.type === 'canape' ? 'canape' : c.type === 'coffee' ? 'dessert' : c.type === 'sorbet' ? 'dessert' : c.type;
    const recs = S.recipes.filter(r => DP.eligible(r) && !(r.dp && r.dp.na));
    const score = r => (wanted && r.dp && r.dp.courses && r.dp.courses.includes(wanted) ? 0 : 1);
    const list = recs.slice().sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name));
    let chosen = null;
    const p = modal('<h3>Add a recipe to ' + esc(c.label) + '</h3><input id="pk-q" placeholder="Type to filter…" autocomplete="off" style="width:100%;box-sizing:border-box"><div id="pk-l" class="pklist"></div>',
      [{ label: 'Cancel', value: null }, { label: 'Add', cls: 'primary', value: () => chosen }]);
    const o = [...document.querySelectorAll('.overlay')].pop(), L = o.querySelector('#pk-l'), Q = o.querySelector('#pk-q');
    const draw = () => { const q = Q.value.trim().toLowerCase(); L.innerHTML = list.filter(r => !q || (r.name + ' ' + (r.category || '')).toLowerCase().includes(q)).slice(0, 80).map(r => '<label class="pkrow"><input type="radio" name="pk" value="' + r.id + '" style="width:auto"> <span><b>' + esc(r.name) + '</b> <span class="muted">' + esc((r.dp && r.dp.courses && r.dp.courses.length ? r.dp.courses.join(', ') : 'course not set') + (servesOf(r) ? ' · serves ' + servesOf(r) : '')) + '</span></span></label>').join('') || '<p class="muted">No recipes match.</p>'; };
    Q.oninput = draw; L.onchange = ev => { chosen = +ev.target.value; }; draw(); Q.focus();
    return p;
  }
  async function askDish() {
    const books = (await Library.ensure().catch(() => [])) || [];
    return modal('<h3>A dish still to find</h3><label class="f">Dish<input id="dk-t" placeholder="e.g. Chłodnik litewski"></label><label class="f" style="margin-top:8px">Book to look in<select id="dk-b">' + Library.bookOptions('') + '</select></label>',
      [{ label: 'Cancel', value: null }, { label: 'Add', cls: 'primary', value: o => { const t = o.querySelector('#dk-t').value.trim(); return t ? { kind: 'text', text: t, book: o.querySelector('#dk-b').value } : null; } }]);
  }

  /* ---------- the AI: ideas for a course, and drinks ---------- */
  async function aiJson(system, user) {
    const r = await Library.ai.call({ model: Library.ai.model(), max_tokens: 2500, system, messages: [{ role: 'user', content: user }] });
    const t = (r.content || []).filter(b => b.type === 'text').map(b => b.text || '').join(''), s = t.indexOf('{'), en = t.lastIndexOf('}');
    let j = null; try { j = JSON.parse(t.slice(s, en + 1)); } catch (x) {} if (!j) throw new Error('the AI did not return a usable answer'); return j;
  }
  const menuText = e => e.courses.map(c => c.label + (c.country ? ' (' + c.country + ')' : '') + ': ' + (c.items.map(it => it.kind === 'recipe' ? (recipeById(it.rid) || {}).name : it.text).filter(Boolean).join(', ') || '—')).join('\n');
  const HOUSE = 'He prefers traditional recipes (no modern twists) and resists Americanisation: UK English, metric, no added sugar or corn syrup in savoury food. One country per course; the menu is a blend of countries, not fusion. Dietary needs are out of scope.';
  async function ideas(e, c) {
    await Library.ensure().catch(() => {});
    const recs = S.recipes.filter(r => DP.eligible(r) && !(r.dp && r.dp.na)).map(r => r.id + ' | ' + r.name + ' | ' + ((r.dp && r.dp.courses || []).join(',') || '?') + ' | ' + (r.category || ''));
    const pt = progressToast('The AI is thinking about the ' + c.label.toLowerCase() + '…'); let j;
    try {
      j = await aiJson('You help a British home cook plan a dinner party menu from his own recipes and cookbooks. ' + HOUSE + ' Reply with ONE JSON object only.',
        'Course: ' + tname(c.type) + (c.country ? ', ' + c.country : ' (no country chosen: suggest one that suits the rest of the menu)') + '. People: ' + e.covers + '. Service: ' + (e.style === 'francaise' ? 'à la française' : 'à la russe') + '.\nThe menu so far:\n' + menuText(e) +
        '\n\nHIS RECIPES (id | name | courses | category):\n' + recs.join('\n') + '\n\n' + Library._t.libBlock() +
        '\n\nReply {"from_recipes": [{"id": number, "why": string (max 15 words)}] (up to 4 of his recipes that suit, best first; [] if none), "from_books": [{"dish": string, "book_id": string (a book id from the library), "why": string (max 15 words)}] (up to 4 traditional dishes not in his recipes, with the book most likely to have them; say "likely"), "country": string (the country you planned for)}');
    } catch (x) { toast('The AI could not help: ' + x.message, true); return; } finally { pt.done(); }
    const R = (j.from_recipes || []).map(x => ({ r: recipeById(+x.id), why: x.why })).filter(x => x.r), B = (j.from_books || []).filter(x => x && x.dish);
    const pick = await modal('<h3>Ideas for the ' + esc(c.label.toLowerCase()) + (j.country ? ' (' + esc(j.country) + ')' : '') + '</h3>' +
      (R.length ? '<h4>From your recipes</h4>' + R.map((x, k) => '<label class="pkrow"><input type="checkbox" data-r="' + k + '" style="width:auto"> <span><b>' + esc(x.r.name) + '</b><br><span class="help">' + esc(x.why || '') + '</span></span></label>').join('') : '<p class="muted">None of your recipes fits.</p>') +
      (B.length ? '<h4>From your books (not in RC yet)</h4>' + B.map((x, k) => '<label class="pkrow"><input type="checkbox" data-b="' + k + '" style="width:auto"> <span><b>' + esc(x.dish) + '</b> <span class="muted">' + esc(Library.bookTitle({ book: x.book_id }) || '') + '</span><br><span class="help">' + esc(x.why || '') + '</span></span></label>').join('') : '') +
      (j.country && !c.country ? '<label class="chk" style="display:flex;gap:6px;align-items:center;margin-top:8px"><input type="checkbox" id="id-cty" checked style="width:auto"> Set the course country to ' + esc(j.country) + '</label>' : ''),
      [{ label: 'Cancel', value: null }, { label: 'Add the ticked ones', cls: 'primary', value: o => ({ r: [...o.querySelectorAll('[data-r]:checked')].map(i => R[+i.dataset.r]), b: [...o.querySelectorAll('[data-b]:checked')].map(i => B[+i.dataset.b]), cty: !!(o.querySelector('#id-cty') && o.querySelector('#id-cty').checked) }) }]);
    if (!pick) return;
    pick.r.forEach(x => { c.items.push({ kind: 'recipe', rid: x.r.id }); markChecked(x.r); });
    pick.b.forEach(x => c.items.push({ kind: 'text', text: x.dish, book: x.book_id || '', why: x.why || '' }));
    if (pick.cty) c.country = j.country;
    save(e); renderList(); show();
  }
  async function drinks(e) {
    const pt = progressToast('The AI is matching drinks to the menu…'); let j;
    const total = Math.round(e.covers * (e.perHead || 1.5) * 10) / 10;
    try {
      j = await aiJson('You suggest drinks for a British home cook\'s dinner party: wine STYLES by course (grape, region, character; no particular bottles or producers, no prices), and a non-alcoholic pairing for each course (a trial: something thoughtful, not just water). ' + HOUSE + ' Reply with ONE JSON object only.',
        'People: ' + e.covers + '. About ' + total + ' bottles of wine in all, to be shared out across the courses.\nMenu:\n' + e.courses.map(c => c.id + ' | ' + c.label + (c.country ? ' (' + c.country + ')' : '') + ': ' + (c.items.map(it => it.kind === 'recipe' ? (recipeById(it.rid) || {}).name : it.text).filter(Boolean).join(', ') || '—')).join('\n') +
        '\n\nReply {"courses": [{"id": string (the course id given), "wine": string (max 25 words, or "" if none), "share": number (bottles for this course), "nonalc": string (max 20 words)}], "note": string (max 30 words: aperitif, dessert wine, port with cheese, etc.)}');
    } catch (x) { toast('The AI could not help: ' + x.message, true); return; } finally { pt.done(); }
    (j.courses || []).forEach(x => { const c = e.courses.find(k => k.id === x.id); if (c) c.drink = { wine: String(x.wine || ''), share: +x.share || 0, nonalc: String(x.nonalc || '') }; });
    e.drinksNote = String(j.note || ''); saveNow(e); show();
  }
  return { show, renderList, newEvent };
})();
