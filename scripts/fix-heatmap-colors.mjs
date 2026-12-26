import fs from 'fs';

for (const f of ['scripts/inject-cb-heatmap.mjs', 'index.html']) {
  if (!fs.existsSync(f)) continue;
  let t = fs.readFileSync(f, 'utf8');
  const before = t;
  t = t.replaceAll(
    '<b>Grün</b> = Schrumpfung, <b>Gelb</b> = stabil, <b>Rot</b> = Ausweitung.',
    '<b>Grün</b> = Ausweitung, <b>Gelb</b> = stabil, <b>Rot</b> = Schrumpfung.'
  );
  t = t.replaceAll(
    '<span>Schrumpfung</span>\n    <i style="background:#1b7a4a"></i><i style="background:#3d9b5f"></i><i style="background:#c9a227"></i><i style="background:#d97706"></i><i style="background:#c2410c"></i><i style="background:#9f1239"></i>\n    <span>Ausweitung</span>',
    '<span>Ausweitung</span>\n    <i style="background:#1b7a4a"></i><i style="background:#3d9b5f"></i><i style="background:#c9a227"></i><i style="background:#d97706"></i><i style="background:#c2410c"></i><i style="background:#9f1239"></i>\n    <span>Schrumpfung</span>'
  );
  t = t.replaceAll(
    '<span>Schrumpfung</span>\n      <i style="background:#1b7a4a"></i><i style="background:#3d9b5f"></i><i style="background:#c9a227"></i><i style="background:#d97706"></i><i style="background:#c2410c"></i><i style="background:#9f1239"></i>\n      <span>Ausweitung</span>',
    '<span>Ausweitung</span>\n      <i style="background:#1b7a4a"></i><i style="background:#3d9b5f"></i><i style="background:#c9a227"></i><i style="background:#d97706"></i><i style="background:#c2410c"></i><i style="background:#9f1239"></i>\n      <span>Schrumpfung</span>'
  );
  if (t.includes('function colorFor') && t.includes('if(x < 0){')) {
    t = t.replace(
      /function colorFor\(pct\)\{[\s\S]*?\n  \}/,
      `function colorFor(pct){\n    if(pct==null||!Number.isFinite(pct)) return '#2a3548';\n    var x = Math.max(-4, Math.min(4, pct)) / 4;\n    if(x > 0){\n      var g = Math.round(40 + x * 100);\n      return 'rgb(' + Math.round(20+x*30) + ',' + g + ',' + Math.round(50+x*20) + ')';\n    }\n    if(Math.abs(x) < 0.08) return 'rgb(180,160,60)';\n    var mag = -x;\n    var r = Math.round(160 + mag * 80);\n    var gg = Math.round(140 - mag * 100);\n    return 'rgb(' + r + ',' + Math.max(20,gg) + ',' + Math.round(30 + (1-mag)*20) + ')';\n  }`
    );
  }
  if (t !== before) {
    fs.writeFileSync(f, t);
    console.log('patched', f);
  } else console.log('no change', f);
}
