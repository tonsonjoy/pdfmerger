/* Renewals. Each company is an Appwrite team: viewers read, editors change, the owner also manages people. */
const SOON=30,NEW='+ Create new type';
const LABEL={'CR (commercial registration)':'Company activity or branch','NHRA facility licence':'Facility name','NHRA professional licence':'Employee name','Employee visa':'Employee name','Work permit':'Employee name','CPR card':'Employee name','Passport':'Employee name','Insurance':'Policy name','Contract':'Contract with','Vehicle registration':'Vehicle','Other':'Name'};
let cos=[],items=[],own=[],st='all',cur=null,T=iso(new Date());
const low=s=>String(s??'').trim().toLowerCase(),co=id=>cos.find(c=>c.id===id),edits=()=>cos.filter(c=>c.editor),canEdit=i=>!!co(i.teamId)?.editor;
const types=()=>{const b=Object.keys(LABEL),x=[...own,...items.map(i=>i.type)].filter(t=>!b.includes(t));return[...b.slice(0,-1),...[...new Set(x)].sort((a,c)=>a.localeCompare(c)),'Other'];};
const left=i=>diff(T,i.end),state=i=>left(i)<0?'x':left(i)<=SOON?'s':'ok';
const when=n=>n<0?`Expired ${-n} day${n===-1?'':'s'} ago`:n===0?'Expires today':`${n} day${n===1?'':'s'} left`;
const perms=t=>[Permission.read(Role.team(t)),Permission.update(Role.team(t,'editor')),Permission.delete(Role.team(t,'editor'))];
function opts(s,a,v,all){const o=a.map(x=>Array.isArray(x)?x:[x,x]);s.replaceChildren(...(all?[el('option',{value:'',textContent:all})]:[]),...o.map(([k,t])=>el('option',{value:k,textContent:t})));s.value=v??'';if(s.selectedIndex<0)s.selectedIndex=0;}
const pairs=a=>a.map(c=>[c.id,c.name]);

/* ---------- load ---------- */
async function pull(){
  const list=(await teams.list([Query.limit(100)])).teams.filter(t=>t.$id.startsWith('co-'));
  const full=await Promise.all(list.map(async t=>{const m=(await teams.listMemberships(t.$id,[Query.limit(100)])).memberships,r=m.find(x=>x.userId===me.$id)?.roles||[];return{id:t.$id,name:t.name,people:m,owner:r.includes('owner'),editor:r.includes('editor')};}));
  const docs=await allDocs(CONFIG.renewals);
  cos=full.sort((a,b)=>a.name.localeCompare(b.name));
  /* a viewer cannot grant editor rights, so anything without them was not added by an editor */
  items=docs.filter(d=>co(d.teamId)&&d.$permissions.includes(Permission.update(Role.team(d.teamId,'editor'))));
  own=me.prefs?.renewalTypes||[];
}
function visible(){const c=$('fCo').value,ty=$('fType').value,q=low($('fQ').value);return items.filter(i=>(!c||i.teamId===c)&&(!ty||i.type===ty)&&(!q||low(i.name+' '+(i.ref||'')).includes(q)));}
const shown=b=>b.filter(i=>st==='all'||state(i)===st||st==='due'&&state(i)!=='ok').sort((a,b)=>a.end.localeCompare(b.end));
function draw(){
  opts($('fCo'),pairs(cos),$('fCo').value,'All companies');opts($('fType'),types(),$('fType').value,'All types');
  $('first').hidden=cos.length>0;$('work').hidden=!cos.length;document.querySelectorAll('.ed').forEach(b=>b.hidden=!edits().length);$('xl').hidden=!cos.length;
  const base=visible();
  $('status').replaceChildren(...[['x','Expired'],['s','Renew soon (30 days or less)'],['ok','Up to date'],['all','All items']].map(([k,l])=>el('button',{className:k,ariaPressed:String(st===k),onclick(){st=k;draw();}},el('b',{textContent:base.filter(i=>k==='all'||state(i)===k).length}),el('span',{textContent:l}))));
  const rows=shown(base);
  if(!rows.length){$('list').replaceChildren(el('p',{className:'empty',textContent:items.length?'Nothing matches. Change the filters above.':edits().length?'No renewals yet. Use Add renewal, or bring in a list with Excel.':'No renewals have been added yet.'}));return;}
  const tb=el('tbody');for(const i of rows){const n=left(i),len=Math.max(1,diff(i.start,i.end)),bar=el('i'),ed=canEdit(i);bar.style.width=Math.min(100,Math.max(0,(len-n)/len*100))+'%';
    tb.append(el('tr',{className:state(i)},el('td',{},el('strong',{textContent:i.name}),el('small',{textContent:i.type+(i.ref?', '+i.ref:'')})),el('td',{'data-l':'Company'},co(i.teamId).name),el('td',{className:'num','data-l':'Start'},showDate(i.start)),el('td',{className:'num','data-l':'End'},showDate(i.end)),el('td',{className:'life'},el('span',{className:'tag',textContent:when(n)}),el('div',{className:'track'},bar)),el('td',{},el('div',{className:'rowacts'},...(ed?[el('button',{textContent:'Renew',ariaLabel:'Renew '+i.name,onclick:()=>edit(i,true)})]:[]),el('button',{textContent:ed?'Edit':'View',ariaLabel:(ed?'Edit ':'View ')+i.name,onclick:()=>edit(i)})))));}
  $('list').replaceChildren(el('table',{},el('thead',{},el('tr',{},...['Item','Company','Start','End','Time left',''].map(t=>el('th',{textContent:t})))),tb));
}
$('fCo').onchange=$('fType').onchange=$('fQ').oninput=draw;

/* ---------- pop-up when the tool opens ---------- */
function popup(){
  const d=items.filter(i=>state(i)!=='ok').sort((a,b)=>a.end.localeCompare(b.end));if(!d.length)return;
  const x=d.filter(i=>left(i)<0).length,s=d.length-x;$('puT').textContent=[x?`${x} expired`:'',s?`${s} to renew within ${SOON} days`:''].filter(Boolean).join(', ');
  $('puL').replaceChildren(...d.map(i=>el('li',{className:state(i)},el('div',{},el('strong',{textContent:i.name}),el('small',{textContent:i.type+', '+co(i.teamId).name})),el('span',{className:'tag',textContent:when(left(i))}))));$('pu').showModal();
}
$('puX').onclick=()=>$('pu').close();$('puV').onclick=()=>{$('pu').close();$('fCo').value=$('fType').value=$('fQ').value='';st='due';draw();};

/* ---------- add, edit, renew ---------- */
const lab=()=>{$('nameL').textContent=LABEL[$('iType').value]||'Name';};
function nextEnd(i){ // same length again: whole years and months when it was one
  const s=plus(i.end,1),a=D(i.start),b=D(plus(i.end,1)),m=(b.getFullYear()-a.getFullYear())*12+b.getMonth()-a.getMonth(),same=D(i.end),m2=(same.getFullYear()-a.getFullYear())*12+same.getMonth()-a.getMonth();
  const add=(x,k)=>{const d=D(x),y=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+k);d.setDate(Math.min(y,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));return iso(d);};
  if(b.getDate()===a.getDate()&&m>0)return plus(add(s,m),-1);
  if(same.getDate()===a.getDate()&&m2>0)return add(i.end,m2);
  return plus(i.end,Math.max(1,diff(i.start,i.end)));
}
let prevType='';
function edit(i,again){
  cur=i||null;const ed=!i||canEdit(i);$('dT').textContent=again?'Renew '+i.name:!i?'Add renewal':ed?'Edit renewal':i.name;$('iErr').textContent='';$('iDel').hidden=!i||again||!ed;
  const list=ed?edits():cos;opts($('iCo'),pairs(list),i?.teamId||(co($('fCo').value)?.editor?$('fCo').value:list[0].id));
  const ty=i?.type||$('fType').value||types()[0];opts($('iType'),ed?[...types(),NEW]:types(),ty);prevType=$('iType').value;
  $('iName').value=i?.name||'';$('iRef').value=i?.ref||'';$('iWho').value=i?.who||'';$('iS').value=again?plus(i.end,1):i?.start||T;$('iE').value=again?nextEnd(i):i?.end||plus(T,364);$('iC').value=i?.cost??'';$('iN').value=i?.notes||'';lab();
  for(const e of $('form').elements)if(e.id!=='iX')e.disabled=!ed;$('form').querySelector('.main').hidden=!ed;$('iX').textContent=ed?'Cancel':'Close';$('dlg').showModal();
}
$('iType').onchange=()=>{if($('iType').value===NEW){$('iType').value=prevType;newType(true);}else{prevType=$('iType').value;lab();}};
$('form').onsubmit=async e=>{
  e.preventDefault();const b=$('form').querySelector('.main'),v={teamId:$('iCo').value,type:$('iType').value,name:$('iName').value.trim(),ref:$('iRef').value.trim(),who:$('iWho').value.trim(),start:$('iS').value,end:$('iE').value,cost:$('iC').value===''?null:+$('iC').value,notes:$('iN').value.trim()};
  if(!v.name){$('iErr').textContent='Enter a name.';return;}if(v.end<=v.start){$('iErr').textContent='The end date must be after the start date.';return;}
  b.disabled=true;try{await save(v,cur);$('dlg').close();draw();say(cur?'Saved.':'Added.');}catch(x){$('iErr').textContent=why(x);}b.disabled=false;
};
async function save(v,old){
  if(old){const r=await db.updateDocument(CONFIG.db,CONFIG.renewals,old.$id,v,old.teamId!==v.teamId?perms(v.teamId):undefined);items[items.indexOf(old)]=r;}
  else items.push(await db.createDocument(CONFIG.db,CONFIG.renewals,ID.unique(),v,perms(v.teamId)));
}
$('iX').onclick=()=>$('dlg').close();$('addItem').onclick=()=>edit();
$('iDel').onclick=async()=>{if(!confirm(`Delete “${cur.name}”? This cannot be undone.`))return;try{await db.deleteDocument(CONFIG.db,CONFIG.renewals,cur.$id);items=items.filter(x=>x!==cur);$('dlg').close();draw();say('Deleted.');}catch(x){$('iErr').textContent=why(x);}};

/* ---------- own types ---------- */
let toForm=false;function newType(f){toForm=f;$('tyN').value='';$('tyE').textContent='';$('tyD').showModal();}
$('addTy').onclick=()=>newType(false);$('tyX').onclick=()=>$('tyD').close();
$('tyF').onsubmit=async e=>{
  e.preventDefault();const n=$('tyN').value.trim();if(!n||n===NEW){$('tyE').textContent='Enter a type name.';return;}if(types().some(t=>low(t)===low(n))){$('tyE').textContent='That type is already in the list.';return;}
  try{const p=await account.getPrefs();me=await account.updatePrefs({...p,renewalTypes:[...(p.renewalTypes||[]),n]});own=me.prefs.renewalTypes;}catch(x){$('tyE').textContent=why(x);return;}
  $('tyD').close();draw();if(toForm){opts($('iType'),[...types(),NEW],n);prevType=n;lab();$('iName').focus();}else say(`“${n}” added. Choose it when you add a renewal.`);
};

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
$('coDel').onclick=()=>{const c=co($('coS').value),n=items.filter(i=>i.teamId===c.id).length;if(n){coMsg(`${c.name} still has ${n} renewal${n===1?'':'s'}. Delete or move them first.`,true);return;}if(confirm(`Delete ${c.name}? Everyone loses access to it.`))act(()=>teams.delete(c.id),`${c.name} was deleted.`);};
$('inF').onsubmit=async e=>{
  e.preventDefault();const ids=[...$('inC').querySelectorAll(':checked')].map(x=>x.value),em=$('inE').value.trim(),nm=$('inN').value.trim(),b=$('inF').querySelector('.main');if(!ids.length){coMsg('Choose at least one company.',true);return;}
  b.disabled=true;coMsg('Sending…');const bad=[];
  for(const id of ids)try{await teams.createMembership(id,[$('inR').value],em,undefined,undefined,location.origin+location.pathname,nm);}catch(x){bad.push(`${co(id).name}: ${why(x)}`);}
  try{await pull();}catch(_){}people($('coS').value);draw();if(bad.length)coMsg(bad.join(' '),true);else{coMsg(`Invitation sent to ${em}. They need to open the link in ${ids.length>1?'each email':'the email'}.`);$('inE').value=$('inN').value='';}b.disabled=false;
};

/* ---------- Excel ---------- */
const COL=['Company','Type','Name','Reference number','Person responsible','Start date','End date','Renewal cost (BD)','Notes'];
let X=null;const excel=()=>X||(X=new Promise((ok,no)=>{const s=el('script',{src:'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',onload:()=>ok(window.XLSX),onerror:()=>{X=null;no({});}});document.head.append(s);}));
const xlSay=(t,bad)=>{$('xlMsg').textContent=t||'';$('xlMsg').classList.toggle('bad',!!bad);};
$('xl').onclick=()=>{$('xlP').hidden=true;xlSay('');$('xlD').showModal();};$('xlX').onclick=()=>$('xlD').close();
const serial=s=>Math.round((Date.UTC(...s.split('-').map((v,i)=>i===1?v-1:+v))-Date.UTC(1899,11,30))/DAY);
async function sheet(rows,file){
  try{const L=await excel(),ws=L.utils.aoa_to_sheet([COL,...rows]);ws['!cols']=[26,28,28,18,20,13,13,18,36].map(wch=>({wch}));
    for(let r=1;r<=rows.length;r++)for(const c of['F','G']){const k=ws[c+(r+1)];if(k&&k.t==='n')k.z='dd/mm/yyyy';}
    const wb=L.utils.book_new();L.utils.book_append_sheet(wb,ws,'Renewals');L.utils.book_append_sheet(wb,L.utils.aoa_to_sheet([['How to fill in'],['Company, Type, Name, Start date and End date are needed on every row.'],['Write dates as day/month/year, for example 31/12/2027.'],['A row with the same company, type, name and reference number updates the existing renewal.'],[''],['Types you can use (you can also write a new one)'],...types().map(t=>[t])]),'Help');L.writeFile(wb,file);xlSay('Downloaded.');
  }catch(x){xlSay(why(x),true);}
}
const row=i=>[co(i.teamId).name,i.type,i.name,i.ref||'',i.who||'',serial(i.start),serial(i.end),i.cost??'',i.notes||''];
$('xlE').onclick=()=>sheet(shown(visible()).map(row),`renewals-${T}.xlsx`);
$('xlM').onclick=()=>sheet([],'renewals-template.xlsx');
function readDate(v){
  if(typeof v==='number'&&v>20000&&v<80000){const d=new Date(Date.UTC(1899,11,30)+Math.floor(v)*DAY);return`${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}-${String(d.getUTCDate()).padStart(2,'0')}`;}
  const s=String(v??'').trim();let m=s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/),y,o,d;if(m)[,y,o,d]=m;
  else if((m=s.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4})$/)))[,d,o,y]=m;
  else if((m=s.match(/^(\d{1,2})[-/. ]([a-z]{3})[a-z]*[-/. ,]+(\d{4})$/i))){[,d,o,y]=m;o='janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(o.toLowerCase())/3+1;}else return null;
  const r=new Date(+y,o-1,+d);return r.getMonth()===o-1&&r.getDate()===+d&&+y>1950&&+y<2101?iso(r):null;
}
$('xlI').onclick=()=>$('xlF').click();let plan=null;
$('xlF').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;$('xlP').hidden=true;xlSay('Reading…');
  let rows;try{const L=await excel(),wb=L.read(await f.arrayBuffer(),{raw:true});rows=L.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:true,defval:'',blankrows:true});}catch(x){console.error(x);xlSay('That file could not be read. Use the template, saved as Excel or CSV.',true);return;}
  const hi=rows.findIndex(r=>r.some(c=>low(c)==='company')&&r.some(c=>low(c)==='end date'));if(hi<0){xlSay('The column names were not found. Download the template and copy your list into it.',true);return;}
  const at=COL.map(c=>rows[hi].findIndex(h=>low(h)===low(c))),need=[0,1,2,5,6].filter(k=>at[k]<0);if(need.length){xlSay('Missing column: '+need.map(k=>COL[k]).join(', ')+'.',true);return;}
  const bad=[],good=[],fresh=new Map(),keys=new Set(),key=(c,t,n,r)=>[c,t,n,r].map(low).join('|');let same=0,upd=0;
  rows.slice(hi+1).forEach((r,k)=>{
    const g=j=>at[j]<0?'':r[at[j]],t=(j,n)=>String(g(j)).trim().slice(0,n),line=`Row ${hi+k+2}: `;if(!r.some(c=>String(c).trim()))return;
    const v={type:t(1,60),name:t(2,120),ref:t(3,60),who:t(4,80),notes:t(8,1000)},cn=t(0,100),s=readDate(g(5)),en=readDate(g(6)),raw=String(g(7)).replace(/[, ]/g,'');
    v.type=types().find(x=>low(x)===low(v.type))||v.type;
    if(!cn||!v.type||!v.name){bad.push(line+'company, type and name are needed.');return;}if(!s||!en){bad.push(line+`the ${s?'end':'start'} date is missing or not a real date.`);return;}if(en<=s){bad.push(line+'the end date must be after the start date.');return;}
    if(raw&&!(+raw>=0)){bad.push(line+'the cost is not a number.');return;}v.cost=raw===''?null:+raw;v.start=s;v.end=en;
    const c=cos.find(x=>low(x.name)===low(cn));if(c&&!c.editor){bad.push(line+`you can only view ${c.name}.`);return;}if(!c&&!fresh.has(low(cn)))fresh.set(low(cn),cn);
    const id=key(cn,v.type,v.name,v.ref);if(keys.has(id)){bad.push(line+'the same item is already in this file.');return;}keys.add(id);
    const old=c&&items.find(i=>i.teamId===c.id&&key(cn,i.type,i.name,i.ref)===id);
    if(old&&['start','end','cost'].every(p=>(old[p]??null)===v[p])&&['who','notes'].every(p=>(old[p]||'')===v[p])){same++;return;}if(old)upd++;good.push({v,cn,old,line});
  });
  plan={good,fresh};xlSay('');$('xlP').hidden=false;
  $('xlS').textContent=[`${good.length-upd} new`,`${upd} to update`,`${same} already the same`,bad.length?`${bad.length} with a problem (these are skipped)`:''].filter(Boolean).join(', ')+'.'+(fresh.size?` New companies will be created: ${[...fresh.values()].join(', ')}.`:'');
  $('xlErr').replaceChildren(...bad.map(b=>el('li',{textContent:b})));$('xlGo').hidden=!good.length;$('xlGo').disabled=false;$('xlGo').textContent=`Import ${good.length} row${good.length===1?'':'s'}`;
};
$('xlGo').onclick=async()=>{
  const{good,fresh}=plan;$('xlGo').disabled=true;const fail=[];let n=0;
  try{for(const name of fresh.values())if(!cos.some(c=>low(c.name)===low(name)))await makeCo(name);if(fresh.size)await pull();}catch(x){xlSay('Nothing was imported. '+why(x),true);$('xlGo').disabled=false;return;}
  for(const g of good){xlSay(`Importing ${++n} of ${good.length}…`);const v={...g.v,teamId:cos.find(c=>low(c.name)===low(g.cn)).id},old=g.old&&items.find(i=>i.$id===g.old.$id);
    try{await save(v,old);}catch(x){if(x.code===429){await new Promise(r=>setTimeout(r,20000));try{await save(v,old);continue;}catch(y){x=y;}}fail.push(g.line+why(x));}}
  draw();$('xlErr').replaceChildren(...fail.map(b=>el('li',{textContent:b})));$('xlS').textContent='';$('xlGo').hidden=true;xlSay(`${good.length-fail.length} imported.${fail.length?` ${fail.length} could not be saved.`:''}`,!!fail.length);
};

let pulled=0;
document.addEventListener('visibilitychange',async()=>{T=iso(new Date());if(document.hidden||$('app').hidden||document.querySelector('dialog[open]')||Date.now()-pulled<30000)return;pulled=Date.now();try{await pull();}catch(_){}draw();});
boot(async()=>{await pull();pulled=Date.now();draw();setTimeout(popup);});
