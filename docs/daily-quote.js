// आजको भनाइ: हरेक दिन (नेपाल समयअनुसार) फेरिने लगानी सम्बन्धी भनाइ।
// भनाइ र स्रोत Wikiquote बाट जाँचिएको; फोटो Wikipedia बाट सिधै ब्राउजरमा लोड हुन्छ।
(function(){
const WQ='https://en.wikiquote.org/wiki/', WP='https://en.wikipedia.org/wiki/';
const P={
 graham:{n:'बेन्जामिन ग्राहम',e:'Benjamin Graham',r:'"मूल्य लगानी" का पिता, वारेन बफेटका गुरु',wp:'Benjamin_Graham',wq:'Benjamin_Graham'},
 buffett:{n:'वारेन बफेट',e:'Warren Buffett',r:'बर्कशायर ह्याथवेका अध्यक्ष, विश्वका चर्चित लगानीकर्ता',wp:'Warren_Buffett',wq:'Warren_Buffett'},
 lynch:{n:'पिटर लिन्च',e:'Peter Lynch',r:'फिडेलिटी म्यागेलन फन्डका पूर्व व्यवस्थापक',wp:'Peter_Lynch',wq:'Peter_Lynch'},
 bogle:{n:'जोन बोगल',e:'John C. Bogle',r:'भ्यानगार्डका संस्थापक, इन्डेक्स फन्डका अग्रज',wp:'John_C._Bogle',wq:'John_Bogle'},
 fisher:{n:'फिलिप फिशर',e:'Philip A. Fisher',r:'"ग्रोथ लगानी" का अग्रज लेखक',wp:'Philip_Arthur_Fisher',wq:'Philip_Arthur_Fisher'},
 keynes:{n:'जोन मेनार्ड केन्स',e:'John Maynard Keynes',r:'अर्थशास्त्री',wp:'John_Maynard_Keynes',wq:'John_Maynard_Keynes'},
 shilling:{n:'ए. ग्यारी शिलिङ',e:'A. Gary Shilling',r:'अमेरिकी अर्थशास्त्री',wp:'A._Gary_Shilling',wq:'John_Maynard_Keynes'},
 livermore:{n:'जेसी लिभरमोर',e:'Jesse Livermore',r:'२०औं शताब्दीका चर्चित शेयर कारोबारी',wp:'Jesse_Livermore',wq:'Jesse_Lauriston_Livermore'},
 anon:{n:'लेखक अज्ञात',e:'',r:'लगानीकर्ताहरूबीच चल्ने चुटकिला',wp:null,wq:null}
};
const Q=[
 ['anon','The stocks I bought at 52-week lows are now at 95-week lows.','मैले ५२ हप्ताको न्यूनतम मूल्यमा किनेका शेयर अहिले ९५ हप्ताकै न्यूनतममा पुगेका छन्।','सामाजिक सञ्जालमा चल्ने चुटकिला; मूल लेखक थाहा छैन'],
 ['buffett','Price is what you pay; value is what you get.','मूल्य भनेको तपाईंले तिर्ने रकम हो; मोल भनेको तपाईंले पाउने कुरा हो।','शेयरधनीलाई पत्र'],
 ['graham','Never buy a stock immediately after a substantial rise or sell one immediately after a substantial drop.','ठूलो वृद्धि भएलगत्तै शेयर नकिन्नुहोस्, र ठूलो गिरावट आएलगत्तै नबेच्नुहोस्।','The Intelligent Investor (1949), अध्याय २, पृ. ४३'],
 ['lynch','If you don\'t understand a company, if you can\'t explain it to a ten-year-old in 2 minutes or less, don\'t own it.','कुनै कम्पनी बुझ्नुहुन्न भने, दस वर्षको बच्चालाई दुई मिनेटभित्र बुझाउन सक्नुहुन्न भने, त्यसको शेयर नराख्नुहोस्।','Charlie Rose अन्तर्वार्ता, ४ मार्च १९९३'],
 ['buffett','The stock market is a no-called-strike game. You don\'t have to swing at everything — you can wait for your pitch.','शेयर बजारमा हरेक बलमा ब्याट घुमाउनैपर्ने बाध्यता छैन; आफूलाई मिल्ने बल आउञ्जेल पर्खन सकिन्छ।','बर्कशायर वार्षिक सभा १९९९ (The Tao of Warren Buffett मा उद्धृत)'],
 ['shilling','Markets can remain irrational a lot longer than you and I can remain solvent.','तपाईं र म आर्थिक रूपमा टिक्न सक्ने अवधिभन्दा बजार धेरै लामो समय तर्कहीन रहन सक्छ।','Forbes (1993); प्रायः केन्सको भनाइ भनिन्छ, तर स्रोत शिलिङकै हो'],
 ['graham','Wall Street has a few prudent principles; the trouble is that they are always forgotten when they are most needed.','वाल स्ट्रिटका केही विवेकी सिद्धान्त छन्; समस्या के हो भने सबैभन्दा खाँचो परेकै बेला ती बिर्सिन्छन्।','The Intelligent Investor (1973), अध्याय १६, पृ. २२५'],
 ['buffett','The stock market serves as a relocation center at which money is moved from the active to the patient.','शेयर बजार त्यस्तो ठाउँ हो जहाँ पैसा हतारिनेहरूबाट धैर्य गर्नेहरूतिर सर्छ।','शेयरधनीलाई पत्र'],
 ['bogle','Yes, the investor is often his own worst enemy.','हो, लगानीकर्ता प्रायः आफ्नै सबैभन्दा ठूलो शत्रु हुन्छ।','Financial Analysts of Philadelphia मा भाषण, १५ फेब्रुअरी २००१'],
 ['buffett','Wall Street is the only place that people ride to work in a Rolls Royce to get advice from those who take the subway.','वाल स्ट्रिट मात्र यस्तो ठाउँ हो जहाँ मानिस रोल्स रोयसमा चढेर सबवेमा आउनेहरूसँग सल्लाह लिन जान्छन्।','The Money Adventure (1998) मा उद्धृत'],
 ['graham','You may take it as an axiom that you cannot profit in Wall Street by continuously doing the obvious or the popular thing.','सबैले देखेको वा लोकप्रिय काम मात्र निरन्तर गरेर शेयर बजारमा नाफा कमाउन सकिँदैन, यसलाई नियम नै मान्नुहोस्।','The Intelligent Investor (1949), अध्याय १, पृ. १४'],
 ['buffett','Nothing sedates rationality like large doses of effortless money.','सजिलै आएको धेरै पैसाले जस्तो विवेकलाई अरू कुनै कुराले लठ्याउँदैन।','शेयरधनीलाई पत्र'],
 ['lynch','New companies will come along. That\'s what makes stocks go up.','नयाँ कम्पनीहरू आइरहन्छन्। त्यसैले शेयर बढ्छ।','Charlie Rose अन्तर्वार्ता, २८ अक्टोबर १९९७'],
 ['keynes','Successful investing is anticipating the anticipations of others.','सफल लगानी भनेको अरूले के अनुमान गर्छन् भन्ने अनुमान गर्नु हो।','उनको भनिएको (प्रत्यक्ष स्रोत भेटिएको छैन); Isms (2006) मा उद्धृत'],
 ['buffett','We don\'t get paid for activity, just for being right.','हामीलाई धेरै कारोबार गरेबापत होइन, सही भएबापत मात्र फाइदा हुन्छ।','बर्कशायर वार्षिक सभा १९९८'],
 ['graham','Good managements produce a good average market price, and bad managements produce bad market prices.','राम्रो व्यवस्थापनले राम्रो बजार मूल्य ल्याउँछ, खराब व्यवस्थापनले खराब मूल्य।','The Intelligent Investor (1949), अध्याय २, पृ. ४४'],
 ['livermore','The game of speculation is the most uniformly fascinating game in the world.','सट्टेबाजीको खेल संसारको सबैभन्दा लोभलाग्दो खेल हो।','How to Trade in Stocks (1940)'],
 ['buffett','Sooner or later the market mirrors the business.','ढिलोचाँडो बजारले व्यवसायकै छाया देखाउँछ।','Forbes अन्तर्वार्ता, १ नोभेम्बर १९७४'],
 ['fisher','Fortunes are sometimes made by those who appreciated the significance of what was happening early…','के भइरहेको छ भन्ने कुराको महत्त्व चाँडै बुझ्नेहरूले कहिलेकाहीँ ठूलो सम्पत्ति कमाउँछन्…','Paths to Wealth through Common Stocks (1960), अध्याय १'],
 ['buffett','…speculation is most dangerous when it looks easiest.','सट्टेबाजी सबैभन्दा सजिलो देखिएकै बेला सबैभन्दा खतरनाक हुन्छ।','अध्यक्षको पत्र, २०००'],
 ['lynch','When somebody says, \'Any idiot could run this joint,\' that\'s a plus as far as I\'m concerned.','कसैले "यो कम्पनी त जुनसुकै मूर्खले पनि चलाउन सक्छ" भन्छ भने मेरो विचारमा त्यो राम्रो संकेत हो।','One Up on Wall Street (1989)'],
 ['bogle','Beating the market is a zero-sum game for investors.','लगानीकर्ताहरूका लागि बजारलाई उछिन्नु शून्य-योगको खेल हो; एकको जित अर्काको हार हुन्छ।','प्रिन्स्टन विश्वविद्यालय, Gilbert Lecture, २१ फेब्रुअरी २०१३'],
 ['buffett','I make no attempt to forecast the general market — my efforts are devoted to finding undervalued securities.','म समग्र बजारको पूर्वानुमान गर्ने प्रयास गर्दिनँ; मेरो ध्यान सस्तोमा पाइने शेयर खोज्नमा हुन्छ।','साझेदारहरूलाई पत्र, २ नोभेम्बर १९५९'],
 ['graham','Investment is most intelligent when it is most businesslike.','लगानी सबैभन्दा व्यवसायजस्तो हुँदा नै सबैभन्दा बुद्धिमानी हुन्छ।','The Intelligent Investor (1973), अध्याय २०, पृ. २८६'],
 ['buffett','Confidence comes back one at a time, but fear is instantaneous.','विश्वास बिस्तारै एक-एक गरी फर्किन्छ, तर डर एकैछिनमा फैलिन्छ।','CNBC अन्तर्वार्ता, १२ सेप्टेम्बर २०१८'],
 ['graham','Stocks can be dynamite.','शेयर डाइनामाइट पनि बन्न सक्छ।','The Intelligent Investor (1949), अध्याय १, पृ. ८']
];
const css=`.dq{display:flex;gap:14px;align-items:flex-start;margin:12px 0 4px;padding:14px 16px;background:var(--card);border:1px solid var(--line);border-left:5px solid var(--acc);border-radius:12px}
.dq-ph{flex:0 0 64px;width:64px;height:64px;border-radius:50%;object-fit:cover;background:var(--chip);display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:700;color:var(--acc)}
.dq-b{flex:1;min-width:0}.dq-h{font-size:12px;color:var(--mute);display:flex;justify-content:space-between;gap:8px}
.dq-ne{font-size:18px;font-weight:600;margin:4px 0 2px;line-height:1.5}.dq-en{font-size:14px;color:var(--mute);font-style:italic}
.dq-who{font-size:14px;margin-top:6px}.dq-who a{color:var(--acc);text-decoration:none}.dq-src{font-size:12px;color:var(--mute)}
.dq-nx{background:none;border:1px solid var(--line);color:var(--mute);border-radius:8px;padding:0 8px;font:inherit;font-size:12px;cursor:pointer}
@media(max-width:600px){.dq-ph{flex-basis:48px;width:48px;height:48px;font-size:20px}.dq-ne{font-size:16px}}`;
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// नेपाल समय (UTC+5:45) अनुसार आजको दिन क्रमांक; २०२६-१२-१९ मा पहिलो भनाइ
const day=()=>Math.floor((Date.now()+345*60000)/86400000);
const START=Math.floor(Date.UTC(2026,11,19)/86400000);
let off=0;
function show(){
 const el=document.getElementById('dailyQuote');if(!el)return;
 const i=(((day()-START+off)%Q.length)+Q.length)%Q.length,[k,en,ne,src]=Q[i],p=P[k];
 const ini=p.e?p.e.split(' ').filter(w=>/^[A-Z]/.test(w)).map(w=>w[0]).slice(0,2).join(''):'😅';
 el.innerHTML=`<div class="dq"><div class="dq-ph" id="dqPh">${esc(ini)}</div><div class="dq-b">
 <div class="dq-h"><span>💬 ${off?'अर्को भनाइ':'आजको भनाइ'}</span><button class="dq-nx" type="button" id="dqNext">अर्को ›</button></div>
 <div class="dq-ne">"${esc(ne)}"</div><div class="dq-en">"${esc(en)}"</div>
 <div class="dq-who">— <b>${p.wq?`<a href="${WQ+p.wq}" target="_blank" rel="noopener">${esc(p.n)}</a>`:esc(p.n)}</b>${p.e?` (${esc(p.e)})`:''}, <span class="dq-src">${esc(p.r)}</span></div>
 <div class="dq-src">स्रोत: ${esc(src)}<span id="dqCr"></span></div></div></div>`;
 document.getElementById('dqNext').onclick=()=>{off++;show()};
 if(p.wp)photo(p.wp);
}
const cache={};
async function photo(t){
 try{let j=cache[t];if(!j){const r=await fetch('https://en.wikipedia.org/api/rest_v1/page/summary/'+encodeURIComponent(t));if(!r.ok)return;j=cache[t]=await r.json()}
  const u=j.thumbnail&&j.thumbnail.source;if(!u)return;const ph=document.getElementById('dqPh');if(!ph)return;
  const img=document.createElement('img');img.className='dq-ph';img.alt=t.replace(/_/g,' ');img.loading='lazy';img.src=u;img.onload=()=>ph.replaceWith(img);
  const cr=document.getElementById('dqCr');if(cr)cr.innerHTML=` · फोटो: <a href="${WP+t}" target="_blank" rel="noopener" style="color:inherit">Wikipedia</a>`;
 }catch(e){}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',show);else show();
})();
