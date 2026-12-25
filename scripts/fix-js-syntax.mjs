import fs from 'fs';

/** Remove duplicate declarations; do NOT strip valid dual-chart render code */
let html = fs.readFileSync('index.html', 'utf8');

// Collapse multiple let _rateDiffOrder=[]; to one
const rateDecl = 'let _rateDiffOrder=[];';
let first = html.indexOf(rateDecl);
if (first >= 0) {
  let pos = first + rateDecl.length;
  let removed = 0;
  while (true) {
    const n = html.indexOf(rateDecl, pos);
    if (n < 0) break;
    html = html.slice(0, n) + html.slice(n + rateDecl.length);
    removed++;
    pos = n;
  }
  if (removed) console.log('removed duplicate _rateDiffOrder', removed);
}

const yDecl = 'let _yieldDiffOrder=[];';
first = html.indexOf(yDecl);
if (first >= 0) {
  let pos = first + yDecl.length;
  let removed = 0;
  while (true) {
    const n = html.indexOf(yDecl, pos);
    if (n < 0) break;
    html = html.slice(0, n) + html.slice(n + yDecl.length);
    removed++;
    pos = n;
  }
  if (removed) console.log('removed duplicate _yieldDiffOrder', removed);
}

// Collapse duplicate page-7 yield blocks: keep first const YIELD7_KEYS= ... paintYieldPage7(){}
function endOfFunction(html, fnName) {
  const start = html.indexOf('function ' + fnName);
  if (start < 0) return -1;
  let i = html.indexOf('{', start);
  if (i < 0) return -1;
  let depth = 0;
  let started = false;
  for (; i < html.length; i++) {
    const ch = html[i];
    if (ch === '{') {
      depth++;
      started = true;
    } else if (ch === '}') {
      depth--;
      if (started && depth === 0) return i + 1;
    }
  }
  return -1;
}

const y7 = 'const YIELD7_KEYS=';
let y7first = html.indexOf(y7);
let y7second = y7first >= 0 ? html.indexOf(y7, y7first + 1) : -1;
let y7removed = 0;
while (y7second >= 0) {
  // Prefer removing from second YIELD7_KEYS through end of following paintYieldPage7
  let cutEnd = endOfFunction(html.slice(y7second), 'paintYieldPage7');
  if (cutEnd > 0) cutEnd = y7second + cutEnd;
  else {
    // Fallback: cut until next major singleton marker after the duplicate
    const markers = ['\nfunction paintDxy', '\nfunction paintWalcl', '\nfunction renderRate', '\nfunction ensureUsaFaceJ'];
    cutEnd = -1;
    for (const m of markers) {
      const p = html.indexOf(m, y7second + 10);
      if (p > y7second && (cutEnd < 0 || p < cutEnd)) cutEnd = p;
    }
    if (cutEnd < 0) cutEnd = Math.min(html.length, y7second + 60000);
  }
  // Also drop a preceding orphan "bindUsaPages();" if it sits right before the duplicate
  let cutStart = y7second;
  const pre = html.slice(Math.max(0, y7second - 40), y7second);
  const preBind = pre.lastIndexOf('bindUsaPages();');
  if (preBind >= 0) {
    cutStart = Math.max(0, y7second - 40) + preBind;
  }
  html = html.slice(0, cutStart) + html.slice(cutEnd);
  y7removed++;
  y7second = html.indexOf(y7, y7first + 1);
}
if (y7removed) console.log('removed duplicate YIELD7_KEYS blocks', y7removed);

// Collapse duplicate function paintYieldPage7 if still present without YIELD7
while ((html.split('function paintYieldPage7').length - 1) > 1) {
  const a = html.indexOf('function paintYieldPage7');
  const b = html.indexOf('function paintYieldPage7', a + 1);
  if (b < 0) break;
  const endB = endOfFunction(html, 'paintYieldPage7');
  // endOfFunction finds first — need end of second
  let i = html.indexOf('{', b);
  let depth = 0, started = false, end = -1;
  for (; i < html.length; i++) {
    if (html[i] === '{') {
      depth++;
      started = true;
    } else if (html[i] === '}') {
      depth--;
      if (started && depth === 0) {
        end = i + 1;
        break;
      }
    }
  }
  if (end > b) {
    html = html.slice(0, b) + html.slice(end);
    console.log('removed duplicate paintYieldPage7');
  } else break;
}

fs.writeFileSync('index.html', html);

const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const js = scripts.join('\n');
try {
  new Function(js);
  console.log('js ok');
} catch (e) {
  console.warn('js still broken:', e.message);
}
console.log('done', html.length);
