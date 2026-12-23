/**
 * ============================================================
 *  Main.js — API router (Web App)
 * ============================================================
 *  หน้าเว็บส่ง POST แบบ text/plain (ไม่ติด CORS preflight):
 *    { action: 'home' | 'loginPassword' | 'loginGoogle' | 'bootstrap'
 *              | 'module' | 'changePassword' | 'logout',
 *      token?: string, payload?: object }
 *  ตอบกลับ: { ok: true, data } หรือ { ok: false, code, message }
 *
 *  Guard: action ที่ไม่อยู่ใน PUBLIC ต้องมี token ที่ยังไม่หมดอายุ
 *         ถ้ายังต้องเปลี่ยนรหัสผ่าน เรียกได้แค่ changePassword / logout
 *         session บุคลากรเรียกได้เฉพาะ STAFF_ACTIONS, นักเรียนเรียกได้เฉพาะ PRIVATE_ACTIONS
 * ============================================================
 */

const PUBLIC_ACTIONS = {
  home: () => homeContent_(),
  loginPassword: (p) => loginPassword_(p),
  loginGoogle: (p) => loginGoogle_(p),
  resetRequest: (p) => resetRequest_(p),
  getExamPublic: (p) => getExamPublic_(p)          // ตารางสอบตามระดับ (Pub_Schedule เท่านั้น)
};

const PRIVATE_ACTIONS = {
  bootstrap: (s) => bootstrap_(s),
  module: (s, p) => moduleDetail_(s, p),
  getMyExam: (s) => moduleDetail_(s, { module: 'exam' }),   // การสอบของฉัน (กรองด้วยรหัสจาก Guard)
  getExamSeatMap: (s, p) => getExamSeatMap_(s, p),           // ผังห้องสอบ (เฉพาะช่วงที่ตัวเองมีที่นั่ง · ไม่มีชื่อ/รหัสคนอื่น)
  changePassword: (s, p) => changePassword_(s, p),
  councilList: (s) => councilList_(s),
  resetList: (s) => councilResetList_(s),
  resetDo: (s, p) => councilResetDo_(s, p),
  resetReject: (s, p) => councilResetReject_(s, p),
  greetingSave: (s, p) => greetingSave_(s, p),
  greetingDelete: (s, p) => greetingDelete_(s, p),
  announceSave: (s, p) => announceSave_(s, p),
  announceDelete: (s, p) => announceDelete_(s, p),
  // พี่รหัส-น้องรหัส (Buddy.js / BuddyAdmin.js) — ใช้รหัสจาก Guard เท่านั้น
  paperImage: (s, p) => paperImage_(s, p),             // ภาพข้อสอบของฉัน (modules/Papers.js)
  paperReviewAsk: (s, p) => paperReviewAsk_(s, p),
  buddyMe: (s) => buddyMe_(s),
  buddyBoard: (s, p) => buddyBoard_(s, p),
  buddyRank: (s, p) => buddyRank_(s, p),
  buddySetAlias: (s, p) => buddySetAlias_(s, p),
  buddySetNick: (s, p) => buddySetNick_(s, p),
  buddySendHint: (s, p) => buddySendHint_(s, p),
  buddyRate: (s, p) => buddyRate_(s, p),
  buddyPop: (s, p) => buddyPop_(s, p),               // หลง POP!: ส่งยอดกดเป็นชุด + แลกหัวใจ (BuddyPop.js)
  buddyReport: (s, p) => buddyReport_(s, p),
  buddyAdmin: (s) => buddyAdmin_(s),                    // นักเรียนสภา: ดู/ซ่อนคำใบ้ที่ถูกแจ้ง
  buddyModerate: (s, p) => buddyModerate_(s, p),
  logout: (s) => { destroySession_(s.token); audit_(s.sid, 'logout', '', s.method, 'ok'); return { ok: true }; }
};

// บุคลากร (session.staff) เรียกได้เฉพาะชุดนี้ — นักเรียนเรียกไม่ได้ (แต่ละ action ตรวจ role อีกชั้น)
const STAFF_ACTIONS = {
  adminList: (s) => adminList_(s),
  statsGet: (s, p) => statsGet_(s, p),                    // สถิติการใช้งาน (admin)
  papersAdmin: (s, p) => papersAdmin_(s, p),              // ผลตรวจข้อสอบ (admin · Papers.js)
  paperSetAdd: (s, p) => paperSetAdd_(s, p),
  paperRetakeAdd: (s, p) => paperRetakeAdd_(s, p),        // สอบซ่อม (PapersRetake.js)
  paperImport: (s, p) => paperImport_(s, p),
  paperUpload: (s, p) => paperUpload_(s, p),
  paperPreview: (s, p) => paperPreview_(s, p),
  paperRemove: (s, p) => paperRemove_(s, p),
  paperPublish: (s, p) => paperPublish_(s, p),
  paperReviewDone: (s, p) => paperReviewDone_(s, p),
  councilList: (s) => councilList_(s),                    // ครูที่ปรึกษาสภานักเรียน (role council) / admin
  councilReview: (s, p) => councilReview_(s, p),
  greetingSave: (s, p) => greetingSave_(s, p),
  greetingDelete: (s, p) => greetingDelete_(s, p),
  announceSave: (s, p) => announceSave_(s, p),
  announceDelete: (s, p) => announceDelete_(s, p),
  schoolAnnSave: (s, p) => schoolAnnSave_(s, p),
  schoolAnnDelete: (s, p) => schoolAnnDelete_(s, p),
  lunchList: (s) => lunchList_(s),
  resetList: (s) => staffResetList_(s),
  resetDo: (s, p) => staffResetDo_(s, p),
  resetReject: (s, p) => staffResetReject_(s, p),
  resetDoMany: (s, p) => adminResetDoMany_(s, p),         // admin: รีเซ็ตหลายคำขอพร้อมกัน
  resetRejectMany: (s, p) => adminResetRejectMany_(s, p),
  lunchSave: (s, p) => lunchSave_(s, p),
  lunchDelete: (s, p) => lunchDelete_(s, p),
  buddyAdmin: (s) => buddyAdmin_(s),                    // ครูที่ปรึกษาสภา / admin: จัดการพี่รหัส-น้องรหัส
  buddyModerate: (s, p) => buddyModerate_(s, p),
  buddyImport: (s, p) => buddyImport_(s, p),
  buddyPairRemove: (s, p) => buddyPairRemove_(s, p),
  buddySettingsSave: (s, p) => buddySettingsSave_(s, p),
  buddyBoard: (s, p) => buddyBoard_(s, p),
  buddyRank: (s, p) => buddyRank_(s, p),
  logout: PRIVATE_ACTIONS.logout
};

const ALLOWED_WHEN_MUST_CHANGE = ['changePassword', 'logout'];

function doGet() {
  return json_({ ok: true, data: { service: 'KJST One API', time: new Date().toISOString() } });
}

function doPost(e) {
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = String(req.action || '');
    const payload = req.payload || {};

    if (PUBLIC_ACTIONS[action]) {
      return json_({ ok: true, data: PUBLIC_ACTIONS[action](payload) });
    }

    if (!PRIVATE_ACTIONS[action] && !STAFF_ACTIONS[action]) throw new AppError('BAD_ACTION', 'คำขอไม่ถูกต้อง');

    const session = getSession_(String(req.token || ''));
    if (!session) throw new AppError('AUTH', 'หมดเวลาการใช้งาน กรุณาเข้าสู่ระบบใหม่');
    // ปิดปรับปรุง: บุคลากรยังเข้าได้
    if (!session.staff && settings_().maintenance === 'TRUE') throw new AppError('MAINTENANCE', 'ระบบปิดปรับปรุงชั่วคราว');
    if (session.mustChange && ALLOWED_WHEN_MUST_CHANGE.indexOf(action) < 0) {
      throw new AppError('MUST_CHANGE', 'กรุณาตั้งรหัสผ่านใหม่ก่อนใช้งาน');
    }
    const table = session.staff ? STAFF_ACTIONS : PRIVATE_ACTIONS;
    if (!table[action]) throw new AppError('FORBIDDEN', 'ไม่มีสิทธิ์ใช้งานส่วนนี้');
    return json_({ ok: true, data: table[action](session, payload) });
  } catch (err) {
    if (err instanceof AppError) return json_({ ok: false, code: err.code, message: err.message });
    console.error(err && err.stack ? err.stack : err);
    return json_({ ok: false, code: 'SERVER', message: 'เกิดข้อผิดพลาดในระบบ กรุณาลองใหม่' });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
