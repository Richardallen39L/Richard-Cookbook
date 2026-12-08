'use strict';
/* ====================== Undo and Redo (5.12.0) ======================
   Every change the app saves goes through Store.put / Store.del (recipes, notes, cheese, makes, dinner parties,
   settings). This journal records what each file held before and after; changes made within 1.5 seconds of each
   other (one Save, one delete, one import) are one step. Undo puts the earlier contents back (and Drive follows);
   Redo puts the change back. Up to 50 steps, kept for this session only (a reload clears them).
   Not covered: the Library (its files are kept separately in Drive) and Google Calendar events.
   While an editor has unsaved changes, Undo/Redo wait: Ctrl+Z inside a text box undoes your typing as usual. */
const Undo = (function () {
  const U = { done: [], undone: [], last: 0, quiet: 0 };
  const skip = p => /^(catalogue|originals)\.csv$/.test(p);
  const snap = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const put0 = Store.put.bind(Store), del0 = Store.del.bind(Store);
  function label(p, v) {
    const x = v || {};
    if (/^recipes\//.test(p)) return (x.deleted ? 'delete ' : '') + '“' + (x.name || 'recipe') + '”';
    if (/^notes\//.test(p)) return 'note “' + (x.title || '') + '”';
    if (/^parties\//.test(p)) return 'dinner party “' + (x.name || '') + '”';
    if (/settings/.test(p)) return 'Settings';
    return p.replace(/\.json$/, '').replace(/\//g, ' › ');
  }
  function record(p, after) {
    if (U.quiet || skip(p)) return;
    const now = Date.now(); let g = U.done[U.done.length - 1];
    if (!g || now - U.last > 1500) { g = { ch: {}, labels: [] }; U.done.push(g); if (U.done.length > 50) U.done.shift(); }
    if (!(p in g.ch)) { const b = Store.get(p); g.ch[p] = { before: snap(b) }; const l = label(p, after || b); if (!g.labels.includes(l)) g.labels.push(l); }
    g.ch[p].after = snap(after); U.last = now; U.undone = []; paint();
  }
  Store.put = function (p, v) { record(p, v); return put0(p, v); };
  Store.del = function (p) { record(p, undefined); return del0(p); };
  const name = g => g.labels.slice(0, 2).join(', ') + (g.labels.length > 2 ? ' and ' + (g.labels.length - 2) + ' more' : '');
  async function apply(g, which) {
    U.quiet++;
    try { Object.keys(g.ch).forEach(p => { const v = g.ch[p][which]; if (v === undefined) { if (Store.get(p) !== undefined) del0(p); } else put0(p, snap(v)); }); }
    finally { U.quiet--; }
    U.last = 0; await load(); render();
  }
  function blocked() { if (dirty || V.edit) { toast('Save or cancel the edit first. Inside a text box, Ctrl+Z undoes your typing.', true); return true; } return false; }
  async function undo() { if (!U.done.length || blocked()) return; const g = U.done.pop(); await apply(g, 'before'); U.undone.push(g); paint(); toast('Undone: ' + name(g)); }
  async function redo() { if (!U.undone.length || blocked()) return; const g = U.undone.pop(); await apply(g, 'after'); U.done.push(g); paint(); toast('Redone: ' + name(g)); }
  function paint() {
    const u = document.getElementById('b-undo'), r = document.getElementById('b-redo'); if (!u || !r) return;
    const gu = U.done[U.done.length - 1], gr = U.undone[U.undone.length - 1];
    u.disabled = !gu; r.disabled = !gr;
    u.title = gu ? 'Undo: ' + name(gu) + ' (Ctrl+Z)' : 'Nothing to undo'; r.title = gr ? 'Redo: ' + name(gr) + ' (Ctrl+Y)' : 'Nothing to redo';
  }
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if (typing || document.querySelector('.overlay')) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
  });
  return { undo, redo, paint };
})();
