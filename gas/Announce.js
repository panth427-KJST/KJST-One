/**
 * ============================================================
 *  Announce.js — ระบบประกาศ (ใช้ร่วมกัน 2 แหล่ง)
 * ============================================================
 *  council : ประกาศจากสภานักเรียน  (ชีต Announcements)  ผู้โพสต์ = role council
 *  school  : ประกาศจากโรงเรียน     (ชีต SchoolNews)     ผู้โพสต์ = แอดมิน
 *  ทุกประกาศมีเวลาเริ่ม/หมดอายุ 'yyyy-MM-dd HH:mm' (เวลาไทย) · แสดงเฉพาะ status active/ว่าง
 *  (hidden = ซ่อน, pending/rejected = ประกาศสภาที่รอ/ไม่ผ่านการอนุมัติของครูที่ปรึกษา — ดู Council.js)
 *  SchoolNews เพิ่ม audience (ว่าง = ทุกคน หรือ "ม.6" / "ม.4,ม.5/2") และ level (normal | urgent)
 *  ประกาศเป็นข้อความ และ/หรือ รูป (file_id) — รูปเก็บในโฟลเดอร์ย่อย "รูปประกาศ" (ย่อจากเครื่องไม่เกิน 1600 px)
 *  เขียนแถวโดยอ้างชื่อหัวตาราง (ไม่อ้างตำแหน่งคอลัมน์)
 * ============================================================
 */

const ANN_SRC = {
  council: { sheet: 'Announcements', cache: 'ann', maxDays: 30, show: 3, label: 'council' },
  school: { sheet: 'SchoolNews', cache: 'ann_school', maxDays: 90, show: 5, label: 'school' }
};
const ANN_TITLE_MAX = 80, ANN_BODY_MAX = 500, ANN_FOLDER = 'รูปประกาศ', ANN_IMG_W = 1600;

/** ประกาศที่กำลังแสดง (ใหม่สุดก่อน, urgent ขึ้นก่อน) — student ใช้กรอง audience */
function annActive_(src, student) {
  const S = ANN_SRC[src];
  const cache = CacheService.getScriptCache();
  let list = cache.get(S.cache);
  if (list) {
    list = JSON.parse(list);
  } else {
    const now = nowTh_();
    list = sheetRows_(S.sheet).rows
      .filter(r => isPublished_(r.status) && (r.title || r.file_id) && r.publish_at <= now && now < r.expire_at)
      .sort((a, b) => (b.level === 'urgent') - (a.level === 'urgent') || b.publish_at.localeCompare(a.publish_at))
      .map(r => ({ title: r.title, body: r.body, image: r.file_id ? imageUrl_(r.file_id, ANN_IMG_W) : '', at: r.publish_at, level: r.level || 'normal', audience: r.audience || '' }));
    cache.put(S.cache, JSON.stringify(list), 60); // 1 นาที ให้ขึ้น/ลงตรงเวลา
  }
  return list
    .filter(a => audienceMatch_(a.audience, student))
    .slice(0, S.show)
    .map(a => ({ title: a.title, body: a.body, image: a.image || '', level: a.level }));
}

/** audience ว่าง = ทุกคน, "ม.6" = ทั้งระดับ, "ม.6/1" = ห้องเดียว (คั่นหลายค่าด้วย ,) */
function audienceMatch_(aud, student) {
  const list = String(aud || '').split(',').map(x => x.trim()).filter(Boolean);
  if (!list.length || list.indexOf('ทั้งหมด') >= 0) return true;
  const room = String((student && student.classRoom) || '');
  return list.some(t => room === t || room.indexOf(t + '/') === 0);
}

/** รายการทั้งหมดสำหรับหน้าจัดการ (ซ่อนที่หมดอายุเกิน 7 วัน) */
function annManageList_(src) {
  const now = nowTh_(), cut = addDays_(todayTh_(), -7);
  return sheetRows_(ANN_SRC[src].sheet).rows
    .filter(r => r.id && r.expire_at > cut)
    .sort((a, b) => b.publish_at.localeCompare(a.publish_at))
    .map(r => ({
      id: r.id, title: r.title, body: r.body, image: r.file_id ? imageUrl_(r.file_id, ANN_IMG_W) : '', publishAt: r.publish_at, expireAt: r.expire_at,
      audience: r.audience || '', level: r.level || 'normal', note: r.review_note || '', by: r.approved_by || '',
      state: r.status === 'hidden' ? 'hidden' : r.status === 'pending' ? 'pending' : r.status === 'rejected' ? 'rejected'
        : now < r.publish_at ? 'scheduled' : now < r.expire_at ? 'live' : 'expired'
    }));
}

/** extra = ฟิลด์เพิ่ม/ทับ เช่น status/approved_by จากระบบอนุมัติของสภานักเรียน */
function annSave_(src, actor, method, p, extra) {
  const S = ANN_SRC[src];
  const title = cleanText_(p.title, ANN_TITLE_MAX, 'หัวเรื่อง');
  const body = String(p.body || '').trim();
  const willHaveImage = !!p.image || (!!p.id && !p.removeImage && sheetRows_(S.sheet).rows.some(r => r.id === String(p.id) && r.file_id));
  if (!title && !willHaveImage) throw new AppError('BAD', 'กรุณาใส่หัวเรื่อง หรือเลือกรูปประกาศ');
  if (body.length > ANN_BODY_MAX) throw new AppError('BAD', 'เนื้อหายาวเกิน ' + ANN_BODY_MAX + ' ตัวอักษร');
  const pub = normTime_(p.publishAt), exp = normTime_(p.expireAt);
  if (exp <= pub) throw new AppError('BAD', 'เวลาลบประกาศต้องหลังเวลาประกาศ');
  if (exp.slice(0, 10) > addDays_(pub.slice(0, 10), S.maxDays)) throw new AppError('BAD', 'แสดงประกาศได้นานสุด ' + S.maxDays + ' วัน');
  if (exp <= nowTh_()) throw new AppError('BAD', 'เวลาลบประกาศผ่านไปแล้ว');

  const t = sheetRows_(S.sheet);
  const old = p.id ? t.rows.filter(r => r.id === String(p.id))[0] : null;
  const id = old ? old.id : Utilities.getUuid().slice(0, 8);
  let fileId = old ? old.file_id || '' : '';
  if (p.image) fileId = saveImage_(ANN_FOLDER, p.image, 'ann-' + src + '-' + id, fileId);
  else if (p.removeImage && fileId) { trashFile_(fileId); fileId = ''; }
  const rec = {
    file_id: fileId,
    id: "'" + id, title: title, body: body, publish_at: "'" + pub, expire_at: "'" + exp,
    audience: cleanText_(p.audience, 60, 'กลุ่มผู้รับ'), level: p.level === 'urgent' ? 'urgent' : 'normal',
    created_by: "'" + actor, updated_at: new Date(), status: old ? old.status || 'active' : 'active'
  };
  if (extra) Object.assign(rec, extra);
  const headers = t.sh.getRange(1, 1, 1, t.sh.getLastColumn()).getDisplayValues()[0];
  if (fileId && headers.indexOf('file_id') < 0) throw new AppError('CONFIG', 'ชีต ' + S.sheet + ' ยังไม่มีคอลัมน์ file_id — รัน setup ใหม่');
  const row = headers.map(h => keepText_(h in rec ? rec[h] : (old ? old[h] || '' : '')));
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (old) t.sh.getRange(old._row, 1, 1, row.length).setValues([row]);
    else t.sh.appendRow(row);
  } finally { lock.releaseLock(); }
  CacheService.getScriptCache().remove(S.cache);
  audit_(actor, old ? 'announce_update' : 'announce_add', S.label, method, id);
}

function annDelete_(src, actor, method, id) {
  const S = ANN_SRC[src];
  const t = sheetRows_(S.sheet);
  const old = t.rows.filter(r => r.id === String(id || ''))[0];
  if (!old) return;
  trashFile_(old.file_id);
  t.sh.deleteRow(old._row);
  CacheService.getScriptCache().remove(S.cache);
  audit_(actor, 'announce_delete', S.label, method, old.id);
}
