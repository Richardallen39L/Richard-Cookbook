'use strict';
/* ====================== AI fill-in (5.8.0) ======================
   Fills the gaps in a recipe draft: missing amounts, an empty method or category; for cheese, missing step times,
   temperatures and pH, and maturing stages. Everything filled in carries a ✦ marker (stored with the recipe) until you
   change it or click the ✦ to confirm it. Nothing is saved until you press Save.

   Curing agents (enforced here in code, whatever the AI says):
     Cure #1 + Cure #2 together: mixed in 2.5 g per kg of meat, dry rub 5 g/kg of meat, brine 15 g per kg of water.
     Saltpetre: dry rub 0.3 g/kg of meat; mixed in 0.18 g/kg of meat; brine 0.18 g per kg of water.
   Only Cure #1, Cure #2 and saltpetre may be filled in, only on the Sausage & bacon tab (where the meat weight is known),
   and only once the recipe's cure method is set. Anything over a limit is not used, and the line is flagged.
   The AI never adds corn syrup or glucose syrup. */
const AIF = (function () {
  const CAP = { mixed: { cure: 2.5, kno3: 0.18, per: 'meat' }, dry: { cure: 5, kno3: 0.3, per: 'meat' }, brine: { cure: 15, kno3: 0.18, per: 'water' } };
  const METHODS = [['', '(not set)'], ['mixed', 'Mixed in (sausage, salami, pâté)'], ['dry', 'Dry rub (bacon, coppa, ham)'], ['brine', 'Brine (wet cure)']];
  const RX = { cure1: /\b(cure|curing salt)\s*(#|no\.?|number)?\s*1\b|prague powder\s*(#|no\.?)?\s*1|insta\s*cure\s*(#|no\.?)?\s*1/i,
    cure2: /\b(cure|curing salt)\s*(#|no\.?|number)?\s*2\b|prague powder\s*(#|no\.?)?\s*2|insta\s*cure\s*(#|no\.?)?\s*2/i,
    kno3: /saltpet(re|er)|potassium nitrate|\bkno3\b/i, other: /nitrite|nitrate|curing salt|p[öo]kelsalz|sel nitrit|pink salt/i, syrup: /\b(corn|glucose)\s+syrup\b/i,
    vague: /\b(to taste|as needed|as required|for (deep )?frying|for greasing|for dusting|for serving|to serve|optional)\b/i, water: /^\s*(cold |boiling |hot |warm )?water\b/i };
  const agent = i => i.kind === 'cure' || RX.cure1.test(i.name) ? 'cure' : i.kind === 'cure2' || RX.cure2.test(i.name) ? 'cure' : i.kind === 'saltpetre' || RX.kno3.test(i.name) ? 'kno3' : RX.other.test(i.name) ? 'other' : '';
  const today = () => new Date().toISOString().slice(0, 10);
  const r1 = x => Math.round(x * 100) / 100;

  /* ---------- limits for curing agents (any source: also shown as a warning in the editor) ---------- */
  function cureCheck(d) {
    const out = { problems: [], limits: null }, ings = d.ingredients || [];
    const ag = ings.map(agent); if (!ag.some(Boolean)) return out;
    const m = d.cure_method || '', cap = CAP[m];
    if ((d.collection || 'sausage') !== 'sausage') { out.problems.push('Curing agents are only checked on the Sausage & bacon tab.'); return out; }
    if (!cap) { out.problems.push('Set the cure method so the nitrite limits can be checked.'); return out; }
    let base = 0; ings.forEach(i => { if (cap.per === 'meat' ? i.kind === 'meat' : RX.water.test(i.name)) { const g = ingWeight(i, 1, false); if (g) base += g; } });
    if (!base) { out.problems.push(cap.per === 'meat' ? 'The meat weight is not known (no lines of type Meat / fat with amounts), so the cure limits cannot be checked.' : 'A brine needs a water line with an amount, so the cure limits can be checked.'); return out; }
    let cure = 0, kno3 = 0; ings.forEach((i, k) => { const g = ingWeight(i, 1, false) || 0; if (ag[k] === 'cure') cure += g; else if (ag[k] === 'kno3') kno3 += g; });
    const kg = base / 1000, lc = cap.cure * kg, lk = cap.kno3 * kg, per = cap.per === 'meat' ? 'kg of meat' : 'kg of water';
    out.limits = { cure: lc, kno3: lk, base, per, cureNow: cure, kno3Now: kno3 };
    if (cure > lc + 1e-9) out.problems.push('Cure #1/#2: ' + r1(cure) + ' g is over the limit of ' + r1(lc) + ' g (' + cap.cure + ' g per ' + per + ', ' + r1(base) + ' g ' + (cap.per === 'meat' ? 'meat' : 'water') + ').');
    if (kno3 > lk + 1e-9) out.problems.push('Saltpetre: ' + r1(kno3) + ' g is over the limit of ' + r1(lk) + ' g (' + cap.kno3 + ' g per ' + per + ').');
    if (ag.includes('other')) out.problems.push('A curing agent other than Cure #1, Cure #2 or saltpetre is listed: its nitrite is not checked.');
    return out;
  }

  /* ---------- gaps ---------- */
  function gapsRecipe(d) {
    const g = [], miss = (d.ingredients || []).filter(i => String(i.name || '').trim() && i.amount == null && !RX.vague.test(i.name + ' ' + (i.note || '')));
    if (miss.length) g.push({ k: 'amount', t: plural(miss.length, 'ingredient') + ' with no amount' });
    if (!String(d.method || '').trim()) g.push({ k: 'method', t: 'no method' });
    if (!d.category && categoriesFor(d.collection || 'sausage').length) g.push({ k: 'category', t: 'no category' });
    return g;
  }
  function gapsCheese(c) {
    const g = [], st = (c.steps || []).filter(x => !x.mise);
    const nt = st.filter(x => !x.par && x.m == null).length; if (nt) g.push({ k: 'time', t: plural(nt, 'step') + ' with no time' });
    const mat = c.mature != null ? !!c.mature : (c.age || []).length > 0;
    if (mat && !(c.age || []).some(a => String(a.t || '').trim())) g.push({ k: 'ageing', t: 'maturing ticked but no stages' });
    return g;
  }

  /* ---------- the AI call ---------- */
  const SYS = "You fill in the gaps in a British home cook's recipe (UK English, metric: grams and millilitres). Use the traditional version of the dish, not a modern twist. " +
    "Fill ONLY the gaps you are asked about and change nothing else. Never add corn syrup or glucose syrup. For curing agents use only Cure #1 (6.25% sodium nitrite), Cure #2 (6.25% nitrite, 4% nitrate) or saltpetre, in grams, and stay within: " +
    "Cure #1 and #2 together 2.5 g per kg of meat when mixed in, 5 g per kg of meat for a dry rub, 15 g per kg of water in a brine; saltpetre 0.18 g per kg (0.3 g per kg of meat for a dry rub). " +
    "If you are not reasonably sure of a value, leave it out. Reply with ONE JSON object only, no markdown.";
  async function ask(payload, schema) {
    const r = await Library.ai.call({ model: Library.ai.model(), max_tokens: 4000, system: SYS, messages: [{ role: 'user', content: JSON.stringify(payload) + '\n\n' + schema }] });
    const t = (r.content || []).filter(b => b.type === 'text').map(b => b.text || '').join(''), s = t.indexOf('{'), e = t.lastIndexOf('}');
    let j = null; try { j = JSON.parse(t.slice(s, e + 1)); } catch (x) {}
    if (!j || !Array.isArray(j.fills)) throw new Error('the AI did not return a usable answer');
    const u = r.usage || {}; return { j, usage: { in: u.input_tokens || 0, out: u.output_tokens || 0 } };
  }
  const bookCtx = d => { const t = Library.bookTitle(d); return t ? 'From the book "' + t + '"' + (d.page ? ', page ' + d.page : '') + ' (you have not seen it).' : ''; };

  async function fillRecipe(d) {
    const gaps = gapsRecipe(d), want = new Set(gaps.map(g => g.k)); if (!gaps.length) return null;
    const lines = (d.ingredients || []).map((i, n) => ({ line: n, group: i.grp || '', name: i.name, amount: i.amount, unit: i.unit || '', note: i.note || '', type: i.kind || 'other', fill: want.has('amount') && i.amount == null && !RX.vague.test(i.name + ' ' + (i.note || '')) }));
    const payload = { recipe: d.name, tab: d.collection, cure_method: d.cure_method || '', book: bookCtx(d), ingredients: lines, method: d.method || '', notes: d.notes || '',
      categories: want.has('category') ? categoriesFor(d.collection || 'sausage') : undefined, gaps: gaps.map(g => g.t) };
    const schema = 'Reply {"fills": [ {"type": "amount", "line": number (only lines with fill true), "amount": number, "unit": string (g, ml, tsp, tbsp…; g for curing agents), "why": string (max 12 words)}' +
      (want.has('method') ? ', {"type": "method", "text": string (one step per line, plain, traditional), "why": string}' : '') +
      (want.has('category') ? ', {"type": "category", "value": one of the categories given}' : '') + ' ], "note": string (max 25 words, or "")}';
    const { j, usage } = await ask(payload, schema);
    const res = { applied: 0, rejected: [], usage, note: String(j.note || '') }, at = today(), cureFills = [];
    j.fills.forEach(f => {
      if (f.type === 'amount') {
        const i = d.ingredients[+f.line], a = +f.amount; if (!i || i.amount != null || !isFinite(a) || a <= 0) return;
        if (RX.syrup.test(i.name)) { res.rejected.push(i.name + ': the AI does not fill in corn or glucose syrup'); return; }
        const ag = agent(i);
        if (ag === 'other') { res.rejected.push(i.name + ': only Cure #1, Cure #2 or saltpetre may be filled in'); i._flag = 'the AI may not fill in this curing agent'; return; }
        if (ag) { cureFills.push({ i, a, u: String(f.unit || 'g').toLowerCase(), why: f.why }); return; }
        i.amount = a; i.unit = String(f.unit || i.unit || ''); i.ai = { at, why: String(f.why || '').slice(0, 120) }; res.applied++;
      } else if (f.type === 'method' && want.has('method')) {
        const t = String(f.text || '').trim(); if (!t || RX.syrup.test(t)) return; d.method = t; (d.ai_fill = d.ai_fill || {}).method = { at, why: String(f.why || '') }; res.applied++;
      } else if (f.type === 'category' && want.has('category')) {
        const v = String(f.value || ''); if (!categoriesFor(d.collection || 'sausage').includes(v)) return; d.category = v; (d.ai_fill = d.ai_fill || {}).category = { at }; res.applied++;
      }
    });
    /* curing agents last, one at a time, each kept only if the whole recipe stays within the limits */
    cureFills.forEach(c => {
      if (c.u !== 'g') { res.rejected.push(c.i.name + ': not given in grams'); c.i._flag = 'the AI gave this curing agent in ' + c.u + ', not grams: not used'; return; }
      c.i.amount = c.a; c.i.unit = 'g';
      const chk = cureCheck(d);
      if (!chk.limits || chk.problems.length) { c.i.amount = null; const why = chk.problems[0] || 'the limits could not be checked'; res.rejected.push(c.i.name + ' ' + c.a + ' g: ' + why); c.i._flag = 'the AI suggested ' + c.a + ' g, not used: ' + why; return; }
      c.i.ai = { at, why: String(c.why || '').slice(0, 120) + ' (within the cure limit)' }; res.applied++;
    });
    return res;
  }

  async function fillCheese(c) {
    const gaps = gapsCheese(c), want = new Set(gaps.map(g => g.k)); if (!gaps.length) return null;
    const payload = { cheese: c.name, milk_litres: c.base, book: bookCtx(c), ingredients: (c.ing || []).map((x, n) => ({ line: n, amount: x[0], unit: x[1], name: x[2] })),
      steps: (c.steps || []).map((x, n) => ({ step: n, text: x.t, minutes: x.m, temp_c: x.temp, ph: x.ph || null, alongside: !!x.par, mise: !!x.mise })), ageing: c.age || [], gaps: gaps.map(g => g.t) };
    const schema = 'Reply {"fills": [ {"type": "step", "step": number, "minutes": number|null, "temp_c": number|null, "ph": string|null, "why": string (max 12 words)} (only steps missing a value; give only the missing values)' +
      (want.has('ageing') ? ', {"type": "ageing", "stages": [{"text": string, "days": number, "temp_c": number|null}]}' : '') + ' ], "note": string}';
    const { j, usage } = await ask(payload, schema);
    const res = { applied: 0, rejected: [], usage, note: String(j.note || '') }, at = today(), num = v => v == null || v === '' || !isFinite(+v) ? null : +v;
    j.fills.forEach(f => {
      if (f.type === 'step') {
        const x = (c.steps || [])[+f.step]; if (!x || x.mise) return; const got = [];
        if (x.m == null && !x.par && num(f.minutes) != null) { x.m = num(f.minutes); got.push('m'); }
        if (x.temp == null && num(f.temp_c) != null) { x.temp = num(f.temp_c); got.push('temp'); }
        if (!x.ph && f.ph) { x.ph = String(f.ph); got.push('ph'); }
        if (got.length) { x.ai = { at, f: got, why: String(f.why || '').slice(0, 120) }; res.applied++; }
      } else if (f.type === 'ageing' && want.has('ageing') && Array.isArray(f.stages)) {
        const st = f.stages.filter(s => s && String(s.text || '').trim()).map(s => ({ t: String(s.text).trim(), d: num(s.days), temp: num(s.temp_c), ph: '', ai: { at } }));
        if (st.length) { c.age = st; c.mature = true; res.applied++; }
      }
    });
    return res;
  }

  /* ---------- asking and reporting ---------- */
  async function offer(gaps, run, done) {
    if (!gaps.length || !AIR.hasKey()) return;
    const ok = await modal('<h3>Ask the AI to fill the gaps?</h3><p>This recipe has ' + esc(gaps.map(g => g.t).join(', ')) + '.</p><p class="help">Everything the AI fills in is marked ✦ until you change it or click the ✦ to confirm it. Nothing is saved until you press Save.</p>',
      [{ label: 'No', value: false }, { label: 'Yes, fill them in', cls: 'primary', value: true }]);
    if (ok) await go(run, done);
  }
  async function go(run, done) {
    const pt = progressToast('The AI is filling the gaps…'); let res = null;
    try { res = await run(); } catch (e) { toast('The AI could not fill it in: ' + e.message, true); return; } finally { pt.done(); }
    if (!res) { toast('Nothing to fill in'); return; }
    dirty = true; done && done();
    const msg = 'Filled in ' + plural(res.applied, 'gap') + ' (marked ✦).' + (res.rejected.length ? ' Not used: ' + res.rejected.map(x => x.replace(/\.+$/, '')).join('; ') + '.' : '') + (res.note ? ' ' + res.note : '');
    if (res.rejected.length) await modal('<h3>AI fill-in</h3><p>' + esc(msg) + '</p><p class="help">Tokens in/out: ' + res.usage.in + ' / ' + res.usage.out + '.</p>', [{ label: 'OK', cls: 'primary', value: true }]);
    else toast(msg);
  }
  const mark = (ai, extra) => ai ? '<span class="aimk" title="' + esc('Filled in by the AI on ' + ai.at + (ai.why ? ': ' + ai.why : '') + '. Not yet checked by you.' + (extra || '')) + '">✦</span>' : '';
  /* 5.15.4: everything on a recipe the AI filled in and you have not yet checked */
  function pending(r) {
    const L = [], a = r.ai_fill || {}, n = (r.ingredients || []).filter(i => i.ai).length, p = r.dp || {};
    if (n) L.push(n + ' ingredient amount' + (n === 1 ? '' : 's'));
    if (a.method) L.push('method'); if (a.category) L.push('category'); if (a.origin) L.push('origin'); if (a.main) L.push('main ingredient');
    if (p.ai) L.push('dinner-party data'); else if (p.ai_fin) L.push('making-ahead fields');
    if (r.cheese && ((r.cheese.steps || []).some(x => x.ai) || (r.cheese.age || []).some(x => x.ai))) L.push('cheese steps');
    return L;
  }
  function acceptAll(r) {
    const b = clone(r), on = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    (b.ingredients || []).forEach(i => { if (i.ai) { i.note = (i.note ? i.note + '; ' : '') + 'AI amount, accepted ' + on; delete i.ai; } });
    delete b.ai_fill;
    if (b.dp) { delete b.dp.ai; delete b.dp.ai_fin; b.dp.checked = true; }
    if (b.cheese) { (b.cheese.steps || []).forEach(x => delete x.ai); (b.cheese.age || []).forEach(x => delete x.ai); }
    return b;
  }
  const hasAi = r => pending(r).length > 0;
  return { pending, acceptAll, METHODS, cureCheck, gapsRecipe, gapsCheese, fillRecipe, fillCheese, offer, go, hasAi, mark };
})();
