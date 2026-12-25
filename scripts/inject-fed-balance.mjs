import fs from 'fs';

/** USA page 1: Fed-Bilanz H.4.1 — all components as charts (string concat only, no template $) */
let html = fs.readFileSync('index.html', 'utf8');

const COMPONENTS = [
  { key: 'walcl', title: 'Bilanzsumme (WALCL)' },
  { key: 'wshosho', title: 'Wertpapiere insgesamt' },
  { key: 'treast', title: 'US-Staatsanleihen' },
  { key: 'wshobl', title: 'Treasury Bills' },
  { key: 'wshomcb', title: 'Hypothekenpapiere (MBS)' },
  { key: 'wtregen', title: 'TGA · Finanzministerium' },
  { key: 'wresbal', title: 'Bankreserven' }
];

// Remove old/broken paintWalcl
if (html.includes('function paintWalcl')) {
  const start = html.indexOf('function paintWalcl');
  if (start >= 0) {
    let end = -1;
    const markers = ['\nfunction bindUsaPages', '\nfunction paintDxy', '\nfunction setUsaPage', '\nfunction renderRate'];
    for (const m of markers) {
      const p = html.indexOf(m, start + 10);
      if (p > start && (end < 0 || p < end)) end = p;
    }
    // Prefer end-of-function by brace match
    let i = html.indexOf('{', start);
    let depth = 0,
      started = false,
      braceEnd = -1;
    if (i > 0) {
      for (; i < html.length; i++) {
        if (html[i] === '{') {
          depth++;
          started = true;
        } else if (html[i] === '}') {
          depth--;
          if (started && depth === 0) {
            braceEnd = i + 1;
            break;
          }
        }
      }
    }
    if (braceEnd > start) {
      html = html.slice(0, start) + html.slice(braceEnd);
      console.log('removed old paintWalcl');
    } else if (end > start) {
      html = html.slice(0, start) + html.slice(end);
      console.log('removed old paintWalcl (marker)');
    }
  }
}

const panelBuilders = COMPONENTS.map((c) => {
  const id = c.key;
  return [
    "  // panel " + id,
    "  {",
    "    const pid='fedPanel_" + id + "';",
    "    if(!document.getElementById(pid)){",
    "      const box=document.createElement('div');",
    "      box.innerHTML=",
    "        '<div class=\"metric has-chart\" id=\"'+pid+'\" style=\"grid-column:1/-1\">'+",
    "          '<div class=\"name\">Fed · " + c.title + "</div>'+",
    "          '<div class=\"value\" id=\"fedVal_" + id + "\">—</div>'+",
    "          '<div class=\"date\" id=\"fedDate_" + id + "\">FRED</div>'+",
    "          '<div class=\"sofr-fwd-bp\" id=\"fedCards_" + id + "\"></div>'+",
    "          '<div id=\"fedChart_" + id + "\"></div>'+",
    "          '<div class=\"sofr-fwd-meta\" id=\"fedMeta_" + id + "\"></div>'+",
    "        '</div>';",
    "      hostRoot.appendChild(box.firstChild);",
    "    }",
    "    const ser=histories['USA-" + id + "']||[];",
    "    const meta=(data.USA&&data.USA." + id + ")||{};",
    "    const last=ser.length?ser.at(-1):null;",
    "    const valEl=document.getElementById('fedVal_" + id + "');",
    "    const dateEl=document.getElementById('fedDate_" + id + "');",
    "    const cards=document.getElementById('fedCards_" + id + "');",
    "    const ch=document.getElementById('fedChart_" + id + "');",
    "    const metaEl=document.getElementById('fedMeta_" + id + "');",
    "    if(valEl)valEl.textContent=last?_num(last.value):(meta.value!=null?_num(meta.value):'—');",
    "    if(dateEl)dateEl.textContent=last?('Stand '+last.period):(meta.date?('Stand '+meta.date):'—');",
    "    if(cards){",
    "      let d1='—',d4w='—';",
    "      if(ser.length>=2){const a=ser.at(-1).value,b=ser.at(-2).value,dd=a-b;d1=(dd>=0?'+':'')+_num(dd);}",
    "      if(ser.length>=5){const a=ser.at(-1).value,b=ser.at(-5).value,dd=a-b;d4w=(dd>=0?'+':'')+_num(dd);}",
    "      cards.innerHTML='<span><b>Δ Woche</b> '+d1+'</span><span><b>Δ ~4W</b> '+d4w+'</span><span><b>Punkte</b> '+ser.length+(ser[0]?(' ab '+ser[0].period):'')+'</span>';",
    "    }",
    "    if(ch){",
    "      if(!ser.length)ch.innerHTML='<div class=\"sparkempty\">Keine Daten</div>';",
    "      else if(typeof renderLineChart==='function'){",
    "        const _cut=new Date();_cut.setFullYear(_cut.getFullYear()-5);const _c=_cut.toISOString().slice(0,10);",
    "        const _pts=ser.filter(p=>String(p.period)>=_c);",
    "        const _f=window.fmt;window.fmt=_num;",
    "        try{",
    "          ch.innerHTML='<div class=\"yield-chart-wrap\" role=\"button\" tabindex=\"0\" data-chart=\"USA|" + id + "|Fed " + c.title.replace(/'/g, '') + "\" title=\"Chart vergrößern\">'+renderLineChart(_pts.length>2?_pts:ser,{w:360,h:140})+'</div>';",
    "        }finally{window.fmt=_f}",
    "      }",
    "    }",
    "    if(metaEl)metaEl.textContent=(meta.source||'FRED')+' · '+(ser.length)+' Wochen'+(ser[0]?(' ab '+ser[0].period):'')+' · Werte in T'+String.fromCharCode(36);",
    "  }"
  ].join('\n');
}).join('\n');

const fn = [
  'function paintWalcl(){',
  "  const faceA=document.querySelector('.usa-face-a');",
  '  if(!faceA)return;',
  "  let hostRoot=document.getElementById('fedBalanceRoot');",
  '  if(!hostRoot){',
  "    hostRoot=document.createElement('div');",
  "    hostRoot.id='fedBalanceRoot';",
  "    hostRoot.style.cssText='display:contents';",
  "    const dxy=document.getElementById('dxyPanel');",
  '    if(dxy&&dxy.parentNode)dxy.after(hostRoot);',
  '    else faceA.appendChild(hostRoot);',
  '  }',
  '  const _num=v=>{',
  '    const n=Number(v);',
  "    if(!Number.isFinite(n))return '—';",
  "    return n.toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:3})+' T'+String.fromCharCode(36);",
  '  };',
  panelBuilders,
  '}',
  ''
].join('\n');

if (!html.includes('function paintWalcl')) {
  if (html.includes('function bindUsaPages')) {
    html = html.replace('function bindUsaPages', fn + '\nfunction bindUsaPages');
    console.log('paintWalcl multi inserted');
  } else if (html.includes('bindUsaPages();')) {
    html = html.replace('bindUsaPages();', fn + '\nbindUsaPages();');
  }
} else {
  // replace existing function body was already removed above — insert if missing
  if (!html.includes('function paintWalcl')) {
    if (html.includes('function bindUsaPages')) {
      html = html.replace('function bindUsaPages', fn + '\nfunction bindUsaPages');
    }
  }
}

// After removal, always ensure function exists
if (!html.includes('function paintWalcl')) {
  if (html.includes('function bindUsaPages')) {
    html = html.replace('function bindUsaPages', fn + '\nfunction bindUsaPages');
    console.log('paintWalcl multi inserted (retry)');
  }
}

// Hook setUsaPage page 0
{
  const a = html.replace(
    /if\(page===0\)\{typeof paintDxy==='function'&&paintDxy\(\);(?:typeof paintWalcl==='function'&&paintWalcl\(\);)?\}/g,
    "if(page===0){typeof paintDxy==='function'&&paintDxy();typeof paintWalcl==='function'&&paintWalcl();}"
  );
  const b = a.replace(
    /if\(page===0\)setTimeout\(\(\)=>\{try\{typeof paintDxy==='function'&&paintDxy\(\);?(?:typeof paintWalcl==='function'&&paintWalcl\(\))?\}catch\(e\)\{\}\},50\);/g,
    "if(page===0)setTimeout(()=>{try{typeof paintDxy==='function'&&paintDxy();typeof paintWalcl==='function'&&paintWalcl()}catch(e){}},50);"
  );
  if (b !== html) console.log('setUsaPage page0 +paintWalcl');
  html = b;
}

// Register keys for enlarge dialog
for (const c of COMPONENTS) {
  const k = "'" + c.key + "'";
  if (!html.includes(k) || (html.includes('ALL_KEYS=[') && !html.includes("'" + c.key + "'"))) {
    html = html.replace(/ALL_KEYS=\[([^\]]+)\]/, (m, inner) => {
      if (inner.includes("'" + c.key + "'")) return m;
      return 'ALL_KEYS=[' + inner + ",'" + c.key + "']";
    });
  }
  if (!html.includes(c.key + ':')) {
    html = html.replace(/extraLabels=\{([^}]*)\}/, (m, inner) => {
      if (inner.includes(c.key + ':')) return m;
      return 'extraLabels={' + inner + ',' + c.key + ":'Fed · " + c.title.replace(/'/g, '') + "'}";
    });
  }
}

fs.writeFileSync('index.html', html);
console.log('inject-fed-balance multi done');
