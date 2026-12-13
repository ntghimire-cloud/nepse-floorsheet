// Second batch of international studies tested on NEPSE: short-term reversal (Jegadeesh, Luo, Subrahmanyam, Titman, RFS 2025),
// South Asian contrarian by volume (Ali et al., CJEF 2026), 52-week high with index regime (Boutabba, Pan, Wong 2025),
// relative volume (Viga et al., Risks 2026). Train < 2024, test 2024+.
// Usage: node research/new_indicators_2.js <nepse-data/data/company-wise> data/index_hist/NEPSE.csv <out.json>
const fs=require('fs');
const [DIR,IDX,OUT]=process.argv.slice(2);const LIB="../scripts/lib_scan.js";
const {loadAll}=require(LIB);
const {groups}=loadAll(DIR,null,Infinity);
const H=20,SPLIT='2024-01-01',START='2013-01-01',DAY=864e5;
const sma=(a,n)=>{const o=new Array(a.length).fill(null);let s=0;for(let i=0;i<a.length;i++){s+=a[i];if(i>=n)s-=a[i-n];if(i>=n-1)o[i]=s/n}return o};
const S={};
for(const [sym,R] of Object.entries(groups)){
  const C=R.map(r=>r.c),T=R.map(r=>r.c*(r.v||0)),t=R.map(r=>Date.parse(r.ds));
  const idx={};R.forEach((r,i)=>idx[r.ds]=i);
  S[sym]={R,C,T,t,idx,to:sma(T,20),to250:sma(T,250)};
}
const cnt={};for(const s in S)for(const r of S[s].R)cnt[r.ds]=(cnt[r.ds]||0)+1;
const CAL=Object.keys(cnt).filter(d=>cnt[d]>=40&&d>=START).sort();
const REB=CAL.filter((d,k)=>k%H===0);
// liquid universe (same as batch 1): 20-day average turnover >= Rs 5 lakh
function liquid(d){const out=[];for(const s in S){const X=S[s],i=X.idx[d];if(i==null||i<260||i+H+1>=X.C.length)continue;if(!(X.to[i]>=5e5))continue;
  out.push({s,i,X,fwd:X.C[i+1+H]/X.C[i+1]-1})}return out}
// broad universe: every stock that traded today, with 20 trades in the last ~35 calendar days and the next 21 trades within ~45 days
function broad(d){const out=[];const td=Date.parse(d);for(const s in S){const X=S[s],i=X.idx[d];if(i==null||i<260||i+H+1>=X.C.length)continue;
  if(td-X.t[i-19]>35*DAY||X.t[i+1+H]-td>45*DAY)continue;out.push({s,i,X,fwd:X.C[i+1+H]/X.C[i+1]-1})}return out}
const stats=a=>{const n=a.length;if(!n)return {n:0};const m=a.reduce((x,y)=>x+y,0)/n;const sd=Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/Math.max(1,n-1));return {n,mean:+m.toFixed(2),t:+(sd>0?m/sd*Math.sqrt(n):0).toFixed(2)}};
const av=g=>g.reduce((a,u)=>a+u.fwd,0)/g.length;
// quintile sort; optional filter on the date (regime) and on the group of stocks
function xsec(name,fn,{uni=liquid,split=null,minN=30}={}){
  const keys=['all'].concat(split?split.keys:[]);const R={};for(const k of keys)R[k]={train:{top:[],bot:[],ls:[]},test:{top:[],bot:[],ls:[]}};const ns=[];
  for(const d of REB){const U0=uni(d).map(u=>({...u,v:fn(u.X,u.i)})).filter(u=>u.v!=null&&isFinite(u.v));if(U0.length<minN)continue;const mk=av(U0);ns.push(U0.length);
    const groupsOf=split?split.fn(U0,d):{};groupsOf.all=U0;
    for(const k of keys){const U=groupsOf[k];if(!U||U.length<minN/2)continue;const S2=[...U].sort((a,b)=>a.v-b.v);const q=Math.max(1,Math.floor(S2.length/5));
      const bot=S2.slice(0,q),top=S2.slice(-q);const P=d<SPLIT?R[k].train:R[k].test;P.top.push((av(top)-mk)*100);P.bot.push((av(bot)-mk)*100);P.ls.push((av(top)-av(bot))*100)}}
  const f=P=>({dates:P.top.length,top:stats(P.top),bottom:stats(P.bot),topMinusBottom:stats(P.ls)});
  const o={name,avgStocks:Math.round(ns.reduce((a,b)=>a+b,0)/ns.length)};for(const k of keys)o[k]={train:f(R[k].train),test:f(R[k].test)};return o}
const byTurnover=(U)=>{const s=[...U].sort((a,b)=>a.X.to[a.i]-b.X.to[b.i]);const q=Math.floor(s.length/5);return {lowVol:s.slice(0,q),highVol:s.slice(-q),lowHalf:s.slice(0,s.length>>1),highHalf:s.slice(s.length>>1)}};
const out={generated:new Date().toISOString(),horizonDays:H,split:SPLIT,start:START,firstRebal:REB[0],lastRebal:REB.at(-1),tests:{}};
// A. 1-month reversal, liquid universe, split by turnover half
out.tests.rev1m=xsec('पछिल्लो 20 दिनको प्रतिफल',(X,i)=>X.C[i]/X.C[i-20]-1,{split:{keys:['lowHalf','highHalf'],fn:byTurnover}});
// B. contrarian 6 and 12 month formation (no skip), broad universe, by turnover quintile
const volSplit={keys:['lowVol','highVol'],fn:byTurnover};
out.tests.contra6=xsec('पछिल्लो 6 महिनाको प्रतिफल (120 दिन)',(X,i)=>X.C[i]/X.C[i-120]-1,{uni:broad,split:volSplit});
out.tests.contra12=xsec('पछिल्लो 12 महिनाको प्रतिफल (240 दिन)',(X,i)=>X.C[i]/X.C[i-240]-1,{uni:broad,split:volSplit});
// C. 52-week high ratio, split by NEPSE index above/below its 200-day SMA
const L=fs.readFileSync(IDX,'utf8').trim().split('\n').slice(1).map(l=>l.split(',')).map(p=>({d:p[0],c:+p[4]})).filter(r=>r.c>0);
const IC=L.map(r=>r.c),I200=sma(IC,200);const regime={};L.forEach((r,i)=>{if(I200[i]!=null)regime[r.d]=IC[i]>I200[i]?'idxAbove':'idxBelow'});
const lastReg=d=>{if(regime[d])return regime[d];const ks=L.filter(r=>r.d<=d&&regime[r.d]);return ks.length?regime[ks.at(-1).d]:null};
out.tests.high52=xsec('मूल्य ÷ 52 हप्ताको उच्चतम (240 दिन)',(X,i)=>{let m=0;for(let k=i-239;k<=i;k++)m=Math.max(m,X.C[k]);return X.C[i]/m},
  {split:{keys:['from2017','idxAbove','idxBelow'],fn:(U,d)=>{const g=lastReg(d);return g?{[g]:U,from2017:U}:{}}}});
out.tests.high52.indexFirst=L[0].d;
// D. relative volume: today's turnover / average of the previous 250 sessions
const rv=(X,i)=>X.to250[i-1]>0?X.T[i]/X.to250[i-1]:null;
out.tests.relvol=xsec('आजको कारोबार रकम ÷ अघिल्लो 250 दिनको औसत',rv);
// same-day association (what the paper measures): same-day return of top vs bottom relative-volume quintile, every trading day
{const r={train:[],test:[]};for(const d of CAL){const U=[];for(const s in S){const X=S[s],i=X.idx[d];if(i==null||i<260||!(X.to[i]>=5e5))continue;const v=rv(X,i);if(v==null)continue;U.push({v,r:X.C[i]/X.C[i-1]-1})}
  if(U.length<30)continue;U.sort((a,b)=>a.v-b.v);const q=Math.floor(U.length/5);const m=g=>g.reduce((a,x)=>a+x.r,0)/g.length;(d<SPLIT?r.train:r.test).push((m(U.slice(-q))-m(U.slice(0,q)))*100)}
 out.tests.relvol.sameDayTopMinusBottom={train:stats(r.train),test:stats(r.test)}}
fs.writeFileSync(OUT,JSON.stringify(out,null,1));console.log('ok',REB.length);
