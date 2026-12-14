/**
 * ============================================================
 *  ExamSeatMap.js — ผังที่นั่งในห้องสอบ (KJST Exam · อ่านอย่างเดียว)
 * ============================================================
 *  action getExamSeatMap {date, start} (ต้องล็อกอิน)
 *  - ให้ดูได้เฉพาะห้องสอบ/ช่วงเวลาที่นักเรียนคนนั้นมีที่นั่งจริง (ตรวจจาก examMine_ ของตัวเอง)
 *  - ส่งเฉพาะโครงห้อง: แถว (คอลัมน์จากซ้ายเมื่อหันหน้าเข้ากระดาน) × โต๊ะที่ (นับจากหน้าห้อง)
 *    แต่ละโต๊ะมีแค่ระดับชั้น + ลำดับที่นั่ง · หัวแถวมีห้องเรียนที่นั่งแถวนั้น — ไม่มีชื่อ/รหัส/เลขที่ของคนอื่น
 *  - วางแบบเดียวกับผังของระบบจัดสอบ (SeatViewer): หน้าห้องอยู่บน, แถว 1 อยู่ซ้าย
 *  - โต๊ะว่าง = ช่องที่ไม่มีคนนั่ง โดยถือว่าทุกแถวมีโต๊ะเท่ากับแถวที่ยาวที่สุดในห้อง
 *    (ข้อมูลที่เผยแพร่ไม่มีความจุห้อง แถวสุดท้ายของห้องจริงอาจมีโต๊ะน้อยกว่า)
 *  แคช: สร้างผังทุกห้องของฉบับนั้นครั้งเดียว (อ่าน Pub_Seats ทั้งชีต) เก็บ 6 ชั่วโมง คีย์มีเลขฉบับ
 * ============================================================
 */

const EXAM_MAP_TTL = 21600;

function examMapKey_(round, ver, date, start, roomNo, plan) {
  // คีย์ CacheService ยาวได้ไม่เกิน 250 ตัวอักษร — ผังอาจเป็นข้อความยาว จึงย่อด้วย hash
  return 'exam:map:' + round + ':v' + ver + ':' + date + '|' + start + '|' + roomNo + '|' + examShortHash_(plan || '');
}

function examShortHash_(t) {
  let h = 0;
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** action getExamSeatMap (session จาก Guard → นักเรียนจาก sid เท่านั้น) */
function getExamSeatMap_(session, p) {
  const found = findById_(session.sid);
  if (!found) throw new AppError('AUTH', 'ไม่พบข้อมูลนักเรียน');
  const s = found.student;
  const cfg = modulesFor_(s).filter(m => m.module_id === 'exam')[0];
  if (!cfg) throw new AppError('FORBIDDEN', 'ไม่มีสิทธิ์เข้าถึงข้อมูลส่วนนี้');
  const date = String((p && p.date) || ''), start = String((p && p.start) || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{1,2}:\d{2}$/.test(start)) throw new AppError('BAD', 'ข้อมูลไม่ถูกต้อง');

  const mine = examMine_(s, cfg);
  if (!mine || !mine.seatsPublished) throw new AppError('NOT_FOUND', 'ยังไม่ได้ประกาศที่นั่งสอบ');
  const day = mine.days.filter(d => d.date === date)[0];
  const slot = day && day.slots.filter(x => x.kind === 'exam' && x.start === start && x.seat)[0];
  if (!slot) throw new AppError('NOT_FOUND', 'ไม่พบที่นั่งสอบของคุณในช่วงเวลานี้');
  const t = slot.seat;

  const ids = examIds_(cfg), round = mine.round.id, ver = mine.published.ver;
  const key = examMapKey_(round, ver, date, start, t.roomNo, t.plan);
  const cache = CacheService.getScriptCache();
  let map = cache.get(key);
  if (!map) {
    const lock = LockService.getScriptLock();
    try {
      lock.waitLock(25000);
      map = cache.get(key);   // คนอื่นอาจสร้างเสร็จระหว่างรอ
      if (!map) map = examBuildMaps_(ids.published, round, ver)[key] || null;
    } finally { lock.releaseLock(); }
  }
  if (!map) throw new AppError('NOT_FOUND', 'ไม่พบผังห้องสอบ');
  const m = typeof map === 'string' ? JSON.parse(map) : map;

  return {
    date: date, start: slot.start, end: slot.end, code: slot.code, name: slot.name,
    room: { no: t.roomNo, name: t.roomName, zone: t.zone },
    me: { row: Number(t.row) || 0, desk: Number(t.col) || 0, no: t.no },
    cols: m.cols, levels: m.levels, count: m.count, testMode: mine.testMode
  };
}

/**
 * อ่าน Pub_Seats ทั้งชีตครั้งเดียว → ผังของทุกห้องสอบ × ช่วงเวลา × ผัง ในฉบับนี้ แล้วเก็บแคช
 * @return {Object} คีย์ → ผัง (object) สำหรับใช้ทันที
 */
function examBuildMaps_(publishedId, round, ver) {
  const sh = SpreadsheetApp.openById(publishedId).getSheetByName(EXAM.SEATS);
  if (!sh) return {};
  const vals = sh.getDataRange().getDisplayValues();
  const head = (vals[0] || []).map(x => String(x).trim());
  const c = n => head.indexOf(n);
  const I = {
    round: c('roundId'), ver: c('ฉบับที่'), level: c('ระดับชั้น'), cls: c('ห้องเรียน'), date: c('วันที่'), start: c('เริ่ม'),
    room: c('ห้องสอบที่'), row: c('แถว'), desk: c('ลำดับในแถว'), no: c('เลขที่นั่ง'), plan: c('ผัง')
  };
  if (I.room < 0 || I.row < 0 || I.desk < 0) return {};

  const groups = {};
  for (let i = 1; i < vals.length; i++) {
    const v = vals[i];
    if (String(v[I.round]).trim() !== round || (Number(v[I.ver]) || 0) !== ver) continue;
    const row = Number(v[I.row]) || 0, desk = Number(v[I.desk]) || 0;
    if (!row || !desk) continue;
    const key = examMapKey_(round, ver, String(v[I.date]).trim(), String(v[I.start]).trim(), String(v[I.room]).trim(), I.plan >= 0 ? String(v[I.plan]).trim() : '');
    const g = groups[key] = groups[key] || {};
    g[row + '-' + desk] = {
      row: row, desk: desk, lv: String(v[I.level]).trim(), cls: I.cls >= 0 ? String(v[I.cls]).trim() : '',
      seq: String(v[I.no] || '').split('-').pop()
    };
  }

  const out = {}, put = {};
  Object.keys(groups).forEach(key => {
    const cells = Object.keys(groups[key]).map(k => groups[key][k]);
    const maxRow = cells.reduce((n, x) => Math.max(n, x.row), 0);
    const maxDesk = cells.reduce((n, x) => Math.max(n, x.desk), 0);   // ทุกแถวมีโต๊ะเท่ากัน (ที่นั่งต่อแถวของห้อง)
    const levels = {};
    const cols = [];
    for (let r = 1; r <= maxRow; r++) {
      const inCol = cells.filter(x => x.row === r);
      const classes = [], lvs = [];
      const desks = [];
      for (let d = 1; d <= maxDesk; d++) {
        const x = inCol.filter(y => y.desk === d)[0];
        if (!x) { desks.push({ d: d, empty: true }); continue; }
        desks.push({ d: d, lv: x.lv, seq: x.seq });
        levels[x.lv] = true;
        if (x.cls && classes.indexOf(x.cls) < 0) classes.push(x.cls);
        if (lvs.indexOf(x.lv) < 0) lvs.push(x.lv);
      }
      cols.push({ n: r, levels: lvs, classes: classes, desks: desks });
    }
    const m = { cols: cols, levels: Object.keys(levels).sort(), count: cells.length };
    out[key] = m;
    put[key] = JSON.stringify(m);
  });

  const cache = CacheService.getScriptCache();
  const keys = Object.keys(put);
  for (let i = 0; i < keys.length; i += 100) {
    const part = {};
    keys.slice(i, i + 100).forEach(k => { part[k] = put[k]; });
    if (cache.putAll) cache.putAll(part, EXAM_MAP_TTL);
    else Object.keys(part).forEach(k => cache.put(k, part[k], EXAM_MAP_TTL));
  }
  return out;
}
