// Minervini NEPSE संस्करण backtest. Every 5th floorsheet day (2025-01 →), liquid stocks (20d turnover ≥ Rs 5 lakh).
// Buy next day's close. Excess vs equal-weight liquid universe. Also trade sim: 10% close stop, max 60 days, costs 0.37%/side + 5% CGT.
const fs=require('fs'),path=require('path');const {loadAll}=require('../scripts/lib_scan.js');
const [SUM,CW]=process.argv.slice(2);
const files=fs.readdirSync(SUM).filter(f=>f.endsWith('_brokers.csv')).sort();const DATES=files.map(f=>f.slice(0,10));
const F={};files.forEach((f,di)=>{const L=fs.readFileSync(path.join(SUM,f),'utf8').split('\n');const h=L[0].split(',');
 const ib=h.indexOf('broker_id'),is=h.indexOf('stock_symbol'),iq=h.indexOf('buy_qty'),isq=h.indexOf('sell_qty');
 for(let k=1;k<L.length;k++){const p=L[k].split(',');if(p.length<h.length)continue;const off=p.length-h.length;
  ((F[p[is+off]]??={})[di]??=new Map()).set(p[ib],[+p[iq+off],+p[isq+off]])}});
const {groups}=loadAll(CW,null,Infinity);
const sma=(a,n)=>{const o=new Array(a.length).fill(null);let s=0;for(let i=0;i<a.length;i++){s+=a[i];if(i>=n)s-=a[i-n];if(i>=n-1)o[i]=s/n}return o};
const PX={};for(const [s,R] of Object.entries(groups)){const C=R.map(r=>r.c),V=R.map(r=>r.v||0);const to=sma(R.map(r=>r.c*(r.v||0)),20);const m={};R.forEach((r,i)=>m[r.ds]=i);
 PX[s]={R,C,V,H:R.map(r=>r.h),L:R.map(r=>r.l),m,to,m50:sma(C,50),m150:sma(C,150),m200:sma(C,200),v10:sma(V,10),v50:sma(V,50)}}
function agg(sym,a,b){const W=new Map();let tot=0,n=0;for(let d=a;d<=b;d++){const M=F[sym]?.[d];if(!M)continue;n++;for(const [id,[bq,sq]] of M){const x=W.get(id)||[0,0];x[0]+=bq;x[1]+=sq;W.set(id,x);tot+=bq}}return {W,tot,n}}
function conc(W,tot){const net=[...W].map(([,[b,s]])=>b-s);const nb=net.filter(z=>z>0).sort((a,b)=>b-a),ns=net.filter(z=>z<0).sort((a,b)=>a-b);
 return (nb.slice(0,5).reduce((a,z)=>a+z,0)+ns.slice(0,5).reduce((a,z)=>a+z,0))/tot*100}
function persistP(sym,t){const days=[];for(let d=Math.max(0,t-9);d<=t;d++){const M=F[sym]?.[d];if(!M)continue;days.push([...M].map(([id,[b,s]])=>[id,b-s]).filter(z=>z[1]>0).sort((a,b)=>b[1]-a[1]).slice(0,5).map(z=>z[0]))}
 if(days.length<5)return false;const c={};days.forEach(d=>d.forEach(id=>c[id]=(c[id]||0)+1));const b=Math.max(0,...Object.values(c));
 const x=agg(sym,t-4,t);if(!x.tot)return false;const net=[...x.W].map(([,[b,s]])=>b-s).filter(z=>z>0).sort((a,b)=>b-a);return b/days.length>=0.7&&net.slice(0,5).reduce((a,z)=>a+z,0)/x.tot*100>=30}
const rng=(P,a,b)=>{let h=-Infinity,l=Infinity;for(let j=a;j<=b;j++){h=Math.max(h,P.H[j]);l=Math.min(l,P.L[j])}return (h-l)/h};
const OBS=[];
for(let t=19;t<DATES.length;t+=5){const d=DATES[t];const day=[];
 for(const sym of Object.keys(F)){const P=PX[sym];const i=P?.m[d];if(i==null||i<260||!(P.to[i]>=5e5))continue;
  const C=P.C,c=C[i];let hi=-Infinity,lo=Infinity,loI=i;for(let j=i-249;j<=i;j++){if(C[j]>hi)hi=C[j];if(C[j]<lo){lo=C[j];loI=j}}
  let pv=0,vv=0;for(let j=loI;j<=i;j++){pv+=(P.H[j]+P.L[j]+C[j])/3*P.V[j];vv+=P.V[j]}const avwap=vv?pv/vv:c;
  const TT=c>P.m150[i]&&c>P.m200[i]&&P.m150[i]>P.m200[i]&&P.m200[i]>P.m200[i-20]&&P.m50[i]>P.m150[i]&&c>=1.3*lo&&c>=0.75*hi;
  const r1=rng(P,i-59,i-40),r2=rng(P,i-39,i-20),r3=rng(P,i-19,i);
  const VCP=r1>r2&&r2>r3&&r3<0.12&&P.v10[i]<0.7*P.v50[i];
  const TIGHT=r3<0.10&&r3<0.6*rng(P,i-59,i);// ढिलो संस्करण
  const a5=agg(sym,t-4,t),a20=agg(sym,t-19,t);if(a20.n<15||!a5.tot)continue;
  const r20=c/C[i-20]-1;const ACC=persistP(sym,t)&&Math.abs(r20)<0.05;const ACC2=conc(a20.W,a20.tot)>15&&Math.abs(r20)<0.05;
  const DIST=conc(a5.W,a5.tot)<-20;const BELOW=c<avwap;
  // trade sim: entry next close, 10% close stop, max 60 days
  if(i+61>=C.length)continue;const e=C[i+1];let ex=C[i+61],hold=60,stopped=false;for(let k=1;k<=60;k++){if(C[i+1+k]<=e*0.9){ex=C[i+1+k];hold=k;stopped=true;break}}
  day.push({d,sym,rs:C[i]/C[i-126]-1,TT,VCP,TIGHT,ACC,ACC2,DIST,BELOW,f60:C[i+61]/e-1,f20:C[i+21]/e-1,tr:ex/e-1,stopped,hold})}
 day.sort((a,b)=>a.rs-b.rs);day.forEach((o,k)=>o.RS=k/(day.length-1)>=0.7);
 const m60=day.reduce((s,o)=>s+o.f60,0)/day.length,m20=day.reduce((s,o)=>s+o.f20,0)/day.length;day.forEach(o=>{o.x60=o.f60-m60;o.x20=o.f20-m20;o.m60=m60});OBS.push(...day)}
const SIDE=0.0037,CGT=0.05,net=g=>{const x=(1+g)*(1-SIDE)/(1+SIDE)-1;return x>0?x*(1-CGT):x};
const C_={
 'बजार (सबै तरल शेयर)':o=>true,
 'TT (Trend Template)':o=>o.TT,
 'TT + RS≥70':o=>o.TT&&o.RS,
 'TT + RS + VCP':o=>o.TT&&o.RS&&o.VCP,
 'TT + RS + साँघुरो (ढिलो)':o=>o.TT&&o.RS&&o.TIGHT,
 'शान्त सञ्चय एक्लै':o=>o.ACC,
 'शान्त सञ्चय (20d conc) एक्लै':o=>o.ACC2,
 'TT + शान्त सञ्चय':o=>o.TT&&(o.ACC||o.ACC2),
 'TT + RS + शान्त सञ्चय':o=>o.TT&&o.RS&&(o.ACC||o.ACC2),
 'TT + साँघुरो + शान्त सञ्चय':o=>o.TT&&(o.TIGHT||o.VCP)&&(o.ACC||o.ACC2),
 'पूरा: TT+सञ्चय, बिक्री/AVWAP तल छैन':o=>o.TT&&(o.ACC||o.ACC2)&&!o.DIST&&!o.BELOW,
 'सञ्चय, बिक्री/AVWAP तल छैन':o=>(o.ACC||o.ACC2)&&!o.DIST&&!o.BELOW};
function sc(fn,yr){const S=OBS.filter(o=>o.d.startsWith(yr)&&fn(o));if(!S.length)return {n:0};const byD={};S.forEach(o=>(byD[o.d]??=[]).push(o.x60));
 const D=Object.values(byD).map(a=>a.reduce((p,v)=>p+v,0)/a.length);const mu=D.reduce((p,v)=>p+v,0)/D.length;
 const ks=Object.keys(byD).sort(),dd=ks.map(x=>byD[x].reduce((p,v)=>p+v,0)/byD[x].length-mu);let lr=dd.reduce((p,v)=>p+v*v,0)/dd.length;for(let l=1;l<=11&&l<dd.length;l++){let c=0;for(let j=l;j<dd.length;j++)c+=dd[j]*dd[j-l];lr+=2*(1-l/12)*c/dd.length}const tA=mu/Math.sqrt(Math.max(lr,1e-12)/dd.length);// Newey-West, lag 11
 const avg=f=>S.reduce((p,o)=>p+f(o),0)/S.length*100;
 return {n:S.length,दिन:D.length,x60:+(mu*100).toFixed(2),t:+tA.toFixed(1),x20:+avg(o=>o.x20).toFixed(2),trade_net:+avg(o=>net(o.tr)).toFixed(2),mkt_net:+avg(o=>net(o.m60)).toFixed(2),win:Math.round(S.filter(o=>net(o.tr)>0).length/S.length*100),stop:Math.round(S.filter(o=>o.stopped).length/S.length*100)}}
console.log('days',DATES[0],'→',DATES.at(-1),'obs',OBS.length,'(अन्तिम सङ्केत मिति',OBS.at(-1)?.d,')');
const out=[];for(const [k,fn] of Object.entries(C_)){const r={k,y25:sc(fn,'2025'),y26:sc(fn,'2026')};out.push(r);console.log(k.padEnd(36),'2025',JSON.stringify(r.y25),'\n'.padEnd(38),'2026',JSON.stringify(r.y26))}
fs.writeFileSync(process.argv[4]||'research/minervini_nepse_result.json',JSON.stringify(out,null,1));
