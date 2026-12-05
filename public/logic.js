/* Pure logic shared by the browser (static Pages mode) and the Node server.
   No DOM and no I/O, so it is unit tested directly. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AgriLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var PHONE_RE = /^[6-9][0-9]{9}$/;

  function clean(value, max) {
    return String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
  }

  function filterCrops(crops, opts) {
    var season = opts.season || '', district = opts.district || '';
    var q = clean(opts.q, 40).toLowerCase();
    return crops.filter(function (c) {
      return (!season || c.season === season) &&
        (!district || c.regions.indexOf(district) > -1) &&
        (!q || c.name.toLowerCase().indexOf(q) > -1 || c.nameHi.indexOf(q) > -1);
    });
  }

  function averagePrice(prices, cropId) {
    var rows = prices.filter(function (p) { return p.cropId === cropId; });
    if (!rows.length) return null;
    return rows.reduce(function (s, p) { return s + (p.min + p.max) / 2; }, 0) / rows.length;
  }

  /* Returns { error } or { crop, pricePerUnit, revenue, totalCost, profit }. */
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

  /* Cleans a question form and returns { value, fields } where fields holds any errors. */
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

  /* Months list for a given month number (1-12). */
  function cropsForMonth(crops, month) {
    return {
      sow: crops.filter(function (c) { return c.sowMonths.indexOf(month) > -1; }),
      harvest: crops.filter(function (c) { return c.harvestMonths.indexOf(month) > -1; })
    };
  }

  return { clean: clean, filterCrops: filterCrops, averagePrice: averagePrice, estimate: estimate, validateQuery: validateQuery, cropsForMonth: cropsForMonth };
});
