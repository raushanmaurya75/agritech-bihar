# AgriTech Bihar: Empowering Farmers Through Technology

Kisan Saathi is a farmer help portal for Bihar. It gives context-aware crop advice, a crop calendar, mandi prices, government scheme matching, an income estimator and a question desk, in English with Hindi labels.

**Live:** https://raushanmaurya75.github.io/agritech-bihar/

## Chosen vertical
**AgriTech Bihar: Empowering Farmers Through Technology.** Bihar farmers mostly hold small plots and decide what to grow using habit, word of mouth and guesswork. Useful facts (what suits this month, what the mandi pays, which scheme they qualify for) are spread over many places. This project puts them in one plain, mobile-first page and turns them into a decision.

## Who it is for (persona)
The design centres on one person: a small or marginal farmer in Bihar with 1-5 acres, a low-cost Android phone, a patchy data connection and limited English, who decides what to grow from habit and word of mouth. Every design choice follows from that:
- Mobile-first, one-column layout with large tap targets; the whole page is about 62 KB (under 20 KB compressed) and runs fully on static hosting, so a slow network or a missing server never blocks it.
- Plain words and short sentences, Hindi labels on every section and a Hindi summary line for the top pick.
- Numbers a farmer actually thinks in: acres, quintals, rupees, mandi names, district names.
- Advice is explained in words (why this crop, what to watch out for), never just a score, because trust needs reasons.

## Decision logic (how the assistant thinks)
The Kisan Saathi advisor is a transparent rule-and-score engine, not a black box. From the farmer's context (district, land in acres, water available, soil, month) it:
1. **Derives the season** from the month (kharif Jun-Oct, rabi Nov-Apr, zaid May) and opens with what that season means for the decision.
2. **Rules out** crops the available water cannot support (rice needs high water; makhana needs a pond), and says why each was left out.
3. **Scores** the rest out of 125 with fixed, visible weights:

   | Signal | Points |
   | --- | --- |
   | Sowing window open now / opens next month / just closed | 40 / 22 / 12 |
   | Water need matches exactly / needs less than available | 30 / 22 |
   | Commonly grown in the farmer's district | 20 |
   | Soil type matches | 10 |
   | Profit bonus (square-root scaled, discounted when sowing is far away and for tree crops) | up to 25 |

4. **Converts** mixed mandi units (quintal, kg, 10 kg) to rupees per quintal so crops compare fairly.
5. **Explains** every pick in words with a per-acre income, cost and profit estimate, **matches schemes** to the farmer's situation, and ends with concrete next steps including a water-specific tip.

## Approach and logic
The core is the **Kisan Saathi advisor** (`advise()` in `public/logic.js`). The farmer gives district, land in acres, water available, soil and month (today by default). For each crop the advisor:
1. **Rules out** crops the water cannot support (for example rice needs high water; makhana needs a pond).
2. **Scores** the rest out of 125: sowing window (open now 40, opens next month 22, just closed 12), water match (30, or 22 if the crop needs less water than available), district fit (20), soil fit (10), and a profit bonus (up to 25, square-root scaled, reduced when sowing is far away and for tree crops).
3. **Explains** each pick in words (why it fits, what to watch out for) and shows an income, cost and profit estimate for the farmer's acres, plus the season the month falls in (kharif, rabi or zaid) and a one-line Hindi summary.
4. **Matches schemes** to the farmer (for example PM-KISAN for 5 acres or less, the diesel subsidy only when irrigation is limited) and gives next steps, including one water-specific tip.

Prices in different units (quintal, kg, 10 kg) are converted to rupees per quintal so crops compare fairly.

## How the solution works
- `public/logic.js` holds all decisions as pure functions (no DOM, no I/O). The Node server and the browser both use it, so there is one source of truth.
- The page loads data once (`api/bootstrap`, or `data.json` on static hosting) and runs the advisor, filters, estimator and form checks locally.
- On GitHub Pages there is no server: everything runs in the browser and questions are kept in localStorage (demo mode). With the Node server, the same logic is exposed as `POST /api/advice`, `/api/estimate` and `/api/queries`.

## Assumptions
- Crop, price, yield and cost figures are **indicative sample data** for demonstration, not live mandi rates. Yield and cost per acre are typical round numbers.
- Water has four levels: rain-fed, borewell, canal, pond. Soil is sandy, loam or clay (or unknown).
- A crop is "in season" when today's month is one of its sowing months. The month can be changed.
- The farmer has not yet sown; the advisor does not model existing crops or crop rotation.
- Scheme matching is a guide. Eligibility is decided by the scheme rules and the block agriculture office.
- Litchi is a tree crop, so its income is for a mature orchard and its score is reduced.

## Features
- **Kisan Saathi advisor**: ranked crops with reasons, schemes and next steps for your district, land, water, soil and month. Opens with the current season (kharif, rabi or zaid) and a one-line Hindi summary of the top pick.
- **Crop calendar and guide**: sow and harvest months, filters by season, district and name.
- **Mandi prices**: min, max and average per crop and mandi (sample data).
- **Government schemes**: PM-KISAN, PM Fasal Bima, Kisan Credit Card, Soil Health Card, Bihar Diesel Anudan.
- **Income estimator**: acres x yield x price minus cost.
- **Ask an expert**: validated query form.

## Run
```
npm install
npm start      # http://localhost:8080
npm test       # 64 tests, Node built-in test runner
npm run test:coverage  # line/branch coverage (shared logic: 99% lines, 100% functions; the browser code is covered by the jsdom tests)
npm run lint   # ESLint, zero errors
```

## API
`POST /api/advice` (advisor), `GET /health`, `GET /api/crops?season=&district=&q=`, `GET /api/crops/:id`, `GET /api/districts`, `GET /api/prices?crop=`, `GET /api/schemes?tag=`, `POST /api/estimate`, `POST /api/queries`

## How it covers the judging parameters
- **Code quality**: small modules, decisions isolated in one pure, JSDoc-documented, unit-tested file (`public/logic.js`) shared by server and browser, plain readable code, one dependency (express), ESLint (`npm run lint`, zero errors) and EditorConfig.
- **Security**: strict Content-Security-Policy with `connect-src` and `upgrade-insecure-requests` (header on the server, meta tag on static hosting), HSTS, CORP, COOP, DNS-prefetch and cross-domain-policy lockdown, `no-referrer` policy, no inline scripts, `textContent` rendering (no XSS), input cleaning and validation on every endpoint including path parameters, query answers marked `no-store`, 10 kb body limit, per-IP rate limit with a bounded in-memory table, `x-powered-by` off, non-root container with health check and graceful shutdown, `npm audit` clean, no secrets, SECURITY.md.
- **Efficiency**: no database, static file caching, tiny image, fast cold start.
- **Testing**: 64 tests (99% line and 100% function coverage of the shared logic module; run `npm run test:coverage`): endpoints, validation, headers, caching rules, rate limit, malformed and oversized bodies, the shared front-end logic (advisor ranking, season detection, water exclusion, month and soil effects, scheme matching, filters, estimator, form validation limits, hostile input) and static checks of the page markup (labels, landmarks, no inline scripts, full CSP) plus a parity check that the built Pages folder matches the source. `test/dom.test.js` runs the real page and `public/app.js` in jsdom (data loading, filters, advisor, estimator, question form, validation errors, hostile input, load failure) and runs an automated **axe-core accessibility audit** before and after advice is shown (zero violations; colour contrast is verified by calculation instead because jsdom has no layout). Dev-only dependencies: jsdom and axe-core.
- **Accessibility**: skip link, landmarks, labelled fields, `aria-live` results, field errors tied with `aria-describedby`, visible focus, text contrast above 4.5:1 and form borders above 3:1 (checked), scrollable table region, `lang="hi"` on Hindi text, reduced-motion safe.
- **Problem statement alignment**: a context-aware advisor (district, land, water, soil, month) that ranks crops with visible reasoning, matches schemes and shows expected income, built for small Bihar farms.

## Live site (GitHub Pages)
https://raushanmaurya75.github.io/agritech-bihar/ runs fully in the browser: the page tries `api/bootstrap`, and on static hosting falls back to `data.json`. Estimates are computed in the browser and questions are kept in localStorage (demo mode). GitHub Pages serves the `main` branch, `/docs` folder (the repo has a single branch). Rebuild it with `npm run build:pages` and commit.

## Project structure
```
src/        Express app (app.js), data (data.js), entry point (server.js)
public/     Front end: index.html, style.css, app.js (DOM), logic.js (pure logic shared with the server)
test/       api.test.js (HTTP, headers, limits), logic.test.js (shared logic, markup accessibility checks)
docs/       Built static site served by GitHub Pages (generated by scripts/build-pages.js)
scripts/    build-pages.js
```

## Deploy to Google Cloud Run (optional)
```
gcloud run deploy agritech-bihar --source . --region asia-south1 --allow-unauthenticated
```
The app listens on `$PORT` (set by Cloud Run) and has a `/health` endpoint.

Data is sample data for demonstration only.

## Challenge checklist
- **Public GitHub repository** with a **single branch** (main), **under 10 MB** (about 0.3 MB).
- **README** covers the chosen vertical, approach and logic, how it works, and assumptions (this file).
- **Smart, dynamic assistant**: the Kisan Saathi advisor builds every answer fresh from the farmer's inputs and the current month; no fixed text, no two contexts give the same advice.
- **Logical decisions from user context**: a transparent rule-and-score engine with visible weights (Decision logic above).
- **Practical real-world usability**: works on GitHub Pages with no server, mobile-first for cheap Android phones, Hindi labels and summary, honest about sample data, question desk works in demo mode offline.
- **Clean, maintainable code**: one shared pure-logic module used by both browser and server, named constants for every scoring weight, JSDoc, ESLint clean, 64 tests, one runtime dependency, modern `const`/`let` front-end code split into small documented functions.
- **Design around the vertical's persona and logic**: see Who it is for and Decision logic above.
