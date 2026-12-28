// Try-out: the owner's 3D man does an exercise. Skin bent on the graphics chip (dual quaternions), the app's own studio light.
export const V=(x,y,z)=>[x,y,z],add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len=a=>Math.hypot(...a),nor=a=>mul(a,1/(len(a)||1)),mix=(a,b,t)=>typeof a==='number'?a+(b-a)*t:a.map((v,i)=>mix(v,b[i],t)),rad=d=>d*Math.PI/180;
const off=(a,u)=>sub(a,mul(u,dot(a,u)));
// quaternions, w last
const qm=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]],qc=q=>[-q[0],-q[1],-q[2],q[3]],qa=(ax,d)=>{const h=d/2,s=Math.sin(h);return[ax[0]*s,ax[1]*s,ax[2]*s,Math.cos(h)]};
export const qr=(q,v)=>{const u=[q[0],q[1],q[2]],t=mul(cross(u,v),2);return add(add(v,mul(t,q[3])),cross(u,t))};
const frame=(u,n)=>{u=nor(u);n=nor(off(n,u));return[u,n,cross(u,n)]};
const between=(A,B)=>{const m=[0,1,2].map(i=>[0,1,2].map(j=>A[0][j]*B[0][i]+A[1][j]*B[1][i]+A[2][j]*B[2][i])),t=m[0][0]+m[1][1]+m[2][2];let q;
 if(t>0){const s=Math.sqrt(t+1)*2;q=[(m[2][1]-m[1][2])/s,(m[0][2]-m[2][0])/s,(m[1][0]-m[0][1])/s,s/4]}else{const i=m[0][0]>m[1][1]&&m[0][0]>m[2][2]?0:m[1][1]>m[2][2]?1:2,j=(i+1)%3,k=(i+2)%3,s=Math.sqrt(1+m[i][i]-m[j][j]-m[k][k])*2;q=[0,0,0,(m[k][j]-m[j][k])/s];q[i]=s/4;q[j]=(m[j][i]+m[i][j])/s;q[k]=(m[k][i]+m[i][k])/s}return q};
const swing=(a,b)=>{const c=cross(a,b),w=1+dot(a,b);if(w<1e-6)return qa(V(0,1,0),Math.PI);const q=[...c,w],l=Math.hypot(...q);return q.map(v=>v/l)},slerp=(a,b,t)=>{let d=a.reduce((s,v,i)=>s+v*b[i],0),k=1;if(d<0){k=-1;d=-d}const q=a.map((v,i)=>v*(1-t)+b[i]*k*t);const o=Math.acos(Math.min(1,d));if(o>1e-3){const s=Math.sin(o),x=Math.sin((1-t)*o)/s,y=Math.sin(t*o)/s*k;return a.map((v,i)=>v*x+b[i]*y)}const l=Math.hypot(...q);return q.map(v=>v/l)};
// a bone: turned by q, its rest point r now at p
const B=(q,r,p)=>({q,r,p}),on=(b,v)=>add(qr(b.q,sub(v,b.r)),b.p),turnAt=(b,r,ax,d)=>B(qm(b.q,qa(ax,d)),r,on(b,r));
// ---- the man, standing (decimetres; x to the side, y to his back, z up)
const R={hips:V(0,.05,8.85),spine:V(0,.2,10),chest:V(0,.25,11.6),neck:V(0,.5,14.4),head:V(0,.05,15.6),clav:V(.25,.25,13.95),sh:V(1.85,.45,13.75),el:V(2.68,.45,11.2),wr:V(3.5,-.16,9.15),hip:V(.95,.05,8.85),knee:V(1.2,-.05,4.95),ankle:V(1.48,.42,.85),toe:V(1.8,-1,.25)};
const FING=[[[4.2,-.72,8.15],[4.34,-.85,7.72]],[[4,-.57,8.15],[4.08,-.6,7.65]],[[3.78,-.4,8.12],[3.8,-.47,7.65]],[[3.53,-.24,8.1],[3.51,-.33,7.68]]],TH=[[3.85,-.5,8.85],[4.2,-.95,8.62],[4.42,-1.2,8.57]];
const h0=nor(sub(V(3.9,-.5,8.15),R.wr)),a0=nor(off(V(.8,-.6,0),h0)),n0=cross(h0,a0),X=V(1,0,0),L={th:len(sub(R.knee,R.hip)),sn:len(sub(R.ankle,R.knee)),ar:len(sub(R.el,R.sh)),fo:len(sub(R.wr,R.el))};
const two=(a,b,l1,l2,pole)=>{const d=sub(b,a),D=Math.min(len(d),(l1+l2)*.9995),u=nor(d),x=(l1*l1-l2*l2+D*D)/(2*D),h=Math.sqrt(Math.max(0,l1*l1-x*x)),p=nor(off(pole,u));return{mid:add(add(a,mul(u,x)),mul(p,h)),end:add(a,mul(u,D)),n:cross(u,p)}};
/** k: hips [y,z], lean, curl of the back, look, foot {x,y,z,out,heel}, grip [x,y,z], thumb (which way the thumb points), palmDir for a flat hand. Returns 26 bones, and the points props need. */
export function pose(k){
 const o=new Array(26),q=qa(X,rad(k.lean));o[0]=B(q,R.hips,V(0,k.hips[0],k.hips[1]));o[1]=turnAt(o[0],R.spine,X,rad((k.curl??0)*.5));o[2]=turnAt(o[1],R.chest,X,rad((k.curl??0)*.5));o[3]=turnAt(o[2],R.neck,X,rad((k.look??0)*.5));o[4]=turnAt(o[3],R.head,X,rad((k.look??0)*.5));
 // leg
 const f=k.foot,ank=V(f.x,f.y,f.z),out=rad(f.out??0),fwd=V(Math.sin(out+.2),-Math.cos(out+.2),0),H=on(o[0],R.hip),kp=k.knee?nor(k.knee):fwd,l=two(H,ank,L.th,L.sn,kp);
 const leg=(r1,r2,p1,p2)=>between(frame(sub(r2,r1),cross(sub(r2,r1),V(.2,-1,0))),frame(sub(p2,p1),l.n));
 o[22]=B(leg(R.hip,R.knee,H,l.mid),R.hip,H);o[23]=B(leg(R.knee,R.ankle,l.mid,l.end),R.knee,l.mid);
 const fq=qm(qa(V(0,0,1),out),qa(X,rad(f.heel??0)));o[24]=B(fq,R.ankle,l.end);o[25]=turnAt(o[24],R.toe,X,-rad(f.heel??0)*(f.bend??1));
 // arm: where the wrist must be depends on how the hand lies, and that on the forearm
 let cl=turnAt(o[2],R.clav,V(0,1,0),-rad(k.lift??0));if(k.back)cl=B(qm(cl.q,qa(V(0,0,1),rad(k.back))),cl.r,cl.p);o[5]=cl;const S=on(cl,R.sh),G=k.grip,th=nor(k.thumb);let h=k.palm?nor(k.palm):nor(sub(G,S)),a,n,w,m;
 for(let i=0;i<8;i++){a=nor(off(th,h));n=cross(h,a);w=k.flat?sub(G,V(0,0,-.3)):sub(sub(G,mul(h,k.deep??.86)),mul(n,k.off??.4));m=two(S,w,L.ar,L.fo,k.elbow);if(!k.palm)h=nor(add(h,nor(add(nor(sub(m.end,m.mid)),mul(k.wrist??V(0,0,0),1)))))}
 const back=V(0,1,0),u0=sub(R.el,R.sh),v0=sub(R.wr,R.el),qA=between(frame(u0,cross(u0,back)),frame(sub(m.mid,S),m.n)),sw=qm(swing(nor(qr(cl.q,u0)),nor(sub(m.mid,S))),cl.q);
 o[6]=B(slerp(sw,qA,.45),R.sh,S);o[7]=B(qA,R.sh,S);const qF=between(frame(v0,cross(v0,back)),frame(sub(m.end,m.mid),m.n)),qH=between([h0,a0,cross(h0,a0)],[h,a,cross(h,a)]);o[8]=B(qF,R.el,m.mid);
 const fd=nor(sub(m.end,m.mid)),rel=qm(qH,qc(qF)),tw=2*Math.atan2(dot([rel[0],rel[1],rel[2]],fd),rel[3]),T=tw>Math.PI?tw-2*Math.PI:tw<-Math.PI?tw+2*Math.PI:tw;o[9]=B(qm(qa(fd,T*.8),qF),R.el,m.mid);o[10]=B(qH,R.wr,m.end);
 const ax=nor(cross(h0,n0)),c=k.curlF??[82,88],C=c.map(rad);FING.forEach(([p,r],i)=>{o[11+i*2]=turnAt(o[10],p,ax,C[0]+(k.flat?0:rad(i*2)));o[12+i*2]=turnAt(o[11+i*2],r,ax,C[1])});
 const t=(k.flat?[-18,0,0]:[48,42,40]).map(rad);o[19]=turnAt(o[10],TH[0],h0,k.flat?t[0]:-t[0]);if(!k.flat){o[19]=B(qm(o[19].q,qa(n0,-.25)),TH[0],o[19].p)}o[20]=turnAt(o[19],TH[1],nor(add(h0,mul(a0,0))),-t[1]);o[21]=turnAt(o[20],TH[2],h0,-t[2]);
 return{o,pts:{H,knee:l.mid,ankle:l.end,toe:on(o[24],R.toe),S,elbow:m.mid,wrist:m.end,grip:add(add(m.end,mul(h,k.deep??.86)),mul(n,k.off??.4)),chest:on(o[2],R.chest),neck:on(o[3],R.neck),head:on(o[4],V(0,-.1,16.4)),hips:o[0].p},chestB:o[2]}}
export function duals(o,out){o.forEach((b,i)=>{const q=b.q,t=sub(b.p,qr(b.q,b.r)),d=qm([...t,0],q).map(v=>v/2);out.set(q,i*8);out.set(d,i*8+4)});return out}
// ---- the exercises, in his own proportions
const stand={lean:0,hips:[.05,8.83]};
export const MOVES={
 squat:{n:'Barbell back squat',lit:{5:1,7:.95,6:.25},gear:'bar',yaw:-42,eye:{z:8.3,span:19.6,y:.1},tempo:[1900,250,1200,450],keys:[
  {hips:[.12,8.72],lean:7,look:-6,foot:{x:1.75,y:.42,z:.85,out:14},on:[1.5,14.12],gx:3.25,elbow:[.35,.9,-1],thumb:[-1,0,0],wrist:[0,-.3,.6],lift:4,back:-8},
  {hips:[2.2,4.45],lean:39,look:-26,foot:{x:1.75,y:.42,z:.85,out:14},on:[1.5,14.12],gx:3.25,elbow:[.35,.9,-.8],thumb:[-1,0,0],wrist:[0,-.3,.6],lift:4,back:-8}]},
 pushup:{n:'Push-up',lit:{0:1,4:.95,2:.4},yaw:-58,pitch:9,eye:{z:2.7,span:13.6,y:2.7,wide:1},tempo:[1700,200,1100,450],floor:1,keys:[
  {hips:[2.0,4.0],lean:70.5,look:-24,foot:{x:1.15,y:10.25,z:1.62,heel:78,out:0,bend:.97},knee:[0,0,-1],grip:[2.75,-2.6,.06],flat:1,palm:[.12,-1,0],thumb:[-1,0,0],elbow:[.7,1,-.1],curlF:[4,4],lift:0,back:-6},
  {hips:[2.12,2.42],lean:83.5,look:-28,foot:{x:1.15,y:10.25,z:1.62,heel:88,out:0,bend:.97},knee:[0,0,-1],grip:[2.75,-2.6,.06],flat:1,palm:[.12,-1,0],thumb:[-1,0,0],elbow:[.75,1,.35],curlF:[4,4],lift:0,back:6}]},
 press:{n:'Dumbbell shoulder press',lit:{2:1,4:.9},gear:'bells',yaw:-24,eye:{z:10.2,span:22.6,y:.1},tempo:[1300,300,1900,350],keys:[
  {...stand,look:0,foot:{x:1.5,y:.42,z:.85,out:4},grip:[3.35,-.35,14.7],elbow:[.75,-.25,-1],thumb:[-1,0,0],wrist:[0,0,.9],lift:6},
  {...stand,look:-3,foot:{x:1.5,y:.42,z:.85,out:4},grip:[2.1,.15,19.95],elbow:[1,-.35,-.2],thumb:[-1,0,0],wrist:[0,0,.6],lift:30}]},
 deadlift:{n:'Deadlift',lit:{7:1,6:.95,1:.6},gear:'bar',yaw:-50,eye:{z:8.3,span:19.6,y:.1},tempo:[1500,400,1900,450],mid:{hips:[2.75,7.05],lean:47,look:-24,grip:[2.45,-.95,5.35],back:4},keys:[
  {hips:[2.7,4.75],lean:53,look:-30,foot:{x:1.45,y:.42,z:.85,out:4},grip:[2.45,-.3,2.25],elbow:[.25,1,0],thumb:[-1,0,0],lift:0,back:6},
  {hips:[.05,8.83],lean:0,look:0,foot:{x:1.45,y:.42,z:.85,out:4},grip:[2.45,-1.12,8.15],elbow:[.25,1,0],thumb:[-1,0,0],lift:0,back:0}]},
 lunge:{n:'Reverse lunge',lit:{5:1,7:.95},gear:'bells',spin:1,yaw:-52,eye:{z:8.3,span:19.6,y:2.2},tempo:[1500,250,1200,500],step:1,keys:[
  {hips:[.05,8.83],lean:2,look:0,foot:{x:1.3,y:.42,z:.85,out:0,heel:0},grip:[2.95,.1,8.15],elbow:[.2,1,0],thumb:[0,-1,0],lift:0,other:{foot:{x:1.3,y:.42,z:.85,out:0,heel:0}}},
  {hips:[4.0,4.8],lean:9,look:-6,foot:{x:1.3,y:.42,z:.85,out:0,heel:0},grip:[2.95,3.4,4.2],elbow:[.2,1,0],thumb:[0,-1,0],lift:0,other:{foot:{x:1.3,y:8.3,z:1.75,out:0,heel:64}}}]}
};
const ease=t=>t<.5?2*t*t:1-(-2*t+2)**2/2;
const blend=(a,b,t)=>{const k={};for(const q in a){const x=a[q],y=b[q]??x;k[q]=typeof x==='number'||Array.isArray(x)?mix(x,y,t):x&&typeof x==='object'?blend(x,y,t):x}return k};
const q3=(a,m,b,t)=>typeof a==='number'?a*(1-t)*(1-2*t)+4*m*t*(1-t)+b*t*(2*t-1):a.map((v,i)=>q3(v,m[i],b[i],t)),blend3=(a,m,b,t)=>{const k={};for(const q in a){const x=a[q],y=b[q]??x,z=m[q]??x;k[q]=typeof x==='number'||Array.isArray(x)?q3(x,z,y,t):blend(x,y,t)}return k};
export function at(m,ms){const[d1,p1,d2,p2]=m.tempo,T=d1+p1+d2+p2;ms%=T;const t=ms<d1?ease(ms/d1):ms<d1+p1?1:ms<d1+p1+d2?1-ease((ms-d1-p1)/d2):0;const k=m.mid?blend3(m.keys[0],{...m.keys[0],...m.mid},m.keys[1],t):blend(m.keys[0],m.keys[1],t);k.t=t;if(m.step)k.other.foot.z+=.9*Math.sin(Math.PI*t);k.work=ms<d1?.55:ms<d1+p1?.8:ms<d1+p1+d2?1:.7;
 if(k.on){const c=pose({...k,grip:[3,1,14]}).chestB,b=on(c,V(0,...k.on));k.bar=[b[1],b[2]];k.grip=[k.gx,b[1],b[2]]}return k}
// ---- drawing
const HEAD=`attribute vec3 p; attribute vec3 n;`;
const CAM=`uniform float side, away; uniform vec4 turn; uniform vec3 eye; uniform vec2 fit; varying vec3 N, P;
vec3 cam(vec3 v){ vec3 q=vec3(v.x*turn.y+v.y*turn.x, v.z, v.x*turn.x-v.y*turn.y); return vec3(q.x, q.y*turn.w-q.z*turn.z, q.y*turn.z+q.z*turn.w); }
void put(){ float w=1.-P.z/away; gl_Position=vec4(P.x*fit.x,P.y*fit.y,-P.z*.03*w,w); }`;
const MANV=HEAD+`attribute vec2 k; attribute vec2 a; attribute vec2 c; attribute vec4 bi; attribute vec4 bw; uniform float L[12]; uniform vec4 Q[52]; varying vec4 V, T; varying vec2 C;`+CAM+`
void main(){
  float g=k.x, l=0.; for(int i=0;i<10;i++) if(abs(float(i)-g)<.5) l=L[i];
  vec4 r=vec4(0.),d=vec4(0.),r0=Q[int(bi.x)*2]; for(int i=0;i<4;i++){ float w=i==0?bw.x:i==1?bw.y:i==2?bw.z:bw.w; if(w<=0.) continue; int j=int(i==0?bi.x:i==1?bi.y:i==2?bi.z:bi.w)*2; vec4 x=Q[j]; w*=dot(x,r0)<0.?-1.:1.; r+=x*w; d+=Q[j+1]*w; }
  float m=1./length(r); r*=m; d*=m;
  vec3 q=p*21.8444667; q+=2.*cross(r.xyz,cross(r.xyz,q)+r.w*q); q+=2.*(r.w*d.xyz-d.w*r.xyz+cross(r.xyz,d.xyz)); vec3 nn=n+2.*cross(r.xyz,cross(r.xyz,n)+r.w*n);
  if(p.x<.00002) q.x=nn.x=0.; q.x*=side; nn.x*=side; P=cam(q-eye); N=cam(nn); V=vec4(l,k.y/254.*.4,a); C=c*vec2(32.767,327.67); T=vec4(step(10.5,g),1.,g<9.5?1.:0.,abs(g-7.)<.5?1.:0.); put(); }`;
const KITV=HEAD+`uniform vec3 mv; uniform float spin; varying float K;attribute float m;`+CAM+`void main(){ vec3 q=p, w=n; if(spin>.5){ q=vec3(-p.y,p.x,p.z); w=vec3(-n.y,n.x,n.z); } q+=mv; q.x*=side; w.x*=side; P=cam(q-eye); N=cam(w); K=m; put(); }`;
const FLV=HEAD+CAM+`varying vec2 F; void main(){ vec3 q=vec3(p.xy*vec2(14.,14.)+vec2(0.,eye.y),0.); F=q.xy; P=cam(q-eye); N=n; put(); }`;
const FLF=`precision highp float; varying vec2 F; varying vec3 P,N; uniform vec4 S[26]; uniform float reach;
void main(){ float o=1.; for(int i=0;i<26;i++){ vec4 s=S[i]; if(s.w<=0.) continue; vec2 d=F-s.xy; float h=max(s.z-s.w*.6,0.)+.12, r2=s.w*s.w; float a=r2/(r2+h*h*1.2+dot(d,d)*1.15); o*=1.-.62*a*a/(1.+h*.35); }
 float far=length(F-vec2(0.,reach)); float pool=1.-smoothstep(3.,13.,far); float sh=(1.-o)*pool; vec3 c=vec3(.175,.18,.185)*pool*.62*o; gl_FragColor=vec4(c,max(sh*.9,pool*.55)); }`;
const kitF=frag=>frag.slice(0,frag.indexOf('void main'))+`varying float K; void main(){ vec3 n=normalize(N), r=reflect(vec3(0.,0.,-1.),n); float f=pow(1.-max(n.z,0.),5.); bool st=K>.5; 
 vec3 c=st?vec3(.20,.205,.21):vec3(.018,.019,.021); if(K>1.5) c=vec3(.26,.46,.012); vec3 dif=vec3(.13,.14,.155)*(.6+.4*n.y)+vec3(1.62,1.59,1.52)*soft(dot(n,vec3(-.52,.60,.61)),.45)+vec3(.34)*soft(dot(n,vec3(.84,.16,.52)),.5)+vec3(.95)*soft(dot(n,vec3(.74,.30,-.60)),.1);
 vec3 o=c*dif*(st?.55:1.)+room(r,st&&K<1.5?.18:.5)*(st&&K<1.5?.42+.5*f:.03+.25*f); o=o/(1.+.35*o); gl_FragColor=vec4(pow(o,vec3(.4545)),1.); }`;
// things turned on a lathe around the x axis: [x, radius, stuff]
const lathe=(prof,seg=72)=>{const v=[],f=[];for(let i=0;i<prof.length-1;i++){const[a,r,m]=prof[i],[b,s]=prof[i+1],L=Math.hypot(b-a,s-r)||1,nx=-(s-r)/L,nr=(b-a)/L,k=v.length/7;for(let j=0;j<=seg;j++){const w=j/seg*2*Math.PI,c=Math.cos(w),e=Math.sin(w);v.push(a,r*c,r*e,nx,nr*c,nr*e,m,b,s*c,s*e,nx,nr*c,nr*e,m)}for(let j=0;j<seg;j++){const q=k+j*2;f.push(q,q+1,q+2,q+2,q+1,q+3)}}return{v,f}};
const plate=(x,w,r)=>[[x,.27,0],[x,.55,0],[x+.05,.62,0],[x+.05,r*.62,0],[x,r*.68,0],[x,r*.93,2],[x,r*.955,0],[x+.05,r,0],[x+w-.05,r,0],[x+w,r*.955,0],[x+w,r*.68,0],[x+w-.05,r*.62,0],[x+w-.05,.62,0],[x+w,.55,0],[x+w,.27,0]];
const GEAR={bar:[[[0,.14,1],[6.5,.14,1],[6.5,.34,1],[6.6,.36,1],[6.75,.36,1],[6.8,.26,1],[9.9,.26,1],[10,.22,1],[10,0,1]],plate(6.82,.42,2.25),plate(7.27,.34,1.75),[[7.63,.26,1],[7.63,.42,1],[7.95,.42,1],[7.95,.26,1]]],
 bells:[[[-.72,.15,1],[-.3,.17,1],[.3,.17,1],[.72,.15,1]],...[[.7,1],[-.7,-1]].map(([x,s])=>{const p=[[0,.15,0],[0,.62,0],[.1,.74,0],[.82,.74,0],[.92,.62,0],[.92,.2,1],[.88,0,1]].map(([a,r,m])=>[x+a*s,r,m]);return s<0?p.reverse().map((q,i,l)=>[q[0],q[1],l[Math.min(i+1,l.length-1)][2]]):p})]};
export async function man(canvas,FRAG,files){
 const gl=canvas.getContext('webgl',{antialias:true,alpha:true,premultipliedAlpha:true});gl.getExtension('OES_element_index_uint');gl.getExtension('OES_standard_derivatives');
 const prog=(v,f,at)=>{const pr=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(h));gl.attachShader(pr,h)}at.forEach((a,i)=>gl.bindAttribLocation(pr,i,a));gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(pr));const c={};return{pr,u:n=>c[n]??=gl.getUniformLocation(pr,n)}};
 const M=prog(MANV,FRAG.replace('vec3 n=normalize(N);','vec3 n=normalize(N); n=normalize(n+vec3(0.,0.,max(0.,.12-n.z)));'),['p','n','k','a','c','bi','bw']),K=prog(KITV,kitF(FRAG),['p','n','m']),F=prog(FLV,FLF,['p','n']);
 const buf=(t,d)=>{const b=gl.createBuffer();gl.bindBuffer(t,b);gl.bufferData(t,d,gl.STATIC_DRAW);return b};
 const load=async([pts,tri,w])=>{const[a,b,c]=await Promise.all([pts,tri,w]);return{v:buf(gl.ARRAY_BUFFER,a),f:buf(gl.ELEMENT_ARRAY_BUFFER,b),w:buf(gl.ARRAY_BUFFER,c),n:b.byteLength/4}};
 let body=await load(files);
 const gear={};for(const g in GEAR){let v=[],f=[];for(const p of GEAR[g]){const q=lathe(p),k=v.length/7;v=v.concat(q.v);f=f.concat(q.f.map(i=>i+k))}gear[g]={v:buf(gl.ARRAY_BUFFER,new Float32Array(v)),f:buf(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(f)),n:f.length}}
 const fl=buf(gl.ARRAY_BUFFER,new Float32Array([-1,-1,0,0,0,1,1,-1,0,0,0,1,-1,1,0,0,0,1,1,1,0,0,0,1])),Q=new Float32Array(26*8);
 gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
 return{better:async f=>{const b=await load(f);body=b},points:()=>body.n,draw(m,ms,e){
  const k=at(m,ms),s=pose(k),s2=k.other?pose({...k,...k.other}):s,W=canvas.width,H=canvas.height,sp=e.span*(m.eye.wide&&W<H*1.2?1:1),yaw=rad(-e.yaw),pi=rad(e.pitch??5),fit=W/H<e.ratio?[2/(sp*e.ratio),2/(sp*e.ratio)*W/H]:[2/sp*H/W,2/sp],eye=[0,e.y??0,e.z];
  gl.viewport(0,0,W,H);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const common=g=>{gl.useProgram(g.pr);gl.uniform1f(g.u('away'),sp*6);gl.uniform4f(g.u('turn'),Math.sin(yaw),Math.cos(yaw),Math.sin(pi),Math.cos(pi));gl.uniform3fv(g.u('eye'),eye);gl.uniform2fv(g.u('fit'),fit);gl.uniform1f(g.u('side'),1)};
  // floor and shadow
  const P=s.pts,sh=[],md=(a,b)=>mix(a,b,.5);for(const[z,x]of[[s.pts,1],[s2.pts,-1]]){const pt=(p,r)=>sh.push(p[0]*x,p[1],p[2],r);pt(z.ankle,.55);pt(md(z.ankle,z.toe),.55);pt(z.toe,.5);pt(md(z.knee,z.ankle),.6);pt(z.knee,.7);pt(md(z.H,z.knee),.95);pt(z.wrist,.45);pt(z.grip,.45);pt(z.elbow,.5)}sh.push(...P.hips,1.9,...P.chest,2,...P.neck,1.3,...P.head,.9);if(k.bar)for(const x of[1,-1])sh.push(7.2*x,k.bar[0],k.bar[1],1.3);while(sh.length<104)sh.push(0,0,0,0);
  common(F);gl.disable(gl.CULL_FACE);gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.bindBuffer(gl.ARRAY_BUFFER,fl);for(let i=0;i<7;i++)i<2?gl.enableVertexAttribArray(i):gl.disableVertexAttribArray(i);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);gl.uniform4fv(F.u('S[0]'),new Float32Array(sh.slice(0,104)));gl.uniform1f(F.u('reach'),eye[1]);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.depthMask(true);gl.disable(gl.BLEND);
  // the man
  common(M);gl.enable(gl.CULL_FACE);gl.bindBuffer(gl.ARRAY_BUFFER,body.v);for(const[i,n,t,o]of[[0,3,gl.SHORT,0],[1,3,gl.SHORT,8],[3,2,gl.UNSIGNED_BYTE,14],[4,2,gl.SHORT,16]]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,t,true,20,o)}gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,2,gl.UNSIGNED_BYTE,false,20,6);
  gl.bindBuffer(gl.ARRAY_BUFFER,body.w);gl.enableVertexAttribArray(5);gl.vertexAttribPointer(5,4,gl.UNSIGNED_BYTE,false,8,0);gl.enableVertexAttribArray(6);gl.vertexAttribPointer(6,4,gl.UNSIGNED_BYTE,true,8,4);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,body.f);
  const L=new Float32Array(12);for(const i in m.lit)L[i]=m.lit[i]*(.45+.55*(e.work??k.work));gl.uniform1fv(M.u('L[0]'),L);gl.uniform1f(M.u('dim'),0);
  for(const x of[1,-1]){gl.uniform4fv(M.u('Q[0]'),duals((x>0?s:s2).o,Q));gl.uniform1f(M.u('side'),x);gl.frontFace(x>0?gl.CCW:gl.CW);gl.drawElements(gl.TRIANGLES,body.n,gl.UNSIGNED_INT,0)}
  if(m.gear){const g=gear[m.gear];common(K);gl.disable(gl.CULL_FACE);gl.bindBuffer(gl.ARRAY_BUFFER,g.v);for(let i=0;i<7;i++)i<3?gl.enableVertexAttribArray(i):gl.disableVertexAttribArray(i);gl.vertexAttribPointer(0,3,gl.FLOAT,false,28,0);gl.vertexAttribPointer(1,3,gl.FLOAT,false,28,12);gl.vertexAttribPointer(2,1,gl.FLOAT,false,28,24);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,g.f);gl.uniform3fv(K.u('mv'),m.gear==='bar'?[0,k.bar?.[0]??P.grip[1],k.bar?.[1]??P.grip[2]]:P.grip);for(const x of[1,-1]){gl.uniform1f(K.u('spin'),m.spin?1:0);gl.uniform1f(K.u('side'),x);gl.drawElements(gl.TRIANGLES,g.n,gl.UNSIGNED_INT,0)}}
  return{k,s}}}}
