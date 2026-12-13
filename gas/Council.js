/**
 * ============================================================
 *  Council.js — สภานักเรียน: รูปทักทายประจำวัน + ประกาศ
 * ============================================================
 *  สิทธิ์: ชีต Roles (student_id, role, display_name) role = council
 *        display_name = ชื่อที่แสดงใต้รูป เช่น "จีรพัฒน์ · ประธานนักเรียน"
 *  รูป: ย่อที่หน้าเว็บ → อัปโหลดเป็น base64 → เก็บในโฟลเดอร์ Drive (แชร์แบบมีลิงก์)
 *       แสดงผ่าน https://lh3.googleusercontent.com/d/<id>=w900 (CDN ของ Google)
 *  ตารางรูป: ชีต Greetings 1 วัน = 1 แถว, ตั้งล่วงหน้าได้ไม่เกิน GREET_DAYS_AHEAD วัน
 *            วันที่ไม่มีรูป → แสดงรูปล่าสุดก่อนหน้า
 *  ประกาศ: ชีต Announcements มีเวลาเริ่ม/หมดอายุ (yyyy-MM-dd HH:mm เวลาไทย)
 *
 *  ผู้ใช้ 2 แบบ:
 *    - นักเรียน role council (ชีต Roles) → บันทึกแล้วสถานะ pending ต้องรอครูอนุมัติก่อนแสดง
 *    - ครูที่ปรึกษาสภานักเรียน (ชีต Staff role council, เข้าด้วย Google) / admin
 *      → บันทึกแล้วแสดงทันที และอนุมัติ/ไม่อนุมัติงานของนักเรียนได้ (councilReview)
 *  status: active (แสดง) | pending (รออนุมัติ) | rejected (ไม่อนุมัติ + review_note) | hidden
 *          แถวเก่าที่ status ว่าง = active
 * ============================================================
 */

const COUNCIL = {
  ROLE: 'council',
  GREET_DAYS_AHEAD: 14,
  MSG_MAX: 120,
  TITLE_MAX: 80,
  BODY_MAX: 500,
  ANN_MAX_DAYS: 30,   // ต้องตรงกับ ANN_SRC.council ใน Announce.js
  ANN_SHOW: 3
};

/* ==================== สิทธิ์ ==================== */

function roleInfo_(sid) {
  const cache = CacheService.getScriptCache();
  let map = cache.get('roles');
  if (map) {
    map = JSON.parse(map);
  } else {
    map = {};
    const sh = portalDb_().getSheetByName('Roles');
    if (sh) sh.getDataRange().getDisplayValues().slice(1).forEach(r => {
      const id = String(r[0]).trim();
      if (!id) return;
      map[id] = map[id] || { roles: [], name: '' };
      map[id].roles.push(String(r[1]).trim());
      if (r[2]) map[id].name = String(r[2]).trim();
    });
    cache.put('roles', JSON.stringify(map), CONFIG.CACHE_SECONDS);
  }
  return map[sid] || { roles: [], name: '' };
}

function rolesOf_(sid) { return roleInfo_(sid).roles; }

/** ผู้ใช้หน้าสภานักเรียน → { teacher, canReview, name } */
function requireCouncil_(session) {
  if (session.staff) {
    requireRole_(session, COUNCIL.ROLE);   // ครูที่ปรึกษาสภา (admin ผ่าน)
    return { teacher: true, canReview: true, name: session.name || 'ครูที่ปรึกษาสภานักเรียน' };
  }
  if (rolesOf_(session.sid).indexOf(COUNCIL.ROLE) < 0) throw new AppError('FORBIDDEN', 'เฉพาะสภานักเรียนเท่านั้น');
  return { teacher: false, canReview: false, name: roleInfo_(session.sid).name || 'สภานักเรียน' };
}

/** แสดงต่อสาธารณะได้หรือไม่ (ว่าง = แถวเก่าก่อนมีระบบอนุมัติ) */
function isPublished_(status) { return !status || status === 'active'; }

/** เขียนแถวโดยอ้างชื่อหัวตาราง (คอลัมน์ที่ชีตยังไม่มีจะถูกข้าม) */
function writeByHeader_(t, old, rec) {
  const headers = t.sh.getRange(1, 1, 1, t.sh.getLastColumn()).getDisplayValues()[0];
  const row = headers.map(h => keepText_(h in rec ? rec[h] : (old ? old[h] || '' : '')));
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (old) t.sh.getRange(old._row, 1, 1, row.length).setValues([row]);
    else t.sh.appendRow(row);
  } finally { lock.releaseLock(); }
}

/**
 * ข้อความที่ขึ้นต้นด้วย 0 แล้วตามด้วยตัวเลข (รหัสนักเรียน 06731) → เติม ' นำหน้า
 * กันชีตแปลงเป็นตัวเลขแล้วเลข 0 หาย ตอนเขียนค่าเดิมของแถวกลับลงไป (บั๊ก 13 ธ.ค. 2569)
 */
function keepText_(v) {
  return typeof v === 'string' && /^0\d+$/.test(v) ? "'" + v : v;
}

/* ==================== เวลา ==================== */

function nowTh_() { return Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm'); }
function todayTh_() { return nowTh_().slice(0, 10); }
function addDays_(ymd, n) {
  const d = new Date(ymd + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** '2026-11-27T08:30' หรือ '2026-11-27 08:30' → '2026-11-27 08:30' */
function normTime_(v) {
  const m = String(v || '').match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  if (!m) throw new AppError('BAD', 'รูปแบบวันเวลาไม่ถูกต้อง');
  return m[1] + ' ' + m[2];
}
function cleanText_(v, max, label) {
  const s = String(v || '').replace(/\s+/g, ' ').trim();
  if (s.length > max) throw new AppError('BAD', label + 'ยาวเกิน ' + max + ' ตัวอักษร');
  return s;
}

/* ==================== ชีต ==================== */

function sheetRows_(name) {
  const sh = portalDb_().getSheetByName(name);
  if (!sh) throw new AppError('SETUP', 'ยังไม่มีชีต ' + name + ' (รัน setup อีกครั้ง)');
  const v = sh.getDataRange().getDisplayValues();
  const h = v[0];
  return {
    sh: sh,
    rows: v.slice(1).map((r, i) => {
      const o = { _row: i + 2 };
      h.forEach((k, j) => { o[k] = String(r[j]).trim(); });
      return o;
    })
  };
}

function clearCouncilCache_() {
  CacheService.getScriptCache().removeAll(['greet:' + todayTh_()]);
}

/* ==================== รูปทักทาย ==================== */

/** รูปที่แสดงวันนี้: วันที่ล่าสุดที่ ≤ วันนี้ (ไม่มีรูปใหม่ = ใช้รูปเดิม) */
function councilGreeting_() {
  const today = todayTh_();
  let best = null;
  sheetRows_('Greetings').rows.forEach(r => {
    if (!isPublished_(r.status) || !r.file_id || !r.date || r.date > today) return;
    if (!best || r.date > best.date) best = r;
  });
  return best ? { text: best.message, by: best.by, image: imageUrl_(best.file_id), date: best.date } : null;
}

function greetingSave_(session, p) {
  const me = requireCouncil_(session);
  const date = String(p.date || '');
  const today = todayTh_();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today || date > addDays_(today, COUNCIL.GREET_DAYS_AHEAD)) {
    throw new AppError('BAD', 'เลือกวันได้ตั้งแต่วันนี้ถึง ' + COUNCIL.GREET_DAYS_AHEAD + ' วันข้างหน้า');
  }
  const message = cleanText_(p.message, COUNCIL.MSG_MAX, 'ข้อความ');
  const t = sheetRows_('Greetings');
  const old = t.rows.filter(r => r.date === date)[0];

  let fileId = old ? old.file_id : '';
  if (p.image) fileId = saveImage_('รูปทักทาย', p.image, 'greeting-' + date, fileId);
  if (!fileId) throw new AppError('BAD', 'กรุณาเลือกรูป');

  writeByHeader_(t, old, Object.assign({
    date: "'" + date, file_id: fileId, message: message, by: me.teacher && old && old.by ? old.by : me.name,
    created_by: "'" + session.sid, updated_at: new Date()
  }, reviewFields_(me)));
  clearCouncilCache_();
  audit_(session.sid, old ? 'greeting_update' : 'greeting_add', 'council', session.method, date + (me.canReview ? '' : ' (pending)'));
  return councilList_(session);
}

function greetingDelete_(session, p) {
  requireCouncil_(session);
  const date = String(p.date || '');
  if (date < todayTh_()) throw new AppError('BAD', 'ลบได้เฉพาะรูปของวันนี้หรือวันข้างหน้า');
  const t = sheetRows_('Greetings');
  const old = t.rows.filter(r => r.date === date)[0];
  if (old) {
    trashFile_(old.file_id);
    t.sh.deleteRow(old._row);
    clearCouncilCache_();
    audit_(session.sid, 'greeting_delete', 'council', session.method, date);
  }
  return councilList_(session);
}

/* ==================== ประกาศ (โค้ดหลักอยู่ใน Announce.js) ==================== */

function activeAnnouncements_(student) { return annActive_('council', student); }

function announceSave_(session, p) {
  const me = requireCouncil_(session);
  annSave_('council', session.sid, session.method, { id: p.id, title: p.title, body: p.body, publishAt: p.publishAt, expireAt: p.expireAt, image: p.image, removeImage: p.removeImage }, reviewFields_(me));
  return councilList_(session);
}

function announceDelete_(session, p) {
  requireCouncil_(session);
  annDelete_('council', session.sid, session.method, p.id);
  return councilList_(session);
}

/* ==================== อนุมัติ (ครูที่ปรึกษาสภานักเรียน) ==================== */

/** ครูบันทึก = อนุมัติในตัว · นักเรียนบันทึก/แก้ = กลับไปรออนุมัติ */
function reviewFields_(me) {
  return me.canReview
    ? { status: 'active', approved_by: me.name, approved_at: new Date(), review_note: '' }
    : { status: 'pending', approved_by: '', approved_at: '', review_note: '' };
}

/** p = { kind: 'greeting' | 'announce', key: วันที่หรือ id, decision: 'approve' | 'reject', note } */
function councilReview_(session, p) {
  const me = requireCouncil_(session);
  if (!me.canReview) throw new AppError('FORBIDDEN', 'เฉพาะครูที่ปรึกษาสภานักเรียน');
  const approve = p.decision === 'approve';
  if (!approve && p.decision !== 'reject') throw new AppError('BAD', 'คำสั่งไม่ถูกต้อง');
  const note = cleanText_(p.note, COUNCIL.MSG_MAX, 'เหตุผล');
  const greeting = p.kind === 'greeting';
  const t = sheetRows_(greeting ? 'Greetings' : 'Announcements');
  const key = String(p.key || '');
  const old = t.rows.filter(r => (greeting ? r.date : r.id) === key)[0];
  if (!old) throw new AppError('NOT_FOUND', 'ไม่พบรายการ (อาจถูกลบแล้ว)');
  writeByHeader_(t, old, { status: approve ? 'active' : 'rejected', approved_by: approve ? me.name : '', approved_at: approve ? new Date() : '', review_note: approve ? '' : note });
  if (greeting) clearCouncilCache_(); else CacheService.getScriptCache().remove(ANN_SRC.council.cache);
  audit_(session.sid, (greeting ? 'greeting_' : 'announce_') + (approve ? 'approve' : 'reject'), 'council', session.method, key);
  return councilList_(session);
}

/* ==================== หน้าจัดการ ==================== */

function councilList_(session) {
  const me = requireCouncil_(session);
  const today = todayTh_();
  const byDate = {};
  sheetRows_('Greetings').rows.forEach(r => { byDate[r.date] = r; });
  const days = [];
  for (let i = 0; i <= COUNCIL.GREET_DAYS_AHEAD; i++) {
    const d = addDays_(today, i), r = byDate[d];
    days.push({
      date: d, image: r && r.file_id ? imageUrl_(r.file_id) : '', message: r ? r.message : '', by: r ? r.by : '',
      hidden: r ? r.status === 'hidden' : false, status: r ? (isPublished_(r.status) ? 'active' : r.status) : '', note: r ? r.review_note || '' : ''
    });
  }
  const ann = annManageList_('council');
  const pending = days.filter(d => d.status === 'pending').length + ann.filter(a => a.state === 'pending').length;
  return { today: today, me: me, pending: pending, current: councilGreeting_(), days: days, announcements: ann, limits: COUNCIL };
}
