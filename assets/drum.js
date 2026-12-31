/* The tool drum on the home page: thirteen covers on an endless wheel that turns on a soft
   spring. Drag it, scroll the page, or point at a name in the list; click a cover to open it.
   Real links in #tags do the same job for keyboards and screen readers. */
(() => {
// colours come from the theme in drum.css
const O = 'var(--teal)', K = 'var(--ink)', W = '#FFFEFC', S = 'var(--c-s)', L = 'var(--c-l)', Y = 'var(--c-hi)', T = 'var(--c-t)', B = 'var(--c-b)';
const r = (x, y, w, h, f, rx = 0, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" ${more}/>`;
const line = (d, s, w = 6, more = '') => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const g = (t, s) => `<g transform="${t}">${s}</g>`;
const rules = (x, y, ws, c = L, gap = 16) => ws.map((w, i) => r(x, y + i * gap, w, 6, c, 3)).join('');
// a sheet of paper with a turned corner and a soft shadow, w x h, drawn from 0,0
const sheet = (w, h, inside = '', c = W) => `<path d="M7 9h${w - 24}l24 24v${h - 24}H7z" fill="#000" opacity=".16"/><path d="M0 0h${w - 24}l24 24v${h - 24}H0z" fill="${c}"/><path d="M${w - 24} 0v24h24z" fill="${S}"/>${inside}`;
const tick = (x, y, c, s = 1) => line(`M${x} ${y}l${7 * s} ${7 * s} ${13 * s} ${-15 * s}`, c, 5.5);

// [name as in the list, page, background, ink of the name, drawing on a 282 x 282 square]
const COVERS = [
['How to use', 'how-to-use.html', 'var(--c0)', W,
  r(48, 58, 200, 124, '#000', 14, 'opacity=".22"') + r(41, 48, 200, 124, W, 14) + r(53, 60, 176, 84, O, 6) + `<path d="M126 80v44l38-22z" fill="${W}"/>` + r(53, 154, 176, 6, S, 3) + r(53, 154, 74, 6, O, 3) + `<circle cx="127" cy="157" r="7" fill="${K}"/>`],
['Edit PDF', 'edit-pdf.html', 'var(--c1)', W,
  g('translate(62 30) rotate(-6 70 80)', sheet(138, 168, r(18, 22, 62, 10, K, 3) + rules(18, 46, [98, 90]) + r(14, 80, 108, 20, Y, 3) + r(20, 87, 70, 6, K, 3) + rules(18, 112, [98, 74, 88])))
  + g('translate(158 126) rotate(-42)', r(0, 0, 92, 20, K, 3) + r(74, 0, 18, 20, S, 3) + `<path d="M0 0l-24 10L0 20z" fill="${S}"/><path d="M-15 6.200l-9 3.800 9 3.800z" fill="${K}"/>`)],
['Merge', 'merge-pdf.html', 'var(--c2)', K,
  g('translate(38 34) rotate(-9 50 60)', sheet(104, 132, rules(16, 34, [58, 70, 48, 66, 40]))) + g('translate(142 34) rotate(9 50 60)', sheet(104, 132, rules(16, 34, [58, 70, 48, 66, 40], L), T))
  + `<circle cx="141" cy="126" r="31" fill="${O}"/>` + line('M141 111v30M126 126h30', W, 7)],
['Split', 'split-pdf.html', 'var(--c3)', W,
  g('translate(66 26) rotate(-5)', `<path d="M0 0h126l24 24v52H0z" fill="${W}"/><path d="M126 0v24h24z" fill="${S}"/>` + rules(18, 22, [70, 104, 90])) + g('translate(74 118) rotate(5)', r(0, 0, 150, 74, W) + rules(18, 18, [104, 84, 60]))
  + line('M34 109h214', Y, 5, 'stroke-dasharray="1 13"') + g('translate(26 109)', `<circle cx="2" cy="-11" r="9" fill="none" stroke="${Y}" stroke-width="5"/><circle cx="2" cy="11" r="9" fill="none" stroke="${Y}" stroke-width="5"/>` + line('M10 -6L36 9M10 6L36 -9', Y, 5))],
['Compress', 'compress-pdf.html', 'var(--c4)', K,
  r(48, 40, 190, 22, K, 6) + r(130, 16, 26, 26, K, 3) + r(48, 172, 190, 22, K, 6)
  + [0, 1, 2, 3, 4, 5].map(i => r(66 + (i % 2) * 5, 68 + i * 17, 148, 13, i === 2 ? O : W, 3) + r(76 + (i % 2) * 5, 73 + i * 17, 60 + i * 9 % 40, 3, i === 2 ? W : L, 1.5)).join('')],
['Remove watermark', 'remove-watermark.html', 'var(--c5)', W,
  g('translate(66 26)', sheet(146, 172, rules(20, 30, [82, 104, 96, 104, 70, 100, 88], S, 19)))
  + g('translate(76 158) rotate(-45)', `<rect x="2" y="-2" width="112" height="34" rx="5" fill="${W}" stroke="${O}" stroke-width="5"/>` + [14, 34, 54, 74].map(x => r(x, 8, 12, 14, O, 2)).join('')) + g('translate(150 104) rotate(-45)', r(-6, -24, 66, 48, K, 8) + r(-6, -24, 24, 48, '#F4A6A0', 8) + r(10, -24, 10, 48, '#F4A6A0'))],
['Renewals', 'renewals.html', 'var(--c6)', W,
  r(54, 48, 188, 150, '#000', 12, 'opacity=".18"') + r(47, 40, 188, 150, W, 12) + `<path d="M47 52a12 12 0 0 1 12-12h164a12 12 0 0 1 12 12v22H47z" fill="${K}"/>` + [84, 198].map(x => r(x - 5, 28, 10, 26, Y, 5)).join('')
  + [0, 1, 2].map(y => [0, 1, 2, 3, 4].map(x => r(64 + x * 33, 90 + y * 32, 21, 19, x === 3 && y === 1 ? O : S, 4)).join('')).join('') + `<circle cx="173.500" cy="131.500" r="23" fill="none" stroke="${O}" stroke-width="5"/>`],
['Stock', 'stock.html', 'var(--c12)', W,
  r(40, 178, 206, 10, K, 3) + r(40, 98, 206, 10, K, 3) + [48, 230].map(x => r(x, 24, 8, 176, K, 3)).join('')
  + [[64, 46, 56, 52], [128, 58, 40, 40], [64, 126, 72, 52], [186, 130, 38, 48]].map(([x, y, w, h], i) => r(x, y, w, h, [Y, W, W, O][i], 4) + r(x + w / 2 - 5, y, 10, 18, [K, S, O, Y][i], 1)).join('')
  + `<rect x="180" y="52" width="42" height="44" rx="4" fill="none" stroke="${Y}" stroke-width="4" stroke-dasharray="6 7"/>` + line('M201 65v18M192 74h18', Y, 4) + rules(74, 154, [34, 22], S, 11)],
['Daily tasks & notes', 'daily-tasks.html', 'var(--c7)', K,
  r(66, 40, 164, 162, '#000', 12, 'opacity=".14"') + r(59, 32, 164, 162, B, 12) + r(71, 48, 140, 134, W, 4) + r(108, 22, 66, 24, K, 7)
  + [0, 1, 2].map(i => r(83, 66 + i * 38, 24, 24, i < 2 ? O : W, 6, i < 2 ? '' : `stroke="${L}" stroke-width="3"`) + (i < 2 ? line(`M${89} ${78 + i * 38}l5 5 8-10`, W, 4) : '') + r(118, 75 + i * 38, [74, 58, 68][i], 7, i < 2 ? L : K, 3.5)).join('')],
['Memory notes', 'memory-notes.html', 'var(--c8)', W,
  [[-24, '#BFE0CD'], [-8, '#FDE08A'], [8, '#F9B9A0']].map(([a, c]) => g(`rotate(${a} 141 230)`, r(84, 44, 114, 140, '#000', 10, 'opacity=".14"') + r(80, 38, 114, 140, c, 10) + rules(95, 62, [66, 80, 54], 'rgba(30,27,22,.3)', 17))).join('')
  + g('rotate(8 141 230)', line('M100 146v12M114 138v28M128 144v16M142 134v36M156 142v20M170 148v8', K, 5))],
['Family Budget', 'family-budget.html', 'var(--c9)', W,
  [[62, 2], [116, 4], [170, 6]].map(([x, n], c) => Array.from({ length: n }, (_, i) => `<g transform="translate(${x + 25} ${186 - i * 20})"><path d="M-27 -10v11a27 10 0 0 0 54 0v-11z" fill="#D88A2B"/><ellipse cy="-10" rx="27" ry="10" fill="#FBCB62"/><ellipse cy="-10" rx="18" ry="6" fill="none" stroke="#D88A2B" stroke-width="2.500"/></g>`).join('')).join('')
  + line('M52 118L112 76L160 60L204 30M182 28h23v23', W, 6)],
['Blogs', 'news/', 'var(--c10)', K,
  g('translate(50 30) rotate(-4 90 80)', r(8, 9, 178, 158, '#000', 4, 'opacity=".15"') + r(0, 0, 178, 158, W, 4) + r(16, 16, 146, 16, K, 2) + r(16, 44, 82, 62, O, 3) + `<path d="M16 106l26-32 18 18 14-12 24 26z" fill="${K}"/><circle cx="80" cy="59" r="7" fill="${Y}"/>` + rules(110, 46, [52, 44, 52, 36], L, 17) + rules(16, 118, [146, 128], L, 16))],
['Why us', 'features.html', 'var(--c11)', K,
  g('translate(52 34)', r(8, 9, 178, 152, '#000', 12, 'opacity=".12"') + r(0, 0, 178, 152, K, 12) + [16, 30, 44].map((x, i) => `<circle cx="${x}" cy="14" r="4.500" fill="${[O, Y, S][i]}"/>`).join('') + r(6, 28, 166, 118, T, 8))
  + r(108, 104, 66, 52, O, 9) + line('M121 104V92a20 20 0 0 1 40 0v12', O, 9) + `<circle cx="141" cy="125" r="6.500" fill="${W}"/>` + r(138, 126, 6, 16, W, 3)]
];

const stage = document.getElementById('drum'), tags = [...document.querySelectorAll('#tags a')];
if (!stage) return;
const SIDE = 282, STEP = 360 / COVERS.length, R = 758, OMEGA = 8.5, REST = STEP + 4.35;
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const axis = document.createElement('div'); axis.className = 'axis';
const wheel = document.createElement('div'); wheel.className = 'wheel'; axis.append(wheel); stage.append(axis);
const face = ([name, href, bg, ink, art], i, back) => {
  const a = document.createElement(back ? 'span' : 'a'); a.className = 'plate' + (back ? ' back' : '');
  if (!back) { a.href = href; a.tabIndex = -1; a.draggable = false; }
  a.style.cssText = `background:${bg};color:${ink};--turn:${-STEP * i}deg`;
  a.innerHTML = `<svg viewBox="0 0 282 282">${name.length > 14 ? g('translate(20 0) scale(.86)', art) : art}</svg>`; // two-line names need more room
  const t = document.createElement('strong'); t.textContent = name; a.append(t); return a;
};
const fronts = COVERS.map((c, i) => { const f = face(c, i, false); wheel.append(f, face(c, i, true)); return f; });

let k = 1, angle = calm.matches ? REST : REST - 60, target = REST, speed = 0, last = 0, raf = 0, live = -1;
function size() {
  const w = stage.clientWidth, h = stage.clientHeight, stacked = matchMedia('(max-width:1000px)').matches;
  k = stacked ? Math.min(h / 560, w * .64 / SIDE) : Math.min(h / 900, w * .30 / SIDE);
  stage.style.setProperty('--k', k); wake();
}
function draw() {
  wheel.style.transform = `translateZ(${-R * k}px) rotateX(${angle}deg)`;
  const n = ((Math.round(angle / STEP) % COVERS.length) + COVERS.length) % COVERS.length;
  if (n !== live) { live = n; tags.forEach(t => t.classList.toggle('on', t.getAttribute('href') === COVERS[n][1])); }
}
function frame(now) {
  raf = 0; const dt = Math.min(.064, last ? (now - last) / 1000 : 1 / 60); last = now;
  if (!drag) {
    if (calm.matches) { angle = target; speed = 0; }
    else for (let left = dt; left > 1e-6;) { // critically damped spring, in steps of 4 ms or less
      const s = Math.min(.004, left); left -= s; speed += (OMEGA * OMEGA * (target - angle) - 2 * OMEGA * speed) * s; angle += speed * s;
    }
    if (Math.abs(target - angle) < .0005 && Math.abs(speed) < .01) { angle = target; speed = 0; }
  }
  draw(); if (!drag && (angle !== target || speed)) wake(); else last = 0;
}
function wake() { if (!raf) raf = requestAnimationFrame(frame); }
const perPx = () => STEP / (329 * k);

// the page keeps scrolling as normal, and the drum turns along with it
let sy = scrollY;
addEventListener('scroll', () => { const d = scrollY - sy; sy = scrollY; if (!drag && scrollY < innerHeight * 1.5) { target += d * perPx() * .5; wake(); } }, { passive: true });

// mouse and pen drag up and down; a finger swipes sideways, so up and down still scrolls the page
let drag = null, moved = false;
stage.addEventListener('pointerdown', e => {
  if (e.button || !e.isPrimary) return; moved = false;
  drag = { id: e.pointerId, axis: e.pointerType === 'touch' ? 'clientX' : 'clientY', at: 0, t: performance.now(), v: 0, sum: 0 }; drag.at = e[drag.axis]; target = angle; speed = 0;
});
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const p = e[drag.axis], d = -(p - drag.at) * perPx(), now = performance.now(); drag.sum += Math.abs(p - drag.at); drag.at = p;
  if (drag.sum > 5 && !moved) { moved = true; stage.classList.add('held'); }
  drag.v = .7 * d / Math.max(.001, (now - drag.t) / 1000) + .3 * drag.v; drag.t = now; angle += d; target = angle; wake();
});
const drop = e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (moved && !calm.matches && performance.now() - drag.t < 90) { speed = drag.v; target = angle + speed * 2 / OMEGA; }
  drag = null; last = 0; stage.classList.remove('held'); wake();
};
addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
stage.addEventListener('click', e => { if (moved) { e.preventDefault(); moved = false; } }, true);
stage.addEventListener('dragstart', e => e.preventDefault());

// a name in the list brings its cover to the front, the short way round
tags.forEach(t => {
  const i = COVERS.findIndex(c => c[1] === t.getAttribute('href')); if (i < 0) return;
  const go = () => { const to = STEP * i; target = to + 360 * Math.round((target - to) / 360); wake(); };
  t.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') go(); }); t.addEventListener('focus', go);
});
tags.forEach((t, n) => t.style.setProperty('--n', n));
// left alone, the drum moves on by one cover now and then; it waits while someone is using it
let used = performance.now(); const busy = () => { used = performance.now(); };
for (const e of ['pointerdown', 'keydown']) addEventListener(e, busy); addEventListener('scroll', busy, { passive: true });
setInterval(() => {
  if (calm.matches || document.hidden || drag || scrollY > innerHeight * .6 || document.querySelector('.plate:hover,#tags:hover,#tags :focus-visible')) return busy();
  if (performance.now() - used > 4000) { target = STEP * (Math.round(target / STEP) + 1); wake(); busy(); }
}, 500);
new ResizeObserver(size).observe(stage); size(); draw();
})();
