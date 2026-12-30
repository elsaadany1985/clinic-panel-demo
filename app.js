/* عيادة السعدني — لوحة العيادة (نسخة ثابتة تعمل في المتصفح)
   كل البيانات محفوظة في هذا المتصفح فقط (localStorage). لا يوجد خادم ولا حساب. */
'use strict';

const KEY = 'clinic_panel_v1';
const MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const DAYS = ['الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت','الأحد'];
const STATUS = {waiting:'في الانتظار', confirmed:'مؤكد', in:'داخل الكشف', done:'خلص', cancelled:'ملغي'};

let db = null;
let session = false;

/* ---------- helpers ---------- */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ar = s => String(s).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const pad = n => (n < 10 ? '0' : '') + n;
function today() { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function fmtTime(min) { min = +min; const h = Math.floor(min / 60), m = min % 60; return ar((h % 12) || 12) + ':' + ar(pad(m)) + ' ' + (h < 12 ? 'ص' : 'م'); }
function fmtDate(ymd) {
  const p = String(ymd).split('-'); if (p.length !== 3) return ymd;
  const d = new Date(+p[0], +p[1] - 1, +p[2]);
  return DAYS[(d.getDay() + 6) % 7] + ' ' + ar(+p[2]) + ' ' + MONTHS[+p[1] - 1] + ' ' + ar(p[0]);
}
function fmtDateShort(ymd) {
  const p = String(ymd).split('-'); if (p.length !== 3) return ymd;
  return ar(+p[2]) + ' ' + MONTHS[+p[1] - 1] + ' ' + ar(p[0]);
}
function age(y) { if (!y) return ''; const a = new Date().getFullYear() - (+y); return (a > 0 && a < 121) ? ar(a) + ' سنة' : ''; }
function newId() { return Date.now() + Math.floor(Math.random() * 900); }
function byId(list, id) { return list.find(x => +x.id === +id); }
function hhmm(min) { return pad(Math.floor(min / 60)) + ':' + pad(min % 60); }
function toMin(s) { const p = String(s || '0:0').split(':'); return (+p[0]) * 60 + (+p[1] || 0); }

/* ---------- storage ---------- */
function load() {
  try { db = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { db = null; }
  if (!db || !db.patients) { db = blank(); seed(); persist(); }
  db.settings = Object.assign({clinic:'عيادة السعدني', doctor:'د. محمود السعدني', specialty:'أخصائي باطنة',
    phone:'', address:'الزقازيق - الشرقية', workStart:960, workEnd:1320, slot:20, remind:30}, db.settings || {});
}
function blank() { return {patients:[], appts:[], visits:[], rxs:[], notes:[], settings:{}, pass:null}; }
function persist() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { alert('المتصفح مش قادر يحفظ البيانات: ' + e.message); } }

function seed() {
  const t = today();
  const p1 = {id:newId(), name:'منى عبد الرحمن', phone:'01001234567', gender:'أنثى', birthYear:1991,
    address:'الزقازيق - شارع المديرية', chronic:'ضغط الدم المرتفع', allergies:'البنسلين', notes:'مريضة تجريبية', demo:1};
  const p2 = {id:newId()+1, name:'أحمد سمير', phone:'01112223334', gender:'ذكر', birthYear:1978,
    address:'', chronic:'سكر النوع الثاني', allergies:'', notes:'مريض تجريبي', demo:1};
  const p3 = {id:newId()+2, name:'سلمى محمد', phone:'01223334445', gender:'أنثى', birthYear:2015,
    address:'', chronic:'', allergies:'', notes:'مريضة تجريبية', demo:1};
  db.patients.push(p1, p2, p3);
  db.appts.push(
    {id:newId()+10, patientId:p1.id, date:t, start:1020, dur:20, reason:'متابعة ضغط', status:'confirmed', notes:''},
    {id:newId()+11, patientId:p2.id, date:t, start:1050, dur:20, reason:'متابعة سكر وتحاليل', status:'waiting', notes:''},
    {id:newId()+12, patientId:p3.id, date:t, start:1095, dur:15, reason:'حرارة وكحة', status:'waiting', notes:''});
  const v = {id:newId()+20, patientId:p1.id, date:t, complaint:'صداع ومتابعة الضغط',
    vitals:'الضغط 150/95 - النبض 82 - الحرارة 37', diagnosis:'ارتفاع بسيط في ضغط الدم',
    treatment:'تقليل الملح + قياس الضغط يوميًا', notes:''};
  db.visits.push(v);
  db.rxs.push({id:newId()+30, patientId:p1.id, visitId:v.id, date:t, diagnosis:'ارتفاع بسيط في ضغط الدم',
    notes:'رجوع بعد أسبوع', meds:[
      {name:'أملوديبين 5 مجم', dose:'قرص', freq:'مرة يوميًا', duration:'30 يوم', instructions:'بعد الفطار'},
      {name:'باراسيتامول 500 مجم', dose:'قرص', freq:'عند اللزوم', duration:'5 أيام', instructions:'بعد الأكل'}]});
  db.notes.push({id:newId()+40, title:'بيانات تجريبية', body:'اتحمّلت بيانات تجريبية للتجربة. امسحها من الإعدادات.', at:new Date().toISOString(), seen:false});
}

/* ---------- business rules ---------- */
function conflict(date, start, dur, excludeId, patientId) {
  const end = start + Math.max(5, dur);
  const clash = db.appts.find(a => a.date === date && a.status !== 'cancelled' && +a.id !== +excludeId &&
    a.start < end && (a.start + a.dur) > start);
  if (clash) { const p = byId(db.patients, clash.patientId); return 'فيه موعد تاني في نفس الوقت: ' + (p ? p.name : '') + '.'; }
  if (patientId) {
    const own = db.appts.find(a => +a.patientId === +patientId && a.date === date && a.status !== 'cancelled' &&
      +a.id !== +excludeId && a.start < end && (a.start + a.dur) > start);
    if (own) return 'المريض ده عنده موعد تاني في نفس اليوم.';
  }
  return null;
}
function note(title, body) { db.notes.unshift({id:newId(), title, body, at:new Date().toISOString(), seen:false}); }
function unseen() { return db.notes.filter(n => !n.seen).length; }

/* ---------- auth (local lock only) ---------- */
async function sha(txt) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

/* ---------- layout ---------- */
function nav(active) {
  const items = [['#/app','الرئيسية'],['#/appointments','المواعيد'],['#/patients','المرضى'],['#/notes','التنبيهات'],['#/settings','الإعدادات']];
  return '<nav class="nav">' + items.map(([h, l]) => {
    const n = h === '#/notes' && unseen() ? ' <span class="dot">' + ar(unseen()) + '</span>' : '';
    return '<a href="' + h + '" class="' + (active === h ? 'active' : '') + '">' + l + n + '</a>';
  }).join('') + '</nav>' +
  '<div class="user"><span>' + esc(db.settings.doctor) + '</span><a class="logout" href="#/logout">خروج</a></div>';
}
function page(title, active, body) {
  return '<header class="topbar"><div class="brand"><span class="logo">✚</span><span>' + esc(db.settings.clinic) + '</span></div>' +
    nav(active) + '</header><main class="wrap">' + body + '</main>' +
    '<footer class="foot">نظام إدارة العيادة · البيانات محفوظة في المتصفح ده فقط · الإصدار 1.0</footer>';
}
function stat(n, label) { return '<div class="stat"><div class="num">' + ar(n) + '</div><div class="lbl">' + label + '</div></div>'; }
function badge(st) { return '<span class="badge ' + st + '">' + (STATUS[st] || st) + '</span>'; }
function empty(t) { return '<div class="empty">' + t + '</div>'; }

/* ---------- views ---------- */
function viewLogin(err) {
  if (db.pass) {
    return '<div class="login-wrap"><form class="card login" data-form="login">' +
      '<h1>تسجيل الدخول</h1><p class="muted">لوحة تحكم العيادة</p>' +
      (err ? '<div class="flash">' + esc(err) + '</div>' : '') +
      '<label>كلمة السر</label><input name="pass" type="password" autofocus>' +
      '<button class="btn primary block" type="submit">دخول</button>' +
      '<p class="muted sm mt">قفل محلي على المتصفح ده. البيانات محفوظة على الجهاز نفسه.</p></form></div>';
  }
  return '<div class="login-wrap"><form class="card login" data-form="setpass">' +
    '<h1>أول مرة</h1><p class="muted">اختار كلمة سر للوحة</p>' +
    (err ? '<div class="flash">' + esc(err) + '</div>' : '') +
    '<label>كلمة السر (٦ حروف على الأقل)</label><input name="pass" type="password" autofocus>' +
    '<label>تأكيد كلمة السر</label><input name="pass2" type="password">' +
    '<button class="btn primary block" type="submit">حفظ وبدء</button>' +
    '<p class="muted sm mt">قفل محلي فقط — البيانات بتتحفظ في المتصفح ده، ومش بتتبعت لأي خادم.</p></form></div>';
}

function apptTable(rows, showDate) {
  if (!rows.length) return empty('مفيش مواعيد في اليوم ده.');
  return '<table class="tbl"><thead><tr><th>الساعة</th><th>المريض</th>' + (showDate ? '<th>التاريخ</th>' : '') +
    '<th>سبب الزيارة</th><th>الحالة</th><th>إجراءات</th></tr></thead><tbody>' +
    rows.map(a => {
      const p = byId(db.patients, a.patientId) || {name:'—', phone:''};
      const acts = ['<a class="btn sm ghost" href="#/patients/' + a.patientId + '">الملف</a>'];
      if (a.status !== 'confirmed') acts.push('<button class="btn sm" data-act="status" data-id="' + a.id + '" data-st="confirmed">تأكيد</button>');
      if (a.status !== 'in' && a.status !== 'done') acts.push('<button class="btn sm" data-act="status" data-id="' + a.id + '" data-st="in">دخل</button>');
      if (a.status !== 'done') acts.push('<button class="btn sm" data-act="status" data-id="' + a.id + '" data-st="done">خلص</button>');
      acts.push('<button class="btn sm danger" data-act="del-appt" data-id="' + a.id + '">حذف</button>');
      return '<tr><td class="mono">' + fmtTime(a.start) + '</td>' +
        '<td><a href="#/patients/' + a.patientId + '">' + esc(p.name) + '</a><div class="muted sm">' + esc(p.phone || '') + '</div></td>' +
        (showDate ? '<td>' + fmtDateShort(a.date) + '</td>' : '') +
        '<td>' + esc(a.reason || 'كشف') + '</td><td>' + badge(a.status) + '</td>' +
        '<td class="actions">' + acts.join('') + '</td></tr>';
    }).join('') + '</tbody></table>';
}

function viewApp(dashDate) {
  const t = today();
  const rows = db.appts.filter(a => a.date === t).sort((x, y) => x.start - y.start);
  const notes = db.notes.slice(0, 4);
  const demoBar = db.patients.some(p => p.demo)
    ? '<div class="flash warn">فيه بيانات تجريبية في النظام. <a href="#/settings">امسحها من الإعدادات</a>.</div>' : '';
  return page('الرئيسية', '#/app', demoBar +
    '<div class="page-head"><div><h1>أهلاً ' + esc(db.settings.doctor) + '</h1><p class="muted">' + fmtDate(t) + '</p></div>' +
    '<div class="head-actions"><a class="btn primary" href="#/appointments?new=1">+ موعد جديد</a>' +
    '<a class="btn ghost" href="#/patients?new=1">+ مريض جديد</a></div></div>' +
    '<div class="stats">' + stat(rows.length, 'مواعيد النهارده') +
    stat(rows.filter(a => a.status === 'waiting').length, 'في الانتظار') +
    stat(db.patients.length, 'المرضى') + stat(db.rxs.length, 'روشتات') + '</div>' +
    '<div class="grid2"><section class="card"><h2>مواعيد النهارده</h2>' + apptTable(rows, false) + '</section>' +
    '<section class="card"><h2>آخر التنبيهات</h2>' +
    (notes.length ? '<ul class="notes">' + notes.map(n => '<li><b>' + esc(n.title) + '</b><div class="muted sm">' +
      esc(n.body) + '</div></li>').join('') + '</ul>' : empty('مفيش تنبيهات.')) +
    '<a class="btn ghost block" href="#/notes">كل التنبيهات</a></section></div>');
}

function apptForm(date, editing) {
  if (!db.patients.length) return '<div class="flash warn">لازم تضيف مريض الأول من صفحة المرضى.</div>';
  const e = editing || {patientId: db.patients[0].id, date: date, start: db.settings.workStart, dur: db.settings.slot, reason: '', status: 'waiting', notes: ''};
  return '<section class="card"><h2>' + (editing ? 'تعديل موعد' : 'موعد جديد') + '</h2>' +
    '<form class="form grid3" data-form="appt">' +
    (editing ? '<input type="hidden" name="id" value="' + editing.id + '">' : '') +
    '<div><label>المريض</label><select name="patientId">' + db.patients.map(p =>
      '<option value="' + p.id + '"' + (+p.id === +e.patientId ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></div>' +
    '<div><label>التاريخ</label><input type="date" name="date" value="' + esc(e.date) + '" required></div>' +
    '<div><label>الساعة</label><input type="time" name="time" value="' + hhmm(e.start) + '" required></div>' +
    '<div><label>المدة (دقايق)</label><input type="number" name="dur" min="5" max="180" value="' + e.dur + '"></div>' +
    '<div><label>سبب الزيارة</label><input name="reason" value="' + esc(e.reason) + '"></div>' +
    '<div><label>الحالة</label><select name="status">' +
      ['waiting','confirmed'].map(k => '<option value="' + k + '"' + (e.status === k ? ' selected' : '') + '>' + STATUS[k] + '</option>').join('') +
    '</select></div>' +
    '<div class="span3"><label>ملاحظات</label><textarea name="notes" rows="2">' + esc(e.notes) + '</textarea></div>' +
    '<div class="span3 actions"><button class="btn primary" type="submit">حفظ الموعد</button>' +
    '<a class="btn ghost" href="#/appointments?date=' + esc(date) + '">إلغاء</a></div></form></section>';
}

function viewAppointments(params) {
  const date = params.get('date') || today();
  const editing = params.get('edit') ? byId(db.appts, params.get('edit')) : null;
  const showForm = params.get('new') || editing;
  const d = new Date(date + 'T00:00:00');
  const prev = new Date(d.getTime() - 86400000), next = new Date(d.getTime() + 86400000);
  const iso = x => x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate());
  const rows = db.appts.filter(a => a.date === date).sort((x, y) => x.start - y.start);
  return page('المواعيد', '#/appointments',
    '<div class="page-head"><div><h1>المواعيد</h1><p class="muted">' + fmtDate(date) + '</p></div>' +
    '<div class="head-actions"><a class="btn ghost" href="#/appointments?date=' + iso(prev) + '">‹ السابق</a>' +
    '<a class="btn ghost" href="#/appointments?date=' + today() + '">النهاردة</a>' +
    '<a class="btn ghost" href="#/appointments?date=' + iso(next) + '">التالي ›</a>' +
    '<a class="btn primary" href="#/appointments?date=' + date + '&new=1">+ موعد جديد</a></div></div>' +
    '<form class="inline card searchbar" data-form="godate"><label>اختار يوم</label>' +
    '<input type="date" name="date" value="' + esc(date) + '"><button class="btn ghost" type="submit">اعرض</button></form>' +
    (showForm ? apptForm(date, editing) : '') +
    '<section class="card"><h2>مواعيد ' + fmtDateShort(date) + '</h2>' + apptTable(rows, false) + '</section>');
}

function patientForm(p) {
  p = p || {};
  return '<form class="form grid3" data-form="patient">' +
    (p.id ? '<input type="hidden" name="id" value="' + p.id + '">' : '') +
    '<div><label>الاسم</label><input name="name" value="' + esc(p.name || '') + '" required></div>' +
    '<div><label>التليفون</label><input name="phone" value="' + esc(p.phone || '') + '"></div>' +
    '<div><label>النوع</label><select name="gender">' +
      ['أنثى','ذكر'].map(g => '<option' + ((p.gender || 'أنثى') === g ? ' selected' : '') + '>' + g + '</option>').join('') + '</select></div>' +
    '<div><label>سنة الميلاد</label><input type="number" name="birthYear" min="1900" max="2026" value="' + esc(p.birthYear || '') + '"></div>' +
    '<div><label>العنوان</label><input name="address" value="' + esc(p.address || '') + '"></div>' +
    '<div><label>أمراض مزمنة</label><input name="chronic" value="' + esc(p.chronic || '') + '"></div>' +
    '<div><label>حساسية من أدوية</label><input name="allergies" value="' + esc(p.allergies || '') + '"></div>' +
    '<div class="span2"><label>ملاحظات</label><input name="notes" value="' + esc(p.notes || '') + '"></div>' +
    '<div class="span3 actions"><button class="btn primary" type="submit">حفظ</button></div></form>';
}

function viewPatients(params) {
  const q = (params.get('q') || '').trim();
  const rows = db.patients.filter(p => !q || (p.name || '').includes(q) || (p.phone || '').includes(q))
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ar'));
  return page('المرضى', '#/patients',
    '<div class="page-head"><div><h1>المرضى</h1><p class="muted">' + ar(rows.length) + ' مريض</p></div>' +
    '<div class="head-actions"><a class="btn primary" href="#/patients?new=1">+ مريض جديد</a></div></div>' +
    '<form class="inline card searchbar" data-form="search"><input name="q" placeholder="ابحث بالاسم أو التليفون" value="' + esc(q) + '">' +
    '<button class="btn ghost" type="submit">بحث</button></form>' +
    (params.get('new') ? '<section class="card"><h2>مريض جديد</h2>' + patientForm(null) + '</section>' : '') +
    '<section class="card"><h2>قائمة المرضى</h2>' + (rows.length ?
      '<table class="tbl"><thead><tr><th>الاسم</th><th>التليفون</th><th>السن</th><th>أمراض مزمنة</th><th></th></tr></thead><tbody>' +
      rows.map(p => '<tr><td><a href="#/patients/' + p.id + '">' + esc(p.name) + '</a>' + (p.demo ? ' <span class="badge demo">تجريبي</span>' : '') + '</td>' +
        '<td class="mono">' + esc(p.phone || '—') + '</td><td>' + (age(p.birthYear) || '—') + '</td>' +
        '<td>' + esc(p.chronic || '—') + '</td>' +
        '<td class="actions"><a class="btn sm ghost" href="#/patients/' + p.id + '">الملف</a></td></tr>').join('') +
      '</tbody></table>' : empty(q ? 'مفيش نتايج للبحث ده.' : 'مفيش مرضى مسجلين لسه.')) + '</section>');
}

function viewPatient(id) {
  const p = byId(db.patients, id);
  if (!p) return page('غير موجود', '#/patients', '<div class="card">المريض مش موجود.</div>');
  const vs = db.visits.filter(v => +v.patientId === +p.id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const rs = db.rxs.filter(r => +r.patientId === +p.id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const info = [];
  if (p.phone) info.push('<div><span class="k">التليفون</span><a class="mono" href="tel:' + esc(p.phone) + '">' + esc(p.phone) + '</a></div>');
  if (p.birthYear) info.push('<div><span class="k">السن</span>' + age(p.birthYear) + '</div>');
  info.push('<div><span class="k">النوع</span>' + esc(p.gender || '') + '</div>');
  [['address','العنوان'],['chronic','أمراض مزمنة'],['allergies','حساسية'],['notes','ملاحظات']].forEach(([k, l]) => {
    if (p[k]) info.push('<div><span class="k">' + l + '</span>' + esc(p[k]) + '</div>');
  });
  const visitsHtml = vs.length ? vs.map(v => '<div class="visit"><div class="visit-head"><b>' + fmtDateShort(v.date) + '</b>' +
      '<a class="btn sm ghost" href="#/rx/new?pid=' + p.id + '&vid=' + v.id + '">روشتة</a></div>' +
      [['complaint','الشكوى'],['vitals','العلامات الحيوية'],['diagnosis','التشخيص'],['treatment','الخطة العلاجية'],['notes','ملاحظات']]
        .filter(([k]) => v[k]).map(([k, l]) => '<div><span class="k">' + l + '</span>' + esc(v[k]) + '</div>').join('') + '</div>').join('')
    : empty('مفيش زيارات مسجلة.');
  const rxHtml = rs.length ? rs.map(r => '<div class="rx"><div class="visit-head"><b>روشتة ' + fmtDateShort(r.date) + '</b>' +
      '<span><a class="btn sm ghost" href="#/rx/' + r.id + '">تعديل</a> ' +
      '<button class="btn sm" data-act="print" data-id="' + r.id + '">طباعة / PDF</button></span></div>' +
      '<div class="muted sm">' + esc(r.diagnosis || '') + '</div><ul class="medlist">' +
      r.meds.map(m => '<li>' + esc(m.name) + ' <span class="muted sm">' + esc([m.dose, m.freq, m.duration].filter(Boolean).join(' · ')) + '</span></li>').join('') +
      '</ul></div>').join('') : empty('مفيش روشتات.');
  return page(p.name, '#/patients',
    '<div class="page-head"><div><h1>' + esc(p.name) + (p.demo ? ' <span class="badge demo">تجريبي</span>' : '') + '</h1>' +
    '<p class="muted">ملف المريض</p></div><div class="head-actions">' +
    '<a class="btn primary" href="#/rx/new?pid=' + p.id + '">روشتة جديدة</a>' +
    '<a class="btn ghost" href="#/appointments?new=1">+ موعد</a>' +
    '<a class="btn ghost" href="#/patients">‹ كل المرضى</a></div></div>' +
    '<div class="grid2"><section class="card"><h2>البيانات</h2>' + info.join('') +
    '<details class="mt"><summary>تعديل البيانات</summary>' + patientForm(p) + '</details></section>' +
    '<section class="card"><h2>زيارة جديدة</h2><details open><summary>سجّل زيارة</summary>' +
    '<form class="form" data-form="visit"><input type="hidden" name="patientId" value="' + p.id + '">' +
    '<div><label>الشكوى</label><textarea name="complaint" rows="2"></textarea></div>' +
    '<div><label>العلامات الحيوية</label><input name="vitals" placeholder="الضغط / السكر / الحرارة / الوزن"></div>' +
    '<div><label>التشخيص</label><textarea name="diagnosis" rows="2"></textarea></div>' +
    '<div><label>الخطة العلاجية</label><textarea name="treatment" rows="2"></textarea></div>' +
    '<div><label>ملاحظات</label><input name="notes"></div>' +
    '<button class="btn primary" type="submit">حفظ الزيارة</button></form></details></section></div>' +
    '<div class="grid2"><section class="card"><h2>الزيارات</h2>' + visitsHtml + '</section>' +
    '<section class="card"><h2>الروشتات</h2>' + rxHtml + '</section></div>' +
    '<section class="card danger-zone"><h2>حذف المريض</h2>' +
    '<p class="muted">هيتحذف المريض وكل مواعيده وزياراته وروشتاته نهائيًا.</p>' +
    '<button class="btn danger" data-act="del-patient" data-id="' + p.id + '">حذف المريض</button></section>');
}

function rxForm(r, pid, vid) {
  const p = byId(db.patients, pid);
  const meds = (r && r.meds && r.meds.length) ? r.meds : [{name:'', dose:'', freq:'', duration:'', instructions:''}];
  return page('روشتة', '#/patients',
    '<div class="page-head"><div><h1>روشتة — ' + esc(p ? p.name : '') + '</h1><p class="muted">' + fmtDateShort(today()) + '</p></div>' +
    '<div class="head-actions"><a class="btn ghost" href="#/patients/' + pid + '">‹ ملف المريض</a></div></div>' +
    '<form class="card form" data-form="rx">' +
    (r && r.id ? '<input type="hidden" name="id" value="' + r.id + '">' : '') +
    '<input type="hidden" name="patientId" value="' + pid + '">' +
    '<input type="hidden" name="visitId" value="' + (r && r.visitId || vid || 0) + '">' +
    '<div><label>التشخيص</label><textarea name="diagnosis" rows="2">' + esc(r ? r.diagnosis || '' : '') + '</textarea></div>' +
    '<label>الأدوية</label><div id="meds">' + meds.map(m => medRow(m)).join('') + '</div>' +
    '<button type="button" class="btn ghost sm" data-act="add-med">+ إضافة دواء</button>' +
    '<div class="mt"><label>ملاحظات وتعليمات</label><textarea name="notes" rows="2">' + esc(r ? r.notes || '' : '') + '</textarea></div>' +
    '<div class="actions"><button class="btn primary" type="submit">حفظ الروشتة</button>' +
    (r && r.id ? '<button type="button" class="btn ghost" data-act="print" data-id="' + r.id + '">طباعة / PDF</button>' : '') +
    '</div></form>');
}
function medRow(m) {
  m = m || {};
  return '<div class="medrow">' +
    ['name','dose','freq','duration','instructions'].map(k =>
      '<input name="med_' + k + '" placeholder="' + ({name:'اسم الدواء والتركيز', dose:'الجرعة', freq:'عدد المرات', duration:'المدة', instructions:'تعليمات (قبل/بعد الأكل)'}[k]) +
      '" value="' + esc(m[k] || '') + '">').join('') +
    '<button type="button" class="btn sm danger" data-act="del-med">✕</button></div>';
}

function viewNotes() {
  const rows = db.notes;
  return page('التنبيهات', '#/notes',
    '<div class="page-head"><div><h1>التنبيهات</h1><p class="muted">إشعارات عن المواعيد والروشتات</p></div>' +
    '<div class="head-actions"><button class="btn ghost" data-act="seen">تحديد الكل كمقروء</button></div></div>' +
    '<section class="card">' + (rows.length ?
      '<table class="tbl"><thead><tr><th>التنبيه</th><th>الوقت</th><th></th></tr></thead><tbody>' +
      rows.map(n => '<tr><td><b>' + esc(n.title) + '</b><div class="muted sm">' + esc(n.body) + '</div></td>' +
        '<td class="mono sm">' + esc(new Date(n.at).toLocaleString('ar-EG')) + '</td>' +
        '<td>' + (n.seen ? '' : '<span class="badge waiting">جديد</span>') + '</td></tr>').join('') +
      '</tbody></table>' : empty('مفيش تنبيهات لسه.')) + '</section>');
}

function viewSettings(msg) {
  const s = db.settings;
  return page('الإعدادات', '#/settings',
    (msg ? '<div class="flash ok">' + esc(msg) + '</div>' : '') +
    '<div class="page-head"><div><h1>الإعدادات</h1><p class="muted">بيانات العيادة اللي بتظهر في الروشتة</p></div></div>' +
    '<div class="grid2"><section class="card"><h2>بيانات العيادة</h2>' +
    '<form class="form" data-form="settings">' +
    '<div><label>اسم العيادة</label><input name="clinic" value="' + esc(s.clinic) + '"></div>' +
    '<div><label>اسم الطبيب</label><input name="doctor" value="' + esc(s.doctor) + '"></div>' +
    '<div><label>التخصص</label><input name="specialty" value="' + esc(s.specialty) + '"></div>' +
    '<div><label>تليفون العيادة</label><input name="phone" value="' + esc(s.phone) + '"></div>' +
    '<div><label>العنوان</label><input name="address" value="' + esc(s.address) + '"></div>' +
    '<div class="grid3"><div><label>بداية العمل</label><input type="time" name="workStart" value="' + hhmm(s.workStart) + '"></div>' +
    '<div><label>نهاية العمل</label><input type="time" name="workEnd" value="' + hhmm(s.workEnd) + '"></div>' +
    '<div><label>مدة الكشف</label><input type="number" name="slot" value="' + s.slot + '"></div></div>' +
    '<button class="btn primary" type="submit">حفظ</button></form></section>' +
    '<section class="card"><h2>النسخ الاحتياطي</h2>' +
    '<p class="muted">البيانات في المتصفح ده بس. نزّل نسخة كل فترة، ولو غيّرت الجهاز استوردها هنا.</p>' +
    '<div class="actions"><button class="btn ghost" data-act="export">تنزيل نسخة</button>' +
    '<button class="btn ghost" data-act="import">استيراد نسخة</button></div>' +
    '<input type="file" id="importFile" accept="application/json" style="display:none">' +
    '<h2 class="mt">بيانات تجريبية</h2>' +
    (db.patients.some(p => p.demo)
      ? '<p class="muted">فيه مرضى ومواعيد تجريبية. امسحها قبل ما تبدأ فعليًا.</p>' +
        '<button class="btn danger" data-act="clear-demo">مسح البيانات التجريبية</button>'
      : '<div class="muted sm">مفيش بيانات تجريبية.</div>') +
    '<h2 class="mt">كلمة السر</h2><button class="btn ghost" data-act="reset-pass">تغيير كلمة السر</button>' +
    '</section></div>');
}

/* ---------- printable prescription ---------- */
function rxSheet(r) {
  const p = byId(db.patients, r.patientId) || {name:''};
  const s = db.settings;
  const meta = [age(p.birthYear) ? 'السن: ' + age(p.birthYear) : '', p.phone ? 'ت: ' + esc(p.phone) : '',
    'التاريخ: ' + fmtDateShort(r.date || today())].filter(Boolean).join(' — ');
  return '<div class="sheet"><div class="band"><div class="logo">✚</div><h1>' + esc(s.clinic) + '</h1>' +
    '<div class="sub">' + esc(s.doctor) + ' · ' + esc(s.specialty) + '</div>' +
    '<div class="foot">' + esc(s.address || '') + (s.phone ? ' · ت: ' + esc(s.phone) : '') + '</div></div>' +
    '<div class="wrap"><div class="pbox"><div class="nm">المريض: ' + esc(p.name) + '</div>' +
    '<div class="meta">' + meta + '</div></div>' +
    '<h2 class="title">الروشتة الطبية</h2>' +
    (r.diagnosis ? '<div class="diag"><b>التشخيص:</b> ' + esc(r.diagnosis) + '</div>' : '') +
    '<table class="meds">' + r.meds.map((m, i) => '<tr><td class="idx"><span>' + ar(i + 1) + '</span></td><td>' +
      '<div class="mname">' + esc(m.name) + '</div><div class="det">' + esc([m.dose, m.freq, m.duration].filter(Boolean).join(' · ')) + '</div>' +
      (m.instructions ? '<div class="ins">' + esc(m.instructions) + '</div>' : '') + '</td></tr>').join('') + '</table>' +
    (r.notes ? '<div class="note"><b>ملاحظات:</b> ' + esc(r.notes) + '</div>' : '') +
    '<div class="sign"><div class="line">توقيع الطبيب</div><div class="name">' + esc(s.doctor) + '</div></div></div>' +
    '<div class="pagefoot">' + esc(s.clinic) + ' · ' + esc(s.doctor) + (s.phone ? ' · ' + esc(s.phone) : '') + '</div></div>';
}

/* ---------- router ---------- */
function route() {
  const raw = location.hash.replace(/^#/, '') || '/app';
  const [path, qs] = raw.split('?');
  const params = new URLSearchParams(qs || '');
  const root = document.getElementById('root');

  if (path === '/logout') { session = false; root.innerHTML = viewLogin(); return; }
  if (!session) { root.innerHTML = viewLogin(); return; }

  let m;
  if (path === '/app') root.innerHTML = viewApp();
  else if (path === '/appointments') root.innerHTML = viewAppointments(params);
  else if (path === '/patients') root.innerHTML = viewPatients(params);
  else if ((m = path.match(/^\/patients\/(\d+)$/))) root.innerHTML = viewPatient(m[1]);
  else if (path === '/rx/new') root.innerHTML = rxForm(null, params.get('pid'), params.get('vid'));
  else if ((m = path.match(/^\/rx\/(\d+)$/))) {
    const r = byId(db.rxs, m[1]);
    root.innerHTML = r ? rxForm(r, r.patientId, r.visitId) : page('غير موجود', '#/patients', '<div class="card">الروشتة مش موجودة.</div>');
  }
  else if (path === '/notes') { root.innerHTML = viewNotes(); db.notes.forEach(n => n.seen = true); persist(); }
  else if (path === '/settings') root.innerHTML = viewSettings(params.get('msg'));
  else root.innerHTML = viewApp();
}

/* ---------- actions ---------- */
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act, id = el.dataset.id;

  if (act === 'status') {
    const a = byId(db.appts, id); if (!a) return;
    a.status = el.dataset.st; note('تحديث موعد', (byId(db.patients, a.patientId) || {}).name + ' → ' + STATUS[a.status]);
    persist(); route();
  }
  if (act === 'del-appt') {
    if (!confirm('تحذف الموعد؟')) return;
    db.appts = db.appts.filter(a => +a.id !== +id); persist(); route();
  }
  if (act === 'del-patient') {
    const p = byId(db.patients, id);
    if (!confirm('هيتحذف ' + (p ? p.name : '') + ' وكل مواعيده وزياراته وروشتاته. متأكد؟')) return;
    db.patients = db.patients.filter(x => +x.id !== +id);
    db.appts = db.appts.filter(a => +a.patientId !== +id);
    db.visits = db.visits.filter(v => +v.patientId !== +id);
    db.rxs = db.rxs.filter(r => +r.patientId !== +id);
    persist(); location.hash = '#/patients'; route();
  }
  if (act === 'add-med') {
    document.getElementById('meds').insertAdjacentHTML('beforeend', medRow(null));
  }
  if (act === 'del-med') {
    const row = el.closest('.medrow');
    const box = document.getElementById('meds');
    if (box.querySelectorAll('.medrow').length > 1) row.remove();
    else row.querySelectorAll('input').forEach(i => i.value = '');
  }
  if (act === 'print') {
    const r = byId(db.rxs, id); if (!r) return;
    document.getElementById('print').innerHTML = rxSheet(r);
    window.print();
  }
  if (act === 'seen') { db.notes.forEach(n => n.seen = true); persist(); route(); }
  if (act === 'clear-demo') {
    if (!confirm('هتمسح المرضى والمواعيد التجريبية؟')) return;
    const ids = db.patients.filter(p => p.demo).map(p => +p.id);
    db.patients = db.patients.filter(p => !p.demo);
    db.appts = db.appts.filter(a => !ids.includes(+a.patientId));
    db.visits = db.visits.filter(v => !ids.includes(+v.patientId));
    db.rxs = db.rxs.filter(r => !ids.includes(+r.patientId));
    persist(); location.hash = '#/settings?msg=' + encodeURIComponent('اتمسحت البيانات التجريبية.'); route();
  }
  if (act === 'export') {
    const blob = new Blob([JSON.stringify(db, null, 2)], {type:'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'clinic-backup-' + today() + '.json';
    a.click();
  }
  if (act === 'import') document.getElementById('importFile').click();
  if (act === 'reset-pass') {
    const np = prompt('كلمة السر الجديدة (٦ حروف على الأقل)');
    if (!np || np.length < 6) return;
    db.pass = await sha(np); persist(); alert('اتغيرت كلمة السر.');
  }
});

document.addEventListener('change', e => {
  if (e.target.id !== 'importFile' || !e.target.files[0]) return;
  const fr = new FileReader();
  fr.onload = () => {
    try {
      const data = JSON.parse(fr.result);
      if (!data.patients) throw new Error('ملف غير صالح');
      db = data; load(); persist(); alert('اتسترادت النسخة.'); route();
    } catch (err) { alert('مش قادر أقرا الملف: ' + err.message); }
  };
  fr.readAsText(e.target.files[0]);
});

document.addEventListener('submit', async e => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  const kind = f.dataset.form;
  const v = k => (f.querySelector('[name="' + k + '"]') || {}).value || '';
  const root = document.getElementById('root');

  if (kind === 'login') {
    if (await sha(v('pass')) === db.pass) { session = true; route(); }
    else root.innerHTML = viewLogin('كلمة السر غلط.');
    return;
  }
  if (kind === 'setpass') {
    if (v('pass').length < 6) { root.innerHTML = viewLogin('كلمة السر قصيرة.'); return; }
    if (v('pass') !== v('pass2')) { root.innerHTML = viewLogin('كلمتين السر مش زي بعض.'); return; }
    db.pass = await sha(v('pass')); persist(); session = true; route();
    return;
  }
  if (kind === 'godate') { location.hash = '#/appointments?date=' + v('date'); route(); return; }
  if (kind === 'search') { location.hash = '#/patients?q=' + encodeURIComponent(v('q')); route(); return; }

  if (kind === 'appt') {
    const date = v('date'), start = toMin(v('time')), dur = +v('dur') || db.settings.slot, pid = +v('patientId');
    const id = +v('id') || 0;
    const clash = conflict(date, start, dur, id, pid);
    if (clash) { alert(clash); return; }
    if (id) {
      const a = byId(db.appts, id);
      Object.assign(a, {patientId:pid, date, start, dur, reason:v('reason'), status:v('status'), notes:v('notes')});
      note('موعد معدّل', (byId(db.patients, pid) || {}).name + ' — ' + fmtDateShort(date) + ' ' + fmtTime(start));
    } else {
      db.appts.push({id:newId(), patientId:pid, date, start, dur, reason:v('reason'), status:v('status'), notes:v('notes')});
      note('موعد جديد', (byId(db.patients, pid) || {}).name + ' — ' + fmtDateShort(date) + ' ' + fmtTime(start));
    }
    persist(); location.hash = '#/appointments?date=' + date; route(); return;
  }
  if (kind === 'patient') {
    const id = +v('id') || 0;
    const data = {name:v('name').trim(), phone:v('phone').trim(), gender:v('gender'), birthYear:+v('birthYear') || 0,
      address:v('address').trim(), chronic:v('chronic').trim(), allergies:v('allergies').trim(), notes:v('notes').trim()};
    if (!data.name) { alert('اكتب اسم المريض'); return; }
    if (id) { Object.assign(byId(db.patients, id), data); persist(); route(); }
    else { const p = Object.assign({id:newId(), demo:0}, data); db.patients.push(p); note('مريض جديد', p.name); persist(); location.hash = '#/patients/' + p.id; route(); }
    return;
  }
  if (kind === 'visit') {
    const pid = +v('patientId');
    const vs = {id:newId(), patientId:pid, date:today(), complaint:v('complaint').trim(), vitals:v('vitals').trim(),
      diagnosis:v('diagnosis').trim(), treatment:v('treatment').trim(), notes:v('notes').trim()};
    if (!vs.complaint && !vs.diagnosis) { alert('اكتب الشكوى أو التشخيص'); return; }
    db.visits.push(vs); persist(); route();
    if (confirm('اتحفظت الزيارة. تعمل روشتة للزيارة دي؟')) location.hash = '#/rx/new?pid=' + pid + '&vid=' + vs.id;
    route();
    return;
  }
  if (kind === 'rx') {
    const pid = +v('patientId');
    const meds = [];
    f.querySelectorAll('.medrow').forEach(row => {
      const g = k => (row.querySelector('[name="med_' + k + '"]') || {}).value || '';
      if (g('name').trim()) meds.push({name:g('name').trim(), dose:g('dose').trim(), freq:g('freq').trim(),
        duration:g('duration').trim(), instructions:g('instructions').trim()});
    });
    const id = +v('id') || 0;
    const payload = {patientId:pid, visitId:+v('visitId') || 0, date:today(), diagnosis:v('diagnosis').trim(),
      notes:v('notes').trim(), meds};
    let rx;
    if (id) { rx = byId(db.rxs, id); Object.assign(rx, payload); }
    else { rx = Object.assign({id:newId()}, payload); db.rxs.push(rx); }
    note(id ? 'روشتة معدّلة' : 'روشتة جديدة', (byId(db.patients, pid) || {}).name + ' — ' + fmtDateShort(today()));
    persist();
    location.hash = '#/rx/' + rx.id; route();
    document.getElementById('print').innerHTML = rxSheet(rx);
    setTimeout(() => window.print(), 150);
    return;
  }
  if (kind === 'settings') {
    Object.assign(db.settings, {clinic:v('clinic').trim(), doctor:v('doctor').trim(), specialty:v('specialty').trim(),
      phone:v('phone').trim(), address:v('address').trim(), workStart:toMin(v('workStart')),
      workEnd:toMin(v('workEnd')), slot:+v('slot') || 20});
    persist(); location.hash = '#/settings?msg=' + encodeURIComponent('تم حفظ الإعدادات.'); route();
    return;
  }
});

window.addEventListener('hashchange', route);
load();
route();
