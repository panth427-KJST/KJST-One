/**
 * ============================================================
 *  Exam.js — ตารางสอบจาก KJST Exam (อ่านอย่างเดียว)
 * ============================================================
 *  ชีต Modules → แถว exam: sheet_id = "<KJST-Exam-Schedule-Public>,<KJST-Exam-Published>"
 *    Schedule-Public: Pub_Schedule (ไม่มีข้อมูลรายบุคคล) → หน้าแรก (getExamPublic, ไม่ต้องล็อกอิน)
 *    Published      : Pub_Meta, Pub_Seats, Pub_Changes  → การสอบของฉัน (modules/Exam.js, ต้องล็อกอิน)
 *  ปิด enabled ของแถว exam = ซ่อนทุกส่วนของการสอบ
 *  Settings → exam_test_mode (ค่าเริ่มต้น TRUE) = แสดงแถบเตือน "อยู่ระหว่างทดสอบระบบ" + ลายน้ำ
 *  ไม่ส่งคอลัมน์ "หมายเหตุ" ของ Pub_Schedule (เป็นบันทึกภายในของงานวัดผล)
 *  แคช: ตัวชี้ฉบับล่าสุด 60 วินาที · ข้อมูล 5 นาที โดยคีย์มีเลขฉบับ → เผยแพร่ฉบับใหม่แล้วเห็นภายใน 1 นาที
 * ============================================================
 */

const EXAM = {
  SCHEDULE: 'Pub_Schedule', META: 'Pub_Meta', SEATS: 'Pub_Seats', CHANGES: 'Pub_Changes',
  PTR_SECONDS: 60,
  WHO: { 'ทั้งระดับ': 'all', 'ระบุห้อง': 'rooms', 'กลุ่มเลือก': 'elective', 'ห้อง+กลุ่มเลือก': 'rooms+elective' }
};

/** แถว exam ในชีต Modules ที่เปิดใช้ (ไม่มี = null) */
function examCfg_() {
  return moduleConfigs_().filter(m => m.module_id === 'exam' && m.enabled)[0] || null;
}

function examIds_(cfg) {
  const ids = String((cfg && cfg.sheet_id) || '').split(',').map(x => x.trim());
  if (!ids[0]) throw new AppError('CONFIG', 'ยังไม่ได้ตั้งค่าแหล่งข้อมูลการสอบ');
  return { schedule: ids[0], published: ids[1] || '' };
}

/** ช่วงทดสอบระบบ: ตั้ง exam_test_mode = FALSE ในชีต Settings เพื่อปิดแถบเตือนและลายน้ำ */
function examTestMode_() {
  return String(settings_().exam_test_mode || 'TRUE').toUpperCase() !== 'FALSE';
}

/** action getExamPublic (สาธารณะ) — ข้อมูลจาก Pub_Schedule เท่านั้น ห้ามแตะไฟล์ Published */
function getExamPublic_(p) {
  const cfg = examCfg_();
  if (!cfg) return null;
  const roundId = /^[\w-]{1,40}$/.test(String((p && p.roundId) || '')) ? String(p.roundId) : '';
  const sched = examSchedule_(examIds_(cfg), roundId);
  if (!sched) return null;
  let classes = {};
  try { classes = examClasses_(); } catch (e) { console.error('exam classes: ' + e.message); }
  return Object.assign({}, sched, { classes: classes, testMode: examTestMode_() });
}

/**
 * ตารางสอบของรอบที่เลือก (ฉบับล่าสุดของรอบนั้น)
 * รอบอัตโนมัติ = รอบที่ยังสอบไม่จบและเริ่มเร็วที่สุด ถ้าจบหมดแล้ว = รอบล่าสุด
 */
function examSchedule_(ids, roundId) {
  const cache = CacheService.getScriptCache();
  const ptrKey = 'exam:sptr:' + (roundId || '_');
  const ptr = cache.get(ptrKey);
  if (ptr) {
    if (ptr === 'none') return null;
    const hit = cache.get(ptr);
    if (hit) return JSON.parse(hit);
  }

  const rows = attRows_(SpreadsheetApp.openById(ids.schedule), EXAM.SCHEDULE).filter(r => r.roundId && r['วันที่']);
  const rounds = {};
  rows.forEach(r => {
    const x = rounds[r.roundId] = rounds[r.roundId] || { id: r.roundId, name: r['ชื่อรอบ'], ver: 0, first: r['วันที่'], last: r['วันที่'] };
    x.ver = Math.max(x.ver, Number(r['ฉบับที่']) || 0);
    if (r['วันที่'] < x.first) x.first = r['วันที่'];
    if (r['วันที่'] > x.last) x.last = r['วันที่'];
  });
  const today = todayTh_(), list = Object.keys(rounds).map(k => rounds[k]);
  let round = roundId ? rounds[roundId] : null;
  if (!round) {
    const open = list.filter(x => x.last >= today).sort((a, b) => (a.first < b.first ? -1 : 1));
    round = open[0] || list.sort((a, b) => (a.last < b.last ? 1 : -1))[0] || null;
  }
  if (!round) { cache.put(ptrKey, 'none', EXAM.PTR_SECONDS); return null; }

  const items = rows.filter(r => r.roundId === round.id && (Number(r['ฉบับที่']) || 0) === round.ver).map(r => ({
    id: r.examId,
    type: r['ประเภท'] === 'พัก' ? 'break' : 'exam',
    date: r['วันที่'], level: r['ระดับชั้น'], start: r['เริ่ม'], end: r['สิ้นสุด'], min: Number(r['นาที']) || 0,
    code: r['รหัสวิชา'], name: r['ชื่อวิชา'],
    who: EXAM.WHO[r['ผู้สอบ']] || 'all',
    rooms: String(r['ห้องเรียน'] || '').split(',').map(x => x.trim()).filter(String)
  })).sort((a, b) => (a.date + a.start + a.level < b.date + b.start + b.level ? -1 : 1));

  // วันสอบ + ระดับที่สอบในวันนั้น (สำหรับการ์ดประกาศ)
  const byDate = {};
  items.filter(i => i.type === 'exam').forEach(i => {
    byDate[i.date] = byDate[i.date] || {};
    byDate[i.date][i.level] = true;
  });
  const days = Object.keys(byDate).sort().map(d => ({
    date: d, levels: Object.keys(byDate[d]).sort((a, b) => examLevelNo_(a) - examLevelNo_(b))
  }));

  const out = {
    round: { id: round.id, name: round.name, ver: round.ver },
    start: days.length ? days[0].date : round.first,
    end: days.length ? days[days.length - 1].date : round.last,
    days: days, items: items
  };
  const key = 'exam:pub:' + round.id + ':v' + round.ver;
  cache.put(key, JSON.stringify(out), CONFIG.CACHE_SECONDS);
  cache.put(ptrKey, key, EXAM.PTR_SECONDS);
  return out;
}

/** ห้องเรียนของแต่ละระดับ (จากรายชื่อห้องในฐานข้อมูลกลาง) เช่น { 'ม.5': ['ม.5/1', …] } */
function examClasses_() {
  const out = {};
  Object.keys(advisorMap_()).forEach(cr => {
    const m = String(cr).match(/^(ม\.\d)\/(\d+)$/);
    if (!m) return;
    (out[m[1]] = out[m[1]] || []).push(cr);
  });
  Object.keys(out).forEach(k => out[k].sort((a, b) => Number(a.split('/')[1]) - Number(b.split('/')[1])));
  return out;
}

/** Pub_Meta ทั้งชีต (เล็ก · cache 60 วินาที) */
function examMeta_(publishedId) {
  if (!publishedId) return [];
  const cache = CacheService.getScriptCache();
  const hit = cache.get('exam:meta');
  if (hit) return JSON.parse(hit);
  const rows = attRows_(SpreadsheetApp.openById(publishedId), EXAM.META).filter(r => r.roundId).map(r => ({
    round: r.roundId, part: String(r['ส่วน']).toUpperCase(), ver: Number(r['ฉบับที่']) || 0, at: r['เผยแพร่เมื่อ']
  }));
  cache.put('exam:meta', JSON.stringify(rows), EXAM.PTR_SECONDS);
  return rows;
}

/**
 * แถวของนักเรียนคนเดียวจากชีตขนาดใหญ่ (Pub_Seats ~12,000 แถว)
 * ค้นด้วย TextFinder ในคอลัมน์ "รหัสนักเรียน" แล้วอ่านเฉพาะแถวที่พบ — ไม่โหลดข้อมูลของคนอื่นเข้ามา
 */
function examStudentRows_(ss, name, sid) {
  const sh = ss.getSheetByName(name);
  if (!sh) return [];
  const lastRow = sh.getLastRow(), lastCol = sh.getLastColumn();
  if (lastRow < 2) return [];
  const head = sh.getRange(1, 1, 1, lastCol).getDisplayValues()[0].map(x => String(x).trim());
  const col = head.indexOf('รหัสนักเรียน') + 1;
  if (!col) throw new AppError('CONFIG', 'ไม่พบคอลัมน์รหัสนักเรียนในชีต ' + name);
  const found = sh.getRange(2, col, lastRow - 1, 1).createTextFinder(sid).matchEntireCell(true).findAll()
    .map(c => c.getRow()).sort((a, b) => a - b);
  // รวมแถวที่ติดกันเป็นช่วงเดียว อ่านทีละช่วง
  const runs = [];
  found.forEach(r => {
    const last = runs[runs.length - 1];
    if (last && r === last.start + last.n) last.n++; else runs.push({ start: r, n: 1 });
  });
  const out = [];
  runs.forEach(run => sh.getRange(run.start, 1, run.n, lastCol).getDisplayValues().forEach(v => {
    const o = {};
    head.forEach((k, i) => { o[k] = String(v[i] == null ? '' : v[i]).trim(); });
    if (o['รหัสนักเรียน'] === sid) out.push(o);
  }));
  return out;
}

/* ---------------- ตัวช่วย ---------------- */

function examLevelNo_(level) { return Number(String(level).replace(/\D/g, '')) || 0; }

const EXAM_DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const EXAM_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
/** '2026-12-28' → 'จ. 28 ธ.ค.' */
function examDayTh_(ymd) {
  const d = new Date(ymd + 'T00:00:00Z');
  if (isNaN(d)) return ymd;
  return EXAM_DOW[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + EXAM_MON[d.getUTCMonth()];
}

/** เวลาปัจจุบัน (ไทย) 'HH:mm' */
function examNowHm_() { return nowTh_().slice(11, 16); }
