'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const num = (x, digits=2) => Number.isFinite(x) ? x.toLocaleString('de-DE',{minimumFractionDigits:digits,maximumFractionDigits:digits}) : '–';
const day = d => new Date(d+'T12:00:00Z').toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});
const signed = n => !Number.isFinite(n) ? '–' : '<span class="'+(n<0?'bad':n>0?'good':'')+'">'+(n>0?'+':'')+num(n)+' %</span>';
const bar = n => '<span class="bar"><i style="width:'+Math.min(100,Math.max(0,Number(n)))+'%"></i></span>';
const has = (obj,key) => Object.prototype.hasOwnProperty.call(obj,key);
let data, symbols, selected, suggestions=[], cursor=-1, loading=false;
const latest = () => data.days[data.asof];

$('theme').onclick = () => {
  const root=document.documentElement;
  root.dataset.theme=root.dataset.theme==='light'?'dark':'light';
  try {localStorage.setItem('macrowatch-theme',root.dataset.theme)} catch {}
};

function spark(values,i) {
  if (!Array.isArray(values) || values.length<2 || !values.every(Number.isFinite)) return '<span class="muted">–</span>';
  const min=Math.min(...values), span=Math.max(...values)-min || 1;
  const path=values.map((p,j)=>(j?'L':'M')+(116*j/(values.length-1)).toFixed(1)+' '+(36-32*(p-min)/span).toFixed(1)).join('');
  const end=values.at(-1), id='fill'+i;
  return `<svg class="spark ${end>=0?'good':'bad'}" viewBox="0 0 116 40" preserveAspectRatio="none" role="img" aria-label="63 Schlusskurse, Veränderung ${num(end)} Prozent"><title>63 Schlusskurse · ${num(end)} %</title>
    <defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".23"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
    <path d="${path} L116 40 L0 40 Z" fill="url(#${id})" stroke="none"/><path d="${path}" vector-effect="non-scaling-stroke"/></svg>`;
}

function picks(){
  $('picks').innerHTML=Object.entries(latest().ideas).map(([t,a],i)=>`
    <button class="cols pick" data-t="${esc(t)}" aria-pressed="false">
      <span class="stock"><small>${i+1}</small><span><b>${esc(t)}</b><small class="truncate">${esc(a.name)}</small></span></span>
      ${spark(data.charts[t],i)}
      <span class="score">${num(a.score)}${bar(a.score)}</span>
    </button>`).join('') || '<p class="empty">Keine passende Aktie. Abwarten.</p>';
}
function option(o){
  if (!o) return '';
  const legs=o[1].map(([side,k,n])=>num(n,0)+' × '+(side==='C'?'Call':'Put')+' '+num(k)).join(' + ');
  return `<div class="explain"><b>${esc(o[0])}</b> · ${legs} USD · Verfall ${day(o[2])} · Paketlimit ${num(o[3])} USD vor Gebühren. Totalverlust der Prämie möglich.</div>`;
}
function detail(t,focus=false) {
  selected=t;
  document.querySelectorAll('.pick').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.t===t)));
  if(!t){$('detail').innerHTML='<h2>Einzelanalyse</h2><p class="explain">Gib oben einen Ticker oder Firmennamen ein.</p>';return}
  const [name,score,code,...factors]=data.stocks[t], a=latest().ideas[t];
  const reason=code===1?'Die Filter sind erfüllt. Andere Titel lagen vorn oder dieselbe Branche war schon vertreten.':
    code===2?'Trendfilter nicht erfüllt. Das Modell prüft den 200-Tage-Durchschnitt und den 6- und 12-Monats-Trend.':esc(data.reasons[code]);
  const plan=a?.plan;
  const labels=['Trend','Qualität','Stabilität','Liquidität'],weights=[35,35,20,10];
  $('detail').innerHTML=`
    <div class="pair"><div><h2>${esc(t)}</h2><div class="muted">${esc(name)}</div></div>
      <span class="big">${num(score)} <small>/ 100</small></span></div>
    ${a?`<p class="explain">In 6 Monaten ${signed(a.six)} · Positiver Gewinn und Cashflow. Der Kurs liegt über der 200-Tage-Linie.</p>`:''}
    ${plan?`<div class="plan"><b>Plan zur Eröffnung am ${day(latest().next)} · USD</b>
      <div class="levels"><div><small>Einstiegszone</small><strong>${num(plan[0])} – ${num(plan[1])}</strong></div>
      <div><small>Stopp</small><strong class="bad">${num(plan[2])}</strong></div>
      <div><small>Ziel</small><strong class="good">${num(plan[3])}</strong></div></div></div>`:
      `<div class="plan"><b>${score===null?'Keine Bewertung':a?'Beobachten':'Kein neuer Einstieg'}</b><div class="explain">${a?'In der Tagesauswahl, ohne neuen Kaufplan.':reason}</div></div>`}
    ${option(a?.option)}
    ${factors.length?`<h3>Modellbewertung</h3>
      ${factors.map((n,i)=>`<div class="factor"><span>${labels[i]}<small>${weights[i]} %</small></span>${bar(n)}<b>${num(n,0)}</b></div>`).join('')}
      <p class="bottom">Die Prozentangaben zeigen das Gewicht. Die Balken zeigen den Vergleich mit allen bewerteten Aktien auf einer Skala von 0 bis 100.</p>`:''}
    ${plan&&!a.option?'<p class="bottom">Kein bestätigter Optionsplan für diesen Titel.</p>':''}`;
  if(focus && matchMedia('(max-width: 800px)').matches) {
    $('detail').focus({preventScroll:true});$('detail').scrollIntoView({block:'start'});
  }
}
function selectStock(t) {
  closeMenu();$('hint').textContent='';$('q').value=t;
  detail(t,true);
}
$('picks').onclick=e=>{
  const b=e.target.closest('button');
  if(b){$('q').value='';$('hint').textContent='';detail(b.dataset.t,true)}
};

function closeMenu(){
  $('matches').hidden=true;$('q').setAttribute('aria-expanded','false');
  $('q').removeAttribute('aria-activedescendant');cursor=-1;suggestions=[];
}
const normalized = s => s.trim().toUpperCase().replace(/[-/]/g,'.');
function find(value){
  const q=normalized(value);
  if(!q||!data) return [];
  const matches=symbols.filter(t=>t.startsWith(q)||normalized(data.stocks[t][0]).includes(q));
  const order=t=>t===q?0:t.startsWith(q)?1:normalized(data.stocks[t][0]).startsWith(q)?2:3;
  return matches.sort((a,b)=>order(a)-order(b)||a.localeCompare(b)).slice(0,7);
}
function list(){
  $('hint').textContent='';closeMenu();suggestions=find($('q').value);
  if(!suggestions.length)return;
  $('matches').innerHTML=suggestions.map((t,i)=>`<div role="option" aria-selected="false" id="match${i}" data-t="${esc(t)}"><b>${esc(t)}</b><span class="truncate">${esc(data.stocks[t][0])}</span></div>`).join('');
  $('matches').hidden=false;$('q').setAttribute('aria-expanded','true');
}
$('q').oninput=list;
$('q').onkeydown=e=>{
  if(e.key==='Escape'){closeMenu();return}
  if(!['ArrowDown','ArrowUp'].includes(e.key))return;
  e.preventDefault();if(!suggestions.length)list();
  if(!suggestions.length)return;
  cursor=(cursor+(e.key==='ArrowDown'?1:cursor<0?0:-1)+suggestions.length)%suggestions.length;
  [...$('matches').children].forEach((el,i)=>el.setAttribute('aria-selected',String(cursor===i)));
  $('q').setAttribute('aria-activedescendant','match'+cursor);
};
$('matches').onpointerdown=e=>e.preventDefault();
$('matches').onclick=e=>{const el=e.target.closest('[data-t]');if(el)selectStock(el.dataset.t)};
$('q').onblur=closeMenu;
$('q').form.onsubmit=e=>{
  e.preventDefault();
  const q=normalized($('q').value), hits=find(q);
  const t=suggestions[cursor]||hits.find(t=>t===q||normalized(data.stocks[t][0])===q)||(hits.length===1&&q.length>=3&&normalized(data.stocks[hits[0]][0]).startsWith(q)?hits[0]:null);
  if(t)return selectStock(t);
  if(hits.length){$('q').focus();list();$('hint').textContent='Bitte einen Treffer auswählen.';return}
  closeMenu();$('hint').textContent=!data?'Noch keine Daten verfügbar.':!q?'Bitte Ticker oder Firma eingeben.':'Kein Treffer im letzten Scan von S&P 500 und Nasdaq.';
};

function trade(a) {
  if(!a.plan)return 'Nur beobachtet';
  const x=a.trade;
  if(!x)return 'Noch kein Ergebnis';
  if(x.status==='Verfallen')return `Kein Einstieg<small>Eröffnung ${num(x.open)} USD außerhalb der Zone</small>`;
  if(x.status==='Offen')return `Offen<small>Einstieg ${num(x.buy)} USD</small>`;
  return `${esc(x.status)} · ${signed(x.net)}<small>${num(x.buy)} → ${num(x.sell)} USD · ${day(x.end)}</small>`;
}
function historyView(){
  const d=data.days[$('date').value], evaluation=$('toggle').checked;
  const entries=Object.entries(d.ideas);
  const headers=evaluation?['Aktie','1 Tag','5 Tage','20 Tage','Simulierter Handel']:['Aktie','Punkte','Einstieg','Stopp','Ziel'];
  const rows=entries.map(([t,a])=>{
    const p=a.plan;
    const values=evaluation?[...[1,5,20].map(n=>signed(a.returns[n])),trade(a)]:
      [num(a.score),p?num(p[0])+'–'+num(p[1]):'Beobachten',num(p?.[2]),num(p?.[3])];
    return `<tr class="${evaluation?'evaluated':''}"><td><b>${esc(t)}</b><small class="truncate">${esc(a.name)}</small>${option(a.option)}</td>`+
      values.map((v,i)=>`<td class="${evaluation&&i===3?'wide':''}" data-label="${headers[i+1]}">${v}</td>`).join('')+'</tr>';
  }).join('');
  const note=evaluation?'Kursänderung ab dem bereinigten Schlusskurs des Signaltags nach 1, 5 und 20 US-Handelstagen. „–“ bedeutet noch offen oder keine Daten. Handelsergebnis nach Gebühren, nur bei tatsächlichem Einstieg in der Simulation.':
    'Aktienpläne für die Eröffnung am '+day(d.next)+' in USD. Nur bei Eröffnung innerhalb der Zone wird ein Kauf simuliert.';
  $('history').innerHTML=entries.length?`<table><thead><tr>${headers.map(s=>'<th scope="col">'+s+'</th>').join('')}</tr></thead><tbody>${rows}</tbody></table><div class="note">${note}</div>`:'<div class="empty">An diesem Tag gab es keine neue Idee.</div>';
}
$('date').onchange=historyView;$('toggle').onchange=historyView;

function render(next) {
  const previousDate=$('date').value, follow=!data||(previousDate===data.asof&&!$('toggle').checked);
  data=next;symbols=Object.keys(data.stocks);closeMenu();
  const total=symbols.filter(t=>Number.isFinite(data.stocks[t][1])).length;
  $('stats').textContent='S&P 500 und Nasdaq · '+num(symbols.length,0)+' geprüft · '+num(total,0)+' bewertet';
  $('asof').textContent=day(data.asof);
  picks();detail($('q').value===selected&&selected&&has(data.stocks,selected)?selected:Object.keys(latest().ideas)[0]);
  $('date').replaceChildren(...Object.keys(data.days).sort().reverse().map(d=>new Option(day(d),d)));
  if(!follow&&has(data.days,previousDate))$('date').value=previousDate;
  historyView();$('content').hidden=false;
}
async function refresh(){
  if(loading)return;
  loading=true;
  let message='';
  try{
    let next;
    for(const url of ['data.json','../docs/handel/data.json']){
      try{
        const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(18000)});
        if(!r.ok)continue;
        const obj=await r.json();
        if(obj.schema===1&&obj.days?.[obj.asof]?.ideas&&obj.stocks&&obj.charts&&(!data||obj.asof>=data.asof)){next=obj;break}
      }catch{}
    }
    if(!next)throw new Error();
    if(data?.asof!==next.asof)render(next);
    if(Date.now()>Date.parse(data.due)+90*60000)message='Die nächste Tagesauswertung steht noch aus. Gezeigt wird der Stand vom '+day(data.asof)+'.';
  }catch{
    if(!data)$('stats').textContent='Daten derzeit nicht verfügbar';
    message=data?'Aktualisierung fehlgeschlagen. Letzter Stand vom '+day(data.asof)+'.':'Die Handelsideen konnten nicht geladen werden. Die Seite versucht es automatisch erneut.';
  }finally{
    $('warning').textContent=message;$('warning').hidden=!message;loading=false;
  }
}
refresh();
setInterval(()=>{if(!document.hidden)refresh()},300000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
