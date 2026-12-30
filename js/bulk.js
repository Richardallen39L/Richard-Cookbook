'use strict';
/* 5.18.0 Bulk import. Drop many files (or a folder) from the PC. Each is read as in a single import (this device, plus the AI
   cross-check if chosen), several recipes in one file are split, and every recipe found is compared with the library for
   duplicates. You then tick what to keep and import them from one table. Recipes with a curing agent are opened one by one.
   Readings are kept on this device (IndexedDB), so dropping the same files again carries on without reading them twice. */
const BULK = (function () {
  const EXT = ['.pdf', '.docx', '.txt', '.text', '.md'];
  const B = { files: [], rows: [], skipped: [], run: false, stop: false, done: 0, tok: { in: 0, out: 0 }, view: 'all', keep: true };
  const keyOf = f => (f.webkitRelativePath || f._path || f.name) + '|' + f.size + '|' + f.lastModified;
  const extOf = n => (String(n).match(/\.[^.]+$/) || [''])[0].toLowerCase();
  const okExt = n => EXT.concat(IMG_EXT).includes(extOf(n));

  /* ---------- a small store on this device ---------- */
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => { const q = indexedDB.open('rc-bulk', 1); q.onupgradeneeded = () => q.result.createObjectStore('f', { keyPath: 'key' }); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    return dbp;
  }
  async function dget(k) { try { const d = await db(); return await new Promise(r => { const q = d.transaction('f').objectStore('f').get(k); q.onsuccess = () => r(q.result || null); q.onerror = () => r(null); }); } catch (e) { return null; } }
  async function dput(v) { try { const d = await db(); await new Promise(r => { const t = d.transaction('f', 'readwrite'); t.objectStore('f').put(v); t.oncomplete = r; t.onerror = r; }); } catch (e) {} }
  async function dclear() { try { const d = await db(); await new Promise(r => { const t = d.transaction('f', 'readwrite'); t.objectStore('f').clear(); t.oncomplete = r; t.onerror = r; }); } catch (e) {} }

  /* ---------- cost ---------- */
  function price() {   // $ per million tokens in / out
    const m = String(Library.ai.model() || '').toLowerCase();
    return /haiku/.test(m) ? [1, 5] : /opus/.test(m) ? [5, 25] : [3, 15];
  }
  const dollars = (i, o) => { const p = price(); return (i * p[0] + o * p[1]) / 1e6; };
  const money = x => '$' + (x < 1 ? x.toFixed(2) : x.toFixed(1));
  function estimate(files) {
    let i = 0, o = 0;
    files.forEach(f => { const pic = IMG_EXT.includes(extOf(f.name)); i += pic ? 4500 : Math.min(3000 + f.size / 8, 12000); o += 1800; });
    return { i, o, usd: dollars(i, o) };
  }

  /* ---------- duplicates ---------- */
  const STOP = new Set('the a an and with of in on for my our de la le les du des al alla di con y el los las et au aux a la recipe recipes style easy quick simple best classic homemade home made'.split(' '));
  const ISTOP = new Set('fresh freshly chopped finely roughly ground large small medium whole dried sliced diced minced peeled to taste optional of and or a for the some few good quality'.split(' '));
  const words = (s, stop) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(w => w.length > 1 && !stop.has(w)).map(w => w.replace(/(?<=..)(es|s)$/, ''));
  const dice = (a, b) => { if (!a.size || !b.size) return 0; let n = 0; a.forEach(x => { if (b.has(x)) n++; }); return 2 * n / (a.size + b.size); };
  const sig = r => ({ n: new Set(words(r.name, STOP)), i: new Set((r.ingredients || []).filter(x => !SUB.isSub(x)).flatMap(x => words(x.name, ISTOP))), ni: (r.ingredients || []).length });
  function compare(d, file, others) {
    const a = sig(d), fn = String(file || '').toLowerCase(); let best = null;
    others.forEach(o => {
      const b = o.sig || sig(o.r), ns = dice(a.n, b.n), is = dice(a.i, b.i), sameName = String(o.r.name || '').toLowerCase() === String(d.name || '').toLowerCase();
      const fromFile = fn && o.r.source && String(o.r.source).toLowerCase().endsWith('/' + fn);
      let lvl = 0;
      if (fromFile || (ns >= 0.85 && is >= 0.6) || (is >= 0.9 && ns >= 0.5 && a.i.size >= 3)) lvl = 2;
      else if (sameName || ns >= 0.67 || (is >= 0.75 && a.i.size >= 3)) lvl = 1;
      const sc = lvl * 10 + ns + is;
      if (lvl && (!best || sc > best.sc)) best = { lvl, sc, r: o.r, ns, is, fromFile, sameName, batch: o.batch };
    });
    return best;
  }
  const CURE_RX = /\b(cure\s*#?\s*[12]|prague|nitrite|nitrate|salt\s*pet|saltpet|kno3|nano2|curing\s+salt|pink\s+salt|insta\s*cure|nitrit|pökelsalz|pokelsalz|sel\s+nitrit)/i;
  const hasCure = d => (d.ingredients || []).some(i => CURE_RX.test(i.name || ''));

  /* ---------- reading ---------- */
  async function readOne(f, mode, ctx) {
    const ex = await extractFile(f, { whole: true });
    const meta = { name: ex.name, token: ex.token, ocr: ex.ocr ? { conf: ex.ocr.conf, unsure: ex.ocr.unsure || [], note: ex.ocr.note || '', dbg: ex.ocr.dbg || '' } : null, img: '' };
    let items = null, err = '';
    if (mode === 'smart') {
      for (let t = 0; t < 2 && !items; t++) {
        try { items = await aiReadAll(ex.text, meta, ctx); }
        catch (e) { err = e.message || String(e); if (t === 0 && /429|529|overload|rate|timeout|network|fetch/i.test(err)) await new Promise(r => setTimeout(r, 15000)); else break; }
      }
      if (items) items.forEach(it => { if (it.usage) { B.tok.in += it.usage.in; B.tok.out += it.usage.out; } });
    }
    if (!items) {
      const parsed = IMP.parse(ex.text);
      if (err) parsed.warnings = (parsed.warnings || []).concat('The AI could not read it (' + err + '), so this is this device’s reading only.');
      items = [{ parsed, mode: 'rules', cc: null, devOnly: [], multi: looksMulti(ex.text) }];
    }
    const several = items.length > 1;
    return { text: ex.text, meta, items: items.map(it => ({ parsed: it.parsed, mode: it.mode, cc: it.cc, devOnly: it.devOnly || [], named: !!it.named, multi: !!it.multi, several })), aiErr: err };
  }
  function rowsFrom(entry, file) {
    const ctx = impCtx();
    return entry.items.map((it, k) => {
      const meta = Object.assign({}, entry.meta, { token: file ? file._tok : '' });
      const fin = buildDraft(clone(it), entry.text, meta, ctx, it.several);
      const r = { key: entry.key + '#' + k, fkey: entry.key, k, file: entry.name, path: entry.path, it, text: entry.text, meta, d: fin.draft, guesses: fin.guesses, flagged: fin.flagged, aiErr: entry.aiErr || '', imported: (entry.imported || {})[k] || null };
      r.d.name = r.d.name || IMP.nameFromFile(entry.name) || 'Untitled recipe';
      return r;
    });
  }
  function classify() {
    const lib = [].concat(S.recipes, S.trash || []).map(r => ({ r, sig: sig(r) })), seen = [];
    B.rows.forEach(r => {
      if (r.failed) { r.st = 'fail'; return; }
      if (r.imported) { r.st = 'done'; r.tick = false; return; }
      const m = compare(r.d, r.file, lib.concat(seen));
      r.dup = m; seen.push({ r: Object.assign({ source: '' }, r.d), sig: sig(r.d), batch: r.file });
      if (r.it.multi) r.st = 'open';
      else if (!r.d.ingredients.length) r.st = 'open';
      else if (hasCure(r.d) || (r.it.devOnly || []).some(x => CURE_RX.test(x)) || CURE_RX.test(r.text || '') || r.d.collection === 'sausage' && (r.d.salt_class === 'cured' || r.d.salt_class === 'dry')) r.st = 'cure';
      else if (m && m.lvl === 2) r.st = 'same';
      else if (m) r.st = 'maybe';
      else r.st = 'new';
      if (r.tick == null) r.tick = r.st === 'new';
      if (!['new', 'maybe', 'same'].includes(r.st)) r.tick = false;
    });
  }

  async function addFiles(list) {
    const fresh = [], seen = new Set(B.files.map(f => f._key));
    list.forEach(f => { if (!okExt(f.name)) { B.skipped.push(f._path || f.webkitRelativePath || f.name); return; } f._key = keyOf(f); if (seen.has(f._key)) return; seen.add(f._key); fresh.push(f); });
    for (const f of fresh) {   // a file read before (this session or an earlier one) is not read again
      f._tok = 'f' + Date.now() + Math.random().toString(36).slice(2, 8); pendingFiles[f._tok] = { file: f };
      const c = await dget(f._key); if (c) { f._read = true; B.rows.push(...rowsFrom(c, f)); }
      B.files.push(f);
    }
    classify(); paint();
  }
  async function start() {
    if (B.run) return;
    const mode = ($('input[name=bk-mode]:checked') || {}).value === 'smart' && AIR.hasKey() ? 'smart' : 'rules';
    const todo = B.files.filter(f => !f._read && !f._failed);
    if (!todo.length) { toast('Every file here has been read'); return; }
    if (mode === 'smart') {
      const e = estimate(todo);
      if (!(await confirmBox('<h3>Read ' + plural(todo.length, 'file') + ' with the AI?</h3><p>Each file is read by this device and by the AI, and the two readings are cross-checked. The files are sent to Anthropic.</p><p>Estimated cost about <b>' + money(e.usd) + '</b> (' + esc(Library.ai.model()) + '). You can stop at any point; what has been read is kept.</p>', 'Start'))) return;
    }
    B.run = true; B.stop = false; B.done = 0; B.total = todo.length; paint();
    const ctx = impCtx(), q = todo.slice();
    const worker = async () => {
      while (q.length && !B.stop) {
        const f = q.shift(), path = f._path || f.webkitRelativePath || f.name;
        try {
          const e = await readOne(f, mode, ctx), entry = { key: f._key, name: f.name, path, text: e.text, meta: e.meta, items: e.items, aiErr: e.aiErr, at: Date.now(), imported: {} };
          await dput(entry); f._read = true; B.rows.push(...rowsFrom(entry, f));
        } catch (e) {
          if (e && e.silent) continue;
          f._failed = true; B.rows.push({ key: f._key + '#x', fkey: f._key, file: f.name, path, failed: e.message || String(e), d: { name: IMP.nameFromFile(f.name) || f.name, ingredients: [] } });
        }
        B.done++; classify(); paint();
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    B.run = false; classify(); paint();
    toast(B.stop ? 'Stopped. Drop the same files again later to carry on.' : 'All files read. Tick the recipes to import.');
  }

  /* ---------- saving ---------- */
  const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  function freeName(n) {
    const taken = new Set([].concat(S.recipes, S.trash || []).map(r => String(r.name).toLowerCase()));
    if (!taken.has(n.toLowerCase())) return n;
    for (let k = 2; ; k++) if (!taken.has((n + ' (' + k + ')').toLowerCase())) return n + ' (' + k + ')';
  }
  async function markImported(r, id) {
    r.imported = id; const c = await dget(r.fkey); if (c) { c.imported = c.imported || {}; c.imported[r.k] = id; await dput(c); }
  }
  async function importTicked() {
    const L = B.rows.filter(r => r.tick && !r.imported && ['new', 'maybe', 'same'].includes(r.st));
    if (!L.length) { toast('Tick some recipes first'); return; }
    if (!(await confirmBox('<h3>Import ' + plural(L.length, 'recipe') + '?</h3><p>Lines the two readings disagreed on are marked ✦ for checking (the unchecked-AI bar and More › filters find them). Each recipe’s notes say which file it came from.' + (B.keep ? ' A copy of each file is kept in Drive and linked.' : '') + '</p>', 'Import'))) return;
    const pt = progressToast('Importing…'); let n = 0, bad = [];
    for (const r of L) {
      pt.set('Importing ' + (++n) + ' of ' + L.length + '…');
      try {
        const d = clone(r.d); d.name = freeName(String(d.name).trim() || 'Untitled recipe');
        if (d.collection === 'sausage') IMP.reKinds(d);
        if (d.category && !categoriesFor(d.collection).includes(d.category)) d.category = '';
        d.ingredients = d.ingredients.filter(i => String(i.name || '').trim()).map(i => { const c = Object.assign({}, i); if (c._flag) { c.ai = true; c.note = (c.note ? c.note + '; ' : '') + 'check: ' + c._flag; } delete c._flag; return c; });
        d.notes = (d.notes ? d.notes + '\n\n' : '') + 'Bulk imported from ' + r.path + ' on ' + today() + (r.it.mode === 'smart' ? ' (read by the AI and this device).' : ' (read by this device).');
        if (B.keep && r.meta.token && pendingFiles[r.meta.token]) { try { d.source = (await api('POST', '/api/import/keep', { token: r.meta.token })).source; } catch (e) {} }
        const out = await api('POST', '/api/recipes', d); await markImported(r, out.id);
      } catch (e) { bad.push(r.d.name + ': ' + e.message); }
    }
    pt.done(); await load(); classify(); paint();
    if (bad.length) modal('<h3>' + plural(bad.length, 'recipe') + ' not imported</h3><ul>' + bad.map(b => '<li>' + esc(b) + '</li>').join('') + '</ul>', [{ label: 'OK', value: true, cls: 'primary' }]);
    else toast('Imported ' + plural(L.length, 'recipe'));
  }
  function open(r) {   // the usual editor, with the way back to this list
    V.bulkOpen = r.key; V.impQ = null; V.coll = r.d.collection || V.coll;
    draftFrom(clone(r.it), r.text, r.meta, impCtx());
  }
  async function saved(key, out) {
    const r = B.rows.find(x => x.key === key); if (r) await markImported(r, out.id);
    await load(); V.page = 'bulk'; render(); toast('Saved “' + out.name + '”');
  }

  /* ---------- the page ---------- */
  const ST = { new: ['New', 'good'], maybe: ['Possible duplicate', 'warn'], same: ['Already there', 'muted'], cure: ['Curing agent: open to check', 'warn'], open: ['Needs a look: open it', 'warn'], fail: ['Could not read', 'bad'], done: ['Imported ✓', 'good'] };
  const VIEWS = [['all', 'All'], ['new', 'New'], ['maybe', 'Possible duplicates'], ['same', 'Already there'], ['cure', 'Curing agent'], ['open', 'Needs a look'], ['fail', 'Could not read'], ['done', 'Imported']];
  function show() {
    const m = $('#main'), key = AIR.hasKey();
    m.innerHTML = `<div class="rhead"><h1>📥 Bulk import</h1></div>
    <div class="card"><div class="dropzone" id="bk-drop">Drop recipe files or a whole folder here (<b>.pdf</b>, <b>.docx</b>, <b>.txt</b>, photos), or
      <button class="btn small" id="bk-files">Choose files…</button> <button class="btn small" id="bk-dir">Choose a folder…</button>
      <input type="file" id="bk-f" multiple hidden accept="${EXT.join(',')},image/*"><input type="file" id="bk-d" webkitdirectory multiple hidden></div>
      ${key ? `<p class="row-inline" style="margin:10px 0 0"><label><input type="radio" name="bk-mode" value="rules" ${AIR.on() ? '' : 'checked'} style="width:auto"> This device only (free)</label>
        <label><input type="radio" name="bk-mode" value="smart" ${AIR.on() ? 'checked' : ''} style="width:auto"> ✦ This device and the AI, cross-checked (splits files with several recipes)</label></p>` : '<p class="help">With an API key (Settings, AI and Library) the AI reads each file too, splits files that hold several recipes, and the two readings are cross-checked.</p>'}
      <p class="row-inline"><label><input type="checkbox" id="bk-keep" ${B.keep ? 'checked' : ''} style="width:auto"> Keep a copy of each file in Drive (Recipe Book Data/files) and link it</label></p>
      <div id="bk-stat"></div></div>
    <div id="bk-res"></div>`;
    const drop = $('#bk-drop');
    $('#bk-files').onclick = () => $('#bk-f').click(); $('#bk-dir').onclick = () => $('#bk-d').click();
    $('#bk-f').onchange = e => addFiles([...e.target.files]); $('#bk-d').onchange = e => addFiles([...e.target.files]);
    ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', async e => { const L = await dropped(e.dataTransfer); if (L.length) addFiles(L); });
    $('#bk-keep').onchange = e => { B.keep = e.target.checked; };
    $$('input[name=bk-mode]').forEach(x => x.onchange = () => AIR.setOn(x.value === 'smart' && x.checked));
    if (B.files.length) classify();
    paint();
  }
  async function dropped(dt) {   // files and folders dragged in; folders are walked
    const out = [], items = dt.items ? [...dt.items].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean) : [];
    if (!items.length) return [...(dt.files || [])];
    const walk = async (en, path) => {
      if (en.isFile) { const f = await new Promise((res, rej) => en.file(res, rej)); f._path = path + f.name; out.push(f); return; }
      const rd = en.createReader(); let batch;
      do { batch = await new Promise((res, rej) => rd.readEntries(res, rej)); for (const c of batch) await walk(c, path + en.name + '/'); } while (batch.length);
    };
    for (const en of items) await walk(en, '');
    return out;
  }
  function paint() {
    const st = $('#bk-stat'), res = $('#bk-res'); if (!st || !res) return;
    const unread = B.files.filter(f => !f._read && !f._failed), cnt = {};
    B.rows.forEach(r => cnt[r.st] = (cnt[r.st] || 0) + 1);
    let h = '';
    if (B.files.length) {
      h += '<p><b>' + plural(B.files.length, 'file') + '</b>' + (B.files.length - unread.length ? ', ' + (B.files.length - unread.length) + ' read' : '') + (unread.length ? ', <b>' + unread.length + ' still to read</b>' : '') + '.';
      if (B.skipped.length) h += ' <span class="help">Left out ' + plural(B.skipped.length, 'file') + ' it cannot read (' + esc([...new Set(B.skipped.map(extOf))].filter(Boolean).join(', ') || 'no extension') + ': save Word .doc files as .docx).</span>';
      h += '</p>';
      if (B.run) h += '<div class="bkbar"><div style="width:' + Math.round(100 * B.done / Math.max(1, B.total)) + '%"></div></div><p class="row-inline"><span>Reading ' + B.done + ' of ' + B.total + ' (three at a time)' + (B.tok.in ? ' · AI so far about ' + money(dollars(B.tok.in, B.tok.out)) : '') + '</span><button class="btn small" id="bk-stop"' + (B.stop ? ' disabled' : '') + '>' + (B.stop ? 'Stopping…' : 'Stop') + '</button></p>';
      else if (unread.length) h += '<p class="row-inline"><button class="btn primary" id="bk-go">Read ' + plural(unread.length, 'file') + '</button>' + (AIR.hasKey() ? '<span class="help">With the AI: about ' + money(estimate(unread).usd) + '</span>' : '') + '</p>';
      h += '<p class="row-inline"><button class="btn small" id="bk-clear">Clear the list</button><button class="btn small" id="bk-forget" title="Forget the readings kept on this device, so the files are read again">Forget saved readings</button></p>';
    } else h += '<p class="help">Readings are kept on this device. If you stop, or close the app, drop the same files again: the ones already read are not read (or paid for) again, and the ones imported show as Imported.</p>';
    st.innerHTML = h;
    if ($('#bk-go')) $('#bk-go').onclick = start;
    if ($('#bk-stop')) $('#bk-stop').onclick = () => { B.stop = true; paint(); };
    if ($('#bk-clear')) $('#bk-clear').onclick = () => { if (B.run) return; B.files = []; B.rows = []; B.skipped = []; B.tok = { in: 0, out: 0 }; paint(); };
    if ($('#bk-forget')) $('#bk-forget').onclick = async () => { if (B.run) return; if (!(await confirmBox('<h3>Forget the saved readings?</h3><p>Files dropped again are read again (and, with the AI, paid for again). Recipes already imported are not affected.</p>', 'Forget', true))) return; await dclear(); B.files.forEach(f => { f._read = false; f._failed = false; }); B.rows = []; paint(); };
    if (!B.rows.length) { res.innerHTML = ''; return; }
    const L = B.rows.filter(r => B.view === 'all' || r.st === B.view), nt = B.rows.filter(r => r.tick && !r.imported).length;
    h = '<div class="card"><div class="row-inline bkviews">' + VIEWS.filter(v => v[0] === 'all' || cnt[v[0]]).map(v => '<button class="bkchip' + (B.view === v[0] ? ' on' : '') + '" data-bv="' + v[0] + '">' + v[1] + ' <b>' + (v[0] === 'all' ? B.rows.length : cnt[v[0]]) + '</b></button>').join('') + '</div>' +
      '<p class="row-inline"><button class="btn small" id="bk-tnew">Tick all new</button><button class="btn small" id="bk-tnone">Untick all</button><button class="btn primary" id="bk-imp"' + (nt && !B.run ? '' : ' disabled') + '>Import ' + plural(nt, 'ticked recipe') + '</button></p>' +
      '<div style="overflow:auto"><table class="bk"><thead><tr><th></th><th>Recipe</th><th>Tab</th><th class="num">Ingredients</th><th>Status</th><th></th></tr></thead><tbody>' +
      L.map(r => {
        const ix = B.rows.indexOf(r), s = ST[r.st] || ['', ''], can = ['new', 'maybe', 'same'].includes(r.st) && !r.imported;
        const dup = r.dup ? '<br><span class="help">' + (r.dup.batch ? 'like “' + esc(r.dup.r.name) + '” from ' + esc(r.dup.batch) + ' in this list' : (r.dup.fromFile ? 'imported before from this file: ' : 'like ') + '<a data-bo="' + r.dup.r.id + '">' + esc(r.dup.r.name) + '</a>' + (S.recipes.some(x => x.id === r.dup.r.id) ? '' : ' (in the Trash)')) + ' · name ' + Math.round(r.dup.ns * 100) + '%, ingredients ' + Math.round(r.dup.is * 100) + '% <a data-bc="' + ix + '">compare</a></span>' : '';
        const why = r.st === 'cure' ? '<br><span class="help">has a curing agent, so check it in the editor (the cure limits are checked there)</span>' : r.st === 'open' ? '<br><span class="help">' + (r.it && r.it.multi ? 'looks like several recipes in one: the AI reading splits them' : 'no ingredients were found') + '</span>' : r.st === 'fail' ? '<br><span class="help">' + esc(r.failed) + '</span>' : r.aiErr ? '<br><span class="help">AI failed (' + esc(r.aiErr) + '): this device’s reading only</span>' : '';
        return '<tr class="' + (r.imported ? 'bkdone' : '') + '"><td>' + (can ? '<input type="checkbox" data-bt="' + ix + '"' + (r.tick ? ' checked' : '') + ' style="width:auto">' : '') + '</td>' +
          '<td>' + (r.failed || r.imported ? '<b>' + esc(r.d.name) + '</b>' : '<input class="bkname" data-bn="' + ix + '" value="' + esc(r.d.name) + '">') + '<br><span class="muted bkfile">' + esc(r.path || r.file) + (r.it && r.it.several ? ' · recipe ' + (r.k + 1) : '') + '</span></td>' +
          '<td>' + (r.failed || r.imported ? '' : '<select data-btab="' + ix + '">' + tabList().filter(t => !['cheese', 'notes', 'library', 'parties'].includes(t.id)).map(t => '<option value="' + t.id + '"' + (t.id === r.d.collection ? ' selected' : '') + '>' + esc(t.label) + '</option>').join('') + '</select>' + (r.d.category ? '<br><span class="help">' + esc(r.d.category) + '</span>' : '')) + '</td>' +
          '<td class="num">' + (r.failed ? '' : r.d.ingredients.length + (r.flagged ? ' <span class="sigwarn" title="lines the two readings disagree on, or the reader was unsure of">⚠' + r.flagged + '</span>' : '')) + '</td>' +
          '<td><span class="bkst ' + s[1] + '">' + s[0] + '</span>' + dup + why + '</td>' +
          '<td>' + (r.imported ? '<button class="btn small" data-bo="' + r.imported + '">View</button>' : r.failed ? '' : '<button class="btn small" data-bopen="' + ix + '">Open…</button>') + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
    res.innerHTML = h;
    $$('[data-bv]').forEach(b => b.onclick = () => { B.view = b.dataset.bv; paint(); });
    $$('[data-bt]').forEach(c => c.onchange = () => { B.rows[+c.dataset.bt].tick = c.checked; paint(); });
    $$('[data-bn]').forEach(c => c.onchange = () => { B.rows[+c.dataset.bn].d.name = c.value; classify(); paint(); });
    $$('[data-btab]').forEach(c => c.onchange = () => { const r = B.rows[+c.dataset.btab]; r.d.collection = c.value; if (!categoriesFor(c.value).includes(r.d.category)) r.d.category = ''; if (c.value === 'sausage') IMP.reKinds(r.d); classify(); paint(); });
    $$('[data-bopen]').forEach(b => b.onclick = () => { const r = B.rows[+b.dataset.bopen]; r.it.parsed.name = r.d.name; open(r); });
    $$('[data-bo]').forEach(a => a.onclick = () => { const id = +a.dataset.bo, rr = recipeById(id); if (rr) go('recipe', id); else toast('That one is in the Trash'); });
    $$('[data-bc]').forEach(a => a.onclick = () => compareBox(B.rows[+a.dataset.bc]));
    $('#bk-tnew').onclick = () => { B.rows.forEach(r => { if (r.st === 'new' && !r.imported) r.tick = true; }); paint(); };
    $('#bk-tnone').onclick = () => { B.rows.forEach(r => r.tick = false); paint(); };
    $('#bk-imp').onclick = importTicked;
  }
  function compareBox(r) {
    const o = r.dup && r.dup.r; if (!o) return;
    const col = (t, x) => '<div><h4>' + esc(t) + '</h4><p><b>' + esc(x.name) + '</b></p><ul class="help">' + (x.ingredients || []).map(i => '<li>' + esc((i.amount != null ? fmtNum(i.amount) + ' ' + (i.unit || '') + ' ' : '') + i.name) + '</li>').join('') + '</ul></div>';
    modal('<h3>Compare</h3><div class="bkcmp">' + col('From ' + r.file, r.d) + col(r.dup.batch ? 'From ' + r.dup.batch : 'In the library', o) + '</div>', [{ label: 'Close', value: true, cls: 'primary' }]);
  }
  return { show, saved, _B: B, _compare: compare };
})();
