'use strict';
/* ====================== The cooking plan for a dinner party (5.11.0) ======================
   One cook. Hands-on work never overlaps; unattended cooking (oven, hob, resting) runs alongside.
   Worked backwards from the serving times, so each dish is made as late as it can be:
     - hot and warm dishes come out just before their course (less the last-minute work);
     - cold and room-temperature dishes are finished by the "ready" time;
     - dishes that can be made ahead go to the day before (or two days before, if the day before is full),
       never beyond what their fridge life allows; only their last-minute work stays on the day.
   The day (defaults from your answers, editable per event): work from 08:00, two 30-minute stops, everything but the
   last-minute work done 30 minutes before the guests arrive; table setting and a final clear-down are in the plan, and
   each prep block includes clearing down as you go (15%). Main oven: one temperature at a time (within 10°C); the combi
   takes a second dish at another temperature, and warms the plates before the main course. Hob: your gas rings first,
   induction only when needed. Prep time grows with the quantity: +50% of the hands-on time for each extra multiple. */
const Plan = (function () {
  const DEF = { start: '08:00', breaks: '12:30, 16:00', breakMin: 30, arrive: '', readyBefore: 30, gap: 40, washPct: 15, clearMin: 15 };
  const hm = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '').trim()); return m ? +m[1] * 60 + +m[2] : null; };
  const t2 = m => { m = Math.round(m); const h = Math.floor(m / 60), mm = ((m % 60) + 60) % 60; return String(h).padStart(2, '0') + ':' + String(mm).padStart(2, '0'); };
  const dur = m => { m = Math.round(m); return m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '') : m + ' min'; };
  const opts = e => { const o = Object.assign({}, DEF, e.plan || {}); const din = e.date ? new Date(e.date) : null, dm = din && !isNaN(din) ? din.getHours() * 60 + din.getMinutes() : 19 * 60; if (!hm(o.arrive)) o.arrive = t2(dm - 30); o.dining = dm; return o; };

  /* serving time of each course, minutes from midnight on the day */
  function serveTimes(e, o) {
    const T = {}, arrive = hm(o.arrive); let k = 0;
    e.courses.forEach(c => {
      if (c.type === 'canape') { T[c.id] = arrive; return; }
      if (e.style === 'francaise') { T[c.id] = o.dining + ({ dessert: 75, cheese: 90, coffee: 105 }[c.type] || 0); return; }
      T[c.id] = o.dining + k * o.gap; k++;
    });
    return T;
  }

  function build(e) {
    const o = opts(e), K = DP.kitchen(), W = [], start = hm(o.start) == null ? 480 : hm(o.start), arrive = hm(o.arrive), ready = arrive - o.readyBefore, ST = serveTimes(e, o);
    const day = []; /* tasks on the day: {s, e, t, kind: 'hands'|'cook'|'mark'|'break', note} */
    const busy = []; /* hands-on intervals (the cook) */
    const ovenMain = [], ovenCombi = [], hob = [];
    const free = (s, en) => busy.every(b => en <= b.s || s >= b.e);
    const takeHands = (s, en, t, note) => { busy.push({ s, e: en }); day.push({ s, e: en, t, kind: 'hands', note }); };
    const latestSlot = (len, endBy, notBefore) => { for (let en = Math.floor(endBy / 5) * 5; en - len >= notBefore; en -= 5) if (free(en - len, en)) return en - len; return null; };
    /* breaks */
    String(o.breaks || '').split(/[,;]/).map(hm).filter(x => x != null).forEach(b => { busy.push({ s: b, e: b + o.breakMin }); day.push({ s: b, e: b + o.breakMin, t: 'Stop for ' + o.breakMin + ' minutes', kind: 'break' }); });

    /* the dishes */
    const dishes = [];
    e.courses.forEach(c => c.items.forEach(it => {
      if (it.kind !== 'recipe') { W.push('“' + it.text + '” is still to find, so it is not in the plan.'); return; }
      const r0 = recipeById(it.rid); if (!r0) return;
      const s0 = (r0.dp && r0.dp.serves) || saltAnalysis(r0, 1).serves || null, f0 = s0 ? e.covers / s0 : 1;
      if (!s0) W.push('“' + r0.name + '”: servings unknown, planned as written.');
      /* 5.17.0: the dish, then each recipe it uses (a sauce, a stock…), each its own task */
      [{ r: r0, f: f0, sub: false }].concat(SUB.parts(r0, f0).map(x => ({ r: x.r, f: x.batches, sub: true, of: x.parent }))).forEach(({ r, f, sub, of }) => {
      const p = r.dp || {};
      if (!r.dp) W.push('“' + r.name + '” has no dinner-party data: 1 hour of hands-on work, finished by the ready time, is assumed.');
      const hands0 = p.hands_on != null ? p.hands_on : 60, total = p.total != null ? Math.max(p.total, hands0) : hands0;
      const hands = Math.max(5, hands0 * (f > 1 ? 1 + 0.5 * (f - 1) : 1)), prep = Math.round(hands * (1 + o.washPct / 100) / 5) * 5;
      const unatt = Math.max(0, total - hands0), hot = p.serve === 'hot' || p.serve === 'warm';
      const aheadOk = p.ahead_days > 0 && (p.fridge_days == null || p.fridge_days >= 1);
      dishes.push({ r, c, f, sub, of, prep, unatt, hot, last: p.last_min || 0, oven: p.oven_c || 0, rings: p.hob_rings || 0, finWhere: p.fin_where || '', finC: p.fin_c || 0, finMin: p.fin_min || p.last_min || 0, aheadMax: aheadOk ? Math.min(p.ahead_days, p.fridge_days != null ? p.fridge_days : p.ahead_days) : 0, serve: ST[c.id] });
      });
    }));

    /* days before: the day before first, two days before if the day before has more than 4 hours of hands-on work */
    const before = { 1: [], 2: [], 3: [] }, load = { 1: 0, 2: 0, 3: 0 };
    dishes.filter(d => d.aheadMax > 0).sort((a, b) => b.prep - a.prep).forEach(d => {
      let k = 1; while (k < Math.min(3, d.aheadMax) && load[k] + d.prep > 240) k++;
      d.day = k; before[k].push(d); load[k] += d.prep;
      if (d.hot && !d.finWhere) W.push('“' + d.r.name + '” is made ahead and served hot, but its Making ahead fields do not say how it is finished, so the plan does not book the oven or hob for it.');
    });

    /* last-minute work: fixed just before each course (sequential if several share a course) */
    const byServe = {}; dishes.filter(d => d.last > 0).forEach(d => { (byServe[d.serve] = byServe[d.serve] || []).push(d); });
    Object.keys(byServe).forEach(sv => { let en = +sv; byServe[sv].slice().reverse().forEach(d => { const s = en - d.last; takeHands(s, en, 'Last-minute: ' + d.r.name, 'for the ' + d.c.label.toLowerCase() + ' at ' + t2(+sv)); en = s; }); });

    /* 5.13.1: the finish of dishes made ahead (reheat, crisp, grill) is booked first, just before their course */
    dishes.filter(d => d.day && d.finWhere && d.finMin).forEach(d => {
      const s = d.serve - d.finMin, en = d.serve, label = d.finWhere === 'hob' ? 'Hob' : d.finWhere === 'grill' ? 'Grill' : d.finWhere === 'combi' ? 'Combi oven' : 'Oven';
      if (d.finWhere === 'hob') { hob.push({ s, e: en, rings: 1 }); day.push({ s, e: en, t: 'Hob: finish ' + d.r.name, kind: 'cook', note: 'made ahead' }); return; }
      const t = d.finWhere === 'grill' ? 999 : d.finC || 180, mainOk = d.finWhere !== 'combi' && ovenMain.every(x => en <= x.s || s >= x.e || Math.abs(x.temp - t) <= 10), combiOk = ovenCombi.every(x => en <= x.s || s >= x.e);
      if (mainOk) ovenMain.push({ s, e: en, temp: t }); else if (combiOk) ovenCombi.push({ s, e: en, temp: t }); else W.push('No oven free to finish “' + d.r.name + '” at ' + t2(s) + '.');
      day.push({ s, e: en, t: (mainOk ? label : 'Combi oven') + (d.finC && d.finWhere !== 'grill' ? ' ' + d.finC + '°C' : '') + ': finish ' + d.r.name, kind: 'cook', note: 'made ahead' + (!mainOk && combiOk && d.finWhere !== 'combi' ? '; the main oven is busy then' : '') });
    });
    /* final clear-down, then the dishes made on the day, latest first */
    takeHands(ready - o.clearMin, ready, 'Clear down, wash up, change', 'ready for ' + t2(arrive));
    const fits = (L, s, en, cond) => L.every(x => en <= x.s || s >= x.e || cond(x));
    dishes.filter(d => !d.day).sort((a, b) => (b.hot ? b.serve - b.last : ready) - (a.hot ? a.serve - a.last : ready)).forEach(d => {
      let end = d.hot ? d.serve - d.last : ready, where = '', placed = false;
      for (let tries = 0; tries < 200 && !placed; tries++, end -= 5) {
        const cs = end - d.unatt;
        if (cs < start + d.prep && cs < ready) break;
        let ok = true; where = '';
        if (d.unatt && d.oven) {
          if (fits(ovenMain, cs, end, x => Math.abs(x.temp - d.oven) <= 10)) where = 'main';
          else if (fits(ovenCombi, cs, end, () => false)) where = 'combi';
          else ok = false;
        }
        if (ok && d.unatt && d.rings) { const used = hob.filter(x => !(end <= x.s || cs >= x.e)).reduce((a, x) => a + x.rings, 0); if (used + d.rings > K.gas_rings + K.ind_rings) ok = false; else if (used + d.rings > K.gas_rings) d.induction = true; }
        if (!ok) continue;
        const ps = latestSlot(d.prep, Math.min(d.unatt ? cs : end, ready), start); if (ps == null) continue;   // prep is done before you are ready; only last-minute work comes later
        takeHands(ps, ps + d.prep, 'Prepare ' + d.r.name + (d.f !== 1 ? ' (×' + (Math.round(d.f * 100) / 100) + ')' : '') + (d.sub ? ' for ' + d.of.name : ''), dur(d.prep) + ' including clearing down as you go');
        if (d.unatt) {
          const what = d.oven ? (where === 'combi' ? 'Combi oven' : 'Oven') + ' ' + d.oven + '°C' : d.rings ? 'Hob, ' + d.rings + ' ring' + (d.rings > 1 ? 's' : '') + (d.induction ? ' (induction needed)' : '') : 'Cook / rest / chill';
          day.push({ s: cs, e: end, t: what + ': ' + d.r.name, kind: 'cook', note: (cs > ps + d.prep + 10 ? 'prepared earlier; ' : '') + 'until ' + t2(end) });
          if (d.oven) (where === 'combi' ? ovenCombi : ovenMain).push({ s: cs, e: end, temp: d.oven });
          if (d.rings) hob.push({ s: cs, e: end, rings: d.rings });
          if (where === 'combi') W.push('“' + d.r.name + '” goes in the combi oven: the main oven is at another temperature then.');
          if (d.induction) W.push('“' + d.r.name + '” needs the induction rings.');
        }
        placed = true;
      }
      if (!placed) W.push('“' + d.r.name + '” does not fit into the day as set (start ' + t2(start) + '). Make it ahead if it allows, start earlier, or simplify the menu.');
    });

    /* table setting, warming the plates */
    const tset = Math.round((20 + 4 * e.covers) / 5) * 5, ts = latestSlot(tset, ready - o.clearMin, start);
    if (ts != null) takeHands(ts, ts + tset, 'Set the table for ' + e.covers, dur(tset)); else W.push('No room left in the day to set the table.');
    const main = e.courses.find(c => c.type === 'main' || c.type === 'table');
    if (main) { const pw = ST[main.id] - 20; if (fits(ovenCombi, pw, pw + 20, () => false)) day.push({ s: pw, e: pw + 20, t: 'Warm the plates in the combi', kind: 'cook', note: 'for the ' + main.label.toLowerCase() }); else W.push('The combi oven is busy before the main course: warm the plates another way.'); }
    e.courses.forEach(c => day.push({ s: ST[c.id], e: ST[c.id], t: 'Serve: ' + c.label, kind: 'mark' }));
    day.push({ s: arrive, e: arrive, t: 'Guests arrive', kind: 'mark' }); day.push({ s: ready, e: ready, t: 'Ready (all but the last-minute work)', kind: 'mark' });
    day.sort((a, b) => a.s - b.s || (a.kind === 'mark' ? -1 : 1));

    const handsDay = busy.reduce((a, b) => a + (b.e - b.s), 0) - String(o.breaks || '').split(/[,;]/).filter(x => hm(x) != null).length * o.breakMin;
    const span = Math.max(...day.map(x => x.e)) - start;
    if (handsDay > (ready - start) * 0.85) W.push('The day is very full: ' + dur(handsDay) + ' of hands-on work. Consider making more ahead.');
    return { o, day, before, load, W, handsDay, span, start, ready, arrive };
  }

  /* ---------- showing it ---------- */
  function html(e) {
    const P = build(e), o = P.o;
    let h = '<div class="card" id="plan-card"><h2>Cooking plan</h2>' +
      '<div class="form-grid plangrid"><label class="f">Start work<input data-po="start" value="' + esc(o.start) + '"></label><label class="f">Stops (times)<input data-po="breaks" value="' + esc(o.breaks) + '"></label>' +
      '<label class="f">Stop length (min)<input data-po="breakMin" inputmode="numeric" value="' + esc(o.breakMin) + '"></label><label class="f">Guests arrive<input data-po="arrive" value="' + esc(o.arrive) + '"></label>' +
      '<label class="f">Ready … min before they arrive<input data-po="readyBefore" inputmode="numeric" value="' + esc(o.readyBefore) + '"></label>' + (e.style === 'francaise' ? '' : '<label class="f">Minutes between courses<input data-po="gap" inputmode="numeric" value="' + esc(o.gap) + '"></label>') + '</div>';
    if (P.W.length) h += P.W.map(w => '<p class="sigwarn">⚠ ' + esc(w) + '</p>').join('');
    [3, 2, 1].forEach(k => { if (!P.before[k].length) return;
      h += '<h3>' + (k === 1 ? 'The day before' : k + ' days before') + ' <span class="muted">(' + dur(P.load[k]) + ' hands-on)</span></h3><ul class="planlist">' +
        P.before[k].map(d => '<li>☐ <b>' + esc(d.r.name) + '</b>' + (d.sub ? ' <span class="muted">for ' + esc(d.of.name) + '</span>' : '') + (d.f !== 1 ? ' ×' + (Math.round(d.f * 100) / 100) : '') + ': ' + dur(d.prep) + ' hands-on' + (d.unatt ? ', then ' + dur(d.unatt) + (d.oven ? ' in the oven at ' + d.oven + '°C' : d.rings ? ' on the hob' : ' unattended') : '') + '; chill. ' + (d.last ? '<span class="muted">On the day: ' + dur(d.last) + ' last-minute.</span>' : '') + '</li>').join('') + '</ul>'; });
    h += '<h3>On the day <span class="muted">(' + dur(P.handsDay) + ' hands-on, from ' + t2(P.start) + ')</span></h3><table class="plantab"><tbody>' +
      P.day.map(x => '<tr class="pk-' + x.kind + '"><td class="num">' + t2(x.s) + (x.e > x.s ? '–' + t2(x.e) : '') + '</td><td>' + (x.kind === 'cook' ? '♨ ' : x.kind === 'mark' ? '▸ ' : x.kind === 'break' ? '☕ ' : '☐ ') + esc(x.t) + (x.note ? ' <span class="muted">' + esc(x.note) + '</span>' : '') + '</td></tr>').join('') + '</tbody></table>' +
      '<p class="row-inline"><button class="btn small" id="plan-print">Print the plan</button><button class="btn small" id="plan-cal">Send to Google Calendar (Dinner parties)</button>' + (e.cal && e.cal.ids && e.cal.ids.length ? '<span class="help">Sent ' + esc(e.cal.at || '') + '; sending again replaces those events.</span>' : '') + '</p>' +
      '<p class="help">♨ runs by itself; ☐ is your hands-on work. Prep includes clearing down as you go; times grow with the quantity. Change a dish’s figures in its Dinner party section.</p></div>';
    return h;
  }
  function bind(e, redraw) {
    document.querySelectorAll('#plan-card [data-po]').forEach(i => i.onchange = () => { const k = i.dataset.po, v = i.value.trim(); e.plan = e.plan || {};
      if (['breakMin', 'readyBefore', 'gap'].includes(k)) { const n = parseInt(v, 10); if (isFinite(n) && n >= 0) e.plan[k] = n; } else if (k === 'breaks' || hm(v) != null) e.plan[k] = v; redraw(); });
    const pr = document.getElementById('plan-print'); if (pr) pr.onclick = () => printPlan(e);
    const cl = document.getElementById('plan-cal'); if (cl) cl.onclick = () => toCalendar(e);
  }
  function printPlan(e) {
    const w = window.open('', '_blank'); if (!w) { toast('The browser blocked the print window', true); return; }
    const body = html(e).replace(/<div class="form-grid plangrid">[\s\S]*?<\/div>/, '').replace(/<p class="row-inline">[\s\S]*?<\/p>/, '');
    w.document.write('<!doctype html><meta charset="utf-8"><title>' + esc(e.name) + ' – cooking plan</title><style>body{font:14px system-ui;margin:24px;color:#10243d}h2{font-size:18px}table{border-collapse:collapse;width:100%}td{border-bottom:1px solid #ccd;padding:4px 6px;vertical-align:top}td.num{white-space:nowrap;width:110px}.muted{color:#667}.pk-mark td{font-weight:700;background:#eef}.pk-break td{color:#667}.sigwarn{color:#a33}</style><h1>' + esc(e.name) + '</h1><p>' + esc(new Date(e.date).toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short' })) + ' · ' + e.covers + ' at the table</p>' + body);
    w.document.close(); setTimeout(() => w.print(), 300);
  }
  /* timed events in the "Dinner parties" calendar; sending again replaces the earlier ones */
  async function toCalendar(e) {
    if (!Drive.calAdd) { toast('Google Calendar needs the Google sign-in (not available in test mode)', true); return; }
    const P = build(e), d0 = new Date(e.date); if (isNaN(d0)) { toast('Set the date first', true); return; }
    const at = (dayOff, m) => { const d = new Date(d0); d.setDate(d.getDate() - dayOff); d.setHours(0, 0, 0, 0); d.setMinutes(m); return d.toISOString(); };
    const ev = [];
    P.day.filter(x => x.kind !== 'break' && (x.e - x.s >= 10 || x.kind === 'mark')).forEach(x => ev.push({ summary: x.t, description: (x.note || '') + '\n' + e.name, start: { dateTime: at(0, x.s), timeZone: 'Europe/London' }, end: { dateTime: at(0, Math.max(x.e, x.s + 5)), timeZone: 'Europe/London' } }));
    [1, 2, 3].forEach(k => { let m = 18 * 60; P.before[k].forEach(d => { ev.push({ summary: 'Make ahead: ' + d.r.name, description: dur(d.prep) + ' hands-on' + (d.unatt ? ', then ' + dur(d.unatt) + ' unattended' : '') + '\n' + e.name, start: { dateTime: at(k, m), timeZone: 'Europe/London' }, end: { dateTime: at(k, m + d.prep + d.unatt), timeZone: 'Europe/London' } }); m += d.prep; }); });
    const pt = progressToast('Sending ' + ev.length + ' events to Google Calendar…');
    try {
      if (e.cal && e.cal.calId && e.cal.ids && e.cal.ids.length) await Drive.calRemove(e.cal.calId, e.cal.ids);
      const r = await Drive.calAdd('Dinner parties', ev);
      e.cal = { calId: r.calId, ids: r.items.map(x => x.id), at: new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) };
      Store.put('parties/' + e.id + '.json', e); toast('Sent ' + ev.length + ' events to “Dinner parties”'); Parties.show();
    } catch (x) { toast('Google Calendar: ' + (x.message || x), true); } finally { pt.done(); }
  }
  return { build, html, bind };
})();
