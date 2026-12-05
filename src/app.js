const express = require('express');
const path = require('path');
const { crops, prices, schemes } = require('./data');

const SEASONS = ['kharif', 'rabi', 'zaid'];
const PHONE_RE = /^[6-9][0-9]{9}$/;

function clean(value, max) {
  return String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

// Small in-memory rate limiter, no extra dependency needed.
function rateLimit({ windowMs, max }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip;
    const entry = hits.get(key);
    if (!entry || now - entry.start > windowMs) {
      hits.set(key, { start: now, count: 1 });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.start + windowMs - now) / 1000)));
      return res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
    }
    next();
  };
}

function securityHeaders(req, res, next) {
  res.set({
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'geolocation=(), camera=(), microphone=()',
    'Cross-Origin-Opener-Policy': 'same-origin'
  });
  next();
}

function createApp(options = {}) {
  const app = express();
  const queries = [];
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // Cloud Run sits behind Google's proxy
  app.use(securityHeaders);
  app.use(express.json({ limit: '10kb' }));
  app.use('/api', rateLimit({ windowMs: 60000, max: options.rateMax || 120 }));

  app.get('/health', (req, res) => res.json({ status: 'ok' }));

  // One call for the whole reference dataset. The front end filters locally.
  app.get('/api/bootstrap', (req, res) => {
    res.json({ crops, prices, schemes, note: 'Indicative sample prices in Rs. Check your local mandi for live rates.' });
  });

  app.get('/api/crops', (req, res) => {
    const season = clean(req.query.season, 10).toLowerCase();
    const q = clean(req.query.q, 40).toLowerCase();
    const district = clean(req.query.district, 40).toLowerCase();
    if (season && !SEASONS.includes(season)) return res.status(400).json({ error: 'season must be kharif, rabi or zaid' });
    const list = crops.filter(c =>
      (!season || c.season === season) &&
      (!q || c.name.toLowerCase().includes(q) || c.nameHi.includes(q)) &&
      (!district || c.regions.some(r => r.toLowerCase() === district)));
    res.json({ count: list.length, crops: list });
  });

  app.get('/api/crops/:id', (req, res) => {
    const crop = crops.find(c => c.id === req.params.id);
    if (!crop) return res.status(404).json({ error: 'Crop not found' });
    res.json(crop);
  });

  app.get('/api/districts', (req, res) => {
    const set = new Set();
    crops.forEach(c => c.regions.forEach(r => set.add(r)));
    res.json({ districts: [...set].sort() });
  });

  app.get('/api/prices', (req, res) => {
    const cropId = clean(req.query.crop, 20).toLowerCase();
    const list = prices.filter(p => !cropId || p.cropId === cropId).map(p => {
      const crop = crops.find(c => c.id === p.cropId);
      return { ...p, crop: crop ? crop.name : p.cropId, modal: Math.round((p.min + p.max) / 2) };
    });
    res.json({ note: 'Indicative sample prices in Rs. Check your local mandi for live rates.', count: list.length, prices: list });
  });

  app.get('/api/schemes', (req, res) => {
    const tag = clean(req.query.tag, 20).toLowerCase();
    const list = schemes.filter(s => !tag || s.tags.includes(tag));
    res.json({ count: list.length, schemes: list });
  });

  // Simple calculator: expected income for an area, crop and yield.
  app.post('/api/estimate', (req, res) => {
    const { cropId, acres, yieldPerAcre, costPerAcre } = req.body || {};
    const crop = crops.find(c => c.id === cropId);
    const a = Number(acres), y = Number(yieldPerAcre), cost = Number(costPerAcre || 0);
    if (!crop) return res.status(400).json({ error: 'Unknown crop' });
    if (![a, y, cost].every(Number.isFinite) || a <= 0 || a > 1000 || y <= 0 || y > 10000 || cost < 0 || cost > 10000000) {
      return res.status(400).json({ error: 'acres, yieldPerAcre and costPerAcre must be sensible positive numbers' });
    }
    const rows = prices.filter(p => p.cropId === crop.id);
    if (!rows.length) return res.status(404).json({ error: 'No price data for this crop' });
    const modal = rows.reduce((s, p) => s + (p.min + p.max) / 2, 0) / rows.length;
    const revenue = Math.round(a * y * modal);
    const totalCost = Math.round(a * cost);
    res.json({ crop: crop.name, pricePerUnit: Math.round(modal), revenue, totalCost, profit: revenue - totalCost });
  });

  app.post('/api/queries', (req, res) => {
    const body = req.body || {};
    const name = clean(body.name, 60);
    const phone = clean(body.phone, 10);
    const district = clean(body.district, 40);
    const message = clean(body.message, 500);
    const errors = {};
    if (name.length < 2) errors.name = 'Enter your name';
    if (!PHONE_RE.test(phone)) errors.phone = 'Enter a 10 digit mobile number';
    if (!district) errors.district = 'Choose your district';
    if (message.length < 10) errors.message = 'Describe your question in at least 10 characters';
    if (Object.keys(errors).length) return res.status(400).json({ error: 'Please fix the form', fields: errors });
    if (queries.length >= 1000) queries.shift();
    const record = { id: queries.length + 1, name, district, message, createdAt: new Date().toISOString() };
    queries.push({ ...record, phone });
    res.status(201).json({ id: record.id, status: 'received', message: 'Thank you. An agriculture officer will call you.' });
  });

  app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: '1h' }));
  app.use((req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') return res.status(400).json({ error: 'Invalid request body' });
    console.error(err.message);
    res.status(500).json({ error: 'Something went wrong' });
  });
  return app;
}

module.exports = { createApp };
