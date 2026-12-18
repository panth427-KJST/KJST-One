/**
 * ============================================================
 *  Reset.js — คำขอรีเซ็ตรหัสผ่าน
 * ============================================================
 *  1) นักเรียนกด "ลืมรหัสผ่าน?" กรอกเลขประจำตัวนักเรียน (หรือเลขประจำตัวประชาชน) → บันทึกคำขอ (public)
 *     ตอบข้อความเดียวกันเสมอ ไม่บอกว่ามีนักเรียนคนนี้หรือไม่ (กันการสุ่มเลข)
 *  2) สภานักเรียน (role council) หรือแอดมิน เห็นคำขอที่รออยู่ → นักเรียนมาแสดงตัวพร้อมบัตร → กดรีเซ็ต
 *     แอดมินเลือกรีเซ็ต/ไม่อนุมัติได้ครั้งละหลายคำขอ (resetDoMany / resetRejectMany, ไม่เกิน MAX_BATCH)
 *  3) รีเซ็ต = ลบ hash เดิม ตั้ง reset=TRUE → นักเรียนเข้าด้วยวันเกิด 8 หลัก แล้วต้องตั้งรหัสใหม่
 *  ชีต ResetRequests: id, student_id, requested_at, status (pending|done|rejected), handled_by, handled_at
 *  ไม่เก็บ/ไม่ส่ง เลขประจำตัวประชาชน วันเกิด หรือรหัสผ่านใด ๆ ไปหน้าเว็บ
 * ============================================================
 */

const RESET = { SHEET: 'ResetRequests', GLOBAL_PER_10MIN: 60, SHOW_DONE_DAYS: 3, MAX_BATCH: 50 };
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
  resetDoMany_(actor, method, [id], true);
}

/**
 * รีเซ็ตหลายคำขอในครั้งเดียว (อ่านชีตครั้งเดียว ล็อกครั้งเดียว)
 * strict = true (ทีละคน): คำขอไม่พบ/เป็นของตัวเอง → แจ้ง error · false: ข้ามแล้วนับใน skipped
 */
function resetDoMany_(actor, method, ids, strict) {
  const want = resetIds_(ids);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const t = sheetRows_(RESET.SHEET);
    const head = resetHead_(t);
    const reqs = [];
    let skipped = 0;
    want.forEach(id => {
      const req = t.rows.filter(r => r.id === id && r.status === 'pending')[0];
      if (!req) { if (strict) throw new AppError('BAD', 'ไม่พบคำขอนี้ หรือมีคนจัดการไปแล้ว'); skipped++; return; }
      if (req.student_id === actor) { if (strict) throw new AppError('FORBIDDEN', 'รีเซ็ตรหัสผ่านของตัวเองไม่ได้ ให้ผู้อื่นดำเนินการ'); skipped++; return; }
      reqs.push(req);
    });
    if (!reqs.length) return { done: 0, skipped: skipped };

    // อ่าน Credentials + ทะเบียนครั้งเดียว
    const csh = credSheet_();
    const cDisp = csh.getDataRange().getDisplayValues(), cRaw = csh.getDataRange().getValues();
    const credRow = {};
    for (let i = 1; i < cDisp.length; i++) credRow[cDisp[i][0]] = i;
    const need = {}, nid = {};
    reqs.forEach(r => { need[r.student_id] = true; });
    const mt = masterTable_();
    mt.rows.forEach(row => {
      const s = rowToStudent_(mt, row);
      if (need[s.id] && s.status === CONFIG.ACTIVE_STATUS && s._nid) nid[s.id] = s._nid;
    });

    reqs.forEach(req => {
      const i = credRow[req.student_id];
      if (i !== undefined) csh.getRange(i + 1, 2, 1, 6).setValues([['', '', 'TRUE', new Date(), cRaw[i][5], 'TRUE']]);
      if (nid[req.student_id]) clearFail_('fail:' + sha_(nid[req.student_id]).slice(0, 24));
      resetMark_(t, req, 'done', actor, head);
      audit_(actor, 'password_reset', 'reset', method, req.student_id);
    });
    return { done: reqs.length, skipped: skipped };
  } finally { lock.releaseLock(); }
}

function resetReject_(actor, method, id) {
  resetRejectMany_(actor, method, [id]);
}

function resetRejectMany_(actor, method, ids) {
  const want = resetIds_(ids);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const t = sheetRows_(RESET.SHEET);
    const head = resetHead_(t);
    let done = 0;
    want.forEach(id => {
      const req = t.rows.filter(r => r.id === id && r.status === 'pending')[0];
      if (!req) return;
      resetMark_(t, req, 'rejected', actor, head);
      audit_(actor, 'reset_reject', 'reset', method, req.student_id);
      done++;
    });
    return { done: done, skipped: want.length - done };
  } finally { lock.releaseLock(); }
}

/** รายการ id ที่ไม่ซ้ำ (จำกัดครั้งละ RESET.MAX_BATCH) */
function resetIds_(ids) {
  const list = (Array.isArray(ids) ? ids : []).map(x => String(x || '').trim()).filter(Boolean);
  const uniq = list.filter((x, i) => list.indexOf(x) === i);
  if (!uniq.length) throw new AppError('BAD', 'ยังไม่ได้เลือกคำขอ');
  if (uniq.length > RESET.MAX_BATCH) throw new AppError('BAD', 'เลือกได้ครั้งละไม่เกิน ' + RESET.MAX_BATCH + ' คำขอ');
  return uniq;
}

function resetHead_(t) {
  return t.sh.getRange(1, 1, 1, t.sh.getLastColumn()).getDisplayValues()[0];
}

function resetMark_(t, req, status, actor, head) {
  const h = head || resetHead_(t);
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
// แอดมินเท่านั้น: ทำหลายคำขอพร้อมกัน
function adminResetDoMany_(s, p) {
  requireRole_(s, 'admin');
  const r = resetDoMany_(s.sid, 'google', p.ids, false);
  return Object.assign(resetList_(), { done: r.done, skipped: r.skipped });
}
function adminResetRejectMany_(s, p) {
  requireRole_(s, 'admin');
  const r = resetRejectMany_(s.sid, 'google', p.ids);
  return Object.assign(resetList_(), { done: r.done, skipped: r.skipped });
}
