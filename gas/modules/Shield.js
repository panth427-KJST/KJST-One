/**
 * ============================================================
 *  modules/Shield.js — ความประพฤติ (KJST Shield · อ่านอย่างเดียว)
 * ============================================================
 *  ชีต Modules → sheet_id ของแถว shield = "<DATA_ID>,<SYSTEM_ID>"
 *    DATA   (KJST Shield database): Students, BehaviorLog, MeasureLog, DressChecks
 *    SYSTEM (KJST Shield System)  : Config (BASE_SCORE, YEAR, TERM), CertRules
 *  คำนวณแบบเดียวกับ KJST Shield (Summary.gs buildSummary_ / studentDetail_ มุมมองนักเรียน):
 *    คะแนน = BASE_SCORE − หัก + เพิ่ม · นับเฉพาะรายการช่วงชั้นเดียวกัน (ขึ้น ม.4 เริ่มใหม่) และไม่ถูกยกเลิก
 *    ระดับใบรับรองจาก CertRules · มาตรการของปีการศึกษาปัจจุบัน (ไม่นับที่ยกเลิก)
 *  ไม่ส่ง: ผู้บันทึก, เหตุผลการยกเลิก, ระดับความเสี่ยง/คำแนะนำสำหรับครู, ข้อมูลผู้ปกครอง, บันทึกการดูแล (CareLogs)
 * ============================================================
 */

globalThis.KJST_MODULES = globalThis.KJST_MODULES || {};

KJST_MODULES.shield = {
  summary: function (s, cfg) {
    const d = shdData_(s, cfg);
    return {
      title: 'คะแนนความประพฤติ ' + d.score,
      lines: [d.cert],
      alert: d.measuresNow.length ? 'มีมาตรการที่ต้องปฏิบัติ ' + d.measuresNow.length + ' รายการ' : ''
    };
  },
  detail: function (s, cfg) { return shdData_(s, cfg); }
};

function shdData_(s, cfg) {
  const ids = String((cfg && cfg.sheet_id) || '').split(',').map(x => x.trim());
  if (!ids[0] || !ids[1]) throw new AppError('CONFIG', 'ยังไม่ได้ตั้งค่าแหล่งข้อมูลความประพฤติ');
  const cache = CacheService.getScriptCache(), key = 'shd:' + s.id;
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);

  const sys = SpreadsheetApp.openById(ids[1]), data = SpreadsheetApp.openById(ids[0]);
  const C = {};
  attRows_(sys, 'Config').forEach(r => { C[r.key] = r.value; });
  const base = Number(C.BASE_SCORE) || 100, year = String(C.YEAR || ''), today = todayTh_();
  const certs = attRows_(sys, 'CertRules').filter(r => r.label).map(r => ({
    min: r.min_score === '' ? null : Number(r.min_score), max: r.max_score === '' ? null : Number(r.max_score),
    label: r.label, issue: String(r.issue_cert).toUpperCase() === 'TRUE', sort: Number(r.sort_order) || 99
  })).sort((a, b) => a.sort - b.sort);

  const grade = String(s.classRoom).split('/')[0];
  const stage = Number(grade.replace(/\D/g, '')) >= 4 ? 'ม.ปลาย' : 'ม.ต้น';

  let plus = 0, minus = 0;
  const logs = attRows_(data, 'BehaviorLog').filter(b => b.student_id === s.id).map(b => {
    const pts = Number(b.points) || 0, counted = b.stage === stage && b.status !== 'void';
    if (counted) { if (pts < 0) minus -= pts; else plus += pts; }
    return { id: b.log_id, date: b.date, item: b.item_name, category: b.category, points: pts, note: b.note, counted: counted, voided: b.status === 'void' };
  }).sort((a, b) => (a.date < b.date ? 1 : -1));
  const score = base - minus + plus;
  const cert = certs.filter(r => (r.min === null || score >= r.min) && (r.max === null || score <= r.max))[0] || { label: '-', issue: false };

  const measures = attRows_(data, 'MeasureLog').filter(m => m.student_id === s.id && m.status !== 'void').map(m => {
    const start = m.start_date, end = m.end_date;
    return {
      logId: m.log_id, date: m.date, year: m.year, name: m.name, days: Number(m.days) || 0, start: start, end: end,
      probation: String(m.probation).toUpperCase() === 'TRUE',
      state: !end ? 'บันทึกแล้ว' : today < start ? 'ยังไม่เริ่ม' : today <= end ? 'กำลังดำเนินการ' : 'ครบกำหนดแล้ว'
    };
  }).sort((a, b) => (a.date < b.date ? 1 : -1));
  const mByLog = {};
  measures.forEach(m => { (mByLog[m.logId] = mByLog[m.logId] || []).push(m.name); });
  logs.forEach(l => { l.measures = (mByLog[l.id] || []).join(', '); delete l.id; });
  const thisYear = measures.filter(m => m.year === year);
  measures.forEach(m => { delete m.logId; });

  const dress = attRows_(data, 'DressChecks').filter(d => d.student_id === s.id)
    .map(d => ({ date: d.date, items: d.items, note: d.note }))
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  const out = {
    year: year, term: String(C.TERM || ''), stage: stage, base: base,
    score: score, plus: plus, minus: minus, cert: cert.label, certOk: cert.issue,
    certRules: certs.map(r => ({ min: r.min, max: r.max, label: r.label, issue: r.issue })),
    measuresNow: thisYear.filter(m => m.state === 'กำลังดำเนินการ' || m.state === 'ยังไม่เริ่ม'),
    probation: thisYear.filter(m => m.probation).length,
    contract: thisYear.filter(m => /สัญญา/.test(m.name)).length,
    measures: measures, logs: logs, dress: dress
  };
  cache.put(key, JSON.stringify(out), 300);
  return out;
}
