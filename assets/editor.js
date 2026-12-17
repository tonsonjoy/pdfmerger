/* EassyOffice PDF editor. PDFium (the engine inside Chrome) changes the real
   objects in the page, so replaced text and pictures are gone from the file. */
const $=id=>document.getElementById(id);
let P,M,F;                                   // engine, its memory, scratch buffer
let doc=0,orig=0,nPages=0,cur=0,zoom=1,name='',pass='';
let pages={},origPages={},items=[],sel=null,tf=null,dirty=new Set(),saved=true;
let hist=[],pos=0,session=null,busy=false;
const fontChars=new Map(),raster=new Map(),stdFonts={};

/* ---------- engine helpers ---------- */
const f32=(i=0)=>M.HEAPF32[(F>>2)+i],u32=(i=0)=>M.HEAPU32[(F>>2)+i],at=i=>F+i*4;
async function engine(){
  if(P)return;
  const[{init},bin]=await Promise.all([import('../vendor/pdfium/pdfium.js'),fetch('vendor/pdfium/pdfium.wasm').then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer();})]);
  const p=await init({wasmBinary:bin});p.PDFiumExt_Init();M=p.pdfium;F=M._malloc(8192);P=p;
}
const heap=b=>{const p=M._malloc(b.length);M.HEAPU8.set(b,p);return p;};
const wide=s=>{const n=s.length*2+2,p=M._malloc(n);M.stringToUTF16(s,p,n);return p;};
const typeOf=o=>P.FPDFPageObj_GetType(o);
const matrix=o=>{P.FPDFPageObj_GetMatrix(o,F);return[0,1,2,3,4,5].map(f32);};
const bounds=o=>P.FPDFPageObj_GetBounds(o,at(0),at(1),at(2),at(3))?[f32(0),f32(1),f32(2),f32(3)]:null;
const colour=(o,line)=>(line?P.FPDFPageObj_GetStrokeColor:P.FPDFPageObj_GetFillColor)(o,at(0),at(1),at(2),at(3))?[0,1,2,3].map(u32):[0,0,0,255];
const hex=c=>'#'+c.slice(0,3).map(v=>v.toString(16).padStart(2,'0')).join('');
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const setMatrix=(o,m)=>{m.forEach((v,i)=>M.HEAPF32[(F>>2)+i]=v);P.FPDFPageObj_SetMatrix(o,F);};
const indexOf=(pg,o)=>{for(let i=0,n=P.FPDFPage_CountObjects(pg);i<n;i++)if(P.FPDFPage_GetObject(pg,i)===o)return i;return -1;};
const page=i=>pages[i]||(pages[i]=P.FPDF_LoadPage(doc,i));

/* ---------- fonts ---------- */
function fontInfo(o){
  const f=P.FPDFTextObj_GetFont(o);if(!f)return{f:0,name:'',emb:true,fam:'sans',bold:false,ital:false};
  P.FPDFFont_GetBaseFontName(f,F,400);const nm=M.UTF8ToString(F),fl=P.FPDFFont_GetFlags(f);
  return{f,name:nm,emb:P.FPDFFont_GetIsEmbedded(f)===1,
    fam:/cour|mono|consol/i.test(nm)||fl&1?'mono':/times|serif|georgia|garamond|roman|cambria|book/i.test(nm)&&!/sans/i.test(nm)?'serif':/arial|helvet|sans|calibri|verdana|tahoma/i.test(nm)?'sans':fl&2?'serif':'sans',
    bold:/bold|black|heavy|semibold|demi/i.test(nm)||P.FPDFFont_GetWeight(f)>=600,ital:/ital|obliq/i.test(nm)||!!(fl&64)};
}
const LATIN=/^[\x20-\x7e\u00a0-\u00ff\u2013\u2014\u2018-\u201a\u201c-\u201e\u2020-\u2022\u2026\u2030\u2039\u203a\u20ac\u2122\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc]*$/;
const RTL=/[\u0590-\u08ff\ufb1d-\ufeff]/;
function std(fam,b,i){
  const n={sans:['Helvetica','Helvetica-Bold','Helvetica-Oblique','Helvetica-BoldOblique'],serif:['Times-Roman','Times-Bold','Times-Italic','Times-BoldItalic'],mono:['Courier','Courier-Bold','Courier-Oblique','Courier-BoldOblique']}[fam][(b?1:0)+(i?2:0)];
  if(!stdFonts[n])stdFonts[n]=P.FPDFText_LoadStandardFont(doc,n);
  return stdFonts[n];
}

/* ---------- reading the page ---------- */
function setTransform(){ // page points <-> css pixels, including rotated pages
  const pg=page(cur),W=P.FPDF_GetPageWidthF(pg),H=P.FPDF_GetPageHeightF(pg),k=20;
  const d=(x,y)=>{P.FPDF_PageToDevice(pg,0,0,Math.round(W*k),Math.round(H*k),0,x,y,at(0),at(1));return[M.HEAP32[F>>2]/k,M.HEAP32[(F>>2)+1]/k];};
  const o=d(0,0),x=d(1000,0),y=d(0,1000),a=(x[0]-o[0])/1000,b=(x[1]-o[1])/1000,c=(y[0]-o[0])/1000,e=(y[1]-o[1])/1000,det=a*e-b*c;
  const r=v=>Math.abs(v)<1e-3?0:Math.sign(v)*(Math.abs(Math.abs(v)-1)<1e-2?1:Math.abs(v));
  const[A,B,C,E]=[a,b,c,e].map(r),D=A*E-B*C;
  tf={W,H,s:1,out:(px,py)=>[(A*px+C*py+o[0])*tf.s,(B*px+E*py+o[1])*tf.s],
    vec:(dx,dy)=>{dx/=tf.s;dy/=tf.s;return[(E*dx-C*dy)/D,(A*dy-B*dx)/D];},
    in:(sx,sy)=>tf.vec(sx-o[0]*tf.s,sy-o[1]*tf.s)};
  tf.R=[E/D,-B/D];tf.U=[C/D,-A/D]; // which way is right and up for the reader
}
function rectOf(objs){
  let r=null;for(const o of objs){const b=bounds(o);if(!b)continue;
    for(const[x,y]of[[b[0],b[1]],[b[2],b[3]]]){const p=tf.out(x,y);r=r?[Math.min(r[0],p[0]),Math.min(r[1],p[1]),Math.max(r[2],p[0]),Math.max(r[3],p[1])]:[p[0],p[1],p[0],p[1]];}}
  return r;
}
function read(){
  const pg=page(cur),tp=P.FPDFText_LoadPage(pg),out=[],n=P.FPDFPage_CountObjects(pg);let last=null,scan=false,seen=false;
  for(let i=0;i<n;i++){
    const o=P.FPDFPage_GetObject(pg,i);
    P.FPDFPageObj_GetIsActive(o,F);if(!M.HEAPU8[F])continue;
    const t=typeOf(o),ras=raster.get(o);
    if(ras){out.push({kind:'text',objs:[o],spec:ras,ras:true,r:rectOf([o])});last=null;continue;}
    if(t===1){
      const len=P.FPDFTextObj_GetText(o,tp,0,0);const buf=M._malloc(len+2);P.FPDFTextObj_GetText(o,tp,buf,len);
      const s=M.UTF16ToString(buf).replace(/[\r\n\0\ufffe]/g,'');M._free(buf);
      const fi=fontInfo(o);let set=fontChars.get(fi.name);if(!set)fontChars.set(fi.name,set=new Set());for(const c of s)set.add(c);
      const mode=P.FPDFTextObj_GetTextRenderMode(o);if(mode===3||mode===7||!s.trim()&&!last)continue;
      seen=seen||!!s.trim();
      P.FPDFTextObj_GetFontSize(o,F);const fs=f32(),m=matrix(o),size=Math.abs(fs)*Math.hypot(m[2],m[3]);
      const r=rectOf([o]);if(!r)continue;
      const col=mode===1?colour(o,true):colour(o),dir=Math.atan2(m[1],m[0]),key=[fi.name,size.toFixed(1),hex(col),dir.toFixed(2)].join();
      const it={kind:'text',objs:[o],r,key,m,spec:{text:s,font:'orig',size,bold:fi.bold,ital:fi.ital,col},fi,fs};
      /* many PDFs cut one line into pieces: join neighbours on the same baseline */
      if(last&&(last.key===key||!s.trim())){
        const ux=Math.cos(dir),uy=Math.sin(dir),p=last.tail,dx=m[4]-last.m[4],dy=m[5]-last.m[5],off=Math.abs(-uy*dx+ux*dy);
        const horiz=Math.abs(uy)<.02,g1=it.r[0]-p[2],g2=p[0]-it.r[2],gap=horiz&&tf.U[1]>.9?Math.max(g1,g2)/tf.s:99;
        if(off<size*.15&&gap<size*.8&&gap>-size*2){
          const before=g2>g1&&!RTL.test(s+last.parts[0].s);last.parts.push({s,r});
          last.objs.push(o);last.tail=r;last.r=[Math.min(last.r[0],r[0]),Math.min(last.r[1],r[1]),Math.max(last.r[2],r[2]),Math.max(last.r[3],r[3])];
          if(before){last.m=m;last.fs=fs;}continue;
        }
      }
      it.tail=r;it.parts=[{s,r}];out.push(it);last=it;continue;
    }
    last=null;const r=rectOf([o]);if(!r)continue;
    const cover=(r[2]-r[0])*(r[3]-r[1])/(tf.W*tf.H*tf.s*tf.s);
    if(t===3){out.push({kind:'pic',objs:[o],r});if(cover>.7)scan=true;}
    else if(t===2||t===4){if(cover<.97)out.push({kind:'shape',objs:[o],r});}
    else if(t===5)out.push({kind:'group',objs:[o],r,big:cover>.6});
  }
  P.FPDFText_ClosePage(tp);
  for(const i of out)if(i.parts&&i.parts.length>1){ // put the pieces in reading order
    const rtl=i.parts.some(p=>RTL.test(p.s)),gapMin=i.spec.size*(rtl?.35:.15)*tf.s;i.parts.sort((a,b)=>rtl?b.r[2]-a.r[2]:a.r[0]-b.r[0]);
    let t=i.parts[0].s;for(let k=1;k<i.parts.length;k++){const a=i.parts[k-1].r,b=i.parts[k].r,g=rtl?a[0]-b[2]:b[0]-a[2];t+=(g>gapMin&&!/\s$/.test(t)&&!/^\s/.test(i.parts[k].s)?' ':'')+i.parts[k].s;}
    i.spec.text=t.replace(/ {2,}/g,' ').trim();
  }
  items=out.filter(i=>i.kind!=='text'||i.spec.text.trim());
  items.scan=scan&&!seen;items.locked=items.some(i=>i.big)&&!seen;
}

/* ---------- drawing ---------- */
function paint(pg,cv,scale,bg=true){
  const W=P.FPDF_GetPageWidthF(pg),H=P.FPDF_GetPageHeightF(pg),w=Math.max(1,Math.round(W*scale)),h=Math.max(1,Math.round(H*scale)),n=w*h*4;
  const p=M._malloc(n);if(!p)throw Error('memory');const b=P.FPDFBitmap_CreateEx(w,h,4,p,w*4);
  P.FPDFBitmap_FillRect(b,0,0,w,h,0xffffffff);P.FPDF_RenderPageBitmap(b,pg,0,0,w,h,0,0x01|0x10); // annotations, RGB order
  cv.width=w;cv.height=h;cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(M.HEAPU8.subarray(p,p+n)),w,h),0,0);
  P.FPDFBitmap_Destroy(b);M._free(p);
}
function fit(){const w=Math.max($('se').clientWidth,$('so').clientWidth)-(innerWidth>800?34:22);return w/tf.W;}
function show(cv,pg){
  const css=fit()*zoom,dpr=Math.min(devicePixelRatio||1,2,5000/(Math.max(tf.W,tf.H)*css));
  paint(pg,cv,css*dpr);cv.style.width=tf.W*css+'px';cv.style.height=tf.H*css+'px';
}
function drawEdit(){tf.s=fit()*zoom;show($('ce'),page(cur));read();}
function full(){
  setTransform();tf.s=fit()*zoom;
  show($('co'),origPages[cur]||(origPages[cur]=P.FPDF_LoadPage(orig,cur)));drawEdit();
  $('pg').value=cur+1;$('np').textContent=nPages;$('pg').max=nPages;$('prev').disabled=!cur;$('next').disabled=cur>=nPages-1;$('zv').textContent=Math.round(zoom*100)+'%';
  if(items.scan)say('This page is a scan, so its words are part of one picture. Use Add box to cover something and Add text to write over it.');
  else if(items.locked)say('This page is stored as one block. You can move, delete or replace the block, and add new text and pictures on top.');
}
const say=t=>{$('msg').textContent=t||'';};
function place(el,r){el.style.transform=`translate(${r[0]}px,${r[1]}px)`;el.style.width=r[2]-r[0]+'px';el.style.height=r[3]-r[1]+'px';}

/* ---------- selection ---------- */
function pick(it,focus){
  session=null;sel=it||null;$('hov').hidden=true;$('sel').hidden=!it;if(it)place($('sel'),it.r);
  $('hint').hidden=!!it;$('del').hidden=!it;
  $('pText').hidden=it?.kind!=='text';$('pPic').hidden=it?.kind!=='pic';$('pShape').hidden=it?.kind!=='shape'&&it?.kind!=='group';
  if(it?.kind==='text'){
    const s=it.spec;$('txt').value=s.text;$('font').value=s.font;$('font').options[0].disabled=!it.fi;$('size').value=Math.round(s.size*2)/2;
    $('bold').setAttribute('aria-pressed',s.bold);$('ital').setAttribute('aria-pressed',s.ital);$('tcol').value=hex(s.col);
    if(focus){$('txt').focus();$('txt').select();}
  }
  if(it?.kind==='shape'){
    P.FPDFPath_GetDrawMode(it.objs[0],at(0),at(1));const fm=M.HEAP32[F>>2],st=M.HEAP32[(F>>2)+1];
    $('fillL').hidden=!fm;$('lineL').hidden=!st;$('fill').value=hex(colour(it.objs[0]));$('line').value=hex(colour(it.objs[0],true));
  }
  if(it?.kind==='group'){$('fillL').hidden=$('lineL').hidden=true;}
}
const hit=(x,y)=>{let best=null,score=1/0;for(const i of items){const r=i.r,p=3;if(x<r[0]-p||x>r[2]+p||y<r[1]-p||y>r[3]+p)continue;const s=(r[2]-r[0]+4)*(r[3]-r[1]+4)*(i.kind==='text'?.001:1);if(s<=score){best=i;score=s;}}return best;};
const reselect=o=>pick(items.find(i=>i.objs.includes(o)));

/* ---------- history: every change can run forwards and backwards ---------- */
function run(op,keep){
  if(op.page!==cur){cur=op.page;full();}
  op.redo();hist.length=pos;hist.push(op);pos++;after(op,op.focus,keep);
}
function after(op,o,keep){
  dirty.add(op.page);saved=false;drawEdit();
  $('undo').disabled=!pos;$('redo').disabled=pos>=hist.length;
  if(!keep)reselect(o);else{sel=items.find(i=>i.objs.includes(o))||null;$('sel').hidden=!sel;if(sel)place($('sel'),sel.r);}
}
function undo(){if(!pos)return;const op=hist[--pos];if(op.page!==cur){cur=op.page;full();}op.undo();say('');after(op,op.back);}
function redo(){if(pos>=hist.length)return;const op=hist[pos++];if(op.page!==cur){cur=op.page;full();}op.redo();after(op,op.focus);}
const active=(os,v)=>os.forEach(o=>P.FPDFPageObj_SetIsActive(o,v));
function swapOp(old,neu,index){ // hide old objects, show new ones in the same layer
  const pg=page(cur);neu.forEach((o,i)=>{P.FPDFPage_InsertObjectAtIndex(pg,o,Math.min(index+i,P.FPDFPage_CountObjects(pg)));P.FPDFPageObj_SetIsActive(o,false);});
  return{page:cur,focus:neu[0],back:old[0],redo(){active(old,false);active(neu,true);},undo(){active(neu,false);active(old,true);}};
}
function moveOp(objs,T){
  const[a,b,c,d,e,f]=T,D=a*d-b*c,I=[d/D,-b/D,-c/D,a/D,(c*f-d*e)/D,(b*e-a*f)/D];
  const go=t=>objs.forEach(o=>{P.FPDFPageObj_Transform(o,...t);P.FPDFPageObj_TransformClipPath(o,...t);});
  const ks=Math.sqrt(Math.abs(D));
  const meta=k=>objs.forEach(o=>{const r=raster.get(o);if(r)r.size*=k;});
  return{page:cur,focus:objs[0],back:objs[0],redo(){go(T);meta(ks);},undo(){go(I);meta(1/ks);}};
}
function colourOp(o,c,line){
  const old=colour(o,line),set=line?P.FPDFPageObj_SetStrokeColor:P.FPDFPageObj_SetFillColor,nw=[...rgb(c),old[3]||255];
  return{page:cur,focus:o,back:o,redo(){set(o,...nw);},undo(){set(o,...old);}};
}

/* ---------- text ---------- */
function makeText(spec,src,origin){ // src = the item being replaced (or null)
  const base=src?.src||src,fi=base?.fi;let font=0,m,fs;
  const fam=spec.font!=='orig'?spec.font:fi?.fam||'sans';let note='';
  if(spec.font==='orig'&&fi&&fi.f&&spec.bold===fi.bold&&spec.ital===fi.ital){
    const have=fontChars.get(fi.name)||new Set(),miss=[...spec.text].filter(c=>c!==' '&&!have.has(c));
    if(!RTL.test(spec.text)&&(!miss.length||!fi.emb&&LATIN.test(spec.text)))font=fi.f;
    else if(LATIN.test(spec.text))note=`The PDF's own font has no “${miss[0]||'?'}”, so this line uses the closest standard font.`;
  }
  if(!font&&LATIN.test(spec.text))font=std(fam,spec.bold,spec.ital);
  if(base){m=base.m.slice();fs=base.fs;const k=spec.size/base.spec0;m=m.map((v,i)=>i<4?v*k:v);}
  else{fs=spec.size;m=[...tf.R,...tf.U,...origin];}
  if(origin){m[4]=origin[0];m[5]=origin[1];}
  let o;
  if(font){
    o=P.FPDFPageObj_CreateTextObj(doc,font,fs);const w=wide(spec.text);const ok=P.FPDFText_SetText(o,w);M._free(w);
    if(ok){P.FPDFPageObj_SetFillColor(o,...spec.col);setMatrix(o,m);return{o,note};}
  }
  /* other scripts (Arabic, Hindi...) need shaping, which the browser does well: draw them as a sharp picture */
  const px=Math.min(8,Math.max(3,300/72)),cv=document.createElement('canvas'),c=cv.getContext('2d');
  const css=`${spec.ital?'italic ':''}${spec.bold?'700 ':''}${spec.size*px}px ${{sans:'Arial,"Noto Sans Arabic",sans-serif',serif:'"Times New Roman","Noto Naskh Arabic",serif',mono:'"Courier New",monospace'}[fam]}`;
  const rtl=RTL.test(spec.text);c.font=css;const w=Math.ceil(c.measureText(spec.text).width)+8,h=Math.ceil(spec.size*px*1.6);
  cv.width=w;cv.height=h;c.font=css;c.direction=rtl?'rtl':'ltr';c.textAlign='left';c.textBaseline='alphabetic';c.fillStyle=`rgb(${spec.col.slice(0,3)})`;
  if(rtl)c.textAlign='right';c.fillText(spec.text,rtl?w-4:4,spec.size*px*1.15);
  const len=Math.hypot(m[0],m[1])||1,ul=Math.hypot(m[2],m[3])||1,R=[m[0]/len,m[1]/len],U=[m[2]/ul,m[3]/ul],W=w/px,H=h/px,dn=H-spec.size*1.15;
  let x=m[4]-R[0]*4/px,y=m[5]-R[1]*4/px;
  if(rtl&&base){const right=base.right;x=right[0]-R[0]*(W-4/px);y=right[1]-R[1]*(W-4/px);}
  o=P.FPDFPageObj_NewImageObj(doc);fillBitmap(o,c.getImageData(0,0,w,h));
  setMatrix(o,[R[0]*W,R[1]*W,U[0]*H,U[1]*H,x-U[0]*dn,y-U[1]*dn]);raster.set(o,spec);
  return{o,note:note||'This script is placed as a sharp picture so its letters join correctly.'};
}
function textOrigin(it){ // remember what the line looked like, so later edits start from it
  if(it.fi){const r=it.r,q=tf.in(r[2],r[3]),m=it.m,n=Math.hypot(m[0],m[1])||1,d=((q[0]-m[4])*m[0]+(q[1]-m[5])*m[1])/n;
    return{fi:it.fi,m:it.m,fs:it.fs,spec0:it.spec.size,right:[m[4]+m[0]/n*d,m[5]+m[1]/n*d]};}
  return null;
}
function changeText(patch){
  if(!sel||sel.kind!=='text')return;
  if(!session||session.sel!==sel.objs[0]){
    session={old:sel.objs.slice(),spec:{...sel.spec},src:sel.ras?null:textOrigin(sel),live:null,index:indexOf(page(cur),sel.objs[0])+1};
    if(sel.ras&&!session.src){const m=matrix(sel.objs[0]),W=Math.hypot(m[0],m[1]),H=Math.hypot(m[2],m[3]),dn=H-sel.spec.size*1.15,R=[m[0]/W,m[1]/W],U=[m[2]/H,m[3]/H];session.src={m:[...R,...U,m[4]+U[0]*dn,m[5]+U[1]*dn],fs:sel.spec.size,spec0:sel.spec.size,right:[m[4]+m[0]+U[0]*dn,m[5]+m[1]+U[1]*dn]};}
  }
  const s=session;Object.assign(s.spec,patch);if(!s.spec.text.trim()){say('To remove this line completely, use Delete.');return;}
  if(s.live&&hist[pos-1]===s.live){s.live.undo();hist.length=--pos;}
  const{o,note}=makeText({...s.spec},s.src);
  const op=swapOp(s.old,[o],s.index);run(op,true);s.live=op;s.sel=o;
  if(sel){sel.spec={...sel.spec,...s.spec,text:s.spec.text};}
  say(note);
}

/* ---------- pictures ---------- */
function fillBitmap(o,img){
  const{width:w,height:h,data}=img,p=heap(data),H=M.HEAPU8;for(let i=p,e=p+data.length;i<e;i+=4){const r=H[i];H[i]=H[i+2];H[i+2]=r;}
  const b=P.FPDFBitmap_CreateEx(w,h,4,p,w*4);M.HEAPU32[F>>2]=page(cur);const ok=P.FPDFImageObj_SetBitmap(F,1,o,b);P.FPDFBitmap_Destroy(b);M._free(p);if(!ok)throw Error('bitmap');
}
async function makePicture(file,wpt,hpt){
  const bmp=await createImageBitmap(file),k=Math.min(1,2400/Math.max(bmp.width,bmp.height),Math.max(wpt/72*300/bmp.width,hpt/72*300/bmp.height,.05)*1.001);
  const cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(bmp.width*k));cv.height=Math.max(1,Math.round(bmp.height*k));
  const c=cv.getContext('2d',{willReadFrequently:true});c.imageSmoothingQuality='high';c.drawImage(bmp,0,0,cv.width,cv.height);bmp.close();
  const img=c.getImageData(0,0,cv.width,cv.height);let clear=false;for(let i=3;i<img.data.length;i+=4)if(img.data[i]<255){clear=true;break;}
  const o=P.FPDFPageObj_NewImageObj(doc);
  if(clear)fillBitmap(o,img);
  else{
    const b=new Uint8Array(await(await new Promise(r=>cv.toBlob(r,'image/jpeg',.9))).arrayBuffer()),a=M._malloc(12);
    const fn=M.addFunction((_,at,buf,size)=>{if(at+size>b.length)return 0;M.HEAPU8.set(b.subarray(at,at+size),buf);return 1;},'iiiii');
    M.HEAPU32[a>>2]=b.length;M.HEAPU32[(a>>2)+1]=fn;M.HEAPU32[(a>>2)+2]=0;M.HEAPU32[F>>2]=page(cur);
    const ok=P.FPDFImageObj_LoadJpegFileInline(F,1,o,a);M.removeFunction?.(fn);M._free(a);if(!ok)fillBitmap(o,img);
  }
  return{o,ratio:cv.width/cv.height};
}
function upright(r,ratio){ // fit inside a css rectangle, the right way up for the reader
  const w=(r[2]-r[0])/tf.s,h=(r[3]-r[1])/tf.s,W=Math.min(w,h*ratio),H=W/ratio,p=tf.in((r[0]+r[2])/2-W/2*tf.s,(r[1]+r[3])/2+H/2*tf.s);
  return[tf.R[0]*W,tf.R[1]*W,tf.U[0]*H,tf.U[1]*H,p[0],p[1]];
}
let picFor=null;
$('pic').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f||!doc)return;const it=picFor,mine=doc,pgNo=cur;
  try{
    const box=it?it.r:[tf.W*.3*tf.s,tf.H*.35*tf.s,tf.W*.7*tf.s,tf.H*.65*tf.s];
    const{o,ratio}=await makePicture(f,(box[2]-box[0])/tf.s,(box[3]-box[1])/tf.s);if(doc!==mine||cur!==pgNo)return;
    let m=upright(box,ratio);
    if(it?.kind==='pic'){const q=matrix(it.objs[0]),W=Math.hypot(q[0],q[1]),H=Math.hypot(q[2],q[3]);
      if(q[0]*q[3]-q[1]*q[2]>0&&Math.abs(q[0]*q[2]+q[1]*q[3])<W*H*.02){const w=Math.min(W,H*ratio)/W,h=w*W/ratio/H,x=(1-w)/2,y=(1-h)/2;m=[q[0]*w,q[1]*w,q[2]*h,q[3]*h,q[4]+q[0]*x+q[2]*y,q[5]+q[1]*x+q[3]*y];}}
    setMatrix(o,m);const pg=page(cur);
    run(swapOp(it?it.objs:[],[o],it?indexOf(pg,it.objs[0])+1:P.FPDFPage_CountObjects(pg)));say('');
  }catch(err){console.error(err);say('That picture could not be opened. Try a JPG or PNG file.');}
};

/* ---------- controls ---------- */
const on=(id,ev,fn)=>$(id).addEventListener(ev,fn);
on('txt','input',()=>changeText({text:$('txt').value}));
on('font','change',()=>changeText({font:$('font').value}));
on('size','input',()=>{const v=+$('size').value;if(v>=2&&v<=400)changeText({size:v});});
on('tcol','input',()=>changeText({col:[...rgb($('tcol').value),255]}));
for(const[id,k]of[['bold','bold'],['ital','ital']])on(id,'click',()=>{const v=$(id).getAttribute('aria-pressed')!=='true';$(id).setAttribute('aria-pressed',v);changeText({[k]:v});});
on('fill','change',()=>run(colourOp(sel.objs[0],$('fill').value)));
on('line','change',()=>run(colourOp(sel.objs[0],$('line').value,true)));
const remove=()=>{if(!sel)return;const os=sel.objs;run({page:cur,focus:0,back:os[0],redo(){active(os,false);},undo(){active(os,true);}});};
on('del','click',remove);on('undo','click',undo);on('redo','click',redo);
on('replace','click',()=>{picFor=sel;$('pic').click();});on('toPic','click',()=>{picFor=sel;$('pic').click();});on('addImg','click',()=>{picFor=null;$('pic').click();});
const toEdit=()=>{$('panes').dataset.show='edit';document.querySelectorAll('.switch button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v==='edit'));};
function centre(){const s=$('se');return[Math.min(tf.W*tf.s*.5,s.scrollLeft+s.clientWidth/2),Math.min(tf.H*tf.s*.9,s.scrollTop+s.clientHeight*.4)];}
on('addText','click',()=>{toEdit();const c=centre(),spec={text:'New text',font:'sans',size:16,bold:false,ital:false,col:[22,50,74,255]};
  const{o}=makeText(spec,null,tf.in(c[0]-40,c[1]));run(swapOp([],[o],P.FPDFPage_CountObjects(page(cur))));$('txt').focus();$('txt').select();});
on('addBox','click',()=>{toEdit();const c=centre(),a=tf.in(c[0]-90*tf.s,c[1]-25*tf.s),b=tf.in(c[0]+90*tf.s,c[1]+25*tf.s);
  const o=P.FPDFPageObj_CreateNewRect(Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));P.FPDFPageObj_SetFillColor(o,255,255,255,255);P.FPDFPath_SetDrawMode(o,1,false);
  run(swapOp([],[o],P.FPDFPage_CountObjects(page(cur))));say('A white box was added. Move and resize it, or change its fill colour.');});
const go=i=>{if(i<0||i>=nPages||i===cur){$('pg').value=cur+1;return;}cur=i;pick();say('');full();$('se').scrollTop=$('so').scrollTop=0;};
on('prev','click',()=>go(cur-1));on('next','click',()=>go(cur+1));on('pg','change',()=>go(($('pg').value|0)-1));
const setZoom=z=>{zoom=Math.min(4,Math.max(.5,z));const o=sel?.objs[0];full();if(o)reselect(o);};
on('zi','click',()=>setZoom(zoom*1.25));on('zo','click',()=>setZoom(zoom/1.25));
let rz;addEventListener('resize',()=>{clearTimeout(rz);rz=setTimeout(()=>doc&&setZoom(zoom),150);});
document.querySelectorAll('.switch button').forEach(b=>b.onclick=()=>{$('panes').dataset.show=b.dataset.v;document.querySelectorAll('.switch button').forEach(x=>x.setAttribute('aria-pressed',x===b));});
for(const[a,b]of[['so','se'],['se','so']])on(a,'scroll',()=>{const x=$(a),y=$(b);if(y.clientHeight&&(Math.abs(y.scrollTop-x.scrollTop)>1||Math.abs(y.scrollLeft-x.scrollLeft)>1)){y.scrollTop=x.scrollTop;y.scrollLeft=x.scrollLeft;}});

/* ---------- pointer: select, move, resize ---------- */
const stage=$('stage');let drag=null;
const xy=e=>{const r=stage.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top];};
stage.addEventListener('pointermove',e=>{
  if(drag||!tf)return;const h=hit(...xy(e));stage.classList.toggle('hit',!!h);$('hov').hidden=!h||h===sel||e.pointerType==='touch';if(h)place($('hov'),h.r);});
stage.addEventListener('pointerleave',()=>{$('hov').hidden=true;});
stage.addEventListener('pointerdown',e=>{
  if(e.button||!tf)return;const p=xy(e),grip=e.target===$('grip');let it=grip?sel:hit(...p);
  if(sel&&!grip&&it!==sel&&e.pointerType!=='mouse'&&p[0]>=sel.r[0]&&p[0]<=sel.r[2]&&p[1]>=sel.r[1]&&p[1]<=sel.r[3])it=sel;
  const was=it&&it===sel;if(!was)pick(it);if(!it)return;
  if(e.pointerType!=='mouse'&&!was)return; // on touch, first tap selects, then drag
  drag={it,p,grip,was,r:it.r.slice(),moved:false};stage.setPointerCapture(e.pointerId);e.preventDefault();stage.focus({preventScroll:true});
  const r=it.r,k=$('ce').width/(tf.W*tf.s),g=$('ghost');g.width=Math.max(1,(r[2]-r[0])*k);g.height=Math.max(1,(r[3]-r[1])*k);g.getContext('2d').drawImage($('ce'),-r[0]*k,-r[1]*k);
});
stage.addEventListener('touchmove',e=>{if(drag)e.preventDefault();},{passive:false});
stage.addEventListener('pointermove',e=>{
  if(!drag)return;const p=xy(e),dx=p[0]-drag.p[0],dy=p[1]-drag.p[1],r=drag.r;if(!drag.moved&&Math.hypot(dx,dy)<4)return;drag.moved=true;$('sel').classList.add('drag');
  if(drag.grip){const w=r[2]-r[0],h=r[3]-r[1];let sx=Math.max(.05,(w+dx)/w),sy=Math.max(.05,(h+dy)/h);if(drag.it.kind!=='shape'&&!(e.shiftKey&&drag.it.kind==='pic'))sx=sy=Math.max(sx,sy);drag.s=[sx,sy];drag.n=[r[0],r[1],r[0]+w*sx,r[1]+h*sy];}
  else{drag.d=[dx,dy];drag.n=[r[0]+dx,r[1]+dy,r[2]+dx,r[3]+dy];}
  place($('sel'),drag.n);
});
function endDrag(){
  const d=drag;drag=null;$('sel').classList.remove('drag');if(!d)return;
  if(!d.moved){if(d.was&&d.it.kind==='text'&&!d.grip){$('txt').focus();}return;}
  if(d.grip){const[sx,sy]=d.s,o=tf.in(d.r[0],d.r[1]),swap=Math.abs(tf.R[0])<.5,a=swap?sy:sx,b=swap?sx:sy;run(moveOp(d.it.objs,[a,0,0,b,o[0]-o[0]*a,o[1]-o[1]*b]));}
  else{const v=tf.vec(...d.d);run(moveOp(d.it.objs,[1,0,0,1,v[0],v[1]]));}
}
stage.addEventListener('pointerup',endDrag);stage.addEventListener('pointercancel',()=>{drag=null;$('sel').classList.remove('drag');if(sel)place($('sel'),sel.r);});
stage.addEventListener('dblclick',()=>{if(sel?.kind==='text'){$('txt').focus();$('txt').select();}else if(sel?.kind==='pic')$('replace').click();});
stage.addEventListener('keydown',e=>{
  const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(step&&e.altKey&&sel){e.preventDefault();const v=tf.vec(step[0]*tf.s*2,step[1]*tf.s*2);run(moveOp(sel.objs,[1,0,0,1,v[0],v[1]]));}
  else if(step&&step[0]&&items.length){e.preventDefault();pick(items[(items.indexOf(sel)+step[0]+items.length+(sel||step[0]>0?0:1))%items.length]);}
  else if(e.key==='Enter'&&sel?.kind==='text'){e.preventDefault();$('txt').focus();$('txt').select();}
  else if((e.key==='Delete'||e.key==='Backspace')&&sel){e.preventDefault();remove();}
  else if(e.key==='Escape')pick();
});
on('txt','keydown',e=>{if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();stage.focus({preventScroll:true});}});
addEventListener('keydown',e=>{if(!doc||!(e.ctrlKey||e.metaKey)||e.target.matches('input'))return;const k=e.key.toLowerCase();if(k==='z'){e.preventDefault();e.shiftKey?redo():undo();}else if(k==='y'){e.preventDefault();redo();}});

/* ---------- open ---------- */
function ask(title){return new Promise(res=>{const d=$('pw');let v=null;$('pwT').textContent=title;$('pwN').textContent=name;$('pwI').value='';
  d.querySelector('form').onsubmit=e=>{e.preventDefault();v=$('pwI').value;d.close();};$('pwC').onclick=()=>d.close();d.onclose=()=>{$('pwI').value='';res(v);};d.showModal();});}
const load=(p,n,pw)=>P.FPDF_LoadMemDocument(p,n,pw);
async function openFile(f){
  if(busy)return;busy=true;const m=$('startmsg');m.className='ok';
  try{
    m.textContent=P?'Opening…':'Loading the editor. The first time takes a few seconds.';
    try{await engine();}catch(e){console.error(e);throw Error('The editor could not load. Check your connection and try again.');}
    const b=new Uint8Array(await f.arrayBuffer()),p=heap(b);let d=0,pw='',first=true;const nm=f.name;name=nm;$('pwE').hidden=true;
    for(;;){
      d=load(p,b.length,pw);
      if(d){const perm=P.FPDF_GetDocPermissions(d)>>>0;if(perm&8)break;P.FPDF_CloseDocument(d);
        pw=await ask('This PDF does not allow editing. Enter its owner password to edit it.');}
      else if(P.FPDF_GetLastError()===4)pw=await ask('This PDF needs a password');
      else{M._free(p);throw Error(`“${nm}” is damaged or is not a PDF.`);}
      if(pw===null){M._free(p);throw Error(`“${nm}” was not opened because it needs a password.`);}
      $('pwE').hidden=false;
    }
    const n=P.FPDF_GetPageCount(d);if(!n)throw Error(`“${nm}” has no pages.`);
    doc=d;orig=load(p,b.length,pw);pass=pw;nPages=n;cur=0;zoom=1;pages={};origPages={};hist=[];pos=0;session=null;dirty=new Set();saved=true;
    fontChars.clear();raster.clear();for(const k in stdFonts)delete stdFonts[k];
    m.textContent='';$('start').hidden=true;$('app').hidden=false;$('undo').disabled=$('redo').disabled=true;say('');pick();full();
  }catch(e){m.className='';m.textContent=e.message;$('start').hidden=false;$('app').hidden=true;}
  busy=false;
}
on('file','change',e=>{const f=e.target.files[0];e.target.value='';if(f)openFile(f);});
const okLeave=()=>saved||confirm('Open another PDF? Changes you have not downloaded will be lost.');
on('open','click',()=>{if(okLeave())$('file').click();});
addEventListener('dragover',e=>{e.preventDefault();document.body.classList.add('over');});
addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('over');});
addEventListener('drop',e=>{e.preventDefault();document.body.classList.remove('over');const f=[...e.dataTransfer.files].find(x=>/\.pdf$/i.test(x.name)||x.type==='application/pdf');if(f&&okLeave())openFile(f);});
addEventListener('beforeunload',e=>{if(!saved)e.preventDefault();});

/* ---------- save, then reopen the result and compare it with the screen ---------- */
on('save','click',async()=>{
  const b=$('save');b.disabled=true;say('Preparing your PDF…');await new Promise(r=>setTimeout(r,30));
  try{
    for(const i of dirty)if(!P.FPDFPage_GenerateContent(pages[i]))throw Error('generate');
    const w=P.PDFiumExt_OpenFileWriter();P.PDFiumExt_SaveAsCopy(doc,w);const n=P.PDFiumExt_GetFileWriterSize(w),p=M._malloc(n);P.PDFiumExt_GetFileWriterData(w,p,n);P.PDFiumExt_CloseFileWriter(w);
    const out=M.HEAPU8.slice(p,p+n);let bad=[];const d=load(p,n,pass);
    if(!d)throw Error('reopen');
    const A=document.createElement('canvas'),B=document.createElement('canvas');
    for(const i of dirty){const q=P.FPDF_LoadPage(d,i),s=Math.min(1,700/Math.max(P.FPDF_GetPageWidthF(q),P.FPDF_GetPageHeightF(q)));paint(q,A,s);paint(pages[i],B,s);P.FPDF_ClosePage(q);
      const x=A.getContext('2d').getImageData(0,0,A.width,A.height).data,y=B.getContext('2d').getImageData(0,0,B.width,B.height).data;let c=0;for(let k=0;k<x.length;k+=4)if(Math.abs(x[k]-y[k])+Math.abs(x[k+1]-y[k+1])+Math.abs(x[k+2]-y[k+2])>90)c++;if(c>x.length/4*.002)bad.push(i+1);}
    P.FPDF_CloseDocument(d);M._free(p);
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([out],{type:'application/pdf'}));a.download=name.replace(/\.pdf$/i,'')+'-edited.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    saved=true;say(bad.length?`Downloaded, but page ${bad.join(', ')} may look slightly different in the file. Please check it.`:'Downloaded. Your original file has not been changed.');
  }catch(e){console.error(e);say('The PDF could not be saved. Undo the last change and try again.');}
  b.disabled=false;
});
