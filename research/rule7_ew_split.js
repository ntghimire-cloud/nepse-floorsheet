// 2027-01-01 नियम ७ जाँच: १–६ नियम पूरा भएका सङ्केत, सबै शेयरको औसत 200 MA माथि/तल छुट्याएर 60 दिने नेट (abs), excess र बजार। Usage: node research/rule7_ew_split.js <company-wise> <NEPSE.csv> /dev/null <dividend_history.csv>
// Usage: node research/tech7_long.js <nepse-data/data/company-wise> <data/index_hist/NEPSE.csv> <out.json> <data/dividend_history.csv>
// Long-history check of "मेरो प्राविधिक ७" without the broker part (floorsheet starts 2025). 2018-2026, every 5th market day, buy next close.
const fs=require('fs');const {loadAll}=require('../scripts/lib_scan.js');
const [CW,NEP,OUT,DIV]=process.argv.slice(2);const {groups}=loadAll(CW,null,Infinity);
const sma=(a,n)=>{const o=new Array(a.length).fill(null);let s=0;for(let i=0;i<a.length;i++){s+=a[i];if(i>=n)s-=a[i-n];if(i>=n-1)o[i]=s/n}return o};
const ema=(a,n)=>{const o=new Array(a.length).fill(null);if(a.length<n)return o;let e=a.slice(0,n).reduce((x,y)=>x+y,0)/n;o[n-1]=e;const k=2/(n+1);for(let i=n;i<a.length;i++){e=a[i]*k+e*(1-k);o[i]=e}return o};
const by={};for(const R of Object.values(groups))for(let i=1;i<R.length;i++){const r=R[i].c/R[i-1].c-1;if(!isFinite(r)||Math.abs(r)>0.2)continue;const o=(by[R[i].ds]??=[0,0]);o[0]+=r;o[1]++}
const ED=Object.keys(by).sort().filter(d=>by[d][1]>=20);let lv=1;const EI=ED.map(d=>{const o=by[d];lv*=1+o[0]/o[1];return lv});const EM=sma(EI,200);const EWUP={};ED.forEach((d,k)=>EWUP[d]=EM[k]!=null&&EI[k]>EM[k]);
const NI=fs.readFileSync(NEP,'utf8').trim().split(/\r?\n/).slice(1).map(l=>l.split(',')).map(r=>[r[0],+r[4]]).filter(r=>r[1]>0);const NC=NI.map(r=>r[1]),NM=sma(NC,200);const NREG={};
NI.forEach((r,k)=>{if(k<220)return;const sl=(NM[k]/NM[k-20]-1)*100;NREG[r[0]]=NC[k]>NM[k]&&sl>1?'UP':NC[k]<NM[k]&&sl<-1?'DOWN':'SIDE'});const NK=Object.keys(NREG).sort();
const regOn=d=>{let b=null;for(const k of NK){if(k<=d)b=k;else break}return b?NREG[b]:null};
const PX={};for(const [s,R] of Object.entries(groups)){const C=R.map(r=>r.c),V=R.map(r=>r.v||0);const m={};R.forEach((r,i)=>m[r.ds]=i);
 const bw=C.map((_,i)=>{if(i<19)return null;let mu=0;for(let j=i-19;j<=i;j++)mu+=C[j];mu/=20;let v=0;for(let j=i-19;j<=i;j++)v+=(C[j]-mu)**2;return 4*Math.sqrt(v/20)/mu});
 PX[s]={C,V,H:R.map(r=>r.h),L:R.map(r=>r.l),m,to:sma(R.map(r=>r.c*(r.v||0)),20),e20:ema(C,20),m50:sma(C,50),m150:sma(C,150),m200:sma(C,200),bw}}
const OBS=[];const D0=ED.findIndex(d=>d>='2018-01-01');
for(let t=D0;t<ED.length;t+=5){const d=ED[t];const day=[];
 for(const [sym,P] of Object.entries(PX)){const i=P.m[d];if(i==null||i<260||!(P.to[i]>=5e5))continue;const C=P.C,c=C[i];if(i+251>=C.length&&i+61>=C.length)continue;if(i+61>=C.length)continue;
  const hi=Math.max(...C.slice(i-249,i+1)),lo=Math.min(...C.slice(i-249,i+1)),r20=c/C[i-20]-1,r120=c/C[i-120]-1,r250=(c/C[i-249]-1)*100;const W=C.slice(i-59,i+1),rng=Math.max(...W)/Math.min(...W)-1;
  const R1=P.to[i]>=2e6,R2=P.e20[i]>P.e20[i-5]&&c>P.m200[i];
  const R3=c>P.m150[i]&&c>P.m200[i]&&P.m150[i]>P.m200[i]&&P.m200[i]>P.m200[i-20]&&P.m50[i]>P.m150[i]&&c>=1.3*lo&&c>=0.75*hi;const R4=r20<0.10&&r120<0.30;
  let obv=0,O=[0];for(let k=i-60;k<=i;k++){obv+=C[k]>C[k-1]?P.V[k]:C[k]<C[k-1]?-P.V[k]:0;O.push(obv)}const obvUp=O.at(-1)>O[O.length-21];
  let mfv=0,vv=0;for(let k=i-4;k<=i;k++){const hl=P.H[k]-P.L[k];mfv+=hl?((2*C[k]-P.H[k]-P.L[k])/hl)*P.V[k]:0;vv+=P.V[k]}const cmf=vv?mfv/vv:0;
  const fin=[obvUp,cmf>0].filter(Boolean).length,fout=[!obvUp,cmf<0].filter(Boolean).length;
  const ph=rng*100<=18&&c<0.8*hi&&fin>=2?'acc':rng*100<=18&&(r250>30||c>=0.85*hi)&&fout>=2?'dist':c>P.m200[i]&&P.m200[i]>P.m200[i-20]&&c>P.m50[i]&&c>=0.85*hi?'up':c<P.m200[i]&&P.m200[i]<P.m200[i-20]&&c<P.m50[i]?'down':'mix';
  const R5=ph==='acc'||ph==='up';let bmin=Infinity;for(let k=i-119;k<=i;k++)bmin=Math.min(bmin,P.bw[k]);const R6=P.bw[i]<=1.25*bmin||rng<0.20;const R7=!!EWUP[d];
  const e=C[i+1];let ex=null,hold=0;for(let k=1;k<=120&&i+1+k<C.length;k++){if(C[i+1+k]<P.m50[i+1+k]){ex=C[i+1+k];hold=k;break}}if(ex==null){const k=Math.min(120,C.length-2-i);ex=C[i+1+k];hold=k}
  day.push({d,sym,R:[R1,R2,R3,R4,R5,R6,R7],reg:regOn(d),r20,f20:C[i+21]/e-1,f60:C[i+61]/e-1,f120:i+121<C.length?C[i+121]/e-1:null,tr:ex/e-1,hold})}
 if(!day.length)continue;const mean=k=>{const a=day.filter(o=>o[k]!=null);return a.reduce((s,o)=>s+o[k],0)/a.length};const m20=mean('f20'),m60=mean('f60'),m120=mean('f120');
 day.forEach(o=>{o.x20=o.f20-m20;o.x60=o.f60-m60;o.x120=o.f120==null?null:o.f120-m120;o.m60=m60});OBS.push(...day)}
const SIDE=0.0037,CGT=0.05,net=g=>{const x=(1+g)*(1-SIDE)/(1+SIDE)-1;return x>0?x*(1-CGT):x};
// rule 7 check: rules 1-6 all true, split by EW>200; absolute net 60d, excess 60d, and market 60d; per period and per year
const six=o=>o.R.slice(0,6).every(Boolean);
const P=[['2018-20',d=>d<'2021'],['2021-23',d=>d>='2021'&&d<'2024'],['2024-26',d=>d>='2024'],...['2018','2019','2020','2021','2022','2023','2024','2025','2026'].map(y=>[y,d=>d.startsWith(y)])];
const f=(S)=>{if(!S.length)return 'n0';const nd=new Set(S.map(o=>o.d)).size;const a=S.reduce((p,o)=>p+net(o.f60),0)/S.length*100,x=S.reduce((p,o)=>p+o.x60,0)/S.length*100,m=S.reduce((p,o)=>p+o.m60,0)/S.length*100,w=S.filter(o=>net(o.f60)>0).length/S.length*100,l=S.filter(o=>o.f60<-0.15).length/S.length*100;return `n${S.length}/${nd}d abs ${a.toFixed(1)} ex ${x.toFixed(1)} mkt ${m.toFixed(1)} win ${w.toFixed(0)}% loss15 ${l.toFixed(0)}%`};
for(const [p,pf] of P){const S=OBS.filter(o=>pf(o.d)&&six(o));console.log(p.padEnd(8),'| EW>200:',f(S.filter(o=>o.R[6])),'| EW<200:',f(S.filter(o=>!o.R[6])))}
// share of days EW above
const yrs={};ED.forEach((d,k)=>{if(EM[k]==null)return;const y=d.slice(0,4);(yrs[y]??=[0,0]);yrs[y][0]+=EI[k]>EM[k]?1:0;yrs[y][1]++});console.log('EW>200 share',Object.entries(yrs).map(([y,[a,b]])=>y+':'+Math.round(a/b*100)+'%').join(' '));
// longest below streaks
let st=0,best=[];ED.forEach((d,k)=>{if(EM[k]==null)return;if(EI[k]<=EM[k]){st++}else{if(st>60)best.push(d+':'+st);st=0}});console.log('below streaks>60d ending',best.join(' '),'current',st, ED.at(-1));
