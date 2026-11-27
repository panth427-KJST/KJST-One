/**
 * ============================================================
 *  modules/Timetable.js — ตารางเรียน + การสอนแทน (อ่านอย่างเดียว)
 * ============================================================
 *  แหล่งข้อมูล: Google Sheet ระบบสอนแทน "KJST Substitute Teaching"
 *    (ใส่ ID ในชีต Modules → sheet_id ของแถว timetable)
 *    - ClassTimetable : class, day(0=จ.), period(0-9), code, subject, teachers, room
 *    - Items          : รายการจัดสอนแทนรายคาบ (date, period, class, method, sub_teacher, swap_*, request_status)
 *    - ClassAway      : ห้องที่ไม่อยู่ทั้งวัน (ไปกิจกรรม/ค่าย)
 *    - Settings       : TT_META (เวลาคาบ), HOLIDAYS, TERM_NAME
 *  PDPA: ไม่ส่งเหตุผลการลา/ประเภทการลาของครูไปหน้าเว็บ — บอกแค่ว่าใครสอนแทน/ย้ายไปคาบไหน
 *  ห้ามเขียนกลับฐานข้อมูลสอนแทน (อ่านอย่างเดียว)
 * ============================================================
 */

globalThis.KJST_MODULES = globalThis.KJST_MODULES || {};

const TT = { CHANGE_DAYS: 7, SKIP_CODES: ['HR', 'MEET', 'PLC', 'ประชุม'], TITLE_RE: /^(ว่าที่ร้อยตรี|ว่าที่ร\.ต\.|สิบเอก|ส\.อ\.|นางสาว|นาง|นาย)\s*/ };

KJST_MODULES.timetable = {
  summary: function (s, cfg) {
    const db = ttDb_(cfg);
    const now = ttNow_();
    const day = ttDay_(db, s.classRoom, now.date);
    const changes = ttChanges_(db, s.classRoom, now.date, now.date);
    if (!day.length) return { title: 'วันนี้ไม่มีเรียน', lines: [] };
    const next = day.filter(p => p.end > now.hm && p.kind === 'class')[0];
    if (!next) return { title: 'หมดคาบเรียนวันนี้แล้ว', lines: [] };
    const ch = changes.filter(c => c.period === next.period)[0];
    const subj = next.subject.length > 22 ? next.subject.slice(0, 21) + '…' : next.subject;
    return {
      title: subj,
      lines: [(next.start <= now.hm ? 'ตอนนี้ ' : 'ต่อไป ') + next.timeLabel + (ch ? ' · ' + ch.short : '')],
      alert: changes.length ? 'วันนี้สอนแทน ' + changes.length + ' คาบ' : ''
    };
  },

  detail: function (s, cfg) {
    const db = ttDb_(cfg);
    const now = ttNow_();
    const days = [0, 1, 2, 3, 4].map(d => ({ name: db.meta.days[d] || '', periods: ttClassDay_(db, s.classRoom, d) }));
    return {
      term: db.term, classRoom: s.classRoom, today: now.date, dow: now.dow, hm: now.hm,
      times: db.meta.times, days: days,
      changes: ttChanges_(db, s.classRoom, now.date, addDays_(now.date, TT.CHANGE_DAYS)),
      holidays: db.holidays.filter(h => h >= now.date).slice(0, 5)
    };
  }
};

/* ==================== อ่านข้อมูล (แคช) ==================== */

function ttDb_(cfg) {
  const id = String((cfg && cfg.sheet_id) || '').trim();
  if (!id) throw new AppError('CONFIG', 'ยังไม่ได้ตั้งค่าแหล่งข้อมูลตารางเรียน');
  const cache = CacheService.getScriptCache();
  const hit = cache.get('tt:base');
  let base;
  if (hit) {
    base = JSON.parse(hit);
  } else {
    const ss = SpreadsheetApp.openById(id);
    const st = {};
    ss.getSheetByName('Settings').getDataRange().getDisplayValues().slice(1).forEach(r => { st[r[0]] = r[1]; });
    let meta = {};
    try { meta = JSON.parse(st.TT_META || '{}'); } catch (e) { meta = {}; }
    base = {
      term: st.TERM_NAME || '',
      holidays: String(st.HOLIDAYS || '').split(',').map(x => x.trim()).filter(Boolean),
      meta: { days: meta.days || ['วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์'], times: meta.times || [] }
    };
    cache.put('tt:base', JSON.stringify(base), 21600);
  }
  base.id = id;
  return base;
}

/** ตารางของห้อง (ทั้งสัปดาห์) แคช 6 ชม. ต่อห้อง */
function ttClassRows_(db, room) {
  const cache = CacheService.getScriptCache(), key = 'tt:c:' + room;
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  const t = ttSheet_(db.id, 'ClassTimetable');
  const rows = t.rows.filter(r => r.class === room).map(r => [Number(r.day), Number(r.period), r.code, r.subject, r.teachers, r.room]);
  cache.put(key, JSON.stringify(rows), 21600);
  return rows;
}

function ttSheet_(id, name) {
  const sh = SpreadsheetApp.openById(id).getSheetByName(name);
  if (!sh) return { rows: [] };
  const v = sh.getDataRange().getDisplayValues();
  const h = v[0].map(x => String(x).trim());
  return { rows: v.slice(1).map(r => { const o = {}; h.forEach((k, i) => { o[k] = String(r[i]).trim(); }); return o; }) };
}

/* ==================== แปลงเป็นข้อมูลแสดงผล ==================== */

function ttClassDay_(db, room, dow) {
  return ttClassRows_(db, room).filter(r => r[0] === dow).sort((a, b) => a[1] - b[1]).map(r => {
    const time = String(db.meta.times[r[1]] || '').replace(' น.', '');
    const code = r[2];
    const kind = code === 'พักกลางวัน' ? 'lunch' : code === 'HR' ? 'hr' : code === 'เลือก' ? 'elective' : TT.SKIP_CODES.indexOf(code) >= 0 ? 'meet' : 'class';
    return {
      period: r[1], code: code, subject: r[3], kind: kind,
      teacher: String(r[4] || '').split(';').map(x => ttShort_(x)).filter(Boolean).join(', '),
      room: String(r[5] || '').replace('ห้อง ' + room, '').trim(),
      start: time.split('-')[0] || '', end: time.split('-')[1] || '', timeLabel: time
    };
  });
}

/** คาบของวันที่ (คำนึงวันหยุด/เสาร์อาทิตย์) */
function ttDay_(db, room, ymd) {
  if (db.holidays.indexOf(ymd) >= 0) return [];
  const dow = (new Date(ymd + 'T00:00:00Z').getUTCDay() + 6) % 7; // 0 = จันทร์
  return dow > 4 ? [] : ttClassDay_(db, room, dow);
}

/** การเปลี่ยนแปลงของห้องระหว่างวันที่ from..to (แคช 5 นาที) */
function ttChanges_(db, room, from, to) {
  const cache = CacheService.getScriptCache(), key = 'tt:x:' + room + ':' + from + ':' + to;
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  const out = [];
  ttSheet_(db.id, 'Items').rows.forEach(r => {
    if (r.class !== room || r.date < from || r.date > to) return;
    if (r.request_status !== 'สมบูรณ์' || TT.SKIP_CODES.indexOf(r.code) >= 0) return;
    const p = Number(r.period), when = { date: r.date, period: p, time: String(r.time || '').replace(' น.', ''), subject: r.subject };
    if (r.method === 'sub' && r.sub_teacher) {
      out.push(Object.assign(when, { type: 'sub', short: ttShort_(r.sub_teacher) + ' สอนแทน', text: ttShort_(r.sub_teacher) + ' สอนแทน' }));
    } else if (r.method === 'swapF' && r.swap_date) {
      out.push(Object.assign(when, { type: 'move', short: 'ย้ายคาบ', text: 'ย้ายไปเรียน ' + ttDateLabel_(r.swap_date) + ' คาบ ' + r.swap_period }));
    } else if (r.method === 'swapT' && r.swap_teacher) {
      out.push(Object.assign(when, { type: 'swap', short: 'สลับเป็น ' + r.swap_subject, text: 'สลับเป็น ' + r.swap_subject + ' (' + ttShort_(r.swap_teacher) + ')' }));
    }
  });
  ttSheet_(db.id, 'ClassAway').rows.forEach(r => {
    if (r.status !== 'active' || r.date < from || r.date > to) return;
    if (String(r.classes).split(',').map(x => x.trim()).indexOf(room) < 0) return;
    out.push({ date: r.date, period: -1, time: '', subject: '', type: 'away', short: 'ห้องไปกิจกรรม', text: 'ทั้งห้องไปกิจกรรมนอกห้องเรียน' + (r.periods ? ' (คาบ ' + r.periods + ')' : ' ทั้งวัน') });
  });
  out.sort((a, b) => a.date.localeCompare(b.date) || a.period - b.period);
  cache.put(key, JSON.stringify(out), 300);
  return out;
}

/* ==================== ตัวช่วย ==================== */

function ttNow_() {
  const d = new Date();
  const date = Utilities.formatDate(d, 'Asia/Bangkok', 'yyyy-MM-dd');
  return { date: date, hm: Utilities.formatDate(d, 'Asia/Bangkok', 'HH.mm'), dow: (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7 };
}

/** "นางสาวนฤมล มนจังหรีด" → "ครูนฤมล" · "Mr.Joemari ..." → "Mr. Joemari" */
function ttShort_(name) {
  name = String(name || '').trim();
  if (!name) return '';
  const m = name.match(/^(Mr|Ms|Mrs|Miss)\.?\s*(\S+)/i);
  if (m) return m[1] + '. ' + m[2];
  return 'ครู' + name.replace(TT.TITLE_RE, '').split(/\s+/)[0];
}

function ttDateLabel_(ymd) {
  const M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const p = String(ymd).split('-');
  return p.length === 3 ? Number(p[2]) + ' ' + M[Number(p[1]) - 1] : ymd;
}
