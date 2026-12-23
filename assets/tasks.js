/* Daily tasks and notes. Every record is readable and writable only by its owner. */
let T=iso(new Date()),day=T,ts=[],notes={},noteT=null,noteFor=null;
const mine=()=>[Permission.read(Role.user(me.$id)),Permission.update(Role.user(me.$id)),Permission.delete(Role.user(me.$id))];
const on=(x,d)=>x.repeat?d>=x.date&&(x.repeat==='day'||diff(x.date,d)%7===0):x.date===d;
const late=(x,d)=>!x.repeat&&d===T&&x.date<T&&(!x.done.length||x.done.includes(T));
const isDone=(x,d)=>x.repeat?x.done.includes(d):x.done.length>0;
const forDay=d=>ts.filter(x=>on(x,d)||late(x,d));
function draw(){
  $('dayT').textContent=(day===T?'Today, ':'')+D(day).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'});$('toToday').hidden=day===T;
  const s=plus(day,-D(day).getDay()),w=$('week');w.replaceChildren(el('button',{textContent:'‹',ariaLabel:'Previous week',onclick:()=>go(plus(day,-7))}));
  for(let i=0;i<7;i++){const d=plus(s,i),open=forDay(d).filter(x=>!isDone(x,d)).length;w.append(el('button',{className:d===T?'today':'',ariaPressed:String(d===day),onclick:()=>go(d)},el('span',{textContent:D(d).toLocaleDateString('en-GB',{weekday:'short'})}),el('b',{textContent:D(d).getDate()}),el('small',{textContent:open?open+' to do':''})));}
  w.append(el('button',{textContent:'›',ariaLabel:'Next week',onclick:()=>go(plus(day,7))}));
  const l=forDay(day).sort((a,b)=>isDone(a,day)-isDone(b,day)||a.$createdAt.localeCompare(b.$createdAt));
  $('tl').replaceChildren(...(l.length?l.map(x=>{const dn=isDone(x,day);
    return el('div',{className:'task'+(dn?' done':'')},el('input',{type:'checkbox',id:'t'+x.$id,checked:dn,onchange:()=>tick(x,!dn)}),el('label',{htmlFor:'t'+x.$id},x.text,...(late(x,day)?[el('br'),el('small',{className:'late',textContent:'From '+showDate(x.date)})]:x.repeat?[el('br'),el('small',{textContent:x.repeat==='day'?'Every day':'Every week'})]:[])),el('button',{textContent:'Delete',ariaLabel:'Delete '+x.text,onclick:()=>drop(x)}));}):[el('p',{textContent:'No tasks for this day. Add one above.'})]));
}
function go(d){flush();day=d;$('dn').value=notes[day]||'';$('nS').textContent='';draw();}
async function tick(x,v){
  const old=x.done,d=day;x.done=x.repeat?(v?[...old,d]:old.filter(k=>k!==d)).filter(k=>k>plus(T,-400)):v?[d]:[];draw();
  try{await db.updateDocument(CONFIG.db,CONFIG.tasks,x.$id,{done:x.done});}catch(e){x.done=old;draw();say(why(e));}
}
async function drop(x){
  if(!confirm(x.repeat?`Delete “${x.text}” from every day?`:`Delete “${x.text}”?`))return;
  try{await db.deleteDocument(CONFIG.db,CONFIG.tasks,x.$id);ts=ts.filter(y=>y!==x);draw();}catch(e){say(why(e));}
}
$('quick').onsubmit=async e=>{
  e.preventDefault();const x=$('qT').value.trim(),b=$('quick').querySelector('.main');if(!x)return;b.disabled=true;
  try{ts.push(await db.createDocument(CONFIG.db,CONFIG.tasks,ID.unique(),{text:x,date:day,repeat:$('qR').value,done:[]},mine()));$('qT').value='';$('qR').value='';draw();}catch(err){say(why(err));}
  b.disabled=false;$('qT').focus();
};
/* notes save themselves shortly after you stop typing */
const noteId=d=>`n${d.replaceAll('-','')}_${me.$id}`.slice(0,36);
$('dn').oninput=()=>{notes[day]=$('dn').value;noteFor=day;$('nS').textContent='Saving…';clearTimeout(noteT);noteT=setTimeout(flush,800);};
async function flush(){
  clearTimeout(noteT);const d=noteFor;if(!d)return;noteFor=null;const text=notes[d],id=noteId(d),tell=t=>{if(day===d)$('nS').textContent=t;};
  try{
    try{await db.updateDocument(CONFIG.db,CONFIG.notes,id,{text});}
    catch(e){if(e.code!==404||/collection|database/.test(e.type||''))throw e;await db.createDocument(CONFIG.db,CONFIG.notes,id,{date:d,text},mine());}
    if(!noteFor)tell('Saved');
  }catch(e){if(!noteFor)noteFor=d;tell('Not saved yet. '+why(e));noteT=setTimeout(flush,8000);}
}
$('dn').onblur=flush;$('toToday').onclick=()=>go(T);
addEventListener('beforeunload',e=>{if(noteFor)e.preventDefault();});
async function pull(){const[a,b]=await Promise.all([allDocs(CONFIG.tasks),allDocs(CONFIG.notes)]);ts=a.map(x=>({...x,repeat:x.repeat||'',done:x.done||[]}));const keep=noteFor&&[noteFor,notes[noteFor]];notes=Object.fromEntries(b.filter(n=>n.date!=='mem').map(n=>[n.date,n.text||'']));if(keep)notes[keep[0]]=keep[1];}
let pulled=0;
document.addEventListener('visibilitychange',async()=>{
  if(document.hidden){flush();return;}if($('app').hidden||Date.now()-pulled<30000)return;pulled=Date.now();
  const n=iso(new Date()),moved=n!==T&&day===T;T=n;if(moved)day=T;try{await pull();if(document.activeElement!==$('dn'))$('dn').value=notes[day]||'';draw();}catch(_){draw();}
});
boot(async()=>{await pull();pulled=Date.now();$('dn').value=notes[day]||'';draw();});
