/* The home page moves as you scroll: the name ripples, the slogan rolls away word by word, and every
   section turns into place like the tool drum. Everything is plainly visible without this script,
   and it does nothing for people who ask their device for less motion. */
(() => {
const root = document.documentElement, $$ = s => [...document.querySelectorAll(s)], calm = matchMedia('(prefers-reduced-motion:reduce)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), out = t => 1 - (1 - t) ** 3;

/* ---- words as separate pieces. The original text is kept and put back before the language changes,
   because lang.js looks up whole sentences. ---- */
const SPLIT = '.say h1,.newshead h2,.story h3,.pdf h2,.notes>h2,.why h2,.why p,.kind>h2'; let kept = [];
function split() {
  if (kept.length || calm.matches) return;
  for (const el of $$(SPLIT)) {
    if (el.childNodes.length !== 1 || el.firstChild.nodeType !== 3) continue;
    const node = el.firstChild, bits = document.createDocumentFragment();
    node.nodeValue.trim().split(/\s+/).forEach((w, i) => { if (i) bits.append(' '); const s = document.createElement('span'); s.className = 'w'; s.setAttribute('translate', 'no'); s.style.setProperty('--i', i); s.textContent = w; bits.append(s); });
    kept.push([el, node]); el.replaceChildren(bits);
  }
}
function join() { kept.forEach(([el, node]) => el.replaceChildren(node)); kept = []; }
const brand = document.querySelector('.brand'), logo = brand.querySelector('img'); let letters = [];
if (!calm.matches) { // the name never changes language, so it is split once
  const t = brand.lastChild; brand.setAttribute('aria-label', t.nodeValue.trim());
  const box = document.createElement('span'); box.className = 'name'; box.dir = 'ltr'; box.setAttribute('translate', 'no'); box.setAttribute('aria-hidden', 'true');
  letters = [...t.nodeValue.trim()].map(c => { const s = document.createElement('span'); s.textContent = c; box.append(s); return s; }); t.replaceWith(box);
}

/* ---- what moves, and how ---- */
let items = [], head = [], say = null, tags = [], raf = 0, vel = 0, lastY = scrollY, phase = 0;
const put = (i, m, o) => { if (i.m !== m) { i.m = m; i.el.style.transform = m; } if (i.o !== o) { i.o = o; i.el.style.opacity = o; } };
function measure() {
  const was = new Map(items.map(i => [i.el, i]));
  [...items, ...head, ...tags, ...(say ? [say] : [])].forEach(i => { i.el.style.transform = i.el.style.opacity = i.el.style.transformOrigin = ''; }); items = []; head = []; tags = []; say = null;
  brand.classList.toggle('up', false); if (calm.matches) return;
  const add = (kind, el, n = 0, box = el) => { const b = box.getBoundingClientRect(), o = was.get(el); items.push({ kind, el, n, top: b.top + scrollY, h: b.height, x: clamp(b.left / innerWidth), a: o?.a, z: o?.z }); };
  $$('.news,.pdf').forEach(e => add('panel', e));
  $$('.newshead p,.newshead .cta,.story .sum,.notes>.kicker,footer p,.more>h3').forEach(e => add('rise', e));
  $$('.story img,.pic').forEach(e => add('pic', e));
  $$('.pdf li').forEach(e => add('row', e));
  $$('.side,.notes li').forEach(e => add('card', e));
  $$('.newshead h2,.story h3,.pdf h2,.notes>h2,.why h2,.kind>h2').forEach(e => e.querySelectorAll('.w').forEach((w, n, all) => add('word', w, n / all.length, e)));
  $$('.why p .w').forEach((w, n, all) => add('read', w, n / all.length, w.parentElement));
  head = $$('.say h1 .w').map((el, n) => ({ el, n })); const p = document.querySelector('.say p'); say = p && { el: p }; tags = $$('#tags a').map((el, n) => ({ el, n }));
}
function frame() {
  raf = 0; if (calm.matches) return;
  const y = Math.max(0, scrollY), vh = innerHeight, wide = innerWidth > 1000, small = wide ? 1 : .6, atEnd = y + vh > root.scrollHeight - 4; let busy = false;
  const ease = (from, to) => { if (from === undefined || Math.abs(to - from) < .002) return to; busy = true; return from + (to - from) * .15; };
  vel += (clamp(y - lastY, -90, 90) - vel) * .16; lastY = y; if (Math.abs(vel) > .08) busy = true; else vel = 0;
  const lean = clamp(vel * .05, -2.2, 2.2);

  // the logo rocks and the letters of the name ripple with the speed of the scroll
  phase += vel * .012; const amp = clamp(Math.abs(vel) * .22, 0, 7);
  logo.style.transform = vel ? `rotate(${clamp(vel * .75, -26, 26)}deg) scale(${1 + clamp(Math.abs(vel) * .004, 0, .12)})` : '';
  letters.forEach((l, i) => { l.style.transform = vel ? `translateY(${(Math.sin(i * .75 - phase * 5) * amp).toFixed(2)}px)` : ''; });
  brand.parentElement.classList.toggle('scrolled', y > 30);

  // the first screen rolls away: slogan word by word, then the sentence, and the list in a wave
  const gone = clamp(y / (vh * (wide ? .8 : .42)));
  head.forEach(i => { const p = clamp((gone - .08 - i.n * .05) / .6); put(i, p ? `perspective(700px) translateY(${-p * 90 * small}px) rotateX(${p * 78}deg)` : '', p ? 1 - p : ''); });
  if (say) { const p = clamp((gone - .22) / .62); put(say, p ? `translateY(${-p * 46}px)` : '', p ? 1 - p : ''); }
  if (wide) tags.forEach(i => { const p = clamp((gone - .1 - i.n * .03) / .55), dir = root.dir === 'rtl' ? -1 : 1; put(i, p ? `translateX(${dir * p * 70}px)` : '', p ? 1 - p : ''); });

  for (const i of items) {
    const t = i.top - y, k = i.kind;
    const late = k === 'word' ? i.n * .4 : k === 'read' ? i.n * .9 : k === 'card' || k === 'rise' ? i.x * .4 : 0;
    i.a = ease(i.a, atEnd ? 1 : clamp((vh * (k === 'read' ? .86 : .97) - t) / (vh * (k === 'word' ? .2 : .3)) - late));
    i.z = ease(i.z, k === 'card' || k === 'row' ? clamp(1 - (t + i.h) / (vh * .2)) : 0);
    const p = 1 - out(i.a), on = p > .001, seen = t < vh * 1.2 && t + i.h > -vh * .3; let m = '', o = '';
    if (k === 'read') { o = on ? 1 - (1 - i.a) * .8 : ''; }
    else if (k === 'word') { if (on) { m = `perspective(600px) translateY(${p * 34}px) rotateX(${-p * 85}deg)`; o = 1 - p; } }
    else if (k === 'rise') { if (on) { m = `translateY(${p * 40}px)`; o = 1 - p; } }
    else if (k === 'panel') { if (on) { i.el.style.transformOrigin = '50% 0'; const joined = i.el.classList.contains('news'); m = `perspective(1510px) translateY(${joined ? 0 : p * 60}px) rotateX(${-38 * p}deg)`; } }
    else if (!seen) { m = i.m || ''; o = i.o || ''; }
    else if (k === 'pic') { const c = clamp((t + i.h / 2) / vh, -.2, 1.2) - .5, r = Math.abs(c) < .06 ? 0 : -(c - Math.sign(c) * .06) * 34; m = `perspective(1100px) rotateX(${r.toFixed(2)}deg) scale(${(1 - Math.abs(r) * .0035).toFixed(4)}) rotate(${(lean * .5).toFixed(3)}deg)`; }
    else { // cards and rows turn in at the bottom, lean with the scroll, and turn away at the top
      const e = i.z > .001 ? i.z : 0, turn = k === 'row' ? .6 : 1;
      if (on || e || lean) { i.el.style.transformOrigin = on ? '50% 0' : e ? '50% 100%' : '50% 50%'; m = `perspective(1300px) translateY(${p * 70 * small}px) rotateX(${(-52 * p + 44 * e) * turn}deg) skewY(${(k === 'card' ? lean * .7 : 0).toFixed(3)}deg)`; o = on ? 1 - p : ''; }
    }
    put(i, m, o === '' ? '' : String(o));
  }
  if (busy) wake();
}
function wake() { if (!raf) raf = requestAnimationFrame(frame); }
function start() { if (calm.matches) join(); else split(); measure(); wake(); }

addEventListener('scroll', wake, { passive: true });
addEventListener('click', e => { if (e.target.closest?.('.lang')) { join(); measure(); } }, true);
addEventListener('langchange', () => { start(); }); addEventListener('load', () => { measure(); wake(); }); calm.addEventListener('change', start);
let size = ''; new ResizeObserver(() => { const s = innerWidth + 'x' + document.body.offsetHeight; if (s !== size) { size = s; measure(); wake(); } }).observe(document.body);
document.fonts?.ready.then(() => { measure(); wake(); });
// when Arabic is on its way, wait for it before cutting sentences into words
let ar = false; try { ar = localStorage.getItem('lang') === 'ar' && root.lang !== 'ar'; } catch (_) {}
if (ar) setTimeout(() => { if (!kept.length) start(); }, 3000); else start();
root.classList.add('alive');
})();
