const express = require('express');
const path = require('path');
const { crops, prices, schemes } = require('./data');
const logic = require('../public/logic');

const SEASONS = ['kharif', 'rabi', 'zaid'];
const { clean } = logic;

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
    // Sweep expired entries occasionally so the map cannot grow without bound.
    if (hits.size > 1000) {
      for (const [k, v] of hits) { if (now - v.start > windowMs) hits.delete(k); }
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
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Strict-Transport-Security': 'max-age=15552000; includeSubDomains',
    'X-DNS-Prefetch-Control': 'off',
    'X-Permitted-Cross-Domain-Policies': 'none'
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
    res.set('Cache-Control', 'public, max-age=300');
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
    const crop = crops.find(c => c.id === clean(req.params.id, 20).toLowerCase());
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

  // Income calculator. The maths lives in public/logic.js, shared with the static site.
  app.post('/api/estimate', (req, res) => {
    const result = logic.estimate(crops, prices, req.body || {});
    if (result.error) return res.status(result.missing ? 404 : 400).json({ error: result.error });
    res.json(result);
  });

  // Context-aware crop advisor, same logic the static site runs in the browser.
  app.post('/api/advice', (req, res) => {
    const result = logic.advise({ crops, prices, schemes }, req.body);
    if (result.error) return res.status(400).json({ error: result.error });
    res.json(result);
  });

  app.post('/api/queries', (req, res) => {
    res.set('Cache-Control', 'no-store'); // answers can hold personal details; never cache them
    const { value, fields } = logic.validateQuery(req.body);
    if (Object.keys(fields).length) return res.status(400).json({ error: 'Please fix the form', fields });
    if (queries.length >= 1000) queries.shift();
    const id = queries.length + 1;
    queries.push({ id, ...value, createdAt: new Date().toISOString() });
    res.status(201).json({ id, status: 'received', message: 'Thank you. An agriculture officer will call you.' });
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
