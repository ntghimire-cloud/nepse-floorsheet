// Shared by the research and analysis pages: same colours as the main dashboard,
// and when opened inside the dashboard (iframe) hide the "back to dashboard" links.
(function(){
 const de=document.documentElement;
 try{const t=localStorage.getItem('nepseTheme');if(t)de.dataset.theme=t}catch(e){}
 const D="--bg:#0b1220;--card:#111a2e;--ink:#e6edf7;--mute:#93a3bb;--line:#1f2b44;--chip:#17223a;--acc:#60a5fa;--buy:#34d399;--watch:#fbbf24;--hold:#93a3bb;--sell:#f87171;--pos:#34d399;--neg:#f87171";
 const st=document.createElement('style');
 st.textContent=`:root{--bg:#f4f6fb;--card:#fff;--ink:#0f1b2d;--mute:#5b6b82;--line:#e3e8f0;--chip:#eef2f9;--acc:#1d4ed8;--buy:#059669;--watch:#d97706;--hold:#64748b;--sell:#dc2626;--pos:#059669;--neg:#dc2626}
@media(prefers-color-scheme:dark){:root:not([data-theme=light]){${D}}}:root[data-theme=dark]{${D}}
body{font-family:"Inter","Noto Sans Devanagari",system-ui,sans-serif;font-size:16px}
.embedded body{padding-bottom:10px}`;
 document.head.appendChild(st);
 if(window.self!==window.top){
  de.classList.add('embedded');
  const run=()=>{document.querySelectorAll('a[href]').forEach(a=>{const h=a.getAttribute('href')||'';
   if(/^(\.\/)?index\.html$/.test(h)||h==='./'||h==='/')a.style.display='none';
   else if(/^(\.\/)?index\.html[#?]/.test(h))a.target='_top';});
   document.querySelectorAll('.back,.toplink').forEach(a=>{if(/index\.html/.test(a.getAttribute('href')||''))a.style.display='none'});};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run);else run();
 }
})();
