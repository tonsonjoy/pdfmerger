/* Cleans a faded mark out of a scanned page. Works on plain RGBA pixels.
   1. Measure the paper colour around each spot, and express every pixel as a share of it.
   2. Find the mark's own colour: an even, faded tone with paper around it. Logos, table
      headings, shaded rows and photos have other colours or shapes and are left alone.
   3. Bare mark becomes paper. Where print crosses the mark, the mark's tint is divided out,
      so black and coloured print underneath keeps its own colour. */
function paper(d,W,H){ // paper colour on a coarse grid, read between the lines and between the letters of the mark
  const nx=6,ny=8,g=new Float32Array(nx*ny*3),all=[],lum=i=>(d[i]*77+d[i+1]*150+d[i+2]*29)>>8;
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const h=new Uint32Array(256),X0=Math.floor(x*W/nx),X1=Math.floor((x+1)*W/nx),Y0=Math.floor(y*H/ny),Y1=Math.floor((y+1)*H/ny),st=Math.max(1,Math.round(Math.sqrt((X1-X0)*(Y1-Y0)/20000)));let n=0;
    for(let j=Y0;j<Y1;j+=st)for(let i=X0;i<X1;i+=st){h[lum((j*W+i)*4)]++;n++;}
    let c=0,q=255;while(q>0&&(c+=h[q])<n*.12)q--;
    let r=0,G=0,b=0,m=0;for(let j=Y0;j<Y1;j+=st)for(let i=X0;i<X1;i+=st){const k=(j*W+i)*4;if(Math.abs(lum(k)-q)<=4){r+=d[k];G+=d[k+1];b+=d[k+2];m++;}}
    const o=(y*nx+x)*3;m=m||1;g[o]=r/m;g[o+1]=G/m;g[o+2]=b/m;all.push(q);
  }
  const mid=all.slice().sort((a,b)=>a-b)[all.length>>1],ok=all.map(v=>v>mid*.88); // a block covered by a picture borrows from its neighbours
  for(let k=0;k<all.length;k++)if(!ok[k]){let r=0,G=0,b=0,w=0;for(let m=0;m<all.length;m++)if(ok[m]){const dx=k%nx-m%nx,dy=(k/nx|0)-(m/nx|0),q=1/(dx*dx+dy*dy)**2;r+=g[m*3]*q;G+=g[m*3+1]*q;b+=g[m*3+2]*q;w+=q;}if(w){g[k*3]=r/w;g[k*3+1]=G/w;g[k*3+2]=b/w;}}
  return(x,y,out)=>{const u=Math.min(nx-1,Math.max(0,x*nx/W-.5)),v=Math.min(ny-1,Math.max(0,y*ny/H-.5)),x0=u|0,y0=v|0,x1=Math.min(nx-1,x0+1),y1=Math.min(ny-1,y0+1),a=u-x0,b=v-y0;
    for(let c=0;c<3;c++)out[c]=(g[(y0*nx+x0)*3+c]*(1-a)+g[(y0*nx+x1)*3+c]*a)*(1-b)+(g[(y1*nx+x0)*3+c]*(1-a)+g[(y1*nx+x1)*3+c]*a)*b;};
}
function grow(m,w,h,r){ // widen a mask by r pixels, one direction at a time
  if(r<1)return m.slice();const t=new Uint8Array(m.length),o=new Uint8Array(m.length);
  for(let y=0;y<h;y++){let last=-1e9;for(let x=0;x<w;x++){const k=y*w+x;if(m[k])last=x;if(x-last<=r)t[k]=1;}last=1e9;for(let x=w-1;x>=0;x--){const k=y*w+x;if(m[k])last=x;if(last-x<=r)t[k]=1;}}
  for(let x=0;x<w;x++){let last=-1e9;for(let y=0;y<h;y++){const k=y*w+x;if(t[k])last=y;if(y-last<=r)o[k]=1;}last=1e9;for(let y=h-1;y>=0;y--){const k=y*w+x;if(t[k])last=y;if(last-y<=r)o[k]=1;}}
  return o;
}
const flip=m=>m.map(v=>v?0:1),shrink=(m,w,h,r)=>r<1?m.slice():flip(grow(flip(m),w,h,r));

/* the box as shares of the paper colour, 0 to 250 for each channel, lightly smoothed against scanner noise */
function share(d,W,x0,y0,w,h,bgAt){
  const a=new Uint8Array(w*h*3),bg=[0,0,0];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){if(!(x&7))bgAt(x+x0,y+y0,bg);const i=((y+y0)*W+x+x0)*4,k=(y*w+x)*3;for(let c=0;c<3;c++)a[k+c]=Math.min(250,d[i+c]/(bg[c]||1)*240);}
  const s=new Uint8Array(a.length);
  for(let y=0;y<h;y++){const u=Math.max(0,y-1)*w,v=y*w,z=Math.min(h-1,y+1)*w;for(let x=0;x<w;x++){const l=Math.max(0,x-1),r=Math.min(w-1,x+1);for(let c=0;c<3;c++)s[(v+x)*3+c]=(a[(u+l)*3+c]+a[(u+x)*3+c]+a[(u+r)*3+c]+a[(v+l)*3+c]+2*a[(v+x)*3+c]+a[(v+r)*3+c]+a[(z+l)*3+c]+a[(z+x)*3+c]+a[(z+r)*3+c])/10;}}
  return{raw:a,s};
}
const L=(s,k)=>(s[k]*77+s[k+1]*150+s[k+2]*29)/256;
function tones(s,w,h){ // the even, faded colours in the box, most common first
  const B=new Map(),st=Math.max(1,Math.round(Math.sqrt(w*h/400000)));
  for(let y=2;y<h-2;y+=st)for(let x=2;x<w-2;x+=st){const k=(y*w+x)*3,l=L(s,k);if(l<84||Math.min(s[k],s[k+1],s[k+2])>226)continue;
    let flat=true;for(const q of[k-6,k+6,k-6*w,k+6*w])for(let c=0;c<3;c++)if(Math.abs(s[q+c]-s[k+c])>14){flat=false;break;}
    if(!flat)continue;const id=(s[k]>>3)*1024+(s[k+1]>>3)*32+(s[k+2]>>3),b=B.get(id);if(b){b[0]++;b[1]+=s[k];b[2]+=s[k+1];b[3]+=s[k+2];}else B.set(id,[1,s[k],s[k+1],s[k+2]]);}
  const l=[...B.values()].sort((a,b)=>b[0]-a[0]).slice(0,400).map(b=>[b[1]/b[0],b[2]/b[0],b[3]/b[0],b[0]]),out=[];
  for(const b of l){const c=out.find(o=>Math.max(Math.abs(o[0]-b[0]),Math.abs(o[1]-b[1]),Math.abs(o[2]-b[2]))<17);
    if(c){const t=c[3]+b[3];for(let i=0;i<3;i++)c[i]=(c[i]*c[3]+b[i]*b[3])/t;c[3]=t;}else if(out.length<10)out.push(b.slice());}
  return out.sort((a,b)=>b[3]-a[3]).slice(0,6);
}
const evenIn=(s,w,h)=>k=>{const x=k/3%w|0,y=k/3/w|0;if(x<2||y<2||x>w-3||y>h-3)return false;for(const q of[k-6,k+6,k-6*w,k+6*w])for(let c=0;c<3;c++)if(Math.abs(s[q+c]-s[k+c])>14)return false;return true;};
function shape(s,w,h,m,r,tol,dpi){ // where one tone lies, without the thin soft edges of ordinary print, and whether it looks like a mark
  const on=new Uint8Array(w*h);for(let k=0,q=0;k<on.length;k++,q+=3)on[k]=Math.abs(s[q]-m[0])<tol&&Math.abs(s[q+1]-m[1])<tol&&Math.abs(s[q+2]-m[2])<tol?1:0;
  const e=grow(shrink(on,w,h,r),w,h,r+1);let n=0;for(let k=0;k<on.length;k++)n+=on[k]&=e[k];
  const S=Math.max(4,Math.round(dpi/18)),gw=Math.ceil(w/S),gh=Math.ceil(h/S),cell=new Uint16Array(gw*gh);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(on[y*w+x])cell[(y/S|0)*gw+(x/S|0)]++;
  const lab=grow(Uint8Array.from(cell,v=>v>S*S*.12?1:0),gw,gh,2),seen=new Int32Array(gw*gh),good=[],even=evenIn(s,w,h);let id=0,area=0;
  for(let q0=0;q0<lab.length;q0++)if(lab[q0]&&!seen[q0]){
    const q=[q0];seen[q0]=++id;let a=gw,b=gh,c=0,f=0,t=0;const own=[];
    while(q.length){const k=q.pop(),x=k%gw,y=k/gw|0;if(cell[k]>S*S*.12){own.push(k);t+=cell[k];a=Math.min(a,x);b=Math.min(b,y);c=Math.max(c,x);f=Math.max(f,y);}
      for(const[X,Y]of[[x+1,y],[x-1,y],[x,y+1],[x,y-1]])if(X>=0&&Y>=0&&X<gw&&Y<gh&&lab[Y*gw+X]&&!seen[Y*gw+X]){seen[Y*gw+X]=id;q.push(Y*gw+X);}}
    const bw=c-a+1,bh=f-b+1,fill=t/(bw*bh*S*S);if(own.length<6)continue;
    let pap=0,oth=0; // just outside a mark there is paper or dark print; in a photo there are other tones
    for(const k of own){const x=(k%gw)*S,y=(k/gw|0)*S;for(const[X,Y]of[[x-S,y+S/2|0],[x+S*2,y+S/2|0],[x+(S/2|0),y-S],[x+(S/2|0),y+S*2]]){if(X<0||Y<0||X>=w||Y>=h)continue;const z=Y*w+X;if(on[z])continue;const l=L(s,z*3);if(l>222)pap++;else if(l>84&&even(z*3))oth++;}}
    if(fill<.035||fill>.8||fill>.5&&Math.min(bw,bh)<.16*Math.max(bw,bh)||pap<oth*1.1)continue;
    good.push({id,x0:a*S,y0:b*S,x1:(c+1)*S,y1:(f+1)*S,t});area+=t;
  }
  return{on,n,area,good,seen,S,gw};
}
function best(s,w,h,r,tol,dpi,pageW,pageH){
  let top=null;for(const m of tones(s,w,h)){const z=shape(s,w,h,m,r,tol,dpi);if(pageW){ // on a whole page, a mark is large: small logos and icons do not count
      const g=z.good;if(!g.length)continue;const u=Math.hypot(Math.max(...g.map(b=>b.x1))-Math.min(...g.map(b=>b.x0)),Math.max(...g.map(b=>b.y1))-Math.min(...g.map(b=>b.y0)));if(u<.18*Math.hypot(pageW,pageH)||z.area<w*h*.0025)continue;}
    if(z.area>(top?.area||0))top={m,...z};}
  return top;
}

/** Fills the mark inside each box ([x0,y0,x1,y1] in pixels). strength: -3 to 3, how far from the mark's own shade still counts. */
export function clean(d,W,H,boxes,dpi,strength=0){
  const bgAt=paper(d,W,H),bg=[0,0,0],r=Math.max(1,Math.round(dpi/200)),tol=20+strength*4;
  for(const b of boxes){
    const x0=Math.max(0,Math.floor(b[0])),y0=Math.max(0,Math.floor(b[1])),w=Math.min(W,Math.ceil(b[2]))-x0,h=Math.min(H,Math.ceil(b[3]))-y0;if(w<12||h<12)continue;
    const{raw,s}=share(d,W,x0,y0,w,h,bgAt);let z=best(s,w,h,r,tol,dpi);
    if(!z)continue; // nothing here looks like a faded mark, so nothing is touched
    const{m,on,seen,S,gw,good}=z,ids=new Set(good.map(g=>g.id));
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const k=y*w+x;if(on[k]&&!ids.has(seen[(y/S|0)*gw+(x/S|0)]))on[k]=0;}
    const cr=Math.max(3,Math.round(dpi/200*7)),over=shrink(grow(on,w,h,cr),w,h,cr),mc=(m[0]+m[1]+m[2])/3,mv=[m[0]-mc,m[1]-mc,m[2]-mc],ml=Math.hypot(...mv),tint=ml>24,rim=grow(over,w,h,tint?r*3+8:r+3),lm=L(m,0)*.93,dm=[240-m[0],240-m[1],240-m[2]],dd=dm[0]**2+dm[1]**2+dm[2]**2||1;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const k=y*w+x;if(!rim[k])continue;const q=k*3,i=((y+y0)*W+x+x0)*4;bgAt(x+x0,y+y0,bg);
      const e0=240-raw[q],e1=240-raw[q+1],e2=240-raw[q+2],a=(e0*dm[0]+e1*dm[1]+e2*dm[2])/dd,res=Math.max(Math.abs(e0-a*dm[0]),Math.abs(e1-a*dm[1]),Math.abs(e2-a*dm[2])); // a: how much mark explains this pixel
      if(on[k]||a<1.22&&res<18&&(over[k]||a>.12)||res<60&&L(raw,q)>=(over[k]?lm:Math.max(lm,176))){d[i]=bg[0];d[i+1]=bg[1];d[i+2]=bg[2];}
      else{
        if(tint){ // a red or blue mark: whatever still has its hue belongs to it, also where the scan smeared the edges
          const pc=(raw[q]+raw[q+1]+raw[q+2])/3,v0=raw[q]-pc,v1=raw[q+1]-pc,v2=raw[q+2]-pc,vl=Math.hypot(v0,v1,v2),same=(v0*mv[0]+v1*mv[1]+v2*mv[2])/((vl||1)*ml);
          if(same>.86&&vl>7){const ink=Math.max(0,Math.min(1,(Math.max(raw[q],raw[q+1],raw[q+2])/Math.max(m[0],m[1],m[2])-.12)/.62));for(let c=0;c<3;c++)d[i+c]=bg[c]*ink;continue;} // the mark's brightest channel shows the print under it
        }
        if(over[k])for(let c=0;c<3;c++)d[i+c]=Math.min(bg[c],raw[q+c]/m[c]*bg[c]);
      }}
  }
}

/** Looks for a faded mark on a small picture of the page. Returns boxes as fractions of the page. */
export function find(d,W,H,dpi){
  const{s}=share(d,W,0,0,W,H,paper(d,W,H)),z=best(s,W,H,1,20,dpi,W,H);if(!z)return[];
  const g=z.good,p=14;return[[Math.max(0,(Math.min(...g.map(b=>b.x0))-p)/W),Math.max(0,(Math.min(...g.map(b=>b.y0))-p)/H),Math.min(1,(Math.max(...g.map(b=>b.x1))+p)/W),Math.min(1,(Math.max(...g.map(b=>b.y1))+p)/H)]];
}
