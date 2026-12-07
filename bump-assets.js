'use strict';
const fs = require('node:fs');
const path = 'C:/pkl/website aspirasi/index.html';
let html = fs.readFileSync(path, 'utf8');
html = html.replace(/(href|src)="assets\/([^"?]+)"/g, '$1="assets/$2?v=20261204a"');
fs.writeFileSync(path, html);
console.log('patched');
