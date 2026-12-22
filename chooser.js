/* Pehla screen: 1. bolkar  2. type karke */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var body = document.body;
  function mode(m) {
    body.classList.remove('m-choose', 'm-voice', 'm-type', 'm-voice-done');
    body.classList.add('m-' + m);
    $('chBack').classList.toggle('hidden', m === 'choose');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  // language (voice card ke andar wale toggle ko hi chalate hain)
  $('chLang').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    this.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
    var t = document.querySelector('#vcLang button[data-lang="' + b.dataset.lang + '"]'); if (t) t.click();
  });
  $('chVoice').addEventListener('click', function () {
    $('chNote').classList.add('hidden');
    mode('voice');
    $('vcStart').click(); // seedha shuru – isi tap se mic/awaaz ki permission
  });
  $('chType').addEventListener('click', function () { mode('type'); setTimeout(function () { try { $('name').focus({ preventScroll: true }); } catch (e) {} }, 400); });
  $('chBack').addEventListener('click', function () {
    var stop = $('vcStop'); if (body.classList.contains('m-voice') && !$('vcRun').classList.contains('hidden')) stop.click();
    mode('choose');
  });
  // Quantity − / +
  $('qtyMinus').addEventListener('click', function () { $('qty').value = Math.max(1, (parseInt($('qty').value, 10) || 1) - 1); });
  $('qtyPlus').addEventListener('click', function () { $('qty').value = Math.min(999, (parseInt($('qty').value, 10) || 1) + 1); });
  // Address sirf courier par
  var dg = document.querySelector('.chips[data-field="delivery"]');
  function addr() {
    var on = dg.querySelector('.chip.on');
    $('addrBox').classList.toggle('hidden', !(on && /Courier/.test(on.textContent)));
  }
  new MutationObserver(addr).observe(dg, { subtree: true, attributes: true, attributeFilter: ['class'] });
  addr();

  document.addEventListener('fk:voice-done', function () { if (!body.classList.contains('m-choose')) mode('voice-done'); });
  document.addEventListener('fk:voice-exit', function () {
    mode('choose');
    $('chNote').textContent = '🔇 आवाज़ नहीं आई। आप दोबारा 🎤 दबाएँ, या 2 नंबर से फ़ॉर्म में टाइप करके ऑर्डर दें।';
    $('chNote').classList.remove('hidden');
  });
})();
