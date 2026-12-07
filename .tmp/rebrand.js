'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = 'C:/pkl/website aspirasi';
const files = [
  'index.html', 'manifest.webmanifest', 'server.js',
  'assets/config.js', 'assets/base.css', 'assets/admin-view.js', 'assets/xlsx.js'
];
const stamp = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14);
const backup = path.join(root, '.tmp', 'rebrand-backup-' + stamp);
fs.mkdirSync(backup, { recursive: true });
for (const rel of files) {
  const src = path.join(root, rel);
  const content = fs.readFileSync(src, 'utf8');
  fs.writeFileSync(path.join(backup, rel.replace(/\//g, '__')), content);
  fs.writeFileSync(src, content.replaceAll('WB', 'SMK WIRASABA'));
}
console.log(JSON.stringify({ backup, files }));
