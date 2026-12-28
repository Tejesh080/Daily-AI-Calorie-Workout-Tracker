// Throwaway try-out for docs/superpowers/plans/2026-12-28-train-1-show.md, deleted when that plan is done: one description of a movement (where the hips, hands and feet are), worked out into a body in three dimensions.
const L={shin:.43,thigh:.44,torso:.5,neck:.11,arm:.3,fore:.27,sh:.19,hp:.1};
const V=(x,y,z=0)=>[x,y,z],add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,k)=>a.map(v=>v*k),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),len=a=>Math.sqrt(dot(a,a)),nor=a=>mul(a,1/(len(a)||1)),mix=(a,b,t)=>typeof a==='number'?a+(b-a)*t:a.map((v,i)=>mix(v,b[i],t));
// two bones from a to b, bending towards the pole
function joint(a,b,l1,l2,pole){let d=sub(b,a),D=Math.min(len(d),(l1+l2)*.999),u=nor(d);const x=(l1*l1-l2*l2+D*D)/(2*D),h=Math.sqrt(Math.max(0,l1*l1-x*x));let p=sub(pole,mul(u,dot(pole,u)));p=nor(p);return{mid:add(add(a,mul(u,x)),mul(p,h)),end:add(a,mul(u,D))}}
export function body(k){const r=k.lean*Math.PI/180,up=V(Math.sin(r),Math.cos(r)),hip=V(k.hip[0],k.hip[1]),chest=add(hip,mul(up,L.torso)),hr=(k.lean+(k.look??0))*Math.PI/180,head=add(chest,mul(V(Math.sin(hr),Math.cos(hr)),L.neck+.12));
 const side=s=>{const h=add(hip,V(0,0,s*L.hp)),sh=add(chest,V(0,0,s*L.sh)),S=s>0?'l':'r',f=k['foot'+S]??k.foot,g=k['hand'+S]??k.hand,fz=f[2]??.13,gz=g[2]??.22;
  const leg=joint(h,V(f[0],f[1],s*fz),L.thigh,L.shin,V(...(k['knee'+S]??k.knee??[1,.3,.25])).map((v,i)=>i===2?v*s:v));
  const arm=joint(sh,V(g[0],g[1],s*gz),L.arm,L.fore,V(...(k.elbow??[-1,-.4,.3])).map((v,i)=>i===2?v*s:v));
  const toe=k['toe'+S]??k.toe??[.17,-.05];
  return{h,sh,knee:leg.mid,ankle:leg.end,toe:add(leg.end,V(toe[0],toe[1],s*.03)),elbow:arm.mid,hand:arm.end}};
 return{hip,chest,head,up,l:side(1),r:side(-1)}}
const ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
export function at(m,ms){const[a,b]=m.keys,[d1,p1,d2,p2]=m.tempo,T=(d1+p1+d2+p2);ms%=T;let t=ms<d1?ease(ms/d1):ms<d1+p1?1:ms<d1+p1+d2?1-ease((ms-d1-p1)/d2):0;const k={};for(const q in a)k[q]=b[q]===undefined?a[q]:mix(a[q],b[q],t);k.t=t;return k}
export const MOVES={
 squat:{n:'Barbell back squat',lit:['thigh','hip'],gear:'bar',yaw:-38,tempo:[1700,250,1100,500],keys:[
  {hip:[-.02,.93],lean:4,look:-4,foot:[0,.09,.17],hand:[-.09,1.44,.36],elbow:[-.6,-1,.2],bar:[-.075,1.45],knee:[1,.2,.35]},
  {hip:[-.31,.5],lean:40,look:-22,foot:[0,.09,.17],hand:[-.06,.93,.36],elbow:[-.8,-.9,.2],bar:[-.05,.935],knee:[1,.2,.35]}]},
 pushup:{n:'Push-up',lit:['chest','arm'],yaw:-30,box:[-1.45,.5,-.2,1.5],tempo:[1500,250,1000,400],keys:[
  {hip:[-.417,.43],lean:67.6,look:4,foot:[-1.22,.1,.09],hand:[.05,.06,.25],elbow:[-1,.25,.55],knee:[0,-1,0],toe:[.05,-.09]},
  {hip:[-.358,.2],lean:83.4,look:2,foot:[-1.22,.1,.09],hand:[.05,.06,.25],elbow:[-1,.25,.55],knee:[0,-1,0],toe:[.05,-.09]}]},
 row:{n:'Bent over barbell row',lit:['back','arm'],gear:'bar',yaw:-38,tempo:[900,350,1500,300],keys:[
  {hip:[-.24,.82],lean:52,look:-14,foot:[0,.09,.13],hand:[.12,.56,.24],elbow:[-1,.3,.35],knee:[1,.2,.1]},
  {hip:[-.24,.82],lean:52,look:-14,foot:[0,.09,.13],hand:[-.02,.86,.24],elbow:[-1,.6,.25],knee:[1,.2,.1]}]},
 press:{n:'Dumbbell shoulder press',lit:['shoulder','arm'],gear:'bells',yaw:-55,tempo:[1100,300,1600,300],keys:[
  {hip:[0,.94],lean:0,look:0,foot:[0,.09,.14],hand:[.06,1.47,.31],elbow:[.25,-1,.7],knee:[1,.2,.1]},
  {hip:[0,.94],lean:0,look:0,foot:[0,.09,.14],hand:[.03,2.01,.2],elbow:[.25,-.3,1],knee:[1,.2,.1]}]},
 deadlift:{n:'Deadlift',lit:['hip','ham','back'],gear:'bar',yaw:-38,tempo:[1200,400,1500,400],keys:[
  {hip:[-.36,.62],lean:50,look:-22,foot:[0,.09,.12],hand:[.07,.36,.25],elbow:[-1,0,.1],knee:[1,.2,.15]},
  {hip:[-.02,.94],lean:0,look:0,foot:[0,.09,.12],hand:[.1,.87,.25],elbow:[-1,0,.1],knee:[1,.2,.15]}]},
 lunge:{n:'Reverse lunge',lit:['thigh','hip'],yaw:-35,tempo:[1400,250,1100,400],keys:[
  {hip:[0,.94],lean:0,look:0,foot:[0,.09,.1],footr:[0,.09,.1],hand:[.12,.98,.16],elbow:[-1,-.3,.5],knee:[1,.2,.1],toer:[.17,-.05]},
  {hip:[-.43,.52],lean:6,look:0,foot:[0,.09,.1],footr:[-.86,.15,.1],hand:[-.3,.64,.16],elbow:[-1,-.3,.5],knee:[1,.2,.1],toer:[.09,-.12]}]},
 bridge:{n:'Hip bridge',lit:['hip','ham'],yaw:-28,box:[-.95,.85,-.2,1.35],tempo:[1000,700,1400,300],keys:[
  {hip:[0,.12],lean:-90,look:0,foot:[.35,.08,.13],hand:[0,.05,.27],elbow:[0,.1,1],knee:[.2,1,.05]},
  {hip:[-.067,.38],lean:-120,look:30,foot:[.35,.08,.13],hand:[0,.05,.27],elbow:[0,.1,1],knee:[.2,1,.05]}]}
};
// drawing: rounded, tapering limbs, sorted from far to near
export function draw(m,ms,o={}){const k=at(m,ms),b=body(k),yaw=((o.yaw??m.yaw))*Math.PI/180,c=Math.cos(yaw),s=Math.sin(yaw),W=o.w??300,H=o.h??260,box=o.box??m.box??[-1.05,1.05,-.12,2.15],K=Math.min(W/(box[1]-box[0]),H/(box[3]-box[2]));
 const cx=(box[0]+box[1])/2,P=p=>{const x=p[0]*c+p[2]*s,z=-p[0]*s+p[2]*c,per=1+z*.07;return[W/2+(x-cx)*K*per,H-(p[1]-box[2])*K*per-(z*.09*K),z]};
 const parts=[],lit=new Set(m.lit),pill=(a,r1,b2,r2,on,id)=>{const A=P(a),B=P(b2),R1=r1*K,R2=r2*K,dx=B[0]-A[0],dy=B[1]-A[1],d=Math.hypot(dx,dy)||1,z=(A[2]+B[2])/2;let D;if(d<=Math.abs(R1-R2)){D=`M${A[0]-R1} ${A[1]}a${R1} ${R1} 0 1 0 ${2*R1} 0a${R1} ${R1} 0 1 0 ${-2*R1} 0`}else{const an=Math.atan2(dy,dx),q=Math.acos((R1-R2)/d),p=(C,R,w)=>`${(C[0]+R*Math.cos(w)).toFixed(1)} ${(C[1]+R*Math.sin(w)).toFixed(1)}`;D=`M${p(A,R1,an+q)}A${R1} ${R1} 0 ${q<Math.PI/2?1:0} 1 ${p(A,R1,an-q)}L${p(B,R2,an-q)}A${R2} ${R2} 0 ${q<Math.PI/2?0:1} 1 ${p(B,R2,an+q)}Z`}parts.push({z,D,on,id})};
 for(const S of['r','l']){const x=b[S];pill(x.h,.088,x.knee,.058,lit.has('thigh')||lit.has('ham'),'t');pill(x.knee,.057,x.ankle,.036,0,'s');pill(x.ankle,.038,x.toe,.03,0,'f');pill(x.sh,.062,x.elbow,.042,lit.has('arm')||lit.has('shoulder'),'a');pill(x.elbow,.042,x.hand,.03,0,'o')}
 // chest and hips: the outline around their round corners, so that no line runs down the middle
 const hull=ps=>{ps=ps.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const x=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),half=q=>{const h=[];for(const p of q){while(h.length>1&&x(h[h.length-2],h[h.length-1],p)<=0)h.pop();h.push(p)}h.pop();return h};return[...half(ps),...half([...ps].reverse())]};
 const block=(balls,on,id)=>{const ps=[];let z=0;for(const[p,r]of balls){const q=P(p);z+=q[2]/balls.length;for(let i=0;i<24;i++){const w=i/12*Math.PI;ps.push([q[0]+r*K*Math.cos(w),q[1]+r*K*Math.sin(w)])}}parts.push({z,on,id,D:'M'+hull(ps).map(p=>p[0].toFixed(1)+' '+p[1].toFixed(1)).join('L')+'Z'})};
 const mid=add(b.hip,mul(b.up,L.torso*.42)),at2=(c,w)=>[add(c,V(0,0,w)),add(c,V(0,0,-w))];
 block([...at2(add(b.chest,mul(b.up,-.04)),.13).map(p=>[p,.085]),...at2(mid,.05).map(p=>[p,.085])],lit.has('chest')||lit.has('back'),'c');
 block([...at2(add(mid,mul(b.up,-.05)),.05).map(p=>[p,.08]),...at2(b.hip,.075).map(p=>[p,.092])],lit.has('hip'),'h');
 pill(b.chest,.05,b.head,.05,0,'n');pill(b.head,.098,add(b.head,mul(b.up,.035)),.092,0,'d');
 const disc=(x,y,z,r,cl)=>{let D='';for(let i=0;i<=28;i++){const w=i/28*2*Math.PI,q=P([x+r*Math.cos(w),y+r*Math.sin(w),z]);D+=(i?'L':'M')+q[0].toFixed(1)+' '+q[1].toFixed(1)}const q=P([x,y,z]);parts.push({z:q[2],D:D+'Z',cl})};
 const bar=(x,y,a,e)=>{const A=P([x,y,a]),B=P([x,y,e]);parts.push({z:(A[2]+B[2])/2,D:`M${A[0]} ${A[1]}L${B[0]} ${B[1]}`,cl:'br'})};
 if(m.gear==='bar'){const[x,y]=k.bar??[(b.l.hand[0]+b.r.hand[0])/2,(b.l.hand[1]+b.r.hand[1])/2-.035]; /* without a place of its own the bar lies in the hands */bar(x,y,-.95,-.4);bar(x,y,-.4,.4);bar(x,y,.4,.95);for(const z of[-.82,-.77,.77,.82])disc(x,y,z,.225,'pl')}
 if(m.gear==='bells')for(const S of['r','l']){const h=b[S].hand;bar(h[0],h[1],h[2]-.12,h[2]+.12);for(const z of[-.13,-.1,.1,.13])disc(h[0],h[1],h[2]+z,.075,'pl')}
 parts.sort((a,b)=>a.z-b.z);
 const near=Math.max(...parts.map(p=>p.z)),far=Math.min(...parts.map(p=>p.z));
 const g=P([(b.l.ankle[0]+b.r.ankle[0]+b.hip[0])/3,0,0]);
 return`<ellipse class="sh" cx="${g[0]}" cy="${P([0,0,0])[1]+2}" rx="${.62*K}" ry="${.085*K}"/>`+parts.map(p=>`<path class="${p.cl??'m'+(p.on?' on':'')}" style="--d:${((p.z-far)/(near-far||1)).toFixed(2)}" d="${p.D}"/>`).join('')}
