// Shared helpers for all Frame Karigar pages
(function () {
  var cfg = window.FK_CONFIG || {};

  function apiReady() {
    return cfg.API_URL && /^https:\/\/script\.google\.com\//.test(cfg.API_URL);
  }

  // text/plain body => no CORS preflight; Apps Script redirect returns JSON.
  async function api(payload, timeoutMs) {
    if (!apiReady()) throw new Error('API_URL is not set in config.js yet');
    var ctrl = new AbortController();
    var t = setTimeout(function () { ctrl.abort(); }, timeoutMs || 90000);
    try {
      var res = await fetch(cfg.API_URL, {
        method: 'POST', body: JSON.stringify(payload), redirect: 'follow', signal: ctrl.signal
      });
      var data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Something went wrong');
      return data;
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('Slow internet – please try again');
      throw e;
    } finally { clearTimeout(t); }
  }

  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'class') n.className = attrs[k];
      else if (k === 'text') n.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) {
      if (c == null) return;
      n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return n;
  }

  function toast(msg, bad) {
    var t = document.getElementById('toast');
    if (!t) { t = el('div', { id: 'toast' }); document.body.appendChild(t); }
    t.textContent = msg;
    t.className = 'show' + (bad ? ' bad' : '');
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.className = ''; }, 3500);
  }

  function store(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
    } catch (e) { return null; }
  }

  // Pichhla data phone me yaad rakhna – page turant khule, naya data peeche se aaye
  function memo(k, v) {
    try {
      if (v === undefined) { var s = localStorage.getItem('fkc_' + k); return s ? JSON.parse(s) : null; }
      if (v === null) localStorage.removeItem('fkc_' + k); else localStorage.setItem('fkc_' + k, JSON.stringify(v));
    } catch (e) { return null; }
  }
  function memoClear() { try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('fkc_') === 0) localStorage.removeItem(k); }); } catch (e) {} }

  function safeHttps(u) { return /^https:\/\//.test(String(u || '')) ? u : ''; }

  function isoDate(addDays) {
    var d = new Date(); d.setDate(d.getDate() + (addDays || 0));
    var m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  // Staff navigation bar (Workshop / Enquiries / Dashboard / Admin)
  function nav(active) {
    var items = [['karigar.html', '🛠️ Workshop', 'workshop'], ['enquiry.html', '📞 Enquiries', 'enquiry'],
      ['dashboard.html', '📊 Dashboard', 'dashboard'], ['admin.html', '⚙️ Admin', 'admin']];
    var n = el('nav', { class: 'snav' }, items.map(function (it) {
      return el('a', { href: it[0], class: it[2] === active ? 'on' : '', text: it[1] });
    }).concat([el('span', { class: 'who', id: 'fkWho' })]));
    document.body.insertBefore(n, document.body.firstChild);
    setWho(store('fk_user'));
  }
  function setWho(u) {
    var w = document.getElementById('fkWho');
    if (u) store('fk_user', u);
    if (w) w.textContent = u ? '👤 ' + u : '';
  }

  // Auto-update: naya version GitHub par aaya ho to page khud ek baar reload ho jaye
  (function () {
    try {
      var m = document.querySelector('meta[name="fk-build"]');
      var mine = m ? m.content : '';
      fetch('version.json?x=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (v) {
        var latest = String(v.build);
        if (!mine || latest === mine) return;
        var k = 'fk_reload_' + latest;
        if (sessionStorage.getItem(k)) return; // ek hi baar
        sessionStorage.setItem(k, '1');
        location.reload();
      }).catch(function () {});
    } catch (e) {}
  })();

  window.FK = { cfg: cfg, api: api, apiReady: apiReady, el: el, toast: toast, store: store, safeHttps: safeHttps, isoDate: isoDate, nav: nav, setWho: setWho, memo: memo, memoClear: memoClear };
})();
