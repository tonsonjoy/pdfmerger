/* EassyOffice watermark remover. PDFium (the engine inside Chrome) lists every object on
   every page; likely watermarks are suggested, and the chosen ones are deleted from the
   file. Objects are matched by a signature (sig), so one choice works on every page. */
import{clean,find}from'./scanclean.js';
const $=id=>document.getElementById(id);
let P,M,F;                                   // engine, its memory, scratch buffer
let doc=0,mem=0,size=0,pass='',name='',nPages=0,cur=0,zoom=1,busy=false,saved=true;
let scan={pages:new Map(),strength:0,on:false},arm=false; // scanned pages: page -> boxes, as fractions of the page
let groups=new Map(),shown=[],chosen=new Set(),units=[],pg=0,W=0,H=0,s=1;

/* ---------- engine helpers ---------- */
const at=i=>F+i*4,f32=(i=0)=>M.HEAPF32[(F>>2)+i],i32=(i=0)=>M.HEAP32[(F>>2)+i],u32=(i=0)=>M.HEAPU32[(F>>2)+i];
const wait=(t=0)=>new Promise(r=>setTimeout(r,t));
async function engine(){
  if(P)return;
  const[{init},bin]=await Promise.all([import('../vendor/pdfium/pdfium.js'),fetch('vendor/pdfium/pdfium.wasm').then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer();})]);
  const p=await init({wasmBinary:bin});p.PDFiumExt_Init();M=p.pdfium;F=M._malloc(8192);P=p;
}
const matrix=o=>{P.FPDFPageObj_GetMatrix(o,F);return[0,1,2,3,4,5].map(f32);};
const mul=(a,b)=>[a[0]*b[0]+a[1]*b[2],a[0]*b[1]+a[1]*b[3],a[2]*b[0]+a[3]*b[2],a[2]*b[1]+a[3]*b[3],a[4]*b[0]+a[5]*b[2]+b[4],a[4]*b[1]+a[5]*b[3]+b[5]];
const fillOf=o=>P.FPDFPageObj_GetFillColor(o,at(0),at(1),at(2),at(3))?[0,1,2,3].map(u32):[0,0,0,255];
const utf16=(get)=>{const n=get(0,0);if(n<=2)return'';const b=M._malloc(n+2);get(b,n);const t=M.UTF16ToString(b);M._free(b);return t.replace(/[\r\n\0\ufffe]+/g,' ');};
function device(p,w,h,l,b,r,t){ // page points -> points from the top left, as the reader sees it
  const k=20,q=(x,y)=>{P.FPDF_PageToDevice(p,0,0,Math.round(w*k),Math.round(h*k),0,x,y,at(0),at(1));return[i32(0)/k,i32(1)/k];};
  const a=q(l,b),c=q(r,t);return[Math.min(a[0],c[0]),Math.min(a[1],c[1]),Math.max(a[0],c[0]),Math.max(a[1],c[1])];
}
const boxOf=(p,w,h,o)=>P.FPDFPageObj_GetBounds(o,at(0),at(1),at(2),at(3))?device(p,w,h,f32(0),f32(1),f32(2),f32(3)):null;

/* ---------- what is on a page ---------- */
const WORDS=/^\W*(strictly |private (and|&) |company |internal |not |do not |final |first |rough )?(confidential|draft|sample|specimen|copy|original|duplicate|void|cancelled|canceled|watermark|internal use only|for internal use|private|proof|preview|unpaid|paid|expired|for review( only)?|for approval|uncontrolled( copy)?|controlled( copy)?|urgent)\b.{0,24}$/i;
function marked(o){ // Acrobat, Word and others label their watermarks inside the file
  for(let i=0,n=P.FPDFPageObj_CountMarks(o);i<n;i++){
    const m=P.FPDFPageObj_GetMark(o,i);if(!m||!P.FPDFPageObjMark_GetName(m,F,400,F+400))continue;
    const t=M.UTF16ToString(F);if(/watermark/i.test(t))return true;
    if(t==='Artifact'&&P.FPDFPageObjMark_GetParamStringValue(m,'Subtype',F,400,F+400)&&/watermark/i.test(M.UTF16ToString(F)))return true;
  }
  return false;
}
function pictureId(o){ // same bytes, same picture
  const n=P.FPDFImageObj_GetImageDataRaw(o,0,0),b=M._malloc(n||1);P.FPDFImageObj_GetImageDataRaw(o,b,n);
  let h=2166136261;const st=Math.max(1,Math.floor(n/4096));for(let i=0;i<n;i+=st)h=Math.imul(h^M.HEAPU8[b+i],16777619);M._free(b);return n+'.'+(h>>>0);
}
const slant=m=>{const a=Math.abs(Math.atan2(m[1],m[0])*180/Math.PI)%90;return a>8&&a<82;};
function inside(form,tp,out={text:'',n:0,id:'',big:0,slant:false},m=matrix(form),depth=0){
  for(let i=0,n=P.FPDFFormObj_CountObjects(form);i<n&&out.n<3000;i++){
    const o=P.FPDFFormObj_GetObject(form,i),t=P.FPDFPageObj_GetType(o);out.n++;
    if(t===1){const q=mul(matrix(o),m);out.text+=utf16((b,k)=>P.FPDFTextObj_GetText(o,tp,b,k));P.FPDFTextObj_GetFontSize(o,F);
      out.big=Math.max(out.big,Math.abs(f32())*Math.hypot(q[2],q[3]));out.slant=out.slant||slant(q);}
    else if(t===3){if(out.id.length<200)out.id+=pictureId(o);out.slant=out.slant||slant(mul(matrix(o),m));}
    else if(t===5&&depth<4)inside(o,tp,out,mul(matrix(o),m),depth+1);
  }
  return out;
}
const near=r=>r.map(v=>Math.round(v/6)).join();
function listUnits(p){ // the page as a list of removable things, each {sig, kind, label, idx, r, pts}
  const w=P.FPDF_GetPageWidthF(p),h=P.FPDF_GetPageHeightF(p),tp=P.FPDFText_LoadPage(p),out=[];let last=null,words=0,sheet=0;const plain=[];
  const centred=r=>{const c=(r[2]-r[0])*(r[3]-r[1])/(w*h);return{mid:Math.abs((r[0]+r[2])/2-w/2)<w*.15&&Math.abs((r[1]+r[3])/2-h/2)<h*.15,cover:c};};
  for(let i=0,n=P.FPDFPage_CountObjects(p);i<n;i++){
    const o=P.FPDFPage_GetObject(p,i),t=P.FPDFPageObj_GetType(o),r=boxOf(p,w,h,o);if(!r){last=null;continue;}
    const mk=marked(o);
    if(t===1){
      const mode=P.FPDFTextObj_GetTextRenderMode(o);if(mode===3||mode===7)continue;
      const text=utf16((b,k)=>P.FPDFTextObj_GetText(o,tp,b,k));if(!text.trim()&&!last)continue;
      const m=matrix(o);P.FPDFTextObj_GetFontSize(o,F);const fs=Math.abs(f32())*Math.hypot(m[2],m[3]),col=fillOf(o),d=Math.atan2(m[1],m[0]),key=[fs.toFixed(1),d.toFixed(2),col].join();
      words+=text.trim().length;
      if(last&&last.key===key){ // one word is often stored as several pieces
        const dx=m[4]-last.m[4],dy=m[5]-last.m[5],off=Math.abs(-Math.sin(d)*dx+Math.cos(d)*dy),run=Math.cos(d)*dx+Math.sin(d)*dy;
        if(off<fs*.15&&run>=0&&run<fs*Math.max(2,last.piece*1.1+1)){last.text+=text;last.piece=text.length;last.idx.push(i);last.m=m;last.mk=last.mk||mk;last.r=[Math.min(last.r[0],r[0]),Math.min(last.r[1],r[1]),Math.max(last.r[2],r[2]),Math.max(last.r[3],r[3])];continue;}
      }
      last={kind:'text',text,key,m,fs,col,idx:[i],r,mk,piece:text.length,ang:Math.round(d*180/Math.PI)};out.push(last);continue;
    }
    last=null;const c=centred(r);
    if(t===3){
      const see=!!P.FPDFPageObj_HasTransparency(o)||seeThrough(o,p);if(!see&&c.cover>.02){sheet+=c.cover;words=0;}
      const u={kind:'picture',label:'Picture',sig:'i|'+pictureId(o),idx:[i],r,mk,see,pts:(see?1:0)+(c.mid?1:0)+(c.cover>.05&&c.cover<.9?1:0)-(c.cover>=.9?1:0)};out.push(u);if(!see&&c.cover>.02)plain.push(u);
    }else if(t===5){
      const q=inside(o,tp),see=!!P.FPDFPageObj_HasTransparency(o),tx=q.text.trim().replace(/\s+/g,' ');words+=tx.length;
      const body=!mk&&(tx.length>200||q.n>400);
      out.push({kind:tx?'text':'picture',label:tx||'Picture or logo',body,sig:`f|${q.n}|${tx.slice(0,120)}|${q.id.slice(0,200)}|${tx||q.id?'':near(r)}`,idx:[i],r,mk,see,
        pts:body?-9:tx?(q.slant&&q.big>=18?2:0)+(see?1:0)+(WORDS.test(tx)?2:0)+(q.big>=36?1:0):(see?1:0)+(q.slant?1:0)+(c.mid?1:0)+(c.cover>.05&&c.cover<.9?1:0)});
    }else if(t===2||t===4){
      if(c.cover>.97)continue;const a=fillOf(o)[3],see=a<235||!!P.FPDFPageObj_HasTransparency(o);
      out.push({kind:'shape',label:'Drawn shape',sig:`p|${t===2?P.FPDFPath_CountSegments(o):0}|${near(r)}`,idx:[i],r,mk,see,pts:(see?1:0)+(c.mid&&c.cover>.05&&c.cover<.9?1:0)});
    }
  }
  P.FPDFText_ClosePage(tp);
  for(const u of out)if(u.text!=null){
    const x=u.label=u.text.replace(/\s+/g,' ').trim(),sl=slant(u.m),a=u.col[3],light=(u.col[0]*3+u.col[1]*6+u.col[2])/10;u.see=a<235;
    const loose=sl||a<250||u.fs>=36; // stand-out text is matched anywhere; ordinary words only in the same spot
    u.sig=`t|${x}|${loose?u.ang:u.fs.toFixed(0)+'|'+near(u.r)}`;
    u.pts=(sl&&u.fs>=18?2:0)+(u.see?1:0)+(WORDS.test(x)?2:0)+(u.fs>=36?1:0)+(light>150&&light<250&&u.fs>=18?1:0);
  }
  for(let i=0,n=P.FPDFPage_GetAnnotCount(p);i<n;i++){
    const a=P.FPDFPage_GetAnnot(p,i),t=P.FPDFAnnot_GetSubtype(a);
    if((t===13||t===24)&&P.FPDFAnnot_GetRect(a,F)){const r=device(p,w,h,f32(0),f32(3),f32(2),f32(1)),c=utf16((b,k)=>P.FPDFAnnot_GetStringValue(a,'Contents',b,k)).trim();
      out.push({kind:'stamp',label:c||(t===24?'Watermark':'Stamp'),sig:`a|${t}|${c}|${Math.round(r[2]-r[0])}|${Math.round(r[3]-r[1])}`,annot:i,idx:[],r,mk:t===24,see:true,pts:2});}
    P.FPDFPage_CloseAnnot(a);
  }
  const list=out.filter(u=>u.label);list.scan=sheet>.7&&words<40;if(list.scan){list.sheets=plain;for(const u of plain){u.body=true;u.pts=-9;}}return list;
}
function seeThrough(o,p){ // pictures with their own transparency
  const b=P.FPDFImageObj_GetRenderedBitmap?P.FPDFImageObj_GetRenderedBitmap(doc,p,o):0;if(!b)return false;
  let clear=0,n=0;if(P.FPDFBitmap_GetFormat(b)===4){const w=P.FPDFBitmap_GetWidth(b),h=P.FPDFBitmap_GetHeight(b),st=P.FPDFBitmap_GetStride(b),d=P.FPDFBitmap_GetBuffer(b);
    // the corners of a turned picture are empty too, so only the middle counts
    for(let y=1;y<16;y++)for(let x=1;x<16;x++){n++;if(M.HEAPU8[d+Math.floor(h*(.3+y/40))*st+Math.floor(w*(.3+x/40))*4+3]<235)clear++;}}
  P.FPDFBitmap_Destroy(b);return n>0&&clear>n*.1;
}

/* ---------- look through the whole file ---------- */
async function survey(tell){
  groups=new Map();scan={pages:new Map(),strength:0,on:false};const cv=document.createElement('canvas');let scans=0,t=performance.now();
  for(let i=0;i<nPages;i++){
    const p=P.FPDF_LoadPage(doc,i);if(!p)continue;const us=listUnits(p);
    if(us.scan){scans++;const over=us.filter(u=>!u.body);hide(p,over,true);const k=1100/Math.max(P.FPDF_GetPageWidthF(p),P.FPDF_GetPageHeightF(p));paint(p,cv,k);hide(p,over,false);
      scan.pages.set(i,find(cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data,cv.width,cv.height,72*k));t-=99;}
    for(const u of us){let g=groups.get(u.sig);if(!g)groups.set(u.sig,g={sig:u.sig,kind:u.kind,label:u.label,pages:new Set(),n:0,pts:u.pts,mk:false,see:false,body:u.body});
      g.pages.add(i);g.n++;g.pts=Math.max(g.pts,u.pts);g.mk=g.mk||u.mk;g.see=g.see||u.see;}
    P.FPDF_ClosePage(p);
    if(performance.now()-t>120){tell(i+1);await wait();t=performance.now();}
  }
  const often=g=>nPages>1&&g.pages.size>=Math.max(2,nPages*.6);
  const all=[...groups.values()].filter(g=>!g.body);
  for(const g of all){g.score=g.mk?9:g.pts>0?g.pts+(often(g)?1:0):0;}
  shown=all.filter(g=>g.score>=2&&(g.mk||g.kind==='text'||g.kind==='stamp'||often(g)||g.see)).sort((a,b)=>b.score-a.score||b.pages.size-a.pages.size).slice(0,12);
  chosen=new Set(shown.filter(g=>g.score>=3&&(g.mk||g.kind!=='stamp')).map(g=>g.sig));
  scan.on=[...scan.pages.values()].some(b=>b.length);return scans;
}

/* ---------- drawing ---------- */
function paint(p,cv,scale){
  const w=Math.max(1,Math.round(P.FPDF_GetPageWidthF(p)*scale)),h=Math.max(1,Math.round(P.FPDF_GetPageHeightF(p)*scale)),n=w*h*4;
  const m=M._malloc(n);if(!m)throw Error('memory');const b=P.FPDFBitmap_CreateEx(w,h,4,m,w*4);
  P.FPDFBitmap_FillRect(b,0,0,w,h,0xffffffff);P.FPDF_RenderPageBitmap(b,p,0,0,w,h,0,0x01|0x10);
  cv.width=w;cv.height=h;cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(M.HEAPU8.subarray(m,m+n)),w,h),0,0);
  P.FPDFBitmap_Destroy(b);M._free(m);
}
function hide(p,us,off){ // hide or show the chosen things without changing the file
  for(const u of us){for(const i of u.idx)P.FPDFPageObj_SetIsActive(P.FPDFPage_GetObject(p,i),!off);
    if(u.annot!=null){const a=P.FPDFPage_GetAnnot(p,u.annot),f=P.FPDFAnnot_GetFlags(a);P.FPDFAnnot_SetFlags(a,off?f|2:u.flags??f);if(off&&u.flags==null)u.flags=f;P.FPDFPage_CloseAnnot(a);}}
}
const picked=us=>us.filter(u=>chosen.has(u.sig));
function openPage(){
  if(pg)P.FPDF_ClosePage(pg);pg=P.FPDF_LoadPage(doc,cur);W=P.FPDF_GetPageWidthF(pg);H=P.FPDF_GetPageHeightF(pg);units=listUnits(pg);
  $('pg').value=cur+1;$('pg').max=nPages;$('np').textContent=nPages;$('prev').disabled=!cur;$('next').disabled=cur>=nPages-1;draw();
}
function draw(){
  const w=Math.max($('so').clientWidth,$('se').clientWidth)-(innerWidth>800?34:22);s=w/W*zoom;const k=s*Math.min(devicePixelRatio||1,2,5000/(Math.max(W,H)*s));
  const go=cv=>{paint(pg,cv,k);cv.style.width=W*s+'px';cv.style.height=H*s+'px';};
  go($('co'));const gone=picked(units);hide(pg,gone,true);go($('ce'));const bx=boxes(cur);if(bx.length)cleaned(pg,$('ce'),bx);hide(pg,gone,false);
  $('marks').replaceChildren(...gone.map(u=>{const d=document.createElement('i');place(d,u.r);return d;}),...(units.scan?scan.pages.get(cur)||[]:[]).map(b=>{const d=document.createElement('i');d.className=scan.on?'':'off';place(d,[b[0]*W,b[1]*H,b[2]*W,b[3]*H]);return d;}));$('zv').textContent=Math.round(zoom*100)+'%';
}
const boxes=i=>scan.on?scan.pages.get(i)||[]:[];
function cleaned(p,cv,bx){ // clean at scan size, then shrink, so the preview matches the file
  const o=document.createElement('canvas'),k=Math.max(cv.width/P.FPDF_GetPageWidthF(p),Math.min(200/72,4200/Math.max(P.FPDF_GetPageWidthF(p),P.FPDF_GetPageHeightF(p))));paint(p,o,k);
  const c=o.getContext('2d'),w=o.width,h=o.height,m=c.getImageData(0,0,w,h);clean(m.data,w,h,bx.map(b=>[b[0]*w,b[1]*h,b[2]*w,b[3]*h]),72*k,scan.strength);c.putImageData(m,0,0);
  const q=cv.getContext('2d');q.imageSmoothingQuality='high';q.drawImage(o,0,0,cv.width,cv.height);o.width=0;
}
const scanCount=()=>[...scan.pages.values()].filter(b=>b.length).length,ready=()=>chosen.size>0||scan.on&&scanCount()>0;
const place=(el,r)=>{el.style.transform=`translate(${r[0]*s}px,${r[1]*s}px)`;el.style.width=(r[2]-r[0])*s+'px';el.style.height=(r[3]-r[1])*s+'px';};
const say=t=>{$('msg').textContent=t||'';};
const pagesText=g=>g.pages.size===nPages?(nPages===1?'on the only page':`on all ${nPages} pages`):g.pages.size===1?`on page ${[...g.pages][0]+1}`:`on ${g.pages.size} of ${nPages} pages`;
function list(){
  $('found').replaceChildren(...shown.map(g=>{
    const li=document.createElement('li'),l=document.createElement('label'),c=document.createElement('input'),b=document.createElement('b'),sp=document.createElement('span'),v=document.createElement('button');
    c.type='checkbox';c.checked=chosen.has(g.sig);c.onchange=()=>{c.checked?chosen.add(g.sig):chosen.delete(g.sig);saved=false;refresh();};
    b.textContent=g.kind==='text'?`“${g.label.length>60?g.label.slice(0,60)+'…':g.label}”`:g.label;b.dir='auto';
    sp.textContent=pagesText(g)+(g.n>g.pages.size?`, ${g.n} places`:'');l.append(c,b,sp);
    v.textContent='Show';v.setAttribute('aria-label','Show '+b.textContent);v.onclick=()=>{if(!g.pages.has(cur)){cur=[...g.pages][0];openPage();}const u=units.find(u=>u.sig===g.sig);if(u){$('hov').hidden=false;place($('hov'),u.r);$('so').scrollTop=(u.r[1]+u.r[3])/2*s-$('so').clientHeight/2;}};
    li.append(l,v);return li;}));
  $('none').hidden=!!shown.length||scan.pages.size>0;panel();$('save').disabled=!ready();
}
function panel(){
  const n=scan.pages.size,c=scanCount();$('scanp').hidden=!n;if(!n)return;$('scanon').checked=scan.on&&c>0;$('scanon').disabled=!c;
  $('scant').textContent=c?(c===1?`on page ${[...scan.pages].find(([,b])=>b.length)[0]+1}`:`on ${c} of ${n} scanned pages`):'none found yet';
  $('scanh').textContent=c?'It is filled with the paper colour. Dark text is kept.':'If you can see one, draw a box round it on the Before page.';$('scanx').disabled=!c;
}
function addBox(b){const to=$('scanall').checked?[...scan.pages.keys()]:[cur];for(const i of to)scan.pages.set(i,[...scan.pages.get(i),b]);scan.on=true;saved=false;panel();refresh();}
function refresh(){draw();$('save').disabled=!ready();}

/* ---------- controls ---------- */
const on=(id,ev,fn)=>$(id).addEventListener(ev,fn);
const hit=e=>{const b=$('stage').getBoundingClientRect(),x=(e.clientX-b.left)/s,y=(e.clientY-b.top)/s;let best=null,score=1/0;
  for(const u of units){const r=u.r;if(u.body||x<r[0]-2||x>r[2]+2||y<r[1]-2||y>r[3]+2)continue;const a=(r[2]-r[0]+3)*(r[3]-r[1]+3);if(a<=score){best=u;score=a;}}return best;};
on('stage','pointermove',e=>{if(e.pointerType==='touch')return;const u=hit(e);$('hov').hidden=!u;if(u)place($('hov'),u.r);});
on('stage','pointerleave',()=>{$('hov').hidden=true;});
let box=null,drew=false;
const frac=e=>{const b=$('stage').getBoundingClientRect();return[Math.min(1,Math.max(0,(e.clientX-b.left)/b.width)),Math.min(1,Math.max(0,(e.clientY-b.top)/b.height))];};
const setArm=v=>{arm=v;$('scand').setAttribute('aria-pressed',v);$('stage').classList.toggle('arm',v);if(v){$('panes').dataset.show='orig';document.querySelectorAll('.switch button').forEach(x=>x.setAttribute('aria-pressed',x.dataset.v==='orig'));draw();}};
on('stage','pointerdown',e=>{drew=false;if(e.button||!units.scan||e.pointerType!=='mouse'&&!arm)return;box={a:frac(e)};$('stage').setPointerCapture(e.pointerId);e.preventDefault();});
on('stage','pointermove',e=>{if(!box)return;const b=frac(e),a=box.a;box.r=[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])];$('hov').hidden=false;place($('hov'),[box.r[0]*W,box.r[1]*H,box.r[2]*W,box.r[3]*H]);});
on('stage','pointerup',()=>{const r=box?.r;box=null;if(!r||(r[2]-r[0])*W*s<8||(r[3]-r[1])*H*s<8)return;drew=true;$('hov').hidden=true;setArm(false);addBox(r);say('The box is filled with the paper colour. Check the After page.');});
on('stage','pointercancel',()=>{box=null;$('hov').hidden=true;});
on('scanon','change',()=>{scan.on=$('scanon').checked;saved=false;refresh();});
on('scand','click',()=>{if(!units.scan){cur=[...scan.pages.keys()][0];openPage();}setArm(!arm);say(arm?'Drag a box round the watermark on the Before page.':'');});
on('scanw','click',()=>addBox([0,0,1,1]));
on('scanx','click',()=>{for(const k of scan.pages.keys())scan.pages.set(k,[]);saved=false;panel();refresh();});
let st;on('scans','input',()=>{scan.strength=+$('scans').value;saved=false;clearTimeout(st);st=setTimeout(refresh,120);});
on('stage','click',e=>{
  if(drew){drew=false;return;}
  const u=hit(e);if(!u){say(units.some(u=>u.body)?(units.scan?'This page is a scan. Drag a box round the watermark to fill it with the paper colour.':'This page is stored as one block, so its parts cannot be picked one by one.'):'');return;}
  const g=groups.get(u.sig);if(chosen.has(u.sig)){chosen.delete(u.sig);say('Kept.');}
  else{chosen.add(u.sig);if(!shown.includes(g))shown.push(g);say(`Marked for removal ${pagesText(g)}. Click it again to keep it.`);}
  saved=false;list();refresh();});
const go=i=>{if(i<0||i>=nPages||i===cur){$('pg').value=cur+1;return;}cur=i;$('hov').hidden=true;openPage();$('so').scrollTop=$('se').scrollTop=0;};
on('prev','click',()=>go(cur-1));on('next','click',()=>go(cur+1));on('pg','change',()=>go(($('pg').value|0)-1));
const setZoom=z=>{zoom=Math.min(4,Math.max(.5,z));$('hov').hidden=true;draw();};
on('zi','click',()=>setZoom(zoom*1.25));on('zo','click',()=>setZoom(zoom/1.25));
let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>doc&&!$('app').hidden&&setZoom(zoom),150);});
document.querySelectorAll('.switch button').forEach(b=>b.onclick=()=>{$('panes').dataset.show=b.dataset.v;document.querySelectorAll('.switch button').forEach(x=>x.setAttribute('aria-pressed',x===b));});
for(const[a,b]of[['so','se'],['se','so']])on(a,'scroll',()=>{const x=$(a),y=$(b);if(y.clientHeight&&(Math.abs(y.scrollTop-x.scrollTop)>1||Math.abs(y.scrollLeft-x.scrollLeft)>1)){y.scrollTop=x.scrollTop;y.scrollLeft=x.scrollLeft;}});

/* ---------- open ---------- */
function ask(title){return new Promise(res=>{const d=$('pw');let v=null;$('pwT').textContent=title;$('pwN').textContent=name;$('pwI').value='';
  d.querySelector('form').onsubmit=e=>{e.preventDefault();v=$('pwI').value;d.close();};$('pwC').onclick=()=>d.close();d.onclose=()=>{$('pwI').value='';res(v);};d.showModal();});}
async function openFile(f){
  if(busy)return;busy=true;const m=$('startmsg');m.className='ok';$('app').hidden=true;$('start').hidden=false;
  try{
    m.textContent=P?'Opening…':'Loading the tool. The first time takes a few seconds.';
    try{await engine();}catch(e){console.error(e);throw Error('The tool could not load. Check your connection and try again.');}
    if(pg){P.FPDF_ClosePage(pg);pg=0;}if(doc){P.FPDF_CloseDocument(doc);M._free(mem);doc=0;}
    const b=new Uint8Array(await f.arrayBuffer()),p=M._malloc(b.length);M.HEAPU8.set(b,p);let d=0,pw='';name=f.name;$('pwE').hidden=true;
    for(;;){
      d=P.FPDF_LoadMemDocument(p,b.length,pw);
      if(d){if((P.FPDF_GetDocPermissions(d)>>>0)&8)break;P.FPDF_CloseDocument(d);pw=await ask('This PDF does not allow changes. Enter its owner password to continue.');}
      else if(P.FPDF_GetLastError()===4)pw=await ask('This PDF needs a password');
      else{M._free(p);throw Error(`“${name}” is damaged or is not a PDF.`);}
      if(pw===null){M._free(p);throw Error(`“${name}” was not opened because it needs a password.`);}
      $('pwE').hidden=false;
    }
    nPages=P.FPDF_GetPageCount(d);if(!nPages){P.FPDF_CloseDocument(d);M._free(p);throw Error(`“${name}” has no pages.`);}
    doc=d;mem=p;size=b.length;pass=pw;zoom=1;saved=true;
    const scans=await survey(i=>{m.textContent=`Looking for watermarks: page ${i} of ${nPages}`;});
    cur=0;const first=shown.find(g=>chosen.has(g.sig));if(first)cur=[...first.pages][0];
    m.textContent='';$('start').hidden=true;$('app').hidden=false;$('hov').hidden=true;
    $('scans').value=0;$('scanall').checked=true;setArm(false);
    if(!first&&scans){const k=[...scan.pages].find(([,b])=>b.length);if(k)cur=k[0];}
    $('none').textContent='No watermark was found. If you can see one, click it on the Before page.';
    list();openPage();
    say(P.FPDF_GetSignatureCount(doc)>0?'This PDF has a digital signature. The new copy will no longer count as signed.':'');
  }catch(e){console.error(e);m.className='';m.textContent=e.message;$('start').hidden=false;$('app').hidden=true;}
  busy=false;
}
on('file','change',e=>{const f=e.target.files[0];e.target.value='';if(f)openFile(f);});
const okLeave=()=>saved||confirm('Open another PDF? Choices you have not downloaded will be lost.');
on('open','click',()=>{if(okLeave())$('file').click();});
addEventListener('dragover',e=>{e.preventDefault();document.body.classList.add('over');});
addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('over');});
addEventListener('drop',e=>{e.preventDefault();document.body.classList.remove('over');const f=[...e.dataTransfer.files].find(x=>/\.pdf$/i.test(x.name)||x.type==='application/pdf');if(f&&okLeave())openFile(f);});

/* ---------- clean the scanned picture itself, at its full size ---------- */
async function cleanPicture(d,p,o,bx){
  const b=P.FPDFImageObj_GetBitmap(o);if(!b)throw Error('picture');
  const w=P.FPDFBitmap_GetWidth(b),h=P.FPDFBitmap_GetHeight(b),st=P.FPDFBitmap_GetStride(b),fm=P.FPDFBitmap_GetFormat(b),src=P.FPDFBitmap_GetBuffer(b),n={1:1,2:3,3:4,4:4}[fm];if(!n){P.FPDFBitmap_Destroy(b);throw Error('format');}
  const img=new ImageData(w,h),D=img.data,A=M.HEAPU8;
  for(let y=0,k=0;y<h;y++)for(let x=0,q=src+y*st;x<w;x++,q+=n,k+=4){if(n===1)D[k]=D[k+1]=D[k+2]=A[q];else{D[k]=A[q+2];D[k+1]=A[q+1];D[k+2]=A[q];}D[k+3]=255;}
  P.FPDFBitmap_Destroy(b);
  const m=matrix(o),det=m[0]*m[3]-m[1]*m[2],R=1e4,at2=(fx,fy)=>{P.FPDF_DeviceToPage(p,0,0,R,R,0,Math.round(fx*R),Math.round(fy*R),F,F+8);const X=M.HEAPF64[F>>3]-m[4],Y=M.HEAPF64[(F>>3)+1]-m[5];return[(m[3]*X-m[2]*Y)/det*w,(1-(m[0]*Y-m[1]*X)/det)*h];};
  clean(D,w,h,bx.map(b=>{const a=at2(b[0],b[1]),c=at2(b[2],b[3]);return[Math.min(a[0],c[0]),Math.min(a[1],c[1]),Math.max(a[0],c[0]),Math.max(a[1],c[1])];}),w/(Math.hypot(m[0],m[1])/72),scan.strength);
  const cv=document.createElement('canvas');cv.width=w;cv.height=h;cv.getContext('2d').putImageData(img,0,0);
  const j=new Uint8Array(await(await new Promise(r=>cv.toBlob(r,'image/jpeg',.88))).arrayBuffer()),a=M._malloc(12);cv.width=0;
  const fn=M.addFunction((_,pos,buf,len)=>{if(pos+len>j.length)return 0;M.HEAPU8.set(j.subarray(pos,pos+len),buf);return 1;},'iiiii');
  M.HEAPU32[a>>2]=j.length;M.HEAPU32[(a>>2)+1]=fn;M.HEAPU32[(a>>2)+2]=0;M.HEAPU32[F>>2]=p;
  const ok=P.FPDFImageObj_LoadJpegFileInline(F,1,o,a);M.removeFunction?.(fn);M._free(a);if(!ok)throw Error('jpeg');
}

/* ---------- remove from a fresh copy, reopen the result, compare it with the preview ---------- */
on('save','click',async()=>{
  if(busy)return;busy=true;const b=$('save');b.disabled=true;$('app').inert=true;let d=0,q=0,back=0,p=0;
  try{
    const todo=[...new Set([...[...chosen].flatMap(k=>[...groups.get(k).pages]),...(scan.on?[...scan.pages].filter(([,b])=>b.length).map(([i])=>i):[])])].sort((a,b)=>a-b);let t=0;
    const tick=async(x,i)=>{if(performance.now()-t>120){say(`${x} page ${i+1} of ${todo.length}…`);await wait();t=performance.now();}};
    d=P.FPDF_LoadMemDocument(mem,size,pass);if(!d)throw Error('open');
    for(let i=0;i<todo.length;i++){
      await tick('Cleaning',i);q=P.FPDF_LoadPage(d,todo[i]);const all=listUnits(q),us=picked(all),bx=boxes(todo[i]);
      if(bx.length)for(const o of all.sheets.map(u=>P.FPDFPage_GetObject(q,u.idx[0])))await cleanPicture(d,q,o,bx);
      for(const o of us.flatMap(u=>u.idx).map(k=>P.FPDFPage_GetObject(q,k)))if(P.FPDFPage_RemoveObject(q,o))P.FPDFPageObj_Destroy(o);
      if((bx.length||us.some(u=>u.idx.length))&&!P.FPDFPage_GenerateContent(q))throw Error('generate');
      for(const a of us.filter(u=>u.annot!=null).map(u=>u.annot).sort((a,b)=>b-a))P.FPDFPage_RemoveAnnot(q,a);
      P.FPDF_ClosePage(q);q=0;
    }
    const w=P.PDFiumExt_OpenFileWriter();P.PDFiumExt_SaveAsCopy(d,w);const n=P.PDFiumExt_GetFileWriterSize(w);p=M._malloc(n);P.PDFiumExt_GetFileWriterData(w,p,n);P.PDFiumExt_CloseFileWriter(w);
    const out=M.HEAPU8.slice(p,p+n);back=P.FPDF_LoadMemDocument(p,n,pass);if(!back||P.FPDF_GetPageCount(back)!==nPages)throw Error('reopen');
    const A=document.createElement('canvas'),B=document.createElement('canvas'),bad=[];
    for(let i=0;i<todo.length;i++){
      await tick('Checking',i);const x=P.FPDF_LoadPage(back,todo[i]),y=P.FPDF_LoadPage(doc,todo[i]),us=picked(listUnits(y)),k=Math.min(1,700/Math.max(P.FPDF_GetPageWidthF(x),P.FPDF_GetPageHeightF(x)));
      hide(y,us,true);paint(x,A,k);paint(y,B,k);const bx=boxes(todo[i]);if(bx.length)cleaned(y,B,bx);hide(y,us,false);P.FPDF_ClosePage(x);P.FPDF_ClosePage(y);
      const u=A.getContext('2d').getImageData(0,0,A.width,A.height).data,v=B.getContext('2d').getImageData(0,0,B.width,B.height).data;let c=u.length===v.length?0:1/0;
      for(let j=0;j<u.length;j+=4)if(Math.abs(u[j]-v[j])+Math.abs(u[j+1]-v[j+1])+Math.abs(u[j+2]-v[j+2])>90)c++;if(c>u.length/4*(bx.length?.02:.002))bad.push(todo[i]+1);
    }
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([out],{type:'application/pdf'}));a.download=name.replace(/\.pdf$/i,'')+'-no-watermark.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    saved=true;say(bad.length?`Downloaded, but page ${bad.join(', ')} may look slightly different in the file. Please check it.`:`Downloaded. ${todo.length===1?'1 page was':todo.length+' pages were'} cleaned, and your original file has not been changed.`);
  }catch(e){console.error(e);say('The PDF could not be saved. Untick the last item you chose and try again.');}
  if(q)P.FPDF_ClosePage(q);if(d)P.FPDF_CloseDocument(d);if(back)P.FPDF_CloseDocument(back);if(p)M._free(p);
  $('app').inert=false;b.disabled=!ready();busy=false;
});
