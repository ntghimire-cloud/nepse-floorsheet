// What did future RS leaders (top 10% by next-60-day return) look like BEFORE the move?
// Every 20 trading days, each liquid stock gets yes/no features; lift = P(future top10% | feature)/10%. Same for bottom 10%.
const fs=require('fs');const {loadAll}=require('../scripts/lib_scan.js');
const [dir,out]=process.argv.slice(2);const {groups}=loadAll(dir,null,Infinity);
const sma=(a,n)=>{const o=[];let s=0;a.forEach((x,i)=>{s+=x;if(i>=n)s-=a[i-n];o.push(i>=n-1?s/n:null)});return o};
const H=60,F={};const all=new Set();
for(const [sym,R] of Object.entries(groups)){const C=R.map(r=>r.c),V=R.map(r=>r.v);
 const m20=sma(C,20),m50=sma(C,50),m200=sma(C,200),s20=sma(C.map(x=>x*x),20),v20=sma(V,20),v60=sma(V,60),to=sma(R.map(r=>r.c*r.v),20);
 const bw=C.map((_,i)=>m20[i]?Math.sqrt(Math.max(s20[i]-m20[i]**2,0))*4/m20[i]:null);const m={};
 R.forEach((r,i)=>{all.add(r.ds);if(i<250||to[i]<5e5)return;
  const hi=Math.max(...C.slice(i-249,i+1)),lo=Math.min(...C.slice(i-249,i+1)),bwMin=Math.min(...bw.slice(i-119,i+1).filter(x=>x!=null));
  const r20=C[i]/C[i-20]-1,r120=C[i]/C[i-120]-1,r250=C[i]/C[i-250]-1,rng60=Math.max(...C.slice(i-59,i+1))/Math.min(...C.slice(i-59,i+1))-1;
  m[r.ds]={i,f:{
   'Bollinger squeeze (६ महिनाकै साँघुरो)':bw[i]<=bwMin*1.1,
   '52 हप्ते उच्चको 5% भित्र':C[i]>=hi*0.95,
   '52 हप्ते उच्चभन्दा 30%+ तल':C[i]<=hi*0.7,
   '52 हप्ते न्यूनको 10% भित्र':C[i]<=lo*1.1,
   '200 MA माथि':C[i]>m200[i],
   '200 MA उक्लँदो':m200[i]>m200[i-20],
   '50 MA > 200 MA':m50[i]>m200[i],
   '3 महिना साँघुरो दायरा (<15%)':rng60<0.15,
   'Volume सुकेको (20d < 60d×0.7)':v20[i]<v60[i]*0.7,
   'Volume बढ्दो (20d > 60d×1.5)':v20[i]>v60[i]*1.5,
   '1 महिनामा +10%+':r20>0.1,'1 महिनामा −10%+':r20<-0.1,
   '6 महिनामा +30%+':r120>0.3,'6 महिनामा −20%+':r120<-0.2,
   '1 वर्षमा −30%+':r250<-0.3,
   'सानो कारोबार (20d Rs 5–20 लाख)':to[i]<2e6}}});
 F[sym]={m,C}}
const D=[...all].sort();const T={};
for(let k=260;k+1+H<D.length;k+=20){const d=D[k];if(d<'2018-01-01')continue;
 const rows=Object.entries(F).map(([s,o])=>{const x=o.m[d];if(!x)return null;const a=o.C[x.i+1],b=o.C[x.i+1+H];return a&&b?{f:x.f,r:b/a-1}:null}).filter(Boolean);
 if(rows.length<30)continue;const sr=rows.map(x=>x.r).sort((a,b)=>a-b),q9=sr[Math.floor(sr.length*0.9)],q1=sr[Math.floor(sr.length*0.1)];
 const p=d<'2024-01-01'?'train':'test';
 for(const x of rows)for(const [n,v] of Object.entries(x.f)){if(!v)continue;const t=((T[n]??={})[p]??={n:0,top:0,bot:0});t.n++;if(x.r>=q9)t.top++;if(x.r<=q1)t.bot++}}
const res=Object.entries(T).map(([n,o])=>({n,tr:o.train&&{n:o.train.n,top:+(o.train.top/o.train.n*10).toFixed(2),bot:+(o.train.bot/o.train.n*10).toFixed(2)},te:o.test&&{n:o.test.n,top:+(o.test.top/o.test.n*10).toFixed(2),bot:+(o.test.bot/o.test.n*10).toFixed(2)}}));
fs.writeFileSync(out,JSON.stringify(res,null,1));
for(const r of res)console.log(r.n.padEnd(36),'train top×',r.tr?.top,'bot×',r.tr?.bot,'| test top×',r.te?.top,'bot×',r.te?.bot,'n',r.tr?.n,r.te?.n)
