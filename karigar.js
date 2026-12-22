(function () {
  var $ = function (id) { return document.getElementById(id); };
  var el = FK.el, toast = FK.toast;
  var PIN_KEY = 'fk_staff_pin';
  var data = { stages: [], orders: [] };
  FK.nav('workshop');

  function pin() { return FK.store(PIN_KEY) || ''; }

  function showPin() {
    $('pinView').classList.remove('hidden');
    $('listView').classList.add('hidden');
    $('pin').focus();
  }

  $('pinBtn').addEventListener('click', login);
  $('pin').addEventListener('keydown', function (e) { if (e.key === 'Enter') login(); });
  $('logoutBtn').addEventListener('click', function () { FK.store(PIN_KEY, null); FK.store('fk_user', null); FK.setWho(''); FK.memoClear(); data = { stages: [], orders: [] }; showPin(); });
  $('refreshBtn').addEventListener('click', function () { load(true); });
  $('search').addEventListener('input', render);

  async function login() {
    var p = $('pin').value.trim();
    if (!p) return;
    try {
      var who = await FK.api({ action: 'ping', pin: p });
      FK.store(PIN_KEY, p);
      FK.setWho(who.user);
      $('pinView').classList.add('hidden');
      load();
    } catch (e) { toast(e.message, true); }
  }

  var loading = false, busyCount = 0, refreshTimer = null;
  var chains = {}; // order id -> promise chain (requests for one order go one by one)

  async function load(quiet) {
    if (!pin()) return showPin();
    $('listView').classList.remove('hidden');
    if (loading) return;
    loading = true;
    var rb = $('refreshBtn'); rb.classList.add('spin');
    if (!data.orders.length) { var c = FK.memo('list'); if (c && c.orders) { data = c; render(); } }
    if (!data.orders.length) $('list').innerHTML = '<div class="empty">Loading…</div>';
    try {
      var fresh = await FK.api({ action: 'list', pin: pin() });
      FK.memo('list', fresh);
      if (busyCount > 0) { loading = false; rb.classList.remove('spin'); return; } // save chal raha hai – baad me
      var keep = {};
      data.orders.forEach(function (o) { if (o._wa || o._undo) keep[o.id] = o; });
      fresh.orders.forEach(function (o) { var k = keep[o.id]; if (k) { o._wa = k._wa; o._waStage = k._waStage; o._undo = k._undo; } });
      Object.keys(keep).forEach(function (id) { // abhi deliver kiya – undo/WhatsApp ke liye card rehne do
        if (keep[id]._complete && !fresh.orders.some(function (o) { return o.id === id; })) fresh.orders.unshift(keep[id]);
      });
      data = fresh;
      if (data.user) FK.setWho(data.user);
      render();
    } catch (e) {
      if (/PIN/.test(e.message)) { FK.store(PIN_KEY, null); showPin(); }
      else if (!data.orders.length) $('list').innerHTML = '';
      toast(e.message, true);
    }
    loading = false; rb.classList.remove('spin');
  }
  function refreshSoon() { clearTimeout(refreshTimer); refreshTimer = setTimeout(function () { load(true); }, 4000); }
  setInterval(function () { if (!document.hidden && busyCount === 0) load(true); }, 120000);

  function updateCounts() {
    var live = data.orders.filter(function (o) { return !o._complete; });
    $('cntAll').textContent = live.length;
    $('cntLate').textContent = live.filter(function (o) { return o.late; }).length;
  }

  function render() {
    var q = $('search').value.trim().toLowerCase();
    var list = data.orders.filter(function (o) {
      return !q || [o.id, o.name, o.phone].join(' ').toLowerCase().indexOf(q) > -1;
    });
    updateCounts();
    var box = $('list'); box.innerHTML = '';
    if (!list.length) { box.appendChild(el('div', { class: 'empty', text: q ? 'No matches' : 'No pending orders 🎉' })); return; }
    list.forEach(function (o) { box.appendChild(card(o)); });
  }

  function redraw(o) {
    var old = document.querySelector('.order[data-id="' + o.id + '"]');
    if (old) old.replaceWith(card(o));
    updateCounts();
  }

  function card(o) {
    var n = data.stages.length;
    var dots = el('div', { class: 'dots' }, data.stages.map(function (s, i) {
      return el('i', { class: i < o.nextIndex ? 'done' : (i === o.nextIndex ? 'now' : ''), title: s });
    }));
    var kv = el('dl', { class: 'kv' }, [
      el('dt', { text: 'Item' }), el('dd', { text: o.item || '-' }),
      el('dt', { text: 'Size' }), el('dd', { text: o.size || '-' }),
      el('dt', { text: 'Qty' }), el('dd', { text: String(o.qty || 1) }),
      el('dt', { text: 'Frame' }), el('dd', { text: o.frame || '-' }),
      o.neededBy ? el('dt', { text: 'Needed by' }) : null, o.neededBy ? el('dd', { text: o.neededBy }) : null,
      o.delivery ? el('dt', { text: 'Delivery' }) : null, o.delivery ? el('dd', { text: o.delivery }) : null
    ]);
    var doneBtn = o._complete
      ? el('div', { class: 'complete-bar', text: '🎉 All stages done – order delivered' })
      : el('button', { class: 'btn block', text: '✅ Mark "' + o.nextStage + '" done', onclick: function () { markDone(o); } });
    var status = null;
    if (o._undo) {
      status = el('div', { class: 'savebar' + (o._saving ? ' saving' : '') }, [
        el('span', { text: o._saving ? '⏳ Saving "' + o._undo.stage + '"…' : '✅ "' + o._undo.stage + '" saved' }),
        el('button', { type: 'button', class: 'undo', text: '↩ Undo', onclick: function () { undo(o); } })
      ]);
    }
    var wa = o._wa ? el('a', { class: 'btn green block wa-inline', href: o._wa, target: '_blank', rel: 'noopener',
      text: '💬 Send "' + o._waStage + '" update on WhatsApp', onclick: function () { setTimeout(function () { o._wa = null; redraw(o); }, 400); } }) : null;
    var photos = FK.safeHttps(o.photos);
    return el('section', { class: 'card order' + (o.late && !o._complete ? ' late' : '') + (o._complete ? ' done-card' : ''), 'data-id': o.id }, [
      el('div', { class: 'head' }, [
        el('span', { class: 'oid', text: o.id }),
        el('span', {}, [
          o.urgent ? el('span', { class: 'pill orange', text: '⚡ URGENT' }) : null, ' ',
          o._complete ? el('span', { class: 'pill green', text: '✓ Delivered' }) :
            el('span', { class: 'pill' + (o.late ? ' red' : ''), text: (o.late ? '⏰ LATE • ' : 'Due ') + (o.due || '…') })
        ])
      ]),
      el('div', { text: o.name + ' • ' + o.date }),
      dots,
      o._complete ? null : el('div', {}, [el('span', { class: 'hint', text: 'Next step: ' }), el('b', { text: o.nextStage })]),
      kv,
      o.desc ? el('div', { class: 'desc', text: o.desc }) : null,
      o.notes ? el('div', { class: 'notes', text: '📝 ' + o.notes }) : null,
      status,
      doneBtn,
      wa,
      el('div', { class: 'actions' }, [
        el('a', { class: 'btn ghost small', href: 'tel:+91' + String(o.phone).replace(/\D/g, '').slice(-10), text: '📞 Call' }),
        photos ? el('a', { class: 'btn ghost small', href: photos, target: '_blank', rel: 'noopener', text: '📷 Photo' }) : null,
        el('button', { class: 'btn ghost small', text: o.urgent ? '⚡ Remove urgent' : '⚡ Mark urgent', onclick: function () { setUrgent(o, !o.urgent); } })
      ])
    ]);
  }

  // Ek order ki requests line me (pehli khatam, phir doosri)
  function queue(o, fn) {
    busyCount++;
    var p = (chains[o.id] || Promise.resolve()).then(fn, fn);
    chains[o.id] = p.catch(function () {}).then(function () { busyCount--; if (busyCount === 0) refreshSoon(); });
    return p;
  }

  // Tap karte hi card aage badh jata hai – save background me, popup nahi
  function markDone(o) {
    var idx = o.nextIndex, stage = o.nextStage, n = data.stages.length;
    var before = { nextIndex: o.nextIndex, nextStage: o.nextStage, due: o.due, late: o.late, _complete: o._complete };
    o.nextIndex = idx + 1;
    o._complete = idx + 1 >= n;
    o.nextStage = o._complete ? '' : data.stages[idx + 1];
    o.due = ''; o.late = false; o._wa = null;
    var token = {};
    o._undo = { stage: stage, idx: idx, before: before, token: token };
    o._saving = true;
    redraw(o);
    if (navigator.vibrate) try { navigator.vibrate(30); } catch (e) {}
    queue(o, function () {
      if (token.cancelled) return; // undo pehle hi dab gaya – server par bhejna hi nahi
      token.sent = true;
      return FK.api({ action: 'stage', pin: pin(), orderId: o.id, stageIndex: idx }).then(function (res) {
        if (!o._undo || o._undo.token !== token) return;
        o._saving = false;
        if (!res.complete) { o.due = res.due || ''; o.nextStage = res.nextStage || o.nextStage; }
        var w = FK.safeHttps(res.customerWa);
        if (w) { o._wa = w; o._waStage = res.done; }
        redraw(o);
        setTimeout(function () { // 10 sec baad undo hata do
          if (o._undo && o._undo.token === token) {
            o._undo = null; redraw(o);
            if (o._complete && !o._wa) removeDone(o);
          }
        }, 10000);
      }, function (e) {
        Object.assign(o, before); o._undo = null; o._saving = false;
        redraw(o); toast('Not saved: ' + e.message, true);
      });
    });
  }

  function undo(o) {
    var u = o._undo; if (!u) return;
    var wasSaving = o._saving;
    Object.assign(o, u.before); o._undo = null; o._saving = false; o._wa = null;
    redraw(o);
    u.token.cancelled = true;
    queue(o, function () {
      if (!u.token.sent) return; // server tak gaya hi nahi
      // agar request chali gayi thi to server par bhi wapas karo
      return FK.api({ action: 'stageUndo', pin: pin(), id: o.id, stageIndex: u.idx }).then(function () {
        toast('↩ "' + u.stage + '" undone');
      }, function (e) {
        toast(e.message, true); load(true);
      });
    });
  }

  function removeDone(o) {
    var node = document.querySelector('.order[data-id="' + o.id + '"]');
    if (node) { node.classList.add('fade-out'); setTimeout(function () { node.remove(); }, 400); }
    data.orders = data.orders.filter(function (x) { return x !== o; });
    updateCounts();
  }

  function setUrgent(o, on) {
    o.urgent = on; redraw(o);
    queue(o, function () {
      return FK.api({ action: 'orderPriority', pin: pin(), id: o.id, urgent: on }).then(function () {
        toast(on ? '⚡ Marked urgent' : 'Marked normal');
      }, function (e) { o.urgent = !on; redraw(o); toast(e.message, true); });
    });
  }

  if (!FK.apiReady()) { $('list').innerHTML = ''; toast('Please set API_URL in config.js', true); }
  pin() ? load() : showPin();
})();
