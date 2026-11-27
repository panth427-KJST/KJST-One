/**
 * ============================================================
 *  Admin.js — แอดมิน: ประกาศจากโรงเรียน
 * ============================================================
 *  แอดมินเข้าด้วย Google เท่านั้น อีเมลต้องอยู่ใน CONFIG.ADMIN_EMAILS
 *  หรือ Script Property ADMIN_EMAILS (คั่นด้วย ,)
 *  session แอดมินไม่มีข้อมูลนักเรียน เรียกได้เฉพาะ ADMIN_ACTIONS ใน Main.js
 *  (แก้ชีต SchoolNews ใน Portal_DB ตรง ๆ ก็ได้ ผลเหมือนกัน)
 * ============================================================
 */

function adminEmails_() {
  const extra = String(prop_('ADMIN_EMAILS') || '').split(',');
  return CONFIG.ADMIN_EMAILS.concat(extra)
    .map(e => String(e).trim().toLowerCase())
    .filter((e, i, a) => e && a.indexOf(e) === i);
}

function isAdminEmail_(email) {
  return adminEmails_().indexOf(String(email || '').toLowerCase()) >= 0;
}

/** สร้าง session แอดมิน (เรียกจาก loginGoogle_ หลังตรวจ token แล้ว) */
function createAdminSession_(email) {
  const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  const sid = 'admin:' + String(email).toLowerCase().split('@')[0];
  const session = { sid: sid, method: 'google', mustChange: false, admin: true, created: Date.now() };
  CacheService.getScriptCache().put('s:' + token, JSON.stringify(session), CONFIG.SESSION_SECONDS);
  audit_(sid, 'login', 'admin', 'google', 'ok');
  return { token: token, mustChange: false, admin: true, name: email };
}

function requireAdmin_(session) {
  if (!session.admin) throw new AppError('FORBIDDEN', 'เฉพาะผู้ดูแลระบบ');
}

function adminList_(session) {
  requireAdmin_(session);
  return {
    name: session.sid.replace('admin:', ''),
    school: annManageList_('school'),
    council: annManageList_('council'),   // ดูอย่างเดียว เผื่อต้องซ่อน (แก้ status ในชีต)
    limits: { TITLE_MAX: ANN_TITLE_MAX, BODY_MAX: ANN_BODY_MAX, ANN_MAX_DAYS: ANN_SRC.school.maxDays, ANN_SHOW: ANN_SRC.school.show }
  };
}

function schoolAnnSave_(session, p) {
  requireAdmin_(session);
  annSave_('school', session.sid, 'google', p);
  return adminList_(session);
}

function schoolAnnDelete_(session, p) {
  requireAdmin_(session);
  annDelete_('school', session.sid, 'google', p.id);
  return adminList_(session);
}
