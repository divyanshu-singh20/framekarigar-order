/* Frame Karigar – bolkar form bharna: bole gaye jawab se field nikalna (Hindi + English) */
(function (root) {
  'use strict';

  var DEV_DIGITS = { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9' };
  var WORDS = {
    zero: 0, shunya: 0, shoonya: 0, 'शून्य': 0, 'जीरो': 0, 'ज़ीरो': 0,
    one: 1, ek: 1, 'एक': 1, two: 2, do: 2, 'दो': 2, three: 3, teen: 3, tin: 3, 'तीन': 3,
    four: 4, char: 4, chaar: 4, 'चार': 4, five: 5, panch: 5, paanch: 5, 'पांच': 5, 'पाँच': 5,
    six: 6, chhe: 6, che: 6, chah: 6, 'छह': 6, 'छः': 6, 'छे': 6, seven: 7, saat: 7, sat: 7, 'सात': 7,
    eight: 8, aath: 8, ath: 8, 'आठ': 8, nine: 9, nau: 9, 'नौ': 9,
    ten: 10, das: 10, 'दस': 10, eleven: 11, gyarah: 11, 'ग्यारह': 11, twelve: 12, barah: 12, 'बारह': 12,
    thirteen: 13, terah: 13, 'तेरह': 13, fourteen: 14, chaudah: 14, 'चौदह': 14, fifteen: 15, pandrah: 15, 'पंद्रह': 15,
    sixteen: 16, solah: 16, 'सोलह': 16, seventeen: 17, satrah: 17, 'सत्रह': 17, eighteen: 18, atharah: 18, 'अठारह': 18,
    nineteen: 19, unnis: 19, 'उन्नीस': 19, twenty: 20, bees: 20, bis: 20, 'बीस': 20, 'चौबीस': 24, twentyfour: 24,
    thirty: 30, tees: 30, 'तीस': 30, 'छत्तीस': 36, 'चालीस': 40, forty: 40
  };
  var SKIP = /(pata nahi|pata nahin|nahi pata|nahin pata|maloom nahi|malum nahi|skip|aage|next|don'?t know|no idea|पता नहीं|नहीं पता|मालूम नहीं|आगे|स्किप|कुछ नहीं|kuch nahi|nothing|bas\b|बस)/i;

  function norm(t) {
    t = String(t || '').replace(/[०-९]/g, function (d) { return DEV_DIGITS[d]; });
    return t.replace(/\s+/g, ' ').trim();
  }
  function isSkip(t) { t = norm(t); return !t || (SKIP.test(t) && t.length < 30); }

  // "नौ आठ डबल सात ..." / "98765 43210" -> "9876543210"
  function digitsFrom(t) {
    t = norm(t).toLowerCase().replace(/[,.\-–]/g, ' ');
    var out = '', rep = 1;
    t.split(/\s+/).forEach(function (w) {
      if (!w) return;
      if (/^(double|dabal|डबल)$/.test(w)) { rep = 2; return; }
      if (/^(triple|tripal|ट्रिपल)$/.test(w)) { rep = 3; return; }
      var d = null;
      if (/^\d+$/.test(w)) d = w;
      else if (WORDS.hasOwnProperty(w) && WORDS[w] < 10) d = String(WORDS[w]);
      else if (/\d/.test(w)) d = w.replace(/\D/g, '');
      if (d !== null) {
        out += rep > 1 && d.length === 1 ? new Array(rep + 1).join(d) : d;
        rep = 1;
      }
    });
    return out;
  }

  function phone(t) {
    var d = digitsFrom(t);
    if (d.length > 10) d = d.replace(/^(\+?91|0)(?=\d{10}$)/, '');
    if (d.length > 10) { var m = d.match(/[6-9]\d{9}/); if (m) d = m[0]; }
    return /^[6-9]\d{9}$/.test(d) ? d : '';
  }

  // Sirf naam nikalo: "ji mera naam Ravi Kumar hai" → "Ravi Kumar"
  var NAME_FILLER = /^(ji|jee|haan|haa|ha|han|hello|helo|hi|namaste|namaskar|sir|madam|ok|okay|achha|accha|to|so|well|नमस्ते|नमस्कार|हां|हाँ|हा|जी|हेलो|सर|मैडम|ओके|अच्छा|तो)$/i;
  var NAME_DROP = /^(mera|meraa|meri|mere|my|मेरा|मेरी|मेरे|naam|nam|name|नाम|is|hai|he|h|hoon|hun|hu|है|हैं|हूं|हूँ|हु|main|mai|mein|me|मैं|में|i|am|i'm|im|this|myself|ji|jee|जी|aapka|apka|आपका|bol|raha|rahi|rha|rhi|बोल|रहा|रही|se|से|ka|का|ki|की|kya|क्या|sir|सर|madam|मैडम|bhai|भाई|ok|okay)$/i;
  function name(t) {
    t = norm(t).replace(/[.,!?।:;"'“”‘’()\-]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t || isSkip(t) || /\d{3,}/.test(t)) return '';
    var w = t.split(' ');
    while (w.length && NAME_FILLER.test(w[0])) w.shift();
    // "mera naam X hai" / "my name is X" / "main X hoon" – beech ka naam bachao
    w = w.filter(function (x) { return !NAME_DROP.test(x); });
    if (!w.length) return '';
    w = w.slice(0, 3);
    return w.map(function (x) { return /^[a-z]/.test(x) ? x.charAt(0).toUpperCase() + x.slice(1) : x; }).join(' ');
  }

  var ITEMS = [
    ['Certificate', /(certificate|sertificate|सर्टिफिकेट|प्रमाण|degree|डिग्री|marksheet|मार्कशीट)/i],
    ['Painting / Canvas', /(painting|paint|canvas|कैनवास|पेंटिंग|चित्र|tasveer|तस्वीर बनाई|art|आर्ट)/i],
    ['Poster', /(poster|पोस्टर)/i],
    ['Jersey / Shadow box', /(jersey|जर्सी|shadow|शैडो|t-shirt|टी शर्ट|medal|मेडल)/i],
    ['Mirror', /(mirror|मिरर|aaina|aina|आईना|शीशा|sheesha)/i],
    ['Photo', /(photo|foto|फोटो|फ़ोटो|picture|pic|तस्वीर|tasveer|selfie|सेल्फी)/i]
  ];
  function item(t) {
    t = norm(t);
    for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i][1].test(t)) return ITEMS[i][0];
    return isSkip(t) ? '' : 'Other';
  }

  function num(w) {
    w = String(w).toLowerCase();
    if (/^\d+(\.\d+)?$/.test(w)) return parseFloat(w);
    return WORDS.hasOwnProperty(w) ? WORDS[w] : null;
  }

  function size(t) {
    t = norm(t);
    if (/\b(a\s?4|ए\s?4|ए फोर|a four)\b/i.test(t) || /ए4|a4/i.test(t)) return 'A4 (8.3 x 11.7)';
    if (/\b(a\s?3|ए\s?3|ए थ्री)\b/i.test(t) || /ए3|a3/i.test(t)) return 'A3 (11.7 x 16.5)';
    var w = t.toLowerCase().replace(/[×*]/g, ' x ').replace(/(\d)\s*x\s*(\d)/g, '$1 x $2')
      .replace(/\b(by|bye|buy|into|cross|बाय|बाई|गुणा|गुणे|इनटू|क्रॉस)\b/g, ' x ').replace(/(बाय|बाई|इनटू)/g, ' x ');
    var parts = w.split(/\s+/), nums = [];
    for (var i = 0; i < parts.length; i++) {
      var n = num(parts[i]);
      if (n !== null) nums.push({ n: n, i: i });
    }
    for (var j = 0; j + 1 < nums.length; j++) {
      var between = parts.slice(nums[j].i + 1, nums[j + 1].i).join(' ');
      if (/x/.test(between) || between === '') return nums[j].n + 'x' + nums[j + 1].n + (/(cm|सेंटीमीटर|centimet)/i.test(t) ? ' cm' : '');
    }
    return '';
  }

  var FRAMES = [
    ['Golden', /(golden|gold|गोल्डन|गोल्ड|सुनहरा|sunehra|sunahra)/i],
    ['Black', /(black|kala|kaala|काला|काले|ब्लैक)/i],
    ['White', /(white|safed|sufed|सफेद|सफ़ेद|व्हाइट)/i],
    ['Wooden', /(wood|wooden|lakdi|lakdi|लकड़ी|लकड़ी|लकडी|वुडन|brown|bhura|भूरा|ब्राउन)/i],
    ['Silver', /(silver|चांदी|चाँदी|सिल्वर)/i]
  ];
  function frame(t) {
    t = norm(t);
    for (var i = 0; i < FRAMES.length; i++) if (FRAMES[i][1].test(t)) return FRAMES[i][0];
    if (isSkip(t) || /(suggest|aap batao|aap bataiye|आप बताइए|आप बताओ|कोई भी|koi bhi|aapki marzi|आपकी मर्जी)/i.test(t)) return 'Suggest for me';
    return '';
  }

  function qty(t) {
    t = norm(t).toLowerCase();
    var m = t.match(/\d+/);
    if (m) { var n = parseInt(m[0], 10); return n > 0 && n < 1000 ? n : 1; }
    var ws = t.split(/\s+/);
    for (var i = 0; i < ws.length; i++) { var v = WORDS[ws[i]]; if (v) return v; }
    return 1;
  }

  function delivery(t) {
    t = norm(t);
    if (/(courier|curier|कूरियर|कोरियर|deliver|डिलीवरी|ghar|घर|bhej|भेज|send|post|पोस्ट|home)/i.test(t)) return 'Courier / Delivery';
    if (/(dukan|dukaan|दुकान|shop|शॉप|pickup|pick up|पिकअप|khud|खुद|aakar|आकर|le jaa|ले जा|लेंगे|lenge|आ जाएंगे|aa jayenge)/i.test(t)) return 'Pickup from shop';
    return '';
  }

  function free(t) { t = norm(t); return isSkip(t) ? '' : t; }

  var api = { norm: norm, isSkip: isSkip, digitsFrom: digitsFrom, phone: phone, name: name, item: item,
    size: size, frame: frame, qty: qty, delivery: delivery, free: free };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FKParse = api;
})(this);
