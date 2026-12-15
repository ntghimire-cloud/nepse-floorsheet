// Usage: node research/basic7_dividend.js <nepse-data/data/company-wise> <data/dividend_history.csv> <out.json>
// आधारभूत ७ को नियम ४ (लाभांश अनुशासन) — point-in-time: घोषणा मितिअघिका रेकर्ड मात्र। हरेक 20 बजार दिन, तरल शेयर, 120/250 दिन बजारभन्दा।
const fs=require('fs');const {loadAll}=require('../scripts/lib_scan.js');
const [CW,DIV,OUT]=process.argv.slice(2);const {groups}=loadAll(CW,null,Infinity);
const parse=l=>{const o=[];let cur='',q=false;for(const ch of l){if(ch=='"'){q=!q;continue}if(ch==','&&!q){o.push(cur);cur='';continue}cur+=ch}o.push(cur);return o};
const L=fs.readFileSync(DIV,'utf8').trim().split(/\r?\n/);const h=parse(L[0]);const iS=h.indexOf('Symbol'),iT=h.indexOf('Total (%)'),iC=h.indexOf('Cash (%)'),iA=h.indexOf('Announcement Date'),iF=h.indexOf('Fiscal Year');
const iB=h.indexOf('Book Closure Date');const DV={};let bad=0,fb=0;for(const l of L.slice(1)){const p=parse(l);let fy=parseInt(p[iF]);let ad=p[iA];if(!/^\d{4}-\d\d-\d\d/.test(ad)){ad=p[iB]}if(!/^\d{4}-\d\d-\d\d/.test(ad||'')){if(fy){ad=(fy+1-56)+'-04-15';fb++}else{bad++;continue}}if(!fy){const y=+ad.slice(0,4),mo=+ad.slice(5,7);fy=(mo>=8?y:y-1)+56;}(DV[p[iS]]??=[]).push({fy,ad:ad.slice(0,10),tot:+p[iT]||0,cash:+p[iC]||0})}
console.log('records',Object.values(DV).flat().length,'skipped',bad,'fallback date',fb);
const allAnn=Object.values(DV).flat().sort((a,b)=>a.ad<b.ad?-1:1);
const by={};for(const R of Object.values(groups))for(let i=1;i<R.length;i++){const r=R[i].c/R[i-1].c-1;if(!isFinite(r)||Math.abs(r)>0.2)continue;const o=(by[R[i].ds]??=[0,0]);o[0]+=r;o[1]++}
const ED=Object.keys(by).sort().filter(d=>by[d][1]>=20);
const PX={};for(const [s,R] of Object.entries(groups)){const m={};R.forEach((r,i)=>m[r.ds]=i);let to=[],acc=0;const T=R.map(r=>r.c*(r.v||0));for(let i=0;i<R.length;i++){acc+=T[i];if(i>=20)acc-=T[i-20];to.push(i>=19?acc/20:null)}PX[s]={C:R.map(r=>r.c),m,to,first:R[0].ds}}
const OBS=[];const D0=ED.findIndex(d=>d>='2018-01-01');
for(let t=D0;t<ED.length;t+=20){const d=ED[t];let latest=0;for(const a of allAnn){if(a.ad>d)break;latest=Math.max(latest,a.fy)}const end=latest-1,start=end-6;const day=[];
 for(const [sym,P] of Object.entries(PX)){const i=P.m[d];if(i==null||i<250||!(P.to[i]>=5e5)||i+121>=P.C.length)continue;
  const fyStart=Math.max(start,parseInt(P.first.slice(0,4))+57);// approx BS year of listing
  const yrs=end-fyStart+1;if(yrs<3)continue;const rec=(DV[sym]||[]).filter(a=>a.ad<=d&&a.fy>=fyStart&&a.fy<=end);
  const paid=new Set(rec.filter(a=>a.tot>0).map(a=>a.fy)).size,cash=new Set(rec.filter(a=>a.cash>0).map(a=>a.fy)).size,lastPaid=(DV[sym]||[]).some(a=>a.ad<=d&&a.fy===end&&a.tot>0);
  const e=P.C[i+1];day.push({d,sym,yrs,paid,cash,ratio:paid/yrs,cratio:cash/yrs,lastPaid,f120:P.C[i+121]/e-1,f250:i+251<P.C.length?P.C[i+251]/e-1:null})}
 if(day.length<20)continue;const mean=k=>{const a=day.filter(o=>o[k]!=null);return a.length?a.reduce((s,o)=>s+o[k],0)/a.length:null};const m1=mean('f120'),m2=mean('f250');day.forEach(o=>{o.x120=o.f120-m1;o.x250=o.f250==null?null:o.f250-m2});OBS.push(...day)}
function nw(S,key,Lg){const byD={};S.forEach(o=>{if(o[key]!=null)(byD[o.d]??=[]).push(o[key])});const D=Object.keys(byD).sort().map(k=>byD[k].reduce((p,v)=>p+v,0)/byD[k].length);if(D.length<3)return [null,null];
 const mu=D.reduce((p,v)=>p+v,0)/D.length,dd=D.map(x=>x-mu);let lr=dd.reduce((p,v)=>p+v*v,0)/dd.length;for(let l=1;l<=Lg&&l<dd.length;l++){let c=0;for(let j=l;j<dd.length;j++)c+=dd[j]*dd[j-l];lr+=2*(1-l/(Lg+1))*c/dd.length}return [mu*100,mu/Math.sqrt(Math.max(lr,1e-12)/dd.length)]}
const PER=[['2018-20',d=>d<'2021'],['2021-23',d=>d>='2021'&&d<'2024'],['2024-26',d=>d>='2024']];const f=x=>x==null?'–':x.toFixed(2);
const T=[['नियम ४ पास (≥70% वर्ष लाभांश)',o=>o.ratio>=0.7],['नियम ४ फेल',o=>o.ratio<0.7],['कहिल्यै लाभांश नदिएको',o=>o.paid===0],['नगद ≥70% वर्ष',o=>o.cratio>=0.7],['पास + पछिल्लो वर्ष पनि दिएको',o=>o.ratio>=0.7&&o.lastPaid]];
const out=[];for(const [n,fn] of T){const r={name:n};const s=PER.map(([p,pf])=>{const S=OBS.filter(o=>pf(o.d)&&fn(o));const [a,ta]=nw(S,'x120',5),[b,tb]=nw(S,'x250',12);r[p]={n:S.length,x120:a,t120:ta,x250:b,t250:tb};return `${p}: n${S.length} 120d ${f(a)}(${f(ta)}) 250d ${f(b)}(${f(tb)})`});out.push(r);console.log(n.padEnd(32),s.join(' || '))}
fs.writeFileSync(OUT,JSON.stringify(out,null,1));
console.log('--- १ वर्षमा ३०% भन्दा बढी घाटा हुने हिस्सा (जोखिम)');
for(const [p,pf] of PER){const g=fn=>{const S=OBS.filter(o=>pf(o.d)&&fn(o)&&o.f250!=null);return S.length?(S.filter(o=>o.f250<-0.3).length/S.length*100).toFixed(0)+'%':'–'};console.log(p,'पास',g(o=>o.ratio>=0.7),'फेल',g(o=>o.ratio<0.7),'कहिल्यै नदिएको',g(o=>o.paid===0))}
