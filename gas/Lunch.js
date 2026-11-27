/**
 * ============================================================
 *  Lunch.js — เมนูอาหารกลางวัน (งานโภชนาการ, role = lunch ในชีต Staff)
 * ============================================================
 *  ชีต Lunch: 1 วัน = 1 แถว (date, file_id, items, note, ai_image, created_by, updated_at, status)
 *    items = รายการอาหาร คั่นด้วยขึ้นบรรทัดใหม่ · ai_image = TRUE → แสดงป้าย "ภาพประกอบ"
 *  รูปเก็บในโฟลเดอร์ย่อย "เมนูอาหารกลางวัน" (Drive.js) · ลงล่วงหน้าได้ DAYS_AHEAD วัน แก้ไขได้ถึงวันนั้น
 *  วันไหนไม่มีเมนู = ไม่แสดง (ไม่ใช้เมนูของวันก่อน เพราะอาหารเปลี่ยนทุกวัน)
 * ============================================================
 */

const LUNCH = { DAYS_AHEAD: 30, ITEMS_MAX: 6, ITEM_MAX: 60, NOTE_MAX: 100, FOLDER: 'เมนูอาหารกลางวัน' };

function lunchRow_(r) {
  return {
    date: r.date, image: r.file_id ? imageUrl_(r.file_id) : '',
    items: String(r.items || '').split('\n').map(x => x.trim()).filter(Boolean),
    note: r.note || '', ai: r.ai_image !== 'FALSE'
  };
}

/** เมนูวันนี้ (แคช 5 นาที) หรือ null */
function lunchToday_() {
  const today = todayTh_(), key = 'lunch:' + today;
  const cache = CacheService.getScriptCache();
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit).menu;
  const r = sheetRows_('Lunch').rows.filter(x => x.date === today && x.status !== 'hidden')[0];
  const menu = r ? lunchRow_(r) : null;
  cache.put(key, JSON.stringify({ menu: menu }), 300);
  return menu;
}

/** หน้าจัดการ: วันเปิดเรียน (จ.–ศ.) ตั้งแต่วันนี้ถึง DAYS_AHEAD วัน */
function lunchList_(session) {
  requireRole_(session, 'lunch');
  const today = todayTh_();
  const byDate = {};
  sheetRows_('Lunch').rows.forEach(r => { byDate[r.date] = r; });
  const days = [];
  for (let i = 0; i <= LUNCH.DAYS_AHEAD; i++) {
    const d = addDays_(today, i);
    const dow = new Date(d + 'T00:00:00Z').getUTCDay();
    if (dow === 0 || dow === 6) continue;
    const r = byDate[d];
    days.push(r ? Object.assign(lunchRow_(r), { hidden: r.status === 'hidden' }) : { date: d, image: '', items: [], note: '', ai: true });
  }
  return { today: today, days: days, limits: LUNCH };
}

function lunchSave_(session, p) {
  requireRole_(session, 'lunch');
  const date = String(p.date || ''), today = todayTh_();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today || date > addDays_(today, LUNCH.DAYS_AHEAD)) {
    throw new AppError('BAD', 'เลือกวันได้ตั้งแต่วันนี้ถึง ' + LUNCH.DAYS_AHEAD + ' วันข้างหน้า');
  }
  const items = (Array.isArray(p.items) ? p.items : String(p.items || '').split('\n'))
    .map(x => cleanText_(x, LUNCH.ITEM_MAX, 'ชื่อรายการอาหาร')).filter(Boolean);
  if (!items.length) throw new AppError('BAD', 'กรุณาใส่รายการอาหารอย่างน้อย 1 รายการ');
  if (items.length > LUNCH.ITEMS_MAX) throw new AppError('BAD', 'ใส่ได้ไม่เกิน ' + LUNCH.ITEMS_MAX + ' รายการ');
  const note = cleanText_(p.note, LUNCH.NOTE_MAX, 'หมายเหตุ');

  const t = sheetRows_('Lunch');
  const old = t.rows.filter(r => r.date === date)[0];
  let fileId = old ? old.file_id : '';
  if (p.image) fileId = saveImage_(LUNCH.FOLDER, p.image, 'lunch-' + date, fileId);

  const rec = {
    date: "'" + date, file_id: fileId, items: items.join('\n'), note: note,
    ai_image: p.ai === false ? 'FALSE' : 'TRUE', created_by: "'" + session.sid, updated_at: new Date(),
    status: old ? old.status || 'active' : 'active'
  };
  const headers = t.sh.getRange(1, 1, 1, t.sh.getLastColumn()).getDisplayValues()[0];
  const row = headers.map(h => (h in rec ? rec[h] : (old ? old[h] || '' : '')));
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (old) t.sh.getRange(old._row, 1, 1, row.length).setValues([row]);
    else t.sh.appendRow(row);
  } finally { lock.releaseLock(); }
  CacheService.getScriptCache().remove('lunch:' + today);
  audit_(session.sid, old ? 'lunch_update' : 'lunch_add', 'lunch', 'google', date);
  return lunchList_(session);
}

function lunchDelete_(session, p) {
  requireRole_(session, 'lunch');
  const date = String(p.date || '');
  if (date < todayTh_()) throw new AppError('BAD', 'ลบได้เฉพาะเมนูของวันนี้หรือวันข้างหน้า');
  const t = sheetRows_('Lunch');
  const old = t.rows.filter(r => r.date === date)[0];
  if (old) {
    trashFile_(old.file_id);
    t.sh.deleteRow(old._row);
    CacheService.getScriptCache().remove('lunch:' + todayTh_());
    audit_(session.sid, 'lunch_delete', 'lunch', 'google', date);
  }
  return lunchList_(session);
}
