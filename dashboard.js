(function () {
  var $ = function (id) { return document.getElementById(id); };
  var PIN_KEY = 'fk_staff_pin';
  var data = null, range = '30', charts = {}, timer = null;
  FK.nav('dashboard');
  var BLUE = '#1a73e8', CYAN = '#12b5cb', RED = '#d93025', GREEN = '#188038', ORANGE = '#f29900';
  var PALETTE = [BLUE, CYAN, '#e52592', ORANGE, '#9334e6', '#f9ab00', '#1e8e3e', '#5f6368'];

  if (window.Chart && window.ChartDataLabels) {
    Chart.register(ChartDataLabels);
    Chart.defaults.font.family = 'Roboto, Arial, sans-serif';
    Chart.defaults.color = '#5f6368';
    Chart.defaults.plugins.legend.labels.usePointStyle = true;
  }

  function pin() { return FK.store(PIN_KEY) || ''; }
  function toast(m, bad) { FK.toast(m, bad); }

  $('pinBtn').addEventListener('click', login);
  $('pin').addEventListener('keydown', function (e) { if (e.key === 'Enter') login(); });
  $('logout').addEventListener('click', function () { FK.store(PIN_KEY, null); FK.store('fk_user', null); FK.setWho(''); FK.memoClear(); showPin(); });
  $('refresh').addEventListener('click', function () { load(true); });
  $('range').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    range = b.dataset.r;
    this.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
    render();
  });

  function showPin() { $('pinBox').classList.remove('hidden'); $('app').classList.add('hidden'); $('pin').focus(); }

  async function login() {
    var p = $('pin').value.trim(); if (!p) return;
    try { var who = await FK.api({ action: 'ping', pin: p }); FK.store(PIN_KEY, p); FK.setWho(who.user); $('pinBox').classList.add('hidden'); load(true); }
    catch (e) { toast(e.message, true); }
  }

  async function load(show) {
    if (!pin()) return showPin();
    $('app').classList.remove('hidden');
    if (!data) { var c = FK.memo('dash'); if (c) { data = c; try { render(); } catch (e) {} } }
    if (show) $('upd').textContent = data ? 'Updating…' : 'Loading…';
    try {
      data = await FK.api({ action: 'dashboard', pin: pin() });
      FK.memo('dash', data);
      $('upd').textContent = 'Updated ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      render();
    } catch (e) {
      if (/PIN/.test(e.message)) { FK.store(PIN_KEY, null); showPin(); }
      toast(e.message, true);
    }
    clearTimeout(timer);
    timer = setTimeout(function () { load(false); }, 60000);
  }

  // ---------- helpers ----------
  function startOfDay(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  function rangeStart() {
    var t = startOfDay(new Date());
    if (range === 'today') return t;
    if (range === '7') return new Date(t.getTime() - 6 * 864e5);
    if (range === '30') return new Date(t.getTime() - 29 * 864e5);
    if (range === 'month') return new Date(t.getFullYear(), t.getMonth(), 1);
    return null;
  }
  function inRange(iso) { var s = rangeStart(); return !s || (iso && new Date(iso) >= s); }
  function countBy(list, key) {
    var m = {};
    list.forEach(function (o) { var k = o[key] || 'Not given'; m[k] = (m[k] || 0) + 1; });
    return Object.keys(m).map(function (k) { return [k, m[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
  }
  function fmtTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function draw(id, cfg) {
    if (!window.Chart) return;
    if (charts[id]) charts[id].destroy();
    charts[id] = new Chart($(id), cfg);
  }

  function hbar(id, labels, sets, stacked) {
    draw(id, {
      type: 'bar',
      data: { labels: labels, datasets: sets },
      options: {
        indexAxis: 'y', maintainAspectRatio: false, animation: { duration: 300 },
        plugins: {
          legend: { display: sets.length > 1, position: 'top', align: 'end' },
          datalabels: { anchor: 'end', align: 'start', color: '#fff', font: { weight: 500 },
            formatter: function (v) { return v || ''; } }
        },
        scales: {
          x: { stacked: !!stacked, beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#f1f3f4' } },
          y: { stacked: !!stacked, grid: { display: false }, ticks: { color: '#202124', font: { size: 13 } } }
        }
      }
    });
  }

  function donut(id, pairs, colors) {
    var total = pairs.reduce(function (s, p) { return s + p[1]; }, 0);
    draw(id, {
      type: 'doughnut',
      data: { labels: pairs.map(function (p) { return p[0]; }),
        datasets: [{ data: pairs.map(function (p) { return p[1]; }), backgroundColor: colors || PALETTE, borderWidth: 2, borderColor: '#fff' }] },
      options: {
        maintainAspectRatio: false, cutout: '55%', animation: { duration: 300 },
        plugins: {
          legend: { position: 'top' },
          datalabels: { color: '#fff', font: { weight: 700 },
            formatter: function (v) { return total && v / total >= 0.06 ? Math.round(v / total * 1000) / 10 + '%' : ''; } }
        }
      }
    });
  }

  function kpi(label, value, sub, cls) {
    return '<div class="kpi ' + (cls || '') + '"><div class="l">' + esc(label) + '</div><div class="v">' + esc(value) +
      '</div><div class="s">' + esc(sub) + '</div></div>';
  }

  function table(rows, cols, empty) {
    if (!rows.length) return '<div class="empty">' + esc(empty) + '</div>';
    return '<table><tr>' + cols.map(function (c) { return '<th>' + esc(c[0]) + '</th>'; }).join('') + '</tr>' +
      rows.map(function (r) { return '<tr>' + cols.map(function (c) { return '<td' + (c[2] ? ' class="' + c[2] + '"' : '') + '>' + c[1](r) + '</td>'; }).join('') + '</tr>'; }).join('') +
      '</table>';
  }

  // ---------- render ----------
  function render() {
    if (!data) return;
    var all = data.orders.filter(function (o) { return o.status !== 'Cancelled'; }), now = new Date();
    var orders = all.filter(function (o) { return inRange(o.t); });
    var active = all.filter(function (o) { return o.status !== 'Delivered'; });
    var late = active.filter(function (o) { return o.status === 'Late'; });
    var events = data.events.filter(function (e) { return inRange(e.t); });
    var onTime = events.filter(function (e) { return e.onTime; }).length;
    var enq = data.enquiries.filter(function (q) { return inRange(q.t); });
    var conv = enq.filter(function (q) { return q.status === 'Converted'; }).length;
    var today0 = startOfDay(now), today1 = new Date(today0.getTime() + 864e5);
    var openEnq = data.enquiries.filter(function (q) { return q.status === 'Open'; });
    var callsDue = openEnq.filter(function (q) { return q.next && new Date(q.next) < today1; });
    var missed = openEnq.filter(function (q) { return q.next && new Date(q.next) < today0; });

    $('kpis').innerHTML =
      kpi('Orders', orders.length, rangeLabel(), 'blue') +
      kpi('Active now', active.length, 'in production') +
      kpi('Late now', late.length, 'past due time', late.length ? 'red' : '') +
      kpi('Urgent', active.filter(function (o) { return o.urgent; }).length, 'marked urgent', active.some(function (o) { return o.urgent; }) ? 'red' : '') +
      kpi('Delivered', orders.filter(function (o) { return o.status === 'Delivered'; }).length, rangeLabel(), 'green') +
      kpi('On-time', events.length ? Math.round(onTime / events.length * 100) + '%' : '–', events.length + ' stages done', 'green') +
      kpi('Enquiries', enq.length, rangeLabel()) +
      kpi('Conversion', enq.length ? Math.round(conv / enq.length * 100) + '%' : '–', conv + ' became orders') +
      kpi('Missed calls', missed.length, 'overdue follow-ups', missed.length ? 'red' : '');

    // where orders are now (active, all time)
    var st = data.stages;
    hbar('cStage', st, [{ data: st.map(function (s) { return active.filter(function (o) { return o.stage === s; }).length; }),
      backgroundColor: BLUE, borderRadius: 3, barPercentage: .8 }]);

    // stage performance
    var stages = data.stages;
    hbar('cPerf', stages, [
      { label: 'On time', data: stages.map(function (s) { return events.filter(function (e) { return e.stage === s && e.onTime; }).length; }), backgroundColor: BLUE, borderRadius: 3 },
      { label: 'Late', data: stages.map(function (s) { return events.filter(function (e) { return e.stage === s && !e.onTime; }).length; }), backgroundColor: RED, borderRadius: 3 }
    ], true);

    // per day
    var start = rangeStart() || (all.length ? startOfDay(all.reduce(function (m, o) { return o.t && o.t < m ? o.t : m; }, now.toISOString())) : today0);
    var days = Math.min(120, Math.max(1, Math.round((today0 - startOfDay(start)) / 864e5) + 1));
    var labels = [], counts = [];
    for (var i = days - 1; i >= 0; i--) {
      var d0 = new Date(today0.getTime() - i * 864e5), d1 = new Date(d0.getTime() + 864e5);
      labels.push(d0.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }));
      counts.push(all.filter(function (o) { var t = new Date(o.t); return t >= d0 && t < d1; }).length);
    }
    draw('cDay', {
      type: 'bar', data: { labels: labels, datasets: [{ data: counts, backgroundColor: BLUE, borderRadius: 3, maxBarThickness: 36 }] },
      options: { maintainAspectRatio: false, animation: { duration: 300 },
        plugins: { legend: { display: false }, datalabels: { anchor: 'end', align: 'end', color: '#202124', formatter: function (v) { return v || ''; } } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#f1f3f4' }, grace: '10%' }, x: { grid: { display: false } } } }
    });

    var statusPairs = ['On track', 'Late', 'Delivered'].map(function (s) { return [s, orders.filter(function (o) { return o.status === s; }).length]; })
      .filter(function (p) { return p[1]; });
    donut('cStatus', statusPairs, statusPairs.map(function (p) { return p[0] === 'Late' ? RED : p[0] === 'Delivered' ? GREEN : BLUE; }));
    donut('cItem', countBy(orders, 'item'));
    hbar('cFrame', countBy(orders, 'frame').map(function (p) { return p[0]; }),
      [{ data: countBy(orders, 'frame').map(function (p) { return p[1]; }), backgroundColor: CYAN, borderRadius: 3 }]);
    donut('cDelivery', countBy(orders, 'delivery'), [BLUE, CYAN, ORANGE]);

    // staff performance (stages done by each person)
    var acts = (data.activity || []).filter(function (a) { return inRange(a.t); });
    var byUser = countBy(acts, 'user');
    hbar('cStaff', byUser.map(function (p) { return p[0]; }), [{ data: byUser.map(function (p) { return p[1]; }), backgroundColor: BLUE, borderRadius: 3 }]);
    $('staffEmpty').classList.toggle('hidden', byUser.length > 0);

    var src = countBy(enq, 'source');
    hbar('cSource', src.map(function (p) { return p[0]; }), [{ data: src.map(function (p) { return p[1]; }), backgroundColor: BLUE, borderRadius: 3 }]);
    var es = ['Open', 'Converted', 'Lost'].map(function (s) { return [s, enq.filter(function (q) { return q.status === s; }).length]; }).filter(function (p) { return p[1]; });
    donut('cEnqStatus', es, es.map(function (p) { return p[0] === 'Converted' ? GREEN : p[0] === 'Lost' ? '#9aa0a6' : ORANGE; }));

    // lists
    late.sort(function (a, b) { return new Date(a.due) - new Date(b.due); });
    $('lLate').innerHTML = table(late, [['Order', function (o) { return esc(o.id); }, 'id'], ['Customer', function (o) { return esc(o.name); }],
      ['Stuck at', function (o) { return esc(o.stage); }], ['Was due', function (o) { return esc(fmtTime(o.due)); }]], 'No late orders 🎉');
    var due = active.filter(function (o) { var d = new Date(o.due); return o.status !== 'Late' && d >= now && d < today1; });
    $('lDue').innerHTML = table(due, [['Order', function (o) { return esc(o.id); }, 'id'], ['Customer', function (o) { return esc(o.name); }],
      ['Next', function (o) { return esc(o.stage); }], ['By', function (o) { return esc(new Date(o.due).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })); }]], 'Nothing else due today');
    $('lCalls').innerHTML = table(callsDue, [['Name', function (q) { return esc(q.name); }],
      ['Phone', function (q) { return '<a class="call" href="tel:+91' + esc(q.phone) + '">' + esc(q.phone) + '</a>'; }],
      ['Source', function (q) { return esc(q.source); }]], 'No calls due');
    var recent = orders.slice().sort(function (a, b) { return new Date(b.t) - new Date(a.t); }).slice(0, 15);
    $('lRecent').innerHTML = table(recent, [['Order', function (o) { return esc(o.id); }, 'id'], ['Date', function (o) { return esc(fmtTime(o.t)); }],
      ['Customer', function (o) { return esc(o.name); }], ['Item', function (o) { return esc(o.item); }], ['Frame', function (o) { return esc(o.frame); }],
      ['Stage', function (o) { return esc(o.stage); }],
      ['Status', function (o) { return '<span class="pill ' + esc(o.status.split(' ')[0]) + '">' + esc(o.status) + '</span>'; }]], 'No orders in this period');
  }

  function rangeLabel() {
    return { today: 'today', '7': 'last 7 days', '30': 'last 30 days', month: 'this month', all: 'all time' }[range];
  }

  if (!window.Chart) toast('Charts could not load – check internet', true);
  pin() ? load(true) : showPin();
})();
