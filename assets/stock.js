/* Stock. An item holds no quantity of its own: every change is a movement, and what is left is
   worked out from them. Two people can add movements at once without undoing each other's.
   Value uses weighted average cost. Companies, people and reading Excel are in company.js. */
const NEAR=60,MAIN='Main store',ANY='',NODATE='none';
const UNITS=['pcs','box','pack','bottle','vial','tube','pair','roll','set','kg','litre'],WHY=['Used','Sold','Damaged or expired','Returned to supplier','Other'];
let items=[],moves=[],S={},st='all',cur=null,T=iso(new Date());
const R=n=>Math.round(n*1000)/1000,qty=n=>R(n).toLocaleString('en-GB',{maximumFractionDigits:3}),bd=n=>n.toLocaleString('en-GB',{minimumFractionDigits:3,maximumFractionDigits:3});
const withUnit=(n,i)=>qty(n)+(i.unit?' '+i.unit:'');

/* ---------- load ---------- */
async function every(col){ // the movement list grows, so read it in large pages until an empty one
  const out=[];let after=null;
  for(;;){const r=await db.listDocuments(CONFIG.db,col,[Query.limit(1000),...(after?[Query.cursorAfter(after)]:[])]);if(!r.documents.length)return out;out.push(...r.documents);after=r.documents.at(-1).$id;}
}
async function pull(){
  const[full,a,b]=await Promise.all([loadCos(),every(CONFIG.stock),every(CONFIG.moves)]);cos=full;
  items=a.filter(byEditor);const at=new Map(items.map(i=>[i.$id,i.teamId]));moves=b.filter(m=>byEditor(m)&&at.get(m.itemId)===m.teamId);
}

/* ---------- what is left: S[itemId]={qty,cost,locs:{name:[{exp,q}]}} ---------- */
const tidy=l=>{for(let k=l.length;k--;)if(!l[k].q)l.splice(k,1);};
function put(l,exp,q){
  const owed=l.find(x=>x.q<0);if(owed&&q>0){const u=Math.min(q,-owed.q);owed.q=R(owed.q+u);q=R(q-u);} // stock that went out before it was booked in
  if(q){const x=l.find(x=>x.exp===exp&&x.q>0);if(x)x.q=R(x.q+q);else l.push({exp,q});}tidy(l);
}
function take(l,q,exp,day){ // the chosen batch, then nearest expiry, then undated, then already expired
  const rank=x=>(exp&&x.exp===(exp===NODATE?'':exp)?'0':!x.exp?'2':x.exp<day?'3':'1')+x.exp,got=[];
  for(const x of l.filter(x=>x.q>0).sort((a,b)=>rank(a)<rank(b)?-1:1)){if(q<=0)break;const u=Math.min(q,x.q);x.q=R(x.q-u);q=R(q-u);got.push([x.exp,u]);}
  if(q>0){const o=l.find(x=>x.q<0);if(o)o.q=R(o.q-q);else l.push({exp:'',q:-q});got.push(['',q]);}tidy(l);return got;
}
const locOf=(s,n)=>{const k=Object.keys(s.locs).find(x=>low(x)===low(n))||n;return s.locs[k]||(s.locs[k]=[]);};
function work(){
  S={};for(const i of items)S[i.$id]={qty:0,cost:null,locs:{}};
  const order=(a,b)=>a.date.localeCompare(b.date)||a.$createdAt.localeCompare(b.$createdAt)||a.$id.localeCompare(b.$id);
  for(const m of moves.sort(order)){
    const s=S[m.itemId],l=locOf(s,m.loc),n=m.qty;
    if(m.kind==='in'){const had=s.cost==null?0:Math.max(0,s.qty);if(m.cost!=null)s.cost=(had*(s.cost||0)+n*m.cost)/(had+n);put(l,m.exp||'',n);s.qty=R(s.qty+n);}
    else if(m.kind==='out'){take(l,n,m.exp,m.date);s.qty=R(s.qty-n);}
    else if(m.kind==='move'){const to=locOf(s,m.to);for(const[e,q]of take(l,n,m.exp,m.date))put(to,e,q);}
    else{if(n>0)put(l,m.exp===NODATE?'':m.exp||(l.length===1?l[0].exp:''),n);else if(n<0)take(l,-n,m.exp,m.date);s.qty=R(s.qty+n);}
  }
}
const lots=(i,loc)=>Object.entries(S[i.$id].locs).filter(([k])=>!loc||low(k)===low(loc)).flatMap(([k,l])=>l.map(x=>({...x,loc:k})));
const sum=l=>R(l.reduce((a,x)=>a+x.q,0)),here=(i,loc)=>sum(lots(i,loc));
const level=i=>{const q=S[i.$id].qty;return q<=0?'x':i.min>0&&q<=i.min?'s':'ok';};
const dated=(i,loc)=>lots(i,loc).filter(x=>x.exp&&x.q>0).sort((a,b)=>a.exp.localeCompare(b.exp));
const soon=(i,loc)=>dated(i,loc).filter(x=>diff(T,x.exp)<=NEAR);
const spell=n=>n<0?`Expired ${-n} day${n===-1?'':'s'} ago`:n===0?'Expires today':`${n} day${n===1?'':'s'} left`;
const places=team=>{const m=new Map();for(const x of moves)if(!team||x.teamId===team)for(const n of[x.loc,x.to])if(n&&!m.has(low(n)))m.set(low(n),n);return[...m.values()].sort((a,b)=>a.localeCompare(b));};
const cats=()=>{const m=new Map();for(const i of items)if(i.category&&!m.has(low(i.category)))m.set(low(i.category),i.category);return[...m.values()].sort((a,b)=>a.localeCompare(b));};

/* ---------- the list ---------- */
const fits={x:i=>level(i)==='x',s:i=>level(i)==='s',e:i=>soon(i,$('fLoc').value).length>0,all:()=>true,due:i=>level(i)!=='ok'||soon(i).length>0};
function visible(){const c=$('fCo').value,l=$('fLoc').value,g=$('fCat').value,q=low($('fQ').value);
  return items.filter(i=>(!c||i.teamId===c)&&(!l||lots(i,l).length)&&(!g||low(i.category)===low(g))&&(!q||low(`${i.name} ${i.code||''} ${i.supplier||''}`).includes(q)));}
const shown=b=>b.filter(fits[st]).sort((a,b)=>a.name.localeCompare(b.name));
function draw(){
  work();opts($('fCo'),pairs(cos),$('fCo').value,'All companies');opts($('fLoc'),places($('fCo').value),$('fLoc').value,'All locations');opts($('fCat'),cats(),$('fCat').value,'All categories');
  $('first').hidden=cos.length>0;$('work').hidden=!cos.length;document.querySelectorAll('.ed').forEach(b=>b.hidden=!edits().length);$('xl').hidden=!cos.length;
  const base=visible(),loc=$('fLoc').value;
  $('status').replaceChildren(...[['x','Out of stock'],['s','Low stock'],['e','Expired, or expires in 60 days'],['all','All items']].map(([k,l])=>el('button',{className:k==='e'?'s':k,ariaPressed:String(st===k),onclick(){st=k;draw();}},el('b',{textContent:base.filter(fits[k]).length}),el('span',{textContent:l}))));
  const rows=shown(base);$('worth').replaceChildren();
  if(!rows.length){$('list').replaceChildren(el('p',{className:'empty',textContent:items.length?'Nothing matches. Change the filters above.':edits().length?'No items yet. Use Add item, or bring in a list with Excel.':'No items have been added yet.'}));return;}
  let total=0,blind=0;const tb=el('tbody');
  for(const i of rows){
    const n=here(i,loc),v=level(i),c=S[i.$id].cost,x=dated(i,loc)[0],ed=canEdit(i),d=x&&diff(T,x.exp);if(n>0){if(c==null)blind++;else total+=n*c;}
    tb.append(el('tr',{className:v},el('td',{},el('strong',{textContent:i.name}),el('small',{translate:false},[i.code,i.category].filter(Boolean).join(', '))),el('td',{'data-l':'Company'},co(i.teamId).name),
      el('td',{className:'num','data-l':'In stock'},el('span',{className:'tag'},withUnit(n,i)),...(v==='ok'?[]:[el('small',{textContent:v==='x'?'Out of stock':'Low stock'})])),
      el('td',{className:'num '+(!x?'':d<0?'x':d<=NEAR?'s':''),'data-l':'Next expiry'},...(x?[showDate(x.exp),...(d<=NEAR?[el('small',{textContent:spell(d)})]:[])]:['None'])),
      el('td',{className:'num','data-l':'Value (BD)'},c==null?(n>0?'No cost':bd(0)):bd(Math.max(0,n)*c)),
      el('td',{},el('div',{className:'rowacts'},...(ed?[el('button',{textContent:'Stock in',ariaLabel:'Stock in: '+i.name,onclick:()=>move(i,'in')}),el('button',{textContent:'Stock out',ariaLabel:'Stock out: '+i.name,onclick:()=>move(i,'out')})]:[]),el('button',{textContent:'Details',ariaLabel:'Details: '+i.name,onclick:()=>details(i)})))));
  }
  $('worth').append(el('span',{textContent:'Stock value of this list'}),' ',el('b',{textContent:'BD '+bd(total)}),...(blind?[' ',el('small',{textContent:`${blind} item${blind===1?' has':'s have'} no cost yet`})]:[]));
  $('list').replaceChildren(el('table',{},el('thead',{},el('tr',{},...['Item','Company','In stock','Next expiry','Value (BD)',''].map(t=>el('th',{textContent:t})))),tb));
}
$('fCo').onchange=$('fLoc').onchange=$('fCat').onchange=$('fQ').oninput=draw;

/* ---------- pop-up when the tool opens ---------- */
function popup(){
  const l=items.filter(fits.due);if(!l.length)return;const n=k=>l.filter(k).length,x=n(fits.x),s=n(fits.s),e=n(i=>soon(i).length);
  $('puT').textContent=[x?`${x} out of stock`:'',s?`${s} low`:'',e?`${e} expired or expiring soon`:''].filter(Boolean).join(', ');
  $('puL').replaceChildren(...l.sort((a,b)=>'xso'.indexOf(level(a)[0])-'xso'.indexOf(level(b)[0])||a.name.localeCompare(b.name)).map(i=>{const v=level(i),b=soon(i)[0],d=b&&diff(T,b.exp);
    return el('li',{className:v==='x'||d<0?'x':'s'},el('div',{},el('strong',{textContent:i.name}),el('small',{translate:false},co(i.teamId).name)),el('div',{className:'why'},...(v==='ok'?[]:[el('span',{className:'tag',textContent:v==='x'?'Out of stock':'Low stock'})]),...(b?[el('span',{className:'tag',textContent:spell(d)})]:[])));}));$('pu').showModal();
}
$('puX').onclick=()=>$('pu').close();$('puV').onclick=()=>{$('pu').close();$('fCo').value=$('fLoc').value=$('fCat').value=$('fQ').value='';st='due';draw();};

/* ---------- save, waiting when Appwrite asks us to slow down ---------- */
const rest=ms=>new Promise(r=>setTimeout(r,ms));
async function patient(run){for(let k=0;;k++)try{return await run();}catch(x){if(x.code!==429||k>5)throw x;await rest(15000);}}
const saveItem=async(v,old)=>{const r=old?await db.updateDocument(CONFIG.db,CONFIG.stock,old.$id,v):await db.createDocument(CONFIG.db,CONFIG.stock,ID.unique(),v,perms(v.teamId));if(old)items[items.indexOf(old)]=r;else items.push(r);return r;};
const saveMove=async(i,v)=>{const r=await db.createDocument(CONFIG.db,CONFIG.moves,ID.unique(),{to:'',exp:'',why:'',note:'',cost:null,date:T,...v,teamId:i.teamId,itemId:i.$id,who:(me.name||me.email).slice(0,100)},perms(i.teamId));moves.push(r);return r;};
const fill=(id,a)=>$(id).replaceChildren(...a.map(v=>el('option',{value:v})));

/* ---------- add or change an item ---------- */
function edit(i){
  cur=i||null;$('dT').textContent=i?'Edit item':'Add item';$('iErr').textContent='';$('iDel').hidden=!i;
  opts($('iCo'),pairs(i?cos:edits()),i?.teamId||(co($('fCo').value)?.editor?$('fCo').value:edits()[0].id));$('iCo').disabled=!!i;
  fill('catL',cats());fill('unitL',UNITS);$('iName').value=i?.name||'';$('iCode').value=i?.code||'';$('iCat').value=i?.category||$('fCat').value;$('iUnit').value=i?.unit??'pcs';$('iMin').value=i?.min??'';$('iSup').value=i?.supplier||'';$('iN').value=i?.notes||'';$('dlg').showModal();
}
const twin=(team,name,code,not)=>items.find(i=>i!==not&&i.teamId===team&&low(i.name)===low(name)&&low(i.code)===low(code));
$('form').onsubmit=async e=>{
  e.preventDefault();const b=$('form').querySelector('.main'),t=k=>$(k).value.trim(),old=cur,v={teamId:$('iCo').value,name:t('iName'),code:t('iCode'),category:t('iCat'),unit:t('iUnit'),min:$('iMin').value===''?null:+$('iMin').value,supplier:t('iSup'),notes:t('iN')};
  if(!v.name){$('iErr').textContent='Enter a name.';return;}if(twin(v.teamId,v.name,v.code,old)){$('iErr').textContent='An item with that name and code is already in this company.';return;}
  b.disabled=true;let r;try{r=await saveItem(v,old);$('dlg').close();draw();}catch(x){$('iErr').textContent=why(x);}b.disabled=false;if(!r)return;
  if(old){say('Saved.');if($('det').open)details(r);}else{say('Item added. Now enter how many you have.');move(r,'in');}
};
$('iX').onclick=()=>$('dlg').close();$('addItem').onclick=()=>edit();
$('iDel').onclick=async()=>{
  if(!confirm(`Delete “${cur.name}” and its history? This cannot be undone.`))return;const i=cur,l=moves.filter(m=>m.itemId===i.$id);
  try{await db.deleteDocument(CONFIG.db,CONFIG.stock,i.$id);}catch(x){$('iErr').textContent=why(x);return;}
  items=items.filter(x=>x!==i);moves=moves.filter(m=>m.itemId!==i.$id);$('dlg').close();$('det').close();draw();say('Deleted.');
  for(const m of l)try{await patient(()=>db.deleteDocument(CONFIG.db,CONFIG.moves,m.$id));}catch(_){} // without its item a movement is never shown or counted
};

/* ---------- stock in, stock out, transfer, count ---------- */
let kind='in',mi=null;
const KIND={in:'Stock in',out:'Stock out',move:'Transfer',count:'Count'};
function move(i,k){
  mi=i;$('mErr').textContent='';$('mF').reset();$('mD').value=$('mD').max=T;opts($('mW'),WHY,WHY[0]);
  const l=lots(i).filter(x=>x.q>0),p=places(i.teamId);fill('locL',p.length?p:[MAIN]);$('mL').value=$('fLoc').value||l[0]?.loc||p[0]||MAIN;kindIs(k);$('mv').showModal();$('mQ').focus();
}
function kindIs(k){
  kind=k;$('mT').textContent=mi.name;$('mErr').textContent='';$('mK').replaceChildren(...Object.entries(KIND).map(([a,t])=>el('button',{type:'button',ariaPressed:String(a===k),onclick:()=>kindIs(a)},t)));
  $('mQL').textContent=k==='count'?'Quantity you counted':'Quantity';$('mQ').min=k==='count'?0:.001;$('mLL').textContent=k==='move'?'From location':'Location';
  const on={mToB:k==='move',mEB:k==='in',mCB:k==='in',mWB:k==='out'};for(const[a,v]of Object.entries(on))$(a).hidden=!v;$('mTo').required=k==='move';left();
}
function left(){ // what is there now, and which batches can be picked
  const l=lots(mi,$('mL').value.trim()||' ').filter(x=>x.q>0).sort((a,b)=>(a.exp||'9')<(b.exp||'9')?-1:1),keep=$('mB').value;
  $('mH').textContent=$('mL').value.trim()?`In this location now: ${withUnit(here(mi,$('mL').value.trim()),mi)}`:'';
  const pick=kind!=='in'&&l.some(x=>x.exp)&&(kind!=='count'||l.length>1);$('mBB').hidden=!pick;
  opts($('mB'),[[ANY,kind==='count'?'All stock here':'Nearest expiry first'],...l.map(x=>[x.exp||NODATE,(x.exp?`Expires ${showDate(x.exp)}`:'No expiry date')+` (${qty(x.q)})`])],pick?keep:ANY);
}
$('mF').addEventListener('input',()=>{$('mErr').textContent='';});$('mL').oninput=left;$('mX').onclick=()=>$('mv').close();
$('mF').onsubmit=async e=>{
  e.preventDefault();const bad=t=>{$('mErr').textContent=t;},t=k=>$(k).value.trim(),name=n=>places(mi.teamId).find(x=>low(x)===low(n))||n,i=mi,k=kind;
  const loc=name(t('mL')),to=name(t('mTo')),q=R(+$('mQ').value),b=$('mBB').hidden?ANY:$('mB').value,all=lots(i,loc),has=b?sum(all.filter(x=>x.q>0&&x.exp===(b===NODATE?'':b))):sum(all);
  if(!loc){bad('Enter a location.');return;}if(!(q>0)&&k!=='count'){bad('Enter a quantity above zero.');return;}
  if($('mD').value>T){bad('The date cannot be in the future.');return;}
  if((k==='out'||k==='move')&&q>has){bad(`Only ${withUnit(Math.max(0,has),i)} there. Change the quantity, or use Count if the stock is wrong.`);return;}
  if(k==='move'&&low(loc)===low(to)){bad('Choose two different locations.');return;}
  const v={kind:k,loc,date:$('mD').value,qty:q,note:t('mN'),exp:b};
  if(k==='in'){v.exp=$('mE').value;v.cost=$('mC').value===''?null:+$('mC').value;}if(k==='out')v.why=$('mW').value;if(k==='move')v.to=to;
  if(k==='count'){v.qty=R(q-has);if(!v.qty){$('mv').close();say('The count matches. Nothing to change.');return;}}
  const s=$('mF').querySelector('.main');s.disabled=true;try{await saveMove(i,v);$('mv').close();draw();if($('det').open)details(i);say(`Saved. ${withUnit(S[i.$id].qty,i)} in stock.`);}catch(x){bad(why(x));}s.disabled=false;
};

/* ---------- details and history ---------- */
let long=false;
function details(i,more){
  long=!!more;const ed=canEdit(i),s=S[i.$id];$('deT').textContent=i.name;
  const fact=(l,v)=>el('div',{},el('small',{textContent:l}),el('b',{translate:false},v));
  $('deF').replaceChildren(fact('In stock',withUnit(s.qty,i)),fact('Low stock level',i.min==null?'-':withUnit(i.min,i)),fact('Average cost (BD)',s.cost==null?'-':bd(s.cost)),fact('Value (BD)',s.cost==null?'-':bd(Math.max(0,s.qty)*s.cost)),...(i.supplier?[fact('Supplier',i.supplier)]:[]));$('deN').textContent=i.notes||'';
  const l=lots(i).sort((a,b)=>a.loc.localeCompare(b.loc)||a.exp.localeCompare(b.exp));
  $('deL').replaceChildren(...(l.length?l.map(x=>{const d=x.exp&&diff(T,x.exp);return el('li',{className:x.q<0||d!==''&&d<0?'x':d!==''&&d<=NEAR?'s':''},el('div',{},el('strong',{translate:false},x.loc),el('small',{textContent:x.q<0?'More went out than came in. Use Count to correct it.':x.exp?'Expires '+showDate(x.exp):'No expiry date'})),el('span',{className:'tag'},withUnit(x.q,i)));}):[el('li',{},'Nothing in stock.')]));
  const h=moves.filter(m=>m.itemId===i.$id).reverse(),sign=m=>m.kind==='in'?'+'+qty(m.qty):m.kind==='out'?'-'+qty(m.qty):m.kind==='move'?qty(m.qty):(m.qty>0?'+':'')+qty(m.qty);
  $('deH').replaceChildren(...(h.length?h.slice(0,long?undefined:10).map(m=>el('li',{},el('div',{},el('strong',{},el('span',{textContent:KIND[m.kind]||m.kind}),...(m.why?[', ',el('span',{textContent:m.why})]:[])),el('small',{},el('span',{textContent:showDate(m.date)}),el('span',{translate:false},[' ',m.loc+(m.kind==='move'?' → '+m.to:''),m.cost!=null?`BD ${bd(m.cost)}`:'',m.note,m.who].filter(Boolean).join(' · ')))),el('span',{className:'tag'},sign(m)),...(ed?[el('button',{textContent:'Undo',ariaLabel:`Undo ${KIND[m.kind]} ${qty(m.qty)}`,onclick:()=>undo(i,m)})]:[]))):[el('li',{},'No movements yet.')]));
  $('deM').hidden=long||h.length<=10;$('deM').onclick=()=>details(i,true);
  $('deA').hidden=!ed;$('deA').replaceChildren(...Object.entries(KIND).map(([k,t])=>el('button',{textContent:t,onclick:()=>move(i,k)})),el('button',{textContent:'Edit item',onclick:()=>edit(i)}));if(!$('det').open)$('det').showModal();
}
async function undo(i,m){if(!confirm('Undo this movement? It is removed from the history.'))return;try{await db.deleteDocument(CONFIG.db,CONFIG.moves,m.$id);moves=moves.filter(x=>x!==m);draw();details(i,long);say('Movement removed.');}catch(x){say(why(x));}}
$('deX').onclick=()=>$('det').close();

/* ---------- Excel: the same columns go out and come back in; Quantity is what is there now ---------- */
const COL=['Company','Item','Code','Category','Unit','Low stock level','Supplier','Location','Quantity','Unit cost (BD)','Expiry date','Notes'];
function dates(ws,n,...cols){for(let r=2;r<=n+1;r++)for(const c of cols){const k=ws[c+r];if(k&&k.t==='n')k.z='dd/mm/yyyy';}}
async function book(rows,hist,file){
  try{const L=await excel(),wb=L.utils.book_new(),ws=L.utils.aoa_to_sheet([COL,...rows]);ws['!cols']=[24,30,14,18,9,15,22,18,10,14,13,34].map(wch=>({wch}));dates(ws,rows.length,'K');L.utils.book_append_sheet(wb,ws,'Stock');
    if(hist){const h=L.utils.aoa_to_sheet([['Date','Company','Item','Code','Movement','Quantity','Unit','Location','To location','Expiry date','Unit cost (BD)','Reason','Note','Entered by'],...hist]);h['!cols']=[13,24,30,14,12,10,9,18,18,13,14,20,30,20].map(wch=>({wch}));dates(h,hist.length,'A','J');L.utils.book_append_sheet(wb,h,'Movements');}
    L.utils.book_append_sheet(wb,L.utils.aoa_to_sheet([['How to fill in'],['Company and Item are needed on every row.'],['Quantity is how many are there now. The tool adds or takes away the difference, so importing the same file twice changes nothing.'],['Leave Quantity empty to add or change the item only.'],['Use one row for each location and each expiry date.'],[`An empty Location means ${MAIN}.`],['Write dates as day/month/year, for example 31/12/2027.']]),'Help');L.writeFile(wb,file);xlSay('Downloaded.');
  }catch(x){xlSay(why(x),true);}
}
$('xlE').onclick=()=>{
  const list=shown(visible()),ids=new Set(list.map(i=>i.$id)),loc=$('fLoc').value,by=new Map(items.map(i=>[i.$id,i]));
  const rows=list.flatMap(i=>{const l=lots(i,loc).filter(x=>x.q>0),c=S[i.$id].cost;return(l.length?l:[{loc:loc||'',q:0,exp:''}]).map(x=>[co(i.teamId).name,i.name,i.code||'',i.category||'',i.unit||'',i.min??'',i.supplier||'',x.loc,x.q,c==null?'':R(c),x.exp?serial(x.exp):'',i.notes||'']);});
  const hist=moves.filter(m=>ids.has(m.itemId)).map(m=>{const i=by.get(m.itemId);return[serial(m.date),co(m.teamId).name,i.name,i.code||'',KIND[m.kind]||m.kind,m.kind==='out'?-m.qty:m.qty,i.unit||'',m.loc,m.to||'',m.exp&&m.exp!==NODATE?serial(m.exp):'',m.cost??'',m.why||'',m.note||'',m.who||''];});
  book(rows,hist,`stock-${T}.xlsx`);
};
$('xlM').onclick=()=>book([],null,'stock-template.xlsx');
$('xlI').onclick=()=>$('xlF').click();let plan=null;
$('xlF').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;$('xlP').hidden=true;xlSay('Reading…');
  let rows;try{const L=await excel(),wb=L.read(await f.arrayBuffer(),{raw:true});rows=L.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:true,defval:'',blankrows:true});}catch(x){console.error(x);xlSay('That file could not be read. Use the template, saved as Excel or CSV.',true);return;}
  try{await pull();draw();}catch(x){xlSay(why(x),true);return;}
  const hi=rows.findIndex(r=>r.some(c=>low(c)==='company')&&r.some(c=>low(c)==='item'));if(hi<0){xlSay('The column names were not found. Download the template and copy your list into it.',true);return;}
  const at=COL.map(c=>rows[hi].findIndex(h=>low(h)===low(c))),bad=[],good=new Map(),fresh=new Map(),seen=new Set();
  rows.slice(hi+1).forEach((r,k)=>{
    if(!r.some(c=>String(c).trim()))return;const g=j=>at[j]<0?'':r[at[j]],t=(j,n)=>String(g(j)).trim().slice(0,n),line=`Row ${hi+k+2}: `,num=j=>{const s=String(g(j)).replace(/[, ]/g,'');return s===''?null:+s;};
    const cn=t(0,100),name=t(1,120),code=t(2,60),min=num(5),q=num(8),cost=num(9),exp=t(10,40)===''?'':readDate(g(10)),loc=t(7,60)||MAIN;
    if(!cn||!name){bad.push(line+'company and item are needed.');return;}
    if([min,q,cost].some(n=>n!==null&&!(n>=0))){bad.push(line+'a number is not right. Quantity, cost and low stock level cannot be text or below zero.');return;}
    if(exp===null){bad.push(line+'the expiry date is not a real date.');return;}
    const c=cos.find(x=>low(x.name)===low(cn));if(c&&!c.editor){bad.push(line+`you can only view ${c.name}.`);return;}if(!c&&!fresh.has(low(cn)))fresh.set(low(cn),cn);
    const id=[cn,name,code].map(low).join('|'),spot=id+'|'+low(loc)+'|'+exp;if(q!==null&&seen.has(spot)){bad.push(line+'the same item, location and expiry date is already in this file.');return;}if(q!==null)seen.add(spot);
    if(!good.has(id)){const had=k=>at[k]>=0,v={name,code};if(had(3))v.category=t(3,60);if(had(4))v.unit=t(4,20);if(had(5))v.min=min;if(had(6))v.supplier=t(6,100);if(had(11))v.notes=t(11,1000);good.set(id,{cn,v,old:c&&twin(c.id,name,code),q:[],line});}
    if(q!==null)good.get(id).q.push({loc,exp,q:R(q),cost});
  });
  const list=[...good.values()];let neu=0,upd=0,same=0;
  for(const g of list){
    if(!g.old){neu++;g.change=true;g.todo=g.q.filter(x=>x.q);continue;}
    g.change=Object.keys(g.v).some(k=>(g.old[k]??(k==='min'?null:''))!==g.v[k]);
    g.todo=g.q.map(x=>{const l=lots(g.old,x.loc),whole=!x.exp&&g.q.filter(y=>low(y.loc)===low(x.loc)).length===1&&!l.some(y=>y.q>0&&!y.exp),n=whole?sum(l):sum(l.filter(y=>y.exp===x.exp));return{...x,whole,d:R(x.q-n)};}).filter(x=>x.d);
    if(g.change||g.todo.length)upd++;else same++;
  }
  plan={list:list.filter(g=>g.change||g.todo.length),fresh};xlSay('');$('xlP').hidden=false;const n=plan.list.length;
  $('xlS').textContent=[`${neu} new`,`${upd} to update`,`${same} already the same`,bad.length?`${bad.length} with a problem (these are skipped)`:''].filter(Boolean).join(', ')+'.'+(fresh.size?` New companies will be created: ${[...fresh.values()].join(', ')}.`:'');
  $('xlErr').replaceChildren(...bad.map(b=>el('li',{textContent:b})));$('xlGo').hidden=!n;$('xlGo').disabled=false;$('xlGo').textContent=`Import ${n} item${n===1?'':'s'}`;
};
$('xlGo').onclick=async()=>{
  const{list,fresh}=plan;$('xlGo').disabled=true;const fail=[];let n=0;
  try{for(const name of fresh.values())if(!cos.some(c=>low(c.name)===low(name)))await makeCo(name);if(fresh.size)cos=await loadCos();}catch(x){xlSay('Nothing was imported. '+why(x),true);$('xlGo').disabled=false;return;}
  for(const g of list){xlSay(`Importing ${++n} of ${list.length}…`);
    try{const team=cos.find(c=>low(c.name)===low(g.cn)).id,i=g.old&&items.find(x=>x.$id===g.old.$id),r=g.change?await patient(()=>saveItem(i?g.v:{category:'',unit:'',min:null,supplier:'',notes:'',...g.v,teamId:team},i)):i;
      for(const x of g.todo){const d=g.old?x.d:x.q,loc=places(team).find(p=>low(p)===low(x.loc))||x.loc;
        await patient(()=>saveMove(r,d>0?{kind:'in',loc,qty:d,exp:x.exp,cost:x.cost,note:'Excel'}:{kind:'count',loc,qty:d,exp:x.whole?ANY:x.exp||NODATE,note:'Excel'}));}
    }catch(x){fail.push(g.line+why(x));}}
  draw();$('xlErr').replaceChildren(...fail.map(b=>el('li',{textContent:b})));$('xlS').textContent='';$('xlGo').hidden=true;xlSay(`${list.length-fail.length} imported.${fail.length?` ${fail.length} could not be saved.`:''}`,!!fail.length);
};

let pulled=0;
document.addEventListener('visibilitychange',async()=>{T=iso(new Date());if(document.hidden||$('app').hidden||document.querySelector('dialog[open]')||Date.now()-pulled<30000)return;pulled=Date.now();try{await pull();}catch(_){}draw();});
boot(async()=>{await pull();pulled=Date.now();draw();setTimeout(popup);});
