// "Seven minimum technical criteria" for short/medium-term trades — trade-level backtest with Hold / Sell rules.
// Entry: all criteria true (or ≥N), buy next day's close. One open position per stock. Costs 0.37%/side + CGT 5% (7.5%→ use 5%).
// Excess = trade return − equal-weight liquid market return over the same days. Periods by entry date: 2018–23 train, 2024–26 test.
// Criteria (C5 broker is tested separately in research/seven_tech_broker.js because floorsheet history starts 2025):
// C1 liquidity: 20-day avg turnover ≥ Rs 20 lakh      C2 trend: EMA20 rising over 5 days AND close > SMA200
// C3 within 10% of 52-week high                        C4 not stretched: 1-month < +10% AND 6-month < +30%
// C6 calm: BB20 width ≤ 1.25× its 120-day low OR 60-day range < 20%      C7 market: equal-weight market index > its 200-day average
const fs=require('fs');const {loadAll}=require('../scripts/lib_scan.js');const [dir,out,ARCH]=process.argv.slice(2);const {groups}=loadAll(dir,null,Infinity);
const sma=(a,n)=>{const o=new Array(a.length).fill(null);let s=0;for(let i=0;i<a.length;i++){s+=a[i];if(i>=n)s-=a[i-n];if(i>=n-1)o[i]=s/n}return o};
const ema=(a,n)=>{const k=2/(n+1),o=[];let e=a[0];a.forEach((x,i)=>{e=i?x*k+e*(1-k):x;o.push(e)});return o};
const rmax=(a,n,i)=>{let m=-Infinity;for(let j=Math.max(0,i-n+1);j<=i;j++)if(a[j]>m)m=a[j];return m},rmin=(a,n,i)=>{let m=Infinity;for(let j=Math.max(0,i-n+1);j<=i;j++)if(a[j]!=null&&a[j]<m)m=a[j];return m};
// equal-weight liquid market: daily mean return → index
const dayRet={};for(const R of Object.values(groups)){const to=sma(R.map(r=>r.c*r.v),20);for(let i=1;i<R.length;i++){if(!(to[i-1]>=5e5))continue;const r=R[i].c/R[i-1].c-1;if(Math.abs(r)>0.2)continue;const o=(dayRet[R[i].ds]??=[0,0]);o[0]+=r;o[1]++}}
const MD=Object.keys(dayRet).sort();const MI={};let lv=1;const mIdx=[];for(const d of MD){const o=dayRet[d];if(o[1]>=20)lv*=1+o[0]/o[1];MI[d]=lv;mIdx.push(lv)}
const m200=sma(mIdx,200);const MUP={};MD.forEach((d,i)=>MUP[d]=m200[i]!=null&&mIdx[i]>m200[i]);
// C5 (optional, needs the public floorsheet archive Summary dir): last-5-floorsheet-day top-5 net selling < 20% of volume
const CONC={};if(ARCH){const path=require('path');const F=fs.readdirSync(ARCH).filter(f=>f.endsWith('_brokers.csv')).sort();const day=[];
 for(const f of F){const L=fs.readFileSync(path.join(ARCH,f),'utf8').split('\n');const h=L[0].split(',');const M={};
  for(let k=1;k<L.length;k++){const p=L[k].split(',');if(p.length<h.length)continue;const o=p.length-h.length;const sym=p[h.indexOf('stock_symbol')+o],id=p[h.indexOf('broker_id')],b=+p[h.indexOf('buy_qty')+o],q=+p[h.indexOf('sell_qty')+o];((M[sym]??={})[id]??=[0,0]);M[sym][id][0]+=b;M[sym][id][1]+=q}
  day.push([f.slice(0,10),M])}
 for(let t=4;t<day.length;t++){const W={};for(let d=t-4;d<=t;d++)for(const [sym,B] of Object.entries(day[d][1]))for(const [id,[b,q]] of Object.entries(B)){const x=((W[sym]??={})[id]??=[0,0]);x[0]+=b;x[1]+=q}
  for(const [sym,B] of Object.entries(W)){let tot=0;const n=[];for(const [id,[b,q]] of Object.entries(B)){tot+=b;n.push(b-q)}n.sort((a,b)=>b-a);const tb=n.slice(0,5).filter(x=>x>0).reduce((a,x)=>a+x,0),ts=-n.slice(-5).filter(x=>x<0).reduce((a,x)=>a+x,0);
   (CONC[sym]??={})[day[t][0]]=tot?(tb-ts)/tot*100:0}}}
const SIDE=0.0037,net=g=>{const x=(1+g)*(1-SIDE)/(1+SIDE)-1;return x>0?x*0.95:x};
const EXITS={
 'X0 20 दिन होल्ड':(c,i,e)=>i-e>=20,
 'X1 60 दिन होल्ड':(c,i,e)=>i-e>=60,
 'X2 C2 टुटे (EMA20 झर्दो वा 200MA तल)':(c,i,e)=>!c.c2[i],
 'X3 50MA तल बन्द':(c,i,e)=>c.C[i]<c.s50[i],
 'X4 C2 वा C7 टुटे, वा −20% stop, वा 120 दिन':(c,i,e,px)=>!c.c2[i]||!MUP[c.R[i].ds]||c.C[i]<=px*0.8||i-e>=120,
 'X5 200MA तल वा −20% stop':(c,i,e,px)=>c.C[i]<c.s200[i]||c.C[i]<=px*0.8};
const T={};const add=(k,per,o)=>((T[k]??={})[per]??=[]).push(o);
for(const [sym,R] of Object.entries(groups)){if(R.length<300)continue;
 const C=R.map(r=>r.c),to=sma(R.map(r=>r.c*r.v),20),e20=ema(C,20),s50=sma(C,50),s200=sma(C,200),m20=sma(C,20),q20=sma(C.map(x=>x*x),20);
 const bw=C.map((x,i)=>m20[i]?4*Math.sqrt(Math.max(q20[i]-m20[i]**2,0))/m20[i]:null);
 const c={R,C,s50,s200,c2:C.map((x,i)=>i>=200&&e20[i]>e20[i-5]&&x>s200[i])};
 const crit=i=>[...(ARCH?[process.env.NOC5?true:(CONC[sym]?.[R[i].ds]!=null&&CONC[sym][R[i].ds]>-20)]:[]),to[i]>=2e6,c.c2[i],C[i]>=0.9*rmax(C,250,i),C[i]/C[i-20]-1<0.10&&C[i]/C[i-120]-1<0.30,(bw[i]<=1.25*rmin(bw,120,i))||rmax(C,60,i)/rmin(C,60,i)-1<0.20,!!MUP[R[i].ds]];
 const NC=ARCH?7:6;for(const need of [NC,NC-1]){for(const [xn,xf] of Object.entries(EXITS)){let i=260;
  while(i<R.length-2){if(R[i].ds<(ARCH?'2025-01-08':'2018-01-01')){i++;continue}const k=crit(i);const n=k.filter(Boolean).length;
   if(!(need===NC?n===NC:(n>=NC-1&&k[ARCH?1:0]&&(!ARCH||k[0])))){i++;continue}
   const e=i+1,px=C[e];let j=e+1;while(j<R.length-1&&!xf(c,j,e,px))j++;const x=Math.min(j+1,R.length-1);// sell next day's close
   const g=C[x]/px-1,mk=MI[R[x].ds]/MI[R[e].ds]-1;add(`${need===NC?'सबै '+NC:(NC-1)+'+ (C1'+(ARCH?'+C5':'')+' अनिवार्य)'} · ${xn}`,ARCH?(R[i].ds<'2026-01-01'?'train':'test'):(R[i].ds<'2024-01-01'?'train':'test'),{g,ex:g-mk,nx:net(g)-net(mk),d:x-e,dt:R[i].ds});i=x+1}}}}
const st=a=>{if(!a?.length)return null;const ex=a.map(o=>o.ex),m=ex.reduce((p,v)=>p+v,0)/a.length,sd=Math.sqrt(ex.reduce((p,v)=>p+(v-m)**2,0)/(a.length-1));
 return {n:a.length,ret:+(a.reduce((p,o)=>p+o.g,0)/a.length*100).toFixed(1),ex:+(m*100).toFixed(2),t:+(m/(sd/Math.sqrt(a.length))).toFixed(2),netEx:+(a.reduce((p,o)=>p+o.nx,0)/a.length*100).toFixed(2),win:Math.round(a.filter(o=>o.nx>0).length/a.length*100),days:Math.round(a.reduce((p,o)=>p+o.d,0)/a.length)}};
const res=Object.entries(T).map(([k,v])=>({rule:k,train:st(v.train),test:st(v.test)}));fs.writeFileSync(out,JSON.stringify(res,null,1));
for(const r of res)console.log(r.rule.padEnd(58),'18-23',JSON.stringify(r.train),'| 24-26',JSON.stringify(r.test));
