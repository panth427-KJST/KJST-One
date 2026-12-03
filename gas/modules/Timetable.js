/**
 * ============================================================
 *  modules/Timetable.js — ตารางเรียนรายสัปดาห์ (5 วัน × 9 คาบ) + การสอนแทน (อ่านอย่างเดียว)
 * ============================================================
 *  แหล่งข้อมูล: Google Sheet ระบบสอนแทน "KJST Substitute Teaching"
 *    (ใส่ ID ในชีต Modules → sheet_id ของแถว timetable)
 *    - ClassTimetable : class, day(0=จ.), period(0-9), code, subject, teachers, room
 *    - Items          : รายการจัดรายคาบ (date, period, method, sub_teacher, swap_*, ack, request_status)
 *    - ClassAway      : ห้องที่ไม่อยู่ (ไปกิจกรรม/ค่าย)
 *    - Settings       : TT_META (เวลาคาบ), HOLIDAYS, TERM_NAME, TERM_START, TERM_END
 *
 *  สถานะที่แสดง (ตัดสินใจ: แสดงทันทีที่จัด ไม่ต้องรอครบ เพราะคาบลามักรับทราบไม่ทัน)
 *    ok      = สมบูรณ์ หรือครูผู้สอนแทนกดรับทราบแล้ว
 *    pending = จัดแล้ว รอครูรับทราบ (แสดงเส้นประ)
 *    todo    = ต้องจัดใหม่ / ส่งกลับแก้ไข / ครูปฏิเสธ → "รอจัดสอนแทน" (สีแดง)
 *    ยกเลิก  = ไม่แสดง
 *  PDPA: ไม่ส่งเหตุผล/ประเภทการลาของครู และไม่ส่งเหตุผลที่ห้องไม่อยู่
 *  ห้ามเขียนกลับฐานข้อมูลสอนแทน (อ่านอย่างเดียว)
 * ============================================================
 */

globalThis.KJST_MODULES = globalThis.KJST_MODULES || {};

const TT = {
  PERIODS: [1, 2, 3, 4, 5, 6, 7, 8, 9], WEEK_LIMIT: 20,
  SKIP_CODES: ['HR', 'MEET', 'PLC', 'ประชุม'], TODO: ['ต้องจัดใหม่', 'ส่งกลับแก้ไข'],
  TITLE_RE: /^(ว่าที่ร้อยตรี|ว่าที่ร\.ต\.|สิบเอก|ส\.อ\.|นางสาว|นาง|นาย)\s*/
};

KJST_MODULES.timetable = {
  summary: function (s, cfg) {
    const db = ttDb_(cfg), now = ttNow_();
    if (now.dow > 4 || db.holidays.indexOf(now.date) >= 0) return { title: 'วันนี้ไม่มีเรียน', lines: [] };
    const mon = addDays_(now.date, -now.dow);
    const row = ttWeek_(db, s.classRoom, mon)[now.dow];
    const changed = row.filter(c => c.ch && c.ch.type !== 'out').length;
    const next = row.filter(c => c.kind === 'class' && c.end > now.hm)[0];
    if (!next) return { title: 'หมดคาบเรียนวันนี้แล้ว', lines: [] };
    const subj = (next.ch && next.ch.subject) || next.subject;
    return {
      title: subj.length > 22 ? subj.slice(0, 21) + '…' : subj,
      lines: [(next.start <= now.hm ? 'ตอนนี้ ' : 'ต่อไป ') + next.time + (next.ch ? ' · ' + next.ch.label : '')],
      alert: changed ? 'วันนี้มีการเปลี่ยนแปลง ' + changed + ' คาบ' : ''
    };
  },

  detail: function (s, cfg, params) {
    const db = ttDb_(cfg), now = ttNow_();
    const thisMon = addDays_(now.date, now.dow > 4 ? 7 - now.dow : -now.dow); // เสาร์-อาทิตย์ → สัปดาห์หน้า
    const minW = db.termStart ? ttWeeksBetween_(thisMon, ttMonday_(db.termStart)) : -TT.WEEK_LIMIT;
    const maxW = db.termEnd ? ttWeeksBetween_(thisMon, ttMonday_(db.termEnd)) : TT.WEEK_LIMIT;
    let w = Math.round(Number((params && params.week) || 0)) || 0;
    w = Math.max(Math.max(minW, -TT.WEEK_LIMIT), Math.min(Math.min(maxW, TT.WEEK_LIMIT), w));
    const mon = addDays_(thisMon, w * 7);
    const dates = [0, 1, 2, 3, 4].map(i => addDays_(mon, i));
    return {
      term: db.term, classRoom: s.classRoom, today: now.date, hm: now.hm,
      week: w, minWeek: Math.max(minW, -TT.WEEK_LIMIT), maxWeek: Math.min(maxW, TT.WEEK_LIMIT),
      dates: dates, holidays: dates.filter(d => db.holidays.indexOf(d) >= 0),
      periods: TT.PERIODS, times: TT.PERIODS.map(p => String(db.meta.times[p] || '').replace(' น.', '')),
      grid: ttWeek_(db, s.classRoom, mon)
    };
  }
};

/* ==================== อ่านข้อมูล (แคช) ==================== */

function ttDb_(cfg) {
  const id = String((cfg && cfg.sheet_id) || '').trim();
  if (!id) throw new AppError('CONFIG', 'ยังไม่ได้ตั้งค่าแหล่งข้อมูลตารางเรียน');
  const cache = CacheService.getScriptCache();
  const hit = cache.get('tt:base2');
  let base;
  if (hit) {
    base = JSON.parse(hit);
  } else {
    const st = {};
    ttSheet_(id, 'Settings').rows.forEach(r => { st[r.key] = r.value; });
    let meta = {};
    try { meta = JSON.parse(st.TT_META || '{}'); } catch (e) { meta = {}; }
    base = {
      term: st.TERM_NAME || '', termStart: st.TERM_START || '', termEnd: st.TERM_END || '',
      holidays: String(st.HOLIDAYS || '').split(',').map(x => x.trim()).filter(Boolean),
      meta: { times: meta.times || [] }
    };
    cache.put('tt:base2', JSON.stringify(base), 21600);
  }
  base.id = id;
  return base;
}

/** ตารางของห้อง (ทั้งสัปดาห์) แคช 6 ชม. ต่อห้อง */
function ttClassRows_(db, room) {
  const cache = CacheService.getScriptCache(), key = 'tt:c:' + room;
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  const rows = ttSheet_(db.id, 'ClassTimetable').rows.filter(r => r.class === room)
    .map(r => [Number(r.day), Number(r.period), r.code, r.subject, r.teachers, r.room]);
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

/* ==================== ตารางรายสัปดาห์ ==================== */

/** grid[วัน 0-4][คาบ 1-9] = { p, code, subject, teacher, room, kind, time, start, end, ch? }  (แคช 5 นาที) */
function ttWeek_(db, room, mon) {
  const cache = CacheService.getScriptCache(), key = 'tt:w:' + room + ':' + mon;
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  const dates = [0, 1, 2, 3, 4].map(i => addDays_(mon, i));
  const base = ttClassRows_(db, room);
  const grid = dates.map((d, dow) => TT.PERIODS.map(p => {
    const r = base.filter(x => x[0] === dow && x[1] === p)[0];
    const time = String(db.meta.times[p] || '').replace(' น.', '');
    const cell = { p: p, time: time, start: time.split('-')[0] || '', end: time.split('-')[1] || '', code: '', subject: '', teacher: '', room: '', kind: 'free' };
    if (!r) return cell;
    cell.code = r[2]; cell.subject = r[3];
    cell.kind = r[2] === 'พักกลางวัน' ? 'lunch' : r[2] === 'เลือก' ? 'elective' : TT.SKIP_CODES.indexOf(r[2]) >= 0 ? 'meet' : 'class';
    cell.teacher = String(r[4] || '').split(';').map(x => ttShort_(x)).filter(Boolean).join(', ');
    cell.room = String(r[5] || '').replace('ห้อง ' + room, '').trim();
    return cell;
  }));
  const put = (date, period, ch) => {
    const di = dates.indexOf(date), pi = TT.PERIODS.indexOf(Number(period));
    if (di < 0 || pi < 0) return;
    const cell = grid[di][pi], RANK = { away: 3, todo: 2 };
    if (cell.ch && (RANK[cell.ch.type] || 1) > (RANK[ch.type] || 1)) return;
    cell.ch = ch;
  };

  ttSheet_(db.id, 'Items').rows.forEach(r => {
    if (r.class !== room || r.request_status === 'ยกเลิก' || TT.SKIP_CODES.indexOf(r.code) >= 0) return;
    const inWeek = dates.indexOf(r.date) >= 0 || dates.indexOf(r.swap_date) >= 0;
    if (!inWeek) return;
    const todo = TT.TODO.indexOf(r.request_status) >= 0 || r.ack === 'declined';
    const state = r.request_status === 'สมบูรณ์' || r.ack === 'ack' ? 'ok' : 'pending';
    const own = { code: r.code, subject: r.subject };
    if (todo) {
      if (r.method !== 'none') put(r.date, r.period, Object.assign({ type: 'todo', state: 'todo', label: 'รอจัดสอนแทน', teacher: '' }, own));
    } else if (r.method === 'sub' && r.sub_teacher) {
      put(r.date, r.period, Object.assign({ type: 'sub', state: state, label: 'สอนแทน', teacher: ttShort_(r.sub_teacher) }, own));
    } else if (r.method === 'swapF' && r.swap_date) {
      put(r.date, r.period, { type: 'out', state: state, label: 'ย้ายออก', code: '', subject: '', teacher: '', note: 'ย้ายไป' + ttDateLabel_(r.swap_date) + ' คาบ ' + r.swap_period });
      put(r.swap_date, r.swap_period, Object.assign({ type: 'in', state: state, label: 'ย้ายมา', teacher: ttShort_(r.teacher), note: 'ย้ายมาจาก ' + ttDateLabel_(r.date) + ' คาบ ' + r.period }, own));
    } else if (r.method === 'swapT' && r.swap_teacher) {
      put(r.date, r.period, { type: 'swap', state: state, label: 'สลับคาบ', code: r.swap_code, subject: r.swap_subject, teacher: ttShort_(r.swap_teacher), note: 'สลับกับ ' + ttDateLabel_(r.swap_date) + ' คาบ ' + r.swap_period });
      if (r.swap_date) put(r.swap_date, r.swap_period, Object.assign({ type: 'swap', state: state, label: 'สลับคาบ', teacher: ttShort_(r.teacher), note: 'สลับกับ ' + ttDateLabel_(r.date) + ' คาบ ' + r.period }, own));
    }
  });

  ttSheet_(db.id, 'ClassAway').rows.forEach(r => {
    if (r.status !== 'active' || dates.indexOf(r.date) < 0) return;
    if (String(r.classes).split(',').map(x => x.trim()).indexOf(room) < 0) return;
    const ps = ttPeriodList_(r.periods);
    TT.PERIODS.forEach(p => {
      if (!ps.length || ps.indexOf(p) >= 0) put(r.date, p, { type: 'away', state: 'ok', label: 'ห้องไม่อยู่', code: '', subject: '', teacher: '', note: 'ทั้งห้องไปกิจกรรมนอกห้องเรียน' });
    });
  });
  cache.put(key, JSON.stringify(grid), 300);
  return grid;
}

/* ==================== ตัวช่วย ==================== */

/** "1-3,5" → [1,2,3,5] */
function ttPeriodList_(s) {
  const out = [];
  String(s || '').split(',').map(x => x.trim()).filter(Boolean).forEach(x => {
    const m = x.match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) { for (let i = Number(m[1]); i <= Number(m[2]); i++) out.push(i); } else if (/^\d+$/.test(x)) out.push(Number(x));
  });
  return out;
}

function ttNow_() {
  const d = new Date();
  const date = Utilities.formatDate(d, 'Asia/Bangkok', 'yyyy-MM-dd');
  return { date: date, hm: Utilities.formatDate(d, 'Asia/Bangkok', 'HH.mm'), dow: (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7 };
}

function ttMonday_(ymd) {
  const dow = (new Date(ymd + 'T00:00:00Z').getUTCDay() + 6) % 7;
  return addDays_(ymd, -dow);
}

function ttWeeksBetween_(fromMon, toMon) {
  return Math.round((new Date(toMon + 'T00:00:00Z') - new Date(fromMon + 'T00:00:00Z')) / (7 * 864e5));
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
  const D = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.'];
  const M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const p = String(ymd).split('-');
  if (p.length !== 3) return ymd;
  const dow = (new Date(ymd + 'T00:00:00Z').getUTCDay() + 6) % 7;
  return D[dow] + ' ' + Number(p[2]) + ' ' + M[Number(p[1]) - 1];
}
