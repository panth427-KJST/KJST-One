/**
 * ============================================================
 *  Students.js — อ่านฐานข้อมูลนักเรียนกลาง (อ่านอย่างเดียว)
 * ============================================================
 *  - อ้างคอลัมน์ด้วยชื่อหัวตาราง ไม่อ้างด้วยตำแหน่ง
 *  - เลขประจำตัวประชาชนใช้เปรียบเทียบในเซิร์ฟเวอร์เท่านั้น ไม่ส่งออกไปหน้าเว็บ
 * ============================================================
 */

/** อ่านทะเบียนนักเรียนทั้งตาราง (ค่าที่แสดง เป็นข้อความทั้งหมด) */
function masterTable_() {
  const sh = SpreadsheetApp.openById(CONFIG.CENTRAL_DB_ID).getSheetByName(CONFIG.CENTRAL_MASTER_SHEET);
  const values = sh.getDataRange().getDisplayValues();
  const header = values[0].map(h => String(h).trim());
  const idx = {};
  header.forEach((h, i) => { idx[h] = i; });
  Object.keys(CONFIG.COL).forEach(k => {
    const name = CONFIG.COL[k];
    if (idx[name] === undefined) idx[name] = -1;
  });
  return { header: header, idx: idx, rows: values.slice(1) };
}

/** แปลงแถวเป็น object ภายใน (มีข้อมูลลับ ใช้ในเซิร์ฟเวอร์เท่านั้น) */
function rowToStudent_(t, r) {
  const g = name => (t.idx[name] >= 0 ? String(r[t.idx[name]]).trim() : '');
  return {
    id: g(CONFIG.COL.ID),
    status: g(CONFIG.COL.STATUS),
    grade: g(CONFIG.COL.GRADE),
    classRoom: g(CONFIG.COL.CLASS_ROOM),
    classCode: g(CONFIG.COL.CLASS_CODE),
    number: g(CONFIG.COL.NUMBER),
    prefix: g(CONFIG.COL.PREFIX),
    first: g(CONFIG.COL.FIRST),
    last: g(CONFIG.COL.LAST),
    email: g(CONFIG.COL.EMAIL).toLowerCase(),
    _dobBe: g(CONFIG.COL.DOB_BE),
    _nid: digits_(g(CONFIG.COL.NATIONAL_ID)),
    _row: r
  };
}

/** หานักเรียนที่กำลังศึกษาด้วยเงื่อนไข */
function findActiveStudent_(predicate) {
  const t = masterTable_();
  for (let i = 0; i < t.rows.length; i++) {
    const s = rowToStudent_(t, t.rows[i]);
    if (s.status === CONFIG.ACTIVE_STATUS && predicate(s)) return { student: s, table: t };
  }
  return null;
}

function findByNationalId_(nid) {
  return findActiveStudent_(s => s._nid && s._nid === nid);
}

function findByEmail_(email) {
  const e = String(email).toLowerCase().trim();
  return findActiveStudent_(s => s.email && s.email === e);
}

function findById_(id) {
  return findActiveStudent_(s => s.id === id);
}

/** ข้อมูลพื้นฐานที่ส่งไปหน้าเว็บได้ (ไม่มีข้อมูลลับ) */
function publicStudent_(s) {
  return {
    id: s.id,
    name: s.prefix + s.first + ' ' + s.last,
    first: s.first,
    grade: s.grade,
    classRoom: s.classRoom,
    number: s.number
  };
}

/** ครูที่ปรึกษาของห้อง */
function advisorsOf_(classRoom) {
  return advisorMap_()[classRoom] || [];
}

/** ชั้น/ห้อง → ครูที่ปรึกษา (ทุกห้อง · cache 5 นาที) — ใช้เป็นรายชื่อห้องเรียนทั้งโรงเรียนด้วย */
function advisorMap_() {
  const cache = CacheService.getScriptCache();
  let map = cache.get('advisors');
  if (map) {
    map = JSON.parse(map);
  } else {
    const v = SpreadsheetApp.openById(CONFIG.CENTRAL_DB_ID).getSheetByName(CONFIG.CENTRAL_ADVISOR_SHEET)
      .getDataRange().getDisplayValues();
    map = {};
    v.slice(1).forEach(r => { if (r[0]) map[r[0]] = [r[1], r[2]].filter(String); });
    cache.put('advisors', JSON.stringify(map), CONFIG.CACHE_SECONDS);
  }
  return map;
}

/* ---------------- ตัวช่วย ---------------- */

/** เก็บเฉพาะตัวเลข */
function digits_(v) {
  return String(v == null ? '' : v).replace(/\D/g, '');
}

/** วันเกิด พ.ศ. dd/mm/yyyy → 'ddmmyyyy' (รหัสเริ่มต้น) */
function dobToPassword_(dobBe) {
  const m = String(dobBe).trim().match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (!m) return '';
  let y = parseInt(m[3], 10);
  if (y < 2400) y += 543; // ถ้าเป็น ค.ศ. แปลงเป็น พ.ศ.
  return ('0' + m[1]).slice(-2) + ('0' + m[2]).slice(-2) + y;
}

/** ปิดบังเลข ปชช. เหลือ 3 หลักท้าย */
function maskNid_(nid) {
  if (!nid || nid.length !== 13) return '';
  return 'x-xxxx-xxxxx-' + nid.slice(10, 12) + '-' + nid.slice(12); // รูปแบบ x-xxxx-xxxxx-12-3
}
