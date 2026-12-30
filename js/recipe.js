'use strict';
const sumOpen = () => { try { return localStorage.getItem('rc:sum') === '1'; } catch (e) { return false; } };
/* ====================== recipe view ====================== */
function scalable(r) {   // ingredient names we can scale by: anything with an amount, counted items too (4 duck legs) since 5.8.2
  const seen = [];
  r.ingredients.forEach(i => { if (i.amount > 0 && !seen.includes(i.name)) seen.push(i.name); });
  return seen;
}
function getScale(r) {
  let s = scaleState[r.id];
  if (!s) {
    const names = scalable(r);
    const refName = names.includes(r.ref) ? r.ref : (names[0] || '');
    const ing = r.ingredients.find(i => i.name === refName);
    s = scaleState[r.id] = { mode: 'ing', ing: refName, target: ing ? ing.amount : null, total: Math.round(calc(r, 1).total * 100) / 100 };
  }
  return s;
}
function factorOf(r) {
  const s = getScale(r);
  if (s.mode === 'total') {
    const base = calc(r, 1).total;
    return s.total > 0 && base > 0 ? s.total / base : 1;
  }
  const ing = r.ingredients.find(i => i.name === s.ing);
  if (ing && ing.amount > 0 && s.target > 0) return s.target / ing.amount;
  return 1;
}
function renderRecipe() {
  const m = $('#main');
  const r0 = (recipeById(V.id) && collOf(recipeById(V.id)) === V.coll ? recipeById(V.id) : null) || S.recipes.find(x => collOf(x) === V.coll);
  if (!r0) { m.innerHTML = '<div class="empty">No recipes in this tab yet.<br><br><button class="btn primary" id="first-new">＋ Add a recipe</button></div>'; $('#first-new').onclick = newRecipe; return; }
  V.id = r0.id; setTitle(r0.name);
  if (V.edit) return renderEditor();
  if (V.viewMake) { const vx = madeList(r0.id).find(h => h.id === V.viewMake); if (vx) scaleState[r0.id] = vx.sc ? clone(vx.sc) : { mode: 'total', ing: '', target: null, total: vx.total, sub: !!vx.sub }; else V.viewMake = null; }
  const sc = getScale(r0); if (sc.sub && !canSub(r0)) sc.sub = false;
  const r = sc.sub ? subRecipe(r0) : r0, names = scalable(r), subP = canSub(r0) ? subParts(r0) : null;
  const ingSel = r.ingredients.find(i => i.name === sc.ing), run = curRun(r0.id), savedView = !!(run && run.finished);
  const bs = SUB.servesOf(r0);   // 5.17.1: servings as written (Dinner party card, else "Serves N" in the notes)
  m.innerHTML = `
  ${AIF.pending(r0).length ? '<div class="aibar noprint"><span>✦ Filled in by the AI and not yet checked: <b>' + esc(AIF.pending(r0).join(', ')) + '</b>.</span><button class="btn small" id="ai-acc-all">✦ Accept all</button><span class="help">or check them one by one under Edit</span></div>' : ''}
  ${V.returnRec && V.returnRec.id !== r0.id ? '<p class="noprint"><button class="btn small" id="back-rec">← Back to ' + esc(V.returnRec.name) + '</button> <span class="help">Scaled to ' + esc(fmtNum(V.returnRec.b, 2)) + ' batch' + (Math.abs(V.returnRec.b - 1) < 1e-9 ? '' : 'es') + ' for it.</span></p>' : ''}
  ${V.returnParty ? '<p class="noprint"><button class="btn small" id="back-party">← Back to the dinner party</button> <span class="help">Scaled for the table.</span></p>' : ''}
  <div class="rhead">
    <div class="rtitle"><h1>${esc(r.name)}</h1>${r0.origin || r0.main ? '<div class="bookline">' + [r0.origin ? esc(r0.origin) + (r0.ai_fill && r0.ai_fill.origin ? ' ' + AIF.mark(r0.ai_fill.origin) : '') : '', r0.main ? esc(FB.mainName(r0.main)) + (r0.ai_fill && r0.ai_fill.main ? ' ' + AIF.mark(r0.ai_fill.main) : '') : ''].filter(Boolean).join(' · ') + '</div>' : ''}${Library.bookLine(r0)}</div>
    <div class="rtop">
      <div class="actions noprint">
        <button class="btn small ${r.favorite ? 'on' : ''}" id="a-fav">${r.favorite ? '★ Favourite' : '☆ Favourite'}</button>
        <button class="btn small" id="a-edit">✎ Edit</button>
        <button class="btn small" id="a-dup">Duplicate</button>
        <button class="btn small" id="a-print">Print / PDF</button>
        <button class="btn small" id="a-hist">History</button>
        <button class="btn small danger" id="a-del">Delete</button>
      </div>
    </div>
    <div class="sumbar ${['sausage', 'pate'].includes(collOf(r)) ? '' : 'noprint '}${sumOpen() ? '' : 'compact'}" id="sumbar"><div class="saltline" id="wtline"></div><div class="saltline" id="saltline"></div><div class="saltline" id="fatline"></div><div class="saltline" id="upfline" style="display:none"></div><button class="btn small noprint" id="sum-more" title="Show or hide the detail under weight, salt and fat">${sumOpen() ? 'Details ▴' : 'Details ▾'}</button></div>
  </div>
  ${run ? '<div id="mk-bar" class="mvbar noprint"></div>' : ''}
  <div class="mkbtns noprint" ${savedView ? 'hidden' : ''}><button class="btn primary" id="mk-start2" type="button" ${run ? 'disabled' : ''}>☑ Start Make</button> <button class="btn danger" id="mk-cancel2" type="button" ${run ? '' : 'disabled'}>Cancel</button> <button class="btn" id="mk-past" type="button" ${run ? 'disabled' : ''}>Past make…</button></div>
  <div class="card make noprint" ${savedView ? 'hidden' : ''}><h2>Make this recipe</h2>
    <div class="scale">
      ${subP ? `<label class="subtick" title="No shoulder or belly? Swap those lines for pork loin and back fat"><input type="checkbox" id="sc-sub" style="width:auto" ${sc.sub ? 'checked' : ''}> <b>Pork substitute</b> (loin + back fat)</label>` : ''}
      ${bs ? `<label class="srv" title="Type the number of people: every amount scales to suit">Serves <input type="number" id="sc-serves" min="1" step="1" style="width:70px" value="${esc(r1(bs * factorOf(r)))}"> <span class="muted">(written for ${esc(bs)})</span></label>` : '<span class="help">Add “Serves” in the Dinner party card to scale by people.</span>'}
      <label><input type="radio" name="smode" value="ing" ${sc.mode === 'ing' ? 'checked' : ''}> By ingredient</label>
      <label><input type="radio" name="smode" value="total" ${sc.mode === 'total' ? 'checked' : ''}> By total weight</label>
      <span id="sc-ing" ${sc.mode === 'ing' ? '' : 'hidden'}>
        <input type="number" id="sc-target" min="0" step="any" value="${sc.target == null ? '' : esc(round2(sc.target))}"> ${esc(ingSel ? ingSel.unit : 'g')} of
        <select id="sc-name">${names.map(n => `<option value="${esc(n)}" ${n === sc.ing ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      </span>
      <span id="sc-tot" ${sc.mode === 'total' ? '' : 'hidden'}><input type="number" id="sc-total" min="0" step="any" value="${esc(round2(sc.total))}"> g in total</span>
      <button class="btn small" data-mul="0.5">½×</button><button class="btn small" data-mul="2">2×</button><button class="btn small" data-mul="3">3×</button>
      <button class="btn small" id="sc-reset">Reset</button>
      <button class="btn small" id="sc-base" title="Save the amounts shown below as the new base recipe">Use as the recipe</button>
      <span class="factor" id="sc-factor"></span>
    </div>
    ${sc.sub && subP ? `<p class="help">The shoulder / belly lines are set to 0 and replaced by pork loin and back fat, keeping the same total weight and the same fat (loin ${esc(fmtNum(r1(subP.fl * 100), 1))}% fat, back fat ${esc(fmtNum(r1(subP.fb * 100), 1))}%, from Settings → Ingredient norms). Under “By ingredient” type the weight of loin you have and everything else scales to it.</p>` : ''}
    ${names.length ? '' : '<p class="help">None of the ingredients has a weight yet, so there is nothing to scale.</p>'}
  </div>
  <div class="printonly muted" id="print-scale"></div>
  <div class="card"><h2>Ingredients</h2><div id="amounts"></div></div>
  ${collOf(r) === 'sausage' ? '<div class="card" id="checks-card" style="display:none"><h2>Salt &amp; cure check</h2><div id="checks"></div></div>' : '<div class="card" id="saltan-card" style="display:none"><h2>Salt analysis</h2><div id="saltan"></div></div>'}
  <div class="card" id="fatan-card" style="display:none"><h2>Fat analysis</h2><div id="fatan"></div></div>
  <div class="card" id="method-card"><h2>Method ${r.ai_fill && r.ai_fill.method ? AIF.mark(r.ai_fill.method) + ' <span class="muted" style="text-transform:none;font-weight:400">filled in by the AI, not yet checked</span>' : ''}</h2><div class="rich">${run ? '<ol class="s0" start="0"><li id="mise-li"><label class="stp" title="Ticks itself when every ingredient is ticked. Click it to tick (or untick) every ingredient at once."><input type="checkbox" id="mise-cb"' + (savedView ? ' disabled' : '') + '><span><span class="stt"><b>Mise en place.</b> Weigh out every ingredient and have it ready: tick each one in the Ingredients table above.</span> <span class="stts" id="mise-ts"></span></span></label></li></ol>' : '<ol class="s0" start="0"><li><b>Mise en place.</b> Weigh out every ingredient and have it ready (see the ingredients above).</li></ol>'}${steps(r.method, run)}</div></div>
  <div id="ferm-wrap">${FERM.cardHTML(r0, run)}</div>
  <div id="saus-wrap">${sausCardHTML(r0, run)}</div>
  ${r.notes.trim() ? `<div class="card"><h2>Notes</h2><div class="rich">${rich(r.notes)}</div></div>` : ''}
  ${DP.viewHtml(r0)}
  ${makeCardHTML(r0, run)}
  <div class="card noprint"><h2>Source file</h2><div class="filebar">${r.source ? `<code>${esc(linkName(r.source))}</code><button class="btn small" id="a-src">Open file</button><button class="btn small" id="a-srcf">Show in folder</button><button class="btn small" id="a-srcn">Replace…</button>` : `<span class="muted">No source file yet.</span><button class="btn small" id="a-srcn">Attach file…</button>`}<input type="file" id="a-srcpick" hidden></div></div>
  <p class="muted noprint" style="font-size:calc(12px*var(--ts,1))">Last saved ${esc(r.updated_at)}</p>`;
  m.classList.toggle('savedmake', savedView);
  drawAmounts(r);
  bindMake(r0, r, run);
  [['#saltline', 'salt', 'salt'], ['#fatline', 'fat', 'fat']].forEach(([sel, kind, w]) => { const e = $(sel); if (!e) return; e.classList.add('clk'); e.title = 'Click for the detailed ' + w + ' analysis'; e.onclick = () => showAnalysis(r, kind); });
  $('#sum-more').onclick = () => { const bar = $('#sumbar'), was = bar.classList.contains('compact'); bar.classList.toggle('compact', !was); $('#sum-more').textContent = was ? 'Details ▴' : 'Details ▾'; try { localStorage.setItem('rc:sum', was ? '1' : '0'); } catch (e) {} };
  $('#a-fav').onclick = async () => { const d = clone(r0); d.favorite = !d.favorite; await saveRecipe(r.id, d); };
  $('#a-edit').onclick = () => { V.edit = true; V.draft = clone(r0); dirty = false; renderRecipe(); };
  if ($('#back-rec')) $('#back-rec').onclick = () => go('recipe', V.returnRec.id);
  if ($('#back-party')) $('#back-party').onclick = () => setColl('parties');
  if ($('#ai-acc-all')) $('#ai-acc-all').onclick = async () => {
    if (!(await confirmBox('<h3>Accept everything the AI filled in?</h3><p>' + esc(AIF.pending(r0).join(', ')) + '. The ✦ markers go; ingredient notes record that the amounts came from the AI.</p>', 'Accept all'))) return;
    try { await api('PUT', '/api/recipes/' + r0.id, AIF.acceptAll(r0)); await load(); render(); toast('Accepted'); } catch (e) { toast(e.message, true); }
  };
  DP.bindView(r0);
  $('#a-dup').onclick = () => { const d = clone(r0); const taken = new Set(allRecipes().map(x => String(x.name).toLowerCase())); let nn = r.name + ' (copy)', k = 2; while (taken.has(nn.toLowerCase())) nn = r.name + ' (copy ' + (k++) + ')'; d.name = nn; d.id = 0; d.favorite = false; delete d.versions; V.page = 'new'; V.draft = d; dirty = true; render(); };
  addBackBar();
  $('#a-print').onclick = () => window.print();
  if ($('#a-src')) { $('#a-src').onclick = () => openFile(r.source); $('#a-srcf').onclick = () => openFile(r.source, true); }
  $('#a-srcn').onclick = () => $('#a-srcpick').click();
  $('#a-srcpick').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { toast('Copying the file to Drive…'); const d = clone(r0); d.source = await storeSourceFile(f); await saveRecipe(r.id, d); } catch (er) { toast('The file was not attached: ' + er.message, true); } };
  $('#a-hist').onclick = () => showHistory(r0);
  $('#a-del').onclick = async () => {
    if (await confirmBox('<h3>Delete “' + esc(r.name) + '”?</h3><p>It moves to the Trash. You can bring it back from Settings → Trash.</p>', 'Delete', true)) {
      try { await api('DELETE', '/api/recipes/' + r.id); await load(); V.id = null; toast('Moved to Trash'); render(); } catch (e) { toast(e.message, true); }
    }
  };
  $$('input[name=smode]').forEach(el => el.onchange = () => { sc.mode = el.value; renderRecipe(); });
  const sb = $('#sc-sub'); if (sb) sb.onchange = () => {   // switching keeps the batch size: the same multiple of the recipe
    const f = factorOf(r);
    if (sb.checked) { const v = subRecipe(r0), ln = v.ingredients.find(i => i._role === 'loin'); sc.sub = true; sc.mode = 'ing'; sc.ing = ln.name; sc.target = r2(ln.amount * f); }
    else { sc.sub = false; const nm = scalable(r0), rn = nm.includes(r0.ref) ? r0.ref : (nm[0] || ''), ing = r0.ingredients.find(i => i.name === rn); sc.mode = 'ing'; sc.ing = rn; sc.target = ing ? r2(ing.amount * f) : null; }
    renderRecipe();
  };
  const sv = $('#sc-serves'); if (sv) sv.oninput = e => {   // 5.17.1: scale by people
    const n = parseFloat(e.target.value); if (!(n > 0) || !bs) return; const f = n / bs;
    if (sc.mode === 'ing') { const i = r.ingredients.find(x => x.name === sc.ing); if (!i || !(i.amount > 0)) return; sc.target = i.amount * f; $('#sc-target').value = round2(sc.target); }
    else { sc.total = calc(r, 1).total * f; $('#sc-total').value = round2(sc.total); }
    drawAmounts(r);
  };
  $('#sc-target').oninput = e => { sc.target = parseFloat(e.target.value); drawAmounts(r); };
  $('#sc-total').oninput = e => { sc.total = parseFloat(e.target.value); drawAmounts(r); };
  $('#sc-name').onchange = e => { sc.ing = e.target.value; const i = r.ingredients.find(x => x.name === sc.ing); sc.target = i ? i.amount : null; renderRecipe(); };
  $$('[data-mul]').forEach(b => b.onclick = () => {
    const k = parseFloat(b.dataset.mul);
    if (sc.mode === 'ing') sc.target = (sc.target || 0) * k; else sc.total = (sc.total || 0) * k;
    renderRecipe();
  });
  $('#sc-reset').onclick = () => { delete scaleState[r.id]; renderRecipe(); };
  $('#sc-base').onclick = async () => {
    const f = factorOf(r); if (Math.abs(f - 1) < 1e-9 && !sc.sub) { toast('Already at the base amounts'); return; }
    const ns = bs ? r1(bs * f) : null;
    if (!(await confirmBox('<h3>Use these amounts as the recipe?</h3><p>Every amount is multiplied by ' + fmtNum(f, 3) + (sc.sub ? ', the shoulder / belly lines are replaced by the loin and back fat shown,' : '') + (ns ? ', “Serves” becomes ' + fmtNum(ns, 1) + ',' : '') + ' and saved (you can undo this from History).</p>', 'Save'))) return;
    const d = clone(r); d.ingredients = d.ingredients.filter(i => i._sub !== 'replaced'); d.ingredients.forEach(i => { delete i._sub; delete i._role; if (i.amount != null) i.amount = Math.round(i.amount * f * 1000) / 1000; });
    if (ns) { if (d.dp && d.dp.serves) d.dp.serves = ns; if (d.notes) d.notes = d.notes.replace(/\b(serves?\s+)\d+/i, (x, a) => a + ns); }   // 5.17.1
    delete scaleState[r.id]; await saveRecipe(r.id, d);
  };
}
const UPF_CATS = { phosphate: 'Phosphate', enhancer: 'Flavour enhancer', sugars: 'Glucose / maltodextrin', texture: 'Texture additive', protein: 'Protein isolate', emulsifier: 'Emulsifier', colour: 'Colour / smoke flavour', preserv: 'Preservative / antioxidant', blend: 'Ready-made blend', safety: 'Curing (safety, not counted)' };
const UPF_DEFAULT = [
  { cat: 'phosphate', kw: 'cutter phosphate, kutterhilfsmittel, kutterhilfe, phosphate, phosphat, diphosphate, polyphosphate, e450, e451, e452',
    why: `Phosphate raises the pH of the meat so it holds more water and fat. It is what makes emulsified sausages (Leberkäse, Lyoner, Frankfurter types) juicy and firm. Not something found in a home kitchen.`,
    sub: `Work cold (meat and mix under about 12 °C, use ice or ice water). Salt the meat first and rest it 12–24 hours before emulsifying. Use very fresh meat and keep the mix a little leaner. Add a binder such as skimmed milk powder or potato starch. A tiny pinch of bicarbonate can lift the pH but tastes soapy if overdone, so trial it. Expect a slightly less juicy, less springy result.` },
  { cat: 'enhancer', kw: 'msg, monosodium glutamate, glutamate, glutamat, e621, yeast extract, hefeextrakt, hydrolysed, hydrolyzed, flavour enhancer, flavor enhancer, ribonucleotide, e627, e631, e635',
    why: `Boosts savoury taste artificially.`,
    sub: `Real umami: good stock or glace, mushroom or tomato powder, a little soy or Worcestershire sauce, and more of the recipe's own herbs and spices.` },
  { cat: 'sugars', kw: 'glucose syrup, glucose, dextrose, maltodextrin, dextrin, corn syrup, invert sugar',
    why: `Industrial sugars used as carriers, for browning and as feed for curing bacteria in seasoning and cure blends.`,
    sub: `A small amount of ordinary sugar does the same job.` },
  { cat: 'texture', kw: 'carrageenan, e407, xanthan, e415, guar, e412, modified starch, methylcellulose, e461, transglutaminase, gellan, e418, locust bean, e410',
    why: `Added to hold water and give texture.`,
    sub: `Potato or tapioca starch, skimmed milk powder, egg white, breadcrumb or rusk, or a lower water content and good emulsifying technique.` },
  { cat: 'protein', kw: 'soy protein, soya protein, protein isolate, soy isolate, caseinate, whey protein, protein concentrate',
    why: `Isolated proteins used as binders and fillers.`,
    sub: `Skimmed milk powder or egg white, or more of the lean meat as the binder.` },
  { cat: 'emulsifier', kw: 'emulsifier, e471, e472, e322, lecithin, polysorbate, e433, e435, mono and diglycerides, mono diglycerides',
    why: `Helps fat and water mix and keeps products soft.`,
    sub: `Egg yolk, butter or a little mustard act as natural emulsifiers.` },
  { cat: 'colour', kw: 'colour, color, colouring, coloring, carmine, e120, caramel colour, e150, paprika extract, liquid smoke, smoke flavour, smoke flavouring, smoke flavor',
    why: `Adds colour or smoke taste without the process.`,
    sub: `Real smoking, ordinary paprika or beetroot powder for colour.` },
  { cat: 'preserv', kw: 'sorbate, e202, benzoate, e211, sulphite, sulfite, metabisulphite, metabisulfite, e220, e223, sulphur dioxide, antioxidant, ascorbic acid, ascorbate, erythorbate, e300, e301, e315, e316, sodium lactate, sodium acetate, diacetate',
    why: `Preservatives and antioxidants. Ascorbic acid (vitamin C) and erythorbate are the mildest; they speed curing and protect colour.`,
    sub: `Keep it cold, use fresh ingredients, enough salt and the correct cure. Ascorbic acid is simply vitamin C if you want to keep it.` },
  { cat: 'blend', kw: 'seasoning mix, sausage seasoning, bratwurst seasoning, wurstgewürz, spice mix, spice blend, premix, pre mix, brine mix, curing mix, bacon cure mix, ready made, readymade, stock cube, bouillon, gravy granules',
    why: `Commercial blends often contain flavour enhancers, dextrose, anti-caking agents and colours. Check the label.`,
    sub: `Make your own blend from the individual spices; the recipe's own spice list usually covers it.` },
  { cat: 'safety', kw: 'curing salt, cure 1, cure 2, pink curing salt, prague powder, insta cure, nitrite, nitrate, e249, e250, e251, e252, pökelsalz, nitritpökelsalz, pokelsalz, celery powder, celery juice powder',
    why: `Not an ultra-processed marker. Nitrite is a safety ingredient that stops botulism in cured meats. Celery powder is just a source of nitrate that becomes nitrite.`,
    sub: `There is no safe substitute for curing. Do not simply leave it out of a cured product.` }
];
const upfList = () => { const x = S && S.settings && S.settings.upf_flags; return Array.isArray(x) && x.length ? x : UPF_DEFAULT; };
const upfNorm = t => ' ' + String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
function upfFlags(name) {
  const n = upfNorm(name), out = [], seen = new Set();
  upfList().forEach(f => {
    if (f.on === false || seen.has(f.cat)) return;
    const hit = String(f.kw || '').split(',').map(k => upfNorm(k).trim()).filter(Boolean).find(k => n.includes(' ' + k));
    if (hit) { seen.add(f.cat); out.push(Object.assign({}, f, { hit })); }
  });
  return out;
}
const upfBadge = name => { const fl = upfFlags(name); if (!fl.length) return ''; const real = fl.filter(x => x.cat !== 'safety'); return '<span class="upfi' + (real.length ? '' : ' s') + '" title="' + esc((real.length ? 'Flagged: ' : 'Curing: ') + fl.map(x => UPF_CATS[x.cat] || x.cat).join(', ') + ' (click for detail)') + '">' + (real.length ? '⚑' : 'ⓘ') + '</span>'; };
function upfScan(r, f) {
  const items = r.ingredients.map(i => ({ i, fl: upfFlags(i.name), g: gramsOf(i, f) })).filter(x => x.fl.length);
  const tot = r.ingredients.reduce((a, i) => a + (gramsOf(i, f) || 0), 0);
  items.forEach(x => { x.pct = x.g != null && tot > 0 ? x.g / tot * 100 : null; });
  return { items, tot, real: items.filter(x => x.fl.some(z => z.cat !== 'safety')), safety: items.filter(x => x.fl.every(z => z.cat === 'safety')) };
}
function drawUpf(r, f) {
  const el = $('#upfline'); if (!el) return;
  const q = upfScan(r, f);
  if (!q.items.length) { el.style.display = 'none'; el.onclick = null; return; }
  el.style.display = ''; el.classList.add('clk'); el.title = 'Click for the detail and workarounds'; el.onclick = () => showAdditives(r);
  const pc = x => x.pct == null ? '' : ' (' + fmtNum(x.pct, 2) + '%)';
  el.innerHTML = q.real.length
    ? '<span class="tot" style="color:#a15c00">Additives: ' + q.real.length + ' flagged</span> <span class="muted">' + esc(q.real.slice(0, 3).map(x => x.i.name + pc(x)).join(', ') + (q.real.length > 3 ? ', …' : '')) + '</span>'
    : '<span class="muted">Curing ingredient used (safety, not counted as an additive flag)</span>';
}
function showAdditives(r) {
  const f = factorOf(r), q = upfScan(r, f); if (!q.items.length) return;
  const o = document.createElement('div'); o.className = 'overlay';
  let h = '<table><thead><tr><th>Ingredient</th><th>Flag</th><th>Why</th><th>Workaround</th></tr></thead><tbody>';
  q.items.slice().sort((a, b) => (a.fl.every(z => z.cat === 'safety') ? 1 : 0) - (b.fl.every(z => z.cat === 'safety') ? 1 : 0)).forEach(x => x.fl.forEach(z => {
    h += '<tr><td><b>' + esc(x.i.name) + '</b><div class="muted">' + (x.g != null ? esc(fmtNum(x.g, 1)) + ' g' : '') + (x.pct != null ? ' · ' + fmtNum(x.pct, 2) + '% of the mix' : '') + '</div></td><td>' + esc(UPF_CATS[z.cat] || z.cat) + '</td><td>' + esc(z.why || '') + '</td><td>' + esc(z.sub || '') + '</td></tr>';
  }));
  h += '</tbody></table><p class="help">A flag describes how a food is made (the idea behind “ultra-processed”), not whether it is harmful. Edit the words, the notes and the on/off switch in Settings → Ingredient flags.</p>';
  o.innerHTML = '<div class="modal wide"><h3>Additive flags: ' + esc(r.name) + '</h3><div class="pop-body" style="max-height:62vh;overflow:auto">' + h + '</div><div class="row"><button class="btn primary">Close</button></div></div>';
  const onKey = ev => { if (ev.key === 'Escape') close(); }, close = () => { o.remove(); document.removeEventListener('keydown', onKey); };
  o.addEventListener('mousedown', ev => { if (ev.target === o) close(); }); o.querySelector('.row button').onclick = close;
  document.addEventListener('keydown', onKey); document.body.appendChild(o);
}
function drawAmounts(r) {
  const f = factorOf(r), c = calc(r, f), base = calc(r, 1);
  const sv = $('#sc-serves'), bs = SUB.servesOf(recipeById(r.id) || r); if (sv && bs && document.activeElement !== sv) sv.value = r1(bs * f);   // 5.17.1
  const fe = $('#sc-factor'); if (fe) fe.textContent = '× ' + fmtNum(f, 3) + ' · batch ≈ ' + fmtNum(c.total) + ' g';
  const ps = $('#print-scale'); if (ps) ps.textContent = (bs ? 'Serves ' + fmtNum(r1(bs * f), 1) : '') + (Math.abs(f - 1) < 1e-6 ? '' : (bs ? ' (scaled × ' + fmtNum(f, 3) + ' from a recipe for ' + fmtNum(bs, 1) + ')' : 'Scaled × ' + fmtNum(f, 3) + ' from the written recipe')) + (r.ingredients.some(i => i._sub) ? ' · pork loin + back fat instead of shoulder / belly' : '');
  if (ps) ps.textContent = ps.textContent.replace(/^ · /, '');
  const sa = collOf(r) === 'sausage', run = curRun(r.id), keys = ingKeys(r), ncol = (sa ? 5 : 4) + (run ? 1 : 0);
  let h = '<table><thead><tr>' + (run ? '<th class="tk"></th>' : '') + '<th>Ingredient</th><th class="num">Amount</th><th>Unit</th>' + (sa ? '<th class="num">% of meat</th>' : '') + '<th>Note</th></tr></thead><tbody>', last = null;
  r.ingredients.forEach((i, ix) => {
    if ((i.grp || '') !== last) { last = i.grp || ''; if (last) h += '<tr class="grp"><td colspan="' + ncol + '">' + esc(last) + '</td></tr>'; }
    if (SUB.isSub(i)) {   // 5.17.0: a recipe used as an ingredient: link, batches, and its ingredients on ▸
      const sr = recipeById(i.rec), b = SUB.batches(i, r, f), bt = fmtNum(b, 2) + ' batch' + (Math.abs(b - 1) < 1e-9 ? '' : 'es');
      h += '<tr class="subrow">' + (run ? '<td class="tk"></td>' : '') + '<td>↳ ' + (sr ? '<a class="sublink" data-subopen="' + sr.id + '" data-subix="' + ix + '">' + esc(sr.name) + '</a> <button class="mvb" data-subx="' + ix + '" title="Show its ingredients">▸</button>' : esc(i.name) + ' <span class="sigwarn">recipe deleted</span>') + '</td><td class="num">' + (i.unit === 'g' ? esc(fmtNum((i.amount || 0) * f)) : esc(fmtNum(b, 2))) + '</td><td>' + (i.unit === 'g' ? 'g <span class="muted">(' + (b > 0 ? fmtNum(b, 3) + ' batch' : 'batch weight unknown') + ')</span>' : 'batch' + (Math.abs(b - 1) < 1e-9 ? '' : 'es') + (i.follow ? ' <span class="muted">(follows servings)</span>' : '')) + '</td>' + (sa ? '<td></td>' : '') + '<td>' + esc(i.note) + '</td></tr>';
      if (sr) h += '<tr class="subx" data-subrow="' + ix + '" hidden><td colspan="' + ncol + '"><table class="subtab">' + SUB.expand(sr).ingredients.map(j => '<tr><td>' + esc(j.name) + '</td><td class="num">' + (j.amount == null ? '–' : esc(fmtNum(j.amount * b))) + '</td><td>' + esc(j.unit) + '</td><td class="muted">' + esc(j.note || '') + '</td></tr>').join('') + '</table></td></tr>';
      return;
    }
    const g = gramsOf(i, f);
    const pct = g != null && c.meat > 0 && i.kind !== 'meat' ? fmtNum(g / c.meat * 100, 2) + '%' : '';
    const tg = { replaced: 'replaced by loin + back fat', added: 'substitute', increased: 'includes substitute' }[i._sub] || '';
    h += '<tr class="' + (run && run.ing[keys[ix]] ? 'done ' : '') + (i.kind === 'salt' ? 'key' : '') + (i._sub === 'replaced' ? ' sub-out' : i._sub ? ' sub-in' : '') + '">' + (run ? '<td class="tk"><input type="checkbox" data-ik="' + esc(keys[ix]) + '"' + (run.ing[keys[ix]] ? ' checked' : '') + '></td>' : '') + '<td>' + (unknownIng(i) ? '<span class="unkname" title="' + esc(unkTip(i.name)) + '">' + esc(i.name) + '</span> ' + unkChip(i) : esc(i.name)) + upfBadge(i.name) + '</td><td class="num">' + AIF.mark(i.ai) + (i.amount == null ? '<span class="muted">–</span>' : esc(fmtNum(i.amount * f))) + '</td><td>' + esc(i.unit) + '</td>' + (sa ? '<td class="num muted">' + pct + '</td>' : '') + '<td class="note">' + esc(i.note) + (tg ? ' <span class="subtag">' + esc(tg) + '</span>' : '') + '</td></tr>';
  });
  h += '</tbody></table>';
  $('#amounts').innerHTML = h;
  $('#amounts').onchange = e => { const c = e.target.closest('[data-ik]'); if (!c) return; tickIng(r, c.dataset.ik, c.checked); };
  drawMise(r);
  $('#amounts').onclick = e => { const so = e.target.closest('[data-subopen]'); if (so) {   // 5.17.2: open the sub-recipe scaled to the batches shown here, with a way back
      const sr = recipeById(+so.dataset.subopen), li = r.ingredients[+so.dataset.subix]; if (!sr) return;
      const b = li ? SUB.batches(li, r, factorOf(r)) : 1, s = getScale(sr), ref = sr.ingredients.find(x => x.name === s.ing && x.amount > 0) || sr.ingredients.find(x => x.amount > 0);
      if (ref) { s.mode = 'ing'; s.ing = ref.name; s.target = ref.amount * b; } else { s.mode = 'total'; s.total = calc(sr, 1).total * b; }
      V.returnRec = { id: r.id, name: r.name, b }; V._keepRet = true; go('recipe', sr.id); return; } const sx = e.target.closest('[data-subx]'); if (sx) { const row = $('#amounts [data-subrow="' + sx.dataset.subx + '"]'); if (row) { row.hidden = !row.hidden; sx.textContent = row.hidden ? '▸' : '▾'; } return; } const u = e.target.closest('.unk'); if (u) { addNormDialog(u.dataset.unk, () => renderRecipe()); return; } if (e.target.closest('.upfi')) showAdditives(r); };
  if (sa) { drawSaltLine(r, f, c); drawChecks(r, c, base); } else drawSaltOther(r, f);
  drawFat(r, f);
  drawTotals(r, f);
  drawUpf(r, f);
}
function showAnalysis(r, kind) {
  const sa = collOf(r) === 'sausage';
  const src = kind === 'fat' ? $('#fatan') : (sa ? $('#checks') : $('#saltan'));
  if (!src) return;
  const title = kind === 'fat' ? 'Fat analysis' : (sa ? 'Salt & cure check' : 'Salt analysis');
  const o = document.createElement('div'); o.className = 'overlay';
  o.innerHTML = '<div class="modal wide"><h3>' + esc(title) + ': ' + esc(r.name) + '</h3><div class="pop-body"></div><div class="row"><button class="btn primary">Close</button></div></div>';
  const body = o.querySelector('.pop-body'); body.innerHTML = src.innerHTML;
  const fb = body.querySelector('#fix-salt'); if (fb) fb.onclick = () => { o.remove(); applyFix(r); };
  const onKey = ev => { if (ev.key === 'Escape') close(); };
  const close = () => { o.remove(); document.removeEventListener('keydown', onKey); };
  o.addEventListener('mousedown', ev => { if (ev.target === o) close(); });
  o.querySelector('.row button').onclick = close;
  document.addEventListener('keydown', onKey);
  document.body.appendChild(o);
}
function drawChecks(r, c) {
  const el = $('#checks'); let h = '';
  if (r.salt_class === 'none' || !c.target) {
    h += '<p class="muted">This recipe has no salt rule (for example a brine or a surface cure). You can change that when you edit it.</p>';
  } else if (c.status === 'unknown') {
    h += '<div class="check"><span class="badge unknown">Salt unknown</span><span>Set the salt content of “' + esc(c.unknown.join(', ')) + '” (edit the recipe, Type = “Cure/mix with some salt”) so the salt check can work.</span></div>';
  } else if (c.basis <= 0) {
    h += '<p class="muted">Add a meat weight to check the salt level.</p>';
  } else {
    const lo = c.target[0], hi = c.target[1], max = Math.max(hi * 1.6, (c.pct || 0) * 1.15, 3);
    const pos = x => Math.min(100, Math.max(0, x / max * 100)) + '%';
    h += `<div class="check"><span class="big">${fmtPct(c.pct)}</span><span class="badge ${c.status}">${c.status === 'ok' ? 'Within target' : c.status === 'low' ? 'Below target' : 'Above target'}</span>
      <span class="muted">target ${lo}–${hi}% of ${r.salt_basis === 'total' ? 'the whole mix' : 'meat + fat'}</span></div>
      <div class="track"><div class="band" style="left:${pos(lo)};width:calc(${pos(hi)} - ${pos(lo)})"></div><div class="mark" style="left:calc(${pos(c.pct)} - 2px)"></div></div>
      <div class="ticks"><span>0%</span><span>${fmtNum(max, 1)}%</span></div>
      <p class="help">Salt in the batch: <b>${fmtNum(c.salt)} g</b>${c.cureG + c.cure2G > 0 ? ' (includes ' + fmtNum(c.cureG * CURE_SALT + c.cure2G * CURE2_SALT) + ' g from the cure)' : ''} on ${fmtNum(c.basis)} g of ${r.salt_basis === 'total' ? 'mix' : 'meat + fat'}.</p>`;
    if (c.status === 'low' || c.status === 'high') {
      const p = proposeSalt(r);
      if (p && p.error) h += '<p class="help">' + esc(p.error) + '</p>';
      else if (p) h += `<button class="btn small noprint" id="fix-salt">Set salt to ${fmtPct(p.after.pct)} (${fmtNum(p.oldG, 2)} g → ${fmtNum(p.newG, 2)} g at the base recipe amounts)</button>`;
    }
  }
  if (c.nitrite != null && c.cureG + c.cure2G > 0) {
    const hi = c.nitrite > 165;
    h += `<p class="help">Nitrite from the cure: <b>${fmtNum(c.nitrite, 0)} mg/kg</b> of meat <span class="badge ${hi ? 'high' : 'ok'}">${hi ? 'above the usual 156 mg/kg' : 'normal'}</span> (Cure #1 or #2 at 0.25% of the meat gives 156 mg/kg; the UK/EU limit for added nitrite is 150 mg/kg).</p>`;
  }
  if (c.nitrate != null && c.nitrate > 0) {
    const hi = c.nitrate > 150;
    h += `<p class="help">Nitrate (saltpetre and Cure #2): <b>${fmtNum(c.nitrate, 0)} mg/kg</b> of meat ${hi ? '<span class="badge high">high</span> This is well above the roughly 150 mg/kg added-nitrate limit that normally applies, although some traditional dry cures are allowed more. Check this amount.' : '<span class="badge ok">normal</span>'}</p>`;
  }
  el.innerHTML = h || '<p class="muted">Nothing to check.</p>';
  const fb = $('#fix-salt'); if (fb) fb.onclick = () => applyFix(r);
}
async function applyFix(r) {
  const p = proposeSalt(r); if (!p || p.error) { if (p) toast(p.error, true); return; }
  if (!(await confirmBox('<h3>Adjust the salt in “' + esc(r.name) + '”?</h3><p>Salt ' + fmtNum(p.oldG, 2) + ' g → ' + fmtNum(p.newG, 2) + ' g (' + fmtPct(p.before.pct) + ' → ' + fmtPct(p.after.pct) + '). Nothing else changes, and you can undo it from History.</p>', 'Adjust'))) return;
  await saveRecipe(r.id, p.recipe);
}
async function saveRecipe(id, data) {
  try {
    const out = await api('PUT', '/api/recipes/' + id, data);
    await load(); V.id = out.id; V.edit = false; V.draft = null; dirty = false; render(); toast('Saved');
  } catch (e) { toast(e.message, true); }
}
async function showHistory(r) {
  let vs = []; try { vs = await api('GET', '/api/recipes/' + r.id + '/versions'); } catch (e) { toast(e.message, true); return; }
  if (!vs.length) { await modal('<h3>History</h3><p class="muted">No earlier versions yet. A copy of the old recipe is kept each time you save a change.</p>', [{label:'Close',value:null,cls:'primary'}]); return; }
  const html = '<h3>Earlier versions of ' + esc(r.name) + '</h3><p class="help">Restoring keeps your current version in this list too.</p><table>' +
    vs.map(v => '<tr><td>' + esc(v.saved_at) + '</td><td class="muted">' + esc(v.name) + '</td><td><button class="btn small" data-v="' + v.id + '">Restore</button></td></tr>').join('') + '</table>';
  const o = document.createElement('div'); o.className = 'overlay'; o.innerHTML = '<div class="modal">' + html + '<div class="row"><button class="btn primary">Close</button></div></div>';
  o.addEventListener('mousedown', e => { if (e.target === o) o.remove(); });
  $('.row button', o).onclick = () => o.remove();
  $$('[data-v]', o).forEach(b => b.onclick = async () => {
    try { await api('POST', '/api/versions/' + b.dataset.v + '/restore'); o.remove(); await load(); delete scaleState[r.id]; render(); toast('Restored'); } catch (e) { toast(e.message, true); }
  });
  document.body.appendChild(o);
}

/* ====================== recipe editor ====================== */
function newRecipe() {
  V.page = 'new'; dirty = false; V.imp = null;
  const coll = V.coll === 'notes' ? 'other' : V.coll, sa = coll === 'sausage';
  V.draft = { id: 0, name: '', category: '', collection: coll, source: '', salt_class: sa ? 'fresh' : 'none', salt_basis: 'meat', ref: '', notes: '', method: '', favorite: false,
    ingredients: [0, 1, 2].map(n => ({ grp: sa && !n ? 'Meat' : '', name: '', amount: null, unit: 'g', kind: sa && !n ? 'meat' : 'other', salt_frac: null, note: '' })) };
  render();
}
function renderNew() { renderEditor(); }
function renderEditor() {
  const d = V.draft, isNew = !d.id, m = $('#main');
  const sa = (d.collection || 'sausage') === 'sausage';
  const cats = Array.from(new Set(S.recipes.filter(r => collOf(r) === (d.collection || 'sausage')).map(r => r.category).filter(Boolean))).sort();
  const catList = categoriesFor(d.collection || 'sausage'); if (d.category && !catList.includes(d.category)) catList.push(d.category);
  const catOpts = ['<option value="">(no category)</option>'].concat(catList.map(c => '<option value="' + esc(c) + '" ' + (c === d.category ? 'selected' : '') + '>' + esc(c) + '</option>')).concat(['<option value="__new">＋ New category…</option>']).join('');
  const groups = Array.from(new Set(d.ingredients.map(i => i.grp).filter(Boolean)));
    m.innerHTML = `
  <div class="rhead"><h1>${isNew ? 'New recipe' : 'Edit: ' + esc(d.name)}</h1>
    <div class="actions"><button class="btn primary" id="e-save">Save</button><button class="btn" id="e-cancel">Cancel</button></div></div>
  <p class="help">Amounts here are the <b>base recipe</b>. Use “Make this recipe” on the recipe page to scale it.</p>
  ${isNew ? impCardHTML() : ''}
  <div class="card"><div class="form-grid">
    <label class="f">Name<input id="e-name" value="${esc(d.name)}" placeholder="e.g. Cumberland"></label>
    <label class="f">Category<select id="e-cat">${catOpts}</select><input id="e-cat-new" placeholder="New category name" hidden style="margin-top:6px"></label>
    ${FB.editorHtml(d)}
    <label class="f">Tab<select id="e-coll">${COLLS.filter(c => c[0] !== 'notes' && c[0] !== 'cheese' && c[0] !== 'library' && c[0] !== 'parties').map(c => `<option value="${c[0]}" ${(d.collection || 'sausage') === c[0] ? 'selected' : ''}>${c[1]}</option>`).join('')}</select></label>
    <label class="f">Source file (attach one, or type a file name; Open file finds it in your Drive)<input id="e-src" value="${esc(d.source || '')}" placeholder="none yet"></label>
    <div class="row-inline" style="margin:-4px 0 8px"><button class="btn small" id="e-srcpick" type="button">Attach file…</button><button class="btn small" id="e-srcclr" type="button">Clear</button><input type="file" id="e-srcfile" hidden></div>
    <div class="row-inline bookpick"><label class="f" style="flex:1;min-width:220px">Book (from your Library)<select id="e-book"></select></label><label class="f" style="width:120px">Page<input id="e-page" value="${esc(d.page || '')}" placeholder="e.g. 112"></label></div>
    ${sa ? `<label class="f">Salt rule<select id="e-class">
      <option value="fresh" ${d.salt_class === 'fresh' ? 'selected' : ''}>Fresh sausage (${targets().fresh.join('–')}%)</option>
      <option value="cured" ${FERM.classOf(d) === 'cured' ? 'selected' : ''}>Cured / smoked (${targets().cured.join('–')}%)</option>
      <option value="dry" ${FERM.classOf(d) === 'dry' ? 'selected' : ''}>Dry-fermented, eaten raw (${targets().dry.join('–')}%)</option>
      <option value="none" ${d.salt_class === 'none' ? 'selected' : ''}>No salt rule</option></select></label>
    <label class="f">Salt measured against<select id="e-basis">
      <option value="meat" ${d.salt_basis === 'meat' ? 'selected' : ''}>Meat + fat only</option>
      <option value="total" ${d.salt_basis === 'total' ? 'selected' : ''}>Whole mix (puddings)</option></select></label>
    <label class="f">Cure method (for the nitrite limits)<select id="e-curem">${AIF.METHODS.map(m => '<option value="' + m[0] + '"' + ((d.cure_method || '') === m[0] ? ' selected' : '') + '>' + m[1] + '</option>').join('')}</select></label>` : ''}
    <label class="f">Scale by (main ingredient)<select id="e-ref"></select></label>
    </div>
  <div class="edflags">
    <label class="chk"><input type="checkbox" id="e-fav" ${d.favorite ? 'checked' : ''}> ★ Favourite</label>
    <label class="chk"><input type="checkbox" id="e-cured" ${d.cured ? 'checked' : ''}> Has a curing / drying period</label>
  </div>
  <div class="edcure" id="e-plan-w" ${d.cured ? '' : 'hidden'}>
    <h3>Curing plan</h3>
    <div class="form-grid">
      <label class="f" id="e-curedp-w">Cured weight as % of total weight<input id="e-curedp" inputmode="decimal" value="${esc(d.cured_pct == null ? 70 : d.cured_pct)}"></label>
      <label class="f">Weigh-in days after the make<input id="e-pl-weigh" placeholder="7, 14, 21, 28-56/7" title="Days from the day of the make: commas for a list, a-b for every day, a-b/n for every n days, w for weeks" value="${esc((d.cure_plan || {}).weigh || '')}"></label>
      <label class="f">Ready / finish day<input id="e-pl-ready" placeholder="42" value="${esc((d.cure_plan || {}).ready || '')}"></label>
    </div>
  </div>
  <datalist id="dl-cat">${cats.map(c => '<option value="' + esc(c) + '">').join('')}</datalist>
  <datalist id="dl-grp">${groups.map(c => '<option value="' + esc(c) + '">').join('')}</datalist>
  </div>
  <div class="card aigaps" id="ai-gaps" hidden></div>
  <div class="card"><h2>Ingredients</h2>
    ${sa ? '' : '<p class="help" style="display:none"></p>'}<p class="help" ${sa ? '' : 'hidden'}><b>Type</b> tells the salt check what each line is: <i>Meat / fat</i> counts as meat, <i>Salt</i> counts as salt, <i>Cure #1</i> counts as 93.75% salt and <i>Cure #2</i> as 89.75% salt, both with 6.25% nitrite (Cure #2 also has 4% nitrate).</p>
    <div class="tscroll"><table class="edit"><thead><tr><th></th><th>Group</th><th>Ingredient</th><th>Amount</th><th>Unit</th>${sa ? '<th>Type</th><th>Salt %</th>' : '<th>Salt %</th>'}<th>Fat %</th><th>Note</th><th></th></tr></thead><tbody id="e-rows"></tbody></table></div>
    <p><button class="btn small" id="e-add">＋ Add ingredient</button> <button class="btn small" id="e-addsub" title="A sauce, dressing, stock or pastry with its own recipe">＋ Add a recipe as an ingredient</button></p>
  </div>
  <div class="card"><h2>Method (one step per line) <span id="e-method-ai">${d.ai_fill && d.ai_fill.method ? AIF.mark(d.ai_fill.method, ' Click to confirm.') : ''}</span></h2><textarea id="e-method" rows="6">${esc(d.method)}</textarea></div>
  <div class="card"><h2>Notes</h2><textarea id="e-notes" rows="5">${esc(d.notes)}</textarea>
    <p class="help">Blank line = new paragraph. Start a line with “- ” for a bullet list. Put text between two lines of three backticks for a fixed-width block.</p></div>
  ${DP.editorHtml(d)}
  <p><button class="btn primary" id="e-save2">Save</button> <button class="btn" id="e-cancel2">Cancel</button></p>`;
  drawRows(); refreshRef(); if (isNew) bindImport();
  const mark = () => { dirty = true; };
  $('#e-name').oninput = e => { d.name = e.target.value; mark(); };
  $('#e-cat').onchange = e => { if (d.ai_fill) delete d.ai_fill.category; if (e.target.value === '__new') { $('#e-cat-new').hidden = false; $('#e-cat-new').focus(); d.category = ''; } else { $('#e-cat-new').hidden = true; d.category = e.target.value; } mark(); };
  $('#e-cat-new').oninput = e => { d.category = e.target.value; mark(); };
  if ($('#e-class')) { $('#e-class').onchange = e => { d.salt_class = e.target.value; d.salt_class_set = true; mark(); }; $('#e-basis').onchange = e => { d.salt_basis = e.target.value; mark(); }; }
  $('#e-src').oninput = e => { d.source = e.target.value; mark(); };
  Library.bindBookPick($('#e-book'), d, mark); $('#e-page').oninput = e => { d.page = e.target.value.trim(); mark(); };
  $('#e-srcpick').onclick = () => $('#e-srcfile').click();
  $('#e-srcclr').onclick = () => { d.source = ''; $('#e-src').value = ''; mark(); };
  $('#e-srcfile').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { toast('Copying the file to Drive…'); d.source = await storeSourceFile(f); $('#e-src').value = linkName(d.source); mark(); toast('Attached. Save the recipe to keep it.'); } catch (er) { toast('The file was not attached: ' + er.message, true); } };
  $('#e-coll').onchange = e => { d.collection = e.target.value; if (d.collection !== 'sausage') d.salt_class = 'none'; else if (d.salt_class === 'none') d.salt_class = 'fresh'; if (V.imp && d.collection === 'sausage') IMP.reKinds(d); mark(); renderEditor(); };
  $('#e-ref').onchange = e => { d.ref = e.target.value; mark(); };
  $('#e-fav').onchange = e => { d.favorite = e.target.checked; mark(); };
  $('#e-method').oninput = e => { d.method = e.target.value; mark(); if (d.ai_fill && d.ai_fill.method) { delete d.ai_fill.method; $('#e-method-ai').innerHTML = ''; } paintGaps(); };
  $('#e-method-ai').onclick = () => { if (d.ai_fill) delete d.ai_fill.method; $('#e-method-ai').innerHTML = ''; mark(); };
  if ($('#e-curem')) $('#e-curem').onchange = e => { d.cure_method = e.target.value; mark(); paintGaps(); };
  paintGaps(); DP.bindEditor(d, mark); FB.bindEditor(d, mark);
  $('#e-notes').oninput = e => { d.notes = e.target.value; mark(); };
  $('#e-cured').onchange = e => { d.cured = e.target.checked; $('#e-plan-w').hidden = !d.cured; mark(); };
  [['weigh', '#e-pl-weigh'], ['ready', '#e-pl-ready']].forEach(([k, sel]) => { $(sel).oninput = e => { d.cure_plan = d.cure_plan || {}; d.cure_plan[k] = e.target.value; mark(); }; });
  $('#e-curedp').oninput = e => { const x = parseFloat(String(e.target.value).replace(',', '.')); d.cured_pct = isNaN(x) ? null : Math.min(Math.max(x, 1), 100); mark(); };
  $('#e-addsub').onclick = async () => { const ln = await SUB.pick(d); if (ln) { d.ingredients.push(ln); mark(); drawRows(); } };
  $('#e-add').onclick = () => {
    const l = d.ingredients[d.ingredients.length - 1];
    d.ingredients.push({ grp: l ? l.grp : '', name: '', amount: null, unit: 'g', kind: 'other', salt_frac: null, note: '' }); mark(); drawRows();
    const rows = $$('#e-rows tr'); const last = rows[rows.length - 1]; if (last) $('input[data-k=name]', last).focus();
  };
  const save = async () => { if (isNew && wizOn()) { const w = await ingredientWizard(d); if (w === 'cancel') return; } submitDraft(); };
  $('#e-save').onclick = save; $('#e-save2').onclick = save;
  const cancel = async () => {
    if (dirty && !(await confirmBox('<h3>Discard your changes?</h3>' + (V.impQ ? '<p>The rest of the recipes from the file are not imported.</p>' : ''), 'Discard', true))) return;
    dirty = false; V.impQ = null;
    if (isNew && V.bulkOpen) { V.bulkOpen = null; V.draft = null; V.page = 'bulk'; render(); return; }   // 5.18.0: back to the bulk list, nothing saved
    if (isNew) { V.page = 'recipe'; V.draft = null; const rr = recipeById(V.id); if (!rr || collOf(rr) !== V.coll) V.id = (S.recipes.find(x => collOf(x) === V.coll) || {}).id; } else { V.edit = false; V.draft = null; }
    if (V.returnTo) { V.stab = V.returnTo; V.returnTo = null; V.page = 'settings'; }
    render();
  };
  $('#e-cancel').onclick = cancel; $('#e-cancel2').onclick = cancel;
  m.onkeydown = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); } };
}
function refreshRef() {
  const d = V.draft, sel = $('#e-ref'); if (!sel) return;
  const names = Array.from(new Set(d.ingredients.map(i => i.name.trim()).filter(Boolean)));
  if (!names.includes(d.ref)) d.ref = (d.ingredients.find(i => i.kind === 'meat' && i.name.trim()) || d.ingredients.find(i => i.name.trim()) || {}).name || '';
  sel.innerHTML = names.map(n => '<option ' + (n === d.ref ? 'selected' : '') + '>' + esc(n) + '</option>').join('');
}
function unitSelect(cur) {
  cur = String(cur == null ? '' : cur);
  const base = ['g', 'kg', 'ml', 'l', 'tsp', 'tbsp', 'cup', 'oz', 'lb'].concat(Object.keys(units()), ['each', 'pinch', 'splash', 'glass', 'clove', 'gal', 'pint', 'm', 'corns', 'bunch']);   // 5.8.1: the standard units are always offered
  const list = Array.from(new Set(base)); if (cur && !list.includes(cur)) list.unshift(cur);
  return '<select data-k="unit" style="width:84px"><option value=""' + (cur === '' ? ' selected' : '') + '>(none)</option>' + list.map(c => '<option value="' + esc(c) + '"' + (c === cur ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '<option value="__other">Other…</option></select>';
}
/* 5.19.2: under a recipe line in grams: the batch weight and what the grams come to, or why it cannot be weighed */
function subWeighNote(i) {
  const s = recipeById(+i.rec), w = SUB.batchWeight(s);
  if (!s) return '<span class="subw"></span>';
  if (!(w.g > 0)) return '<span class="subw sigwarn" title="' + esc(w.missing.join(', ')) + '">batch weight unknown: no amounts in g, kg, ml or l</span>';
  return '<span class="subw muted"' + (w.missing.length ? ' title="Not weighed: ' + esc(w.missing.join(', ')) + '"' : '') + '>= ' + (i.amount ? fmtNum(i.amount / w.g, 3) : '0') + ' batch of ' + fmtNum(w.g) + ' g' + (w.missing.length ? ' <span class="sigwarn">(' + w.missing.length + ' line' + (w.missing.length === 1 ? '' : 's') + ' not weighed)</span>' : '') + '</span>';
}
function drawRows() {
  const d = V.draft, tb = $('#e-rows');
  tb.innerHTML = d.ingredients.map((i, n) => `<tr data-n="${n}" class="${i._flag ? 'flag' : ''}">
    <td class="mv">${i._flag ? '<span class="flagi" title="' + esc(i._flag) + ' (click to dismiss)">⚠</span>' : ''}${AIF.mark(i.ai, ' Click to confirm it.')}<button class="mvb" data-act="up" title="Move up">▲</button><button class="mvb" data-act="down" title="Move down">▼</button></td>
    <td><input data-k="grp" list="dl-grp" value="${esc(i.grp)}" style="min-width:110px"></td>
    ${SUB.isSub(i) ? `<td><span class="subname" title="A recipe used as an ingredient">↳ ${esc((recipeById(i.rec) || {}).name || i.name)}</span>${recipeById(i.rec) ? '' : ' <span class="sigwarn">recipe deleted</span>'}</td>
    <td><input data-k="amount" inputmode="decimal" value="${i.amount == null ? '' : esc(i.amount)}" style="width:86px" title="${i.unit === 'g' ? 'Grams of that recipe, made up' : 'Batches of that recipe'}, for this dish as written"></td>
    <td><select data-k="subunit" title="Batches, or grams of the made-up recipe"><option value="batch"${i.unit === 'g' ? '' : ' selected'}>batch</option><option value="g"${i.unit === 'g' ? ' selected' : ''}>g</option></select>
      ${i.unit === 'g' ? subWeighNote(i) : `<label class="chk" style="display:inline-flex;gap:4px;align-items:center" title="Work out the batches from the servings instead"><input type="checkbox" data-k="follow" style="width:auto"${i.follow ? ' checked' : ''}> follow servings</label>`}</td>` :
    `<td><input data-k="name" class="${unknownIng(i) ? 'unkin' : ''}" value="${esc(i.name)}" style="min-width:170px"><span class="unkw">${unkChip(i)}</span><span class="upfw">${upfBadge(i.name)}</span></td>
    <td><input data-k="amount" inputmode="decimal" value="${i.amount == null ? '' : esc(i.amount)}" style="width:86px"></td>
    <td>${unitSelect(i.unit)}</td>`}
    ${(d.collection || 'sausage') === 'sausage' ? `<td><select data-k="kind">${KINDS.map(k => `<option value="${k[0]}" ${i.kind === k[0] ? 'selected' : ''}>${k[1]}</option>`).join('')}</select></td>
    <td><input data-k="salt_frac" inputmode="decimal" placeholder="% salt" value="${i.salt_frac == null ? '' : esc(Math.round(i.salt_frac * 10000) / 100)}" style="width:70px" ${i.kind === 'saltmix' ? '' : 'disabled'}></td>` : `<td><input data-k="salt_frac" inputmode="decimal" placeholder="typical" title="Leave blank to use the typical salt content from Settings" value="${i.salt_frac == null ? '' : esc(Math.round(i.salt_frac * 10000) / 100)}" style="width:70px"></td>`}
    <td><input data-k="fat_frac" inputmode="decimal" placeholder="typical" title="Leave blank to use the typical fat content from Settings" value="${i.fat_frac == null ? '' : esc(Math.round(i.fat_frac * 10000) / 100)}" style="width:70px"></td>
    <td><input data-k="note" value="${esc(i.note)}" style="min-width:150px"></td>
    <td><button class="mvb" data-act="del" title="Remove this line">✕</button></td></tr>`).join('');
  tb.oninput = tb.onchange = e => {
    const el = e.target, tr = el.closest('tr'); if (!tr || !el.dataset.k) return;
    const i = d.ingredients[+tr.dataset.n], k = el.dataset.k; let v = el.value;
    if (k === 'unit' && v === '__other') {
      if (e.type !== 'change') return;
      const t = prompt('Unit (for example tbsp, sprig, tin):', ''); const nv = t == null ? i.unit : String(t).trim();
      el.outerHTML = unitSelect(nv); v = nv;
    }
    dirty = true;
    if (k === 'follow') { i.follow = el.checked; return; }
    if (k === 'subunit') {   // 5.19.2: switch a recipe line between batches and grams, keeping the same quantity
      const w = SUB.batchWeight(recipeById(+i.rec)).g;
      if (el.value === 'g' && i.unit !== 'g') { i.amount = w > 0 && i.amount != null ? Math.round(i.amount * w * 10) / 10 : null; i.unit = 'g'; i.follow = false; }
      else if (el.value === 'batch' && i.unit === 'g') { i.amount = w > 0 && i.amount != null ? Math.round(i.amount / w * 10000) / 10000 : 1; i.unit = 'batch'; }
      drawRows(); return;
    }
    if (k === 'amount' && i.unit === 'g' && SUB.isSub(i)) queueMicrotask(() => { const x = $('.subw', tr); if (x) x.outerHTML = subWeighNote(i); });
    queueMicrotask(() => { const w2 = $('.unkw', tr), ni = $('input[data-k=name]', tr); if (w2) w2.innerHTML = unkChip(i); if (ni) ni.classList.toggle('unkin', unknownIng(i)); unkNote(); });
    if (i._flag) { delete i._flag; tr.classList.remove('flag'); const fi = $('.flagi', tr); if (fi) fi.remove(); }
    if ((k === 'amount' || k === 'unit') && i.ai) { delete i.ai; const am = $('.aimk', tr); if (am) am.remove(); }
    if (k === 'amount' || k === 'name' || k === 'kind') queueMicrotask(paintGaps);
    if (k === 'amount') { const x = parseFloat(String(v).replace(',', '.')); i.amount = v.trim() === '' || isNaN(x) ? null : x; }
    else if (k === 'fat_frac') { const x = parseFloat(String(v).replace(',', '.')); i.fat_frac = v.trim() === '' || isNaN(x) ? null : Math.min(Math.max(x, 0), 100) / 100; }
    else if (k === 'salt_frac') { const x = parseFloat(String(v).replace(',', '.')); i.salt_frac = v.trim() === '' || isNaN(x) ? null : x / 100; if ((d.collection || 'sausage') !== 'sausage') i.kind = i.salt_frac == null ? 'other' : 'saltmix'; }
    else if (k === 'kind') { i.kind = v; const sf = $('input[data-k=salt_frac]', tr); if (!sf) return; sf.disabled = v !== 'saltmix'; if (v !== 'saltmix') { sf.value = ''; i.salt_frac = null; } }
    else { if (k === 'name' && i.name === d.ref) d.ref = v; i[k] = v; if (k === 'name') { const w = $('.upfw', tr); if (w) w.innerHTML = upfBadge(v); } }
    if (e.type === 'change' && (k === 'name' || k === 'kind')) refreshRef();
  };
  tb.onclick = e => {
    const uk = e.target.closest('.unk'); if (uk) { addNormDialog(uk.dataset.unk, () => { drawRows(); }); return; }
    const fl = e.target.closest('.flagi'); if (fl) { delete d.ingredients[+fl.closest('tr').dataset.n]._flag; drawRows(); return; }
    const am = e.target.closest('.aimk'); if (am) { delete d.ingredients[+am.closest('tr').dataset.n].ai; dirty = true; drawRows(); return; }
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const n = +b.closest('tr').dataset.n, a = b.dataset.act; dirty = true;
    const y0 = (a === 'up' || a === 'down') ? b.getBoundingClientRect().top : null;   // 5.19.3: where the clicked arrow was on screen
    V.mv = (a === 'up' || a === 'down') ? d.ingredients[n] : null;   // the line stays highlighted while it moves
    if (a === 'del') d.ingredients.splice(n, 1);
    if (a === 'up' && n > 0) [d.ingredients[n - 1], d.ingredients[n]] = [d.ingredients[n], d.ingredients[n - 1]];
    if (a === 'down' && n < d.ingredients.length - 1) [d.ingredients[n + 1], d.ingredients[n]] = [d.ingredients[n], d.ingredients[n + 1]];
    drawRows(); refreshRef();
    if (a === 'up' || a === 'down') { const tr = $('#e-rows tr.mvsel'); if (tr) { const fb = $('button[data-act="' + a + '"]', tr); if (fb) { fb.focus({ preventScroll: true }); keepUnder(fb, y0); } } }   // 5.19.3: the arrow follows the line, so the next click moves it again
  };
  unkNote(); mvBar();
}
/* 5.19.3: scroll so the moved line's arrow is back where the clicked one was (under the pointer or finger).
   The list box (.tscroll) takes the scroll first, then the page; at the very top or bottom it does what it can. */
function keepUnder(el, y0) {
  if (y0 == null) return;
  let dy = el.getBoundingClientRect().top - y0;
  for (let p = el.parentElement; p && Math.abs(dy) >= 1; p = p.parentElement) {
    const cs = getComputedStyle(p); if (!/(auto|scroll)/.test(cs.overflowY) || p.scrollHeight <= p.clientHeight) continue;
    const before = p.scrollTop; p.scrollTop = before + dy; dy -= p.scrollTop - before;
  }
  if (Math.abs(dy) >= 1) { const before = window.scrollY; window.scrollBy(0, dy); dy -= window.scrollY - before; }
}
/* 5.9.0: no move bar. The moved line stays highlighted and keeps the focus on the arrow you clicked, so you click it again
   (or press Enter / Space, or Alt+Up / Alt+Down) until the line is where you want it. */
function mvBar() {
  const d = V.draft, tb = $('#e-rows'); if (!d || !tb) return;
  const ix = V.mv ? d.ingredients.indexOf(V.mv) : -1;
  Array.from(tb.rows).forEach((tr, k) => tr.classList.toggle('mvsel', k === ix)); if (ix < 0) V.mv = null;
}
function mvBarOld() {
  const d = V.draft, tb = $('#e-rows'); if (!d || !tb) return;
  let bar = $('#mv-bar'); const ix = V.mv ? d.ingredients.indexOf(V.mv) : -1;
  if (ix < 0) { V.mv = null; if (bar) bar.remove(); return; }
  if (!bar) {
    bar = document.createElement('div'); bar.id = 'mv-bar'; bar.className = 'mvbar';
    bar.innerHTML = '<span id="mv-txt"></span><button type="button" class="btn small" data-mv="up">▲ Up</button><button type="button" class="btn small" data-mv="down">▼ Down</button><button type="button" class="btn small" data-mv="done">Done</button>';
    const wrap = tb.closest('table').parentNode; wrap.parentNode.insertBefore(bar, wrap);
    bar.onclick = e => {
      const b = e.target.closest('[data-mv]'); if (!b || b.disabled) return;
      const dd = V.draft, k = dd.ingredients.indexOf(V.mv); if (k < 0) return;
      if (b.dataset.mv === 'done') { V.mv = null; drawRows(); return; }
      const j = b.dataset.mv === 'up' ? k - 1 : k + 1; if (j < 0 || j >= dd.ingredients.length) return;
      [dd.ingredients[k], dd.ingredients[j]] = [dd.ingredients[j], dd.ingredients[k]]; dirty = true; drawRows(); refreshRef();
      const tr = $('#e-rows tr.mvsel'); if (tr && tr.scrollIntoView) tr.scrollIntoView({ block: 'nearest' });
    };
  }
  $('#mv-txt', bar).innerHTML = 'Moving <b>' + esc(V.mv.name || 'this line') + '</b> (line ' + (ix + 1) + ' of ' + d.ingredients.length + ')';
  $('[data-mv=up]', bar).disabled = ix === 0; $('[data-mv=down]', bar).disabled = ix === d.ingredients.length - 1;
  Array.from(tb.rows).forEach((tr, k) => tr.classList.toggle('mvsel', k === ix));
}
document.addEventListener('keydown', e => {   // Alt+Up / Alt+Down move the selected line
  if (!V.mv || !e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  const b = $('#e-rows tr.mvsel button[data-act="' + (e.key === 'ArrowUp' ? 'up' : 'down') + '"]'); if (b) { e.preventDefault(); b.click(); }
});
/* the gaps line in the editor (5.8.0): what is missing, the AI fill-in button, and any curing agent over its limit */
function paintGaps() {
  const box = $('#ai-gaps'), d = V.draft; if (!box || !d) return;
  const gaps = AIF.gapsRecipe(d), cc = AIF.cureCheck(d), key = AIR.hasKey();
  let h = '';
  if (cc.problems.length) h += cc.problems.map(p => '<p class="sigwarn"><b>⚠ ' + esc(p) + '</b></p>').join('');
  else if (cc.limits) h += '<p class="help">Cure limits: Cure #1/#2 up to ' + fmtNum(cc.limits.cure, 2) + ' g, saltpetre up to ' + fmtNum(cc.limits.kno3, 2) + ' g (for ' + fmtNum(cc.limits.base) + ' g ' + (cc.limits.per.includes('meat') ? 'meat' : 'water') + '). Now: ' + fmtNum(cc.limits.cureNow, 2) + ' g and ' + fmtNum(cc.limits.kno3Now, 2) + ' g.</p>';
  const nai = d.ingredients.filter(i => i.ai).length;
  if (nai) h += '<p class="row-inline"><span>✦ ' + plural(nai, 'ingredient amount') + ' filled in by the AI and not yet checked.</span><button class="btn small" id="ai-accept" type="button">✦ Accept all AI amounts</button></p>';
  if (gaps.length) h += '<p class="row-inline"><span><b>Gaps:</b> ' + esc(gaps.map(g => g.t).join(', ')) + '.</span>' + (key ? '<button class="btn small" id="ai-fill" type="button">✦ AI fill in…</button>' : '<span class="help">(an API key in Settings lets the AI fill these in)</span>') + '</p>';
  box.innerHTML = h; box.hidden = !h;
  const b = $('#ai-fill'); if (b) b.onclick = () => AIF.go(() => AIF.fillRecipe(d), () => { renderEditor(); });
  const ac = $('#ai-accept'); if (ac) ac.onclick = () => {   // the ✦ goes; the note keeps a record that the amount came from the AI
    const on = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    d.ingredients.forEach(i => { if (!i.ai) return; i.note = (i.note ? i.note + '; ' : '') + 'AI amount, accepted ' + on; delete i.ai; });
    dirty = true; drawRows(); paintGaps(); toast('Accepted. Each line\u2019s note says the amount came from the AI. Save to keep it.');
  };
}
function unkNote() {
  const tb = $('#e-rows'); if (!tb || !V.draft) return;
  const names = V.draft.ingredients.filter(unknownIng).map(i => '“' + i.name + '”');
  let p = $('#unk-note'); if (!p) { p = document.createElement('p'); p.id = 'unk-note'; p.className = 'help'; const t = tb.closest('table'); (t.parentNode.matches('div') ? t.parentNode : t).insertAdjacentElement('afterend', p); }
  p.style.display = names.length ? '' : 'none';
  p.innerHTML = names.length ? '<b>Not in your Ingredient norms:</b> ' + esc(names.join(', ')) + '. Their salt and fat count as 0 until you add them: click the ＋ beside the name.' : '';
}
async function submitDraft() {
  const d = V.draft;
  if (!d.name.trim()) { toast('Give the recipe a name first', true); $('#e-name').focus(); return; }
  if (V.imp && V.imp.token && V.imp.keep && !d.source) {
    try { d.source = (await api('POST', '/api/import/keep', { token: V.imp.token })).source; } catch (e) { toast('The original file was not copied: ' + e.message, true); }
  }
  const body = Object.assign({}, d, { ingredients: d.ingredients.filter(i => i.name.trim() || i.amount != null).map(i => { const c = Object.assign({}, i); delete c._flag; return c; }) });
  const conv = (S.settings.conv_import !== false && body.collection === 'other') ? convertIngredients(body.ingredients, true) : [];   // typed or imported: grams and ml, the original goes in the note
  try {
    const out = d.id ? await api('PUT', '/api/recipes/' + d.id, body) : await api('POST', '/api/recipes', body);
    if (!d.id && V.bulkOpen) { const k = V.bulkOpen; V.bulkOpen = null; dirty = false; V.imp = null; V.draft = null; await BULK.saved(k, out); return; }   // 5.18.0
    if (!d.id && V.impQ) { await load(); dirty = false; V.imp = null; toast('Saved “' + out.name + '”'); if (importNext(out)) return; }
    await load(); dirty = false; V.imp = null; V.page = 'recipe'; V.id = out.id; V.edit = false; V.draft = null; delete scaleState[out.id]; V.coll = out.collection || V.coll; if (V.returnTo) { V.stab = V.returnTo; V.returnTo = null; V.page = 'settings'; } render(); toast(conv.length ? 'Saved. ' + plural(conv.length, 'amount') + ' converted to g or ml (the originals are in the notes)' : 'Saved');
  } catch (e) { toast(e.message, true); }
}

