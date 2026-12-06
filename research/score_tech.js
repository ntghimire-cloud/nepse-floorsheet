// Score (0–100) built from the technical criteria; enter when score ≥ IN, hold while ≥ OUT, exit below OUT (sell next close).
// Weights: equal, or learned on 2018–23 only (each criterion's own 60-day excess return, negatives → 0). Test 2024–26 untouched.
// Same costs/benchmark as research/seven_tech.js. Broker criterion excluded (no history before 2025).
const fs=require('fs');const {loadAll}=require('../scripts/lib_scan.js');const [dir,out]=process.argv.slice(2);const {groups}=loadAll(dir,null,Infinity);
const sma=(a,n)=>{const o=new Array(a.length).fill(null);let s=0;for(let i=0;i<a.length;i++){s+=a[i];if(i>=n)s-=a[i-n];if(i>=n-1)o[i]=s/n}return o};
const ema=(a,n)=>{const k=2/(n+1),o=[];let e=a[0];a.forEach((x,i)=>{e=i?x*k+e*(1-k):x;o.push(e)});return o};
const rmax=(a,n,i)=>{let m=-Infinity;for(let j=Math.max(0,i-n+1);j<=i;j++)if(a[j]>m)m=a[j];return m},rmin=(a,n,i)=>{let m=Infinity;for(let j=Math.max(0,i-n+1);j<=i;j++)if(a[j]!=null&&a[j]<m)m=a[j];return m};
const dayRet={};for(const R of Object.values(groups)){const to=sma(R.map(r=>r.c*r.v),20);for(let i=1;i<R.length;i++){if(!(to[i-1]>=5e5))continue;const r=R[i].c/R[i-1].c-1;if(Math.abs(r)>0.2)continue;const o=(dayRet[R[i].ds]??=[0,0]);o[0]+=r;o[1]++}}
const MD=Object.keys(dayRet).sort();const MI={};let lv=1;const mIdx=[];for(const d of MD){const o=dayRet[d];if(o[1]>=20)lv*=1+o[0]/o[1];MI[d]=lv;mIdx.push(lv)}
const m200=sma(mIdx,200);const MUP={};MD.forEach((d,i)=>MUP[d]=m200[i]!=null&&mIdx[i]>m200[i]);
const SIDE=0.0037,net=g=>{const x=(1+g)*(1-SIDE)/(1+SIDE)-1;return x>0?x*0.95:x};
const NAMES=['C1 कारोबार','C2 प्रवृत्ति','C3 52wk उच्च नजिक','C4 धेरै बढेको छैन','C6 शान्त','C7 बजार'];
const S={};// sym -> {R,C,s50,crit:[] per i}
for(const [sym,R] of Object.entries(groups)){if(R.length<300)continue;const C=R.map(r=>r.c),to=sma(R.map(r=>r.c*r.v),20),e20=ema(C,20),s200=sma(C,200),m20=sma(C,20),q20=sma(C.map(x=>x*x),20);
 const bw=C.map((x,i)=>m20[i]?4*Math.sqrt(Math.max(q20[i]-m20[i]**2,0))/m20[i]:null);
 const crit=C.map((x,i)=>i<260?null:[to[i]>=2e6,e20[i]>e20[i-5]&&x>s200[i],x>=0.9*rmax(C,250,i),x/C[i-20]-1<0.10&&x/C[i-120]-1<0.30,(bw[i]<=1.25*rmin(bw,120,i))||rmax(C,60,i)/rmin(C,60,i)-1<0.20,!!MUP[R[i].ds]]);
 S[sym]={R,C,crit}}
// learn weights on train: excess 60-day forward return when criterion true minus when false (sampled every 5 days)
const W=NAMES.map(()=>[0,0,0,0]);
for(const {R,C,crit} of Object.values(S))for(let i=260;i+61<R.length;i+=5){if(R[i].ds<'2018-01-01'||R[i].ds>='2024-01-01'||!crit[i][0])continue;const ex=(C[i+61]/C[i+1]-1)-(MI[R[i+61].ds]/MI[R[i+1].ds]-1);crit[i].forEach((b,k)=>{if(b){W[k][0]+=ex;W[k][1]++}else{W[k][2]+=ex;W[k][3]++}})}
const lift=W.map((w,k)=>k===0?0:w[0]/w[1]-w[2]/w[3]); // C1 mandatory filter
const pos=lift.map(x=>Math.max(0,x));const sp=pos.reduce((a,x)=>a+x,0)||1;
const WL=pos.map(x=>x/sp*100),WE=NAMES.map(()=>100/NAMES.length);
console.log('learned weights (train):',NAMES.map((n,k)=>n+' '+WL[k].toFixed(0)+' (lift '+(lift[k]*100).toFixed(2)+'%)').join(' | '));
const T={};const add=(k,p,o)=>((T[k]??={})[p]??=[]).push(o);
for(const [wn,WT] of [['बराबर weight',WE],['सिकेको weight',WL]])for(const [IN,OUT] of [[80,50],[70,40],[90,60],[100,50]]){const key=`${wn} · ${IN}+ किन्ने, <${OUT} निस्कने`;
 for(const {R,C,crit} of Object.values(S)){const sc=i=>crit[i]?crit[i].reduce((a,b,k)=>a+(b?WT[k]:0),0):0;let i=260;
  while(i<R.length-2){if(R[i].ds<'2018-01-01'||!crit[i]||!crit[i][0]||sc(i)<IN-1e-9){i++;continue}const e=i+1,px=C[e];let j=e+1;while(j<R.length-1&&sc(j)>=OUT-1e-9&&C[j]>px*0.8)j++;const x=Math.min(j+1,R.length-1);
   const g=C[x]/px-1,mk=MI[R[x].ds]/MI[R[e].ds]-1;add(key,R[i].ds<'2024-01-01'?'train':'test',{g,ex:g-mk,nx:net(g)-net(mk),d:x-e});i=x+1}}}
const st=a=>{if(!a?.length)return null;const ex=a.map(o=>o.ex),m=ex.reduce((p,v)=>p+v,0)/a.length,sd=Math.sqrt(ex.reduce((p,v)=>p+(v-m)**2,0)/(a.length-1));
 return {n:a.length,ex:+(m*100).toFixed(2),t:+(m/(sd/Math.sqrt(a.length))).toFixed(2),netEx:+(a.reduce((p,o)=>p+o.nx,0)/a.length*100).toFixed(2),win:Math.round(a.filter(o=>o.nx>0).length/a.length*100),days:Math.round(a.reduce((p,o)=>p+o.d,0)/a.length)}};
const res={weights:Object.fromEntries(NAMES.map((n,k)=>[n,{learned:+WL[k].toFixed(1),liftTrain:+(lift[k]*100).toFixed(2)}])),rules:Object.entries(T).map(([k,v])=>({rule:k,train:st(v.train),test:st(v.test)}))};
fs.writeFileSync(out,JSON.stringify(res,null,1));for(const r of res.rules)console.log(r.rule.padEnd(36),'18-23',JSON.stringify(r.train),'| 24-26',JSON.stringify(r.test));
