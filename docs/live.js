// Near-live NEPSE box on the "आज" tab. Reads data/live.json (written every ~15 min in market hours by .github/workflows/live.yml)
// straight from raw.githubusercontent.com, so it updates without a Pages rebuild. Portfolio maths stays in the browser.
(function(){
const URL_='https://raw.githubusercontent.com/ntghimire-cloud/nepse-floorsheet/main/data/live.json';
const n=(x,d=2)=>x==null||!isFinite(x)?'–':Number(x).toLocaleString('en-IN',{maximumFractionDigits:d,minimumFractionDigits:d});
const c=x=>x>0?'var(--pos)':x<0?'var(--neg)':'var(--mute)', sg=(x,d=2)=>x==null?'–':(x>0?'+':'')+n(x,d);
const chip=t=>`<span style="display:inline-block;background:var(--chip);border-radius:999px;padding:2px 10px;margin:2px 4px 2px 0;font-size:13px">${t}</span>`;
let L=null;
async function load(){try{const r=await fetch(URL_+'?t='+Math.floor(Date.now()/60000),{cache:'no-store'});if(r.ok){L=await r.json();draw()}}catch(e){}}
function draw(){
 const box=document.getElementById('liveBox');if(!box||!L)return;
 const open=L.status==='OPEN', ix=(L.index||[]).find(x=>/^NEPSE/i.test(x.name||''))||(L.index||[])[0]||{}, S=L.summary||{}, B=L.breadth||{}, st=L.stocks||{};
 const turn=S['Total Turnover Rs:'], age=Math.round((Date.now()-new Date(L.at.replace(' ','T')+':00+05:45'))/60000);
 let h=`<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;align-items:center"><b style="font-size:17px">Live बजार</b>
  <span style="font-size:13px;color:var(--mute)">${open?'<b style="color:var(--pos)">● बजार खुला</b>':'● बजार बन्द'} · अन्तिम अद्यावधिक ${L.at.slice(11)} (${age<1?'भर्खर':age<120?age+' मिनेट अघि':L.at.slice(0,10)}) · हरेक ~१५ मिनेट</span></div>
 <div style="display:flex;flex-wrap:wrap;gap:18px;margin:8px 0">
  <div><div style="font-size:12px;color:var(--mute)">NEPSE सूचकांक</div><div style="font-size:24px;font-weight:700">${n(ix.close)}</div><div style="color:${c(ix.chg)}">${sg(ix.chg)} (${sg(ix.pct)}%)</div></div>
  <div><div style="font-size:12px;color:var(--mute)">कारोबार रकम</div><div style="font-size:20px;font-weight:700">रु ${turn?n(turn/1e7,2)+' करोड':'–'}</div><div style="font-size:13px;color:var(--mute)">${n(S['Total Traded Shares'],0)} कित्ता · ${n(S['Total Transactions'],0)} कारोबार</div></div>
  <div><div style="font-size:12px;color:var(--mute)">बढे / घटे / स्थिर</div><div style="font-size:20px;font-weight:700"><span style="color:var(--pos)">${B.up??'–'}</span> / <span style="color:var(--neg)">${B.down??'–'}</span> / ${B.flat??'–'}</div></div>
 </div>`;
 const sub=(L.sub||[]).filter(x=>x.pct!=null).sort((a,b)=>b.pct-a.pct);
 if(sub.length)h+=`<div style="font-size:13px;margin-bottom:6px">${sub.map(x=>chip(`${(n=>{const M_={'Banking':'बैंकिङ','Development Bank':'विकास बैंक','Finance':'वित्त','Hotels And Tourism':'होटल/पर्यटन','HydroPower':'जलविद्युत','Hydro Power':'जलविद्युत','Investment':'लगानी','Life Insurance':'जीवन बीमा','Manufacturing And Processing':'उत्पादन','Microfinance':'लघुवित्त','Mutual Fund':'म्युचुअल फन्ड','Non Life Insurance':'निर्जीवन बीमा','Others':'अन्य','Trading':'व्यापार','Float':'Float','Sensitive':'संवेदनशील','Sensitive Float':'संवेदनशील Float'};return M_[n]||n})((x.name||'').replace(/ ?(Sub-?)?Index/i,'').trim())} <b style="color:${c(x.pct)}">${sg(x.pct)}%</b>`)).join('')}</div>`;
 const lots=(typeof PF!=='undefined'&&PF&&PF.lots)||[];
 if(lots.length){const by={};for(const l of lots)(by[l.sym]=by[l.sym]||[]).push(l);
  let tv=0,tc=0,td=0;const rows=Object.entries(by).map(([s,ls])=>{const q=ls.reduce((a,l)=>a+l.qty,0),avg=ls.reduce((a,l)=>a+l.qty*l.cost,0)/q,x=st[s];if(!x)return null;
   const v=q*x[0],dch=x[1]!=null?v-v/(1+x[1]/100):0;tv+=v;tc+=q*avg;td+=dch;const stop=typeof PF.settings?.stop==='number'&&x[0]<=avg*(1-PF.settings.stop/100);
   return `<tr><td class="l">${s}${stop?' <b style="color:var(--neg)">⚠ stop</b>':''}</td><td>${n(x[0])}</td><td style="color:${c(x[1])}">${sg(x[1])}%</td><td>${n(q,0)}</td><td style="color:${c(dch)}">${sg(dch,0)}</td><td style="color:${c(v-q*avg)}">${sg((v/(q*avg)-1)*100,1)}%</td></tr>`}).filter(Boolean);
  h+=`<div style="margin-top:6px"><b>मेरो Portfolio (live)</b> — आजको परिवर्तन <b style="color:${c(td)}">रु ${sg(td,0)}</b> · कुल नाफा/नोक्सान <b style="color:${c(tv-tc)}">रु ${sg(tv-tc,0)} (${sg(tc?(tv/tc-1)*100:null,1)}%)</b></div>
  <div style="overflow-x:auto"><table style="width:100%;font-size:14px"><tr><th class="l">शेयर</th><th>LTP</th><th>आज</th><th>कित्ता</th><th>आज रु</th><th>कुल</th></tr>${rows.join('')}</table></div>`}
 h+=provisional(st,lots);
 const arr=Object.entries(st).filter(([,x])=>x[1]!=null&&x[2]>0).sort((a,b)=>b[1][1]-a[1][1]);
 if(arr.length){const li=a=>a.map(([s,x])=>`${s} <b style="color:${c(x[1])}">${sg(x[1],1)}%</b>`).join(' · ');
  h+=`<div style="font-size:13px;margin-top:8px"><b>धेरै बढे:</b> ${li(arr.slice(0,5))}<br><b>धेरै घटे:</b> ${li(arr.slice(-5).reverse())}</div>`}
 h+=`<div style="font-size:12px;color:var(--mute);margin-top:6px">स्रोत: NEPSE (nepalstock) · GitHub ले कहिलेकाहीँ ५–१५ मिनेट ढिला गर्छ · निर्णयका संकेत दैनिक बन्द मूल्यमै आधारित छन्।</div>`;
 box.innerHTML=h;box.hidden=false;
}
// Intraday "provisional" signals: live price vs yesterday's levels from the daily build (D.stocks). Shown only; never changes the daily signals.
function provisional(st,lots){
 if(typeof D==='undefined'||!D||!D.stocks)return'';
 const mine=new Set(lots.map(l=>l.sym)),U=D.stocks.filter(s=>mine.has(s.sym)||/buy/i.test(s.sig||''));const ev=[];
 for(const s of U){const x=st[s.sym];if(!x||s.c==null)continue;const p=x[0],c=s.c,m=s.m||{},own=mine.has(s.sym);
  const cross=(lv,nm)=>{if(!lv)return;if(c<lv&&p>=lv)ev.push([s.sym,own,1,`${nm} (${n(lv)}) माथि उक्लियो`]);else if(c>=lv&&p<lv)ev.push([s.sym,own,-1,`${nm} (${n(lv)}) तल झर्यो`])};
  cross(m.ma50,'५० दिने औसत');cross(m.ma200,'२०० दिने औसत');
  if(s.res&&p>s.res)ev.push([s.sym,own,1,`२० दिने उच्च ${n(s.res)} तोड्यो (breakout सम्भावना)`]);
  if(s.sup&&p<s.sup)ev.push([s.sym,own,-1,`२० दिने न्यून ${n(s.sup)} तोड्यो`]);
  if(m.hi52&&p>=m.hi52)ev.push([s.sym,own,1,`५२ हप्ते उच्च ${n(m.hi52)} छोयो`]);
  if(m.lo52&&p<=m.lo52)ev.push([s.sym,own,-1,`५२ हप्ते न्यून ${n(m.lo52)} छोयो`]);
  if(own&&s.stop&&p<=s.stop&&c>s.stop)ev.push([s.sym,own,-1,`प्राविधिक stop ${n(s.stop)} तल आयो`]);}
 ev.sort((a,b)=>(b[1]-a[1])||(a[2]-b[2]));
 return `<div style="margin-top:10px"><b>आजका सम्भावित संकेत (अस्थायी)</b> <span style="font-size:12px;color:var(--mute)">— Portfolio र आजका किन्ने सूचीका शेयर, हिजोको तहसँग live मूल्य तुलना; बन्द मूल्यमा पुष्टि हुन बाँकी</span>
 ${ev.length?'<ul style="margin:4px 0;padding-left:20px;font-size:14px">'+ev.slice(0,15).map(e=>`<li><b>${e[0]}</b>${e[1]?' (मेरो)':''}: <span style="color:${e[2]>0?'var(--pos)':'var(--neg)'}">${e[2]>0?'▲':'▼'} ${e[3]}</span></li>`).join('')+'</ul>':'<div style="font-size:13px;color:var(--mute)">अहिलेसम्म कुनै मुख्य तह पार भएको छैन।</div>'}
 <div style="font-size:12px;color:var(--mute)">यी जानकारी मात्र हुन् — किन्ने/बेच्ने निर्णय साँझको आधिकारिक संकेत (दैनिक बन्द) र तपाईंको "दुई दिन टिक्ने" नियमअनुसार।</div></div>`;
}
load();setInterval(load,120000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()});
setInterval(draw,30000); // redraw once the portfolio has been unlocked
})();
// "विश्व सन्दर्भ" strip: global context from data/metals.json (fetch_metals.py). Information only — never feeds any signal.
(function(){
const U='https://raw.githubusercontent.com/ntghimire-cloud/nepse-floorsheet/main/data/metals.json';
const f=(x,d)=>x==null||!isFinite(x)?'–':Number(x).toLocaleString('en-IN',{maximumFractionDigits:d,minimumFractionDigits:d});
async function go(){let M;try{const r=await fetch(U+'?t='+Math.floor(Date.now()/600000),{cache:'no-store'});if(!r.ok)return;M=await r.json()}catch(e){return}
 const box=document.getElementById('worldBox');if(!box)return;const S=M.series||{};
 const it=(lbl,key,d,pre='',suf='')=>{const s=S[key];if(!s||s.length<2)return'';const [dt,v]=s[s.length-1],p=s[s.length-2][1],ch=(v/p-1)*100;
  return `<div style="min-width:120px"><div style="font-size:12px;color:var(--mute)">${lbl}</div><div style="font-size:18px;font-weight:700">${pre}${f(v,d)}${suf}</div><div style="font-size:13px;color:${ch>0?'var(--pos)':ch<0?'var(--neg)':'var(--mute)'}">${ch>0?'+':''}${f(ch,2)}% <span style="color:var(--mute)">· ${dt.slice(5)}</span></div></div>`};
 const n=M.npr;const usd=n?`<div style="min-width:120px"><div style="font-size:12px;color:var(--mute)">USD/NPR (NRB)</div><div style="font-size:18px;font-weight:700">रु ${f(n.buy,2)}</div><div style="font-size:13px;color:var(--mute)">बिक्री ${f(n.sell,2)} · ${(n.date||'').slice(5)}</div></div>`:'';
 const h=usd+it('सुन (अन्तर्राष्ट्रिय, $/औँस)','gold',0,'$')+it('Nifty 50 (भारत)','nifty',0)+it('कच्चा तेल (Brent, $/ब्यारल)','brent',2,'$')+it('डलर सूचकांक (DXY)','dxy',2)+it('अमेरिकी १० वर्षे ब्याज','us10y',2,'','%');
 if(!h)return;
 box.innerHTML=`<b style="font-size:17px">विश्व सन्दर्भ</b> <span style="font-size:12px;color:var(--mute)">— अघिल्लो कारोबार दिनको बन्द मूल्य; जानकारीका लागि मात्र</span>
 <div style="display:flex;flex-wrap:wrap;gap:16px;margin:8px 0">${h}</div>
 <div style="font-size:12px;color:var(--mute)">NEPSE बन्द बजार भएकाले यीसँग सीधा सम्बन्ध कमजोर छ — कुनै पनि संकेतमा प्रयोग गरिएको छैन। स्रोत: Yahoo Finance, NRB · अद्यावधिक ${(M.updated||'').replace('T',' ')} UTC</div>`;
 box.hidden=false}
go();setInterval(go,1800000);
})();
