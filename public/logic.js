/* Pure logic shared by the browser (static Pages mode) and the Node server.
   No DOM and no I/O, so it is unit tested directly. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AgriLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var PHONE_RE = /^[6-9][0-9]{9}$/;

  /**
   * Makes untrusted text safe to store and show: strips control characters, trims, caps length.
   * Rendering uses textContent everywhere, so cleaned text can never become markup.
   * @param {*} value any user-supplied value
   * @param {number} max maximum length kept
   * @returns {string}
   */
  function clean(value, max) {
    return String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
  }

  /**
   * Filters the crop list by season, district and a name search (English or Hindi).
   * @param {Array} crops full crop list
   * @param {{season?: string, district?: string, q?: string}} opts
   * @returns {Array} matching crops
   */
  function filterCrops(crops, opts) {
    var season = opts.season || '', district = opts.district || '';
    var q = clean(opts.q, 40).toLowerCase();
    return crops.filter(function (c) {
      return (!season || c.season === season) &&
        (!district || c.regions.indexOf(district) > -1) &&
        (!q || c.name.toLowerCase().indexOf(q) > -1 || c.nameHi.indexOf(q) > -1);
    });
  }

  /** Mean of mandi midpoint prices for a crop, or null when no mandi lists it. */
  function averagePrice(prices, cropId) {
    var rows = prices.filter(function (p) { return p.cropId === cropId; });
    if (!rows.length) return null;
    return rows.reduce(function (s, p) { return s + (p.min + p.max) / 2; }, 0) / rows.length;
  }

  /**
   * Income estimate for one crop: revenue, cost and profit for the farmer's land.
   * @param {Array} crops
   * @param {Array} prices
   * @param {{cropId: string, acres: number, yieldPerAcre: number, costPerAcre?: number}} input
   * @returns {{error: string, missing?: boolean} | {crop: string, pricePerUnit: number, revenue: number, totalCost: number, profit: number}}
   */
  function estimate(crops, prices, input) {
    var crop = crops.filter(function (c) { return c.id === input.cropId; })[0];
    var a = Number(input.acres), y = Number(input.yieldPerAcre), c = Number(input.costPerAcre || 0);
    if (!crop) return { error: 'Unknown crop' };
    if (![a, y, c].every(isFinite) || a <= 0 || a > 1000 || y <= 0 || y > 10000 || c < 0 || c > 10000000) {
      return { error: 'Enter land, yield and cost as sensible positive numbers' };
    }
    var avg = averagePrice(prices, crop.id);
    if (avg === null) return { error: 'No price data for this crop', missing: true };
    var revenue = Math.round(a * y * avg), totalCost = Math.round(a * c);
    return { crop: crop.name, pricePerUnit: Math.round(avg), revenue: revenue, totalCost: totalCost, profit: revenue - totalCost };
  }

  /**
   * Cleans and validates the question form.
   * @param {{name?, phone?, district?, message?}} body raw form body
   * @returns {{value: object, fields: object}} value is the cleaned form; fields maps bad field names to messages (empty when valid)
   */
  function validateQuery(body) {
    body = body || {};
    var value = { name: clean(body.name, 60), phone: clean(body.phone, 10), district: clean(body.district, 40), message: clean(body.message, 500) };
    var fields = {};
    if (value.name.length < 2) fields.name = 'Enter your name';
    if (!PHONE_RE.test(value.phone)) fields.phone = 'Enter a 10 digit mobile number';
    if (!value.district) fields.district = 'Choose your district';
    if (value.message.length < 10) fields.message = 'Describe your question in at least 10 characters';
    return { value: value, fields: fields };
  }

  /** Crops to sow and to harvest in a given month (1-12): { sow: [], harvest: [] }. */
  function cropsForMonth(crops, month) {
    return {
      sow: crops.filter(function (c) { return c.sowMonths.indexOf(month) > -1; }),
      harvest: crops.filter(function (c) { return c.harvestMonths.indexOf(month) > -1; })
    };
  }


  /* Scoring weights for the advisor, total 125 (SCORE.MAX). Kept as named constants so
     the balance between signals is visible in one place and tunable without hunting literals. */
  var SCORE = { SOW_NOW: 40, SOW_NEXT: 22, SOW_CLOSED: 12, WATER_EXACT: 30, WATER_LESS: 22, DISTRICT: 20, SOIL: 10, PROFIT_MAX: 25, MAX: 125 };
  /* How much a profit estimate counts toward the score, by how actionable it is. */
  var TIMING = { NOW: 1, NEXT: 0.8, CLOSED: 0.5, FAR: 0.25, TREE: 0.5 };

  var WATER_RANK = { low: 1, medium: 2, high: 3, pond: 4 };
  var WATER_LABEL = { low: 'rain-fed or very little irrigation', medium: 'a borewell or limited irrigation', high: 'canal or plenty of irrigation', pond: 'a pond or wetland' };
  var NEED_RANK = { Low: 1, Medium: 2, High: 3, Pond: 4 };
  var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var UNITS_PER_QUINTAL = { 'quintal': 1, 'kg': 100, '10 kg': 10 };

  /**
   * Growing season for a month, as Bihar's agriculture calendar divides the year.
   * @param {number} month 1-12
   * @returns {'kharif'|'rabi'|'zaid'} kharif Jun-Oct (monsoon), rabi Nov-Apr (winter), zaid May (summer gap)
   */
  function seasonOf(month) {
    if (month >= 6 && month <= 10) return 'kharif';
    if (month === 5) return 'zaid';
    return 'rabi';
  }

  var SEASON_NOTE = {
    kharif: 'Kharif season (monsoon sowing, June to October): paddy and maize decisions matter most now. Watch the rain forecast before sowing.',
    rabi: 'Rabi season (winter sowing, November to April): wheat, lentil and mustard are the main decisions now. Sow early for the best yield.',
    zaid: 'Zaid season (the short summer gap): finish harvest and prepare the field; monsoon sowing starts next month.'
  };

  /** One practical water tip per availability level, added to the advisor's next steps. */
  var WATER_STEP = {
    low: 'Mulch between rows and choose short-duration varieties to stretch limited water.',
    medium: 'Plan irrigation for the two critical stages: crown-root initiation and flowering.',
    high: 'Even with plenty of water, drain the field 10 days before harvest to protect grain quality.',
    pond: 'Repair pond banks and nets before the season; fish in the same pond can add a second income.'
  };

  function monthGap(from, to) { return (to - from + 12) % 12; } // months until `to`, 0 = same month

  /* Rs per quintal for a crop, converted from each mandi's unit, averaged over mandis. */
  function pricePerQuintal(prices, cropId) {
    var rows = prices.filter(function (p) { return p.cropId === cropId; });
    if (!rows.length) return null;
    var sum = rows.reduce(function (s, p) { return s + ((p.min + p.max) / 2) * (UNITS_PER_QUINTAL[p.unit] || 1); }, 0);
    return sum / rows.length;
  }

  function monthList(months) { return months.map(function (m) { return MONTH_NAMES[m - 1].slice(0, 3); }).join(', '); }

  /* Scores one crop for a farmer's context. Returns null when the crop is not workable at all
     (the water it needs is more than the farmer has), so it is never recommended.
     score: sowing window 40/22/12, water match 30/22, district fit 20, soil fit 10. */
  function scoreCrop(crop, prices, ctx) {
    var reasons = [], cautions = [], score = 0;
    var avail = WATER_RANK[ctx.water], need = NEED_RANK[crop.water];
    if (need === 4 && ctx.water !== 'pond') return null;
    if (need < 4 && need > avail && ctx.water !== 'pond') return null;
    if (need === 4) { score += SCORE.WATER_EXACT; reasons.push('You have a pond, which this crop needs.'); }
    else if (need === avail) { score += SCORE.WATER_EXACT; reasons.push('Its water need (' + crop.water.toLowerCase() + ') matches what you have.'); }
    else { score += SCORE.WATER_LESS; reasons.push('It needs ' + crop.water.toLowerCase() + ' water, less than you have, so irrigation cost stays low.'); }

    var soonest = Math.min.apply(null, crop.sowMonths.map(function (m) { return monthGap(ctx.month, m); }));
    var justPassed = Math.min.apply(null, crop.sowMonths.map(function (m) { return monthGap(m, ctx.month); })); // months since the most recent sow month
    var timing; // profit counts less when the sowing time is far away
    if (soonest === 0) { score += SCORE.SOW_NOW; timing = TIMING.NOW; reasons.push('The sowing window is open now (' + monthList(crop.sowMonths) + ').'); }
    else if (soonest === 1) { score += SCORE.SOW_NEXT; timing = TIMING.NEXT; reasons.push('Sowing opens next month (' + monthList(crop.sowMonths) + '), so you can prepare now.'); }
    else if (justPassed <= 2) { score += SCORE.SOW_CLOSED; timing = TIMING.CLOSED; cautions.push('The sowing window (' + monthList(crop.sowMonths) + ') just closed; the next chance is in about ' + soonest + ' months. Sow late only if the field is ready and the variety is short duration.'); }
    else { timing = TIMING.FAR; cautions.push('Sowing is in ' + monthList(crop.sowMonths) + ', ' + soonest + ' months from now.'); }

    if (ctx.district && crop.regions.indexOf(ctx.district) > -1) { score += SCORE.DISTRICT; reasons.push('It is commonly grown in ' + ctx.district + '.'); }
    else if (ctx.district) { cautions.push('Not a usual crop in ' + ctx.district + ', so local advice and seed may be harder to find.'); }

    if (ctx.soil && ctx.soil !== 'any') {
      var soilText = crop.soil.toLowerCase();
      var match = ctx.soil === 'clay' ? soilText.indexOf('clay') > -1 : soilText.indexOf(ctx.soil) > -1;
      if (match) { score += SCORE.SOIL; reasons.push('Suits ' + ctx.soil + ' soil (' + crop.soil.toLowerCase() + ').'); }
      else cautions.push('Prefers ' + crop.soil.toLowerCase() + ', your soil is ' + ctx.soil + '.');
    }

    var ppq = pricePerQuintal(prices, crop.id);
    var revenue = ppq === null ? 0 : Math.round(ctx.acres * crop.yieldQ * ppq);
    var cost = Math.round(ctx.acres * crop.costAcre);
    if (crop.longTerm) cautions.push('Tree crop: the orchard takes several years to bear fruit, so the income shown is for a mature orchard.');
    if (crop.longTerm) timing *= TIMING.TREE;
    return { crop: crop, timing: timing, score: score, reasons: reasons, cautions: cautions, estimate: { revenue: revenue, cost: cost, profit: revenue - cost } };
  }

  /* Government schemes that fit this farmer, each with the reason it applies. */
  function matchSchemes(schemes, ctx) {
    var out = [];
    schemes.forEach(function (s) {
      var why = null;
      if (s.id === 'pm-kisan') why = ctx.acres <= 5 ? 'You farm ' + ctx.acres + ' acres, so you are likely a small or marginal farmer.' : 'You hold farmland. Check the income rules on the portal.';
      else if (s.id === 'pmfby') why = 'Insures the crop against flood, drought and pests, which matters most for the crop you pick.';
      else if (s.id === 'kcc') why = 'Cheap credit for seed and inputs before the season starts.';
      else if (s.id === 'dbt-diesel') { if (ctx.water === 'low' || ctx.water === 'medium') why = 'Your irrigation is limited, so diesel support for pumps can help when the state opens it.'; }
      else if (s.id === 'soil-health') why = 'A free soil test shows exactly how much fertiliser you need.';
      if (why) out.push({ id: s.id, name: s.name, benefit: s.benefit, how: s.how, why: why });
    });
    return out;
  }

  /**
   * Ranked, explained crop advice for one farmer.
   * @param {{crops: Array, prices: Array, schemes: Array}} data reference dataset
   * @param {{district: string, acres: number, water: 'low'|'medium'|'high'|'pond', soil?: 'any'|'sandy'|'loam'|'clay', month: number}} input
   * @returns {{error: string} | {ctx: object, seasonNote: string, recommendations: Array, others: Array, excluded: Array, schemes: Array, nextSteps: string[]}}
   */
  function advise(data, input) {
    input = input || {};
    var ctx = {
      district: clean(input.district, 40),
      acres: Number(input.acres),
      water: clean(input.water, 10).toLowerCase(),
      soil: clean(input.soil || 'any', 10).toLowerCase(),
      month: Number(input.month)
    };
    if (!isFinite(ctx.acres) || ctx.acres <= 0 || ctx.acres > 1000) return { error: 'Enter your land size in acres (more than 0, up to 1000)' };
    if (!WATER_RANK[ctx.water]) return { error: 'Choose your water availability' };
    if (['any', 'sandy', 'loam', 'clay'].indexOf(ctx.soil) < 0) return { error: 'Choose a soil type' };
    if (!(ctx.month >= 1 && ctx.month <= 12) || ctx.month % 1 !== 0) return { error: 'Choose a month' };

    var scored = [], excluded = [];
    data.crops.forEach(function (c) {
      var r = scoreCrop(c, data.prices, ctx);
      if (r) scored.push(r); else excluded.push({ id: c.id, name: c.name, reason: 'Needs ' + c.water.toLowerCase() + ' water, but you have ' + WATER_LABEL[ctx.water] + '.' });
    });
    var maxProfit = Math.max.apply(null, scored.map(function (r) { return r.estimate.profit; }).concat([1]));
    scored.forEach(function (r) {
      var bonus = r.estimate.profit > 0 ? Math.round(SCORE.PROFIT_MAX * Math.sqrt(r.estimate.profit / maxProfit) * r.timing) : 0;
      r.score += bonus;
      r.reasons.push(r.estimate.profit > 0 ? 'Estimated profit about Rs ' + r.estimate.profit.toLocaleString('en-IN') + ' on ' + ctx.acres + ' acres (sample prices).' : 'At sample prices this crop may not cover its cost.');
      r.percent = Math.round(r.score / SCORE.MAX * 100);
    });
    scored.sort(function (a, b) { return b.score - a.score || b.estimate.profit - a.estimate.profit; });
    var top = scored.slice(0, 3);
    var steps = [];
    if (top.length) {
      var best = top[0].crop;
      var gap = Math.min.apply(null, best.sowMonths.map(function (m) { return monthGap(ctx.month, m); }));
      steps.push(gap === 0 ? 'Start field preparation and sowing of ' + best.name.replace(/ \(.*\)/, '') + ' now.' : 'Plan ' + best.name.replace(/ \(.*\)/, '') + ' for ' + monthList(best.sowMonths) + ' and prepare the field before that.');
      steps.push('Get a free soil test from the block agriculture office before buying fertiliser.');
      steps.push('Enrol for crop insurance through your bank or CSC before the season cut-off.');
      steps.push(WATER_STEP[ctx.water]);
    } else steps.push('No crop fits your water level this month. Ask a local agriculture officer about pumps, ponds or drought-hardy varieties.');
    ctx.season = seasonOf(ctx.month);
    return { ctx: ctx, seasonNote: SEASON_NOTE[ctx.season], recommendations: top, others: scored.slice(3), excluded: excluded, schemes: matchSchemes(data.schemes, ctx), nextSteps: steps };
  }

  return { advise: advise, seasonOf: seasonOf, pricePerQuintal: pricePerQuintal, matchSchemes: matchSchemes, clean: clean, filterCrops: filterCrops, averagePrice: averagePrice, estimate: estimate, validateQuery: validateQuery, cropsForMonth: cropsForMonth };
});
