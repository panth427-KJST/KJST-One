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
 * ============================================================
 */

const PUBLIC_ACTIONS = {
  home: () => homeContent_(),
  loginPassword: (p) => loginPassword_(p),
  loginGoogle: (p) => loginGoogle_(p)
};

const PRIVATE_ACTIONS = {
  bootstrap: (s) => bootstrap_(s),
  module: (s, p) => moduleDetail_(s, p),
  changePassword: (s, p) => changePassword_(s, p),
  councilList: (s) => councilList_(s),
  greetingSave: (s, p) => greetingSave_(s, p),
  greetingDelete: (s, p) => greetingDelete_(s, p),
  announceSave: (s, p) => announceSave_(s, p),
  announceDelete: (s, p) => announceDelete_(s, p),
  logout: (s) => { destroySession_(s.token); audit_(s.sid, 'logout', '', s.method, 'ok'); return { ok: true }; }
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

    if (!PRIVATE_ACTIONS[action]) throw new AppError('BAD_ACTION', 'คำขอไม่ถูกต้อง');

    if (settings_().maintenance === 'TRUE') throw new AppError('MAINTENANCE', 'ระบบปิดปรับปรุงชั่วคราว');

    const session = getSession_(String(req.token || ''));
    if (!session) throw new AppError('AUTH', 'หมดเวลาการใช้งาน กรุณาเข้าสู่ระบบใหม่');
    if (session.mustChange && ALLOWED_WHEN_MUST_CHANGE.indexOf(action) < 0) {
      throw new AppError('MUST_CHANGE', 'กรุณาตั้งรหัสผ่านใหม่ก่อนใช้งาน');
    }
    return json_({ ok: true, data: PRIVATE_ACTIONS[action](session, payload) });
  } catch (err) {
    if (err instanceof AppError) return json_({ ok: false, code: err.code, message: err.message });
    console.error(err && err.stack ? err.stack : err);
    return json_({ ok: false, code: 'SERVER', message: 'เกิดข้อผิดพลาดในระบบ กรุณาลองใหม่' });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
