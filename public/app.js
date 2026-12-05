(function () {
  'use strict';
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var PHONE_RE = /^[6-9][0-9]{9}$/;
  var data = { crops: [], prices: [], schemes: [], note: '' };
  var live = false; // true when the Node API answered, false on static hosting (GitHub Pages)

  function $(id) { return document.getElementById(id); }
  function el(tag, text, cls) {
    var n = document.createElement(tag);
    if (text != null) n.textContent = text; // textContent only, so no HTML injection
    if (cls) n.className = cls;
    return n;
  }
  function add(parent) { for (var i = 1; i < arguments.length; i++) parent.appendChild(arguments[i]); return parent; }
  function rupee(n) { return 'Rs ' + Number(n).toLocaleString('en-IN'); }
  function clean(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max); }
  function cropById(id) { return data.crops.filter(function (c) { return c.id === id; })[0]; }

  // Relative URLs so the same files work at / (Node) and /repo-name/ (GitHub Pages).
  function loadData() {
    if (/github\.io$/.test(location.hostname)) return fetch('data.json').then(function (r) { return r.json(); });
    return fetch('api/bootstrap').then(function (r) {
      if (!r.ok) throw new Error('no api');
      return r.json();
    }).then(function (j) { live = true; return j; }).catch(function () {
      return fetch('data.json').then(function (r) { return r.json(); });
    });
  }

  // ---------- calendar ----------
  function names(list) { return list.map(function (c) { return c.name.replace(/ \(.*\)/, ''); }).join(', ') || 'Nothing major'; }
  function renderNow(month) {
    var sow = data.crops.filter(function (c) { return c.sowMonths.indexOf(month) > -1; });
    var har = data.crops.filter(function (c) { return c.harvestMonths.indexOf(month) > -1; });
    $('month-label').textContent = 'Today: ' + FULL[month - 1];
    var box = $('now'); box.textContent = '';
    var a = el('div'); add(a, el('h3', 'Sow in ' + FULL[month - 1]), el('p', names(sow)));
    var b = el('div', null, 'h'); add(b, el('h3', 'Harvest in ' + FULL[month - 1]), el('p', names(har)));
    add(box, a, b);
  }
  function renderCalendar(month) {
    var head = document.querySelector('.cal thead tr');
    MONTHS.forEach(function (m, i) {
      var th = el('th', m); th.scope = 'col';
      if (i + 1 === month) th.className = 'cur';
      head.appendChild(th);
    });
    var body = $('cal-body');
    data.crops.forEach(function (c) {
      var tr = el('tr');
      var th = el('td', c.name.replace(/ \(.*\)/, ''));
      tr.appendChild(th);
      for (var m = 1; m <= 12; m++) {
        var s = c.sowMonths.indexOf(m) > -1, h = c.harvestMonths.indexOf(m) > -1;
        var td = el('td', null, (s && h ? 'both' : s ? 'sow' : h ? 'har' : '') + (m === month ? ' cur' : ''));
        td.title = (s ? 'Sow ' : '') + (h ? 'Harvest ' : '') + MONTHS[m - 1];
        td.appendChild(el('span', s && h ? 'Sow and harvest' : s ? 'Sow' : h ? 'Harvest' : '', 'sr'));
        tr.appendChild(td);
      }
      body.appendChild(tr);
    });
  }

  // ---------- crop guide ----------
  function range(list) {
    return list.map(function (m) { return MONTHS[m - 1]; }).join(', ');
  }
  function renderCrops() {
    var season = $('season').value, district = $('district').value, q = clean($('q').value, 40).toLowerCase();
    var list = data.crops.filter(function (c) {
      return (!season || c.season === season) &&
        (!district || c.regions.indexOf(district) > -1) &&
        (!q || c.name.toLowerCase().indexOf(q) > -1 || c.nameHi.indexOf(q) > -1);
    });
    var box = $('crop-list'); box.textContent = '';
    list.forEach(function (c) {
      var d = el('details');
      var s = el('summary');
      var name = el('span', c.name.replace(/ \(.*\)/, ''), 'name'); name.appendChild(el('span', c.nameHi));
      var meta = el('span', null, 'meta'); meta.appendChild(el('span', c.season, 'pill'));
      meta.appendChild(document.createTextNode('Sow ' + range(c.sowMonths) + ' / Harvest ' + range(c.harvestMonths)));
      add(s, name, meta); d.appendChild(s);
      var body = el('div', null, 'body');
      var dl = el('dl');
      [['Water need', c.water], ['Soil', c.soil], ['Grown in', c.regions.join(', ')]].forEach(function (p) {
        add(dl, el('dt', p[0]), el('dd', p[1]));
      });
      var tips = el('div'); tips.appendChild(el('dl')).appendChild(el('dt', 'Field tips'));
      var ul = el('ul'); c.tips.forEach(function (t) { ul.appendChild(el('li', t)); }); tips.appendChild(ul);
      add(body, dl, tips); d.appendChild(body); box.appendChild(d);
    });
    $('crop-status').textContent = list.length + (list.length === 1 ? ' crop' : ' crops') + ' shown';
  }

  // ---------- prices ----------
  function renderPrices() {
    $('price-note').textContent = data.note;
    var box = $('price-list'); box.textContent = '';
    data.prices.forEach(function (p) {
      var crop = cropById(p.cropId);
      var li = el('li');
      var who = el('div', null, 'who'); add(who, el('strong', crop ? crop.name.replace(/ \(.*\)/, '') : p.cropId), el('span', p.mandi + ' (per ' + p.unit + ')'));
      var rng = el('div', null, 'range');
      var bar = el('div', null, 'bar'), fill = el('i');
      var lo = p.min * 0.85, hi = p.max * 1.05; // scale each bar on its own range
      fill.style.left = ((p.min - lo) / (hi - lo) * 100) + '%';
      fill.style.right = ((hi - p.max) / (hi - lo) * 100) + '%';
      bar.appendChild(fill);
      var lab = el('div', null, 'bar-labels'); add(lab, el('span', 'Low ' + rupee(p.min)), el('span', 'High ' + rupee(p.max)));
      add(rng, bar, lab);
      var avg = el('div', rupee(Math.round((p.min + p.max) / 2)), 'avg'); avg.appendChild(el('small', 'average'));
      add(li, who, rng, avg); box.appendChild(li);
    });
  }

  // ---------- schemes ----------
  function renderSchemes() {
    var box = $('scheme-list'); box.textContent = '';
    data.schemes.forEach(function (s) {
      var d = el('details'), sm = el('summary');
      add(sm, el('strong', s.name), el('span', s.tags.join(' / ')));
      var more = el('div', null, 'more');
      add(more, el('p', s.benefit));
      var w = el('p'); w.appendChild(el('strong', 'Who can apply: ')); w.appendChild(document.createTextNode(s.who));
      var h = el('p'); h.appendChild(el('strong', 'How to apply: ')); h.appendChild(document.createTextNode(s.how));
      add(more, w, h); add(d, sm, more); box.appendChild(d);
    });
  }

  // ---------- estimator ----------
  function estimateLocal(cropId, acres, yld, cost) {
    var crop = cropById(cropId);
    var a = Number(acres), y = Number(yld), c = Number(cost || 0);
    if (!crop) return { error: 'Choose a crop' };
    if (![a, y, c].every(isFinite) || a <= 0 || a > 1000 || y <= 0 || y > 10000 || c < 0 || c > 10000000) {
      return { error: 'Enter land, yield and cost as sensible positive numbers' };
    }
    var rows = data.prices.filter(function (p) { return p.cropId === crop.id; });
    var modal = rows.reduce(function (s, p) { return s + (p.min + p.max) / 2; }, 0) / rows.length;
    var revenue = Math.round(a * y * modal), total = Math.round(a * c);
    return { crop: crop.name, pricePerUnit: Math.round(modal), revenue: revenue, totalCost: total, profit: revenue - total };
  }
  function showEstimate(r) {
    var box = $('est-result'); box.textContent = '';
    if (r.error) { box.appendChild(el('p', r.error, 'result')); return; }
    var dl = el('dl');
    [['Crop', r.crop], ['Average price', rupee(r.pricePerUnit)], ['Expected income', rupee(r.revenue)], ['Total cost', rupee(r.totalCost)]].forEach(function (p) { add(dl, el('dt', p[0]), el('dd', p[1])); });
    var cls = r.profit >= 0 ? 'gain' : 'loss';
    add(dl, el('dt', r.profit >= 0 ? 'Profit' : 'Loss', 'total'), el('dd', rupee(Math.abs(r.profit)), 'total ' + cls));
    box.appendChild(dl);
    box.appendChild(el('p', 'Estimate only. Real income depends on weather, quality and the day you sell.', 'small'));
  }

  // ---------- forms ----------
  function setErrors(fields) {
    ['name', 'phone', 'district', 'message'].forEach(function (k) {
      $('e-' + k).textContent = (fields && fields[k]) || '';
      if (fields && fields[k]) $('f-' + k).setAttribute('aria-invalid', 'true'); else $('f-' + k).removeAttribute('aria-invalid');
    });
  }
  function validateQuery(b) {
    var f = {};
    if (b.name.length < 2) f.name = 'Enter your name';
    if (!PHONE_RE.test(b.phone)) f.phone = 'Enter a 10 digit mobile number';
    if (!b.district) f.district = 'Choose your district';
    if (b.message.length < 10) f.message = 'Describe your question in at least 10 characters';
    return f;
  }
  function submitQuery(e) {
    e.preventDefault();
    var b = { name: clean($('f-name').value, 60), phone: clean($('f-phone').value, 10), district: clean($('f-district').value, 40), message: clean($('f-message').value, 500) };
    var f = validateQuery(b), out = $('query-result');
    setErrors(f); out.textContent = '';
    var keys = Object.keys(f);
    if (keys.length) { $('f-' + keys[0]).focus(); out.textContent = 'Please fix the highlighted fields'; return; }
    function done(msg) { out.textContent = msg; $('query-form').reset(); }
    if (live) {
      fetch('api/queries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (r) { if (r.ok) done(r.j.message); else { setErrors(r.j.fields); out.textContent = r.j.error || 'Could not send'; } })
        .catch(function () { out.textContent = 'Network problem. Please try again.'; });
    } else { // static hosting: keep the question on this device so the demo still works
      try {
        var saved = JSON.parse(localStorage.getItem('agritech-queries') || '[]');
        saved.push({ name: b.name, district: b.district, message: b.message, at: new Date().toISOString() });
        localStorage.setItem('agritech-queries', JSON.stringify(saved.slice(-20)));
      } catch (err) { /* storage may be blocked; ignore */ }
      done('Thank you. Demo mode: your question is saved on this device only.');
    }
  }
  function submitEstimate(e) {
    e.preventDefault();
    var v = { cropId: $('e-crop').value, acres: $('e-acres').value, yieldPerAcre: $('e-yield').value, costPerAcre: $('e-cost').value };
    if (live) {
      fetch('api/estimate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) })
        .then(function (r) { return r.json(); }).then(showEstimate)
        .catch(function () { showEstimate(estimateLocal(v.cropId, v.acres, v.yieldPerAcre, v.costPerAcre)); });
    } else showEstimate(estimateLocal(v.cropId, v.acres, v.yieldPerAcre, v.costPerAcre));
  }

  function init(d) {
    data = d;
    var month = new Date().getMonth() + 1;
    renderNow(month); renderCalendar(month); renderPrices(); renderSchemes();
    var districts = {};
    data.crops.forEach(function (c) { c.regions.forEach(function (r) { districts[r] = 1; }); });
    Object.keys(districts).sort().forEach(function (n) {
      $('district').appendChild(new Option(n, n));
      $('f-district').appendChild(new Option(n, n));
    });
    $('f-district').insertBefore(new Option('Choose district', ''), $('f-district').firstChild);
    $('f-district').selectedIndex = 0;
    data.crops.forEach(function (c) { $('e-crop').appendChild(new Option(c.name, c.id)); });
    renderCrops();
    ['season', 'district'].forEach(function (k) { $(k).addEventListener('change', renderCrops); });
    $('q').addEventListener('input', renderCrops);
    $('crop-form').addEventListener('submit', function (e) { e.preventDefault(); renderCrops(); });
    $('est-form').addEventListener('submit', submitEstimate);
    $('query-form').addEventListener('submit', submitQuery);
    $('mode').textContent = live ? 'Connected to the AgriTech Bihar server.' : 'Static version: runs fully in your browser.';
  }

  loadData().then(init).catch(function () {
    $('crop-status').textContent = 'Could not load data. Please refresh.';
  });
})();
