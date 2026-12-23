/* Cleans a faded mark out of a scanned page. Works on plain RGBA pixels.
   The paper colour is measured around each spot, dark ink is kept, and everything
   between ink and paper inside the box is filled with the paper colour. */
const lum=(d,i)=>(d[i]*77+d[i+1]*150+d[i+2]*29)>>8;
const chroma=(d,i)=>Math.max(d[i],d[i+1],d[i+2])-Math.min(d[i],d[i+1],d[i+2]);

function paper(d,W,H){ // paper colour on a coarse grid, read between the lines and between the letters of the mark
  const nx=6,ny=8,g=new Float32Array(nx*ny*3),all=[];
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const h=new Uint32Array(256),X0=Math.floor(x*W/nx),X1=Math.floor((x+1)*W/nx),Y0=Math.floor(y*H/ny),Y1=Math.floor((y+1)*H/ny),st=Math.max(1,Math.round(Math.sqrt((X1-X0)*(Y1-Y0)/20000)));let n=0;
    for(let j=Y0;j<Y1;j+=st)for(let i=X0;i<X1;i+=st){h[lum(d,(j*W+i)*4)]++;n++;}
    let c=0,q=255;while(q>0&&(c+=h[q])<n*.12)q--; // bright end of the block
    let r=0,G=0,b=0,m=0;for(let j=Y0;j<Y1;j+=st)for(let i=X0;i<X1;i+=st){const k=(j*W+i)*4;if(Math.abs(lum(d,k)-q)<=4){r+=d[k];G+=d[k+1];b+=d[k+2];m++;}}
    const o=(y*nx+x)*3;m=m||1;g[o]=r/m;g[o+1]=G/m;g[o+2]=b/m;all.push(q);
  }
  const mid=all.slice().sort((a,b)=>a-b)[all.length>>1]; // a block covered by a picture borrows from its neighbours
  const ok=all.map(v=>v>mid*.88);
  for(let k=0;k<all.length;k++)if(!ok[k]){let r=0,G=0,b=0,w=0;for(let m=0;m<all.length;m++)if(ok[m]){const dx=k%nx-m%nx,dy=(k/nx|0)-(m/nx|0),q=1/(dx*dx+dy*dy)**2;r+=g[m*3]*q;G+=g[m*3+1]*q;b+=g[m*3+2]*q;w+=q;}if(w){g[k*3]=r/w;g[k*3+1]=G/w;g[k*3+2]=b/w;}}
  return(x,y,out)=>{const u=Math.min(nx-1,Math.max(0,x*nx/W-.5)),v=Math.min(ny-1,Math.max(0,y*ny/H-.5)),x0=u|0,y0=v|0,x1=Math.min(nx-1,x0+1),y1=Math.min(ny-1,y0+1),a=u-x0,b=v-y0;
    for(let c=0;c<3;c++)out[c]=(g[(y0*nx+x0)*3+c]*(1-a)+g[(y0*nx+x1)*3+c]*a)*(1-b)+(g[(y1*nx+x0)*3+c]*(1-a)+g[(y1*nx+x1)*3+c]*a)*b;};
}
function grow(m,w,h,r){ // widen a mask by r pixels, one direction at a time
  const t=new Uint8Array(m.length),o=new Uint8Array(m.length);
  for(let y=0;y<h;y++){let last=-1e9;for(let x=0;x<w;x++){const k=y*w+x;if(m[k])last=x;if(x-last<=r)t[k]=1;}last=1e9;for(let x=w-1;x>=0;x--){const k=y*w+x;if(m[k])last=x;if(last-x<=r)t[k]=1;}}
  for(let x=0;x<w;x++){let last=-1e9;for(let y=0;y<h;y++){const k=y*w+x;if(t[k])last=y;if(y-last<=r)o[k]=1;}last=1e9;for(let y=h-1;y>=0;y--){const k=y*w+x;if(t[k])last=y;if(last-y<=r)o[k]=1;}}
  return o;
}
function look(d,W,H,x0,y0,x1,y1,r,strength,bgAt){ // sort the pixels of a box into ink, mark and paper
  const w=x1-x0,h=y1-y0,rel=new Uint8Array(w*h),col=new Uint8Array(w*h),bg=[0,0,0],dark=new Uint8Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=((y+y0)*W+x+x0)*4;if(!(x&7))bgAt(x+x0,y+y0,bg);const B=(bg[0]*77+bg[1]*150+bg[2]*29)/256||1,k=y*w+x;
    rel[k]=Math.min(255,lum(d,i)/B*200);const cb=Math.max(...bg)-Math.min(...bg);col[k]=Math.max(0,chroma(d,i)-cb)>45&&rel[k]>50?1:0;if(rel[k]<80&&!col[k])dark[k]=1;}
  const near=grow(dark,w,h,r*2),hist=new Uint32Array(256);let n=0; // the mark's own shade: most common tone away from text
  for(let k=0;k<rel.length;k++)if(!near[k]&&!col[k]&&rel[k]<188){hist[rel[k]]++;n++;}
  let lvl=170,best=0;for(let v=60;v<188;v++){let c=0;for(let q=-6;q<=6;q++)c+=hist[v+q]||0;if(c>best){best=c;lvl=v;}}
  if(n<rel.length*.004)lvl=175; // no clear mark here, so be gentle
  const cut=Math.max(45,Math.min(165,lvl*.8-strength*12));
  return{w,h,rel,col,near,lvl,cut,n,tight:n?best/n:0};
}

/** Fills the mark inside each box ([x0,y0,x1,y1] in pixels). dpi sets how much of a letter's soft edge is kept. */
export function clean(d,W,H,boxes,dpi,strength=0){
  const r=Math.max(1,Math.round(dpi/150)),bgAt=paper(d,W,H),bg=[0,0,0];
  for(const b of boxes){
    const x0=Math.max(0,Math.floor(b[0])),y0=Math.max(0,Math.floor(b[1])),x1=Math.min(W,Math.ceil(b[2])),y1=Math.min(H,Math.ceil(b[3]));if(x1-x0<3||y1-y0<3)continue;
    const{w,h,rel,col,lvl,cut}=look(d,W,H,x0,y0,x1,y1,r,strength,bgAt),ink=new Uint8Array(w*h),seed=new Uint8Array(w*h);
    for(let k=0;k<rel.length;k++)if(rel[k]<cut&&!col[k])ink[k]=1;
    const edge=grow(ink,w,h,r);for(let k=0;k<rel.length;k++)if(!edge[k]&&(rel[k]<193||col[k]))seed[k]=1;
    const by=grow(seed,w,h,r*3); // letters that touch the mark
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const k=y*w+x;if(!by[k]||ink[k])continue;const i=((y+y0)*W+x+x0)*4;bgAt(x+x0,y+y0,bg);
      if(!edge[k]||col[k]){d[i]=bg[0];d[i+1]=bg[1];d[i+2]=bg[2];}
      else{const t=Math.min(1,Math.max(0,(rel[k]-cut)/Math.max(8,lvl*.97-cut)));for(let c=0;c<3;c++)d[i+c]+=(bg[c]-d[i+c])*t;}}
  }
}

/** Looks for a faded mark on a small picture of the page. Returns boxes as fractions of the page. */
export function find(d,W,H,dpi){
  const r=Math.max(1,Math.round(dpi/150)),L=look(d,W,H,0,0,W,H,r,0,paper(d,W,H)),S=6,gw=Math.floor(W/S),gh=Math.floor(H/S),cell=new Uint8Array(gw*gh);
  for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){let m=0,f=0;for(let j=0;j<S;j++)for(let i=0;i<S;i++){const k=(y*S+j)*W+x*S+i;if(L.near[k]&&!L.col[k])continue;f++;if(L.col[k]||L.rel[k]<190)m++;}if(f>S*S*.2&&m>f*.6)cell[y*gw+x]=1;}
  const lab=grow(cell,gw,gh,2),seen=new Uint8Array(gw*gh),out=[];
  for(let s=0;s<lab.length;s++)if(lab[s]&&!seen[s]){
    const q=[s];seen[s]=1;let a=gw,b=gh,c=0,e=0,n=0;const tones=[];
    while(q.length){const k=q.pop(),x=k%gw,y=k/gw|0;if(cell[k]){n++;a=Math.min(a,x);b=Math.min(b,y);c=Math.max(c,x);e=Math.max(e,y);const p=(y*S+3)*W+x*S+3;if(!L.near[p])tones.push(L.rel[p]);}
      for(const[X,Y]of[[x+1,y],[x-1,y],[x,y+1],[x,y-1]])if(X>=0&&Y>=0&&X<gw&&Y<gh&&lab[Y*gw+X]&&!seen[Y*gw+X]){seen[Y*gw+X]=1;q.push(Y*gw+X);}}
    if(n<12)continue;const fill=n/((c-a+1)*(e-b+1));tones.sort((x,y)=>x-y);
    const t=tones.length,even=t<8||tones[t*.85|0]-tones[t*.15|0]<42;
    if(!even||fill>.88||fill>.55&&Math.min(c-a,e-b)+1<.15*(Math.max(c-a,e-b)+1)||a<1&&c-a<4||c>gw-2&&c-a<4)continue; // photos, shaded table rows and scanner shadows are left alone
    out.push([a*S,b*S,(c+1)*S,(e+1)*S,n]);
  }
  const area=out.reduce((t,b)=>t+b[4],0)/(gw*gh);if(!out.length||area<.002)return[];
  const p=S*2,u=[Math.min(...out.map(b=>b[0]))-p,Math.min(...out.map(b=>b[1]))-p,Math.max(...out.map(b=>b[2]))+p,Math.max(...out.map(b=>b[3]))+p];
  return[[Math.max(0,u[0]/W),Math.max(0,u[1]/H),Math.min(1,u[2]/W),Math.min(1,u[3]/H)]];
}
