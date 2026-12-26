/* Memory notes: coloured notes, long pages cut into small cards, read aloud by the browser.
   Kept in the same private storage as the day notes. A note is stored in pieces of 4,000
   characters; a new version is written in full before the old one is removed. */
const PART=4000,KEY='mem',COLOURS=[['sun','Yellow'],['peach','Orange'],['mint','Green'],['sky','Blue'],['lilac','Purple'],['rose','Pink'],['plain','White']];
let N=[],old={},open=null,at=0,hide=false,filter='',form=null;
const mine=()=>[Permission.read(Role.user(me.$id)),Permission.update(Role.user(me.$id)),Permission.delete(Role.user(me.$id))];
const pref=(k,v)=>{try{if(v===undefined)return localStorage.getItem('mem.'+k);localStorage.setItem('mem.'+k,v);}catch(_){return null;}};
const cardsOf=n=>n.cards||(n.cards=splitCards(n.x,n.z)),tint=(n,i)=>n.c==='mix'?COLOURS[i%6][0]:n.c;

/* ---------- storage ---------- */
async function pull(){
  const by={};old={};
  for(const d of await allDocs(CONFIG.notes)){if(d.date!==KEY)continue;try{const p=JSON.parse(d.text);((by[p.i]??={})[p.v]??=[]).push({...p,doc:d.$id});}catch(_){}}
  N=[];for(const[i,vs]of Object.entries(by)){
    const good=Object.keys(vs).map(Number).sort((a,b)=>b-a).find(v=>vs[v].length===vs[v][0].n);if(!good)continue;
    try{N.push({...JSON.parse(vs[good].sort((a,b)=>a.k-b.k).map(p=>p.s).join('')),i,v:good});}catch(_){continue;}
    old[i]=Object.values(vs).flat().filter(p=>p.v===good).map(p=>p.doc);
    for(const p of Object.values(vs).flat())if(p.v<good)db.deleteDocument(CONFIG.db,CONFIG.notes,p.doc).catch(()=>{});
  }
}
const lines={};
function save(n){return lines[n.i]=(lines[n.i]||Promise.resolve()).catch(()=>{}).then(()=>write(n));} // one save at a time for each note
async function write(n){
  const{t,x,c,z,p,k}=n,s=JSON.stringify({t,x,c,z,p,k}),v=Math.max(Date.now(),(n.v||0)+1),parts=[],ids=[];
  for(let a=0;a<s.length;){let b=a+PART;while(JSON.stringify(s.slice(a,b)).length>PART+600)b-=300;parts.push(s.slice(a,b));a=b;}
  try{for(let q=0;q<parts.length;q++){const id=`m${n.i}-${v.toString(36)}-${q}`;await db.createDocument(CONFIG.db,CONFIG.notes,id,{date:KEY,text:JSON.stringify({i:n.i,v,k:q,n:parts.length,s:parts[q]})},mine());ids.push(id);}}
  catch(e){for(const id of ids)db.deleteDocument(CONFIG.db,CONFIG.notes,id).catch(()=>{});throw e;}
  const gone=old[n.i]||[];old[n.i]=ids;n.v=v;for(const id of gone)await db.deleteDocument(CONFIG.db,CONFIG.notes,id).catch(()=>{});
}
let late={};const saveSoon=n=>{clearTimeout(late[n.i]);late[n.i]=setTimeout(()=>{delete late[n.i];save(n).catch(e=>say('Not saved. '+why(e)));},900);};
const flush=()=>{for(const i in late){clearTimeout(late[i]);delete late[i];const n=N.find(n=>n.i===i);if(n)save(n).catch(()=>{});}};

/* ---------- all notes ---------- */
function drawAll(){
  const q=$('mQ').value.trim().toLowerCase(),l=N.filter(n=>(!filter||n.c===filter)&&(!q||(n.t+' '+n.x).toLowerCase().includes(q))).sort((a,b)=>(b.p?1:0)-(a.p?1:0)||b.v-a.v);
  $('mTools').hidden=!N.length;
  $('grid').replaceChildren(...l.map(n=>{const k=cardsOf(n),done=n.k.length;
    return el('article',{className:'note c-'+tint(n,0)},el('button',{className:'cover',onclick:()=>show(n),dir:'auto'},el('b',{textContent:n.t}),el('span',{textContent:k[0].text.slice(0,150)+(n.x.length>150?'…':'')}),el('small',{dir:'ltr',textContent:(k.length===1?'1 card':k.length+' cards')+(done?`, ${done} known`:'')})),
      el('div',{className:'nacts'},el('button',{textContent:'Speak',ariaLabel:'Speak '+n.t,onclick:()=>{show(n);speak();}}),el('button',{textContent:n.p?'Unpin':'Pin',ariaLabel:(n.p?'Unpin ':'Pin ')+n.t,onclick:()=>{n.p=!n.p;drawAll();saveSoon(n);}}),el('button',{textContent:'Edit',ariaLabel:'Edit '+n.t,onclick:()=>edit(n)})));}));
  $('mNone').hidden=!!l.length;$('mNone').textContent=N.length?'No note matches.':'No notes yet. Press New note and paste something you want to remember.';
}
$('mQ').oninput=drawAll;
$('mF').append(el('button',{textContent:'All',ariaPressed:'true',onclick:e=>pickF('',e)}),...[...COLOURS,['mix','Mixed']].map(([c,t])=>el('button',{className:'dot c-'+c,title:t,ariaLabel:t+' notes',ariaPressed:'false',onclick:e=>pickF(c,e)})));
function pickF(c,e){filter=c;for(const b of $('mF').children)b.ariaPressed=String(b===e.currentTarget);drawAll();}

/* ---------- write or edit ---------- */
$('eC').append(...[...COLOURS,['mix','Mixed: a different colour for each card']].map(([c,t])=>el('label',{className:'sw c-'+c,title:t},el('input',{type:'radio',name:'col',value:c,ariaLabel:t,onchange:preview}))));
function edit(n){
  stop();form=n;$('eH').textContent=n?'Edit note':'New note';$('eT').value=n?.t||'';$('eX').value=n?.x||'';$('eM').textContent='';$('eDel').hidden=!n;
  const c=n?.c||COLOURS[N.length%6][0];document.querySelector(`#eC input[value=${c}]`).checked=true;$('eZ').value=n?.z||'m';preview();$('ed').showModal();(n?$('eX'):$('eT')).focus();
}
const picked=()=>document.querySelector('#eC input:checked').value;
let pv;function preview(){clearTimeout(pv);pv=setTimeout(()=>{
  const x=$('eX').value.trim(),k=x?splitCards(x,$('eZ').value):[],c=picked();$('eN').textContent=k.length?`Makes ${k.length===1?'1 card':k.length+' cards'}`:'';
  $('eP').replaceChildren(...k.slice(0,12).map((d,i)=>el('div',{className:'mini c-'+tint({c},i),dir:'auto'},...(d.head?[el('b',{textContent:d.head})]:[]),d.text)),...(k.length>12?[el('p',{textContent:`and ${k.length-12} more`})]:[]));},120);}
$('eX').oninput=$('eZ').onchange=preview;
$('new').onclick=()=>edit(null);$('eBack').onclick=()=>$('ed').close();
const dirty=()=>$('eT').value.trim()!==(form?.t||'')||$('eX').value.trim()!==(form?.x||'').trim();
$('ed').addEventListener('cancel',e=>{if(dirty()&&!confirm('Close without saving this note?'))e.preventDefault();});
$('eF').onsubmit=async e=>{
  e.preventDefault();const x=$('eX').value.trim(),b=$('eS');if(!x)return;b.disabled=true;$('eM').classList.remove('bad');$('eM').textContent='Saving…';
  const z=$('eZ').value,first=splitCards(x,z)[0],same=form&&form.x===x&&form.z===z;
  const n={...(form||{i:Date.now().toString(36)+Math.random().toString(36).slice(2,6),p:false}),t:$('eT').value.trim()||(first.head||first.text).split(/\s+/).slice(0,7).join(' ').slice(0,80),x,c:picked(),z,k:same?form.k:[],cards:null};
  if(form){clearTimeout(late[form.i]);delete late[form.i];}
  try{await save(n);N=N.filter(m=>m.i!==n.i);N.push(n);$('ed').close();drawAll();if(!form||open)show(n,same?at:0);}
  catch(err){$('eM').textContent='Not saved. '+why(err);$('eM').classList.add('bad');}
  b.disabled=false;
};
$('eDel').onclick=async()=>{
  if(!confirm(`Delete “${form.t}”? This cannot be undone.`))return;const n=form;clearTimeout(late[n.i]);delete late[n.i];
  try{await(lines[n.i]||Promise.resolve()).catch(()=>{});for(const id of old[n.i]||[])await db.deleteDocument(CONFIG.db,CONFIG.notes,id).catch(e=>{if(e.code!==404)throw e;});N=N.filter(m=>m.i!==n.i);$('ed').close();closeNote();}
  catch(e){$('eM').textContent='Not deleted. '+why(e);$('eM').classList.add('bad');}
};

/* ---------- one note, card by card ---------- */
function show(n,i=0){stop();open=n;at=Math.min(i,cardsOf(n).length-1);$('all').hidden=true;$('one').hidden=false;$('oT').textContent=n.t;fillVoices();drawCard();scrollTo(0,0);$('big').focus({preventScroll:true});}
function closeNote(){stop();open=null;$('one').hidden=true;$('all').hidden=false;drawAll();}
const cue=t=>t.replace(/([\p{L}\p{N}])([\p{L}\p{M}\p{N}'’]*)/gu,(m,a,b)=>a+'·'.repeat([...b].length)); // first letters only
function drawCard(){
  const k=cardsOf(open),c=k[at];$('big').className='big c-'+tint(open,at);$('bH').textContent=c.head;$('bH').hidden=!c.head;
  $('bT').className=hide?'hid':'';$('bT').replaceChildren(...c.text.split('\n').map(l=>el('p',{dir:'auto'},...sentences(l).flatMap((s,i)=>[i?' ':'',el('span',{textContent:hide?cue(s):s})]))));
  $('bN').textContent=`Card ${at+1} of ${k.length}`;$('bPrev').disabled=!at;$('bNext').disabled=at===k.length-1;$('bHide').ariaPressed=String(hide);$('bKnow').ariaPressed=String(open.k.includes(at));
  $('bKnow').textContent=open.k.includes(at)?'I know this ✓':'I know this';
  $('strip').replaceChildren(...k.map((d,i)=>el('button',{className:'c-'+tint(open,i)+(open.k.includes(i)?' known':''),ariaLabel:`Card ${i+1}${open.k.includes(i)?', known':''}`,ariaCurrent:String(i===at),textContent:open.k.includes(i)?'✓':i+1,onclick:()=>move(i)})));
}
function move(i){if(i<0||i>=cardsOf(open).length)return;const going=talk;stop();at=i;drawCard();if(going)speak();}
$('oBack').onclick=closeNote;$('oEdit').onclick=()=>edit(open);$('bPrev').onclick=()=>move(at-1);$('bNext').onclick=()=>move(at+1);
$('bHide').onclick=()=>{hide=!hide;const going=talk;stop();drawCard();if(going)speak();};
$('bKnow').onclick=()=>{open.k=open.k.includes(at)?open.k.filter(i=>i!==at):[...open.k,at];drawCard();saveSoon(open);};
$('one').onkeydown=e=>{if(e.target.matches('select,input'))return;const d={ArrowRight:1,ArrowLeft:-1}[e.key];if(d){e.preventDefault();move(at+(document.documentElement.dir==='rtl'?-d:d));}else if(e.key==='Escape')closeNote();};

/* ---------- speak ---------- */
const synth=window.speechSynthesis;let talk=0,turn=0,gap,voices=[];
const SCRIPTS=[[/[\u0600-\u06ff]/,'ar'],[/[\u0d00-\u0d7f]/,'ml'],[/[\u0900-\u097f]/,'hi'],[/[\u0b80-\u0bff]/,'ta'],[/[\u0c00-\u0c7f]/,'te'],[/[\u0980-\u09ff]/,'bn'],[/[\u3040-\u30ff]/,'ja'],[/[\u4e00-\u9fff]/,'zh'],[/[\uac00-\ud7af]/,'ko'],[/[\u0400-\u04ff]/,'ru']];
const own=/^(fr|de|es|it|pt|nl|tr|id|ms|fil|pl|sv|sw)/.exec(navigator.language||'')?.[1]; // Latin letters: English, unless the browser itself uses another of these
const langOf=t=>SCRIPTS.find(([r])=>r.test(t))?.[1]||own||'en',langNow=()=>langOf(open.x);
const fits=(v,l)=>v.lang.toLowerCase().replace('_','-').split('-')[0]===l;
function fillVoices(){
  if(!synth){$('bSpeak').hidden=$('vs').hidden=true;$('vN').textContent='This browser cannot read aloud. Try Chrome, Edge or Safari.';return;}
  voices=synth.getVoices();if(!open)return;const l=langNow(),v=voices.filter(v=>fits(v,l)).sort((a,b)=>b.localService-a.localService||a.name.localeCompare(b.name)),was=pref('voice.'+l);
  $('voice').replaceChildren(...v.map(x=>el('option',{value:x.voiceURI,textContent:x.name.replace(/^(Microsoft|Google) /,'')})));$('voiceL').hidden=v.length<2;if(v.some(x=>x.voiceURI===was))$('voice').value=was;
  const nm=(()=>{try{return new Intl.DisplayNames(['en'],{type:'language'}).of(l);}catch(_){return l;}})();
  $('vN').textContent=voices.length&&!v.length?`This device has no ${nm} voice yet. You can add one in its speech settings.`:'';
}
if(synth){synth.addEventListener?.('voiceschanged',()=>{if(!talk)fillVoices();});synth.getVoices();}
const btn=()=>{$('bSpeak').textContent=talk?'Stop':'Speak';$('bSpeak').ariaPressed=String(!!talk);};
function stop(){clearTimeout(gap);turn++;const was=talk;talk=0;if(synth&&was)synth.cancel();document.querySelectorAll('#bT .on').forEach(s=>s.classList.remove('on'));btn();}
function speak(){
  if(!synth)return;stop();synth.cancel();const my=++turn,c=cardsOf(open)[at],spans=[...document.querySelectorAll('#bT span')],say1=c.text.split('\n').flatMap(sentences),list=[...(c.head?[[c.head,null]]:[]),...say1.map((s,i)=>[s,spans[i]])];
  talk=1;btn();let i=0;
  const step=()=>{ // one sentence at a time: browsers cut off long speech, and this lets the words light up
    if(my!==turn)return;spans.forEach(s=>s.classList.remove('on'));
    if(i>=list.length){if($('go').checked&&at<cardsOf(open).length-1)gap=setTimeout(()=>{if(my!==turn)return;at++;drawCard();speak();},700);else stop();return;}
    const[s,sp]=list[i++];sp?.classList.add('on');const u=new SpeechSynthesisUtterance(s.replace(/^[-*•–·]\s+/,'')),l=langOf(s),v=voices.find(v=>v.voiceURI===$('voice').value&&fits(v,l))||voices.find(v=>fits(v,l));
    if(v)u.voice=v;u.lang=v?.lang||l;u.rate=+$('rate').value;u.onend=step;
    u.onerror=e=>{if(my!==turn||/interrupted|canceled/.test(e.error))return;stop();say('This card could not be read aloud. Try another voice.');};keep=u;synth.speak(u);
  };step();
}
let keep; // Chrome forgets to call onend if nothing holds on to the utterance
$('bSpeak').onclick=()=>talk?stop():speak();
$('rate').value=pref('rate')||'0.9';if(!$('rate').value)$('rate').value='0.9';
$('rate').onchange=()=>{pref('rate',$('rate').value);if(talk)speak();};$('voice').onchange=()=>{pref('voice.'+langNow(),$('voice').value);if(talk)speak();};
addEventListener('pagehide',()=>{stop();flush();});document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();});
addEventListener('beforeunload',e=>{if(Object.keys(late).length||$('ed').open&&dirty()){flush();e.preventDefault();}});
boot(async()=>{await pull();drawAll();});
