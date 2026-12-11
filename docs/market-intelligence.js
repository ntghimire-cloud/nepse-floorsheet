/* Market Intelligence: regime, relative strength, sector leadership and volatility.
   Descriptive research only. Uses existing market.json/latest.json data; missing data is never treated as zero. */
(function(){
'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=(x,d=2)=>x==null||!Number.isFinite(+x)?'–':(+x).toLocaleString('en-IN',{minimumFractionDigits:d,maximumFractionDigits:d});
const pct=x=>x==null?'–':(x>0?'+':'')+n(x)+'%';
const avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const sd=a=>{if(a.length<2)return null;const m=avg(a);return Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-1))};
const sma=(a,k)=>a.length>=k?avg(a.slice(-k)):null;
function canvasLine(cv,series){
 if(!cv)return;const w=Math.max(320,cv.clientWidth||700),h=210,ratio=globalThis.devicePixelRatio||1;cv.width=w*ratio;cv.height=h*ratio;cv.style.height=h+'px';
 const g=cv.getContext('2d');g.scale(ratio,ratio);const vals=series.map(x=>x[1]).filter(Number.isFinite);if(vals.length<2){g.fillStyle='#64748b';g.fillText('पर्याप्त ऐतिहासिक तथ्याङ्क छैन',14,28);return}
 const lo=Math.min(...vals),hi=Math.max(...vals),pad=24,span=hi-lo||1;
 g.strokeStyle='#dce4ee';g.lineWidth=1;for(let j=0;j<4;j++){const y=pad+j*(h-2*pad)/3;g.beginPath();g.moveTo(pad,y);g.lineTo(w-pad,y);g.stroke()}
 g.strokeStyle='#2457a7';g.lineWidth=2.5;g.beginPath();series.forEach((x,i)=>{const xx=pad+i*(w-2*pad)/(series.length-1),yy=h-pad-(x[1]-lo)/span*(h-2*pad);i?g.lineTo(xx,yy):g.moveTo(xx,yy)});g.stroke();
 g.fillStyle='#64748b';g.font='11px system-ui';g.fillText(n(hi,0),pad,12);g.fillText(n(lo,0),pad,h-4);g.fillText(series[0][0]||'',pad,h-8);g.fillText(series.at(-1)[0]||'',Math.max(pad,w-100),h-8);
}
function render(){
 const root=$('#marketIntel');if(!root)return;
 const marketData=typeof M!=='undefined'?M:null, dashboardData=typeof D!=='undefined'?D:null;
 if(!marketData||!marketData.capIndex?.length){root.innerHTML='<div class="mi-empty">Market Intelligence का लागि बजार इतिहास उपलब्ध छैन। डेटा लोड भएपछि यो खण्ड देखिनेछ।</div>';return}
 const ser=marketData.capIndex.filter(x=>Array.isArray(x)&&Number.isFinite(+x[1])),v=ser.map(x=>+x[1]),last=v.at(-1);
 const ma20=sma(v,20),ma50=sma(v,50),ma200=sma(v,200),breadth=(marketData.breadthHist||[]).at(-1),breadthVal=breadth?+breadth[1]:null;
 const returns=[];for(let i=Math.max(1,v.length-20);i<v.length;i++)if(v[i-1]>0)returns.push((v[i]/v[i-1]-1)*100);
 const vol20=sd(returns),r20=v.length>20?(last/v[v.length-21]-1)*100:null;
 const checks=[ma20!=null&&last>ma20,ma50!=null&&last>ma50,ma200!=null&&last>ma200].filter(x=>x!==null).length;
 let regime='मिश्रित / संक्रमण अवस्था';const why=[];
 if(ma20!=null)why.push('सूचक 20-दिने औसतभन्दा '+(last>ma20?'माथि':'तल'));
 if(ma50!=null)why.push('50-दिने औसतभन्दा '+(last>ma50?'माथि':'तल'));
 if(ma200!=null)why.push('200-दिने औसतभन्दा '+(last>ma200?'माथि':'तल'));
 if(breadthVal!=null)why.push('50-दिने औसत माथि रहेका कम्पनी '+n(breadthVal,1)+'%');
 if(checks>=2&&breadthVal>=55)regime='सकारात्मक प्रवृत्ति';
 else if(checks<=1&&breadthVal!=null&&breadthVal<40)regime='कमजोर प्रवृत्ति';
 else if(checks>=2&&breadthVal!=null&&breadthVal<40)regime='सूचक र आन्तरिक सहभागितामा Divergence';
 const sectors=(marketData.sectors||[]).filter(x=>x.r20!=null).slice().sort((a,b)=>b.r20-a.r20);
 const stocks=(dashboardData?.stocks||[]).filter(x=>x.m&&x.m.r20!=null).map(x=>({sym:x.sym,sector:marketData.sectorOf?.[x.sym]||'',r20:+x.m.r20,excess:r20==null?null:+x.m.r20-r20})).sort((a,b)=>(b.excess??-Infinity)-(a.excess??-Infinity));
 const top=stocks.slice(0,8),bottom=stocks.slice(-8).reverse();
 const coverage=marketData.priceDays!=null?M.priceDays+' कारोबार दिन':(ser.length+' सूचक दिन');
 const asof=marketData.date||ser.at(-1)?.[0]||'–';
 root.innerHTML=`
 <style>
 #marketIntel{margin:0 0 16px}#marketIntel .mi-wrap{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px}
 #marketIntel .mi-head{display:flex;justify-content:space-between;gap:10px;align-items:start;flex-wrap:wrap;margin-bottom:12px}
 #marketIntel h3{margin:0;font-size:18px}#marketIntel .mi-muted{color:var(--mute);font-size:12px;line-height:1.7}
 #marketIntel .mi-kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:9px}
 #marketIntel .mi-kpi{background:var(--chip);border:1px solid var(--line);border-radius:10px;padding:11px;min-width:0}
 #marketIntel .mi-kpi small{display:block;color:var(--mute);font-size:12px}#marketIntel .mi-kpi b{font-size:17px;display:block;overflow-wrap:anywhere}
 #marketIntel .mi-grid{display:grid;grid-template-columns:1.1fr .9fr;gap:12px;margin-top:12px}
 #marketIntel .mi-panel{border:1px solid var(--line);border-radius:11px;padding:13px;min-width:0}
 #marketIntel .mi-panel h4{margin:0 0 8px;font-size:14px}
 #marketIntel canvas{width:100%;display:block}
 #marketIntel .mi-table{overflow:auto;max-height:360px}#marketIntel table{width:100%;border-collapse:collapse;font-size:12.5px}
 #marketIntel th,#marketIntel td{padding:7px 8px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}
 #marketIntel th:first-child,#marketIntel td:first-child{text-align:left}
 #marketIntel .mi-positive{color:var(--pos)}#marketIntel .mi-negative{color:var(--neg)}
 #marketIntel .mi-note{padding:10px 12px;background:var(--chip);border-radius:9px;margin-top:12px;font-size:12px;line-height:1.7;color:var(--mute)}
 #marketIntel .mi-empty{padding:16px;border:1px dashed var(--line);border-radius:10px;color:var(--mute)}
 @media(max-width:800px){#marketIntel .mi-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}#marketIntel .mi-grid{grid-template-columns:1fr}#marketIntel .mi-wrap{padding:13px}}
 </style>
 <div class="mi-wrap">
  <div class="mi-head"><div><h3>बजारको संरचनात्मक अवस्था</h3><div class="mi-muted">Trend regime · Breadth · Relative strength · Sector leadership · Volatility</div></div><div class="mi-muted">डाटा मिति: <b>${esc(asof)}</b> · इतिहास: ${esc(coverage)}</div></div>
  <div class="mi-kpis">
   <div class="mi-kpi"><small>बजार अवस्था</small><b>${esc(regime)}</b></div>
   <div class="mi-kpi"><small>बजार (proxy) · 20 दिन</small><b>${pct(r20)}</b></div>
   <div class="mi-kpi"><small>50 MA माथिका शेयर</small><b>${breadthVal==null?'–':n(breadthVal,1)+'%'}</b></div>
   <div class="mi-kpi"><small>20 दिने दैनिक अस्थिरता</small><b>${vol20==null?'–':n(vol20,2)+'%'}</b></div>
   <div class="mi-kpi"><small>प्रवृत्ति मिलान</small><b>${checks}/${[ma20,ma50,ma200].filter(x=>x!=null).length} MA माथि</b></div>
  </div>
  <div class="mi-grid">
   <div class="mi-panel"><h4>बजार सूचक — आधारभूत प्रवृत्ति</h4><canvas id="miTrend" height="210"></canvas><div class="mi-muted">सूचकको श्रृंखला 100 आधारमा सामान्यीकृत गरिएको छैन; अन्तिम मूल्य र समयगत दिशा मात्र देखाइएको छ।</div></div>
   <div class="mi-panel"><h4>बजार अवस्था कसरी तय भयो?</h4><p class="mi-muted">${why.map(esc).join(' · ')||'पर्याप्त तथ्याङ्क छैन'}.</p><div class="mi-note">यो वर्गीकरण 20/50/200 दिने औसत र 50-DMA Breadth मा आधारित वर्णनात्मक अवस्था हो। उपलब्ध इतिहास छोटो भए सम्बन्धित औसत देखाइँदैन। यसलाई कारोबारको संकेत वा भविष्यवाणी नमान्नुहोस्।</div><div class="mi-note">Volatility = पछिल्ला 20 उपलब्ध दैनिक सूचक प्रतिफलको नमुना मानक विचलन। यो जोखिमको एक मापन मात्र हो।</div></div>
  </div>
  <div class="mi-grid">
   <div class="mi-panel"><h4>क्षेत्रगत नेतृत्व — 20 दिनको परिवर्तन</h4><div class="mi-table"><table><thead><tr><th>क्षेत्र</th><th>20D %</th><th>60D %</th><th>50-DMA Breadth</th></tr></thead><tbody>${sectors.map(x=>'<tr><td>'+esc((typeof secShort==='function'?secShort(x.sector):x.sector))+'</td><td class="'+(x.r20>=0?'mi-positive':'mi-negative')+'">'+pct(x.r20)+'</td><td>'+pct(x.r60)+'</td><td>'+(x.pctAbove50==null?'–':n(x.pctAbove50,1)+'%')+'</td></tr>').join('')||'<tr><td colspan="4">डाटा छैन</td></tr>'}</tbody></table></div></div>
   <div class="mi-panel"><h4>20 दिनमा धेरै बढेका — सावधान</h4><div class="mi-muted">कम्पनीको 20 दिने परिवर्तनबाट बजारको परिवर्तन घटाइएको छ। <b>यो किन्ने सूची होइन:</b> NEPSE backtest मा छोटो अवधिमा धेरै बढेका शेयर पछि बजारभन्दा कमजोर रहे (6 महिनामा +50% बढेका 60 दिनमा −2.5%)। पछि लागेर नकिन्ने।</div><div class="mi-table"><table><thead><tr><th>कम्पनी</th><th>20D %</th><th>बजारभन्दा फरक</th></tr></thead><tbody>${top.map(x=>'<tr><td>'+esc(x.sym)+'</td><td>'+pct(x.r20)+'</td><td class="mi-positive">'+pct(x.excess)+'</td></tr>').join('')||'<tr><td colspan="3">पर्याप्त कम्पनी इतिहास छैन</td></tr>'}</tbody></table></div><div class="mi-muted" style="margin-top:8px">तुलनात्मक रूपमा कमजोर अन्तिम ८ कम्पनी</div><div class="mi-table"><table><thead><tr><th>कम्पनी</th><th>20D %</th><th>बजारभन्दा फरक</th></tr></thead><tbody>${bottom.map(x=>'<tr><td>'+esc(x.sym)+'</td><td>'+pct(x.r20)+'</td><td class="mi-negative">'+pct(x.excess)+'</td></tr>').join('')||'<tr><td colspan="3">डाटा छैन</td></tr>'}</tbody></table></div></div>
  </div>
  <div class="mi-note">डाटा स्रोत: Dashboard को प्रकाशित market.json र latest.json। सूचकको गणना उपलब्ध कम्पनी/सूचक इतिहासमा निर्भर हुन्छ। बजार पूँजीकरण भारित सूचक र आधिकारिक NEPSE Index बीच फरक हुन सक्छ; यसलाई स्पष्ट रूपमा proxy का रूपमा बुझ्नुहोस्। अनुपलब्ध तथ्याङ्कलाई शून्य मानिएको छैन।</div>
 </div>`;
 canvasLine($('#miTrend'),ser.slice(-120));
}
globalThis.renderMarketIntelligence=render;
const old=globalThis.initExtra;
if(typeof old==='function')globalThis.initExtra=function(){const r=old.apply(this,arguments);try{render()}catch(e){console.error('Market Intelligence render:',e)}return r};
globalThis.addEventListener('resize',()=>{if($('#marketIntel')&&$('#marketIntel').innerHTML)try{const s=((typeof M!=='undefined'&&M.capIndex)||[]).slice(-120);canvasLine($('#miTrend'),s)}catch(e){}});
})();