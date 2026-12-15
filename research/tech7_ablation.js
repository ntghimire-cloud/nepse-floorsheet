// Usage: node research/tech7_ablation.js <Summary dir (broker files)> <nepse-data/data/company-wise> <data/index_hist/NEPSE.csv> <out.json>
// 2026-12-15: मेरो प्राविधिक ७ — हरेक नियम हटाउँदा/कडा पार्दा 2025–26 को नतिजा (tech7_backtest.js मा आधारित)।
// Usage: node research/tech7_backtest.js <nepse-floorsheet-archive/Summary> <nepse-data/data/company-wise>
// मेरो प्राविधिक ७ backtest (2025-01 → 2026-12, floorsheet संग्रह). Every 5th floorsheet day; buy next close.
// Excess vs equal-weight liquid (≥5 lakh) universe over 20/60 days; trade sim: exit on close < 50 MA (max 120 days), costs 0.37%/side + 5% CGT.
const fs=require('fs'),path=require('path');const {loadAll}=require('../scripts/lib_scan.js');
const [SUM,CW]=process.argv.slice(2);
const files=fs.readdirSync(SUM).filter(f=>f.endsWith('_brokers.csv')).sort();const DATES=files.map(f=>f.slice(0,10));
const F={};files.forEach((f,di)=>{const L=fs.readFileSync(path.join(SUM,f),'utf8').split('\n');const h=L[0].split(',');
 const ib=h.indexOf('broker_id'),is=h.indexOf('stock_symbol'),iq=h.indexOf('buy_qty'),isq=h.indexOf('sell_qty');
 for(let k=1;k<L.length;k++){const p=L[k].split(',');if(p.length<h.length)continue;const off=p.length-h.length;((F[p[is+off]]??={})[di]??=new Map()).set(p[ib],[+p[iq+off],+p[isq+off]])}});
const {groups}=loadAll(CW,null,Infinity);
const sma=(a,n)=>{const o=new Array(a.length).fill(null);let s=0;for(let i=0;i<a.length;i++){s+=a[i];if(i>=n)s-=a[i-n];if(i>=n-1)o[i]=s/n}return o};
const ema=(a,n)=>{const o=new Array(a.length).fill(null);if(a.length<n)return o;let e=a.slice(0,n).reduce((x,y)=>x+y,0)/n;o[n-1]=e;const k=2/(n+1);for(let i=n;i<a.length;i++){e=a[i]*k+e*(1-k);o[i]=e}return o};
// equal-weight market index & its 200-day average by date
const by={};for(const R of Object.values(groups))for(let i=1;i<R.length;i++){const r=R[i].c/R[i-1].c-1;if(!isFinite(r)||Math.abs(r)>0.2)continue;const o=(by[R[i].ds]??=[0,0]);o[0]+=r;o[1]++}
const ED=Object.keys(by).sort();let lv=1;const EI=ED.map(d=>{const o=by[d];if(o[1]>=20)lv*=1+o[0]/o[1];return lv});const EM=sma(EI,200);const EWUP={};ED.forEach((d,k)=>EWUP[d]=EM[k]!=null&&EI[k]>EM[k]);
const PX={};for(const [s,R] of Object.entries(groups)){const C=R.map(r=>r.c),V=R.map(r=>r.v||0);const m={};R.forEach((r,i)=>m[r.ds]=i);
 const sd=C.map((_,i)=>{if(i<19)return null;let mu=0;for(let j=i-19;j<=i;j++)mu+=C[j];mu/=20;let v=0;for(let j=i-19;j<=i;j++)v+=(C[j]-mu)**2;return 4*Math.sqrt(v/20)/mu});
 PX[s]={R,C,V,H:R.map(r=>r.h),L:R.map(r=>r.l),m,to:sma(R.map(r=>r.c*(r.v||0)),20),e20:ema(C,20),m50:sma(C,50),m150:sma(C,150),m200:sma(C,200),bw:sd}}
function agg(sym,a,b){const W=new Map();let tot=0,n=0;for(let d=a;d<=b;d++){const M=F[sym]?.[d];if(!M)continue;n++;for(const [id,[bq,sq]] of M){const x=W.get(id)||[0,0];x[0]+=bq;x[1]+=sq;W.set(id,x);tot+=bq}}return {W,tot,n}}
function st5(W,tot){const net=[...W].map(([,[b,s]])=>b-s);const nb=net.filter(z=>z>0).sort((a,b)=>b-a),ns=net.filter(z=>z<0).sort((a,b)=>a-b);let hb=0,hs=0;for(const [,[b,s]] of W){hb+=(b/tot)**2;hs+=(s/tot)**2}
 return {conc:(nb.slice(0,5).reduce((a,z)=>a+z,0)+ns.slice(0,5).reduce((a,z)=>a+z,0))/tot*100,top5b:nb.slice(0,5).reduce((a,z)=>a+z,0)/tot*100,asym:(hb-hs)*100}}
function persistP(sym,t){const days=[];for(let d=Math.max(0,t-9);d<=t;d++){const M=F[sym]?.[d];if(!M)continue;days.push([...M].map(([id,[b,s]])=>[id,b-s]).filter(z=>z[1]>0).sort((a,b)=>b[1]-a[1]).slice(0,5).map(z=>z[0]))}
 if(days.length<5)return false;const c={};days.forEach(d=>d.forEach(id=>c[id]=(c[id]||0)+1));const b=Math.max(0,...Object.values(c));const x=agg(sym,t-4,t);return x.tot&&b/days.length>=0.7&&st5(x.W,x.tot).top5b>=30}
const NI=fs.readFileSync(process.argv[4],"utf8").trim().split(/\r?\n/).slice(1).map(l=>l.split(",")).map(r=>[r[0],+r[4]]).filter(r=>r[1]>0);
const NC=NI.map(r=>r[1]),NM=sma(NC,200);const NREG={};NI.forEach((r,k)=>{if(k<220||NM[k-20]==null)return;const sl=(NM[k]/NM[k-20]-1)*100;NREG[r[0]]=NC[k]>NM[k]&&sl>1?"UP":NC[k]<NM[k]&&sl<-1?"DOWN":"SIDE"});
const NK=Object.keys(NREG).sort();const regOn=d=>{let b=null;for(const k of NK){if(k<=d)b=k;else break}return b?NREG[b]:null};
const OBS=[];
for(let t=19;t<DATES.length;t+=5){const d=DATES[t];const day=[];
 for(const sym of Object.keys(F)){const P=PX[sym];const i=P?.m[d];if(i==null||i<260||!(P.to[i]>=5e5))continue;const C=P.C,c=C[i];
  if(i+61>=C.length)continue;const a5=agg(sym,t-4,t);if(!a5.tot)continue;const b5=st5(a5.W,a5.tot);
  const hi=Math.max(...C.slice(i-249,i+1)),lo=Math.min(...C.slice(i-249,i+1)),r20=c/C[i-20]-1,r120=c/C[i-120]-1,r250=(c/C[i-249]-1)*100;
  const W=C.slice(i-59,i+1),rng=Math.max(...W)/Math.min(...W)-1;
  // rules
  const R1=P.to[i]>=2e6, R2=P.e20[i]>P.e20[i-5]&&c>P.m200[i];
  const R3=c>P.m150[i]&&c>P.m200[i]&&P.m150[i]>P.m200[i]&&P.m200[i]>P.m200[i-20]&&P.m50[i]>P.m150[i]&&c>=1.3*lo&&c>=0.75*hi;
  const R4=r20<0.10&&r120<0.30;
  let obv=0,O=[0];for(let k=i-60;k<=i;k++){obv+=C[k]>C[k-1]?P.V[k]:C[k]<C[k-1]?-P.V[k]:0;O.push(obv)}const obvUp=O.at(-1)>O[O.length-21];
  let mfv=0,vv=0;for(let k=i-4;k<=i;k++){const hl=P.H[k]-P.L[k];mfv+=hl?((2*C[k]-P.H[k]-P.L[k])/hl)*P.V[k]:0;vv+=P.V[k]}const cmf=vv?mfv/vv:0;
  const fin=[obvUp,cmf>0,b5.asym>=3].filter(Boolean).length,fout=[!obvUp,cmf<0,b5.asym<=-3].filter(Boolean).length;
  const ph=rng*100<=18&&c<0.8*hi&&fin>=2?'acc':rng*100<=18&&(r250>30||c>=0.85*hi)&&fout>=2?'dist':c>P.m200[i]&&P.m200[i]>P.m200[i-20]&&c>P.m50[i]&&c>=0.85*hi?'up':c<P.m200[i]&&P.m200[i]<P.m200[i-20]&&c<P.m50[i]?'down':'mix';
  const bsig=persistP(sym,t)&&Math.abs(r20)<0.05?'acc':b5.conc<=-20?'dist':null;
  const R5=bsig==='dist'?false:ph==='acc'||ph==='up'||(ph==='mix'&&bsig==='acc');
  let bmin=Infinity;for(let k=i-119;k<=i;k++)bmin=Math.min(bmin,P.bw[k]);const R6=P.bw[i]<=1.25*bmin||rng<0.20;
  const R7=!!EWUP[d];
  const e=C[i+1];let ex=null,hold=0;for(let k=1;k<=120&&i+1+k<C.length;k++){if(C[i+1+k]<P.m50[i+1+k]){ex=C[i+1+k];hold=k;break}}if(ex==null){const k=Math.min(120,C.length-2-i);ex=C[i+1+k];hold=k}
  const ex2=(rule)=>{for(let k=1;k<=60;k++){const q=C[i+1+k];if(rule(k,q))return q/e-1}return C[i+61]/e-1};
  const T60=C[i+61]/e-1, ST10=ex2((k,q)=>q<=e*0.9), MA3=ex2((k,q)=>q<P.m50[i+1+k]*0.97), MA2=ex2((k,q)=>q<P.m50[i+1+k]&&C[i+k]<P.m50[i+k]), M200=ex2((k,q)=>q<P.m200[i+1+k]), MA50=ex2((k,q)=>q<P.m50[i+1+k]);
  const a20=agg(sym,t-19,t),c20=a20.tot?st5(a20.W,a20.tot).conc:null;day.push({d,sym,R:[R1,R2,R3,R4,R5,R6,R7],ph,bsig,c20,r20,r120,hiPos:c/hi,to:P.to[i],reg:regOn(d),pp:persistP(sym,t),X:{T60,ST10,MA3,MA2,M200,MA50},f20:C[i+21]/e-1,f60:C[i+61]/e-1,tr:ex/e-1,hold})}
 const m20=day.reduce((s,o)=>s+o.f20,0)/day.length,m60=day.reduce((s,o)=>s+o.f60,0)/day.length;day.forEach(o=>{o.x20=o.f20-m20;o.x60=o.f60-m60;o.m60=m60});OBS.push(...day)}
const SIDE=0.0037,CGT=0.05,net=g=>{const x=(1+g)*(1-SIDE)/(1+SIDE)-1;return x>0?x*(1-CGT):x};
function nw(S,key){const byD={};S.forEach(o=>(byD[o.d]??=[]).push(o[key]));const ks=Object.keys(byD).sort();const D=ks.map(k=>byD[k].reduce((p,v)=>p+v,0)/byD[k].length);if(D.length<3)return [null,null];
 const mu=D.reduce((p,v)=>p+v,0)/D.length,dd=D.map(x=>x-mu),L=key==='x60'?11:3;let lr=dd.reduce((p,v)=>p+v*v,0)/dd.length;for(let l=1;l<=L&&l<dd.length;l++){let c=0;for(let j=l;j<dd.length;j++)c+=dd[j]*dd[j-l];lr+=2*(1-l/(L+1))*c/dd.length}return [mu*100,mu/Math.sqrt(Math.max(lr,1e-12)/dd.length)]}
function sc(fn,yr){const S=OBS.filter(o=>o.d.startsWith(yr)&&fn(o));if(!S.length)return 'n0';const [x20,t20]=nw(S,'x20'),[x60,t60]=nw(S,'x60');const av=f=>S.reduce((p,o)=>p+f(o),0)/S.length*100;
 return `n${S.length} 20d ${x20==null?'–':x20.toFixed(2)}(${t20==null?'–':t20.toFixed(1)}) 60d ${x60==null?'–':x60.toFixed(2)}(${t60==null?'–':t60.toFixed(1)}) trade ${av(o=>net(o.tr)).toFixed(2)} vs mkt ${av(o=>net(o.m60)).toFixed(2)} hold ${Math.round(S.reduce((p,o)=>p+o.hold,0)/S.length)}d win ${Math.round(S.filter(o=>net(o.tr)>0).length/S.length*100)}%`}
const all=o=>o.R.every(Boolean),wo=k=>o=>o.R.every((v,j)=>j===k||v);
const NM7=['१ कारोबार ≥२० लाख','२ प्रवृत्ति','३ Trend Template','४ धेरै नबढेको','५ ब्रोकर/चरण','६ शान्त','७ बजार'];
const T=[['सातै',all],['६+ नियम',o=>o.R.filter(Boolean).length>=6]];
NM7.forEach((n,k)=>T.push(['बिना '+n,wo(k)]));
NM7.forEach((n,k)=>T.push(['एक्लै '+n,o=>o.R[k]]));
T.push(['सबै शेयर (तरल)',o=>true]);
T.push(['सातै, नियम७=NEPSE Downtrend नभएको',o=>o.R.slice(0,6).every(Boolean)&&o.reg!=='DOWN']);
T.push(['१-६ मात्र + NEPSE Downtrend नभएको, बिना ५',o=>[0,1,2,3,5].every(k=>o.R[k])&&o.reg!=='DOWN']);
T.push(['सातै + 20d मूल्य <5%',o=>all(o)&&o.r20<0.05]);
T.push(['सातै + 20d मूल्य 0..5%',o=>all(o)&&o.r20>=0&&o.r20<0.05]);
T.push(['सातै + ब्रोकर c20 ≥ 0',o=>all(o)&&o.c20!=null&&o.c20>=0]);
T.push(['सातै + ब्रोकर c20 ≥ 10',o=>all(o)&&o.c20>=10]);
T.push(['सातै + ब्रोकर c20 ≥ 20',o=>all(o)&&o.c20>=20]);
T.push(['सातै + निरन्तर खरिद',o=>all(o)&&o.pp]);
T.push(['सातै + c20<0',o=>all(o)&&o.c20!=null&&o.c20<0]);
T.push(['सातै, ५ लाई "सञ्चय/उकालो वा c20≥10"',o=>[0,1,2,3,5,6].every(k=>o.R[k])&&(o.R[4]||o.c20>=10)]);
const out=[];for(const [n,fn] of T){const r={name:n};for(const y of ['2025','2026'])r[y]=sc(fn,y);out.push(r);console.log(n.padEnd(40),'|',r['2025'],'||',r['2026'])}
fs.writeFileSync(process.argv[5]||'abl_out.json',JSON.stringify(out,null,1));
