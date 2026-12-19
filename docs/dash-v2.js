// v2 design helpers for the main dashboard: theme switch, TradingView NEPSE chart,
// sector cards, today's top lists and the Financial Calculator.
(function(){
const q=s=>document.querySelector(s);
const nf=(x,d=2)=>x==null||!isFinite(x)?'–':Number(x).toLocaleString('en-IN',{minimumFractionDigits:d,maximumFractionDigits:d});
const sgn=(x,d=2)=>x==null||!isFinite(x)?'–':(x>0?'+':'')+nf(x,d);
const cv=v=>getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

// theme
const tb=q('#themeBtn');
const curDark=()=>document.documentElement.dataset.theme?document.documentElement.dataset.theme==='dark':matchMedia('(prefers-color-scheme: dark)').matches;
if(tb){tb.textContent=curDark()?'☀️':'🌙';tb.onclick=()=>{localStorage.setItem('nepseTheme',curDark()?'light':'dark');location.reload()}}

// TradingView NEPSE chart (replaces the hand-drawn canvas when the library loads)
let tvChart=null;
window.tvNepse=function(){
 const LC=window.LightweightCharts,M=(typeof window.__getM==='function')?window.__getM():null;if(!LC||!M)return false;
 const O=M.officialOHLC||[];if(O.length<25)return false;
 const seen=new Set(),rows=O.filter(r=>r&&+r[4]>0&&!seen.has(r[0])&&seen.add(r[0])).sort((a,b)=>a[0]<b[0]?-1:1);
 const C=rows.map(r=>({time:r[0],open:+r[1],high:+r[2],low:+r[3],close:+r[4]}));
 const cvs=q('#cvNepse');if(!cvs)return false;
 let box=q('#tvNepse');if(!box){box=document.createElement('div');box.id='tvNepse';cvs.parentNode.insertBefore(box,cvs)}
 cvs.style.display='none';const vc=q('#cvNepseVol');if(vc)vc.style.display='none';
 document.querySelectorAll('.market-chart-card .chart-legend').forEach(x=>x.style.display='none');
 if(tvChart){tvChart.remove();tvChart=null}box.innerHTML='';
 const ma=n=>{const o=[];let s=0;for(let i=0;i<C.length;i++){s+=C[i].close;if(i>=n)s-=C[i-n].close;if(i>=n-1)o.push({time:C[i].time,value:+(s/n).toFixed(2)})}return o};
 tvChart=LC.createChart(box,{autoSize:true,layout:{background:{type:'solid',color:'transparent'},textColor:cv('--mute'),fontFamily:'Inter,system-ui,sans-serif'},
  grid:{vertLines:{color:cv('--line')},horzLines:{color:cv('--line')}},rightPriceScale:{borderColor:cv('--line')},timeScale:{borderColor:cv('--line')},crosshair:{mode:0},localization:{locale:'en-IN'}});
 const up=cv('--pos'),dn=cv('--neg');
 tvChart.addCandlestickSeries({upColor:up,downColor:dn,borderVisible:false,wickUpColor:up,wickDownColor:dn}).setData(C);
 [[20,'#d97706','ma20On'],[50,'#2563eb','ma50On'],[200,'#8b5cf6','ma200On']].forEach(([n,c,id])=>{if(q('#'+id)?.checked)tvChart.addLineSeries({color:c,lineWidth:2,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false}).setData(ma(n))});
 const vh=(M.market?.volumeHist||[]).filter(x=>x&&x[1]);if(vh.length){const vs=tvChart.addHistogramSeries({priceScaleId:'vol',priceFormat:{type:'volume'},color:'#94a3b866'});vs.priceScale().applyOptions({scaleMargins:{top:.82,bottom:0}});vs.setData(vh.map(x=>({time:x[0],value:+x[1]})))}
 const days=+(document.querySelector('#nepseRanges button.on')?.dataset.days||63);
 if(!days||days>=C.length)tvChart.timeScale().fitContent();else tvChart.timeScale().setVisibleRange({from:C[C.length-days].time,to:C[C.length-1].time});
 const nn=q('#nepseNote');if(nn)nn.textContent='आधिकारिक OHLC · '+C[0].time+' देखि '+C.at(-1).time+' · माउस वा औंलाले zoom गरी तान्न सकिन्छ';
 return true};

const SECNE={'Commercial Banks':'वाणिज्य बैंक','Development Banks':'विकास बैंक','Finance':'फाइनान्स','Microfinance':'लघुवित्त','Life Insurance':'जीवन बीमा','Non Life Insurance':'निर्जीवन बीमा','Hydro Power':'जलविद्युत','Manufacturing And Processing':'उत्पादन तथा प्रशोधन','Hotels And Tourism':'होटल तथा पर्यटन','Investment':'लगानी','Tradings':'व्यापार','Others':'अन्य','Mutual Fund':'म्युचुअल फन्ड'};
window.marketExtras=function(){
 const M=(typeof window.__getM==='function')?window.__getM():null;if(!M)return;const mk=M.market||{};
 const cls=x=>x>0?'p':x<0?'n':'';
 const lst=(t,a,fmt)=>`<div class="card"><b>${t}</b><table>${(a||[]).slice(0,8).map(fmt).join('')}</table></div>`;
 const tl=q('#topLists');if(tl)tl.innerHTML=
  lst('आज सबैभन्दा बढ्ने',mk.gainers,x=>`<tr><td><b>${esc(x[0])}</b></td><td style="text-align:right">${nf(x[2])}</td><td style="text-align:right"><span class="cpill p">${sgn(x[1])}%</span></td></tr>`)+
  lst('आज सबैभन्दा घट्ने',mk.losers,x=>`<tr><td><b>${esc(x[0])}</b></td><td style="text-align:right">${nf(x[2])}</td><td style="text-align:right"><span class="cpill n">${sgn(x[1])}%</span></td></tr>`)+
  lst('सबैभन्दा बढी कारोबार',mk.topTurnover,x=>`<tr><td><b>${esc(x[0])}</b></td><td style="text-align:right">रु. ${nf(x[1]/1e7,1)} करोड</td><td style="text-align:right"><span class="cpill ${cls(x[2])}">${sgn(x[2])}%</span></td></tr>`);
 const sc=q('#secCards');if(sc)sc.innerHTML=(M.sectors||[]).slice().sort((a,b)=>(b.r20??-99)-(a.r20??-99)).map(s=>{const v=s.r20,c=v>2?'var(--pos)':v<-2?'var(--neg)':'var(--watch)';
  return `<div class="s" style="--c:${c}"><b>${esc(SECNE[s.sector]||s.sector)}</b><div class="big" style="color:${v>0?'var(--pos)':v<0?'var(--neg)':'inherit'}">${sgn(v)}%</div>
  <div class="row"><span>आज ${sgn(s.r1)}%</span><span>हप्ता ${sgn(s.r5)}%</span><span>३ महिना ${sgn(s.r60)}%</span></div>
  <div class="row"><span>50 MA माथि ${nf(s.pctAbove50,0)}%</span><span>${s.n} कम्पनी</span></div></div>`}).join('');
};

// Financial Calculator
const v=id=>parseFloat(q('#'+id)?.value)||0;
const out=(id,h)=>{const e=q('#'+id);if(e)e.innerHTML=h};
const rs=x=>'रु. '+nf(x,2);
const comm=amt=>{const o=v('cbCom');if(o>0)return amt*o/100;const r=amt<=50000?0.36:amt<=500000?0.33:amt<=2000000?0.31:amt<=10000000?0.27:0.24;return Math.max(10,amt*r/100)};
function calc(){
 if(!q('#t-calc'))return;
 // trade
 const bq=v('cbQty'),ba=v('cbBuy')*bq,sa=v('cbSell')*bq;
 if(bq>0&&ba>0){const bc=ba+comm(ba)+ba*0.00015,sn=sa-comm(sa)-sa*0.00015-25,g=sn-bc,tr=(q('#cbHold').value==='l'?v('cbTl'):v('cbTs'))/100,tax=g>0?g*tr:0,net=g-tax;
  out('cbOut',`कुल खरिद लागत: ${rs(bc)} (प्रति कित्ता ${nf(bc/bq)})<br>बिक्रीबाट खुद प्राप्त (कर अघि): ${rs(sn)}<br>पुँजीगत लाभकर: ${rs(tax)}<br>खुद नाफा/नोक्सान: <b style="color:${net>=0?'var(--pos)':'var(--neg)'}">${rs(net)} (${sgn(net/bc*100)}%)</b><br>नाफा-नोक्सान बराबर हुने बिक्री मूल्य: करिब ${nf((bc+25)/(bq*(1-0.0036-0.00015)))}`)}
 // WACC
 const wq=v('cwQty'),wc=v('cwCost'),bn=wq*v('cwBonus')/100,rt=wq*v('cwRight')/100,nq=wq+bn+rt;
 if(nq>0)out('cwOut',`नयाँ कुल कित्ता: <b>${nf(nq,2)}</b> (बोनस ${nf(bn,2)}, हक ${nf(rt,2)})<br>नयाँ औसत लागत (WACC): <b>${rs((wq*wc+rt*v('cwRp'))/nq)}</b> प्रति कित्ता<br><span class="note">Meroshare ले भिन्नामा आएका कित्ताको हिसाब अलि फरक गर्न सक्छ।</span>`);
 // position size
 const cap=v('cpCap'),risk=cap*v('cpRisk')/100,per=v('cpEntry')-v('cpStop');
 if(per>0&&v('cpEntry')>0){const qty=Math.floor(risk/per),amt=qty*v('cpEntry');out('cpOut',`अधिकतम जोखिम: ${rs(risk)}<br>किन्न मिल्ने कित्ता: <b>${nf(qty,0)}</b><br>लाग्ने रकम: ${rs(amt)} (पुँजीको ${nf(amt/cap*100,1)}%)<br>Stop सम्मको दूरी: ${nf(per/v('cpEntry')*100,1)}%`)}else out('cpOut','Stop Loss किन्ने मूल्यभन्दा तल राख्नुहोस्।');
 // compound
 const fv=v('ccP')*Math.pow(1+v('ccR')/100,v('ccY'));out('ccOut',`अवधि सकिँदा: <b>${rs(fv)}</b><br>कुल वृद्धि: ${rs(fv-v('ccP'))} (${nf(fv/v('ccP'),2)} गुणा)`);
 // SIP
 const i=v('csR')/1200,n=v('csY')*12,sv=i?v('csA')*((Math.pow(1+i,n)-1)/i)*(1+i):v('csA')*n;out('csOut',`कुल लगानी: ${rs(v('csA')*n)}<br>अवधि सकिँदा: <b>${rs(sv)}</b><br>प्रतिफलबाट थपिएको: ${rs(sv-v('csA')*n)}`);
 // EMI
 const r=v('ceR')/1200,N=v('ceN'),L=v('ceL'),emi=N>0?(r?L*r*Math.pow(1+r,N)/(Math.pow(1+r,N)-1):L/N):0;out('ceOut',`मासिक किस्ता: <b>${rs(emi)}</b><br>कुल भुक्तानी: ${rs(emi*N)}<br>कुल ब्याज: ${rs(emi*N-L)}`);
}
document.addEventListener('input',e=>{if(e.target.closest&&e.target.closest('#t-calc'))calc()});
document.addEventListener('change',e=>{if(e.target.closest&&e.target.closest('#t-calc'))calc()});
calc();

// ---- pages opened inside the dashboard (no leaving the main menu)
window.FRAMES={'g-sector':'sector.html','g-fund':'fundamental.html','g-metal':'sun-chandi.html','g-res-new':'new-research.html','g-res-lab':'early-scan.html','g-res-flow':'flow-study.html','g-res-co':'research.html'};
let roFrame=null;
window.loadFrame=function(g){
 const src=FRAMES[g];if(!src)return;const fr=q('#subFrame');if(!fr)return;
 if(fr.dataset.src!==src){fr.dataset.src=src;fr.style.height='80vh';fr.src=src+'?embed=1'}
 if(g.startsWith('g-res'))setTimeout(()=>{document.querySelectorAll('nav button[data-t="g-proof"],.mobile-bottom-nav [data-mnav="g-proof"]').forEach(x=>x.classList.add('on'))},0);
};
document.addEventListener('DOMContentLoaded',()=>{
 const fr=q('#subFrame');if(!fr)return;
 const fit=()=>{try{const d=fr.contentDocument;if(d&&d.documentElement)fr.style.height=Math.max(600,d.documentElement.scrollHeight+20)+'px'}catch(e){}};
 fr.addEventListener('load',()=>{fit();try{if(roFrame)roFrame.disconnect();roFrame=new ResizeObserver(fit);roFrame.observe(fr.contentDocument.body)}catch(e){}});
});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-goto]');if(b&&typeof showGroup==='function'){showGroup(b.dataset.goto)}});

// ---- colourful "market at a glance" charts (SVG, no library)
const PAL=['#2563eb','#059669','#f59e0b','#dc2626','#8b5cf6','#0ea5e9','#ec4899','#14b8a6','#f97316','#84cc16','#6366f1','#a855f7','#64748b'];
function donut(parts,center,sub){
 const tot=parts.reduce((a,p)=>a+p.v,0)||1;let a0=-Math.PI/2;const R=62,r=40,cx=75,cy=75;
 const seg=parts.filter(p=>p.v>0).map(p=>{const a1=a0+p.v/tot*Math.PI*2,large=a1-a0>Math.PI?1:0;
  const P=(rad,ang)=>[cx+rad*Math.cos(ang),cy+rad*Math.sin(ang)];const [x0,y0]=P(R,a0),[x1,y1]=P(R,a1-1e-6),[x2,y2]=P(r,a1-1e-6),[x3,y3]=P(r,a0);
  const d=`M${x0},${y0}A${R},${R} 0 ${large} 1 ${x1},${y1}L${x2},${y2}A${r},${r} 0 ${large} 0 ${x3},${y3}Z`;a0=a1;return `<path d="${d}" fill="${p.c}"><title>${esc(p.l)}: ${nf(p.v/tot*100,1)}%</title></path>`}).join('');
 return `<div class="donut-wrap"><svg viewBox="0 0 150 150" width="150" height="150">${seg}<text x="75" y="73" text-anchor="middle" font-size="20" font-weight="700" fill="currentColor">${esc(center)}</text><text x="75" y="92" text-anchor="middle" font-size="11" fill="currentColor" opacity=".65">${esc(sub||'')}</text></svg>
 <div class="donut-leg">${parts.map(p=>`<div><i style="background:${p.c}"></i>${esc(p.l)} <b>${nf(p.v/tot*100,0)}%</b></div>`).join('')}</div></div>`;
}
const SIGNE={buy:'उच्च अङ्क',watch:'निगरानी',hold:'होल्ड',sell:'बिक्री/सावधान'};
function glance(M){
 const g=q('#glance');if(!g)return;const mk=M.market||{},D=(typeof window.__getD==='function')?window.__getD():null;
 const cards=[];
 cards.push(`<div class="card"><b class="gt">आज बढे / घटे / स्थिर</b>${donut([{l:'बढे',v:+mk.adv||0,c:'#059669'},{l:'घटे',v:+mk.dec||0,c:'#dc2626'},{l:'स्थिर',v:+mk.unch||0,c:'#94a3b8'}],String((+mk.adv||0)+(+mk.dec||0)+(+mk.unch||0)),'कम्पनी')}</div>`);
 const secs=(M.sectors||[]).filter(s=>s.turnover>0).sort((a,b)=>b.turnover-a.turnover);
 if(secs.length){const top=secs.slice(0,7),rest=secs.slice(7).reduce((a,s)=>a+s.turnover,0);const parts=top.map((s,i)=>({l:SECNE[s.sector]||s.sector,v:s.turnover,c:PAL[i]}));if(rest>0)parts.push({l:'अन्य क्षेत्र',v:rest,c:'#cbd5e1'});
  cards.push(`<div class="card"><b class="gt">क्षेत्रगत कारोबार हिस्सा</b>${donut(parts,'रु. '+nf((+mk.turnover||0)/1e9,2),'अर्ब')}</div>`)}
 if(D&&D.counts){const c=D.counts;cards.push(`<div class="card"><b class="gt">सेयरको अवस्था (अङ्क प्रणाली)</b>${donut([{l:SIGNE.buy,v:+c.buy||0,c:'#059669'},{l:SIGNE.watch,v:+c.watch||0,c:'#f59e0b'},{l:SIGNE.hold,v:+c.hold||0,c:'#64748b'},{l:SIGNE.sell,v:+c.sell||0,c:'#dc2626'}],String((+c.buy||0)+(+c.watch||0)+(+c.hold||0)+(+c.sell||0)),'सेयर')}</div>`)}
 const sr=(M.sectors||[]).slice().filter(s=>s.r20!=null).sort((a,b)=>b.r20-a.r20);
 if(sr.length){const mx=Math.max(...sr.map(s=>Math.abs(s.r20)),1);cards.push(`<div class="card"><b class="gt">क्षेत्रगत १ महिनाको प्रतिफल</b>${sr.map(s=>{const w=Math.abs(s.r20)/mx*50;return `<div class="hbar"><span>${esc(SECNE[s.sector]||s.sector)}</span><div class="t"><i style="left:${s.r20>=0?50:50-w}%;width:${w}%;background:${s.r20>=0?'#059669':'#dc2626'}"></i></div><b style="text-align:right;color:${s.r20>=0?'var(--pos)':'var(--neg)'}">${sgn(s.r20,1)}%</b></div>`}).join('')}</div>`)}
 const tt=(mk.topTurnover||[]).slice(0,10);
 if(tt.length){const mx=Math.max(...tt.map(x=>x[1]),1);cards.push(`<div class="card"><b class="gt">सबैभन्दा बढी कारोबार (रु. करोड)</b><div class="vbars">${tt.map((x,i)=>`<div class="c" title="${esc(x[0])}: रु. ${nf(x[1]/1e7,1)} करोड"><small>${nf(x[1]/1e7,1)}</small><i style="height:${Math.max(4,x[1]/mx*140)}px;background:${PAL[i%PAL.length]}"></i><span>${esc(x[0])}</span></div>`).join('')}</div></div>`)}
 g.innerHTML=`<div class="glance">${cards.join('')}</div>`;
}
const _mx=window.marketExtras;window.marketExtras=function(){_mx();const M=(typeof window.__getM==='function')?window.__getM():null;if(M)glance(M)};
})();
