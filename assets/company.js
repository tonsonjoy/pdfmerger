/* Shared by Renewals and Stock: companies, the people in them, and reading Excel files.
   Each company is an Appwrite team: viewers read, editors change, the owner also manages people.
   Each tool brings its own pull() and draw(). */
let cos=[];
const low=s=>String(s??'').trim().toLowerCase(),co=id=>cos.find(c=>c.id===id),edits=()=>cos.filter(c=>c.editor),canEdit=i=>!!co(i.teamId)?.editor;
const perms=t=>[Permission.read(Role.team(t)),Permission.update(Role.team(t,'editor')),Permission.delete(Role.team(t,'editor'))];
function opts(s,a,v,all){const o=a.map(x=>Array.isArray(x)?x:[x,x]);s.replaceChildren(...(all?[el('option',{value:'',textContent:all})]:[]),...o.map(([k,t])=>el('option',{value:k,textContent:t})));s.value=v??'';if(s.selectedIndex<0)s.selectedIndex=0;}
const pairs=a=>a.map(c=>[c.id,c.name]);
async function loadCos(){
  const list=(await teams.list([Query.limit(100)])).teams.filter(t=>t.$id.startsWith('co-'));
  const full=await Promise.all(list.map(async t=>{const m=(await teams.listMemberships(t.$id,[Query.limit(100)])).memberships,r=m.find(x=>x.userId===me.$id)?.roles||[];return{id:t.$id,name:t.name,people:m,owner:r.includes('owner'),editor:r.includes('editor')};}));
  return full.sort((a,b)=>a.name.localeCompare(b.name));
}
/* a viewer cannot grant editor rights, so anything without them was not added by an editor */
const byEditor=d=>co(d.teamId)&&d.$permissions.includes(Permission.update(Role.team(d.teamId,'editor')));
/* what still belongs to a company, counted fresh in both tools, so deleting it cannot strand anything */
async function inUse(id){
  const count=async col=>{try{return(await allDocs(col)).filter(d=>d.teamId===id&&byEditor(d)).length;}catch(x){if(/collection_not_found/.test(x.type||''))return 0;throw x;}};
  const[renewals,stock]=await Promise.all([count(CONFIG.renewals),count(CONFIG.stock)]);return{renewals,stock};
}

/* ---------- companies and people ---------- */
const coMsg=(t,bad)=>{$('coE').textContent=t||'';$('coE').classList.toggle('bad',!!bad);};
function people(id){
  $('coV').hidden=!cos.length;if(cos.length)opts($('coS'),pairs(cos),id||$('coS').value);const c=co($('coS').value);$('coA').hidden=!c?.owner;
  $('coM').replaceChildren(...(c?.people||[]).map(m=>{const o=m.roles.includes('owner'),self=m.userId===me.$id,ro=m.roles.includes('editor')?'editor':'viewer',nm=m.userName||m.userEmail||'Member';
    const s=el('select',{ariaLabel:'Access for '+nm});opts(s,[['viewer','Can view only'],['editor','Editor']],ro);s.onchange=()=>act(()=>teams.updateMembership(c.id,m.$id,[s.value]),`${nm} ${s.value==='editor'?'can now edit':'can now only view'} ${c.name}.`,c.id);
    return el('div',{className:'mem'},el('div',{},nm+(self?' (you)':''),el('small',{textContent:(m.userEmail||'')+(m.confirm?'':' Invitation not accepted yet')})),...(o||!c.owner?[el('span',{textContent:o?'Owner':ro==='editor'?'Editor':'Can view only'})]:[s,el('button',{textContent:'Remove',ariaLabel:'Remove '+nm,onclick(){if(confirm(`Remove ${nm} from ${c.name}?`))act(()=>teams.deleteMembership(c.id,m.$id),`${nm} was removed.`,c.id);}})]));}));
  const mineCos=cos.filter(x=>x.owner);$('inF').hidden=!mineCos.length;
  $('inC').replaceChildren(...mineCos.map(x=>el('label',{},el('input',{type:'checkbox',value:x.id,checked:x===c}),x.name)));
}
async function act(run,ok,id){coMsg('Saving…');try{await run();await pull();people(id);draw();coMsg(ok);}catch(x){people(id);coMsg(why(x),true);}}
function manage(){coMsg('');$('coN').value='';people(co($('fCo').value)?.id);$('coD').showModal();}
$('mng').onclick=$('firstB').onclick=manage;$('coX').onclick=()=>$('coD').close();$('coS').onchange=()=>{coMsg('');people();};
const makeCo=async n=>{const id='co-'+ID.unique();await teams.create(id,n,['owner','editor']);return id;};
$('coF').onsubmit=async e=>{e.preventDefault();const n=$('coN').value.trim(),b=$('coF').querySelector('.main');if(!n)return;if(cos.some(c=>low(c.name)===low(n))){coMsg('That company is already in the list.',true);return;}let id;b.disabled=true;await act(async()=>{id=await makeCo(n);},`${n} was added.`);if(id){$('coN').value='';people(id);}b.disabled=false;};
$('coR').onclick=()=>{const c=co($('coS').value),n=prompt('New company name',c.name)?.trim();if(!n||n===c.name)return;if(cos.some(x=>x!==c&&low(x.name)===low(n))){coMsg('That company is already in the list.',true);return;}act(()=>teams.updateName(c.id,n),'Company renamed.',c.id);};
$('coDel').onclick=async()=>{const c=co($('coS').value);coMsg('Please wait…');let n;try{n=await inUse(c.id);}catch(x){coMsg(why(x),true);return;}coMsg('');
  if(n.renewals){coMsg(`${c.name} still has ${n.renewals} renewal${n.renewals===1?'':'s'}. Delete or move them first.`,true);return;}
  if(n.stock){coMsg(`${c.name} still has ${n.stock} stock item${n.stock===1?'':'s'}. Delete them first.`,true);return;}
  if(confirm(`Delete ${c.name}? Everyone loses access to it.`))act(()=>teams.delete(c.id),`${c.name} was deleted.`);};
$('inF').onsubmit=async e=>{
  e.preventDefault();const ids=[...$('inC').querySelectorAll(':checked')].map(x=>x.value),em=$('inE').value.trim(),nm=$('inN').value.trim(),b=$('inF').querySelector('.main');if(!ids.length){coMsg('Choose at least one company.',true);return;}
  b.disabled=true;coMsg('Sending…');const bad=[];
  for(const id of ids)try{await teams.createMembership(id,[$('inR').value],em,undefined,undefined,location.origin+location.pathname,nm);}catch(x){bad.push(`${co(id).name}: ${why(x)}`);}
  try{await pull();}catch(_){}people($('coS').value);draw();if(bad.length)coMsg(bad.join(' '),true);else{coMsg(`Invitation sent to ${em}. They need to open the link in ${ids.length>1?'each email':'the email'}.`);$('inE').value=$('inN').value='';}b.disabled=false;
};

/* ---------- Excel ---------- */
let X=null;const excel=()=>X||(X=new Promise((ok,no)=>{const s=el('script',{src:'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',onload:()=>ok(window.XLSX),onerror:()=>{X=null;no({});}});document.head.append(s);}));
const xlSay=(t,bad)=>{$('xlMsg').textContent=t||'';$('xlMsg').classList.toggle('bad',!!bad);};
$('xl').onclick=()=>{$('xlP').hidden=true;xlSay('');$('xlD').showModal();};$('xlX').onclick=()=>$('xlD').close();
const serial=s=>Math.round((Date.UTC(...s.split('-').map((v,i)=>i===1?v-1:+v))-Date.UTC(1899,11,30))/DAY);
function readDate(v){
  if(typeof v==='number'&&v>20000&&v<80000){const d=new Date(Date.UTC(1899,11,30)+Math.floor(v)*DAY);return`${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}-${String(d.getUTCDate()).padStart(2,'0')}`;}
  const s=String(v??'').trim();let m=s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/),y,o,d;if(m)[,y,o,d]=m;
  else if((m=s.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4})$/)))[,d,o,y]=m;
  else if((m=s.match(/^(\d{1,2})[-/. ]([a-z]{3})[a-z]*[-/. ,]+(\d{4})$/i))){[,d,o,y]=m;o='janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(o.toLowerCase())/3+1;}else return null;
  const r=new Date(+y,o-1,+d);return r.getMonth()===o-1&&r.getDate()===+d&&+y>1950&&+y<2101?iso(r):null;
}
