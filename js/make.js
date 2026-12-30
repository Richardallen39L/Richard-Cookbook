'use strict';
/* ====================== make log: tick off a make, save the result with notes (like Cheese Book) ====================== */
const runPath = rid => 'makes/run-' + rid + '.json';
const getRun = rid => {   // the make in progress for this recipe
  const r = Store.get(runPath(rid)); if (!r) return null;
  if (Array.isArray(r.cure)) r.cure = r.cure.length ? { pct: 70, plan: {}, cal: null, closed: null, turns: [], saus: r.cure.map(s => ({ l: s.l, t: r.start, w0: s.w0, note: s.note || '', w: [] })) } : null;
  return r;
};
const fmtHM = t => { const d = new Date(t); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
const fmtDT = t => { const d = new Date(t); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + fmtHM(t); };
const fmtD = t => { const d = new Date(t); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
const fmtS = t => { const d = new Date(t); return d.getDate() + '/' + (d.getMonth() + 1) + '/' + String(d.getFullYear()).slice(2); };
const g1 = v => (Math.round(v * 10) / 10).toString();
const isMakePath = p => p.endsWith('.json') && !/^makes\/run-/.test(p);
function migMake(x) {   // older saved makes kept ticks as lists; give them the same tick maps as a live make
  if (x && x.cure && x.cure.saus) x.cure.saus.forEach(s => { if (!s.t) s.t = x.start; if (!s.w) s.w = []; });
  if (!x || !x.finished || x.ing) return x;
  x.ing = {}; const seen = {};
  (x.ings || []).forEach(i => { const k = i.name + '#' + (seen[i.name] = (seen[i.name] || 0) + 1); if (i.done) x.ing[k] = 1; });
  x.st = {}; (x.steps || []).forEach((s, n) => { if (s.done) x.st[n] = s.done; }); if (x.mise) x.st.mise = x.mise;
  return x;
}
const madeList = rid => Store.keys('makes/').filter(isMakePath).map(p => migMake(Store.get(p))).filter(h => h && h.rid === rid).sort((a, b) => b.start - a.start);
const curRun = rid => { if (V.viewMake) { const x = madeList(rid).find(h => h.id === V.viewMake); if (x) return x; } return getRun(rid); };   // the saved make being viewed, else the live one
const makePathOf = x => Store.keys('makes/').filter(isMakePath).find(p => { const v = Store.get(p); return v && v.id === x.id; });
function putRun(run) {
  if (!run.finished) { Store.put(runPath(run.rid), run); return; }
  const p = makePathOf(run); if (!p) return;
  const seen = {}; (run.ings || []).forEach(i => { const k = i.name + '#' + (seen[i.name] = (seen[i.name] || 0) + 1); i.done = !!run.ing[k]; });
  (run.steps || []).forEach((s, n) => { s.done = run.st[n] || null; }); run.mise = run.st.mise || null;
  Store.put(p, run); Store.put(p.replace(/\.json$/, '.html'), makeReportHtml(run));
}
const methodSteps = r => (r.method || '').split('\n').map(x => x.trim()).filter(x => x && !x.startsWith('## '));
function ingKeys(r) { const seen = {}; return r.ingredients.map(i => i.name + '#' + (seen[i.name] = (seen[i.name] || 0) + 1)); }
function tickRun(rid, kind, key, on) {
  const run = curRun(rid); if (!run) return;
  const bag = kind === 'ing' ? run.ing : run.st;
  if (on) bag[key] = kind === 'ing' ? 1 : (run.backdated ? run.start : Date.now()); else delete bag[key];
  putRun(run);
}
function drawMakeBar(r) {
  const el = $('#mk-bar'), run = curRun(r.id); if (!el || !run) return;
  const ni = r.ingredients.length, di = Object.keys(run.ing).length, ns = methodSteps(r).length, ds = Object.keys(run.st).filter(k => k !== 'mise').length;
  if (run.finished) {
    el.classList.add('saved');
    el.innerHTML = '<b>Saved make</b><span>' + esc(fmtDT(run.start)) + '</span><span>ingredients ' + di + ' / ' + ni + '</span><span>steps ' + ds + ' / ' + ns + '</span><button class="btn small" id="mk-back" type="button">Back to the recipe</button>';
    $('#mk-back').onclick = () => { V.viewMake = null; renderRecipe(); const m = $('#main'); if (m) m.scrollTop = 0; };
    return;
  }
  el.innerHTML = '<b>Make in progress</b><span>' + (run.backdated ? 'past make, ' + fmtS(run.start) : 'started ' + fmtHM(run.start)) + '</span><span>ingredients ' + di + ' / ' + ni + '</span><span>steps ' + ds + ' / ' + ns + '</span><button class="btn small primary" id="mk-jump" type="button">Save this make…</button>';
  $('#mk-jump').onclick = () => { const c = $('#mk-card'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
}
function miseVisible(i) { return !(i._sub === 'replaced' && !(i.amount * 1)); }
function drawMise(r) {
  const el = $('#mise-ts'); if (!el) return;
  const run = curRun(r.id); if (!run) { el.textContent = ''; return; }
  const keys = ingKeys(r), need = r.ingredients.map((i, ix) => miseVisible(i) ? keys[ix] : null).filter(Boolean), n = need.filter(k => run.ing[k]).length;
  el.textContent = run.st.mise ? '✓ ' + fmtHM(run.st.mise) : '(' + n + ' of ' + need.length + ' ingredients ready)';
  const cb = $('#mise-cb'), li = $('#mise-li'); if (cb) cb.checked = !!run.st.mise; if (li) li.classList.toggle('done', !!run.st.mise);   // 5.19.5: Mise en place is the method's first line and ticks itself
}
function tickIng(r, key, on) {
  tickRun(r.id, 'ing', key, on);
  const run = curRun(r.id); if (!run) return;
  const keys = ingKeys(r), need = r.ingredients.map((i, ix) => miseVisible(i) ? keys[ix] : null).filter(Boolean);
  const all = need.length > 0 && need.every(k => run.ing[k]);
  if (all && !run.st.mise) { run.st.mise = run.backdated ? run.start : Date.now(); putRun(run); }
  else if (!all && run.st.mise) { delete run.st.mise; putRun(run); }
  document.querySelectorAll('[data-ik]').forEach(c => { if (c.dataset.ik !== key) return; c.checked = on; const x = c.closest('tr,li'); if (x) x.classList.toggle('done', on); });
  drawMise(r);
  drawMakeBar(r);
}
async function startMake(r0, when) {
  if (getRun(r0.id)) return;
  if (!methodSteps(r0).length && !(await confirmBox('<h3>No method yet</h3><p>This recipe has no method steps, only Mise en place. Start the make anyway?</p>', 'Start anyway'))) return;
  V.viewMake = null;
  Store.put(runPath(r0.id), { id: Date.now(), rid: r0.id, name: r0.name, start: when || Date.now(), backdated: !!when, ing: {}, st: {}, fin: { score: '', weight: '', obs: '', mist: '', imp: '', notes: '' }, cure: null });
  renderRecipe();
}
async function pastMake(r0) {
  if (getRun(r0.id)) { toast('Finish or cancel the make in progress first', true); return; }
  const d = await modal('<h3>Record a past make</h3><p>The day you made it. Tick what you did, add the sausages and their weights, then save it; the weigh-in days count from this date.</p><input type="date" id="pm-date" value="' + fmtD(Date.now() - 7 * 864e5) + '" max="' + fmtD(Date.now()) + '" style="width:100%;padding:6px">',
    [{ label: 'Cancel', value: null }, { label: 'Start recording', cls: 'primary', value: o => o.querySelector('#pm-date').value || null }]);
  if (d) return startMake(r0, Date.parse(d + 'T12:00:00'));
}
async function cancelMake(r0) {
  if (!getRun(r0.id)) return;
  if (await confirmBox('<h3>Cancel this make?</h3><p>The ticks, sausage weights and anything you typed for this make are discarded.</p>', 'Cancel make', true)) { Store.del(runPath(r0.id)); renderRecipe(); }
}

/* ---- sausages made: labelled A to Z, dated, initial weight, target = cured % of it, interim weights, estimated end of cure ---- */
const sausLetter = n => n < 26 ? String.fromCharCode(65 + n) : String.fromCharCode(64 + Math.floor(n / 26)) + String.fromCharCode(65 + n % 26);
const sausWeights = s => (s.w || []).slice().sort((a, b) => a.t - b.t);
function sausEst(s, tg, j) {   // timestamp of the estimated end of cure after weigh-in j; 0 = already at target; null = cannot tell yet
  const w = sausWeights(s), cur = w[j]; if (!cur) return null;
  if (cur.w <= tg) return 0;
  let p0 = { t: s.t, w: +s.w0 };
  if (j >= 1 && (cur.t - w[j - 1].t) >= 2 * 864e5) p0 = w[j - 1];   // the last two weights show the slowing-down; same-day pairs are too noisy
  const days = (cur.t - p0.t) / 864e5, loss = p0.w - cur.w;
  if (days <= 0 || loss <= 0) return null;
  return cur.t + Math.ceil((cur.w - tg) / (loss / days)) * 864e5;
}
const sausLatestEst = (c, s) => { const tg = s.w0 * c.pct / 100, n = sausWeights(s).length; return n ? sausEst(s, tg, n - 1) : null; };
function ensureCure(run, r0) { if (!run.cure) run.cure = { pct: r0.cured_pct || 70, plan: clone(r0.cure_plan || {}), cal: null, closed: null, turns: [], saus: [] }; return run.cure; }
function sausSummary(x) {
  const c = x.cure; if (!c || !c.saus.length) return '';
  const ests = c.saus.map(s => sausLatestEst(c, s)), atT = c.saus.filter((s, i) => ests[i] === 0).length, nums = ests.filter(v => v > 0);
  return c.saus.length + ' sausages · ' + atT + ' at target' + (nums.length ? ' · latest est end of cure ' + fmtS(Math.max.apply(null, nums)) : '');
}
function sausReportHtml(h) {
  const c = h.cure; if (!c || !c.saus.length) return '';
  let t = '<h3>Sausages (target ' + esc(c.pct) + '% of initial weight)</h3><table><tr><th>Label</th><th>Date</th><th>Weight</th><th>Target</th><th>Note / estimate</th></tr>';
  c.saus.forEach(s => {
    const tg = s.w0 * c.pct / 100;
    t += '<tr><td><b>' + esc(s.l) + '</b></td><td>' + esc(fmtS(s.t || h.start)) + '</td><td>Initial ' + esc(g1(s.w0)) + ' g</td><td>' + esc(g1(tg)) + ' g</td><td>' + esc(s.note || '') + '</td></tr>';
    sausWeights(s).forEach((x, j) => { const e = sausEst(s, tg, j); t += '<tr><td></td><td>' + esc(fmtS(x.t)) + '</td><td>' + esc(g1(x.w)) + ' g (' + esc(g1(x.w / s.w0 * 100)) + '%)</td><td></td><td>' + (e === 0 ? 'at target' : e ? 'est end of cure ' + esc(fmtS(e)) : '') + '</td></tr>'; });
  });
  return t + '</table>' + ((c.turns || []).length ? '<p>Turns: ' + c.turns.map(x => esc(fmtS(x))).join(', ') + '</p>' : '');
}
function sausCardHTML(r0, run) {
  if (!r0.cured || !run) return '';
  const saved = !!run.finished, c = run.cure || { pct: r0.cured_pct || 70, saus: [], turns: [] }, pct = c.pct || 70, e = esc;
  let h = '<div class="card saus" id="saus-card"><h2>Sausages made</h2><p class="help">Label each sausage A, B, C… as you make it and enter its initial weight; the date is added automatically. The target is ' + e(pct) + '% of the initial weight.' + (saved ? ' Add weigh-ins as they cure and the app estimates the end of curing from the weight lost so far (drying slows down, so treat early estimates as optimistic).' : '') + '</p>';
  if (c.saus.length) {
    h += '<table class="sausT">';
    c.saus.forEach((s, i) => {
      const w0 = +s.w0, tg = w0 * pct / 100, ws = sausWeights(s), lastE = ws.length ? sausEst(s, tg, ws.length - 1) : null;
      h += '<tr class="sh' + (lastE === 0 ? ' ok' : '') + '"><td><b>' + e(s.l) + '</b></td><td>' + e(fmtS(s.t || run.start)) + '</td><td>Initial weight ' + (saved ? '<b>' + e(g1(w0)) + ' g</b>' : '<input type="number" step="any" min="0" data-si="' + i + '" data-sf="w0" value="' + e(s.w0 === '' || s.w0 == null ? '' : s.w0) + '"> g') + '</td><td>Target <b class="tg" data-tg="' + i + '">' + (w0 > 0 ? e(g1(tg)) + ' g' : '–') + '</b></td><td><input type="text" data-si="' + i + '" data-sf="note" placeholder="note" value="' + e(s.note || '') + '"></td></tr>';
      ws.forEach((x, j) => { const est = sausEst(s, tg, j); h += '<tr class="sw"><td></td><td>' + e(fmtS(x.t)) + '</td><td>' + e(g1(x.w)) + ' g <span class="muted">(' + e(g1(x.w / w0 * 100)) + '%)</span></td><td colspan="2">' + (est === 0 ? '<b>✓ at target</b>' : est ? 'est end of cure <b>' + e(fmtS(est)) + '</b>' : '') + ' <button class="btn small danger" data-swdel="' + i + '" data-swt="' + x.t + '" type="button" title="Remove this weight">✕</button></td></tr>'; });
      if (saved && w0 > 0) h += '<tr class="sa noprint"><td></td><td><input type="date" data-swd="' + i + '" value="' + fmtD(Date.now()) + '"></td><td><input type="number" step="any" min="0" data-swv="' + i + '" placeholder="weight g"></td><td colspan="2"><button class="btn small primary" data-swadd="' + i + '" type="button">Add weigh-in</button></td></tr>';
    });
    h += '</table>';
    if (saved) { const sm = sausSummary(run); if (sm) h += '<p class="saus-sum"><b>' + e(sm) + '</b></p>'; }
  } else h += '<p class="muted">No sausages added yet.</p>';
  h += '<div class="row-b noprint"><button class="btn small" data-addsaus="1" type="button">+ Add a sausage</button> <button class="btn small" data-addsaus="5" type="button">+ Add 5</button></div>';
  if (saved && c.saus.length && !c.closed && !c.cal) {   // the plan can be set or changed here: the calendar button appears once it has dates
    const pl = c.plan || {}, pin = (l, k, ph, w) => '<label class="f" style="display:inline-block;margin-right:8px">' + l + '<input type="text" data-cpl="' + k + '" placeholder="' + ph + '" style="width:' + w + 'px" value="' + e(pl[k] || '') + '"></label>';
    h += '<div class="row-b noprint" style="display:block"><b>Curing plan</b> <span class="muted">(days counted from the make, ' + e(fmtS(run.start)) + ')</span><br>' + pin('Weigh-in days', 'weigh', '7, 14, 21, 28', 150) + pin('Turn days', 'turn', '1-7, 8-28/2', 130) + pin('Ready day', 'ready', '30', 70) +
      '<button class="btn small" data-cplsave type="button">Save plan</button> <button class="btn small" data-cplrec type="button">Use the recipe\u2019s plan</button><br><span class="help">For example 7, 14, 21 or 1-7, 8-28/2 or 42; a w means weeks. Once the plan has dates, Add to Google Calendar appears here.</span></div>';
  }
  if (saved && c.saus.length) {
    h += calPanelHTML(run) + '<div class="row-b noprint">' + (c.closed ? '<span class="muted">Curing finished ' + e(fmtS(c.closed)) + '</span>' : '<button class="btn small danger" data-cclose type="button">Finish curing</button>') + '</div>';
  }
  return h + '</div>';
}
function bindSaus(r0) {
  const wrap = $('#saus-wrap'); if (!wrap) return;
  const refresh = () => { wrap.innerHTML = sausCardHTML(r0, curRun(r0.id)); };
  wrap.onchange = e => {
    const run = curRun(r0.id), t = e.target.closest('[data-si]'); if (!run || !t || !run.cure) return;
    const s = run.cure.saus[+t.dataset.si]; if (!s) return;
    if (t.dataset.sf === 'w0') { s.w0 = t.value; const v = parseFloat(String(t.value).replace(',', '.')), tgEl = wrap.querySelector('[data-tg="' + t.dataset.si + '"]'); if (tgEl) tgEl.textContent = v > 0 ? g1(v * run.cure.pct / 100) + ' g' : '–'; }
    else s.note = t.value;
    putRun(run);
  };
  wrap.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    const run = curRun(r0.id); if (!run) return;
    if (b.dataset.addsaus) {
      const c = ensureCure(run, r0), n = +b.dataset.addsaus;
      if (c.saus.length + n > 26) { toast('26 sausages (A to Z) is the limit', true); return; }
      for (let k = 0; k < n; k++) c.saus.push({ l: sausLetter(c.saus.length), t: run.backdated ? run.start : Date.now(), w0: '', note: '', w: [] });
      putRun(run); refresh(); return;
    }
    if (b.dataset.swadd != null) {
      const i = +b.dataset.swadd, s = run.cure.saus[i], dv = wrap.querySelector('[data-swd="' + i + '"]').value, v = parseFloat(String(wrap.querySelector('[data-swv="' + i + '"]').value).replace(',', '.'));
      if (!(v > 0)) { toast('Enter the weight in grams', true); return; }
      const t = dv ? Date.parse(dv + 'T12:00:00') : Date.now();
      s.w = (s.w || []).filter(y => y.t !== t); s.w.push({ t, w: v }); s.w.sort((a, c) => a.t - c.t);
      putRun(run); refresh(); return;
    }
    if (b.dataset.swdel != null) { const s = run.cure.saus[+b.dataset.swdel]; s.w = (s.w || []).filter(y => y.t !== +b.dataset.swt); putRun(run); refresh(); return; }
    if (b.dataset.cplsave != null || b.dataset.cplrec != null) {
      const c = ensureCure(run, r0);
      if (b.dataset.cplrec != null) { const rp = r0.cure_plan || {}; c.plan = { weigh: rp.weigh || '', turn: rp.turn || '', ready: rp.ready || '' }; }
      else { c.plan = {}; wrap.querySelectorAll('[data-cpl]').forEach(i => { c.plan[i.dataset.cpl] = i.value.trim(); }); }
      putRun(run); refresh();
      const n = planEvents(run).length; toast(n ? 'Plan saved: ' + n + ' dates' : 'Plan saved, but it has no dates yet', !n); return;
    }
    if (b.dataset.cturn != null) { (run.cure.turns = run.cure.turns || []).push(Date.now()); putRun(run); refresh(); return; }
    if (b.dataset.cclose != null) {
      if (!(await confirmBox('<h3>Finish curing?</h3><p>The weights stay in this make; the calendar events still to come are removed.</p>' + FERM.closeWarning(r0, run), 'Finish curing'))) return;
      run.cure.closed = Date.now();
      if (run.cure.cal && Drive.calRemove) { try { const today = fmtD(Date.now()), fut = run.cure.cal.items.filter(i => i.date > today); if (fut.length) { await Drive.calRemove(run.cure.cal.calId, fut.map(i => i.id)); run.cure.cal.items = run.cure.cal.items.filter(i => i.date <= today); toast(fut.length + ' future calendar events removed'); } } catch (er) { toast('Could not remove future calendar events: ' + (er.message || er), true); } }
      putRun(run); refresh(); return;
    }
    if (b.dataset.ccal != null || b.dataset.ccalrm != null) {
      if (!Drive.calAdd) { toast('Google Calendar is not available in test mode', true); return; }
      try {
        if (b.dataset.ccal != null) { b.disabled = true; b.textContent = 'Adding…'; const res = await Drive.calAdd(CAL_NAME, planEvents(run)); run.cure.cal = res; putRun(run); toast(res.items.length + ' events added to ' + CAL_NAME); }
        else { const n = await Drive.calRemove(run.cure.cal.calId, run.cure.cal.items.map(i => i.id)); run.cure.cal = null; putRun(run); toast(n + ' events removed'); }
      } catch (er) { toast('Calendar: ' + (er.message || er), true); }
      refresh();
    }
  };
}

/* ---- curing plan -> Google Calendar ("Cheese and Salami") ---- */
const CAL_NAME = 'Cheese and Salami';
function planDays(str) {
  const out = new Set(), unit = w => w ? 7 : 1;
  String(str || '').split(/[,;\s]+/).filter(Boolean).forEach(tok => {
    const m = /^(\d+)(w?)(?:-(\d+)(w?))?(?:\/(\d+)(w?))?$/i.exec(tok); if (!m) return;
    const a = +m[1] * unit(m[2]), b = m[3] != null ? +m[3] * unit(m[4] || m[2]) : a, st = m[5] ? Math.max(1, +m[5] * unit(m[6])) : 1;
    for (let d = a; d <= b && d <= 730; d += st) out.add(d);
  });
  return Array.from(out).sort((x, y) => x - y);
}
function planEvents(x) {
  const pl = (x.cure && x.cure.plan) || {}, a = new Date(x.start), ev = [], pct = x.cure.pct;
  const dt = d => new Date(a.getFullYear(), a.getMonth(), a.getDate() + d, 12);
  const add = (d, summary, desc) => { const t = dt(d), n = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, 12); ev.push({ summary, description: desc, start: { date: fmtD(t) }, end: { date: fmtD(n) }, colorId: '4' }); };
  const labels = x.cure.saus.map(s => s.l).join(', ');
  planDays(pl.weigh).forEach(d => add(d, 'Weigh: ' + x.name + ' (day ' + d + ')', 'Recipe Book: weigh each sausage (' + labels + ') and add the weights to the saved make. Target is ' + pct + '% of each initial weight.'));
  planDays(pl.turn).forEach(d => add(d, 'Turn: ' + x.name + ' (day ' + d + ')', 'Recipe Book: turn the ' + x.name + ' and tap Log a turn today in the saved make.'));
  planDays(pl.ready).slice(0, 1).forEach(d => add(d, 'Ready check: ' + x.name + ' (day ' + d + ')', 'Recipe Book: final weigh-in and taste. Target is ' + pct + '% of initial weight.'));
  return ev;   // past dates are included too, so a make recorded after the fact can be caught up
}
function calPanelHTML(x) {
  const c = x.cure, ev = planEvents(x); if (!ev.length && !c.cal) return '';
  if (c.cal) return '<div class="row-b noprint"><span>✓ ' + c.cal.items.length + ' events in the calendar “' + esc(CAL_NAME) + '”</span><button class="btn small" data-ccalrm type="button">Remove from calendar</button></div>';
  const ds = ev.map(e => e.start.date).sort();
  return '<div class="row-b noprint"><span class="muted">Curing plan: ' + ev.length + ' dates, ' + esc(ds[0]) + ' to ' + esc(ds[ds.length - 1]) + '</span><button class="btn small primary" data-ccal type="button">Add to Google Calendar</button></div>';
}

function makeCardHTML(r, run) {
  const L = madeList(r.id), fld = (l, v) => v && String(v).trim() ? '<p class="nt"><b>' + l + '</b><br>' + esc(v).replace(/\n/g, '<br>') + '</p>' : '';
  if (run && run.finished) {   // viewing a saved make: its notes are editable here
    const f = k => run[k] == null ? '' : run[k], inp = (l, k, a) => '<label class="f">' + l + '<input data-ff="' + k + '" ' + (a || '') + ' value="' + esc(f(k)) + '"></label>', ta = (l, k) => '<label class="f">' + l + '<textarea rows="2" data-ff="' + k + '">' + esc(f(k)) + '</textarea></label>';
    return '<div class="card noprint" id="mk-card"><h2>Make notes</h2><div class="form-grid">' + inp('Result (out of 10)', 'score', 'type="number" min="0" max="10" step="0.5"') + inp('Actual weight made (g)', 'weight', 'inputmode="decimal"') + '</div>'
      + ta('Observations', 'obs') + ta('Mistakes', 'mist') + ta('Improvements', 'imp') + ta('Notes', 'notes')
      + '<p><button class="btn" id="mk-back2" type="button">Back to the recipe</button> <button class="btn small" data-mrepcur="1" type="button">Report</button> <button class="btn small danger" data-mdelcur="1" type="button">Delete this make</button></p></div>';
  }
  let h = '<div class="card noprint" id="mk-card"><h2>Make log</h2>';
  if (!run) h += '<p><button class="btn primary" id="mk-start" type="button">☑ Start a make</button> <span class="muted">Tick off the ingredients and method steps as you go, then save the result and your notes. Each make is kept in Drive, so it works from the PC and the tablet.</span></p>';
  const curing = L.filter(x => x.cure && x.cure.saus && x.cure.saus.length && !x.cure.closed);
  if (curing.length) h += '<h3 style="margin:12px 0 2px">Curing now</h3>' + curing.map(x => '<div class="nt"><b>' + esc(fmtS(x.start)) + '</b> · ' + esc(sausSummary(x)) + FERM.badge(x) + ' <button class="btn small primary" data-open="' + x.id + '" type="button">Open</button></div>').join('');
  const les = L.filter(x => String(x.imp || '').trim() || String(x.mist || '').trim());
  if (les.length) h += '<details class="mk-old" open><summary><b>Lessons from earlier makes</b> <span class="muted">(' + les.length + ' with improvements or mistakes noted)</span></summary>' + les.map(x => '<div class="nt"><b>' + esc(fmtDT(x.start)) + '</b>' + fld('Improvements', x.imp) + fld('Mistakes', x.mist) + '</div>').join('') + '</details>';
  if (run) {
    const f = run.fin || {}, inp = (l, k, a) => '<label class="f">' + l + '<input data-ff="' + k + '" ' + (a || '') + ' value="' + esc(f[k] || '') + '"></label>', ta = (l, k) => '<label class="f">' + l + '<textarea rows="2" data-ff="' + k + '">' + esc(f[k] || '') + '</textarea></label>';
    h += '<div class="mk-form"><h3 style="margin:10px 0 4px">Save this make</h3><p class="help">Started ' + esc(fmtDT(run.start)) + '. Tick the ingredients and steps above as you go; fill this in when you are done. The saved make opens as a page like this one, where you can add notes and, for cured recipes, interim sausage weights.</p>'
      + '<div class="form-grid">' + inp('Result (out of 10)', 'score', 'type="number" min="0" max="10" step="0.5"') + inp('Actual weight made (g)', 'weight', 'inputmode="decimal"') + '</div>'
      + ta('Observations', 'obs') + ta('Mistakes', 'mist') + ta('Improvements', 'imp') + ta('Notes', 'notes')
      + '<p><button class="btn primary" id="mk-save" type="button">Save make</button> <button class="btn" id="mk-cancel" type="button">Cancel make</button></p></div>';
  }
  if (L.length) h += '<h3 style="margin:12px 0 2px">Earlier makes (' + L.length + ')</h3>' + L.map((x, i) => '<details class="mk-old"><summary><b>' + esc(fmtDT(x.start)) + '</b>' + (x.score !== '' && x.score != null ? ' · ' + esc(x.score) + '/10' : '') + (x.weight ? ' · ' + esc(x.weight) + ' g made' : '') + (x.total ? ' <span class="muted">(batch ≈ ' + Math.round(x.total) + ' g)</span>' : '') + (x.cure && x.cure.saus && x.cure.saus.length ? ' <span class="muted">· ' + esc(sausSummary(x)) + '</span>' : '') + FERM.badge(x) + '</summary>'
    + fld('Observations', x.obs) + fld('Mistakes', x.mist) + fld('Improvements', x.imp) + fld('Notes', x.notes)
    + '<p><button class="btn small primary" data-open="' + x.id + '" type="button">Open</button> <button class="btn small" data-mrep="' + i + '" type="button">Report</button> <button class="btn small danger" data-mdel="' + i + '" type="button">Delete</button></p></details>').join('');
  else if (!run) h += '<p class="muted">No makes saved yet.</p>';
  return h + '</div>';
}
function makeReportHtml(h) {
  const e = x => esc(x == null ? '' : String(x)), fl = (l, v) => v && String(v).trim() ? '<h3>' + l + '</h3><p>' + e(v).replace(/\n/g, '<br>') + '</p>' : '';
  const ing = (h.ings || []).map(i => '<tr><td>' + (i.done ? '✓' : '') + '</td><td>' + e(i.name) + '</td><td>' + (i.amount == null ? '' : e(fmtNum(i.amount))) + '</td><td>' + e(i.unit) + '</td></tr>').join('');
  const st = (h.steps || []).map((x, n) => '<tr><td>' + (n + 1) + '</td><td>' + e(x.t) + '</td><td>' + (x.done ? fmtHM(x.done) : '') + '</td></tr>').join('');
  return '<!doctype html><meta charset="utf-8"><title>' + e(fmtDT(h.start) + ' ' + h.name) + '</title><style>body{font:14px system-ui;margin:24px;color:#222}table{border-collapse:collapse;margin:6px 0}td,th{border:1px solid #bbb;padding:4px 7px;text-align:left}</style>'
    + '<h1>' + e(h.name) + ', ' + e(fmtDT(h.start)) + '</h1><p>Scaled × ' + e(fmtNum(h.f, 3)) + (h.total ? ' · batch ≈ ' + Math.round(h.total) + ' g' : '') + (h.sub ? ' · pork loin + back fat instead of shoulder / belly' : '') + (h.weight ? ' · actual weight made ' + e(h.weight) + ' g' : '') + (h.score !== '' && h.score != null ? ' · result ' + e(h.score) + '/10' : '') + '</p>'
    + '<h3>Ingredients</h3><table><tr><th></th><th>Ingredient</th><th>Amount</th><th>Unit</th></tr>' + ing + '</table>'
    + (h.mise ? '<p>Mise en place: all ingredients ready at ' + fmtHM(h.mise) + '</p>' : '')
    + (st ? '<h3>Method</h3><table><tr><th></th><th>Step</th><th>Done at</th></tr>' + st + '</table>' : '')
    + FERM.reportHtml(h) + sausReportHtml(h)
    + fl('Observations', h.obs) + fl('Mistakes', h.mist) + fl('Improvements', h.imp) + fl('Notes', h.notes);
}
function bindMake(r0, r, run) {
  if (run) drawMakeBar(r);
  const mc = $('#method-card');
  if (mc) mc.onchange = async e => {
    if (e.target.id === 'mise-cb') {   // 5.19.6: click Mise en place to tick (or untick) every ingredient at once
      const m = e.target, rn = curRun(r0.id); if (!rn || rn.finished) return;
      const keys = ingKeys(r), need = r.ingredients.map((i, ix) => miseVisible(i) ? keys[ix] : null).filter(Boolean);
      if (!m.checked && !(await confirmBox('<h3>Untick every ingredient?</h3><p>All ' + need.length + ' ingredients will be unticked in the Ingredients table.</p>', 'Untick all'))) { m.checked = true; return; }
      need.forEach(k => { if (!!rn.ing[k] !== m.checked) tickIng(r, k, m.checked); });
      drawMise(r); return;
    }
    const c = e.target.closest('[data-sk]'); if (!c) return;
    const cr = curRun(r0.id);
    if (c.dataset.sk === '0' && c.checked && cr && !cr.finished) {   // Step 1 ticked: warn if mise en place is incomplete
      const keys = ingKeys(r), miss = r.ingredients.map((i, ix) => (miseVisible(i) && !cr.ing[keys[ix]]) ? i.name : null).filter(Boolean);
      if (miss.length) {
        c.checked = false;
        const list = miss.slice(0, 8).map(esc).join(', ') + (miss.length > 8 ? ' and ' + (miss.length - 8) + ' more' : '');
        if (!(await confirmBox('<h3>Mise en place is not complete</h3><p>' + miss.length + ' ingredient' + (miss.length > 1 ? 's are' : ' is') + ' not ticked in the Ingredients table: ' + list + '.</p><p>Tick Step 1 anyway?</p>', 'Tick Step 1 anyway'))) return;
        c.checked = true;
      }
    }
    tickRun(r0.id, 'st', c.dataset.sk, c.checked);
    const li = c.closest('li'); li.classList.toggle('done', c.checked);
    const ts = li.querySelector('.stts'), rn = curRun(r0.id);
    ts.textContent = c.checked && rn && rn.st[c.dataset.sk] ? '✓ ' + fmtHM(rn.st[c.dataset.sk]) : '';
    drawMakeBar(r);
  };
  bindSaus(r0); FERM.bind(r0);
  const b1 = $('#mk-start2'), b2 = $('#mk-cancel2'), b3 = $('#mk-past'); if (b1) b1.onclick = () => startMake(r0); if (b2) b2.onclick = () => cancelMake(r0); if (b3) b3.onclick = () => pastMake(r0);
  const card = $('#mk-card'); if (!card) return;
  const delMake = async x => {
    if (!(await confirmBox('<h3>Delete this make?</h3><p>The make of ' + esc(fmtDT(x.start)) + ' and its report are removed from Drive.' + (x.cure && x.cure.cal ? ' Its calendar events are not removed: use Remove from calendar first if you want them gone.' : '') + '</p>', 'Delete', true))) return false;
    Store.keys('makes/').filter(isMakePath).forEach(p => { const v = Store.get(p); if (v && v.id === x.id) { Store.del(p); Store.del(p.replace(/\.json$/, '.html')); } });
    if (V.viewMake === x.id) V.viewMake = null;
    return true;
  };
  const dlReport = x => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([makeReportHtml(x)], { type: 'text/html' })); a.download = fmtDT(x.start).replace(':', '') + ' ' + x.name + '.html'; a.click(); };
  card.onchange = e => {
    const rn = curRun(r0.id), t = e.target.closest('[data-ff]'); if (!t || !rn) return;
    if (rn.finished) rn[t.dataset.ff] = t.value; else { rn.fin = rn.fin || {}; rn.fin[t.dataset.ff] = t.value; }
    putRun(rn);
  };
  card.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.open) { V.viewMake = +b.dataset.open; renderRecipe(); const m = $('#main'); if (m) m.scrollTop = 0; return; }
    if (b.id === 'mk-back2') { V.viewMake = null; renderRecipe(); const m = $('#main'); if (m) m.scrollTop = 0; return; }
    if (b.dataset.mrepcur) { const x = curRun(r0.id); if (x) dlReport(x); return; }
    if (b.dataset.mdelcur) { const x = curRun(r0.id); if (x && await delMake(x)) renderRecipe(); return; }
    if (b.id === 'mk-start') return startMake(r0);
    if (b.id === 'mk-cancel') return cancelMake(r0);
    if (b.id === 'mk-save') {
      const rn = getRun(r0.id); if (!rn) return;
      let cure = rn.cure, blanks = 0;
      if (cure) { const ok = cure.saus.filter(s => +String(s.w0).replace(',', '.') > 0); blanks = cure.saus.length - ok.length; }
      if (blanks && !(await confirmBox('<h3>Sausages without a weight</h3><p>' + blanks + ' sausage' + (blanks > 1 ? 's have' : ' has') + ' no initial weight and will be left out. Save anyway?</p>', 'Save anyway'))) return;
      if (cure) { cure.saus = cure.saus.filter(s => +String(s.w0).replace(',', '.') > 0).map(s => Object.assign(s, { w0: +String(s.w0).replace(',', '.') })); if (!cure.saus.length) cure = null; }
      const sc = scaleState[r0.id], useSub = !!(sc && sc.sub && canSub(r0)), rr = useSub ? subRecipe(r0) : r0, f = factorOf(rr), an = saltAnalysis(rr, f), keys = ingKeys(rr), fin = rn.fin || {};
      const rec = {
        id: rn.id, rid: r0.id, name: r0.name, start: rn.start, finished: Date.now(), f, total: Math.round(an.total * 10) / 10, sub: useSub, sc: clone(sc || null),
        ing: rn.ing, st: rn.st,
        ings: rr.ingredients.map((i, k) => ({ grp: i.grp || '', name: i.name, amount: i.amount == null ? null : Math.round(i.amount * f * 1000) / 1000, unit: i.unit || '', done: !!rn.ing[keys[k]] })),
        steps: methodSteps(rr).map((t, n) => ({ t, done: rn.st[n] || null })), mise: rn.st.mise || null,
        cure, ferm: rn.ferm || null,
        score: fin.score || '', weight: fin.weight || '', obs: fin.obs || '', mist: fin.mist || '', imp: fin.imp || '', notes: fin.notes || ''
      };
      const nm = fmtDT(rec.start).replace(':', '') + ' ' + String(r0.name).replace(/[\\/:*?"<>|]/g, '-').slice(0, 60);
      Store.put('makes/' + nm + '.json', rec); Store.put('makes/' + nm + '.html', makeReportHtml(rec)); Store.del(runPath(r0.id));
      toast('Make saved'); if (rec.cure) V.viewMake = rec.id; return renderRecipe();
    }
    const L = madeList(r0.id);
    if (b.dataset.mrep != null) { const x = L[+b.dataset.mrep]; if (x) dlReport(x); return; }
    if (b.dataset.mdel != null) { const x = L[+b.dataset.mdel]; if (x && await delMake(x)) renderRecipe(); }
  };
}

