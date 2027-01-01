// Fair Value Gap (3-candle gap: low today above high two days earlier) on NEPSE, tested 2027-01-01. Train 2013-23, test 2024+.
// Usage: node research/fvg_test.js <nepse-data/data/company-wise> <out.json>
const [DIR,OUT]=process.argv.slice(2);const {loadAll}=require("../scripts/lib_scan.js");const {groups}=loadAll(DIR,null,Infinity);
const H=20,SPLIT='2024-01-01',START='2013-01-01';
const sma=(a,n)=>{const o=new Array(a.length).fill(null);let s=0;for(let i=0;i<a.length;i++){s+=a[i];if(i>=n)s-=a[i-n];if(i>=n-1)o[i]=s/n}return o};
const S={};for(const [s,R] of Object.entries(groups)){const C=R.map(r=>r.c);const m={};R.forEach((r,i)=>m[r.ds]=i);S[s]={R,C,Hh:R.map(r=>r.h),L:R.map(r=>r.l),O:R.map(r=>r.o),m,to:sma(R.map(r=>r.c*(r.v||0)),20)}}
// equal-weight liquid index (daily)
const agg={};for(const s in S){const X=S[s];for(let i=1;i<X.C.length;i++){if(!(X.to[i-1]>=5e5))continue;const r=X.C[i]/X.C[i-1]-1;if(!isFinite(r)||Math.abs(r)>0.25)continue;const d=X.R[i].ds;(agg[d]??=[0,0]);agg[d][0]+=r;agg[d][1]++}}
const D=Object.keys(agg).filter(d=>agg[d][1]>=20).sort();const EW={};let lv=1;for(const d of D){lv*=1+agg[d][0]/agg[d][1];EW[d]=lv}
const ewAt=ds=>EW[ds];
const EV={};const add=(k,per,mon,x)=>{((EV[k]??={})[per]??={});(EV[k][per][mon]??=[]).push(x)};
const realOpen=(X,i)=>X.R[i].ds>='2018-01-01';
for(const s in S){const X=S[s],C=X.C,Hh=X.Hh,L=X.L;
 for(let i=260;i+1+H+11<C.length;i++){const ds=X.R[i].ds;if(ds<START||!(X.to[i]>=5e5))continue;
  const per=ds<SPLIT?'train':'test',mon=ds.slice(0,7);
  const ex=(a)=>{const d0=X.R[a].ds,d1=X.R[a+H].ds;if(!ewAt(d0)||!ewAt(d1))return null;return ((C[a+H]/C[a])-(ewAt(d1)/ewAt(d0)))*100};
  const net=(a)=>{const g=C[a+H]*(1-0.0037)/(C[a]*(1+0.0037))-1;return (g>0?g*0.95:g)*100};
  // bullish FVG: low today above high two days ago
  if(L[i]>Hh[i-2]&&Hh[i-2]>0){const gap=L[i]/Hh[i-2]-1;if(gap<0.003)continue;
   const tag=gap>=0.02?'big':'small';
   let e=ex(i+1);if(e!=null){add('bull_form',per,mon,e);add('bull_form_'+tag,per,mon,e)}
   const ctx=C[i]>sma(C.slice(0,i+1),200).at(-1);// above 200MA
   if(e!=null)add(ctx?'bull_form_up200':'bull_form_dn200',per,mon,e);
   // retest: within 10 days low enters the gap and close stays above its bottom
   for(let k=i+1;k<=i+10;k++){if(L[k]<=L[i]){if(C[k]>=Hh[i-2]){const e2=ex(k+1);if(e2!=null){add('bull_retest',per,mon,e2);add('bull_retest_net',per,mon,net(k+1));add('bull_retest_'+tag,per,mon,e2)}}else{const e3=ex(k+1);if(e3!=null)add('bull_filled_broken',per,mon,e3)}break}}
  }
  if(Hh[i]<L[i-2]){const gap=1-Hh[i]/L[i-2];if(gap<0.003)continue;const e=ex(i+1);if(e!=null)add('bear_form',per,mon,e)}
 }}
// month-clustered stats: mean of all events, t from monthly means
function st(M){if(!M)return null;const ms=Object.values(M).map(a=>a.reduce((x,y)=>x+y,0)/a.length);const all=Object.values(M).flat();const n=all.length,k=ms.length;if(k<3)return {n,months:k};
 const mu=all.reduce((x,y)=>x+y,0)/n,mm=ms.reduce((x,y)=>x+y,0)/k,sd=Math.sqrt(ms.reduce((x,y)=>x+(y-mm)**2,0)/(k-1));const win=all.filter(x=>x>0).length/n;
 return {n,months:k,mean:+mu.toFixed(2),monthMean:+mm.toFixed(2),t:+(mm/sd*Math.sqrt(k)).toFixed(2),win:+(win*100).toFixed(0)}}
const out={};for(const k of Object.keys(EV).sort())out[k]={train:st(EV[k].train),test:st(EV[k].test)};
// yearly for the main two
for(const k of ['bull_form','bull_retest']){const y={};for(const per of ['train','test'])for(const [m,a] of Object.entries(EV[k][per]||{}))(y[m.slice(0,4)]??=[]).push(...a);out[k+'_byYear']=Object.fromEntries(Object.entries(y).sort().map(([Y,a])=>[Y,[a.length,+(a.reduce((x,z)=>x+z,0)/a.length).toFixed(2)]]))}
require("fs").writeFileSync(OUT,JSON.stringify(out,null,1));
