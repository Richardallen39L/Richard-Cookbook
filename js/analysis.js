'use strict';
/* ====================== calculation engine ====================== */
const CURE_SALT = 0.9375, CURE_NITRITE = 0.0625;      // Cure #1: 93.75% salt, 6.25% sodium nitrite
const CURE2_SALT = 0.8975, CURE2_NITRATE = 0.04;      // Cure #2: 89.75% salt, 6.25% sodium nitrite, 4% sodium nitrate
const units = () => (S && S.settings.units) || {g:1};
const targets = () => Object.assign({fresh:[1.5,1.8], cured:[2,2.5], dry:[3,3.6]}, S && S.settings.salt_targets);   // dry = dry-fermented (5.20.2)
function gramsOf(i, f) {
  if (i.amount == null || isNaN(i.amount)) return null;
  const u = units()[String(i.unit || '').trim().toLowerCase()];
  return u == null ? null : i.amount * f * u;
}
function saltFrac(i) {
  if (i.kind === 'salt') return 1;
  if (i.kind === 'cure') return CURE_SALT;
  if (i.kind === 'cure2') return CURE2_SALT;
  if (i.kind === 'saltmix') return i.salt_frac == null ? null : i.salt_frac;
  return 0;
}
/* ====================== salt and fat analysis ====================== */
const NORMS_VERSION = 6;
// [words in the name, salt % by weight, fat % by weight, weight of one item (g), salt % when used as a made-up liquid]. null = not set.
const NORM_ROWS = [
  ['soy sauce',14,0],['fish sauce',25,0],['worcestershire',6,0],['stock cube',5,0,10,0.25],['bouillon',5,0,10,0.25],['oxo',5,0,10,0.25],['knorr',5,0,10,0.25],['stock',0.25,0],['miso',11,6],['marmite',11,0],
  ['anchov',8,10],['caper',8,1],['olive',4,12],['olive oil',0,100],['bacon',3.5,20],['pancetta',3.5,30],['gammon',3,6],['ham',3.5,5],['chorizo',4,35],['salami',5,33],['sausage',2,25],['black pudding',1.2,22],['smoked salmon',3.5,10],['gravlax',3.5,10],
  ['cheese',1.7,30],['parmesan',1.8,28],['pecorino',3,32],['cheddar',1.7,34],['feta',2.8,20],['halloumi',2.7,25],['mozzarella',0.5,17],['brie',1.5,29],['cream cheese',0.8,31],['cottage cheese',0.8,4],['paneer',0.5,22],
  ['salted butter',1.5,82],['butter',0.02,82],['margarine',1.2,80],['oil',null,100],['lard',null,100],['dripping',null,100],['suet',null,85],['ghee',null,99],['duck fat',null,99],['goose fat',null,99],['shortening',null,100],
  ['back fat',null,100],['backfat',null,100],['fat back',null,100],['fatback',null,100],['pork fat',null,85],['beef fat',null,85],['lamb fat',null,85],['fat trim',null,85],['pork belly',null,26.8],['belly pork',null,26.8],
  ['double cream',0.1,48],['single cream',0.1,19],['whipping cream',0.1,39],['heavy cream',0.1,36],['cream',0.1,35],['creme fraiche',0.1,30],['sour cream',0.1,20],['soured cream',0.1,20],
  ['milk',0.1,3.6],['semi-skimmed',0.1,1.7],['skimmed milk',0.1,0.3],['buttermilk',0.2,1],['yogurt',0.1,3.5],['yoghurt',0.1,3.5],['greek yogurt',0.1,9],['greek yoghurt',0.1,9],
  ['ketchup',2,0],['tomato puree',0.4,0],['mustard',3.5,4],['mustard seed',0,28],['mustard powder',0,12],['mayonnaise',1.5,75],['bread',1.2,3],['breadcrumb',1.5,3],['sauerkraut',1.5,0],['kimchi',2,0],['gherkin',2.5,0],['pickle',2.5,0],['curry paste',5,12],['pesto',2,35],['tapenade',4,30],['hummus',1,15],
  ['egg yolk',0.12,27,18],['egg white',0.3,0,33],['egg',0.4,9.5,50],
  ['hazelnut',null,63],['almond',null,55],['pistachio',null,45],['walnut',null,69],['cashew',null,48],['peanut',null,50],['pine nut',null,68],['sesame',null,58],['tahini',null,58],['peanut butter',0.5,50],['coconut milk',null,17],['coconut',null,62],['chestnut',null,3],['avocado',null,19,150],
  ['chicken breast',0.2,2,150],['chicken thigh',0.2,10,100],['chicken',0.2,8],['duck leg',0.2,25,250],['duck breast',0.2,12],['duck',0.2,18],['venison mince',0.2,5],['venison',0.2,3],['lamb',0.2,20],['beef mince',0.2,15],['beef',0.2,10],['pork shoulder',0.2,24.3],['pork loin',0.2,17.4],['pork fillet',0.2,3],['pork',0.2,15],['liver',0.2,5],['rabbit',0.2,4,1000],['pheasant',0.2,2],
  ['salmon',0.2,12],['trout',0.2,6],['cod',0.2,1],['haddock',0.2,1],['plaice',0.2,1],['sole',0.2,1],['prawn',0.7,1],['tuna',0.3,1],
  ['full cream',0.1,3.6],['whole milk',0.1,3.6],['full fat milk',0.1,3.6],['cream of tartar',null,0],['ice cream',0.2,11],['chick pea',0.3,3],['salmon fillet',0.2,12,175],['plaice fillet',0.2,1,100],['sole fillet',0.2,1,90],['veal',0.2,4],['blood',0.3,0.5],['lean',0.2,5],['lean pork',0.2,5],['lean beef',0.2,5],
  ['port',null,0],['green giant',null,0.2],['gelee',null,0],['cure',null,0],['gelatine',null,0],['cornflour',null,1],['raisin',null,0.5],['bulghur',null,1.5],['bulgur',null,1.5],['jaggery',null,0],['tagliatelle',null,1.5],['plum',null,0.2],['squash',null,0.2],['lettuce',null,0.3],['parsley',null,0.8],['coriander',null,0.5],
  ['water',null,0],['ice',null,0],['wine',null,0],['cider',null,0],['beer',null,0],['vinegar',null,0],['sugar',null,0],['honey',null,0],['treacle',null,0],['syrup',null,0],['apple juice',null,0],['rusk',1.5,1.5],['oatmeal',null,8],['oat',null,8],['groats',null,3],['cabbage',null,0.3],['asparagus',null,0.2],['bean',null,0.5],['pea',null,0.5],['spinach',null,0.7],['sorrel',null,0.7],['brinjal',null,0.2],['chillies',null,0.4,10],
  ['flour',null,1.5],['rice',null,1],['pasta',null,1.5],['couscous',null,1.5],['lentil',null,1],['chickpea',0.3,3],['chocolate',null,30],['dark chocolate',null,35],
  ['spring onion',null,null,15],['onion',null,null,150],['shallot',null,null,30],['garlic',null,null,5],['carrot',null,null,80],['potato',null,0.2,150],['cherry tomato',null,null,15],['tomato',null,null,100],['red pepper',null,null,150],['green pepper',null,null,150],['yellow pepper',null,null,150],['celery',null,null,40],['leek',null,null,150],['lemon',null,null,100],['lime',null,null,60],['orange',null,null,200],['apple',null,null,150],['chilli',null,null,10],['mushroom',null,null,20],['aubergine',null,null,300],['courgette',null,null,200],['cucumber',null,null,300]
];
const VEG_FAT = { 'spring onion': 0.5, onion: 0.1, shallot: 0.1, garlic: 0.5, carrot: 0.3, tomato: 0.3, 'cherry tomato': 0.3, 'red pepper': 0.3, 'green pepper': 0.3, 'yellow pepper': 0.3, celery: 0.2, leek: 0.5, lemon: 0.3, lime: 0.2, orange: 0.1, apple: 0.4, chilli: 0.4, mushroom: 0.5, aubergine: 0.2, courgette: 0.4, cucumber: 0.1 };
// Spices, herbs and a few odds and ends, added in list version 5 (everyday figures per 100 g from standard food tables: [words in the name, salt %, fat %]).
// Dried and fresh herbs have separate rows: the longer match wins, so "Dried thyme" uses the dried figures and plain "Thyme" the fresh ones.
const SPICE_ROWS = [
  ['black pepper',0.05,3.3],['white pepper',0.1,2.1],['peppercorn',0.05,3.3],['paprika',0.2,13],['cumin',0.4,22],['cayenne',0.1,17],['curry powder',0.1,14],
  ['turmeric',0.1,3.3],['cinnamon',0,1.2],['cardamom',0,6.7],['nutmeg',0,36],['mace',0.2,32],['allspice',0.2,8.7],['fennel seed',0.2,15],['caraway',0,14.6],
  ['juniper',0,1],['star anise',0,16],['saffron',0.1,5.9],['fenugreek',0.1,6.4],['ground ginger',0.1,4.2],['fresh ginger',0,0.8],
  ['dried thyme',0.1,7.4],['thyme',0,1.7],['dried marjoram',0.2,7],['marjoram',0,0.3],['dried oregano',0.1,10.3],['oregano',0,4.3],['dried sage',0,12.7],['sage',0,3],
  ['dried rosemary',0,15.2],['rosemary',0,5.9],['bay lea',0.1,8.4],['dried basil',0,4.1],['basil',0,0.6],['dried mint',0,6],['mint',0,0.9],['dried dill',0.1,4.4],['dill',0,1.1],
  ['dried tarragon',0.1,7.2],['tarragon',0,3],['chives',0,0.7],['dextrose',0,0],['brandy',0,0],['barley',0,1.2],['morel',0,0.5],['casing',0,0],['starter culture',0,0],['bactoferm',0,0]
];
const SPICE_MATCHES = SPICE_ROWS.map(r => r[0]);
const DEFAULT_NORMS = NORM_ROWS.concat(SPICE_ROWS).map(r => { const o = { match: r[0] }; if (r[1] != null) o.salt = r[1]; if (r[2] != null) o.fat = r[2]; if (r[3] != null) o.each = r[3]; if (r[4] != null) o.liquid = r[4]; if (o.fat == null && VEG_FAT[o.match] != null) o.fat = VEG_FAT[o.match]; return o; });
const DEFAULT_COUNT_UNITS = { clove: 5, stalk: 40, slice: 25, bunch: 30, handful: 30, tin: 400, can: 400, head: 50, piece: 50, nest: 60, pinch: 0.4, sprig: 1 };
const SALT_SPOON = { tsp: 6, tbsp: 18, dssp: 10 };
const VOLUME_UNITS = new Set(['ml', 'l', 'cl', 'dl', 'litre', 'litres', 'liter', 'liters', 'cup', 'cups', 'pint', 'pints', 'pt', 'quart', 'quarts', 'gallon', 'gallons']);
const CUT_NORMS = ['pork loin', 'pork shoulder', 'pork belly', 'belly pork', 'back fat', 'backfat', 'fat back', 'fatback'];
let NORMS_EFF = DEFAULT_NORMS;
// Rows changed in list version 6. A saved row is only updated if it still has exactly the old figures, so anything you have edited is left alone.
const ROW_FIXES = [
  { match: 'egg', old: { salt: 0.3, fat: 10, each: 55 }, new: { salt: 0.4, fat: 9.5, each: 50 } }, { match: 'œufs entiers', old: { salt: 0.3, fat: 10, each: 55 }, new: { salt: 0.4, fat: 9.5, each: 50 } },
  { match: 'egg yolk', old: { salt: 0, fat: 27, each: 18 }, new: { salt: 0.12, fat: 27, each: 18 } }, { match: 'butter', old: { salt: null, fat: 82 }, new: { salt: 0.02, fat: 82 } }, { match: 'beurre', old: { salt: 0, fat: 82 }, new: { salt: 0.02, fat: 82 } }
];
function effNorms() {
  const saved = S && S.settings.ingredient_norms;
  if (!Array.isArray(saved) || !saved.length) return DEFAULT_NORMS;
  if ((S.settings.norms_version || 1) >= NORMS_VERSION) return saved.filter(u => u.match !== 'salt');
  const sv = S.settings.norms_version || 1;
  if (sv >= 3 && sv <= 5) {   // 3 -> 4: the pork cut and back fat rows changed; 4 -> 5: spice and herb rows added; 5 -> 6: egg and butter figures checked against food tables. Everything else you saved is kept.
    let list = saved.filter(u => u.match !== 'salt');
    if (sv === 3) list = list.filter(u => !CUT_NORMS.includes(u.match)).concat(DEFAULT_NORMS.filter(x => CUT_NORMS.includes(x.match)));
    if (sv <= 4) { const have = new Set(list.map(u => u.match)); list = list.concat(DEFAULT_NORMS.filter(x => SPICE_MATCHES.includes(x.match) && !have.has(x.match))); }
    return list.map(u => { const f = ROW_FIXES.find(x => x.match === u.match && Object.keys(x.old).every(k => (u[k] == null ? null : u[k]) === (x.old[k] == null ? null : x.old[k]))); return f ? Object.assign({}, u, f.new) : u; });
  }
  // saved by an older version: use the built-in list (corrected) and keep only the rows you added yourself
  const known = new Set(DEFAULT_NORMS.map(x => x.match));
  return DEFAULT_NORMS.concat(saved.filter(u => u.match && u.match !== 'salt' && !known.has(u.match)));
}
const getNorms = () => NORMS_EFF;
const countUnits = () => (S && S.settings.count_units && typeof S.settings.count_units === 'object' ? S.settings.count_units : DEFAULT_COUNT_UNITS);
const plain = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
let _normSrc = null, _normRx = [];
function normRx() {
  const n = getNorms(); if (n === _normSrc) return _normRx;
  _normSrc = n; _normRx = n.map(x => ({ x, rx: new RegExp('(^|[^a-z])' + plain(x.match).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), len: String(x.match || '').trim().length })).filter(o => o.len > 0);
  return _normRx;
}
function normRowFor(name, key) { const n = plain(name); let best = null; for (const o of normRx()) { if (o.x[key] == null || o.x[key] === '') continue; if (o.rx.test(n) && (!best || o.len > best.len)) best = o; } return best ? best.x : null; }
const normFor = (name, key) => { const r = normRowFor(name, key); return r ? +r[key] : null; };
const isSaltWord = n => /\bsalt\b/i.test(n) && !/unsalted|low[- ]salt|reduced[- ]salt|no[- ]added[- ]salt|salt[- ]free|salt[- ]reduced/i.test(n);
const PINCH_RX = /^(?:an? |one |1 )?(?:small |large |good |big |generous )?pinch(?:es)?\b/i;
function ingWeight(i, f, saltWord) {
  let amt = i.amount, u = String(i.unit || '').trim().toLowerCase();
  if (amt == null && PINCH_RX.test(String(i.name || '').trim())) { amt = 1; u = 'pinch'; }
  if (amt == null || isNaN(amt)) return null;
  if (saltWord && SALT_SPOON[u] != null) return amt * f * SALT_SPOON[u];
  const g = units()[u]; if (g != null) return amt * f * g;
  const cu = countUnits()[u];
  if (u === '' || ((u === 'piece' || u === 'pieces' || u === 'whole' || u === 'item') && normFor(i.name, 'each') != null)) { const e = normFor(i.name, 'each'); return e == null ? (u === '' ? null : (cu == null ? null : amt * f * cu)) : amt * f * e; }
  return cu == null ? null : amt * f * cu;
}
function ingSaltFrac(i, saltWord) {
  if (i.kind === 'saltmix' && i.salt_frac != null) return i.salt_frac;
  if (saltWord) return 1;
  const row = normRowFor(i.name, 'salt'); if (!row) return 0;
  if (row.liquid != null && VOLUME_UNITS.has(String(i.unit || '').trim().toLowerCase())) return +row.liquid / 100;
  return +row.salt / 100;
}
function fatNorm(name) {
  const n = plain(name);
  if (/\blean\b/.test(n)) { const lean = normRx().find(o => o.x.match === 'lean'); if (lean && lean.x.fat != null) return +lean.x.fat; }
  return normFor(name, 'fat');
}
function ingFat(i) { if (i.fat_frac != null) return { fr: i.fat_frac, own: true, known: true }; const v = fatNorm(i.name); return { fr: v == null ? 0 : v / 100, own: false, known: v != null }; }
/* ---- ingredient names that the Ingredient norms list does not know: flagged with quotes and a ＋ so they can be added ---- */
const SALTY_KINDS = new Set(['salt', 'cure', 'cure2', 'saltpetre', 'saltmix']);
function unknownIng(i) {
  if (i && i.rec != null) return false;
  const n = String(i.name || '').trim();
  if (!n || isSaltWord(n) || SALTY_KINDS.has(i.kind) || i.fat_frac != null || i.salt_frac != null) return false;
  return !(normRowFor(n, 'salt') || normRowFor(n, 'fat') || normRowFor(n, 'each'));
}
const unkTip = n => '“' + n + '” is not in your Ingredient norms, so its salt and fat count as 0. Click ＋ to add it.';
const unkChip = i => unknownIng(i) ? '<button type="button" class="unk" data-unk="' + esc(i.name) + '" title="' + esc(unkTip(i.name)) + '">＋</button>' : '';
const AMBIG_HINTS = [[/\bfennel\b/i, 'Seed (about 15% fat) or bulb (about 0.2%)?'], [/\bginger\b/i, 'Fresh (about 0.8% fat) or ground (about 4%)?'], [/\bcloves?\b/i, 'Spice cloves are about 13% fat; garlic cloves are already covered by Garlic.'],
  [/garam masala/i, 'Blends vary, and some contain salt.'], [/\bvanilla\b/i, 'Pod, extract (alcohol) or paste (sugar)?'], [/horseradish/i, 'Fresh root, or prepared (salted, with vinegar)?'], [/soy protein/i, 'Varies by product.'], [/^\s*(?:ground |freshly ground )?peppers?\s*$/i, 'Black pepper (about 3% fat) or bell pepper (almost none)?']];
const ambigHint = n => { const h = AMBIG_HINTS.find(x => x[0].test(n)); return h ? h[1] : ''; };
/* Every unrecognised ingredient across all recipes, with how many recipes use it. */
function unkReport() {
  const m = new Map();
  S.recipes.filter(r => r.collection !== 'cheese').forEach(r => (r.ingredients || []).forEach(i => {
    if (!unknownIng(i)) return;
    const k = plain(i.name).toLowerCase().replace(/\s+/g, ' ').trim(); if (!k) return;
    const e = m.get(k) || { name: String(i.name).trim(), recipes: new Map() }; e.recipes.set(r.id, r.name); m.set(k, e);
  }));
  return Array.from(m.values()).map(e => ({ name: e.name, recipes: Array.from(e.recipes, ([id, nm]) => ({ id, name: nm })).sort((a, b) => a.name.localeCompare(b.name)), hint: ambigHint(e.name) })).sort((a, b) => b.recipes.length - a.recipes.length || a.name.localeCompare(b.name));
}
function drawUnkList() {
  const box = $('#unk-list'); if (!box) return;
  const list = unkReport(), cn = $('#unk-count'); if (cn) cn.textContent = list.length ? ' (' + list.length + ')' : '';
  box.innerHTML = list.length
    ? '<p class="help">' + list.length + ' ingredient' + (list.length === 1 ? '' : 's') + ' in your recipes ' + (list.length === 1 ? 'is' : 'are') + ' not in the Ingredient norms, so their salt and fat count as 0. Click ＋ to add one with your own figures.</p><div style="max-height:46vh;overflow:auto"><table><thead><tr><th>Ingredient</th><th>Recipes</th><th>Worth knowing</th><th></th></tr></thead><tbody>' +
      list.map(e => '<tr><td><b>' + esc(e.name) + '</b></td><td class="unk-recs">' + e.recipes.slice(0, 5).map(x => '<a href="#" class="unk-rec" data-id="' + x.id + '" title="Open ' + esc(x.name) + ' to edit">' + esc(x.name) + '</a>').join(', ') + (e.recipes.length > 5 ? '<span class="unk-extra" hidden>, ' + e.recipes.slice(5).map(x => '<a href="#" class="unk-rec" data-id="' + x.id + '">' + esc(x.name) + '</a>').join(', ') + '</span> <a href="#" class="unk-more muted">+' + (e.recipes.length - 5) + ' more</a>' : '') + '</td><td class="muted">' + esc(e.hint) + '</td><td><button type="button" class="unk" data-unk="' + esc(e.name) + '" data-hint="' + esc(e.hint) + '" title="Add to the Ingredient norms">＋</button></td></tr>').join('') + '</tbody></table></div>'
    : '<p class="help">Every ingredient in your recipes is in the Ingredient norms list.</p>';
  box.onclick = async e => {
    const b = e.target.closest('.unk'); if (b) { addNormDialog(b.dataset.unk, () => render(), b.dataset.hint); return; }
    const mo = e.target.closest('.unk-more'); if (mo) { e.preventDefault(); const x = mo.parentNode.querySelector('.unk-extra'); if (x) x.hidden = false; mo.remove(); return; }
    const a = e.target.closest('.unk-rec'); if (!a) return;
    e.preventDefault();   // open that recipe in the editor; saving or cancelling comes back to this list
    const r = recipeById(+a.dataset.id); if (!r) return;
    if (dirty && !(await confirmBox('<h3>Discard your changes?</h3><p>You have edits that have not been saved.</p>', 'Discard', true))) return;
    dirty = false; V.coll = collOf(r); V.page = 'recipe'; V.id = r.id; V.edit = true; V.draft = clone(r); V.logEdit = null; V.fromSearch = false; V.returnTo = 'unk';
    try { localStorage.setItem('rc.coll', V.coll); } catch (x) {}
    render();
  };
}
/* ---- norms rows left at 0 salt and 0 fat: the ones likely to be wrong come first, with a suggested figure ---- */
const ZERO_HINTS = {
  'sel': { salt: 100, fat: 0, note: 'French for salt' }, 'beurre': { salt: 0.02, fat: 82, note: 'unsalted butter' }, 'creme liquide': { salt: 0.07, fat: 30, note: 'French whole liquid cream' },
  'œufs entiers': { salt: 0.4, fat: 9.5, each: 50, note: 'whole eggs' }, 'jaunes d’œufs': { salt: 0, fat: 27, each: 18, note: 'egg yolks' }, 'muscade': { salt: 0, fat: 36, note: 'nutmeg' },
  'pistaches': { salt: 0, fat: 45, note: 'pistachios' }, 'poppy seeds': { salt: 0, fat: 42, note: '' }, 'puff pastry': { salt: 0.75, fat: 22, note: 'ready-rolled (all-butter is about 24)' }, 'fromage frais': { salt: 0.1, fat: 7, note: 'full fat' },
  'garam masala': { salt: 0.1, fat: 15, note: 'blends vary' }, 'clove': { salt: 0.7, fat: 13, note: 'the spice' }, 'cloves': { salt: 0.7, fat: 13, note: 'the spice' }, 'paprika': { salt: 0.2, fat: 13, note: '' },
  'pimenton': { salt: 0.2, fat: 13, note: 'Spanish paprika' }, 'cumin': { salt: 0.4, fat: 22, note: '' }, 'cayenne': { salt: 0.1, fat: 17, note: '' }, 'nutmeg': { salt: 0, fat: 36, note: '' }, 'cinnamon': { salt: 0, fat: 1.2, note: '' },
  'black pepper': { salt: 0.05, fat: 3.3, note: '' }, 'pepper': { salt: 0.05, fat: 3.3, note: 'black pepper; this row would also catch pepperoni, so a longer name is safer' }, 'oregano': { salt: 0, fat: 4.3, note: '' },
  'dried marjoram': { salt: 0.2, fat: 7, note: '' }, 'bay leaves': { salt: 0.1, fat: 8.4, note: '' }, 'fennel seeds': { salt: 0.2, fat: 15, note: '' }, 'quail': { salt: 0.2, fat: 8, note: 'between skinless and with skin' },
  'foie de poulet': { salt: 0.2, fat: 5, note: 'chicken liver' }, 'blanc de volaille': { salt: 0.2, fat: 2, note: 'chicken breast' }, 'aiguillette canard': { salt: 0.2, fat: 5, note: 'duck breast strips' },
  'farce fine': { note: 'pork forcemeat, roughly 25–30% fat: it is better to list its real ingredients' }, 'farce gorge et poitrine porc': { note: 'pork forcemeat, roughly 25–30% fat: it is better to list its real ingredients' }
};
function zeroRows() {
  const ok = new Set(S.settings.zero_ok || []), def = new Map(DEFAULT_NORMS.map(x => [x.match, x])), out = [];
  effNorms().forEach(r => {
    if (r.each != null || r.liquid != null || ok.has(r.match) || (+r.salt || 0) !== 0 || (+r.fat || 0) !== 0) return;
    const d = def.get(r.match), builtInZero = d && (+d.salt || 0) === 0 && (+d.fat || 0) === 0;
    if (builtInZero) return;
    let hint = ZERO_HINTS[r.match] ? Object.assign({}, ZERO_HINTS[r.match]) : null;
    if (d && !builtInZero) hint = { salt: +d.salt || 0, fat: +d.fat || 0, note: 'the built-in figures' };
    out.push({ match: r.match, hint });
  });
  return out.sort((a, b) => (!!b.hint - !!a.hint) || a.match.localeCompare(b.match));
}
function drawZeroList() {
  const box = $('#zero-list'); if (!box) return;
  const all = zeroRows(), pri = all.filter(x => x.hint), rest = all.filter(x => !x.hint);
  const row = x => '<tr data-m="' + esc(x.match) + '"><td><b>' + esc(x.match) + '</b></td><td><input class="z-salt" inputmode="decimal" value="' + (x.hint && x.hint.salt != null ? x.hint.salt : 0) + '" style="width:5.5em"></td><td><input class="z-fat" inputmode="decimal" value="' + (x.hint && x.hint.fat != null ? x.hint.fat : 0) + '" style="width:5.5em"></td><td class="muted">' + esc(x.hint ? (x.hint.salt != null ? 'Suggested: ' : '') + (x.hint.note || '') : '') + '</td><td style="white-space:nowrap"><button type="button" class="btn small z-save">Save</button> <button type="button" class="btn small z-ok" title="Keep it at 0 and stop listing it">Really 0</button></td></tr>';
  const tbl = list => '<div style="max-height:46vh;overflow:auto"><table><thead><tr><th>Words in the name</th><th>Salt %</th><th>Fat %</th><th>Note</th><th></th></tr></thead><tbody>' + list.map(row).join('') + '</tbody></table></div>';
  box.innerHTML = all.length
    ? '<p class="help">These rows are at 0 salt and 0 fat, so such ingredients count as having none. That is right for water or wine but wrong for butter, cream, eggs or nuts. Correct the figures and press Save, or press “Really 0” to keep it at 0 and stop listing it.</p>' +
      (pri.length ? '<p><b>Probably wrong (' + pri.length + ')</b></p>' + tbl(pri) : '') +
      (rest.length ? '<details' + (pri.length ? '' : ' open') + ' style="margin-top:10px"><summary>Probably fine (' + rest.length + ')</summary>' + tbl(rest) + '</details>' : '')
    : '<p class="help">No rows are left at 0 salt and 0 fat without you having confirmed them.</p>';
  box.onclick = async e => {
    const b = e.target.closest('.z-save, .z-ok'); if (!b) return;
    const tr = b.closest('tr'), m = tr.dataset.m;
    try {
      if (b.classList.contains('z-ok')) await api('PUT', '/api/settings', { zero_ok: Array.from(new Set((S.settings.zero_ok || []).concat(m))) });
      else {
        const num = c => { const v = String($(c, tr).value).trim().replace(',', '.'); return v === '' ? NaN : parseFloat(v); }, salt = num('.z-salt'), fat = num('.z-fat');
        if ([salt, fat].some(x => isNaN(x) || x < 0 || x > 100)) return toast('Salt % and fat % must be numbers between 0 and 100', true);
        const list = clone(effNorms()), ex = list.find(x => x.match === m); if (!ex) return;
        ex.salt = salt; ex.fat = fat; const h = ZERO_HINTS[m]; if (h && h.each && ex.each == null) ex.each = h.each;
        const patch = { ingredient_norms: list, norms_version: NORMS_VERSION };
        if (salt === 0 && fat === 0) patch.zero_ok = Array.from(new Set((S.settings.zero_ok || []).concat(m)));
        await api('PUT', '/api/settings', patch);
      }
      await load(); render();   // redraw the whole Settings page so the Salt & Fat tab holds the new figures too
    } catch (er) { toast(er.message || String(er), true); }
  };
}
/* ---- new-recipe wizard: when a new recipe is saved (typed or imported), walk through each ingredient the app does not yet know ---- */
const wizOn = () => { try { return localStorage.getItem('rc:wiz') !== 'off'; } catch (e) { return true; } };
function wizardItems(d) {
  const items = [], by = {}, salty = i => isSaltWord(String(i.name || ''));
  const noWeight = i => i.amount != null && !isNaN(i.amount) && ingWeight(i, 1, salty(i)) == null;
  (d.ingredients || []).forEach(i => {
    if (i.rec != null) return;   // a recipe used as an ingredient is not an ingredient to look up
    const name = String(i.name || '').trim(); if (!name) return;
    const key = plain(name).replace(/\s+/g, ' ').trim(), u = String(i.unit || '').trim().toLowerCase();
    const countLike = u === '' || ['piece', 'pieces', 'whole', 'item'].includes(u), line = [i.amount == null ? '' : i.amount, i.unit || '', name].filter(x => x !== '').join(' ');
    const nw = noWeight(i);
    if (unknownIng(i)) { let it = by['n:' + key]; if (!it) { it = by['n:' + key] = { type: 'norm', key, name, line, needEach: false }; items.push(it); } if (nw && countLike) it.needEach = true; }
    else if (nw && countLike && normFor(name, 'each') == null) { const k = 'e:' + key; if (!by[k]) { by[k] = { type: 'each', key, name, line }; items.push(by[k]); } }
    else if (nw && !countLike) { const k = 'u:' + u; if (!by[k]) { by[k] = { type: 'unit', key: u, name: u, line }; items.push(by[k]); } }
  });
  return items;
}
function ingredientWizard(d) {
  const items = wizardItems(d); if (!items.length) return Promise.resolve('none');
  return new Promise(resolve => {
    const o = document.createElement('div'); o.className = 'overlay'; document.body.appendChild(o);
    const out = { rows: [], units: {}, zero: [] }; let n = 0, finished = false;
    const guess = nm => plain(nm).replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    const finish = async (res, apply) => {
      if (finished) return; finished = true; document.removeEventListener('keydown', onKey); o.remove();
      if (apply && (out.rows.length || Object.keys(out.units).length)) {
        try {
          const patch = {};
          if (out.rows.length) {
            const list = clone(effNorms()); out.rows.forEach(r => { const ex = list.find(x => x.match === r.match); if (ex) Object.assign(ex, r); else list.unshift(r); });
            patch.ingredient_norms = list; patch.norms_version = NORMS_VERSION;
            if (out.zero.length) patch.zero_ok = Array.from(new Set((S.settings.zero_ok || []).concat(out.zero)));
          }
          if (Object.keys(out.units).length) patch.count_units = Object.assign({}, clone(countUnits()), out.units);
          await api('PUT', '/api/settings', patch); await load();
        } catch (e) { toast('The new ingredient figures could not be saved: ' + e.message, true); }
      }
      resolve(res);
    };
    const onKey = ev => { if (ev.key === 'Escape') finish('cancel', false); }; document.addEventListener('keydown', onKey);
    const show = () => {
      const it = items[n], last = n === items.length - 1, hint = it.type === 'norm' ? ambigHint(it.name) : '', sug = (it.type === 'norm' && ZERO_HINTS[it.key]) || {};
      let form = '', intro = '';
      if (it.type === 'norm') {
        intro = 'The app does not know this ingredient yet, so its salt and fat would count as 0. Typical figures per 100 g (type 0 if there is none):';
        form = '<label class="f">Words in the name<input id="w-match" value="' + esc(guess(it.name)) + '"></label><label class="f">Salt % (by weight)<input id="w-salt" inputmode="decimal" value="' + (sug.salt != null ? sug.salt : '') + '" placeholder="required, 0 if none"></label><label class="f">Fat % (by weight)<input id="w-fat" inputmode="decimal" value="' + (sug.fat != null ? sug.fat : '') + '" placeholder="required, 0 if none"></label><label class="f">Weight of one item (g)' + (it.needEach ? ' (needed: the recipe counts it)' : ', if you count it') + '<input id="w-each" inputmode="decimal" value="' + (sug.each != null ? sug.each : '') + '" placeholder="' + (it.needEach ? 'required' : 'optional') + '"></label><label class="f">Note (optional)<input id="w-note" placeholder="where the figures came from"></label>';
      } else if (it.type === 'each') {
        intro = 'The recipe counts this ingredient, but the app does not know how much one weighs, so it is left out of the weight totals.';
        form = '<label class="f">Weight of one ' + esc(it.name) + ' (g)<input id="w-each" inputmode="decimal" placeholder="required"></label>';
      } else {
        intro = 'The unit “' + esc(it.name) + '” is not in the Measures list, so lines that use it have no weight.';
        form = '<label class="f">Grams in one ' + esc(it.name) + '<input id="w-grams" inputmode="decimal" placeholder="required"></label>';
      }
      o.innerHTML = '<div class="modal"><h3>New ingredients: ' + (n + 1) + ' of ' + items.length + '</h3><div class="pop-body"><p><b>Recipe line:</b> ' + esc(it.line) + '</p>' + (hint ? '<p class="help"><b>Worth knowing:</b> ' + esc(hint) + '</p>' : '') + '<p class="help">' + intro + '</p><div class="form-grid">' + form + '</div></div>' +
        '<div class="row"><button class="btn" id="w-cancel" type="button">Back to the recipe</button><button class="btn" id="w-skipall" type="button">Skip the rest</button><button class="btn" id="w-skip" type="button">Skip this one</button><button class="btn primary" id="w-next" type="button">' + (last ? 'Finish and save' : 'Next') + '</button></div></div>';
      const f = o.querySelector('#w-salt') || o.querySelector('#w-each') || o.querySelector('#w-grams'); if (f) f.focus();
      const advance = () => { if (last) finish('done', true); else { n++; show(); } };
      const num = id => { const e = o.querySelector(id); if (!e) return undefined; const v = String(e.value).trim().replace(',', '.'); return v === '' ? null : parseFloat(v); };
      o.querySelector('#w-cancel').onclick = () => finish('cancel', false);
      o.querySelector('#w-skipall').onclick = () => finish('skipped', true);
      o.querySelector('#w-skip').onclick = advance;
      o.querySelector('#w-next').onclick = () => {
        if (it.type === 'norm') {
          const match = String(o.querySelector('#w-match').value).trim().toLowerCase(), salt = num('#w-salt'), fat = num('#w-fat'), each = num('#w-each');
          if (!match) return toast('Type the words to look for in the name', true);
          if (salt == null || fat == null) return toast('Enter the salt % and the fat %. Type 0 if it has none.', true);
          if ([salt, fat].some(x => isNaN(x) || x < 0 || x > 100)) return toast('Salt % and fat % must be between 0 and 100', true);
          if (each != null && (isNaN(each) || each <= 0)) return toast('The weight of one item must be a number above 0', true);
          if (each == null && it.needEach) return toast('Enter the weight of one item, because the recipe counts it', true);
          const row = { match, salt, fat }; if (each != null) row.each = each; const note = String(o.querySelector('#w-note').value).trim(); if (note) row.note = note;
          out.rows.push(row); if (salt === 0 && fat === 0) out.zero.push(match);
        } else if (it.type === 'each') {
          const each = num('#w-each'); if (each == null || isNaN(each) || each <= 0) return toast('Enter the weight of one item in grams', true);
          const base = normRowFor(it.name, 'fat') || normRowFor(it.name, 'salt'), g = guess(it.name), row = { match: g, each };
          if (base) ['salt', 'fat', 'liquid'].forEach(k => { if (base[k] != null) row[k] = base[k]; });   // a more specific row keeps the figures it replaces
          out.rows.push(row);
        } else {
          const g = num('#w-grams'); if (g == null || isNaN(g) || g <= 0) return toast('Enter the grams in one ' + it.name, true);
          out.units[it.key] = g;
        }
        advance();
      };
    };
    show();
  });
}
function addNormDialog(name, done, hint) {
  const o = document.createElement('div'); o.className = 'overlay';
  const guess = plain(name).replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  o.innerHTML = '<div class="modal"><h3>Add “' + esc(name) + '” to the Ingredient norms</h3><div class="pop-body">' + ((hint = hint || ambigHint(name)) ? '<p class="help"><b>Worth knowing:</b> ' + esc(hint) + '</p>' : '') + '<p class="help">Typical figures per 100 g, used by the salt and fat analysis. Type 0 if it has none. They are everyday approximations: use the figures from your own pack if you have them.</p>' +
    '<div class="form-grid"><label class="f">Words in the name<input id="nn-match" value="' + esc(guess) + '"></label><label class="f">Salt % (by weight)<input id="nn-salt" inputmode="decimal" placeholder="required, 0 if none"></label><label class="f">Fat % (by weight)<input id="nn-fat" inputmode="decimal" placeholder="required, 0 if none"></label><label class="f">Weight of one item (g), if you count it<input id="nn-each" inputmode="decimal" placeholder="optional"></label></div></div>' +
    '<div class="row"><button class="btn" id="nn-cancel" type="button">Cancel</button><button class="btn primary" id="nn-ok" type="button">Add to the list</button></div></div>';
  const onKey = ev => { if (ev.key === 'Escape') close(); }, close = () => { o.remove(); document.removeEventListener('keydown', onKey); };
  o.addEventListener('mousedown', ev => { if (ev.target === o) close(); }); document.addEventListener('keydown', onKey); document.body.appendChild(o);
  o.querySelector('#nn-cancel').onclick = close; o.querySelector('#nn-salt').focus();
  o.querySelector('#nn-ok').onclick = async () => {
    const num = sel => { const v = String(o.querySelector(sel).value).trim().replace(',', '.'); return v === '' ? null : parseFloat(v); };
    const match = o.querySelector('#nn-match').value.trim().toLowerCase(), salt = num('#nn-salt'), fat = num('#nn-fat'), each = num('#nn-each');
    if (!match) return toast('Type the words to look for in the name', true);
    if (salt == null || fat == null) return toast('Enter the salt % and the fat %. Type 0 if it has none.', true);
    if ([salt, fat].some(x => isNaN(x) || x < 0 || x > 100)) return toast('Salt % and fat % must be between 0 and 100', true);
    if (each != null && (isNaN(each) || each <= 0)) return toast('The weight of one item must be a number above 0', true);
    const row = { match, salt, fat }; if (each != null) row.each = each;
    try {
      const list = clone(effNorms()), ex = list.find(x => x.match === match);
      if (ex) Object.assign(ex, row); else list.unshift(row);
      const patch = { ingredient_norms: list, norms_version: NORMS_VERSION };
      if (salt === 0 && fat === 0) patch.zero_ok = Array.from(new Set((S.settings.zero_ok || []).concat(match)));   // you typed 0 on purpose
      await api('PUT', '/api/settings', patch); await load(); close();
      toast('Added “' + match + '” to the Ingredient norms'); if (done) done();
    } catch (e) { toast(e.message || String(e), true); }
  };
}
function tabLimits(settingKey, tab, dLow, dHigh) {
  const st = (S && S.settings[settingKey]) || {}, t = (st.tabs || {})[tab] || [];
  return { low: t[0] != null && t[0] !== '' ? +t[0] : (st.low != null ? +st.low : dLow), high: t[1] != null && t[1] !== '' ? +t[1] : (st.high != null ? +st.high : dHigh) };
}
const otherTargets = tab => tabLimits('salt_targets_other', tab, 0.3, 1.5);
const fatTargets = tab => tabLimits('fat_targets', tab, 3, 17.5);
function saltAnalysis(r, f) {
  f = f == null ? 1 : f; r = SUB.expand(r);
  let total = 0, salt = 0, fat = 0, counted = 0; const rows = [], missing = [], fatRows = [], fatAssumed = [];
  r.ingredients.forEach(i => {
    const sw = isSaltWord(i.name), g = ingWeight(i, f, sw);
    if (g == null) { missing.push(i); return; }
    const fr = ingSaltFrac(i, sw), ft = ingFat(i); total += g; salt += g * fr; fat += g * ft.fr; counted++;
    rows.push({ name: i.name, g, fr, salt: g * fr, own: i.kind === 'saltmix' && i.salt_frac != null });
    fatRows.push({ name: i.name, g, fr: ft.fr, fat: g * ft.fr, own: ft.own });
    if (!ft.known && !sw && g >= 100) fatAssumed.push(i.name);
  });
  const pct = total > 0 ? salt / total * 100 : null, fatPct = total > 0 ? fat / total * 100 : null;
  const m = /\bserves?\s+(\d+)/i.exec(r.notes || '');
  return { total, salt, pct, fat, fatPct, counted, lines: r.ingredients.length, rows, fatRows, fatAssumed, missing, serves: m ? +m[1] : null, saltUnknown: missing.some(i => isSaltWord(i.name)) };
}
const saltStatusOther = (a, tab) => { const pct = a && typeof a === 'object' ? a.pct : a; if (pct == null) return 'na'; const t = otherTargets(tab); if (pct > t.high) return 'high'; if (a && a.saltUnknown && pct <= t.low) return 'unk'; return pct <= t.low ? 'low' : 'med'; };
const fatStatus = (pct, tab) => { if (pct == null) return 'na'; const t = fatTargets(tab); return pct > t.high ? 'high' : pct <= t.low ? 'low' : 'med'; };
function dotFor(r) {
  if (collOf(r) === 'sausage') { const st = calc(r, 1).status; return '<span class="dot ' + st + '" title="' + statusText(st) + '"></span>'; }
  const an = saltAnalysis(r, 1), s = saltStatusOther(an, collOf(r));
  if (s === 'na') return '<span class="dot" title="No salt figure (no ingredient weights)"></span>';
  return '<span class="dot ' + (s === 'high' ? 'sh' : s === 'low' ? 'sl' : 'sm') + '" title="Salt ' + fmtNum(an.pct, 2) + '% - ' + { high: 'high', low: 'low', med: 'medium', unk: 'not final: salt with no amount is not counted' }[s] + '"></span>';
}
const r1 = x => Math.round(x * 10) / 10, r2 = x => Math.round(x * 100) / 100;
/* ---- Pork substitute: no shoulder or belly, so use loin + back fat with the same total weight and the same fat ---- */
const SUB_SRC_RX = /\b(shoulder|belly)\b/i, NOT_PORK_RX = /\b(lamb|beef|veal|venison|mutton|goat|chicken|turkey|duck|rabbit)\b/i;
const LOIN_LINE_RX = /\b(pork loin|lean pork|pork,?\s*lean|loin)\b/i, BF_LINE_RX = /\b(back ?fat|fat ?back|fatback)\b/i;
function subParts(r) {   // the shoulder / belly lines that can be swapped, and the loin + back fat each turns into (at 1x)
  const nf = (k, d) => (normFor(k, 'fat') != null ? normFor(k, 'fat') : d) / 100, fl = nf('pork loin', 17.4), fb = nf('back fat', 100), src = [];
  r.ingredients.forEach((i, ix) => {
    if (!SUB_SRC_RX.test(i.name) || NOT_PORK_RX.test(i.name)) return;
    const g = gramsOf(i, 1); if (g == null || !(g > 0)) return;
    const fc = ingFat(i).fr; if (!(fc > fl + 1e-6) || !(fb > fc)) return;
    const b = g * (fc - fl) / (fb - fl); src.push({ ix, g, l: g - b, b });
  });
  return { src, fl, fb };
}
const canSub = r => collOf(r) === 'sausage' && subParts(r).src.length > 0;
function subRecipe(r) {   // a copy of the recipe with the swap applied; the saved recipe is never touched
  const p = subParts(r), v = clone(r), isSrc = new Set(p.src.map(x => x.ix)), r3 = x => Math.round(x * 1000) / 1000;
  const L = p.src.reduce((a, x) => a + x.l, 0), B = p.src.reduce((a, x) => a + x.b, 0);
  const lo = v.ingredients.find((i, ix) => !isSrc.has(ix) && LOIN_LINE_RX.test(i.name) && !NOT_PORK_RX.test(i.name) && gramsOf(i, 1) != null);
  const bo = v.ingredients.find((i, ix) => !isSrc.has(ix) && BF_LINE_RX.test(i.name) && gramsOf(i, 1) != null);
  const grp = v.ingredients[p.src[0].ix].grp || '';
  const addG = (i, g) => { const cur = gramsOf(i, 1) || 0, u = String(i.unit || '').trim().toLowerCase(); if (u === 'kg') i.amount = r3(i.amount + g / 1000); else { i.amount = r3(cur + g); i.unit = 'g'; } };
  const fresh = (name, g) => ({ grp, name, unit: 'g', note: '', amount: r3(g), kind: 'meat', salt_frac: null, fat_frac: null, _sub: 'added' });
  p.src.forEach(x => { v.ingredients[x.ix].amount = 0; v.ingredients[x.ix]._sub = 'replaced'; });
  const add = []; let L1 = lo;
  if (lo) { addG(lo, L); lo._sub = 'increased'; } else { L1 = fresh('Pork loin', L); add.push(L1); }
  if (bo) { addG(bo, B); bo._sub = 'increased'; } else add.push(fresh('Back fat', B));
  L1._role = 'loin';
  if (add.length) v.ingredients.splice(p.src[0].ix + 1, 0, ...add);
  return v;
}

const subSpan = a => { a = a.filter(Boolean); return a.length ? '<span class="sub">' + a.join(' · ') + '</span>' : ''; };
/* Ingredient lines with no usable weight that would matter to the salt or fat figure (meat, salt, fatty or salty ingredients). */
function sigMissing(an) {
  return an.missing.filter(i => { const sw = isSaltWord(i.name); return sw || i.kind === 'meat' || ingFat(i).fr >= 0.1 || ingSaltFrac(i, sw) >= 0.05; });
}
function drawTotals(r, f) {
  const el = $('#wtline'); if (!el) return;
  const an = saltAnalysis(r, f);
  if (!(an.total > 0)) { el.innerHTML = ''; return; }
  const gs = x => Math.round(x).toLocaleString('en-GB') + ' g', sig = sigMissing(an);
  let h = '<span class="tot"><b>Total Weight ' + gs(an.total) + '</b></span>';
  if (r.cured) { const p = r.cured_pct > 0 ? r.cured_pct : 70; h += '<span class="wl2"><span class="tot"><b>Cured Weight ' + gs(an.total * p / 100) + '</b></span> <span class="rng">(' + fmtNum(p, 0) + '% of total weight)</span></span>'; }
  if (sig.length) h += '<span class="sigwarn">⚠ Not counted (no weight): ' + esc(sig.slice(0, 6).map(i => i.name).join('; ')) + (sig.length > 6 ? '; …' : '') + ' · salt and fat figures may be off</span>';
  el.innerHTML = h;
}
function drawSaltOther(r, f) {
  const el = $('#saltline'), box = $('#saltan'); if (!el || !box) return;
  const an = saltAnalysis(r, f), tab = collOf(r), t = otherTargets(tab), s = saltStatusOther(an, tab);
  if (an.pct == null) { el.innerHTML = '<span class="rng">Salt - add weights to the ingredients to work it out</span>'; box.innerHTML = '<p class="muted">None of the ingredients has a weight Recipe Book can use (grams, ml, oz, lb, spoons, or items listed in Settings → Ingredient norms).</p>'; return; }
  const p = r2(an.pct), cls = s === 'high' ? 'bad' : s === 'low' ? 'good' : 'warn', word = { high: 'high', low: 'low', med: 'medium', unk: 'low so far' }[s];
  const serve = an.serves ? fmtNum(r2(an.salt / an.serves), 2) + ' g salt per serving (serves ' + an.serves + ')' : '';
  el.innerHTML = '<span class="tot ' + cls + '"><b>Salt ' + fmtNum(p, 2) + '%</b></span> <span class="rng">- ' + word + ' (low ≤ ' + t.low + ', high > ' + t.high + ' g per 100 g)</span>' + subSpan([serve, an.saltUnknown ? 'salt with no amount (to taste) is not counted, so the real figure is higher' : '']);
  const top = an.rows.filter(x => x.salt > 0).sort((a, b) => b.salt - a.salt);
  box.innerHTML = '<table><thead><tr><th>Ingredient</th><th class="num">Weight (g)</th><th class="num">Salt %</th><th class="num">Salt (g)</th><th class="num">Share</th></tr></thead><tbody>' +
    (top.length ? top.map(x => '<tr><td>' + esc(x.name) + (x.own ? ' <span class="muted">(your figure)</span>' : '') + '</td><td class="num">' + fmtNum(r1(x.g), 1) + '</td><td class="num">' + fmtNum(r2(x.fr * 100), 2) + '</td><td class="num">' + fmtNum(r2(x.salt), 2) + '</td><td class="num">' + Math.round(x.salt / an.salt * 100) + '%</td></tr>').join('') : '<tr><td colspan="5" class="muted">None of the counted ingredients is known to contain salt.</td></tr>') +
    '<tr class="grp"><td>Total</td><td class="num">' + fmtNum(r1(an.total), 1) + '</td><td class="num">' + fmtNum(r2(an.pct), 2) + '</td><td class="num">' + fmtNum(r2(an.salt), 2) + '</td><td></td></tr></tbody></table>' +
    (an.missing.length ? '<p class="help"><b>Not counted</b> (no amount, or no weight for the unit): ' + esc(an.missing.map(i => i.name).slice(0, 14).join('; ')) + (an.missing.length > 14 ? '; …' : '') + '</p>' : '') +
    '<p class="help">Salt % is the salt in the counted ingredients divided by their total weight. Typical salt contents come from Settings → Ingredient norms; to use your own figure for a line, type a Salt % on it in Edit.</p>';
}
function drawFat(r, f) {
  const el = $('#fatline'), box = $('#fatan'); if (!el || !box) return;
  const an = saltAnalysis(r, f), tab = collOf(r), t = fatTargets(tab), s = fatStatus(an.fatPct, tab);
  if (an.fatPct == null) { el.innerHTML = '<span class="rng">Fat - add weights to the ingredients to work it out</span>'; box.innerHTML = '<p class="muted">None of the ingredients has a weight Recipe Book can use.</p>'; return; }
  const cls = s === 'high' ? 'bad' : s === 'low' ? 'good' : 'warn', word = { high: 'high', low: 'low', med: 'medium' }[s];
  const serve = an.serves ? fmtNum(r1(an.fat / an.serves), 1) + ' g fat per serving (serves ' + an.serves + ')' : '';
  el.innerHTML = '<span class="tot ' + cls + '"><b>Fat ' + fmtNum(r1(an.fatPct), 1) + '%</b></span> <span class="rng">- ' + word + ' (low ≤ ' + t.low + ', high > ' + t.high + ' g per 100 g) · total fat ' + fmtNum(r1(an.fat), 1) + ' g</span>' + subSpan([serve]);
  const top = an.fatRows.filter(x => x.fat > 0).sort((a, b) => b.fat - a.fat);
  const names = Array.from(new Set(an.fatAssumed));
  box.innerHTML = '<table><thead><tr><th>Ingredient</th><th class="num">Weight (g)</th><th class="num">Fat %</th><th class="num">Fat (g)</th><th class="num">Share</th></tr></thead><tbody>' +
    (top.length ? top.map(x => '<tr><td>' + esc(x.name) + (x.own ? ' <span class="muted">(your figure)</span>' : '') + '</td><td class="num">' + fmtNum(r1(x.g), 1) + '</td><td class="num">' + fmtNum(r1(x.fr * 100), 1) + '</td><td class="num">' + fmtNum(r1(x.fat), 1) + '</td><td class="num">' + Math.round(x.fat / an.fat * 100) + '%</td></tr>').join('') : '<tr><td colspan="5" class="muted">None of the counted ingredients is known to contain fat.</td></tr>') +
    '<tr class="grp"><td>Total</td><td class="num">' + fmtNum(r1(an.total), 1) + '</td><td class="num">' + fmtNum(r1(an.fatPct), 1) + '</td><td class="num">' + fmtNum(r1(an.fat), 1) + '</td><td></td></tr></tbody></table>' +
    (names.length ? '<p class="help"><b>Counted as fat-free</b> (no typical fat value found; check these): ' + esc(names.slice(0, 10).join('; ')) + (names.length > 10 ? '; …' : '') + '</p>' : '') +
    (an.missing.length ? '<p class="help"><b>Not counted</b> (no amount, or no weight for the unit): ' + esc(an.missing.map(i => i.name).slice(0, 14).join('; ')) + (an.missing.length > 14 ? '; …' : '') + '</p>' : '') +
    '<p class="help">Fat % is the fat in the counted ingredients divided by their total weight (all fat, not just saturates). Typical fat contents come from Settings → Ingredient norms; to use your own figure for a line, type a Fat % on it in Edit.</p>';
}
function drawSaltLine(r, f, c) {
  const el = $('#saltline'); if (!el) return;
  const t = c.target;
  if (c.status === 'unknown') { el.innerHTML = '<span class="tot muted">Total Salt unknown</span> <span class="rng">- set the salt % of ' + esc(c.unknown.join(', ')) + '</span>'; return; }
  const p = c.pct == null ? null : Math.round(c.pct * 100) / 100;
  if (r.salt_class === 'none' || !t) {
    el.innerHTML = p == null ? '<span class="rng">No salt range for this type</span>'
      : '<span class="tot"><b>Total Salt ' + fmtNum(p, 2) + '%</b></span> <span class="rng">- no salt range for this type</span>';
    return;
  }
  if (p == null) { el.innerHTML = '<span class="rng">Total Salt - add a meat weight to work it out</span>'; return; }
  const lowDry = FERM.classOf(r) === 'dry' && p < t[0], cls = p > t[1] || lowDry ? 'bad' : 'good';   // green when in range or below, red when above; dry-fermented is red when low too, because the salt is a safety hurdle
  el.innerHTML = '<span class="tot ' + cls + '"><b>Total Salt ' + fmtNum(p, 2) + '%' + (lowDry ? ' (too low)' : '') + '</b></span> <span class="rng">- range for this type ' + t[0] + ' - ' + t[1] + '%</span>';
}
function calc(r, f) {
  f = f == null ? 1 : f; r = SUB.expand(r);   // 5.17.0: recipes used as ingredients count too
  let meat = 0, total = 0, salt = 0, pure = 0, cureG = 0, cure2G = 0, nitrateG = 0; const unknown = [];
  for (const i of r.ingredients) {
    const g = gramsOf(i, f); if (g == null) continue;
    total += g; if (i.kind === 'meat') meat += g;
    const sf = saltFrac(i);
    if (sf == null) { unknown.push(i.name); continue; }
    salt += g * sf; if (i.kind === 'salt') pure += g;
    if (i.kind === 'cure') cureG += g;
    if (i.kind === 'cure2') cure2G += g;
    if (i.kind === 'saltpetre') nitrateG += g;
  }
  const basis = r.salt_basis === 'total' ? total : meat;
  const pct = basis > 0 ? salt / basis * 100 : null;
  const t = targets()[FERM.classOf(r)];
  let status = 'na';
  if (r.salt_class !== 'none' && t) {
    if (unknown.length) status = 'unknown';
    else if (pct == null) status = 'nodata';
    else { const p = Math.round(pct * 100) / 100; status = p < t[0] ? 'low' : p > t[1] ? 'high' : 'ok'; }
  }
  return { meat, total, salt, pure, basis, pct, status, unknown, target: t,
    nitrite: meat > 0 ? (cureG + cure2G) * CURE_NITRITE / meat * 1e6 : null,
    nitrate: meat > 0 ? (nitrateG + cure2G * CURE2_NITRATE) / meat * 1e6 : null, cureG, cure2G };
}
// Work out new amounts that put salt just inside the target range.
function proposeSalt(r) {
  const c = calc(r, 1), t = c.target;
  if (!t || (c.status !== 'low' && c.status !== 'high')) return null;
  const want = (t[1] - t[0]) < 0.12 ? (t[0] + t[1]) / 2 : (c.status === 'low' ? t[0] + 0.05 : t[1] - 0.05);
  const p = want / 100, other = c.salt - c.pure;
  let need;
  if (r.salt_basis === 'total') need = (p * (c.total - c.pure) - other) / (1 - p);
  else need = p * c.basis - other;
  if (!(need > 0)) return { error: 'The cure in this recipe already supplies more than the target amount of salt.' };
  const out = clone(r);
  const salts = out.ingredients.filter(i => i.kind === 'salt');
  const round1 = x => Math.round(x * 10) / 10;
  if (salts.length && c.pure > 0) {
    const k = need / c.pure;
    salts.forEach(i => { if (i.amount != null) i.amount = Math.round(i.amount * k * 100) / 100; });
  } else if (salts.length) {
    salts[0].amount = round1(need / (units()[String(salts[0].unit).toLowerCase()] || 1));
  } else {
    const other = out.ingredients.find(i => i.kind !== 'meat' && i.grp);
    out.ingredients.push({ grp: other ? other.grp : 'Seasoning', name: 'Salt', amount: round1(need), unit: 'g', kind: 'salt', salt_frac: null, note: 'added by the salt report' });
  }
  const after = calc(out, 1);
  return { recipe: out, before: c, after, oldG: c.pure, newG: after.pure };
}

/* ====================== formatting ====================== */
function fmtNum(x, maxd) {
  if (x == null || isNaN(x)) return '';
  const a = Math.abs(x);
  const d = maxd != null ? maxd : (a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : 3);
  let s = x.toFixed(d); if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
  const parts = s.split('.'); parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','); return parts.join('.');
}
const fmtPct = x => x == null ? '–' : (Math.round(x * 100) / 100).toFixed(2) + '%';
const round2 = x => x == null || isNaN(x) ? '' : Math.round(x * 100) / 100;
const KINDS = [['other','Other'],['meat','Meat / fat'],['salt','Salt'],['cure','Cure #1 (93.75% salt, 6.25% nitrite)'],['cure2','Cure #2 (89.75% salt, 6.25% nitrite, 4% nitrate)'],['saltpetre','Saltpetre'],['saltmix','Cure/mix with some salt']];
const KIND_SHORT = {meat:'meat',salt:'salt',cure:'cure #1',cure2:'cure #2',saltpetre:'saltpetre',saltmix:'salt mix',other:''};
function rich(text) {
  if (!text || !text.trim()) return '';
  const lines = text.replace(/\r/g, '').split('\n'); let out = '', para = [], list = [], code = null;
  const link = s => esc(s).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  const flushP = () => { if (para.length) { out += '<p>' + para.map(link).join('<br>') + '</p>'; para = []; } };
  const flushL = () => { if (list.length) { out += '<ul>' + list.map(l => '<li>' + link(l) + '</li>').join('') + '</ul>'; list = []; } };
  for (const ln of lines) {
    if (code !== null) { if (ln.trim() === '```') { out += '<pre>' + esc(code.join('\n')) + '</pre>'; code = null; } else code.push(ln); continue; }
    if (ln.trim() === '```') { flushP(); flushL(); code = []; continue; }
    if (!ln.trim()) { flushP(); flushL(); continue; }
    if (/^\s*[-•*] /.test(ln)) { flushP(); list.push(ln.replace(/^\s*[-•*] /, '')); continue; }
    flushL(); para.push(ln);
  }
  if (code !== null) out += '<pre>' + esc(code.join('\n')) + '</pre>';
  flushP(); flushL(); return out;
}
function steps(text, run) {
  const l = (text || '').split('\n').map(x => x.trim()).filter(Boolean);
  if (!l.length) return '';
  const lk = x => esc(x).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  const li = (x, n) => {
    if (!run) return '<li>' + lk(x) + '</li>';
    const t = run.st && run.st[n];
    return '<li class="' + (t ? 'done' : '') + '"><label class="stp"><input type="checkbox" data-sk="' + n + '"' + (t ? ' checked' : '') + '><span><span class="stt">' + lk(x) + '</span><span class="stts">' + (t ? '✓ ' + fmtHM(t) : '') + '</span></span></label></li>';
  };
  let out = '', cur = [], n = 0;
  const flush = () => { if (cur.length) { out += '<ol start="' + (n - cur.length + 1) + '">' + cur.join('') + '</ol>'; cur = []; } };
  l.forEach(x => { if (x.startsWith('## ')) { flush(); out += '<h3 class="stephead">' + esc(x.slice(3)) + '</h3>'; } else { cur.push(li(x, n)); n++; } });
  flush(); return out;
}
const CAT_COLOURS = { 'Fresh sausage': '#2e8b57', 'Smoked / cooked sausage': '#d2561f', 'Dry / fermented sausage': '#8e44ad',
  'Dry-cured meat': '#9a6a1f', 'Bacon & ham': '#cf3f78', 'Pudding & pâté': '#2f6fba', 'Uncategorised': '#6f685f' };
function catColour(name) {
  name = name || 'Uncategorised';
  if (CAT_COLOURS[name]) return CAT_COLOURS[name];
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return 'hsl(' + h + ',55%,40%)';
}
const statusText = s => ({ ok: 'Salt within target', low: 'Salt below target', high: 'Salt above target', unknown: 'Salt content of a cure is not set', nodata: 'No meat weight', na: 'No salt rule' }[s] || '');

