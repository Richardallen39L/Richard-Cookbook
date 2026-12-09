'use strict';
/* ====================== Recipes used as ingredients (5.17.0) ======================
   An ingredient line can be another recipe: { rec: <recipe id>, amount: batches, unit: 'batch', follow: false }.
   amount is the number of batches for the dish as written; it scales with the dish. With follow ticked the batches
   follow the people instead: the dish's servings (times the scale) divided by the sub-recipe's own Serves.
   Expanded wherever amounts matter: salt and fat checks, the shopping list, and the cooking plan (where the
   sub-recipe becomes its own task with its own timings). A recipe cannot include itself, directly or round a loop.
   5.19.2: unit 'g' as well as 'batch': amount is grams of the made-up sub-recipe; batches = grams / the batch weight, the total of
   its ingredients in g, kg, ml or l (ml taken as g). Lines in other units cannot be weighed and are reported. */
const SUB = (function () {
  const isSub = i => i && i.rec != null && i.rec !== '';
  const servesOf = r => (r && r.dp && r.dp.serves) || (r && r.notes ? saltAnalysis(Object.assign({}, r, { ingredients: [] }), 1).serves : null) || null;
  /* batches of the sub-recipe for a line, at scale f of the parent */
  const G = { g: 1, kg: 1000, ml: 1, l: 1000, cl: 10 };
  function batchWeight(s, depth) {
    depth = depth || 0; let g = 0; const missing = [];
    if (!s || depth > 4) return { g, missing };
    (s.ingredients || []).forEach(j => {
      if (isSub(j)) { const t = recipeById(+j.rec), w = batchWeight(t, depth + 1); if (j.unit === 'g') g += j.amount || 0; else { g += (j.amount == null ? 1 : j.amount) * w.g; missing.push(...w.missing); } return; }
      if (j.amount == null) return; const k = G[String(j.unit || '').toLowerCase()];
      if (k) g += j.amount * k; else missing.push(j.name + (j.unit ? ' (' + j.unit + ')' : ''));
    });
    return { g, missing };
  }
  function batches(i, parent, f) {
    f = f == null ? 1 : f; const s = recipeById(+i.rec);
    if (i.unit === 'g') { const w = batchWeight(s); return w.g > 0 ? (i.amount == null ? 0 : i.amount) * f / w.g : 0; }
    if (i.follow && s) { const ps = servesOf(parent), ss = servesOf(s); if (ps && ss) return ps * f / ss; }
    return (i.amount == null ? 1 : i.amount) * f;
  }
  /* does `from` (directly or through its own sub-recipes) use `target`? */
  function uses(from, target, seen) {
    seen = seen || new Set(); if (!from || seen.has(from.id)) return false; seen.add(from.id);
    return (from.ingredients || []).some(i => isSub(i) && (+i.rec === target || uses(recipeById(+i.rec), target, seen)));
  }
  /* a copy of r with each sub-recipe line replaced by its ingredients, scaled (for the salt and fat checks and the shopping list) */
  function expand(r, depth) {
    depth = depth || 0; if (!r || !(r.ingredients || []).some(isSub) || depth > 4) return r;
    const out = [];
    r.ingredients.forEach(i => {
      if (!isSub(i)) { out.push(i); return; }
      const s = recipeById(+i.rec); if (!s) return;
      const b = batches(i, r, 1), x = expand(s, depth + 1);
      x.ingredients.forEach(j => out.push(Object.assign({}, j, { amount: j.amount == null ? null : j.amount * b, grp: '↳ ' + s.name + (j.grp ? ': ' + j.grp : ''), _from: s.id })));
    });
    return Object.assign({}, r, { ingredients: out });
  }
  /* the sub-recipes of r, with their batches at scale f (for the plan); nested ones are included */
  function parts(r, f, depth, acc) {
    acc = acc || []; depth = depth || 0; if (!r || depth > 4) return acc;
    (r.ingredients || []).forEach(i => { if (!isSub(i)) return; const s = recipeById(+i.rec); if (!s) return; const b = batches(i, r, f); acc.push({ r: s, batches: b, parent: r }); parts(s, b, depth + 1, acc); });
    return acc;
  }
  /* the editor: pick a recipe to add as an ingredient */
  async function pick(d) {
    const list = S.recipes.filter(r => r.id !== d.id && !(d.id && uses(r, d.id)) && r.collection !== 'cheese').sort((a, b) => a.name.localeCompare(b.name));
    let chosen = null;
    const p = modal('<h3>Add a recipe as an ingredient</h3><p class="help">For a sauce, dressing, stock or pastry made from its own recipe. It goes in as batches and scales with this dish.</p><input id="sr-q" placeholder="Type to filter…" autocomplete="off" style="width:100%;box-sizing:border-box"><div id="sr-l" class="pklist"></div>',
      [{ label: 'Cancel', value: null }, { label: 'Add', cls: 'primary', value: () => chosen }]);
    const o = [...document.querySelectorAll('.overlay')].pop(), L = o.querySelector('#sr-l'), Q = o.querySelector('#sr-q');
    const draw = () => { const q = Q.value.trim().toLowerCase(); L.innerHTML = list.filter(r => !q || r.name.toLowerCase().includes(q)).slice(0, 80).map(r => '<label class="pkrow"><input type="radio" name="sr" value="' + r.id + '" style="width:auto"> <span><b>' + esc(r.name) + '</b> <span class="muted">' + esc((COLL_NAME[collOf(r)] || '') + (servesOf(r) ? ' · serves ' + servesOf(r) : '')) + '</span></span></label>').join('') || '<p class="muted">No recipes match.</p>'; };
    Q.oninput = draw; L.onchange = e => { chosen = +e.target.value; }; draw(); Q.focus();
    const id = await p; if (!id) return null;
    const s = recipeById(id); return s ? { grp: '', name: s.name, amount: 1, unit: 'batch', note: '', kind: 'other', salt_frac: null, fat_frac: null, rec: s.id, follow: false } : null;
  }
  return { isSub, batchWeight, batches, expand, parts, pick, uses, servesOf };
})();
