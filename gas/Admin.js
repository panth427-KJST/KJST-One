/**
 * ============================================================
 *  Admin.js — บุคลากร (ครู/เจ้าหน้าที่) และแอดมิน
 * ============================================================
 *  บุคลากรเข้าด้วย Google @kjst.ac.th เท่านั้น สิทธิ์มาจาก
 *    - CONFIG.ADMIN_EMAILS / Script Property ADMIN_EMAILS → role admin
 *    - ชีต Staff (email, role, display_name, note) เช่น role = lunch (งานโภชนาการ),
 *      council (ครูที่ปรึกษาสภานักเรียน: จัดการ + อนุมัติงานของสภา, รีเซ็ตรหัสผ่าน)
 *  admin ทำได้ทุกอย่างของบุคลากร
 *  session บุคลากรไม่มีข้อมูลนักเรียน เรียกได้เฉพาะ STAFF_ACTIONS ใน Main.js
 * ============================================================
 */

const STAFF_ROLES = { admin: 'ผู้ดูแลระบบ', lunch: 'งานโภชนาการ', council: 'ครูที่ปรึกษาสภานักเรียน' };

function adminEmails_() {
  const extra = String(prop_('ADMIN_EMAILS') || '').split(',');
  return CONFIG.ADMIN_EMAILS.concat(extra)
    .map(e => String(e).trim().toLowerCase())
    .filter((e, i, a) => e && a.indexOf(e) === i);
}

/** สิทธิ์ของอีเมล → { roles: [...], name } (ไม่ใช่บุคลากร = roles ว่าง) */
function staffInfo_(email) {
  email = String(email || '').trim().toLowerCase();
  const cache = CacheService.getScriptCache();
  let map = cache.get('staff');
  if (map) {
    map = JSON.parse(map);
  } else {
    map = {};
    const sh = portalDb_().getSheetByName('Staff');
    if (sh) sh.getDataRange().getDisplayValues().slice(1).forEach(r => {
      const e = String(r[0]).trim().toLowerCase(), role = String(r[1]).trim();
      if (!e || !STAFF_ROLES[role]) return;
      map[e] = map[e] || { roles: [], name: '' };
      if (map[e].roles.indexOf(role) < 0) map[e].roles.push(role);
      if (r[2]) map[e].name = String(r[2]).trim();
    });
    cache.put('staff', JSON.stringify(map), CONFIG.CACHE_SECONDS);
  }
  const info = map[email] ? { roles: map[email].roles.slice(), name: map[email].name } : { roles: [], name: '' };
  if (adminEmails_().indexOf(email) >= 0 && info.roles.indexOf('admin') < 0) info.roles.unshift('admin');
  return info;
}

/** สร้าง session บุคลากร (เรียกจาก loginGoogle_ หลังตรวจ token แล้ว) */
function createStaffSession_(email, info) {
  const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  const sid = 'staff:' + String(email).toLowerCase().split('@')[0];
  const session = { sid: sid, method: 'google', mustChange: false, staff: true, roles: info.roles, name: info.name, created: Date.now() };
  CacheService.getScriptCache().put('s:' + token, JSON.stringify(session), CONFIG.SESSION_SECONDS);
  audit_(sid, 'login', 'staff', 'google', info.roles.join(','));
  return { token: token, mustChange: false, staff: true, roles: info.roles, name: info.name || String(email).toLowerCase() };
}

/** ต้องมี role นี้ (admin ผ่านทุกอย่าง) */
function requireRole_(session, role) {
  const roles = session.roles || [];
  if (!session.staff || (roles.indexOf(role) < 0 && roles.indexOf('admin') < 0)) {
    throw new AppError('FORBIDDEN', 'ไม่มีสิทธิ์ใช้งานส่วนนี้');
  }
}

/* ==================== ประกาศจากโรงเรียน (admin) ==================== */

function adminList_(session) {
  requireRole_(session, 'admin');
  return {
    name: session.sid.replace('staff:', ''),
    school: annManageList_('school'),
    council: annManageList_('council'),   // ดูอย่างเดียว เผื่อต้องซ่อน (แก้ status ในชีต)
    limits: { TITLE_MAX: ANN_TITLE_MAX, BODY_MAX: ANN_BODY_MAX, ANN_MAX_DAYS: ANN_SRC.school.maxDays, ANN_SHOW: ANN_SRC.school.show }
  };
}

function schoolAnnSave_(session, p) {
  requireRole_(session, 'admin');
  annSave_('school', session.sid, 'google', p);
  return adminList_(session);
}

function schoolAnnDelete_(session, p) {
  requireRole_(session, 'admin');
  annDelete_('school', session.sid, 'google', p.id);
  return adminList_(session);
}
