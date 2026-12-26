import fs from 'node:fs';

let html = fs.readFileSync('index.html', 'utf8');

const fn = String.raw