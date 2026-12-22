/**
 * ============================================================
 *  Modules.js — ทะเบียนโมดูล (1 ระบบ = 1 ไฟล์ใน modules/)
 * ============================================================
 *  โมดูลลงทะเบียนด้วย (บรรทัดแรกของไฟล์โมดูล):
 *    globalThis.KJST_MODULES = globalThis.KJST_MODULES || {};
 *    KJST_MODULES.id = {
 *      summary(student, cfg)          → ข้อมูลการ์ดบน Dashboard
 *      detail(student, cfg, params)   → ข้อมูลเมื่อเปิดหน้าโมดูล
 *    };
 *  เปิด/ปิดโมดูลที่ชีต Modules (enabled) ไม่ต้องแก้โค้ด
 *  student ที่ส่งเข้ามาคือนักเรียนที่ลงชื่อเข้าใช้อยู่เสมอ โมดูลห้ามรับรหัสนักเรียนจากหน้าเว็บ
 * ============================================================
 */

// Apps Script โหลดไฟล์ตามลำดับที่ push ซึ่งควบคุมไม่ได้แน่นอน
// จึงใช้ทะเบียนบน globalThis ที่ไฟล์ไหนโหลดก่อนก็สร้างได้
globalThis.KJST_MODULES = globalThis.KJST_MODULES || {};

const Modules = {
  get: function (id) { return globalThis.KJST_MODULES[id]; },
  ids: function () { return Object.keys(globalThis.KJST_MODULES); }
};

/** อ่านชีต Modules (cache 5 นาที) */
function moduleConfigs_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('modules');
  if (hit) return JSON.parse(hit);
  const v = portalDb_().getSheetByName('Modules').getDataRange().getDisplayValues();
  const h = v[0];
  const list = v.slice(1).filter(r => r[0]).map(r => {
    const o = {};
    h.forEach((k, i) => { o[k] = r[i]; });
    o.enabled = o.enabled === 'TRUE';
    o.order = Number(o.order) || 99;
    return o;
  }).sort((a, b) => a.order - b.order);
  cache.put('modules', JSON.stringify(list), CONFIG.CACHE_SECONDS);
  return list;
}

/** ระดับชั้นของนักเรียนอยู่ในช่วงที่โมดูลกำหนดไหม เช่น "ม.1-ม.6", "ม.4,ม.5" */
function gradeAllowed_(grade, spec) {
  spec = String(spec || '').trim();
  if (!spec) return true;
  const n = Number(digits_(grade));
  return spec.split(',').some(part => {
    const nums = part.match(/\d+/g) || [];
    if (nums.length === 1) return n === Number(nums[0]);
    if (nums.length >= 2) return n >= Number(nums[0]) && n <= Number(nums[1]);
    return false;
  });
}

/** โมดูลที่นักเรียนคนนี้ใช้ได้ */
function modulesFor_(student) {
  return moduleConfigs_().filter(m => m.enabled && Modules.get(m.module_id) && gradeAllowed_(student.grade, m.grades));
}

/** ข้อมูลสรุปทุกโมดูลในครั้งเดียว (หลังลงชื่อเข้าใช้) */
function bootstrap_(session) {
  const found = findById_(session.sid);
  if (!found) throw new AppError('AUTH', 'ไม่พบข้อมูลนักเรียน กรุณาเข้าสู่ระบบใหม่');
  const s = found.student;
  const cards = modulesFor_(s).map(cfg => {
    let summary = null, error = null;
    try { summary = Modules.get(cfg.module_id).summary(s, cfg); }
    catch (e) { error = 'โหลดข้อมูลไม่สำเร็จ'; console.error(cfg.module_id + ': ' + e.message); }
    return { id: cfg.module_id, name: cfg.name, icon: cfg.icon, summary: summary, error: error };
  }).filter(c => !(c.summary && c.summary.hide));   // โมดูลที่ยังไม่มีข้อมูลของคนนี้ = ไม่แสดงการ์ด
  // ระบบที่ยังไม่เปิด แสดงเป็นการ์ด "เร็ว ๆ นี้"
  const upcoming = moduleConfigs_()
    .filter(m => !m.enabled && gradeAllowed_(s.grade, m.grades))
    .map(m => ({ id: m.module_id, name: m.name }));
  // รูปทักทาย: จากสภานักเรียนก่อน ถ้าไม่มีใช้แถว greeting ใน Home_Content
  let greeting = null, announcements = [], school = [], lunch = null;
  try { greeting = councilGreeting_() || todayGreeting_(); } catch (e) { console.error('greeting: ' + e.message); }
  try { announcements = activeAnnouncements_(s); } catch (e) { console.error('announce: ' + e.message); }
  try { lunch = lunchToday_(); } catch (e) { console.error('lunch: ' + e.message); }
  try { school = annActive_('school', s); } catch (e) { console.error('school news: ' + e.message); }
  let buddy = null;
  try { buddy = buddyTile_(s.id); } catch (e) { console.error('buddy: ' + e.message); }
  audit_(s.id, 'bootstrap', '', session.method, 'ok');
  return {
    student: publicStudent_(s), roles: rolesOf_(s.id), modules: cards, upcoming: upcoming,
    greeting: greeting, announcements: announcements, schoolNews: school, lunch: lunch, buddy: buddy, term: settings_().term || ''
  };
}

/** รายละเอียดโมดูลเดียว */
function moduleDetail_(session, payload) {
  const id = String(payload.module || '');
  const found = findById_(session.sid);
  if (!found) throw new AppError('AUTH', 'ไม่พบข้อมูลนักเรียน');
  const cfg = modulesFor_(found.student).filter(m => m.module_id === id)[0];
  if (!cfg) throw new AppError('FORBIDDEN', 'ไม่มีสิทธิ์เข้าถึงข้อมูลส่วนนี้');
  const data = Modules.get(id).detail(found.student, cfg, payload.params || {});
  audit_(found.student.id, 'view', id, session.method, 'ok');
  return data;
}
