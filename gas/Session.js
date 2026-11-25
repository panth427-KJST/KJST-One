/**
 * ============================================================
 *  Session.js — session token (เก็บใน CacheService อายุ 6 ชม.)
 * ============================================================
 *  token เป็น UUID สุ่ม 2 ชุด ฝั่งเบราว์เซอร์เก็บใน sessionStorage
 *  ข้อมูลใน session มีแค่ รหัสนักเรียน + วิธีเข้า + สถานะต้องเปลี่ยนรหัส
 * ============================================================
 */

function createSession_(student, method, mustChange) {
  const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  const session = { sid: student.id, method: method, mustChange: !!mustChange, created: Date.now() };
  CacheService.getScriptCache().put('s:' + token, JSON.stringify(session), CONFIG.SESSION_SECONDS);
  return { token: token, mustChange: !!mustChange, student: publicStudent_(student) };
}

function getSession_(token) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const raw = CacheService.getScriptCache().get('s:' + token);
  if (!raw) return null;
  const s = JSON.parse(raw);
  s.token = token;
  return s;
}

function updateSession_(session) {
  const left = Math.max(60, CONFIG.SESSION_SECONDS - Math.floor((Date.now() - session.created) / 1000));
  const copy = { sid: session.sid, method: session.method, mustChange: session.mustChange, created: session.created };
  CacheService.getScriptCache().put('s:' + session.token, JSON.stringify(copy), left);
}

function destroySession_(token) {
  CacheService.getScriptCache().remove('s:' + token);
}
