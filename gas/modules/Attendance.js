/**
 * ============================================================
 *  modules/Attendance.js — เวลาเรียน (การมาเรียนรายวัน · อ่านอย่างเดียว)
 * ============================================================
 *  แหล่งข้อมูล: KJST Shield database (ใส่ ID ในชีต Modules → sheet_id ของแถว attendance)
 *    - AttendanceStats     : สรุปรายภาคเรียนของแต่ละคน (year, term, student_id, present, official, leave, late, absent, days, dress)
 *    - AttendanceRoomDaily : วันที่แต่ละห้องเช็กชื่อแล้ว (year, term, date, grade, room, ...)
 *    - AttendanceDaily     : เก็บเฉพาะรายการที่ "ไม่ใช่มาปกติ" (ลา/ราชการ/สาย/ขาด) หรือมาแต่แต่งกายผิดระเบียบ (dress_items)
 *  วันที่ห้องเช็กชื่อแล้ว แต่ไม่มีรายการของนักเรียน = มาเรียน
 *  ส่งเฉพาะข้อมูลของนักเรียนที่เข้าสู่ระบบ
 * ============================================================
 */

globalThis.KJST_MODULES = globalThis.KJST_MODULES || {};

const ATT = { STATUSES: ['มา', 'สาย', 'ลา', 'ราชการ', 'ขาด'] };

KJST_MODULES.attendance = {
  summary: function (s, cfg) {
    const d = attData_(s, cfg);
    const t = d.today;
    const title = t.status ? 'วันนี้: ' + attLabel_(t.status) : t.weekend ? 'วันนี้วันหยุด' : 'วันนี้ยังไม่ได้เช็กชื่อ';
    const st = d.stats;
    return {
      title: title,
      lines: st ? ['ภาคเรียนนี้ มา ' + st.present + ' · สาย ' + st.late + ' · ลา ' + st.leave + ' · ขาด ' + st.absent] : [],
      alert: st && st.absent > 0 ? 'ขาดเรียน ' + st.absent + ' วัน' : ''
    };
  },

  detail: function (s, cfg) {
    return attData_(s, cfg);
  }
};

function attData_(s, cfg) {
  const id = String((cfg && cfg.sheet_id) || '').trim();
  if (!id) throw new AppError('CONFIG', 'ยังไม่ได้ตั้งค่าแหล่งข้อมูลเวลาเรียน');
  const cache = CacheService.getScriptCache(), key = 'att:' + s.id;
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);

  const parts = String(s.classRoom).match(/^(ม\.\d)\/(\d+)$/) || [];
  const grade = parts[1] || '', room = parts[2] || '';
  const ss = SpreadsheetApp.openById(id);

  // สถิติภาคเรียนล่าสุดของนักเรียน
  const stats = attRows_(ss, 'AttendanceStats').filter(r => r.student_id === s.id)
    .sort((a, b) => (Number(b.year) * 10 + Number(b.term)) - (Number(a.year) * 10 + Number(a.term)))[0] || null;
  const year = stats ? stats.year : '', term = stats ? stats.term : '';

  // วันที่ห้องนี้เช็กชื่อแล้ว (ภาคเรียนเดียวกัน)
  const checked = {};
  attRows_(ss, 'AttendanceRoomDaily').forEach(r => {
    if (r.grade === grade && r.room === room && (!year || (r.year === year && r.term === term))) checked[r.date] = true;
  });
  const dates = Object.keys(checked).sort();
  const from = dates[0] || '';

  // รายการเฉพาะของนักเรียน
  const days = {};
  dates.forEach(dt => { days[dt] = { s: 'มา' }; });
  attRows_(ss, 'AttendanceDaily').forEach(r => {
    if (r.student_id !== s.id || (from && r.date < from)) return;
    days[r.date] = { s: ATT.STATUSES.indexOf(r.status) >= 0 ? r.status : 'มา' };
    if (r.dress_items) days[r.date].d = r.dress_items;
  });

  const today = todayTh_();
  const dow = new Date(today + 'T00:00:00Z').getUTCDay();
  const out = {
    term: year ? term + '/' + year : '',
    today: { date: today, status: days[today] ? days[today].s : '', dress: days[today] ? days[today].d || '' : '', weekend: dow === 0 || dow === 6 },
    stats: stats ? {
      present: Number(stats.present) || 0, late: Number(stats.late) || 0, leave: Number(stats.leave) || 0,
      official: Number(stats.official) || 0, absent: Number(stats.absent) || 0, days: Number(stats.days) || 0,
      dress: Number(stats.dress) || 0, updatedAt: stats.updated_at
    } : null,
    from: from, days: days
  };
  cache.put(key, JSON.stringify(out), 300);
  return out;
}

function attRows_(ss, name) {
  const sh = ss.getSheetByName(name);
  if (!sh) return [];
  const v = sh.getDataRange().getDisplayValues();
  const h = v[0].map(x => String(x).trim());
  return v.slice(1).map(r => { const o = {}; h.forEach((k, i) => { o[k] = String(r[i] || '').trim(); }); return o; });
}

function attLabel_(st) {
  return { 'มา': 'มาเรียน', 'สาย': 'มาสาย', 'ลา': 'ลา', 'ราชการ': 'ไปราชการ/กิจกรรม', 'ขาด': 'ขาดเรียน' }[st] || st;
}
