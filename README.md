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
npm test       # 30+ tests, Node built-in test runner
```

## API
`GET /health`, `GET /api/crops?season=&district=&q=`, `GET /api/crops/:id`, `GET /api/districts`, `GET /api/prices?crop=`, `GET /api/schemes?tag=`, `POST /api/estimate`, `POST /api/queries`

## How it covers the judging parameters
- **Code quality**: small modules (`data.js`, `app.js`, `server.js`), plain readable code, one dependency (express).
- **Security**: strict Content-Security-Policy (header on the server, meta tag on static hosting), HSTS, CORP and other headers, no inline scripts, `textContent` rendering (no XSS), input cleaning and validation, 10 kb body limit, per-IP rate limit, `x-powered-by` off, non-root container, no secrets.
- **Efficiency**: no database, static file caching, tiny image, fast cold start.
- **Testing**: 30+ tests: endpoints, validation, headers, rate limit, malformed and oversized bodies, the shared front-end logic (filters, estimator, form validation) and static checks of the page markup (labels, landmarks, no inline scripts). CI runs them on every push.
- **Accessibility**: skip link, landmarks, labelled fields, `aria-live` results, field errors tied with `aria-describedby`, visible focus, text contrast above 4.5:1 and form borders above 3:1 (checked), scrollable table region, `lang="hi"` on Hindi text, reduced-motion safe.
- **Problem statement alignment**: gives Bihar farmers local crop, price and scheme information plus a support channel.

## Live site (GitHub Pages)
https://raushanmaurya75.github.io/agritech-bihar/ runs fully in the browser: the page tries `api/bootstrap`, and on static hosting falls back to `data.json`. Estimates are computed in the browser and questions are kept in localStorage (demo mode). Deploy with `GH_TOKEN=... sh scripts/deploy-pages.sh` (builds `dist/` and pushes the `gh-pages` branch).

## Project structure
```
src/        Express app (app.js), data (data.js), entry point (server.js)
public/     Front end: index.html, style.css, app.js (DOM), logic.js (pure logic shared with the server)
test/       api.test.js (HTTP, headers, limits), logic.test.js (shared logic, markup accessibility checks)
scripts/    build-pages.js, deploy-pages.sh
.github/    CI workflow (npm test on every push)
```

## Deploy to Google Cloud Run (optional)
```
gcloud run deploy agritech-bihar --source . --region asia-south1 --allow-unauthenticated
```
The app listens on `$PORT` (set by Cloud Run) and has a `/health` endpoint.

Data is sample data for demonstration only.
