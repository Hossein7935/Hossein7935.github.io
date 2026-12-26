import fs from 'fs';
import { execSync } from 'child_process';

/** Inject CB balance-sheet heatmap at bottom of overview + enlarge on click.
 *  CRITICAL: never delete the main <style> block (only own #cbHeatmapCss).
 */
let html = fs.readFileSync('index.html', 'utf8');

// If main theme CSS was wiped by an earlier bad inject, restore from known-good base CSS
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
    // Replace broken first style content with good :root CSS, keep any later tags
    h = h.replace(/<style[^>]*>[\s\S]*?<\/style>/, '<style>' + baseStyle[1] + '</style>');
  } else if (h.includes('</head>')) {
    h = h.replace('</head>', '<style>' + baseStyle[1] + '</style></head>');
  }
  return h;
}

html = ensureMainCss(html);

// Remove ONLY previous heatmap inject artifacts (not the main stylesheet)
html = html.replace(/<style id="cbHeatmapCss">[\s\S]*?<\/style>/g, '');
html = html.replace(/<section id="cbHeatmap"[\s\S]*?<\/section>/g, '');
html = html.replace(/<div id="cbHmDlg"[\s\S]*?<\/div>\s*(?=<script>)/g, '');
// Remove previous heatmap IIFE script (marker __cbHm)
html = html.replace(
  /<script>\s*\(function\(\)\{[\s\S]*?render\.__cbHm[\s\S]*?<\/script>/g,
  ''
);

const css = `<style id="cbHeatmapCss">
#cbHeatmap{margin:2rem 0 3rem;padding:1rem 1.1rem;border:1px solid var(--line,#2a3548);border-radius:14px;background:var(--panel,#151c2c);cursor:pointer}
#cbHeatmap:hover{outline:1px solid rgba(96,165,250,.35)}
#cbHeatmap h2{margin:0 0 .35rem;font-size:1.15rem;display:flex;align-items:center;gap:.5rem;flex-wrap:wrap}
#cbHeatmap h2 .hm-open{font-size:12px;font-weight:500;color:var(--muted,#9aa6b2);border:1px solid var(--line,#2a3548);border-radius:8px;padding:.15rem .55rem}
#cbHeatmap .hm-note{font-size:12px;color:var(--muted,#9aa6b2);margin:0 0 .75rem;line-height:1.4}
#cbHeatmap .hm-legend{display:flex;align-items:center;gap:8px;font-size:11px;color:var(--muted,#9aa6b2);margin-bottom:.6rem;flex-wrap:wrap}
#cbHeatmap .hm-legend i{display:inline-block;width:14px;height:14px;border-radius:3px}
#cbHeatmap .hm-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}
#cbHeatmap table{border-collapse:collapse;font-size:11px;min-width:640px;width:100%}
#cbHeatmap th,#cbHeatmap td{padding:4px 3px;text-align:center;border:1px solid rgba(127,140,160,.15)}
#cbHeatmap th{font-weight:600;color:var(--muted,#9aa6b2)}
#cbHeatmap td.hm-lab{text-align:left;white-space:nowrap;padding-right:8px;font-weight:600;position:sticky;left:0;background:var(--panel,#151c2c);z-index:1}
#cbHeatmap td.hm-cell{width:14px;min-width:10px;height:22px}
#cbHeatmap .hm-meta{font-size:11px;color:var(--muted,#9aa6b2);margin-top:.55rem}
#cbHmDlg{position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;padding:12px;background:rgba(0,0,0,.72)}
#cbHmDlg.open{display:flex}
#cbHmDlg .box{background:var(--panel,#101827);border:1px solid var(--line,#2a3548);border-radius:14px;max-width:min(98vw,1400px);max-height:92vh;width:100%;display:flex;flex-direction:column;overflow:hidden}
#cbHmDlg .hd{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border-bottom:1px solid var(--line,#2a3548)}
#cbHmDlg .hd h3{margin:0;font-size:1.05rem}
#cbHmDlg .hd button{border:0;background:transparent;color:inherit;font-size:22px;line-height:1;cursor:pointer;padding:4px 8px}
#cbHmDlg .bd{overflow:auto;padding:10px 12px 16px;-webkit-overflow-scrolling:touch}
#cbHmDlg table{border-collapse:collapse;font-size:10px;width:max-content;min-width:100%}
#cbHmDlg th,#cbHmDlg td{padding:3px 2px;text-align:center;border:1px solid rgba(127,140,160,.12)}
#cbHmDlg th{font-weight:600;color:var(--muted,#9aa6b2);position:sticky;top:0;background:var(--panel,#101827);z-index:2}
#cbHmDlg td.hm-lab{text-align:left;white-space:nowrap;padding-right:8px;font-weight:600;position:sticky;left:0;background:var(--panel,#101827);z-index:1}
#cbHmDlg td.hm-cell{width:11px;min-width:8px;height:20px}
#cbHmDlg .hm-legend{display:flex;align-items:center;gap:8px;font-size:11px;color:var(--muted,#9aa6b2);margin:0 0 8px;flex-wrap:wrap}
#cbHmDlg .hm-legend i{display:inline-block;width:14px;height:14px;border-radius:3px}
</style>`;

const block = `
<section id="cbHeatmap" aria-label="Zentralbank-Bilanz Heatmap" title="Klicken zum Vergrößern – volle Historie">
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
<div id="cbHmDlg" role="dialog" aria-modal="true" aria-label="Heatmap Vollansicht">
  <div class="box">
    <div class="hd"><h3>Zentralbank-Bilanzen · volle Historie</h3><button type="button" id="cbHmClose" aria-label="Schließen">×</button></div>
    <div class="bd">
      <div class="hm-legend">
        <span>Schrumpfung</span>
        <i style="background:#1b7a4a"></i><i style="background:#3d9b5f"></i><i style="background:#c9a227"></i><i style="background:#d97706"></i><i style="background:#c2410c"></i><i style="background:#9f1239"></i>
        <span>Ausweitung</span>
      </div>
      <div id="cbHmDlgBody">…</div>
    </div>
  </div>
</div>
<script>
(function(){
  function colorFor(pct){
    if(pct==null||!Number.isFinite(pct)) return 'rgba(127,140,160,.12)';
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
    try{
      if(typeof data === 'object' && data && data.heatmap && data.heatmap.cb) return data.heatmap.cb;
    }catch(e){}
    return window.__cbHeat || null;
  }
  function buildTable(hm, months, compact){
    var html = '<table><thead><tr><th></th>';
    months.forEach(function(m){
      var lab = compact ? m.slice(2,7).replace('-','/') : m.slice(0,7);
      html += '<th title="'+m+'">'+lab+'</th>';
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
        html += '<td class="hm-cell" style="background:'+colorFor(pct)+'" title="'+title.replace(/\"/g,'')+'"></td>';
      });
      html += '</tr>';
    });
    html += '</tbody></table>';
    return html;
  }
  function allMonths(hm){
    var monthSet = {};
    hm.rows.forEach(function(r){ (r.months||[]).forEach(function(m){ monthSet[m.month]=1; }); });
    return Object.keys(monthSet).sort();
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
    root.innerHTML = buildTable(hm, preview, true);
    if(meta){
      meta.textContent = (hm.note||'') + ' · ' + months.length + ' Monate gesamt' +
        (hm.updatedAt ? (' · Stand '+hm.updatedAt.slice(0,16).replace('T',' ')+' UTC') : '') +
        ' · Klick = Vollansicht';
    }
  }
  function openDlg(){
    var hm = getHm();
    if(!hm || !hm.rows) return;
    var months = allMonths(hm);
    var body = document.getElementById('cbHmDlgBody');
    if(body) body.innerHTML = buildTable(hm, months, false);
    var dlg = document.getElementById('cbHmDlg');
    if(dlg){ dlg.classList.add('open'); document.body.style.overflow='hidden'; }
  }
  function closeDlg(){
    var dlg = document.getElementById('cbHmDlg');
    if(dlg){ dlg.classList.remove('open'); document.body.style.overflow=''; }
  }
  function boot(){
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
    fetch('data.json', {cache:'no-store'}).then(function(r){return r.json()}).then(function(j){
      if(j && j.heatmap && j.heatmap.cb){
        try{ if(typeof data === 'object' && data) data.heatmap = j.heatmap; }catch(e){}
        window.__cbHeat = j.heatmap.cb;
        paint();
      } else paint();
    }).catch(function(){ paint(); });
  }
  function bind(){
    var sec = document.getElementById('cbHeatmap');
    if(sec && !sec.__hmBound){
      sec.__hmBound = true;
      sec.addEventListener('click', function(e){
        if(e.target && e.target.closest && e.target.closest('a')) return;
        openDlg();
      });
    }
    var clo = document.getElementById('cbHmClose');
    if(clo && !clo.__hmBound){
      clo.__hmBound = true;
      clo.addEventListener('click', function(e){ e.stopPropagation(); closeDlg(); });
    }
    var dlg = document.getElementById('cbHmDlg');
    if(dlg && !dlg.__hmBound){
      dlg.__hmBound = true;
      dlg.addEventListener('click', function(e){ if(e.target === dlg) closeDlg(); });
      document.addEventListener('keydown', function(e){ if(e.key === 'Escape') closeDlg(); });
    }
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function(){ setTimeout(boot, 200); setTimeout(bind, 250); });
  else { setTimeout(boot, 200); setTimeout(bind, 250); }
  setTimeout(boot, 1500);
  setTimeout(boot, 4000);
  setTimeout(bind, 500);
  try{
    if(typeof render === 'function' && !render.__cbHm){
      var o = render;
      render = function(){ var r=o.apply(this,arguments); setTimeout(boot, 50); setTimeout(bind, 80); return r; };
      render.__cbHm = true;
    }
  }catch(e){}
})();
</script>
`;

// Insert CSS before </head> (own tag – never touch main style)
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
console.log('cb heatmap injected (safe CSS + enlarge)');
