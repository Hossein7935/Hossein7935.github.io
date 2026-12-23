'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const num = (x, digits=2) => Number.isFinite(x) ? x.toLocaleString('de-DE',{minimumFractionDigits:digits,maximumFractionDigits:digits}) : '–';
const day = d => new Date(d+'T12:00:00Z').toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'});
const signed = n => !Number.isFinite(n) ? '–' : '<span class="'+(n<0?'bad':n>0?'good':'')+'">'+(n>0?'+':'')+num(n)+' %</span>';
const bar = n => '<span class="bar"><i style="width:'+Math.min(100,Math.max(0,Number(n)))+'%"></i></span>';
const has = (obj,key) => Object.prototype.hasOwnProperty.call(obj,key);
let feedRoot="", data, symbols, selected, suggestions=[], cursor=-1, loading=false;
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
    <button class="cols pick" aria-haspopup="dialog" data-t="${esc(t)}" aria-pressed="false">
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
    ${a?chartButton(t,"Kurschart öffnen"):""}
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
    ${plan?'<p class="bottom"><a class="optJump" href="#optionen">'+(a.derivatives?.analysis||a.option?'Optionsidee ansehen →':'Optionsprüfung ansehen →')+'</a></p>':''}`;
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
  if(b){$('q').value='';$('hint').textContent='';detail(b.dataset.t);openChart(b.dataset.t,data.asof)}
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
    return `<tr data-t="${esc(t)}" class="${evaluation?'evaluated':''}"><td>${chartButton(t,t)}<small class="truncate">${esc(a.name)}</small>${option(a.option)}</td>`+
      values.map((v,i)=>`<td class="${evaluation&&i===3?'wide':''}" data-label="${headers[i+1]}">${v}</td>`).join('')+'</tr>';
  }).join('');
  const note=evaluation?'Kursänderung ab dem bereinigten Schlusskurs des Signaltags nach 1, 5 und 20 US-Handelstagen. „–“ bedeutet noch offen oder keine Daten. Handelsergebnis nach Gebühren, nur bei tatsächlichem Einstieg in der Simulation.':
    'Aktienpläne für die Eröffnung am '+day(d.next)+' in USD. Nur bei Eröffnung innerhalb der Zone wird ein Kauf simuliert.';
  $('history').innerHTML=entries.length?`<table><thead><tr>${headers.map(s=>'<th scope="col">'+s+'</th>').join('')}</tr></thead><tbody>${rows}</tbody></table><div class="note">${note}</div>`:'<div class="empty">An diesem Tag gab es keine neue Idee.</div>';
}
$('date').onchange=historyView;$('toggle').onchange=historyView;

// Die Tagesansicht enthält ausschließlich die Ergebnisse des datierten Vergleichs.
// Die vier Vorschlagsgruppen beziehen sich immer auf denselben letzten Signaltag.
function overview(){
  const session=latest(), ideas=Object.entries(session.ideas), setups=Object.entries(session.setups||{});
  $('summaryDate').textContent=day(data.asof);
  function show(id,lines,empty,warning=''){
    const link=$(id), label=link.dataset.label;
    const heading=document.createElement('span');
    heading.textContent=label;
    const list=document.createElement('small');
    list.textContent=lines.length?lines.join(' · '):empty;
    link.replaceChildren(heading,list);
    if(warning&&lines.length){
      const note=document.createElement('small');note.textContent=warning;link.append(note);
    }
  }
  show('stocksTab',ideas.map(([t,a])=>t+(a.plan?'':' (Beobachten)')),'Abwarten');
  for(const [id,kind] of [['shortTab','short'],['rangeTab','range']]){
    const lines=setups.filter(([,a])=>a.kind===kind).map(([t,a])=>kind==='range'?t+(a.side===1?' Long':' Short'):t);
    const warning=!session.setups?'Prüfung fehlt':session.setupErrors?'Daten unvollständig':'';
    show(id,lines,warning||'Abwarten',warning);
  }
  const lines=[], issues=new Set();
  for(const [t,a] of ideas){
    if(!a.plan)continue;
    const d=a.derivatives;
    if(a.option)lines.push(t+' · '+a.option[0]+' (simuliert)');
    if(d?.analysis&&(!d.purchase||JSON.stringify(d.analysis)!==JSON.stringify(d.purchase))){
      lines.push(t+' · '+d.analysis.name+' (Prüfidee)');
    }
    if(d?.state==='missing')issues.add('Kurse fehlen');
    else if(d?.state==='filtered')issues.add('Kursfilter nicht erfüllt');
    else if(d?.state==='error'||(!d&&!a.option))issues.add('Prüfung unvollständig');
  }
  const warning=[...issues].join(' · ');
  show('optionsTab',lines,warning?'Abwarten · '+warning:'Abwarten',warning);
}
$('instruments').addEventListener('click',event=>{
  const link=event.target.closest('a');
  if(!link||!data||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  if(link.id==='optionsTab'){$('optionDate').value=data.asof;optionView()}
  if(link.id==='shortTab'||link.id==='rangeTab'){
    $('dirDate').value=data.asof;
    if(link.hash===location.hash)directionView();
  }
  if(link.id==='stocksTab'){
    $('date').value=data.asof;historyView();
    $('q').value='';$('hint').textContent='';detail(Object.keys(latest().ideas)[0]);
  }
});
function instrumentView(){
  const tab=({'#short':'shortTab','#seitwaerts':'rangeTab','#optionen':'optionsTab'})[location.hash]||'stocksTab';
  $('equityPanel').hidden=tab!=='stocksTab';
  $('optionPanel').hidden=tab!=='optionsTab';
  $('directionPanel').hidden=tab!=='shortTab'&&tab!=='rangeTab';
  $('q').form.hidden=tab!=='stocksTab';
  document.querySelectorAll('#instruments a').forEach(el=>el.removeAttribute('aria-current'));
  $(tab).setAttribute('aria-current','page');
  document.title=$(tab).dataset.label+' · MacroWatch';
  if(data&&!$('directionPanel').hidden)directionView();
}
function directionView(){
  const date=$('dirDate').value, d=data.days[date], range=location.hash==='#seitwaerts';
  const entries=Object.entries(d.setups||{}).filter(([,a])=>a.kind===(range?'range':'short'));
  $('dirTitle').textContent=range?'Seitwärts':'Short';
  const explanation=range?'Am unteren Rand der Spanne auf steigende Kurse setzen, am oberen auf fallende. Ziel ist die Mitte der Spanne.':'Auf fallende Kurse setzen. Der Trend über sechs und zwölf Monate ist negativ und der Kurs liegt unter der 200-Tage-Linie.';
  const rows=entries.map(([t,a])=>{
    const [lo,hi,stop,target]=a.plan, r=a.result;
    let result='Eröffnung abwarten';
    if(r){
      result=esc(r.status);
      if(r.open)result+=' · Eröffnung außerhalb der Zone bei '+num(r.open)+' USD';
      if(r.entry)result+=' · Einstieg '+num(r.entry)+' USD';
      if(r.exit)result+=' · Ausstieg '+num(r.exit)+' USD am '+day(r.end)+' · '+signed(r.net);
    }else if(date!==data.asof)result='Noch kein Ergebnis';
    const reason=range?'Spanne der letzten 60 Sitzungen von '+num(a.band[0])+' bis '+num(a.band[1])+' USD. Die Mitte wurde '+num(a.crossings,0)+' Mal gekreuzt.':'Kursveränderung in sechs Monaten '+signed(a.six)+' · Schluss unter der 20-Tage-Linie.';
    return `<article class="dirIdea">
      <div class="pair">${chartButton(t,t)}<b class="${a.side===1?'good':'bad'}">${a.side===1?'Long ↗':'Short ↘'}</b></div>
      <div class="muted">${esc(a.name)} · ${num(a.close)} USD</div>
      <p class="explain">${reason}</p>
      <div class="plan"><b>Eröffnung am ${day(d.next)} · USD</b>
      <div class="levels"><div><small>Einstiegszone</small><strong>${num(lo)} – ${num(hi)}</strong></div>
      <div><small>Stopp</small><strong class="bad">${num(stop)}</strong></div>
      <div><small>Ziel</small><strong class="good">${num(target)}</strong></div></div></div>
      <p class="dirStatus">${result}</p></article>`;
  }).join('');
  $('dirResults').innerHTML=`<div class="optSummary"><b>${date!==data.asof?'Archiv · ':''}${day(date)} · ${entries.length?entries.length+(entries.length===1?' Idee':' Ideen'):'Abwarten'}</b>
    <p>${!d.setups?'Keine Auswertung für diesen Tag verfügbar.':explanation}</p>${d.setupErrors?'<p class="optRisk">Einzelne Kursreihen fehlen. Die Prüfung ist unvollständig.</p>':''}</div>
    <div class="dirGrid">${rows}</div>`;
}
$('dirDate').onchange=directionView;
$('dirResults').onclick=e=>{
  const b=e.target.closest('button[data-t]');
  if(b)openChart(b.dataset.t,$('dirDate').value);
};
window.addEventListener('hashchange',instrumentView);

function strategyCard(info,purchase,session){
  const short=info.legs.some(b=>b[2]<0);
  const legs=info.legs.map(([type,k,n])=>`${n>0?'Kauf':'Verkauf'} von ${num(Math.abs(n),0)} × ${type==='C'?'Call':'Put'} · Strike ${num(k,Number.isInteger(k*100)?2:3)} USD`);
  if(info.stock)legs.push('Kauf von 100 Aktien');
  const label=purchase?'Simulierter Kaufplan für den '+day(session):'Prüfidee · keine Order';
  const fact=(name,value)=>`<div><small>${name}</small><b>${value}</b></div>`;
  const compare=(label,m)=>`<div class="optCompare"><b>${label}</b><span>Ø ${num(m[0])} USD</span><span>${num(m[1],1)} % positiv</span><span>Randverlust ${num(m[2])} USD</span></div>`;
  return `<article class="optIdea">
    <small>${label}</small>
    <h3>${esc(info.name)} · Verfall ${day(info.expiry)}</h3>
    <p>${legs.join('<br>')}</p>
    <div class="optFacts">
      ${fact(purchase?'Paketlimit':info.net<0?'Nettogutschrift':'Nettoaufwand',num(Math.abs(info.net))+' USD')}
      ${fact('Modellkosten',num(info.fees)+' USD')}
      ${fact('Max. Verlust bei Verfall','<span class="bad">'+num(info.loss)+' USD</span>')}
    </div>
    <details><summary>Vergleich mit der Aktie · ${num(info.windows,0)} Testzeiträume</summary>
      ${compare('Strategie',info.strategy)}${compare('Aktienplan',info.equity)}
      <p class="optNote">Durchschnitt und Anteil positiver Ergebnisse zeigen jeweils die schwächere der beiden Testhälften. Der Randverlust ist der mittlere Verlust der schlechtesten 5 % aller Fälle. Die Strategie enthält einen zusätzlichen Abschlag von 1 USD je Kontrakt im Test.</p>
    </details>
    <p class="optRisk">Kleine Stichprobe. Der Verlust bei Verfall setzt die vollständige Abwicklung aller Beine voraus und enthält die Modellkosten.${short?' Bei verkauften Optionen kann eine vorzeitige Zuteilung den Verlust erhöhen.':''}${purchase?' Das Limit ist kein Ausführungskurs. Das Papierdepot simuliert keine Ausübung.':''}</p>
  </article>`;
}
function optionView(){
  const date=$('optionDate').value, session=data.days[date];
  const items=Object.entries(session.ideas).filter(([,a])=>a.plan);
  const signal=a=>Boolean(a.derivatives?.analysis||a.option);
  items.sort(([,a],[,b])=>Number(signal(b))-Number(signal(a)));
  const found=items.filter(([,a])=>signal(a)).length;
  const states={missing:'Optionskurse fehlen',filtered:'Kurs- oder Liquiditätsfilter nicht erfüllt',
    error:'Vergleich ausgefallen',risk:'Risikoprüfung nicht bestanden',none:'Kein Vorteil gegenüber der Aktie'};
  const rows=items.map(([t,a])=>{
    const d=a.derivatives||{};
    const same=d.purchase&&d.analysis&&JSON.stringify(d.purchase)===JSON.stringify(d.analysis);
    const status=a.option?'Simulierter Kaufplan':d.analysis?'Prüfidee':states[d.state]||'Keine verifizierte Auswertung';
    return `<div class="optRow">
      <div class="optName">${chartButton(t,t)}<span class="truncate">${esc(a.name)}</span></div>
      <span class="optStatus ${signal(a)?'good':''}">${esc(status)}</span>
      <button class="optExternal" data-t="${esc(t)}" aria-haspopup="dialog" aria-label="Aktienchart für ${esc(t)}">Aktienchart ↗</button>
      ${d.purchase?strategyCard(d.purchase,true,session.next):a.option?'<article class="optIdea">'+option(a.option)+'<p class="optNote">Kein bestätigter Szenarienvergleich verfügbar.</p></article>':''}
      ${d.analysis&&!same?strategyCard(d.analysis,false,session.next):''}
    </div>`;
  }).join('');
  let message='Keine neue Aktienposition für eine Optionsprüfung.';
  if(items.length){
    const missing=items.filter(([,a])=>a.derivatives?.state==='missing').length;
    message=missing===items.length?'Für alle '+items.length+' Aktienpläne fehlen überprüfbare Geld- und Briefkurse.':
      items.length+' Aktienpläne · '+found+' mit Prüfidee oder simuliertem Kaufplan'+(missing?' · '+missing+' ohne Optionskurse':'');
  }
  $('optionResults').innerHTML=`<div class="optSummary">
    <b class="${found?'good':''}">${date!==data.asof?'Archiv · ':''}${found?'Optionsideen für '+found+(found===1?' Aktie':' Aktien'):'Abwarten'} · ${day(date)}</b>
    <p>${message}</p></div>${rows}`;
}
$('detail').addEventListener('click',e=>{
  if(e.target.closest('.optJump')){$('optionDate').value=data.asof;optionView();$('instruments').scrollIntoView()}
});
$('optionDate').onchange=optionView;
$('optionResults').onclick=e=>{
  const b=e.target.closest('button[data-t]');
  if(b)openChart(b.dataset.t,$('optionDate').value);
};

function render(next) {
  const priorDir=$('dirDate').value;
  $('dirDate').replaceChildren(...Object.keys(next.days).sort().reverse().map(d=>new Option(day(d),d)));
  if(data&&priorDir!==data.asof&&has(next.days,priorDir))$('dirDate').value=priorDir;
  const prior=$('optionDate').value, wasLatest=!data||prior===data.asof;
  const previousDate=$('date').value, follow=!data||(previousDate===data.asof&&!$('toggle').checked);
  data=next;symbols=Object.keys(data.stocks);closeMenu();
  const total=symbols.filter(t=>Number.isFinite(data.stocks[t][1])).length;
  $('stats').textContent='S&P 500 und Nasdaq · '+num(symbols.length,0)+' geprüft · '+num(total,0)+' bewertet';
  $('asof').textContent=day(data.asof);
  picks();detail($('q').value===selected&&selected&&has(data.stocks,selected)?selected:Object.keys(latest().ideas)[0]);
  $('date').replaceChildren(...Object.keys(data.days).sort().reverse().map(d=>new Option(day(d),d)));
  if(!follow&&has(data.days,previousDate))$('date').value=previousDate;
  $('optionDate').replaceChildren(...Object.keys(data.days).sort().reverse().map(d=>new Option(day(d),d)));
  if(!wasLatest&&has(data.days,prior))$('optionDate').value=prior;
  historyView();optionView();overview();instrumentView();$('content').hidden=false;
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
        if(obj.schema===1&&obj.days?.[obj.asof]?.ideas&&obj.stocks&&obj.charts&&(!data||obj.asof>=data.asof)){feedRoot=url.slice(0,-"data.json".length);next=obj;break}
      }catch{}
    }
    if(!next)throw new Error();
    if(data?.asof!==next.asof)render(next);
    if(Date.now()>Date.parse(data.due)+90*60000)message='Die nächste Depotsimulation steht aus. Die Handelspläne unten stammen vom '+day(data.asof)+'.';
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

// Historische Tagesideen behalten die Kursreihe vom jeweiligen Signaltag.
function chartButton(t,label) {
  return `<button class="chartLink" data-t="${esc(t)}" aria-label="Kurschart für ${esc(t)} öffnen" aria-haspopup="dialog">${esc(label)}<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2 3v14h16M5 12l4-5 3 3 6-7"/></svg></button>`;
}
$('history').onclick=e=>{
  const row=e.target.closest('tr[data-t]');
  if(row)openChart(row.dataset.t,$('date').value);
};
$('detail').onclick=e=>{
  const button=e.target.closest('.chartLink');
  if(button)openChart(button.dataset.t,data.asof);
};
const dialog=$('chart'), plot=$('plot');
let activeChart, cachedDay, coords, pointerIndex;
$('chartClose').onclick=()=>dialog.close();
dialog.onclick=e=>{
  if(e.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
};
dialog.onclose=()=>{activeChart=null;coords=null};
async function loadDay(date,supplement){
  const suffix=supplement?'-extra':'';
  if(cachedDay?.asof===date&&cachedDay.suffix===suffix)return cachedDay;
  for(const base of new Set([feedRoot,'','../docs/handel/'])){
    try{
      const response=await fetch(base+'kurse/'+date+suffix+'.json',{signal:AbortSignal.timeout(12000)});
      if(!response.ok)continue;
      const d=await response.json();
      if(d.asof!==date||!Array.isArray(d.dates)||d.dates.length>1400||d.dates.at(-1)!==date||!d.cents)continue;
      if(!d.dates.every((v,i)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&(!i||v>d.dates[i-1])))continue;
      d.suffix=suffix;cachedDay=d;
      return d;
    }catch{}
  }
}
async function openChart(t,date){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!data.days[date])return;
  const session=data.days[date], extra=has(session.setups||{},t);
  if(!extra&&!has(session.ideas,t))return;
  const idea=extra?session.setups[t]:session.ideas[t];
  const state={date,t,idea,months:12};
  activeChart=state;coords=null;
  $('chartBody').hidden=true;
  $('chartState').textContent='Kursverlauf wird geladen …';
  $('chartTitle').textContent=t+' · Kursverlauf';
  $('chartName').textContent=idea.name;
  if(!dialog.open)dialog.showModal();
  const d=await loadDay(date,extra&&session.extraArchive);
  if(activeChart!==state||!dialog.open)return;
  const prices=d?.cents[t];
  if(!Array.isArray(prices)||prices.length!==d.dates.length||!prices.at(-1)||
      !prices.every(p=>p===null||Number.isSafeInteger(p)&&p>0)||prices.filter(Boolean).length<2){
    $('chartState').textContent='Für diese Idee liegen am '+day(date)+' keine verifizierten historischen Kurse vor.';
    return;
  }
  state.dates=d.dates;
  state.prices=prices.map(p=>p===null?null:p/100);
  $('chartState').textContent='';
  $('chartBody').hidden=false;
  $('chartPlan').hidden=!idea.plan;
  $('showPlan').checked=true;
  if(idea.plan){
    const [lo,hi,stop,target]=idea.plan;
    $('planLegend').innerHTML=`<span class="zone">Einstieg ${num(lo)} – ${num(hi)}</span>
      <span class="bad">Stopp ${num(stop)}</span><span class="good">Ziel ${num(target)}</span>`;
  }
  $('chartFoot').textContent='Schlusskurse in USD bis zum Signal vom '+day(date)+' · Ohne Dividenden · Yahoo Finance';
  dialog.scrollTop=0;
  drawChart();
}
$('ranges').onclick=e=>{
  const b=e.target.closest('button');
  if(b&&activeChart){activeChart.months=Number(b.dataset.m);drawChart()}
};
$('showPlan').onchange=drawChart;
new ResizeObserver(()=>{if(dialog.open&&activeChart?.prices)drawChart()}).observe(plot);

function drawChart(){
  const {dates,prices,months,idea,date,t}=activeChart;
  const w=plot.clientWidth,h=plot.clientHeight;
  if(w<100||h<100)return;
  clearQuote();
  $('ranges').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.m===months)));
  // Begrenze den Monatswechsel auf den letzten Kalendertag des Zielmonats.
  const start=new Date(date+'T00:00:00Z'), dom=start.getUTCDate();
  start.setUTCMonth(start.getUTCMonth()-months+1,0);
  start.setUTCDate(Math.min(dom,start.getUTCDate()));
  const cutoff=start.toISOString().slice(0,10);
  const from=dates.findIndex((d,i)=>d>=cutoff&&prices[i]!==null);
  const values=prices.slice(from), labels=dates.slice(from), valid=values.filter(p=>p!==null);
  const last=values.at(-1), change=100*(last/values[0]-1);
  $('lastPrice').textContent=num(last)+' USD';
  $('periodReturn').innerHTML=valid.length>1?signed(change):'';
  $('period').textContent=day(labels[0])+' – '+day(date)+' · '+num(valid.length,0)+' Kurse'+
    (valid.length<values.length?' · mit Lücken':'');
  const plan=$('showPlan').checked?idea.plan:null;
  const all=valid.concat(plan||[]), low=Math.min(...all),high=Math.max(...all);
  const margin=Math.max((high-low)*.085,.02);
  const bottom=Math.max(0,low-margin),top=high+margin;
  const left=5,right=w-12-num(top).length*(w<480?6.6:7.6),base=h-33;
  const x=i=>left+(right-left)*i/Math.max(1,values.length-1);
  const y=p=>base-(base-10)*(p-bottom)/(top-bottom);
  const color=change<0?'var(--bad)':'var(--accent)';
  const path=[];
  let line='',first=0;
  for(let i=0;i<values.length;i++){
    if(values[i]===null)continue;
    if(!line)first=i;
    line+=(line?'L':'M')+x(i).toFixed(2)+' '+y(values[i]).toFixed(2);
    if(values[i+1]==null){
      path.push(`<path fill="url(#chartShade)" d="${line}L${x(i)} ${base}H${x(first)}Z"/><path stroke="${color}" stroke-width="1.85" d="${line}"/>`);
      line='';
    }
  }
  let svg=`<defs><linearGradient id="chartShade" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".24"/><stop offset="1" stop-color="${color}" stop-opacity=".01"/></linearGradient></defs>`;
  const ticks=h<280?4:5;
  for(let i=0;i<=ticks;i++){
    const price=bottom+(top-bottom)*i/ticks;
    svg+=`<path stroke="var(--line)" stroke-width="1" d="M${left} ${y(price)}H${right}"/><text x="${w-1}" text-anchor="end" y="${y(price)+4}">${num(price)}</text>`;
  }
  const format=new Intl.DateTimeFormat('de-DE',months<=3?{day:'2-digit',month:'2-digit',timeZone:'UTC'}:{month:'short',year:'2-digit',timeZone:'UTC'});
  const count=Math.min(values.length,Math.max(2,Math.floor((right-left)/86)+1),7);
  for(let n=0;n<count;n++){
    const i=Math.round(n*(values.length-1)/Math.max(count-1,1));
    svg+=`<text x="${x(i)}" y="${h-7}" text-anchor="${n===0?'start':n===count-1?'end':'middle'}">${esc(format.format(new Date(labels[i])))}</text>`;
  }
  if(plan){
    const [lo,hi,stop,target]=plan;
    const guide=(value,c)=>`<path class="${c}" stroke="currentColor" stroke-width="1.2" stroke-dasharray="5 5" d="M${left} ${y(value)}H${right}"/>`;
    svg+=`<rect class="zone" fill="currentColor" opacity=".13" x="${left}" y="${y(hi)}" width="${right-left}" height="${Math.max(1,y(lo)-y(hi))}"/>`;
    svg+=guide(stop,'bad')+guide(target,'good')+guide((hi+lo)/2,'zone');
  }
  svg+=path.join('')+`<circle cx="${x(values.length-1)}" cy="${y(last)}" r="4.3" stroke="var(--panel)" stroke-width="1.5" fill="${color}"/>`;
  $('priceLine').innerHTML=svg;
  $('priceLine').setAttribute('aria-label',t+', '+$('period').textContent+', zuletzt '+num(last)+' USD');
  coords={values,labels,x,y,left,right};
}
function clearQuote(){
  pointerIndex=null;
  $('quote').hidden=$('crosshair').hidden=true;
}
function quote(i){
  if(!coords)return;
  const {values,labels,x,y}=coords;
  i=Math.max(0,Math.min(i,values.length-1));
  pointerIndex=i;
  const tip=$('quote'),hair=$('crosshair'),price=values[i];
  tip.textContent=day(labels[i])+' · '+(price===null?'Keine Daten':num(price)+' USD');
  tip.hidden=hair.hidden=false;
  hair.style.left=x(i)+'px';
  hair.firstElementChild.hidden=price===null;
  hair.firstElementChild.style.top=(y(price)-10)+'px';
  tip.style.left=Math.min(plot.clientWidth-tip.offsetWidth,Math.max(0,x(i)-tip.offsetWidth/2))+'px';
  tip.style.top=(price!==null&&y(price)<58?y(price)+18:0)+'px';
}
plot.onpointerdown=plot.onpointermove=e=>{
  if(!coords)return;
  const {values,left,right}=coords;
  quote(Math.round((e.clientX-plot.getBoundingClientRect().left-left)/(right-left)*(values.length-1)));
};
plot.onpointerleave=e=>{if(e.pointerType==='mouse')clearQuote()};
plot.onblur=clearQuote;
plot.onkeydown=e=>{
  if(!coords)return;
  const end=coords.values.length-1;
  const keys={ArrowLeft:(pointerIndex??end)-1,ArrowRight:(pointerIndex??-1)+1,Home:0,End:end};
  if(has(keys,e.key)){e.preventDefault();quote(keys[e.key])}
};

// Eigener Datenstand, unabhängig von den simulierten Depotbuchungen.
let vier=null, laedtVier=false;
function zeichneVier(){
  if(!vier)return;
  const h=$('vierH').value;
  $('vierTag').textContent=day(vier.asof);
  const alt=Date.now()>Date.parse(vier.due)+90*60000;
  $('vierInfo').textContent=(alt?'Archivstand · neue Auswertung ausstehend · ':'')+
    num(vier.checked,0)+' geprüft · '+num(vier.eligible,0)+' erfüllen die Filter · '+
    vier.items.filter(x=>x.forecast).length+' Modellprognosen';
  const liste=top=>vier.items.filter(x=>x.top===top).map(x=>{
    const f=x.forecast?.[h],p=f?.p;
    const ok=Array.isArray(p)&&p.length===3&&p.every(v=>Number.isFinite(v)&&v>=0&&v<=1);
    const label=ok&&Math.max(...p)>.5?['Abwärts','Seitwärts','Aufwärts'][p.indexOf(Math.max(...p))]:'Unklar';
    return '<div class="vierRow"><div><b>'+esc(x.ticker)+'</b> · '+num(x.score)+' Pkt.<small class="truncate">'+esc(x.name)+'</small></div>'+
      (ok?'<div class="vierProbs">'+p.map((v,i)=>'<span>'+['Ab','Seit','Auf'][i]+' <b>'+num(v*100,1)+' %</b></span>').join('')+'</div><small>'+label+(f.warn===true?' · erhöhte Abwärtsgefahr':'')+'</small>':'<small>Kursdaten unvollständig</small>')+'</div>';
  }).join('')||'<p class="muted">Keine weiteren Treffer</p>';
  $('vierListe').innerHTML='<div><h3>Tagesauswahl</h3>'+liste(true)+'</div><div><h3>Weitere Beobachtungswerte</h3>'+liste(false)+'</div>';
  $('vier').hidden=false;
}
$('vierH').onchange=zeichneVier;
async function ladeVier(){
  if(laedtVier)return;
  laedtVier=true;
  try{
    for(const url of ['prognose40.json','../docs/handel/prognose40.json']){
      try{
        const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(15000)});
        if(!r.ok)continue;
        const obj=await r.json();
        if(obj.version!=='4.0'||!/^\d{4}-\d{2}-\d{2}$/.test(obj.asof)||!Array.isArray(obj.items)||obj.items.length>10||!Number.isFinite(Date.parse(obj.due)))continue;
        if(!vier||obj.asof>=vier.asof)vier=obj;
        zeichneVier();return;
      }catch{}
    }
    $('vierInfo').textContent=vier?'Aktualisierung fehlgeschlagen · letzter Stand vom '+day(vier.asof):'Prognosen momentan nicht verfügbar';
  }finally{laedtVier=false}
}
ladeVier();
setInterval(()=>{if(!document.hidden)ladeVier()},300000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)ladeVier()});
