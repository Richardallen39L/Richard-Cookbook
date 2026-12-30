'use strict';
/* ====================== dry-fermented sausages: salt class and fermentation log (5.20.2) ======================
   Staphylococcus can form a heat-stable toxin above 15.6 °C until the pH is down to 5.3. The log adds up degree-hours
   (hours x degrees above 15.6 °C) and gives a pass only when a pH of 5.3 or below was recorded inside the limit.
   Limits (Canadian Food Inspection Agency, fermented and dried meat): under 665 degree-hours below 33 °C, 555 at 33 to 37 °C, 500 above 37 °C. */
const FERM = (function () {
  const BASE = 15.6, PH = 5.3, HR = 36e5;
  const CULTURE_RX = /\b(t-?spx|starter culture|bactoferm|sausage culture|salami culture|f-?lc|f-?rm-?52|lhp|flora italia)\b/i;
  const looksDry = r => (r.collection || 'sausage') === 'sausage' && (/ferment/i.test(r.category || '') || (r.ingredients || []).some(i => CULTURE_RX.test(i.name || '')));
  // The salt rule a recipe is judged by. "Cured" recipes that are fermented use the dry-fermented range unless a rule was picked by hand.
  const classOf = r => r.salt_class === 'cured' && !r.salt_class_set && looksDry(r) ? 'dry' : r.salt_class;
  const applies = (r, run) => !!(run && run.ferm) || (r.collection || 'sausage') === 'sausage' && (looksDry(r) || r.salt_class === 'dry');
  const limitFor = max => max > 37 ? 500 : max >= 33 ? 555 : 665;
  const num = v => { const s = String(v == null ? '' : v).trim().replace(',', '.'); return s === '' ? null : /^-?\d+(\.\d+)?$/.test(s) ? +s : NaN; };

  function assess(fm, now) {
    const L = ((fm && fm.log) || []).slice().sort((a, b) => a.t - b.t);
    const out = { state: 'none', dh: 0, limit: 665, passAt: null, deadline: null, hours: 0, first: L.length ? L[0].t : null, ph: null };
    if (!L.length) return out;
    const hit = L.find(x => x.ph != null && x.ph <= PH);
    const end = fm.end || null, stop = hit ? hit.t : Math.max(end || now, L[0].t);
    let cur = null, max = -99, crossed = null;
    for (let i = 0; i < L.length && L[i].t <= stop; i++) {
      if (L[i].temp != null) cur = L[i].temp;
      const next = L[i + 1] && L[i + 1].t <= stop ? L[i + 1] : null, to = next ? next.t : stop;
      const hot = next && next.temp != null ? Math.max(cur, next.temp) : cur;   // between two readings the warmer one counts, to stay on the safe side
      max = Math.max(max, hot);
      const rate = Math.max(0, hot - BASE), add = rate * (to - L[i].t) / HR, lim = limitFor(max);
      if (crossed == null && rate > 0 && out.dh + add >= lim) crossed = L[i].t + Math.max(0, lim - out.dh) / rate * HR;
      out.dh += add;
    }
    out.limit = limitFor(max); out.hours = (stop - L[0].t) / HR; out.crossed = crossed;
    const phs = L.filter(x => x.ph != null); out.ph = phs.length ? phs[phs.length - 1].ph : null;
    if (hit) { out.passAt = hit.t; out.state = out.dh < out.limit ? 'pass' : 'late'; }
    else if (out.dh >= out.limit) out.state = 'over';
    else if (end) out.state = 'noph';
    else { out.state = 'run'; const rate = cur - BASE; if (rate > 0) out.deadline = now + (out.limit - out.dh) / rate * HR; }
    return out;
  }
  const failed = a => a.state === 'late' || a.state === 'over' || a.state === 'noph';
  const when = t => fmtS(t) + ' ' + fmtHM(t), dhTxt = a => Math.round(a.dh) + ' of ' + a.limit + ' degree-hours';
  function verdict(a) {
    const bin = ' Do not eat it: drying and cooking do not remove staph toxin.';
    if (a.state === 'none') return ['wait', 'No readings yet', 'Add the first reading when fermentation starts.'];
    if (a.state === 'pass') return ['pass', 'PASS', 'pH ' + PH + ' or below was recorded ' + when(a.passAt) + ' at ' + dhTxt(a) + '. This covers staph growth in fermentation only, not every hazard.'];
    if (a.state === 'late') return ['fail', 'FAIL', 'pH ' + PH + ' was first recorded ' + when(a.passAt) + ', too late: ' + dhTxt(a) + '.' + bin];
    if (a.state === 'over') return ['fail', 'FAIL', 'The limit was passed' + (a.crossed ? ' ' + when(a.crossed) : '') + ' with no pH of ' + PH + ' or below recorded (' + dhTxt(a) + ').' + bin];
    if (a.state === 'noph') return ['fail', 'FAIL', 'Fermentation ended with no pH of ' + PH + ' or below recorded.' + bin];
    return ['wait', 'pH ' + PH + ' not reached yet', dhTxt(a) + ' used.' + (a.deadline ? ' At the present temperature a pH of ' + PH + ' or below must be recorded before ' + when(a.deadline) + '.' : '')];
  }
  const badge = x => { if (!x || !x.ferm || !(x.ferm.log || []).length) return ''; const v = verdict(assess(x.ferm, Date.now())); return ' <span class="fermb ' + v[0] + '">Fermentation: ' + esc(v[1]) + '</span>'; };
  const dtLocal = t => fmtD(t) + 'T' + fmtHM(t);

  function cardHTML(r0, run) {
    if (!run || !applies(r0, run)) return '';
    const fm = run.ferm || { log: [], end: null }, L = fm.log.slice().sort((a, b) => a.t - b.t), v = verdict(assess(fm, Date.now())), e = esc;
    let h = '<div class="card" id="ferm-card"><h2>Fermentation log</h2><p class="help noprint">Log the temperature when fermentation starts and whenever it changes, and the pH as you test it (meat meter, in a small test portion of the same mix). Between readings the warmer temperature is used.</p>'
      + '<div class="fermv ' + v[0] + '" role="status"><b>' + e(v[1]) + '</b> ' + e(v[2]) + '</div>';
    if (L.length) h += '<table class="sausT"><thead><tr><th>When</th><th>Temp °C</th><th>RH %</th><th>pH</th><th></th></tr></thead><tbody>' + L.map(x => '<tr><td>' + e(when(x.t)) + '</td><td>' + (x.temp == null ? '' : e(g1(x.temp))) + '</td><td>' + (x.rh == null ? '' : e(g1(x.rh))) + '</td><td>' + (x.ph == null ? '' : '<b>' + e(fmtNum(x.ph, 2)) + '</b>') + '</td><td><button class="btn small danger noprint" data-fdel="' + x.t + '" type="button" title="Remove this reading">✕</button></td></tr>').join('') + '</tbody></table>';
    const t0 = !L.length && run.backdated ? run.start : Date.now();
    h += '<div class="row-inline noprint fermadd"><label class="f">When<input type="datetime-local" id="fm-t" value="' + dtLocal(t0) + '"></label><label class="f">Temp °C<input type="text" inputmode="decimal" id="fm-c"></label><label class="f">RH %<input type="text" inputmode="decimal" id="fm-h"></label><label class="f">pH<input type="text" inputmode="decimal" id="fm-p"></label><button class="btn primary" data-fadd type="button">Add reading</button></div>';
    if (fm.end) h += '<p>Fermentation finished ' + e(when(fm.end)) + ' <button class="btn small noprint" data-freopen type="button">Reopen</button></p>';
    else if (L.length) h += '<div class="row-b noprint"><button class="btn small" data-fend type="button">Fermentation finished at the time above</button></div>';
    return h + '</div>';
  }
  function bind(r0) {
    const wrap = $('#ferm-wrap'); if (!wrap) return;
    const refresh = () => { wrap.innerHTML = cardHTML(r0, curRun(r0.id)); };
    wrap.onclick = async ev => {
      const b = ev.target.closest('button'); if (!b) return;
      const run = curRun(r0.id); if (!run) return;
      const fm = run.ferm || { log: [], end: null }, save = () => { run.ferm = fm; putRun(run); refresh(); };
      if (b.dataset.fdel != null) { fm.log = fm.log.filter(x => x.t !== +b.dataset.fdel); if (!fm.log.length) fm.end = null; else if (fm.log.slice().sort((a, c) => a.t - c.t)[0].temp == null) { toast('The first reading must have a temperature, so this one cannot be removed', true); return; } save(); return; }
      if (b.dataset.freopen != null) { fm.end = null; save(); return; }
      const t = Date.parse($('#fm-t').value);
      if (b.dataset.fadd != null || b.dataset.fend != null) {
        if (!isFinite(t)) { toast('Enter the date and time', true); return; }
        if (t > Date.now() + 6e4) { toast('That time is in the future', true); return; }
      }
      if (b.dataset.fend != null) {
        if (t < Math.max.apply(null, fm.log.map(x => x.t))) { toast('Fermentation cannot finish before the last reading', true); return; }
        fm.end = t; save(); return;
      }
      if (b.dataset.fadd != null) {
        const temp = num($('#fm-c').value), rh = num($('#fm-h').value), ph = num($('#fm-p').value);
        const bad = (x, lo, hi) => x != null && !(x >= lo && x <= hi);
        if (bad(temp, -5, 60)) { toast('Temperature should be between -5 and 60 °C', true); return; }
        if (bad(rh, 0, 100)) { toast('Humidity should be between 0 and 100%', true); return; }
        if (bad(ph, 3.5, 8)) { toast('pH should be between 3.5 and 8', true); return; }
        if (temp == null && rh == null && ph == null) { toast('Enter a temperature, humidity or pH', true); return; }
        if (fm.end && t > fm.end) { toast('That is after fermentation finished. Reopen it first', true); return; }
        const same = fm.log.find(x => x.t === t), next = fm.log.filter(x => x.t !== t);
        const rec = { t, temp: temp == null && same ? same.temp : temp, rh: rh == null && same ? same.rh : rh, ph: ph == null && same ? same.ph : ph };
        next.push(rec); next.sort((a, c) => a.t - c.t);
        if (next[0].temp == null) { toast('The first reading needs a temperature', true); return; }
        fm.log = next; save();
      }
    };
  }
  function reportHtml(h) {
    const fm = h.ferm; if (!fm || !(fm.log || []).length) return '';
    const v = verdict(assess(fm, Date.now()));
    return '<h3>Fermentation</h3><p><b>' + esc(v[1]) + '</b> ' + esc(v[2]) + '</p><table><tr><th>When</th><th>Temp °C</th><th>RH %</th><th>pH</th></tr>' + fm.log.map(x => '<tr><td>' + esc(when(x.t)) + '</td><td>' + (x.temp == null ? '' : esc(g1(x.temp))) + '</td><td>' + (x.rh == null ? '' : esc(g1(x.rh))) + '</td><td>' + (x.ph == null ? '' : esc(fmtNum(x.ph, 2))) + '</td></tr>').join('') + '</table>' + (fm.end ? '<p>Finished ' + esc(when(fm.end)) + '</p>' : '');
  }
  // Text for the Finish curing question: '' when there is a pass, or when the recipe is not a fermented one.
  function closeWarning(r0, run) {
    if (!applies(r0, run)) return '';
    const a = assess(run.ferm, Date.now()); if (a.state === 'pass') return '';
    return '<p class="fermv fail"><b>' + (failed(a) ? 'Fermentation FAILED.' : 'No fermentation pass on record.') + '</b> ' + esc(failed(a) ? verdict(a)[2] : 'There is no pH of ' + PH + ' or below logged for this make, so it has not been shown to be safe to eat.') + '</p>';
  }
  return { classOf, looksDry, applies, assess, verdict, badge, cardHTML, bind, reportHtml, closeWarning };
})();
