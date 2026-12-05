# AgriTech Bihar: Empowering Farmers Through Technology

A small web portal for Bihar farmers (Kisan Saathi). It puts crop advice, mandi prices, government schemes, an income estimator and a question desk in one place, in English with Hindi labels.

## Features
- **Crop advisor**: filter by season, district or name. Sowing and harvest time, water, soil and tips.
- **Mandi prices**: min, max and average per crop and mandi (sample data).
- **Government schemes**: PM-KISAN, PM Fasal Bima, Kisan Credit Card, Soil Health Card, Bihar Diesel Anudan.
- **Income estimator**: acres x yield x price minus cost.
- **Ask an expert**: validated query form.

## Run
```
npm install
npm start      # http://localhost:8080
npm test       # 16 tests, Node built-in test runner
```

## API
`GET /health`, `GET /api/crops?season=&district=&q=`, `GET /api/crops/:id`, `GET /api/districts`, `GET /api/prices?crop=`, `GET /api/schemes?tag=`, `POST /api/estimate`, `POST /api/queries`

## How it covers the judging parameters
- **Code quality**: small modules (`data.js`, `app.js`, `server.js`), plain readable code, one dependency (express).
- **Security**: strict Content-Security-Policy and other headers, no inline scripts, `textContent` rendering (no XSS), input cleaning and validation, 10 kb body limit, per-IP rate limit, `x-powered-by` off, non-root container, no secrets.
- **Efficiency**: no database, static file caching, tiny image, fast cold start.
- **Testing**: `test/api.test.js` covers endpoints, validation, headers, rate limit, malformed and oversized bodies.
- **Accessibility**: skip link, landmarks, labelled fields, `aria-live` results, field errors tied with `aria-describedby`, visible focus, high contrast, scrollable table region, `lang="hi"` on Hindi text, reduced-motion safe.
- **Problem statement alignment**: gives Bihar farmers local crop, price and scheme information plus a support channel.

## Deploy to Google Cloud Run
```
gcloud run deploy agritech-bihar --source . --region asia-south1 --allow-unauthenticated
```
The app listens on `$PORT` (set by Cloud Run) and has a `/health` endpoint.

Data is sample data for demonstration only.
