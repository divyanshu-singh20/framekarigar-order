(function () {
  var $ = function (id) { return document.getElementById(id); };
  var el = FK.el, toast = FK.toast;
  var PIN_KEY = 'fk_staff_pin';
  var source = '';

  function pin() { return FK.store(PIN_KEY) || ''; }
  function showPin() { $('pinView').classList.remove('hidden'); $('mainView').classList.add('hidden'); }

  $('pinBtn').addEventListener('click', login);
  $('pin').addEventListener('keydown', function (e) { if (e.key === 'Enter') login(); });
  $('logoutBtn').addEventListener('click', function () { FK.store(PIN_KEY, null); showPin(); });
  $('refreshBtn').addEventListener('click', load);

  async function login() {
    var p = $('pin').value.trim(); if (!p) return;
    try { await FK.api({ action: 'ping', pin: p }); FK.store(PIN_KEY, p); $('pinView').classList.add('hidden'); load(); }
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
    if (!d.name || d.phone.length !== 10) { toast('Naam aur 10 digit mobile likhiye', true); return; }
    btn.disabled = true;
    try {
      var r = await FK.api({ action: 'enqAdd', pin: pin(), data: d });
      toast('✅ ' + r.id + ' save ho gayi');
      $('eName').value = ''; $('ePhone').value = ''; $('eReq').value = '';
      load();
    } catch (e) { toast(e.message, true); }
    btn.disabled = false;
  });

  async function load() {
    if (!pin()) return showPin();
    $('mainView').classList.remove('hidden');
    $('tab-due').innerHTML = '<div class="empty">Load ho raha hai…</div>';
    try {
      var r = await FK.api({ action: 'enqList', pin: pin() });
      $('cntDue').textContent = r.due.length;
      fill($('tab-due'), r.due, 'Aaj koi call pending nahi 👍', true);
      fill($('tab-up'), r.upcoming, 'Aage ke liye koi call schedule nahi', false);
    } catch (e) {
      if (/PIN/.test(e.message)) { FK.store(PIN_KEY, null); showPin(); }
      $('tab-due').innerHTML = '';
      toast(e.message, true);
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
        el('span', { class: 'pill' + (q.overdue ? ' red' : ''), text: (q.overdue ? 'Chhoot gayi • ' : 'Call: ') + q.next })
      ]),
      el('div', { class: 'hint', text: q.id + ' • ' + (q.source || '') + ' • ' + q.date + ' • ' + q.count + ' call ho chuki' }),
      q.req ? el('div', { class: 'desc', text: q.req }) : null,
      q.remark ? el('div', { class: 'hint', text: 'Pichhli baat: ' + q.remark }) : null,
      el('div', { class: 'actions' }, [
        el('a', { class: 'btn small', href: 'tel:+91' + phone, text: '📞 Call' }),
        el('a', { class: 'btn green small', target: '_blank', rel: 'noopener',
          href: 'https://wa.me/91' + phone + '?text=' + encodeURIComponent('Namaste ' + q.name + ' ji 🙏 Frame Karigar se baat kar rahe hain. '), text: '💬 WhatsApp' })
      ])
    ]);
    if (!editable) return c;

    var remark = el('textarea', { style: 'min-height:60px;margin-top:10px', placeholder: 'Customer ne kya bola?' });
    var date = el('input', { type: 'date' }); date.value = FK.isoDate(3);
    var quick = el('div', { class: 'chips', style: 'margin:8px 0' }, [1, 3, 7, 15].map(function (d) {
      return el('button', { type: 'button', class: 'chip' + (d === 3 ? ' on' : ''), text: d === 1 ? 'Kal' : d + ' din', onclick: function () {
        quick.querySelectorAll('.chip').forEach(function (x) { x.classList.remove('on'); });
        this.classList.add('on'); date.value = FK.isoDate(d);
      } });
    }));
    async function save(status) {
      try {
        await FK.api({ action: 'enqUpdate', pin: pin(), id: q.id, remark: remark.value.trim(), nextDate: date.value, status: status });
        toast(status === 'Open' ? '✅ Agli call ' + date.value + ' ko' : '✅ ' + status);
        load();
      } catch (e) { toast(e.message, true); }
    }
    c.appendChild(remark);
    c.appendChild(el('div', { class: 'hint', text: 'Agli call kab?' }));
    c.appendChild(quick);
    c.appendChild(date);
    c.appendChild(el('div', { class: 'actions' }, [
      el('button', { class: 'btn gold small', text: '💾 Save + agli call', onclick: function () { save('Open'); } }),
      el('button', { class: 'btn green small', text: '🎉 Order mil gaya', onclick: function () { save('Converted'); } }),
      el('button', { class: 'btn ghost small', text: '✖ Nahi chahiye', onclick: function () { if (confirm('Enquiry band karein?')) save('Lost'); } })
    ]));
    return c;
  }

  if (!FK.apiReady()) toast('config.js me API_URL set kijiye', true);
  pin() ? load() : showPin();
})();
