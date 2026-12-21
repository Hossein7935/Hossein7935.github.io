import fs from 'node:fs';

/** Ensure setUsaPage paints Seite 4 (face-d / page index 3) and other faces. */
let html = fs.readFileSync('index.html', 'utf8');

const NEW_FN = `function setUsaPage(page){
  page=Math.max(0,Math.min(9,Number(page)||0));
  try{localStorage.setItem('macrowatch-usa-page',String(page))}catch(e){}
  document.querySelectorAll('.country').forEach(card=>{
    if(!card.querySelector('.usa-face-a'))return;
    const faces=['.usa-face-a','.usa-face-b','.usa-face-c','.usa-face-d','.usa-face-e','.usa-face-f','.usa-face-g','.usa-face-h','.usa-face-i','.usa-face-j'];
    faces.forEach((sel,i)=>{
      const f=card.querySelector(sel);
      if(f)f.classList.toggle('hidden',i!==page);
    });
  });
  document.querySelectorAll('#usaPageSelect button, .usa-page-select button').forEach(b=>{
    b.classList.toggle('active',Number(b.getAttribute('data-page'))===page);
  });
  // Paint AFTER unhiding the face so hosts exist and are visible
  setTimeout(function(){
    try{
      if(page===0){typeof paintDxy==='function'&&paintDxy();}
      if(page===1){typeof paintCuAu==='function'&&paintCuAu();}
      if(page===2){
        typeof paintRateDiff==='function'&&paintRateDiff();
        typeof paintRateOverlay==='function'&&paintRateOverlay();
        typeof paintUs2ySofr==='function'&&paintUs2ySofr();
      }
      if(page===3){
        typeof paintSofRFwd==='function'&&paintSofRFwd();
        typeof paintUstCurve==='function'&&paintUstCurve();
        typeof        typeof paintSofRTenor==='function'&&paintSofRTenor();
      }
      if(page===4){typeof paintFhlb==='function'&&paintFhlb();typeof paintEffrVol==='function'&&paintEffrVol();}
      if(page===5){typeof paintIorbUs1y==='function'&&paintIorbUs1y();typeof paintMove==='function'&&paintMove();}
      if(page===6){typeof paintYieldPage7==='function'&&paintYieldPage7();}
      if(page===7){typeof paintRepoPage==='function'&&paintRepoPage();}
      if(page===9){typeof ensureUsaFaceJ==='function'&&ensureUsaFaceJ();}
    }catch(e){console.warn('setUsaPage paint',e);}
  },40);
}
`;

if (!html.includes('function setUsaPage')) {
  console.error('setUsaPage missing');
  process.exit(1);
}

const start = html.indexOf('function setUsaPage');
// end at next top-level function or const REPO
let end = html.indexOf('\nfunction ', start + 10);
const end2 = html.indexOf('\nconst REPO_PAGE_', start + 10);
if (end2 > start && (end < 0 || end2 < end)) end = end2;
if (end < 0) end = html.indexOf('\nconst ', start + 10);
if (end < 0) {
  console.error('could not find end of setUsaPage');
  process.exit(1);
}

html = html.slice(0, start) + NEW_FN + '\n' + html.slice(end);

// Fix face-d nesting: close sofrFwdHistPanel before ustCurvePanel
if (html.includes('id="sofrFwdHistMeta"') && html.includes('id="ustCurvePanel"')) {
  html = html.replace(
    /(<div class="sofr-fwd-meta" id="sofrFwdHistMeta">[^<]*<\/div>')\+\s*\n\s*'(<div class="metric has-chart sofr-fwd-panel" id="ustCurvePanel">)/,
    "$1+\n      '</div>'+\n      '$2"
  );
  // If an extra closing div was left after ust panel, normalize to single close for hist was added above
  // Remove double close pattern if we now have one too many
  html = html.replace(
    /(id="ustCurveMeta">[^<]*<\/div><\/div>')\+\s*\n\s*'</div>';/,
    "$1;"
  );
}

fs.writeFileSync('index.html', html);
console.log(
  'fixed setUsaPage page===3 paint',
  'has page===3', html.includes('page===3'),
  'paintSofRFwd call', html.includes("page===3") && html.includes('paintSofRFwd')
);
