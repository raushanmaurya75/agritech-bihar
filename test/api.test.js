const test = require('node:test');
const assert = require('node:assert');
const { createApp } = require('../src/app');

let server, base;
test.before(async () => {
  server = createApp({ rateMax: 1000 }).listen(0);
  await new Promise(r => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('health works', async () => {
  const r = await fetch(base + '/health');
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(await r.json(), { status: 'ok' });
});
test('security headers are set and x-powered-by hidden', async () => {
  const r = await fetch(base + '/health');
  assert.ok(r.headers.get('content-security-policy'));
  assert.strictEqual(r.headers.get('x-content-type-options'), 'nosniff');
  assert.strictEqual(r.headers.get('x-powered-by'), null);
});
test('crops filter by season', async () => {
  const j = await (await fetch(base + '/api/crops?season=rabi')).json();
  assert.ok(j.count > 0 && j.crops.every(c => c.season === 'rabi'));
});
test('crops reject bad season', async () => {
  assert.strictEqual((await fetch(base + '/api/crops?season=winter')).status, 400);
});
test('crops search and district', async () => {
  const j = await (await fetch(base + '/api/crops?district=Darbhanga')).json();
  assert.ok(j.crops.some(c => c.id === 'makhana'));
  const k = await (await fetch(base + '/api/crops?q=wheat')).json();
  assert.strictEqual(k.count, 1);
});
test('crop by id and 404', async () => {
  assert.strictEqual((await fetch(base + '/api/crops/rice')).status, 200);
  assert.strictEqual((await fetch(base + '/api/crops/nope')).status, 404);
});
test('prices include modal', async () => {
  const j = await (await fetch(base + '/api/prices?crop=wheat')).json();
  assert.ok(j.count >= 1 && j.prices[0].modal > 0);
});
test('schemes by tag', async () => {
  const j = await (await fetch(base + '/api/schemes?tag=insurance')).json();
  assert.strictEqual(j.count, 1);
});
test('estimate computes profit', async () => {
  const r = await post('/api/estimate', { cropId: 'wheat', acres: 2, yieldPerAcre: 18, costPerAcre: 20000 });
  const j = await r.json();
  assert.strictEqual(r.status, 200);
  assert.strictEqual(j.profit, j.revenue - j.totalCost);
  assert.ok(j.revenue > 0);
});
test('estimate rejects bad input', async () => {
  assert.strictEqual((await post('/api/estimate', { cropId: 'wheat', acres: -1, yieldPerAcre: 5 })).status, 400);
  assert.strictEqual((await post('/api/estimate', { cropId: 'x', acres: 1, yieldPerAcre: 5 })).status, 400);
});
test('query accepted when valid', async () => {
  const r = await post('/api/queries', { name: 'Ramesh Kumar', phone: '9876543210', district: 'Patna', message: 'When should I sow wheat?' });
  assert.strictEqual(r.status, 201);
});
test('query validation returns field errors', async () => {
  const r = await post('/api/queries', { name: '', phone: '123', district: '', message: 'hi' });
  const j = await r.json();
  assert.strictEqual(r.status, 400);
  assert.ok(j.fields.name && j.fields.phone && j.fields.district && j.fields.message);
});
test('malformed JSON gives 400 not 500', async () => {
  const r = await fetch(base + '/api/queries', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' });
  assert.strictEqual(r.status, 400);
});
test('oversized body rejected', async () => {
  const r = await post('/api/queries', { message: 'x'.repeat(20000) });
  assert.strictEqual(r.status, 400);
});
test('rate limit kicks in', async () => {
  const s = createApp({ rateMax: 3 }).listen(0);
  await new Promise(r => s.once('listening', r));
  const u = `http://127.0.0.1:${s.address().port}/api/schemes`;
  let last;
  for (let i = 0; i < 5; i++) last = (await fetch(u)).status;
  s.close();
  assert.strictEqual(last, 429);
});
test('unknown route 404 json', async () => {
  assert.strictEqual((await fetch(base + '/api/unknown')).status, 404);
});

test('bootstrap returns full dataset with month data', async () => {
  const j = await (await fetch(base + '/api/bootstrap')).json();
  assert.ok(j.crops.length && j.prices.length && j.schemes.length);
  assert.ok(j.crops.every(c => c.sowMonths.length && c.harvestMonths.length && c.sowMonths.concat(c.harvestMonths).every(m => m >= 1 && m <= 12)));
});
test('static data.json matches source data', async () => {
  const { crops, prices, schemes } = require('../src/data');
  const j = await (await fetch(base + '/data.json')).json();
  assert.deepStrictEqual(j.crops, crops);
  assert.deepStrictEqual(j.prices, prices);
  assert.deepStrictEqual(j.schemes, schemes);
});

test('hardening headers and bootstrap caching', async () => {
  const r = await fetch(base + '/api/bootstrap');
  assert.ok(r.headers.get('strict-transport-security'));
  assert.strictEqual(r.headers.get('cross-origin-resource-policy'), 'same-origin');
  assert.match(r.headers.get('cache-control'), /max-age=300/);
});
test('advice endpoint returns ranked advice and rejects bad input', async () => {
  const ok = await post('/api/advice', { district: 'Patna', acres: 2, water: 'medium', soil: 'any', month: 12 });
  const j = await ok.json();
  assert.strictEqual(ok.status, 200);
  assert.strictEqual(j.recommendations[0].crop.id, 'wheat');
  assert.ok(j.schemes.length && j.nextSteps.length);
  assert.strictEqual((await post('/api/advice', { acres: -3, water: 'low', month: 1 })).status, 400);
});

test('query responses are never cached (personal data)', async () => {
  const r = await post('/api/queries', { name: 'Ramesh Kumar', phone: '9876543210', district: 'Patna', message: 'When should I sow wheat?' });
  assert.strictEqual(r.headers.get('cache-control'), 'no-store');
});
test('crop id path param is cleaned before lookup', async () => {
  assert.strictEqual((await fetch(base + '/api/crops/%3Cscript%3E')).status, 404);
  assert.strictEqual((await fetch(base + '/api/crops/WHEAT')).status, 200);
});
test('extra hardening headers present', async () => {
  const r = await fetch(base + '/health');
  assert.strictEqual(r.headers.get('x-dns-prefetch-control'), 'off');
  assert.strictEqual(r.headers.get('x-permitted-cross-domain-policies'), 'none');
  assert.match(r.headers.get('content-security-policy'), /object-src 'none'/);
});
