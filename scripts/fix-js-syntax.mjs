import fs from 'fs';

/**
 * Remove duplicate top-level let/const and function declarations that injects
 * re-apply multiple times. A single duplicate `let` breaks the whole page
 * (only static text remains).
 */
let html = fs.readFileSync('index.html', 'utf8');

function endOfFunction(src, startIdx) {
  let i = src.indexOf('{', startIdx);
  if (i < 0) return -1;
  let depth = 0;
  let started = false;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (ch === "'" || ch === '"' || ch === '`') {
      const q = ch;
      i++;
      while (i < src.length) {
        if (src[i] === '\\') {
          i += 2;
          continue;
        }
        if (src[i] === q) break;
        i++;
      }
      continue;
    }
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

function dedupeScript(s) {
  // Duplicate let/const statements (top-level-ish)
  for (const kind of ['let', 'const']) {
    const re = new RegExp('(?:^|\\n)(' + kind + ' (_?[A-Za-z][\\w]*)\\b)', 'g');
    const seen = new Map();
    const removals = [];
    let m;
    while ((m = re.exec(s)) !== null) {
      const name = m[2];
      const abs = m.index + (m[0].startsWith('\n') ? 1 : 0);
      if (!seen.has(name)) seen.set(name, abs);
      else {
        let end = s.indexOf(';', abs);
        if (end < 0) end = s.indexOf('\n', abs);
        else end = end + 1;
        // also eat following newline
        if (s[end] === '\n') end++;
        removals.push([abs, end]);
      }
    }
    for (const [a, b] of removals.sort((x, y) => y[0] - x[0])) {
      console.log('dedupe', kind, s.slice(a, Math.min(a + 48, b)).replace(/\n/g, ' '));
      s = s.slice(0, a) + s.slice(b);
    }
  }

  // Duplicate function declarations — keep the first complete body
  const fnRe = /(?:^|\n)(function ([A-Za-z][\w]*)\s*\()/g;
  const fnSeen = new Map();
  const fnRemovals = [];
  let fm;
  const snapshot = s;
  while ((fm = fnRe.exec(snapshot)) !== null) {
    const name = fm[2];
    const abs = fm.index + (fm[0].startsWith('\n') ? 1 : 0);
    if (!fnSeen.has(name)) fnSeen.set(name, abs);
    else {
      const end = endOfFunction(snapshot, abs);
      if (end > abs) fnRemovals.push([abs, end]);
    }
  }
  for (const [a, b] of fnRemovals.sort((x, y) => y[0] - x[0])) {
    console.log('dedupe fn', snapshot.slice(a, a + 40).replace(/\n/g, ' '), 'len', b - a);
    // map indices: we remove from current s which equals snapshot until first removal
  }
  // Apply on current s (still equal to snapshot before any fn removal)
  for (const [a, b] of fnRemovals.sort((x, y) => y[0] - x[0])) {
    s = s.slice(0, a) + s.slice(b);
  }

  return s;
}

// Process each <script> block independently (safer index mapping)
html = html.replace(/<script>([\s\S]*?)<\/script>/g, (full, body) => {
  if (!body.includes('function render') && !body.includes('paintFhlb') && !body.includes('YIELD7')) {
    return full;
  }
  const before = body.length;
  const next = dedupeScript(body);
  if (next.length !== before) console.log('script deduped', before, '->', next.length);
  return '<script>' + next + '</script>';
});

// Legacy: also collapse repeated simple decls if any remain outside
for (const decl of ["let _rateDiffOrder=[];", "let _yieldDiffOrder=[];", "let _rateOverlayOrder=[];"]) {
  let first = html.indexOf(decl);
  if (first < 0) continue;
  let pos = first + decl.length;
  let removed = 0;
  while (true) {
    const n = html.indexOf(decl, pos);
    if (n < 0) break;
    html = html.slice(0, n) + html.slice(n + decl.length);
    removed++;
    pos = n;
  }
  if (removed) console.log('removed extra', decl, removed);
}

fs.writeFileSync('index.html', html);

const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const js = scripts.join('\n');
try {
  new Function(js);
  console.log('js ok');
} catch (e) {
  console.error('js still broken:', e.message);
  // Fail the workflow step so we do not deploy a blank page
  process.exitCode = 1;
}
console.log('done', html.length);
