/**
 * ============================================================
 *  modules/Papers.js — ผลตรวจข้อสอบ (ฝั่งนักเรียน) — module id: papers
 * ============================================================
 *  ส่งเฉพาะแถว status = published ของนักเรียนที่เข้าสู่ระบบ (รหัสจาก Guard)
 *  ภาพส่งเป็นข้อมูลภาพผ่าน API ไม่ส่ง file id / ลิงก์ Drive ไปหน้าเว็บ
 *  ส่งเฉพาะคะแนนรวม (คะแนนรายข้อ + หมายเหตุอยู่ในภาพแล้ว)
 *  หน้าเว็บอ้างข้อสอบด้วย set_id เท่านั้น ใส่รหัสคนอื่นไม่ได้
 * ============================================================
 */

globalThis.KJST_MODULES = globalThis.KJST_MODULES || {};

KJST_MODULES.papers = {
  summary: function (s) {
    const list = paperMine_(s.id);
    if (!list.length) return { hide: true };           // ยังไม่มีผลที่เผยแพร่ → ไม่แสดงการ์ด
    const x = list[0];
    return { title: x.total + '/' + x.max, lines: [x.title], isNew: !x.viewed };
  },
  detail: function (s) {
    return { list: paperMine_(s.id), limits: { MSG_MAX: PAPER.MSG_MAX, REVIEW_MAX: PAPER.REVIEW_MAX } };
  }
};

/** ผลของนักเรียน 1 คน ใหม่สุดก่อน (แคช 5 นาที · ล้างเมื่อครูแก้/เผยแพร่/ซ่อน) */
function paperMine_(studentId) {
  const sid = paperSid_(studentId), cache = CacheService.getScriptCache(), key = 'paper:' + sid;
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  const mine = paperRows_('Papers').rows.filter(r => r.student_id === sid && r.status === 'published');
  let out = [];
  if (mine.length) {
    const sets = {};
    paperRows_('PaperSets').rows.forEach(r => { if (r.status !== 'removed') sets[r.set_id] = r; });
    const rv = paperRows_('PaperReviews').rows.filter(r => r.student_id === sid);
    out = mine.filter(r => sets[r.set_id]).map(r => {
      const set = sets[r.set_id], max = paperItems_(set), sc = paperScores_(r.scores);
      return {
        set: r.set_id, title: set.title, subject: set.subject, total: paperSum_(sc), max: paperSum_(max),
        publishedAt: r.published_at, viewed: !!r.viewed_at,
        reviews: rv.filter(x => x.set_id === r.set_id).map(x => ({ message: x.message, at: x.created_at, status: x.status, reply: x.reply }))
      };
    }).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  }
  cache.put(key, JSON.stringify(out), CONFIG.CACHE_SECONDS);
  return out;
}

/** แถวที่เผยแพร่แล้วของนักเรียนใน session (ไม่ใช่ของตัวเอง/ยังไม่เผยแพร่ = ไม่พบ) */
function paperOwnRow_(session, t, setId) {
  const sid = paperSid_(session.sid);
  const row = t.rows.filter(r => r.set_id === String(setId || '') && r.student_id === sid && r.status === 'published')[0];
  if (!row) throw new AppError('FORBIDDEN', 'ไม่พบผลตรวจข้อสอบนี้');
  return row;
}

/** ภาพข้อสอบของฉัน */
function paperImage_(session, p) {
  const row = paperOwnRow_(session, paperRows_('Papers'), p.set);
  const image = paperImageData_(row.file_id);
  if (!row.viewed_at) {
    paperLock_(() => { const t = paperRows_('Papers'); paperSet_(t, paperOwnRow_(session, t, p.set), { viewed_at: "'" + nowTh_() }); });
    paperClearCache_([row.student_id]);
  }
  audit_(session.sid, 'paper_view', 'papers', session.method, row.set_id);
  return { image: image };
}

/** ขอให้ครูตรวจทาน (ค้างได้ครั้งละ 1 คำขอ · ไม่เกิน REVIEW_MAX ครั้งต่อชุด) */
function paperReviewAsk_(session, p) {
  const msg = cleanText_(p.message, PAPER.MSG_MAX, 'ข้อความ');
  if (msg.length < 5) throw new AppError('BAD', 'กรุณาบอกข้อและเหตุผลที่อยากให้ตรวจทาน');
  const sid = paperSid_(session.sid);
  let setId;
  paperLock_(() => {
    setId = paperOwnRow_(session, paperRows_('Papers'), p.set).set_id;
    const t = paperRows_('PaperReviews');
    const mine = t.rows.filter(r => r.set_id === setId && r.student_id === sid);
    if (mine.some(r => r.status === 'open')) throw new AppError('BAD', 'ส่งคำขอไว้แล้ว รอครูตอบก่อนนะ');
    if (mine.length >= PAPER.REVIEW_MAX) throw new AppError('BAD', 'ขอตรวจทานครบ ' + PAPER.REVIEW_MAX + ' ครั้งแล้ว ติดต่อครูโดยตรงได้เลย');
    paperAppend_(t, {
      id: Utilities.getUuid().slice(0, 8), set_id: setId, student_id: "'" + sid, message: paperText_(msg),
      created_at: "'" + nowTh_(), status: 'open'
    });
  });
  paperClearCache_([sid]);
  audit_(session.sid, 'paper_review', 'papers', session.method, setId);
  return { list: paperMine_(sid), limits: { MSG_MAX: PAPER.MSG_MAX, REVIEW_MAX: PAPER.REVIEW_MAX } };
}
