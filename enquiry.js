(function () {
  var $ = function (id) { return document.getElementById(id); };
  var el = FK.el, toast = FK.toast;
  var PIN_KEY = 'fk_staff_pin';
  var source = '';
  FK.nav('enquiry');

  function pin() { return FK.store(PIN_KEY) || ''; }
  function showPin() { $('pinView').classList.remove('hidden'); $('mainView').classList.add('hidden'); }

  $('pinBtn').addEventListener('click', login);
  $('pin').addEventListener('keydown', function (e) { if (e.key === 'Enter') login(); });
  $('logoutBtn').addEventListener('click', function () { FK.store(PIN_KEY, null); FK.store('fk_user', null); FK.setWho(''); FK.memoClear(); showPin(); });
  $('refreshBtn').addEventListener('click', load);

  async function login() {
    var p = $('pin').value.trim(); if (!p) return;
    try { var who = await FK.api({ action: 'ping', pin: p }); FK.store(PIN_KEY, p); FK.setWho(who.user); $('pinView').classList.add('hidden'); load(); }
    catch (e) { toast(e.message, true); }
  }

  // Tabs
  document.querySelector('.tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    this.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
    ['due', 'new', 'up'].forEach(function (t) { $('tab-' + t).classList.toggle('hidden', t !== b.dataset.tab); });
  });

  // New enquiry form
  $('eNext').value = FK.isoDate(1);
  $('eSource').addEventListener('click', function (e) {
    var c = e.target.closest('.chip'); if (!c) return;
    this.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('on', x === c); });
    source = c.textContent.trim();
  });
  $('eNextChips').addEventListener('click', function (e) {
    var c = e.target.closest('.chip'); if (!c) return;
    this.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('on', x === c); });
    $('eNext').value = FK.isoDate(Number(c.dataset.d));
  });
  $('eSave').addEventListener('click', async function () {
    var btn = this;
    var d = { name: $('eName').value.trim(), phone: $('ePhone').value.replace(/\D/g, '').slice(-10),
      source: source || 'Other', req: $('eReq').value.trim(), nextDate: $('eNext').value };
    if (!d.name || d.phone.length !== 10) { toast('Please enter a name and a 10-digit mobile number', true); return; }
    btn.disabled = true;
    try {
      var r = await FK.api({ action: 'enqAdd', pin: pin(), data: d });
      toast('✅ ' + r.id + ' saved');
      $('eName').value = ''; $('ePhone').value = ''; $('eReq').value = '';
      load();
    } catch (e) { toast(e.message, true); }
    btn.disabled = false;
  });

  async function load() {
    if (!pin()) return showPin();
    $('mainView').classList.remove('hidden');
    var c = FK.memo('enq');
    if (c) show(c); else if (!$('tab-due').querySelector('.card')) $('tab-due').innerHTML = '<div class="empty">Loading…</div>';
    try {
      var r = await FK.api({ action: 'enqList', pin: pin() });
      FK.memo('enq', r);
      if (document.querySelector('#mainView textarea:focus')) return; // koi likh raha hai – beech me mat badlo
      show(r);
    } catch (e) {
      if (/PIN/.test(e.message)) { FK.store(PIN_KEY, null); showPin(); }
      if (!c) $('tab-due').innerHTML = '';
      toast(e.message, true);
    }
  }
  function show(r) {
    {
      $('cntDue').textContent = r.due.length;
      fill($('tab-due'), r.due, 'No calls due today 👍', true);
      fill($('tab-up'), r.upcoming, 'No upcoming calls scheduled', false);
    }
  }

  function fill(box, items, emptyMsg, editable) {
    box.innerHTML = '';
    if (!items.length) { box.appendChild(el('div', { class: 'empty', text: emptyMsg })); return; }
    items.forEach(function (q) { box.appendChild(card(q, editable)); });
  }

  function card(q, editable) {
    var phone = String(q.phone).replace(/\D/g, '').slice(-10);
    var c = el('section', { class: 'card order' + (q.overdue ? ' late' : '') }, [
      el('div', { class: 'head' }, [
        el('span', { class: 'oid', text: q.name }),
        el('span', { class: 'pill' + (q.overdue ? ' red' : ''), text: (q.overdue ? 'Missed • ' : 'Call: ') + q.next })
      ]),
      el('div', { class: 'hint', text: q.id + ' • ' + (q.source || '') + ' • ' + q.date + ' • ' + q.count + ' call(s) done' }),
      q.req ? el('div', { class: 'desc', text: q.req }) : null,
      q.remark ? el('div', { class: 'hint', text: 'Last note: ' + q.remark }) : null,
      el('div', { class: 'actions' }, [
        el('a', { class: 'btn small', href: 'tel:+91' + phone, text: '📞 Call' }),
        el('a', { class: 'btn green small', target: '_blank', rel: 'noopener',
          href: 'https://wa.me/91' + phone + '?text=' + encodeURIComponent('Hello ' + q.name + ', this is Frame Karigar. '), text: '💬 WhatsApp' })
      ])
    ]);
    if (!editable) return c;

    var remark = el('textarea', { style: 'min-height:60px;margin-top:10px', placeholder: 'What did the customer say?' });
    var date = el('input', { type: 'date' }); date.value = FK.isoDate(3);
    var quick = el('div', { class: 'chips', style: 'margin:8px 0' }, [1, 3, 7, 15].map(function (d) {
      return el('button', { type: 'button', class: 'chip' + (d === 3 ? ' on' : ''), text: d === 1 ? 'Tomorrow' : d + ' days', onclick: function () {
        quick.querySelectorAll('.chip').forEach(function (x) { x.classList.remove('on'); });
        this.classList.add('on'); date.value = FK.isoDate(d);
      } });
    }));
    function save(status) { // turant card hatao, save peeche se
      var body = { action: 'enqUpdate', pin: pin(), id: q.id, remark: remark.value.trim(), nextDate: date.value, status: status };
      c.classList.add('fade-out');
      setTimeout(function () { c.style.display = 'none'; }, 380);
      $('cntDue').textContent = Math.max(0, (parseInt($('cntDue').textContent, 10) || 1) - 1);
      toast(status === 'Open' ? '✅ Next call on ' + date.value : '✅ ' + status);
      FK.api(body).then(function () { FK.memo('enq', null); setTimeout(load, 1500); }, function (e) {
        c.style.display = ''; c.classList.remove('fade-out'); toast('Not saved: ' + e.message, true);
      });
    }
    c.appendChild(remark);
    c.appendChild(el('div', { class: 'hint', text: 'Next call' }));
    c.appendChild(quick);
    c.appendChild(date);
    c.appendChild(el('div', { class: 'actions' }, [
      el('button', { class: 'btn gold small', text: '💾 Save + next call', onclick: function () { save('Open'); } }),
      el('button', { class: 'btn green small', text: '🎉 Got the order', onclick: function () { save('Converted'); } }),
      el('button', { class: 'btn ghost small', text: '✖ Not interested', onclick: function () { save('Lost'); } })
    ]));
    return c;
  }

  if (!FK.apiReady()) toast('Please set API_URL in config.js', true);
  pin() ? load() : showPin();
})();
