/* Frame Karigar – "Bolkar order dein": phone sawaal puchhta hai, customer bolta hai, form khud bharta hai, poori awaaz save hoti hai */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var P = window.FKParse, F = window.FKForm, el = FK.el, toast = FK.toast;
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var synth = window.speechSynthesis;
  var lang = 'hi-IN';

  var Q = [
    { key: 'name', label: 'Name', hi: 'आपका नाम क्या है?', en: 'What is your name?', parse: P.name, need: true,
      retryHi: 'माफ़ कीजिए, नाम समझ नहीं आया। एक बार फिर अपना नाम बोलिए।', retryEn: 'Sorry, I did not get your name. Please say it again.' },
    { key: 'phone', label: 'Mobile', hi: 'अपना मोबाइल नंबर बोलिए।', en: 'Please say your 10-digit mobile or WhatsApp number, slowly.', parse: P.phone, need: true, wait: 2500,
      retryHi: 'नंबर पूरा नहीं आया। दस अंक का नंबर एक बार फिर धीरे धीरे बोलिए।', retryEn: 'I did not get all 10 digits. Please say the number again, slowly.' },
    { key: 'item', label: 'Item', hi: 'किस चीज़ का फ्रेम चाहिए? फोटो, सर्टिफिकेट या पेंटिंग?', en: 'What do you want framed? For example a photo, certificate, painting or poster.', parse: P.item },
    { key: 'size', label: 'Size', hi: 'साइज़ बोलिए, जैसे बारह बाय अठारह।', en: 'Tell me the size, like 12 by 18, or A4. If you don\'t know, say I don\'t know.', parse: P.size, keepRaw: true },
    { key: 'frame', label: 'Frame', hi: 'फ्रेम का रंग कौन सा चाहिए?', en: 'Which frame colour? Black, white, golden, wooden or silver?', parse: P.frame, keepRaw: true },
    { key: 'qty', label: 'Qty', hi: 'कितने फ्रेम चाहिए?', en: 'How many frames do you need?', parse: P.qty },
    { key: 'delivery', label: 'Delivery', hi: 'दुकान से लेंगे, या कूरियर से भेजें?', en: 'Will you pick it up from the shop, or should we send it by courier?', parse: P.delivery },
    { key: 'address', label: 'Address', hi: 'अपना पूरा पता बोलिए।', en: 'Please say your full address, with city and pincode.', parse: P.free, free: true, wait: 2200,
      when: function () { return FK._chipDelivery() === 'Courier / Delivery'; } },
    { key: 'voice', label: 'Voice note', voice: true, hi: 'अब अपनी आवाज़ में और कुछ बताइए। ये रिकॉर्ड होकर दुकान तक जाएगा।', en: 'Now tell us anything else in your own voice. It will be recorded and sent to the shop.' }
  ];
  var END_HI = 'धन्यवाद! आपका फॉर्म भर गया है। अब फोटो वाला बटन दबाकर फोटो डालिए, फिर नीचे ऑर्डर भेजिए बटन दबाइए।';
  var END_EN = 'Thank you! Your form is filled. Now add your photo, then tap Place order.';

  FK._chipDelivery = function () { var c = document.querySelector('.chips[data-field="delivery"] .chip.on'); return c ? c.textContent.trim() : ''; };

  var SILENT_MS = 2000;   // beep ke baad 2 sec tak kuch na bole to dobara puchho
  var MAX_ASKS = 2;       // har sawaal zyada se zyada 2 baar
  var running = false, stopFlag = false, skipFlag = false, repeatFlag = false, silentExit = false;
  var stream = null, rec = null, recChunks = [], recMime = '';
  var curRecog = null;

  var IS_ANDROID = /Android/i.test(navigator.userAgent);
  var actx = null;
  function beep() { // chhoti "ting" – ab bolna hai
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      var o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = 880; g.gain.value = 0.08;
      o.connect(g); g.connect(actx.destination);
      o.start(); o.stop(actx.currentTime + 0.12);
    } catch (e) {}
  }

  // ---------- speaking ----------
  function pickVoice() {
    if (!synth) return null;
    var vs = synth.getVoices() || [];
    var want = lang.toLowerCase();
    return vs.find(function (v) { return v.lang && v.lang.toLowerCase().replace('_', '-') === want; }) ||
      vs.find(function (v) { return v.lang && v.lang.toLowerCase().indexOf(want.slice(0, 2)) === 0; }) || null;
  }
  if (synth && synth.onvoiceschanged !== undefined) synth.onvoiceschanged = function () {};

  function speak(text) {
    return new Promise(function (resolve) {
      if (!synth || !window.SpeechSynthesisUtterance) return resolve();
      try { synth.cancel(); } catch (e) {}
      var u = new SpeechSynthesisUtterance(text);
      u.lang = lang; u.rate = lang === 'hi-IN' ? 1.05 : 1.1;
      var v = pickVoice(); if (v) u.voice = v;
      var done = false;
      var fin = function () { if (!done) { done = true; clearTimeout(t); setTimeout(resolve, 60); } };
      var t = setTimeout(fin, 700 + text.length * (lang === 'hi-IN' ? 68 : 55)); // kuch phones par onend nahi aata
      u.onend = fin; u.onerror = fin;
      synth.speak(u);
    });
  }

  // ---------- listening (one answer) ----------
  function listen(waitMs, accept) {
    return new Promise(function (resolve) {
      if (!SR) return resolve('');
      var r = new SR();
      curRecog = r;
      r.lang = lang; r.continuous = !IS_ANDROID; r.interimResults = true; r.maxAlternatives = 1; // Android par continuous me gadbad hoti hai
      var finalT = '', interim = '', last = Date.now(), heard = false, ended = false, start = Date.now(), beeped = false, stopping = false, audioOn = false;
      var quiet = waitMs || 1300;
      setLive('⏳ ' + (lang === 'hi-IN' ? 'माइक चालू हो रहा है…' : 'Starting mic…'), false);
      r.onaudiostart = function () {
        last = Date.now(); audioOn = true;
        setLive('🎙️ ' + (lang === 'hi-IN' ? 'अब बोलिए…' : 'Speak now…'), true);
        if (!beeped) { beeped = true; beep(); }
      };
      r.onresult = function (e) {
        interim = '';
        for (var i = e.resultIndex; i < e.results.length; i++) {
          var tx = e.results[i][0].transcript;
          if (e.results[i].isFinal) finalT += tx.trim() + ' '; else interim += tx;
        }
        heard = true; last = Date.now();
        // jawab samajh aa gaya → turant aage (2 sec rukne ki zarurat nahi)
        if (accept && finalT.trim() && accept(finalT.trim())) { setLive('✓ “' + finalT.trim() + '”', true); finish(); return; }
        if (!beeped) beeped = true;
        setLive('“' + (finalT + interim).trim() + '”', true);
      };
      r.onerror = function (e) { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { micBlocked(); finish(); } };
      r.onend = function () {
        // Phone par har ruk ke baad band ho jata hai – jawab poora na ho to turant dobara suno
        if (!ended && !stopping && !stopFlag && !skipFlag && !repeatFlag && Date.now() - start < 20000 && (!heard || Date.now() - last < quiet)) {
          try { r.start(); return; } catch (er) {}
        }
        finish();
      };
      var tick = setInterval(function () {
        var idle = Date.now() - last;
        if (stopFlag || skipFlag || repeatFlag || (heard && idle > quiet) || (!heard && audioOn && idle > SILENT_MS) || (!heard && !audioOn && idle > 5000) || Date.now() - start > 30000) {
          stopping = true; // humne band kiya – dobara mat chalao
          try { r.stop(); } catch (e) {}
          setTimeout(finish, 900);
        }
      }, 250);
      function finish() {
        if (ended) return; ended = true; clearInterval(tick);
        try { r.abort(); } catch (e) {}
        curRecog = null;
        setLive('', false);
        resolve((finalT + ' ' + interim).replace(/\s+/g, ' ').trim());
      }
      try { r.start(); } catch (e) { finish(); }
    });
  }

  // ---------- voice note (aakhri step) – bolkar-likhna band hone ke baad hi mic lete hain ----------
  function recordNote() {
    return new Promise(async function (resolve) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) return resolve('unsupported');
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
      catch (e) { micBlocked(); return resolve('blocked'); }
      recMime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(function (m) {
        return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m);
      }) || '';
      var chunks = [], myStream = stream, keep = true;
      rec = new MediaRecorder(stream, recMime ? { mimeType: recMime } : undefined);
      var myRec = rec;
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = function () {
        myStream.getTracks().forEach(function (t) { t.stop(); });
        var type = myRec.mimeType || recMime || 'audio/webm';
        if (keep) F.addClip(new Blob(chunks, { type: type }), type);
        resolve(keep ? 'saved' : 'skipped');
      };
      rec.start(1000);
      beep();
      // awaaz ruki to khud band (3.5 sec chup), ya ⏹ / ✔ se
      var an = null, buf = null, heard = false, lastLoud = Date.now(), t0 = Date.now();
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        var src = actx.createMediaStreamSource(stream); an = actx.createAnalyser(); an.fftSize = 1024;
        src.connect(an); buf = new Float32Array(an.fftSize);
      } catch (e) {}
      var iv = setInterval(function () {
        var secs = Math.round((Date.now() - t0) / 1000);
        var lvl = 0;
        if (an) { an.getFloatTimeDomainData(buf); for (var i = 0; i < buf.length; i++) lvl += buf[i] * buf[i]; lvl = Math.sqrt(lvl / buf.length); }
        if (lvl > 0.025) { heard = true; lastLoud = Date.now(); }
        var bars = '▁▂▃▄▅▆▇'.charAt(Math.min(6, Math.floor(lvl * 60)));
        setLive('🔴 ' + (lang === 'hi-IN' ? 'रिकॉर्ड हो रहा है ' : 'Recording ') + Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0') + '  ' + bars, true);
        var silentLong = an && heard && Date.now() - lastLoud > 3500;
        var nothing = an && !heard && Date.now() - t0 > 12000;
        if (skipFlag) keep = false;
        if (stopFlag || skipFlag || silentLong || nothing || secs >= 120) {
          clearInterval(iv);
          if (nothing) keep = false;
          try { myRec.stop(); } catch (e) { resolve('error'); }
        }
      }, 200);
    });
  }
  function stopRecording() { if (rec && rec.state !== 'inactive') try { rec.stop(); } catch (e) {} rec = null; stream = null; }

  // ---------- filling the form ----------
  var FRAME_CHIPS = ['Black', 'White', 'Golden', 'Wooden', 'Silver', 'Suggest for me'];
  var SIZE_CHIPS = { 'A4 (8.3 x 11.7)': 'A4', '8x10': '8x10', '12x18': '12x18', '16x20': '16x20', '18x24': '18x24', '20x30': '20x30', '24x36': '24x36' };
  function flash(node) { if (!node) return; node.classList.remove('vfilled'); void node.offsetWidth; node.classList.add('vfilled'); }
  function appendDesc(t) { var d = $('desc'); d.value = (d.value.trim() ? d.value.trim() + '\n' : '') + t; flash(d); }

  function apply(q, val, raw) {
    switch (q.key) {
      case 'name': $('name').value = val; flash($('name')); break;
      case 'phone': $('phone').value = val; flash($('phone')); break;
      case 'item': if (val) { F.setChip('item', val); if (val === 'Other' && raw) appendDesc('Item: ' + raw); } break;
      case 'size':
        if (val) { $('size').value = val; F.setChip('sizeChip', SIZE_CHIPS[val] || ''); }
        else if (raw && !P.isSkip(raw)) $('size').value = raw;
        flash($('size')); break;
      case 'frame':
        if (val && FRAME_CHIPS.indexOf(val) > -1) F.setChip('frameChip', val);
        else if (raw && !P.isSkip(raw)) { F.setChip('frameChip', ''); appendDesc('Frame: ' + raw); }
        break;
      case 'qty': $('qty').value = val || 1; flash($('qty')); break;
      case 'delivery': if (val) F.setChip('delivery', val); break;
      case 'address': if (val) { $('address').value = val; flash($('address')); } break;
      case 'desc': if (val) appendDesc(val); break;
    }
  }

  function showVal(q, val, raw) {
    if (q.key === 'size' && !val && raw && !P.isSkip(raw)) return raw;
    if (q.key === 'frame' && !val && raw && !P.isSkip(raw)) return raw;
    return val === '' || val == null ? '—' : String(val);
  }

  // ---------- UI ----------
  function setLive(t, on) { $('vcLive').textContent = t; $('vcLive').classList.toggle('on', !!on); }
  function micBlocked() {
    $('vcNote').textContent = lang === 'hi-IN'
      ? 'माइक की अनुमति नहीं मिली। ब्राउज़र में ऊपर 🔒 दबाकर Microphone को Allow करें, फिर दोबारा शुरू करें।'
      : 'Microphone permission was not given. Tap 🔒 in the address bar, allow Microphone, then start again.';
    $('vcNote').classList.remove('hidden');
    stopFlag = true;
  }
  function addRow(q, text) {
    var li = document.querySelector('#vcList li[data-k="' + q.key + '"]');
    if (!li) {
      li = el('li', { 'data-k': q.key }, [el('span', { class: 'k', text: q.label }), el('b', {}), el('button', { type: 'button', class: 'redo', text: '🔁', title: 'Ask again',
        onclick: function () { if (!running) runQuestions([q], false); } })]);
      $('vcList').appendChild(li);
    }
    li.querySelector('b').textContent = text;
    li.classList.toggle('blank', text === '—');
  }

  async function ask(q) {
    if (q.voice) {
      skipFlag = false;
      var vt = lang === 'hi-IN' ? q.hi : q.en;
      $('vcQ').textContent = vt;
      $('vcSkip').textContent = '⏭ Skip';
      $('vcStop').textContent = '✔ Done';
      await speak(vt);
      if (stopFlag) return;
      var res = await recordNote();
      $('vcStop').textContent = '⏹ Stop';
      addRow(q, res === 'saved' ? '🔊 ' + (lang === 'hi-IN' ? 'आवाज़ सेव हो गई' : 'Saved') : '—');
      stopFlag = false; // ✔ Done = sirf recording khatam
      return;
    }
    var wrong = 0, silent = 0;
    while (true) {
      if (stopFlag) return;
      skipFlag = false; repeatFlag = false;
      var text = silent
        ? (lang === 'hi-IN' ? 'कुछ सुनाई नहीं दिया। ' + q.hi : 'I could not hear you. ' + q.en)
        : wrong ? (lang === 'hi-IN' ? q.retryHi : q.retryEn) : (lang === 'hi-IN' ? q.hi : q.en);
      $('vcQ').textContent = text;
      await speak(text);
      if (stopFlag) return;
      if (skipFlag) { addRow(q, '—'); return; }
      var raw = await listen(q.wait, q.free ? null : function (t) { return P.isSkip(t) || !!q.parse(t); });
      if (stopFlag) return;
      if (repeatFlag) continue;
      if (skipFlag) { addRow(q, '—'); return; }
      if (!raw) { // kuch bola hi nahi → sirf 1 baar aur puchho (kul 2 baar), phir mic band
        silent++;
        if (silent >= MAX_ASKS) { silentExit = true; stopFlag = true; return; }
        continue;
      }
      silent = 0;
      var val = q.parse(raw);
      if (q.need && !val) { wrong++; if (wrong >= MAX_ASKS) { addRow(q, '—'); return; } continue; }
      apply(q, val, raw);
      addRow(q, showVal(q, val, raw));
      return;
    }
  }

  async function runQuestions(list, full) {
    running = true; stopFlag = false; silentExit = false;
    $('vcIntro').classList.add('hidden'); $('vcDone').classList.add('hidden'); $('vcRun').classList.remove('hidden');
    $('vcNote').classList.add('hidden');
    if (!SR) {
      $('vcNote').textContent = lang === 'hi-IN'
        ? 'इस ब्राउज़र में बोलकर लिखना नहीं चलता। आपकी आवाज़ रिकॉर्ड हो रही है – एक साथ सब बोल दीजिए, फिर ⏹ दबाइए। नाम और नंबर नीचे लिख दीजिए।'
        : 'This browser cannot type your speech. Your voice is being recorded – say everything, then tap ⏹. Please type your name and number below.';
      $('vcNote').classList.remove('hidden');
      $('vcQ').textContent = lang === 'hi-IN' ? 'बोलिए: नाम, नंबर, क्या फ्रेम करवाना है, साइज़, रंग…' : 'Say: name, number, what to frame, size, colour…';
      stopFlag = false;
      await recordNote();
      finishRun(false); return;
    }
    for (var i = 0; i < list.length; i++) {
      if (stopFlag) break;
      var q = list[i];
      if (q.when && !q.when()) continue;
      $('vcStep').textContent = (lang === 'hi-IN' ? 'सवाल ' : 'Question ') + (i + 1) + ' / ' + list.length;
      $('vcBar').style.width = Math.round(100 * i / list.length) + '%';
      await ask(q);
    }
    $('vcBar').style.width = '100%';
    finishRun(full && !stopFlag);
  }

  function finishRun(spoken) {
    try { if (curRecog) curRecog.abort(); } catch (e) {}
    try { synth && synth.cancel(); } catch (e) {}
    stopRecording();
    running = false;
    setLive('', false);
    $('vcRun').classList.add('hidden');
    if (silentExit) { // awaaz nahi aayi → wapas normal page
      silentExit = false;
      $('vcIntro').classList.remove('hidden');
      $('vcNote').textContent = lang === 'hi-IN'
        ? '🔇 आवाज़ नहीं आई, इसलिए बोलकर भरना बंद कर दिया। नीचे फ़ॉर्म में लिखकर भरें, या 🎤 दबाकर फिर से बोलें।'
        : '🔇 No voice was heard, so voice ordering stopped. Fill the form below, or tap 🎤 to try again.';
      $('vcNote').classList.remove('hidden');
      speak(lang === 'hi-IN' ? 'आवाज़ नहीं आई। आप फ़ॉर्म में टाइप करके भी ऑर्डर दे सकते हैं।' : 'No voice heard. You can also type your order in the form.');
      document.dispatchEvent(new CustomEvent('fk:voice-exit'));
      return;
    }
    $('vcDone').classList.remove('hidden');
    $('vcPhotoHint').classList.toggle('hidden', F.photoCount() > 0);
    document.dispatchEvent(new CustomEvent('fk:voice-done'));
    if (spoken) speak(lang === 'hi-IN' ? END_HI : END_EN);
  }

  // ---------- buttons ----------
  $('vcLang').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    lang = b.dataset.lang;
    this.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
  });
  $('vcStart').addEventListener('click', function () {
    F.stopMic();
    $('vcList').innerHTML = '';
    if (synth) { try { synth.speak(new SpeechSynthesisUtterance('')); } catch (e) {} } // iPhone par awaaz unlock
    runQuestions(Q, true);
  });
  $('vcAgain').addEventListener('click', function () { $('vcList').innerHTML = ''; runQuestions(Q, true); });
  $('vcSkip').addEventListener('click', function () { skipFlag = true; try { synth && synth.cancel(); } catch (e) {} });
  $('vcRepeat').addEventListener('click', function () { repeatFlag = true; });
  $('vcStop').addEventListener('click', function () { stopFlag = true; try { synth && synth.cancel(); } catch (e) {} });
  $('vcPhoto').addEventListener('click', function () { F.openPhotos(); });
  $('vcSend').addEventListener('click', function () { F.submit(); });
})();
