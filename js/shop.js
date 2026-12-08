'use strict';
/* ====================== Shopping list and post-dinner review (5.16.0) ======================
   Shopping list: every ingredient of the menu's recipes, scaled to the table and combined across dishes (kg -> g,
   l -> ml; same name and unit family = one line), grouped by section, with what it is for and when to buy it
   (made-ahead dishes need it before their day; fish, herbs and salad leaves as late as possible). Tick-off is kept with
   the event. Store-cupboard staples are listed separately to check, not buy. ✦ Where to buy: the AI suggests a
   source only for uncommon items, from your shops in Settings > Kitchen.
   Post-dinner review: how it went, then each dish (keep / change / drop, time against the plan, how far it went, a
   note), what to change and what was left over. Saved with the event; can update the recipes (servings, total time,
   a dated note) in one step. */
const Shop = (function () {
  const SECTIONS = [['meat', 'Butcher: meat and poultry'], ['fish', 'Fishmonger'], ['dairy', 'Dairy and eggs'], ['veg', 'Fruit and vegetables'], ['herbs', 'Fresh herbs'], ['bakery', 'Bakery'],
    ['deli', 'Deli and specialist'], ['dry', 'Dry goods and tins'], ['spice', 'Spices'], ['drink', 'Drinks'], ['other', 'Other']];
  const RX = {
    fish: /\b(salmon|cod|haddock|hake|plaice|sole|trout|mackerel|herring|sardine|anchov|tuna|bass|bream|halibut|turbot|monkfish|prawn|shrimp|crab|lobster|mussel|clam|oyster|scallop|squid|octopus|caviar|roe|fish)\b/i,
    meat: /\b(beef|steak|mince|pork|lamb|mutton|veal|venison|bacon|ham|gammon|sausage|chorizo|salami|chicken|duck|goose|turkey|pheasant|partridge|pigeon|quail|rabbit|hare|liver|kidney|oxtail|tongue|caul|lard|suet|dripping|bones?|belly|shoulder|leg|breast|fillet|loin|chop)\b/i,
    dairy: /\b(milk|cream|butter|cheese|yog(h)?urt|cr[eè]me fra[iî]che|quark|smetana|kefir|egg|eggs|parmesan|mascarpone|ricotta|feta|mozzarella)\b/i,
    herbs: /\b(parsley|dill|basil|coriander|cilantro|mint|chives|tarragon|chervil|thyme|rosemary|sage|bay leaf|bay leaves|marjoram|oregano|lovage|sorrel)\b/i,
    veg: /\b(onion|shallot|garlic|leek|carrot|potato|celer|parsnip|turnip|swede|beetroot|beet|cabbage|kale|spinach|lettuce|salad|rocket|watercress|cucumber|tomato|pepper(s)? \(|courgette|aubergine|mushroom|pea(s)?|bean(s)? \(fresh|asparagus|fennel|artichoke|radish|horseradish|apple|pear|lemon|lime|orange|grape|berr|cherr|plum|apricot|peach|fig|rhubarb|quince|squash|pumpkin|sweetcorn|corn on|chilli|ginger root|fresh ginger)\b/i,
    bakery: /\b(bread|baguette|loaf|brioche|rolls?|pastry|puff pastry|filo|croissant)\b/i,
    spice: /\b(pepper(corns)?|paprika|cumin|coriander seed|caraway|nutmeg|mace|clove|cinnamon|cardamom|allspice|juniper|star anise|fenugreek|turmeric|saffron|curry powder|garam masala|mustard seed|fennel seed|chilli powder|cayenne|peppercorn|vanilla)\b/i,
    drink: /\b(wine|vodka|aquavit|akvavit|brandy|cognac|sherry|port|madeira|rum|whisky|gin|beer|cider|vermouth)\b/i,
    deli: /\b(capers|olives|anchovy fillets|cornichons|gherkins|sauerkraut|tahini|miso|truffle|hemp|quinoa|buckwheat|kasha|caul fat|saltpetre|cure #?\d|prague powder|casings?)\b/i
  };
  const STAPLE = /^(salt|sea salt|table salt|black pepper|white pepper|pepper|ground black pepper|sugar|caster sugar|granulated sugar|plain flour|flour|self[- ]raising flour|olive oil|vegetable oil|sunflower oil|rapeseed oil|oil|vinegar|white wine vinegar|water|ice|ice water|cold water|boiling water|stock cube|bicarbonate of soda|baking powder)$/i;
  const PERISH = /^(fish|herbs|veg)$/;
  const sectionOf = (name, kind) => { if (kind === 'meat') return 'meat'; for (const k of ['fish', 'meat', 'dairy', 'herbs', 'spice', 'bakery', 'deli', 'drink', 'veg']) if (RX[k].test(name)) return k; return /oil|vinegar|flour|sugar|rice|pasta|lentil|bean|chickpea|tin|can|stock|honey|jam|mustard|sauce|nut|almond|walnut|hazelnut|raisin|sultana|oat|semolina|polenta|cornflour/i.test(name) ? 'dry' : 'other'; };
  const norm = s => String(s || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/,.*$/, '').replace(/\s+/g, ' ').trim();
  const fam = u => { u = String(u || '').toLowerCase(); return u === 'kg' ? ['g', 1000] : u === 'g' ? ['g', 1] : u === 'l' || u === 'litres' || u === 'litre' ? ['ml', 1000] : u === 'ml' ? ['ml', 1] : [u, 1]; };
  const fmtQ = (q, u) => { if (q == null) return ''; if (u === 'g' && q >= 1000) return (Math.round(q / 10) / 100) + ' kg'; if (u === 'ml' && q >= 1000) return (Math.round(q / 10) / 100) + ' l'; return (q >= 10 ? Math.round(q) : Math.round(q * 10) / 10) + (u ? ' ' + u : ''); };
  const shops = () => (DP.kitchen().shops || 'Waitrose; Tesco; Sainsbury\'s; Lidl; Aldi; Morrisons; Biedronka (Polish); an Indian spice specialist; Portway (butcher); Williams Kitchen (fishmonger); Artisan Bread (baker)');

  /* ---------- the list ---------- */
  function build(e) {
    const P = Plan.build(e), dayOf = {}; [1, 2, 3].forEach(k => P.before[k].forEach(d => { dayOf[d.r.id] = k; }));
    const lines = {}, missing = [];
    e.courses.forEach(c => c.items.forEach(it => {
      if (it.kind !== 'recipe') { missing.push(it.text); return; }
      const r = recipeById(it.rid); if (!r) return;
      const s = (r.dp && r.dp.serves) || saltAnalysis(r, 1).serves || null, f = s ? e.covers / s : 1;
      SUB.expand(r).ingredients.forEach(i => {
        const n = norm(i.name); if (!n || /^(water|cold water|ice water|boiling water)$/.test(n)) return;
        const [u, mul] = fam(i.unit), key = n + '|' + u;
        const L = lines[key] = lines[key] || { key, name: i.name.replace(/\s*\(.*?\)\s*/g, ' ').trim(), unit: u, q: 0, anyQ: false, for: [], day: 0, kind: i.kind, staple: STAPLE.test(n) };
        if (i.amount != null) { L.q += i.amount * mul * f; L.anyQ = true; }
        const forName = i._from ? (recipeById(i._from) || {}).name + ' (for ' + r.name + ')' : r.name; if (!L.for.includes(forName)) L.for.push(forName);
        L.day = Math.max(L.day, dayOf[r.id] || 0);
      });
    }));
    const all = Object.values(lines).map(L => Object.assign(L, { sec: sectionOf(L.name, L.kind) }));
    return { buy: all.filter(L => !L.staple), staples: all.filter(L => L.staple), missing, P };
  }
  const buyBy = (L, e) => { const d = new Date(e.date); if (isNaN(d)) return ''; const k = L.day ? L.day + (PERISH.test(L.sec) ? 0 : 1) : (PERISH.test(L.sec) ? 0 : 1); d.setDate(d.getDate() - k); return (k === 0 ? 'on the day' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })) + (PERISH.test(L.sec) ? ' (fresh)' : ''); };

  function html(e) {
    const B = build(e), T = e.shopTicks || {}, src = e.shopSources || {};
    const row = L => '<tr class="' + (T[L.key] ? 'ticked' : '') + '"><td><input type="checkbox" data-shk="' + esc(L.key) + '"' + (T[L.key] ? ' checked' : '') + ' style="width:auto"></td><td><b>' + esc(L.name) + '</b>' +
      (src[L.key] ? '<br><span class="aistar">✦</span> <span class="help">' + esc(src[L.key]) + '</span>' : '') + '</td><td class="num">' + (L.anyQ ? esc(fmtQ(L.q, L.unit)) : '<span class="muted">as needed</span>') + '</td><td class="help">' + esc(L.for.join(', ')) + '</td><td class="help">' + esc(buyBy(L, e)) + '</td></tr>';
    let h = '<div class="card" id="shop-card"><h2>Shopping list</h2>';
    if (!B.buy.length && !B.staples.length) return h + '<p class="muted">Add recipes to the menu and their ingredients appear here.</p></div>';
    SECTIONS.forEach(([k, t]) => { const ls = B.buy.filter(L => L.sec === k).sort((a, b) => a.name.localeCompare(b.name)); if (!ls.length) return;
      h += '<h3 class="shsec">' + esc(t) + '</h3><table class="shop"><tbody>' + ls.map(row).join('') + '</tbody></table>'; });
    if (e.covers) h += '<h3 class="shsec">Wine</h3><p class="help">About ' + (Math.round(e.covers * (e.perHead || 1.5) * 10) / 10) + ' bottles in all' + (e.courses.some(c => c.drink && c.drink.wine) ? ': ' + e.courses.filter(c => c.drink && c.drink.wine).map(c => c.label + ': ' + c.drink.wine + (c.drink.share ? ' (' + c.drink.share + ')' : '')).join('; ') : '') + '.</p>';
    if (B.staples.length) h += '<details class="shsec"><summary>Store cupboard: check you have (' + B.staples.length + ')</summary><table class="shop"><tbody>' + B.staples.map(row).join('') + '</tbody></table></details>';
    if (B.missing.length) h += '<p class="sigwarn">⚠ Not included (still to find): ' + esc(B.missing.join(', ')) + '.</p>';
    h += '<p class="row-inline">' + (AIR.hasKey() ? '<button class="btn small" id="sh-src">✦ Where to buy the uncommon items</button>' : '') + '<button class="btn small" id="sh-print">Print the list</button><button class="btn small" id="sh-clear">Untick all</button></p>' +
      '<p class="help">Amounts are scaled to ' + e.covers + ' and added up across the dishes; "buy by" follows the cooking plan. Your shops are in Settings › Kitchen.</p></div>';
    return h;
  }
  function bind(e, redraw) {
    const card = document.getElementById('shop-card'); if (!card) return;
    card.querySelectorAll('input[data-shk]').forEach(c => c.onchange = () => { e.shopTicks = e.shopTicks || {}; if (c.checked) e.shopTicks[c.dataset.shk] = 1; else delete e.shopTicks[c.dataset.shk]; c.closest('tr').classList.toggle('ticked', c.checked); Store.put('parties/' + e.id + '.json', e); });
    const g = id => document.getElementById(id);
    if (g('sh-clear')) g('sh-clear').onclick = () => { e.shopTicks = {}; redraw(); };
    if (g('sh-print')) g('sh-print').onclick = () => { const w = window.open('', '_blank'); if (!w) { toast('The browser blocked the print window', true); return; }
      w.document.write('<!doctype html><meta charset="utf-8"><title>' + esc(e.name) + ' – shopping</title><style>body{font:14px system-ui;margin:24px}table{border-collapse:collapse;width:100%}td{border-bottom:1px solid #ccd;padding:4px 6px;vertical-align:top}.help,.muted{color:#556;font-size:12px}h3{margin:16px 0 4px}tr.ticked td{text-decoration:line-through;color:#889}button,.row-inline{display:none}</style><h1>' + esc(e.name) + ': shopping</h1>' + html(e).replace(/<input[^>]*>/g, '☐'));
      w.document.close(); setTimeout(() => w.print(), 300); };
    if (g('sh-src')) g('sh-src').onclick = async () => {
      const B = build(e), items = B.buy.map(L => L.key + ' | ' + L.name);
      const pt = progressToast('The AI is looking at where to buy the uncommon items…'); let j;
      try {
        const r = await Library.ai.call({ model: Library.ai.model(), max_tokens: 2000, system: 'You help a home cook in Stroud, Gloucestershire (UK) find uncommon ingredients. He needs no help with ordinary items any supermarket stocks. Reply with ONE JSON object only.',
          messages: [{ role: 'user', content: 'His shops: ' + shops() + '.\nShopping list (key | item):\n' + items.join('\n') + '\n\nFor UNCOMMON items only (things a large Waitrose or Tesco may well not have), reply {"items": [{"key": string (as given), "where": string (max 20 words: which of his shops is most likely to have it, else a specialist or online source by type, e.g. "a health-food shop" or "online: a sausage-making supplier"; say to order ahead if needed)}]}. Leave out everything ordinary.' }] });
        const t = (r.content || []).filter(b => b.type === 'text').map(b => b.text || '').join(''), s = t.indexOf('{'), en = t.lastIndexOf('}'); j = JSON.parse(t.slice(s, en + 1));
      } catch (x) { toast('The AI could not help: ' + (x.message || x), true); return; } finally { pt.done(); }
      e.shopSources = {}; (j.items || []).forEach(x => { if (x && x.key && x.where) e.shopSources[x.key] = String(x.where); });
      Store.put('parties/' + e.id + '.json', e); toast(Object.keys(e.shopSources).length ? Object.keys(e.shopSources).length + ' uncommon item(s) given a source (✦)' : 'Nothing uncommon on the list'); redraw();
    };
  }

  /* ---------- the post-dinner review ---------- */
  const HOW = [['great', 'Very well'], ['good', 'Well'], ['mixed', 'Mixed'], ['poor', 'Not well']];
  function reviewHtml(e) {
    const R = e.review, d = new Date(e.date), past = !isNaN(d) && d < new Date();
    let h = '<div class="card" id="rev-card"><h2>After the dinner</h2>';
    if (!R) return h + '<p class="muted">' + (past ? 'How did it go? A few questions to record it and improve the recipes.' : 'After the dinner, record how it went here.') + '</p><p><button class="btn small' + (past ? ' primary' : '') + '" id="rev-go">How did it go?</button></p></div>';
    h += '<p><b>' + esc((HOW.find(x => x[0] === R.how) || ['', ''])[1]) + '</b>' + (R.note ? ': ' + esc(R.note) : '') + ' <span class="muted">(' + esc(R.at || '') + ')</span></p>';
    h += '<ul class="planlist">' + (R.dishes || []).map(x => '<li>' + ({ keep: '✓', change: '✎', drop: '✕' }[x.verdict] || '·') + ' <b>' + esc(x.name) + '</b>' + (x.mins ? ' <span class="muted">' + (x.mins > 0 ? '+' : '') + x.mins + ' min against the plan</span>' : '') + (x.amount && x.amount !== 'right' ? ' <span class="muted">' + ({ short: 'not enough', over: 'too much' }[x.amount]) + '</span>' : '') + (x.note ? ': ' + esc(x.note) : '') + '</li>').join('') + '</ul>';
    if (R.change) h += '<p><b>Next time:</b> ' + esc(R.change) + '</p>'; if (R.left) h += '<p><b>Left over:</b> ' + esc(R.left) + '</p>';
    return h + '<p><button class="btn small" id="rev-go">Edit the review</button></p></div>';
  }
  async function review(e) {
    const R = e.review || {}, recs = []; e.courses.forEach(c => c.items.forEach(it => { if (it.kind === 'recipe') { const r = recipeById(it.rid); if (r && !recs.includes(r)) recs.push(r); } }));
    const prev = id => (R.dishes || []).find(x => x.id === id) || {};
    const sel = (name, opts, v) => '<select data-rv="' + name + '">' + opts.map(o => '<option value="' + o[0] + '"' + (v === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>';
    const body = '<h3>How did it go?</h3><div class="revq">' + HOW.map(x => '<label class="chk"><input type="radio" name="rv-how" value="' + x[0] + '" style="width:auto"' + (R.how === x[0] ? ' checked' : '') + '> ' + x[1] + '</label>').join(' ') + '</div>' +
      '<label class="f">In a sentence<input id="rv-note" value="' + esc(R.note || '') + '"></label>' +
      '<h4 style="margin:14px 0 4px">Each dish</h4><div class="revd">' + recs.map(r => { const p = prev(r.id); return '<div class="revrow" data-rid="' + r.id + '"><b>' + esc(r.name) + '</b><div class="row-inline">' +
        sel('verdict', [['keep', '✓ Keep as it is'], ['change', '✎ Change something'], ['drop', '✕ Would not make again']], p.verdict || 'keep') +
        '<label class="f" style="width:150px">Minutes over (+) or under (−) the plan<input data-rv="mins" inputmode="numeric" value="' + esc(p.mins || '') + '"></label>' +
        sel('amount', [['right', 'Quantity about right'], ['short', 'Not enough'], ['over', 'Too much']], p.amount || 'right') + '</div>' +
        '<input data-rv="note" placeholder="Note for this dish (optional)" value="' + esc(p.note || '') + '" style="width:100%;box-sizing:border-box"></div>'; }).join('') + '</div>' +
      '<label class="f" style="margin-top:10px">What would you change next time?<input id="rv-change" value="' + esc(R.change || '') + '"></label>' +
      '<label class="f" style="margin-top:8px">What was left over?<input id="rv-left" value="' + esc(R.left || '') + '"></label>' +
      '<label class="chk" style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="rv-apply" checked style="width:auto"> Update the recipes: add each dish note to its Notes, adjust the total time by the minutes over or under, and adjust Serves where the quantity was wrong</label>';
    const got = await modal('<div class="revwiz">' + body + '</div>', [{ label: 'Cancel', value: null }, { label: 'Save the review', cls: 'primary', value: o => {
      const how = (o.querySelector('input[name=rv-how]:checked') || {}).value || '';
      const dishes = [...o.querySelectorAll('.revrow')].map(x => { const v = k => x.querySelector('[data-rv="' + k + '"]').value.trim(); const m = parseInt(v('mins'), 10); return { id: +x.dataset.rid, name: x.querySelector('b').textContent, verdict: v('verdict'), mins: isFinite(m) ? m : 0, amount: v('amount'), note: v('note') }; });
      return { how, note: o.querySelector('#rv-note').value.trim(), dishes, change: o.querySelector('#rv-change').value.trim(), left: o.querySelector('#rv-left').value.trim(), apply: o.querySelector('#rv-apply').checked };
    } }]);
    if (!got) return;
    const apply = got.apply; delete got.apply; got.at = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    e.review = got; Store.put('parties/' + e.id + '.json', e);
    if (apply) {
      const when = new Date(e.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); let n = 0;
      for (const x of got.dishes) {
        const r = recipeById(x.id); if (!r) continue; const b = clone(r); let ch = false;
        const bits = [x.verdict === 'drop' ? 'would not make again' : x.verdict === 'change' ? 'change something' : '', x.amount === 'short' ? 'not enough for ' + e.covers : x.amount === 'over' ? 'too much for ' + e.covers : '', x.mins ? (x.mins > 0 ? '+' : '') + x.mins + ' min against the plan' : '', x.note].filter(Boolean);
        if (bits.length) { b.notes = (b.notes ? b.notes.replace(/\s+$/, '') + '\n\n' : '') + 'Dinner party ' + when + ' (' + e.name + '): ' + bits.join('; ') + '.'; ch = true; }
        if (b.dp && x.mins) { b.dp.total = Math.max(0, (b.dp.total || 0) + x.mins); ch = true; }
        if (b.dp && b.dp.serves && x.amount !== 'right') { const s0 = b.dp.serves, s1 = Math.max(1, Math.round(x.amount === 'short' ? s0 * 0.8 : s0 * 1.25)); if (s1 !== s0) { b.dp.serves = s1; ch = true; } }
        if (ch) { try { await api('PUT', '/api/recipes/' + r.id, b); n++; } catch (er) { toast(r.name + ': ' + er.message, true); } }
      }
      if (n) { await load(); toast('Review saved; ' + n + ' recipe' + (n === 1 ? '' : 's') + ' updated (History keeps the earlier versions)'); } else toast('Review saved');
    } else toast('Review saved');
    Parties.show();
  }
  function bindReview(e) { const b = document.getElementById('rev-go'); if (b) b.onclick = () => review(e); }
  return { html, bind, reviewHtml, bindReview };
})();
