'use strict';
/* ====================== import from file: rule-based parser (IMP) ====================== */
/* PARSER START */
const IMP = (() => {
  const FR = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875, '⅕': 0.2, '⅖': 0.4, '⅗': 0.6, '⅘': 0.8, '⅙': 1 / 6, '⅚': 5 / 6 };
  const FRCH = Object.keys(FR).join('');
  const NUM = '(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:[.,]\\d+)*(?:\\s?[' + FRCH + '])?|[' + FRCH + '])';
  const RNG = '(?:-|–|—|\\bto\\b)';
  const QTY = '(' + NUM + ')(?:\\s*' + RNG + '\\s*(' + NUM + '))?';

  function parseNum(s) {
    s = String(s).trim(); let m;
    if ((m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/))) return +m[1] + m[2] / m[3];
    if ((m = s.match(/^(\d+)\/(\d+)$/))) return m[2] === '0' ? NaN : m[1] / m[2];
    if ((m = s.match(new RegExp('^(\\d+(?:[.,]\\d+)*)\\s?([' + FRCH + '])$')))) return parseNum(m[1]) + FR[m[2]];
    if (s.length === 1 && FR[s] != null) return FR[s];
    if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return parseFloat(s.replace(/,/g, ''));
    if (/^\d+,\d{1,2}$/.test(s)) return parseFloat(s.replace(',', '.'));
    return parseFloat(s.replace(/,/g, ''));
  }
  const round3 = x => Math.round(x * 1000) / 1000;

  const UNIT_WORDS = {
    g: 'g', gr: 'g', gram: 'g', grams: 'g', gramme: 'g', grammes: 'g', kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg',
    oz: 'oz', ounce: 'oz', ounces: 'oz', lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
    ml: 'ml', millilitre: 'ml', millilitres: 'ml', milliliter: 'ml', milliliters: 'ml', l: 'l', litre: 'l', litres: 'l', liter: 'l', liters: 'l', dl: 'dl', cl: 'cl',
    tsp: 'tsp', tsps: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp', tbsp: 'tbsp', tbsps: 'tbsp', tbs: 'tbsp', tbl: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp',
    dssp: 'dssp', dsp: 'dssp', dessertspoon: 'dssp', dessertspoons: 'dssp', cup: 'cup', cups: 'cup', pint: 'pint', pints: 'pint', pt: 'pint', quart: 'quart', quarts: 'quart', gallon: 'gallon', gallons: 'gallon',
    pinch: 'pinch', pinches: 'pinch', clove: 'clove', cloves: 'clove', bunch: 'bunch', bunches: 'bunch', sprig: 'sprig', sprigs: 'sprig', slice: 'slice', slices: 'slice',
    stick: 'stick', sticks: 'stick', can: 'can', cans: 'can', tin: 'tin', tins: 'tin', packet: 'packet', packets: 'packet', handful: 'handful', handfuls: 'handful',
    piece: 'piece', pieces: 'piece', stalk: 'stalk', stalks: 'stalk', head: 'head', heads: 'head', sheet: 'sheet', sheets: 'sheet'
  };
  const unitOf = w => UNIT_WORDS[String(w).toLowerCase().replace(/\.$/, '')] || null;
  const METRIC = new Set(['g', 'kg', 'ml', 'l', 'dl', 'cl']);
  const REPLACEABLE = new Set(['oz', 'lb', 'cup', 'pint', 'quart', 'gallon']);   // imperial primary: take the metric figure instead
  function toApp(amount, unit) {   // dl and cl become ml
    if (unit === 'dl') return [amount * 100, 'ml'];
    if (unit === 'cl') return [amount * 10, 'ml'];
    return [amount, unit];
  }

  /* ---------- text clean-up ---------- */
  const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{200B}\u{FEFF}\u{25A0}-\u{25FF}\u{2190}-\u{21FF}]/gu;
  function tidy(s) {
    return String(s).replace(EMOJI, '').replace(/\u00A0/g, ' ').replace(/[ \t]+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim();
  }
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

  /* ---------- line classification ---------- */
  const RX = {
    ingHead: /^(?:ingredients?|you(?:'|’)?ll need|what you(?:'|’)?ll need|you will need|what you need|shopping list|ingredients? per)\b(?:[^.!?]|\d\.\d|\.(?=\d)){0,40}:?$/i,
    tableHead: /^ingredients?\s+(?:grams?|g|amount|quantity|qty|percent|%|weight|metric|us|imperial)\b/i,
    methodHead: /^(?:.{0,70}?[–—-]\s*)?(?:(?:step[- ]by[- ]step\s+)?(?:instructions?|method|directions?|preparation|procedure)|how to (?:make|cook|prepare|do)(?: it| this)?(?: step[- ]by[- ]step)?|steps|to make|to prepare|to cook)\s*:?$/i,
    notesHead: /^(?:notes?|tips?|variations?|storage|to store|serving suggestions?|chef(?:'|’)?s notes?|recipe notes?)\s*:?$/i,
    promo: /\b(follow (?:me|us|for more)|subscribe|save this (?:recipe|post)|click (?:here|the link)|link in (?:bio|profile)|swipe|print (?:this )?recipe|jump to recipe|share this|pin (?:it|this)|taste of home, follow|leave a (?:comment|review)|rate this recipe|sign up for|newsletter)\b/i,
    uiWord: /^(?:print|share|pin|tweet|email|save|rate|jump to recipe|advertisement|ads?|reviews?|comments?|reply|menu|home|search|skip to content|cookie policy|accept)$/i,
    scaleBtns: /^(?:\d+(?:[.,]\d+)?\s*(?:g|kg|ml|l|oz|lb)\s*){3,}$/i,
    promoBlock: /^(?:from my books|my books|related recipes?|you (?:might|may) also like|more recipes|recommended for you|buy my)\b/i,
    stepMark: /^(?:step\s*)?(\d{1,2})[.):]?$/i,
    hashtags: /^(?:#\S+\s*)+$/,
    url: /^(?:https?:\/\/|www\.)\S+$/i
  };
  const VERBS = new Set('add bake beat blend boil bring brown chop combine cook cover cut drain fold fry grill heat knead mix place pour preheat put reduce remove rub season serve simmer slice stir toast whisk wash weigh wrap pat let leave set transfer turn arrange press rinse roast roll scatter sprinkle spread steam strain toss trim warm mash melt prick dice peel grate squeeze marinate marinade chill cool dry fill form shape divide dust brush drizzle layer top return reserve take rest sift soak sear sauté saute stuff tie hang vacuum-seal seal label rub pat dissolve measure grind ferment apply store smoke cube mince pack hold'.split(' '));
  const NONSTEP = /^(?:the|this|that|these|those|it|it's|it’s|there|you|your|we|my|our|i|remember|tip|note|enjoy|nothing|no|a|an|if|some|every|everyone|everything|most|many|best|perfect|great|delicious|simple)\b/i;

  const isGroupHead = t => {
    if (/\d\s*(?:g|kg|ml|l|oz|lb|tsp|tbsp|cups?)\b/i.test(t) && !/\bper\s+\d/i.test(t)) return false;
    if (new RegExp('^' + NUM).test(t) && !/\bper\s+\d/i.test(t)) return false;
    const words = t.split(/\s+/).length;
    if (/:$/.test(t) && words <= 7) return true;
    if (/\bper\s+\d/i.test(t) && words <= 6) return true;
    return words <= 5 && /^(?:to (?:grease|serve|garnish|finish|top|decorate|dust|coat|glaze|brush|fry)\b|[a-z]+(?: [a-z]+)? (?:mixture|marinade|filling|topping)$|for (?:the )?|spices?\b|seasonings?\b|marinade\b|sauce\b|dressing\b|dough\b|filling\b|topping\b|brine\b|rub\b|garnish\b|to serve\b|serving\b|base\b|glaze\b|batter\b|stock\b|cure\b|curing mix\b|meat\b|pastry\b|crust\b|jelly\b|aspic\b)/i.test(t) && !/[.!?]$/.test(t);
  };
  const groupName = t => {
    let g = t.replace(/:$/, '').replace(/\s+per\s+\d.*$/i, '').replace(/^for (?:the )?/i, '').replace(/^(?:ingredients? )+/i, '').trim();
    return cap(g);
  };
  const UNCLEAR = '[unclear in the photo]';   // put in by the photo reader where a line was too unclear to read
  const sentenceLike = t => {   // a line with a sentence break in the middle is method text, not an ingredient
    const m = t.match(/([A-Za-z]+)[)"'\u201D]*[.!?]["')\u201D]*\s+[A-Z]/);
    return !!m && !/^(?:tsp|tbsp|tbs|oz|lb|lbs|approx|min|dsp)$/i.test(m[1]);
  };
  const looksLikeName = t => {
    const w = t.split(/\s+/).length;
    return w <= 7 && !/[.!?]$/.test(t) && !/^(?:the|to|for|place|put|when|then|in|this|if|make|mix|you|use|note|tip|these|it|as|be|add|do|first|next)\b/i.test(t);
  };

  /* ---------- one ingredient line ---------- */
  function splitAlt(s) {     // take a leading "(alt measure)" or "/ alt measure" after the first unit
    let m = s.match(new RegExp('^\\s*\\(\\s*(?:about\\s+|approx\\.?\\s+)?' + QTY + '\\s*([A-Za-z.]+)\\s*\\)'));
    if (!m) m = s.match(new RegExp('^\\s*\\/\\s*' + QTY + '\\s*([A-Za-z.]+)\\b'));
    if (m && unitOf(m[3])) return { lo: parseNum(m[1]), hi: m[2] ? parseNum(m[2]) : null, unit: unitOf(m[3]), len: m[0].length };
    return null;
  }

  function parseOne(s0, optional) {
    let s = tidy(s0).replace(/^[•·▪▫●○◦*\-–—✓✔☐☑▢]\s*/, '').replace(/^\[\s?x?\s?\]\s*/i, '').trim();
    const flags = [], notes = [];
    if (optional) notes.push('optional');
    let approx = false;
    s = s.replace(/^(\d+)\s+and\s+(\d+\/\d+)/i, '$1 $2');
    s = s.replace(/^(?:about|approx\.?|approximately|around|roughly|~|scant|heaped|heaping|generous|level)\s+/i, () => { approx = true; return ''; });
    let amount = null, unit = '', name = '', hasAmount = false, range = null;

    const aMatch = s.match(/^(?:an?|one)\s+(?=(?:pinch|handful|bunch|sprig|clove|can|tin|packet|stick|slice|piece|stalk|head|sheet)\b)/i);
    let lead;
    if (aMatch) { s = s.slice(aMatch[0].length); lead = { lo: 1, hi: null, rest: s }; }
    else {
      const m = s.match(new RegExp('^' + QTY + '(?=\\s|[A-Za-z(/]|$)'));
      if (m) lead = { lo: parseNum(m[1]), hi: m[2] ? parseNum(m[2]) : null, rest: s.slice(m[0].length) };
    }
    if (lead && !isNaN(lead.lo)) {
      hasAmount = true;
      let rest = lead.rest.replace(/^\s*/, '');
      let lo = lead.lo, hi = lead.hi;
      const xm = rest.match(new RegExp('^(?:x|\\u00D7)\\s*(' + NUM + ')\\s*([A-Za-z]+)\\.?\\s+(?:(tins?|cans?|packets?|packs?|jars?|bottles?|cartons?|pots?|tubs?|blocks?|bags?|balls?)\\b\\s*)?(?:of\\s+)?', 'i'));   // "2 x 400g tins tomatoes"
      const xu = xm && unitOf(xm[2]), xs = xm ? parseNum(xm[1]) : NaN;
      if (xm && xu && METRIC.has(xu) && !isNaN(xs)) {
        notes.push(round3(lo) + ' x ' + round3(xs) + ' ' + xu + (xm[3] ? ' ' + xm[3].toLowerCase() : ''));
        lo = lo * xs; if (hi != null) hi = hi * xs; unit = xu; rest = rest.slice(xm[0].length);
      }
      const pm = unit ? null : rest.match(/^\(([^)]+)\)\s*([A-Za-z]+)\b/);   // "1 (14-oz) can tomatoes"
      if (pm && unitOf(pm[2])) { notes.push(pm[1].trim()); unit = unitOf(pm[2]); rest = rest.slice(pm[0].length); }
      else if (!unit) {
        const um = rest.match(/^([A-Za-z]+\.?)(?=\s|$|[(),/;:]|[–—-]\d)/);
        if (um && unitOf(um[1])) { unit = unitOf(um[1]); rest = rest.slice(um[0].length); }
      }
      if (hi == null && unit) {   // "750g–1kg potatoes": the range ends in an amount that has its own unit
        const hm = rest.match(new RegExp('^\\s*(?:-|–|—|\\bto\\b)\\s*(' + NUM + ')\\s*([A-Za-z]+)\\.?(?=\\s|$|[(),/;:])'));
        const u2 = hm && unitOf(hm[2]);
        if (u2) {
          let h2 = parseNum(hm[1]);
          if (u2 === 'kg' && unit === 'g') h2 *= 1000; else if (u2 === 'g' && unit === 'kg') h2 /= 1000; else if (u2 === 'l' && unit === 'ml') h2 *= 1000; else if (u2 === 'ml' && unit === 'l') h2 /= 1000;
          if (!isNaN(h2) && (u2 === unit || ['kgg', 'gkg', 'lml', 'mll'].includes(u2 + unit))) { hi = h2; rest = rest.slice(hm[0].length); }
        }
      }
      const alt = splitAlt(rest);
      if (alt) {
        rest = rest.slice(alt.len);
        if (METRIC.has(alt.unit) && (REPLACEABLE.has(unit) || (unit === '' && false))) { lo = alt.lo; hi = alt.hi; unit = alt.unit; }
        else notes.push(round3(alt.lo) + (alt.hi ? '–' + round3(alt.hi) : '') + ' ' + alt.unit);
      }
      rest = rest.replace(/^\s*(?:of\s+)?/i, '');
      let a = hi != null && !isNaN(hi) ? (lo + hi) / 2 : lo;
      if (hi != null && !isNaN(hi)) { range = round3(lo) + '–' + round3(hi) + (unit ? ' ' + unit : ''); }
      [a, unit] = toApp(a, unit);
      amount = round3(a);
      name = rest;
      if (range) { notes.push(range); flags.push('range: the midpoint is used'); }
    } else {
      // trailing amount:  "salt 29.5 g", "pork neck 1,000 g 100 %", "Cure #1 2.5 g"
      let t = s.replace(/\s+\d+(?:[.,]\d+)?\s*%\s*$/, '');
      const two = t.match(new RegExp('^(.+?)\\s+((?:\\d[\\d.,/]*|[' + FRCH + '])\\s*(?:g|kg|ml|dl|cl))\\.?\\s+(\\S+(?:\\s+\\S+)?)\\s*$', 'i'));   // metric amount first, then the same in spoons or pounds
      if (two && two[3].length <= 14 && /\d|sp\b|tsp|tbsp|\bl?b\b|\bib\b|oz|clove|scale/i.test(two[3])) {
        t = two[1] + ' ' + two[2];
        if (/^(?:[\d.,/]+|[\u00BC-\u00BE])\s*(?:lbs?|oz|tsp|tbsp|cups?|cloves?|pinch(?:es)?)\.?$/i.test(two[3])) notes.push(two[3].trim());
        else if (/^use\s*scale$/i.test(two[3])) notes.push('use scale');
      }
      const m = t.match(new RegExp('^(.+?)\\s*[:\\-–—]?\\s+' + QTY + '\\s*([A-Za-z]+)\\.?\\s*$'));
      if (m && unitOf(m[4]) && !isNaN(parseNum(m[2]))) {
        let lo = parseNum(m[2]), hi = m[3] ? parseNum(m[3]) : null;
        let a = hi != null && !isNaN(hi) ? (lo + hi) / 2 : lo;
        unit = unitOf(m[4]); if (hi != null) { notes.push(round3(lo) + '–' + round3(hi) + ' ' + unit); flags.push('range: the midpoint is used'); }
        [a, unit] = toApp(a, unit);
        amount = round3(a); hasAmount = true; name = m[1];
      } else { name = s; }
    }
    // pull notes out of the name
    name = name.replace(/\(([^)]*)\)/g, (_, p) => { if (p.trim()) notes.push(p.trim()); return ' '; });
    name = name.replace(/[,;]?\s*\b(to taste|optional|for (?:serving|garnish|dusting|frying|greasing|brushing)|as needed|if needed|divided|plus more|plus extra)\b.*$/i, (m0, w) => { notes.push(w.toLowerCase() + (m0.slice(m0.toLowerCase().indexOf(w.toLowerCase()) + w.length).replace(/^\W+/, '') ? ' ' + m0.slice(m0.toLowerCase().indexOf(w.toLowerCase()) + w.length).replace(/^\W+/, '') : '')); return ''; });
    const ci = name.indexOf(',');
    if (ci >= 3) { const after = name.slice(ci + 1).trim(); if (after) notes.push(after); name = name.slice(0, ci); }
    name = name.replace(/\s+/g, ' ').replace(/^[\s,;:.\-–—]+|[\s,;:.\-–—]+$/g, '').trim();
    if (approx) notes.unshift('approx.');
    if (!hasAmount && (s.length > 70 || /[.!?]$/.test(s))) flags.push('does not look like an ingredient line');
    else if (!hasAmount && /\d/.test(s)) flags.push('there is a number here that was not read as an amount');
    if (!name) { name = tidy(s0); flags.push('could not read this line'); }
    return { amount, unit: amount == null ? '' : unit, name: cap(name), note: Array.from(new Set(notes)).join('; '), hasAmount, flag: flags.join('; ') };
  }

  function parseIngredientLine(t) {
    let opt = false, s = t;
    const om = s.match(/^optional\s*[:\-–—]\s*(.+)$/i);
    if (om) { opt = true; s = om[1]; }
    const parts = [];
    const re = new RegExp('\\s+(?:and|\\+|&)\\s+(?=' + QTY + '(?:\\s|[A-Za-z]))', 'i');
    let rest = s;
    for (let guard = 0; guard < 6; guard++) {
      const m = rest.match(re);
      if (!m) break;
      const before = rest.slice(0, m.index);
      if (/^\s*\d+\s*$/.test(before)) break;           // "1 and 1/2 cups"
      parts.push(before); rest = rest.slice(m.index + m[0].length);
    }
    parts.push(rest);
    return parts.map(p => parseOne(p, opt));
  }

  /* ---------- meat / cure kinds (Sausage tab) ---------- */
  let EXTRA_RX = null;
  const MEAT_RX = /\b(sausages?|kielbasa|chorizo|salami|pancetta|lardons?|prosciutto|pork|beef|lamb|mutton|venison|veal|chicken|turkey|duck|goose|boar|neck|shoulder|belly|loin|rump|chuck|brisket|mince|minced|gammon|bacon|back ?fat|lard|liver|offal|trotters?|jowl|cheeks?|tongue|ham|leg|topside|silverside|game|rabbit|mutton)\b/i;
  function kindFor(name, unit) {
    const n = name.toLowerCase();
    if (/\b(?:cure|curing salt|prague powder|insta ?cure|pink salt)\s*(?:#|no\.?\s*)?2\b/.test(n)) return 'cure2';
    if (/\b(?:cure|curing salt|prague powder|insta ?cure|pink salt)\b/.test(n)) return 'cure';
    if (/\b(?:saltpetre|saltpeter|potassium nitrate)\b/.test(n)) return 'saltpetre';
    if (/^(?:fine |coarse |sea |kosher |table |non-?iodi[sz]ed |himalayan |rock )*salt$/.test(n)) return 'salt';
    if ((MEAT_RX.test(n) || (EXTRA_RX && EXTRA_RX.test(n))) && !/\b(stock|broth|casing|casings|seasoning|rub|spice|sauce|gravy|powder|flavou?r)\b/.test(n) && (!unit || /^(g|kg|oz|lb)$/.test(unit))) return 'meat';
    return 'other';
  }

  /* ---------- steps ---------- */
  function joinLines(arr) {
    let out = '';
    arr.forEach(l => { if (!out) out = l; else if (/[A-Za-z]-$/.test(out) && /^[a-z]/.test(l)) out = out.slice(0, -1) + l; else out += ' ' + l; });
    return tidy(out);
  }
  function buildSteps(lines) {
    const para = []; let cur = [];
    lines.forEach(l => { if (l === '') { if (cur.length) para.push(cur); cur = []; } else cur.push(l); });
    if (cur.length) para.push(cur);
    const flat = lines.filter(l => l !== '');
    const marks = flat.filter(l => RX.stepMark.test(l)).length;
    let steps = [];
    if (marks >= 2) {       // "1" / "Title" / body ...  (typical of PDFs printed from web pages)
      let st = null;
      flat.forEach(l => {
        if (RX.stepMark.test(l)) { if (st) steps.push(st); st = { title: '', body: [] }; return; }
        if (!st) return;
        if (!st.title && !st.body.length && l.length <= 70 && !/[.!?]$/.test(l)) st.title = l; else st.body.push(l);
      });
      if (st) steps.push(st);
      steps = steps.map(s => { const b = joinLines(s.body); return s.title && b ? s.title + ': ' + b : (s.title || b); }).filter(Boolean);
      return steps;
    }
    para.forEach(p => {
      const numbered = p.length > 1 && p.every(l => /^(?:step\s*\d+[:.)]?|\d+[.)])\s+\S/i.test(l));
      if (numbered) p.forEach(l => steps.push(tidy(l)));
      else if (p.length > 1 && !para.some(q => q.length === 1) && para.length === 1) {
        // one block with no blank lines: a new step starts after a line that ends a sentence and before a capital
        let curS = [];
        p.forEach((l, i) => { curS.push(l); const nx = p[i + 1]; if (nx && /[.!?]["')]?$/.test(l) && /^[A-Z0-9]/.test(nx) && l.length < 400) { steps.push(joinLines(curS)); curS = []; } });
        if (curS.length) steps.push(joinLines(curS));
      } else steps.push(joinLines(p));
    });
    return steps.map(s => s.replace(/^(?:step\s*\d+[:.)]?|\d+[.)])\s+/i, '').trim()).filter(Boolean);
  }

  /* ---------- the whole text ---------- */
  function parse(text) {
    const dropped = [];
    let lines = String(text).replace(/\r\n?/g, '\n').split('\n').map(l => tidy(l));
    // blank lines are kept as '' markers; clean noise
    const out = []; let sourceUrl = '', seen = 0, skipBlock = 0;
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i];
      if (t === '') { if (out.length && out[out.length - 1] !== '') out.push(''); continue; }
      if (skipBlock > 0) {
        if (RX.stepMark.test(t)) skipBlock = 0; else { dropped.push({ t, why: 'promotional block' }); skipBlock--; continue; }
      }
      if (RX.promoBlock.test(t)) { dropped.push({ t, why: 'promotional block' }); skipBlock = 6; continue; }
      let why = '';
      if (RX.hashtags.test(t)) why = 'hashtags';
      else if (RX.url.test(t)) { why = 'web address'; if (!sourceUrl) sourceUrl = t; }
      else if (RX.promo.test(t)) why = 'promotional line';
      else if (RX.uiWord.test(t)) why = 'page furniture';
      else if (RX.scaleBtns.test(t)) why = 'page furniture (scale buttons)';
      else if (/^[a-z]$/i.test(t)) why = 'stray character';
      else if (seen < 3 && /^@?[a-z0-9_.]{4,40}$/.test(t) && !/\s/.test(t)) why = 'account name';
      else if (/^[\W_]+$/.test(t)) why = 'stray characters';
      else if (/^.{3,60}?\s*[•·|]\s*\d{1,3}$/.test(t) && lines.some((x, j) => j !== i && x.replace(/\s*[•·|]\s*\d{1,3}$/, '') === t.replace(/\s*[•·|]\s*\d{1,3}$/, ''))) why = 'page header';
      if (why) { dropped.push({ t, why }); continue; }
      seen++; out.push(t);
    }
    while (out.length && out[0] === '') out.shift();
    while (out.length && out[out.length - 1] === '') out.pop();

    // title: the first real line, but only if it is not a heading (Ingredients, Method...) or an ingredient line;
    // otherwise the name is left empty and importText() takes it from the file name
    let title = '';
    const f0 = out.findIndex(l => l !== '');
    if (f0 >= 0) {
      const l0 = out[f0];
      const isHead = RX.ingHead.test(l0) || RX.methodHead.test(l0) || RX.notesHead.test(l0) || RX.tableHead.test(l0) || /^(?:serves|makes|yields?|servings?|feeds|prep(?:aration)?|cook(?:ing)?)\b/i.test(l0);
      const po = parseOne(l0);
      const ingLike = po.hasAmount && (po.unit !== '' || l0.length >= 40 || /^\d+\s+(?:x|\u00D7)\s/i.test(l0));
      if (!isHead && !ingLike && l0.length >= 3) {
        title = l0.replace(/\s*[–—|:-]\s*(?:what|how|why|everything|the (?:best|easiest|ultimate)|my|a (?:simple|easy))\b.*$/i, '').replace(/\s+recipe$/i, '').trim();
        out.splice(f0, 1);
        const caps = x => /[A-Z]/.test(x) && !/[a-z]/.test(x);
        if (caps(title) && out[f0] && out[f0] !== '' && caps(out[f0]) && !/\d/.test(out[f0]) && out[f0].length < 60) { title += ' ' + out[f0]; out.splice(f0, 1); }   // PASTA WITH ASPARAGUS / AND PARMA HAM
        if (caps(title)) {
          const small = /^(?:a|an|and|as|at|but|by|for|in|of|on|or the|the|to|with)$/;
          title = title.toLowerCase().split(/\s+/).map((w, i) => (i && small.test(w)) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
        }
      }
    }

    // lines with an amount that stand before an "Ingredients per 1 kg ..." heading are the main meats of a book recipe: they are ingredients too
    const preMeat = [], perIdx = out.findIndex(l => /^ingredients?\s+per\b/i.test(l));
    if (perIdx > 0) {
      const isAmt = x => x.length < 70 && !/[.!?]$/.test(x) && !sentenceLike(x) && parseIngredientLine(x).some(y => y.hasAmount), keep = [];
      for (let i = 0; i < perIdx; i++) {
        const t = out[i];
        if (t !== '' && isAmt(t)) {
          const pv = keep[keep.length - 1];   // "Back fat, hard fat" on one line and "pork trimmings 400 g" on the next
          const joinPrev = pv && pv !== '' && /^[a-z]/.test(t) && pv.length <= 40 && !/[.!?]$/.test(pv) && !isAmt(pv);
          if (joinPrev) keep.pop();
          preMeat.push(joinPrev ? pv + ', ' + t : t);
        } else keep.push(t);
      }
      out.splice(0, perIdx, ...keep);
    }

    // sections
    const sections = lines => {
      let mode = 'pre', group = '', sawMethodHead = false;
      const R = { ing: [], intro: [], methodL: [], after: [], sawMethodHead: false, unclear: 0 };
      for (let i = 0; i < lines.length; i++) {
        const t = lines[i];
        if (t === '') { if (mode === 'method') R.methodL.push(''); else if (mode === 'pre') R.intro.push(''); else if (mode === 'afterIng' || mode === 'notes') R.after.push(''); continue; }
        if (t === UNCLEAR) {   // an unreadable stretch: kept where it matters (ingredients, method), left out of the introduction and notes
          if (mode === 'method') R.methodL.push(t);
          else if (mode === 'ing') parseIngredientLine(t).forEach(x => R.ing.push(Object.assign(x, { grp: group, _flag: 'unreadable line: check the photo' })));
          else R.unclear++;
          continue;
        }
        if (RX.methodHead.test(t) && t.length < 90 && !RX.ingHead.test(t)) { mode = 'method'; R.sawMethodHead = true; continue; }
        if (RX.tableHead.test(t)) continue;
        if (RX.ingHead.test(t) && !/^ingredients?\s+(?:are|is)\b/i.test(t)) { mode = 'ing'; group = ''; continue; }
        if (RX.notesHead.test(t) && mode !== 'pre') { mode = 'notes'; R.after.push(''); continue; }
        { const nm = t.match(/^notes?\s*:\s*(\S.*)$/i); if (nm && mode !== 'pre') { mode = 'notes'; R.after.push(''); R.after.push(nm[1]); continue; } }
        if (mode === 'pre') { R.intro.push(t); continue; }
        if (mode === 'ing') {
          if (isGroupHead(t)) { group = groupName(t); continue; }
          if (sentenceLike(t)) { mode = 'afterIng'; i--; continue; }
          {   // "190g jar Green Giant" / "White Asparagus": a brand name that wraps onto the next line
            const li = R.ing[R.ing.length - 1];
            if (li && li.amount != null && !li.note && /\s[A-Z][a-z]+\s+[A-Z][a-z]+$/.test(li.name) && /^[A-Z][a-z]+(?:\s+[A-Z]?[a-z]+){0,2}$/.test(t) && !parseIngredientLine(t).some(x => x.hasAmount)) { li.name = li.name + ' ' + t; continue; }
          }
          {   // a line that starts with a cooking verb is the method, even before any heading
            const f1 = (t.match(/^[A-Za-z-]+/) || [''])[0].toLowerCase();
            if (R.ing.length && !R.sawMethodHead && VERBS.has(f1) && t.split(/\s+/).length >= 5 && !/^\d/.test(t) && !parseIngredientLine(t).some(x => x.hasAmount)) { mode = 'afterIng'; i--; continue; }
          }
          {   // "and torn into rough pieces": the rest of the previous ingredient
            const l2 = R.ing[R.ing.length - 1];
            if (l2 && /^(?:and|or|then|plus|to|with|into|for)\s/.test(t) && !parseIngredientLine(t).some(x => x.hasAmount)) { l2.note = (l2.note ? l2.note + '; ' : '') + t; continue; }
          }
          const items = parseIngredientLine(t);
          if (items.some(x => x.hasAmount) || looksLikeName(t)) { items.forEach(x => R.ing.push(Object.assign(x, { grp: group }))); continue; }
          if (t.length < 100 && !/[.!?]$/.test(t) && (() => {   // more ingredients still to come before the method?
            let seen = 0;
            for (let j = i + 1; j < lines.length && seen < 14; j++) {
              const u = lines[j]; if (u === '') continue; seen++;
              if (RX.methodHead.test(u) || RX.notesHead.test(u)) return false;
              if (u.length < 100 && !/[.!?]$/.test(u) && !sentenceLike(u) && (isGroupHead(u) || parseIngredientLine(u).some(x => x.hasAmount))) return true;
            }
            return false;
          })()) { parseIngredientLine(t).forEach(x => R.ing.push(Object.assign(x, { grp: group }))); continue; }
          mode = 'afterIng'; i--; continue;   // let the afterIng rules decide whether this is the first method line
        }
        if (mode === 'afterIng' || mode === 'notes') {
          const first = (t.match(/^[A-Za-z-]+/) || [''])[0].toLowerCase();
          if (!R.sawMethodHead && mode === 'afterIng' && ((/^(?:step\s*\d+|\d+[.)])\s/i.test(t)) || (t.length >= 25 && VERBS.has(first) && t.split(/\s+/).length >= 5))) { mode = 'method'; R.methodL.push(t); continue; }
          R.after.push(t); continue;
        }
        R.methodL.push(t);
      }
      return R;
    };
    const warnings = [];
    // multi-part recipes: Heading / amount lines / method lines, repeated (e.g. pastry, filling, mould for a pâté en croûte)
    const multi = (() => {
      if (out.some(l => RX.ingHead.test(l) || RX.methodHead.test(l))) return null;
      const AMT = new RegExp('^' + QTY + '\\s*[A-Za-z\u00C0-\u00FF\u0152\u0153]');
      const alt = /^(?:ou|or|oder|o)\s+(?=\d)/i;
      const isIng = t => !!t && t.length < 100 && !/[.!?]$/.test(t) && (AMT.test(t) || (parseOne(t).hasAmount && t.split(/\s+/).length <= 12));
      const nb = []; out.forEach((t, i) => { if (t !== '') nb.push(i); });
      const heads = [];
      nb.forEach((ix, k) => {
        const t = out[ix], nx = nb[k + 1];
        if (!isIng(t) && !alt.test(t) && t.length <= 90 && !/[.!?]$/.test(t) && nx !== undefined && isIng(out[nx])) {
          let run = 0; for (let q = k + 1; q < nb.length && isIng(out[nb[q]]); q++) run++;
          // a real group heading has a run of ingredient lines (or a colon) and is not "Serves 2" or a single odd line before one amount
          if (!/^(?:serves|makes|yields?|servings?|feeds|for)\b/i.test(t) && (run >= 2 || /:\s*$/.test(t))) heads.push(ix);
        }
      });
      if (heads.length < 2) return null;
      const ingr = [], stepsM = [], blocks = [];
      heads.forEach((hi, k) => {
        const end = k + 1 < heads.length ? heads[k + 1] : out.length;
        const group = out[hi].replace(/\s*[:\uFF1A]\s*$/, '').trim(), n0 = ingr.length, methodL = [];
        for (let j = hi + 1; j < end; j++) {
          const t = out[j]; if (t === '') continue;
          if (alt.test(t) && ingr.length > n0 && !methodL.length) { const pv = ingr[ingr.length - 1]; pv.note = (pv.note ? pv.note + '; ' : '') + t.charAt(0).toLowerCase() + t.slice(1); continue; }
          if (!methodL.length && isIng(t)) { parseIngredientLine(t).forEach(x => ingr.push(Object.assign(x, { grp: group }))); continue; }
          methodL.push(t);
        }
        blocks.push({ group, methodL });
      });
      if (ingr.length < 4) return null;
      const withM = blocks.filter(b => b.methodL.length), unnum = t => t.replace(/^(?:step\s*\d+[:.)]?|\d+[.)])\s+/i, '').trim();
      // one method after all the ingredient groups belongs to the whole recipe, so it gets no heading of its own
      const shared = withM.length === 1 && blocks[blocks.length - 1] === withM[0];
      withM.forEach(b => { if (!shared) stepsM.push('## ' + b.group); b.methodL.forEach(t => stepsM.push(unnum(t))); });
      return { ing: ingr, steps: stepsM, intro: out.slice(0, heads[0]).filter(Boolean) };
    })();
    let R = multi ? { ing: multi.ing, intro: multi.intro, methodL: [], after: [], sawMethodHead: true } : sections(out);
    if (R.unclear) warnings.push(R.unclear + ' unreadable stretch' + (R.unclear === 1 ? '' : 'es') + ' in the introduction or notes ' + (R.unclear === 1 ? 'was' : 'were') + ' left out.');
    if (preMeat.length && !multi) R.ing = [].concat(...preMeat.map(l => parseIngredientLine(l))).map(x => Object.assign(x, { grp: 'Meat' })).concat(R.ing);
    if (multi) warnings.push('Read as a recipe in several parts: the ingredients are grouped under their headings, and any method that came with a heading is in the Method under the same heading.');
    if (!R.ing.length && !multi) {
      // no ingredient heading: use the longest run of lines that carry an amount
      const isIngLine = t => t && t !== '' && !RX.methodHead.test(t) && !RX.ingHead.test(t) && t.length < 100 && !/[.!?]$/.test(t) &&
        (new RegExp('^' + QTY + '\\s*[A-Za-z]').test(t) || (parseOne(t).hasAmount && t.split(/\s+/).length <= 12));
      let runStart = -1, runEnd = -1, best = [0, 0];
      for (let i = 0; i <= out.length; i++) {
        const t = out[i];
        if (isIngLine(t)) { if (runStart < 0) runStart = i; runEnd = i; }
        else if (t === '' && runStart >= 0) { /* a blank inside the run */ }
        else { if (runStart >= 0 && runEnd - runStart + 1 > best[1] - best[0]) best = [runStart, runEnd + 1]; runStart = -1; }
      }
      if (best[1] - best[0] >= 3) {
        const out2 = out.slice(0, best[0]).concat(['Ingredients'], out.slice(best[0], best[1]), [''], out.slice(best[1]));
        R = sections(out2);
        warnings.push('No “Ingredients” heading was found, so the lines that start with an amount were used.');
      }
    }
    const ing = R.ing, intro = R.intro, methodL = R.methodL, after = R.after;
    if (!ing.length) warnings.push('No ingredients were found. Check the original text, or add them by hand.');

    // steps and trailing non-step paragraphs
    let steps = multi ? multi.steps : buildSteps(methodL);
    if (!multi) for (let q = 0; q < steps.length - 1; q++) if (!/[.!?:;)\u201D"']$/.test(steps[q]) && /^[a-z]/.test(steps[q + 1])) { steps.splice(q, 2, steps[q] + ' ' + steps[q + 1]); q--; }   // a paragraph break in the middle of a sentence
    if (!multi && steps.length <= 2) {   // the method is one or two long paragraphs: one step per sentence
      const splitSent = st => {
        const parts = st.split(/(?<=[a-z)\u201D"'][.!?])\s+(?=[A-Z\u201C"\[])/).filter(Boolean), merged = [];
        parts.forEach(x => { if (merged.length && (merged[merged.length - 1].length < 25 || /\b(?:tsp|tbsp|approx|min|oz|lb|e\.g|i\.e|no)\.$/i.test(merged[merged.length - 1]))) merged[merged.length - 1] += ' ' + x; else merged.push(x); });
        return merged;
      };
      steps = [].concat(...steps.map(st => st.length > 250 ? splitSent(st) : [st]));
    }
    { const nu = steps.filter(x => x.indexOf(UNCLEAR) >= 0).length; if (nu) warnings.push(nu + ' step' + (nu === 1 ? ' has' : 's have') + ' a stretch marked ' + UNCLEAR + ': type it in from the photo.'); }
    const trailing = [];
    while (!multi && steps.length > 2) {
      const last = steps[steps.length - 1], first = (last.match(/^[A-Za-z’']+/) || [''])[0];
      if (NONSTEP.test(first) && !VERBS.has(first.toLowerCase()) && !/\d/.test(last.slice(0, 40)) && !/^(?:[^:]{3,60}: )/.test(last)) { trailing.unshift(steps.pop()); } else break;
    }
    if (!steps.length && ing.length) warnings.push('No method was found.');

    // notes = intro + text between sections + trailing paragraphs
    const joinNote = c => { let o = ''; c.forEach((l, i) => { if (!i) o = l; else if (c[i - 1].length < 50 || /[:]$/.test(c[i - 1])) o += '\n' + l; else if (/[A-Za-z]-$/.test(o) && /^[a-z]/.test(l)) o = o.slice(0, -1) + l; else o += ' ' + l; }); return tidy(o.replace(/\n/g, '\u0001')).replace(/\u0001/g, '\n'); };
    const paras = arr => { const ps = []; let c = []; arr.forEach(l => { if (l === '') { if (c.length) ps.push(joinNote(c)); c = []; } else c.push(l); }); if (c.length) ps.push(joinNote(c)); return ps; };
    const notes = [].concat(paras(intro), paras(after), trailing);
    if (sourceUrl) notes.push('Source: ' + sourceUrl);

    const ingredients = ing.map(x => ({ grp: x.grp || '', name: x.name, amount: x.amount, unit: x.unit, note: x.note, _flag: x.flag || '' }));
    return { name: tidy(title), ingredients, steps, notes: notes.filter(Boolean).join('\n\n'), dropped, warnings, mode: 'rules' };
  }

  /* ---------- recipe name from the file name ---------- */
  function nameFromFile(fn) {
    let n = String(fn || '').replace(/^.*[\\/]/, '').replace(/\.[A-Za-z0-9]{1,5}$/, '');
    n = n.replace(/%20/g, ' ').replace(/[_]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
    if (!/\s/.test(n.trim())) n = n.replace(/-+/g, ' ');           // lv-laurent-vettraino -> words
    n = n.replace(/\s+-\s+/g, ' - ').replace(/\s+/g, ' ').trim();
    const tail = /[\s\-]*(?:\(\d+\)|\[\d+\]|v(?:er(?:sion)?)?\.?\s*\d+(?:[.\-]\d+)*|copy(?:\s*\d+)?|final|latest|new|old|draft|edited|revised|rev\s*\d+|\d{1,2})$/i;
    for (let g = 0; g < 4 && tail.test(n) && n.replace(tail, '').trim().length >= 3; g++) n = n.replace(tail, '').trim();
    n = n.replace(/^(?:copy of|recipe for|recipe[:\s-]+)\s*/i, '').replace(/\s+recipe$/i, '').trim();
    if (n.length < 3 || /^(?:document|doc|untitled|download(?:ed)?|scan(?:ned)?|image|img|photo|file|recipe|recipes|new|text|page|print|pasted text)\s*\d*$/i.test(n) || /^[\d\s\-.]+$/.test(n) || /^[0-9a-f]{12,}$/i.test(n)) return '';
    return n.charAt(0).toUpperCase() + n.slice(1);
  }

  /* ---------- guesses that depend on the tabs the user has ---------- */
  function guessTab(p, ctx) {
    const ids = new Set(ctx.tabs.map(t => t.id)), title = p.name.toLowerCase();
    const all = (p.name + ' ' + p.ingredients.map(i => i.name).join(' ')).toLowerCase();
    let want = '';
    if (/p[aâ]t[ée] en cro[uû]te|pate en croute/.test(all)) want = 'pate';
    else if (/\b(sausage|sausages|bratwurst|chorizo|salami|saucisson|kielbasa|kabanos|merguez|bacon|ham|gammon|pancetta|guanciale|lardo|cured|curing|black pudding|boudin|frankfurter|mortadella|bologna|lap cheong|nduja)\b/.test(title) || /\b(cure #?[12]|curing salt|prague powder|hog casings?|sheep casings?)\b/.test(all)) want = 'sausage';
    else if (/\b(cheese|cheddar|camembert|brie|paneer|halloumi|ricotta|mozzarella|feta)\b/.test(title) && /\b(rennet|culture|curd|mesophilic|thermophilic)\b/.test(all + ' ' + p.steps.join(' ').toLowerCase())) want = 'cheese';
    if (want && ids.has(want)) return want;
    if (ids.has('other')) return ctx.currentTab && ctx.currentTab !== 'notes' && ctx.currentTab !== 'sausage' && ids.has(ctx.currentTab) ? ctx.currentTab : 'other';
    return ctx.currentTab && ctx.currentTab !== 'notes' && ids.has(ctx.currentTab) ? ctx.currentTab : ctx.tabs[0].id;
  }
  function guessCategory(p, tab, cats) {
    if (!cats || !cats.length) return '';
    const hay = (p.name + ' ' + p.ingredients.map(i => i.name).join(' ') + ' ' + p.steps.join(' ')).toLowerCase(), title = p.name.toLowerCase();
    let best = '', bs = 0;
    cats.forEach(c => {
      const cl = c.toLowerCase(); let sc = 0;
      cl.split(/[^a-zà-ÿ]+/).filter(w => w.length > 3).forEach(w => { const st = w.replace(/(?:ies|es|s)$/, ''); if (st.length > 2 && title.includes(st)) sc += 3; else if (st.length > 3 && hay.includes(st)) sc += 1; });
      if (/dry|ferment|salami|air/.test(cl) && /dry.?cur|air.?dr|ferment|salami|hung|mature/.test(hay)) sc += 3;
      if (/smok|cook/.test(cl) && /smok|poach|cooked/.test(title)) sc += 3;
      if (/fresh/.test(cl) && tab === 'sausage' && !/cure|smok|dry.?cur|ferment/.test(hay)) sc += 2;
      if (/bacon|ham|cured|cure/.test(cl) && /bacon|ham\b|gammon|cure\b|curing/.test(title)) sc += 3;
      if (sc > bs) { bs = sc; best = c; }
    });
    return bs >= 2 ? best : '';
  }

  function finish(p, ctx, extra) {
    extra = extra || {};
    const tab = (p.tab && ctx.tabs.some(t => t.id === p.tab)) ? p.tab : guessTab(p, ctx);
    const sa = tab === 'sausage', cats = (ctx.cats && ctx.cats[tab]) || [];
    let cat = p.category && cats.includes(p.category) ? p.category : guessCategory(p, tab, cats);
    const text = (p.name + ' ' + p.ingredients.map(i => i.name).join(' ') + ' ' + p.steps.join(' ')).toLowerCase();
    const cured = /\b(cure|curing|cured|smok|nitrite|nitrate|ferment|bacon|ham|gammon|dry.?cur)/.test(text);
    const ingredients = p.ingredients.map(i => {
      const kind = sa ? kindFor(i.name, i.unit) : 'other';
      return { grp: i.grp || (sa && kind === 'meat' ? 'Meat' : ''), name: i.name, amount: i.amount, unit: i.unit, kind, salt_frac: null, fat_frac: null, note: i.note || '', _flag: i._flag || '' };
    });
    const guesses = [];
    guesses.push('tab: ' + (ctx.tabs.find(t => t.id === tab) || { label: tab }).label);
    if (cat) guesses.push('category: ' + cat);
    if (sa) guesses.push('salt rule: ' + (cured ? 'cured / smoked' : 'fresh sausage'));
    return {
      draft: { id: 0, name: p.name, category: cat, collection: tab, source: extra.source || '', salt_class: sa ? (cured ? 'cured' : 'fresh') : 'none', salt_basis: 'meat', ref: '', notes: p.notes || '', method: p.steps.join('\n'), favorite: false, ingredients },
      guesses, flagged: ingredients.filter(i => i._flag).length
    };
  }
  function reKinds(d) {   // after the user changes the tab to Sausage
    d.ingredients.forEach(i => { if (i.kind === 'other') i.kind = kindFor(i.name, i.unit); if (i.kind === 'meat' && !i.grp) i.grp = 'Meat'; });
  }
  function setMeatExtra(str) {   // extra words typed in Settings that mark an ingredient as meat
    const w = String(str || '').split(/[,;\n]+/).map(x => x.trim().toLowerCase()).filter(Boolean);
    EXTRA_RX = w.length ? new RegExp('\\b(?:' + w.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\b', 'i') : null;
  }
  return { parse, finish, reKinds, parseIngredientLine, parseNum, kindFor, setMeatExtra, nameFromFile, UNCLEAR };
})();
/* PARSER END */

/* ====================== import from file: screens ====================== */
const smartOK = () => AIR.hasKey();
const smartOn = () => AIR.on();
function impCtx() {
  const tabs = tabList().map(t => ({ id: t.id, label: t.label })), cats = {};
  tabs.forEach(t => cats[t.id] = categoriesFor(t.id));
  return { tabs, cats, currentTab: V.coll };
}
function impCardHTML() {
  const im = V.imp;
  if (!im) return `<div class="card" id="imp-card"><h2>📄 Import from a file</h2>
    <div class="dropzone" id="imp-drop">Drop a <b>.pdf</b>, <b>.docx</b>, <b>.txt</b> or a <b>photo</b> (.jpg, .png) of a recipe here, or
      <button class="btn small" id="imp-choose">Choose file…</button> <button class="btn small" id="imp-photo">📷 Photo…</button> <button class="btn small" id="imp-paste">Paste text…</button>
      <input type="file" id="imp-file" accept=".pdf,.docx,.txt,.text,.md,.jpg,.jpeg,.png,.webp,.bmp,.gif,.heic,.heif,image/*" hidden>
      <input type="file" id="imp-photo-file" accept="image/*" capture="environment" hidden></div>
    ${smartOK() ? `<p class="row-inline" style="margin:10px 0 0"><label><input type="radio" name="imp-mode" value="rules" ${smartOn() ? '' : 'checked'} style="width:auto"> This device only (free)</label>
      <label><input type="radio" name="imp-mode" value="smart" ${smartOn() ? 'checked' : ''} style="width:auto"> ✦ This device and the AI, cross-checked (the file is sent to Anthropic)</label></p>` : '<p class="help">With an API key (Settings, AI and Library) the AI reads the recipe too, and the two readings are cross-checked.</p>'}
    <p class="help">Recipe Book turns the file into a draft below. You check it, change anything you like, then Save. <b>Lots of files?</b> <button class="btn small" id="imp-bulk">Bulk import…</button></p></div>`;
  if (V.bulkOpen) return `<div class="card" id="imp-card"><h2>📄 From bulk import: ${esc(im.name)}</h2>
    <p class="row-inline"><button class="btn small" id="imp-bulkback">← Back to the bulk list</button><span class="help">Save adds this recipe and takes you back to the list; Cancel goes back without it.</span></p>
    <p>${im.mode === 'smart' ? 'Read by the AI and this device.' : 'Read by this device.'} ${esc(im.guesses.join(' · '))} <span class="muted">(guessed, so please check)</span></p>
    ${(im.cc || []).map(t => '<p class="help"><b>' + esc(t) + '</b></p>').join('')}
    ${im.flagged ? `<p><b>⚠ ${im.flagged} ingredient line${im.flagged === 1 ? '' : 's'}</b> need a look (highlighted below).</p>` : ''}
    ${im.warnings.map(w => '<p class="help">ⓘ ' + esc(w) + '</p>').join('')}
    ${im.dupe ? '<p style="color:var(--bad)"><b>A recipe called “' + esc(im.dupe) + '” already exists.</b> Change the name before saving.</p>' : ''}
    <div class="row-inline"><button class="btn small" id="imp-orig">Show the original text</button>
      ${im.token ? `<label class="row-inline" style="font-size:calc(13px*var(--ts,1))"><input type="checkbox" id="imp-keep" ${im.keep ? 'checked' : ''} style="width:auto"> Keep a copy of the file in Drive and link it</label>` : ''}</div></div>`;
  return `<div class="card" id="imp-card"><h2>📄 ${im.q ? 'Recipe ' + im.q.i + ' of ' + im.q.n + ' from ' : 'Draft made from '}${esc(im.name)}</h2>
    ${im.q ? `<p class="row-inline"><span class="help">Save this one to open the next. Cancel stops importing the rest.</span><button class="btn small" id="imp-skip">Skip this recipe</button></p>` : ''}
    <p>${im.mode === 'smart' ? 'Read by the AI and this device.' : 'Read by this device.'} ${esc(im.guesses.join(' · '))} <span class="muted">(guessed, so please check)</span></p>
    ${(im.cc || []).map(t => '<p class="help"><b>' + esc(t) + '</b></p>').join('')}
    ${im.devOnly && im.devOnly.length ? `<details><summary class="help" style="cursor:pointer">Found only by this device: ${im.devOnly.length} line${im.devOnly.length === 1 ? '' : 's'} (not added; add any that are real)</summary><ul class="help">${im.devOnly.map(x => '<li>' + esc(x) + '</li>').join('')}</ul></details>` : ''}
    ${im.flagged ? `<p><b>⚠ ${im.flagged} ingredient line${im.flagged === 1 ? '' : 's'}</b> need a look (highlighted below; click the ⚠ or edit the line to clear it).</p>` : '<p>No ingredient lines were flagged, but please check the amounts against the original.</p>'}
    ${im.warnings.map(w => '<p class="help">ⓘ ' + esc(w) + '</p>').join('')}
    ${im.dupe ? '<p style="color:var(--bad)"><b>A recipe called “' + esc(im.dupe) + '” already exists.</b> Change the name before saving.</p>' : ''}
    <div class="row-inline"><button class="btn small" id="imp-orig">Show the original text</button> <button class="btn small" id="imp-copy" title="Copies the text the import worked from and the draft as it is now, to paste into a chat">Copy details</button>
      ${im.token ? `<label class="row-inline" style="font-size:calc(13px*var(--ts,1))"><input type="checkbox" id="imp-keep" ${im.keep ? 'checked' : ''} style="width:auto"> Keep a copy of the file in Drive (Recipe Book Data/files) and link it</label>` : ''}
      <button class="btn small" id="imp-again">Import a different file</button></div>
    ${im.dropped.length ? `<details style="margin-top:8px"><summary class="help" style="cursor:pointer">Left out: ${im.dropped.length} line${im.dropped.length === 1 ? '' : 's'} (adverts, hashtags, page furniture)</summary><ul class="help">${im.dropped.map(d => '<li>' + esc(d.t) + ' <i>— ' + esc(d.why) + '</i></li>').join('')}</ul></details>` : ''}</div>`;
}
function bindImport() {
  const drop = $('#imp-drop');
  if (drop) {
    $('#imp-choose').onclick = () => $('#imp-file').click();
    $('#imp-file').onchange = e => { const f = e.target.files[0]; if (f) importFile(f); };
    $('#imp-paste').onclick = importPasteDialog;
    $('#imp-photo').onclick = () => $('#imp-photo-file').click();
    $('#imp-photo-file').onchange = e => { const f = e.target.files[0]; if (f) importFile(f); };
    ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) importFile(f); });
  }
  if ($('#imp-orig')) $('#imp-orig').onclick = toggleOrig;
  if ($('#imp-bulk')) $('#imp-bulk').onclick = async () => { if (dirty && !(await confirmBox('<h3>Throw away this draft?</h3>', 'Discard', true))) return; dirty = false; V.draft = null; V.page = 'bulk'; render(); };
  if ($('#imp-bulkback')) $('#imp-bulkback').onclick = () => $('#e-cancel').click();
  if ($('#imp-skip')) $('#imp-skip').onclick = async () => { if (dirty && !(await confirmBox('<h3>Skip this recipe?</h3><p>Your edits to it are lost.</p>', 'Skip', true))) return; dirty = false; importNext(null); };
    if ($('#imp-copy')) $('#imp-copy').onclick = copyImportReport;
  if ($('#imp-keep')) $('#imp-keep').onchange = e => { V.imp.keep = e.target.checked; };
  $$('input[name=imp-mode]').forEach(r => r.onchange = () => AIR.setOn(r.value === 'smart' && r.checked));
  if ($('#imp-again')) $('#imp-again').onclick = async () => {
    if (dirty && !(await confirmBox('<h3>Throw away this draft?</h3><p>Your edits to it will be lost.</p>', 'Discard', true))) return;
    newRecipe();
  };
}
async function copyImportReport() {   // everything about this import as plain text, to paste into a chat instead of taking screenshots
  const im = V.imp, d = V.draft; if (!im || !d) return;
  const L = ['RECIPE BOOK IMPORT REPORT (version ' + VERSION + ')', 'File: ' + im.name + ' | ' + (im.mode === 'smart' ? 'smart' : 'standard') + ' import'];
  if (im.ocrInfo) {
    L.push('Text recognition: ' + Math.round(im.ocrInfo.conf) + '% sure overall; ' + (im.ocrInfo.dbg || ''));
    if (im.ocrInfo.unsure.length) L.push('Lines with uncertain numbers: ' + JSON.stringify(im.ocrInfo.unsure));
  }
  L.push('Guesses: ' + im.guesses.join(' | '));
  im.warnings.forEach(w => L.push('Warning: ' + w));
  L.push('', '--- TEXT THE IMPORT WORKED FROM (one line per line) ---', im.text, '', '--- DRAFT AS IT IS NOW ---',
    'Name: ' + d.name, 'Tab: ' + d.collection + ' | Category: ' + (d.category || '') + ' | Salt class: ' + d.salt_class + ' (basis ' + d.salt_basis + ')',
    'Ingredients (group | amount unit | name | type | note | flag):');
  (d.ingredients || []).forEach(i => L.push(' ' + [i.grp || '-', (i.amount == null || i.amount === '' ? '' : i.amount) + ' ' + (i.unit || ''), i.name, i.kind || '', i.note || '', i._flag || ''].join(' | ')));
  L.push('', 'Method:', d.method || '(empty)', '', 'Notes:', d.notes || '(empty)');
  if (im.dropped.length) L.push('', 'Left out: ' + JSON.stringify(im.dropped));
  const t = L.join('\n');
  try { await navigator.clipboard.writeText(t); }
  catch (e) { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
  toast('Copied. Paste it into the chat.');
}
function toggleOrig() {
  let p = $('#origpane'); if (p) { p.remove(); return; }
  p = document.createElement('div'); p.id = 'origpane'; p.className = 'noprint';
  p.innerHTML = '<div class="ophead"><b>Original text</b><span class="muted">' + esc(V.imp.name) + '</span><button class="btn small" id="op-close">✕ Close</button></div>' + (V.imp.img ? '<img src="' + V.imp.img + '" alt="the photo" style="max-width:100%;display:block;margin:0 0 10px">' : '') + '<pre>' + esc(V.imp.text) + '</pre>';
  document.body.appendChild(p); $('#op-close').onclick = () => p.remove();
}
async function importFile(file) {
  const ext = (file.name.match(/\.[^.]+$/) || [''])[0].toLowerCase();
  if (!['.pdf', '.docx', '.txt', '.text', '.md'].concat(IMG_EXT).includes(ext)) { toast('Recipe Book can import .pdf, .docx and .txt files and photos (.jpg, .png)', true); return; }
  toast('Reading ' + file.name + '…');
  let ex;
  try {
    ex = await extractFile(file);
  } catch (e) { if (!e.silent) toast(e.message, true); return; }
  await importText(ex.text, { name: ex.name, token: ex.token, ocr: ex.ocr, img: ex.img });
}
async function importPasteDialog() {
  const p = modal('<h3>Paste a recipe</h3><p class="help">Copy the recipe from a web page or document and paste it here.</p><textarea id="imp-paste-text" rows="12" style="width:100%" placeholder="Title, ingredients, method…"></textarea>',
    [{ label: 'Cancel', value: false }, { label: 'Make a draft', value: true, cls: 'primary' }]);
  const ta = $('#imp-paste-text'); if (ta) ta.focus();
  const ok = await p;
  if (ok && ta && ta.value.trim()) importText(ta.value, { name: 'Pasted text', token: '' });
}
function smartToParsed(j) {
  const num = v => { if (v == null || v === '') return null; const x = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.')); return isFinite(x) ? x : null; };
  const ings = (Array.isArray(j.ingredients) ? j.ingredients : []).map(i => {
    const a = num(i.amount);
    return { grp: String(i.group || '').trim(), name: String(i.name || '').trim(), amount: a, unit: a == null ? '' : String(i.unit || '').trim().toLowerCase(), note: String(i.note || '').trim(), _flag: i.check ? String(i.why || 'Claude was not sure about this line') : '' };
  }).filter(i => i.name);
  return { name: String(j.name || '').trim(), tab: String(j.tab || '').trim(), category: String(j.category || '').trim(), ingredients: ings,
    steps: (Array.isArray(j.steps) ? j.steps : []).map(x => String(x).trim()).filter(Boolean), notes: String(j.notes || '').trim(), dropped: [],
    warnings: ['Read by Claude (' + (j.model || 'model') + '). Check the amounts against the original.'], mode: 'smart' };
}
/* 5.7.1: the AI may find several recipes in one file. You choose which to import; each then becomes its own draft in turn
   ("Recipe 2 of 5"), cross-checked against the part of this device's text where it starts. */
async function aiReadAll(text, meta, ctx) {
  const f = meta.token && pendingFiles[meta.token] ? pendingFiles[meta.token].file : null;
  const a = await AIR.read('recipe', text, f, !!meta.ocr, ctx), chunks = AIR.split(text, a.recipes);
  return a.recipes.map((j, k) => {
    const parsed = smartToParsed(j), dev = chunks[k] != null ? IMP.parse(chunks[k]) : null;
    parsed.warnings = [a.pictures ? 'The AI read the ' + (a.pictures > 1 ? a.pictures + ' pages directly' : 'picture directly') + '; this device read it by text recognition.' : 'The AI and this device both read the text.'];
    if (j.translated) parsed.warnings.push('Translated from ' + (j.language || 'the original language') + ' by the AI. The original is under Show the original text.');
    if (j.name_from === 'text') parsed.warnings.push('This recipe has no title in the file: the AI named it from the text.');
    const r = dev ? AIR.cross(parsed.ingredients, dev.ingredients) : { nosplit: true, devOnly: [] };
    if (!parsed.name && dev && dev.name) parsed.name = dev.name;
    return { parsed, mode: 'smart', cc: AIR.summary(r, k === 0 ? a.usage : null), devOnly: r.devOnly || [], name: parsed.name || 'Untitled recipe', named: j.name_from === 'text', usage: k === 0 ? a.usage : null };
  });
}
function pickRecipes(items) {
  return modal('<h3>This file holds ' + items.length + ' recipes</h3><p>Tick the ones to import. Each opens as its own draft for you to check and save, one after another.</p>' +
    '<div class="pickrec">' + items.map((it, k) => '<label class="chk" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" data-k="' + k + '" checked style="width:auto;flex:none"><span><b>' + esc(it.name) + '</b> <span class="muted">' +
      plural(it.parsed.ingredients.length, 'ingredient') + (it.named ? ', named by the AI' : '') + '</span></span></label>').join('') + '</div>',
    [{ label: 'Cancel', value: null }, { label: 'Import the ticked ones', cls: 'primary', value: o => { const ks = [...o.querySelectorAll('[data-k]')].filter(x => x.checked).map(x => +x.dataset.k); return ks.length ? ks.map(k => items[k]) : null; } }]);
}
const looksMulti = text => (text.match(/^[ \t]*(ingredients|ingredient list)[ \t]*:?[ \t]*$/gim) || []).length > 1 || (text.match(/^[ \t]*(method|preparation|directions|instructions)[ \t]*:?[ \t]*$/gim) || []).length > 1;
async function importText(text, meta) {
  const ctx = impCtx();
  const want = ($('input[name=imp-mode]:checked') || {}).value || (smartOn() ? 'smart' : 'rules');
  V.impQ = null;
  if (want === 'smart' && smartOK()) {
    const pt = progressToast('The AI is reading the file (10–60 seconds)…'); let items = null;
    try { items = await aiReadAll(text, meta, ctx); }
    catch (e) { toast('The AI could not read it (' + e.message + '). This device’s reading is used instead.', true); }
    finally { pt.done(); }
    if (items) {
      if (items.length > 1) { items = await pickRecipes(items); if (!items) return; }
      if (items.length > 1) V.impQ = { items, i: 0, text, meta, ctx, book: null };
      return draftFrom(items[0], text, meta, ctx);
    }
  }
  const parsed = IMP.parse(text);
  if (looksMulti(text)) parsed.warnings = (parsed.warnings || []).concat('This looks like more than one recipe, and this device’s reader puts them all into one draft. Use the AI reading (it splits them), or cut the text down to one recipe.');
  draftFrom({ parsed, mode: 'rules', cc: null, devOnly: [] }, text, meta, ctx);
}
/* after a queued draft is saved or skipped: open the next one, carrying the Book over (the page is left for you) */
function importNext(saved) {
  const q = V.impQ; if (!q) return false;
  if (saved) q.book = { book: saved.book || '', book_title: saved.book_title || '' };
  if (++q.i >= q.items.length) { V.impQ = null; toast('That was the last recipe from the file'); return false; }
  draftFrom(q.items[q.i], q.text, q.meta, q.ctx); return true;
}
/* 5.18.0: the draft a reading makes, shared by the one-at-a-time import and bulk import */
function buildDraft(it, text, meta, ctx, several) {
  const parsed = it.parsed, mode = it.mode;
  if (!parsed.name && meta.token && !several) {   // the text has no title line: the file name is the recipe name
    const fn = IMP.nameFromFile(meta.name);
    if (fn) { parsed.name = fn; parsed.warnings = (parsed.warnings || []).concat('The recipe name was taken from the file name (' + meta.name + ') because the text has no title line.'); }
  }
  if (meta.ocr && mode !== 'smart') {
    const n = flagUnsure(parsed, meta.ocr.unsure);
    parsed.warnings = (parsed.warnings || []).concat('Read from ' + (meta.img ? 'a photo' : 'a scanned PDF') + ' by text recognition (' + Math.round(meta.ocr.conf) + '% sure overall). Check every amount against the original: the reader often drops a decimal point (2.5 g read as 25 g) and misreads \u00BD, \u00BC and \u00BE.' + (n ? ' The ' + n + ' amount' + (n === 1 ? '' : 's') + ' the reader was unsure of ' + (n === 1 ? 'is' : 'are') + ' highlighted.' : '') + (meta.ocr.note ? ' ' + meta.ocr.note : ''));
  }
  const fin = IMP.finish(parsed, ctx, {});
  if (S.settings.conv_import !== false && fin.draft.collection === 'other') {   // grams for solids, ml or litres for liquids; the original is kept in the note
    const ch = convertIngredients(fin.draft.ingredients, true);
    if (ch.length) { const g = ch.filter(c => c.generic).map(c => c.name); parsed.warnings = (parsed.warnings || []).concat('Converted ' + plural(ch.length, 'amount') + ' to grams or millilitres; each original amount is in the ingredient\u2019s note.' + (g.length ? ' These cups or spoons have no row of their own in Settings \u2192 Conversions, so the general figure was used: ' + g.join(', ') + '.' : '')); }
  }
  return fin;
}
function draftFrom(it, text, meta, ctx) {
  const parsed = it.parsed, mode = it.mode, cc = it.cc, devOnly = it.devOnly;
  const fin = buildDraft(it, text, meta, ctx, !!V.impQ || !!it.several);
  const nm = (fin.draft.name || '').toLowerCase();
  const dupe = nm && [].concat(S.recipes, S.trash || []).some(r => String(r.name || '').toLowerCase() === nm) ? fin.draft.name : '';
  if (V.impQ && V.impQ.book && V.impQ.book.book) Object.assign(fin.draft, V.impQ.book);
  V.page = 'new'; V.draft = fin.draft; dirty = true;
  V.imp = { name: meta.name, token: meta.token || '', img: meta.img || '', text, mode, guesses: fin.guesses, flagged: fin.flagged, dropped: parsed.dropped || [], warnings: parsed.warnings || [], keep: !!meta.token, dupe, cc, devOnly, q: V.impQ ? { i: V.impQ.i + 1, n: V.impQ.items.length } : null, ocrInfo: meta.ocr ? { conf: meta.ocr.conf, unsure: meta.ocr.unsure || [], dbg: meta.ocr.dbg || '' } : null };
  if (!fin.draft.ingredients.length) toast('No ingredients were found in that text. Check the original text, or fill them in by hand.', true);
  render();
  if (mode === 'smart') { const d = V.draft; AIF.offer(AIF.gapsRecipe(d), () => AIF.fillRecipe(d), () => renderEditor()); }
}

