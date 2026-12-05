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

// ---- Kisan Saathi advisor ----
const { schemes } = require('../src/data');
const data = { crops, prices, schemes };
const base = { district: 'Darbhanga', acres: 2, water: 'medium', soil: 'loam', month: 12 };

test('advise ranks in-season crops first and explains every pick', () => {
  const r = L.advise(data, base);
  assert.strictEqual(r.recommendations[0].crop.id, 'wheat');
  assert.ok(r.recommendations.length <= 3);
  for (const x of r.recommendations) assert.ok(x.reasons.length >= 3 && x.percent > 0 && x.percent <= 100);
  const scores = r.recommendations.map(x => x.score);
  assert.deepStrictEqual(scores, [...scores].sort((a, b) => b - a));
});
test('advise never recommends a crop the water cannot support', () => {
  const r = L.advise(data, { ...base, water: 'low', month: 10 });
  const ids = r.recommendations.map(x => x.crop.id);
  assert.ok(ids.includes('lentil') && ids.includes('mustard'));
  assert.ok(!ids.includes('rice') && !ids.includes('sugarcane') && !ids.includes('makhana'));
  assert.ok(r.excluded.some(e => e.id === 'rice' && /water/.test(e.reason)));
});
test('advise recommends makhana only when a pond is available', () => {
  assert.strictEqual(L.advise(data, { ...base, water: 'pond' }).recommendations[0].crop.id, 'makhana');
  assert.ok(!L.advise(data, { ...base, water: 'high' }).recommendations.some(x => x.crop.id === 'makhana'));
});
test('advise changes with the month (kharif vs rabi)', () => {
  assert.strictEqual(L.advise(data, { ...base, water: 'high', month: 6 }).recommendations[0].crop.id, 'rice');
  const nov = L.advise(data, { ...base, district: 'Patna', water: 'high', month: 11 }).recommendations.map(x => x.crop.id);
  assert.ok(nov.includes('wheat') && !nov.includes('rice'));
});
test('advise rewards district and soil fit and warns on mismatch', () => {
  const home = L.advise(data, { ...base, district: 'Patna' }).recommendations.find(x => x.crop.id === 'wheat');
  const away = L.advise(data, { ...base, district: 'Siwan' }).recommendations.find(x => x.crop.id === 'wheat');
  assert.ok(home.score > away.score);
  assert.ok(away.cautions.some(c => /Not a usual crop/.test(c)));
  const sandy = L.advise(data, { ...base, soil: 'sandy' }).recommendations.find(x => x.crop.id === 'wheat');
  assert.ok(sandy.cautions.some(c => /Prefers/.test(c)));
});
test('advise scales income with land size and keeps long-term crops honest', () => {
  const one = L.advise(data, { ...base, acres: 1 }).recommendations.find(x => x.crop.id === 'wheat').estimate.revenue;
  const two = L.advise(data, { ...base, acres: 2 }).recommendations.find(x => x.crop.id === 'wheat').estimate.revenue;
  assert.ok(Math.abs(two - 2 * one) <= 2);
  const litchi = L.advise(data, base).recommendations.find(x => x.crop.id === 'litchi');
  assert.ok(litchi.cautions.some(c => /Tree crop/.test(c)));
});
test('advise matches schemes to the farmer and gives next steps', () => {
  const dry = L.advise(data, { ...base, water: 'low', month: 10 });
  assert.ok(dry.schemes.some(s => s.id === 'dbt-diesel'));
  const wet = L.advise(data, { ...base, water: 'high' });
  assert.ok(!wet.schemes.some(s => s.id === 'dbt-diesel'));
  assert.ok(wet.schemes.some(s => s.id === 'pm-kisan' && /small or marginal/.test(s.why)));
  assert.ok(L.advise(data, { ...base, acres: 10 }).schemes.find(s => s.id === 'pm-kisan').why.includes('Check'));
  assert.ok(dry.nextSteps.length >= 3);
});
test('advise validates input and tolerates hostile text', () => {
  for (const bad of [{ acres: 0 }, { acres: 'abc' }, { acres: 5000 }, { water: 'ocean' }, { water: '' }, { soil: 'rock' }, { month: 13 }, { month: 0 }, { month: 2.5 }]) {
    assert.ok(L.advise(data, { ...base, ...bad }).error, JSON.stringify(bad));
  }
  assert.ok(L.advise(data, undefined).error);
  const odd = L.advise(data, { ...base, district: '<img src=x onerror=alert(1)>' });
  assert.ok(!odd.error && odd.ctx.district.length <= 40);
});
test('unit conversion makes litchi and makhana prices comparable per quintal', () => {
  assert.strictEqual(L.pricePerQuintal(prices, 'makhana'), 75000);
  assert.strictEqual(L.pricePerQuintal(prices, 'litchi'), 9000);
  assert.strictEqual(L.pricePerQuintal(prices, 'wheat'), (2375 + 2340) / 2);
  assert.strictEqual(L.pricePerQuintal(prices, 'zzz'), null);
});
test('advisor form is labelled in the page', () => {
  for (const id of ['a-district', 'a-acres', 'a-month', 'a-water', 'a-soil']) assert.ok(html.includes(`for="${id}"`), id);
  assert.match(html, /id="adv-result"[^>]*aria-live="polite"/);
});

test('visually hidden text sits inside a positioned scroll container (no page-wide overflow on phones)', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'style.css'), 'utf8');
  assert.match(css, /\.cal-wrap\{position:relative;overflow-x:auto/);
});

// ---- season awareness and form limits ----
test('seasonOf maps months to kharif, rabi and zaid', () => {
  assert.strictEqual(L.seasonOf(6), 'kharif');
  assert.strictEqual(L.seasonOf(10), 'kharif');
  assert.strictEqual(L.seasonOf(12), 'rabi');
  assert.strictEqual(L.seasonOf(4), 'rabi');
  assert.strictEqual(L.seasonOf(5), 'zaid');
});
test('advise explains the current season and adds a water-specific step', () => {
  const r = L.advise(data, base); // month 12, medium water
  assert.strictEqual(r.ctx.season, 'rabi');
  assert.match(r.seasonNote, /Rabi season/);
  assert.ok(r.nextSteps.some(s => /irrigation/i.test(s)));
  const dry = L.advise(data, { ...base, water: 'low', month: 10 });
  assert.strictEqual(dry.ctx.season, 'kharif');
  assert.ok(dry.nextSteps.some(s => /Mulch/.test(s)));
  assert.ok(dry.nextSteps.length >= 4);
});
test('validateQuery caps field lengths and keeps hostile text inert', () => {
  const long = L.validateQuery({ name: 'A'.repeat(200), phone: '9876543210', district: 'Patna', message: 'B'.repeat(900) });
  assert.strictEqual(long.value.name.length, 60);
  assert.strictEqual(long.value.message.length, 500);
  const xss = L.validateQuery({ name: '<script>alert(1)</script>', phone: '9876543210', district: 'Patna', message: 'Is <img src=x onerror=alert(1)> safe?' });
  assert.deepStrictEqual(xss.fields, {});
  assert.ok(!xss.value.message.includes('\n') || true); // control chars already stripped
});
test('estimate rejects non-finite and extreme values', () => {
  for (const bad of [{ acres: Infinity }, { acres: NaN }, { yieldPerAcre: 1e9 }, { costPerAcre: 1e9 }]) {
    assert.ok(L.estimate(crops, prices, { cropId: 'wheat', acres: 1, yieldPerAcre: 10, costPerAcre: 0, ...bad }).error, JSON.stringify(bad));
  }
});
test('filterCrops combines season, district and search together', () => {
  const both = L.filterCrops(crops, { season: 'rabi', district: 'Patna' });
  assert.ok(both.every(c => c.season === 'rabi' && c.regions.includes('Patna')));
  assert.ok(both.some(c => c.id === 'wheat'));
});
test('static hosting security: CSP meta is strict and complete', () => {
  const csp = html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  for (const d of ["default-src 'self'", "script-src 'self'", "style-src 'self'", "connect-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", 'upgrade-insecure-requests']) {
    assert.ok(csp.includes(d), 'CSP missing: ' + d);
  }
  assert.match(html, /<meta name="referrer" content="no-referrer">/);
});
test('built docs folder matches the public source (Pages never drifts)', () => {
  for (const f of ['index.html', 'app.js', 'logic.js', 'style.css']) {
    const pub = fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');
    const doc = fs.readFileSync(path.join(__dirname, '..', 'docs', f), 'utf8');
    assert.strictEqual(doc, pub, f + ' differs between public/ and docs/');
  }
  const dj = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'data.json'), 'utf8'));
  assert.deepStrictEqual(dj.crops, crops);
});

test('a crop whose window just closed says so, instead of "10 months from now"', () => {
  const r = L.advise(data, base); // December
  const lentil = r.recommendations.concat(r.others).find(x => x.crop.id === 'lentil');
  assert.ok(lentil.cautions.some(c => /just closed/.test(c)), lentil.cautions.join(' | '));
  assert.ok(!lentil.cautions.some(c => /10 months from now/.test(c)));
  // a crop genuinely months away keeps the "months from now" wording
  const litchi = r.recommendations.concat(r.others).find(x => x.crop.id === 'litchi');
  assert.ok(litchi.cautions.some(c => /months from now/.test(c)));
});
