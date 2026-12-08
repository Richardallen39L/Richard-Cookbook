'use strict';
/* ====================== Library: the cookbook library (5.4.0; Where do I look? 5.5.0; recipe links 5.6.0) ======================
   Records live in Drive: Recipe Book Data/library/books.json (records + thumbnails), seen.json (photo fingerprints),
   cover-<id>.txt (full cover as a data URL, fetched on click). The library folder is not part of the normal sync
   (Drive.lib* methods), so covers never go into browser storage with the recipes. */
const Library = (function () {
  const MODEL_DEF = 'claude-sonnet-5-5', API_URL = 'https://api.anthropic.com/v1/messages', API_VER = '2026-10-21';
  const NEAR_BITS = 6, TITLE_DUP = 0.88, API_EDGE = 1568, COVER_EDGE = 800, THUMB_EDGE = 150;
  const K = { key: 'rc.ai.key', model: 'rc.ai.model', srch: 'rc.ai.searches', cache: 'rc.lib.cache' };
  const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } } };
  const LB = { books: [], seen: [], loaded: false, loading: false, err: '', sel: null, covers: {}, pending: false, filter: 'all' };
  const FD = { q: '', busy: false, err: '', res: null, mode: '', usage: null, understood: '', note: '', noAi: false };
  const SYSTEM = "You catalogue a private cookbook library for a British home cook (metric, UK suppliers). Your records help a recipe app answer: 'which of my books should I look in for this kind of dish?'";
  const PROMPT = "The image is a photo of a cookbook. Identify the book and return ONE JSON object, nothing else (no markdown fences, no commentary before or after).\n\nUse web search (at most 3 searches) only if needed to confirm the book and learn what it covers. If the cover is unambiguous and you know the book well, you may skip searching.\n\nJSON fields:\n{\n \"kind\": \"front_cover\" | \"spine\" | \"back_cover\" | \"barcode\" | \"contents_or_index\" | \"not_a_book\",\n \"rotate_clockwise\": 0 | 90 | 180 | 270,   // degrees to turn the photo clockwise so the text reads upright\n \"title\": string,        // as printed on the cover (original language and spelling, with subtitle if printed) but in normal capitalisation: do not copy all-lowercase or all-caps styling\n \"author\": string,       // person or organisation names credited on the cover, normal capitalisation, no 'by'/'compiled by' words; put a role in brackets if it is not the main author, e.g. \"Angela Currie (compiler)\". Use \"(no author on cover)\" ONLY if the cover prints no credit at all\n \"author_found\": string | null,   // author or publisher found by search when none is printed, else null\n \"language\": string,     // language of the book, e.g. \"English\", \"French\"\n \"encyclopaedic\": boolean,   // true ONLY for comprehensive reference works (Larousse Gastronomique, Mrs Beeton, Food in England type); false for ordinary general, regional, specialist or chef books\n \"fallback_for\": string | null,  // if encyclopaedic: the cuisine/region it is the general authority for, e.g. \"British\", \"French\"; else null\n \"good_for\": string,     // max 45 words, British English, plain. Cuisine/region, strongest areas, which courses it covers (especially starters and desserts), traditional or modern. Say only what the cover or a source supports; do not invent chapters or recipes; if contents unknown say so.\n \"confidence\": \"high\" | \"medium\" | \"low\",   // confidence you have the right book\n \"content_basis\": \"seen\" | \"described\" | \"inferred\",   // how well 'good_for' is supported: seen = chapter list or contents found; described = publisher/retailer/review description found; inferred = from the cover, title or your own knowledge only\n \"source_note\": string,  // max 25 words: what the record rests on (cover only / own knowledge / which source). No ISBNs or publication details.\n \"sources\": [string]     // up to 3 URLs actually used, else []\n}\nNo dietary, health or safety commentary. If kind is not front_cover or spine, still fill kind and rotate_clockwise and put a brief reason in source_note; the other fields may be empty strings.";
  const cfg = () => ({ key: ls.get(K.key, ''), model: ls.get(K.model, MODEL_DEF) || MODEL_DEF, searches: Math.max(0, Math.min(5, +ls.get(K.srch, '3') || 0)) });
  const nowIso = () => new Date().toISOString().slice(0, 19);

  /* ---------- text matching (same rules as the laptop test script) ---------- */
  const norm = s => String(s || '').normalize('NFKD').replace(/[^\x00-\x7f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\b(the|a|an|le|la|les|l|de|des|du|of|and|et)\b/g, ' ').split(/\s+/).filter(Boolean).join(' ');
  const surnames = a => new Set(norm(a).split(' ').filter(t => t.length >= 3 && !['author', 'cover', 'books', 'press'].includes(t)));
  function longest(a, b, alo, ahi, blo, bhi) {
    let bi = alo, bj = blo, bs = 0, j2 = {};
    for (let i = alo; i < ahi; i++) { const n2 = {}; for (let j = blo; j < bhi; j++) if (a[i] === b[j]) { const k = (j2[j - 1] || 0) + 1; n2[j] = k; if (k > bs) { bi = i - k + 1; bj = j - k + 1; bs = k; } } j2 = n2; }
    return [bi, bj, bs];
  }
  function matched(a, b, alo, ahi, blo, bhi) {
    if (alo >= ahi || blo >= bhi) return 0;
    const [i, j, k] = longest(a, b, alo, ahi, blo, bhi); if (!k) return 0;
    return k + matched(a, b, alo, i, blo, j) + matched(a, b, i + k, ahi, j + k, bhi);
  }
  const ratio = (a, b) => (a.length + b.length) ? 2 * matched(a, b, 0, a.length, 0, b.length) / (a.length + b.length) : 1;
  function sameBook(t1, a1, t2, a2) {
    const f1 = [norm(t1), norm(String(t1).split(':')[0])], f2 = [norm(t2), norm(String(t2).split(':')[0])];
    let r = 0; f1.forEach(x => f2.forEach(y => { if (x && y) r = Math.max(r, ratio(x, y)); }));
    if (r < TITLE_DUP) return false;
    const s1 = surnames(a1), s2 = surnames(a2), noA = (a, s) => /no author/i.test(a || '') || !s.size;
    return [...s1].some(x => s2.has(x)) || noA(a1, s1) || noA(a2, s2);
  }
  /* Recipes linked to a book (5.6.0): worked out from each recipe's Book field, so the list cannot drift. */
  const linked = id => (typeof S !== 'undefined' && S && S.recipes ? S.recipes.filter(r => r.book === id) : []).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const linkedNames = b => { const l = linked(b.id).map(r => r.name); return l.length ? l : (b.rc_recipes || []); };
  const findBook = (t, a) => LB.books.find(b => sameBook(t, a, b.title, b.author));
  const label = id => { const b = LB.books.find(x => x.id === id); return b ? '“' + b.title + '”' : id; };

  /* ---------- Drive ---------- */
  const cacheLocal = () => { if (!ls.set(K.cache, JSON.stringify({ books: LB.books, seen: LB.seen }))) { try { localStorage.removeItem(K.cache); } catch (e) {} } };
  async function loadLib(force) {
    if (LB.loading || (LB.loaded && !force)) return;
    LB.loading = true; LB.err = '';
    if (!LB.loaded) { try { const j = JSON.parse(ls.get(K.cache, 'null')); if (j) { LB.books = j.books || []; LB.seen = j.seen || []; LB.loaded = true; paint(); } } catch (e) {} }
    try {
      const names = (await Drive.libList()).map(x => x.name);
      if (names.includes('books.json')) LB.books = (JSON.parse(await Drive.libGet('books.json')).books) || [];
      if (names.includes('seen.json')) LB.seen = (JSON.parse(await Drive.libGet('seen.json')).seen) || [];
      LB.loaded = true; LB.pending = false; cacheLocal();
    } catch (e) { LB.err = (e && e.code === 'auth') ? 'Sign in to Google Drive first (tap the sync status at the top).' : (e.message || String(e)); }
    LB.loading = false; paint();
  }
  async function saveBooks() { cacheLocal(); try { await Drive.libPut('books.json', JSON.stringify({ version: 1, books: LB.books })); LB.pending = false; } catch (e) { LB.pending = true; throw e; } }
  async function saveSeen() { cacheLocal(); try { await Drive.libPut('seen.json', JSON.stringify({ version: 1, seen: LB.seen })); } catch (e) { LB.pending = true; throw e; } }
  async function coverOf(id) { if (!LB.covers[id]) LB.covers[id] = await Drive.libGet('cover-' + id + '.txt'); return LB.covers[id]; }
  const paint = () => { if (V.coll === 'library') { renderList(); if (V.page === 'library' && !V.modalOpen) show(true); } };

  /* ---------- images ---------- */
  async function decode(file) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { return await createImageBitmap(file); }
  }
  function drawTo(bmp, edge, rot) {
    const s = Math.min(1, edge / Math.max(bmp.width, bmp.height)), tw = Math.max(1, Math.round(bmp.width * s)), th = Math.max(1, Math.round(bmp.height * s)), r = rot === 90 || rot === 270;
    const c = document.createElement('canvas'); c.width = r ? th : tw; c.height = r ? tw : th;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.translate(c.width / 2, c.height / 2); g.rotate(rot * Math.PI / 180); g.drawImage(bmp, -tw / 2, -th / 2, tw, th); return c;
  }
  /* dHash: grey, then a Pillow-style Lanczos resize to 9x8, so hashes match the laptop script's (same maths, not canvas smoothing). */
  function lanczosResize(src, w, h, nw, nh) {
    const sc = [w / nw, h / nh], lz = x => { if (x === 0) return 1; if (Math.abs(x) >= 3) return 0; const t = Math.PI * x; return 3 * Math.sin(t) * Math.sin(t / 3) / (t * t); };
    const coeffs = (n, size, scale) => { const fs = Math.max(scale, 1), sup = 3 * fs, out = [];
      for (let i = 0; i < n; i++) { const c = (i + 0.5) * scale, lo = Math.max(0, Math.floor(c - sup + 0.5)), hi = Math.min(size, Math.floor(c + sup + 0.5)), ws = []; let tot = 0;
        for (let x = lo; x < hi; x++) { const v = lz((x + 0.5 - c) / fs); ws.push(v); tot += v; } out.push({ lo, ws: ws.map(v => v / tot) }); } return out; };
    const cx = coeffs(nw, w, sc[0]), cy = coeffs(nh, h, sc[1]), tmp = new Float64Array(nw * h);
    for (let y = 0; y < h; y++) for (let i = 0; i < nw; i++) { const k = cx[i]; let a = 0; for (let j = 0; j < k.ws.length; j++) a += src[y * w + k.lo + j] * k.ws[j]; tmp[y * nw + i] = Math.max(0, Math.min(255, Math.round(a))); }
    const out = new Float64Array(nw * nh);
    for (let i = 0; i < nh; i++) { const k = cy[i]; for (let x = 0; x < nw; x++) { let a = 0; for (let j = 0; j < k.ws.length; j++) a += tmp[(k.lo + j) * nw + x] * k.ws[j]; out[i * nw + x] = Math.max(0, Math.min(255, Math.round(a))); } }
    return out;
  }
  function dhash(bmp) {
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data, n = c.width * c.height, L = new Float64Array(n);
    for (let i = 0; i < n; i++) L[i] = (d[i * 4] * 19595 + d[i * 4 + 1] * 38470 + d[i * 4 + 2] * 7471 + 0x8000) >> 16;
    const p = lanczosResize(L, c.width, c.height, 9, 8); let bits = '';
    for (let r = 0; r < 8; r++) for (let x = 0; x < 8; x++) bits += p[r * 9 + x] > p[r * 9 + x + 1] ? '1' : '0';
    let hex = ''; for (let i = 0; i < 64; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16); return hex;
  }
  const ham = (a, b) => { let n = 0; for (let i = 0; i < 16; i++) { let x = parseInt(a[i], 16) ^ parseInt(b[i], 16); while (x) { n += x & 1; x >>= 1; } } return n; };
  async function sha256(file) { const b = await crypto.subtle.digest('SHA-256', await file.arrayBuffer()); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  const b64of = c => c.toDataURL('image/jpeg', 0.85).split(',')[1];
  function checkPhoto(name, sha, dh) {
    for (const s of LB.seen) if (s.sha256 === sha) return 'exact duplicate of a photo already sent (' + s.name + '), book ' + label(s.book);
    for (const s of LB.seen) if (s.dhash && ham(s.dhash, dh) <= NEAR_BITS) return 'near-identical to a photo already sent (' + s.name + '), book ' + label(s.book);
    for (const s of LB.seen) if (s.name && s.name.toLowerCase() === name.toLowerCase()) return 'same file name as a photo already sent, book ' + label(s.book);
    return null;
  }

  /* ---------- the API ---------- */
  async function aiCall(body) {
    const c = cfg(); if (!c.key) throw new Error('No API key yet. Add it in Settings, AI & Library.');
    let r; try { r = await fetch(API_URL, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': c.key, 'anthropic-version': API_VER, 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify(body) }); }
    catch (e) { throw new Error('The browser could not reach the API (' + (e.message || e) + '). You may be offline, or the browser blocked the call.'); }
    const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch (e) {}
    if (!r.ok) throw new Error('API ' + r.status + ': ' + ((j && j.error && j.error.message) || txt.slice(0, 200)));
    return j;
  }
  function extractJson(text) {
    let best = null;
    for (let i = 0; i < text.length; i++) {
      if (text[i] !== '{') continue;
      let depth = 0, inS = false, esc = false;
      for (let j = i; j < text.length; j++) {
        const ch = text[j];
        if (inS) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inS = false; continue; }
        if (ch === '"') inS = true; else if (ch === '{') depth++; else if (ch === '}' && --depth === 0) {
          try { const o = JSON.parse(text.slice(i, j + 1)); if (o && typeof o === 'object' && 'kind' in o) best = o; } catch (e) {}
          break;
        }
      }
    }
    return best;
  }
  async function identify(b64, usage) {
    const c = cfg();
    const messages = [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } }, { type: 'text', text: PROMPT }] }];
    const body = { model: c.model, max_tokens: 2500, system: SYSTEM, messages };
    if (c.searches > 0) body.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: c.searches }];
    let r = null;
    for (let n = 0; n < 4; n++) {
      r = await aiCall(body); usage.calls++; usage.in += (r.usage && r.usage.input_tokens) || 0; usage.out += (r.usage && r.usage.output_tokens) || 0;
      usage.searches += (r.usage && r.usage.server_tool_use && r.usage.server_tool_use.web_search_requests) || 0;
      if (r.stop_reason !== 'pause_turn') break; messages.push({ role: 'assistant', content: r.content });
    }
    const text = (r.content || []).filter(b => b.type === 'text').map(b => b.text || '').join('');
    return { data: extractJson(text), text };
  }
  function cleanRecord(d) {
    const probs = [], kinds = ['front_cover', 'spine', 'back_cover', 'barcode', 'contents_or_index', 'not_a_book'];
    if (!kinds.includes(d.kind)) probs.push('bad kind ' + d.kind);
    const rot = [0, 90, 180, 270].includes(d.rotate_clockwise) ? d.rotate_clockwise : 0, enc = !!d.encyclopaedic;
    const rec = {
      kind: d.kind, rotate: rot, title: String(d.title || '').trim(), author: String(d.author || '').trim() || '(no author on cover)', author_found: d.author_found || null,
      language: String(d.language || '').trim(), encyclopaedic: enc, fallback_for: enc ? (d.fallback_for || null) : null, good_for: String(d.good_for || '').trim(),
      confidence: ['high', 'medium', 'low'].includes(d.confidence) ? d.confidence : 'low', content_basis: ['seen', 'described', 'inferred'].includes(d.content_basis) ? d.content_basis : 'inferred',
      source_note: String(d.source_note || '').trim(), sources: (d.sources || []).map(String).slice(0, 3)
    };
    if (['front_cover', 'spine'].includes(rec.kind)) { if (!rec.title) probs.push('no title'); if (!rec.good_for) probs.push('no good_for'); }
    return { rec, probs };
  }
  const newId = name => { const stem = String(name).replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9_-]/g, '_') || 'book'; let id = stem, n = 2; while (LB.books.some(b => b.id === id)) id = stem + '-' + n++; return id; };

  /* ---------- list and detail ---------- */
  const sortKey = b => norm(b.title);
  function visible() {
    const q = ($('#q').value || '').trim().toLowerCase(), f = $('#filter').value;
    return LB.books.filter(b => {
      if (f === 'enc' && !b.encyclopaedic) return false; if (f === 'spec' && b.encyclopaedic) return false; if (f === 'unchecked' && b.confirmed) return false;
      return !q || (b.title + ' ' + b.author + ' ' + b.good_for + ' ' + (b.fallback_for || '')).toLowerCase().includes(q);
    }).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  }
  function renderList() {
    const sel = $('#filter'), html = '<option value="all">All books</option><option value="enc">Encyclopaedic only</option><option value="spec">Not encyclopaedic</option><option value="unchecked">Not yet checked by me</option>';
    if (sel.dataset.sig !== html) { sel.innerHTML = html; sel.dataset.sig = html; sel.value = 'all'; }
    $('#q').placeholder = 'Filter the library…';
    const vs = visible(); $('#count').textContent = LB.loaded ? vs.length + ' of ' + LB.books.length + ' books' : '';
    $('#list').innerHTML = vs.map(b => '<a class="lbi' + (LB.sel === b.id ? ' sel' : '') + '" data-book="' + esc(b.id) + '">' + (b.thumb ? '<img alt="" src="' + esc(b.thumb) + '">' : '<span class="lbnoimg"></span>') +
      '<span class="nm">' + esc(b.title) + '</span>' + (b.encyclopaedic ? '<span class="pill">enc</span>' : '') + (b.confirmed ? '' : '<span class="pill" title="Not yet checked by you">?</span>') + '</a>').join('') || '<div class="empty">' + (LB.loaded ? 'No books match.' : 'Loading…') + '</div>';
  }
  const chipConf = c => '<span class="chip ' + (c === 'high' ? 'g' : c === 'medium' ? 'a' : 'r') + '">' + esc(c) + ' confidence</span>';
  const chipBasis = c => '<span class="chip ' + (c === 'seen' ? 'g' : c === 'described' ? 'a' : 'n') + '">notes: ' + esc(c || 'inferred') + '</span>';
  function show(soft) {
    const m = $('#main'); if (!soft) { m.scrollTop = 0; $('#app').classList.remove('cheese'); }
    if (!LB.loaded && !LB.loading) loadLib();
    const n = LB.books.length, ne = LB.books.filter(b => b.encyclopaedic).length;
    let h = '<div class="rhead"><h1>📚 Library</h1><div class="actions"><button class="btn primary" id="lb-add">＋ Add books</button><button class="btn" id="lb-imp">Import library file</button><button class="btn" id="lb-rel" title="Read the library again from Drive">Reload</button></div>' +
      '<div class="meta">' + (LB.loaded ? n + ' book' + (n === 1 ? '' : 's') + ', ' + ne + ' encyclopaedic' : (LB.loading ? 'Loading from Drive…' : '')) + '</div></div>';
    if (LB.err) h += '<div class="card"><p class="sigwarn">' + esc(LB.err) + '</p></div>';
    if (LB.pending) h += '<div class="card"><p class="sigwarn">The latest changes are not saved to Drive yet.</p><button class="btn" id="lb-retry">Try saving now</button></div>';
    if (LB.loaded && n) h += finderHtml();
    const b = LB.books.find(x => x.id === LB.sel);
    if (b) h += detail(b);
    else if (LB.loaded && !n) h += '<div class="card"><h2>Your cookbook library</h2><p>Nothing here yet. Use <b>Add books</b> to photograph front covers one at a time (the AI reads each cover and drafts a record you confirm), or <b>Import library file</b> to bring in the file made by the laptop test script.</p><p class="help">An API key is needed for Add books: Settings, AI &amp; Library.</p></div>';
    else if (LB.loaded && !FD.res) h += '<div class="card"><h2>Pick a book</h2><p class="muted">Choose a book from the list on the left, or ask <b>Where do I look?</b> above. The thumbnail opens the full cover.</p></div>';
    m.innerHTML = h; bind();
  }
  function detail(b) {
    const srcs = (b.sources || []).map(u => '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(String(u).replace(/^https?:\/\/(www\.)?/, '').slice(0, 48)) + '</a>').join(' · ');
    return '<div class="card" id="lb-card"><div class="lbgrid"><button class="lbthumb" id="lb-cover" title="Show the full cover">' + (b.thumb ? '<img alt="Cover of ' + esc(b.title) + '" src="' + esc(b.thumb) + '">' : 'No picture') + '</button><div style="flex:1;min-width:260px">' +
      '<label class="f">Title<input id="lb-t" value="' + esc(b.title) + '"></label><label class="f" style="margin-top:8px">Author<input id="lb-a" value="' + esc(b.author) + '"></label>' +
      '<label class="f" style="margin-top:8px">Good for<textarea id="lb-g" rows="4">' + esc(b.good_for) + '</textarea></label>' +
      '<div class="row-inline" style="margin-top:10px"><label class="chk" style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" id="lb-e" style="width:auto" ' + (b.encyclopaedic ? 'checked' : '') + '> Encyclopaedic</label>' +
      '<label class="f" style="flex:1;min-width:160px">Fallback for (region, if encyclopaedic)<input id="lb-f" value="' + esc(b.fallback_for || '') + '"></label></div>' +
      '<label class="chk" style="display:inline-flex;gap:6px;align-items:center;margin-top:10px"><input type="checkbox" id="lb-c" style="width:auto" ' + (b.confirmed ? 'checked' : '') + '> I have checked this record</label>' +
      '<p class="help">' + chipConf(b.confidence) + ' ' + chipBasis(b.content_basis) + (b.language ? ' <span class="chip n">' + esc(b.language) + '</span>' : '') + '<br>' + esc(b.source_note || '') + (b.author_found ? '<br>Author found by search: ' + esc(b.author_found) : '') + (srcs ? '<br>' + srcs : '') + '</p>' +
      '<div class="row-inline" style="margin-top:8px"><button class="btn primary" id="lb-save">Save changes</button><button class="btn danger" id="lb-del">Delete book</button></div></div></div></div>' +
      '<div class="card"><h2>Recipes from this book</h2>' + (linked(b.id).length ? '<ul class="lbrecs">' + linked(b.id).map(r => '<li><a data-rec="' + r.id + '">' + esc(r.name) + '</a>' + (r.page ? ' <span class="muted">p. ' + esc(r.page) + '</span>' : '') + ' <span class="pill">' + esc(tabLabel(r)) + '</span></li>').join('') + '</ul>' : '<p class="muted">None linked yet. Set Book and Page when you edit a recipe.</p>') + '</div>';
  }
  function bind() {
    const q = id => document.getElementById(id);
    if (q('lb-add')) q('lb-add').onclick = addBooks; if (q('lb-imp')) q('lb-imp').onclick = importFile;
    if (q('lb-rel')) q('lb-rel').onclick = async () => { if (dirty && !(await confirmBox('<h3>Discard your changes?</h3>', 'Discard', true))) return; dirty = false; LB.loaded = false; loadLib(true); };
    bindFinder();
    if (q('lb-retry')) q('lb-retry').onclick = async () => { try { await saveBooks(); await saveSeen(); toast('Saved to Drive'); show(); } catch (e) { toast('Still could not save: ' + e.message, true); } };
    const b = LB.books.find(x => x.id === LB.sel); if (!b || !q('lb-card')) return;
    ['lb-t', 'lb-a', 'lb-g', 'lb-e', 'lb-f', 'lb-c'].forEach(id => { q(id).oninput = q(id).onchange = () => { dirty = true; }; });
    q('lb-cover').onclick = () => showCover(b);
    document.querySelectorAll('#main [data-rec]').forEach(a => a.onclick = () => openRecipe(+a.dataset.rec));
    q('lb-save').onclick = async () => {
      const t = q('lb-t').value.trim(), a = q('lb-a').value.trim(); if (!t) { toast('A book needs a title', true); return; }
      Object.assign(b, { title: t, author: a || '(no author on cover)', good_for: q('lb-g').value.trim(), encyclopaedic: q('lb-e').checked, fallback_for: q('lb-e').checked ? (q('lb-f').value.trim() || null) : null, confirmed: q('lb-c').checked, edited: true });
      try { await saveBooks(); dirty = false; toast('Saved'); } catch (e) { toast('Saved on this device, but not to Drive yet: ' + e.message, true); }
      renderList(); show(true);
    };
    q('lb-del').onclick = async () => {
      if (!(await confirmBox('<h3>Delete “' + esc(b.title) + '”?</h3><p>The record and its cover are removed. The photo stays remembered, so it is not added again by mistake.</p>', 'Delete', true))) return;
      LB.books = LB.books.filter(x => x !== b); LB.sel = null; dirty = false;
      try { await saveBooks(); try { await Drive.libDel('cover-' + b.id + '.txt'); } catch (e) {} } catch (e) { toast('Deleted here, not yet in Drive: ' + e.message, true); }
      renderList(); show();
    };
  }
  async function showCover(b) {
    const o = document.createElement('div'); o.className = 'overlay'; o.innerHTML = '<div class="modal wide" style="text-align:center"><h3>' + esc(b.title) + '</h3><div id="lb-cv"><p class="muted">Loading the cover…</p></div><div class="row"><button class="btn primary">Close</button></div></div>';
    document.body.appendChild(o); const close = () => o.remove(); o.onclick = e => { if (e.target === o || e.target.tagName === 'BUTTON') close(); };
    try { o.querySelector('#lb-cv').innerHTML = '<img alt="Cover" style="max-width:100%;max-height:72vh;border-radius:6px" src="' + esc(await coverOf(b.id)) + '">'; }
    catch (e) { o.querySelector('#lb-cv').innerHTML = '<p class="sigwarn">The full cover could not be loaded (' + esc(e.message) + '). The thumbnail is shown instead.</p>' + (b.thumb ? '<img alt="" src="' + esc(b.thumb) + '">' : ''); }
  }
  document.getElementById('list').addEventListener('click', e => {
    const a = e.target.closest('a[data-book]'); if (!a) return;
    (async () => { if (dirty && !(await confirmBox('<h3>Discard your changes?</h3>', 'Discard', true))) return; dirty = false; LB.sel = a.dataset.book; renderList(); show(); })();
  });

  /* ---------- adding books by photo ---------- */
  async function addBooks() {
    if (!cfg().key) { toast('Add your API key first: Settings, AI & Library', true); V.stab = 'ai'; go('settings'); return; }
    if (!LB.loaded) { await loadLib(); if (!LB.loaded) { toast('The library has not loaded from Drive yet', true); return; } }
    const files = await modal('<h3>Add books</h3><p>Choose the front-cover photos (one book per photo). Each photo is checked against the photos and books you already have, then read by the AI, and you confirm each one.</p>' +
      '<input type="file" id="lb-files" accept="image/*" multiple><p class="help">Photos are sent to Anthropic for reading; nothing else leaves the app. Cost is a few pence per book.</p>' +
      '<label class="chk" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="lb-dupes" style="width:auto"> Skip the photo duplicate checks (re-shoots)</label>',
      [{ label: 'Cancel', value: null }, { label: 'Start', cls: 'primary', value: o => { const f = [...o.querySelector('#lb-files').files]; return f.length ? { f, dupes: o.querySelector('#lb-dupes').checked } : null; } }]);
    if (!files) return;
    const usage = { calls: 0, in: 0, out: 0, searches: 0 }, out = [];
    const prog = document.createElement('div'); prog.className = 'overlay'; prog.innerHTML = '<div class="modal"><h3>Adding books</h3><p id="lb-p">Starting…</p><div class="row"><button class="btn" id="lb-stop">Stop after this one</button></div></div>';
    document.body.appendChild(prog); let stop = false; prog.querySelector('#lb-stop').onclick = () => { stop = true; prog.querySelector('#lb-stop').disabled = true; };
    const say = t => { prog.querySelector('#lb-p').textContent = t; };
    for (let i = 0; i < files.f.length; i++) {
      if (stop) { out.push([files.f[i].name, 'not processed (stopped)']); continue; }
      const file = files.f[i], tag = (i + 1) + ' of ' + files.f.length + ': ' + file.name;
      try {
        say(tag + ' — checking'); const bmp = await decode(file), sha = await sha256(file), dh = dhash(bmp);
        const why = files.dupes ? null : checkPhoto(file.name, sha, dh);
        if (why) { out.push([file.name, 'REJECTED, ' + why]); continue; }
        say(tag + ' — reading the cover (this can take 10–30 seconds)');
        const { data, text } = await identify(b64of(drawTo(bmp, API_EDGE, 0)), usage);
        if (!data) { out.push([file.name, 'REJECTED, no usable reply from the AI']); continue; }
        const { rec, probs } = cleanRecord(data);
        if (probs.length || !['front_cover', 'spine'].includes(rec.kind)) { out.push([file.name, 'REJECTED, ' + (probs.join('; ') || 'photo is a ' + rec.kind) + (rec.source_note ? ' (' + rec.source_note + ')' : '')]); continue; }
        const dup = findBook(rec.title, rec.author);
        if (dup) { LB.seen.push({ name: file.name, sha256: sha, dhash: dh, book: dup.id, note: 're-shoot of existing book', added: nowIso() }); await saveSeen().catch(() => {}); out.push([file.name, 'REJECTED, same book as ' + label(dup.id) + ' (the AI read “' + rec.title + '”)']); continue; }
        prog.hidden = true; const ok = await confirmCard(rec, bmp, file.name); prog.hidden = false;
        if (!ok) { out.push([file.name, 'discarded by you']); continue; }
        const again = findBook(rec.title, rec.author); if (again) { out.push([file.name, 'REJECTED after edit, same book as ' + label(again.id)]); continue; }
        say(tag + ' — saving');
        const id = newId(file.name), cover = drawTo(bmp, COVER_EDGE, rec.rotate).toDataURL('image/jpeg', 0.82), thumb = drawTo(bmp, THUMB_EDGE, rec.rotate).toDataURL('image/jpeg', 0.8);
        await Drive.libPut('cover-' + id + '.txt', cover); LB.covers[id] = cover;
        LB.books.push({ id, title: rec.title, author: rec.author, encyclopaedic: rec.encyclopaedic, fallback_for: rec.fallback_for, good_for: rec.good_for, source_note: rec.source_note, sources: rec.sources, language: rec.language,
          author_found: rec.author_found, confidence: rec.confidence, content_basis: rec.content_basis, confirmed: true, edited: !!rec.edited, thumb, rc_recipes: [], added: nowIso() });
        LB.seen.push({ name: file.name, sha256: sha, dhash: dh, book: id, note: '', added: nowIso() });
        await saveBooks(); await saveSeen(); LB.sel = id; renderList();
        out.push([file.name, 'saved as “' + rec.title + '”']);
      } catch (e) { out.push([file.name, 'ERROR, ' + (e.message || e)]); if (/API 40[13]|No API key/.test(e.message || '')) break; }
    }
    prog.remove(); renderList(); show();
    const searchCost = usage.searches * 0.01, saved = out.filter(o => /^saved/.test(o[1])).length;
    await modal('<h3>Finished</h3><table>' + out.map(o => '<tr><td>' + esc(o[0]) + '</td><td>' + esc(o[1]) + '</td></tr>').join('') + '</table>' +
      (usage.calls ? '<p class="help">API calls: ' + usage.calls + '. Tokens in/out: ' + usage.in + ' / ' + usage.out + '. Web searches: ' + usage.searches + ' (about $' + searchCost.toFixed(2) + ')' + (saved ? '. About ' + Math.round((usage.in + usage.out) / saved) + ' tokens per saved book.' : '.') + '</p>' : ''), [{ label: 'OK', value: true, cls: 'primary' }]);
  }
  function confirmCard(rec, bmp, name) {
    const thumbOf = r => drawTo(bmp, 170, r).toDataURL('image/jpeg', 0.7);
    V.modalOpen = true;
    const p = modal('<h3>Is this your book?</h3><div class="lbgrid"><div><img id="lc-img" alt="" style="width:170px;border-radius:6px;display:block" src="' + thumbOf(rec.rotate) + '"><label class="f" style="margin-top:8px">Rotate (clockwise)<select id="lc-r">' +
      [0, 90, 180, 270].map(d => '<option ' + (d === rec.rotate ? 'selected' : '') + '>' + d + '</option>').join('') + '</select></label></div><div style="flex:1;min-width:240px">' +
      '<label class="f">Title<input id="lc-t" value="' + esc(rec.title) + '"></label><label class="f" style="margin-top:8px">Author<input id="lc-a" value="' + esc(rec.author) + '"></label>' +
      '<label class="f" style="margin-top:8px">Good for<textarea id="lc-g" rows="4">' + esc(rec.good_for) + '</textarea></label>' +
      '<div class="row-inline" style="margin-top:8px"><label class="chk" style="display:inline-flex;gap:6px;align-items:center"><input type="checkbox" id="lc-e" style="width:auto" ' + (rec.encyclopaedic ? 'checked' : '') + '> Encyclopaedic</label>' +
      '<label class="f" style="flex:1;min-width:140px">Fallback for<input id="lc-f" value="' + esc(rec.fallback_for || '') + '"></label></div>' +
      '<p class="help">' + chipConf(rec.confidence) + ' ' + chipBasis(rec.content_basis) + '<br>' + esc(rec.source_note) + (rec.author_found ? '<br>Author found by search: ' + esc(rec.author_found) : '') + '</p></div></div>',
      [{ label: 'Discard', value: false }, { label: 'Accept', cls: 'primary', value: o => {
        const g = id => o.querySelector(id), e = g('#lc-e').checked;
        const ed = g('#lc-t').value.trim() !== rec.title || g('#lc-a').value.trim() !== rec.author || g('#lc-g').value.trim() !== rec.good_for || e !== rec.encyclopaedic;
        Object.assign(rec, { title: g('#lc-t').value.trim(), author: g('#lc-a').value.trim() || '(no author on cover)', good_for: g('#lc-g').value.trim(), encyclopaedic: e, fallback_for: e ? (g('#lc-f').value.trim() || null) : null, rotate: +g('#lc-r').value, edited: ed });
        return !!rec.title;
      } }]);
    const o = [...document.querySelectorAll('.overlay')].pop(); if (o) { const s = o.querySelector('#lc-r'); if (s) s.onchange = () => { o.querySelector('#lc-img').src = thumbOf(+s.value); }; }
    return p.then(v => { V.modalOpen = false; return v; });
  }

  /* ---------- import of the file made by the laptop script ---------- */
  async function importFile() {
    const fs = await modal('<h3>Import library file</h3><p>Choose <code>rc-library-export.json</code>, made on the laptop with <code>python rc_library_add.py --export</code>. Books already in the library are skipped.</p><input type="file" id="lb-if" accept=".json,application/json">',
      [{ label: 'Cancel', value: null }, { label: 'Import', cls: 'primary', value: o => o.querySelector('#lb-if').files[0] || null }]);
    if (!fs) return;
    let j; try { j = JSON.parse(await fs.text()); } catch (e) { toast('That file is not valid JSON', true); return; }
    if (!j || j.format !== 'rc-library-export' || !Array.isArray(j.books)) { toast('That is not a library export file', true); return; }
    if (!LB.loaded) await loadLib();
    const prog = document.createElement('div'); prog.className = 'overlay'; prog.innerHTML = '<div class="modal"><h3>Importing</h3><p id="lb-p"></p></div>'; document.body.appendChild(prog);
    let added = 0, skipped = 0, failed = 0;
    for (let i = 0; i < j.books.length; i++) {
      const x = j.books[i]; prog.querySelector('#lb-p').textContent = (i + 1) + ' of ' + j.books.length + ': ' + x.title;
      if (LB.books.some(b => b.id === x.id) || findBook(x.title, x.author)) { skipped++; continue; }
      try {
        const cover = x.cover_data || ''; if (cover) { await Drive.libPut('cover-' + x.id + '.txt', cover); LB.covers[x.id] = cover; }
        const b = Object.assign({}, x); delete b.cover_data; b.thumb = b.thumb_data || b.thumb || ''; delete b.thumb_data; delete b.cover; b.rc_recipes = b.rc_recipes || [];
        LB.books.push(b); added++;
      } catch (e) { failed++; }
    }
    const known = new Set(LB.seen.map(s => s.sha256 + s.name)); (j.seen || []).forEach(s => { if (!known.has(s.sha256 + s.name)) LB.seen.push(s); });
    let msg = 'Imported ' + added + ' book' + (added === 1 ? '' : 's') + (skipped ? ', skipped ' + skipped + ' already present' : '') + (failed ? ', ' + failed + ' failed' : '');
    try { await saveBooks(); await saveSeen(); } catch (e) { msg += '. Not saved to Drive yet: ' + e.message; }
    prog.remove(); toast(msg, failed > 0); renderList(); show();
  }


  /* ---------- Where do I look? (5.5.0): rank the library's books for a dish or theme ----------
     Tiers: specialist/regional first, general books next, encyclopaedic fallbacks last. The AI ranks from the records only
     (title, author, good-for note, encyclopaedic flag and region, linked recipes); no web search, so a query costs well under a penny.
     The tier of a book is fixed by its record (an encyclopaedic book is always a fallback). Without a key, or if the API fails,
     a plain keyword match is used instead and says so. */
  const TIERS = [['specialist', 'Look here first', 'Specialist or regional books that match'], ['general', 'Worth a look', 'General books likely to cover it'], ['fallback', 'Fallback authorities', 'Encyclopaedic books for the tradition']];
  const FIND_SYS = "You help a British home cook decide which of his own cookbooks to look in for a dish, ingredient, course or theme. You see only the catalogue records below, not the books.\n\n" +
    "Rank books into three tiers:\n- specialist: the book's cuisine, region or subject specifically matches the request (a Polish book for bigos; a curing book for a cured duck starter; a baking book for rye bread).\n" +
    "- general: a general or chef's book that plausibly covers this course or kind of dish, without being specific to it.\n- fallback: encyclopaedic books only (marked ENC). Include one only when its region (fallback for) matches the request's cuisine, or when the request is about a classic of that tradition. They are the authority on how a dish is traditionally done.\n\n" +
    "Rules: a book counts as general for every course unless its title or note says it covers only one course or subject. Linked RC recipes are strong evidence. Never claim a specific recipe is in a book unless its note or linked recipes say so: write 'likely' or 'may' otherwise. Prefer traditional sources. " +
    "Return at most 6 specialist plus general books in total and at most 2 fallbacks; fewer is fine, and say so in note if nothing specialist exists. Do not pad with weak matches.\n\n" +
    "Reply with ONE JSON object only, no markdown:\n{\"understood\": string (max 15 words: what you took the request to mean, with cuisine/region if any), \"picks\": [{\"id\": string, \"tier\": \"specialist\"|\"general\"|\"fallback\", \"why\": string (max 25 words, British English)}], \"note\": string (max 30 words, or empty)}\nList picks best first within each tier.";
  const libBlock = () => 'THE LIBRARY (one book per line: id | title | author | language | ENC fallback-for, if encyclopaedic | good for | linked RC recipes)\n' +
    LB.books.map(b => [b.id, b.title, b.author, b.language || '', b.encyclopaedic ? 'ENC ' + (b.fallback_for || 'general') : '', (b.good_for || '').replace(/\s+/g, ' '), linkedNames(b).join('; ')].join(' | ')).join('\n');
  const tierOf = (b, t) => b.encyclopaedic ? 'fallback' : (t === 'specialist' ? 'specialist' : 'general');
  function tidyPicks(picks) {
    const seen = new Set(), out = [];
    (Array.isArray(picks) ? picks : []).forEach(p => { const b = p && LB.books.find(x => x.id === String(p.id)); if (!b || seen.has(b.id)) return; seen.add(b.id); out.push({ id: b.id, tier: tierOf(b, p.tier), why: String(p.why || '').trim() }); });
    const ord = { specialist: 0, general: 1, fallback: 2 };
    return out.map((p, i) => [p, i]).sort((a, b) => (ord[a[0].tier] - ord[b[0].tier]) || (a[1] - b[1])).map(x => x[0]);
  }
  async function aiFind(q) {
    const c = cfg();
    const r = await aiCall({ model: c.model, max_tokens: 1200, system: [{ type: 'text', text: FIND_SYS }, { type: 'text', text: libBlock(), cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: 'Request: ' + q }] });
    const text = (r.content || []).filter(b => b.type === 'text').map(b => b.text || '').join('');
    let j = null; const m = text.match(/\{[\s\S]*\}/); if (m) { try { j = JSON.parse(m[0]); } catch (e) {} }
    if (!j || !Array.isArray(j.picks)) throw new Error('the AI did not return a usable answer');
    const u = r.usage || {};
    return { picks: tidyPicks(j.picks), understood: String(j.understood || ''), note: String(j.note || ''), usage: { in: u.input_tokens || 0, out: u.output_tokens || 0, cached: u.cache_read_input_tokens || 0, wrote: u.cache_creation_input_tokens || 0 } };
  }
  /* keyword match: every query word that is in a book's title, note, region or linked recipes scores; title hits count double. */
  const STOP = new Set(['for', 'with', 'from', 'in', 'on', 'to', 'recipe', 'recipes', 'dish', 'dishes', 'how', 'make', 'making', 'some', 'something', 'good', 'book', 'books', 'traditional', 'classic']);
  const stem = w => w.length > 4 ? w.replace(/(es|s)$/, '') : w;
  function keywordFind(q) {
    const raw = norm(q).split(' ').filter(w => w.length > 2 && !STOP.has(w)), words = raw.map(stem);
    if (!words.length) return { picks: [], understood: '', note: 'No useful words to match. Try a dish, ingredient, course or country.' };
    const hits = (txt, w) => norm(txt).split(' ').map(stem).includes(w);
    const scored = LB.books.map(b => {
      let s = 0; const got = [];
      words.forEach(w => { const t = hits(b.title, w) ? 2 : 0, o = hits(b.good_for + ' ' + (b.fallback_for || '') + ' ' + linkedNames(b).join(' '), w) ? 1 : 0; if (t + o) { s += t + o; got.push(raw[words.indexOf(w)]); } });
      return { b, s, got };
    }).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
    const best = scored.length ? scored[0].s : 0;
    const picks = scored.filter(x => x.b.encyclopaedic ? x.b.fallback_for && words.some(w => hits(x.b.fallback_for, w)) : true).slice(0, 8)
      .map(x => ({ id: x.b.id, tier: x.b.encyclopaedic ? 'fallback' : (x.s >= Math.max(3, best) ? 'specialist' : 'general'), why: 'Matches: ' + x.got.join(', ') }));
    return { picks: tidyPicks(picks), understood: '', note: picks.length ? '' : 'No book mentions those words. The AI search understands dishes and regions better.' };
  }
  async function runFind() {
    const inp = document.getElementById('lb-fq'); const q = (inp ? inp.value : FD.q).trim(); if (!q) { toast('Type a dish, ingredient, course or theme', true); return; }
    FD.q = q; FD.busy = true; FD.err = ''; FD.res = null; FD.usage = null; FD.understood = ''; FD.note = ''; show(true);
    const useAi = !FD.noAi && cfg().key;
    try {
      const r = useAi ? await aiFind(q) : keywordFind(q);
      Object.assign(FD, { res: r.picks, understood: r.understood, note: r.note, usage: r.usage || null, mode: useAi ? 'ai' : 'kw' });
    } catch (e) {
      const r = keywordFind(q);
      Object.assign(FD, { res: r.picks, understood: '', note: r.note, mode: 'kw', err: 'The AI search failed (' + (e.message || e) + '), so this is a keyword match only.' });
    }
    FD.busy = false; show(true);
  }
  function finderHtml() {
    let h = '<div class="card" id="lb-find"><h2>✦ Where do I look?</h2><div class="row-inline"><input id="lb-fq" style="flex:1;min-width:220px" value="' + esc(FD.q) + '" placeholder="A dish, ingredient, course or theme, e.g. cold duck starter, Estonian rye bread" autocomplete="off">' +
      '<button class="btn primary" id="lb-fgo"' + (FD.busy ? ' disabled' : '') + '>' + (FD.busy ? 'Looking…' : 'Find books') + '</button>' + (FD.res || FD.err ? '<button class="btn" id="lb-fclr">Clear</button>' : '') + '</div>' +
      '<label class="chk" style="display:inline-flex;gap:6px;align-items:center;margin-top:6px"><input type="checkbox" id="lb-fnoai" style="width:auto"' + (FD.noAi || !cfg().key ? ' checked' : '') + (cfg().key ? '' : ' disabled') + '> Keyword match only (free, no AI)' + (cfg().key ? '' : ': no API key on this device') + '</label>';
    if (FD.busy) h += '<p class="muted">Ranking ' + LB.books.length + ' books…</p>';
    if (FD.err) h += '<p class="sigwarn">' + esc(FD.err) + '</p>';
    if (FD.res) {
      if (FD.understood) h += '<p class="help">Read as: ' + esc(FD.understood) + '</p>';
      if (!FD.res.length) h += '<p class="muted">No book in the library looks right for this.</p>';
      TIERS.forEach(([t, head, sub]) => {
        const ps = FD.res.filter(p => p.tier === t); if (!ps.length) return;
        h += '<h3 class="lbtier">' + esc(head) + ' <span class="muted">' + esc(sub) + '</span></h3>' + ps.map(p => {
          const b = LB.books.find(x => x.id === p.id); return '<a class="lbhit' + (LB.sel === b.id ? ' sel' : '') + '" data-hit="' + esc(b.id) + '">' + (b.thumb ? '<img alt="" src="' + esc(b.thumb) + '">' : '<span class="lbnoimg"></span>') +
            '<span><b>' + esc(b.title) + '</b> <span class="muted">' + esc(b.author) + '</span>' + (b.confirmed ? '' : ' <span class="pill" title="Not yet checked by you">?</span>') + '<br><span class="why">' + esc(p.why) + '</span></span></a>';
        }).join('');
      });
      if (FD.note) h += '<p class="help">' + esc(FD.note) + '</p>';
      const u = FD.usage; h += '<p class="help">' + (FD.mode === 'ai' ? 'Ranked by the AI from your records' + (u ? ' (tokens in/out ' + (u.in + u.cached + u.wrote) + ' / ' + u.out + (u.cached ? ', ' + u.cached + ' from cache' : '') + ')' : '') + '. It knows the books only by their good-for notes, so better notes give better answers.' : 'Keyword match only.') + '</p>';
    }
    return h + '</div>';
  }
  function bindFinder() {
    const q = id => document.getElementById(id); if (!q('lb-fq')) return;
    q('lb-fgo').onclick = runFind; q('lb-fq').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); runFind(); } };
    q('lb-fq').oninput = () => { FD.q = q('lb-fq').value; };
    q('lb-fnoai').onchange = () => { FD.noAi = q('lb-fnoai').checked; };
    if (q('lb-fclr')) q('lb-fclr').onclick = () => { Object.assign(FD, { q: '', res: null, err: '', usage: null, understood: '', note: '' }); show(true); q('lb-fq') && q('lb-fq').focus(); };
    document.querySelectorAll('#lb-find [data-hit]').forEach(a => a.onclick = async () => {
      if (dirty && !(await confirmBox('<h3>Discard your changes?</h3>', 'Discard', true))) return; dirty = false; LB.sel = a.dataset.hit; renderList(); show(true);
      const c = document.getElementById('lb-card'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
  /* Tools > Where do I look…: open the Library tab with the box focused */
  async function openFinder() {
    if (V.coll !== 'library') await setColl('library'); else if (V.page !== 'library') await go('library');
    if (V.coll !== 'library') return; if (!LB.loaded) await loadLib();
    const i = document.getElementById('lb-fq'); if (i) { i.scrollIntoView({ block: 'start' }); i.focus(); i.select(); }
  }


  /* ---------- Book and Page on recipes (5.6.0) ---------- */
  const tabLabel = r => { const c = r.collection === 'cheese' ? 'cheese' : collOf(r), x = COLLS.find(z => z[0] === c); return x ? x[1].replace(/^\S+\s/, '') : c; };
  function booksNow() { if (!LB.loaded) { try { const j = JSON.parse(ls.get(K.cache, 'null')); if (j && !LB.books.length) LB.books = j.books || []; } catch (e) {} } return LB.books; }
  async function ensure() { booksNow(); if (!LB.loaded) await loadLib(); return LB.books; }
  const bookOf = id => id ? booksNow().find(b => b.id === id) || null : null;
  const bookTitle = r => { const b = bookOf(r && r.book); return b ? b.title : (r && r.book_title) || ''; };
  function bookOptions(id) {
    const bs = booksNow().slice().sort((a, b) => sortKey(a).localeCompare(sortKey(b))), has = !id || bs.some(b => b.id === id);
    return '<option value="">(none)</option>' + (has ? '' : '<option value="' + esc(id) + '" selected>(book not in the library)</option>') +
      bs.map(b => '<option value="' + esc(b.id) + '"' + (b.id === id ? ' selected' : '') + '>' + esc(b.title) + (b.author && !/no author/i.test(b.author) ? ' (' + esc(b.author) + ')' : '') + '</option>').join('');
  }
  /* the line under a recipe's name: "From: title, p. 12", the title opening the book's record */
  const bookLine = r => !r || !r.book ? '' : '<div class="bookline">📚 From <a data-book-open="' + esc(r.book) + '">' + esc(bookTitle(r) || 'a book') + '</a>' + (r.page ? ', p. ' + esc(r.page) : '') + '</div>';
  /* fills a Book select and keeps the title snapshot on the draft; the select is refreshed once the library has loaded from Drive */
  function bindBookPick(sel, d, mark) {
    if (!sel) return; sel.innerHTML = bookOptions(d.book);
    sel.onchange = () => { d.book = sel.value; d.book_title = (bookOf(sel.value) || {}).title || ''; mark && mark(); };
    if (!LB.loaded) ensure().then(() => { if (document.body.contains(sel)) sel.innerHTML = bookOptions(d.book); }).catch(() => {});
  }
  async function openBook(id) {
    if (dirty && !(await confirmBox('<h3>Discard your changes?</h3>', 'Discard', true))) return; dirty = false;
    LB.sel = id; if (V.coll !== 'library') await setColl('library'); else { V.page = 'library'; render(); }
  }
  async function openRecipe(id) {
    const r = S.recipes.find(x => x.id === id); if (!r) return;
    if (dirty && !(await confirmBox('<h3>Discard your changes?</h3>', 'Discard', true))) return; dirty = false;
    if (r.collection === 'cheese') { Cheese.select(r.name); await setColl('cheese'); } else go('recipe', id);
  }
  document.addEventListener('click', e => { const a = e.target.closest('[data-book-open]'); if (a) { e.preventDefault(); openBook(a.dataset.bookOpen); } });

  /* ---------- settings panel ---------- */
  const settingsHtml = () => '<div class="card"><h2>AI (Claude API) and Library</h2><p class="help">Used to read recipes you import (cross-checked against this device), to read book covers, and for Where do I look? The key is kept in this browser on this device (not in Drive) and is sent only to Anthropic. Set a spend limit for the key in the Claude Console.</p>' +
    '<div class="form-grid"><label class="f">API key<input type="password" id="ai-key" autocomplete="off" placeholder="sk-ant-…"></label><label class="f">Model<input id="ai-model"></label><label class="f">Web searches per book (0–5)<input type="number" id="ai-srch" min="0" max="5"></label></div>' +
    '<div class="row-inline"><button class="btn primary" id="ai-save">Save</button><button class="btn" id="ai-test">Test API and web search</button></div><pre id="ai-out" class="rich" style="white-space:pre-wrap"></pre>' +
    '<label class="chk" style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="ai-imp" style="width:auto"> ✦ Read imported recipes with the AI as well as this device (cross-checked)</label>' +
    '<p class="help">Library files are kept in Drive under <b>Recipe Book Data / library</b>. Covers are stored there and are only fetched when you click a thumbnail.</p></div>';
  function bindSettings() {
    const q = id => document.getElementById(id); if (!q('ai-key')) return; const c = cfg();
    q('ai-key').placeholder = c.key ? '•••• saved (ends ' + c.key.slice(-4) + '), type to replace' : 'sk-ant-…'; q('ai-model').value = c.model; q('ai-srch').value = c.searches; q('ai-imp').checked = AIR.on(); q('ai-imp').disabled = !c.key; q('ai-imp').onchange = () => AIR.setOn(q('ai-imp').checked);
    q('ai-save').onclick = () => { const k = q('ai-key').value.trim(); if (k) ls.set(K.key, k); ls.set(K.model, q('ai-model').value.trim() || MODEL_DEF); ls.set(K.srch, String(Math.max(0, Math.min(5, +q('ai-srch').value || 0)))); q('ai-key').value = ''; toast('Saved on this device'); bindSettings(); };
    q('ai-test').onclick = async () => {
      const out = q('ai-out'); q('ai-save').click(); out.textContent = 'Testing…'; const cc = cfg(); let t = '';
      try { const r = await aiCall({ model: cc.model, max_tokens: 20, messages: [{ role: 'user', content: 'Reply with the single word OK.' }] }); t += '1. API reachable from the browser: yes. Reply: ' + (r.content || []).map(b => b.text || '').join('').trim() + ' (tokens ' + r.usage.input_tokens + ' in, ' + r.usage.output_tokens + ' out)\n'; }
      catch (e) { out.textContent = '1. API call failed: ' + e.message; return; }
      out.textContent = t + '2. Testing web search…';
      try { const r = await aiCall({ model: cc.model, max_tokens: 300, tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 1 }], messages: [{ role: 'user', content: 'Search the web for the capital of Lithuania and answer in one word.' }] });
        const n = (r.usage.server_tool_use && r.usage.server_tool_use.web_search_requests) || 0; t += '2. Web search: ' + (n ? 'works (' + n + ' search used). ' : 'the call worked but no search was made. ') + 'Answer: ' + (r.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim().slice(0, 80); }
      catch (e) { t += '2. Web search failed: ' + e.message; }
      out.textContent = t;
    };
  }

  const ai = { call: aiCall, hasKey: () => !!cfg().key, model: () => cfg().model };
  return { ai, show, renderList, addBooks, importFile, settingsHtml, bindSettings, openFinder, ensure, bookOptions, bookLine, bindBookPick, bookTitle, openBook, _t: { keywordFind, tidyPicks, libBlock, FD, sameBook, ratio, norm, dhash, ham, extractJson, cleanRecord, checkPhoto, LB, decode, drawTo, sha256, identify } };
})();
