/**
 * ============================================================
 *  Auth.js — ลงชื่อเข้าใช้ 2 ช่องทาง + รหัสผ่าน
 * ============================================================
 *  A) Google @kjst.ac.th : ตรวจ ID token กับ Google แล้วจับคู่ อีเมลนักเรียน
 *  B) เลข ปชช. + รหัสผ่าน : ครั้งแรกใช้วันเกิด (ววดดปปปป พ.ศ.) แล้วบังคับตั้งรหัสใหม่
 *  - เก็บเฉพาะ hash (SHA-256 + salt + pepper วนซ้ำ) ในชีต Credentials
 *  - ผิด 5 ครั้งล็อก 15 นาที / ข้อความผิดพลาดไม่บอกว่าผิดช่องไหน
 * ============================================================
 */

const LOGIN_FAILED = 'ข้อมูลเข้าสู่ระบบไม่ถูกต้อง';

/* ==================== B) เลข ปชช. + รหัสผ่าน ==================== */

function loginPassword_(payload) {
  const st = settings_();
  if (st.password_login === 'FALSE') throw new AppError('DISABLED', 'ปิดการเข้าสู่ระบบด้วยรหัสผ่านชั่วคราว');
  checkGlobalThrottle_();

  const nid = digits_(payload.nid);
  const pw = String(payload.password || '');
  if (nid.length !== 13 || !pw) throw new AppError('LOGIN', LOGIN_FAILED);

  const lockKey = 'fail:' + sha_(nid).slice(0, 24);
  assertNotLocked_(lockKey);

  const found = findByNationalId_(nid);
  if (!found) { recordFail_(lockKey); throw new AppError('LOGIN', LOGIN_FAILED); }
  const s = found.student;

  const cred = getCredential_(s.id);
  let mustChange = false;

  if (!cred || cred.reset) {
    // ยังไม่เคยตั้งรหัส หรือถูกรีเซ็ต → ใช้วันเกิดเป็นรหัสเริ่มต้น
    // ถูกรีเซ็ตโดยสภา/แอดมิน (cred.reset) เข้าได้เสมอ · ยังไม่เคยตั้งรหัส ต้องอยู่ในช่วงเปิดให้เข้าครั้งแรก
    if (!cred && !firstLoginOpen_(st)) throw new AppError('FIRST_CLOSED', 'ยังไม่เปิดให้เข้าใช้ครั้งแรก ติดต่อ' + (st.contact || 'ครูที่ปรึกษา'));
    const initial = dobToPassword_(s._dobBe);
    if (!initial || digits_(pw) !== initial) { recordFail_(lockKey); throw new AppError('LOGIN', LOGIN_FAILED); }
    mustChange = true;
  } else {
    if (hashPassword_(pw, cred.salt) !== cred.hash) { recordFail_(lockKey); throw new AppError('LOGIN', LOGIN_FAILED); }
    mustChange = cred.mustChange;
  }

  clearFail_(lockKey);
  touchLastLogin_(s.id);
  audit_(s.id, 'login', '', 'password', mustChange ? 'first' : 'ok');
  return createSession_(s, 'password', mustChange);
}

/** ตั้งรหัสผ่านใหม่ (ต้องลงชื่อเข้าใช้แล้ว) */
function changePassword_(session, payload) {
  const pw = String(payload.newPassword || '');
  const problems = validatePassword_(pw, session.sid);
  if (problems.length) throw new AppError('WEAK', problems.join(' / '));

  if (!session.mustChange) {
    // เปลี่ยนรหัสปกติ ต้องยืนยันรหัสเดิม
    const cred = getCredential_(session.sid);
    if (cred && !cred.reset && hashPassword_(String(payload.oldPassword || ''), cred.salt) !== cred.hash) {
      throw new AppError('LOGIN', 'รหัสผ่านเดิมไม่ถูกต้อง');
    }
  }

  const salt = Utilities.getUuid();
  saveCredential_(session.sid, hashPassword_(pw, salt), salt);
  session.mustChange = false;
  updateSession_(session);
  audit_(session.sid, 'change_password', '', session.method, 'ok');
  return { ok: true };
}

function validatePassword_(pw, sid) {
  const out = [];
  if (pw.length < CONFIG.MIN_PASSWORD) out.push('อย่างน้อย ' + CONFIG.MIN_PASSWORD + ' ตัวอักษร');
  if (!/[0-9]/.test(pw) || !/[A-Za-z฀-๿]/.test(pw)) out.push('ต้องมีทั้งตัวเลขและตัวอักษร');
  const found = findById_(sid);
  if (found) {
    const s = found.student;
    const d = digits_(pw);
    if (d && (d === dobToPassword_(s._dobBe) || (s._nid && s._nid.indexOf(d) >= 0 && d.length >= 6) || d === s.id)) {
      out.push('ห้ามใช้วันเกิด เลข ปชช. หรือเลขประจำตัวนักเรียน');
    }
  }
  return out;
}

/* ==================== A) Google @kjst.ac.th ==================== */

function loginGoogle_(payload) {
  const st = settings_();
  if (st.google_login === 'FALSE') throw new AppError('DISABLED', 'ปิดการเข้าสู่ระบบด้วย Google ชั่วคราว');
  const clientId = googleClientId_();
  if (!clientId) throw new AppError('SETUP', 'ยังไม่ได้ตั้งค่า Google Sign-In');

  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(String(payload.credential || '')), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new AppError('LOGIN', 'ไม่สามารถยืนยันบัญชี Google ได้');
  const info = JSON.parse(res.getContentText());

  const ok = info.aud === clientId &&
    String(info.email_verified) === 'true' &&
    info.hd === CONFIG.ALLOWED_DOMAIN &&
    Number(info.exp) * 1000 > Date.now() &&
    (info.iss === 'accounts.google.com' || info.iss === 'https://accounts.google.com');
  if (!ok) throw new AppError('LOGIN', 'ใช้ได้เฉพาะบัญชี @' + CONFIG.ALLOWED_DOMAIN);

  const staff = staffInfo_(info.email);
  if (staff.roles.length) return createStaffSession_(info.email, staff);

  const found = findByEmail_(info.email);
  if (!found) {
    audit_('', 'login', '', 'google', 'no_match');
    throw new AppError('NO_MATCH', 'บัญชีนี้ยังไม่ได้ผูกกับข้อมูลนักเรียน ติดต่อ' + (st.contact || 'ครูที่ปรึกษา'));
  }
  touchLastLogin_(found.student.id);
  audit_(found.student.id, 'login', '', 'google', 'ok');
  return createSession_(found.student, 'google', false);
}

/* ==================== Credentials sheet ==================== */

function credSheet_() {
  return portalDb_().getSheetByName('Credentials');
}

function getCredential_(sid) {
  const v = credSheet_().getDataRange().getDisplayValues();
  for (let i = 1; i < v.length; i++) {
    if (v[i][0] === sid) {
      return {
        row: i + 1,
        hash: v[i][1],
        salt: v[i][2],
        mustChange: v[i][3] === 'TRUE',
        reset: v[i][6] === 'TRUE' || !v[i][1]
      };
    }
  }
  return null;
}

function saveCredential_(sid, hash, salt) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = credSheet_();
    const now = new Date();
    const cred = getCredential_(sid);
    if (cred) {
      sh.getRange(cred.row, 2, 1, 6).setValues([[hash, salt, 'FALSE', now, sh.getRange(cred.row, 6).getValue(), 'FALSE']]);
    } else {
      sh.appendRow(["'" + sid, hash, salt, 'FALSE', now, now, 'FALSE', '']);
    }
  } finally {
    lock.releaseLock();
  }
}

function touchLastLogin_(sid) {
  const cred = getCredential_(sid);
  if (cred) credSheet_().getRange(cred.row, 6).setValue(new Date());
}

/* ==================== Rate limit ==================== */

function assertNotLocked_(key) {
  const n = Number(CacheService.getScriptCache().get(key) || 0);
  if (n >= CONFIG.MAX_FAIL) throw new AppError('LOCKED', 'ลองผิดหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่');
}

function recordFail_(key) {
  const c = CacheService.getScriptCache();
  c.put(key, String(Number(c.get(key) || 0) + 1), CONFIG.LOCK_SECONDS);
  c.put('gfail', String(Number(c.get('gfail') || 0) + 1), 600);
}

function clearFail_(key) {
  CacheService.getScriptCache().remove(key);
}

function checkGlobalThrottle_() {
  if (Number(CacheService.getScriptCache().get('gfail') || 0) > CONFIG.GLOBAL_FAIL_LIMIT) {
    throw new AppError('BUSY', 'ระบบปิดรับการเข้าสู่ระบบชั่วคราว กรุณาลองใหม่ภายหลัง');
  }
}

/** ช่วงเปิดให้ใช้วันเกิดเป็นรหัสเริ่มต้น เช่น "2026-12-01 ถึง 2026-12-31" (ว่าง = เปิด) */
function firstLoginOpen_(st) {
  const v = String(st.first_login_open || '').trim();
  if (!v) return true;
  const m = v.match(/(\d{4}-\d{2}-\d{2}).*?(\d{4}-\d{2}-\d{2})/);
  if (!m) return true;
  const today = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd');
  return today >= m[1] && today <= m[2];
}

/* ==================== Hash ==================== */

function sha_(text) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return bytes.map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}

function hashPassword_(pw, salt) {
  const pepper = prop_('PEPPER') || '';
  let h = sha_(salt + ':' + pw + ':' + pepper);
  for (let i = 1; i < CONFIG.HASH_ROUNDS; i++) h = sha_(h + salt);
  return h;
}
