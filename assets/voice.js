/* Record instead of typing, for Daily tasks and Memory notes. The browser's own speech
   recognition turns the voice into text; no sound is kept or sent to EassyOffice. */
(() => {
const SR = window.SpeechRecognition || window.webkitSpeechRecognition, $ = i => document.getElementById(i);
const LANGS = [['en', 'English', [/^en/i.test(navigator.language) ? navigator.language : 'en-GB', 'en-US']], ['ar', 'العربية', ['ar-BH', 'ar-SA']], ['ml', 'മലയാളം', ['ml-IN']], ['hi', 'हिन्दी', ['hi-IN']], ['ur', 'اردو', ['ur-PK']], ['fil', 'Filipino', ['fil-PH']]];
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem('rec.' + k); localStorage.setItem('rec.' + k, v); } catch (_) { return null; } };
const spoken = () => store('lang') || (document.documentElement.lang === 'ar' ? 'ar' : LANGS.find(([k]) => (navigator.language || '').toLowerCase().startsWith(k))?.[0] || 'en');
const phone = /android/i.test(navigator.userAgent), ABOUT = 'Your browser turns your voice into text. Some browsers use their own online speech service for this. EassyOffice does not keep the recording.';
const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>';
let live = null; const all = [];

function recorder(box, after, { name, once, done = '' }) {
  const row = document.createElement('div'); row.className = 'rec';
  row.innerHTML = `<button type="button" class="recb" aria-pressed="false">${MIC}<span>Record</span></button><select class="vlang" aria-label="Language you speak"></select><p role="status"></p>`;
  const [b, sel, note] = row.children, word = b.lastElementChild; b.setAttribute('aria-label', name); after.after(row); box.dir = 'auto';
  for (const [k, t] of LANGS) sel.add(new Option(t, k)); sel.value = spoken();
  const tell = (t, bad) => { note.textContent = t; note.classList.toggle('bad', !!bad); };
  if (SR && !store('seen')) tell(ABOUT);
  let run = null; // the recording in progress; anything that arrives for an older one is ignored
  const put = () => {
    const s = [run.kept, run.now, run.maybe].filter(Boolean).join(' '), v = run.base + (run.base && s && !/\s$/.test(run.base) ? ' ' : '') + s;
    box.value = box.maxLength > 0 ? v.slice(0, box.maxLength) : v; run.own = true; box.dispatchEvent(new Event('input', { bubbles: true })); run.own = false; box.scrollTop = box.scrollHeight;
    if (box.maxLength > 0 && v.length > box.maxLength) { halt(); tell('This is as long as it can be.', true); }
  };
  const paint = v => { b.setAttribute('aria-pressed', v); b.setAttribute('aria-label', v ? 'Stop recording' : name); word.textContent = v ? 'Stop' : 'Record'; sel.disabled = v; };
  const end = (t = '', bad) => { run = null; if (live === me) live = null; paint(false); tell(t, bad); };
  function halt() { if (!run) return; const r = run.sr; end(); try { r.abort(); } catch (_) {} }          // drop it now, keep the words so far
  function finish() { if (!run) return; run.want = false; word.textContent = 'Finishing…'; try { run.sr.stop(); } catch (_) {} const r = run; setTimeout(() => { if (run === r) halt(); }, 4000); } // let the last words arrive
  function listen() {
    const r = run, sr = r.sr = new SR(); r.now = r.maybe = ''; r.skip = r.seen = 0; r.err = '';
    sr.lang = r.codes[0]; sr.interimResults = true; sr.continuous = !once && !phone; sr.maxAlternatives = 1; // Android repeats itself in continuous mode, so there it is restarted instead
    sr.onresult = e => {
      if (run !== r || r.sr !== sr) return; let now = '', maybe = '';
      for (let i = r.skip; i < e.results.length; i++) { const t = e.results[i][0].transcript.trim(); if (!e.results[i].isFinal) maybe += (maybe ? ' ' : '') + t; else if (phone && t.startsWith(now)) now = t; else now += (now ? ' ' : '') + t; }
      r.now = now; r.maybe = maybe; r.seen = e.results.length; if (now || maybe) { r.any = true; r.quiet = 0; } put();
    };
    sr.onerror = e => { r.err = e.error; };
    sr.onend = () => {
      if (run !== r || r.sr !== sr) return; r.kept = [r.kept, r.now, r.maybe].filter(Boolean).join(' '); r.now = r.maybe = '';
      if (r.err === 'language-not-supported' && r.codes.length > 1) { r.codes.shift(); return listen(); }
      const bad = { 'not-allowed': 'The microphone is blocked. Allow it for this site in your browser, then press Record again.', 'service-not-allowed': 'Voice typing is turned off on this device. Turn on dictation in its settings, or try Chrome.', 'audio-capture': 'No microphone was found. Connect one and try again.', network: 'The speech service could not be reached. Check your internet and try again.', 'language-not-supported': 'This browser cannot recognise that language. Choose another one, or try Chrome.' }[r.err];
      if (bad) return end(bad, true);
      if (r.want && !once && ++r.quiet <= 4) return listen();
      end(r.any ? done : 'Nothing was heard. Press Record and speak.', !r.any);
    };
    try { sr.start(); } catch (_) { end('Recording could not start. Please try again.', true); }
  }
  function start() {
    if (!SR) return tell('This browser cannot turn speech into text. Try Chrome, Edge or Safari.', true);
    live?.halt(); live = me; store('seen', '1'); run = { base: box.value, kept: '', now: '', maybe: '', any: false, quiet: 0, want: true, codes: [...LANGS.find(l => l[0] === sel.value)[2]] };
    paint(true); tell('Listening… speak now.'); listen();
  }
  b.onclick = () => run ? finish() : start();
  sel.onchange = () => { store('lang', sel.value); all.forEach(r => r.sel.value = sel.value); };
  box.addEventListener('input', () => { if (run && !run.own) { run.base = box.value; run.kept = run.now = run.maybe = ''; run.skip = run.seen; } }); // typing while recording: carry on from what is there
  const me = { start, halt, sel }; all.push(me); return me;
}
const stopAll = () => live?.halt();
addEventListener('langchange', () => { if (!store('lang')) all.forEach(r => r.sel.value = spoken()); });
document.addEventListener('submit', stopAll, true); document.addEventListener('visibilitychange', () => { if (document.hidden) stopAll(); }); addEventListener('pagehide', stopAll);

if ($('quick')) {
  recorder($('qT'), $('quick'), { name: 'Record a task', once: true, done: 'Check the words, then press Add.' });
  recorder($('dn'), $('dn'), { name: 'Record a note for this day' });
  for (const i of ['week', 'toToday']) $(i).addEventListener('click', stopAll, true); // the words belong to the day they were said on
}
if ($('eX')) {
  const r = recorder($('eX'), $('eX').closest('label'), { name: 'Record this note', done: 'Check the words, then press Save note.' });
  const n = document.createElement('button'); n.id = 'newRec'; n.className = 'recb'; n.innerHTML = MIC + '<span>Record a note</span>'; n.onclick = () => { $('new').click(); r.start(); };
  const acts = document.createElement('div'); acts.className = 'acts'; $('new').before(acts); acts.append(n, $('new')); $('ed').addEventListener('close', stopAll);
}
})();
