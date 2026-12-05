// Builds the static site for GitHub Pages into ./docs (front end + data.json, no server needed).
const fs = require('fs');
const path = require('path');
const { crops, prices, schemes } = require('../src/data');
const root = path.join(__dirname, '..');
const pub = path.join(root, 'public');
const out = path.join(root, 'docs');
const json = JSON.stringify({ crops, prices, schemes, note: 'Indicative sample prices in Rs. Check your local mandi for live rates.' });
fs.writeFileSync(path.join(pub, 'data.json'), json);
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(pub, out, { recursive: true });
fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log('Built', out);
