/**
 * ============================================================
 *  modules/Papers.js — ผลตรวจข้อสอบ (ฝั่งนักเรียน) — module id: papers
 * ============================================================
 *  ส่งเฉพาะแถว status = published ของนักเรียนที่เข้าสู่ระบบ (รหัสจาก Guard)
 *  ภาพส่งเป็นข้อมูลภาพผ่าน API ไม่ส่ง file id / ลิงก์ Drive ไปหน้าเว็บ
 *  สอบซ่อมรวมอยู่ในรายการของชุดหลัก (tries) total = คะแนนหลังซ่อม → PapersRetake.js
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
    return { title: x.total + '/' + x.max, lines: [x.title].concat(x.tries.length ? ['คะแนนหลังซ่อม'] : []), isNew: !x.viewed };
  },
  detail: function (s) {
    return { list: paperMine_(s.id), limits: { MSG_MAX: PAPER.MSG_MAX, REVIEW_MAX: PAPER.REVIEW_MAX } };
  }
};

/** ผลของนักเรียน 1 คน ใหม่สุดก่อน (แคช 5 นาที · ล้างเมื่อครูแก้/เผยแพร่/ซ่อน) */
function paperMine_(studentId) {
  const sid = paperSid_(studentId), cache = CacheService.getScriptCache(), key = PAPER_CACHE + sid;
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  const mine = paperRows_('Papers').rows.filter(r => r.student_id === sid && r.status === 'published');
  let out = [];
  if (mine.length) {
    const all = paperRows_('PaperSets').rows, sets = {}, row = {};
    all.forEach(r => { if (r.status !== 'removed') sets[r.set_id] = r; });
    mine.forEach(r => { row[r.set_id] = r; });
    const rv = paperRows_('PaperReviews').rows.filter(r => r.student_id === sid);
    const reviewsOf = (id, round) => rv.filter(x => x.set_id === id)
      .map(x => ({ set: id, round: round, message: x.message, at: x.created_at, status: x.status, reply: x.reply }));
    out = mine.filter(r => sets[r.set_id] && !sets[r.set_id].parent_id).map(r => {
      const set = sets[r.set_id], max = paperSum_(paperItems_(set)), first = paperSum_(paperScores_(r.scores));
      let best = 0, reviews = reviewsOf(r.set_id, 0);
      // เลขครั้งที่นับจากทุกครั้งที่จัด (คนที่ขาดครั้งที่ 1 เห็น "ครั้งที่ 2" ตรงกับเพื่อน)
      const tries = paperTries_(all, r.set_id).map((s, i) => {
        const t = row[s.set_id];
        if (!t) return null;
        const raw = paperSum_(paperScores_(t.scores)), rawMax = paperSum_(paperItems_(s)), cap = paperCap_(s);
        const gain = paperGain_(first, max, raw, rawMax, cap);
        best = Math.max(best, gain);
        reviews = reviews.concat(reviewsOf(s.set_id, i + 1));
        return { set: s.set_id, round: i + 1, total: raw, max: rawMax, cap: cap, gain: gain, publishedAt: t.published_at, viewed: !!t.viewed_at };
      }).filter(Boolean);
      return {
        set: r.set_id, title: set.title, subject: set.subject, total: paperSum_([first, best]), max: max, first: first,
        publishedAt: tries.reduce((a, t) => (t.publishedAt > a ? t.publishedAt : a), r.published_at),
        viewed: !!r.viewed_at && tries.every(t => t.viewed), tries: tries, reviews: reviews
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
  // ภาพสอบซ่อมเปิดได้เมื่อผลครั้งแรกของตัวเองเผยแพร่อยู่ด้วย (ซ่อนชุดหลัก = ซ่อนทั้งหมด)
  const set = row && paperRows_('PaperSets').rows.filter(r => r.set_id === row.set_id && r.status !== 'removed')[0];
  const main = set && set.parent_id && t.rows.filter(r => r.set_id === set.parent_id && r.student_id === sid && r.status === 'published')[0];
  if (!row || !set || (set.parent_id && !main)) throw new AppError('FORBIDDEN', 'ไม่พบผลตรวจข้อสอบนี้');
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
