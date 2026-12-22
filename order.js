(function () {
  var $ = function (id) { return document.getElementById(id); };
  var el = FK.el, toast = FK.toast;
  if (FK.cfg.TAGLINE) $('tagline').textContent = FK.cfg.TAGLINE;

  var MAX_PHOTOS = 6, MAX_CLIPS = 5, MAX_CLIP_SEC = 180;
  var photos = [];   // {blob, url}
  var clips = [];    // {blob, url, mime}
  var chips = {};    // field -> value

  // ---------------- Chips ----------------
  document.querySelectorAll('.chips').forEach(function (group) {
    var field = group.dataset.field;
    var on = group.querySelector('.chip.on');
    if (on) chips[field] = on.textContent.trim();
    group.addEventListener('click', function (e) {
      var c = e.target.closest('.chip'); if (!c) return;
      var was = c.classList.contains('on');
      group.querySelectorAll('.chip').forEach(function (x) { x.classList.remove('on'); });
      if (!was || field === 'delivery') { c.classList.add('on'); chips[field] = c.textContent.trim(); }
      else chips[field] = '';
      if (field === 'sizeChip' && chips[field]) $('size').value = chips[field] === 'A4' ? 'A4 (8.3 x 11.7)' : chips[field];
    });
  });

  // ---------------- Photos ----------------
  $('drop').addEventListener('click', function () { $('photoInput').click(); });
  $('drop').addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') $('photoInput').click(); });
  $('photoInput').addEventListener('change', async function (e) {
    var files = Array.from(e.target.files || []);
    e.target.value = '';
    for (var i = 0; i < files.length; i++) {
      if (photos.length >= MAX_PHOTOS) { toast('Up to ' + MAX_PHOTOS + ' photos allowed'); break; }
      if (!/^image\//.test(files[i].type) && !/\.(jpe?g|png|heic|heif|webp)$/i.test(files[i].name)) continue;
      try {
        var blob = await compress(files[i]);
        photos.push({ blob: blob, url: URL.createObjectURL(blob) });
      } catch (err) {
        // If the browser can't read it (e.g. HEIC), send the original
        photos.push({ blob: files[i], url: '' });
      }
    }
    renderThumbs();
  });

  function renderThumbs() {
    var box = $('thumbs'); box.innerHTML = '';
    photos.forEach(function (p, i) {
      var img = p.url ? el('img', { src: p.url, alt: 'Photo ' + (i + 1) }) :
        el('div', { style: 'display:flex;height:100%;align-items:center;justify-content:center;font-size:13px;padding:6px;text-align:center', text: '📄 Photo ' + (i + 1) });
      box.appendChild(el('div', { class: 'thumb' }, [img,
        el('button', { type: 'button', 'aria-label': 'Remove', text: '×', onclick: function () {
          if (p.url) URL.revokeObjectURL(p.url); photos.splice(i, 1); renderThumbs();
        } })]));
    });
  }

  function compress(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () {
        URL.revokeObjectURL(url);
        var max = 2000, w = img.naturalWidth, h = img.naturalHeight;
        var s = Math.min(1, max / Math.max(w, h));
        var c = document.createElement('canvas');
        c.width = Math.round(w * s); c.height = Math.round(h * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(function (b) { b ? resolve(b) : reject(new Error('compress')); }, 'image/jpeg', 0.88);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('read')); };
      img.src = url;
    });
  }

  // ---------------- Mic: voice record + speech-to-text ----------------
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var lang = 'hi-IN';
  var recording = false, mediaRec = null, stream = null, chunks = [], recog = null;
  var baseText = '', finalText = '', srFailed = false, clipTimer = null, secTimer = null, secs = 0;

  $('langToggle').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    lang = b.dataset.lang;
    this.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
    if (recording && recog) { try { recog.stop(); } catch (er) {} } // restarts with the new language in onend
  });

  $('micBtn').addEventListener('click', function () { recording ? stopMic() : startMic(); });

  function notice(msg) { var n = $('micNotice'); n.textContent = msg; n.classList.toggle('hidden', !msg); }

  async function startMic() {
    notice('');
    if (clips.length >= MAX_CLIPS) { toast('Up to ' + MAX_CLIPS + ' voice notes allowed'); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      if (SR) { startRecognitionOnly(); return; }
      notice('This browser does not support the mic. Please open the link in Chrome, or type your message.');
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (err) {
      notice('Microphone permission was not given. Tap the 🔒 icon in your browser, set Microphone to "Allow", then tap the mic again.');
      return;
    }
    var mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(function (m) {
      return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m);
    }) || '';
    chunks = [];
    var recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    var myChunks = chunks, myStream = stream;
    mediaRec = recorder;
    recorder.ondataavailable = function (e) { if (e.data && e.data.size) myChunks.push(e.data); };
    recorder.onstop = function () {
      var type = recorder.mimeType || mime || 'audio/webm';
      var blob = new Blob(myChunks, { type: type });
      if (blob.size > 1500) {
        clips.push({ blob: blob, url: URL.createObjectURL(blob), mime: type });
        renderClips();
      }
      myStream.getTracks().forEach(function (t) { t.stop(); });
      if (stream === myStream) stream = null;
    };
    recorder.start(1000);
    recording = true; setMicUI(true);
    if (/Android/i.test(navigator.userAgent)) {
      // Android Chrome ek saath record + likhna nahi karne deta – yahan sirf awaaz save hogi
      notice('🔴 Your voice is being recorded and will be sent with the order. (To fill the form by speaking, use "Order by voice" at the top.)');
    } else startRecognition();
    clipTimer = setTimeout(function () { if (recording) { stopMic(); toast('3 minutes reached – your voice note is saved'); } }, MAX_CLIP_SEC * 1000);
  }

  function startRecognitionOnly() {
    // No MediaRecorder: only text, voice is not saved
    recording = true; setMicUI(true);
    notice('On this phone/browser only text will be typed; your voice will not be saved.');
    startRecognition();
  }

  function startRecognition() {
    srFailed = false;
    if (!SR) {
      notice('Your voice is being recorded ✅ (this browser cannot type it automatically – you can also type below)');
      return;
    }
    baseText = $('desc').value.trim();
    finalText = '';
    recog = new SR();
    recog.lang = lang;
    recog.continuous = true;
    recog.interimResults = true;
    recog.onresult = function (e) {
      var interim = '';
      for (var i = e.resultIndex; i < e.results.length; i++) {
        var t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += t.trim() + ' ';
        else interim += t;
      }
      $('desc').value = (baseText ? baseText + '\n' : '') + finalText + interim;
    };
    recog.onerror = function (e) {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      srFailed = true;
      if (mediaRec && recording) {
        notice('Your voice is being recorded ✅ but it could not be typed automatically – you can type it below if you like.');
      } else if (e.error === 'not-allowed') {
        notice('Microphone permission was not given. Please allow the microphone in your browser settings.');
      }
    };
    recog.onend = function () {
      // Chrome stops after silence – restart while still recording
      if (recording && !srFailed) {
        baseText = $('desc').value.trim(); finalText = '';
        try { recog.lang = lang; recog.start(); } catch (er) {}
      } else if (!mediaRec && recording) { recording = false; setMicUI(false); }
    };
    try { recog.start(); } catch (err) { srFailed = true; }
  }

  function stopMic() {
    recording = false;
    clearTimeout(clipTimer);
    if (recog) { try { recog.stop(); } catch (e) {} recog = null; }
    if (mediaRec && mediaRec.state !== 'inactive') mediaRec.stop();
    mediaRec = null;
    setMicUI(false);
  }

  function setMicUI(on) {
    $('micBtn').classList.toggle('rec', on);
    $('micBtn').textContent = on ? '⏹' : '🎤';
    $('micBtn').setAttribute('aria-label', on ? 'Stop' : 'Start speaking');
    clearInterval(secTimer);
    if (on) {
      secs = 0;
      $('micTitle').textContent = 'Listening… 0:00';
      $('micSub').textContent = 'Tap ⏹ when you are done';
      secTimer = setInterval(function () {
        secs++;
        $('micTitle').textContent = 'Listening… ' + Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
      }, 1000);
    } else {
      $('micTitle').textContent = clips.length ? 'Voice note saved ✓ – tap to add more' : 'Add a voice note';
      $('micSub').textContent = 'Tap the mic and speak';
    }
  }

  function renderClips() {
    var box = $('clips'); box.innerHTML = '';
    clips.forEach(function (c, i) {
      box.appendChild(el('div', { class: 'clip' }, [
        el('span', { text: '🔊 ' + (i + 1) }),
        el('audio', { controls: '', src: c.url, preload: 'metadata' }),
        el('button', { type: 'button', 'aria-label': 'Remove voice note', text: '🗑️', onclick: function () {
          URL.revokeObjectURL(c.url); clips.splice(i, 1); renderClips(); setMicUI(false);
        } })
      ]));
    });
    setMicUI(recording);
  }

  // ---------------- Helpers for the voice wizard (voicefill.js) ----------------
  function setChip(field, value) {
    var group = document.querySelector('.chips[data-field="' + field + '"]');
    if (!group) return;
    var hit = null;
    group.querySelectorAll('.chip').forEach(function (c) {
      var on = !!value && c.textContent.trim() === value;
      c.classList.toggle('on', on);
      if (on) hit = c;
    });
    chips[field] = hit ? value : (field === 'delivery' ? chips[field] : '');
  }
  window.FKForm = {
    setChip: setChip,
    addClip: function (blob, mime) {
      if (!blob || blob.size < 1500) return;
      clips.push({ blob: blob, url: URL.createObjectURL(blob), mime: mime || blob.type || 'audio/webm' });
      renderClips();
    },
    photoCount: function () { return photos.length; },
    openPhotos: function () { $('photoInput').click(); },
    submit: function () { submit(); },
    stopMic: function () { if (recording) stopMic(); }
  };

  // ---------------- Submit ----------------
  function b64(blob) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(String(r.result).split(',')[1]); };
      r.onerror = rej;
      r.readAsDataURL(blob);
    });
  }

  function progress(pct, text) {
    $('ovBar').style.width = pct + '%';
    if (text) $('ovText').textContent = text;
  }

  $('submitBtn').addEventListener('click', submit);
  $('orderForm').addEventListener('submit', function (e) { e.preventDefault(); submit(); });

  async function submit() {
    if (recording) stopMic();
    var name = $('name').value.trim();
    var phone = $('phone').value.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
    var desc = $('desc').value.trim();
    if (!name) { toast('Please enter your name', true); $('name').focus(); $('name').scrollIntoView({ block: 'center' }); return; }
    if (phone.length !== 10) { toast('Please enter a valid 10-digit mobile number', true); $('phone').focus(); $('phone').scrollIntoView({ block: 'center' }); return; }
    if (!photos.length && !desc && !clips.length && !chips.item) {
      toast('Please choose what you want framed', true);
      document.querySelector('.chips[data-field="item"]').scrollIntoView({ behavior: 'smooth', block: 'center' }); return;
    }
    if (chips.delivery === 'Courier / Delivery' && !$('address').value.trim()) { toast('Please enter your delivery address', true); $('address').focus(); $('address').scrollIntoView({ block: 'center' }); return; }
    if (!desc && !photos.length && !clips.length) { // sirf chips chune – unhi se note bana do
      desc = [chips.item, $('size').value.trim(), chips.frameChip, ($('qty').value || '1') + ' pcs'].filter(Boolean).join(' · ');
    }

    // give the last voice clip a moment to save after stopMic
    await new Promise(function (r) { setTimeout(r, 400); });

    $('submitBtn').disabled = true;
    $('overlay').classList.add('show');
    progress(8, 'Preparing photos…');
    try {
      var p = [];
      for (var i = 0; i < photos.length; i++) {
        p.push({ mime: photos[i].blob.type || 'image/jpeg', b64: await b64(photos[i].blob) });
        progress(8 + Math.round(30 * (i + 1) / photos.length));
      }
      var v = [];
      for (var j = 0; j < clips.length; j++) v.push({ mime: clips[j].mime, b64: await b64(clips[j].blob) });
      progress(45, 'Sending your order…');
      var slow = setInterval(function () {
        var w = parseFloat($('ovBar').style.width) || 45; if (w < 92) progress(w + 3);
      }, 700);
      var res;
      try {
        res = await FK.api({
          action: 'order',
          data: {
            name: name, phone: phone, description: desc, item: chips.item || '',
            size: $('size').value.trim(), frame: chips.frameChip || '', qty: $('qty').value || '1',
            neededBy: $('neededBy').value, delivery: chips.delivery || '', address: $('address').value.trim()
          },
          photos: p, voices: v
        }, 180000);
      } finally { clearInterval(slow); }
      progress(100, 'Done!');
      showDone(res);
    } catch (err) {
      toast(err.message || 'Order could not be sent, please try again', true);
    } finally {
      $('overlay').classList.remove('show');
      $('submitBtn').disabled = false;
    }
  }

  function showDone(res) {
    $('formView').classList.add('hidden');
    $('submitBar').classList.add('hidden');
    $('doneView').classList.remove('hidden');
    $('doneId').textContent = res.orderId;
    var wa = FK.safeHttps(res.shopWa);
    if (wa) { $('waBtn').href = wa; $('waBtn').classList.remove('hidden'); }
    window.scrollTo(0, 0);
  }

  $('againBtn').addEventListener('click', function () { location.reload(); });
})();
