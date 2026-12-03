import fs from 'node:fs';

/**
 * Non-USA full yield curve (3M–30Y) + A/B diff.
 * Country cards are <section class="country"> without data-id — id comes from .code
 */
let html = fs.readFileSync('index.html', 'utf8');

const MARKER = 'function paintCountryYields';

// Always replace previous inject block if present
if (html.includes(MARKER)) {
  const start = html.indexOf('<script>\n/* Country yields');
  const start2 = html.indexOf('<script>\n/* Country yields 3M');
  const s = start >= 0 ? start : start2;
  if (s >= 0) {
    const end = html.indexOf('</script>', s);
    if (end > s) {
      html = html.slice(0, s) + html.slice(end + '</script>'.length);
      console.log('removed old country-yield inject');
    }
  }
}

const block = `
<script>
/* Country yields 3M–30Y + Diff — attaches to section.country */
function countryYieldLegs(ccy){
  // DE uses DEU-y3m… from ECB fetch; others JPN-y3m…
  return [
    {tenor:'3M', key:ccy+'-y3m', label:'3M'},
    {tenor:'1Y', key:ccy+'-y1y', label:'1Y'},
    {tenor:'2Y', key:ccy+'-y2y', label:'2Y'},
    {tenor:'5Y', key:ccy+'-y5y', label:'5Y'},
    {tenor:'10Y', key:ccy+'-y10y', label:'10Y'},
    {tenor:'30Y', key:ccy+'-y30y', label:'30Y'}
  ];
}
function cySeries(key){
  try{
    if(typeof histories!=='undefined' && histories && Array.isArray(histories[key]) && histories[key].length)
      return histories[key];
  }catch(e){}
  try{
    if(window.histories && Array.isArray(window.histories[key])) return window.histories[key];
  }catch(e){}
  return [];
}
function cyDiff(aKey,bKey){
  const a=cySeries(aKey), b=cySeries(bKey);
  if(!a.length||!b.length) return [];
  const mb=new Map(b.map(p=>[String(p.period).slice(0,10), Number(p.value)]));
  const out=[];
  for(const p of a){
    const d=String(p.period).slice(0,10);
    if(!mb.has(d)) continue;
    out.push({period:d, value: Math.round((Number(p.value)-mb.get(d))*10000)/10000});
  }
  return out;
}
function countryIdFromCard(card){
  if(!card) return '';
  if(card.getAttribute('data-id')) return card.getAttribute('data-id');
  const code=card.querySelector('.code');
  return code ? String(code.textContent||'').trim() : '';
}
function paintCountryYields(ccy){
  const cards=[...document.querySelectorAll('section.country')];
  const card=cards.find(c=>countryIdFromCard(c)===ccy);
  if(!card) return;
  let root=card.querySelector('.country-yield-panel');
  if(!root){
    root=document.createElement('div');
    root.className='country-yield-panel metrics';
    root.style.cssText='grid-column:1/-1;display:grid;gap:8px;margin-top:10px;width:100%';
    const metrics=card.querySelector('.metrics');
    if(metrics) metrics.after(root);
    else card.appendChild(root);
  }
  const legs=countryYieldLegs(ccy);
  let pickA=root.getAttribute('data-pick-a')||'';
  let pickB=root.getAttribute('data-pick-b')||'';
  let html='<div class="name" style="grid-column:1/-1;font-weight:700;margin:8px 0 4px">Staatsanleihen · 3M · 1Y · 2Y · 5Y · 10Y · 30Y</div>';
  let any=false;
  for(const leg of legs){
    const pts=cySeries(leg.key);
    if(!pts.length) continue;
    any=true;
    const last=pts[pts.length-1];
    const val=Number(last.value).toFixed(3)+'%';
    const chart=typeof renderLineChart==='function'
      ? '<div class="yield-chart-wrap" role="button" tabindex="0" data-chart="'+ccy+'|'+leg.key+'|'+ccy+' '+leg.label+'" title="Chart vergrößern">'+renderLineChart(pts,{w:Math.min(360, (root.clientWidth||320)),h:80})+'</div>'
      : '<div class="sparkempty">'+pts.length+' Punkte</div>';
    const checkedA=pickA===leg.key?' checked':'';
    const checkedB=pickB===leg.key?' checked':'';
    html+='<div class="metric has-chart country-yield-leg" style="grid-column:1/-1">'
      +'<div class="name">'+ccy+' · '+leg.label+'</div>'
      +'<div class="value">'+val+'</div>'
      +'<div class="date">Stand '+last.period+' · '+pts.length+' Punkte</div>'
      +chart
      +'<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:6px;font-size:13px">'
      +'<label style="display:inline-flex;align-items:center;gap:6px;min-height:36px;cursor:pointer"><input type="radio" name="cy-a-'+ccy+'" data-cy-pick="a" data-key="'+leg.key+'"'+checkedA+' style="width:18px;height:18px"/> A (minus)</label>'
      +'<label style="display:inline-flex;align-items:center;gap:6px;min-height:36px;cursor:pointer"><input type="radio" name="cy-b-'+ccy+'" data-cy-pick="b" data-key="'+leg.key+'"'+checkedB+' style="width:18px;height:18px"/> B</label>'
      +'</div></div>';
  }
  if(!any){
    html+='<div class="metric" style="grid-column:1/-1"><div class="date">Noch keine Laufzeit-Historie für '+ccy+'</div></div>';
  } else if(pickA && pickB && pickA!==pickB){
    const d=cyDiff(pickA,pickB);
    const labA=(legs.find(l=>l.key===pickA)||{}).label||pickA;
    const labB=(legs.find(l=>l.key===pickB)||{}).label||pickB;
    const last=d.length?d[d.length-1]:null;
    const chart=d.length&&typeof renderLineChart==='function'
      ? '<div class="yield-chart-wrap" role="button" tabindex="0" data-chart="'+ccy+'|diff|'+labA+'-'+labB+'">'+renderLineChart(d,{w:Math.min(360,(root.clientWidth||320)),h:100})+'</div>'
      : '<div class="sparkempty">Keine gemeinsamen Datenpunkte (Historie baut sich täglich auf)</div>';
    html+='<div class="metric has-chart" style="grid-column:1/-1;border:1px solid #3a4556">'
      +'<div class="name">Differenz · '+labA+' − '+labB+'</div>'
      +'<div class="value">'+(last?Number(last.value).toFixed(3)+' pp':'—')+'</div>'
      +'<div class="date">'+(last?('Stand '+last.period+' · '+d.length+' Punkte'):'Warte auf gemeinsame Tage')+'</div>'
      +chart+'</div>';
  } else {
    html+='<div class="metric" style="grid-column:1/-1"><div class="name">Differenz</div><div class="date">A und B bei zwei Laufzeiten wählen → Chart A−B</div></div>';
  }
  root.innerHTML=html;
  root.querySelectorAll('input[data-cy-pick]').forEach(inp=>{
    inp.addEventListener('change',()=>{
      const which=inp.getAttribute('data-cy-pick');
      const key=inp.getAttribute('data-key');
      if(which==='a') root.setAttribute('data-pick-a', key);
      if(which==='b') root.setAttribute('data-pick-b', key);
      paintCountryYields(ccy);
    });
  });
}
function ensureCountryYieldPanels(){
  document.querySelectorAll('section.country').forEach(card=>{
    const id=countryIdFromCard(card);
    if(!id||id==='USA') return;
    card.setAttribute('data-id', id);
    const legs=countryYieldLegs(id);
    if(!legs.some(l=>cySeries(l.key).length)) return;
    paintCountryYields(id);
  });
}
// Hook render() so panels reappear after every grid rebuild
(function hookRender(){
  if(typeof render!=='function' || render.__cyHook) return;
  const orig=render;
  const wrapped=function(){
    const r=orig.apply(this, arguments);
    try{ setTimeout(ensureCountryYieldPanels, 50); }catch(e){}
    return r;
  };
  wrapped.__cyHook=true;
  try{ render=wrapped; }catch(e){ window.render=wrapped; }
})();
document.addEventListener('DOMContentLoaded', function(){
  setTimeout(ensureCountryYieldPanels, 400);
  setTimeout(ensureCountryYieldPanels, 1500);
  setTimeout(ensureCountryYieldPanels, 3500);
});
setTimeout(ensureCountryYieldPanels, 800);
setTimeout(ensureCountryYieldPanels, 2500);
</script>
`;

if (html.includes('</body>')) {
  html = html.replace('</body>', block + '\n</body>');
} else {
  html += block;
}
fs.writeFileSync('index.html', html);
console.log('injected country yield panels (section.country / .code)');
