/* Browser-side tests: the real index.html, logic.js and app.js run inside jsdom with a stubbed
   fetch, so the DOM code is exercised end to end. axe-core adds an automated accessibility audit. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const pub = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');
const dataJson = pub('data.json');

/** Boots the page like a browser on GitHub Pages and waits until app.js has drawn the data. */
async function boot() {
  const dom = new JSDOM(pub('index.html'), { url: 'https://user.github.io/agritech-bihar/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  window.fetch = async () => ({ ok: true, json: async () => JSON.parse(dataJson) });
  window.eval(pub('logic.js'));
  window.eval(pub('app.js'));
  for (let i = 0; i < 50 && !window.document.querySelectorAll('#crop-list details').length; i++) await new Promise((r) => setTimeout(r, 10));
  return window;
}
const fire = (w, node, type) => node.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true }));
const submit = (w, id) => fire(w, w.document.getElementById(id), 'submit');
const set = (w, id, v) => { w.document.getElementById(id).value = v; };

test('page loads data and fills crops, prices, schemes, calendar and selects', async () => {
  const w = await boot(), d = w.document;
  assert.strictEqual(d.querySelectorAll('#crop-list details').length, 8);
  assert.strictEqual(d.querySelectorAll('#price-list li').length, 11);
  assert.strictEqual(d.querySelectorAll('#scheme-list details').length, 5);
  assert.strictEqual(d.querySelectorAll('#cal-body tr').length, 8);
  assert.strictEqual(d.querySelectorAll('.cal thead th').length, 13);
  assert.ok(d.querySelectorAll('#a-district option').length > 10);
  assert.match(d.getElementById('mode').textContent, /Static version/);
  assert.match(d.getElementById('crop-status').textContent, /8 crops shown/);
});

test('season filter and search narrow the crop guide and announce the count', async () => {
  const w = await boot(), d = w.document;
  set(w, 'season', 'kharif'); fire(w, d.getElementById('season'), 'change');
  assert.match(d.getElementById('crop-status').textContent, /1 crop shown/);
  set(w, 'season', ''); set(w, 'q', 'zzz'); fire(w, d.getElementById('q'), 'input');
  assert.match(d.getElementById('crop-status').textContent, /0 crops shown/);
});

test('advisor shows validation errors and focuses the first bad field', async () => {
  const w = await boot(), d = w.document;
  submit(w, 'adv-form');
  assert.match(d.getElementById('a-district-err').textContent, /district/i);
  assert.match(d.getElementById('a-acres-err').textContent, /acres/i);
  assert.strictEqual(d.getElementById('a-district').getAttribute('aria-invalid'), 'true');
  assert.strictEqual(d.querySelectorAll('#adv-result .picks').length, 0);
});

test('advisor renders ranked picks, season note, Hindi summary, schemes and steps', async () => {
  const w = await boot(), d = w.document;
  set(w, 'a-district', 'Patna'); set(w, 'a-acres', '3'); set(w, 'a-water', 'high'); set(w, 'a-month', '12');
  submit(w, 'adv-form');
  const box = d.getElementById('adv-result');
  assert.strictEqual(box.querySelectorAll('.picks > li').length, 3);
  assert.match(box.querySelector('.picks h3').textContent, /1\. Wheat/);
  assert.strictEqual(box.querySelector('.hi-line').getAttribute('lang'), 'hi');
  assert.match(box.textContent, /Rabi season/);
  assert.ok(box.querySelectorAll('.sch li').length >= 3);
  assert.ok(box.querySelectorAll('.steps li').length >= 4);
  assert.strictEqual(box.querySelector('.meter').getAttribute('role'), 'img');
  assert.strictEqual(d.getElementById('a-district').getAttribute('aria-invalid'), null);
});

test('advisor changes its answer with the water the farmer has', async () => {
  const w = await boot(), d = w.document;
  set(w, 'a-district', 'Gaya'); set(w, 'a-acres', '2'); set(w, 'a-water', 'low'); set(w, 'a-month', '10');
  submit(w, 'adv-form');
  const names = [...d.querySelectorAll('#adv-result .picks h3')].map((h) => h.textContent).join(' ');
  assert.match(names, /Lentil|Mustard/);
  assert.doesNotMatch(names, /Rice/);
  assert.match(d.getElementById('adv-result').textContent, /Crops left out/);
});

test('hostile text never becomes markup', async () => {
  const w = await boot(), d = w.document;
  const evil = '<img src=x onerror=alert(1)>';
  const opt = d.createElement('option'); opt.value = evil; opt.textContent = evil;
  d.getElementById('a-district').appendChild(opt);
  set(w, 'a-district', evil); set(w, 'a-acres', '1'); set(w, 'a-water', 'medium'); set(w, 'a-month', '12');
  submit(w, 'adv-form');
  assert.strictEqual(d.querySelectorAll('#adv-result img').length, 0);
});

test('estimator calculates a profit and reports bad input', async () => {
  const w = await boot(), d = w.document;
  set(w, 'e-crop', 'wheat'); set(w, 'e-acres', '2'); set(w, 'e-yield', '18'); set(w, 'e-cost', '20000');
  submit(w, 'est-form');
  assert.match(d.getElementById('est-result').textContent, /Profit/);
  assert.match(d.getElementById('est-result').textContent, /44,870/);
  set(w, 'e-acres', '-1'); submit(w, 'est-form');
  assert.match(d.getElementById('est-result').textContent, /sensible positive numbers/);
});

test('question form validates, then saves on the device in demo mode', async () => {
  const w = await boot(), d = w.document;
  submit(w, 'query-form');
  assert.match(d.getElementById('query-result').textContent, /fix the highlighted/);
  assert.match(d.getElementById('e-phone').textContent, /10 digit/);
  set(w, 'f-name', 'Sita Devi'); set(w, 'f-phone', '9123456789'); set(w, 'f-district', 'Gaya'); set(w, 'f-message', 'Mere khet mein keede lag gaye hain');
  submit(w, 'query-form');
  assert.match(d.getElementById('query-result').textContent, /Demo mode/);
  const saved = JSON.parse(w.localStorage.getItem('agritech-queries'));
  assert.strictEqual(saved.length, 1);
  assert.ok(!('phone' in saved[0]), 'phone number is not stored on the device');
  assert.strictEqual(d.getElementById('f-name').value, '');
});

test('a failed data load tells the user to refresh', async () => {
  const dom = new JSDOM(pub('index.html'), { url: 'https://user.github.io/agritech-bihar/', runScripts: 'outside-only' });
  dom.window.fetch = async () => { throw new Error('offline'); };
  dom.window.eval(pub('logic.js')); dom.window.eval(pub('app.js'));
  await new Promise((r) => setTimeout(r, 30));
  assert.match(dom.window.document.getElementById('crop-status').textContent, /Could not load data/);
});

test('axe-core finds no accessibility violations in the rendered page (before and after advice)', async () => {
  const w = await boot();
  w.eval(fs.readFileSync(require.resolve('axe-core'), 'utf8'));
  let res = await w.axe.run(w.document, { rules: { 'color-contrast': { enabled: false } } }); // contrast is checked by calculation in the README, jsdom has no layout
  assert.strictEqual(res.violations.length, 0, res.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target).join(',')).join(' | '));
  set(w, 'a-district', 'Patna'); set(w, 'a-acres', '3'); set(w, 'a-water', 'high'); set(w, 'a-month', '12');
  submit(w, 'adv-form');
  res = await w.axe.run(w.document, { rules: { 'color-contrast': { enabled: false } } });
  assert.strictEqual(res.violations.length, 0, res.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target).join(',')).join(' | '));
});
