/* The 3D desk on the home page. Build: see src/README.md
   It renders only when something moves, so it costs almost nothing while idle. */
import{WebGLRenderer,Scene,PerspectiveCamera,Group,Mesh,MeshStandardMaterial,MeshBasicMaterial,BoxGeometry,CylinderGeometry,SphereGeometry,TorusGeometry,PlaneGeometry,ConeGeometry,LatheGeometry,CanvasTexture,SRGBColorSpace,HemisphereLight,DirectionalLight,PointLight,PCFShadowMap,Raycaster,Vector2,Vector3,Box3,DoubleSide,NoToneMapping}from'three';
import{RoundedBoxGeometry}from'three/examples/jsm/geometries/RoundedBoxGeometry.js';
const room=document.getElementById('sky'),view=document.getElementById('view'),tags=[...document.querySelectorAll('#tags a')];
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
let gl;try{gl=new WebGLRenderer({canvas:view,antialias:true,powerPreference:'low-power'});}catch(e){room.classList.add('flat');}
if(gl)start();
function start(){
gl.outputColorSpace=SRGBColorSpace;gl.toneMapping=NoToneMapping;gl.shadowMap.enabled=true;gl.shadowMap.type=PCFShadowMap;gl.shadowMap.autoUpdate=false;
const scene=new Scene(),cam=new PerspectiveCamera(26,1,1,80),M={};
const mat=(c,r=.75,m=0)=>M[c+r+m]||(M[c+r+m]=new MeshStandardMaterial({color:c,roughness:r,metalness:m}));
const add=(p,g,m,x=0,y=0,z=0,o={})=>{const b=new Mesh(g,typeof m==='string'?mat(m):m);b.position.set(x,y,z);if(o.rx)b.rotation.x=o.rx;if(o.ry)b.rotation.y=o.ry;if(o.rz)b.rotation.z=o.rz;b.castShadow=o.cast!==false;b.receiveShadow=o.recv!==false;p.add(b);return b;};
const box=(w,h,d,r=.05)=>new RoundedBoxGeometry(w,h,d,3,Math.min(r,w/2.01,h/2.01,d/2.01)),cyl=(a,b,h,n=40)=>new CylinderGeometry(a,b,h,n);
const paint=(w,h,f,aniso=8)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new CanvasTexture(c);t.colorSpace=SRGBColorSpace;t.anisotropy=aniso;return new MeshStandardMaterial({map:t,roughness:.85});};
const INK='#16324A',TEAL='#0F747B',SUN='#F3C94F',PAPER='#FBFCFD',font=(s,w=700)=>`${w} ${s}px "Bricolage Grotesque",system-ui,sans-serif`;

/* light: one soft window sun, plus sky fill */
scene.add(new HemisphereLight('#FFFFFF','#DDE3E8',2.35));
const sun=new DirectionalLight('#FFFAF2',1.75);sun.position.set(7,11,9);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-11,right:11,top:9,bottom:-9,near:2,far:36});sun.shadow.bias=-.0006;sun.shadow.normalBias=.03;sun.shadow.radius=9;sun.shadow.intensity=.6;scene.add(sun);

/* room */
const wall=add(scene,new PlaneGeometry(70,30),mat('#C4DCE8',1),0,6,-3.4,{cast:false});
add(scene,new PlaneGeometry(70,24),mat('#C6A983',.9),0,-4.4,8.6,{rx:-Math.PI/2,cast:false});
add(scene,box(70,.5,.12,.02),'#F4F8FA',0,-4.15,-3.32);
/* window with a view */
const win=new Group();win.position.set(3.75,3.95,-3.3);win.scale.setScalar(.84);scene.add(win);
const pane=new MeshBasicMaterial({map:paint(700,520,(c,w,h)=>{const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#8EC3E6');g.addColorStop(.65,'#D6ECF7');g.addColorStop(1,'#F8EFD9');c.fillStyle=g;c.fillRect(0,0,w,h);
  c.fillStyle='#ffffffd9';for(const[x,y,s]of[[150,130,1],[500,90,.8],[390,215,.55]])for(const[a,b,r]of[[0,0,34],[36,-18,42],[78,0,34],[38,10,34]]){c.beginPath();c.arc(x+a*s,y+b*s,r*s,0,7);c.fill();}
  [['#A9C6D6',[[0,90,120],[95,60,190],[160,80,150],[250,70,230],[325,90,140],[420,60,200],[490,100,160],[595,105,215]]],['#86AABF',[[30,70,90],[130,90,120],[240,60,80],[330,80,110],[440,90,95],[560,70,130],[640,60,85]]]].forEach(([k,b])=>{for(const[x,ww,hh]of b){c.fillStyle=k;c.fillRect(x,h-hh,ww,hh);c.fillStyle='#ffffff55';for(let i=x+10;i<x+ww-10;i+=18)for(let j=h-hh+12;j<h-8;j+=22)c.fillRect(i,j,8,11);}});}).map});
add(win,new PlaneGeometry(5.6,4.1),pane,0,0,.02,{cast:false,recv:false});
for(const[w,h,x,y]of[[6,.2,0,2.12],[6,.2,0,-2.12],[.2,4.4,-2.9,0],[.2,4.4,2.9,0],[.12,4.2,0,0],[5.8,.12,0,.5]])add(win,box(w,h,.24,.04),'#FFFFFF',x,y,.1);
add(win,box(6.4,.16,.7,.04),'#FFFFFF',0,-2.3,.3);

/* desk */
const desk=new Group();scene.add(desk);
const oak=paint(1024,512,(c,w,h)=>{c.fillStyle='#E2BE8E';c.fillRect(0,0,w,h);let s=5;const r=()=>(s=s*16807%2147483647)/2147483647;for(let i=0;i<150;i++){c.strokeStyle=`rgba(${150+r()*40|0},${100+r()*30|0},55,${.05+r()*.13})`;c.lineWidth=1+r()*3;const y=r()*h,a=r()*14;c.beginPath();c.moveTo(0,y);c.bezierCurveTo(w*.3,y+a,w*.6,y-a,w,y+a*.5);c.stroke();}});oak.roughness=.6;
add(desk,box(11,.26,4.7,.1),oak,0,-.13,0);
for(const x of[-4.9,4.9])for(const z of[-1.85,1.85])add(desk,cyl(.13,.09,4.15,16),'#FFFFFF',x,-2.32,z);
add(desk,box(2.6,2.5,3.6,.08),'#F6F9FB',3.35,-1.55,0);for(let i=0;i<3;i++){add(desk,box(2.36,.72,.08,.04),'#FFFFFF',3.35,-.75-i*.8,1.83);add(desk,box(.7,.07,.1,.03),'#9DB2BF',3.35,-.6-i*.8,1.9);}
add(desk,box(5.2,.03,2.3,.015),mat('#2F5D73',.95),-.75,.015,.95);

/* tools: each group is something you can pick up */
const tool={},make=(id,x,z,ry=0)=>{const g=new Group(),in_=new Group();g.position.set(x,0,z);g.rotation.y=ry;g.add(in_);desk.add(g);tool[id]={g,in:in_,lift:0,want:0,drop:calm?0:1};return in_;};
/* Edit PDF: the monitor, original on the left and editing on the right */
{const g=make('edit',-.8,-.95);add(g,box(1.5,.08,.85,.04),'#E9EFF3',0,.04,0);add(g,box(.28,1,.16,.05),'#D5DFE6',0,.5,-.1);add(g,box(4.5,2.65,.16,.09),mat('#1C2F3D',.5),0,2.05,0);
 const sc=paint(1280,740,(c,w,h)=>{c.fillStyle='#EEF2F5';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.fillRect(0,0,w,74);c.fillStyle=TEAL;c.beginPath();c.roundRect(w-250,16,226,44,10);c.fill();c.fillStyle='#fff';c.font=font(22,600);c.fillText('Download PDF',w-208,46);c.fillStyle=INK;c.font=font(30);c.fillText('Edit PDF',28,48);
  const sheet=(x,ed)=>{c.fillStyle='#4A6072';c.font=font(22,600);c.fillText(ed?'Editing':'Original',x,112);c.fillStyle='#fff';c.fillRect(x,128,596,590);c.fillStyle=ed?'#B4233F':INK;c.font=font(46);c.fillText(ed?'Invoice 2027':'Invoice 2026',x+36,200);c.fillStyle='#C3D0D9';for(let i=0;i<4;i++)c.fillRect(x+36,232+i*30,[500,470,520,300][i],13);
   c.fillStyle=ed?SUN:'#8FB9D6';c.fillRect(x+36,370,300,190);c.fillStyle=ed?TEAL:'#fff';c.beginPath();ed?(c.moveTo(x+80,540),c.lineTo(x+180,410),c.lineTo(x+290,540)):c.arc(x+186,465,58,0,7);c.fill();c.fillStyle='#C3D0D9';for(let i=0;i<5;i++)c.fillRect(x+364,376+i*36,[190,160,190,140,170][i],13);for(let i=0;i<3;i++)c.fillRect(x+36,600+i*32,[520,490,360][i],13);
   if(ed){c.strokeStyle=TEAL;c.lineWidth=5;c.strokeRect(x+24,150,340,66);c.fillStyle='#fff';for(const[a,b]of[[24,150],[364,216]]){c.fillRect(x+a-8,b-8,16,16);c.strokeRect(x+a-8,b-8,16,16);}}};sheet(28,0);sheet(656,1);});
 sc.emissive.set('#fff');sc.emissiveMap=sc.map;sc.emissiveIntensity=.42;sc.roughness=.45;add(g,new PlaneGeometry(4.24,2.42),sc,0,2.06,.085,{cast:false,recv:false});}
/* keyboard and mouse belong to the desk */
{const k=new Group();k.position.set(-1,.03,1.05);desk.add(k);add(k,box(2.9,.1,.95,.06),'#F2F6F8',0,.05,0);const key=box(.17,.07,.15,.025),km=mat('#FFFFFF',.6),kt=mat(TEAL,.6);for(let r=0;r<4;r++)for(let i=0;i<13;i++){if(r===3&&i>3&&i<9)continue;add(k,key,r===2&&i===12?kt:km,-1.29+i*.215,.125,-.31+r*.2);}add(k,box(1.02,.07,.15,.025),km,0,.125,.29);
 const m=add(desk,new SphereGeometry(.26,32,20),'#F7FAFB',1.05,.09,1.1);m.scale.set(.75,.55,1.15);}
/* Merge, split, compress: letter trays */
{const g=make('pdf',-4.15,-.35,.22),t=mat('#2A8387',.6);for(const y of[.05,.72]){add(g,box(1.75,.06,2.2,.03),t,0,y,0);for(const x of[-.86,.86])add(g,box(.05,.34,2.2,.02),t,x,y+.16,0);add(g,box(1.75,.34,.05,.02),t,0,y+.16,-1.08);}
 for(const[x,z]of[[-.84,-1.05],[.84,-1.05],[-.84,1],[.84,1]])add(g,cyl(.035,.035,.7,12),'#BFCED7',x,.38,z);
 for(let i=0;i<5;i++)add(g,box(1.5,.022,2,.005),i%2?'#EEF3F6':PAPER,(i%3-1)*.03,.1+i*.026,(i%2)*.04,{ry:(i-2)*.012});for(let i=0;i<7;i++)add(g,box(1.5,.022,2,.005),i%2?'#EEF3F6':PAPER,(i%3-1)*.035,.77+i*.026,(i%2)*.05,{ry:(i-3)*.014});
 const top=paint(384,512,(c,w,h)=>{c.fillStyle='#fff';c.fillRect(0,0,w,h);c.fillStyle='#B4233F';c.beginPath();c.roundRect(34,36,120,58,10);c.fill();c.fillStyle='#fff';c.font=font(38);c.fillText('PDF',56,79);c.fillStyle='#BCCAD4';for(let i=0;i<9;i++)c.fillRect(34,132+i*36,[310,290,316,200,0,306,280,310,170][i],13);});
 add(g,new PlaneGeometry(1.46,1.95),top,.02,.945,.03,{rx:-Math.PI/2,cast:false,ry:0});}
/* Renewals: flip calendar with today's date */
{const g=make('renew',2.5,-1.05,-.2),d=new Date();add(g,box(1.7,.07,1.1,.03),TEAL,0,.035,0);
 const p=paint(512,480,(c,w,h)=>{c.fillStyle='#fff';c.fillRect(0,0,w,h);c.fillStyle='#B4233F';c.fillRect(0,0,w,118);c.textAlign='center';c.fillStyle='#fff';c.font=font(58);c.fillText(d.toLocaleDateString('en-GB',{month:'long'}),w/2,80);c.fillStyle=INK;c.font=font(250);c.fillText(d.getDate(),w/2,352);c.font=font(44,600);c.fillStyle='#4A6072';c.fillText(d.toLocaleDateString('en-GB',{weekday:'long'}),w/2,430);});
 const f=new Group();f.position.set(0,.07,.42);f.rotation.x=-.28;g.add(f);add(f,box(1.6,1.56,.05,.02),'#F2F5F7',0,.78,0);add(f,new PlaneGeometry(1.54,1.46),p,0,.75,.028,{cast:false});const b=new Group();b.position.set(0,.07,-.46);b.rotation.x=.28;g.add(b);add(b,box(1.6,1.56,.05,.02),'#E3EAEE',0,.78,0);
 for(let i=0;i<7;i++)add(g,new TorusGeometry(.085,.018,8,20),mat('#8FA3B0',.35,.6),-.6+i*.2,1.6,-.02,{ry:Math.PI/2});}
/* Daily tasks: clipboard and pencil */
{const g=make('tasks',2.2,1.0,-.14);add(g,box(1.55,.06,2.05,.04),'#8A5A34',0,.05,0);const p=paint(440,580,(c,w,h)=>{c.fillStyle='#FFFEFA';c.fillRect(0,0,w,h);c.fillStyle=INK;c.font=font(48);c.fillText('Today',40,96);for(let i=0;i<5;i++){const y=150+i*80;c.lineWidth=6;c.strokeStyle=i<3?TEAL:'#9DB2BF';c.beginPath();c.roundRect(40,y,42,42,8);c.stroke();if(i<3){c.beginPath();c.moveTo(49,y+21);c.lineTo(59,y+32);c.lineTo(76,y+9);c.stroke();}c.fillStyle=i<3?'#D3DDE3':'#8FA3B0';c.fillRect(108,y+14,[270,220,250,280,190][i],14);}});
 add(g,box(1.36,.03,1.76,.01),PAPER,0,.09,.07);add(g,new PlaneGeometry(1.34,1.74),p,0,.108,.07,{rx:-Math.PI/2,cast:false});add(g,box(.62,.1,.22,.04),mat('#AFC0CB',.35,.6),0,.14,-.88);
 const q=new Group();q.position.set(1,.1,.1);q.rotation.set(0,.22,0);g.add(q);add(q,cyl(.055,.055,1.25,6),SUN,0,0,0,{rx:Math.PI/2});add(q,new ConeGeometry(.055,.17,6),'#EBCFA6',0,0,-.71,{rx:-Math.PI/2});add(q,cyl(.057,.057,.09,12),'#AFC0CB',0,0,.66,{rx:Math.PI/2});add(q,cyl(.055,.055,.1,12),'#E58A97',0,0,.75,{rx:Math.PI/2});}
/* Family Budget: calculator and coins */
{const g=make('budget',4.45,.95,-.3);add(g,box(1.12,.2,1.6,.08),mat('#22465C',.6),0,.12,0);const d=paint(256,96,(c,w,h)=>{c.fillStyle='#CFE3C8';c.fillRect(0,0,w,h);c.fillStyle='#23402B';c.font='600 56px ui-monospace,monospace';c.textAlign='right';c.fillText('248.500',w-14,68);});add(g,new PlaneGeometry(.92,.34),d,0,.225,-.52,{rx:-Math.PI/2,cast:false});
 for(let r=0;r<4;r++)for(let i=0;i<4;i++)add(g,box(.19,.07,.19,.03),i===3?(r===3?'#E0A21B':'#2A8387'):'#F2F6F8',-.36+i*.24,.24,-.18+r*.24);
 const gold=mat('#F0C343',.45,0);for(const[x,z,n]of[[-.98,.25,6],[-.8,.66,3],[-1.02,-.22,2]])for(let i=0;i<n;i++)add(g,cyl(.21,.21,.06,32),gold,x+(i%2)*.015,.03+i*.063,z);}

/* things that are just nice to have on a desk */
/* the cup itself is assets/cup.js; only its coaster stays here */
add(desk,cyl(.52,.52,.05),'#C58B57',-2.95,.04,1.45);add(desk,new TorusGeometry(.33,.02,8,48),'#8A5A34',-2.95,.068,1.45,{rx:Math.PI/2,cast:false});
{const p=new Group();p.position.set(4.75,0,-1.45);desk.add(p);add(p,cyl(.42,.32,.62),'#F2F6F8',0,.31,0);add(p,cyl(.39,.39,.03),'#6B4A32',0,.61,0);const leaf=new SphereGeometry(.5,12,16);for(let i=0;i<9;i++){const a=i*2.4,t=.1+i*.045,h=1.75-i*.1,l=add(p,leaf,i%3===1?'#5FAE77':i%3?'#3F8F5F':'#4C9E6B',Math.cos(a)*(.06+t*.35),.6+h*.46,Math.sin(a)*(.06+t*.35));l.scale.set(.3,h,.07);l.rotation.set(Math.sin(a)*t,a*1.3,-Math.cos(a)*t);}}
/* wall clock showing the real time */
const clock=new Group();clock.position.set(-2.6,4.75,-3.2);scene.add(clock);add(clock,cyl(.85,.85,.14,56),'#FFFFFF',0,0,0,{rx:Math.PI/2});add(clock,new TorusGeometry(.85,.07,14,64),INK,0,0,.06);for(let i=0;i<12;i++){const a=i*Math.PI/6;add(clock,box(i%3?.035:.06,i%3?.1:.17,.02,.008),INK,Math.sin(a)*.66,Math.cos(a)*.66,.08,{rz:-a,cast:false});}
const hand=(w,l,c,z)=>{const g=new Group();g.position.z=z;clock.add(g);add(g,box(w,l,.02,.008),c,0,l/2-.08,0,{cast:false});return g;},hh=hand(.07,.46,INK,.1),mh=hand(.05,.64,INK,.12),sh=hand(.022,.7,'#B4233F',.14);add(clock,cyl(.05,.05,.06,20),'#B4233F',0,0,.15,{rx:Math.PI/2,cast:false});
const tell=()=>{const d=new Date(),s=d.getSeconds(),m=d.getMinutes()+s/60,h=d.getHours()%12+m/60;hh.rotation.z=-h*Math.PI/6;mh.rotation.z=-m*Math.PI/30;sh.rotation.z=-s*Math.PI/30;};

/* ---------- framing: the headline keeps the left side on wide screens ---------- */
const anchor={edit:[0,3.5,0],pdf:[0,1.35,-.4],renew:[0,1.8,0],tasks:[-.1,0,1.1],budget:[-.1,0,.95]},below={tasks:1,budget:1},look=new Vector3(),v=new Vector3();let W=0,H=0,wide=true,dist=22;
function size(){
  W=room.clientWidth;H=room.clientHeight;wide=W>1000;gl.setPixelRatio(Math.min(devicePixelRatio||1,W>1500?1.5:2));gl.setSize(W,H,false);cam.aspect=W/H;
  const t=Math.tan(cam.fov*Math.PI/360),need=wide?11.8/(W/H*.62):11.6/(W/H);dist=Math.max(need,wide?8.9:8.4)/(2*t)+1.6;
  if(wide)cam.setViewOffset(W,H,-W*.185,-H*.045,W,H);else cam.clearViewOffset();cam.updateProjectionMatrix();dirty=true;
}
/* ---------- one loop, only while something is changing ---------- */
let dirty=true,raf=0,last=0,seen=true,px=0,py=0,cx=0,cy=0,over=null,t0=0,shadow=true;const ids=Object.keys(tool);
const ease=k=>1-Math.pow(1-k,3);
function frame(t){
  raf=0;const dt=Math.min(.05,(t-last)/1000||.016);last=t;if(!t0)t0=t;let busy=false;
  const k=1-Math.exp(-dt*5);if(Math.abs(px-cx)+Math.abs(py-cy)>.002){cx+=(px-cx)*k;cy+=(py-cy)*k;busy=true;}
  ids.forEach((id,i)=>{const o=tool[id];if(o.drop>0){const q=Math.min(1,Math.max(0,(t-t0-250-i*130)/620));o.drop=q>=1?0:1-ease(q);busy=shadow=true;}
    o.want=over===id?1:0;if(Math.abs(o.want-o.lift)>.003){o.lift+=(o.want-o.lift)*(1-Math.exp(-dt*11));busy=shadow=true;}else o.lift=o.want;
    o.in.position.y=o.lift*(id==='edit'?.16:.34)+o.drop*3.2;o.in.rotation.x=o.lift*(id==='edit'?-.04:.1);o.in.visible=o.drop<1;});
  tell();look.set(0,wide?1.25:1.1,0);cam.position.set(cx*1.6,(wide?8.4:9)+cy*.8,dist);cam.lookAt(look);cam.updateMatrixWorld();
  if(shadow){gl.shadowMap.needsUpdate=true;shadow=false;}gl.render(scene,cam);label();dirty=false;if(busy)wake();
}
function label(){v.set(-2.95,.07,1.45).project(cam);window.cupHome=[(v.x+1)/2*W,(1-v.y)/2*H];for(const a of tags){const o=tool[a.dataset.tool],p=anchor[a.dataset.tool];v.set(p[0],p[1],p[2]);o.in.localToWorld(v).project(cam);const w=a.offsetWidth,x=Math.min(W-w-8,Math.max(8,(v.x+1)/2*W-w*(!wide&&a.dataset.tool==='tasks'?.95:.5)));a.style.transform=`translate(${x.toFixed(1)}px,${((1-v.y)/2*H-(below[a.dataset.tool]?-6:a.offsetHeight)).toFixed(1)}px)`;a.style.opacity=o.drop>0?0:1;}}
const wake=()=>{if(!raf&&seen&&!document.hidden)raf=requestAnimationFrame(frame);};
setInterval(wake,1000); // the second hand
scene.updateMatrixWorld(true);
const ray=new Raycaster(),m2=new Vector2(),hits=[];for(const id of ids){const b=new Box3().setFromObject(tool[id].in),s=b.getSize(new Vector3()),c=b.getCenter(new Vector3());const h=new Mesh(new BoxGeometry(s.x,s.y,s.z),new MeshBasicMaterial({visible:false}));h.position.copy(c);h.userData.id=id;scene.add(h);hits.push(h);}
const find=e=>{const r=room.getBoundingClientRect();m2.set((e.clientX-r.left)/W*2-1,1-(e.clientY-r.top)/H*2);ray.setFromCamera(m2,cam);return ray.intersectObjects(hits)[0]?.object.userData.id||null;};
const set=id=>{if(id===over)return;over=id;room.style.cursor=id?'pointer':'';tags.forEach(a=>a.classList.toggle('on',a.dataset.tool===id));wake();};
room.addEventListener('pointermove',e=>{const r=room.getBoundingClientRect();if(!calm&&e.pointerType!=='touch'){px=(e.clientX-r.left)/W*2-1;py=1-(e.clientY-r.top)/H*2;}if(e.pointerType!=='touch')set(e.target.closest('#tags a')?.dataset.tool||(e.target===view?find(e):null));wake();});
room.addEventListener('pointerleave',()=>{px=py=0;set(null);wake();});
view.addEventListener('click',e=>{const id=over||find(e);if(id)tags.find(a=>a.dataset.tool===id).click();});
tags.forEach(a=>{a.addEventListener('focus',()=>set(a.dataset.tool));a.addEventListener('blur',()=>set(null));});
new ResizeObserver(()=>{size();wake();}).observe(room);new IntersectionObserver(([e])=>{seen=e.isIntersecting;wake();}).observe(room);document.addEventListener('visibilitychange',wake);
view.addEventListener('webglcontextlost',e=>{e.preventDefault();room.classList.add('flat');});view.addEventListener('webglcontextrestored',()=>{room.classList.remove('flat');shadow=true;wake();});
size();room.classList.add('live');wake();
}
