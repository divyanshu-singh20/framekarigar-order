(function () {
  var $ = function (id) { return document.getElementById(id); };
  var el = FK.el, toast = FK.toast;
  var PIN_KEY = 'fk_staff_pin';
  var data = { stages: [], orders: [] };

  function pin() { return FK.store(PIN_KEY) || ''; }

  function showPin() {
    $('pinView').classList.remove('hidden');
    $('listView').classList.add('hidden');
    $('pin').focus();
  }

  $('pinBtn').addEventListener('click', login);
  $('pin').addEventListener('keydown', function (e) { if (e.key === 'Enter') login(); });
  $('logoutBtn').addEventListener('click', function () { FK.store(PIN_KEY, null); showPin(); });
  $('refreshBtn').addEventListener('click', load);
  $('search').addEventListener('input', render);

  async function login() {
    var p = $('pin').value.trim();
    if (!p) return;
    try {
      await FK.api({ action: 'ping', pin: p });
      FK.store(PIN_KEY, p);
      $('pinView').classList.add('hidden');
      load();
    } catch (e) { toast(e.message, true); }
  }

  async function load() {
    if (!pin()) return showPin();
    $('listView').classList.remove('hidden');
    $('list').innerHTML = '<div class="empty">Load ho raha hai…</div>';
    try {
      data = await FK.api({ action: 'list', pin: pin() });
      render();
    } catch (e) {
      if (/PIN/.test(e.message)) { FK.store(PIN_KEY, null); showPin(); }
      $('list').innerHTML = '';
      toast(e.message, true);
    }
  }

  function render() {
    var q = $('search').value.trim().toLowerCase();
    var list = data.orders.filter(function (o) {
      return !q || [o.id, o.name, o.phone].join(' ').toLowerCase().indexOf(q) > -1;
    });
    $('cntAll').textContent = data.orders.length;
    $('cntLate').textContent = data.orders.filter(function (o) { return o.late; }).length;
    var box = $('list'); box.innerHTML = '';
    if (!list.length) { box.appendChild(el('div', { class: 'empty', text: q ? 'Kuch nahi mila' : 'Koi pending order nahi 🎉' })); return; }
    list.forEach(function (o) { box.appendChild(card(o)); });
  }

  function card(o) {
    var dots = el('div', { class: 'dots' }, data.stages.map(function (s, i) {
      return el('i', { class: i < o.nextIndex ? 'done' : (i === o.nextIndex ? 'now' : ''), title: s });
    }));
    var kv = el('dl', { class: 'kv' }, [
      el('dt', { text: 'Item' }), el('dd', { text: o.item || '-' }),
      el('dt', { text: 'Size' }), el('dd', { text: o.size || '-' }),
      el('dt', { text: 'Qty' }), el('dd', { text: String(o.qty || 1) }),
      el('dt', { text: 'Frame' }), el('dd', { text: o.frame || '-' }),
      o.neededBy ? el('dt', { text: 'Chahiye' }) : null, o.neededBy ? el('dd', { text: o.neededBy }) : null,
      o.delivery ? el('dt', { text: 'Delivery' }) : null, o.delivery ? el('dd', { text: o.delivery }) : null
    ]);
    var doneBtn = el('button', { class: 'btn block', text: '✅ "' + o.nextStage + '" ho gaya' });
    doneBtn.addEventListener('click', function () { markDone(o, doneBtn); });
    var photos = FK.safeHttps(o.photos);
    return el('section', { class: 'card order' + (o.late ? ' late' : '') }, [
      el('div', { class: 'head' }, [
        el('span', { class: 'oid', text: o.id }),
        el('span', { class: 'pill' + (o.late ? ' red' : ''), text: (o.late ? '⏰ LATE • ' : 'Due ') + o.due })
      ]),
      el('div', { text: o.name + ' • ' + o.date }),
      dots,
      el('div', {}, [el('span', { class: 'hint', text: 'Ab karna hai: ' }), el('b', { text: o.nextStage })]),
      kv,
      o.desc ? el('div', { class: 'desc', text: o.desc }) : null,
      doneBtn,
      el('div', { class: 'actions' }, [
        el('a', { class: 'btn ghost small', href: 'tel:+91' + String(o.phone).replace(/\D/g, '').slice(-10), text: '📞 Call' }),
        photos ? el('a', { class: 'btn ghost small', href: photos, target: '_blank', rel: 'noopener', text: '📷 Photo' }) : null
      ])
    ]);
  }

  async function markDone(o, btn) {
    if (!confirm(o.id + ': "' + o.nextStage + '" pura ho gaya?')) return;
    btn.disabled = true; btn.textContent = 'Save ho raha hai…';
    try {
      var res = await FK.api({ action: 'stage', pin: pin(), orderId: o.id, stageIndex: o.nextIndex });
      toast('✅ ' + res.done + ' save ho gaya');
      var wa = FK.safeHttps(res.customerWa);
      if (wa) showWa(o, res.done, wa);
      load();
    } catch (e) {
      toast(e.message, true);
      btn.disabled = false; btn.textContent = '✅ "' + o.nextStage + '" ho gaya';
    }
  }

  function showWa(o, stage, url) {
    var ov = el('div', { class: 'overlay show' }, [
      el('div', { class: 'box' }, [
        el('div', { style: 'font-size:40px', text: '💬' }),
        el('b', { text: o.name + ' ko update bhejein?' }),
        el('p', { class: 'hint', text: stage + ' – customer ko WhatsApp par message jayega' }),
        el('a', { class: 'btn green block', href: url, target: '_blank', rel: 'noopener', text: 'WhatsApp kholiye',
          onclick: function () { setTimeout(function () { ov.remove(); }, 300); } }),
        el('button', { class: 'btn ghost block', style: 'margin-top:8px', text: 'Baad me', onclick: function () { ov.remove(); } })
      ])
    ]);
    document.body.appendChild(ov);
  }

  if (!FK.apiReady()) { $('list').innerHTML = ''; toast('config.js me API_URL set kijiye', true); }
  pin() ? load() : showPin();
})();
