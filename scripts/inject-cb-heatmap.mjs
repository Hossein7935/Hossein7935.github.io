import fs from 'fs';
import { execSync } from 'child_process';

/** Inject CB heatmap. Enlarge: div-grid (visible on iPad Safari), native dialog. */
let html = fs.readFileSync('index.html', 'utf8');

function ensureMainCss(h) {
  const styleMatch = h.match(/<style[^>]*>([\s\S]*?)<\/style>/);
  const hasRoot = styleMatch && styleMatch[1].includes(':root');
  if (hasRoot) return h;
  console.log('main CSS missing (:root) – restoring style from good base');
  let base = '';
  try {
    base = execSync('git show b9d928f1168a1077691008e344d5968c636056a6:index.html', {
      encoding: 'utf8',
      maxBuffer: 5e6
    });
  } catch {
    try {
      base = execSync(
        'curl -sL https://raw.githubusercontent.com/Hossein7935/Hossein7935.github.io/b9d928f1168a1077691008e344d5968c636056a6/index.html',
        { encoding: 'utf8', maxBuffer: 5e6 }
      );
    } catch (e) {
      console.error('could not load good base', e.message);
      return h;
    }
  }
  const baseStyle = base.match(/<style[^>]*>([\s\S]*?)<\/style>/);
  if (!baseStyle) return h;
  if (styleMatch) {
    h = h.replace(/<style[^>]*>[\s\S]*?<\/style>/, '<style>' + baseStyle[1] + '</style>');
  } else if (h.includes('</head>')) {
    h = h.replace('</head>', '<style>' + baseStyle[1] + '</style></head>');
  }
  return h;
}

html = ensureMainCss(html);

html = html.replace(/<style id="cbHeatmapCss">[\s\S]*?<\/style>/g, '');
html = html.replace(/<section id="cbHeatmap"[\s\S]*?<\/section>/g, '');
html = html.replace(/<div id="cbHmDlg"[\s\S]*?<\/div>\s*(?=<(?:script|section|\/body|dialog))/g, '');
html = html.replace(/<dialog id="cbHmDlg"[\s\S]*?<\/dialog>/g, '');
html = html.replace(
  /<script>\s*\(function\(\)\{[\s\S]*?render\.__cbHm[\s\S]*?<\/script>/g,
  ''
);

const css = `<style id="cbHeatmapCss">
.mw-top h1, header h1{font-size:1.35rem!important;line-height:1.2;margin:0}
.mw-nav svg, header .mw-nav svg, .mw-top .mw-nav svg{width:17px!important;height:17px!important;max-width:17px!important;max-height:17px!important;flex-shrink:0}
.mw-nav a{display:inline-flex;align-items:center;gap:8px;padding:8px 12px;border-radius:10px;text-decoration:none;color:var(--muted,#aab7cc);font:600 14px system-ui,sans-serif}
.mw-nav a[aria-current]{color:var(--accent,#74d4c4)}
.mw-top{display:flex;align-items:center;gap:clamp(16px,3vw,40px);flex-wrap:wrap}
.brand{font:700 1.35rem system-ui,sans-serif;text-decoration:none;color:var(--text,#edf3ff)}
.brand span{color:var(--accent,#74d4c4)}

#cbHeatmap{margin:2rem 0 3rem;padding:1rem 1.1rem;border:1px solid var(--line,#2a3548);border-radius:14px;background:var(--panel,#151c2c);cursor:pointer;-webkit-user-select:none;user-select:none}
#cbHeatmap:hover{outline:1px solid rgba(96,165,250,.35)}
#cbHeatmap h2{margin:0 0 .35rem;font-size:1.15rem;display:flex;align-items:center;gap:.5rem;flex-wrap:wrap}
#cbHeatmap h2 .hm-open{font-size:12px;font-weight:500;color:var(--muted,#9aa6b2);border:1px solid var(--line,#2a3548);border-radius:8px;padding:.15rem .55rem}
#cbHeatmap .hm-note{font-size:12px;color:var(--muted,#9aa6b2);margin:0 0 .75rem;line-height:1.4}
#cbHeatmap .hm-legend{display:flex;align-items:center;gap:8px;font-size:11px;color:var(--muted,#9aa6b2);margin-bottom:.6rem;flex-wrap:wrap}
#cbHeatmap .hm-legend i{display:inline-block;width:14px;height:14px;border-radius:3px}
#cbHeatmap .hm-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}
#cbHeatmap .hm-meta{font-size:11px;color:var(--muted,#9aa6b2);margin-top:.55rem}

/* Preview + dialog: div heatmap grid (works on iPad; empty <td> backgrounds often invisible) */
.hm-wrap{overflow:auto;-webkit-overflow-scrolling:touch;max-width:100%}
.hm-grid{display:grid;gap:2px;width:max-content;min-width:100%;align-items:stretch}
.hm-grid .hm-corner{position:sticky;left:0;z-index:3;background:var(--panel,#151c2c)}
.hm-grid .hm-mh{font-size:9px;color:var(--muted,#9aa6b2);text-align:center;padding:2px 0;min-width:14px;line-height:1.1;writing-mode:horizontal-tb}
.hm-grid .hm-lab{position:sticky;left:0;z-index:2;background:var(--panel,#151c2c);font-size:11px;font-weight:600;padding:0 8px 0 0;display:flex;align-items:center;white-space:nowrap;min-width:88px}
.hm-grid .hm-cell{width:14px;min-width:14px;height:22px;border-radius:2px;box-sizing:border-box;border:1px solid rgba(0,0,0,.15)}

dialog#cbHmDlg{
  border:1px solid var(--line,#2a3548);
  border-radius:14px;
  padding:0;
  width:min(96vw,1200px);
  max-width:96vw;
  max-height:92vh;
  background:var(--panel,#101827);
  color:var(--text,#edf3ff);
  box-shadow:0 20px 60px rgba(0,0,0,.55);
}
dialog#cbHmDlg::backdrop{background:rgba(0,0,0,.75)}
dialog#cbHmDlg .hd{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border-bottom:1px solid var(--line,#2a3548)}
dialog#cbHmDlg .hd h3{margin:0;font-size:1.05rem}
dialog#cbHmDlg .hd .hm-count{font-size:12px;color:var(--muted,#9aa6b2);font-weight:500}
dialog#cbHmDlg .hd button,#cbHmClose{border:1px solid var(--line,#2a3548);background:var(--control,#202c40);color:inherit;font:inherit;border-radius:8px;padding:6px 12px;cursor:pointer}
dialog#cbHmDlg .bd{overflow:auto;padding:10px 12px 16px;max-height:calc(92vh - 70px);-webkit-overflow-scrolling:touch}
dialog#cbHmDlg .hm-legend{display:flex;align-items:center;gap:8px;font-size:11px;color:var(--muted,#9aa6b2);margin:0 0 10px;flex-wrap:wrap}
dialog#cbHmDlg .hm-legend i{display:inline-block;width:14px;height:14px;border-radius:3px}
dialog#cbHmDlg .hm-empty{padding:1.5rem;color:var(--muted,#9aa6b2)}
dialog#cbHmDlg .hm-grid .hm-lab,dialog#cbHmDlg .hm-grid .hm-corner{background:var(--panel,#101827)}
dialog#cbHmDlg .hm-cell{width:16px;min-width:16px;height:26px}
</style>`;

const block = `
<section id="cbHeatmap" aria-label="Zentralbank-Bilanz Heatmap" title="Klicken zum Vergrößern">
  <h2>Zentralbank-Bilanzen · Heatmap <span class="hm-open">Klick = Vollansicht</span></h2>
  <p class="hm-note">Monatliche Änderung der Bilanzsumme (Fed, BoJ, EZB, BoE). <b>Grün</b> = Schrumpfung, <b>Gelb</b> = stabil, <b>Rot</b> = Ausweitung. Klick öffnet die <b>volle Historie</b>.</p>
  <div class="hm-legend">
    <span>Schrumpfung</span>
    <i style="background:#1b7a4a"></i><i style="background:#3d9b5f"></i><i style="background:#c9a227"></i><i style="background:#d97706"></i><i style="background:#c2410c"></i><i style="background:#9f1239"></i>
    <span>Ausweitung</span>
  </div>
  <div class="hm-scroll"><div id="cbHeatmapTable">Lade Heatmap …</div></div>
  <div class="hm-meta" id="cbHeatmapMeta"></div>
</section>
<dialog id="cbHmDlg" aria-label="Heatmap Vollansicht">
  <div class="hd"><h3>Zentralbank-Bilanzen · volle Historie <span class="hm-count" id="cbHmCount"></span></h3><button type="button" id="cbHmClose">Schließen</button></div>
  <div class="bd">
    <div class="hm-legend">
      <span>Schrumpfung</span>
      <i style="background:#1b7a4a"></i><i style="background:#3d9b5f"></i><i style="background:#c9a227"></i><i style="background:#d97706"></i><i style="background:#c2410c"></i><i style="background:#9f1239"></i>
      <span>Ausweitung</span>
    </div>
    <div id="cbHmDlgBody" class="hm-empty">Lade …</div>
  </div>
</dialog>
<script>
(function(){
  function colorFor(pct){
    if(pct==null||!Number.isFinite(pct)) return '#2a3548';
    var x = Math.max(-4, Math.min(4, pct)) / 4;
    if(x < 0){
      var g = Math.round(40 + (-x) * 100);
      return 'rgb(' + Math.round(20+(-x)*30) + ',' + g + ',' + Math.round(50+(-x)*20) + ')';
    }
    if(Math.abs(x) < 0.08) return 'rgb(180,160,60)';
    var r = Math.round(160 + x * 80);
    var gg = Math.round(140 - x * 100);
    return 'rgb(' + r + ',' + Math.max(20,gg) + ',' + Math.round(30 + (1-x)*20) + ')';
  }
  function getHm(){
    if(window.__cbHeat && window.__cbHeat.rows && window.__cbHeat.rows.length) return window.__cbHeat;
    try{
      if(typeof data === 'object' && data && data.heatmap && data.heatmap.cb) return data.heatmap.cb;
    }catch(e){}
    return window.__cbHeat || null;
  }
  function esc(s){
    return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
  }
  function allMonths(hm){
    var monthSet = {};
    (hm.rows||[]).forEach(function(r){
      (r.months||[]).forEach(function(m){
        if(m && m.month) monthSet[m.month]=1;
      });
    });
    return Object.keys(monthSet).sort();
  }
  /** Div-grid heatmap – reliable on iPad Safari */
  function buildGrid(hm, months, compact){
    if(!hm || !hm.rows || !months || !months.length){
      return '<p class="hm-empty">Keine Heatmap-Daten geladen.</p>';
    }
    var labW = compact ? 72 : 96;
    var cellW = compact ? 12 : 16;
    var cols = 'minmax('+labW+'px,'+labW+'px) repeat('+months.length+', '+cellW+'px)';
    var html = '<div class="hm-wrap"><div class="hm-grid" style="grid-template-columns:'+cols+'">';
    html += '<div class="hm-corner"></div>';
    months.forEach(function(m){
      var lab = compact ? m.slice(2,7).replace('-','/') : m.slice(2);
      html += '<div class="hm-mh" title="'+esc(m)+'">'+esc(lab)+'</div>';
    });
    hm.rows.forEach(function(r){
      var map = {};
      (r.months||[]).forEach(function(m){ map[m.month]=m; });
      html += '<div class="hm-lab">'+esc(r.name)+'</div>';
      months.forEach(function(m){
        var cell = map[m];
        var pct = cell && cell.pct;
        var title = r.name+' · '+m+(pct!=null && Number.isFinite(pct) ? (' · '+Number(pct).toFixed(2)+' %') : ' · k.A.');
        if(cell && cell.value!=null) title += ' · '+Math.round(Number(cell.value)).toLocaleString('de-DE');
        var bg = colorFor(pct);
        html += '<div class="hm-cell" style="background-color:'+bg+'" title="'+esc(title)+'"></div>';
      });
    });
    html += '</div></div>';
    return html;
  }
  function paint(){
    var root = document.getElementById('cbHeatmapTable');
    var meta = document.getElementById('cbHeatmapMeta');
    if(!root) return;
    var hm = getHm();
    if(!hm || !hm.rows || !hm.rows.length){
      root.textContent = 'Heatmap-Daten noch nicht geladen (nächster Auto-Update).';
      return;
    }
    var months = allMonths(hm);
    var preview = months.length > 96 ? months.slice(-96) : months;
    root.innerHTML = buildGrid(hm, preview, true);
    if(meta){
      meta.textContent = (hm.note||'') + ' · ' + months.length + ' Monate · ' +
        hm.rows.map(function(r){return r.id;}).join(', ') +
        (hm.updatedAt ? (' · Stand '+hm.updatedAt.slice(0,16).replace('T',' ')+' UTC') : '') +
        ' · Klick = Vollansicht';
    }
  }
  function fillDlg(){
    var body = document.getElementById('cbHmDlgBody');
    var cnt = document.getElementById('cbHmCount');
    if(!body) return false;
    var hm = getHm();
    if(!hm || !hm.rows || !hm.rows.length){
      body.innerHTML = '<p class="hm-empty">Keine Daten verfügbar.</p>';
      if(cnt) cnt.textContent = '';
      return false;
    }
    var months = allMonths(hm);
    body.innerHTML = buildGrid(hm, months, false);
    if(cnt) cnt.textContent = '('+months.length+' Monate · '+hm.rows.length+' Banken)';
    return months.length > 0;
  }
  function openDlg(){
    var dlg = document.getElementById('cbHmDlg');
    if(!dlg) return;
    function show(){
      fillDlg();
      try{
        if(typeof dlg.showModal === 'function'){
          if(!dlg.open) dlg.showModal();
        } else {
          dlg.setAttribute('open','');
        }
      }catch(e){
        try{ dlg.setAttribute('open',''); }catch(e2){}
      }
      // iOS: reflow after open so grid paints
      setTimeout(function(){ fillDlg(); }, 50);
      setTimeout(function(){ fillDlg(); }, 200);
    }
    if(getHm() && getHm().rows && getHm().rows.length){
      show();
      return;
    }
    var body = document.getElementById('cbHmDlgBody');
    if(body) body.innerHTML = '<p class="hm-empty">Daten werden geladen …</p>';
    try{
      if(typeof dlg.showModal === 'function'){ if(!dlg.open) dlg.showModal(); }
      else dlg.setAttribute('open','');
    }catch(e){}
    loadHm(function(){ show(); });
  }
  function closeDlg(){
    var dlg = document.getElementById('cbHmDlg');
    if(!dlg) return;
    try{
      if(typeof dlg.close === 'function') dlg.close();
      else dlg.removeAttribute('open');
    }catch(e){
      try{ dlg.removeAttribute('open'); }catch(e2){}
    }
  }
  function loadHm(cb){
    fetch('./data.json?hm='+Date.now(), {cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
      if(j && j.heatmap && j.heatmap.cb){
        window.__cbHeat = j.heatmap.cb;
        paint();
      }
      if(cb) cb();
    }).catch(function(){ if(cb) cb(); });
  }
  function boot(){
    if(getHm()){ paint(); return; }
    loadHm();
  }
  function bind(){
    var sec = document.getElementById('cbHeatmap');
    if(sec && !sec.__hmBound){
      sec.__hmBound = true;
      sec.addEventListener('click', function(e){
        if(e.target && e.target.closest && e.target.closest('a,button')) return;
        e.preventDefault();
        e.stopPropagation();
        openDlg();
      });
    }
    var clo = document.getElementById('cbHmClose');
    if(clo && !clo.__hmBound){
      clo.__hmBound = true;
      clo.addEventListener('click', function(e){
        e.preventDefault();
        e.stopPropagation();
        closeDlg();
      });
    }
    var dlg = document.getElementById('cbHmDlg');
    if(dlg && !dlg.__hmBound){
      dlg.__hmBound = true;
      dlg.addEventListener('click', function(e){ if(e.target === dlg) closeDlg(); });
    }
  }
  function start(){ boot(); bind(); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function(){ setTimeout(start, 100); });
  else setTimeout(start, 100);
  setTimeout(start, 800);
  setTimeout(start, 2500);
  try{
    if(typeof render === 'function' && !render.__cbHm){
      var o = render;
      render = function(){ var r=o.apply(this,arguments); setTimeout(start, 40); return r; };
      render.__cbHm = true;
    }
  }catch(e){}
})();
</script>
`;

if (html.includes('</head>')) {
  html = html.replace('</head>', css + '</head>');
} else {
  html = css + html;
}

if (html.includes('</body>')) {
  html = html.replace('</body>', block + '</body>');
} else {
  html += block;
}

fs.writeFileSync('index.html', html);
console.log('cb heatmap injected (div-grid enlarge for iPad)');
