import fs from 'node:fs';

/** Last-step fix: USA page 9 + curve data merge + page paint wiring */
let html = fs.readFileSync('index.html', 'utf8');

function replaceFunction(html, name, newSrc) {
  const start = html.indexOf('function ' + name);
  if (start < 0) return { html, ok: false };
  let i = start,
    depth = 0,
    started = false,
    end = -1;
  for (; i < html.length; i++) {
    if (html[i] === '{') {
      depth++;
      started = true;
    } else if (html[i] === '}') {
      depth--;
      if (started && depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end < 0) return { html, ok: false };
  return { html: html.slice(0, start) + newSrc + html.slice(end + 1), ok: true };
}

const setUsaPageFn = `function setUsaPage(page){
  page=Math.max(0,Math.min(9,Number(page)||0));
  try{localStorage.setItem('macrowatch-usa-page',String(page))}catch(e){}
  try{
    if(page===0){typeof paintDxy==='function'&&paintDxy();typeof paintWalcl==='function'&&paintWalcl();}
    if(page===1){typeof paintCuAu==='function'&&paintCuAu();}
    if(page===2){typeof paintRateDiff==='function'&&paintRateDiff();typeof paintRateOverlay==='function'&&paintRateOverlay();typeof paintUs2ySofr==='function'&&paintUs2ySofr();}
    if(page===3){typeof paintSofRFwd==='function'&&paintSofRFwd();typeof paintUstCurve==='function'&&paintUstCurve();typeof paintSofRTenor==='function'&&paintSofRTenor();}
    if(page===4){typeof paintFhlb==='function'&&paintFhlb();typeof paintEffrVol==='function'&&paintEffrVol();}
    if(page===5){typeof paintIorbUs1y==='function'&&paintIorbUs1y();typeof paintMove==='function'&&paintMove();}
    if(page===6){typeof paintYieldPage7==='function'&&paintYieldPage7();}
    if(page===7){typeof paintRepoPage==='function'&&paintRepoPage();}
    if(page===9){typeof ensureUsaFaceJ==='function'&&ensureUsaFaceJ();}
  }catch(e){}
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
}`;

const r = replaceFunction(html, 'setUsaPage', setUsaPageFn);
html = r.html;
console.log('setUsaPage replaced', r.ok);

fs.writeFileSync('index.html', html);
