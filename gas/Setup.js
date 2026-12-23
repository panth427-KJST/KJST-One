/**
 * ============================================================
 *  Setup.js — ตั้งค่าครั้งแรก (รันด้วยมือใน Apps Script Editor)
 * ============================================================
 *  setup()        สร้างสเปรดชีต Portal_DB + แท็บ + ค่าเริ่มต้น + PEPPER
 *  setClientId()  ใส่ Google OAuth Client ID (แก้ค่าในฟังก์ชันก่อนรัน)
 *  checkSetup()   ตรวจว่าตั้งค่าครบหรือยัง
 *  รันซ้ำได้: แท็บที่มีอยู่แล้วจะไม่ถูกลบหรือเขียนทับ
 * ============================================================
 */

const PORTAL_TABS = {
  Settings: ['key', 'value', 'note'],
  Home_Content: ['type', 'title', 'detail', 'date', 'url', 'show', 'order'],
  Modules: ['module_id', 'name', 'icon', 'sheet_id', 'tab', 'enabled', 'grades', 'order', 'note'],
  Credentials: ['student_id', 'pw_hash', 'salt', 'must_change', 'updated_at', 'last_login', 'reset', 'note'],
  EditRequests: ['req_id', 'timestamp', 'student_id', 'field', 'old_value', 'new_value', 'reason', 'status', 'reviewed_by', 'reviewed_at'],
  AuditLog: ['timestamp', 'student_id', 'action', 'module', 'method', 'result'],
  Roles: ['student_id', 'role', 'display_name', 'note'],
  Greetings: ['date', 'file_id', 'message', 'by', 'created_by', 'updated_at', 'status', 'approved_by', 'approved_at', 'review_note'],
  Announcements: ['id', 'title', 'body', 'publish_at', 'expire_at', 'created_by', 'updated_at', 'status', 'file_id', 'approved_by', 'approved_at', 'review_note'],
  SchoolNews: ['id', 'title', 'body', 'publish_at', 'expire_at', 'audience', 'level', 'created_by', 'updated_at', 'status', 'file_id'],
  Staff: ['email', 'role', 'display_name', 'note'],
  ResetRequests: ['id', 'student_id', 'requested_at', 'status', 'handled_by', 'handled_at'],
  Lunch: ['date', 'file_id', 'items', 'note', 'ai_image', 'created_by', 'updated_at', 'status'],
  BuddyPairs: ['mentor_id', 'mentee_id', 'mentor_alias', 'mentee_nick', 'status', 'created_by', 'updated_at'],
  BuddyHints: ['id', 'round', 'mentor_id', 'mentee_id', 'text', 'created_at', 'status', 'reports', 'reported_by', 'hidden_by', 'hidden_at'],
  BuddyHearts: ['round', 'mentee_id', 'mentor_id', 'care', 'talk', 'hint', 'total', 'created_at'],
  BuddyPops: ['student_id', 'total', 'day', 'today', 'redeemed', 'last_ms', 'updated_at', 'legacy'],
  BuddyPopHearts: ['round', 'mentee_id', 'mentor_id', 'hearts', 'updated_at'],
  PaperSets: ['set_id', 'title', 'subject', 'items', 'folder_id', 'created_by', 'created_at', 'status', 'parent_id', 'cap'],
  Papers: ['set_id', 'student_id', 'room', 'no', 'name', 'scores', 'total', 'file_id', 'status', 'viewed_at', 'updated_by', 'updated_at', 'published_at'],
  PaperReviews: ['id', 'set_id', 'student_id', 'message', 'created_at', 'status', 'reply', 'handled_by', 'handled_at']
};

// คอลัมน์ที่ต้องเป็นข้อความ (กัน Sheets แปลงรหัส/วันที่เอง)
const TEXT_COLUMNS = {
  Credentials: ['A:A'], AuditLog: ['B:B'], EditRequests: ['C:C'],
  Roles: ['A:A'], Greetings: ['A:A', 'E:E'], Announcements: ['A:A', 'D:F'], SchoolNews: ['A:A', 'D:F'], Lunch: ['A:A', 'F:F'], ResetRequests: ['A:C', 'E:F'],
  BuddyPairs: ['A:B'], BuddyHints: ['A:A', 'C:D', 'F:F', 'I:I'], BuddyHearts: ['B:C', 'H:H'],
  BuddyPops: ['A:A', 'C:C', 'G:G'], BuddyPopHearts: ['B:C', 'E:E'],
  PaperSets: ['A:D', 'F:G', 'I:I'], Papers: ['A:C', 'F:F', 'J:M'], PaperReviews: ['A:E', 'G:I']
};

const DEFAULT_SETTINGS = [
  ['school_name', 'โรงเรียนกาญจนาภิเษกวิทยาลัย สุราษฎร์ธานี', 'แสดงบนหน้าเว็บ'],
  ['term', '2/2569', 'ภาคเรียนปัจจุบัน'],
  ['maintenance', 'FALSE', 'TRUE = ปิดการเข้าถึงข้อมูลทั้งหมด (หน้า Home ยังเปิด)'],
  ['password_login', 'TRUE', 'TRUE = เปิดล็อกอินด้วยเลข ปชช.'],
  ['google_login', 'TRUE', 'TRUE = เปิดล็อกอินด้วย Google @kjst.ac.th'],
  ['first_login_open', '', 'yyyy-mm-dd ถึง yyyy-mm-dd — ช่วงที่ใช้วันเกิดเป็นรหัสเริ่มต้นได้ (ว่าง = เปิดตลอด)'],
  ['edit_open', '', 'yyyy-mm-dd วันเริ่มรับคำขอแก้ไขข้อมูล'],
  ['edit_close', '', 'yyyy-mm-dd วันปิดรับคำขอแก้ไขข้อมูล'],
  ['profile_fields', 'เลขประจำตัวนักเรียน,คำนำหน้า,ชื่อ,นามสกุล,ชั้น/ห้อง,เลขที่,อีเมลนักเรียน', 'ฟิลด์จากทะเบียนนักเรียนที่แสดงในหน้า ข้อมูลของฉัน (คั่นด้วย ,)'],
  ['privacy_url', '', 'ลิงก์ประกาศความเป็นส่วนตัว (Privacy Notice)'],
  ['contact', 'กลุ่มบริหารงานวิชาการ', 'ช่องทางติดต่อเมื่อลืมรหัสผ่าน'],
  ['exam_test_mode', 'TRUE', 'TRUE = ส่วนการสอบแสดงแถบเตือน "อยู่ระหว่างทดสอบระบบ" + ลายน้ำ · FALSE = ใช้จริง'],
  ['buddy_enabled', 'TRUE', 'พี่รหัส-น้องรหัส: TRUE = เปิดกิจกรรม'],
  ['buddy_start', '2026-12-11', 'พี่รหัส-น้องรหัส: วันเริ่ม (ค.ศ.)'],
  ['buddy_first_end', '2026-12-20', 'พี่รหัส-น้องรหัส: วันสิ้นสุดรอบที่ 1 (จากนั้นรอบละ 1 สัปดาห์ จ.–อา.)'],
  ['buddy_end', '', 'พี่รหัส-น้องรหัส: วันสิ้นสุดกิจกรรม (ว่าง = ไม่กำหนด)'],
  ['buddy_reveal', 'FALSE', 'พี่รหัส-น้องรหัส: TRUE = เฉลยสายรหัส (น้องเห็นชื่อจริงพี่)'],
  ['buddy_pop_per_heart', '20', 'หลง POP!: กดกี่ครั้งแลกหัวใจให้พี่รหัสได้ 1 ดวง'],
  ['buddy_pop_rate', '15', 'หลง POP!: นับไม่เกินกี่ครั้งต่อวินาที (กันโปรแกรมกด)'],
  ['buddy_pop_daily', '3000', 'หลง POP!: นับไม่เกินกี่ครั้งต่อวัน'],
  ['buddy_pop_legacy_max', '3000', 'หลง POP!: ยอดเดิมที่เก็บในเครื่อง (ก่อน 11 ธ.ค.) นำมานับได้ไม่เกินเท่านี้ ครั้งเดียวต่อคน'],
  ['buddy_prize_1', '', 'พี่รหัส-น้องรหัส: ของรางวัลอันดับ 1 (ว่าง = ยังไม่ประกาศ)'],
  ['buddy_prize_2', '', 'พี่รหัส-น้องรหัส: ของรางวัลอันดับ 2'],
  ['buddy_prize_3', '', 'พี่รหัส-น้องรหัส: ของรางวัลอันดับ 3']
];

const DEFAULT_HOME = [
  ['banner', 'ยินดีต้อนรับสู่ KJST One', 'เข้าสู่ระบบครั้งเดียว ดูข้อมูลการเรียนได้ทุกระบบ', '', '', 'TRUE', 1],
  ['news', 'ตัวอย่างประกาศ (แก้ไขได้ในชีต Home_Content)', '', '2026-11-25', '', 'TRUE', 1],
  ['event', 'ตัวอย่างกิจกรรมในปฏิทิน', '', '2026-12-15', '', 'TRUE', 1],
  ['link', 'เว็บไซต์โรงเรียน', '', '', 'https://www.kjst.ac.th', 'TRUE', 1],
  ['greeting', 'ตัวอย่างคำทักทายจากประธานนักเรียน (แก้ไขได้ในชีต Home_Content)', 'ประธานนักเรียน', '', '', 'TRUE', 1]
];

const DEFAULT_MODULES = [
  ['profile', 'ข้อมูลของฉัน', '👤', '', '', 'TRUE', 'ม.1-ม.6', 1, 'ฐานข้อมูลกลาง'],
  ['attendance', 'เวลาเรียน', '📋', '', '', 'FALSE', 'ม.1-ม.6', 2, 'เฟส 2: e-Attendance'],
  ['score', 'คะแนน', '📝', '', '', 'FALSE', 'ม.1-ม.6', 3, 'เฟส 2: e-Score'],
  ['timetable', 'ตารางเรียน', '🗓️', '', '', 'FALSE', 'ม.1-ม.6', 4, 'เฟส 2: TimeTable + สอนแทน'],
  ['shield', 'ความประพฤติ', '🛡️', '', '', 'FALSE', 'ม.1-ม.6', 5, 'เฟส 3: Shield (คะแนนปัจจุบัน, ระดับใบรับรอง, มาตรการ)'],
  ['exam', 'การสอบของฉัน', '📝', '', '', 'FALSE', 'ม.1-ม.6', 6, 'KJST Exam: sheet_id = <Schedule-Public>,<Published>']
];

function setup() {
  const props = PropertiesService.getScriptProperties();
  let ss;
  const existing = props.getProperty('PORTAL_DB_ID');
  if (existing) {
    ss = SpreadsheetApp.openById(existing);
  } else {
    ss = SpreadsheetApp.create('Portal_DB — KJST One');
    props.setProperty('PORTAL_DB_ID', ss.getId());
  }

  Object.keys(PORTAL_TABS).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
      const headers = PORTAL_TABS[name];
      sh.getRange(1, 1, 1, headers.length).setValues([headers])
        .setFontWeight('bold').setBackground('#1E3A8A').setFontColor('#FFFFFF');
      sh.setFrozenRows(1);
      (TEXT_COLUMNS[name] || []).forEach(a1 => sh.getRange(a1).setNumberFormat('@'));
      if (name === 'Settings') sh.getRange(2, 1, DEFAULT_SETTINGS.length, 3).setValues(DEFAULT_SETTINGS);
      if (name === 'Home_Content') sh.getRange(2, 1, DEFAULT_HOME.length, 7).setValues(DEFAULT_HOME);
      if (name === 'Modules') sh.getRange(2, 1, DEFAULT_MODULES.length, 9).setValues(DEFAULT_MODULES);
    } else {
      // ชีตเดิม: เพิ่มคอลัมน์ใหม่ที่ยังไม่มีต่อท้าย (ไม่ย้าย/ไม่ลบคอลัมน์เดิม)
      const have = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getDisplayValues()[0];
      const missing = PORTAL_TABS[name].filter(h => have.indexOf(h) < 0);
      if (missing.length) {
        sh.getRange(1, have.filter(String).length + 1, 1, missing.length).setValues([missing])
          .setFontWeight('bold').setBackground('#1E3A8A').setFontColor('#FFFFFF');
      }
    }
  });
  const blank = ss.getSheetByName('Sheet1') || ss.getSheetByName('ชีต1');
  if (blank && ss.getSheets().length > 1) ss.deleteSheet(blank);

  if (!props.getProperty('PEPPER')) {
    props.setProperty('PEPPER', Utilities.getUuid() + Utilities.getUuid());
  }

  // ตรวจว่าเข้าถึงโฟลเดอร์หลักใน Drive ได้ (สร้างโฟลเดอร์ย่อย "รูปทักทาย" ไว้เลย)
  driveSubfolder_('รูปทักทาย');
  driveSubfolder_(LUNCH.FOLDER);
  driveSubfolder_(ANN_FOLDER);

  CacheService.getScriptCache().removeAll(['settings', 'home', 'modules']);
  Logger.log('Portal_DB: ' + ss.getUrl());
  return ss.getUrl();
}

/** แก้ค่า CLIENT_ID ด้านล่างแล้วรันฟังก์ชันนี้ 1 ครั้ง */
function setClientId() {
  const CLIENT_ID = 'ใส่_CLIENT_ID.apps.googleusercontent.com';
  PropertiesService.getScriptProperties().setProperty('GOOGLE_CLIENT_ID', CLIENT_ID);
  Logger.log('บันทึก GOOGLE_CLIENT_ID แล้ว');
}

function checkSetup() {
  const p = PropertiesService.getScriptProperties();
  const report = {
    PORTAL_DB_ID: !!p.getProperty('PORTAL_DB_ID'),
    PEPPER: !!p.getProperty('PEPPER'),
    GOOGLE_CLIENT_ID: googleClientId_() ? 'ok' : 'ยังไม่ได้ตั้ง',
    admins: adminEmails_(),
    lunch_folder: prop_('FOLDER_' + LUNCH.FOLDER) ? 'ok' : 'ยังไม่สร้าง (รัน setup)',
    central_db_readable: false,
    national_id_column: false,
    email_column: false
  };
  try {
    const t = masterTable_();
    report.central_db_readable = true;
    report.national_id_column = t.idx[CONFIG.COL.NATIONAL_ID] >= 0;
    report.email_column = t.idx[CONFIG.COL.EMAIL] >= 0;
    report.students_active = t.rows.filter(r => r[t.idx[CONFIG.COL.STATUS]] === CONFIG.ACTIVE_STATUS).length;
    report.with_national_id = t.rows.filter(r => r[t.idx[CONFIG.COL.STATUS]] === CONFIG.ACTIVE_STATUS && digits_(r[t.idx[CONFIG.COL.NATIONAL_ID]]).length === 13).length;
    report.with_email = t.rows.filter(r => r[t.idx[CONFIG.COL.STATUS]] === CONFIG.ACTIVE_STATUS && String(r[t.idx[CONFIG.COL.EMAIL]]).indexOf('@') > 0).length;
  } catch (e) {
    report.error = e.message;
  }
  Logger.log(JSON.stringify(report, null, 2));
  return report;
}
