/* The coffee cup: it wanders over the whole window, stops, and serves a news story.
   Stories are read from the news section, so the cup always matches the page. */
(()=>{
const D=document,cup=D.getElementById('cup'),card=D.getElementById('serve'),say=D.getElementById('cupsay'),room=D.getElementById('sky'),eyes=D.getElementById('eyes'),mouth=D.getElementById('mouth');
const news=[...D.querySelectorAll('#news .story')].map(a=>({href:a.href,img:a.querySelector('img').src,title:a.querySelector('h3').textContent,sum:a.querySelector('.sum').textContent}));
if(!news.length)return;
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches,STAY=10000;
const lines=['Fresh news, coming through!','Mind the keyboard.','I am 90% deadline.','Decaf? Never met him.','Who moved my coaster?','Do not spill me.'],dodge=['Careful, hot!','Sip later!','Not before 9 am.','I bruise easily.'];
let W,H,S,x=0,y=0,vx=0,mode='wait',story=-1,raf=0,last=0,leg=null,legs=0,timer=0,hold=false,tall=0,dodged=false,said=0;
const size=()=>{W=D.documentElement.clientWidth;H=innerHeight;S=cup.offsetWidth;};
const store=v=>{try{v===undefined||localStorage.setItem('cup-parked',v);return localStorage.getItem('cup-parked');}catch(e){return null;}};
const put=(r=0,sx=1,sy=1)=>{cup.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${r.toFixed(1)}deg) scale(${sx.toFixed(3)},${sy.toFixed(3)})`;if(!say.hidden){const w=say.offsetWidth;say.style.transform=`translate(${Math.min(W-w-8,Math.max(8,x+S*.4-w/2)).toFixed(1)}px,${Math.max(6,y-58).toFixed(1)}px)`;}};
const talk=t=>{say.textContent=t;say.hidden=!t;};

/* ---- where the card goes: beside the cup, or along the bottom on a phone ---- */
const small=()=>W<=560;
function cardAt(a,b){const w=card.offsetWidth||320,h=card.offsetHeight||tall||(small()?180:395);
  if(small())return[(W-w)/2,H-h-12,w,h];
  const l=a+S+14+w<W-12?a+S+14:a-w-14;return[l,Math.min(H-h-12,Math.max(12,b+S*.5-h/2)),w,h];}
const hit=(a,r)=>Math.max(0,Math.min(a[0]+a[2],r.right)-Math.max(a[0],r.left))*Math.max(0,Math.min(a[1]+a[3],r.bottom)-Math.max(a[1],r.top));
/* stop where the cup and its card cover the least text and the fewest buttons */
function spot(stop){
  const busy=[...D.querySelectorAll('h1,h2,.say p,.cta,#tags a,.bar nav a,.brand,.pdf li a,.side p,.why p,.story .txt')].map(n=>{const r=n.getBoundingClientRect(),k=n.matches('h1,.cta,.bar nav a')?5:1;return{left:r.left,right:r.right,top:r.top,bottom:r.bottom,k};}).filter(r=>r.bottom>0&&r.top<H);
  let best=null,cost=1e9;
  for(let i=0;i<60;i++){const a=12+Math.random()*(W-S-24),b=64+Math.random()*(H-S*1.1-84);let q=Math.max(0,W*.35-Math.hypot(a-x,b-y))*(stop?8:60);
    const me=[a,b,S,S];for(const r of busy)q+=hit(me,r)*2*r.k;
    if(stop){const c=cardAt(a,b);if(c[0]<8)continue;for(const r of busy)q+=hit(c,r)*r.k;if(small()&&b+S>c[1])q+=4e4;}
    if(q<cost){cost=q;best=[a,b];}}
  return best||[12,H-S-90];
}
/* ---- one leg of the walk: a curved path with little hops ---- */
function go(to,fast){const d=Math.hypot(to[0]-x,to[1]-y),bend=(Math.random()-.5)*d*.5,nx=-(to[1]-y)/(d||1),ny=(to[0]-x)/(d||1);
  leg={a:[x,y],c:[(x+to[0])/2+nx*bend,(y+to[1])/2+ny*bend],b:to,t:0,len:Math.max(fast?.45:1.1,d/(fast?1100:300)),hops:Math.max(1,Math.round(d/150))};mode='walk';loop();}
function wander(){clearTimeout(timer);card.hidden=true;dodged=false;legs=2;talk(lines[said++%lines.length]);face(0);setTimeout(()=>{if(mode==='walk')talk('');},2600);next();}
function next(){if(legs-->0)go(spot(legs<1));else serve();}
function face(k){mouth.setAttribute('d',k?'M34 56Q46 70 58 56':'M38 57Q46 64 54 57');}
function serve(){
  mode='stop';leg=null;story=(story+1)%news.length;show();
  if(calm)return;clearTimeout(timer);timer=setTimeout(leave,STAY);
}
function show(){const s=news[story];talk('');face(1);
  card.querySelector('.go').href=s.href;card.querySelector('img').src=s.img;card.querySelector('strong').textContent=s.title;card.querySelector('.txt').lastChild.textContent=s.sum;
  cup.href=s.href;cup.setAttribute('aria-label','Read: '+s.title);card.hidden=false;tall=card.offsetHeight;const p=cardAt(x,y);card.style.left=p[0]+'px';card.style.top=p[1]+'px';put();}
const leave=()=>{if(mode!=='stop'||calm)return;if(hold||D.hidden){timer=setTimeout(leave,2500);return;}wander();};
function park(){clearTimeout(timer);mode='park';leg=null;card.hidden=true;talk('');store(1);size();x=W-S-14;y=H-S-14;put();face(0);cup.setAttribute('aria-label','Show today’s business news');}

function tick(t){raf=0;const dt=Math.min(.04,(t-last)/1000||.016);last=t;if(mode!=='walk'||!leg)return;
  const l=leg;l.t=Math.min(1,l.t+dt/l.len);const q=l.t,k=q<.5?2*q*q:1-2*(1-q)*(1-q),u=1-k,ph=Math.sin(Math.PI*((k*l.hops)%1)),ox=x;
  x=u*u*l.a[0]+2*u*k*l.c[0]+k*k*l.b[0];y=u*u*l.a[1]+2*u*k*l.c[1]+k*k*l.b[1]-ph*S*.28;x=Math.min(W-S-4,Math.max(4,x));y=Math.min(H-S,Math.max(4,y));
  vx+=((x-ox)/dt-vx)*.15;const sq=k>0&&k<1?(1-ph)*.07:0;put(Math.max(-14,Math.min(14,vx*.03)),1+sq,1-sq);
  if(q>=1){leg=null;next();}else loop();}
const loop=()=>{if(!raf&&!D.hidden)raf=requestAnimationFrame(tick);};

addEventListener('pointermove',e=>{if(e.pointerType==='touch'||mode==='park'||!S)return;const a=e.clientX-x-S*.4,b=e.clientY-y-S*.5,d=Math.hypot(a,b)||1;eyes.setAttribute('transform',`translate(${a/d*3} ${b/d*2.5})`);
  if(mode==='walk'&&d<S*.75){if(!dodged){dodged=true;legs=0;talk(dodge[Math.random()*dodge.length|0]);go(spot(true),true);}}},{passive:true});
cup.addEventListener('click',e=>{if(mode==='stop')return; // the link opens the story
  e.preventDefault();store('');if(mode==='park'){hold=false;size();if(calm||small())serve();else serve();}else serve();});
for(const n of[card,cup]){n.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')hold=true;});n.addEventListener('pointerleave',()=>hold=false);n.addEventListener('focusin',()=>hold=true);n.addEventListener('focusout',()=>hold=false);}
card.querySelector('.nextone').onclick=()=>{story=(story+1)%news.length;show();clearTimeout(timer);timer=setTimeout(leave,STAY);};
card.querySelector('.park').onclick=()=>{hold=false;park();cup.focus({preventScroll:true});};
addEventListener('keydown',e=>{if(e.key==='Escape'&&mode==='stop'){hold=false;park();}});
addEventListener('resize',()=>{size();if(mode==='park'||calm&&card.hidden)park();else{x=Math.min(x,W-S-8);y=Math.min(y,H-S-8);put();if(mode==='stop')show();}});
D.addEventListener('visibilitychange',()=>{last=performance.now();if(mode==='walk')loop();});

/* it starts on its coaster on the desk */
function begin(){size();cup.hidden=false;say.hidden=true;size();
  if(store()==='1')return park();
  if(calm){mode='park';x=W-S-14;y=H-S-14;put();cup.setAttribute('aria-label','Show today’s business news');return;}
  const r=room.getBoundingClientRect(),c=window.cupHome||[r.width*(W>1000?.55:.22),r.height*.62];x=r.left+c[0]-S*.4;y=Math.min(r.top+c[1]-S*.86,H-S-8);x=Math.min(W-S-8,Math.max(8,x));y=Math.max(60,y);put();talk('Coffee and news?');put();
  timer=setTimeout(wander,2800);}
/* wait for the desk, so the cup starts in the right place */
addEventListener('load',()=>{let n=0;const w=setInterval(()=>{if(++n>20||window.cupHome||n>2&&room.classList.contains('flat')){clearInterval(w);setTimeout(begin,700);}},250);});
})();
