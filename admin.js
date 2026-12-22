(function () {
  'use strict';
  var el = FK.el, toast = FK.toast;
  var PIN_KEY = 'fk_admin_pin';
  var $ = function (id) { return document.getElementById(id); };
  var pin = function () { return FK.store(PIN_KEY) || ''; };
  var state = { orders: [], stages: [], admin: null, activity: [], tab: 'orders' };
  FK.nav('admin');

  function api(body) { body.pin = pin(); return FK.api(body); }
  function busy(btn, on, label) { if (!btn) return; btn.disabled = on; if (on) { btn.dataset.l = btn.textContent; btn.textContent = label || 'Saving…'; } else if (btn.dataset.l) btn.textContent = btn.dataset.l; }

  // ---------- login ----------
  function showPin() { $('pinView').classList.remove('hidden'); $('app').classList.add('hidden'); $('pin').value = ''; $('pin').focus(); }
  async function login() {
    var p = $('pin').value.trim();
    if (!p) return;
    busy($('pinBtn'), true, 'Checking…');
    try {
      var who = await FK.api({ action: 'ping', pin: p });
      if (who.role !== 'Admin') throw new Error('This PIN is not an Admin PIN');
      FK.store(PIN_KEY, p); FK.setWho(who.user + ' (Admin)');
      start();
    } catch (e) { toast(e.message, true); }
    busy($('pinBtn'), false);
  }
  $('pinBtn').addEventListener('click', login);
  $('pin').addEventListener('keydown', function (e) { if (e.key === 'Enter') login(); });
  $('logoutBtn').addEventListener('click', function () { FK.store(PIN_KEY, null); FK.setWho(''); FK.memoClear(); state.admin = null; showPin(); });
  $('refreshBtn').addEventListener('click', function () { loadAll(); });

  async function start() {
    $('pinView').classList.add('hidden'); $('app').classList.remove('hidden');
    await loadAll();
  }
  var dirty = {};
  ['staff', 'stages', 'settings'].forEach(function (t) {
    document.querySelector('[data-p="' + t + '"]').addEventListener('input', function () { dirty[t] = true; });
  });
  function show(o, g) {
    state.orders = o.orders; state.stages = o.stages; state.admin = g;
    renderOrders(); renderLinks();
    if (!dirty.staff) renderStaff();
    if (!dirty.stages) renderStages();
    if (!dirty.settings) renderSettings();
  }
  async function loadAll(afterSave) {
    if (afterSave) dirty = {};
    if (!state.admin) { var co = FK.memo('aord'), cg = FK.memo('aget'); if (co && cg) show(co, cg); }
    try {
      var r = await Promise.all([api({ action: 'adminOrders' }), api({ action: 'adminGet' })]);
      FK.memo('aord', r[0]); FK.memo('aget', r[1]);
      show(r[0], r[1]);
      if (state.tab === 'activity') loadActivity();
    } catch (e) {
      toast(e.message, true);
      if (/PIN|Admin/.test(e.message)) { FK.store(PIN_KEY, null); showPin(); }
    }
  }

  // ---------- tabs ----------
  $('tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    state.tab = b.dataset.t;
    document.querySelectorAll('#tabs button').forEach(function (x) { x.classList.toggle('on', x === b); });
    document.querySelectorAll('[data-p]').forEach(function (s) { s.classList.toggle('hidden', s.dataset.p !== state.tab); });
    if (state.tab === 'activity') loadActivity();
  });

  // ---------- orders ----------
  function statusOf(o) {
    if (o.status === 'Cancelled') return 'cancelled';
    if (o.done >= o.total) return 'delivered';
    return 'active';
  }
  function renderOrders() {
    var q = $('oSearch').value.trim().toLowerCase(), f = $('oFilter').value;
    var list = state.orders.filter(function (o) {
      var s = statusOf(o);
      if (f === 'active' && s !== 'active') return false;
      if (f === 'late' && !(s === 'active' && o.late)) return false;
      if (f === 'urgent' && !(s === 'active' && o.priority === 'Urgent')) return false;
      if (f === 'delivered' && s !== 'delivered') return false;
      if (f === 'cancelled' && s !== 'cancelled') return false;
      if (!q) return true;
      return [o.id, o.name, o.phone, o.item, o.frame, o.size].join(' ').toLowerCase().indexOf(q) > -1;
    });
    if (f === 'active') list.sort(function (a, b) { return (b.priority === 'Urgent') - (a.priority === 'Urgent') || (b.late - a.late) || a.t - b.t; });
    $('oCount').textContent = list.length + ' order' + (list.length === 1 ? '' : 's');
    var box = $('oList'); box.innerHTML = '';
    if (!list.length) box.appendChild(el('div', { class: 'card', style: 'text-align:center', text: 'No orders here' }));
    list.forEach(function (o) {
      var s = statusOf(o);
      var badges = [];
      if (s === 'cancelled') badges.push(el('span', { class: 'pill grey', text: 'Cancelled' }));
      else if (s === 'delivered') badges.push(el('span', { class: 'pill green', text: '✓ Delivered' }));
      else {
        if (o.priority === 'Urgent') badges.push(el('span', { class: 'pill orange', text: '⚡ Urgent' }));
        badges.push(el('span', { class: 'pill' + (o.late ? ' red' : ''), text: (o.late ? '⏰ Late • ' : '') + o.nextStage }));
      }
      box.appendChild(el('div', { class: 'orow' + (s === 'cancelled' ? ' cancelled' : ''), onclick: function () { openOrder(o.id); } }, [
        el('div', { class: 'oid', text: o.id }),
        el('div', {}, [
          el('div', {}, [el('b', { text: o.name }), ' · ', el('span', { text: o.phone })]),
          el('div', { class: 'meta', text: [o.item, o.size, o.frame, o.date].filter(Boolean).join(' · ') }),
          el('div', { class: 'progress' }, [el('i', { style: 'width:' + Math.round(100 * o.done / (o.total || 1)) + '%' })])
        ]),
        el('div', { class: 'badges' }, badges)
      ]));
    });
  }
  $('oSearch').addEventListener('input', renderOrders);
  $('oFilter').addEventListener('change', renderOrders);

  function field(label, id, value, type, opts) {
    var inp;
    if (type === 'select') {
      inp = el('select', { id: id }, opts.map(function (v) { return el('option', { value: v, text: v }); }));
      inp.value = value || opts[0];
    } else if (type === 'textarea') {
      inp = el('textarea', { id: id, rows: 3 }); inp.value = value || '';
    } else {
      inp = el('input', { id: id, type: type || 'text' }); inp.value = value || '';
    }
    return el('div', { class: 'field' }, [el('label', { for: id, text: label }), inp]);
  }

  function openOrder(id) {
    var o = state.orders.find(function (x) { return x.id === id; }); if (!o) return;
    var s = statusOf(o), sh = $('mSheet'); sh.innerHTML = '';
    var wa = 'https://wa.me/91' + String(o.phone).replace(/\D/g, '').slice(-10);
    sh.appendChild(el('button', { class: 'close', text: '×', onclick: closeModal }));
    sh.appendChild(el('h2', { text: o.id + ' — ' + o.name }));
    sh.appendChild(el('div', { class: 'hint', text: 'Ordered ' + o.date + (o.by ? ' · last updated by ' + o.by : '') }));
    sh.appendChild(el('div', { class: 'actions', style: 'margin:10px 0' }, [
      el('a', { class: 'btn small', href: wa, target: '_blank', rel: 'noopener', text: '💬 WhatsApp' }),
      el('a', { class: 'btn ghost small', href: 'tel:' + o.phone, text: '📞 Call' }),
      FK.safeHttps(o.photos) ? el('a', { class: 'btn ghost small', href: o.photos, target: '_blank', rel: 'noopener', text: '📷 Photos' }) : null,
      FK.safeHttps(o.voice) ? el('a', { class: 'btn ghost small', href: o.voice, target: '_blank', rel: 'noopener', text: '🎤 Voice' }) : null
    ]));
    // progress
    var steps = el('div', { class: 'stages' }, state.stages.map(function (n, i) {
      return el('span', { class: 'stg' + (i < o.done ? ' done' : (i === o.done && s === 'active' ? ' now' : '')), text: (i < o.done ? '✓ ' : '') + n });
    }));
    sh.appendChild(steps);
    sh.appendChild(el('div', { class: 'hint', style: 'margin:6px 0 12px', text: s === 'active' ? ('Next: ' + o.nextStage + (o.due ? ' · due ' + o.due : '') + (o.late ? ' (LATE)' : '')) : (s === 'delivered' ? 'Completed' : 'Cancelled') }));

    var g = el('div', { class: 'grid2' }, [
      field('Customer name', 'f_name', o.name), field('Phone', 'f_phone', o.phone, 'tel'),
      field('Item', 'f_item', o.item), field('Size', 'f_size', o.size),
      field('Qty', 'f_qty', o.qty), field('Frame', 'f_frame', o.frame),
      field('Delivery', 'f_delivery', o.delivery, 'select', ['Pickup from shop', 'Courier / Delivery'].concat(o.delivery && !/^(Pickup from shop|Courier \/ Delivery)$/.test(o.delivery) ? [o.delivery] : [])),
      field('Needed by', 'f_neededBy', o.neededBy, 'date'),
      field('Priority', 'f_priority', o.priority, 'select', ['Normal', 'Urgent'])
    ]);
    sh.appendChild(g);
    sh.appendChild(field('Address', 'f_address', o.address, 'textarea'));
    sh.appendChild(field('Customer description', 'f_desc', o.desc, 'textarea'));
    sh.appendChild(field('Internal notes (only staff see this)', 'f_notes', o.notes, 'textarea'));

    var saveBtn = el('button', { class: 'btn', text: '💾 Save changes', onclick: async function () {
      var fields = {};
      ['name', 'phone', 'item', 'size', 'qty', 'frame', 'delivery', 'neededBy', 'priority', 'address', 'desc', 'notes'].forEach(function (k) {
        var v = $('f_' + k).value; var old = k === 'priority' ? o.priority : o[k];
        if (String(v) !== String(old || '') && !(k === 'delivery' && !old)) fields[k] = v;
      });
      if (!Object.keys(fields).length) return toast('Nothing changed');
      await act(saveBtn, { action: 'orderUpdate', id: o.id, fields: fields }, 'Saved');
    } });
    var btns = [saveBtn];
    if (s !== 'cancelled' && o.done > 0) btns.push(el('button', { class: 'btn ghost', text: '↩ Undo last stage', onclick: function () {
      if (confirm('Undo "' + state.stages[o.done - 1] + '" for ' + o.id + '?')) act(this, { action: 'orderUndo', id: o.id }, 'Stage undone');
    } }));
    if (s === 'cancelled') btns.push(el('button', { class: 'btn ghost', text: '♻ Restore order', onclick: function () { act(this, { action: 'orderRestore', id: o.id }, 'Restored'); } }));
    else btns.push(el('button', { class: 'btn outline-red', text: '✖ Cancel order', onclick: function () {
      var r = prompt('Reason for cancelling ' + o.id + ' (optional):', '');
      if (r !== null) act(this, { action: 'orderCancel', id: o.id, reason: r }, 'Order cancelled');
    } }));
    btns.push(el('button', { class: 'btn red', text: '🗑 Delete', onclick: function () {
      var t = prompt('This removes ' + o.id + ' from the Orders tab (a copy is kept in "Deleted Orders").\nType DELETE to confirm:');
      if (t === 'DELETE') act(this, { action: 'orderDelete', id: o.id }, 'Deleted');
    } }));
    sh.appendChild(el('div', { class: 'actions', style: 'margin-top:14px' }, btns));
    $('modal').classList.remove('hidden');
  }
  function closeModal() { $('modal').classList.add('hidden'); }
  $('modal').addEventListener('click', function (e) { if (e.target === $('modal')) closeModal(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });

  async function act(btn, body, msg) {
    busy(btn, true, 'Working…');
    try { await api(body); toast('✓ ' + msg); closeModal(); await loadAll(); }
    catch (e) { toast(e.message, true); }
    busy(btn, false);
  }

  // ---------- staff ----------
  function staffRow(s) {
    s = s || { name: '', pin: '', role: 'Staff', phone: '', active: true };
    var role = el('select', { style: 'min-width:110px' }, ['Admin', 'Staff', 'Karigar'].map(function (v) { return el('option', { value: v, text: v }); }));
    role.value = s.role;
    var act = el('input', { type: 'checkbox' }); act.checked = s.active !== false;
    var name = el('input', { type: 'text', placeholder: 'Name' }); name.value = s.name;
    var p = el('input', { type: 'text', inputmode: 'numeric', placeholder: 'e.g. 4821' }); p.value = s.pin;
    var ph = el('input', { type: 'tel', placeholder: 'optional' }); ph.value = s.phone || '';
    var tr = el('tr', {}, [el('td', {}, [name]), el('td', {}, [p]), el('td', {}, [role]), el('td', {}, [ph]),
      el('td', {}, [el('label', { class: 'sw', style: 'margin:0' }, [act, ' on'])]),
      el('td', {}, [el('button', { class: 'btn ghost small', text: '✕', title: 'Remove', onclick: function () { tr.remove(); } })])]);
    tr._get = function () { return { name: name.value.trim(), pin: p.value.trim(), role: role.value, phone: ph.value.trim(), active: act.checked }; };
    return tr;
  }
  function renderStaff() {
    var tb = $('staffTable').querySelector('tbody'); tb.innerHTML = '';
    state.admin.staff.forEach(function (s) { tb.appendChild(staffRow(s)); });
    if (!state.admin.staff.length) tb.appendChild(staffRow());
  }
  $('staffAdd').addEventListener('click', function () { $('staffTable').querySelector('tbody').appendChild(staffRow()); });
  $('staffSave').addEventListener('click', async function () {
    var list = [].map.call($('staffTable').querySelectorAll('tbody tr'), function (tr) { return tr._get(); }).filter(function (s) { return s.name; });
    busy(this, true);
    try { await api({ action: 'adminSaveStaff', staff: list }); toast('✓ Staff saved'); await loadAll(true); } catch (e) { toast(e.message, true); }
    busy(this, false);
  });

  // ---------- stages ----------
  function renderStages() {
    var tb = $('stageTable').querySelector('tbody'); tb.innerHTML = '';
    state.admin.stages.forEach(function (s, i) {
      var n = el('input', { type: 'text' }); n.value = s.name;
      var h = el('input', { type: 'number', min: '0', step: '1', style: 'width:80px' }); h.value = s.hours;
      var w = el('select', {}, ['YES', 'NO'].map(function (v) { return el('option', { value: v, text: v }); })); w.value = s.notify ? 'YES' : 'NO';
      var m = el('textarea', { rows: 2 }); m.value = s.message || '';
      var tr = el('tr', {}, [el('td', { text: String(i + 1) }), el('td', {}, [n]), el('td', {}, [h]), el('td', {}, [w]), el('td', {}, [m])]);
      tr._get = function () { return { name: n.value.trim(), hours: Number(h.value) || 0, notify: w.value === 'YES', message: m.value }; };
      tb.appendChild(tr);
    });
  }
  $('stageSave').addEventListener('click', async function () {
    var list = [].map.call($('stageTable').querySelectorAll('tbody tr'), function (tr) { return tr._get(); });
    busy(this, true);
    try { await api({ action: 'adminSaveStages', stages: list }); toast('✓ Stages saved'); await loadAll(true); } catch (e) { toast(e.message, true); }
    busy(this, false);
  });

  // ---------- settings ----------
  var HINTS = { shopWa: '10-digit number, used on WhatsApp buttons', karigarWa: 'Gets the new-order WhatsApp message', ownerEmail: 'New-order email alert goes here',
    photoShare: 'YES = photo/voice links are viewable by anyone with the link', formLink: 'Your customer form URL', staffPin: 'Common PIN for staff without their own login', adminPin: 'Opens this panel' };
  function renderSettings() {
    var f = $('setForm'); f.innerHTML = '';
    state.admin.settings.forEach(function (s) {
      var inp;
      if (s.key === 'photoShare') { inp = el('select', { 'data-k': s.key }, ['NO', 'YES'].map(function (v) { return el('option', { value: v, text: v }); })); }
      else inp = el('input', { 'data-k': s.key, type: /Pin$/.test(s.key) ? 'text' : (s.key === 'ownerEmail' ? 'email' : 'text'), inputmode: /Pin$|Wa$/.test(s.key) ? 'numeric' : 'text' });
      inp.value = s.value || (s.key === 'photoShare' ? 'NO' : '');
      inp.id = 's_' + s.key;
      f.appendChild(el('div', { class: 'field' }, [el('label', { for: inp.id, text: s.label }), inp, HINTS[s.key] ? el('div', { class: 'hint', text: HINTS[s.key] }) : null]));
    });
  }
  $('setSave').addEventListener('click', async function () {
    var o = {}; [].forEach.call($('setForm').querySelectorAll('[data-k]'), function (i) { o[i.dataset.k] = i.value.trim(); });
    busy(this, true);
    try {
      var r = await api({ action: 'adminSaveSettings', settings: o });
      toast(r.changed.length ? '✓ Saved: ' + r.changed.join(', ') : 'Nothing changed');
      if (o.adminPin && o.adminPin !== pin() && r.changed.indexOf('Admin PIN') > -1) FK.store(PIN_KEY, o.adminPin);
      await loadAll(true);
    } catch (e) { toast(e.message, true); }
    busy(this, false);
  });

  // ---------- activity ----------
  async function loadActivity() {
    try { state.activity = (await api({ action: 'activity' })).rows; renderActivity(); } catch (e) { toast(e.message, true); }
  }
  function renderActivity() {
    var q = $('aSearch').value.trim().toLowerCase();
    var tb = $('actTable').querySelector('tbody'); tb.innerHTML = '';
    var rows = state.activity.filter(function (r) { return !q || [r.user, r.action, r.ref, r.details].join(' ').toLowerCase().indexOf(q) > -1; });
    if (!rows.length) tb.appendChild(el('tr', {}, [el('td', { colspan: '5', text: 'No activity yet' })]));
    rows.forEach(function (r) {
      tb.appendChild(el('tr', {}, [el('td', { text: r.t, style: 'white-space:nowrap' }), el('td', { text: r.user + (r.role ? ' (' + r.role + ')' : '') }),
        el('td', { text: r.action }), el('td', { text: r.ref }), el('td', { text: r.details })]));
    });
  }
  $('aSearch').addEventListener('input', renderActivity);

  // ---------- links ----------
  function renderLinks() {
    var box = $('linkList'); box.innerHTML = '';
    state.admin.links.forEach(function (l) {
      if (!FK.safeHttps(l.url)) return;
      box.appendChild(el('div', { class: 'linkrow' }, [
        el('b', { text: l.label }),
        el('a', { href: l.url, target: '_blank', rel: 'noopener', text: l.url }),
        el('button', { class: 'btn ghost small', text: 'Copy', onclick: function () {
          (navigator.clipboard ? navigator.clipboard.writeText(l.url) : Promise.reject()).then(function () { toast('Copied'); }, function () { prompt('Copy this link:', l.url); });
        } })
      ]));
    });
  }

  if (pin()) start(); else showPin();
})();
