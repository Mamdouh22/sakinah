/* Sakinah shared prototype store.
   One tiny script every screen loads, so slots, bookings and form rules live in ONE place.
   State is kept in localStorage (per viewer). Fallback: window.name, then memory. */
(function () {
  var KEY = 'sakina.proto.v3';
  var DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  var MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  var NOW = { d: 1, m: 8 * 60 }; // "today": Monday 9 Nov, 08:00 (Africa/Cairo)
  var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  var listeners = [];
  var mem = null;

  function seed() {
    var s = [
      ['s1', 0, 900, 'open'],
      ['s2', 1, 480, 'confirmed', 'b2'], ['s3', 1, 540, 'held', 'b3'],
      ['s4', 2, 480, 'open'], ['s5', 2, 540, 'open'], ['s6', 2, 600, 'held', 'b1'],
      ['s7', 2, 1260, 'open'], ['s8', 2, 1380, 'open'],
      ['s9', 3, 600, 'confirmed', 'b4'], ['s10', 3, 660, 'blocked'], ['s11', 3, 810, 'open'],
      ['s12', 4, 840, 'confirmed', 'b5'],
      ['s13', 7, 540, 'open'], ['s14', 7, 600, 'open'], ['s15', 9, 480, 'open'], ['s16', 9, 840, 'open'],
      ['s17', 10, 660, 'open'], ['s18', 11, 600, 'open'],
      ['s19', 14, 540, 'open'], ['s20', 16, 600, 'open']
    ].map(function (r) { return { id: r[0], d: r[1], s: r[2], dur: 50, st: r[3], bk: r[4] || null, off: null }; });
    s.forEach(function (x) { if (x.id === 's10') x.off = 'o1'; if (x.id === 's15' || x.id === 's16') { x.st = 'blocked'; x.off = 'o2'; } });
    function b(id, code, slot, name, st, email) {
      return { id: id, code: code, slot: slot, name: name, phone: '01012345678', email: email || 'client@example.com',
        type: 'ind', notes: '', st: st, createdAt: 'الأحد 8 نوفمبر · 09:12 م', receipt: 'instapay-receipt.jpg', guest: true };
    }
    return {
      v: 3,
      slots: s,
      weekOff: [5, 6],
      offs: [
        { id: 'o1', d: 3, all: false, s: 660, e: 710, reason: 'التزام آخر' },
        { id: 'o2', d: 9, all: true, s: null, e: null, reason: 'إجازة شخصية' }
      ],
      bookings: [
        b('b1', 'TH-7K3Q9', 's6', 'نورهان حسن', 'review', 'nourhan@example.com'),
        b('b2', 'TH-2M8D4', 's2', 'سلمى خالد', 'confirmed'),
        b('b3', 'TH-5P1X6', 's3', 'رنا عادل', 'review'),
        b('b4', 'TH-9C4B2', 's9', 'ليلى مصطفى', 'confirmed'),
        b('b5', 'TH-3F7R8', 's12', 'دينا سمير', 'confirmed')
      ],
      pro: { role: 'therapist', price: 300 },
      billing: {
        plan: 'payg', rate: 0.15, subPrice: 999,
        sub: { st: 'none', receipt: '', reason: '', requestedAt: '', activeFrom: '' }
      },
      sel: null,
      last: 'b1',
      seq: 100
    };
  }

  function read() {
    var raw = null;
    try { raw = window.localStorage.getItem(KEY); } catch (e) {}
    if (!raw) { try { if (window.name && window.name.indexOf(KEY) === 0) raw = window.name.slice(KEY.length); } catch (e) {} }
    if (!raw && mem) raw = mem;
    if (raw) { try { var o = JSON.parse(raw); if (o && o.v === 3) return o; } catch (e) {} }
    return null;
  }
  function write(st) {
    var raw = JSON.stringify(st);
    mem = raw;
    try { window.localStorage.setItem(KEY, raw); } catch (e) {}
    try { window.name = KEY + raw; } catch (e) {}
  }

  var state = read();
  if (!state) { state = seed(); write(state); }

  function emit() { listeners.slice().forEach(function (f) { try { f(); } catch (e) {} }); }
  function commit() { write(state); emit(); }
  window.addEventListener('storage', function (ev) {
    if (ev.key === KEY) { var n = read(); if (n) { state = n; emit(); } }
  });

  /* ---------- formatting ---------- */
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function hm(m) { return { h: Math.floor(m / 60) % 24, m: m % 60 }; }
  function ampm(h) { return h < 12 ? 'ص' : 'م'; }
  function h12(h) { var x = h % 12; return x === 0 ? 12 : x; }
  function short(m) { var t = hm(m); return h12(t.h) + (t.m ? ':' + two(t.m) : '') + ' ' + ampm(t.h); }
  function long(m) { var t = hm(m); return two(h12(t.h)) + ':' + two(t.m) + ' ' + ampm(t.h); }
  function range(s, dur) { return long(s) + ' – ' + long(s + dur); }
  function rangeLtr(s, dur) {
    var a = hm(s), e = hm(s + dur);
    return h12(a.h) + ':' + two(a.m) + ' – ' + h12(e.h) + ':' + two(e.m);
  }
  function dayName(d) { return DAYS[((d % 7) + 7) % 7]; }
  function dt(d) { return new Date(Date.UTC(2026, 10, 8 + d)); } // d = 0 is Sunday 8 November 2026
  function dateNum(d) { return dt(d).getUTCDate(); }
  function monthName(d) { return MONTHS[dt(d).getUTCMonth()]; }
  function dayLong(d) { return dayName(d) + ' ' + dateNum(d) + ' ' + monthName(d); }
  function weekLabel(wk, n) { var a = wk * 7, b = wk * 7 + (n || 7) - 1; return dateNum(a) + (monthName(a) !== monthName(b) ? ' ' + monthName(a) : '') + ' – ' + dateNum(b) + ' ' + monthName(b); }

  /* ---------- queries ---------- */
  function slot(id) { for (var i = 0; i < state.slots.length; i++) if (state.slots[i].id === id) return state.slots[i]; return null; }
  function booking(id) { for (var i = 0; i < state.bookings.length; i++) if (state.bookings[i].id === id) return state.bookings[i]; return null; }
  function bookingByCode(code) {
    var c = String(code || '').trim().toUpperCase();
    for (var i = 0; i < state.bookings.length; i++) if (state.bookings[i].code === c) return state.bookings[i];
    return null;
  }
  function isPast(s) { return s.d < NOW.d || (s.d === NOW.d && s.s <= NOW.m); }
  function sorted(list) { return list.slice().sort(function (a, b) { return a.d - b.d || a.s - b.s; }); }
  function overlaps(d, s, dur, ignore) {
    for (var i = 0; i < state.slots.length; i++) {
      var o = state.slots[i];
      if (o.d !== d || o.id === ignore) continue;
      if (s < o.s + o.dur && o.s < s + dur) return o;
    }
    return null;
  }

  /* ---------- availability (therapist) ---------- */
  function addSlot(d, s, dur) {
    d = +d; s = +s; dur = +dur;
    if (!(d >= 0 && d < 28)) return { ok: false, error: 'اختاري اليوم.' };
    if (!(s >= 0 && s < 1440)) return { ok: false, error: 'اختاري وقت البداية.' };
    if (!(dur >= 30 && dur <= 120)) return { ok: false, error: 'مدة الجلسة بين 30 و120 دقيقة.' };
    if (s + dur > 24 * 60) return { ok: false, error: 'الجلسة لا يمكن أن تتجاوز منتصف الليل.' };
    if (d < NOW.d || (d === NOW.d && s <= NOW.m)) return { ok: false, error: 'لا يمكن إضافة موعد في وقت مضى.' };
    var off = isOff(d);
    if (off) return { ok: false, off: true, error: 'هذا اليوم إجازة (' + off.reason + '). أزيلي الإجازة من صفحة الإجازات والحظر أولاً.' };
    var rb = rangeOff(d, s, dur);
    if (rb) return { ok: false, off: true, error: 'هذا الوقت محظور (' + long(rb.s) + ' – ' + long(rb.e) + '). أزيلي الحظر أولاً.' };
    var o = overlaps(d, s, dur);
    if (o) return { ok: false, error: 'يتعارض مع موعد آخر في نفس اليوم (' + range(o.s, o.dur) + ').' };
    var id = 's' + (++state.seq);
    state.slots.push({ id: id, d: d, s: s, dur: dur, st: 'open', bk: null, off: null });
    commit();
    return { ok: true, id: id };
  }
  function removeSlot(id) {
    var o = slot(id);
    if (!o) return { ok: false, error: 'الموعد غير موجود.' };
    if (o.st === 'held' || o.st === 'confirmed') return { ok: false, error: 'لا يمكن حذف موعد محجوز. ألغي الحجز أولاً.' };
    state.slots = state.slots.filter(function (x) { return x.id !== id; });
    if (state.sel === id) state.sel = null;
    commit();
    return { ok: true };
  }
  function blockSlot(id, on) {
    var o = slot(id);
    if (!o || o.st === 'held' || o.st === 'confirmed') return { ok: false, error: 'لا يمكن حظر موعد محجوز.' };
    if (!on && (isOff(o.d) || rangeOff(o.d, o.s, o.dur))) return { ok: false, error: 'هذا الموعد ضمن إجازة أو حظر. أزيلي الإجازة من صفحة الإجازات والحظر.' };
    o.st = on ? 'blocked' : 'open'; o.off = null;
    commit();
    return { ok: true };
  }

  /* ---------- days off and blocks (therapist) ---------- */
  var REASONS = ['إجازة شخصية', 'سفر', 'التزام آخر', 'سبب آخر'];
  function isBooked(x) { return x.st === 'held' || x.st === 'confirmed'; }
  function offAll(d) { for (var i = 0; i < state.offs.length; i++) if (state.offs[i].all && state.offs[i].d === d) return state.offs[i]; return null; }
  // day off (whole day): weekly day or a specific day. Returns {reason, id, weekly} or null.
  function isOff(d) {
    var o = offAll(d);
    if (o) return { id: o.id, reason: o.reason || 'إجازة', weekly: false };
    if (state.weekOff.indexOf(((d % 7) + 7) % 7) >= 0) return { id: 'week', reason: 'إجازة أسبوعية', weekly: true };
    return null;
  }
  function rangeOff(d, s, dur) {
    for (var i = 0; i < state.offs.length; i++) {
      var o = state.offs[i];
      if (!o.all && o.d === d && s < o.e && o.s < s + dur) return o;
    }
    return null;
  }
  function offList() {
    return state.offs.slice().sort(function (a, b) { return a.d - b.d || (a.s || 0) - (b.s || 0); });
  }
  // preview: how many open slots a block would hide, and which booked ones are in the way
  function offImpact(d, all, s, e) {
    var open = 0, booked = [];
    state.slots.forEach(function (x) {
      if (x.d !== d) return;
      if (!all && !(x.s < e && s < x.s + x.dur)) return;
      if (x.st === 'open') open++; else if (isBooked(x)) booked.push(x);
    });
    return { open: open, booked: booked };
  }
  function addOff(o) {
    var d = +o.d, all = !!o.all, s = all ? null : +o.s, e = all ? null : +o.e;
    if (!(d >= 0 && d < 28)) return { ok: false, error: 'اختاري اليوم.' };
    if (d < NOW.d) return { ok: false, error: 'لا يمكن إضافة إجازة في يوم مضى.' };
    if (isOff(d)) return { ok: false, error: 'هذا اليوم إجازة بالفعل.' };
    if (!all) {
      if (!(s >= 0 && s < 1440)) return { ok: false, error: 'اختاري وقت البداية.' };
      if (!(e > 0 && e <= 1440)) return { ok: false, error: 'اختاري وقت النهاية.' };
      if (e <= s) return { ok: false, error: 'وقت النهاية يجب أن يكون بعد وقت البداية.' };
      if (e - s < 15) return { ok: false, error: 'أقل فترة حظر 15 دقيقة.' };
      if (d === NOW.d && e <= NOW.m) return { ok: false, error: 'هذه الفترة مضت بالفعل.' };
      var ov = rangeOff(d, s, e - s);
      if (ov) return { ok: false, error: 'تتعارض مع حظر آخر (' + long(ov.s) + ' – ' + long(ov.e) + ').' };
    }
    var imp = offImpact(d, all, s, e);
    if (imp.booked.length) {
      return { ok: false, booked: true, error: 'لديك ' + (imp.booked.length === 1 ? 'جلسة محجوزة' : imp.booked.length + ' جلسات محجوزة') + ' في هذه الفترة (' + imp.booked.map(function (x) { return short(x.s); }).join('، ') + '). ألغي الحجز من صفحة الحجوزات أولاً.' };
    }
    var id = 'o' + (++state.seq);
    state.offs.push({ id: id, d: d, all: all, s: s, e: e, reason: o.reason || REASONS[0] });
    state.slots.forEach(function (x) {
      if (x.d !== d || x.st !== 'open') return;
      if (all || (x.s < e && s < x.s + x.dur)) { x.st = 'blocked'; x.off = id; }
    });
    if (state.sel) { var sl = slot(state.sel); if (!sl || sl.st !== 'open') state.sel = null; }
    commit();
    return { ok: true, id: id, hidden: imp.open };
  }
  function removeOff(id) {
    var o = null; state.offs.forEach(function (x) { if (x.id === id) o = x; });
    if (!o) return { ok: false, error: 'الإجازة غير موجودة.' };
    state.offs = state.offs.filter(function (x) { return x.id !== id; });
    var back = 0;
    state.slots.forEach(function (x) { if (x.off === id && x.st === 'blocked') { x.st = 'open'; x.off = null; back++; } });
    commit();
    return { ok: true, back: back };
  }
  function setWeekOff(list) {
    var next = list.map(Number).filter(function (n, i, a) { return n >= 0 && n < 7 && a.indexOf(n) === i; });
    var added = next.filter(function (n) { return state.weekOff.indexOf(n) < 0; });
    for (var i = 0; i < added.length; i++) {
      var bad = state.slots.filter(function (x) { return ((x.d % 7) === added[i]) && isBooked(x) && !isPast(x); });
      if (bad.length) return { ok: false, error: 'لديك جلسات محجوزة يوم ' + DAYS[added[i]] + '. ألغيها أولاً ثم اجعليه إجازة.' };
    }
    var removed = state.weekOff.filter(function (n) { return next.indexOf(n) < 0; });
    state.weekOff = next;
    state.slots.forEach(function (x) {
      var wd = x.d % 7;
      if (added.indexOf(wd) >= 0 && x.st === 'open') { x.st = 'blocked'; x.off = 'week'; }
      if (removed.indexOf(wd) >= 0 && x.off === 'week' && x.st === 'blocked') { x.st = 'open'; x.off = null; }
    });
    commit();
    return { ok: true };
  }

  /* ---------- booking (client) ---------- */
  function choose(id) {
    var o = slot(id);
    if (!o || o.st !== 'open') return { ok: false, error: 'هذا الموعد لم يعد متاحاً. اختاري موعداً آخر.' };
    state.sel = id; commit();
    return { ok: true };
  }
  function makeCode() {
    var A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', c = 'TH-';
    var n = state.seq * 7919 + 13;
    for (var i = 0; i < 5; i++) { n = (n * 1103515245 + 12345) & 0x7fffffff; c += A.charAt(n % A.length); }
    return c;
  }
  function createBooking(form) {
    var o = slot(state.sel);
    if (!o || o.st !== 'open') return { ok: false, error: 'هذا الموعد لم يعد متاحاً. اختاري موعداً آخر.' };
    var id = 'b' + (++state.seq);
    var bk = {
      id: id, code: makeCode(), slot: o.id, name: form.name, phone: form.phone, email: form.email,
      type: form.type || 'ind', notes: form.notes || '', st: 'awaiting', receipt: '', guest: !form.account,
      createdAt: dayLong(NOW.d) + ' · ' + long(NOW.m + 13 * 60 + 12)
    };
    state.bookings.push(bk);
    o.st = 'held'; o.bk = id;
    state.last = id; state.sel = null;
    commit();
    return { ok: true, id: id, code: bk.code };
  }
  function attachReceipt(id, fileName) {
    var b = booking(id);
    if (!b) return { ok: false, error: 'الحجز غير موجود.' };
    if (b.st !== 'awaiting' && b.st !== 'rejected') return { ok: false, error: 'لا يمكن رفع إيصال في هذه الحالة.' };
    b.receipt = fileName; b.st = 'review'; commit();
    return { ok: true };
  }
  function setStatus(id, st, reason) {
    var b = booking(id);
    if (!b) return { ok: false, error: 'الحجز غير موجود.' };
    var o = slot(b.slot);
    b.st = st;
    if (st === 'rejected') b.reason = reason || ''; else if (st === 'review') b.reason = '';
    if (o) {
      if (st === 'confirmed') o.st = 'confirmed';
      else if (st === 'cancelled' || st === 'expired') { o.st = 'open'; o.bk = null; }
      else o.st = 'held';
    }
    commit();
    return { ok: true };
  }

  function track(code, who) {
    var b = bookingByCode(code);
    if (!b) return null;
    var w = String(who || '').trim().toLowerCase();
    var digits = String(w).replace(/[٠-٩]/g, function (c) { return AR_DIGITS.indexOf(c); }).replace(/[\s\-]/g, '');
    if (w === String(b.email).toLowerCase() || (digits && digits === String(b.phone))) return b;
    return null;
  }
  function setLast(id) { if (booking(id)) { state.last = id; commit(); } }


  /* ---------- professional role ---------- */
  /* The MVP ships therapists only, but the role exists from day one so adding
     psychiatrists later is configuration, not a rebuild. */
  var ROLES = {
    therapist: {
      key: 'therapist', label: 'أخصائي نفسي', labelF: 'أخصائية نفسية', plural: 'الأخصائيون النفسيون',
      title: '', licence: 'ترخيص مزاولة مهنة الإرشاد النفسي', prescribes: false, live: true
    },
    psychiatrist: {
      key: 'psychiatrist', label: 'طبيب نفسي', labelF: 'طبيبة نفسية', plural: 'الأطباء النفسيون',
      title: 'د. ', licence: 'قيد نقابة الأطباء وتصنيف الطب النفسي', prescribes: true, live: false
    }
  };
  function role(k) { return ROLES[k || state.pro.role] || ROLES.therapist; }
  function roleList(onlyLive) {
    var out = [];
    for (var k in ROLES) if (!onlyLive || ROLES[k].live) out.push(ROLES[k]);
    return out;
  }
  function setRole(k) {
    if (!ROLES[k]) return { ok: false, error: 'دور غير معروف.' };
    state.pro.role = k; commit();
    return { ok: true };
  }
  function setPrice(p) {
    p = +latin(p);
    if (!(p >= 50 && p <= 5000)) return { ok: false, error: 'سعر الجلسة بين 50 و5000 جنيه.' };
    state.pro.price = p; commit();
    return { ok: true };
  }

  /* ---------- billing: commission and subscription ---------- */
  function egp(n) { return String(Math.round(n)) + ' جنيه'; }
  /* Commission is DERIVED from confirmed bookings, never stored as a mutable total.
     This is the accrual rule made visible: only a booking the therapist confirmed counts. */
  function commission() {
    var B = state.billing, P = state.pro, lines = [];
    state.bookings.forEach(function (b) {
      if (b.st !== 'confirmed') return;
      var o = slot(b.slot);
      lines.push({
        id: b.id, code: b.code, name: b.name,
        when: o ? dayLong(o.d) + ' · ' + range(o.s, o.dur) : '—',
        amount: P.price, commission: Math.round(P.price * B.rate * 100) / 100
      });
    });
    var accrued = lines.reduce(function (a, x) { return a + x.commission; }, 0);
    var breakEven = Math.ceil(B.subPrice / (B.rate * P.price));
    return {
      lines: lines, count: lines.length, accrued: accrued,
      accruedText: egp(accrued), subText: egp(B.subPrice), breakEven: breakEven,
      /* what the OTHER plan would have cost for the same month */
      other: B.plan === 'payg' ? B.subPrice : accrued,
      otherText: B.plan === 'payg' ? egp(B.subPrice) : egp(accrued),
      cheaperNow: B.plan === 'payg' ? (accrued <= B.subPrice) : (B.subPrice <= accrued)
    };
  }
  function nextPeriod() {
    var m = NOW.d < 23 ? 'ديسمبر' : 'يناير';
    return '1 ' + m;
  }
  function subRequest() {
    var B = state.billing;
    if (B.plan === 'subscription' && B.sub.st === 'active') return { ok: false, error: 'الاشتراك مفعّل بالفعل.' };
    B.sub = { st: 'pending_payment', receipt: '', reason: '', requestedAt: dayLong(NOW.d), activeFrom: '' };
    commit();
    return { ok: true };
  }
  function subReceipt(name, size) {
    var B = state.billing;
    if (B.sub.st !== 'pending_payment' && B.sub.st !== 'rejected') return { ok: false, error: 'لا يمكن رفع إيصال في هذه الحالة.' };
    var fe = V.file(name, size);
    if (fe) return { ok: false, error: fe };
    B.sub.receipt = name; B.sub.st = 'pending_confirmation'; B.sub.reason = '';
    commit();
    return { ok: true };
  }
  function subConfirm() {
    var B = state.billing;
    if (B.sub.st !== 'pending_confirmation') return { ok: false, error: 'لا يوجد إيصال بانتظار التأكيد.' };
    B.sub.st = 'active'; B.sub.activeFrom = nextPeriod(); B.plan = 'subscription';
    commit();
    return { ok: true, from: B.sub.activeFrom };
  }
  function subReject(reason) {
    var B = state.billing;
    if (B.sub.st !== 'pending_confirmation') return { ok: false, error: 'لا يوجد إيصال بانتظار المراجعة.' };
    if (!String(reason || '').trim()) return { ok: false, error: 'سبب الرفض مطلوب، ويظهر للمعالج كما هو.' };
    B.sub.st = 'rejected'; B.sub.reason = reason;
    commit();
    return { ok: true };
  }
  function subCancel() {
    var B = state.billing;
    B.plan = 'payg';
    B.sub = { st: 'none', receipt: '', reason: '', requestedAt: '', activeFrom: '' };
    commit();
    return { ok: true };
  }
  var SUB_LABEL = {
    none: 'غير مشترك', pending_payment: 'بانتظار الدفع', pending_confirmation: 'بانتظار تأكيد الإدارة',
    active: 'مفعّل', rejected: 'الإيصال مرفوض'
  };


  /* ---------- monthly statement and the in-app payment notice ----------
     Rule (commission.md section 7): the statement and reminder go out on day 1; if it is
     still unpaid on day 3 the professional is blocked automatically until they pay or renew.
     Confirmed client sessions are never cancelled by the block.
     `when` is a DESIGN PREVIEW switch only; in the product the state is derived from the date
     and the ledger. due1 = day 1-2, due2 = day 2 (one day left), blocked = from day 3,
     review = receipt uploaded and not yet confirmed (the block does not apply), paid = settled. */
  function stmtState() {
    var B = state.billing;
    if (!B.stmt) B.stmt = { when: 'due1', receipt: '' };
    return B.stmt;
  }
  var STMT_WHEN = { due1: 'اليوم 1 — صدر البيان', due2: 'اليوم 2 — باقي يوم', blocked: 'اليوم 3 — محظور', review: 'إيصال قيد المراجعة', paid: 'مسدّد' };
  function stmt() {
    var B = state.billing, T = stmtState(), c = commission(), isSub = B.plan === 'subscription';
    var amount = isSub ? B.subPrice : c.accrued;
    var tone = { due1: 'warn', due2: 'warn', blocked: 'bad', review: 'wait', paid: 'ok' }[T.when];
    var o = {
      when: T.when, receipt: T.receipt, kind: isSub ? 'sub' : 'payg', isSub: isSub,
      period: 'أكتوبر 2026', issued: '1 نوفمبر', due: '3 نوفمبر',
      amount: amount, amountText: egp(amount), lines: c.lines, count: c.count,
      open: T.when !== 'paid', blocked: T.when === 'blocked', tone: tone
    };
    var what = isSub ? 'تجديد الاشتراك' : 'بيان العمولة';
    var pay = isSub ? 'جدّد الآن' : 'ادفع الآن';
    if (T.when === 'due1') { o.icon = 'event'; o.title = what + ' مستحق ' + egp(amount); o.text = 'آخر موعد للسداد ' + o.due + '. بعده يُوقف حسابك عن الحجوزات الجديدة حتى تدفع.'; o.cta = pay; }
    if (T.when === 'due2') { o.icon = 'hourglass_bottom'; o.title = 'باقي يوم واحد على الموعد'; o.text = 'المستحق ' + egp(amount) + '. آخر موعد ' + o.due + '، وبعده يُوقف حسابك عن الحجوزات الجديدة حتى تدفع.'; o.cta = pay; }
    if (T.when === 'blocked') { o.icon = 'block'; o.title = 'حسابك موقوف حتى السداد'; o.text = 'لا يمكنك فتح مواعيد ولا استقبال حجوزات جديدة. جلساتك المؤكدة ستتم كما هي. المستحق ' + egp(amount) + '.'; o.cta = pay; }
    if (T.when === 'review') { o.icon = 'hourglass_top'; o.title = 'وصل الإيصال وبانتظار التأكيد'; o.text = 'لا يسري الإيقاف أثناء مراجعة الإيصال. عادةً خلال يوم عمل.'; o.cta = 'عرض البيان'; }
    o.show = T.when !== 'paid';
    return o;
  }
  function stmtReceipt(name, size) {
    var T = stmtState();
    if (T.when === 'review' || T.when === 'paid') return { ok: false, error: 'لا يمكن رفع إيصال في هذه الحالة.' };
    var fe = V.file(name, size);
    if (fe) return { ok: false, error: fe };
    T.receipt = name; T.when = 'review';
    commit();
    return { ok: true };
  }
  function stmtSet(w) { if (!STMT_WHEN[w]) return { ok: false }; var T = stmtState(); T.when = w; if (w === 'due1' || w === 'due2' || w === 'blocked') T.receipt = ''; commit(); return { ok: true }; }
  var STMT_TONE = {
    warn: 'background:#F4E3D9;color:#7A3F22', bad: 'background:#F4DFDA;color:#7A2F26',
    wait: 'background:#EDE9E3;color:#4A5550', ok: 'background:#E7EFEA;color:#284636'
  };
  /* values every workspace screen merges into its template, so the notice is identical everywhere */
  function bannerVals() {
    var o = stmt();
    return { bnShow: o.show, bnStyle: STMT_TONE[o.tone], bnIcon: o.icon || 'info', bnTitle: o.title || '', bnText: o.text || '', bnCta: o.cta || '' };
  }

  /* ---------- validation: every rule in ONE place ---------- */
  function latin(v) { return String(v == null ? '' : v).replace(/[٠-٩]/g, function (c) { return AR_DIGITS.indexOf(c); }).trim(); }
  var V = {
    latin: latin,
    required: function (v, label) { return String(v == null ? '' : v).trim() ? '' : 'أدخلي ' + (label || 'هذا الحقل') + '.'; },
    name: function (v) {
      v = String(v || '').trim();
      if (!v) return 'أدخلي اسمك الكامل.';
      if (v.length < 3) return 'الاسم قصير جداً.';
      if (/[0-9٠-٩@#$%^&*_=+<>{}\[\]\\\/|]/.test(v)) return 'الاسم يجب أن يحتوي على حروف فقط.';
      if (v.split(/\s+/).length < 2) return 'اكتبي الاسم الأول واسم العائلة.';
      return '';
    },
    phone: function (v) {
      v = latin(v).replace(/[\s\-]/g, '');
      if (!v) return 'أدخلي رقم الموبايل.';
      if (!/^\d+$/.test(v)) return 'رقم الموبايل أرقام فقط.';
      if (!/^01[0125]/.test(v)) return 'رقم الموبايل المصري يبدأ بـ 010 أو 011 أو 012 أو 015.';
      if (v.length !== 11) return 'رقم الموبايل 11 رقماً (الآن ' + v.length + ').';
      return '';
    },
    email: function (v) {
      v = String(v || '').trim();
      if (!v) return 'أدخلي بريدك الإلكتروني.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(v)) return 'صيغة البريد غير صحيحة، مثال: name@example.com';
      return '';
    },
    password: function (v) {
      v = String(v || '');
      if (!v) return 'أدخلي كلمة المرور.';
      if (v.length < 8) return 'كلمة المرور 8 أحرف على الأقل.';
      if (!/[A-Za-z؀-ۿ]/.test(v) || !/\d/.test(v)) return 'استخدمي حروفاً وأرقاماً معاً.';
      return '';
    },
    identifier: function (v) {
      v = String(v || '').trim();
      if (!v) return 'أدخلي بريدك الإلكتروني أو رقم الموبايل.';
      return v.indexOf('@') >= 0 ? V.email(v) : V.phone(v);
    },
    num: function (v, label, min, max, int) {
      v = latin(v);
      if (!v) return 'أدخلي ' + label + '.';
      if (!/^\d+(\.\d+)?$/.test(v)) return label + ' أرقام فقط.';
      if (int && v.indexOf('.') >= 0) return label + ' رقم صحيح بدون كسور.';
      if (+v < min || +v > max) return label + ' بين ' + min + ' و' + max + '.';
      return '';
    },
    url: function (v, label) {
      v = String(v || '').trim();
      if (!v) return 'أدخلي ' + label + '.';
      if (!/^https:\/\/[^\s\/]+\.[^\s\/]{2,}(\/\S*)?$/.test(v)) return 'اكتبي رابطاً صحيحاً يبدأ بـ https://';
      return '';
    },
    text: function (v, label, min, max) {
      v = String(v || '').trim();
      if (!v) return 'أدخلي ' + label + '.';
      if (v.length < min) return 'اكتبي ' + label + ' بما لا يقل عن ' + min + ' أحرف.';
      if (max && v.length > max) return label + ': الحد الأقصى ' + max + ' حرفاً.';
      return '';
    },
    same: function (a, b) { return a === b ? '' : 'كلمتا المرور غير متطابقتين.'; },
    code: function (v) {
      v = String(v || '').trim().toUpperCase();
      if (!v) return 'أدخلي كود الحجز.';
      if (!/^TH-[A-Z0-9]{5}$/.test(v)) return 'الكود بالشكل TH-XXXXX (5 حروف أو أرقام).';
      return '';
    },
    checked: function (v, msg) { return v ? '' : (msg || 'يلزم الموافقة للمتابعة.'); },
    file: function (name, size) {
      if (!name) return 'ارفعي صورة الإيصال.';
      if (!/\.(jpe?g|png|pdf)$/i.test(name)) return 'الملف يجب أن يكون JPG أو PNG أو PDF.';
      if (size && size > 5 * 1024 * 1024) return 'حجم الملف أكبر من 5 ميجابايت.';
      return '';
    },
    license: function (v) {
      v = String(v || '').trim();
      if (!v) return 'أدخلي رقم الترخيص.';
      if (!/^[A-Za-z]{2,5}-?\d{3,8}$/.test(v)) return 'صيغة الترخيص مثل: PSY-12345';
      return '';
    },
    years: function (v) {
      v = latin(v);
      if (!v) return 'أدخلي سنوات الخبرة.';
      if (!/^\d{1,2}$/.test(v) || +v > 60) return 'سنوات الخبرة رقم بين 0 و60.';
      return '';
    }
  };



  // Heat month data shared by the therapist screens (Design System: calendar, style ج)
  var DOWS = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
  function heat(selDay, pick) {
    var cells = [];
    for (var d = 0; d < 28; d++) {
      (function (d) {
        var n = state.slots.filter(function (x) { return x.d === d && x.st !== 'blocked'; }).length;
        var off = isOff(d);
        var lv = off ? '' : n >= 5 ? ' l3' : n >= 3 ? ' l2' : n >= 1 ? ' l1' : '';
        cells.push({
          num: dateNum(d),
          cls: 'sk-hm' + lv + (off ? ' off' : '') + (d < NOW.d ? ' past' : '') + (d === NOW.d ? ' today' : '') + (d === selDay ? ' sel' : ''),
          on: String(d === selDay),
          aria: dayLong(d) + '، ' + (off ? 'إجازة' : n + ' مواعيد'),
          pick: function () { pick(d); }
        });
      })(d);
    }
    return { heat: cells, dowNames: DOWS, heatTitle: monthName(0) + ' – ' + monthName(27) };
  }

  // ---- Dropdown (Sakinah design system): custom closed field + custom open list ----
  var DD = {
    open: null, comps: [], val: {}, ready: false,
    key: function (id) { return String(id).replace(/\W/g, '_'); },
    render: function () { DD.comps.forEach(function (c) { try { c.forceUpdate(); } catch (e) {} }); },
    bind: function (c) {
      if (DD.comps.indexOf(c) < 0) DD.comps.push(c);
      if (DD.ready) return; DD.ready = true;
      document.addEventListener('click', function (e) {
        if (DD.open && !(e.target.closest && e.target.closest('.dd'))) { DD.open = null; DD.render(); }
      });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && DD.open) { DD.open = null; DD.render(); } });
    },
    unbind: function (c) { DD.comps = DD.comps.filter(function (x) { return x !== c; }); },
    // id: element id, opts: [{v,t}], cur: current value, pick(v): called when a value is chosen
    hole: function (id, opts, cur, pick) {
      var k = DD.key(id), o = {}, idx = -1, i;
      for (i = 0; i < opts.length; i++) if (String(opts[i].v) === String(cur)) idx = i;
      if (idx < 0) idx = 0;
      var choose = function (v) { DD.open = null; DD.val[id] = v; pick(v); DD.render(); };
      o['ddx_' + k] = String(DD.open === id);
      o['ddo_' + k] = DD.open === id;
      o['ddl_' + k] = opts[idx] ? opts[idx].t : '';
      o['ddt_' + k] = function () { DD.open = DD.open === id ? null : id; DD.render(); };
      o['ddk_' + k] = function (e) {
        var step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
        if (!step) return; e.preventDefault();
        var n = Math.max(0, Math.min(opts.length - 1, idx + step)); if (n !== idx) choose(opts[n].v);
      };
      o['ddi_' + k] = opts.map(function (x, j) {
        return { t: x.t, on: String(j === idx), cls: j === idx ? 'dd-opt dd-on' : 'dd-opt', pick: function () { choose(x.v); } };
      });
      return o;
    }
  };

  var _tt;
  function say(msg) {
    try {
      var d = document, el = d.getElementById('sk-toast');
      if (!el) {
        el = d.createElement('div'); el.id = 'sk-toast'; el.setAttribute('role', 'status');
        el.style.cssText = 'position:fixed;inset-inline:0;bottom:28px;margin:0 auto;width:max-content;max-width:90%;background:#284636;color:#fff;padding:12px 20px;border-radius:9999px;font:500 14px "Noto Sans Arabic",system-ui,sans-serif;z-index:99999;box-shadow:0 8px 24px rgba(0,0,0,.18)';
        d.body.appendChild(el);
      }
      el.textContent = msg; el.style.display = 'block';
      clearTimeout(_tt); _tt = setTimeout(function () { el.style.display = 'none'; }, 3200);
    } catch (e) {}
  }
  function copy(text, okMsg) {
    var done = function () { say(okMsg || 'تم النسخ'); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done, function () { fallback(); }); return; }
    } catch (e) {}
    fallback();
    function fallback() {
      try { var t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); document.execCommand('copy'); document.body.removeChild(t); } catch (e) {}
      done();
    }
  }
  function download(name, blob) {
    try {
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      say('تم تنزيل ' + name);
    } catch (e) { say('تعذّر التنزيل في هذه المعاينة'); }
  }
  function csv(name, rows) {
    var body = rows.map(function (r) { return r.map(function (c) { return '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    download(name, new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' }));
  }
  window.SK = {
    DAYS: DAYS, NOW: NOW,
    get: function () { return state; },
    on: function (f) { listeners.push(f); return function () { listeners = listeners.filter(function (x) { return x !== f; }); }; },
    reset: function () { state = seed(); commit(); },
    fmt: { short: short, long: long, range: range, rangeLtr: rangeLtr, dayName: dayName, dateNum: dateNum, monthName: monthName, dayLong: dayLong, weekLabel: weekLabel, hm: hm },
    slot: slot, booking: booking, bookingByCode: bookingByCode, isPast: isPast, sorted: sorted,
    addSlot: addSlot, removeSlot: removeSlot, blockSlot: blockSlot,
    isOff: isOff, rangeOff: rangeOff, offList: offList, offImpact: offImpact, addOff: addOff, removeOff: removeOff, setWeekOff: setWeekOff, REASONS: REASONS,
    choose: choose, track: track, setLast: setLast, createBooking: createBooking, attachReceipt: attachReceipt, setStatus: setStatus,
    role: role, ROLES: ROLES, roleList: roleList, setRole: setRole, setPrice: setPrice,
    commission: commission, nextPeriod: nextPeriod, egp: egp,
    stmt: stmt, stmtReceipt: stmtReceipt, stmtSet: stmtSet, STMT_WHEN: STMT_WHEN, bannerVals: bannerVals,
    subRequest: subRequest, subReceipt: subReceipt, subConfirm: subConfirm, subReject: subReject, subCancel: subCancel, SUB_LABEL: SUB_LABEL,
    say: say, copy: copy, download: download, csv: csv, heat: heat, DOWS: DOWS, v: V, dd: DD
  };
})();
