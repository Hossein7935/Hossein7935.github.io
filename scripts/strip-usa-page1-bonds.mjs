import fs from 'fs';

/**
 * USA page 1 (face-a) only: hide
 * - y2  Staatsanleihen 2 Jahre
 * - y10 Staatsanleihen 10 Jahre
 * - t10y2y Zinskurve 10Y-2Y
 * - tips5  TIPS 5J
 * - tips10 TIPS 10J
 * Other countries and other USA pages keep their own charts.
 */
let html = fs.readFileSync('index.html', 'utf8');

const MARK = "if((key==='reservesGdp'||key==='tips5'||key==='tips10')&&c.id!=='USA')return'';";
const REPL =
  "if(c.id==='USA'&&(key==='y2'||key==='y10'||key==='t10y2y'||key==='tips5'||key==='tips10'))return'';" +
  "if((key==='reservesGdp')&&c.id!=='USA')return'';";

if (html.includes("c.id==='USA'&&(key==='y2'||key==='y10'||key==='t10y2y'")) {
  console.log('USA page1 bond strip already applied');
} else if (html.includes(MARK)) {
  html = html.replace(MARK, REPL);
  console.log('USA page1 bond strip applied');
} else if (html.includes("if((key==='reservesGdp'||key==='tips5'||key==='tips10')&&c.id!==\"USA\")return'';")) {
  // alternate quoting
  html = html.replace(
    "if((key==='reservesGdp'||key==='tips5'||key==='tips10')&&c.id!==\"USA\")return'';",
    REPL
  );
  console.log('USA page1 bond strip applied (alt quotes)');
} else {
  // Fallback: insert filter right after defs.map(([key,label])=>{
  const anchor = 'defs.map(([key,label])=>{';
  if (html.includes(anchor) && !html.includes("key==='y2'||key==='y10'||key==='t10y2y'")) {
    html = html.replace(
      anchor,
      anchor + "if(c.id==='USA'&&(key==='y2'||key==='y10'||key==='t10y2y'||key==='tips5'||key==='tips10'))return'';"
    );
    console.log('USA page1 bond strip applied (fallback insert)');
  } else {
    console.warn('defs.map filter marker not found');
  }
}

fs.writeFileSync('index.html', html);
