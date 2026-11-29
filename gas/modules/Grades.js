/**
 * ============================================================
 *  modules/Grades.js — ผลการเรียน (รายงานผลสิ้นภาคเรียน · อ่านอย่างเดียว) — module id: score
 * ============================================================
 *  แหล่งข้อมูล: KJST Shield database → ชีต GradeTerm (ใส่ ID ในชีต Modules → sheet_id ของแถว score)
 *    term, grade, student_id, room, no, name, gpa, gp_sum, cr_sum, cr_reg, cr_get, n_0, n_r, n_ms,
 *    rank_room, rank_room_n, rank_grade, rank_grade_n, act, act_fail, min_time, groups(JSON), subjects(JSON), published_at
 *  แสดงเฉพาะภาคเรียนที่ประกาศแล้ว (published_at ไม่ว่าง) และเฉพาะของนักเรียนที่เข้าสู่ระบบ
 *  ภาคเรียนใหม่ที่ประกาศผลจะขึ้นเองอัตโนมัติ (เลือกดูภาคก่อนหน้าได้)
 *  ไม่ส่งชื่อครูผู้สอนไปหน้าเว็บ
 * ============================================================
 */

globalThis.KJST_MODULES = globalThis.KJST_MODULES || {};

KJST_MODULES.score = {
  summary: function (s, cfg) {
    const terms = grdTerms_(s, cfg);
    if (!terms.length) return { title: 'ยังไม่มีผลการเรียนที่ประกาศ', lines: [] };
    const t = terms[0];
    return {
      title: 'GPA ' + t.gpa + ' · ภาค ' + t.term,
      lines: [t.rankRoom ? 'อันดับห้อง ' + t.rankRoom + '/' + t.rankRoomN : 'หน่วยกิต ' + t.crGet],
      alert: (t.n0 + t.nR + t.nMs) > 0 ? 'มีวิชาที่ต้องแก้ ' + (t.n0 + t.nR + t.nMs) + ' วิชา' : ''
    };
  },

  detail: function (s, cfg, params) {
    const terms = grdTerms_(s, cfg);
    const want = String((params && params.term) || '');
    const sel = terms.filter(t => t.term === want)[0] || terms[0] || null;
    return { terms: terms.map(t => t.term), report: sel };
  }
};

function grdTerms_(s, cfg) {
  const id = String((cfg && cfg.sheet_id) || '').trim();
  if (!id) throw new AppError('CONFIG', 'ยังไม่ได้ตั้งค่าแหล่งข้อมูลผลการเรียน');
  const cache = CacheService.getScriptCache(), key = 'grd:' + s.id;
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  const sh = SpreadsheetApp.openById(id).getSheetByName('GradeTerm');
  if (!sh) return [];
  const v = sh.getDataRange().getDisplayValues();
  const h = v[0].map(x => String(x).trim());
  const col = k => h.indexOf(k);
  const num = x => Number(x) || 0;
  const json = x => { try { return JSON.parse(x || 'null'); } catch (e) { return null; } };
  const termKey = t => { const p = String(t).split('/'); return Number(p[1] || 0) * 10 + Number(p[0] || 0); };
  const out = v.slice(1)
    .filter(r => String(r[col('student_id')]).trim() === s.id && String(r[col('published_at')]).trim())
    .map(r => {
      const g = k => String(r[col(k)] || '').trim();
      const groups = json(g('groups')) || {};
      return {
        term: g('term'), gpa: g('gpa'), crReg: num(g('cr_reg')), crGet: num(g('cr_get')),
        n0: num(g('n_0')), nR: num(g('n_r')), nMs: num(g('n_ms')),
        rankRoom: g('rank_room'), rankRoomN: g('rank_room_n'), rankGrade: g('rank_grade'), rankGradeN: g('rank_grade_n'),
        minTime: g('min_time'),
        activities: g('act').split('|').filter(Boolean).map(x => { const p = x.split(':'); return { name: p[0], result: p[1] || '' }; }),
        groups: Object.keys(groups).map(k => ({ name: k, avg: groups[k].avg, cr: groups[k].cr })),
        subjects: (json(g('subjects')) || []).map(x => ({
          code: x.c, name: x.n, type: x.ty, cr: x.cr, score: x.t, grade: x.g, status: x.st || '', fixed: x.fx || '', time: x.tm
        })),
        publishedAt: g('published_at').slice(0, 10)
      };
    })
    .sort((a, b) => termKey(b.term) - termKey(a.term));
  cache.put(key, JSON.stringify(out), 1800);
  return out;
}
