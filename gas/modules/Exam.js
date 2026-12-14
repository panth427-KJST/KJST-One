/**
 * ============================================================
 *  modules/Exam.js — "การสอบของฉัน" (KJST Exam · อ่านอย่างเดียว)
 * ============================================================
 *  ตารางสอบของระดับชั้นตัวเอง (Pub_Schedule) + เลขที่นั่งรายวิชา (Pub_Seats) + การเปลี่ยนแปลง (Pub_Changes)
 *  - กรองแถวด้วยรหัสนักเรียนจาก Guard เท่านั้น (examStudentRows_) ไม่ส่งข้อมูลของคนอื่น
 *  - ที่นั่งเปลี่ยนได้ภายในวันเดียว (ผังทั้งระดับ / ผังช่วงวิชากลุ่มเลือก) → ป้าย "ย้ายที่นั่ง" / "กลับที่นั่งเดิม"
 *  - ช่วงวิชากลุ่มเลือกที่นักเรียนไม่มีที่นั่ง → "ช่วงนี้ไม่มีสอบ"
 *  - ส่วน SEATS ยังไม่เผยแพร่ → แสดงเฉพาะตารางสอบของระดับ + "ที่นั่งสอบจะประกาศเร็ว ๆ นี้"
 *  ตั้งค่า/แหล่งข้อมูล: ดู gas/Exam.js
 * ============================================================
 */

globalThis.KJST_MODULES = globalThis.KJST_MODULES || {};

KJST_MODULES.exam = {
  summary: function (s, cfg) {
    const d = examMine_(s, cfg);
    if (!d) return { title: 'ยังไม่มีตารางสอบ', lines: [] };
    const n = d.next;
    return {
      title: d.round.name,
      lines: n ? ['ถัดไป ' + examDayTh_(n.date) + ' ' + n.start + ' ' + n.name, n.seat ? 'ที่นั่ง ' + n.seat : '']
        .filter(String) : [d.days.length ? 'สอบครบทุกวิชาแล้ว' : 'ระดับชั้นของคุณไม่มีสอบในรอบนี้'],
      alert: d.changes ? 'ที่นั่ง/ตารางสอบมีการเปลี่ยนแปลง' : (d.seatsPublished ? '' : 'ที่นั่งสอบจะประกาศเร็ว ๆ นี้')
    };
  },
  detail: function (s, cfg) {
    return examMine_(s, cfg) || { none: true, testMode: examTestMode_() };
  }
};

/** ข้อมูลการสอบของนักเรียนคนนี้ (ส่วนที่ขึ้นกับเวลาปัจจุบันคำนวณใหม่ทุกครั้ง) */
function examMine_(s, cfg) {
  const ids = examIds_(cfg);
  const sched = examSchedule_(ids, '');
  if (!sched) return null;
  const round = sched.round;
  const meta = examMeta_(ids.published).filter(m => m.round === round.id);
  const latest = part => meta.filter(m => m.part === part).sort((a, b) => b.ver - a.ver)[0] || null;
  const seatsMeta = latest('SEATS'), schedMeta = latest('SCHEDULE');
  const ver = meta.reduce((n, m) => Math.max(n, m.ver), 0);

  const cache = CacheService.getScriptCache();
  const key = 'exam:me2:' + round.id + ':v' + round.ver + '.' + (seatsMeta ? seatsMeta.ver : 0) + '.' + ver + ':' + s.id;
  let base = cache.get(key);
  if (base) base = JSON.parse(base);
  else {
    base = examBuild_(s, sched, ids, seatsMeta, ver);
    const pubAt = (seatsMeta || schedMeta || {}).at || '';
    base.published = { ver: seatsMeta ? seatsMeta.ver : (schedMeta ? schedMeta.ver : round.ver), at: pubAt };
    cache.put(key, JSON.stringify(base), CONFIG.CACHE_SECONDS);
  }

  // ส่วนที่ขึ้นกับเวลา
  const today = todayTh_(), now = examNowHm_();
  let next = null;
  base.days.some(d => d.slots.some(x => {
    if (x.kind !== 'exam' || d.date < today || (d.date === today && x.end <= now)) return false;
    next = { date: d.date, start: x.start, code: x.code, name: x.name, seat: x.seat ? x.seat.no : '' };
    return true;
  }));
  return Object.assign(base, { today: today, now: now, next: next, testMode: examTestMode_() });
}

/** ประกอบการ์ดรายวันจากตารางของระดับ + แถวที่นั่งของนักเรียน */
function examBuild_(s, sched, ids, seatsMeta, ver) {
  const round = sched.round;
  const room = String(s.classRoom || '').trim(), level = room.split('/')[0] || s.grade;
  const pub = ids.published ? SpreadsheetApp.openById(ids.published) : null;
  const seatsPublished = !!(pub && seatsMeta);

  const seatBy = {};
  if (seatsPublished) {
    examStudentRows_(pub, EXAM.SEATS, s.id)
      .filter(r => r.roundId === round.id && (Number(r['ฉบับที่']) || 0) === seatsMeta.ver)
      .forEach(r => {
        seatBy[r.examId] = {
          date: r['วันที่'], start: r['เริ่ม'], end: r['สิ้นสุด'], code: r['รหัสวิชา'], name: r['ชื่อวิชา'],
          seat: {
            no: r['เลขที่นั่ง'], roomNo: r['ห้องสอบที่'], roomName: r['ชื่อห้องสอบ'], zone: r['โซน'],
            row: r['แถว'], col: r['ลำดับในแถว'], plan: r['ผัง']
          }
        };
      });
  }

  const mine = sched.items.filter(i => i.level === level);
  const byDate = {};
  const add = (date, x) => { (byDate[date] = byDate[date] || []).push(x); };
  const elective = {};   // ช่วงวิชากลุ่มเลือกที่ยังไม่มีที่นั่ง: 'date|start' → slot
  const used = {};

  mine.forEach(i => {
    if (i.type === 'break') { add(i.date, { kind: 'break', start: i.start, end: i.end, name: i.name }); return; }
    const inRoom = i.rooms.indexOf(room) >= 0;
    const mandatory = i.who === 'all' || ((i.who === 'rooms' || i.who === 'rooms+elective') && inRoom);
    const seat = seatBy[i.id];
    if (seat || mandatory) {
      used[i.id] = true;
      add(i.date, { kind: 'exam', id: i.id, start: i.start, end: i.end, min: i.min, code: i.code, name: i.name, who: i.who, seat: seat ? seat.seat : null });
      return;
    }
    if (i.who === 'rooms') return;   // วิชาของห้องอื่น
    const k = i.date + '|' + i.start;
    elective[k] = elective[k] || { date: i.date, start: i.start, end: i.end, items: [] };
    elective[k].items.push({ code: i.code, name: i.name, min: i.min });
  });

  // ที่นั่งของวิชาที่ไม่อยู่ในตารางระดับ (กันข้อมูลตกหล่น)
  Object.keys(seatBy).forEach(id => {
    if (used[id]) return;
    const x = seatBy[id];
    add(x.date, { kind: 'exam', id: id, start: x.start, end: x.end, min: 0, code: x.code, name: x.name, who: 'elective', seat: x.seat });
  });

  // ช่วงกลุ่มเลือก: มีวิชาสอบช่วงเดียวกันแล้ว = ข้าม · ที่นั่งเผยแพร่แล้วแต่ไม่มีแถว = ไม่มีสอบ · ยังไม่เผยแพร่ = แสดงเป็นวิชากลุ่มเลือก
  Object.keys(elective).forEach(k => {
    const e = elective[k];
    if ((byDate[e.date] || []).some(x => x.kind === 'exam' && x.start === e.start)) return;
    if (seatsPublished) add(e.date, { kind: 'none', start: e.start, end: e.end });
    else e.items.forEach(it => add(e.date, { kind: 'exam', start: e.start, end: e.end, min: it.min, code: it.code, name: it.name, who: 'elective', seat: null }));
  });

  const days = Object.keys(byDate).sort().map(date => {
    const slots = byDate[date].sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
    const seen = [];
    let prev = '';
    slots.forEach(x => {
      if (x.kind !== 'exam' || !x.seat) return;
      if (prev && x.seat.no !== prev) x.move = seen.indexOf(x.seat.no) >= 0 ? 'back' : 'moved';
      if (seen.indexOf(x.seat.no) < 0) seen.push(x.seat.no);
      prev = x.seat.no;
    });
    return { date: date, label: examDayTh_(date), seats: seen, slots: slots };
  });

  // การเปลี่ยนแปลงของฉบับล่าสุดของรอบ (เฉพาะแถวของนักเรียนคนนี้)
  let changes = null;
  if (pub && ver) {
    const nameOf = {};
    sched.items.forEach(i => { nameOf[i.id] = i.name; });
    const items = examStudentRows_(pub, EXAM.CHANGES, s.id)
      .filter(r => r.roundId === round.id && (Number(r['ฉบับที่']) || 0) === ver)
      .map(r => ({ type: r['ประเภท'], code: r['รหัสวิชา'], name: nameOf[r.examId] || '', date: r['วันที่'], start: r['เริ่ม'], from: r['เดิม'], to: r['ใหม่'] }));
    if (items.length) changes = { ver: ver, items: items };
  }

  return {
    round: { id: round.id, name: round.name }, level: level, classRoom: room,
    seatsPublished: seatsPublished, days: days, changes: changes
  };
}
