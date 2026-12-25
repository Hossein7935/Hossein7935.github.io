import fs from 'fs';

/** USA page 1 (face-a): Fed-Bilanz (WALCL) panel — no template literals (safe with $) */
let html = fs.readFileSync('index.html', 'utf8');

// Remove any previously broken paintWalcl insertion (truncated at T$ / missing function body)
if (html.includes('function paintWalcl')) {
  const start = html.indexOf('function paintWalcl');
  if (start >= 0) {
    const nextFn = html.indexOf('\nfunction ', start + 10);
    const slice = nextFn > start ? html.slice(start, nextFn) : html.slice(start, start + 800);
    const broken =
      !slice.includes('walclMeta') ||
      slice.length < 500 ||
      /\+' T\(\{/.test(slice) ||
      /\+' T\(\)\{/.test(slice) ||
      (slice.includes("+' T") && !slice.includes('walclCards'));
    if (broken || !slice.includes("getElementById('walclPanel')")) {
      let end = start;
      const markers = ['\nfunction bindUsaPages', '\nfunction paintDxy', '\nfunction renderRate', '\nfunction setUsaPage'];
      for (const m of markers) {
        const p = html.indexOf(m, start + 1);
        if (p > start && (end === start || p < end)) end = p;
      }
      if (end > start) {
        html = html.slice(0, start) + html.slice(end);
        console.log('removed broken paintWalcl stub');
      }
    }
  }
}

if (!html.includes('function paintWalcl')) {
  const fn = [
    'function paintWalcl(){',
    "  const faceA=document.querySelector('.usa-face-a');",
    '  if(!faceA)return;',
    "  if(!document.getElementById('walclPanel')){",
    "    const box=document.createElement('div');",
    '    box.innerHTML=',
    "      '<div class=\"metric has-chart\" id=\"walclPanel\" style=\"grid-column:1/-1\">'+",
    "        '<div class=\"name\">Fed-Bilanz · Total Assets (WALCL)</div>'+",
    "        '<div class=\"value\" id=\"walclValue\">—</div>'+",
    "        '<div class=\"date\" id=\"walclDate\">FRED WALCL</div>'+",
    "        '<div class=\"sofr-fwd-bp\" id=\"walclCards\"></div>'+",
    "        '<div id=\"walclChart\"></div>'+",
    "        '<div class=\"sofr-fwd-meta\" id=\"walclMeta\">Fed Total Assets · Historie ab 2008</div>'+",
    "      '</div>';",
    "    const dxy=document.getElementById('dxyPanel');",
    '    if(dxy&&dxy.parentNode)dxy.after(box.firstChild);',
    '    else faceA.appendChild(box.firstChild);',
    '  }',
    "  const ser=histories['USA-walcl']||[];",
    '  const meta=(data.USA&&data.USA.walcl)||{};',
    "  const valEl=document.getElementById('walclValue');",
    "  const dateEl=document.getElementById('walclDate');",
    "  const cards=document.getElementById('walclCards');",
    "  const host=document.getElementById('walclChart');",
    "  const metaEl=document.getElementById('walclMeta');",
    '  const last=ser.length?ser.at(-1):null;',
    '  const _num=v=>{',
    '    const n=Number(v);',
    "    if(!Number.isFinite(n))return '—';",
    "    return n.toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2})+' T'+String.fromCharCode(36);",
    '  };',
    "  if(valEl)valEl.textContent=last?_num(last.value):(meta.value!=null?_num(meta.value):'—');",
    "  if(dateEl)dateEl.textContent=last?('Stand '+last.period):(meta.date?('Stand '+meta.date):'—');",
    '  if(cards){',
    "    let d1='—',d4w='—';",
    '    if(ser.length>=2){',
    '      const a=ser.at(-1).value,b=ser.at(-2).value;',
    '      const dd=a-b;',
    "      d1=(dd>=0?'+':'')+dd.toLocaleString('de-DE',{minimumFractionDigits:3,maximumFractionDigits:3})+' T'+String.fromCharCode(36);",
    '    }',
    '    if(ser.length>=5){',
    '      const a=ser.at(-1).value,b=ser.at(-5).value;',
    '      const dd=a-b;',
    "      d4w=(dd>=0?'+':'')+dd.toLocaleString('de-DE',{minimumFractionDigits:3,maximumFractionDigits:3})+' T'+String.fromCharCode(36);",
    '    }',
    '    cards.innerHTML=',
    "      '<span><b>Δ Woche</b> '+d1+'</span>'+",
    "      '<span><b>Δ ~4W</b> '+d4w+'</span>'+",
    "      '<span><b>Punkte</b> '+(ser.length)+(ser[0]?(' ab '+ser[0].period):'')+'</span>';",
    '  }',
    '  if(host){',
    "    if(!ser.length)host.innerHTML='<div class=\"sparkempty\">Keine Fed-Bilanz-Daten</div>';",
    "    else if(typeof renderLineChart==='function'){",
    '      const _cut=new Date();_cut.setFullYear(_cut.getFullYear()-5);const _c=_cut.toISOString().slice(0,10);',
    '      const _pts=ser.filter(p=>String(p.period)>=_c);',
    '      const _f=window.fmt;window.fmt=_num;',
    '      try{',
    "        host.innerHTML='<div class=\"yield-chart-wrap\" role=\"button\" tabindex=\"0\" data-chart=\"USA|walcl|Fed-Bilanz\" title=\"Chart vergrößern\">'+",
    "          renderLineChart(_pts.length>2?_pts:ser,{w:360,h:160})+'</div>';",
    '      }finally{window.fmt=_f}',
    '    }',
    '  }',
    "  if(metaEl)metaEl.textContent=(meta.source||'FRED WALCL')+' · '+(ser.length)+' Wochen'+(ser[0]?(' ab '+ser[0].period):'')+' · Total Assets';",
    '}',
    ''
  ].join('\n');

  if (html.includes('function bindUsaPages')) {
    html = html.replace('function bindUsaPages', fn + '\nfunction bindUsaPages');
    console.log('paintWalcl inserted');
  } else if (html.includes('bindUsaPages();')) {
    html = html.replace('bindUsaPages();', fn + '\nbindUsaPages();');
    console.log('paintWalcl inserted before call');
  } else {
    console.warn('bindUsaPages not found — skip insert');
  }
}

// Hook page 0 (next to DXY if present)
if (!html.includes("typeof paintWalcl==='function'&&paintWalcl()")) {
  if (html.includes("typeof paintDxy==='function'&&paintDxy()")) {
    html = html.replace(
      "typeof paintDxy==='function'&&paintDxy()",
      "typeof paintDxy==='function'&&paintDxy();typeof paintWalcl==='function'&&paintWalcl()"
    );
    console.log('paintWalcl hooked next to paintDxy');
  } else if (html.includes('if(page===1)setTimeout')) {
    html = html.replace(
      'if(page===1)setTimeout',
      "if(page===0)setTimeout(()=>{try{typeof paintWalcl==='function'&&paintWalcl()}catch(e){}},50);\n  if(page===1)setTimeout"
    );
    console.log('page0 paintWalcl hooked');
  }
}

if (html.includes('faceB.after(faceC)') && html.indexOf("typeof paintWalcl==='function'&&paintWalcl()") < 0) {
  html = html.replace(
    'faceB.after(faceC);',
    "faceB.after(faceC);try{typeof paintWalcl==='function'&&paintWalcl()}catch(e){}"
  );
}

if (!html.includes("'walcl'")) {
  html = html.replace(/ALL_KEYS=\[([^\]]+)\]/, (m, inner) => {
    if (inner.includes("'walcl'")) return m;
    return 'ALL_KEYS=[' + inner + ",'walcl']";
  });
}
if (!html.includes('walcl:')) {
  html = html.replace(/extraLabels=\{([^}]*)\}/, (m, inner) => {
    if (inner.includes('walcl:')) return m;
    return 'extraLabels={' + inner + ",walcl:'Fed-Bilanz'}";
  });
}

// Ensure setUsaPage page 0 also paints Fed-Bilanz
{
  const a = html.replace(
    /if\(page===0\)\{typeof paintDxy==='function'&&paintDxy\(\);\}/g,
    "if(page===0){typeof paintDxy==='function'&&paintDxy();typeof paintWalcl==='function'&&paintWalcl();}"
  );
  const b = a.replace(
    /if\(page===0\)setTimeout\(\(\)=>\{try\{typeof paintDxy==='function'&&paintDxy\(\)\}catch\(e\)\{\}\},50\);/g,
    "if(page===0)setTimeout(()=>{try{typeof paintDxy==='function'&&paintDxy();typeof paintWalcl==='function'&&paintWalcl()}catch(e){}},50);"
  );
  if (b !== html) console.log('setUsaPage page0 +paintWalcl');
  html = b;
}

fs.writeFileSync('index.html', html);
console.log('inject-fed-balance done');
