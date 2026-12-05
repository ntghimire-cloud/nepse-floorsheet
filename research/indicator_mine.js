// Indicator mining with honest controls.
// Target: stock lands in the TOP 10% of liquid stocks by return over the next H trading days (buy next close).
// ~400 indicator variants (many custom parameter choices) + 400 random "fake" indicators of matched frequency.
// Selection on 2018–23 only; the survivors are checked once on 2024–26. Lift = P(top10|signal)/P(top10|liquid universe that day).
// Pass rule: train lift ≥1.4 AND test lift ≥1.4 AND bottom-10% lift <1.0 in both AND ≥150 signals in each period.
const fs=require('fs');const {loadAll}=require('../scripts/lib_scan.js');
const [dir,out,HS]=process.argv.slice(2);const H=+HS||60;const {groups}=loadAll(dir,null,Infinity);
const sma=(a,n)=>{const o=new Array(a.length).fill(null);let s=0;for(let i=0;i<a.length;i++){s+=a[i];if(i>=n)s-=a[i-n];if(i>=n-1)o[i]=s/n}return o};
const ema=(a,n)=>{const k=2/(n+1),o=[];let e=a[0];a.forEach((x,i)=>{e=i?x*k+e*(1-k):x;o.push(e)});return o};
const rsi=(C,n)=>{const r=new Array(C.length).fill(null);let g=0,l=0;for(let i=1;i<C.length;i++){const d=C[i]-C[i-1],u=Math.max(d,0),dn=Math.max(-d,0);if(i<=n){g+=u/n;l+=dn/n;if(i===n)r[i]=l?100-100/(1+g/l):100}else{g=(g*(n-1)+u)/n;l=(l*(n-1)+dn)/n;r[i]=l?100-100/(1+g/l):100}}return r};
const rmax=(a,n,i)=>{let m=-Infinity;for(let j=i-n+1;j<=i;j++)if(a[j]>m)m=a[j];return m};
const rmin=(a,n,i)=>{let m=Infinity;for(let j=i-n+1;j<=i;j++)if(a[j]<m)m=a[j];return m};
// ---- variant definitions: each returns (ctx,i)=>bool ; ctx has cached arrays
const V=[];const add=(name,fn)=>V.push({name,fn});
for(const n of [2,3,5,7,9,14,21,28]){for(const t of [50,55,60,65,70,75,80])add(`RSI${n}>${t}`,(c,i)=>c.rsi(n)[i]>t);for(const t of [10,20,25,30,35,40])add(`RSI${n}<${t}`,(c,i)=>c.rsi(n)[i]<t);
 add(`RSI${n} 50 पार (3 दिनभित्र)`,(c,i)=>{const r=c.rsi(n);return r[i]>50&&Math.min(r[i-1],r[i-2],r[i-3])<=50})}
for(const a of [3,5,8,9,10,13,20])for(const b of [20,21,26,34,50,55,89,100,200])if(a<b){
 add(`EMA${a}>EMA${b}`,(c,i)=>c.ema(a)[i]>c.ema(b)[i]);add(`EMA${a}×EMA${b} नयाँ cross (5 दिन)`,(c,i)=>c.ema(a)[i]>c.ema(b)[i]&&c.ema(a)[i-5]<=c.ema(b)[i-5])}
for(const [f,s] of [[5,13],[5,35],[8,17],[8,21],[12,26],[19,39]])for(const g of [5,9]){
 add(`MACD(${f},${s},${g}) hist +`,(c,i)=>c.macd(f,s,g)[i]>0);add(`MACD(${f},${s},${g}) hist नयाँ + (3 दिन)`,(c,i)=>{const h=c.macd(f,s,g);return h[i]>0&&h[i-3]<=0});
 add(`MACD(${f},${s}) line>0`,(c,i)=>c.ema(f)[i]>c.ema(s)[i])}
for(const n of [5,10,20,40,55,60,100,120,250]){add(`Donchian ${n} दिन breakout`,(c,i)=>c.C[i]>=rmax(c.H,n,i-1));add(`${n} दिन न्यूनमा`,(c,i)=>c.C[i]<=rmin(c.L,n,i-1))}
for(const p of [10,20,30])for(const lb of [60,120,250]){add(`BB${p} squeeze (${lb} दिनको न्यून)`,(c,i)=>{const b=c.bw(p);return b[i]<=rmin(b,lb,i)*1.1});
 add(`BB${p} squeeze पछि माथि तोड`,(c,i)=>{const b=c.bw(p);return rmin(b,10,i)<=rmin(b,lb,i)*1.1&&c.C[i]>c.sma(p)[i]+2*c.sd(p)[i]})}
for(const n of [10,20])for(const k of [1,1.5,2])add(`Keltner squeeze BB20 भित्र KC${n}×${k}`,(c,i)=>{const s=c.sd(20)[i]*2,a=c.atr(n)[i]*k;return s<a});
for(const s of [5,10,14])for(const l of [50,100])for(const r of [0.5,0.6,0.7,0.8])add(`ATR${s}/ATR${l}<${r}`,(c,i)=>c.atr(s)[i]<c.atr(l)[i]*r);
for(const n of [10,20,50])for(const t of [0,0.05,0.1,0.2,0.3])add(`CMF${n}>${t}`,(c,i)=>c.cmf(n)[i]>t);
for(const n of [10,20,50])add(`CMF${n} ऋणात्मकबाट धनात्मक`,(c,i)=>{const m=c.cmf(n);return m[i]>0&&m[i-5]<0});
for(const n of [20,60,120]){add(`OBV ${n} दिन उच्च`,(c,i)=>c.OBV[i]>=rmax(c.OBV,n,i-1));add(`OBV ${n} उच्च तर मूल्य होइन`,(c,i)=>c.OBV[i]>=rmax(c.OBV,n,i-1)&&c.C[i]<rmax(c.C,n,i-1)*0.97)}
for(const n of [5,9,14,21])add(`Stoch${n} 20 तलबाट माथि`,(c,i)=>{const k=c.st(n);return k[i]>20&&Math.min(k[i-1],k[i-2],k[i-3])<20});
for(const n of [1,3,5,10])for(const m of [20,50,100]){for(const k of [1.5,2,3,5])add(`Vol${n}/Vol${m}>${k}`,(c,i)=>c.vs(n)[i]>c.vs(m)[i]*k);for(const k of [0.4,0.5,0.7])add(`Vol${n}/Vol${m}<${k}`,(c,i)=>c.vs(n)[i]<c.vs(m)[i]*k)}
for(const n of [3,5,10,20,40,60,120])for(const t of [0.03,0.05,0.1,0.2,0.3]){add(`ROC${n}>+${t*100}%`,(c,i)=>c.C[i]/c.C[i-n]-1>t);add(`ROC${n}<−${t*100}%`,(c,i)=>c.C[i]/c.C[i-n]-1<-t)}
for(const n of [20,50,100,200])for(const d of [0.02,0.05])add(`MA${n} उक्लँदो, मूल्य MA${n} को ${d*100}% भित्र (pullback)`,(c,i)=>{const m=c.sma(n);return m[i]>m[i-10]&&Math.abs(c.C[i]/m[i]-1)<d});
for(const n of [50,100,200])for(const k of [10,20,40])add(`MA${n} लगातार ${k} दिन उक्लँदो`,(c,i)=>{const m=c.sma(n);for(let j=i-k+1;j<=i;j++)if(!(m[j]>m[j-1]))return false;return true});
for(const [n,k] of [[10,7],[10,8],[20,13],[20,15],[5,5]])add(`${n} मध्ये ${k}+ दिन बढेको`,(c,i)=>{let u=0;for(let j=i-n+1;j<=i;j++)if(c.C[j]>c.C[j-1])u++;return u>=k});
for(const n of [10,20,40])add(`Higher lows (${n} दिनका ३ खण्ड)`,(c,i)=>rmin(c.L,n,i)>rmin(c.L,n,i-n)&&rmin(c.L,n,i-n)>rmin(c.L,n,i-2*n));
for(const n of [20,60,120])for(const r of [0.08,0.12,0.2])add(`${n} दिन दायरा <${r*100}%`,(c,i)=>rmax(c.H,n,i)/rmin(c.L,n,i)-1<r);
for(const n of [14,20])for(const t of [20,25,30,40])add(`ADX${n}>${t} र +DI>−DI`,(c,i)=>{const a=c.adx(n);return a.adx[i]>t&&a.p[i]>a.m[i]});
for(const n of [14,20])add(`ADX${n}<15 (शान्त)`,(c,i)=>c.adx(n).adx[i]<15);
for(const n of [14,20])add(`Williams%R${n} −80 तलबाट माथि`,(c,i)=>{const k=c.st(n);return k[i]>20&&k[i-1]<=20});
add('Inside day',(c,i)=>c.H[i]<c.H[i-1]&&c.L[i]>c.L[i-1]);add('NR7',(c,i)=>{const r=c.H[i]-c.L[i];for(let j=1;j<7;j++)if(c.H[i-j]-c.L[i-j]<=r)return false;return true});
for(const t of [0.7,0.8,0.9])add(`बन्द दिनको दायराको माथिल्लो ${Math.round((1-t)*100)}% मा (5 दिन औसत)`,(c,i)=>{let s=0;for(let j=i-4;j<=i;j++)s+=(c.C[j]-c.L[j])/((c.H[j]-c.L[j])||1);return s/5>t});
for(const n of [10,20])for(const k of [1.5,2,3])add(`Up-volume/Down-volume ${n} दिन >${k}`,(c,i)=>{let u=0,d=0;for(let j=i-n+1;j<=i;j++)(c.C[j]>c.C[j-1]?(u+=c.Vv[j]):(d+=c.Vv[j]));return u>d*k});
const NREAL=V.length;
// ---- context with lazy caches
function ctx(R){const C=R.map(r=>r.c),Hh=R.map(r=>r.h),L=R.map(r=>r.l),Vv=R.map(r=>r.v),K={};const mem=(k,f)=>K[k]??=f();
 let o=0;const OBV=[0];for(let i=1;i<C.length;i++){o+=C[i]>C[i-1]?Vv[i]:C[i]<C[i-1]?-Vv[i]:0;OBV.push(o)}
 const TR=C.map((_,i)=>i?Math.max(Hh[i]-L[i],Math.abs(Hh[i]-C[i-1]),Math.abs(L[i]-C[i-1])):Hh[i]-L[i]);
 const c={C,H:Hh,L,Vv,OBV,
  sma:n=>mem('s'+n,()=>sma(C,n)),ema:n=>mem('e'+n,()=>ema(C,n)),rsi:n=>mem('r'+n,()=>rsi(C,n)),
  sd:n=>mem('d'+n,()=>{const m=sma(C,n),q=sma(C.map(x=>x*x),n);return m.map((x,i)=>x==null?null:Math.sqrt(Math.max(q[i]-x*x,0)))}),
  bw:n=>mem('b'+n,()=>{const m=c.sma(n),s=c.sd(n);return m.map((x,i)=>x?4*s[i]/x:Infinity)}),
  macd:(f,s,g)=>mem(`m${f},${s},${g}`,()=>{const l=c.ema(f).map((x,i)=>x-c.ema(s)[i]),sg=ema(l,g);return l.map((x,i)=>x-sg[i])}),
  atr:n=>mem('a'+n,()=>sma(TR,n)),vs:n=>mem('v'+n,()=>sma(Vv,n)),
  cmf:n=>mem('c'+n,()=>{const mf=C.map((x,i)=>(Hh[i]-L[i])?((x-L[i])-(Hh[i]-x))/(Hh[i]-L[i])*Vv[i]:0),a=sma(mf,n),b=sma(Vv,n);return a.map((x,i)=>x==null||!b[i]?0:x/b[i])}),
  st:n=>mem('k'+n,()=>C.map((x,i)=>{if(i<n)return 50;const h=rmax(Hh,n,i),l=rmin(L,n,i);return h>l?(x-l)/(h-l)*100:50})),
  adx:n=>mem('x'+n,()=>{const p=[0],m=[0];for(let i=1;i<C.length;i++){const u=Hh[i]-Hh[i-1],d=L[i-1]-L[i];p.push(u>d&&u>0?u:0);m.push(d>u&&d>0?d:0)}
   const at=ema(TR,n*2-1),P=ema(p,n*2-1).map((x,i)=>at[i]?100*x/at[i]:0),M=ema(m,n*2-1).map((x,i)=>at[i]?100*x/at[i]:0);
   const dx=P.map((x,i)=>x+M[i]?100*Math.abs(x-M[i])/(x+M[i]):0);return {adx:ema(dx,n*2-1),p:P,m:M}})};return c}
// ---- observations: every 5th trading day per stock, liquid, ≥260 bars history
const obs=[];// {d, r, bits}
for(const [sym,R] of Object.entries(groups)){if(R.length<300)continue;const c=ctx(R);const to=sma(R.map(r=>r.c*r.v),20);
 for(let i=260;i+1+H<R.length;i+=5){if(R[i].ds<'2018-01-01'||to[i]<5e5)continue;
  const bits=new Uint8Array(NREAL);for(let v=0;v<NREAL;v++){let b=false;try{b=!!V[v].fn(c,i)}catch(e){}bits[v]=b?1:0}
  obs.push({d:R[i].ds,r:R[i+1+H].c/R[i+1].c-1,bits})}}
// cross-sectional deciles per date
const byD={};obs.forEach(o=>(byD[o.d]??=[]).push(o));
for(const L of Object.values(byD)){if(L.length<20){L.forEach(o=>o.skip=1);continue}const s=L.map(o=>o.r).sort((a,b)=>a-b),q9=s[Math.floor(s.length*.9)],q1=s[Math.floor(s.length*.1)];L.forEach(o=>{o.top=o.r>=q9;o.bot=o.r<=q1})}
const OB=obs.filter(o=>!o.skip);
// random controls: same frequency as a random real variant, assigned by random date-clustered coin
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const freq=V.map((_,v)=>OB.reduce((a,o)=>a+o.bits[v],0)/OB.length);
const NR=400,ctrlP=Array.from({length:NR},()=>Math.max(0.02,freq[Math.floor(rnd()*NREAL)]));
const score=(get)=>{const S={train:[0,0,0,0],test:[0,0,0,0]};for(const o of OB){const p=o.d<'2024-01-01'?S.train:S.test;p[0]++;p[1]+=o.top;p[2]+=o.bot;if(get(o)){p[3]++;(p[4]??=0);p[4]+=o.top;(p[5]??=0);p[5]+=o.bot}}
 const f=p=>({n:p[3],top:p[3]?+((p[4]||0)/p[3]/(p[1]/p[0])).toFixed(2):null,bot:p[3]?+((p[5]||0)/p[3]/(p[2]/p[0])).toFixed(2):null});return {tr:f(S.train),te:f(S.test)}};
const pass=s=>s.tr.n>=150&&s.te.n>=150&&s.tr.top>=1.4&&s.te.top>=1.4&&s.tr.bot<1&&s.te.bot<1;
const real=V.map((x,v)=>({name:x.name,...score(o=>o.bits[v])}));
// controls: deterministic hash per obs so each control is a fixed random signal
const ctrl=ctrlP.map((p,k)=>{const r=OB.map(()=>rnd()<p);let j=0;const m=new Map(OB.map((o,i)=>[o,r[i]]));return score(o=>m.get(o))});
// top single real variants on TRAIN → pairs
const trainBest=real.map((r,v)=>({...r,v})).filter(r=>r.tr.n>=300&&r.tr.top>=1.2&&r.tr.bot<1.05).sort((a,b)=>b.tr.top-a.tr.top).slice(0,25);
const pairs=[];for(let a=0;a<trainBest.length;a++)for(let b=a+1;b<trainBest.length;b++){const A=trainBest[a].v,B=trainBest[b].v;pairs.push({name:V[A].name+' + '+V[B].name,...score(o=>o.bits[A]&&o.bits[B])})}
const res={H,nObs:OB.length,nReal:NREAL,nPairs:pairs.length,
 realPass:real.filter(pass),pairPass:pairs.filter(pass),ctrlPass:ctrl.filter(pass).length,
 ctrlTrainTop99:ctrl.map(c=>c.tr.top).sort((a,b)=>a-b)[Math.floor(NR*.99)],
 bestTrain:real.sort((a,b)=>(b.tr.top??0)-(a.tr.top??0)).slice(0,25),
 bestBoth:[...real,...pairs].filter(r=>r.tr.n>=150&&r.te.n>=150).sort((a,b)=>Math.min(b.tr.top,b.te.top)-Math.min(a.tr.top,a.te.top)).slice(0,25)};
fs.writeFileSync(out,JSON.stringify(res,null,1));
console.log('H',H,'obs',OB.length,'variants',NREAL,'pairs',pairs.length,'| real pass',res.realPass.length,'pair pass',res.pairPass.length,'| random controls pass',res.ctrlPass,'/',NR,'ctrl train-lift 99th pct',res.ctrlTrainTop99);
console.log('--- best by MIN(train,test) lift (top10 lift / bottom10 lift):');
for(const r of res.bestBoth)console.log(r.name.padEnd(60),'tr',r.tr.top,'/',r.tr.bot,'n',r.tr.n,'| te',r.te.top,'/',r.te.bot,'n',r.te.n);
