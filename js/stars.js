'use strict';
/* ====================== Star colours (5.12.1) ======================
   ✦ (anything done or offered by the AI) is shown yellow, ★ / ☆ (favourites) red, wherever they appear on screen,
   by wrapping the character as pages are drawn. Text inside drop-down lists cannot be coloured by the browser. */
(function () {
  const RX = /[✦★☆]/;
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'OPTGROUP', 'TITLE']);
  function wrap(t) {
    const p = t.parentNode; if (!p || SKIP.has(p.nodeName) || (p.classList && (p.classList.contains('aistar') || p.classList.contains('favstar') || p.classList.contains('aimk')))) return;
    const s = t.nodeValue; if (!RX.test(s)) return;
    const f = document.createDocumentFragment(); let last = 0;
    s.replace(/[✦★☆]/g, (ch, i) => {
      if (i > last) f.appendChild(document.createTextNode(s.slice(last, i)));
      const sp = document.createElement('span'); sp.className = ch === '✦' ? 'aistar' : 'favstar'; sp.textContent = ch; f.appendChild(sp); last = i + 1; return ch;
    });
    if (last < s.length) f.appendChild(document.createTextNode(s.slice(last)));
    p.replaceChild(f, t);
  }
  function scan(n) {
    if (n.nodeType === 3) { wrap(n); return; }
    if (n.nodeType !== 1 || SKIP.has(n.nodeName)) return;
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT), L = []; let x; while ((x = w.nextNode())) if (RX.test(x.nodeValue)) L.push(x);
    L.forEach(wrap);
  }
  const mo = new MutationObserver(ms => ms.forEach(m => { if (m.type === 'characterData') wrap(m.target); else m.addedNodes.forEach(scan); }));
  const go = () => { scan(document.body); mo.observe(document.body, { childList: true, subtree: true, characterData: true }); };
  if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
})();
