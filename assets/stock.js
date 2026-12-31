/* Stock. An item holds no quantity of its own: every change is a movement, and what is left is
   worked out from them. Two people can add movements at once without undoing each other's.
   Value uses weighted average cost. Companies, people and reading Excel are in company.js. */
const NEAR=60,MAIN='Main store',ANY='',NODATE='none';
const PARTIES='stockparties',NEWP='+new';
const UNITS=['pcs','box','pack','bottle','vial','tube','pair','roll','set','kg','litre'],WHY=['Damaged or expired','Returned to supplier','Lost','Used here','Other'];
let items=[],moves=[],parties=[],S={},st='all',cur=null,T=iso(new Date());
const R=n=>Math.round(n*1000)/1000,qty=n=>R(n).toLocaleString('en-GB',{maximumFractionDigits:3}),bd=n=>n.toLocaleString('en-GB',{minimumFractionDigits:3,maximumFractionDigits:3});
const withUnit=(n,i)=>qty(n)+(i.unit?' '+i.unit:'');

/* ---------- the company being worked on: chosen first, and everything on the page is about it ---------- */
const coNow=()=>$('fCo').value;
function choose(id,quiet){
  $('fCo').value=id;$('fLoc').value=$('fCat').value=$('fQ').value='';st='all';last={};$('rQ').value='';draw();if(!quiet){scrollTo(0,0);setTimeout(popup);}
}
function chooser(){ // one card for each company
  const fact=(n,t,c)=>el('span',{className:c},el('b',{textContent:n}),' ',el('span',{textContent:t}));
  $('pkL').replaceChildren(...cos.map(c=>{const l=items.filter(i=>i.teamId===c.id),n=k=>l.filter(k).length,x=n(fits.x),lo=n(fits.s),e=n(i=>soon(i).length);
    return el('button',{className:'pk',onclick:()=>choose(c.id)},el('strong',{translate:false},c.name),el('span',{className:'pkf'},fact(l.length,'items in list',''),...(x?[fact(x,'out of stock','x')]:[]),...(lo?[fact(lo,'low','s')]:[]),...(e?[fact(e,'expired or expiring soon','s')]:[])));}));
}

/* ---------- load ---------- */
async function every(col){ // the movement list grows, so read it in large pages until an empty one
  const out=[];let after=null;
  for(;;){const r=await db.listDocuments(CONFIG.db,col,[Query.limit(1000),...(after?[Query.cursorAfter(after)]:[])]);if(!r.documents.length)return out;out.push(...r.documents);after=r.documents.at(-1).$id;}
}
async function pull(){
  const[full,a,b,c]=await Promise.all([loadCos(),every(CONFIG.stock),every(CONFIG.moves),every(PARTIES)]);cos=full;parties=c.filter(byEditor);
  items=a.filter(byEditor);const at=new Map(items.map(i=>[i.$id,i.teamId]));moves=b.filter(m=>byEditor(m)&&at.get(m.itemId)===m.teamId);
}

/* ---------- what is left: {itemId:{qty,cost,locs:{name:[{exp,q}]}}}. cost is the average purchase cost of one unit.
   Each movement also gets $v, its value at purchase cost. ---------- */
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
function calc(list){
  const S={};for(const i of items)S[i.$id]={qty:0,cost:null,locs:{}};
  const order=(a,b)=>a.date.localeCompare(b.date)||a.$createdAt.localeCompare(b.$createdAt)||a.$id.localeCompare(b.$id);
  const add=(s,n,paid,cost)=>{if(cost==null)return;const had=s.cost==null?0:Math.max(0,s.qty);s.cost=(had*(s.cost||0)+paid*cost)/(had+n);}; // free units bring the average down
  for(const m of list.sort(order)){
    const s=S[m.itemId],l=locOf(s,m.loc),n=m.qty,paid=n-(m.free||0);
    if(m.kind==='in'){add(s,n,paid,m.cost);m.$v=m.cost==null?null:paid*m.cost;put(l,m.exp||'',n);s.qty=R(s.qty+n);}
    else if(m.kind==='out'){m.$v=s.cost==null?null:n*s.cost;take(l,n,m.exp,m.date);s.qty=R(s.qty-n);}
    else if(m.kind==='move'){const to=locOf(s,m.to);for(const[e,q]of take(l,n,m.exp,m.date))put(to,e,q);}
    else{if(n>0)add(s,n,n,m.cost);if(n>0)put(l,m.exp===NODATE?'':m.exp||(l.length===1?l[0].exp:''),n);else if(n<0)take(l,-n,m.exp,m.date);s.qty=R(s.qty+n);}
  }
  return S;
}
const work=()=>{S=calc(moves);};
const lots=(i,loc)=>Object.entries(S[i.$id].locs).filter(([k])=>!loc||low(k)===low(loc)).flatMap(([k,l])=>l.map(x=>({...x,loc:k})));
const sum=l=>R(l.reduce((a,x)=>a+x.q,0)),here=(i,loc)=>sum(lots(i,loc));
const level=i=>{const q=S[i.$id].qty;return q<=0?'x':i.min>0&&q<=i.min?'s':'ok';};
const dated=(i,loc)=>lots(i,loc).filter(x=>x.exp&&x.q>0).sort((a,b)=>a.exp.localeCompare(b.exp));
const soon=(i,loc)=>dated(i,loc).filter(x=>diff(T,x.exp)<=NEAR);
const spell=n=>n<0?`Expired ${-n} day${n===-1?'':'s'} ago`:n===0?'Expires today':`${n} day${n===1?'':'s'} left`;
const places=team=>{const m=new Map();for(const x of moves)if(!team||x.teamId===team)for(const n of[x.loc,x.to])if(n&&!m.has(low(n)))m.set(low(n),n);return[...m.values()].sort((a,b)=>a.localeCompare(b));};
const cats=team=>{const m=new Map(),add=n=>{if(n&&!m.has(low(n)))m.set(low(n),n);};parties.filter(p=>p.kind==='category'&&(!team||p.teamId===team)).forEach(p=>add(p.name));items.filter(i=>!team||i.teamId===team).forEach(i=>add(i.category));return[...m.values()].sort((a,b)=>a.localeCompare(b));};
const catList=(sel,team,v)=>{const a=cats(team);opts(sel,[['','Choose category'],...a.map(n=>[n,n]),[NEWP,'+ New category']],a.find(n=>low(n)===low(v))||'');};

/* ---------- the list ---------- */
const fits={x:i=>level(i)==='x',s:i=>level(i)==='s',e:i=>soon(i,$('fLoc').value).length>0,all:()=>true,due:i=>level(i)!=='ok'||soon(i).length>0};
function visible(){const c=coNow(),l=$('fLoc').value,g=$('fCat').value,q=low($('fQ').value);
  return items.filter(i=>i.teamId===c&&(!l||lots(i,l).length)&&(!g||low(i.category)===low(g))&&(!q||low(`${i.name} ${i.code||''} ${i.supplier||''}`).includes(q)));}
const shown=b=>b.filter(fits[st]).sort((a,b)=>a.name.localeCompare(b.name));
function draw(){
  work();if(!co(coNow()))$('fCo').value=cos.length===1?cos[0].id:''; // with one company there is nothing to choose
  const c=co(coNow());$('first').hidden=cos.length>0;$('pick').hidden=!cos.length||!!c;$('work').hidden=$('top').hidden=!c;if(!c){chooser();return;}
  document.querySelectorAll('.cn').forEach(e=>{e.textContent=c.name;});$('coCh').hidden=cos.length<2;document.querySelectorAll('.ed').forEach(b=>b.hidden=!c.editor);
  opts($('fLoc'),places(c.id),$('fLoc').value,'All locations');opts($('fCat'),cats(c.id),$('fCat').value,'All categories');
  const base=visible(),loc=$('fLoc').value;
  $('status').replaceChildren(...[['x','Out of stock'],['s','Low stock'],['e','Expired, or expires in 60 days'],['all','All items']].map(([k,l])=>el('button',{className:k==='e'?'s':k,ariaPressed:String(st===k),onclick(){st=k;draw();}},el('b',{textContent:base.filter(fits[k]).length}),el('span',{textContent:l}))));
  const rows=shown(base);$('worth').replaceChildren();
  if(!rows.length){$('list').replaceChildren(el('p',{className:'empty',textContent:items.some(i=>i.teamId===c.id)?'Nothing matches. Change the filters above.':c.editor?'No items yet. Use Add item, or bring in a list with Excel.':'No items have been added yet.'}));return;}
  let total=0,blind=0;const tb=el('tbody');
  for(const i of rows){
    const n=here(i,loc),v=level(i),cost=S[i.$id].cost,x=dated(i,loc)[0],ed=canEdit(i),d=x&&diff(T,x.exp);if(n>0){if(cost==null)blind++;else total+=n*cost;}
    tb.append(el('tr',{className:v},el('td',{},el('strong',{textContent:i.name}),el('small',{translate:false},[i.code,i.category].filter(Boolean).join(', '))),
      el('td',{className:'num','data-l':'In stock'},el('span',{className:'tag'},withUnit(n,i)),...(v==='ok'?[]:[el('small',{textContent:v==='x'?'Out of stock':'Low stock'})])),
      el('td',{className:'num '+(!x?'':d<0?'x':d<=NEAR?'s':''),'data-l':'Next expiry'},...(x?[showDate(x.exp),...(d<=NEAR?[el('small',{textContent:spell(d)})]:[])]:['None'])),
      el('td',{className:'num','data-l':'Value (BD)'},cost==null?(n>0?'No cost':bd(0)):bd(Math.max(0,n)*cost),...(cost==null?[]:[el('small',{textContent:`${bd(cost)} each`})])),
      el('td',{},el('div',{className:'rowacts'},...(ed?[el('button',{textContent:'Purchase',ariaLabel:'Purchase: '+i.name,onclick:()=>entry('in',i)}),el('button',{textContent:'Sell',ariaLabel:'Sell: '+i.name,onclick:()=>entry('out',i)})]:[]),el('button',{textContent:'Details',ariaLabel:'Details: '+i.name,onclick:()=>details(i)})))));
  }
  $('worth').append(el('span',{textContent:'Stock value of this list'}),' ',el('b',{textContent:'BD '+bd(total)}),...(blind?[' ',el('small',{textContent:`${blind} item${blind===1?' has':'s have'} no cost yet`})]:[]));
  $('list').replaceChildren(el('table',{},el('thead',{},el('tr',{},...['Item','In stock','Next expiry','Value (BD)',''].map(t=>el('th',{textContent:t})))),tb));
}
$('coCh').onclick=()=>{$('fCo').value='';draw();};$('pkM').onclick=manage;$('fLoc').onchange=$('fCat').onchange=$('fQ').oninput=draw;

/* ---------- pop-up when the tool opens ---------- */
function popup(){
  if(!coNow())return;const l=items.filter(i=>i.teamId===coNow()&&fits.due(i));if(!l.length)return;const n=k=>l.filter(k).length,x=n(fits.x),s=n(fits.s),e=n(i=>soon(i).length);
  $('puT').textContent=[x?`${x} out of stock`:'',s?`${s} low`:'',e?`${e} expired or expiring soon`:''].filter(Boolean).join(', ');
  $('puL').replaceChildren(...l.sort((a,b)=>'xso'.indexOf(level(a)[0])-'xso'.indexOf(level(b)[0])||a.name.localeCompare(b.name)).map(i=>{const v=level(i),b=soon(i)[0],d=b&&diff(T,b.exp);
    return el('li',{className:v==='x'||d<0?'x':'s'},el('div',{},el('strong',{textContent:i.name}),el('small',{translate:false},i.category||'')),el('div',{className:'why'},...(v==='ok'?[]:[el('span',{className:'tag',textContent:v==='x'?'Out of stock':'Low stock'})]),...(b?[el('span',{className:'tag',textContent:spell(d)})]:[])));}));$('pu').showModal();
}
$('puX').onclick=()=>$('pu').close();$('puV').onclick=()=>{$('pu').close();$('fLoc').value=$('fCat').value=$('fQ').value='';st='due';draw();};

/* ---------- save, waiting when Appwrite asks us to slow down ---------- */
const rest=ms=>new Promise(r=>setTimeout(r,ms));
async function patient(run){for(let k=0;;k++)try{return await run();}catch(x){if(x.code!==429||k>5)throw x;await rest(15000);}}
const saveItem=async(v,old)=>{const r=old?await db.updateDocument(CONFIG.db,CONFIG.stock,old.$id,v):await db.createDocument(CONFIG.db,CONFIG.stock,ID.unique(),v,perms(v.teamId));if(old)items[items.indexOf(old)]=r;else items.push(r);return r;};
const saveMove=async(i,v)=>{const r=await db.createDocument(CONFIG.db,CONFIG.moves,ID.unique(),{to:'',exp:'',why:'',note:'',cost:null,date:T,...v,teamId:i.teamId,itemId:i.$id,who:(me.name||me.email).slice(0,100)},perms(i.teamId));moves.push(r);return r;};
const fill=(id,a)=>$(id).replaceChildren(...a.map(v=>el('option',{value:v})));

/* ---------- add or change an item ---------- */
function edit(i){
  cur=i||null;$('dT').textContent=i?'Edit item':'Add item';$('iErr').textContent='';$('iDel').hidden=!i;
  catList($('iCat'),coNow(),i?.category||$('fCat').value);fill('unitL',UNITS);$('iName').value=i?.name||'';$('iCode').value=i?.code||'';$('iUnit').value=i?.unit??'pcs';$('iMin').value=i?.min??'';$('iSup').value=i?.supplier||'';$('iN').value=i?.notes||'';$('dlg').showModal();
}
const twin=(team,name,code,not)=>items.find(i=>i!==not&&i.teamId===team&&low(i.name)===low(name)&&low(i.code)===low(code));
$('form').onsubmit=async e=>{
  e.preventDefault();const b=$('form').querySelector('.main'),t=k=>$(k).value.trim(),old=cur,v={teamId:coNow(),name:t('iName'),code:t('iCode'),category:t('iCat'),unit:t('iUnit'),min:$('iMin').value===''?null:+$('iMin').value,supplier:t('iSup'),notes:t('iN')};
  if(!v.name){$('iErr').textContent='Enter a name.';return;}if(!v.category){$('iErr').textContent='Choose a category.';return;}if(twin(v.teamId,v.name,v.code,old)){$('iErr').textContent='An item with that name and code is already in this company.';return;}
  b.disabled=true;let r;try{r=await saveItem(v,old);$('dlg').close();draw();}catch(x){$('iErr').textContent=why(x);}b.disabled=false;if(!r)return;
  if(old){say('Saved.');if($('det').open)details(r);}else{say('Item added. Now count how many you have.');move(r,'count');}
};
$('iX').onclick=()=>$('dlg').close();$('addItem').onclick=()=>edit();
$('iDel').onclick=async()=>{
  if(!confirm(`Delete “${cur.name}” and its history? This cannot be undone.`))return;const i=cur,l=moves.filter(m=>m.itemId===i.$id);
  try{await db.deleteDocument(CONFIG.db,CONFIG.stock,i.$id);}catch(x){$('iErr').textContent=why(x);return;}
  items=items.filter(x=>x!==i);moves=moves.filter(m=>m.itemId!==i.$id);$('dlg').close();$('det').close();draw();say('Deleted.');
  for(const m of l)try{await patient(()=>db.deleteDocument(CONFIG.db,CONFIG.moves,m.$id));}catch(_){} // without its item a movement is never shown or counted
};

/* ---------- stock in, stock out, transfer, count ---------- */
let kind='count',mi=null;
const KIND={in:'Purchase',out:'Sold',off:'Write off',move:'Transfer',count:'Count'},kindOf=m=>m.kind==='out'&&!m.party?KIND.off:KIND[m.kind]||m.kind;
function move(i,k){
  mi=i;$('mErr').textContent='';$('mF').reset();$('mD').value=$('mD').max=T;opts($('mW'),WHY,WHY[0]);
  const l=lots(i).filter(x=>x.q>0),p=places(i.teamId);fill('locL',p.length?p:[MAIN]);$('mL').value=$('fLoc').value||l[0]?.loc||p[0]||MAIN;kindIs(k);$('mv').showModal();$('mQ').focus();
}
function kindIs(k){
  kind=k;$('mT').textContent=mi.name;$('mErr').textContent='';$('mK').replaceChildren(...['count','move','off'].map(a=>el('button',{type:'button',ariaPressed:String(a===k),onclick:()=>kindIs(a)},KIND[a])));
  $('mQL').textContent=k==='count'?'Quantity you counted':'Quantity';$('mQ').min=k==='count'?0:.001;$('mLL').textContent=k==='move'?'From location':'Location';
  $('mToB').hidden=k!=='move';$('mWB').hidden=k!=='off';$('mCB').hidden=k!=='count';$('mTo').required=k==='move';left();
}
function batches(sel,i,loc,first){ // choices for which expiry date to take; hidden when there is nothing to choose
  const l=lots(i,loc||' ').filter(x=>x.q>0).sort((a,b)=>(a.exp||'9')<(b.exp||'9')?-1:1),keep=sel.value;
  opts(sel,[[ANY,first],...l.map(x=>[x.exp||NODATE,(x.exp?`Expires ${showDate(x.exp)}`:'No expiry date')+` (${qty(x.q)})`])],keep);return l;
}
function left(){
  const loc=$('mL').value.trim();$('mH').textContent=loc?`In this location now: ${withUnit(here(mi,loc),mi)}`:'';
  const l=batches($('mB'),mi,loc,kind==='count'?'All stock here':'Nearest expiry first'),pick=l.some(x=>x.exp)&&(kind!=='count'||l.length>1);$('mBB').hidden=!pick;if(!pick)$('mB').value=ANY;
  $('mEB').hidden=kind!=='count'||l.length>0;
}
$('mF').addEventListener('input',()=>{$('mErr').textContent='';});$('mL').oninput=left;$('mX').onclick=()=>$('mv').close();
const placeName=(team,n)=>places(team).find(x=>low(x)===low(n))||n;
$('mF').onsubmit=async e=>{
  e.preventDefault();const bad=t=>{$('mErr').textContent=t;},t=k=>$(k).value.trim(),i=mi,k=kind;
  const loc=placeName(i.teamId,t('mL')),to=placeName(i.teamId,t('mTo')),q=R(+$('mQ').value),b=$('mBB').hidden?ANY:$('mB').value,all=lots(i,loc),has=b?sum(all.filter(x=>x.q>0&&x.exp===(b===NODATE?'':b))):sum(all);
  if(!loc){bad('Enter a location.');return;}if(!(q>0)&&k!=='count'){bad('Enter a quantity above zero.');return;}
  if($('mD').value>T){bad('The date cannot be in the future.');return;}
  if(k!=='count'&&q>has){bad(`Only ${withUnit(Math.max(0,has),i)} there. Change the quantity, or use Count if the stock is wrong.`);return;}
  if(k==='move'&&low(loc)===low(to)){bad('Choose two different locations.');return;}
  const v={kind:k==='off'?'out':k,loc,date:$('mD').value,qty:q,note:t('mN'),exp:b};
  if(k==='off')v.why=$('mW').value;if(k==='move')v.to=to;
  if(k==='count'){v.qty=R(q-has);if(!v.qty){$('mv').close();say('The count matches. Nothing to change.');return;}if(!$('mEB').hidden)v.exp=$('mE').value;if(v.qty>0&&$('mC').value!=='')v.cost=+$('mC').value;}
  const s=$('mF').querySelector('.main');s.disabled=true;try{await saveMove(i,v);$('mv').close();draw();if($('det').open)details(i);say(`Saved. ${withUnit(S[i.$id].qty,i)} in stock.`);}catch(x){bad(why(x));}s.disabled=false;
};

/* ---------- purchase, or sale to a branch: the party and invoice once, then any number of items ---------- */
let en='in',last={}; // last: what was used before, so it is not typed again
const buys=i=>moves.filter(m=>m.itemId===i.$id&&m.kind==='in'&&m.cost!=null&&m.qty>(m.free||0)),lastBuy=i=>buys(i).at(-1);
const names=(team,k)=>{const m=new Map(),add=n=>{if(n&&!m.has(low(n)))m.set(low(n),n);};parties.filter(p=>p.teamId===team&&p.kind===k).forEach(p=>add(p.name));
  if(k==='supplier')items.filter(i=>i.teamId===team).forEach(i=>add(i.supplier));moves.filter(x=>x.teamId===team&&x.kind===(k==='supplier'?'in':'out')).forEach(x=>add(x.party));return[...m.values()].sort((a,b)=>a.localeCompare(b));};
const label=i=>i.code?`${i.name} [${i.code}]`:i.name;
function lookup(team,t){const a=items.filter(i=>i.teamId===team),q=low(t),n=a.filter(i=>low(i.name)===q);return a.find(i=>low(label(i))===q)||a.find(i=>i.code&&low(i.code)===q)||(n.length===1?n[0]:null);}
const used=(team,k)=>[...new Map(moves.filter(m=>m.teamId===team&&m[k]).map(m=>[low(m[k]),m[k]])).values()];
const partyKind=()=>en==='in'?'supplier':'branch';
function partyList(v){const a=names(coNow(),partyKind());opts($('eP'),[['',en==='in'?'Choose supplier':'Choose branch'],...a.map(n=>[n,n]),[NEWP,en==='in'?'+ New supplier':'+ New branch']],a.find(n=>low(n)===low(v))||'');}
/* sale invoice numbers: each company counts on its own, one after the newest sale's number, in the same style */
let autoInv='',ownInv='';const isSale=(m,team)=>m.teamId===team&&m.kind==='out'&&!!m.party&&!!m.inv;
function nextInv(all,team){
  const cut=m=>/^(.*?)(\d{1,12})$/.exec(m.inv),l=all.filter(m=>isSale(m,team)&&cut(m));if(!l.length)return'INV-0001';
  const[,pre,num]=cut(l.reduce((a,m)=>(m.$createdAt||'')>=(a.$createdAt||'')?m:a)),top=Math.max(...l.map(cut).filter(x=>low(x[1])===low(pre)).map(x=>+x[2]));
  return pre+String(top+1).padStart(num.length,'0');
}
async function saleInv(typed,team){ // looks again when saving, in case someone else has just used the number
  if(ownInv&&typed===ownInv)return typed;const all=(await patient(()=>every(CONFIG.moves))).filter(byEditor),auto=!typed||typed===autoInv;
  if(!auto&&all.some(m=>isSale(m,team)&&low(m.inv)===low(typed)))throw{message:`Invoice number ${typed} is already used.`,taken:true};
  return ownInv=auto?nextInv(all,team):typed;
}
function entry(k,i){
  en=k;const buy=k==='in';$('eF').reset();$('eErr').textContent='';$('eT').textContent=buy?'New purchase':'Sell to branch';$('ePL').textContent=buy?'Supplier':'Branch';
  document.querySelectorAll('#ent .buy').forEach(x=>x.hidden=!buy);$('eDL').textContent=buy?'Date received':'Date sold';$('eIL').textContent=buy?'Invoice or reference number':'Invoice number (automatic)';ownInv='';autoInv=buy?'':nextInv(moves,coNow());$('eInv').value=autoInv;$('eD').value=$('eD').max=T;
  $('eLs').replaceChildren();entryCo(i);line(i);$('ent').showModal();
  if(!i)$('eP').focus();else $('eLs').querySelector('.q').focus();
}
function entryCo(i){
  const team=coNow(),p=places(team);partyList(en==='in'?(i&&(lastBuy(i)?.party||i.supplier))||last.supplier:last.branch);
  fill('locL',p.length?p:[MAIN]);$('eL').value=[last.loc,i&&lots(i).find(x=>x.q>0)?.loc,p[0]].find(x=>x&&(p.includes(x)))||MAIN;
  fill('itemL',items.filter(x=>x.teamId===team).map(label).sort((a,b)=>a.localeCompare(b)));fill('reqL',used(team,'reqBy'));fill('docL',used(team,'doctor'));fill('depL',used(team,'dept'));fill('unitL',UNITS);
}
function line(i){
  const buy=en==='in',f=(t,c,p={},w='')=>{const n=el(p.select?'select':'input',{className:c,...(p.select?{}:p)});return[el('label',{className:w},t,n),n];},num={type:'number',step:'any',min:0,max:99999999,inputMode:'decimal'};
  const[a,n]=f('Item','n',{maxLength:180,autocomplete:'off',placeholder:'Name or code'},'item');n.setAttribute('list','itemL');
  const[b,q]=f('Quantity','q',num),[c,u]=f('Unit','u',{maxLength:20,value:'pcs'}),[d,free]=f('Free (FOC)','free',num),[g,price]=f('Unit cost (BD)','price',num),[h,exp]=f('Expiry','exp',{type:'date',max:'2100-12-31'}),[k,bat]=f('Batch','bat',{select:true}),[y,cat]=f('Category','cat',{select:true});
  catList(cat,coNow(),'');cat.onchange=()=>{if(cat.value===NEWP){cat.value='';catForm(coNow(),'',n=>document.querySelectorAll('#eLs .cat').forEach(z=>catList(z,coNow(),z===cat?n:z.value)));}};
  u.setAttribute('list','unitL');const note=el('p',{className:'ln-n'}),tot=el('b',{className:'ln-t'}),x=el('button',{type:'button',className:'ln-x',textContent:'Remove',onclick(){box.remove();if(!$('eLs').children.length)line();totals();}});
  const box=el('div',{className:'ln '+(buy?'in':'out')},a,b,...(buy?[d,g,h,c,y]:[k]),el('div',{className:'ln-e'},tot,x),note);
  box.read=()=>{const it=lookup(coNow(),n.value);return{box,it,text:n.value.trim(),q:R(+q.value||0),free:buy?R(+free.value||0):0,price:price.value===''?null:+price.value,exp:buy?exp.value:k.hidden?ANY:bat.value,unit:u.value.trim(),cat:cat.value,raw:q.value+free.value+price.value};};
  const look=()=>{const v=box.read(),loc=$('eL').value.trim();c.hidden=y.hidden=!!v.it||!v.text;box.classList.toggle('new',!c.hidden);note.className='ln-n';note.replaceChildren();k.hidden=true;
    if(v.it&&buy){const z=lastBuy(v.it);note.append(el('span',{textContent:z?`Last bought at BD ${bd(z.cost)} on ${showDate(z.date)}`:'First purchase of this item'}));}
    else if(v.it){const l=batches(bat,v.it,loc,'Nearest expiry first');k.hidden=!l.some(x=>x.exp);const s=S[v.it.$id];note.append(el('span',{textContent:`In stock here: ${withUnit(sum(l),v.it)}`}),' ',el('span',{textContent:s.cost==null?'No purchase cost yet':`Purchase cost BD ${bd(s.cost)} each`}));}
    else if(v.text){note.append(el('span',{textContent:buy?'New item. It will be added to your list.':'This item is not in your list.'}));if(!buy)note.className='ln-n bad';}totals();};
  n.onchange=()=>{const v=box.read();if(v.it&&buy){const z=lastBuy(v.it);if(z&&price.value==='')price.value=z.cost;if(!$('eP').value)partyList(z?.party||v.it.supplier);}look();};n.oninput=look;box.look=look;
  box.show=v=>{tot.textContent=v==null?'':'BD '+bd(v);};
  $('eLs').append(box);if(i){n.value=label(i);n.onchange();}else look();return box;
}
const lines=()=>[...$('eLs').children].map(b=>b.read());
function totals(){let t=0;for(const v of lines()){const w=en==='in'?(v.price==null?null:v.q*v.price):v.it&&S[v.it.$id].cost!=null&&v.q?v.q*S[v.it.$id].cost:null;v.box.show(w);t+=w||0;}$('eSum').textContent='BD '+bd(t);}
$('eF').addEventListener('input',()=>{$('eErr').textContent='';totals();});$('eL').oninput=()=>[...$('eLs').children].forEach(b=>b.look());
$('eAdd').onclick=()=>{line().querySelector('.n').focus();};$('eX').onclick=()=>$('ent').close();
$('buy').onclick=()=>entry('in');$('sell').onclick=()=>entry('out');
$('eP').onchange=()=>{if($('eP').value===NEWP){$('eP').value='';party(partyKind(),null,n=>partyList(n));}};
$('eF').onsubmit=async e=>{
  e.preventDefault();const buy=en==='in',team=coNow(),t=k=>$(k).value.trim(),bad=(m,b)=>{$('eErr').textContent=m;b?.scrollIntoView({block:'center'});};
  const l=lines().filter(v=>v.text||v.raw),loc=placeName(team,t('eL')),who=$('eP').value;
  if(!who){bad(buy?'Choose the supplier.':'Choose the branch.');return;}if(!loc){bad('Enter a location.');return;}if(!$('eD').value||$('eD').value>T){bad('The date cannot be in the future.');return;}if(!l.length){bad('Add at least one item.');return;}
  const need=new Map();
  for(const v of l){const nm=v.it?.name||v.text;
    if(!v.text){bad('Choose the item on every line.',v.box);return;}if(!buy&&!v.it){bad(`${nm}: this item is not in your list.`,v.box);return;}
    if(!(v.q+v.free>0)){bad(`${nm}: enter the quantity.`,v.box);return;}if(buy&&!v.it&&!v.cat){bad(`${nm}: choose a category.`,v.box);return;}if(buy&&v.q>0&&v.price==null){bad(`${nm}: enter the unit cost. Type 0 if it was free.`,v.box);return;}
    if(!buy)for(const b of new Set([ANY,v.exp])){const k=v.it.$id+'|'+b,a=lots(v.it,loc),has=b?sum(a.filter(x=>x.q>0&&x.exp===(b===NODATE?'':b))):sum(a),q=R((need.get(k)||0)+v.q);need.set(k,q);if(q>has){bad(`${nm}: only ${withUnit(Math.max(0,has),v.it)} there.`,v.box);return;}}
  }
  const b=$('eF').querySelector('.main'),n=l.length;b.disabled=true;last={...last,loc,[partyKind()]:who};let i=0;
  const head=buy?{party:who,inv:t('eInv'),po:t('ePo'),reqDate:$('eRd').value,reqBy:t('eRb'),doctor:t('eDr'),dept:t('eDp')}:{party:who,inv:t('eInv')};
  try{if(!buy){b.textContent='Saving…';$('eInv').value=head.inv=await saleInv(head.inv,team);}
    for(const v of l){b.textContent=`Saving ${++i} of ${n}…`;
      const it=v.it||lookup(team,v.text)||await patient(()=>saveItem({teamId:team,name:v.text.slice(0,120),code:'',category:v.cat,unit:v.unit,min:null,supplier:who,notes:''}));
      await patient(()=>saveMove(it,{kind:en,loc,date:$('eD').value,note:t('eN'),qty:R(v.q+v.free),exp:v.exp,...(buy?{free:v.free,cost:v.q?v.price:0}:{}),...head}));v.box.remove();}
    $('ent').close();draw();if($('det').open){const d=items.find(x=>x.$id===shownId);if(d)details(d);}say(buy?`Purchase saved: ${n} item${n===1?'':'s'}.`:`Sold to ${who}: ${n} item${n===1?'':'s'}. Invoice ${head.inv}.`);
  }catch(x){if(x.taken){b.disabled=false;b.textContent='Save';bad(x.message,$('eInv'));$('eInv').focus();return;}draw();fill('itemL',items.filter(y=>y.teamId===team).map(label));bad(`${i>1?`${i-1} saved. The items below are not saved yet. `:''}${why(x)}`);}b.disabled=false;b.textContent='Save';
};

/* ---------- saved suppliers and branches ---------- */
let pOld=null,pDone=null;
function party(k,p,done){
  pOld=p;pDone=done||null;$('paF').dataset.kind=k;$('paT').textContent=k==='supplier'?(p?'Edit supplier':'New supplier'):p?'Edit branch':'New branch';$('paNL').textContent=k==='branch'&&!p?'Name. For several branches, put commas between them.':'Name';
  $('paN').value=p?.name||'';$('paC').value=p?.contact||'';$('paP').value=p?.phone||'';$('paV').value=p?.vat||'';$('paO').value=p?.notes||'';$('paE').textContent='';$('paDel').hidden=!p;$('pa').showModal();
}
$('paF').onsubmit=async e=>{
  e.preventDefault();const k=$('paF').dataset.kind,team=coNow(),b=$('paF').querySelector('.main'),t=i=>$(i).value.trim(),list=k==='branch'&&!pOld?t('paN').split(/[,،\n]/).map(x=>x.trim()).filter(Boolean):[t('paN')];
  if(!list[0]){$('paE').textContent='Enter a name.';return;}
  const dup=list.find((n,x)=>list.findIndex(m=>low(m)===low(n))<x||parties.some(p=>p!==pOld&&p.teamId===team&&p.kind===k&&low(p.name)===low(n)));if(dup){$('paE').textContent=`${dup} is already saved.`;return;}
  b.disabled=true;try{for(const name of list){const v={teamId:team,kind:k,name:name.slice(0,100),contact:t('paC'),phone:t('paP'),vat:t('paV'),notes:t('paO')};
      if(pOld)parties[parties.indexOf(pOld)]=await db.updateDocument(CONFIG.db,PARTIES,pOld.$id,v);else parties.push(await patient(()=>db.createDocument(CONFIG.db,PARTIES,ID.unique(),v,perms(team))));}
    $('pa').close();pDone?.(list[0]);if($('par').open)partyDraw();say('Saved.');}catch(x){$('paE').textContent=why(x);}b.disabled=false;
};
$('paX').onclick=()=>$('pa').close();
$('paDel').onclick=async()=>{if(!confirm(`Delete “${pOld.name}”? This cannot be undone.`))return;try{await db.deleteDocument(CONFIG.db,PARTIES,pOld.$id);parties=parties.filter(p=>p!==pOld);$('pa').close();partyDraw();say('Deleted.');}catch(x){$('paE').textContent=why(x);}};
function partyDraw(){
  const team=coNow();for(const[k,id]of[['supplier','pS'],['branch','pB']]){const a=parties.filter(p=>p.teamId===team&&p.kind===k).sort((x,y)=>x.name.localeCompare(y.name));
    $(id).replaceChildren(...(a.length?a.map(p=>el('li',{},el('div',{},el('strong',{translate:false},p.name),el('small',{translate:false},[p.contact,p.phone,p.vat].filter(Boolean).join(' · '))),el('button',{textContent:'Edit',ariaLabel:'Edit '+p.name,onclick:()=>party(k,p)}))):[el('li',{},k==='supplier'?'No suppliers saved yet.':'No branches saved yet.')]));}
}
$('pty').onclick=()=>{partyDraw();$('par').showModal();};
$('pX').onclick=()=>$('par').close();$('pSA').onclick=()=>party('supplier');$('pBA').onclick=()=>party('branch');

/* ---------- categories: chosen from a list on each item, so the same one is never spelled two ways ---------- */
let cOld='',cTeam='',cDone=null;
function catForm(team,old,done){cTeam=team;cOld=old||'';cDone=done||null;$('caT').textContent=old?'Edit category':'New category';$('caNL').textContent=old?'Name':'Name. For several categories, put commas between them.';$('caN').value=cOld;$('caE').textContent='';$('caDel').hidden=!old;$('ca').showModal();$('caN').focus();}
const catSaved=n=>parties.find(p=>p.kind==='category'&&p.teamId===cTeam&&low(p.name)===low(n)),catItems=(team,n)=>items.filter(i=>i.teamId===team&&low(i.category)===low(n));
$('caF').onsubmit=async e=>{
  e.preventDefault();const b=$('caF').querySelector('.main'),v=$('caN').value.trim(),list=(cOld?[v]:v.split(/[,،\n]/)).map(x=>x.trim().slice(0,60)).filter(Boolean);
  if(!list.length){$('caE').textContent='Enter a name.';return;}const dup=list.find((n,x)=>list.findIndex(m=>low(m)===low(n))<x||low(n)!==low(cOld)&&cats(cTeam).some(c=>low(c)===low(n)));if(dup){$('caE').textContent=`${dup} is already saved.`;return;}
  b.disabled=true;try{
    const old=cOld&&catSaved(cOld);
    if(old)parties[parties.indexOf(old)]=await patient(()=>db.updateDocument(CONFIG.db,PARTIES,old.$id,{name:list[0]}));
    else for(const name of list)parties.push(await patient(()=>db.createDocument(CONFIG.db,PARTIES,ID.unique(),{teamId:cTeam,kind:'category',name},perms(cTeam))));
    if(cOld)for(const i of catItems(cTeam,cOld))await patient(()=>saveItem({category:list[0]},i)); // the items follow the new name
    $('ca').close();draw();cDone?.(list[0]);if($('cas').open)catDraw();say('Saved.');
  }catch(x){$('caE').textContent=why(x);}b.disabled=false;
};
$('caN').oninput=()=>{$('caE').textContent='';};$('caX').onclick=()=>$('ca').close();
$('caDel').onclick=async()=>{
  const n=catItems(cTeam,cOld).length,p=catSaved(cOld);if(n){$('caE').textContent=`${n} item${n===1?' uses':'s use'} this category. Change ${n===1?'it':'them'} first.`;return;}
  if(!p||!confirm(`Delete “${cOld}”? This cannot be undone.`))return;try{await db.deleteDocument(CONFIG.db,PARTIES,p.$id);parties=parties.filter(x=>x!==p);$('ca').close();draw();catDraw();say('Deleted.');}catch(x){$('caE').textContent=why(x);}
};
function catDraw(){const team=coNow(),a=cats(team);$('cL').replaceChildren(...(a.length?a.map(n=>{const k=catItems(team,n).length;return el('li',{},el('div',{},el('strong',{translate:false},n),el('small',{textContent:`${k} item${k===1?'':'s'}`})),el('button',{textContent:'Edit',ariaLabel:'Edit '+n,onclick:()=>catForm(team,n)}));}):[el('li',{},'No categories yet.')]));}
$('cat').onclick=()=>{catDraw();$('cas').showModal();};
$('cX').onclick=()=>$('cas').close();$('cA').onclick=()=>catForm(coNow());
$('iCat').onchange=()=>{if($('iCat').value===NEWP){$('iCat').value='';catForm(coNow(),'',n=>catList($('iCat'),coNow(),n));}};

/* ---------- report between any two dates: opening, purchased, sold to each branch, closing ---------- */
let rp=null;
function report(){
  const team=coNow(),from=$('rA').value,till=$('rU').value,wrong=!from||!till?'Choose both dates.':from>till?'The From date must be before the To date.':'';
  $('rErr').textContent=wrong;$('rBody').hidden=!!wrong;$('rX').hidden=!!wrong;if(wrong)return;
  const mine=moves.filter(x=>x.teamId===team),val=s=>Math.max(0,s.qty)*(s.cost||0);
  const A=calc(mine.filter(x=>x.date<from)),Z=calc(mine.filter(x=>x.date<=till)),mon=mine.filter(x=>x.date>=from&&x.date<=till);work();
  const sold=mon.filter(x=>x.kind==='out'&&x.party),br=[...new Map(sold.map(x=>[low(x.party),x.party])).values()].sort((a,b)=>a.localeCompare(b));
  const rows=items.filter(i=>i.teamId===team).sort((a,b)=>a.name.localeCompare(b.name)).map(i=>{
    const a=A[i.$id],z=Z[i.$id],q=mon.filter(x=>x.itemId===i.$id),b=q.filter(x=>x.kind==='in'),o=q.filter(x=>x.kind==='out'&&x.party),t=(l,f)=>l.reduce((s,x)=>s+(f(x)||0),0);
    const r={i,oq:a.qty,ov:val(a),pq:R(t(b,x=>x.qty)),pf:R(t(b,x=>x.free)),pv:t(b,x=>x.$v),sb:br.map(n=>R(t(o.filter(x=>low(x.party)===low(n)),x=>x.qty))),sq:R(t(o,x=>x.qty)),sv:t(o,x=>x.$v),cq:z.qty,cv:val(z),cost:z.cost};
    r.xq=R(r.cq-r.oq-r.pq+r.sq);r.xv=r.cv-r.ov-r.pv+r.sv;if(Math.abs(r.xv)<.0005)r.xv=0;return r;}).filter(r=>r.oq||r.pq||r.sq||r.cq||r.xq);
  const add=k=>rows.reduce((s,r)=>s+r[k],0);rp={from,till,mon,br,rows,sold};
  const fact=(l,v)=>el('div',{},el('small',{textContent:l}),el('b',{translate:false},'BD '+bd(v)));
  $('rF').replaceChildren(fact('Opening stock',add('ov')),fact('Purchases',add('pv')),fact('Sold, at purchase cost',add('sv')),...(add('xv')?[fact('Counts and write offs',add('xv'))]:[]),fact('Closing stock',add('cv')));
  $('rB').replaceChildren(...(br.length?br.map(n=>{const l=sold.filter(x=>low(x.party)===low(n));return el('li',{},el('div',{},el('strong',{translate:false},n),el('small',{textContent:`${l.length} line${l.length===1?'':'s'}`})),el('span',{className:'tag'},'BD '+bd(l.reduce((s,x)=>s+(x.$v||0),0))));}):[el('li',{},'Nothing sold to a branch in these dates.')]));
  const c=n=>n?qty(n):'',td=(v,o={})=>el('td',{className:'num',...o},v);
  $('rT').replaceChildren(el('thead',{},el('tr',{},...['Item','Opening','Purchased'].map(t=>el('th',{textContent:t})),...br.map(n=>el('th',{translate:false},n)),...['Other','Closing','Unit cost (BD)','Closing value (BD)'].map(t=>el('th',{textContent:t})))),
    el('tbody',{},...rows.map(r=>el('tr',{},el('td',{},el('strong',{translate:false},r.i.name),el('small',{translate:false},r.i.unit||'')),td(c(r.oq)),td(c(r.pq)),...r.sb.map(n=>td(c(n))),td(c(r.xq)),td(qty(r.cq)),td(r.cost==null?'':bd(r.cost)),td(bd(r.cv))))));
  $('rE').hidden=rows.length>0;$('rT').parentElement.hidden=!rows.length;$('rX').hidden=!rows.length;
}
/* quick choices fill the two dates; changing a date by hand makes it a custom range */
const RANGE={month:'This month',prev:'Last month',year:'This year',last:'Last year',all:'All dates',own:'Custom dates'};
function range(k){
  const y=+T.slice(0,4),m=+T.slice(5,7)-1,d=(...x)=>iso(new Date(...x)),first=moves.filter(x=>x.teamId===coNow()).reduce((a,x)=>x.date<a?x.date:a,T);
  const r={month:[d(y,m,1),T],prev:[d(y,m-1,1),d(y,m,0)],year:[d(y,0,1),T],last:[d(y-1,0,1),d(y-1,11,31)],all:[first,T]}[k];if(r)[$('rA').value,$('rU').value]=r;
}
$('rep').onclick=()=>{
  opts($('rQ'),Object.entries(RANGE),$('rQ').value||'month');$('rA').max=$('rU').max=T;
  if($('rQ').value!=='own'||!$('rA').value)range($('rQ').value==='own'?($('rQ').value='month'):$('rQ').value);$('rpt').showModal();report();};
$('rQ').onchange=()=>{range($('rQ').value);if($('rQ').value==='own')$('rA').focus();report();};
$('rA').onchange=$('rU').onchange=()=>{$('rQ').value='own';report();};$('rZ').onclick=()=>$('rpt').close();
$('rX').onclick=async()=>{
  const b=$('rX');b.disabled=true;try{const L=await excel(),wb=L.utils.book_new(),{rows,br,mon,sold,from,till}=rp,n=v=>v==null?'':R(v),by=new Map(items.map(i=>[i.$id,i])),d=s=>s&&s!==NODATE?serial(s):'';
    const put=(name,a,w,...cols)=>{const s=L.utils.aoa_to_sheet(a);s['!cols']=w.map(wch=>({wch}));dates(s,a.length-1,...cols);L.utils.book_append_sheet(wb,s,name);};
    const sum=k=>n(rows.reduce((s,r)=>s+r[k],0));
    put('Report',[[`${co(coNow()).name}: ${showDate(from)} to ${showDate(till)}`],[],['Material name','Unit','Opening qty','Opening amount','Purchased qty','Of which free','Purchase amount',...br,'Total sold','Sold at purchase cost','Other qty','Other amount','Closing qty','Unit cost','Closing amount'],
      ...rows.map(r=>[r.i.name,r.i.unit||'',r.oq,n(r.ov),r.pq,r.pf,n(r.pv),...r.sb,r.sq,n(r.sv),r.xq,n(r.xv),r.cq,n(r.cost),n(r.cv)]),['Total','','',sum('ov'),'','',sum('pv'),...br.map(()=>''),'',sum('sv'),'',sum('xv'),'','',sum('cv')]],[36,9,11,14,12,12,15,...br.map(()=>9),10,20,10,13,11,11,15]);
    put('Purchases',[['Purchase request date','Requested by','Doctor','PO No','Date received','Invoice No','Supplier','Material name','Expiry','Qty','FOC','Price','Unit','Total','Department','Note'],
      ...mon.filter(x=>x.kind==='in').map(x=>{const i=by.get(x.itemId);return[d(x.reqDate),x.reqBy||'',x.doctor||'',x.po||'',d(x.date),x.inv||'',x.party||'',i.name,d(x.exp),R(x.qty-(x.free||0)),x.free||'',x.cost??'',i.unit||'',n(x.$v),x.dept||'',x.note||''];})],[14,18,18,12,13,14,30,36,12,8,8,10,9,11,14,26],'A','E','I');
    put('Sold to branches',[['Date','Branch','Material name','Qty','Unit','Unit purchase cost','Purchase cost','Reference','Note','Entered by'],
      ...sold.map(x=>{const i=by.get(x.itemId);return[d(x.date),x.party,i.name,x.qty,i.unit||'',x.$v==null?'':n(x.$v/x.qty),n(x.$v),x.inv||'',x.note||'',x.who||''];}),[],['Total by branch'],...br.map(b=>['',b,'','','','',n(sold.filter(x=>low(x.party)===low(b)).reduce((s,x)=>s+(x.$v||0),0))])],[13,16,36,8,9,18,14,14,26,18],'A');
    L.writeFile(wb,`stock-report-${from}-to-${till}.xlsx`);say('Downloaded.');
  }catch(x){say(why(x));}b.disabled=false;
};

/* ---------- details and history ---------- */
let long=false,shownId='';
function details(i,more){
  long=!!more;shownId=i.$id;const ed=canEdit(i),s=S[i.$id];$('deT').textContent=i.name;
  const fact=(l,v)=>el('div',{},el('small',{textContent:l}),el('b',{translate:false},v));
  $('deF').replaceChildren(fact('In stock',withUnit(s.qty,i)),fact('Low stock level',i.min==null?'-':withUnit(i.min,i)),fact('Average cost (BD)',s.cost==null?'-':bd(s.cost)),fact('Value (BD)',s.cost==null?'-':bd(Math.max(0,s.qty)*s.cost)),...(lastBuy(i)?[fact('Last purchase cost (BD)',bd(lastBuy(i).cost))]:[]),...(lastBuy(i)?.party||i.supplier?[fact('Supplier',lastBuy(i)?.party||i.supplier)]:[]));$('deN').textContent=i.notes||'';
  const l=lots(i).sort((a,b)=>a.loc.localeCompare(b.loc)||a.exp.localeCompare(b.exp));
  $('deL').replaceChildren(...(l.length?l.map(x=>{const d=x.exp&&diff(T,x.exp);return el('li',{className:x.q<0||d!==''&&d<0?'x':d!==''&&d<=NEAR?'s':''},el('div',{},el('strong',{translate:false},x.loc),el('small',{textContent:x.q<0?'More went out than came in. Use Count to correct it.':x.exp?'Expires '+showDate(x.exp):'No expiry date'})),el('span',{className:'tag'},withUnit(x.q,i)));}):[el('li',{},'Nothing in stock.')]));
  const h=moves.filter(m=>m.itemId===i.$id).reverse(),sign=m=>m.kind==='in'?'+'+qty(m.qty):m.kind==='out'?'-'+qty(m.qty):m.kind==='move'?qty(m.qty):(m.qty>0?'+':'')+qty(m.qty);
  $('deH').replaceChildren(...(h.length?h.slice(0,long?undefined:10).map(m=>el('li',{},el('div',{},el('strong',{},el('span',{textContent:kindOf(m)}),...(m.party?[', ',el('span',{translate:false},m.party)]:m.why?[', ',el('span',{textContent:m.why})]:[])),el('small',{},el('span',{textContent:showDate(m.date)}),el('span',{translate:false},[' ',m.loc+(m.kind==='move'?' → '+m.to:''),m.$v!=null?`BD ${bd(m.$v)}`:'',m.inv,m.doctor,m.note,m.who].filter(Boolean).join(' · ')))),el('span',{className:'tag'},sign(m)),...(ed?[el('button',{textContent:'Undo',ariaLabel:`Undo ${kindOf(m)} ${qty(m.qty)}`,onclick:()=>undo(i,m)})]:[]))):[el('li',{},'No movements yet.')]));
  $('deM').hidden=long||h.length<=10;$('deM').onclick=()=>details(i,true);
  $('deA').hidden=!ed;$('deA').replaceChildren(el('button',{textContent:'Purchase',onclick:()=>entry('in',i)}),el('button',{textContent:'Sell',onclick:()=>entry('out',i)}),...['count','move','off'].map(k=>el('button',{textContent:KIND[k],onclick:()=>move(i,k)})),el('button',{textContent:'Edit item',onclick:()=>edit(i)}));if(!$('det').open)$('det').showModal();
}
async function undo(i,m){if(!confirm('Undo this movement? It is removed from the history.'))return;try{await db.deleteDocument(CONFIG.db,CONFIG.moves,m.$id);moves=moves.filter(x=>x!==m);draw();details(i,long);say('Movement removed.');}catch(x){say(why(x));}}
$('deX').onclick=()=>$('det').close();

/* ---------- Excel: the same columns go out and come back in; Quantity is what is there now ---------- */
const COL=['Company','Item','Code','Category','Unit','Low stock level','Supplier','Location','Quantity','Unit cost (BD)','Expiry date','Notes'];
function dates(ws,n,...cols){for(let r=2;r<=n+1;r++)for(const c of cols){const k=ws[c+r];if(k&&k.t==='n')k.z='dd/mm/yyyy';}}
async function book(rows,hist,file){
  try{const L=await excel(),wb=L.utils.book_new(),ws=L.utils.aoa_to_sheet([COL,...rows]);ws['!cols']=[24,30,14,18,9,15,22,18,10,14,13,34].map(wch=>({wch}));dates(ws,rows.length,'K');L.utils.book_append_sheet(wb,ws,'Stock');
    if(hist){const h=L.utils.aoa_to_sheet([['Date','Company','Item','Code','Movement','Quantity','Unit','Location','To location','Expiry date','Unit cost (BD)','Reason','Note','Entered by','Supplier or branch','Invoice or reference','Free qty','Value at purchase cost'],...hist]);h['!cols']=[13,24,30,14,12,10,9,18,18,13,14,20,30,20].map(wch=>({wch}));dates(h,hist.length,'A','J');L.utils.book_append_sheet(wb,h,'Movements');}
    L.utils.book_append_sheet(wb,L.utils.aoa_to_sheet([['How to fill in'],['Item is needed on every row. A new item also needs a Category.'],['Company can stay empty. If you fill it in, it must be the company you have open.'],['Quantity is how many are there now. The tool adds or takes away the difference, so importing the same file twice changes nothing.'],['Leave Quantity empty to add or change the item only.'],['Use one row for each location and each expiry date.'],[`An empty Location means ${MAIN}.`],['Write dates as day/month/year, for example 31/12/2027.']]),'Help');L.writeFile(wb,file);xlSay('Downloaded.');
  }catch(x){xlSay(why(x),true);}
}
$('xlE').onclick=()=>{
  const list=shown(visible()),ids=new Set(list.map(i=>i.$id)),loc=$('fLoc').value,by=new Map(items.map(i=>[i.$id,i]));
  const rows=list.flatMap(i=>{const l=lots(i,loc).filter(x=>x.q>0),c=S[i.$id].cost;return(l.length?l:[{loc:loc||'',q:0,exp:''}]).map(x=>[co(i.teamId).name,i.name,i.code||'',i.category||'',i.unit||'',i.min??'',i.supplier||'',x.loc,x.q,c==null?'':R(c),x.exp?serial(x.exp):'',i.notes||'']);});
  const hist=moves.filter(m=>ids.has(m.itemId)).map(m=>{const i=by.get(m.itemId);return[serial(m.date),co(m.teamId).name,i.name,i.code||'',kindOf(m),m.kind==='out'?-m.qty:m.qty,i.unit||'',m.loc,m.to||'',m.exp&&m.exp!==NODATE?serial(m.exp):'',m.cost??'',m.why||'',m.note||'',m.who||'',m.party||'',m.inv||'',m.free||'',m.$v==null?'':R(m.$v)];});
  book(rows,hist,`stock-${T}.xlsx`);
};
$('xlM').onclick=()=>book([],null,'stock-template.xlsx');
$('xlI').onclick=()=>$('xlF').click();let plan=null;
$('xlF').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;$('xlP').hidden=true;xlSay('Reading…');
  let rows;try{const L=await excel(),wb=L.read(await f.arrayBuffer(),{raw:true});rows=L.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:true,defval:'',blankrows:true});}catch(x){console.error(x);xlSay('That file could not be read. Use the template, saved as Excel or CSV.',true);return;}
  try{await pull();draw();}catch(x){xlSay(why(x),true);return;}
  const hi=rows.findIndex(r=>r.some(c=>low(c)==='item')&&r.some(c=>low(c)==='quantity'));if(hi<0){xlSay('The column names were not found. Download the template and copy your list into it.',true);return;}
  const at=COL.map(c=>rows[hi].findIndex(h=>low(h)===low(c))),bad=[],good=new Map(),seen=new Set();
  rows.slice(hi+1).forEach((r,k)=>{
    if(!r.some(c=>String(c).trim()))return;const g=j=>at[j]<0?'':r[at[j]],t=(j,n)=>String(g(j)).trim().slice(0,n),line=`Row ${hi+k+2}: `,num=j=>{const s=String(g(j)).replace(/[, ]/g,'');return s===''?null:+s;};
    const mineCo=co(coNow()),cn=t(0,100)||mineCo.name,name=t(1,120),code=t(2,60),min=num(5),q=num(8),cost=num(9),exp=t(10,40)===''?'':readDate(g(10)),loc=t(7,60)||MAIN;
    if(!name){bad.push(line+'the item name is missing.');return;}
    if([min,q,cost].some(n=>n!==null&&!(n>=0))){bad.push(line+'a number is not right. Quantity, cost and low stock level cannot be text or below zero.');return;}
    if(exp===null){bad.push(line+'the expiry date is not a real date.');return;}
    if(low(cn)!==low(mineCo.name)){bad.push(line+`this row is for ${cn}. Choose that company first.`);return;}const c=mineCo;
    const id=[cn,name,code].map(low).join('|'),spot=id+'|'+low(loc)+'|'+exp;if(q!==null&&seen.has(spot)){bad.push(line+'the same item, location and expiry date is already in this file.');return;}if(q!==null)seen.add(spot);
    const old=c&&twin(c.id,name,code),ct=t(3,60);if(!ct&&!old?.category&&!good.has(id)){bad.push(line+'the category is missing.');return;}
    if(!good.has(id)){const had=k=>at[k]>=0,v={name,code};if(ct)v.category=(c&&cats(c.id).find(n=>low(n)===low(ct)))||ct;if(had(4))v.unit=t(4,20);if(had(5))v.min=min;if(had(6))v.supplier=t(6,100);if(had(11))v.notes=t(11,1000);good.set(id,{cn,v,old,q:[],line});}
    if(q!==null)good.get(id).q.push({loc,exp,q:R(q),cost});
  });
  const list=[...good.values()];let neu=0,upd=0,same=0;
  for(const g of list){
    if(!g.old){neu++;g.change=true;g.todo=g.q.filter(x=>x.q);continue;}
    g.change=Object.keys(g.v).some(k=>(g.old[k]??(k==='min'?null:''))!==g.v[k]);
    g.todo=g.q.map(x=>{const l=lots(g.old,x.loc),whole=!x.exp&&g.q.filter(y=>low(y.loc)===low(x.loc)).length===1&&!l.some(y=>y.q>0&&!y.exp),n=whole?sum(l):sum(l.filter(y=>y.exp===x.exp));return{...x,whole,d:R(x.q-n)};}).filter(x=>x.d);
    if(g.change||g.todo.length)upd++;else same++;
  }
  plan={list:list.filter(g=>g.change||g.todo.length)};xlSay('');$('xlP').hidden=false;const n=plan.list.length;
  $('xlS').textContent=[`${neu} new`,`${upd} to update`,`${same} already the same`,bad.length?`${bad.length} with a problem (these are skipped)`:''].filter(Boolean).join(', ')+'.';
  $('xlErr').replaceChildren(...bad.map(b=>el('li',{textContent:b})));$('xlGo').hidden=!n;$('xlGo').disabled=false;$('xlGo').textContent=`Import ${n} item${n===1?'':'s'}`;
};
$('xlGo').onclick=async()=>{
  const{list}=plan,team=coNow();$('xlGo').disabled=true;const fail=[];let n=0;
  for(const g of list){xlSay(`Importing ${++n} of ${list.length}…`);
    try{const i=g.old&&items.find(x=>x.$id===g.old.$id),r=g.change?await patient(()=>saveItem(i?g.v:{category:'',unit:'',min:null,supplier:'',notes:'',...g.v,teamId:team},i)):i;
      for(const x of g.todo){const d=g.old?x.d:x.q,loc=places(team).find(p=>low(p)===low(x.loc))||x.loc;
        await patient(()=>saveMove(r,d>0?{kind:'count',loc,qty:d,exp:x.exp||NODATE,cost:x.cost,note:'Excel'}:{kind:'count',loc,qty:d,exp:x.whole?ANY:x.exp||NODATE,note:'Excel'}));}
    }catch(x){fail.push(g.line+why(x));}}
  draw();$('xlErr').replaceChildren(...fail.map(b=>el('li',{textContent:b})));$('xlS').textContent='';$('xlGo').hidden=true;xlSay(`${list.length-fail.length} imported.${fail.length?` ${fail.length} could not be saved.`:''}`,!!fail.length);
};

let pulled=0;
document.addEventListener('visibilitychange',async()=>{T=iso(new Date());if(document.hidden||$('app').hidden||document.querySelector('dialog[open]')||Date.now()-pulled<30000)return;pulled=Date.now();try{await pull();}catch(_){}draw();});
boot(async()=>{await pull();pulled=Date.now();draw();setTimeout(popup);});
