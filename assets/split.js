/* Cuts a long text into small cards that are easy to remember. Nothing is dropped:
   it breaks at headings, paragraphs and sentences, and only cuts inside a very long sentence. */
const CARD_WORDS={s:22,m:40,l:70};
const wordsIn=t=>{const n=(t.match(/\S+/g)||[]).length;return Math.max(n,/[\u0e00-\u0e7f\u3040-\u30ff\u4e00-\u9fff]/.test(t)?Math.ceil(t.length/3):0);};
function sentences(t){
  let a;try{a=[...new Intl.Segmenter(undefined,{granularity:'sentence'}).segment(t)].map(x=>x.segment);}catch(_){a=t.match(/[^.!?؟।]+(?:[.!?؟।]+["”’)]*\s*|$)/g)||[t];}
  const out=[];for(const s of a){const p=out.at(-1);if(p&&/(?:^|\s)(?:Dr|Mr|Mrs|Ms|Prof|St|No|vs|etc|e\.g|i\.e|Ltd|Co|Inc|Fig|[A-Z]|\d{1,2})\.\s*$/.test(p))out[out.length-1]+=s;else out.push(s);}
  return out.map(s=>s.trim()).filter(Boolean);
}
function shorter(s,max){ // a very long sentence: cut after commas, or at words when there are none
  if(wordsIn(s)<=max*1.5)return[s];
  const out=[];let b='';for(const p of s.split(/(?<=[,;:،؛—–])\s+/).flatMap(p=>{if(wordsIn(p)<=max*1.5)return[p];const w=/\s/.test(p)?p.split(/\s+/):[...p],n=/\s/.test(p)?max:max*3,o=[];for(let i=0;i<w.length;i+=n)o.push(w.slice(i,i+n).join(/\s/.test(p)?' ':''));return o;})){
    if(b&&wordsIn(b)+wordsIn(p)>max){out.push(b);b=p;}else b=b?b+' '+p:p;}
  if(b)out.push(b);return out;
}
function splitCards(text,size='m'){
  const max=CARD_WORDS[size]||40,cards=[];let head='',cur=null;
  const add=(s,nl)=>{if(cur&&cur.n&&cur.n+wordsIn(s)>max)cur=null;if(!cur){cur={head,text:'',n:0};cards.push(cur);}cur.text+=(cur.text?(nl?'\n':' '):'')+s;cur.n+=wordsIn(s);};
  const lines=text.replace(/\r\n?/g,'\n').split('\n').map(l=>l.trim());
  const bullet=l=>/^(?:[-*•–·]|\(?\d{1,3}[.)]|[a-z][.)])\s+/.test(l);
  const blocks=[];let open=false; // lines broken by a PDF or an email are joined back into one paragraph
  lines.forEach((l,i)=>{
    if(!l){open=false;return;}
    if(/^[-_*=]{3,}$/.test(l)){blocks.push({cut:true});open=false;return;}
    const next=lines.slice(i+1).find(Boolean),h=/^#{1,6}\s+(.+)$/.exec(l);
    if(h||!open&&!bullet(l)&&wordsIn(l)<=9&&l.length<=80&&!/[.!?,;؟।،]$/.test(l)&&next&&!bullet(l)&&(l.endsWith(':')||!lines[i+1]||wordsIn(next)>9||bullet(next))){blocks.push({head:(h?h[1]:l).replace(/:$/,'')});open=false;return;}
    if(open&&!bullet(l)&&!/[.!?:؟।]$/.test(blocks.at(-1).text))blocks.at(-1).text+=' '+l;else blocks.push({text:l});open=true;
  });
  let waiting=false;
  for(const b of blocks){
    if(b.cut){cur=null;continue;}
    if(b.head!=null){if(waiting){cur=null;add(head);cards.at(-1).head='';}head=b.head;cur=null;waiting=true;continue;}
    waiting=false;let first=true;for(const s of(wordsIn(b.text)<=max?[b.text]:sentences(b.text)).flatMap(s=>shorter(s,max))){add(s,first);first=false;}
  }
  if(waiting)cards.push({head:'',text:head,n:wordsIn(head)});
  for(let i=cards.length-1;i>0;i--){const a=cards[i-1],b=cards[i];if(a.head===b.head&&b.n<max*.3&&a.n+b.n<=max*1.3&&!blocks.some(x=>x.cut)){a.text+=' '+b.text;a.n+=b.n;cards.splice(i,1);}}
  return cards.map(({head,text})=>({head,text}));
}
if(typeof module!=='undefined')module.exports={splitCards,sentences,wordsIn};
