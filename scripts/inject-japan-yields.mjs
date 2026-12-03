import fs from 'node:fs';

/** Japan (and generic non-USA): full yield curve charts + pairwise diff under each */
let html = fs.readFileSync('index.html', 'utf8');

if (html.includes('function paintCountryYields')) {
  console.log('paintCountryYields already present');
} else {
  const block = `
<script>
/* Country yields 3M–30Y + Diff (Japan & others) */
function countryYieldLegs(ccy){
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
  if(typeof histories!=='undefined' && histories && histories[key]) return histories[key];
  if(typeof window!=='undefined' && window.histories && window.histories[key]) return window.histories[key];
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
function paintCountryYields(ccy){
  const root=document.querySelector('.country[data-id="'+ccy+'"] .country-yield-panel')
    || document.querySelector('#'+ccy+'-yield-panel');
  if(!root) return;
  const legs=countryYieldLegs(ccy);
  let pickA=root.getAttribute('data-pick-a')||'';
  let pickB=root.getAttribute('data-pick-b')||'';
  let html='<div class="name" style="grid-column:1/-1;font-weight:700;margin:8px 0 4px">Staatsanleihen · 3M–30Y (Historie + Differenz)</div>';
  for(const leg of legs){
    const pts=cySeries(leg.key);
    const last=pts.length?pts[pts.length-1]:null;
    const val=last?Number(last.value).toFixed(3)+'%':'—';
    const chart=pts.length&&typeof renderLineChart==='function'
      ? '<div class="yield-chart-wrap" role="button" tabindex="0" data-chart="'+ccy+'|'+leg.key+'|'+ccy+' '+leg.label+'" title="Chart vergrößern">'+renderLineChart(pts,{w:320,h:72})+'</div>'
      : '<div class="sparkempty">'+(pts.length?pts.length+' Punkte':'Keine Historie')+'</div>';
    const checkedA=pickA===leg.key?' checked':'';
    const checkedB=pickB===leg.key?' checked':'';
    html+='<div class="metric has-chart country-yield-leg" style="grid-column:1/-1">'
      +'<div class="name">'+ccy+' · '+leg.label+'</div>'
      +'<div class="value">'+val+'</div>'
      +'<div class="date">'+(last?('Stand '+last.period+' · '+pts.length+' Punkte'):'—')+'</div>'
      +chart
      +'<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px;font-size:12px">'
      +'<label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer"><input type="radio" name="cy-a-'+ccy+'" data-cy-pick="a" data-key="'+leg.key+'"'+checkedA+'/> A</label>'
      +'<label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer"><input type="radio" name="cy-b-'+ccy+'" data-cy-pick="b" data-key="'+leg.key+'"'+checkedB+'/> B</label>'
      +'</div></div>';
  }
  if(pickA && pickB && pickA!==pickB){
    const d=cyDiff(pickA,pickB);
    const labA=(legs.find(l=>l.key===pickA)||{}).label||pickA;
    const labB=(legs.find(l=>l.key===pickB)||{}).label||pickB;
    const last=d.length?d[d.length-1]:null;
    const chart=d.length&&typeof renderLineChart==='function'
      ? '<div class="yield-chart-wrap" role="button" tabindex="0" data-chart="'+ccy+'|diff-'+pickA+'-'+pickB+'|'+labA+'−'+labB+'">'+renderLineChart(d,{w:320,h:90})+'</div>'
      : '<div class="sparkempty">Keine gemeinsamen Datenpunkte</div>';
    html+='<div class="metric has-chart" style="grid-column:1/-1;border:1px solid #3a4556">'
      +'<div class="name">Differenz · '+labA+' − '+labB+'</div>'
      +'<div class="value">'+(last?Number(last.value).toFixed(3)+' pp':'—')+'</div>'
      +'<div class="date">'+(last?('Stand '+last.period+' · '+d.length+' Punkte'):'A und B wählen')+'</div>'
      +chart+'</div>';
  } else {
    html+='<div class="metric" style="grid-column:1/-1"><div class="name">Differenz</div><div class="date">Wähle A und B unter den Laufzeiten (wie USA Seite 7)</div></div>';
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
  document.querySelectorAll('.country[data-id]').forEach(card=>{
    const id=card.getAttribute('data-id');
    if(!id||id==='USA') return;
    const legs=countryYieldLegs(id);
    if(!legs.some(l=>cySeries(l.key).length)) return;
    let panel=card.querySelector('.country-yield-panel');
    if(!panel){
      panel=document.createElement('div');
      panel.className='country-yield-panel metrics';
      panel.style.cssText='grid-column:1/-1;display:grid;gap:8px;margin-top:8px';
      const metrics=card.querySelector('.metrics');
      if(metrics) metrics.after(panel);
      else card.appendChild(panel);
    }
    paintCountryYields(id);
  });
}
document.addEventListener('DOMContentLoaded',()=>setTimeout(ensureCountryYieldPanels,800));
setTimeout(ensureCountryYieldPanels,2000);
</script>
`;
  if (html.includes('</body>')) {
    html = html.replace('</body>', block + '\n</body>');
  } else {
    html += block;
  }
  fs.writeFileSync('index.html', html);
  console.log('injected country yield panels');
}
