/**
 * ============================================================
 *  Stats.js — สถิติการใช้งาน KJST One (เฉพาะ admin)
 * ============================================================
 *  แหล่งข้อมูล: ชีต AuditLog (ทุก login / bootstrap / view ของนักเรียน)
 *  สรุปเป็นรายวันลงชีต UsageDaily (1 แถวต่อวัน) แบบอ่านเฉพาะแถวใหม่ต่อจากครั้งก่อน
 *    (ตำแหน่งล่าสุดเก็บใน Script Property STATS_ROW) → หน้าเปิดเร็วแม้ AuditLog โตขึ้นทุกวัน
 *  UsageDaily: date, logins, google, password, opens, views (JSON โมดูล→ครั้ง),
 *              hours (JSON 24 ช่อง = เข้าสู่ระบบรายชั่วโมง), students (JSON {รหัส: [เข้าสู่ระบบ, เปิดแอป]}), updated_at
 *  "ใช้งาน" = มีการเข้าสู่ระบบ หรือเปิดแอป (bootstrap) ในวันนั้น
 *  นับเฉพาะนักเรียน (ไม่นับบุคลากร / เข้าสู่ระบบไม่สำเร็จ)
 *  PDPA: รายชื่อรายห้องส่งให้ admin เท่านั้น ไม่มีเลข ปชช. / วันเกิด
 * ============================================================
 */

const STATS = { SHEET: 'UsageDaily', CHUNK: 5000, CACHE: 300, PROP: 'STATS_ROW' };

/** หน้าแอดมิน: p = { from?, to?, room?, rebuild? } */
function statsGet_(session, p) {
  requireRole_(session, 'admin');
  p = p || {};
  if (p.rebuild) statsRebuild_();
  else statsRollup_();
  const days = statsDays_();
  const all = days.map(d => d.date);
  const today = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd');
  const min = all[0] || today, max = all[all.length - 1] || today;
  const ymd = s => (/^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? String(s) : '');
  let from = ymd(p.from) || min, to = ymd(p.to) || max;
  if (from > to) { const x = from; from = to; to = x; }
  const sel = days.filter(d => d.date >= from && d.date <= to);

  // รวมรายนักเรียนในช่วงที่เลือก + ตลอดทั้งหมด
  const inRange = {}, ever = {}, lastSeen = {};
  days.forEach(d => Object.keys(d.students).forEach(id => { ever[id] = 1; lastSeen[id] = d.date; }));
  sel.forEach(d => Object.keys(d.students).forEach(id => {
    const v = d.students[id], o = inRange[id] || (inRange[id] = [0, 0]);
    o[0] += v[0]; o[1] += v[1];
  }));
  const roster = statsRoster_();
  const out = {
    range: { from: from, to: to, min: min, max: max },
    updatedAt: Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm'),
    totals: { students: roster.list.length, used: 0, ever: 0, logins: 0, google: 0, password: 0, opens: 0 },
    daily: sel.map(d => ({ date: d.date, users: Object.keys(d.students).length, logins: d.logins, opens: d.opens })),
    hours: new Array(24).fill(0), views: {}, grades: [], rooms: []
  };
  sel.forEach(d => {
    out.totals.logins += d.logins; out.totals.google += d.google; out.totals.password += d.password; out.totals.opens += d.opens;
    d.hours.forEach((n, h) => { out.hours[h] += n; });
    Object.keys(d.views).forEach(m => { out.views[m] = (out.views[m] || 0) + d.views[m]; });
  });

  const G = {}, R = {};
  roster.list.forEach(s => {
    const g = G[s.grade] || (G[s.grade] = { grade: s.grade, students: 0, used: 0, ever: 0, logins: 0 });
    const r = R[s.classRoom] || (R[s.classRoom] = { room: s.classRoom, grade: s.grade, students: 0, used: 0, ever: 0, logins: 0 });
    [g, r].forEach(x => {
      x.students++;
      if (inRange[s.id]) { x.used++; x.logins += inRange[s.id][0]; }
      if (ever[s.id]) x.ever++;
    });
    if (inRange[s.id]) out.totals.used++;
    if (ever[s.id]) out.totals.ever++;
  });
  out.grades = Object.keys(G).sort(statsSort_).map(k => G[k]);
  out.rooms = Object.keys(R).sort(statsSort_).map(k => R[k]);

  // รายชื่อในห้องที่เลือก (เฉพาะ admin) — ไม่มีข้อมูลลับ
  if (p.room && R[p.room]) {
    out.room = {
      room: p.room,
      list: roster.list.filter(s => s.classRoom === p.room)
        .sort((a, b) => Number(a.number) - Number(b.number))
        .map(s => ({ no: s.number, name: s.name, logins: inRange[s.id] ? inRange[s.id][0] : 0, opens: inRange[s.id] ? inRange[s.id][1] : 0, last: lastSeen[s.id] || '' }))
    };
  }
  return out;
}

/** เรียง "ม.1/2" ตามชั้นแล้วตามห้องเป็นตัวเลข */
function statsSort_(a, b) {
  const pa = String(a).match(/(\d+)(?:\/(\d+))?/) || [], pb = String(b).match(/(\d+)(?:\/(\d+))?/) || [];
  return (Number(pa[1]) || 99) - (Number(pb[1]) || 99) || (Number(pa[2]) || 0) - (Number(pb[2]) || 0) || String(a).localeCompare(String(b));
}

/** นักเรียนกำลังศึกษาทั้งหมด (แคช) → { list: [{id, grade, classRoom, number, name}] } */
function statsRoster_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('stats:roster');
  if (hit) return JSON.parse(hit);
  const t = masterTable_(), list = [];
  t.rows.forEach(r => {
    const s = rowToStudent_(t, r);
    if (s.status !== CONFIG.ACTIVE_STATUS || !s.id) return;
    list.push({ id: s.id, grade: s.grade || 'ไม่ระบุ', classRoom: s.classRoom || 'ไม่ระบุ', number: s.number, name: (s.prefix + s.first + ' ' + s.last).trim() });
  });
  const out = { list: list };
  try { cache.put('stats:roster', JSON.stringify(out), 3600); } catch (e) { /* ใหญ่เกินแคช → อ่านใหม่ทุกครั้ง */ }
  return out;
}

/* ==================== สรุปรายวัน ==================== */

function statsSheet_() {
  const ss = portalDb_();
  let sh = ss.getSheetByName(STATS.SHEET);
  if (!sh) {
    sh = ss.insertSheet(STATS.SHEET);
    sh.getRange(1, 1, 1, 9).setValues([['date', 'logins', 'google', 'password', 'opens', 'views', 'hours', 'students', 'updated_at']]);
  }
  return sh;
}

/** อ่าน UsageDaily ทั้งหมด → [{date, logins, google, password, opens, views, hours, students, _row}] เรียงตามวัน */
function statsDays_() {
  const v = statsSheet_().getDataRange().getDisplayValues();
  const h = v[0], ix = k => h.indexOf(k);
  const J = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (e) { return d; } };
  return v.slice(1).map((r, i) => ({
    date: String(r[ix('date')]).replace(/^'/, ''), logins: Number(r[ix('logins')]) || 0, google: Number(r[ix('google')]) || 0,
    password: Number(r[ix('password')]) || 0, opens: Number(r[ix('opens')]) || 0,
    views: J(r[ix('views')], {}), hours: J(r[ix('hours')], new Array(24).fill(0)), students: J(r[ix('students')], {}), _row: i + 2
  })).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d.date)).sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** ล้างสรุปแล้วสร้างใหม่จาก AuditLog ทั้งหมด */
function statsRebuild_() {
  const sh = statsSheet_();
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 9).setValues(new Array(sh.getLastRow() - 1).fill(0).map(() => new Array(9).fill('')));
  PropertiesService.getScriptProperties().setProperty(STATS.PROP, '1');
  statsRollup_(true);
}

/** อ่านแถวใหม่ของ AuditLog แล้วรวมเข้า UsageDaily */
function statsRollup_(force) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const props = PropertiesService.getScriptProperties();
    const log = portalDb_().getSheetByName('AuditLog');
    if (!log) return;
    const last = log.getLastRow();
    let done = Number(props.getProperty(STATS.PROP)) || 1;    // แถวที่ประมวลผลแล้ว (1 = หัวตาราง)
    if (done > last) done = 1;                                 // AuditLog ถูกล้าง/ย่อ → เริ่มใหม่
    if (done >= last && !force) return;
    const acc = {};
    for (let start = done + 1; start <= last; start += STATS.CHUNK) {
      const n = Math.min(STATS.CHUNK, last - start + 1);
      log.getRange(start, 1, n, 6).getDisplayValues().forEach(r => statsAdd_(acc, r));
    }
    statsMerge_(acc);
    props.setProperty(STATS.PROP, String(last));
  } finally { lock.releaseLock(); }
}

/** แถว AuditLog: timestamp, student_id, action, module, method, result */
function statsAdd_(acc, r) {
  const sid = String(r[1] || '').replace(/^'/, '').trim(), action = r[2], result = r[5];
  if (!sid || sid.indexOf('staff:') === 0) return;
  const isLogin = action === 'login' && (result === 'ok' || result === 'first');
  if (!isLogin && action !== 'bootstrap' && action !== 'view') return;
  const t = statsTime_(r[0]);
  if (!t) return;
  const id = /^\d+$/.test(sid) ? ('00000' + sid).slice(-5) : sid;   // เติม 0 ที่อาจหาย
  const d = acc[t.date] || (acc[t.date] = { logins: 0, google: 0, password: 0, opens: 0, views: {}, hours: new Array(24).fill(0), students: {} });
  const st = d.students[id] || (d.students[id] = [0, 0]);
  if (isLogin) {
    d.logins++; st[0]++; d.hours[t.hour]++;
    if (r[4] === 'google') d.google++; else d.password++;
  } else if (action === 'bootstrap') { d.opens++; st[1]++; }
  else { const m = r[3] || 'other'; d.views[m] = (d.views[m] || 0) + 1; }
}

/** "27/11/2026, 12:55:45" (ค่าที่แสดงในชีต เวลาไทย) หรือข้อความวันที่แบบอื่น → { date, hour } */
function statsTime_(s) {
  s = String(s || '');
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}),?\s+(\d{1,2}):/);
  if (m) {
    let y = Number(m[3]); if (y > 2400) y -= 543;
    return { date: y + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2), hour: Number(m[4]) % 24 };
  }
  const t = Date.parse(s);
  if (isNaN(t)) return null;
  const d = new Date(t);
  return { date: Utilities.formatDate(d, 'Asia/Bangkok', 'yyyy-MM-dd'), hour: (new Date(t + 7 * 3600e3)).getUTCHours() };
}

/** รวมผลลงชีต (วันเดิม = บวกเพิ่ม, วันใหม่ = แถวใหม่) */
function statsMerge_(acc) {
  const dates = Object.keys(acc).sort();
  if (!dates.length) return;
  const sh = statsSheet_(), have = {};
  statsDays_().forEach(d => { have[d.date] = d; });
  const now = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm');
  dates.forEach(date => {
    const a = acc[date], old = have[date];
    if (old) {
      ['logins', 'google', 'password', 'opens'].forEach(k => { a[k] += old[k]; });
      Object.keys(old.views).forEach(m => { a.views[m] = (a.views[m] || 0) + old.views[m]; });
      old.hours.forEach((n, h) => { a.hours[h] += n; });
      Object.keys(old.students).forEach(id => {
        const s = a.students[id] || (a.students[id] = [0, 0]);
        s[0] += old.students[id][0]; s[1] += old.students[id][1];
      });
    }
    const row = ["'" + date, a.logins, a.google, a.password, a.opens, JSON.stringify(a.views), JSON.stringify(a.hours), JSON.stringify(a.students), now];
    if (old) sh.getRange(old._row, 1, 1, row.length).setValues([row]);
    else sh.appendRow(row);
  });
}
