/**
 * ============================================================
 *  Reset.js — คำขอรีเซ็ตรหัสผ่าน
 * ============================================================
 *  1) นักเรียนกด "ลืมรหัสผ่าน?" กรอกเลขประจำตัวนักเรียน (หรือเลขประจำตัวประชาชน) → บันทึกคำขอ (public)
 *     ตอบข้อความเดียวกันเสมอ ไม่บอกว่ามีนักเรียนคนนี้หรือไม่ (กันการสุ่มเลข)
 *  2) สภานักเรียน (role council) หรือแอดมิน เห็นคำขอที่รออยู่ → นักเรียนมาแสดงตัวพร้อมบัตร → กดรีเซ็ต
 *  3) รีเซ็ต = ลบ hash เดิม ตั้ง reset=TRUE → นักเรียนเข้าด้วยวันเกิด 8 หลัก แล้วต้องตั้งรหัสใหม่
 *  ชีต ResetRequests: id, student_id, requested_at, status (pending|done|rejected), handled_by, handled_at
 *  ไม่เก็บ/ไม่ส่ง เลขประจำตัวประชาชน วันเกิด หรือรหัสผ่านใด ๆ ไปหน้าเว็บ
 * ============================================================
 */

const RESET = { SHEET: 'ResetRequests', GLOBAL_PER_10MIN: 60, SHOW_DONE_DAYS: 3 };
const RESET_MSG = 'บันทึกคำขอแล้ว กรุณาติดต่อสภานักเรียน พร้อมบัตรนักเรียนเพื่อยืนยันตัวตน';

/** public: บันทึกคำขอ */
function resetRequest_(p) {
  const raw = digits_(p && p.id);
  if (raw.length !== 5 && raw.length !== 13) throw new AppError('BAD', 'กรอกเลขประจำตัวนักเรียน 5 หลัก หรือเลขประจำตัวประชาชน 13 หลัก');
  const c = CacheService.getScriptCache();
  const n = Number(c.get('rr:g') || 0);
  if (n >= RESET.GLOBAL_PER_10MIN) throw new AppError('BUSY', 'มีคำขอจำนวนมาก กรุณาลองใหม่ภายหลัง');
  c.put('rr:g', String(n + 1), 600);

  const found = raw.length === 13 ? findByNationalId_(raw) : findById_(raw);
  if (!found) return { message: RESET_MSG };          // ไม่บอกว่าไม่พบ
  const sid = found.student.id;
  const t = sheetRows_(RESET.SHEET);
  if (t.rows.some(r => r.student_id === sid && r.status === 'pending')) return { message: RESET_MSG };
  t.sh.appendRow(["'" + Utilities.getUuid().slice(0, 8), "'" + sid, "'" + nowTh_(), 'pending', '', '']);
  audit_(sid, 'reset_request', 'reset', 'public', 'pending');
  return { message: RESET_MSG };
}

/** รายการคำขอ (รอ + ที่จัดการไปไม่เกิน 3 วัน) พร้อมชื่อ/ห้อง เพื่อเทียบกับบัตรนักเรียน */
function resetList_() {
  const t = sheetRows_(RESET.SHEET);
  const cut = addDays_(todayTh_(), -RESET.SHOW_DONE_DAYS);
  const rows = t.rows.filter(r => r.id && (r.status === 'pending' || String(r.handled_at).slice(0, 10) >= cut));
  if (!rows.length) return { pending: [], recent: [] };
  const mt = masterTable_(), byId = {};
  mt.rows.forEach(r => { const s = rowToStudent_(mt, r); if (s.status === CONFIG.ACTIVE_STATUS) byId[s.id] = s; });
  const view = r => {
    const s = byId[r.student_id];
    return {
      id: r.id, studentId: r.student_id, requestedAt: r.requested_at, status: r.status,
      handledAt: r.handled_at, handledBy: r.handled_by ? (r.handled_by.indexOf('staff:') === 0 ? 'ครู' : 'สภานักเรียน') : '',
      name: s ? s.prefix + s.first + ' ' + s.last : '(ไม่พบในทะเบียน)', classRoom: s ? s.classRoom : '', number: s ? s.number : ''
    };
  };
  return {
    pending: rows.filter(r => r.status === 'pending').sort((a, b) => a.requested_at.localeCompare(b.requested_at)).map(view),
    recent: rows.filter(r => r.status !== 'pending').sort((a, b) => b.handled_at.localeCompare(a.handled_at)).map(view)
  };
}

/** รีเซ็ตรหัสผ่านตามคำขอ (ผู้ดำเนินการยืนยันตัวตนนักเรียนต่อหน้าแล้ว) */
function resetDo_(actor, method, id) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const t = sheetRows_(RESET.SHEET);
    const req = t.rows.filter(r => r.id === String(id || '') && r.status === 'pending')[0];
    if (!req) throw new AppError('BAD', 'ไม่พบคำขอนี้ หรือมีคนจัดการไปแล้ว');
    if (req.student_id === actor) throw new AppError('FORBIDDEN', 'รีเซ็ตรหัสผ่านของตัวเองไม่ได้ ให้ผู้อื่นดำเนินการ');
    const cred = getCredential_(req.student_id);
    if (cred) credSheet_().getRange(cred.row, 2, 1, 6).setValues([['', '', 'TRUE', new Date(), credSheet_().getRange(cred.row, 6).getValue(), 'TRUE']]);
    const found = findById_(req.student_id);
    if (found && found.student._nid) clearFail_('fail:' + sha_(found.student._nid).slice(0, 24));
    resetMark_(t, req, 'done', actor);
    audit_(actor, 'password_reset', 'reset', method, req.student_id);
  } finally { lock.releaseLock(); }
}

function resetReject_(actor, method, id) {
  const t = sheetRows_(RESET.SHEET);
  const req = t.rows.filter(r => r.id === String(id || '') && r.status === 'pending')[0];
  if (!req) return;
  resetMark_(t, req, 'rejected', actor);
  audit_(actor, 'reset_reject', 'reset', method, req.student_id);
}

function resetMark_(t, req, status, actor) {
  const h = t.sh.getRange(1, 1, 1, t.sh.getLastColumn()).getDisplayValues()[0];
  const set = (k, v) => { const c = h.indexOf(k); if (c >= 0) t.sh.getRange(req._row, c + 1).setValue(v); };
  set('status', status); set('handled_by', "'" + actor); set('handled_at', "'" + nowTh_());
}

/* ==================== ผูกกับสิทธิ์ ==================== */

function councilResetList_(s) { requireCouncil_(s); return resetList_(); }
function councilResetDo_(s, p) { requireCouncil_(s); resetDo_(s.sid, s.method, p.id); return resetList_(); }
function councilResetReject_(s, p) { requireCouncil_(s); resetReject_(s.sid, s.method, p.id); return resetList_(); }
function staffResetList_(s) { requireRole_(s, 'council'); return resetList_(); }
function staffResetDo_(s, p) { requireRole_(s, 'council'); resetDo_(s.sid, 'google', p.id); return resetList_(); }
function staffResetReject_(s, p) { requireRole_(s, 'council'); resetReject_(s.sid, 'google', p.id); return resetList_(); }
