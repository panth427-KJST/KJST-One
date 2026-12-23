/**
 * ============================================================
 *  Papers.js — ผลตรวจข้อสอบ: ส่วนจัดการของแอดมิน (#papers)
 * ============================================================
 *  ชีต (สร้างเองถ้ายังไม่มี):
 *    PaperSets    set_id, title, subject, items ("5,5" = คะแนนเต็มรายข้อ), folder_id, created_by, created_at, status, parent_id + cap (เฉพาะสอบซ่อม → PapersRetake.js)
 *    Papers       set_id, student_id, room, no, name, scores ("4.5,3"), total, file_id, status, viewed_at, updated_by, updated_at, published_at
 *    PaperReviews id, set_id, student_id, message, created_at, status (open/done), reply, handled_by, handled_at
 *  ภาพข้อสอบอยู่ใน Drive: KJST One / ผลตรวจข้อสอบ / <ชื่อชุด> แบบ "ส่วนตัว" เท่านั้น
 *  ห้ามใช้ saveImage_ / imageUrl_ กับภาพข้อสอบ (สองตัวนั้นแชร์แบบทุกคนที่มีลิงก์)
 *  นักเรียนเห็นเฉพาะแถว status = published ของตัวเอง → modules/Papers.js
 * ============================================================
 */

const PAPER = { FOLDER: 'ผลตรวจข้อสอบ', TITLE_MAX: 80, SUBJECT_MAX: 60, ITEMS_MAX: 20, ROWS_MAX: 60, MSG_MAX: 300, REVIEW_MAX: 3 };

/* ==================== ชีต + ไฟล์ ==================== */

/** อ่านชีตของระบบนี้ (สร้างเองถ้ายังไม่มี) */
function paperRows_(name) {
  const ss = portalDb_();
  if (!ss.getSheetByName(name)) {
    const sh = ss.insertSheet(name), h = PORTAL_TABS[name];
    (TEXT_COLUMNS[name] || []).forEach(a1 => sh.getRange(a1).setNumberFormat('@'));
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#1E3A8A').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
  }
  const t = sheetRows_(name);
  t.rows.forEach(r => { if (r.student_id) r.student_id = paperSid_(r.student_id); });
  return t;
}

/** รหัสนักเรียน 5 หลัก (1234 → 01234) */
function paperSid_(v) {
  const d = digits_(v).replace(/^0+/, '');
  return d ? ('0000' + d).slice(-Math.max(5, d.length)) : '';
}

/** ทำงานในล็อก (อ่านชีตใหม่ข้างในเสมอ กันแถวเลื่อนระหว่างหลายคำขอ) */
function paperLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { const r = fn(); SpreadsheetApp.flush(); return r; } finally { lock.releaseLock(); }
}

/** แก้บางคอลัมน์ของแถวเดียว */
function paperSet_(t, row, rec) {
  const h = t.sh.getRange(1, 1, 1, t.sh.getLastColumn()).getDisplayValues()[0];
  Object.keys(rec).forEach(k => { const c = h.indexOf(k); if (c >= 0) t.sh.getRange(row._row, c + 1).setValue(rec[k]); });
}

function paperAppend_(t, rec) {
  const h = t.sh.getRange(1, 1, 1, t.sh.getLastColumn()).getDisplayValues()[0];
  t.sh.appendRow(h.map(k => (k in rec ? rec[k] : '')));
}

/** ข้อความที่ผู้ใช้พิมพ์ → เก็บเป็นข้อความเสมอ (ไม่ให้ชีตตีความเป็นสูตร) */
function paperText_(s) { return s ? "'" + s : ''; }

/** บันทึกภาพแบบส่วนตัว: ถ้าไฟล์ถูกแชร์ (เช่น โฟลเดอร์แม่ถูกเปิดแชร์) จะลบทิ้งและไม่ยอมทำต่อ */
function savePrivateImage_(folder, dataUrl, fileName) {
  const m = String(dataUrl || '').match(/^data:image\/jpeg;base64,([A-Za-z0-9+\/=]+)$/);
  if (!m) throw new AppError('BAD', 'ไฟล์รูปไม่ถูกต้อง');
  const bytes = Utilities.base64Decode(m[1]);
  if (bytes.length > IMG_MAX_BYTES) throw new AppError('BAD', 'รูปใหญ่เกินไป');
  const file = folder.createFile(Utilities.newBlob(bytes, 'image/jpeg', fileName + '.jpg'));
  if (file.getSharingAccess() !== DriveApp.Access.PRIVATE) {   // เช่น องค์กรตั้งค่าเริ่มต้นให้แชร์ในโดเมน
    try { file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.EDIT); } catch (e) { /* ตรวจซ้ำด้านล่าง */ }
  }
  if (file.getSharingAccess() !== DriveApp.Access.PRIVATE) {
    file.setTrashed(true);
    throw new AppError('SHARED', 'หยุดไว้ก่อน: โฟลเดอร์เก็บภาพถูกเปิดแชร์อยู่ กรุณาตั้งเป็นส่วนตัวใน Google Drive');
  }
  return file.getId();
}

/** ภาพ → data URL (ส่งผ่าน API ให้เจ้าของเท่านั้น ไม่เปิดเผยลิงก์ Drive) */
function paperImageData_(fileId) {
  if (!fileId) throw new AppError('NO_FILE', 'ยังไม่มีภาพข้อสอบ');
  try {
    return 'data:image/jpeg;base64,' + Utilities.base64Encode(DriveApp.getFileById(fileId).getBlob().getBytes());
  } catch (e) {
    console.error('paper image: ' + e.message);
    throw new AppError('NO_FILE', 'เปิดภาพข้อสอบไม่ได้ กรุณาแจ้งครูผู้สอน');
  }
}

/* ==================== ตัวช่วยข้อมูล ==================== */

function paperItems_(set) { return String(set.items || '').split(',').map(Number).filter(n => n > 0); }
function paperScores_(v) { return v ? String(v).split(',').map(Number) : []; }
function paperSum_(list) { return Math.round(list.reduce((a, b) => a + b, 0) * 100) / 100; }

function paperSetById_(id) {
  const set = paperRows_('PaperSets').rows.filter(r => r.set_id === String(id || '') && r.status !== 'removed')[0];
  if (!set) throw new AppError('BAD', 'ไม่พบชุดข้อสอบนี้');
  return set;
}

function paperClearCache_(sids) {
  if (sids.length) CacheService.getScriptCache().removeAll(sids.map(id => PAPER_CACHE + id));
}

/* ==================== แอดมิน: ดู ==================== */

/** รายการชุดข้อสอบ + รายชื่อของชุดที่เลือก */
function papersAdmin_(session, p) {
  requireRole_(session, 'admin');
  const all = paperRows_('PaperSets').rows.filter(r => r.set_id && r.status !== 'removed');
  // ชุดหลักใหม่สุดก่อน ตามด้วยสอบซ่อมของชุดนั้น
  const sets = [];
  all.filter(s => !s.parent_id).reverse().forEach(s => sets.push.apply(sets, [s].concat(paperTries_(all, s.set_id))));
  const papers = paperRows_('Papers').rows;
  const reviews = paperRows_('PaperReviews').rows;
  const want = String((p && p.set) || '');
  const cur = sets.filter(s => s.set_id === want)[0] || sets[0] || null;
  const main = cur && cur.parent_id ? all.filter(s => s.set_id === cur.parent_id)[0] : null;
  const first = cur ? paperFirstRows_(papers, cur) : {}, max = cur ? paperSum_(paperItems_(cur)) : 0;
  const back = r => {   // เฉพาะชุดซ่อม: คะแนนเดิม + ที่คืนจากครั้งนี้
    const f = main && first[r.student_id];
    if (!f) return null;
    const base = paperSum_(paperScores_(f.scores));
    return { first: base, gain: paperGain_(base, paperSum_(paperItems_(main)), paperSum_(paperScores_(r.scores)), max, paperCap_(cur)) };
  };
  return {
    limits: PAPER,
    sets: sets.map(s => ({
      id: s.set_id, title: s.title, subject: s.subject, round: paperRound_(all, s),
      n: papers.filter(r => r.set_id === s.set_id).length,
      open: reviews.filter(r => r.set_id === s.set_id && r.status === 'open').length
    })),
    current: cur ? {
      id: cur.set_id, title: cur.title, subject: cur.subject, items: paperItems_(cur),
      round: paperRound_(all, cur), cap: main ? paperCap_(cur) : PAPER_CAP,
      rows: papers.filter(r => r.set_id === cur.set_id).map(r => ({
        id: r.student_id, room: r.room, no: r.no, name: r.name, scores: paperScores_(r.scores), total: r.total,
        file: !!r.file_id, status: r.status, viewed: r.viewed_at, retake: back(r)
      })).sort((a, b) => a.room.localeCompare(b.room, 'th', { numeric: true }) || Number(a.no) - Number(b.no)),
      reviews: reviews.filter(r => r.set_id === cur.set_id).map(r => ({
        id: r.id, sid: r.student_id, message: r.message, at: r.created_at, status: r.status, reply: r.reply
      })).reverse()
    } : null
  };
}

/** แอดมินดูภาพของแถวใดก็ได้ในชุด */
function paperPreview_(session, p) {
  requireRole_(session, 'admin');
  const row = paperFind_(paperRows_('Papers'), p.set, p.id);
  audit_(session.sid, 'paper_preview', 'papers', 'google', row.set_id + ':' + row.student_id);
  return { image: paperImageData_(row.file_id) };
}

function paperFind_(t, setId, sid) {
  const row = t.rows.filter(r => r.set_id === String(setId || '') && r.student_id === paperSid_(sid))[0];
  if (!row) throw new AppError('BAD', 'ไม่พบนักเรียนคนนี้ในชุดข้อสอบ');
  return row;
}

/* ==================== แอดมิน: สร้างชุด / นำเข้า ==================== */

function paperNewId_() { return 'P' + Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyMMddHHmmss'); }

/** คะแนนเต็มรายข้อที่ครูพิมพ์ */
function paperItemsInput_(v) {
  const items = (Array.isArray(v) ? v : []).map(Number);
  if (!items.length || items.length > PAPER.ITEMS_MAX || items.some(n => !(n > 0 && n <= 100))) {
    throw new AppError('BAD', 'คะแนนเต็มรายข้อไม่ถูกต้อง (1–' + PAPER.ITEMS_MAX + ' ข้อ)');
  }
  return items;
}

function paperSetAdd_(session, p) {
  requireRole_(session, 'admin');
  const title = cleanText_(p.title, PAPER.TITLE_MAX, 'ชื่อแบบทดสอบ');
  const subject = cleanText_(p.subject, PAPER.SUBJECT_MAX, 'ชื่อวิชา');
  if (!title) throw new AppError('BAD', 'กรุณาใส่ชื่อแบบทดสอบ');
  const items = paperItemsInput_(p.items), id = paperNewId_();
  const folder = driveSubfolder_(PAPER.FOLDER).createFolder(title + ' (' + id + ')');
  paperLock_(() => paperAppend_(paperRows_('PaperSets'), {
    set_id: id, title: paperText_(title), subject: paperText_(subject), items: "'" + items.join(','),
    folder_id: folder.getId(), created_by: "'" + session.sid, created_at: "'" + nowTh_(), status: 'active'
  }));
  audit_(session.sid, 'paper_set_add', 'papers', 'google', id);
  return papersAdmin_(session, { set: id });
}

/**
 * นำเข้ารายชื่อ + คะแนน  p.rows = [{ id, scores: [..] }]
 * p.dry = true → ตรวจอย่างเดียว (คืนรายชื่อจากทะเบียนให้ครูตรวจก่อน)
 * แถวเดิมอัปเดตคะแนน (คงภาพ/สถานะเผยแพร่) · แถวใหม่ = ฉบับร่าง
 */
function paperImport_(session, p) {
  requireRole_(session, 'admin');
  const set = paperSetById_(p.set), max = paperItems_(set);
  const rows = Array.isArray(p.rows) ? p.rows : [];
  if (!rows.length || rows.length > PAPER.ROWS_MAX * 4) throw new AppError('BAD', 'จำนวนแถวไม่ถูกต้อง');
  const byId = {};
  const t = masterTable_();
  t.rows.forEach(r => { const s = rowToStudent_(t, r); if (s.status === CONFIG.ACTIVE_STATUS) byId[paperSid_(s.id)] = s; });

  const first = paperFirstRows_(set.parent_id ? paperRows_('Papers').rows : [], set);
  const seen = {};
  const list = rows.map(r => {
    const id = paperSid_(r.id), s = byId[id], sc = (Array.isArray(r.scores) ? r.scores : []).map(Number);
    let problem = '';
    if (!s) problem = 'ไม่พบรหัสในทะเบียน';
    else if (seen[id]) problem = 'รหัสซ้ำ';
    else if (sc.length !== max.length || sc.some((n, i) => !(n >= 0 && n <= max[i]))) problem = 'คะแนนไม่ครบ/เกินคะแนนเต็ม';
    else if (set.parent_id && !first[id]) problem = 'ไม่มีคะแนนครั้งแรกในชุดหลัก';
    seen[id] = true;
    return { id: id, name: s ? s.prefix + s.first + ' ' + s.last : '', room: s ? s.classRoom : '', no: s ? s.number : '', scores: sc, total: paperSum_(sc), problem: problem };
  });
  if (p.dry) return { list: list };
  const bad = list.filter(x => x.problem);
  if (bad.length) throw new AppError('BAD', 'ยังมี ' + bad.length + ' แถวที่ไม่ถูกต้อง');

  paperLock_(() => {
    const tb = paperRows_('Papers'), old = {};
    tb.rows.forEach(r => { if (r.set_id === set.set_id) old[r.student_id] = r; });
    const head = tb.sh.getRange(1, 1, 1, tb.sh.getLastColumn()).getDisplayValues()[0];
    const add = [];
    list.forEach(x => {
      const rec = {
        room: x.room, no: x.no, name: x.name, scores: "'" + x.scores.join(','), total: x.total,
        updated_by: "'" + session.sid, updated_at: "'" + nowTh_()
      };
      if (old[x.id]) paperSet_(tb, old[x.id], rec);
      else { Object.assign(rec, { set_id: set.set_id, student_id: "'" + x.id, status: 'draft' }); add.push(head.map(k => (k in rec ? rec[k] : ''))); }
    });
    if (add.length) tb.sh.getRange(tb.sh.getLastRow() + 1, 1, add.length, head.length).setValues(add);
  });
  paperClearCache_(list.map(x => x.id));
  audit_(session.sid, 'paper_import', 'papers', 'google', set.set_id + ' n=' + list.length);
  return papersAdmin_(session, { set: set.set_id });
}

/** อัปโหลดภาพ 1 คน (หน้าเว็บส่งทีละภาพ) — ต้องมีชื่อในชุดนี้ก่อน */
function paperUpload_(session, p) {
  requireRole_(session, 'admin');
  const set = paperSetById_(p.set);
  const sid = paperFind_(paperRows_('Papers'), set.set_id, p.id).student_id;
  const fileId = savePrivateImage_(DriveApp.getFolderById(set.folder_id), p.image, sid);
  let oldId = '';
  paperLock_(() => {
    const t = paperRows_('Papers'), row = paperFind_(t, set.set_id, sid);
    oldId = row.file_id;
    paperSet_(t, row, { file_id: fileId, updated_by: "'" + session.sid, updated_at: "'" + nowTh_() });
  });
  trashFile_(oldId);
  paperClearCache_([sid]);
  audit_(session.sid, 'paper_upload', 'papers', 'google', set.set_id + ':' + sid);
  return { ok: true, id: sid };
}

/** นำนักเรียน 1 คนออกจากชุด (ภาพย้ายลงถังขยะ) */
function paperRemove_(session, p) {
  requireRole_(session, 'admin');
  let row;
  paperLock_(() => {
    const t = paperRows_('Papers');
    row = paperFind_(t, p.set, p.id);
    t.sh.deleteRow(row._row);
  });
  trashFile_(row.file_id);
  paperClearCache_([row.student_id]);
  audit_(session.sid, 'paper_remove', 'papers', 'google', row.set_id + ':' + row.student_id);
  return papersAdmin_(session, { set: row.set_id });
}

/* ==================== แอดมิน: เผยแพร่ + คำขอตรวจทาน ==================== */

/** เผยแพร่ / ซ่อน ทีละห้อง — เผยแพร่ได้เมื่อทุกคนในห้องมีทั้งคะแนนและภาพ */
function paperPublish_(session, p) {
  requireRole_(session, 'admin');
  const set = paperSetById_(p.set), room = String(p.room || ''), on = p.on === true;
  let rows;
  paperLock_(() => {
    const t = paperRows_('Papers');
    rows = t.rows.filter(r => r.set_id === set.set_id && r.room === room);
    if (!rows.length) throw new AppError('BAD', 'ไม่พบห้องนี้ในชุดข้อสอบ');
    const lack = rows.filter(r => !r.file_id || !r.scores);
    if (on && set.parent_id) {
      const first = paperFirstRows_(t.rows, set), wait = rows.filter(r => !first[r.student_id] || first[r.student_id].status !== 'published');
      if (wait.length) throw new AppError('BAD', 'เผยแพร่ผลครั้งแรกของห้องนี้ก่อน (เลขที่ ' + wait.map(r => r.no).join(', ') + ')');
    }
    if (on && lack.length) throw new AppError('BAD', 'ยังเผยแพร่ไม่ได้: ขาดภาพหรือคะแนน เลขที่ ' + lack.map(r => r.no).join(', '));
    rows.forEach(r => paperSet_(t, r, { status: on ? 'published' : 'draft', published_at: on ? "'" + nowTh_() : '' }));
  });
  if (on) paperEnableModule_(digits_(room.split('/')[0]));
  paperClearCache_(rows.map(r => r.student_id));
  audit_(session.sid, on ? 'paper_publish' : 'paper_hide', 'papers', 'google', set.set_id + ' ' + room);
  return papersAdmin_(session, { set: set.set_id });
}

/** เปิดเมนูในชีต Modules ให้ระดับชั้นที่เผยแพร่ (ครั้งแรกเพิ่มแถวให้เอง) */
function paperEnableModule_(gradeNo) {
  const t = sheetRows_('Modules'), g = 'ม.' + gradeNo;
  const row = t.rows.filter(r => r.module_id === 'papers')[0];
  if (!row) {
    paperAppend_(t, { module_id: 'papers', name: 'ผลตรวจข้อสอบ', enabled: 'TRUE', grades: g, order: 7, note: 'Papers.js (เพิ่มอัตโนมัติเมื่อเผยแพร่ครั้งแรก)' });
  } else if (row.grades && !gradeAllowed_(g, row.grades)) {
    paperSet_(t, row, { grades: row.grades + ',' + g });
  }
  CacheService.getScriptCache().remove('modules');
}

function paperReviewDone_(session, p) {
  requireRole_(session, 'admin');
  const reply = cleanText_(p.reply, PAPER.MSG_MAX, 'คำตอบ');
  if (!reply) throw new AppError('BAD', 'กรุณาพิมพ์คำตอบถึงนักเรียน');
  let rv;
  paperLock_(() => {
    const t = paperRows_('PaperReviews');
    rv = t.rows.filter(r => r.id === String(p.id || ''))[0];
    if (!rv) throw new AppError('BAD', 'ไม่พบคำขอนี้');
    paperSet_(t, rv, { status: 'done', reply: paperText_(reply), handled_by: "'" + session.sid, handled_at: "'" + nowTh_() });
  });
  paperClearCache_([rv.student_id]);
  audit_(session.sid, 'paper_review_done', 'papers', 'google', rv.id);
  return papersAdmin_(session, { set: rv.set_id });
}
