'use strict';
/* ====================== Dinner-party data on recipes + Kitchen settings (5.9.0) ======================
   Each recipe can carry r.dp, the facts the dinner-party planner (5.10 onwards) needs to schedule it:
     courses, serves, hands-on and total minutes, oven (°C, minutes), hob (rings, minutes), other equipment,
     how many days ahead it can be made, fridge life, last-minute work, served hot / cold / room temperature,
     plated or from a platter, pots and dishes needed; or na = not something you would serve at a dinner.
   The AI fills these in (one recipe in the editor, or all at once from Tools) and marks them ✦ until you tick
   "I have checked this". A recipe used in a menu will count as checked (from 5.10).
   Your kitchen (ovens, hob, fridge, pots, crockery) is in Settings > Kitchen, and the AI is told about it. */
const DP = (function () {
  const COURSES = [['canape', 'Canapé'], ['starter', 'Starter'], ['soup', 'Soup'], ['fish', 'Fish course'], ['main', 'Main'], ['side', 'Side'], ['dessert', 'Dessert'], ['cheese', 'Cheese'], ['sauce', 'Sauce / accompaniment'], ['bread', 'Bread']];
  const SERVE = [['', '(not set)'], ['hot', 'Hot'], ['warm', 'Warm'], ['room', 'Room temperature'], ['cold', 'Cold']];
  const PLATE = [['', '(not set)'], ['either', 'Plated or from a platter'], ['plated', 'Plated only'], ['platter', 'Platter or dish only']];
  const NUM = ['serves', 'hands_on', 'total', 'oven_c', 'oven_min', 'hob_rings', 'hob_min', 'ahead_days', 'fridge_days', 'last_min', 'fin_c', 'fin_min'];
  /* 5.13.1: make-ahead fields in place of a free planning note: where it can be stopped, how it is held, how it is finished */
  const FIN = [['', '(nothing to finish)'], ['oven', 'Oven'], ['hob', 'Hob'], ['grill', 'Grill'], ['combi', 'Combi oven']];
  const FIN_SCHEMA = '"stop": string (only if the dish can be paused part-way: the step to stop after, max 12 words, e.g. "after the confit, legs cooled in their fat"; "" otherwise), "hold": string (how to keep it once stopped or made ahead, max 12 words, e.g. "chilled, covered, up to 2 days"; "" if nothing to hold), "fin_where": "oven"|"hob"|"grill"|"combi"|"" (how it is finished or reheated just before serving; "" if served as it is), "fin_c": number|null (°C for the oven), "fin_min": number|null (minutes to finish)';
  const KDEF = {
    ovens: 'Electric fan oven, standard size (fan, conventional, top heat, bottom heat, grill)\nCombi microwave: oven or grill; warms 12 dinner plates or 3 serving dishes',
    gas_rings: 4, ind_rings: 2, ind_last: true,
    other: 'Outdoor hot smoker (2 chickens or a brisket for 8)\nCold smoker\nFirepit with tripod\nThermometers: hand probe, pot clip, oven roasting probe',
    fridge: '', pots: '', crockery: '', cutlery: 12,
    shops: 'Waitrose; Tesco; Sainsbury\'s; Lidl; Aldi; Morrisons; Biedronka (Polish); an Indian spice specialist; Portway (butcher); Williams Kitchen (fishmonger); Artisan Bread (baker)'
  };
  const kitchen = () => Object.assign({}, KDEF, (S && S.settings && S.settings.kitchen) || {});
  const kitchenText = () => { const k = kitchen(); return ['Ovens: ' + k.ovens.replace(/\n/g, '; '), 'Hob: ' + k.gas_rings + ' gas rings' + (k.ind_rings ? ' + ' + k.ind_rings + ' induction rings' + (k.ind_last ? ' (only when necessary)' : '') : ''),
    k.fridge ? 'Fridge/freezer: ' + k.fridge.replace(/\n/g, '; ') : '', k.other ? 'Other: ' + k.other.replace(/\n/g, '; ') : '', k.pots ? 'Pots and pans: ' + k.pots.replace(/\n/g, '; ') : '',
    k.crockery ? 'Serving and crockery: ' + k.crockery.replace(/\n/g, '; ') : '', 'Cutlery for ' + k.cutlery].filter(Boolean).join('\n'); };

  /* ---------- tidy (also used by core when a recipe is saved) ---------- */
  function clean(x) {
    if (!x || typeof x !== 'object') return undefined;
    const d = {}, num = v => v === '' || v == null || !isFinite(+v) ? null : Math.max(0, +v);
    d.na = !!x.na; d.courses = (Array.isArray(x.courses) ? x.courses : []).filter(c => COURSES.some(k => k[0] === c));
    NUM.forEach(k => { d[k] = num(x[k]); });
    d.serve = SERVE.some(s => s[0] === x.serve) ? x.serve : ''; d.plate = PLATE.some(s => s[0] === x.plate) ? x.plate : '';
    ['equipment', 'dishes', 'notes', 'stop', 'hold'].forEach(k => { d[k] = String(x[k] || '').trim(); });
    d.fin_where = FIN.some(f => f[0] === x.fin_where) ? x.fin_where : '';
    if (x.ai_fin && typeof x.ai_fin === 'object') d.ai_fin = { at: String(x.ai_fin.at || '') };
    d.fin_asked = !!x.fin_asked;
    if (x.ai && typeof x.ai === 'object') d.ai = { at: String(x.ai.at || ''), why: String(x.ai.why || '') };
    d.checked = !!x.checked && !d.ai;
    const empty = !d.na && !d.courses.length && NUM.every(k => d[k] == null) && !d.serve && !d.plate && !d.equipment && !d.dishes && !d.notes && !d.stop && !d.hold && !d.fin_where;
    return empty ? undefined : d;
  }
  const has = r => !!(r && r.dp && (r.dp.na || r.dp.courses.length || r.dp.total != null));
  const eligible = r => r && collOf(r) !== 'cheese' && r.collection !== 'cheese';

  /* ---------- the AI ---------- */
  const SYS = "You add dinner-party planning data to a British home cook's recipe. He cooks alone, for up to 12, in his own kitchen (below). " +
    "Give realistic figures for a competent home cook, for the recipe as written (its stated servings). Make-ahead and fridge life must be safe and conservative (UK practice): 0 days ahead if it must be made on the day. " +
    "Times in minutes. Use his equipment names where they fit. If this is not something one would serve at a dinner (a stock, a sausage-making batch, a cure, a component recipe only), set na true and leave the rest. Reply with ONE JSON object only.";
  const SCHEMA = '{"na": boolean, "courses": [any of ' + COURSES.map(c => '"' + c[0] + '"').join(', ') + '], "serves": number|null, "hands_on": number (active minutes), "total": number (minutes start to finish, including unattended time but not days of curing or marinating), ' +
    '"oven_c": number|null, "oven_min": number|null, "hob_rings": number|null, "hob_min": number|null, "equipment": string (other equipment it occupies, e.g. "food processor; hot smoker", or ""), ' +
    '"ahead_days": number (how many days before the dinner it can be made; 0 = on the day), "fridge_days": number|null (how long it keeps, chilled), "last_min": number (minutes of work just before serving), ' +
    '"serve": "hot"|"warm"|"room"|"cold", "plate": "either"|"plated"|"platter", "dishes": string (pots and serving dishes it needs), ' + FIN_SCHEMA + ', "notes": string ("" unless something important for planning is not covered above; never restate the method), "why": string (max 12 words)}';
  /* only the make-ahead fields, for recipes that already have party data */
  async function askFin(r) {
    const payload = { recipe: r.name, ingredients: (r.ingredients || []).map(i => [i.amount, i.unit, i.name].filter(x => x != null && x !== '').join(' ')), method: r.method || '', party_data: summary(r) };
    const res = await Library.ai.call({ model: Library.ai.model(), max_tokens: 500, system: SYS + ' Do not restate the method.', messages: [{ role: 'user', content: JSON.stringify(payload) + '\n\nReply {' + FIN_SCHEMA + '}' }] });
    const t = (res.content || []).filter(b => b.type === 'text').map(b => b.text || '').join(''), s = t.indexOf('{'), e = t.lastIndexOf('}');
    let j = null; try { j = JSON.parse(t.slice(s, e + 1)); } catch (x) {} if (!j) throw new Error('the AI did not return a usable answer'); return j;
  }
  async function ask(r) {
    const payload = { recipe: r.name, tab: r.collection, category: r.category || '', notes: r.notes || '', ingredients: (r.ingredients || []).map(i => [i.amount, i.unit, i.name, i.note].filter(x => x != null && x !== '').join(' ')),
      method: r.method || (r.cheese ? '' : ''), kitchen: kitchenText() };
    const res = await Library.ai.call({ model: Library.ai.model(), max_tokens: 1500, system: SYS, messages: [{ role: 'user', content: JSON.stringify(payload) + '\n\nReply ' + SCHEMA }] });
    const t = (res.content || []).filter(b => b.type === 'text').map(b => b.text || '').join(''), s = t.indexOf('{'), e = t.lastIndexOf('}');
    let j = null; try { j = JSON.parse(t.slice(s, e + 1)); } catch (x) {}
    if (!j) throw new Error('the AI did not return a usable answer');
    const u = res.usage || {};
    j.ai = { at: new Date().toISOString().slice(0, 10), why: String(j.why || '') }; j.fin_asked = true;
    return { dp: clean(j), usage: { in: u.input_tokens || 0, out: u.output_tokens || 0 } };
  }
  /* fill the blanks of a draft's dp from the AI (what you have typed stays) */
  async function fillDraft(d) {
    const { dp, usage } = await ask(d), cur = d.dp || {};
    if (!dp) return { applied: 0, rejected: [], usage, note: '' };
    const out = Object.assign({}, dp);
    Object.keys(cur).forEach(k => { const v = cur[k]; if (k === 'ai' || k === 'checked') return; if (Array.isArray(v) ? v.length : (v !== null && v !== undefined && v !== '' && v !== false)) out[k] = v; });
    d.dp = clean(out); return { applied: 1, rejected: [], usage, note: '' };
  }

  /* ---------- the editor card ---------- */
  const nv = v => v == null ? '' : v;
  function editorHtml(d) {
    const p = d.dp || {}, ai = p.ai ? AIF.mark(p.ai, ' Tick "I have checked this" when you have.') + ' ' : '';
    return '<details class="card dpcard" id="dp-card"' + (p.ai || !d.dp ? '' : ' open') + '><summary><h2 style="display:inline">' + ai + 'Dinner party</h2> <span class="muted" style="text-transform:none;font-weight:400">' + esc(summary(d) || 'not filled in yet') + '</span></summary>' +
      '<p class="row-inline"><label class="chk" style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" data-dpb="na" style="width:auto"' + (p.na ? ' checked' : '') + '> Not something I would serve at a dinner</label>' +
      (AIR.hasKey() ? '<button class="btn small" type="button" id="dp-fill">✦ AI fill in the blanks</button>' : '') + '</p>' +
      '<div class="dpcourses">' + COURSES.map(c => '<label class="chk" style="display:inline-flex;gap:5px;align-items:center;margin-right:12px"><input type="checkbox" data-dpc="' + c[0] + '" style="width:auto"' + ((p.courses || []).includes(c[0]) ? ' checked' : '') + '> ' + c[1] + '</label>').join('') + '</div>' +
      '<div class="form-grid dpgrid">' +
      [['serves', 'Serves (as written)'], ['hands_on', 'Hands-on minutes'], ['total', 'Total minutes (start to finish)'], ['oven_c', 'Oven °C'], ['oven_min', 'Oven minutes'], ['hob_rings', 'Hob rings'], ['hob_min', 'Hob minutes'],
        ['ahead_days', 'Can be made … days ahead (0 = on the day)'], ['fridge_days', 'Keeps … days in the fridge'], ['last_min', 'Last-minute work (minutes)']]
        .map(f => '<label class="f">' + f[1] + '<input data-dpn="' + f[0] + '" inputmode="decimal" value="' + esc(nv(p[f[0]])) + '"></label>').join('') +
      '<label class="f">Served<select data-dps="serve">' + SERVE.map(s => '<option value="' + s[0] + '"' + ((p.serve || '') === s[0] ? ' selected' : '') + '>' + s[1] + '</option>').join('') + '</select></label>' +
      '<label class="f">Service<select data-dps="plate">' + PLATE.map(s => '<option value="' + s[0] + '"' + ((p.plate || '') === s[0] ? ' selected' : '') + '>' + s[1] + '</option>').join('') + '</select></label></div>' +
      '<label class="f">Other equipment it occupies<input data-dpt="equipment" value="' + esc(p.equipment || '') + '" placeholder="e.g. food processor; hot smoker"></label>' +
      '<label class="f" style="margin-top:8px">Pots and serving dishes<input data-dpt="dishes" value="' + esc(p.dishes || '') + '" placeholder="e.g. large casserole; oval platter"></label>' +
      '<h3 style="margin:12px 0 4px">' + (p.ai_fin ? AIF.mark(p.ai_fin, ' Change a field, or tick "I have checked this".') + ' ' : '') + 'Making ahead</h3>' +
      '<div class="form-grid"><label class="f">Can be stopped after<input data-dpt="stop" value="' + esc(p.stop || '') + '" placeholder="e.g. after the confit, legs cooled in their fat"></label>' +
      '<label class="f">Hold<input data-dpt="hold" value="' + esc(p.hold || '') + '" placeholder="e.g. chilled, covered, up to 2 days"></label>' +
      '<label class="f">To finish<select data-dps="fin_where">' + FIN.map(f => '<option value="' + f[0] + '"' + ((p.fin_where || '') === f[0] ? ' selected' : '') + '>' + f[1] + '</option>').join('') + '</select></label>' +
      '<label class="f">Finish at °C<input data-dpn="fin_c" inputmode="decimal" value="' + esc(nv(p.fin_c)) + '"></label><label class="f">Finish minutes<input data-dpn="fin_min" inputmode="decimal" value="' + esc(nv(p.fin_min)) + '"></label></div>' +
      '<p class="help">The cooking plan books the oven or hob for the finish of a dish made ahead.</p>' +
      '<label class="f" style="margin-top:8px">Other notes<input data-dpt="notes" value="' + esc(p.notes || '') + '" placeholder="anything else the plan should know"></label>' +
      '<p class="row-inline" style="margin-top:10px"><label class="chk" style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" id="dp-checked" style="width:auto"' + (p.checked ? ' checked' : '') + '> I have checked this</label>' +
      '<span class="help">The planner uses these figures to fit dishes around your oven, hob and fridge.</span></p></details>';
  }
  function bindEditor(d, mark) {
    const card = document.getElementById('dp-card'); if (!card) return;
    const p = () => (d.dp = d.dp || { courses: [] });
    const touch = () => { mark && mark(); const s = card.querySelector('summary .muted'); if (s) s.textContent = summary(d) || 'not filled in yet'; };
    card.addEventListener('input', e => {
      const t = e.target;
      if (t.dataset.dpn) { const v = t.value.trim(); p()[t.dataset.dpn] = v === '' || !isFinite(+v) ? null : +v; }
      else if (t.dataset.dpt) p()[t.dataset.dpt] = t.value;
      if (/^(stop|hold|fin_c|fin_min)$/.test(t.dataset.dpt || t.dataset.dpn || '')) delete p().ai_fin;
      else return; touch();
    });
    card.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.dpc) { const c = p().courses = p().courses || []; if (t.checked && !c.includes(t.dataset.dpc)) c.push(t.dataset.dpc); if (!t.checked) p().courses = c.filter(x => x !== t.dataset.dpc); }
      else if (t.dataset.dps) { p()[t.dataset.dps] = t.value; if (t.dataset.dps === 'fin_where') delete p().ai_fin; }
      else if (t.dataset.dpb) p()[t.dataset.dpb] = t.checked;
      else if (t.id === 'dp-checked') { p().checked = t.checked; if (t.checked) { delete p().ai; delete p().ai_fin; const m = card.querySelector('summary .aimk'); if (m) m.remove(); } }
      else return; touch();
    });
    const f = document.getElementById('dp-fill'); if (f) f.onclick = () => AIF.go(() => fillDraft(d), () => { card.outerHTML = editorHtml(d); bindEditor(d, mark); document.getElementById('dp-card').open = true; });
  }

  /* ---------- the summary line and the view card ---------- */
  const cname = c => (COURSES.find(k => k[0] === c) || [c, c])[1];
  const mins = m => m == null ? '' : m >= 90 ? (Math.round(m / 6) / 10) + ' h' : m + ' min';
  function summary(r) {
    const p = r && r.dp; if (!p) return '';
    if (p.na) return 'not a dinner-party dish';
    const L = [];
    if (p.courses && p.courses.length) L.push(p.courses.map(cname).join(', '));
    if (p.serves) L.push('serves ' + p.serves);
    if (p.hands_on != null || p.total != null) L.push([p.hands_on != null ? mins(p.hands_on) + ' hands-on' : '', p.total != null ? mins(p.total) + ' in all' : ''].filter(Boolean).join(', '));
    if (p.oven_c) L.push('oven ' + p.oven_c + '°C' + (p.oven_min ? ' ' + mins(p.oven_min) : ''));
    if (p.hob_rings) L.push(p.hob_rings + ' ring' + (p.hob_rings > 1 ? 's' : '') + (p.hob_min ? ' ' + mins(p.hob_min) : ''));
    if (p.ahead_days != null) L.push(p.ahead_days ? 'make up to ' + p.ahead_days + ' day' + (p.ahead_days > 1 ? 's' : '') + ' ahead' : 'make on the day');
    if (p.fridge_days) L.push('keeps ' + p.fridge_days + ' day' + (p.fridge_days > 1 ? 's' : ''));
    if (p.last_min) L.push(mins(p.last_min) + ' last-minute');
    if (p.serve) L.push((SERVE.find(s => s[0] === p.serve) || [0, ''])[1].toLowerCase());
    if (p.plate) L.push({ either: 'plated or platter', plated: 'plated', platter: 'platter' }[p.plate]);
    if (p.fin_where) L.push('finish: ' + (FIN.find(f => f[0] === p.fin_where) || [0, ''])[1].toLowerCase() + (p.fin_c ? ' ' + p.fin_c + '°C' : '') + (p.fin_min ? ' ' + mins(p.fin_min) : ''));
    return L.join(' · ');
  }
  function viewHtml(r) {
    if (!eligible(r)) return '';
    if (!r.dp) return '<div class="card noprint dpview"><h2>Dinner party</h2><p class="muted">No dinner-party data yet.</p><p class="row-inline">' +   // 5.11.1: shown on every recipe page
      (AIR.hasKey() ? '<button class="btn small" id="dp-vfill">✦ Fill in with the AI</button>' : '') + '<span class="help">Or press Edit and fill in the Dinner party section.</span></p></div>';
    const p = r.dp;
    return '<div class="card noprint dpview"><h2>' + (p.ai ? AIF.mark(p.ai, ' Edit the recipe and tick "I have checked this".') + ' ' : '') + 'Dinner party</h2><p>' + esc(summary(r)) + '</p>' +
      (p.equipment ? '<p class="help">Also uses: ' + esc(p.equipment) + '</p>' : '') + (p.dishes ? '<p class="help">Pots and dishes: ' + esc(p.dishes) + '</p>' : '') + (p.stop || p.hold ? '<p class="help">' + (p.ai_fin ? AIF.mark(p.ai_fin) + ' ' : '') + 'Make ahead: ' + esc([p.stop ? 'stop ' + p.stop : '', p.hold ? 'hold ' + p.hold : ''].filter(Boolean).join('; ')) + '</p>' : '') + (p.notes ? '<p class="help">' + esc(p.notes) + '</p>' : '') + '</div>';
  }

  /* ---------- all recipes at once (Tools menu) ---------- */
  async function batch() {
    if (!AIR.hasKey()) { toast('This needs an API key: Settings, AI and Library', true); return; }
    const todo = S.recipes.filter(r => eligible(r) && !has(r));
    const fin = S.recipes.filter(r => eligible(r) && has(r) && !r.dp.na && !r.dp.fin_asked && !r.dp.stop && !r.dp.hold && !r.dp.fin_where);
    const done = S.recipes.filter(r => eligible(r) && has(r)).length - fin.length;
    if (!todo.length && !fin.length) { toast('Every recipe already has dinner-party data'); return; }
    const ok = await modal('<h3>Dinner-party data for all recipes</h3><p><b>' + todo.length + '</b> recipe' + (todo.length === 1 ? '' : 's') + ' (cheese-making recipes left out) have none yet' + (done ? '; ' + done + (done === 1 ? ' already has some and is' : ' already have some and are') + ' left alone' : '') + '.</p>' +
      (fin.length ? '<label class="chk" style="display:flex;gap:8px;align-items:center;margin:8px 0"><input type="checkbox" id="dp-fin" checked style="width:auto"> Also add the Making ahead fields to <b>' + fin.length + '</b> recipe' + (fin.length === 1 ? ' that has' : 's that have') + ' party data without them</label>' : '') +
      '<p>The AI fills each one in and marks it ✦ for you to check later. Each recipe is saved as it is done (History keeps the earlier version). Expect about a penny a recipe, and a few seconds each. You can stop at any time.</p>',
      [{ label: 'Cancel', value: false }, { label: 'Start', cls: 'primary', value: o => ({ fin: !!(o.querySelector('#dp-fin') && o.querySelector('#dp-fin').checked) }) }]);
    if (!ok) return;
    const finQ = ok.fin ? fin.map(r => ({ r, fin: true })) : [], all = todo.map(r => ({ r })).concat(finQ), total = all.length;
    if (!total) return;
    const pr = document.createElement('div'); pr.className = 'overlay'; pr.innerHTML = '<div class="modal"><h3>Dinner-party data</h3><p id="dp-p">Starting…</p><div class="row"><button class="btn" id="dp-stop">Stop</button></div></div>';
    document.body.appendChild(pr); let stop = false; pr.querySelector('#dp-stop').onclick = () => { stop = true; pr.querySelector('#dp-stop').disabled = true; pr.querySelector('#dp-p').textContent += ' (stopping after the ones in progress)'; };
    let n = 0, bad = 0, tin = 0, tout = 0, na = 0; const q = all.slice(), fails = [], at = new Date().toISOString().slice(0, 10);
    await Promise.all([0, 1, 2].map(async () => {
      while (q.length && !stop) {
        const it = q.shift(), r = it.r;
        try {
          if (it.fin) {   // only the make-ahead fields; the rest of the recipe's party data is left alone
            const j = await askFin(r), cur = S.recipes.find(x => x.id === r.id); if (!cur || !cur.dp) continue;
            const body = clone(cur), num = v => v == null || v === '' || !isFinite(+v) ? null : +v, d = body.dp;
            d.stop = String(j.stop || '').trim(); d.hold = String(j.hold || '').trim(); d.fin_where = String(j.fin_where || ''); d.fin_c = num(j.fin_c); d.fin_min = num(j.fin_min); d.fin_asked = true;
            if (d.stop || d.hold || d.fin_where) d.ai_fin = { at };
            await api('PUT', '/api/recipes/' + r.id, body); n++;
            pr.querySelector('#dp-p').textContent = 'Done ' + n + ' of ' + total + (bad ? ', ' + bad + ' failed' : '') + '…'; continue;
          }
          const { dp, usage } = await ask(r); tin += usage.in; tout += usage.out;
          const cur = S.recipes.find(x => x.id === r.id); if (!cur || has(cur)) continue;
          const body = clone(cur); body.dp = dp; if (dp && dp.na) na++;
          await api('PUT', '/api/recipes/' + r.id, body); n++;
        } catch (e) { bad++; fails.push(r.name + ': ' + (e.message || e)); if (/API 40[13]|No API key/.test(e.message || '')) { stop = true; } }
        pr.querySelector('#dp-p').textContent = 'Done ' + n + ' of ' + total + (bad ? ', ' + bad + ' failed' : '') + '…';
      }
    }));
    pr.remove(); await load(); render();
    await modal('<h3>Dinner-party data</h3><p>Filled in ' + n + ' recipe' + (n === 1 ? '' : 's') + (na ? ' (' + na + ' marked as not a dinner-party dish)' : '') + (q.length ? '; ' + q.length + ' not done (stopped)' : '') + (bad ? '; ' + bad + ' failed' : '') + '.</p>' +
      (fails.length ? '<details><summary>Failures</summary><ul>' + fails.slice(0, 20).map(f => '<li>' + esc(f) + '</li>').join('') + '</ul></details>' : '') +
      '<p class="help">Tokens in/out: ' + tin + ' / ' + tout + '. Use the filters “🍽 Party data not checked” and “🍽 Party data missing” to work through them.</p>', [{ label: 'OK', cls: 'primary', value: true }]);
  }

  /* ---------- Settings > Kitchen ---------- */
  function settingsHtml() {
    const k = kitchen(), ta = (id, v, rows, ph) => '<textarea id="' + id + '" rows="' + rows + '" placeholder="' + esc(ph) + '">' + esc(v) + '</textarea>';
    return '<div class="card"><h2>Your kitchen</h2><p class="help">What the dinner-party planner schedules around, and what the AI is told when it fills in dinner-party data. One item per line.</p>' +
      '<label class="f">Ovens' + ta('k-ovens', k.ovens, 3, 'one per line') + '</label>' +
      '<div class="form-grid" style="margin-top:8px"><label class="f">Gas rings<input id="k-gas" inputmode="numeric" value="' + esc(k.gas_rings) + '"></label><label class="f">Induction rings<input id="k-ind" inputmode="numeric" value="' + esc(k.ind_rings) + '"></label>' +
      '<label class="f">Cutlery for<input id="k-cut" inputmode="numeric" value="' + esc(k.cutlery) + '"></label></div>' +
      '<label class="chk" style="display:inline-flex;gap:6px;align-items:center;margin:6px 0"><input type="checkbox" id="k-indlast" style="width:auto"' + (k.ind_last ? ' checked' : '') + '> Use the induction rings only when necessary</label>' +
      '<label class="f">Fridge and freezer space' + ta('k-fridge', k.fridge, 2, 'e.g. Main fridge: 4 shelves; Garage fridge: 3 shelves; Freezer: 5 drawers') + '</label>' +
      '<label class="f" style="margin-top:8px">Other equipment' + ta('k-other', k.other, 4, 'smokers, mixers, processors, thermometers…') + '</label>' +
      '<label class="f" style="margin-top:8px">Significant pots and pans' + ta('k-pots', k.pots, 4, 'e.g. 2 × large casserole (6 L); stock pot 12 L; roasting tin for a 6 kg turkey') + '</label>' +
      '<label class="f" style="margin-top:8px">Serving dishes and crockery' + ta('k-crock', k.crockery, 4, 'e.g. 12 dinner plates; 12 soup bowls; 2 oval platters; 1 large tureen') + '</label>' +
      '<label class="f" style="margin-top:8px">Shops you use (for the shopping list)' + ta('k-shops', k.shops, 3, 'e.g. Waitrose; Portway (butcher); Biedronka (Polish)') + '</label>' +
      '<p><button class="btn primary" id="k-save">Save kitchen</button></p></div>';
  }
  function bindSettings() {
    const g = id => document.getElementById(id); if (!g('k-save')) return;
    g('k-save').onclick = async () => {
      const n = (v, d) => { const x = parseInt(v, 10); return isFinite(x) && x >= 0 ? x : d; };
      const k = { ovens: g('k-ovens').value.trim(), gas_rings: n(g('k-gas').value, 4), ind_rings: n(g('k-ind').value, 0), ind_last: g('k-indlast').checked, fridge: g('k-fridge').value.trim(),
        other: g('k-other').value.trim(), pots: g('k-pots').value.trim(), crockery: g('k-crock').value.trim(), cutlery: n(g('k-cut').value, 12), shops: g('k-shops').value.trim() };
      try { await api('PUT', '/api/settings', { kitchen: k }); await load(); toast('Kitchen saved'); } catch (e) { toast(e.message, true); }
    };
  }
  /* the recipe page's button: fill in, save, show (History keeps the earlier version) */
  function bindView(r) {
    const b = document.getElementById('dp-vfill'); if (!b) return;
    b.onclick = async () => {
      b.disabled = true; const pt = progressToast('The AI is filling in the dinner-party data…');
      try { const { dp } = await ask(r), body = clone(r); body.dp = dp; await api('PUT', '/api/recipes/' + r.id, body); await load(); render(); toast('Filled in (marked ✦). Check it under Edit, Dinner party.'); }
      catch (e) { toast('The AI could not fill it in: ' + e.message, true); b.disabled = false; } finally { pt.done(); }
    };
  }
  return { ask, askFin, COURSES, clean, has, eligible, editorHtml, bindEditor, viewHtml, bindView, summary, batch, settingsHtml, bindSettings, kitchen };
})();
