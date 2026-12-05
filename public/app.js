(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };

  function el(tag, text, cls) {
    var n = document.createElement(tag);
    if (text != null) n.textContent = text; // textContent only: no HTML injection
    if (cls) n.className = cls;
    return n;
  }
  function getJSON(url) {
    return fetch(url).then(function (r) {
      return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Request failed'); return j; });
    });
  }
  function sendJSON(url, body) {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, data: j }; }); });
  }
  function rupee(n) { return 'Rs ' + Number(n).toLocaleString('en-IN'); }

  function renderCrops(list) {
    var box = $('crop-list'); box.textContent = '';
    list.forEach(function (c) {
      var card = el('article', null, 'card');
      var h = el('h3', c.name + ' (' + c.nameHi + ')');
      card.appendChild(h);
      card.appendChild(el('p', 'Season: ' + c.season + ' | Sow: ' + c.sowing + ' | Harvest: ' + c.harvest));
      card.appendChild(el('p', 'Water: ' + c.water + ' | Soil: ' + c.soil));
      card.appendChild(el('p', 'Grown in: ' + c.regions.join(', ')));
      var ul = el('ul'); c.tips.forEach(function (t) { ul.appendChild(el('li', t)); });
      card.appendChild(ul); box.appendChild(card);
    });
  }
  function loadCrops() {
    var p = new URLSearchParams();
    ['season', 'district', 'q'].forEach(function (k) { if ($(k).value) p.set(k, $(k).value); });
    getJSON('/api/crops?' + p).then(function (j) {
      renderCrops(j.crops);
      $('crop-status').textContent = j.count + (j.count === 1 ? ' crop found' : ' crops found');
    }).catch(function (e) { $('crop-status').textContent = e.message; });
  }
  function fillSelect(sel, items, firstLabel) {
    if (firstLabel) sel.appendChild(new Option(firstLabel, ''));
    items.forEach(function (i) { sel.appendChild(new Option(i.label, i.value)); });
  }

  function init() {
    getJSON('/api/districts').then(function (j) {
      var opts = j.districts.map(function (d) { return { label: d, value: d }; });
      fillSelect($('district'), opts);
      fillSelect($('f-district'), opts, 'Choose district');
    });
    getJSON('/api/crops').then(function (j) {
      fillSelect($('e-crop'), j.crops.map(function (c) { return { label: c.name, value: c.id }; }));
    });
    loadCrops();
    ['season', 'district'].forEach(function (k) { $(k).addEventListener('change', loadCrops); });
    var t; $('q').addEventListener('input', function () { clearTimeout(t); t = setTimeout(loadCrops, 250); });
    $('crop-form').addEventListener('submit', function (e) { e.preventDefault(); loadCrops(); });

    getJSON('/api/prices').then(function (j) {
      $('price-note').textContent = j.note;
      var body = $('price-body');
      j.prices.forEach(function (p) {
        var tr = el('tr');
        [p.crop, p.mandi, p.unit, p.min, p.max, p.modal].forEach(function (v) { tr.appendChild(el('td', v)); });
        body.appendChild(tr);
      });
    });
    getJSON('/api/schemes').then(function (j) {
      var box = $('scheme-list');
      j.schemes.forEach(function (s) {
        var card = el('article', null, 'card');
        card.appendChild(el('h3', s.name));
        card.appendChild(el('p', s.benefit));
        card.appendChild(el('p', 'Who: ' + s.who));
        card.appendChild(el('p', 'How to apply: ' + s.how));
        box.appendChild(card);
      });
    });

    $('est-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var out = $('est-result');
      sendJSON('/api/estimate', { cropId: $('e-crop').value, acres: $('e-acres').value, yieldPerAcre: $('e-yield').value, costPerAcre: $('e-cost').value })
        .then(function (r) {
          if (!r.ok) { out.textContent = r.data.error; return; }
          var d = r.data;
          out.textContent = d.crop + ': income ' + rupee(d.revenue) + ', cost ' + rupee(d.totalCost) + ', profit ' + rupee(d.profit) + ' (price used ' + rupee(d.pricePerUnit) + ' per unit)';
        });
    });

    $('query-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var ids = ['name', 'phone', 'district', 'message'];
      ids.forEach(function (k) { $('e-' + k).textContent = ''; $('f-' + k).removeAttribute('aria-invalid'); });
      sendJSON('/api/queries', { name: $('f-name').value, phone: $('f-phone').value, district: $('f-district').value, message: $('f-message').value })
        .then(function (r) {
          var out = $('query-result');
          if (r.ok) { out.textContent = r.data.message; $('query-form').reset(); return; }
          out.textContent = r.data.error || 'Could not send';
          var first = null;
          Object.keys(r.data.fields || {}).forEach(function (k) {
            $('e-' + k).textContent = r.data.fields[k];
            $('f-' + k).setAttribute('aria-invalid', 'true');
            if (!first) first = $('f-' + k);
          });
          if (first) first.focus();
        });
    });
  }
  init();
})();
