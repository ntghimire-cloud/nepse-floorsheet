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
function nw(S,key,L){const byD={};S.forEach(o=>{if(o[key]!=null)(byD[o.d]??=[]).push(o[key])});const ks=Object.keys(byD).sort();const D=ks.map(k=>byD[k].reduce((p,v)=>p+v,0)/byD[k].length);if(D.length<3)return [null,null,D.length];
 const mu=D.reduce((p,v)=>p+v,0)/D.length,dd=D.map(x=>x-mu);let lr=dd.reduce((p,v)=>p+v*v,0)/dd.length;for(let l=1;l<=L&&l<dd.length;l++){let c=0;for(let j=l;j<dd.length;j++)c+=dd[j]*dd[j-l];lr+=2*(1-l/(L+1))*c/dd.length}return [mu*100,mu/Math.sqrt(Math.max(lr,1e-12)/dd.length),D.length]}
const PER=[['2018-20',d=>d<'2021'],['2021-23',d=>d>='2021'&&d<'2024'],['2024-26',d=>d>='2024']];
function sc(fn,pf){const S=OBS.filter(o=>pf(o.d)&&fn(o));if(!S.length)return {n:0};const [a,ta,nd]=nw(S,'x20',3),[b,tb]=nw(S,'x60',11),[c,tc]=nw(S,'x120',23);const f=x=>x==null?'–':x.toFixed(2);
 const tr=S.reduce((p,o)=>p+net(o.tr)-net(o.m60),0)/S.length*100;return {n:S.length,dates:nd,x20:a,t20:ta,x60:b,t60:tb,x120:c,t120:tc,trVsMkt:tr,s:`n${S.length}/${nd}d 20d ${f(a)}(${f(ta)}) 60d ${f(b)}(${f(tb)}) 120d ${f(c)}(${f(tc)}) 50MA-trade−mkt ${tr.toFixed(2)}`}}
const all=o=>o.R.every(Boolean),wo=k=>o=>o.R.every((v,j)=>j===k||v);const NM7=['१ कारोबार','२ प्रवृत्ति','३ Trend Template','४ धेरै नबढेको','५ चरण (ब्रोकरबिना)','६ शान्त','७ बजार EW200'];
const T=[['सातै (ब्रोकरबिना)',all],['६+',o=>o.R.filter(Boolean).length>=6]];NM7.forEach((n,k)=>T.push(['बिना '+n,wo(k)]));
T.push(['१-६ + NEPSE Downtrend नभएको',o=>o.R.slice(0,6).every(Boolean)&&o.reg!=='DOWN']);T.push(['सातै + NEPSE Downtrend नभएको',o=>all(o)&&o.reg!=='DOWN']);
T.push(['सातै + 20d 0..5%',o=>all(o)&&o.r20>=0&&o.r20<0.05]);T.push(['सातै + 20d <5%',o=>all(o)&&o.r20<0.05]);
T.push(['१,३,६ मात्र',o=>o.R[0]&&o.R[2]&&o.R[5]]);T.push(['१,३,६,७',o=>o.R[0]&&o.R[2]&&o.R[5]&&o.R[6]]);
const out=[];for(const [n,fn] of T){const r={name:n};for(const [p,pf] of PER)r[p]=sc(fn,pf);out.push(r);console.log(n.padEnd(30),PER.map(([p])=>p+': '+(r[p].s||'n0')).join(' || '))}
fs.writeFileSync(OUT,JSON.stringify(out,null,1));
console.log('--- साल अनुसार, सातै (ब्रोकरबिना) र ६+');
for(const y of ['2018','2019','2020','2021','2022','2023','2024','2025','2026']){const a=sc(all,d=>d.startsWith(y)),b=sc(o=>o.R.filter(Boolean).length>=6,d=>d.startsWith(y)),u=sc(o=>true,d=>d.startsWith(y));
 const reg=Object.entries(OBS.filter(o=>o.d.startsWith(y)).reduce((m,o)=>{m[o.reg]=(m[o.reg]||0)+1;return m},{})).map(([k,v])=>k+':'+v).join(' ');
 console.log(y,'| सातै',a.s||'n0','| ६+',b.s||'n0')}
console.log('--- निरपेक्ष (absolute) 60 दिन नेट, सातै बनाम बजार');
for(const y of ['2019','2020','2021','2023','2024','2025','2026']){const S=OBS.filter(o=>o.d.startsWith(y)&&all(o));if(!S.length)continue;const a=S.reduce((p,o)=>p+net(o.f60),0)/S.length*100,m=S.reduce((p,o)=>p+net(o.m60),0)/S.length*100,w=S.filter(o=>net(o.f60)>0).length/S.length*100;console.log(y,'सातै',a.toFixed(1),'बजार',m.toFixed(1),'नाफामा',w.toFixed(0)+'%')}

const parse=l=>{const o=[];let cur='',q=false;for(const ch of l){if(ch=='"'){q=!q;continue}if(ch==','&&!q){o.push(cur);cur='';continue}cur+=ch}o.push(cur);return o};
const LL=fs.readFileSync(DIV,'utf8').trim().split(/\r?\n/);const h=parse(LL[0]);const iS=h.indexOf('Symbol'),iT=h.indexOf('Total (%)'),iC=h.indexOf('Cash (%)'),iA=h.indexOf('Announcement Date'),iF=h.indexOf('Fiscal Year');
const iB=h.indexOf('Book Closure Date');const DV={};let bad=0,fb=0;for(const l of LL.slice(1)){const p=parse(l);let fy=parseInt(p[iF]);let ad=p[iA];if(!/^\d{4}-\d\d-\d\d/.test(ad)){ad=p[iB]}if(!/^\d{4}-\d\d-\d\d/.test(ad||'')){if(fy){ad=(fy+1-56)+'-04-15';fb++}else{bad++;continue}}if(!fy){const y=+ad.slice(0,4),mo=+ad.slice(5,7);fy=(mo>=8?y:y-1)+56;}(DV[p[iS]]??=[]).push({fy,ad:ad.slice(0,10),tot:+p[iT]||0,cash:+p[iC]||0})}
0&&console.log('records',Object.values(DV).flat().length,'skipped',bad,'fallback date',fb);

const allAnn=Object.values(DV).flat().sort((a,b)=>a.ad<b.ad?-1:1);
const divOK=(sym,d)=>{let latest=0;for(const a of allAnn){if(a.ad>d)break;latest=Math.max(latest,a.fy)}const end=latest-1,start=end-6;const first=PX[sym]?groups[sym][0].ds:null;if(!first)return null;const fs0=Math.max(start,parseInt(first.slice(0,4))+57);const yrs=end-fs0+1;if(yrs<3)return null;
 const paid=new Set((DV[sym]||[]).filter(a=>a.ad<=d&&a.fy>=fs0&&a.fy<=end&&a.tot>0).map(a=>a.fy)).size;return paid/yrs>=0.7};
const cache={};OBS.forEach(o=>{if(o.R.filter(Boolean).length>=6){const k=o.sym+o.d;o.dv=cache[k]??=divOK(o.sym,o.d)}});
console.log('--- प्राविधिक ७ + लाभांश नियम');
for(const [n,fn] of [['सातै + लाभांश पास',o=>all(o)&&o.dv===true],['सातै + लाभांश फेल',o=>all(o)&&o.dv===false],['६+ + लाभांश पास',o=>o.R.filter(Boolean).length>=6&&o.dv===true],['६+ + लाभांश फेल',o=>o.R.filter(Boolean).length>=6&&o.dv===false]])
 console.log(n.padEnd(22),PER.map(([p,pf])=>p+': '+(sc(fn,pf).s||'n0')).join(' || '));
