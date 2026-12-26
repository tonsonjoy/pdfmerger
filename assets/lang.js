/* Arabic view. The pages stay in English in the HTML; this swaps the words for the ones in
   assets/ar.js, turns the page right to left, and does the same for anything drawn later.
   Text people typed themselves (tasks, notes, names) is never changed. */
(() => {
const root = document.documentElement, pref = v => { try { if (v === undefined) return localStorage.getItem('lang'); localStorage.setItem('lang', v); } catch (_) { return null; } };
const here = document.currentScript.src, ATTR = ['placeholder', 'aria-label', 'title', 'alt', 'data-l'];
// inside these nothing is changed; and these change only what is nested in them, not their own words
const SKIP = 'script,style,.lang,.stories,.vlang,#oT,#bH,#bT,.cover b,.cover span,.mini,#whoN,#whoName,#houseName,#grid .cover b,#pwN,#pwname,.fi-name,.sf-name,.sout-name,#inC,.pick-own,.av,[translate=no]';
const OWN = '.task>label,#list td strong,#list tr>td:nth-child(2),#puL strong,.mine span,.tx-m';
const orig = new WeakMap(), attrs = new WeakMap(); let on = false, D = null, ob = null;
const norm = s => s.replace(/\s+/g, ' ').trim().replace(/’/g, "'");

function tr(s, inAttr) {
  const k = norm(s); if (!k || !D) return null;
  if (D.words.has(k)) return D.words.get(k);
  for (const [r, f, attrOnly] of D.rules) { if (attrOnly && !inAttr) continue; const m = r.exec(k); if (m) { const v = f(...m.slice(1)); if (v != null) return v; } }
  if (/\S\n\S/.test(s)) { const l = s.split('\n').map(x => tr(x) ?? x).join('\n'); if (l !== s) return l; }
  return null;
}
const t = s => tr(String(s)) ?? String(s);

function text(n) {
  const p = n.parentElement, v = n.nodeValue; if (!p || !/[A-Za-z]/.test(v) || p.closest(SKIP) || p.matches(OWN)) return;
  if (orig.get(n)?.ar === v) return;
  const a = D.words.get(p.className + ':' + norm(v)) ?? tr(v); if (a == null) return; // a class in front of the key: same English word, other meaning
  if (p.tagName === 'OPTION' && !p.hasAttribute('value')) p.setAttribute('value', p.value); // what gets saved stays in English
  const ar = /^\s*/.exec(v)[0] + a + /\s*$/.exec(v)[0]; orig.set(n, { en: v, ar }); n.nodeValue = ar;
}
function attr(e, a) {
  const v = e.getAttribute(a); if (!v || !/[A-Za-z]/.test(v) || e.closest('.lang,.stories,[translate=no]')) return;
  const m = attrs.get(e) || {}; if (m[a]?.ar === v) return;
  const ar = tr(v, true); if (ar == null) return; m[a] = { en: v, ar }; attrs.set(e, m); e.setAttribute(a, ar);
}
function walk(n) {
  if (n.nodeType === 3) return text(n); if (n.nodeType !== 1) return;
  const w = document.createTreeWalker(n, 5); let c = n;
  while (c) { if (c.nodeType === 3) text(c); else for (const a of ATTR) if (c.hasAttribute(a)) attr(c, a); c = w.nextNode(); }
}
function restore() {
  const w = document.createTreeWalker(root, 5); let c = root;
  while (c) {
    if (c.nodeType === 3) { const o = orig.get(c); if (o && o.ar === c.nodeValue) c.nodeValue = o.en; orig.delete(c); }
    else { const m = attrs.get(c); if (m) for (const a in m) if (c.getAttribute(a) === m[a].ar) c.setAttribute(a, m[a].en); attrs.delete(c); }
    c = w.nextNode();
  }
}
function look() {
  ob = new MutationObserver(l => { for (const m of l) if (m.type === 'childList') m.addedNodes.forEach(walk); else if (m.type === 'characterData') text(m.target); else attr(m.target, m.attributeName); });
  ob.observe(root, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ATTR });
}
function load(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); }); }
function buttons() { for (const b of document.querySelectorAll('.lang')) { b.textContent = on ? 'English' : 'العربية'; b.lang = on ? 'en' : 'ar'; b.setAttribute('aria-label', on ? 'Show this site in English' : 'عرض الموقع بالعربية'); } }

async function arabic() {
  if (!D) {
    await load(here.replace('lang.js', 'ar.js')); const { words, rules } = window.EO_AR;
    D = { words: new Map(Object.entries(words).map(([k, v]) => [norm(k), v])), rules };
    const f = document.createElement('link'); f.rel = 'stylesheet'; f.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap'; document.head.append(f);
  }
  on = true; root.lang = 'ar'; root.dir = 'rtl'; walk(root); look(); buttons();
}
function english() { on = false; ob?.disconnect(); restore(); root.lang = 'en'; root.removeAttribute('dir'); buttons(); }

document.addEventListener('click', async e => {
  const b = e.target.closest?.('.lang'); if (!b) return; b.disabled = true;
  try { if (on) english(); else await arabic(); pref(on ? 'ar' : 'en'); dispatchEvent(new Event('langchange')); } catch (_) { alert('Arabic could not load. Check your internet and try again.\nتعذّر تحميل العربية. تحقق من الإنترنت وحاول مرة أخرى.'); }
  b.disabled = false;
});
for (const k of ['alert', 'confirm', 'prompt']) { const f = window[k].bind(window); window[k] = (m, ...r) => f(on ? t(m) : m, ...r); }
document.addEventListener('DOMContentLoaded', buttons);

if (new URLSearchParams(location.search).get('lang') === 'ar') pref('ar');
if (pref() === 'ar') { // hold the page back for a moment so it does not flash in English first
  root.classList.add('ar-wait'); const show = () => root.classList.remove('ar-wait'); setTimeout(show, 2500); arabic().then(() => dispatchEvent(new Event('langchange')), () => {}).finally(show);
}
})();
