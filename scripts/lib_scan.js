// Shared scan logic (indicators, scoring, data loading). Used by scan_daily.js and backtest_components.js.
const DEF = {emaS:20, maM:50, maL:200, rsiN:14, rsiLo:30, rsiHi:70, volMult:1.5, brkN:20, atrMult:2, minVol:2000, buyAt:5, sellAt:-3};

function sma(a,n){const o=new Array(a.length).fill(null);let s=0;for(let i=0;i<a.length;i++){s+=a[i];if(i>=n)s-=a[i-n];if(i>=n-1)o[i]=s/n}return o}
function ema(a,n){const o=new Array(a.length).fill(null);if(a.length<n)return o;let s=0;for(let i=0;i<n;i++)s+=a[i];let e=s/n;o[n-1]=e;const k=2/(n+1);for(let i=n;i<a.length;i++){e=a[i]*k+e*(1-k);o[i]=e}return o}
function emaN(a,n){const st=a.findIndex(x=>x!=null);const o=new Array(a.length).fill(null);if(st<0)return o;const sub=ema(a.slice(st),n);for(let i=0;i<sub.length;i++)o[st+i]=sub[i];return o}
function rsi(c,n){const o=new Array(c.length).fill(null);if(c.length<=n)return o;let g=0,l=0;for(let i=1;i<=n;i++){const d=c[i]-c[i-1];if(d>0)g+=d;else l-=d}g/=n;l/=n;o[n]=l===0?100:100-100/(1+g/l);for(let i=n+1;i<c.length;i++){const d=c[i]-c[i-1];g=(g*(n-1)+(d>0?d:0))/n;l=(l*(n-1)+(d<0?-d:0))/n;o[i]=l===0?100:100-100/(1+g/l)}return o}
function atr(h,l,c,n){const tr=c.map((x,i)=>i===0?h[i]-l[i]:Math.max(h[i]-l[i],Math.abs(h[i]-c[i-1]),Math.abs(l[i]-c[i-1])));const o=new Array(c.length).fill(null);if(c.length<n)return o;let s=0;for(let i=0;i<n;i++)s+=tr[i];let a=s/n;o[n-1]=a;for(let i=n;i<c.length;i++){a=(a*(n-1)+tr[i])/n;o[i]=a}return o}
// SuperTrend (chukul "Trend Predictor" जस्तै): (H+L)/2 ± m×ATR(Wilder n). research/supertrend_test.js (2026-12-06)
function superTrend(H,L,C,n=10,m=3){const N=C.length,tr=C.map((x,i)=>i?Math.max(H[i]-L[i],Math.abs(H[i]-C[i-1]),Math.abs(L[i]-C[i-1])):H[i]-L[i]);
  const line=new Array(N).fill(null),bull=new Array(N).fill(null);let a=0,at=null,up=null,dn=null,st=true;
  for(let i=0;i<N;i++){if(i<n){a+=tr[i];if(i===n-1)at=a/n;continue}at=(at*(n-1)+tr[i])/n;const hl=(H[i]+L[i])/2;
    up=up==null||C[i-1]<up?hl-m*at:Math.max(hl-m*at,up);dn=dn==null||C[i-1]>dn?hl+m*at:Math.min(hl+m*at,dn);
    if(st&&C[i]<up)st=false;else if(!st&&C[i]>dn)st=true;bull[i]=st;line[i]=st?up:dn}
  return {line,bull}}
function stdev(a,n){const o=new Array(a.length).fill(null);for(let i=n-1;i<a.length;i++){let m=0;for(let j=i-n+1;j<=i;j++)m+=a[j];m/=n;let v=0;for(let j=i-n+1;j<=i;j++)v+=(a[j]-m)**2;o[i]=Math.sqrt(v/n)}return o}
const maxOf=(a,f,t)=>{let m=-Infinity;for(let i=f;i<=t;i++)if(a[i]!=null&&a[i]>m)m=a[i];return m};
const minOf=(a,f,t)=>{let m=Infinity;for(let i=f;i<=t;i++)if(a[i]!=null&&a[i]<m)m=a[i];return m};

function breadth(groups,cfg){
  let up=0,tot=0;for(const s in groups){const c=groups[s].map(r=>r.c);if(c.length<cfg.maM)continue;const m=sma(c,cfg.maM);tot++;if(c[c.length-1]>m[c.length-1])up++}
  if(tot<20)return null;const p=up/tot;
  return {breadth:p,weak:p<0.4,strong:p>=0.55,txt:(p>=0.55?'बलियो':p<0.4?'कमजोर':'मिश्रित')+' — '+Math.round(p*100)+'% कम्पनी '+cfg.maM+' MA माथि ('+tot+' मध्ये '+up+')'};
}
function analyze(sym,rows,cfg,mkt){
  const n=rows.length;const need=Math.max(cfg.maM,35)+5;
  if(n<need)return {sym,err:'कम्तीमा '+need+' दिनको डाटा चाहिन्छ ('+n+' मात्र)',n};
  const C=rows.map(r=>r.c),H=rows.map(r=>r.h),L=rows.map(r=>r.l),V=rows.map(r=>isNaN(r.v)?0:r.v);const hasV=rows.some(r=>r.v>0);
  const eS=ema(C,cfg.emaS),mM=sma(C,cfg.maM),mL=sma(C,cfg.maL),R=rsi(C,cfg.rsiN);
  const e12=ema(C,12),e26=ema(C,26);const M=C.map((x,i)=>e12[i]!=null&&e26[i]!=null?e12[i]-e26[i]:null);const S=emaN(M,9);
  const A=atr(H,L,C,14);const vA=sma(V,20);
  const ob=[0];for(let i=1;i<n;i++)ob.push(ob[i-1]+(C[i]>C[i-1]?V[i]:C[i]<C[i-1]?-V[i]:0));const obA=sma(ob,20);
  const sd=stdev(C,20),bm=sma(C,20);const bw=C.map((x,i)=>sd[i]!=null?4*sd[i]/bm[i]:null);
  const i=n-1,p=i-1,c=C[i];const R_=[];let sc=0;const add=(pts,t,k)=>{sc+=pts;R_.push({pts,t,k})};
  const volR=hasV&&vA[p]>0?V[i]/vA[p]:null;
  const chg=(c/C[p]-1)*100;
  if(mL[i]!=null){c>mL[i]?add(2,'मूल्य '+cfg.maL+' MA माथि — लामो अपट्रेन्ड','ma200'):add(-2,'मूल्य '+cfg.maL+' MA तल — लामो डाउनट्रेन्ड','ma200');
    // 50/200 MA, RSI divergence, price-volume र 20 दिने support को अङ्क हटाइयो (2026-12-11 समीक्षा: backtest मा उल्टो वा प्रमाण नभएको) — जानकारी मात्र
    mM[i]>mL[i]?add(0,cfg.maM+' MA, '+cfg.maL+' MA माथि (अङ्क छैन)','ma50_200'):add(0,cfg.maM+' MA, '+cfg.maL+' MA तल (अङ्क छैन)','ma50_200');
    for(let k=i;k>i-5&&k>0;k--){if(mM[k-1]!=null&&mL[k-1]!=null){if(mM[k]>mL[k]&&mM[k-1]<=mL[k-1])add(1,'हालै Golden Cross','cross');if(mM[k]<mL[k]&&mM[k-1]>=mL[k-1])add(-1,'हालै Death Cross','cross')}}
  } else { c>mM[i]?add(1,'मूल्य '+cfg.maM+' MA माथि ('+cfg.maL+' MA को डाटा पुगेन)','ma200'):add(-1,'मूल्य '+cfg.maM+' MA तल ('+cfg.maL+' MA को डाटा पुगेन)','ma200') }
  c>eS[i]?add(1,'मूल्य '+cfg.emaS+' EMA माथि','ema20'):add(-1,'मूल्य '+cfg.emaS+' EMA तल','ema20');
  eS[i]>eS[i-5]?add(1,cfg.emaS+' EMA उक्लँदै','ema20_slope'):add(-1,cfg.emaS+' EMA ओर्लँदै','ema20_slope');
  // MACD हटाइयो (2026-11-26 walk-forward: NEPSE मा bullish crossover पछि बजारभन्दा कमजोर, train र test दुवैमा)
  const r=R[i];
  if(r>cfg.rsiHi)add(-1,'RSI '+r.toFixed(0)+' — overbought, नयाँ खरिदमा जोखिम','rsi');
  else if(r>=50)add(1,'RSI '+r.toFixed(0)+' — सकारात्मक गति','rsi');
  else if(r<cfg.rsiLo)add(0,'RSI '+r.toFixed(0)+' — oversold (उल्टिने पुष्टि पर्खनुहोस्)','rsi');
  else if(r<40)add(-1,'RSI '+r.toFixed(0)+' — कमजोर गति','rsi');
  const lb=20;const rMax=maxOf(R,i-lb,p),rMin=minOf(R,i-lb,p);
  if(c>=maxOf(C,i-lb,p)&&r<rMax-5)add(0,'Bearish divergence: मूल्य नयाँ उच्चमा, RSI पछि परेको (अङ्क छैन)','div');
  if(c<=minOf(C,i-lb,p)&&r>rMin+5)add(0,'Bullish divergence: मूल्य नयाँ न्यूनमा, RSI माथि (NEPSE मा उल्टो सङ्केत; अङ्क छैन)','div');
  const res=maxOf(H,i-cfg.brkN,p),sup=minOf(L,i-cfg.brkN,p);
  let brk=false;
  // 20 दिने breakout को अङ्क हटाइयो (walk-forward: volume breakout पछि बजारभन्दा कमजोर); जानकारीका लागि मात्र देखाइन्छ
  if(c>res){add(0,cfg.brkN+' दिने resistance '+res.toFixed(1)+' तोड्यो (अङ्क छैन)','brk');brk=true}
  if(c<sup)add(0,cfg.brkN+' दिने support '+sup.toFixed(1)+' तल झर्यो (अङ्क छैन)','sup');
  if(volR!=null){
    if(!brk&&chg>0&&volR>=cfg.volMult)add(0,'मूल्य बढ्दा volume '+volR.toFixed(1)+'× औसत (अङ्क छैन)','volp');
    if(chg<0&&volR>=cfg.volMult)add(0,'मूल्य घट्दा volume '+volR.toFixed(1)+'× औसत — बिक्री दबाब (अङ्क छैन)','volp');
    ob[i]>obA[i]?add(1,'OBV आफ्नो औसत माथि — पैसा भित्रिँदै','obv'):add(-1,'OBV आफ्नो औसत तल — पैसा बाहिरिँदै','obv');
  }
  // SuperTrend: रातो अवस्था train/test दुवैमा बजारभन्दा कमजोर (−1); नीलो flip खरिद सङ्केत होइन (backtest नकारात्मक) → 0
  const ST=superTrend(H,L,C,10,3);let stFrom=i;while(stFrom>0&&ST.bull[stFrom-1]===ST.bull[i])stFrom--;
  if(ST.bull[i]!=null){ST.bull[i]?add(0,'SuperTrend (10,3) नीलो — रेखा '+ST.line[i].toFixed(1)+', '+rows[stFrom].ds+' देखि (अङ्क छैन)','st'):add(-1,'SuperTrend (10,3) रातो — रेखा '+ST.line[i].toFixed(1)+', '+rows[stFrom].ds+' देखि प्रवृत्ति कमजोर','st')}
  const bwWin=bw.slice(Math.max(0,i-120),i+1).filter(x=>x!=null);if(bwWin.length>40){const s=[...bwWin].sort((a,b)=>a-b);if(bw[i]<=s[Math.floor(s.length*0.1)])add(0,'Bollinger squeeze — ठूलो चाल आउन सक्छ','squeeze')}
  const avgV=hasV?vA[i]:null;const illiq=avgV!=null&&avgV<cfg.minVol;
  if(illiq)add(-1,'औसत कारोबार '+Math.round(avgV)+' कित्ता मात्र — सूचक कम भरपर्दो','illiq');
  let sig=sc>=cfg.buyAt?'buy':sc>=3?'watch':sc<=cfg.sellAt?'sell':'hold';
  if(sig==='buy'&&mkt&&mkt.weak){sig='watch';R_.push({pts:0,t:'बजार कमजोर भएकाले "उच्च अङ्क" बाट "निगरानी" मा झारियो',k:'market'})}
  if(sig==='buy'&&illiq)sig='watch';
  const stop=Math.max(c-cfg.atrMult*A[i],0);
  const hi52=maxOf(H,Math.max(0,i-251),i),lo52=minOf(L,Math.max(0,i-251),i);const rt=k=>i-k>=0?(c/C[i-k]-1)*100:null;
  const m={ema20:eS[i],ma50:mM[i],ma200:mL[i],macd:M[i],macdSig:S[i],atr:A[i],avgVol20:vA[i],obv:ob[i],obvAvg:obA[i],bbw:bw[i],hi52,lo52,st:ST.line[i],stBull:ST.bull[i]==null?null:ST.bull[i]?1:0,r1:chg,r5:rt(5),r20:rt(20),r60:rt(60),r120:rt(120),vol:V[i]};
  return {sym,n,c,chg,sc,sig,rsi:r,volR,stop,risk:(c-stop)/c*100,sup,res,illiq,reasons:R_,date:rows[i].ds,m};
}


function loadAll(dir,extraBase,keep=300){
  const fs=require('fs'),path=require('path');
const groups={};let latest='';
const extra={};
if(extraBase){
  const zlib=require('zlib');const base=extraBase;
  const rd=f=>{const L=zlib.gunzipSync(fs.readFileSync(f)).toString().trim().split(/\r?\n/);const H=L[0].split(',');return L.slice(1).map(l=>{const p=l.split(',');const o={};H.forEach((k,j)=>o[k]=p[j]);return o})};
  // 1) official day prices (data/prices_full, from NEPSE) for the last 10 saved days
  const fdir=path.join(base,'prices_full');const done=new Set();
  const fdates=fs.existsSync(fdir)?fs.readdirSync(fdir).filter(x=>x.endsWith('.csv.gz')).map(x=>x.slice(0,10)).sort().slice(-10):[];
  for(const ds of fdates){done.add(ds);
    for(const r of rd(path.join(fdir,ds+'.csv.gz'))){const c=+r.closePrice,pc=+r.previousDayClosePrice;if(!(c>0))continue;
      (extra[r.symbol]??=[]).push({ds,o:+r.openPrice||c,h:Math.max(+r.highPrice||c,c),l:Math.min(+r.lowPrice||c,c),c,v:+r.totalTradedQuantity||0,pc:pc>0?(c/pc-1)*100:NaN})}}
  // 2) otherwise close/% change from data/prices + open/high/low/volume from that day's floorsheet
  const pdir=path.join(base,'prices');
  const dates=fs.existsSync(pdir)?fs.readdirSync(pdir).filter(x=>x.endsWith('.csv.gz')).map(x=>x.slice(0,10)).sort().slice(-10).filter(d=>!done.has(d)):[];
  for(const ds of dates){
    const ff=path.join(base,'floorsheet',ds+'.csv.gz');if(!fs.existsSync(ff))continue;
    const fs_={};
    for(const t of rd(ff).sort((a,b)=>a.tradeTime<b.tradeTime?-1:1)){const q=+t.contractQuantity,r=+t.contractRate;if(!(r>0))continue;const a=fs_[t.stockSymbol]??={o:r,h:r,l:r,v:0};a.h=Math.max(a.h,r);a.l=Math.min(a.l,r);a.v+=q}
    for(const pr of rd(path.join(pdir,ds+'.csv.gz'))){const c=+(pr.closePrice||pr.lastTradedPrice);const a=fs_[pr.symbol];if(!(c>0)||!a)continue;
      (extra[pr.symbol]??=[]).push({ds,o:a.o,h:Math.max(a.h,c),l:Math.min(a.l,c),c,v:a.v,pc:parseFloat(pr.percentageChange)})}
  }
}
for(const f of fs.readdirSync(dir).filter(x=>x.endsWith('.csv'))){
  const sym=f.slice(0,-4);
  if(/(BD|D)\d{2,}$/.test(sym)||/D\d{4}/.test(sym))continue;
  const L=fs.readFileSync(path.join(dir,f),'utf8').trim().split(/\r?\n/);const H=L[0].split(',');const ix=k=>H.indexOf(k);
  let rows=[];for(const l of L.slice(1)){const p=l.split(',');const r={ds:p[ix('published_date')],o:+p[ix('open')],h:+p[ix('high')],l:+p[ix('low')],c:+p[ix('close')],v:+p[ix('traded_quantity')]||0,pc:parseFloat(p[ix('per_change')])};if(r.c>0)rows.push(r)}
  if(extra[sym]){const last=rows.length?rows[rows.length-1].ds:'';for(const e of extra[sym].sort((x,y)=>x.ds<y.ds?-1:1))if(e.ds>(rows.length?rows[rows.length-1].ds:last))rows.push(e)}
  if(rows.length<60)continue;
  let f_=1;const fac=new Array(rows.length).fill(1);
  for(let i=rows.length-1;i>0;i--){fac[i]=f_;const pc=rows[i].pc;if(!isFinite(pc)||pc<=-100)continue;const prev=rows[i-1].c;
    if(Math.abs(rows[i].c/prev-1-pc/100)>0.03){const k=rows[i].c/(1+pc/100)/prev;if(k>0.3&&k<0.98)f_*=k}}
  fac[0]=f_;
  rows=rows.map((r,i)=>{const k=fac[i];let o=r.o>0?r.o*k:r.c*k,c=r.c*k;return {ds:r.ds,t:Date.parse(r.ds),o,h:Math.max(r.h*k,o,c),l:r.l>0?Math.min(r.l*k,o,c):Math.min(o,c),c,v:r.v/k}}).slice(-keep);
  const s=rows.slice(-60).map(r=>r.c).sort((a,b)=>a-b);if(s[30]<25)continue;
  groups[sym]=rows;if(rows.at(-1).ds>latest)latest=rows.at(-1).ds;
}
  return {groups,latest};
}
module.exports={DEF,sma,ema,rsi,atr,superTrend,breadth,analyze,loadAll};
