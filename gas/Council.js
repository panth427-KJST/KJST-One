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
 * ============================================================
 */

const COUNCIL = {
  ROLE: 'council',
  GREET_DAYS_AHEAD: 14,
  MSG_MAX: 120,
  TITLE_MAX: 80,
  BODY_MAX: 500,
  ANN_MAX_DAYS: 30,
  ANN_SHOW: 3,
  IMG_MAX_BYTES: 2 * 1024 * 1024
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

function requireCouncil_(session) {
  if (rolesOf_(session.sid).indexOf(COUNCIL.ROLE) < 0) throw new AppError('FORBIDDEN', 'เฉพาะสภานักเรียนเท่านั้น');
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
  CacheService.getScriptCache().removeAll(['ann', 'greet:' + todayTh_()]);
}

/* ==================== รูปทักทาย ==================== */

/** รูปที่แสดงวันนี้: วันที่ล่าสุดที่ ≤ วันนี้ (ไม่มีรูปใหม่ = ใช้รูปเดิม) */
function councilGreeting_() {
  const today = todayTh_();
  let best = null;
  sheetRows_('Greetings').rows.forEach(r => {
    if (r.status === 'hidden' || !r.file_id || !r.date || r.date > today) return;
    if (!best || r.date > best.date) best = r;
  });
  return best ? { text: best.message, by: best.by, image: imageUrl_(best.file_id), date: best.date } : null;
}

function imageUrl_(fileId) {
  return 'https://lh3.googleusercontent.com/d/' + encodeURIComponent(fileId) + '=w900';
}

function greetingFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('GREETING_FOLDER_ID');
  if (id) return DriveApp.getFolderById(id);
  const folder = DriveApp.createFolder('KJST One — รูปทักทาย');
  props.setProperty('GREETING_FOLDER_ID', folder.getId());
  return folder;
}

function greetingSave_(session, p) {
  requireCouncil_(session);
  const date = String(p.date || '');
  const today = todayTh_();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today || date > addDays_(today, COUNCIL.GREET_DAYS_AHEAD)) {
    throw new AppError('BAD', 'เลือกวันได้ตั้งแต่วันนี้ถึง ' + COUNCIL.GREET_DAYS_AHEAD + ' วันข้างหน้า');
  }
  const message = cleanText_(p.message, COUNCIL.MSG_MAX, 'ข้อความ');
  const t = sheetRows_('Greetings');
  const old = t.rows.filter(r => r.date === date)[0];

  let fileId = old ? old.file_id : '';
  if (p.image) {
    const m = String(p.image).match(/^data:(image\/(jpeg|png|webp));base64,(.+)$/);
    if (!m) throw new AppError('BAD', 'ไฟล์รูปไม่ถูกต้อง');
    const bytes = Utilities.base64Decode(m[3]);
    if (bytes.length > COUNCIL.IMG_MAX_BYTES) throw new AppError('BAD', 'รูปใหญ่เกินไป');
    const blob = Utilities.newBlob(bytes, m[1], 'greeting-' + date + '.' + (m[2] === 'jpeg' ? 'jpg' : m[2]));
    const file = greetingFolder_().createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    if (fileId) { try { DriveApp.getFileById(fileId).setTrashed(true); } catch (e) { /* ไฟล์เดิมอาจถูกลบไปแล้ว */ } }
    fileId = file.getId();
  }
  if (!fileId) throw new AppError('BAD', 'กรุณาเลือกรูป');

  const by = roleInfo_(session.sid).name || 'สภานักเรียน';
  const row = ["'" + date, fileId, message, by, "'" + session.sid, new Date(), 'active'];
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (old) t.sh.getRange(old._row, 1, 1, row.length).setValues([row]);
    else t.sh.appendRow(row);
  } finally { lock.releaseLock(); }
  clearCouncilCache_();
  audit_(session.sid, old ? 'greeting_update' : 'greeting_add', 'council', session.method, date);
  return councilList_(session);
}

function greetingDelete_(session, p) {
  requireCouncil_(session);
  const date = String(p.date || '');
  if (date < todayTh_()) throw new AppError('BAD', 'ลบได้เฉพาะรูปของวันนี้หรือวันข้างหน้า');
  const t = sheetRows_('Greetings');
  const old = t.rows.filter(r => r.date === date)[0];
  if (old) {
    try { DriveApp.getFileById(old.file_id).setTrashed(true); } catch (e) { /* ไม่เป็นไร */ }
    t.sh.deleteRow(old._row);
    clearCouncilCache_();
    audit_(session.sid, 'greeting_delete', 'council', session.method, date);
  }
  return councilList_(session);
}

/* ==================== ประกาศ ==================== */

/** ประกาศที่กำลังแสดง (เรียงใหม่สุดก่อน) */
function activeAnnouncements_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('ann');
  if (hit) return JSON.parse(hit);
  const now = nowTh_();
  const out = sheetRows_('Announcements').rows
    .filter(r => r.status !== 'hidden' && r.publish_at <= now && now < r.expire_at)
    .sort((a, b) => b.publish_at.localeCompare(a.publish_at))
    .slice(0, COUNCIL.ANN_SHOW)
    .map(r => ({ title: r.title, body: r.body, at: r.publish_at }));
  cache.put('ann', JSON.stringify(out), 60); // 1 นาที เพื่อให้ประกาศตามเวลาขึ้น/ลงตรงเวลา
  return out;
}

function announceSave_(session, p) {
  requireCouncil_(session);
  const title = cleanText_(p.title, COUNCIL.TITLE_MAX, 'หัวเรื่อง');
  const body = String(p.body || '').trim();
  if (!title) throw new AppError('BAD', 'กรุณาใส่หัวเรื่อง');
  if (body.length > COUNCIL.BODY_MAX) throw new AppError('BAD', 'เนื้อหายาวเกิน ' + COUNCIL.BODY_MAX + ' ตัวอักษร');
  const pub = normTime_(p.publishAt), exp = normTime_(p.expireAt);
  if (exp <= pub) throw new AppError('BAD', 'เวลาลบประกาศต้องหลังเวลาประกาศ');
  if (exp.slice(0, 10) > addDays_(pub.slice(0, 10), COUNCIL.ANN_MAX_DAYS)) throw new AppError('BAD', 'แสดงประกาศได้นานสุด ' + COUNCIL.ANN_MAX_DAYS + ' วัน');
  if (exp <= nowTh_()) throw new AppError('BAD', 'เวลาลบประกาศผ่านไปแล้ว');

  const t = sheetRows_('Announcements');
  const old = p.id ? t.rows.filter(r => r.id === String(p.id))[0] : null;
  const id = old ? old.id : Utilities.getUuid().slice(0, 8);
  const row = ["'" + id, title, body, "'" + pub, "'" + exp, "'" + session.sid, new Date(), old ? old.status || 'active' : 'active'];
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (old) t.sh.getRange(old._row, 1, 1, row.length).setValues([row]);
    else t.sh.appendRow(row);
  } finally { lock.releaseLock(); }
  clearCouncilCache_();
  audit_(session.sid, old ? 'announce_update' : 'announce_add', 'council', session.method, id);
  return councilList_(session);
}

function announceDelete_(session, p) {
  requireCouncil_(session);
  const t = sheetRows_('Announcements');
  const old = t.rows.filter(r => r.id === String(p.id || ''))[0];
  if (old) {
    t.sh.deleteRow(old._row);
    clearCouncilCache_();
    audit_(session.sid, 'announce_delete', 'council', session.method, old.id);
  }
  return councilList_(session);
}

/* ==================== หน้าจัดการ ==================== */

function councilList_(session) {
  requireCouncil_(session);
  const today = todayTh_();
  const byDate = {};
  sheetRows_('Greetings').rows.forEach(r => { byDate[r.date] = r; });
  const days = [];
  for (let i = 0; i <= COUNCIL.GREET_DAYS_AHEAD; i++) {
    const d = addDays_(today, i), r = byDate[d];
    days.push({ date: d, image: r && r.file_id ? imageUrl_(r.file_id) : '', message: r ? r.message : '', hidden: r ? r.status === 'hidden' : false });
  }
  const now = nowTh_();
  const ann = sheetRows_('Announcements').rows
    .filter(r => r.expire_at > addDays_(today, -7))  // ซ่อนประกาศที่หมดอายุเกิน 7 วัน
    .sort((a, b) => b.publish_at.localeCompare(a.publish_at))
    .map(r => ({
      id: r.id, title: r.title, body: r.body, publishAt: r.publish_at, expireAt: r.expire_at,
      state: r.status === 'hidden' ? 'hidden' : now < r.publish_at ? 'scheduled' : now < r.expire_at ? 'live' : 'expired'
    }));
  return { today: today, current: councilGreeting_(), days: days, announcements: ann, limits: COUNCIL };
}
