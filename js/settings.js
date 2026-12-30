'use strict';
/* ====================== settings ====================== */
function renderSettings() {
  const tg = targets(), un = clone(units()), info = S.info, m = $('#main');
  Object.keys(CONV_WEIGHT).forEach(k => { if (un[k] == null) un[k] = CONV_WEIGHT[k]; });   // rows from the built-in table that the saved one lacks
  m.innerHTML = `<div class="rhead"><h1>Settings</h1></div>
  <div class="stabs"><button class="btn" data-stb="org">Organisation</button><button class="btn" data-stb="salt">Salt &amp; Fat</button><button class="btn" data-stb="unk">Unrecognised<span id="unk-count"></span></button><button class="btn" data-stb="flags">Ingredient flags</button><button class="btn" data-stb="meas">Conversions</button><button class="btn" data-stb="data">Drive &amp; data</button><button class="btn" data-stb="ai">AI &amp; Library</button><button class="btn" data-stb="kitchen">Kitchen</button><button class="btn primary" id="st-save" style="margin-left:auto">Save settings</button></div>
  <div class="stab" data-st="org">
  <div class="card"><h2>New recipes</h2><p class="help">When you save a new recipe, typed or imported, a short wizard walks through each ingredient the app does not know yet and asks for its salt %, fat %, weight and a note. This setting is kept per device.</p><label style="display:flex;align-items:center;gap:8px;text-transform:none;font-weight:400"><input type="checkbox" id="wiz-on" style="width:auto" ${wizOn() ? "checked" : ""}> Ask about new ingredients when I save a new recipe</label></div>
  <div class="card"><h2>Text size</h2><p class="help">Makes the text bigger or smaller on this device only (the tablet and the PC each keep their own choice). Printing always uses the normal size.</p><div class="row-inline" id="ts-row">${TEXT_SIZES.map(t => `<label class="btn ${textSizeKey() === t[0] ? 'on' : ''}" style="cursor:pointer"><input type="radio" name="tsz" value="${t[0]}" ${textSizeKey() === t[0] ? 'checked' : ''} hidden> ${t[1]}</label>`).join('')}</div></div>
  <div class="card" id="tabs-card"></div>
  <div class="card" id="cats-card"></div>
  <div class="card" id="mains-card"></div>
  </div><div class="stab" data-st="salt">
  <div class="card"><h2>Salt targets (% of meat + fat)</h2>
    <div class="form-grid" style="max-width:640px">
      <label class="f">Fresh sausage: from<input id="t-f0" type="number" step="0.05" value="${tg.fresh[0]}"></label>
      <label class="f">Fresh sausage: to<input id="t-f1" type="number" step="0.05" value="${tg.fresh[1]}"></label>
      <label class="f">Cured / smoked: from<input id="t-c0" type="number" step="0.05" value="${tg.cured[0]}"></label>
      <label class="f">Cured / smoked: to<input id="t-c1" type="number" step="0.05" value="${tg.cured[1]}"></label>
      <label class="f">Dry-fermented: from<input id="t-d0" type="number" step="0.05" value="${tg.dry[0]}"></label>
      <label class="f">Dry-fermented: to<input id="t-d1" type="number" step="0.05" value="${tg.dry[1]}"></label>
    </div></div>
  <div class="card"><h2>Salt targets for the other tabs (g of salt per 100 g of food)</h2>
    <p class="help">Used for the salt analysis on every tab except Sausage. The defaults follow UK traffic-light food labelling: <b>low</b> is 0.3 g or less per 100 g, <b>high</b> is more than 1.5 g per 100 g, and anything between is medium. Give a tab its own limits if its food is naturally salty (cheese, brines, seasoning mixes); leave a box empty to use the default.</p>
    <div class="form-grid" style="max-width:640px"><label class="f">Low up to<input id="o-low" type="number" step="0.05" value="${otherTargets('__').low}"></label><label class="f">High above<input id="o-high" type="number" step="0.05" value="${otherTargets('__').high}"></label></div>
    <table class="edit" style="max-width:560px;margin-top:10px"><thead><tr><th>Tab</th><th>Low up to</th><th>High above</th></tr></thead><tbody>${tabList().filter(t => t.id !== 'sausage').map(t => { const o = ((S.settings.salt_targets_other || {}).tabs || {})[t.id] || []; return `<tr><td>${esc((t.emoji ? t.emoji + ' ' : '') + t.label)}</td><td><input class="o-tl" data-tab="${esc(t.id)}" type="number" step="0.05" value="${o[0] == null ? '' : o[0]}" placeholder="default" style="width:90px"></td><td><input class="o-th" data-tab="${esc(t.id)}" type="number" step="0.05" value="${o[1] == null ? '' : o[1]}" placeholder="default" style="width:90px"></td></tr>`; }).join('')}</tbody></table></div>
  <div class="card"><h2>Fat targets (g of fat per 100 g of food)</h2>
    <p class="help">Used for the fat analysis on every tab, including Sausage. The defaults follow UK traffic-light labelling: <b>low</b> is 3 g or less per 100 g, <b>high</b> is more than 17.5 g. Give a tab its own limits if its food is naturally fatty (sausages, pâtés, cheese); leave a box empty to use the default.</p>
    <div class="form-grid" style="max-width:640px"><label class="f">Low up to<input id="f-low" type="number" step="0.5" value="${fatTargets('__').low}"></label><label class="f">High above<input id="f-high" type="number" step="0.5" value="${fatTargets('__').high}"></label></div>
    <table class="edit" style="max-width:560px;margin-top:10px"><thead><tr><th>Tab</th><th>Low up to</th><th>High above</th></tr></thead><tbody>${tabList().map(t => { const o = ((S.settings.fat_targets || {}).tabs || {})[t.id] || []; return `<tr><td>${esc((t.emoji ? t.emoji + ' ' : '') + t.label)}</td><td><input class="f-tl" data-tab="${esc(t.id)}" type="number" step="0.5" value="${o[0] == null ? '' : o[0]}" placeholder="default" style="width:90px"></td><td><input class="f-th" data-tab="${esc(t.id)}" type="number" step="0.5" value="${o[1] == null ? '' : o[1]}" placeholder="default" style="width:90px"></td></tr>`; }).join('')}</tbody></table></div>
  <div class="card"><h2>Meat words (Sausage &amp; bacon tab)</h2>
    <p class="help">When you import a recipe on the Sausage &amp; bacon tab, an ingredient is typed as meat if its name contains one of these words (and it is weighed in g or kg). Built in: pork, beef, lamb, mutton, venison, veal, chicken, turkey, duck, goose, boar, neck, shoulder, belly, loin, rump, chuck, brisket, mince, gammon, bacon, back fat, lard, liver, offal, trotters, jowl, cheeks, tongue, ham, leg, topside, silverside, game, rabbit, sausage, kielbasa, chorizo, salami, pancetta, lardons, prosciutto. Add your own below, separated by commas.</p>
    <textarea id="mw-extra" rows="2" style="max-width:640px" placeholder="for example: kangaroo, wild boar, mortadella">${esc(S.settings.meat_words_extra || '')}</textarea></div>
  <div class="card"><h2>Ingredient norms (for the salt and fat analysis)</h2>
    <p class="help">Typical salt and fat content (% by weight), the weight of one item (g), and the salt % to use when the ingredient is a made-up liquid (for example a stock cube dissolved in water), matched on the words in an ingredient's name; the longest match wins. They are everyday approximations: replace any of them with the figures from your own packs. An ingredient with a Salt % or Fat % typed in the recipe editor ignores this table.</p>
    <div style="max-height:62vh;overflow:auto;border:1px solid var(--line);border-radius:8px;max-width:860px"><table class="edit" id="n-grid" style="margin:0"></table></div>
    <p><button class="btn small" id="n-add">＋ Add row</button> <button class="btn small" id="n-reset">Reset to the built-in list</button></p></div>
  </div><div class="stab" data-st="unk">
  <div class="card"><h2>Ingredients not in the list</h2><div id="unk-list"></div></div>
  <div class="card"><h2>Rows left at 0 salt and 0 fat</h2><div id="zero-list"></div></div>
  </div><div class="stab" data-st="flags">
  <div class="card"><h2>Ingredient flags (additives and ultra-processed markers)</h2>
    <p class="help">Recipes are checked for these words in the ingredient names. A match shows a flag next to the ingredient and an “Additives” line at the top of the recipe, with the notes and workarounds below. Words are separated by commas and matched at the start of a word, in any language you add. Switch a row off to stop flagging it. “Curing (safety)” rows are shown but not counted.</p>
    <div style="max-height:460px;overflow:auto;border:1px solid var(--line);border-radius:8px"><table class="edit" id="fl-grid" style="margin:0"></table></div>
    <p><button class="btn small" id="fl-add">＋ Add row</button> <button class="btn small" id="fl-reset">Reset to the built-in list</button></p></div>
  </div><div class="stab" data-st="meas">
  <div class="card"><h2>Convert recipes to grams and millilitres</h2>
    <p class="help">Solids become grams and liquids millilitres (litres from 1000 ml). Ounces, pounds, cups, spoons, pints and sticks of butter are converted with the tables below, and the original amount is kept in the ingredient\u2019s note (for example \u201Cwas 1\u00BD cups\u201D). Things counted without a unit (4 carrots, 2 cucumbers) are left alone, and so are tins, cloves, bunches and the like. Only the <b>Other recipes</b> tab is converted.</p>
    <label style="display:flex;align-items:center;gap:8px;text-transform:none;font-weight:400"><input type="checkbox" id="cv-import" style="width:auto" ${S.settings.conv_import === false ? '' : 'checked'}> Convert recipes in Other recipes automatically when I save or import them</label>
    <label style="display:flex;align-items:center;gap:8px;text-transform:none;font-weight:400"><input type="checkbox" id="cv-round" style="width:auto" ${S.settings.conv_round === false ? '' : 'checked'}> Round converted amounts to tidy figures (a cup of flour is 125 g, not 123.4 g)</label>
    <p><button class="btn primary" id="cv-all">Convert all recipes in Other recipes\u2026</button> <button class="btn" id="cv-reset">Reset the volumes, ingredient rows and liquid words to the built-in lists</button></p></div>
  <div class="card"><h2>Weights: grams in one unit (solids)</h2><p class="help">The general figure for a solid. It is also used to turn oz, lb, tsp and so on into grams for the salt check and the totals. A cup or spoon of an ingredient that has its own row further down uses that row instead.</p>
    <table class="edit" id="u-grid" style="max-width:420px"></table>
    <p><button class="btn small" id="u-add">\uFF0B Add unit</button></p></div>
  <div class="card"><h2>Volumes: millilitres in one unit (liquids)</h2>
    <p class="help">Pints, quarts and gallons here are the UK sizes (568, 1136 and 4546 ml). American recipes use smaller ones (473, 946 and 3785 ml), so change these rows if that is what you cook from.</p>
    <table class="edit" id="cv-vol" style="max-width:420px"></table>
    <p><button class="btn small" id="cv-vol-add">\uFF0B Add unit</button></p></div>
  <div class="card"><h2>Cups, spoons and sticks of particular ingredients (grams)</h2>
    <p class="help">A cup of flour is nothing like a cup of sugar, so these rows give the weight of a teaspoon, a tablespoon, a cup or a stick of one ingredient. Put several words in a row, separated by commas, and the row is used when the ingredient\u2019s name contains any of them (the longest match wins). Leave a box empty to use the general figure above.</p>
    <table class="edit" id="cv-dens"></table>
    <p><button class="btn small" id="cv-dens-add">\uFF0B Add row</button></p></div>
  <div class="card"><h2>Words that mean a liquid</h2>
    <p class="help">An ingredient whose name contains one of these words is converted to millilitres, not grams. Separate the words with commas. Names that contain powder, cube, paste, cheese or similar words are always treated as solids.</p>
    <textarea id="cv-liq" rows="4" style="width:100%;max-width:640px">${esc(convLiquidWords())}</textarea></div>
  <div class="card"><h2>Units: weight of one counting unit (g)</h2><p class="help">Used when an amount is given as a count, such as each, clove or slice. These are left as they are by the conversion.</p>
    <table class="edit" id="cu-grid" style="max-width:420px"></table><p><button class="btn small" id="cu-add">\uFF0B Add unit</button></p></div>
  </div><div class="stab" data-st="ai">${Library.settingsHtml()}</div><div class="stab" data-st="kitchen">${DP.settingsHtml()}</div><div class="stab" data-st="data">
  <div class="card"><h2>Google Drive and your data</h2>
    <p>Your recipes, notes and tables are kept as small files in your Google Drive, in the folder <b>Recipe Book Data</b> (sub-folders <code>recipes</code>, <code>notes</code>, <code>reference</code>, plus <code>files</code> for documents added by Import). This page and the tablet read the same folder, so a change on one shows on the other the next time it syncs. Google Drive keeps earlier versions of every file for 30 days.</p>
    <p class="muted">Sync now: <b id="sync-now-state"></b></p>
    <div class="row-inline" style="margin-bottom:10px"><button class="btn primary" id="d-sync">Sync now</button><button class="btn" id="d-status">Drive status…</button>
      <button class="btn" id="d-signin">Sign in again</button></div>
    <div class="row-inline"><button class="btn" id="d-export">Export everything (.json)</button>
      <label class="btn">Import…<input type="file" id="d-import" accept=".json,application/json" hidden></label></div>
    <p class="help">Import replaces everything with the contents of an export file (from this version or from Recipe Book 2.x on Windows). Export first if you want a copy of what is here now.</p></div>
  <div class="card"><h2>Open file links</h2>
    <p class="help">A recipe whose source is linked <b>by ID</b> opens its file directly, however the file is renamed or moved. Anything still linked by name is searched for in your Drive (the first time, Google asks you to allow Recipe Book to read your Drive files), and Check source files turns those into ID links in one tap. Files added through Import are kept in <code>Recipe Book Data/files</code> and open directly.</p>
    <p class="help">The app also keeps two lists in <code>Recipe Book Data</code>: <code>catalogue.csv</code> (every recipe and note with its source file, updated after each save) and <code>originals.csv</code> (every file in <code>files</code>, its folder and which recipes use it; updated by Check source files and the button below).</p>
    <div class="row-inline"><button class="btn" id="d-allow">Allow access to my Drive files</button><button class="btn" id="d-check">Check source files</button><button class="btn" id="d-cat">Update catalogue now</button><button class="btn" id="d-scan">Show what the app sees in Recipe Book Data</button></div></div>
  <div class="card"><h2>Trash</h2>${S.trash.length ? '<table>' + S.trash.map(t => '<tr><td>' + esc(t.name) + '</td><td class="muted">' + esc(t.category) + '</td><td class="muted">' + esc(t.updated_at) + '</td><td><button class="btn small" data-un="' + t.id + '">Restore</button> <button class="btn small danger" data-pg="' + t.id + '">Delete forever</button></td></tr>').join('') + '</table>' : '<p class="muted">Empty.</p>'}</div>
  <p class="muted">Recipe Book ${esc(info.version)}</p></div>`;
  const stShow = n => { V.stab = n; $$('.stab').forEach(d => { d.hidden = d.dataset.st !== n; }); $$('[data-stb]').forEach(b => b.classList.toggle('on', b.dataset.stb === n)); $('#st-save').hidden = n === 'data' || n === 'org' || n === 'unk' || n === 'ai' || n === 'kitchen'; if (n === 'ai') Library.bindSettings(); if (n === 'kitchen') DP.bindSettings(); };
  $$('[data-stb]').forEach(b => { b.onclick = () => stShow(b.dataset.stb); }); stShow(V.stab || 'org');
  const ug = () => { $('#u-grid').innerHTML = '<thead><tr><th>Unit</th><th>Grams each</th><th></th></tr></thead><tbody>' + Object.keys(un).map(k => `<tr><td><input data-uk="${esc(k)}" value="${esc(k)}"></td><td><input data-uv="${esc(k)}" inputmode="decimal" value="${esc(un[k])}"></td><td><button class="mvb" data-ud="${esc(k)}">✕</button></td></tr>`).join('') + '</tbody>'; };
  ug();
  $('#u-grid').onchange = e => {
    const el = e.target;
    if (el.dataset.uv != null) { const x = parseFloat(String(el.value).replace(',', '.')); if (!isNaN(x)) un[el.dataset.uv] = x; }
    if (el.dataset.uk != null) { const old = el.dataset.uk, nw = el.value.trim().toLowerCase(); if (nw && nw !== old) { un[nw] = un[old]; delete un[old]; } ug(); }
  };
  $('#u-grid').onclick = e => { const b = e.target.closest('[data-ud]'); if (b) { delete un[b.dataset.ud]; ug(); } };
  $('#u-add').onclick = () => { un['unit' + (Object.keys(un).length + 1)] = 1; ug(); };
  let cvVol = clone(convVol()), cvDens = clone(convDensRows());
  const vg = () => { $('#cv-vol').innerHTML = '<thead><tr><th>Unit</th><th>ml in one unit</th><th></th></tr></thead><tbody>' + Object.keys(cvVol).map(k => `<tr><td><input data-vk="${esc(k)}" value="${esc(k)}"></td><td><input data-vv="${esc(k)}" inputmode="decimal" value="${esc(cvVol[k])}"></td><td><button class="mvb" data-vd="${esc(k)}">\u2715</button></td></tr>`).join('') + '</tbody>'; };
  const dg = () => { $('#cv-dens').innerHTML = '<thead><tr><th>Words in the name</th><th>g / tsp</th><th>g / tbsp</th><th>g / cup</th><th>g / stick</th><th></th></tr></thead><tbody>' + cvDens.map((r, k) => `<tr><td><textarea data-dk="${k}" data-df="match" rows="2" style="width:300px">${esc(r.match)}</textarea></td>` + ['tsp', 'tbsp', 'cup', 'stick'].map(f => `<td><input data-dk="${k}" data-df="${f}" inputmode="decimal" style="width:62px" value="${r[f] == null ? '' : esc(r[f])}"></td>`).join('') + `<td><button class="mvb" data-dd="${k}">\u2715</button></td></tr>`).join('') + '</tbody>'; };
  vg(); dg();
  $('#cv-vol').onchange = e => {
    const el = e.target;
    if (el.dataset.vv != null) { const x = parseFloat(String(el.value).replace(',', '.')); if (!isNaN(x)) cvVol[el.dataset.vv] = x; }
    if (el.dataset.vk != null) { const old = el.dataset.vk, nw = el.value.trim().toLowerCase(); if (nw && nw !== old) { cvVol[nw] = cvVol[old]; delete cvVol[old]; } vg(); }
  };
  $('#cv-vol').onclick = e => { const b = e.target.closest('[data-vd]'); if (b) { delete cvVol[b.dataset.vd]; vg(); } };
  $('#cv-vol-add').onclick = () => { cvVol['unit' + (Object.keys(cvVol).length + 1)] = 1; vg(); };
  $('#cv-dens').onchange = e => {
    const el = e.target, k = +el.dataset.dk, f = el.dataset.df; if (isNaN(k) || !cvDens[k]) return;
    if (f === 'match') cvDens[k].match = el.value.trim();
    else { const x = parseFloat(String(el.value).replace(',', '.')); cvDens[k][f] = (el.value.trim() === '' || isNaN(x)) ? null : x; }
  };
  $('#cv-dens').onclick = e => { const b = e.target.closest('[data-dd]'); if (b) { cvDens.splice(+b.dataset.dd, 1); dg(); } };
  $('#cv-dens-add').onclick = () => { cvDens.unshift({ match: '', tsp: null, tbsp: null, cup: null, stick: null }); dg(); };
  $('#cv-reset').onclick = async () => { if (!await confirmBox('<h3>Reset the conversion lists?</h3><p>The volumes, the ingredient rows and the liquid words go back to the built-in lists when you press Save settings. The weights table above is not touched.</p>', 'Reset', true)) return; cvVol = clone(CONV_VOL); cvDens = convDefaultDensity(); $('#cv-liq').value = CONV_LIQUIDS; vg(); dg(); };
  const convPatch = () => ({ conv_vol: cvVol, conv_density: cvDens.filter(r => String(r.match || '').trim()), conv_liquids: $('#cv-liq').value.trim(), conv_round: $('#cv-round').checked, conv_import: $('#cv-import').checked });
  $('#cv-all').onclick = async () => {   // the tables on screen are saved first, so the preview uses them
    try { await api('PUT', '/api/settings', Object.assign({ units: un }, convPatch())); await load(); } catch (e) { toast(e.message, true); return; }
    await convertAllOther();
  };
  let flags = clone(upfList());
  const fg = () => { $('#fl-grid').innerHTML = '<thead><tr><th>On</th><th>Words in the name</th><th>Type</th><th>Why it is flagged</th><th>Workaround</th><th></th></tr></thead><tbody>' + flags.map((x, k) => `<tr><td><input type="checkbox" data-fl="${k}" data-ff="on" ${x.on === false ? '' : 'checked'} style="width:auto"></td><td><textarea data-fl="${k}" data-ff="kw" rows="3" style="width:190px">${esc(x.kw || '')}</textarea></td><td><select data-fl="${k}" data-ff="cat">${Object.keys(UPF_CATS).map(c => `<option value="${c}" ${x.cat === c ? 'selected' : ''}>${esc(UPF_CATS[c])}</option>`).join('')}</select></td><td><textarea data-fl="${k}" data-ff="why" rows="3" style="width:230px">${esc(x.why || '')}</textarea></td><td><textarea data-fl="${k}" data-ff="sub" rows="3" style="width:250px">${esc(x.sub || '')}</textarea></td><td><button class="mvb" data-fd="${k}" title="Remove this row">✕</button></td></tr>`).join('') + '</tbody>'; };
  fg();
  $('#fl-grid').onchange = e => { const el = e.target, k = +el.dataset.fl; if (isNaN(k)) return; const ff = el.dataset.ff; flags[k][ff] = ff === 'on' ? el.checked : el.value; };
  $('#fl-grid').onclick = e => { const b = e.target.closest('[data-fd]'); if (b) { flags.splice(+b.dataset.fd, 1); fg(); } };
  $('#fl-add').onclick = () => { flags.unshift({ cat: 'enhancer', kw: '', why: '', sub: '' }); fg(); };
  $('#fl-reset').onclick = async () => { if (await confirmBox('<h3>Reset the ingredient flags?</h3><p>Your changes to this list are replaced by the built-in list when you press Save settings.</p>', 'Reset', true)) { flags = clone(UPF_DEFAULT); fg(); } };
  let norms = clone(getNorms()), cu = clone(countUnits());
  const ng = () => { const c = (k, f, w) => `<td><input data-n="${k}" data-f="${f}" inputmode="decimal" value="${norms[k][f] == null ? '' : norms[k][f]}" style="width:${w}px"></td>`; $('#n-grid').innerHTML = '<thead><tr><th>Words in the name</th><th>Salt %</th><th>Fat %</th><th>Each (g)</th><th title="Salt % when it is a made-up liquid">Liquid salt %</th><th>Note</th><th></th></tr></thead><tbody>' + norms.map((n, k) => `<tr><td><input data-n="${k}" data-f="match" value="${esc(n.match || '')}" style="width:170px"></td>${c(k, 'salt', 64)}${c(k, 'fat', 64)}${c(k, 'each', 64)}${c(k, 'liquid', 64)}<td><input data-n="${k}" data-f="note" value="${esc(n.note || '')}" style="width:160px" placeholder="where the figures came from"></td><td><button class="x" data-nd="${k}" title="Remove">×</button></td></tr>`).join('') + '</tbody>'; };
  const cg = () => { $('#cu-grid').innerHTML = '<thead><tr><th>Unit</th><th>Grams each</th><th></th></tr></thead><tbody>' + Object.keys(cu).map(k => `<tr><td><input data-ck="${esc(k)}" value="${esc(k)}"></td><td><input data-cv="${esc(k)}" inputmode="decimal" value="${cu[k]}"></td><td><button class="x" data-cd="${esc(k)}" title="Remove">×</button></td></tr>`).join('') + '</tbody>'; };
  ng(); cg();
  $('#n-grid').onchange = e => { const el = e.target, k = +el.dataset.n; if (isNaN(k)) return; const f = el.dataset.f; if (f === 'match') norms[k].match = el.value.trim().toLowerCase(); else if (f === 'note') { const t = el.value.trim(); if (t) norms[k].note = t; else delete norms[k].note; } else { const x = parseFloat(String(el.value).replace(',', '.')); if (el.value.trim() === '' || isNaN(x)) delete norms[k][f]; else norms[k][f] = x; } };
  $('#n-grid').onclick = e => { const b = e.target.closest('[data-nd]'); if (b) { norms.splice(+b.dataset.nd, 1); ng(); } };
  $('#n-add').onclick = () => { norms.unshift({ match: '', salt: null }); ng(); };
  $('#n-reset').onclick = async () => { if (await confirmBox('<h3>Reset the ingredient norms?</h3><p>Your changes to this list and to the counting units are replaced by the built-in values when you press Save settings.</p>', 'Reset', true)) { norms = clone(DEFAULT_NORMS); cu = clone(DEFAULT_COUNT_UNITS); ng(); cg(); } };
  $('#cu-grid').onchange = e => { const el = e.target; if (el.dataset.cv != null) { const x = parseFloat(String(el.value).replace(',', '.')); if (!isNaN(x)) cu[el.dataset.cv] = x; } if (el.dataset.ck != null) { const old = el.dataset.ck, nw = el.value.trim().toLowerCase(); if (nw && nw !== old) { cu[nw] = cu[old]; delete cu[old]; } cg(); } };
  $('#cu-grid').onclick = e => { const b = e.target.closest('[data-cd]'); if (b) { delete cu[b.dataset.cd]; cg(); } };
  $('#cu-add').onclick = () => { cu['unit' + (Object.keys(cu).length + 1)] = 1; cg(); };
  $('#st-save').onclick = async () => {
    const f0 = +$('#t-f0').value, f1 = +$('#t-f1').value, c0 = +$('#t-c0').value, c1 = +$('#t-c1').value, d0 = +$('#t-d0').value, d1 = +$('#t-d1').value;
    if (!(f0 > 0 && f1 >= f0 && c0 > 0 && c1 >= c0 && d0 > 0 && d1 >= d0)) { toast('Each “to” value must be at least its “from” value', true); return; }
    const ol = +$('#o-low').value, oh = +$('#o-high').value; if (!(ol >= 0 && oh >= ol)) { toast('For the other tabs, “High above” must be at least “Low up to”', true); return; }
    const ot = { low: ol, high: oh, tabs: {} };
    $$('.o-tl').forEach(el => { const tab = el.dataset.tab, lo = el.value.trim(), hi = $('.o-th[data-tab="' + tab + '"]').value.trim(); if (lo !== '' || hi !== '') ot.tabs[tab] = [lo === '' ? null : +lo, hi === '' ? null : +hi]; });
    const fl = +$('#f-low').value, fh = +$('#f-high').value; if (!(fl >= 0 && fh >= fl)) { toast('For fat, “High above” must be at least “Low up to”', true); return; }
    const ft = { low: fl, high: fh, tabs: {} };
    $$('.f-tl').forEach(el => { const tab = el.dataset.tab, lo = el.value.trim(), hi = $('.f-th[data-tab="' + tab + '"]').value.trim(); if (lo !== '' || hi !== '') ft.tabs[tab] = [lo === '' ? null : +lo, hi === '' ? null : +hi]; });
    const cleanNorms = norms.filter(n => n.match && (n.salt != null || n.each != null || n.fat != null || n.liquid != null));
    try { await api('PUT', '/api/settings', Object.assign(convPatch(), { salt_targets: { fresh: [f0, f1], cured: [c0, c1], dry: [d0, d1] }, units: un, salt_targets_other: ot, fat_targets: ft, ingredient_norms: cleanNorms, norms_version: NORMS_VERSION, meat_words_extra: $('#mw-extra').value.trim(), count_units: cu, upf_flags: flags.filter(x => String(x.kw || '').trim()) })); await load(); render(); toast('Settings saved'); } catch (e) { toast(e.message, true); }
  };
  drawTabsCard(); drawCatsCard(); { const mc = $('#mains-card'); if (mc) { mc.innerHTML = FB.settingsCard(); FB.bindSettingsCard(mc); } }
  const stNow = () => { const e = $('#sync-now-state'); if (e) e.textContent = ($('#sync') || {}).textContent || ''; }; stNow();
  $('#d-sync').onclick = async () => { await syncNow(); render(); toast('Synced'); };
  $('#d-status').onclick = showDiag;
  $('#d-signin').onclick = async () => { try { await Drive.signIn(); await syncNow(); render(); } catch (e) { toast('Sign-in did not complete: ' + (e.message || e), true); } };
  $('#wiz-on').onchange = e => { try { localStorage.setItem('rc:wiz', e.target.checked ? 'on' : 'off'); } catch (x) {} toast(e.target.checked ? 'The wizard will ask about new ingredients' : 'The wizard is off on this device'); };
  $$('input[name=tsz]').forEach(el => el.onchange = () => { try { localStorage.setItem('rc:ts', el.value); } catch (e) {} applyTextSize(el.value); $$('#ts-row label').forEach(l => l.classList.toggle('on', l.querySelector('input').checked)); toast('Text size: ' + (TEXT_SIZES.find(t => t[0] === el.value) || [])[1]); });
  $('#d-check').onclick = checkSources;
  drawUnkList(); drawZeroList();
  $('#d-cat').onclick = async () => { try { if (!Drive.putRoot) throw new Error('Not available in test mode'); toast('Updating the catalogue…'); await writeCatalogue(true); const r = await writeOriginals(); toast('Catalogue updated: ' + r.files + ' original files listed, ' + r.unused + ' not used by any recipe' + (r.outside ? ', ' + r.outside + ' used from outside the files folder' : '')); } catch (e) { toast(e.message || String(e), true); } };
  $('#d-scan').onclick = showDriveScan;
  $('#d-allow').onclick = async () => { try { if (!Drive.allowRead) throw new Error('Not available in test mode'); await Drive.allowRead(); toast('Allowed'); } catch (e) { toast(e.message || String(e), true); } };
  $('#d-export').onclick = () => {
    const blob = new Blob([JSON.stringify(exportData(), null, 1)], { type: 'application/json' }), a = document.createElement('a');
    const d = new Date(); a.href = URL.createObjectURL(blob); a.download = 'RecipeBook-export-' + d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  $('#d-import').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    if (!(await confirmBox('<h3>Replace everything with this file?</h3><p>All recipes, notes and tables currently in Recipe Book are replaced by the contents of <b>' + esc(f.name) + '</b>. Use Export first if you want a copy of what is here now.</p>', 'Import', true))) { e.target.value = ''; return; }
    try { importAll(JSON.parse(await f.text())); await load(); V.id = null; startView(); render(); toast('Imported ' + S.recipes.length + ' recipes'); } catch (er) { toast(er.message, true); }
  };
  $$('[data-un]').forEach(b => b.onclick = async () => { try { await api('POST', '/api/recipes/' + b.dataset.un + '/undelete'); await load(); render(); toast('Restored'); } catch (e) { toast(e.message, true); } });
  $$('[data-pg]').forEach(b => b.onclick = async () => { if (await confirmBox('<h3>Delete forever?</h3><p>This recipe cannot be recovered afterwards.</p>', 'Delete forever', true)) { await api('DELETE', '/api/recipes/' + b.dataset.pg + '?purge=1'); await load(); render(); } });
}

