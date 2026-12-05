const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const L = require('../public/logic');
const { crops, prices } = require('../src/data');

test('clean strips control characters and trims and limits length', () => {
  assert.strictEqual(L.clean('  hi\u0000there  ', 20), 'hi there');
  assert.strictEqual(L.clean('abcdef', 3), 'abc');
  assert.strictEqual(L.clean(null, 5), '');
});
test('filterCrops by season, district and Hindi or English search', () => {
  assert.ok(L.filterCrops(crops, { season: 'rabi' }).every(c => c.season === 'rabi'));
  assert.ok(L.filterCrops(crops, { district: 'Darbhanga' }).some(c => c.id === 'makhana'));
  assert.strictEqual(L.filterCrops(crops, { q: 'WHE' }).length, 1);
  assert.strictEqual(L.filterCrops(crops, { q: 'गेहूं' }).length, 1);
  assert.strictEqual(L.filterCrops(crops, { q: 'zzz' }).length, 0);
  assert.strictEqual(L.filterCrops(crops, {}).length, crops.length);
});
test('averagePrice averages mandi midpoints and handles unknown crop', () => {
  assert.strictEqual(L.averagePrice(prices, 'wheat'), (2375 + 2340) / 2);
  assert.strictEqual(L.averagePrice(prices, 'nope'), null);
});
test('estimate computes revenue, cost and profit', () => {
  const r = L.estimate(crops, prices, { cropId: 'wheat', acres: 2, yieldPerAcre: 18, costPerAcre: 20000 });
  assert.deepStrictEqual([r.revenue, r.totalCost, r.profit], [84870, 40000, 44870]);
});
test('estimate can show a loss and defaults cost to zero', () => {
  const loss = L.estimate(crops, prices, { cropId: 'wheat', acres: 1, yieldPerAcre: 1, costPerAcre: 50000 });
  assert.ok(loss.profit < 0);
  assert.strictEqual(L.estimate(crops, prices, { cropId: 'rice', acres: 1, yieldPerAcre: 1 }).totalCost, 0);
});
test('estimate rejects bad numbers, unknown crop and missing price data', () => {
  for (const bad of [{ acres: 0 }, { acres: -1 }, { acres: 'x' }, { acres: 5000 }, { yieldPerAcre: 0 }, { costPerAcre: -5 }]) {
    assert.ok(L.estimate(crops, prices, { cropId: 'wheat', acres: 1, yieldPerAcre: 1, costPerAcre: 0, ...bad }).error);
  }
  assert.ok(L.estimate(crops, prices, { cropId: 'x', acres: 1, yieldPerAcre: 1 }).error);
  assert.ok(L.estimate(crops, [], { cropId: 'wheat', acres: 1, yieldPerAcre: 1 }).missing);
});
test('validateQuery accepts good input and reports each bad field', () => {
  const ok = L.validateQuery({ name: 'Ramesh', phone: '9876543210', district: 'Patna', message: 'When to sow wheat?' });
  assert.deepStrictEqual(ok.fields, {});
  const bad = L.validateQuery({ name: 'R', phone: '5876543210', district: '', message: 'short' });
  assert.deepStrictEqual(Object.keys(bad.fields).sort(), ['district', 'message', 'name', 'phone']);
  assert.deepStrictEqual(Object.keys(L.validateQuery().fields).length, 4);
});
test('cropsForMonth finds sowing and harvest crops', () => {
  const dec = L.cropsForMonth(crops, 12);
  assert.ok(dec.sow.some(c => c.id === 'wheat') && dec.harvest.some(c => c.id === 'sugarcane'));
});

// Static accessibility and security checks on the page markup.
const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
test('page has lang, title, viewport, skip link, main landmark and nav label', () => {
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<title>[^<]+<\/title>/);
  assert.match(html, /name="viewport"/);
  assert.match(html, /class="skip" href="#main"/);
  assert.match(html, /<main id="main">/);
  assert.match(html, /<nav aria-label=/);
});
test('every form control has a matching label', () => {
  const ids = [...html.matchAll(/<(?:input|select|textarea)[^>]*\sid="([^"]+)"/g)].map(m => m[1]);
  assert.ok(ids.length >= 9);
  for (const id of ids) assert.ok(html.includes(`for="${id}"`), `no label for #${id}`);
});
test('no inline scripts, inline styles or inline handlers (CSP friendly)', () => {
  assert.ok(!/<script(?![^>]*\ssrc=)[^>]*>/.test(html));
  assert.ok(!/\sstyle="/.test(html));
  assert.ok(!/\son[a-z]+="/.test(html));
  assert.match(html, /Content-Security-Policy/);
});
test('live regions exist for results', () => {
  assert.ok((html.match(/aria-live="polite"/g) || []).length >= 3);
});
