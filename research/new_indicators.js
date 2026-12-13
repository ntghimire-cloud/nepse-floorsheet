// New international indicators (SMAD, MAX, momentum + frog-in-the-pan, VP-MACD, index 200 SMA) tested on NEPSE. Train < 2024, test 2024+.
const fs=require('fs');
// Usage: node research/new_indicators.js <nepse-data/data/company-wise> data/index_hist/NEPSE.csv <out.json>
const [DIR,IDX,OUT]=process.argv.slice(2);const LIB="../scripts/lib_scan.js";
const {loadAll,ema}=require(LIB);
const {groups}=loadAll(DIR,null,Infinity);
const SIDE=0.0037,net=g=>{const x=(1+g)*(1-SIDE)/(1+SIDE)-1;return (x>0?x*0.95:x)*100};
const H=20,SPLIT='2024-01-01',START='2013-01-01';
const sma=(a,n)=>{const o=new Array(a.length).fill(null);let s=0;for(let i=0;i<a.length;i++){s+=a[i];if(i>=n)s-=a[i-n];if(i>=n-1)o[i]=s/n}return o};
// per-stock precompute
const S={};
for(const [sym,R] of Object.entries(groups)){
  const C=R.map(r=>r.c),O=R.map(r=>r.o),Hh=R.map(r=>r.h),L=R.map(r=>r.l),V=R.map(r=>r.v||0);
  const idx={};R.forEach((r,i)=>idx[r.ds]=i);
  const to=sma(R.map(r=>r.c*(r.v||0)),20),m10=sma(C,10);
  const ret=C.map((c,i)=>i?c/C[i-1]-1:0);
  S[sym]={R,C,O,Hh,L,V,idx,to,m10,ret};
}
// calendar
const cnt={};for(const s in S)for(const r of S[s].R)cnt[r.ds]=(cnt[r.ds]||0)+1;
const CAL=Object.keys(cnt).filter(d=>cnt[d]>=40&&d>=START).sort();
const REB=CAL.filter((d,k)=>k%H===0);
function universe(d){const out=[];for(const s in S){const X=S[s],i=X.idx[d];if(i==null||i<260||i+H+1>=X.C.length)continue;if(!(X.to[i]>=5e5))continue;
  const fwd=X.C[i+1+H]/X.C[i+1]-1;out.push({s,i,X,fwd})}return out}
const stats=a=>{const n=a.length;if(!n)return {n:0};const m=a.reduce((x,y)=>x+y,0)/n;const sd=Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/Math.max(1,n-1));return {n,mean:+m.toFixed(2),t:+(sd>0?m/sd*Math.sqrt(n):0).toFixed(2)}};
// cross-sectional quintile test
function xsec(name,fn,minN=30){
  const res={train:{top:[],bot:[],ls:[],ic:[]},test:{top:[],bot:[],ls:[],ic:[]}};let nStocks=[];
  for(const d of REB){const U=universe(d).map(u=>({...u,v:fn(u.X,u.i)})).filter(u=>u.v!=null&&isFinite(u.v));if(U.length<minN)continue;
    const mk=U.reduce((a,u)=>a+u.fwd,0)/U.length;U.sort((a,b)=>a.v-b.v);const q=Math.floor(U.length/5);
    const bot=U.slice(0,q),top=U.slice(-q);const av=g=>g.reduce((a,u)=>a+u.fwd,0)/g.length;
    // rank IC
    const rk=a=>{const o=a.map((x,j)=>[x,j]).sort((x,y)=>x[0]-y[0]);const r=new Array(a.length);o.forEach(([,j],k)=>r[j]=k);return r};
    const r1=rk(U.map(u=>u.v)),r2=rk(U.map(u=>u.fwd));const n=U.length,mr=(n-1)/2;let c=0,s1=0,s2=0;for(let j=0;j<n;j++){c+=(r1[j]-mr)*(r2[j]-mr);s1+=(r1[j]-mr)**2;s2+=(r2[j]-mr)**2}
    const P=d<SPLIT?res.train:res.test;P.top.push((av(top)-mk)*100);P.bot.push((av(bot)-mk)*100);P.ls.push((av(top)-av(bot))*100);P.ic.push(c/Math.sqrt(s1*s2));nStocks.push(U.length)}
  const f=P=>({dates:P.top.length,top:stats(P.top),bottom:stats(P.bot),topMinusBottom:stats(P.ls),ic:stats(P.ic.map(x=>x*100))});
  return {name,train:f(res.train),test:f(res.test),avgStocks:Math.round(nStocks.reduce((a,b)=>a+b,0)/nStocks.length)};
}
const out={generated:new Date().toISOString(),horizonDays:H,split:SPLIT,start:START,rebalance:'every '+H+' trading days',stocks:Object.keys(S).length,firstRebal:REB[0],lastRebal:REB.at(-1),tests:{}};
// 1 SMAD (Ko, Wang, Yang FAJ 2025): close / 10-day SMA - 1
out.tests.smad=xsec('SMAD = close/SMA10 − 1',(X,i)=>X.m10[i]?X.C[i]/X.m10[i]-1:null);
// 2 MAX (Bali et al.; Gherghina et al. 2025): max daily return in last 20 days
out.tests.max=xsec('MAX = पछिल्लो 20 दिनको सबैभन्दा ठूलो दैनिक प्रतिफल',(X,i)=>{let m=-1;for(let k=i-19;k<=i;k++)m=Math.max(m,X.ret[k]);return m});
// 3 momentum 12-1 (approx 250 days skipping last 20)
const pret=(X,i)=>X.C[i-20]/X.C[i-250]-1;
const idf=(X,i)=>{let p=0,n=0,z=0;for(let k=i-249;k<=i-20;k++){if(X.ret[k]>0)p++;else if(X.ret[k]<0)n++;}const tot=230;const pr=pret(X,i);return Math.sign(pr)*(n/tot-p/tot)};
out.tests.mom=xsec('Momentum: 12 महिना (पछिल्लो 1 महिना छोडेर)',pret);
// 4 frog-in-the-pan: among top-momentum third, low ID (continuous) vs high ID (discrete)
{const res={train:[],test:[]},cnt=[];
 for(const d of REB){const U=universe(d);if(U.length<30)continue;const mk=U.reduce((a,u)=>a+u.fwd,0)/U.length;
  const W=U.map(u=>({...u,m:pret(u.X,u.i),id:idf(u.X,u.i)})).sort((a,b)=>b.m-a.m).slice(0,Math.floor(U.length/3));
  W.sort((a,b)=>a.id-b.id);const h=Math.floor(W.length/2);const cont=W.slice(0,h),disc=W.slice(-h);const av=g=>g.reduce((a,u)=>a+u.fwd,0)/g.length;
  (d<SPLIT?res.train:res.test).push({c:(av(cont)-mk)*100,d:(av(disc)-mk)*100,w:(av(W)-mk)*100});cnt.push(W.length)}
 const f=a=>({dates:a.length,winnersContinuous:stats(a.map(x=>x.c)),winnersDiscrete:stats(a.map(x=>x.d)),allWinners:stats(a.map(x=>x.w)),contMinusDisc:stats(a.map(x=>x.c-x.d))});
 out.tests.fip={name:'Frog-in-the-pan: विजेतामध्ये ID कम (क्रमिक) र ID बढी (एकमुष्ट)',train:f(res.train),test:f(res.test),avgWinners:Math.round(cnt.reduce((a,b)=>a+b,0)/cnt.length)}}
// 5 VP-MACD vs MACD crossover events (Lin et al. 2026)
function vpPrice(X,N=20){const n=X.C.length,rng=X.Hh.map((h,i)=>h-X.L[i]);const sdR=new Array(n).fill(null);
  for(let i=N-1;i<n;i++){let m=0;for(let k=i-N+1;k<=i;k++)m+=rng[k];m/=N;let v=0;for(let k=i-N+1;k<=i;k++)v+=(rng[k]-m)**2;sdR[i]=Math.sqrt(v/N)}
  const P=new Array(n).fill(null);
  for(let t=2*N;t<n;t++){let a=0,b=0;for(let i=t-N;i<t;i++){const sg=sdR[i]/X.C[i];const r=rng[i]>0?Math.abs(X.C[i]-X.O[i])/rng[i]:0;a+=X.C[i]*X.V[i]*sg*r;b+=X.V[i]}P[t]=b>0?a/b:null}
  return P}
function macdOf(P){const st=P.findIndex(x=>x!=null);const n=P.length;const M=new Array(n).fill(null),Sg=new Array(n).fill(null);if(st<0)return {M,Sg};
  const sub=P.slice(st).map(x=>x??0);const e12=ema(sub,12),e26=ema(sub,26);const m=sub.map((x,i)=>e12[i]!=null&&e26[i]!=null?e12[i]-e26[i]:null);
  const s0=m.findIndex(x=>x!=null);const sg=ema(m.slice(s0),9);for(let i=0;i<m.length;i++){M[st+i]=m[i];if(i>=s0)Sg[st+i]=sg[i-s0]}return {M,Sg}}
const mktFwd={};for(const d of CAL){} // market 20d fwd per date computed lazily
const mkCache={};function mkt(d){if(mkCache[d]!=null)return mkCache[d];const U=universe(d);mkCache[d]=U.length>=30?U.reduce((a,u)=>a+u.fwd,0)/U.length:null;return mkCache[d]}
function events(kind,lam){const ev={train:[],test:[]},tr={train:[],test:[]};
  for(const s in S){const X=S[s];const P=kind==='vp'?vpPrice(X):X.C.slice();const {M,Sg}=macdOf(P);const n=X.C.length;let pos=null;
    for(let i=60;i<n-1;i++){if(M[i]==null||Sg[i]==null||M[i-1]==null||Sg[i-1]==null)continue;const d=X.R[i].ds;if(d<START)continue;
      const buy=M[i-1]<=lam*Sg[i-1]&&M[i]>lam*Sg[i];const sell=M[i-1]>=Sg[i-1]&&M[i]<Sg[i];
      if(buy&&X.to[i]>=5e5&&i+1+H<n){const m=mkt(d);if(m!=null)(d<SPLIT?ev.train:ev.test).push({d,x:(X.C[i+1+H]/X.C[i+1]-1-m)*100})}
      if(buy&&pos==null&&X.to[i]>=5e5)pos={i:i+1,d};
      else if(sell&&pos!=null){const g=X.C[Math.min(i+1,n-1)]/X.C[pos.i]-1;(pos.d<SPLIT?tr.train:tr.test).push({g:net(g),h:i+1-pos.i});pos=null}}}
  const clus=e=>{const g={};for(const {d,x} of e)(g[d]??=[]).push(x);const per=Object.values(g).map(a=>a.reduce((p,q)=>p+q,0)/a.length);const st=stats(e.map(z=>z.x));const sc=stats(per);return {n:st.n,dates:sc.n,mean:st.mean,t:sc.t}};
  const f=(e,t)=>({events:clus(e),trades:t.length,avgNet:t.length?+(t.reduce((a,x)=>a+x.g,0)/t.length).toFixed(2):null,win:t.length?Math.round(t.filter(x=>x.g>0).length/t.length*100):null,medHold:t.length?t.map(x=>x.h).sort((a,b)=>a-b)[t.length>>1]:null});
  return {train:f(ev.train,tr.train),test:f(ev.test,tr.test)}}
// calibrate lambda on train for VP-MACD
const grid=[0.8,0.84,0.88,0.92,0.96,1.0];const cal={};for(const l of grid)cal[l]=events('vp',l);
let best=1,bm=-1e9;for(const l of grid){const m=cal[l].train.events.mean;if(m>bm){bm=m;best=l}}
out.tests.vpmacd={name:'VP-MACD buy crossover',lambdaGrid:Object.fromEntries(grid.map(l=>[l,{train:cal[l].train.events,test:cal[l].test.events}])),bestLambdaTrain:best,best:cal[best],plainMacd:events('px',1.0)};
// 6 NEPSE index: above/below 200-day SMA, forward 20-day index return
{const L=fs.readFileSync(IDX,'utf8').trim().split('\n').slice(1).map(l=>l.split(',')).map(p=>({d:p[0],c:+p[4]})).filter(r=>r.c>0);
 const C=L.map(r=>r.c),m200=sma(C,200),m50=sma(C,50);const up={train:[],test:[]},dn={train:[],test:[]};const all={train:[],test:[]};
 for(let i=200;i+H<C.length;i+=H){const f=(C[i+H]/C[i]-1)*100;const P=L[i].d<SPLIT?'train':'test';(C[i]>m200[i]?up:dn)[P].push(f);all[P].push(f)}
 out.tests.index200={name:'NEPSE सूचकाङ्क 200 दिने SMA माथि/तल',first:L[0].d,last:L.at(-1).d,above:{train:stats(up.train),test:stats(up.test)},below:{train:stats(dn.train),test:stats(dn.test)},all:{train:stats(all.train),test:stats(all.test)}}}
fs.writeFileSync(OUT,JSON.stringify(out,null,1));console.log(JSON.stringify(out,null,1).slice(0,200));
