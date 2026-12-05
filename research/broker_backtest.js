// Broker-flow backtest on the public floorsheet archive (jagdishsah126/nepse-floorsheet-archive, Summary/*_brokers.csv, Jan 2025 →).
// Every 5th floorsheet day, each liquid stock gets broker features (computed ONLY from days ≤ t). Buy at next day's close,
// hold H trading days. Excess = stock return − equal-weight return of all liquid stocks over the same window. t clustered by date.
// Split: 2025 = train, 2026 = test. Costs 0.37%/side + 5% CGT for the net column.
// Usage: node research/broker_backtest.js <archive/Summary> <nepse-data/company-wise> <out.json>
const fs=require('fs'),path=require('path');const {loadAll}=require('../scripts/lib_scan.js');
const [SUM,CW,OUT]=process.argv.slice(2);
const files=fs.readdirSync(SUM).filter(f=>f.endsWith('_brokers.csv')).sort();const DATES=files.map(f=>f.slice(0,10));
// F[sym][dayIndex] = Map(broker -> [bq,sq]) ; total qty
const F={};
files.forEach((f,di)=>{const L=fs.readFileSync(path.join(SUM,f),'utf8').split('\n');const h=L[0].split(',');
 const ib=h.indexOf('broker_id'),is=h.indexOf('stock_symbol'),iq=h.indexOf('buy_qty'),isq=h.indexOf('sell_qty');
 for(let k=1;k<L.length;k++){const p=L[k].split(',');if(p.length<h.length)continue;// broker_name may contain commas → read from the end
  const off=p.length-h.length;const sym=p[is+off],id=p[ib],bq=+p[iq+off],sq=+p[isq+off];
  ((F[sym]??={})[di]??=new Map()).set(id,[bq,sq])}});
const {groups}=loadAll(CW,null,Infinity);
const sma=(a,n)=>{const o=new Array(a.length).fill(null);let s=0;for(let i=0;i<a.length;i++){s+=a[i];if(i>=n)s-=a[i-n];if(i>=n-1)o[i]=s/n}return o};
const PX={};for(const [s,R] of Object.entries(groups)){const to=sma(R.map(r=>r.c*r.v),20);const m={};R.forEach((r,i)=>m[r.ds]={i,liq:to[i]>=5e5});PX[s]={R,m}}
// aggregate window [a,b] of day indices for a stock
function agg(sym,a,b){const W=new Map();let tot=0,n=0;for(let d=a;d<=b;d++){const M=F[sym]?.[d];if(!M)continue;n++;for(const [id,[bq,sq]] of M){const x=W.get(id)||[0,0];x[0]+=bq;x[1]+=sq;W.set(id,x);tot+=bq}}return {W,tot,n}}
function stats(W,tot){const net=[...W].map(([id,[b,s]])=>[id,b-s]);const nb=net.filter(z=>z[1]>0).sort((a,b)=>b[1]-a[1]),ns=net.filter(z=>z[1]<0).sort((a,b)=>a[1]-b[1]);
 const t5b=nb.slice(0,5).reduce((a,z)=>a+z[1],0),t5s=-ns.slice(0,5).reduce((a,z)=>a+z[1],0);
 let hb=0,hs=0,nB=0,nS=0;for(const [,[b,s]] of W){hb+=(b/tot)**2;hs+=(s/tot)**2;if(b>0)nB++;if(s>0)nS++}
 return {conc:(t5b-t5s)/tot*100,top5b:t5b/tot*100,top5s:t5s/tot*100,asym:(hb-hs)*100,ratio:nB?nS/nB:null,top1:nb[0]?nb[0][1]/tot*100:0}}
function persist(sym,t){const days=[];for(let d=Math.max(0,t-9);d<=t;d++){const M=F[sym]?.[d];if(!M)continue;const net=[...M].map(([id,[b,s]])=>[id,b-s]);
  days.push({tb:net.filter(z=>z[1]>0).sort((a,b)=>b[1]-a[1]).slice(0,5).map(z=>z[0]),ts:net.filter(z=>z[1]<0).sort((a,b)=>a[1]-b[1]).slice(0,5).map(z=>z[0])})}
 const n=days.length;if(n<5)return '0';const cnt=k=>{const c={};days.forEach(d=>d[k].forEach(id=>c[id]=(c[id]||0)+1));return Math.max(0,...Object.values(c))};
 const b=cnt('tb'),s=cnt('ts');const x=agg(sym,Math.max(0,t-4),t);if(!x.tot)return '0';const st=stats(x.W,x.tot);
 return b/n>=0.7&&st.top5b>=30&&!(s/n>=0.7&&st.top5s>=st.top5b)?'p':s/n>=0.7&&st.top5s>=30?'q':'0'}
const COND={
 'निरन्तर खरिद (p)':o=>o.per==='p','निरन्तर बिक्री (q)':o=>o.per==='q',
 '5 दिन conc > +20%':o=>o.c5.conc>20,'5 दिन conc > +35%':o=>o.c5.conc>35,'5 दिन conc < −20%':o=>o.c5.conc<-20,
 '20 दिन conc > +15%':o=>o.c20.conc>15,'20 दिन conc > +25%':o=>o.c20.conc>25,'20 दिन conc < −15%':o=>o.c20.conc<-15,
 '20 दिन एउटै ब्रोकर खुद >10%':o=>o.c20.top1>10,'20 दिन एउटै ब्रोकर खुद >20%':o=>o.c20.top1>20,
 'खरिद केन्द्रित (asym 5d > 3)':o=>o.c5.asym>3,'बिक्री केन्द्रित (asym 5d < −3)':o=>o.c5.asym<-3,
 'थोरै किन्ने धेरै बेच्ने (ratio 20d > 1.5)':o=>o.c20.ratio>1.5,'धेरै किन्ने थोरै बेच्ने (ratio 20d < 0.67)':o=>o.c20.ratio!=null&&o.c20.ratio<0.67,
 'शान्त सञ्चय: 20d conc>15% र मूल्य ±5% भित्र':o=>o.c20.conc>15&&Math.abs(o.r20)<0.05,
 'वितरण: 20d conc<−15% र मूल्य बढेको >5%':o=>o.c20.conc<-15&&o.r20>0.05,
 'निरन्तर खरिद + मूल्य ±5% भित्र':o=>o.per==='p'&&Math.abs(o.r20)<0.05};
const HS=[5,10,20,60],OBS=[];
for(let t=19;t<DATES.length;t+=5){const d=DATES[t];
 for(const sym of Object.keys(F)){const P=PX[sym];const x=P?.m[d];if(!x||!x.liq)continue;const R=P.R,i=x.i;if(i<20)continue;
  const a5=agg(sym,t-4,t),a20=agg(sym,t-19,t);if(a20.n<15||!a5.tot)continue;
  const o={d,sym,per:persist(sym,t),c5:stats(a5.W,a5.tot),c20:stats(a20.W,a20.tot),r20:R[i].c/R[i-20].c-1,fw:HS.map(h=>i+1+h<R.length?R[i+1+h].c/R[i+1].c-1:null)};
  OBS.push(o)}}
// market per date per horizon
const MK={};for(const o of OBS)o.fw.forEach((r,k)=>{if(r==null)return;const m=((MK[o.d]??={})[k]??=[0,0]);m[0]+=r;m[1]++});
const SIDE=0.0037,CGT=0.05,net=g=>{const x=(1+g)*(1-SIDE)/(1+SIDE)-1;return x>0?x*(1-CGT):x};
function score(fn,k,per){const byD={};let g=0,n=0,w=0;for(const o of OBS){if((o.d<'2026-01-01')!==(per==='train'))continue;const r=o.fw[k];if(r==null||!fn(o))continue;const m=MK[o.d][k];const ex=r-m[0]/m[1];
  (byD[o.d]??=[]).push(ex);g+=net(r)-net(m[0]/m[1]);n++;if(ex>0)w++}
 const D=Object.values(byD).map(a=>a.reduce((p,v)=>p+v,0)/a.length);if(D.length<3)return {n};const mu=D.reduce((p,v)=>p+v,0)/D.length,sd=Math.sqrt(D.reduce((p,v)=>p+(v-mu)**2,0)/(D.length-1));
 const Ld=Math.max(0,Math.ceil(HS[k]/5)-1),dd=Object.keys(byD).sort().map(x=>byD[x].reduce((p,v)=>p+v,0)/byD[x].length-mu);let lr=dd.reduce((p,v)=>p+v*v,0)/dd.length;for(let l=1;l<=Ld&&l<dd.length;l++){let c=0;for(let j=l;j<dd.length;j++)c+=dd[j]*dd[j-l];lr+=2*(1-l/(Ld+1))*c/dd.length}
 return {n,dates:D.length,ex:+(mu*100).toFixed(2),tNW:+(mu/Math.sqrt(Math.max(lr,1e-12)/dd.length)).toFixed(2),win:Math.round(w/n*100),netEx:+(g/n*100).toFixed(2)}}
const res=[];for(const [name,fn] of Object.entries(COND))HS.forEach((h,k)=>res.push({name,H:h,train:score(fn,k,'train'),test:score(fn,k,'test')}));
fs.writeFileSync(OUT,JSON.stringify({files:files.length,from:DATES[0],to:DATES.at(-1),obs:OBS.length,res},null,1));
console.log('days',files.length,DATES[0],'→',DATES.at(-1),'obs',OBS.length);
for(const r of res)console.log(r.name.padEnd(42),('H'+r.H).padEnd(4),'2025',JSON.stringify(r.train),'| 2026',JSON.stringify(r.test));
