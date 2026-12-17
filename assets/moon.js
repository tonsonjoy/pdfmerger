/* The runaway moon: a small ray-mapped sphere that dodges the pointer.
   It draws only while visible, and stops completely when the tab is hidden. */
(()=>{
const $=id=>document.getElementById(id),sky=$('sky'),moon=$('moon'),bubble=$('bubble'),won=$('won'),eyes=$('eyes'),mouth=$('mouth');
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches,R=innerWidth>860?56:44,TIRED=10;
const dodge=['Too slow!','Nope!','Nice try, mouse.','I do this for a living.','So close!','Is that your fastest?','Wrong orbit!','Even the printer is quicker.','Phew… puff…','OK, I need a rest.'];
const ends=[['You caught the moon!','Please return it before 6 pm. The tides have a meeting.'],['Moon acquired.','It has been filed under M, between “Meeting” and “More meetings”.'],['Caught!','HR says you still have to finish the spreadsheet.'],['Well done, astronaut.','One small click for you, one giant break from work.']];

/* ---- sphere: work out once where each pixel looks on the ball ---- */
const cv=$('ball'),N=cv.width,c=cv.getContext('2d'),TW=256,TH=128,tex=new Uint8ClampedArray(TW*TH),map=[];
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
(()=>{
  const g=[];for(let o=0;o<3;o++){const n=8<<o,a=[];for(let i=0;i<n*n;i++)a.push(rnd());g.push([n,a]);}
  const cr=[];for(let i=0;i<34;i++)cr.push([rnd()*TW,14+rnd()*(TH-28),3+rnd()*rnd()*13]);
  for(let y=0;y<TH;y++)for(let x=0;x<TW;x++){
    let v=0;g.forEach(([n,a],o)=>{const u=x/TW*n,w=y/TH*n,i=u|0,j=w|0,s=u-i,t=w-j,q=(p,r)=>a[(r%n)*n+p%n];v+=((q(i,j)*(1-s)+q(i+1,j)*s)*(1-t)+(q(i,j+1)*(1-s)+q(i+1,j+1)*s)*t)/(1<<o);});
    let l=206+v*26;
    for(const[a,b,r]of cr){let dx=Math.abs(x-a);dx=Math.min(dx,TW-dx)*Math.sin(Math.PI*(b+.5)/TH);const d=Math.hypot(dx,y-b)/r;if(d<1)l-=30*(1-d*d*.5);else if(d<1.25)l+=15*(1.25-d)*4;}
    tex[y*TW+x]=l;
  }
  const r=N/2-1;
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const a=(x-N/2+.5)/r,b=(y-N/2+.5)/r,d=a*a+b*b;if(d>1.02)continue;const z=Math.sqrt(Math.max(0,1-d));
    const light=Math.max(0,-.5*a-.55*b+.67*z);map.push((y*N+x)*4,(Math.atan2(a,z)/(2*Math.PI)+1)*TW,Math.min(TH-1,Math.acos(Math.max(-1,Math.min(1,-b)))/Math.PI*TH|0)*TW,.5+.56*light,Math.min(1,Math.max(0,(1.02-d)*r*.5)));}
})();
const px=new Float32Array(map),img=c.createImageData(N,N);
function ball(turn){
  const d=img.data;for(let i=0;i<px.length;i+=5){const p=px[i],l=tex[px[i+2]+((px[i+1]+turn*TW|0)&255)]*px[i+3];d[p]=l*1.12;d[p+1]=l*1.03;d[p+2]=l*.76;d[p+3]=px[i+4]*255;}
  c.putImageData(img,0,0);
}

/* ---- movement ---- */
let W=0,H=0,x=0,y=0,tx=0,ty=0,vx=0,vy=0,turn=0,n=0,caught=false,last=0,hop=0,seen=false,raf=0,ptr=null,frame=0;
const size=()=>{W=sky.clientWidth;H=sky.clientHeight;};
function home(){size();tx=W*(W>860?.74:.7)-R;ty=H*.2-R+20;clampT();}
/* the moon keeps to the wall, so it never covers the headline or the desk */
const left=()=>W>860?W*.42:8,low=()=>Math.max(70,H*.5-R*2);
const clampT=()=>{tx=Math.min(W-R*2-8,Math.max(left(),tx));ty=Math.min(low(),Math.max(46,ty));};
function flee(px,py){ // jump to the freest of a few random spots
  let best=-1;for(let i=0;i<14;i++){const l=left(),a=l+Math.random()*(W-R*2-8-l),b=46+Math.random()*(low()-46),d=Math.min(Math.hypot(a+R-px,b+R-py),W*.55)-Math.abs(Math.hypot(a-x,b-y)-W*.4)*.4;if(d>best||i===0){best=d;tx=a;ty=b;}}
  clampT();
}
function run(px,py){
  const now=performance.now();if(caught||n>=TIRED||now-hop<260)return;hop=now;
  bubble.textContent=dodge[n++];flee(px,py);
  mouth.setAttribute('d',n>=TIRED?'M42 65Q50 58 58 65':n>6?'M45 64a5 5 0 1 0 10 0a5 5 0 1 0-10 0':'M38 60Q50 74 62 60');
  if(n>=TIRED){moon.setAttribute('aria-label','The moon is tired. Catch it now');setTimeout(()=>{if(!caught)bubble.textContent='Fine. Catch me!';},1300);}
  if(calm){x=tx;y=ty;draw();}
}
function win(){
  caught=true;bubble.hidden=true;mouth.setAttribute('d','M36 58Q50 78 64 58');tx=(left()+W)/2-R;ty=low()+20;
  const[a,b]=ends[Math.random()*ends.length|0],box=document.createElement('div'),s=document.createElement('strong'),p=document.createElement('p'),again=document.createElement('button');
  s.textContent=a;p.textContent=b;again.textContent='Let it go again';again.onclick=reset;box.append(s,p,again);won.replaceChildren(box);
  if(calm){x=tx;y=ty;draw();return;}
  const cols=['#0F747B','#F7D774','#fff','#8FD0D0'];
  for(let i=0;i<22;i++){const e=document.createElement('i'),a=Math.random()*6.28,r=90+Math.random()*150,X=x+R,Y=y+R;e.className='bit';e.style.background=cols[i%4];sky.append(e);
    e.animate([{transform:`translate(${X}px,${Y}px)`},{transform:`translate(${X+Math.cos(a)*r}px,${Y+Math.sin(a)*r-40}px) rotate(${r}deg)`,offset:.5},{transform:`translate(${X+Math.cos(a)*r*1.2}px,${H+30}px) rotate(${r*4}deg)`}],{duration:1300+Math.random()*700,easing:'cubic-bezier(.2,.6,.5,1)'}).onfinish=()=>e.remove();}
}
function reset(){caught=false;n=0;won.replaceChildren();bubble.hidden=false;bubble.textContent='Catch me!';moon.setAttribute('aria-label','Catch the moon');mouth.setAttribute('d','M40 62Q50 70 60 62');home();if(calm){x=tx;y=ty;draw();}moon.focus({preventScroll:true});}
function draw(){
  moon.style.transform=`translate(${x}px,${y}px)`;
  const w=bubble.offsetWidth,bx=Math.min(W-w-8,Math.max(8,x+R-w/2)),by=y-44;bubble.style.transform=`translate(${bx}px,${Math.max(6,by)}px)`;
  let ex=0,ey=0;if(ptr&&!caught){const a=ptr[0]-x-R,b=ptr[1]-y-R,d=Math.hypot(a,b)||1;ex=a/d*5;ey=b/d*4;}eyes.setAttribute('transform',`translate(${ex} ${ey})`);
}
function tick(t){
  raf=0;const dt=Math.min(.04,(t-last)/1000||.016);last=t;
  const slow=n>=TIRED&&!caught,k=slow?26:70,dmp=slow?9:11,bob=Math.sin(t/900)*7;
  vx+=((tx-x)*k-vx*dmp)*dt;vy+=((ty+bob-y)*k-vy*dmp)*dt;x+=vx*dt;y+=vy*dt;
  turn+=dt*.035+vx*dt*.0012;if(++frame%2===0)ball(((turn%1)+1)%1);draw();loop();
}
const loop=()=>{if(seen&&!document.hidden&&!calm&&!raf)raf=requestAnimationFrame(tick);};

const at=e=>{const r=sky.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top];};
sky.addEventListener('pointermove',e=>{
  ptr=at(e);
  if(e.pointerType!=='touch'&&Math.hypot(ptr[0]-x-R,ptr[1]-y-R)<R+46)run(...ptr);});
sky.addEventListener('pointerleave',()=>{ptr=null;});
moon.addEventListener('click',e=>{if(caught)return;if(n>=TIRED)win();else run(...(e.detail?at(e):[x+R,y+R]));}); // taps and keyboard work too
addEventListener('resize',()=>{size();if(!caught)clampT();else{tx=(left()+W)/2-R;ty=low()+20;}if(calm){x=tx;y=ty;draw();}});
home();x=tx;y=ty;ball(0);draw();
new IntersectionObserver(([e])=>{seen=e.isIntersecting;last=performance.now();loop();}).observe(sky);
document.addEventListener('visibilitychange',()=>{last=performance.now();loop();});
})();
