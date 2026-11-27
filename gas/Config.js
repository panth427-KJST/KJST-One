/**
 * ============================================================
 *  Config.js — ค่าคงที่ของระบบ
 * ============================================================
 *  ค่าที่เปลี่ยนบ่อย (ช่วงเปิดแก้ไข, ฟิลด์ที่แสดง ฯลฯ) อยู่ในชีต Settings ของ Portal_DB
 *  ค่าลับ (PEPPER, PORTAL_DB_ID) อยู่ใน Script Properties — สร้างโดย setup()
 * ============================================================
 */

const CONFIG = {
  // ฐานข้อมูลนักเรียนกลาง (อ่านอย่างเดียว)
  CENTRAL_DB_ID: '18i5uknX6Ss1PLi5JqMRwdooi9Tewi9EbFJaHlMTEv3g',
  CENTRAL_MASTER_SHEET: 'ทะเบียนนักเรียน',
  CENTRAL_ADVISOR_SHEET: 'ครูที่ปรึกษา',
  ACTIVE_STATUS: 'กำลังศึกษา',

  // ชื่อหัวคอลัมน์ในทะเบียนนักเรียน (อ้างด้วยชื่อ ไม่อ้างด้วยตำแหน่ง)
  COL: {
    ID: 'เลขประจำตัวนักเรียน',
    STATUS: 'สถานะ',
    GRADE: 'ระดับชั้น',
    CLASS_ROOM: 'ชั้น/ห้อง',
    CLASS_CODE: 'รหัสห้อง',
    NUMBER: 'เลขที่',
    PREFIX: 'คำนำหน้า',
    FIRST: 'ชื่อ',
    LAST: 'นามสกุล',
    EMAIL: 'อีเมลนักเรียน',
    DOB_BE: 'วันเกิด (พ.ศ.)',
    NATIONAL_ID: 'เลขประจำตัวประชาชน'
  },

  // โฟลเดอร์หลักใน Drive — ไฟล์ทุกอย่างของระบบสร้างเป็นโฟลเดอร์ย่อยในนี้เสมอ
  DRIVE_ROOT_ID: '1Fn2rExJ5Rn06uBeMh7ZkVXiEGBrJptCc',

  // แอดมิน (เข้าด้วย Google เท่านั้น) — เพิ่มคนได้ใน Script Property ADMIN_EMAILS คั่นด้วย ,
  ADMIN_EMAILS: ['panth427@kjst.ac.th'],

  // Google Sign-In
  ALLOWED_DOMAIN: 'kjst.ac.th',

  // ความปลอดภัย
  SESSION_SECONDS: 6 * 60 * 60,     // 6 ชั่วโมง (สูงสุดของ CacheService)
  MAX_FAIL: 5,                      // ผิดได้กี่ครั้ง
  LOCK_SECONDS: 15 * 60,            // ล็อกกี่วินาที
  GLOBAL_FAIL_LIMIT: 300,           // ทั้งระบบผิดเกินนี้ใน 10 นาที → ปิดล็อกอินด้วยรหัสผ่านชั่วคราว
  HASH_ROUNDS: 1000,
  MIN_PASSWORD: 8,

  // Cache
  CACHE_SECONDS: 300
};

/** ค่าใน Script Properties */
function prop_(key) {
  return PropertiesService.getScriptProperties().getProperty(key);
}

/** เปิดสเปรดชีต Portal_DB */
function portalDb_() {
  const id = prop_('PORTAL_DB_ID');
  if (!id) throw new AppError('SETUP', 'ระบบยังไม่ได้ตั้งค่า (รัน setup ก่อน)');
  return SpreadsheetApp.openById(id);
}

/** อ่านชีต Settings เป็น object { key: value } (cache 5 นาที) */
function settings_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('settings');
  if (hit) return JSON.parse(hit);
  const rows = portalDb_().getSheetByName('Settings').getDataRange().getDisplayValues();
  const out = {};
  rows.slice(1).forEach(r => { if (r[0]) out[String(r[0]).trim()] = String(r[1]).trim(); });
  cache.put('settings', JSON.stringify(out), CONFIG.CACHE_SECONDS);
  return out;
}

/** ข้อผิดพลาดที่ส่งข้อความให้ผู้ใช้เห็นได้ */
class AppError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** โฟลเดอร์ย่อยใน CONFIG.DRIVE_ROOT_ID (หาเจอใช้ของเดิม ไม่เจอสร้างใหม่) จำ ID ไว้ใน Script Properties */
function driveSubfolder_(name) {
  const props = PropertiesService.getScriptProperties();
  const key = 'FOLDER_' + name;
  const id = props.getProperty(key);
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* ถูกลบ → สร้างใหม่ */ } }
  const root = DriveApp.getFolderById(CONFIG.DRIVE_ROOT_ID);
  const it = root.getFoldersByName(name);
  const folder = it.hasNext() ? it.next() : root.createFolder(name);
  props.setProperty(key, folder.getId());
  return folder;
}
