(function () {
  var $ = function (id) { return document.getElementById(id); };
  var PIN_KEY = 'fk_staff_pin';
  var data = null, range = '30', timer = null, sel = 'active', openOnce = true;
  FK.nav('dashboard');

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
  $('dSearch').addEventListener('input', function () { renderDetail(); });

  // Kisi bhi box / chip par click → neeche uski list
  document.querySelector('main').addEventListener('click', function (e) {
    var b = e.target.closest('[data-k]'); if (!b) return;
    var same = sel === b.dataset.k;
    sel = b.dataset.k;
    $('dSearch').value = '';
    var group = b.closest('.kpis, .chips');
    if (group) group.insertAdjacentElement('afterend', $('detail')); // list usi box ke theek neeche
    $('detail').classList.remove('hidden');
    if (same && openOnce) { $('detail').classList.add('hidden'); openOnce = false; render(); return; } // dobara tap = band
    openOnce = true;
    render();
    var d = $('detail').getBoundingClientRect();
    if (d.top < 60 || d.top > window.innerHeight * 0.55) window.scrollBy({ top: d.top - Math.min(140, window.innerHeight * 0.2), behavior: 'smooth' });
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
  function rangeLabel() { return { today: 'today', '7': 'last 7 days', '30': 'last 30 days', month: 'this month', all: 'all time' }[range]; }
  function inRange(iso) { var s = rangeStart(); return !s || (iso && new Date(iso) >= s); }
  function fmtTime(iso) {
    if (!iso) return '';
    return new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function byNew(a, b) { return new Date(b.t) - new Date(a.t); }
  function byDue(a, b) { return new Date(a.due || 0) - new Date(b.due || 0); }

  // ---------- all the groups (each box = one list) ----------
  var G = {};
  function build() {
    var now = new Date(), today0 = startOfDay(now), today1 = new Date(today0.getTime() + 864e5);
    var all = data.orders.filter(function (o) { return o.status !== 'Cancelled'; });
    var active = all.filter(function (o) { return o.status !== 'Delivered'; });
    var orders = all.filter(function (o) { return inRange(o.t); });
    var byId = {}; data.orders.forEach(function (o) { byId[o.id] = o; });
    var events = data.events.filter(function (e) { return inRange(e.t); }).map(function (e) {
      var o = byId[e.id] || {}; return { id: e.id, t: e.t, stage: e.stage, onTime: e.onTime, name: o.name || '', phone: o.phone || '' };
    });
    var onTime = events.filter(function (e) { return e.onTime; }).length;
    var enq = data.enquiries.filter(function (q) { return inRange(q.t); });
    var open = data.enquiries.filter(function (q) { return q.status === 'Open'; });
    var conv = enq.filter(function (q) { return q.status === 'Converted'; });

    G = {
      orders: { title: 'Orders – ' + rangeLabel(), type: 'order', list: orders.slice().sort(byNew), sub: rangeLabel(), cls: 'blue' },
      active: { title: 'Active orders (in production)', type: 'order', list: active.slice().sort(byDue), sub: 'in production' },
      late: { title: 'Late orders', type: 'order', list: active.filter(function (o) { return o.status === 'Late'; }).sort(byDue), sub: 'past due time', cls: 'red' },
      urgent: { title: 'Urgent orders', type: 'order', list: active.filter(function (o) { return o.urgent; }).sort(byDue), sub: 'marked urgent', cls: 'orange' },
      dueToday: { title: 'Due today', type: 'order', list: active.filter(function (o) { var d = o.due && new Date(o.due); return d && d >= now && d < today1; }).sort(byDue), sub: 'next step due today' },
      delivered: { title: 'Delivered – ' + rangeLabel(), type: 'order', list: orders.filter(function (o) { return o.status === 'Delivered'; }).sort(byNew), sub: rangeLabel(), cls: 'green' },
      ontime: { title: 'Stages completed – ' + rangeLabel() + ' (late first)', type: 'event', value: events.length ? Math.round(onTime / events.length * 100) + '%' : '–',
        list: events.slice().sort(function (a, b) { return (a.onTime - b.onTime) || (new Date(b.t) - new Date(a.t)); }), sub: events.length + ' stages done', cls: 'green' },
      cancelled: { title: 'Cancelled – ' + rangeLabel(), type: 'order', list: data.orders.filter(function (o) { return o.status === 'Cancelled' && inRange(o.t); }).sort(byNew), sub: rangeLabel() },
      enq: { title: 'Enquiries – ' + rangeLabel(), type: 'enq', list: enq.slice().sort(byNew), sub: rangeLabel(), cls: 'blue' },
      open: { title: 'Open enquiries (to follow up)', type: 'enq', list: open.slice().sort(function (a, b) { return new Date(a.next || 0) - new Date(b.next || 0); }), sub: 'not closed yet' },
      calls: { title: 'Calls to make today', type: 'enq', list: open.filter(function (q) { return q.next && new Date(q.next) < today1; }).sort(function (a, b) { return new Date(a.next) - new Date(b.next); }), sub: 'due today + missed', cls: 'orange' },
      missed: { title: 'Missed follow-up calls', type: 'enq', list: open.filter(function (q) { return q.next && new Date(q.next) < today0; }).sort(function (a, b) { return new Date(a.next) - new Date(b.next); }), sub: 'overdue', cls: 'red' },
      converted: { title: 'Enquiries that became orders – ' + rangeLabel(), type: 'enq', list: conv.slice().sort(byNew), sub: enq.length ? Math.round(conv.length / enq.length * 100) + '% conversion' : rangeLabel(), cls: 'green' },
      lost: { title: 'Lost enquiries – ' + rangeLabel(), type: 'enq', list: enq.filter(function (q) { return q.status === 'Lost'; }).sort(byNew), sub: 'not interested' }
    };
    data.stages.forEach(function (s, i) {
      G['st' + i] = { title: 'Active orders at "' + s + '"', type: 'order', label: s, list: active.filter(function (o) { return o.stage === s; }).sort(byDue) };
    });
    var acts = (data.activity || []).filter(function (a) { return inRange(a.t); });
    var users = {};
    acts.forEach(function (a) { (users[a.user] = users[a.user] || []).push(a); });
    Object.keys(users).sort(function (a, b) { return users[b].length - users[a].length; }).forEach(function (u, i) {
      G['u' + i] = { title: 'Stages completed by ' + u + ' – ' + rangeLabel(), type: 'act', label: u,
        list: users[u].map(function (a) { var o = byId[a.id] || {}; return { id: a.id, t: a.t, stage: a.stage, name: o.name || '', phone: o.phone || '' }; }).sort(byNew) };
    });
    if (!G[sel]) sel = 'active';
  }

  function tile(k, label) {
    var g = G[k], v = g.value != null ? g.value : g.list.length;
    var cls = (g.cls && g.list.length ? g.cls : '') + (g.list.length || g.value ? '' : ' zero') + (k === sel && !$('detail').classList.contains('hidden') ? ' sel' : '');
    return '<button type="button" class="kpi ' + cls + '" data-k="' + k + '"><div class="l">' + esc(label) + '</div><div class="v">' + esc(v) +
      '</div><div class="s">' + esc(g.sub || '') + '</div></button>';
  }
  function chip(k) {
    var g = G[k];
    return '<button type="button" class="chip' + (g.list.length ? '' : ' zero') + (k === sel && !$('detail').classList.contains('hidden') ? ' sel' : '') + '" data-k="' + k + '">' +
      esc(g.label) + ' <b>' + g.list.length + '</b></button>';
  }

  function render() {
    if (!data) return;
    build();
    $('kOrders').innerHTML = tile('orders', 'Total orders') + tile('active', 'Active now') + tile('late', 'Late now') + tile('urgent', 'Urgent') +
      tile('dueToday', 'Due today') + tile('delivered', 'Delivered') + tile('ontime', 'On-time') + tile('cancelled', 'Cancelled');
    $('kStages').innerHTML = data.stages.map(function (s, i) { return chip('st' + i); }).join('');
    $('kEnq').innerHTML = tile('enq', 'Enquiries') + tile('open', 'Open') + tile('calls', 'Calls today') + tile('missed', 'Missed calls') +
      tile('converted', 'Converted') + tile('lost', 'Lost');
    var team = Object.keys(G).filter(function (k) { return /^u\d+$/.test(k); });
    $('kTeam').innerHTML = team.length ? team.map(chip).join('') : '<span class="empty" style="padding:0">No stages completed by staff logins in this period</span>';
    renderDetail();
  }

  function acts(phone, msg) {
    if (!phone) return '<div class="acts"></div>';
    return '<div class="acts"><a href="tel:+91' + esc(phone) + '">📞</a><a target="_blank" rel="noopener" href="https://wa.me/91' + esc(phone) +
      (msg ? '?text=' + encodeURIComponent(msg) : '') + '">💬</a></div>';
  }
  function pill(t, cls) { return '<span class="pill ' + esc(cls || t.split(' ')[0]) + '">' + esc(t) + '</span>'; }

  function renderDetail() {
    var g = G[sel]; if (!g) return;
    var q = $('dSearch').value.trim().toLowerCase();
    var list = g.list.filter(function (r) { return !q || [r.id, r.name, r.phone, r.item, r.stage].join(' ').toLowerCase().indexOf(q) > -1; });
    $('dTitle').textContent = g.title;
    $('dCount').textContent = list.length;
    var head, rows;
    if (g.type === 'order') {
      head = ['Order', 'Customer', 'Item', 'Stage', 'Status', ''];
      rows = list.map(function (o) {
        return '<div class="row"><div class="id">' + esc(o.id) + (o.urgent ? ' ⚡' : '') + '</div>' +
          '<div>' + esc(o.name) + '<div class="m">' + esc(fmtTime(o.t)) + '</div></div>' +
          '<div>' + esc(o.item) + '<div class="m">' + esc([o.size, o.frame, o.qty > 1 ? o.qty + ' pcs' : ''].filter(Boolean).join(' · ')) + '</div></div>' +
          '<div>' + esc(o.stage) + (o.due && o.status !== 'Delivered' && o.status !== 'Cancelled' ? '<div class="m">due ' + esc(fmtTime(o.due)) + '</div>' : '') + '</div>' +
          '<div>' + pill(o.status) + '</div>' + acts(o.phone, 'Namaste ' + o.name + ' ji, Frame Karigar se – aapka order ' + o.id + ' ') + '</div>';
      });
    } else if (g.type === 'enq') {
      head = ['Enquiry', 'Name', 'Requirement', 'Source', 'Status', ''];
      rows = list.map(function (e) {
        var next = e.status === 'Open' && e.next ? 'call ' + fmtTime(e.next) : '';
        return '<div class="row"><div class="id">' + esc(e.id) + '</div>' +
          '<div>' + esc(e.name) + '<div class="m">' + esc(fmtTime(e.t)) + '</div></div>' +
          '<div>' + esc(e.req || '–') + '</div>' +
          '<div>' + esc(e.source) + '<div class="m">' + esc(e.count) + ' call(s)</div></div>' +
          '<div>' + pill(e.status, e.status === 'Converted' ? 'On' : e.status === 'Lost' ? 'Cancelled' : 'Open') + (next ? '<div class="m">' + esc(next) + '</div>' : '') + '</div>' +
          acts(e.phone, 'Hello ' + e.name + ', this is Frame Karigar. ') + '</div>';
      });
    } else {
      head = ['Order', 'Customer', 'Stage done', 'When', g.type === 'event' ? 'Result' : '', ''];
      rows = list.map(function (e) {
        return '<div class="row"><div class="id">' + esc(e.id) + '</div><div>' + esc(e.name || '–') + '</div>' +
          '<div>' + esc(e.stage) + '</div><div>' + esc(fmtTime(e.t)) + '</div>' +
          '<div>' + (g.type === 'event' ? pill(e.onTime ? 'On time' : 'Late', e.onTime ? 'On' : 'Late') : '') + '</div>' + acts(e.phone) + '</div>';
      });
    }
    $('dRows').innerHTML = rows.length
      ? '<div class="row head">' + head.map(function (h) { return '<div>' + esc(h) + '</div>'; }).join('') + '</div>' + rows.join('')
      : '<div class="empty" style="padding:24px 16px">Nothing here ' + (q ? 'for this search' : '🎉') + '</div>';
  }

  pin() ? load(true) : showPin();
})();
