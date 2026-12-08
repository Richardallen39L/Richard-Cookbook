'use strict';
/* ====================== AI reading with a cross-check (5.7.0) ======================
   When this device has an API key, an imported recipe is read twice: by this device's own reader (rules, and text
   recognition for photos and scans) and by the AI (which looks at photos and scanned pages directly). The AI's reading
   becomes the draft; every ingredient line is then compared with the device's reading:
     agree            -> no flag
     amount/unit differ -> flagged with both readings
     only the AI found it -> flagged
     only the device found it -> listed on the import card (not added: usually page furniture the AI rightly left out)
   The AI is told to copy what is written: no added, dropped, rounded or converted amounts. Reading only: no filling in. */
const AIR = (function () {
  const ON = 'rc.ai.import';
  const hasKey = () => Library.ai.hasKey();
  const on = () => hasKey() && localStorage.getItem(ON) !== 'off';
  const setOn = v => { try { localStorage.setItem(ON, v ? 'on' : 'off'); } catch (e) {} };

  const SYS = "You read recipes for a British home cook's recipe app (metric, UK English). You COPY what is written: never add, drop, round, scale or convert an amount, never invent an ingredient, step, time or temperature, and never add corn syrup or glucose syrup. " +
    "If the recipe is not in English, translate ingredient names, notes and the method into British English and give the original language. Reply with ONE JSON object only: no markdown fences, no commentary.";
  const ING = '"ingredients": [{"group": string (heading the line sits under, e.g. "Filling", else ""), "amount": number|null (as written; fractions as decimals, 1 1/2 -> 1.5; for a range give the lower figure and set check), "unit": string (as written, lower case: g, kg, ml, l, tsp, tbsp, cup, oz, lb, pinch, clove…; "" for a count), "name": string, "note": string (preparation, e.g. "finely chopped"; for a range, the range as written), "check": boolean (true if hard to read, a range, or ambiguous), "why": string (reason if check)}]';
  /* 5.7.1: a file may hold several recipes; each comes back separately, with the words it starts with so this device's
     text can be cut at the same places for the cross-check. */
  const MULTI = 'The source may hold more than one recipe. A separate recipe has its own ingredients or its own method; a sauce, filling or component that is used inside another recipe (e.g. a tahini sauce for falafel) belongs to that recipe as an ingredient group, not a recipe of its own. ' +
    'If ingredients appear only in the method prose, list them, with an amount only where a number is written (for words like "a couple" or "a glug" give amount null, put the words in note and set check).\n' +
    'Reply {"recipes": [one object per recipe, in the order they appear]}. Each recipe object also has "starts_with": string (the first 3 to 8 words of the recipe in the source, copied exactly: its title line, or its first line if it has no title) and "name_from": "title" | "text" (text if the source gives it no title and you named it from the text).\n';
  function promptFor(kind, ctx) {
    if (kind === 'cheese') return MULTI + 'Read the cheese recipe(s). Each recipe object:\n{"name": string, "language": string, "translated": boolean, ' + ING + ',\n' +
      ' "steps": [{"text": string, "minutes": number|null (only if a time is written for this step; for a range the longer end), "temp_c": number|null (only if written; convert °F to °C), "ph": string|null (only if written), "alongside": boolean (true if the step runs alongside the previous one)}],\n' +
      ' "ageing": [{"text": string, "days": number|null (only if written; weeks x7, months x30), "temp_c": number|null}] (maturing or ageing stages after the make, [] if none),\n "notes": string}';
    const tabs = ctx.tabs.map(t => t.id + ' (' + t.label + ')').join(', ');
    const cats = ctx.tabs.map(t => t.id + ': ' + ((ctx.cats[t.id] || []).join(', ') || '(none)')).join('; ');
    return MULTI + 'Read the recipe(s). Each recipe object:\n{"name": string, "language": string, "translated": boolean, "tab": one of [' + tabs + '], "category": one of the categories listed for that tab, or "" (' + cats + '), ' + ING + ',\n "steps": [string] (the method, one step per item, as written), "notes": string (anything else worth keeping: yield, storage, tips)}';
  }

  /* pictures for the AI: the photo itself, or the first pages of a scanned PDF */
  async function jpeg(src, edge) {
    const w = src.width, h = src.height, s = Math.min(1, edge / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  }
  async function picturesOf(file, scanned) {
    if (!file) return [];
    const ext = (file.name.match(/\.[^.]+$/) || [''])[0].toLowerCase();
    if (IMG_EXT.includes(ext)) {
      let bmp; try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { bmp = await createImageBitmap(file); }
      return [await jpeg(bmp, 1568)];
    }
    if (ext === '.pdf' && scanned) { const pc = await pdfPageCanvases(await file.arrayBuffer(), 4); const out = []; for (const c of pc.canvases) out.push(await jpeg(c, 1568)); return out; }
    return [];
  }
  function parseJson(t) {
    const s = t.indexOf('{'), e = t.lastIndexOf('}'); if (s < 0 || e < s) return null;
    try { return JSON.parse(t.slice(s, e + 1)); } catch (x) { return null; }
  }
  /* kind: 'recipe' or 'cheese'. Returns { json, usage, pictures } */
  async function read(kind, text, file, scanned, ctx) {
    const pics = await picturesOf(file, scanned);
    const content = pics.map(b => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b } }));
    content.push({ type: 'text', text: promptFor(kind, ctx || {}) + (pics.length ? '\n\nThe recipe is in the picture' + (pics.length > 1 ? 's (pages in order)' : '') + '.' : '\n\nRECIPE TEXT:\n' + text) });
    const r = await Library.ai.call({ model: Library.ai.model(), max_tokens: 6000, system: SYS, messages: [{ role: 'user', content }] });
    const out = (r.content || []).filter(b => b.type === 'text').map(b => b.text || '').join('');
    const j0 = parseJson(out), recipes = j0 && (Array.isArray(j0.recipes) ? j0.recipes : Array.isArray(j0.ingredients) ? [j0] : null);
    if (!recipes || !recipes.length) throw new Error('the AI did not return a usable reading');
    recipes.forEach(json => {
      json.ingredients = (Array.isArray(json.ingredients) ? json.ingredients : []).filter(i => i && String(i.name || '').trim());
      json.ingredients.forEach(i => { if (/\b(corn|glucose)\s+syrup\b/i.test(String(i.name))) { i.check = true; i.why = (i.why ? i.why + '; ' : '') + 'corn or glucose syrup: make sure it is in the original, and swap it if you prefer'; } });
    });
    const u = r.usage || {}; return { recipes, json: recipes[0], usage: { in: u.input_tokens || 0, out: u.output_tokens || 0 }, pictures: pics.length };
  }

  /* cut this device's text where each recipe starts (null for a recipe whose start cannot be found) */
  function split(text, recs) {
    if (recs.length === 1) return [text];
    const pos = []; let from = 0;
    recs.forEach(r => {
      const w = String(r.starts_with || r.name || '').split(/\s+/).map(x => x.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean).slice(0, 8); let at = -1;
      if (w.length) { const re = new RegExp(w.join('[^\\p{L}\\p{N}]*'), 'giu'); re.lastIndex = from; const m = re.exec(text); if (m) { at = m.index; from = at + 1; } }
      pos.push(at);
    });
    return recs.map((r, k) => { if (pos[k] < 0) return null; let end = text.length; for (let j = k + 1; j < pos.length; j++) if (pos[j] > pos[k]) { end = pos[j]; break; } return text.slice(pos[k], end); });
  }
  /* ---------- the cross-check ---------- */
  const UNIT = { g: 'g', gm: 'g', gms: 'g', gr: 'g', gram: 'g', grams: 'g', kg: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg', ml: 'ml', millilitre: 'ml', millilitres: 'ml', milliliter: 'ml', milliliters: 'ml',
    l: 'l', litre: 'l', litres: 'l', liter: 'l', liters: 'l', ltr: 'l', tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp', t: 'tsp', tbsp: 'tbsp', tbs: 'tbsp', tbl: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp', T: 'tbsp',
    cup: 'cup', cups: 'cup', oz: 'oz', ounce: 'oz', ounces: 'oz', lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb', pinch: 'pinch', pinches: 'pinch' };
  const canon = u => { const x = String(u || '').trim().replace(/\.$/, ''), l = x.toLowerCase(); return UNIT[x] || UNIT[l] || (l.length > 3 ? l.replace(/(ches|shes)$/, m => m.slice(0, -2)).replace(/s$/, '') : l); };
  const base = (a, u) => a == null ? null : u === 'kg' ? [a * 1000, 'g'] : u === 'l' ? [a * 1000, 'ml'] : [a, u];
  const words = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z ]/g, ' ').split(/\s+/).filter(w => w.length > 2).map(w => w.length > 4 ? w.replace(/(es|s)$/, '') : w);
  function likeness(a, b) {
    const A = new Set(words(a)), B = new Set(words(b)); if (!A.size || !B.size) return 0;
    let n = 0; A.forEach(w => { if (B.has(w)) n++; }); return n / Math.min(A.size, B.size);
  }
  const show = i => ((i.amount == null ? '' : +(+i.amount).toFixed(3) + ' ') + (i.unit || '')).trim() || 'no amount';
  /* ai, dev: arrays of { name, amount, unit, _flag }. Flags the ai lines in place. */
  function cross(ai, dev) {
    const res = { agree: 0, differ: 0, aiOnly: 0, devOnly: [], checked: dev.length > 0 };
    if (!dev.length) return res;
    const used = new Set();
    ai.forEach(i => {
      let best = -1, bs = 0;
      /* best name match; where names match equally well, the line with the same amount wins (tahini v. tahini sauce) */
      const sameAmt = d => { const x = base(i.amount, canon(i.unit)), y = base(d.amount, canon(d.unit)); return x && y && x[1] === y[1] && Math.abs(x[0] - y[0]) <= 0.01 * Math.max(x[0], y[0], 1e-9); };
      dev.forEach((d, k) => { if (used.has(k)) return; const s = likeness(i.name, d.name) + (sameAmt(d) ? 0.05 : 0); if (s > bs) { bs = s; best = k; } });
      const add = f => { i._flag = (i._flag ? i._flag + '; ' : '') + f; };
      if (best < 0 || bs < 0.5) { res.aiOnly++; add('only the AI read this line: check it against the original'); return; }
      used.add(best); const d = dev[best];
      const x = base(i.amount, canon(i.unit)), y = base(d.amount, canon(d.unit));
      const same = (!x && !y) || (x && y && x[1] === y[1] && Math.abs(x[0] - y[0]) <= 0.01 * Math.max(Math.abs(x[0]), Math.abs(y[0]), 1e-9));
      if (same) res.agree++;
      else { res.differ++; add('the two readings differ: the AI read ' + show(i) + ', this device read ' + show(d) + '. Check the original'); }
    });
    dev.forEach((d, k) => { if (!used.has(k)) res.devOnly.push((show(d) === 'no amount' ? '' : show(d) + ' ') + d.name); });
    return res;
  }
  function summary(cc, usage, extra, where) {
    const L = [];
    if (cc.nosplit) L.push('No cross-check for this recipe: its start could not be found in this device\u2019s reading, so every amount comes from the AI alone. Check each one against the original.');
    else if (!cc.checked) L.push('No cross-check: this device’s reader found no ingredient lines, so every amount comes from the AI alone. Check each one against the original.');
    else L.push('Cross-check with this device’s reader: ' + cc.agree + ' line' + (cc.agree === 1 ? '' : 's') + ' agree' + (cc.differ ? ', ' + cc.differ + ' differ' : '') + (cc.aiOnly ? ', ' + cc.aiOnly + ' found only by the AI' : '') + (cc.differ || cc.aiOnly ? (where || ' (flagged ⚠ below)') : '') + '.');
    if (extra) L.push(extra);
    if (usage) L.push('AI tokens in/out: ' + usage.in + ' / ' + usage.out + '.');
    return L;
  }
  return { hasKey, on, setOn, read, split, cross, summary };
})();
