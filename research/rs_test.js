// Relative Strength test: every 20 trading days rank liquid stocks by past return (L days, optional skip S),
// buy top 10% (or RS-line new high), hold H days. Excess vs equal-weight liquid market. Train 2018–23 / Test 2024–26.
const fs=require('fs');const {loadAll}=require('../scripts/lib_scan.js');
const [dir,out]=process.argv.slice(2);const {groups}=loadAll(dir,null,Infinity);
const SIDE=0.0037,CGT=0.05;const net=g=>{const x=(1+g)*(1-SIDE)/(1+SIDE)-1;return x>0?x*(1-CGT):x};
const sma=(a,n)=>{const o=[];let s=0;a.forEach((x,i)=>{s+=x;if(i>=n)s-=a[i-n];o.push(i>=n-1?s/n:null)});return o};
// date-indexed close per stock
const S={},all=new Set();
for(const [sym,R] of Object.entries(groups)){const m={};const to=sma(R.map(r=>r.c*r.v),20),m200=sma(R.map(r=>r.c),200);
 R.forEach((r,i)=>{m[r.ds]={c:r.c,i,liq:to[i]>=5e5,a200:m200[i]!=null&&r.c>m200[i]};all.add(r.ds)});S[sym]={m,R}}
const D=[...all].filter(d=>d>='2017-01-01').sort();
const px=(sym,k)=>S[sym].m[D[k]]?.c;
const rules={};const add=(n,y,ex,g)=>{(rules[n]??={})[y]??=[];rules[n][y].push([ex,g])};
for(let k=260;k<D.length;k+=20){const d=D[k];if(d<'2018-01-01')continue;
 const U=Object.keys(S).filter(s=>S[s].m[d]?.liq);if(U.length<30)continue;
 for(const H of [10,20,60,120]){if(k+1+H>=D.length)continue;
  const fw=s=>{const a=px(s,k+1),b=px(s,k+1+H);return a&&b?b/a-1:null};
  const F={};U.forEach(s=>F[s]=fw(s));const V=U.filter(s=>F[s]!=null);const mkt=V.reduce((a,s)=>a+F[s],0)/V.length;
  const per=d<'2024-01-01'?'train':'test';
  for(const [L,Sk] of [[20,0],[60,0],[120,0],[250,0],[250,20],[120,20]]){
   const r=V.map(s=>{const a=px(s,k-L),b=px(s,k-Sk);return a&&b?[s,b/a-1]:null}).filter(Boolean).sort((x,y)=>y[1]-x[1]);
   const n=Math.max(3,Math.round(r.length*0.1));
   for(const [tag,sel] of [['top',r.slice(0,n)],['bottom',r.slice(-n)],['top+200MA',r.slice(0,n*2).filter(([s])=>S[s].m[d].a200).slice(0,n)]]){
    if(!sel.length)continue;const g=sel.reduce((a,[s])=>a+F[s],0)/sel.length;
    add(`RS${L}${Sk?'-skip'+Sk:''} ${tag} H${H}`,per,g-mkt,net(g)-net(mkt))}}}}
const st=a=>{if(!a||!a.length)return null;const x=a.map(v=>v[0]);const m=x.reduce((p,v)=>p+v,0)/x.length;const sd=Math.sqrt(x.reduce((p,v)=>p+(v-m)**2,0)/(x.length-1));
 return {n:x.length,ex:+(m*100).toFixed(2),t:+(m/(sd/Math.sqrt(x.length))).toFixed(2),win:+(x.filter(v=>v>0).length/x.length*100).toFixed(0),netEx:+(a.reduce((p,v)=>p+v[1],0)/a.length*100).toFixed(2)}};
const res=Object.entries(rules).map(([k,v])=>({rule:k,train:st(v.train),test:st(v.test)}));
fs.writeFileSync(out,JSON.stringify(res,null,1));
for(const r of res)console.log(r.rule.padEnd(30),JSON.stringify(r.train),JSON.stringify(r.test));
