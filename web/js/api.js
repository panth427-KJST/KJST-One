// ============================================================
//  api.js — เรียก Apps Script API + จัดการ token
// ============================================================
//  ส่ง POST แบบ text/plain เพื่อไม่ให้เบราว์เซอร์ส่ง CORS preflight
//  token เก็บใน sessionStorage (ปิดแท็บแล้วหายไป)
// ============================================================
import { CONFIG } from './config.js';

const TOKEN_KEY = 'kjst_portal_token';

const STAFF_KEY = 'kjst_portal_staff';   // role ของบุคลากร คั่นด้วย , (ว่าง = นักเรียน)

export const session = {
  get() { try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch { return memToken; } },
  set(t, roles = []) {
    memToken = t; memRoles = roles.join(',');
    try { sessionStorage.setItem(TOKEN_KEY, t); sessionStorage.setItem(STAFF_KEY, memRoles); } catch { /* ใช้ตัวแปรแทน */ }
  },
  /** role ของบุคลากร — ใช้เลือกหน้าจอเท่านั้น สิทธิ์จริงตรวจที่เซิร์ฟเวอร์ทุกคำขอ */
  roles() { let v = memRoles; try { v = sessionStorage.getItem(STAFF_KEY) || ''; } catch { /* ใช้ตัวแปร */ } return v ? v.split(',') : []; },
  isStaff() { return this.roles().length > 0; },
  can(role) { const r = this.roles(); return r.includes(role) || r.includes('admin'); },
  /** หน้าแรกของบุคลากร */
  staffHome() { const r = this.roles(); return r.includes('admin') ? 'admin' : r.includes('council') ? 'council' : 'lunch'; },
  clear() { memToken = ''; memRoles = ''; try { sessionStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(STAFF_KEY); } catch { /* ไม่เป็นไร */ } }
};
let memToken = '', memRoles = '';

export class ApiError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

export async function call(action, payload = {}) {
  if (!CONFIG.API_URL || !CONFIG.API_URL.startsWith('https://')) {
    throw new ApiError('SETUP', 'ยังไม่ได้ตั้งค่า API_URL ใน js/config.js');
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CONFIG.REQUEST_TIMEOUT_MS);
  let res;
  try {
    res = await fetch(CONFIG.API_URL, {
      method: 'POST',
      body: JSON.stringify({ action, token: session.get(), payload }),
      signal: ctrl.signal,
      redirect: 'follow'
    });
  } catch (e) {
    throw new ApiError('NETWORK', e.name === 'AbortError' ? 'เซิร์ฟเวอร์ตอบช้า กรุณาลองใหม่' : 'เชื่อมต่อไม่ได้ ตรวจสอบอินเทอร์เน็ต');
  } finally {
    clearTimeout(timer);
  }
  let body;
  try { body = await res.json(); } catch { throw new ApiError('SERVER', 'เซิร์ฟเวอร์ตอบกลับไม่ถูกต้อง'); }
  if (!body.ok) {
    if (body.code === 'AUTH') session.clear();
    throw new ApiError(body.code, body.message);
  }
  return body.data;
}
