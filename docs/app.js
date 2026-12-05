/* Browser UI for AgriTech Bihar. All decisions come from AgriLogic (logic.js); this file only
   reads inputs, calls the logic (or the API when a server is present) and draws results. */
(function () {
  'use strict';
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const ASSET_VERSION = '20261205g';
  const L = window.AgriLogic;
  let data = { crops: [], prices: [], schemes: [], note: '' };
  let live = false; // true when the Node API answered, false on static hosting (GitHub Pages)

  const $ = (id) => document.getElementById(id);

  /** Creates an element. Text goes in through textContent only, so no HTML injection is possible. */
  function el(tag, text, cls) {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  /** Appends every extra argument to parent and returns parent. */
  function add(parent, ...kids) { kids.forEach((k) => parent.appendChild(k)); return parent; }
  const rupee = (n) => 'Rs ' + Number(n).toLocaleString('en-IN');
  const shortName = (c) => c.name.replace(/ \(.*\)/, '');
  const cropById = (id) => data.crops.find((c) => c.id === id);
  const clear = (node) => { node.textContent = ''; return node; };
  const postJson = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  /** Sorted list of every district at least one crop is grown in. */
  function districtNames() {
    const seen = new Set();
    data.crops.forEach((c) => c.regions.forEach((r) => seen.add(r)));
    return [...seen].sort();
  }

  /**
   * Loads the reference dataset once. On GitHub Pages there is no API, so it reads the bundled
   * data.json; against the Node server it prefers api/bootstrap and falls back to data.json.
   * @returns {Promise<{crops: Array, prices: Array, schemes: Array, note: string}>}
   */
  function loadData() {
    const local = () => fetch('data.json?v=' + ASSET_VERSION).then((r) => r.json());
    if (/github\.io$/.test(location.hostname)) return local();
    return fetch('api/bootstrap')
      .then((r) => { if (!r.ok) throw new Error('no api'); return r.json(); })
      .then((j) => { live = true; return j; })
      .catch(local);
  }

  // ---------- calendar ----------
  const cropNames = (list) => list.map(shortName).join(', ') || 'Nothing major';

  /** Draws the "sow now / harvest now" summary for a month (1-12). */
  function renderNow(month) {
    const due = L.cropsForMonth(data.crops, month);
    $('month-label').textContent = 'Today: ' + FULL[month - 1];
    const sow = add(el('div'), el('h3', 'Sow in ' + FULL[month - 1]), el('p', cropNames(due.sow)));
    const har = add(el('div', null, 'h'), el('h3', 'Harvest in ' + FULL[month - 1]), el('p', cropNames(due.harvest)));
    add(clear($('now')), sow, har);
  }

  /** One cell of the calendar grid: sow, harvest, both or empty. */
  function calendarCell(crop, m, current) {
    const sow = crop.sowMonths.includes(m), har = crop.harvestMonths.includes(m);
    const kind = sow && har ? 'both' : sow ? 'sow' : har ? 'har' : '';
    const td = el('td', null, kind + (m === current ? ' cur' : ''));
    td.title = (sow ? 'Sow ' : '') + (har ? 'Harvest ' : '') + MONTHS[m - 1];
    td.appendChild(el('span', sow && har ? 'Sow and harvest' : sow ? 'Sow' : har ? 'Harvest' : '', 'sr'));
    return td;
  }

  /** Draws the twelve-month sowing and harvest table. */
  function renderCalendar(month) {
    const head = document.querySelector('.cal thead tr');
    MONTHS.forEach((m, i) => {
      const th = el('th', m);
      th.scope = 'col';
      if (i + 1 === month) th.className = 'cur';
      head.appendChild(th);
    });
    const body = $('cal-body');
    data.crops.forEach((c) => {
      const tr = add(el('tr'), el('td', shortName(c)));
      for (let m = 1; m <= 12; m++) tr.appendChild(calendarCell(c, m, month));
      body.appendChild(tr);
    });
  }

  // ---------- crop guide ----------
  const monthRange = (list) => list.map((m) => MONTHS[m - 1]).join(', ');

  /** Builds one expandable crop card. */
  function cropCard(c) {
    const name = add(el('span', shortName(c), 'name'), el('span', c.nameHi));
    const meta = add(el('span', null, 'meta'), el('span', c.season, 'pill'),
      document.createTextNode('Sow ' + monthRange(c.sowMonths) + ' / Harvest ' + monthRange(c.harvestMonths)));
    const facts = el('dl');
    [['Water need', c.water], ['Soil', c.soil], ['Grown in', c.regions.join(', ')]].forEach((p) => add(facts, el('dt', p[0]), el('dd', p[1])));
    const tips = el('div');
    tips.appendChild(el('dl')).appendChild(el('dt', 'Field tips'));
    const ul = el('ul');
    c.tips.forEach((t) => ul.appendChild(el('li', t)));
    tips.appendChild(ul);
    return add(el('details'), add(el('summary'), name, meta), add(el('div', null, 'body'), facts, tips));
  }

  /** Redraws the crop guide for the current filters and announces the count. */
  function renderCrops() {
    const list = L.filterCrops(data.crops, { season: $('season').value, district: $('district').value, q: $('q').value });
    const box = clear($('crop-list'));
    list.forEach((c) => box.appendChild(cropCard(c)));
    $('crop-status').textContent = list.length + (list.length === 1 ? ' crop' : ' crops') + ' shown';
  }

  // ---------- prices ----------
  /** One mandi price row with a range bar scaled to its own min and max. */
  function priceRow(p) {
    const crop = cropById(p.cropId);
    const who = add(el('div', null, 'who'), el('strong', crop ? shortName(crop) : p.cropId), el('span', p.mandi + ' (per ' + p.unit + ')'));
    const lo = p.min * 0.85, hi = p.max * 1.05;
    const fill = el('i');
    fill.style.left = ((p.min - lo) / (hi - lo) * 100) + '%';
    fill.style.right = ((hi - p.max) / (hi - lo) * 100) + '%';
    const labels = add(el('div', null, 'bar-labels'), el('span', 'Low ' + rupee(p.min)), el('span', 'High ' + rupee(p.max)));
    const range = add(el('div', null, 'range'), add(el('div', null, 'bar'), fill), labels);
    const avg = add(el('div', rupee(Math.round((p.min + p.max) / 2)), 'avg'), el('small', 'average'));
    return add(el('li'), who, range, avg);
  }

  function renderPrices() {
    $('price-note').textContent = data.note;
    const box = clear($('price-list'));
    data.prices.forEach((p) => box.appendChild(priceRow(p)));
  }

  // ---------- schemes ----------
  function renderSchemes() {
    const box = clear($('scheme-list'));
    data.schemes.forEach((s) => {
      const line = (label, text) => add(el('p'), el('strong', label), document.createTextNode(text));
      const more = add(el('div', null, 'more'), el('p', s.benefit), line('Who can apply: ', s.who), line('How to apply: ', s.how));
      box.appendChild(add(el('details'), add(el('summary'), el('strong', s.name), el('span', s.tags.join(' / '))), more));
    });
  }

  // ---------- estimator ----------
  const estimateLocal = (v) => L.estimate(data.crops, data.prices, v);

  /** Shows an estimate result, or the error message. */
  function showEstimate(r) {
    const box = clear($('est-result'));
    if (r.error) { box.appendChild(el('p', r.error, 'result')); return; }
    const dl = el('dl');
    [['Crop', r.crop], ['Average price', rupee(r.pricePerUnit)], ['Expected income', rupee(r.revenue)], ['Total cost', rupee(r.totalCost)]]
      .forEach((p) => add(dl, el('dt', p[0]), el('dd', p[1])));
    add(dl, el('dt', r.profit >= 0 ? 'Profit' : 'Loss', 'total'), el('dd', rupee(Math.abs(r.profit)), 'total ' + (r.profit >= 0 ? 'gain' : 'loss')));
    add(box, dl, el('p', 'Estimate only. Real income depends on weather, quality and the day you sell.', 'small'));
  }

  function submitEstimate(e) {
    e.preventDefault();
    const v = { cropId: $('e-crop').value, acres: $('e-acres').value, yieldPerAcre: $('e-yield').value, costPerAcre: $('e-cost').value };
    if (!live) { showEstimate(estimateLocal(v)); return; }
    postJson('api/estimate', v).then((r) => r.json()).then(showEstimate).catch(() => showEstimate(estimateLocal(v)));
  }

  // ---------- question form ----------
  /** Shows or clears the error text and aria-invalid flag for the four question fields. */
  function setErrors(fields) {
    ['name', 'phone', 'district', 'message'].forEach((k) => {
      const msg = (fields && fields[k]) || '';
      $('e-' + k).textContent = msg;
      if (msg) $('f-' + k).setAttribute('aria-invalid', 'true'); else $('f-' + k).removeAttribute('aria-invalid');
    });
  }

  /** Static hosting has no server, so the question is kept on this device (demo mode). */
  function saveQueryLocally(b) {
    try {
      const saved = JSON.parse(localStorage.getItem('agritech-queries') || '[]');
      saved.push({ name: b.name, district: b.district, message: b.message, at: new Date().toISOString() });
      localStorage.setItem('agritech-queries', JSON.stringify(saved.slice(-20)));
    } catch { /* storage may be blocked; the demo still works without it */ }
  }

  function sendQueryToServer(b, finish, out) {
    postJson('api/queries', b)
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then((r) => {
        if (r.ok) finish(r.j.message);
        else { setErrors(r.j.fields); out.textContent = r.j.error || 'Could not send'; }
      })
      .catch(() => { out.textContent = 'Network problem. Please try again.'; });
  }

  function submitQuery(e) {
    e.preventDefault();
    const checked = L.validateQuery({ name: $('f-name').value, phone: $('f-phone').value, district: $('f-district').value, message: $('f-message').value });
    const out = $('query-result');
    setErrors(checked.fields);
    out.textContent = '';
    const keys = Object.keys(checked.fields);
    if (keys.length) { $('f-' + keys[0]).focus(); out.textContent = 'Please fix the highlighted fields'; return; }
    const finish = (msg) => { out.textContent = msg; $('query-form').reset(); };
    if (live) { sendQueryToServer(checked.value, finish, out); return; }
    saveQueryLocally(checked.value);
    finish('Thank you. Demo mode: your question is saved on this device only.');
  }

  // ---------- advisor ----------
  function advisorFill() {
    const m = $('a-month');
    FULL.forEach((n, i) => m.appendChild(new Option(n, String(i + 1))));
    m.value = String(new Date().getMonth() + 1);
    const d = $('a-district');
    d.appendChild(new Option('Choose district', ''));
    districtNames().forEach((n) => d.appendChild(new Option(n, n)));
  }

  function fieldErr(id, msg) {
    $(id + '-err').textContent = msg || '';
    if (msg) $(id).setAttribute('aria-invalid', 'true'); else $(id).removeAttribute('aria-invalid');
  }

  function textList(items, cls) {
    const ul = el('ul', null, cls);
    items.forEach((t) => ul.appendChild(el('li', t)));
    return ul;
  }

  /** One ranked crop recommendation: fit meter, reasons, cautions and the sample estimate. */
  function pickCard(x, i) {
    const head = add(el('div', null, 'pick-head'), el('h3', (i + 1) + '. ' + shortName(x.crop)), el('span', x.percent + '% fit', 'fit'));
    const meter = el('div', null, 'meter');
    meter.setAttribute('role', 'img');
    meter.setAttribute('aria-label', x.percent + ' percent fit');
    const fill = el('i');
    fill.style.width = x.percent + '%';
    meter.appendChild(fill);
    const li = add(el('li'), head, meter, el('h4', 'Why this crop'), textList(x.reasons));
    if (x.cautions.length) add(li, el('h4', 'Watch out'), textList(x.cautions, 'caution'));
    const est = x.estimate;
    li.appendChild(el('p', 'Sample estimate: income ' + rupee(est.revenue) + ', cost ' + rupee(est.cost) + ', ' + (est.profit >= 0 ? 'profit ' : 'loss ') + rupee(Math.abs(est.profit)), 'est'));
    return li;
  }

  /** Opening lines: who the advice is for, the season note and the Hindi summary of the top pick. */
  function adviceIntro(r) {
    const c = r.ctx;
    const nodes = [el('p', 'For ' + c.acres + ' acres in ' + c.district + ', ' + FULL[c.month - 1] + '. Ranked by season, water, district, soil and profit.', 'muted')];
    if (r.seasonNote) nodes.push(el('p', r.seasonNote, 'muted'));
    if (r.recommendations.length) {
      const top = r.recommendations[0];
      const hi = el('p', 'सबसे उपयुक्त फसल: ' + top.crop.nameHi + ' (' + top.percent + '% उपयुक्त)', 'hi-line');
      hi.setAttribute('lang', 'hi');
      nodes.push(hi);
    }
    return nodes;
  }

  /** The matched schemes and the numbered next steps. */
  function adviceFooter(r) {
    const sl = el('ul', null, 'sch');
    r.schemes.forEach((s) => sl.appendChild(add(el('li'), el('strong', s.name), el('span', ' ' + s.why), el('span', ' How: ' + s.how, 'how'))));
    const nl = el('ol', null, 'steps');
    r.nextSteps.forEach((t) => nl.appendChild(el('li', t)));
    return [el('h3', 'Schemes you can use'), sl, el('h3', 'Next steps'), nl];
  }

  /** Draws the full advisor answer into the results panel and moves focus there. */
  function renderAdvice(r) {
    const box = clear($('adv-result'));
    if (r.error) { box.appendChild(el('p', r.error, 'result')); return; }
    adviceIntro(r).forEach((n) => box.appendChild(n));
    if (!r.recommendations.length) box.appendChild(el('p', r.nextSteps[0], 'result'));
    const ol = el('ol', null, 'picks');
    r.recommendations.forEach((x, i) => ol.appendChild(pickCard(x, i)));
    box.appendChild(ol);
    if (r.excluded.length) {
      const det = el('details', null, 'skipped');
      det.appendChild(el('summary', 'Crops left out for your water level (' + r.excluded.length + ')'));
      det.appendChild(textList(r.excluded.map((e) => e.name + ': ' + e.reason)));
      box.appendChild(det);
    }
    adviceFooter(r).forEach((n) => box.appendChild(n));
    box.focus();
  }

  /** Checks the three required advisor fields; returns { id: message } for each problem. */
  function advisorProblems(v) {
    const bad = {};
    if (!v.district) bad['a-district'] = 'Choose your district';
    if (!(Number(v.acres) > 0 && Number(v.acres) <= 1000)) bad['a-acres'] = 'Enter land in acres (up to 1000)';
    if (!v.water) bad['a-water'] = 'Choose the water you have';
    return bad;
  }

  function submitAdvice(e) {
    e.preventDefault();
    const v = { district: $('a-district').value, acres: $('a-acres').value, water: $('a-water').value, soil: $('a-soil').value, month: $('a-month').value };
    const bad = advisorProblems(v);
    ['a-district', 'a-acres', 'a-water'].forEach((id) => fieldErr(id, bad[id]));
    const first = Object.keys(bad)[0];
    if (first) { $(first).focus(); return; }
    if (!live) { renderAdvice(L.advise(data, v)); return; }
    postJson('api/advice', v).then((r) => r.json()).then(renderAdvice).catch(() => renderAdvice(L.advise(data, v)));
  }

  // ---------- start up ----------
  function init(d) {
    data = d;
    const month = new Date().getMonth() + 1;
    advisorFill();
    $('adv-form').addEventListener('submit', submitAdvice);
    renderNow(month); renderCalendar(month); renderPrices(); renderSchemes();
    districtNames().forEach((n) => {
      $('district').appendChild(new Option(n, n));
      $('f-district').appendChild(new Option(n, n));
    });
    $('f-district').insertBefore(new Option('Choose district', ''), $('f-district').firstChild);
    $('f-district').selectedIndex = 0;
    data.crops.forEach((c) => $('e-crop').appendChild(new Option(c.name, c.id)));
    renderCrops();
    ['season', 'district'].forEach((k) => $(k).addEventListener('change', renderCrops));
    $('q').addEventListener('input', renderCrops);
    $('crop-form').addEventListener('submit', (e) => { e.preventDefault(); renderCrops(); });
    $('est-form').addEventListener('submit', submitEstimate);
    $('query-form').addEventListener('submit', submitQuery);
    $('mode').textContent = live ? 'Connected to the AgriTech Bihar server.' : 'Static version: runs fully in your browser.';
  }

  loadData().then(init).catch(() => {
    $('crop-status').textContent = 'Could not load data. Please refresh.';
  });
})();
