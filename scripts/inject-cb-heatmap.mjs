import fs from 'fs';

/** Inject CB balance-sheet heatmap at bottom of overview (before </body>) */
let html = fs.readFileSync('index.html', 'utf8');

if (html.includes('id="cbHeatmap"')) {
  console.log('cb heatmap already present');
  process.exit(0);
}

const css = `
#cbHeatmap{margin:2rem 0 3rem;padding:1rem 1.1rem;border:1px solid var(--line,#2a3548);border-radius:14px;background:var(--panel,#151c2c)}
#cbHeatmap h2{margin:0 0 .35rem;font-size:1.15rem}
#cbHeatmap .hm-note{font-size:12px;color:var(--muted,#9aa6b2);margin:0 0 .75rem;line-height:1.4}
#cbHeatmap .hm-legend{display:flex;align-items:center;gap:8px;font-size:11px;color:var(--muted,#9aa6b2);margin-bottom:.6rem;flex-wrap:wrap}
#cbHeatmap .hm-legend i{display:inline-block;width:14px;height:14px;border-radius:3px}
#cbHeatmap .hm-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}
#cbHeatmap table{border-collapse:collapse;font-size:11px;min-width:640px;width:100%}
#cbHeatmap th,#cbHeatmap td{padding:4px 3px;text-align:center;border:1px solid rgba(127,140,160,.15)}
#cbHeatmap th{font-weight:600;color:var(--muted,#9aa6b2);position:sticky;top:0}
#cbHeatmap td.hm-lab{text-align:left;white-space:nowrap;padding-right:8px;font-weight:600;position:sticky;left:0;background:var(--panel,#151c2c);z-index:1}
#cbHeatmap td.hm-cell{width:18px;min-width:14px;height:22px;cursor:default}
#cbHeatmap .hm-meta{font-size:11px;color:var(--muted,#9aa6b2);margin-top:.55rem}
`;

const block = `
<section id="cbHeatmap" aria-label="Zentralbank-Bilanz Heatmap">
  <h2>Zentralbank-Bilanzen · Heatmap</h2>
  <p class="hm-note">Monatliche Änderung der Bilanzsumme (Fed, BoJ, EZB, BoE). <b>Grün</b> = Schrumpfung, <b>Gelb</b> = stabil, <b>Rot</b> = Ausweitung — je stärker die Änderung, desto intensiver die Farbe. Daten werden automatisch aktualisiert.</p>
  <div class="hm-legend">
    <span>Schrumpfung</span>
    <i style="background:#1b7a4a"></i><i style="background:#3d9b5f"></i><i style="background:#c9a227"></i><i style="background:#d97706"></i><i style="background:#c2410c"></i><i style="background:#9f1239"></i>
    <span>Ausweitung</span>
  </div>
  <div class="hm-scroll"><div id="cbHeatmapTable">Lade Heatmap …</div></div>
  <div class="hm-meta" id="cbHeatmapMeta"></div>
</section>
<script>
(function(){
  function colorFor(pct){
    if(pct==null||!Number.isFinite(pct)) return 'rgba(127,140,160,.12)';
    // map -3% .. +3% onto green→yellow→red (stronger = stronger color)
    var x = Math.max(-4, Math.min(4, pct)) / 4; // -1..1
    if(x < 0){
      // green intensity
      var g = Math.round(40 + (-x) * 100);
      return 'rgb(' + Math.round(20+(-x)*30) + ',' + g + ',' + Math.round(50+(-x)*20) + ')';
    }
    if(Math.abs(x) < 0.08) return 'rgb(180,160,60)';
    var r = Math.round(160 + x * 80);
    var gg = Math.round(140 - x * 100);
    return 'rgb(' + r + ',' + Math.max(20,gg) + ',' + Math.round(30 + (1-x)*20) + ')';
  }
  function paint(){
    var root = document.getElementById('cbHeatmapTable');
    var meta = document.getElementById('cbHeatmapMeta');
    if(!root) return;
    var hm = (typeof data !== 'undefined' && data && data.heatmap && data.heatmap.cb) || (window.__MW_DATA && window.__MW_DATA.heatmap && window.__MW_DATA.heatmap.cb);
    // Also accept payload shape where heatmap is top-level after load from data.json
    if(!hm && typeof histories !== 'undefined' && window.heatmapCb) hm = window.heatmapCb;
    if(!hm || !hm.rows || !hm.rows.length){
      // try reading from embedded last fetch via data.json fields on data object
      try{
        if(window.__cbHeat){ hm = window.__cbHeat; }
      }catch(e){}
    }
    if(!hm || !hm.rows || !hm.rows.length){
      root.textContent = 'Heatmap-Daten noch nicht geladen (nächster Auto-Update).';
      return;
    }
    // union of months
    var monthSet = {};
    hm.rows.forEach(function(r){ (r.months||[]).forEach(function(m){ monthSet[m.month]=1; }); });
    var months = Object.keys(monthSet).sort();
    // show last ~72 months for readability
    if(months.length > 72) months = months.slice(-72);
    var html = '<table><thead><tr><th></th>';
    months.forEach(function(m){
      var lab = m.slice(2,7); // YY-MM shorter
      html += '<th title="'+m+'">'+lab.replace('-','/')+'</th>';
    });
    html += '</tr></thead><tbody>';
    hm.rows.forEach(function(r){
      var map = {};
      (r.months||[]).forEach(function(m){ map[m.month]=m; });
      html += '<tr><td class="hm-lab">'+r.name+'</td>';
      months.forEach(function(m){
        var cell = map[m];
        var pct = cell && cell.pct;
        var title = r.name+' · '+m+(pct!=null ? (' · '+pct.toFixed(2)+' %') : ' · k.A.');
        if(cell && cell.value!=null) title += ' · Stand '+Number(cell.value).toLocaleString('de-DE');
        html += '<td class="hm-cell" style="background:'+colorFor(pct)+'" title="'+title.replace(/"/g,'')+'"></td>';
      });
      html += '</tr>';
    });
    html += '</tbody></table>';
    root.innerHTML = html;
    if(meta){
      meta.textContent = (hm.note||'') + (hm.updatedAt ? (' · Stand '+hm.updatedAt.slice(0,16).replace('T',' ')+' UTC') : '');
    }
  }
  function boot(){
    // Prefer data.heatmap from in-page data object after MacroWatch loads data.json
    function pull(){
      try{
        if(typeof data === 'object' && data && data.heatmap && data.heatmap.cb){
          paint();
          return true;
        }
      }catch(e){}
      return false;
    }
    if(pull()) return;
    // fetch data.json directly so heatmap works even if main data shape differs
    fetch('data.json', {cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
      if(j && j.heatmap && j.heatmap.cb){
        try{ if(typeof data === 'object' && data) data.heatmap = j.heatmap; }catch(e){}
        window.__cbHeat = j.heatmap.cb;
        paint();
      } else paint();
    }).catch(function(){ paint(); });
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function(){ setTimeout(boot, 200); });
  else setTimeout(boot, 200);
  setTimeout(boot, 1500);
  setTimeout(boot, 4000);
  // re-paint after main render
  try{
    if(typeof render === 'function' && !render.__cbHm){
      var o = render;
      render = function(){ var r=o.apply(this,arguments); setTimeout(boot, 50); return r; };
      render.__cbHm = true;
    }
  }catch(e){}
})();
</script>
`;

if (html.includes('</style>')) {
  html = html.replace('</style>', css + '</style>');
} else {
  html = html.replace('</head>', '<style>' + css + '</style></head>');
}

if (html.includes('</body>')) {
  html = html.replace('</body>', block + '</body>');
} else {
  html += block;
}

fs.writeFileSync('index.html', html);
console.log('cb heatmap injected');
