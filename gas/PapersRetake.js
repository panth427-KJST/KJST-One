/**
 * ============================================================
 *  PapersRetake.js — สอบซ่อมของผลตรวจข้อสอบ (ใช้กับ Papers.js, modules/Papers.js)
 * ============================================================
 *  สอบซ่อม 1 ครั้ง = PaperSets 1 แถวที่มี parent_id (ชุดหลัก) และ cap (เพดานคืน %)
 *  คะแนน/ภาพครั้งแรกอยู่ในชุดหลักเหมือนเดิม ไม่ถูกแก้ · จำนวนครั้งไม่จำกัด
 *  Papers ของชุดซ่อมเก็บ "คะแนนดิบ" คะแนนหลังซ่อมคำนวณตอนแสดงเท่านั้น
 *
 *  คะแนนหลังซ่อม = คะแนนเดิม + ร้อยละที่ทำได้ × เพดาน × คะแนนที่ถูกหักครั้งแรก
 *  ซ่อมหลายครั้ง = ใช้ครั้งที่คืนคะแนนมากที่สุด (ไม่บวกทบ) จึงไม่เกินเพดานและไม่ต่ำกว่าเดิม
 * ============================================================
 */

const PAPER_CACHE = 'paper2:';   // เปลี่ยนเลขเมื่อรูปแบบข้อมูลของ paperMine_ เปลี่ยน (กันหน้าเว็บอ่านแคชรุ่นเก่า)
const PAPER_CAP = 80;   // เพดานคืนคะแนนเริ่มต้น (%)

/** คะแนนที่คืนจากการซ่อม 1 ครั้ง (ทศนิยม 2 ตำแหน่ง) */
function paperGain_(first, max, raw, rawMax, cap) {
  if (!(max > 0) || !(rawMax > 0)) return 0;
  return Math.round((raw / rawMax) * (cap / 100) * Math.max(0, max - first) * 100 + 1e-6) / 100;
}

function paperCap_(set) { const n = Number(set.cap); return n > 0 && n <= 100 ? n : PAPER_CAP; }

/** ชุดซ่อมของชุดหลัก เรียงครั้งที่ 1, 2, … (set_id ขึ้นต้นด้วยเวลาที่สร้าง) */
function paperTries_(sets, parentId) {
  return sets.filter(s => s.set_id && s.status !== 'removed' && s.parent_id === parentId)
    .sort((a, b) => a.set_id.localeCompare(b.set_id));
}

/** ครั้งที่ของชุดซ่อม (ชุดหลัก = 0) */
function paperRound_(sets, set) {
  return set.parent_id ? paperTries_(sets, set.parent_id).findIndex(s => s.set_id === set.set_id) + 1 : 0;
}

/** คะแนนรวมครั้งแรกของนักเรียนในชุดหลัก { รหัส: แถว } */
function paperFirstRows_(papers, set) {
  const m = {};
  if (set.parent_id) papers.forEach(r => { if (r.set_id === set.parent_id) m[r.student_id] = r; });
  return m;
}

/** ชีตเดิมที่ยังไม่มีคอลัมน์สอบซ่อม → เพิ่มต่อท้าย (ไม่ย้าย/ไม่ลบคอลัมน์เดิม) */
function paperRetakeColumns_() {
  const sh = paperRows_('PaperSets').sh;
  const have = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  PORTAL_TABS.PaperSets.filter(k => have.indexOf(k) < 0).forEach(k => {
    const c = sh.getLastColumn() + 1;
    if (c > sh.getMaxColumns()) sh.insertColumnAfter(sh.getMaxColumns());
    if (k === 'parent_id') sh.getRange(2, c, sh.getMaxRows() - 1, 1).setNumberFormat('@');
    sh.getRange(1, c).setValue(k).setFontWeight('bold').setBackground('#1E3A8A').setFontColor('#FFFFFF');
  });
}

/** สร้างชุดสอบซ่อมครั้งถัดไป  p = { parent, items, cap } — ชื่อและวิชาตามชุดหลัก */
function paperRetakeAdd_(session, p) {
  requireRole_(session, 'admin');
  const main = paperSetById_(p.parent);
  if (main.parent_id) throw new AppError('BAD', 'เพิ่มสอบซ่อมได้จากชุดหลักเท่านั้น');
  const cap = Number(p.cap);
  if (!(cap > 0 && cap <= 100)) throw new AppError('BAD', 'เพดานคืนคะแนนต้องอยู่ระหว่าง 1–100');
  const items = paperItemsInput_(p.items), id = paperNewId_();
  const folder = driveSubfolder_(PAPER.FOLDER).createFolder(main.title + ' ซ่อม (' + id + ')');
  paperLock_(() => {
    paperRetakeColumns_();
    paperAppend_(paperRows_('PaperSets'), {
      set_id: id, title: paperText_(main.title), subject: paperText_(main.subject), items: "'" + items.join(','),
      folder_id: folder.getId(), created_by: "'" + session.sid, created_at: "'" + nowTh_(), status: 'active',
      parent_id: "'" + main.set_id, cap: cap
    });
  });
  audit_(session.sid, 'paper_retake_add', 'papers', 'google', id + ' < ' + main.set_id);
  return papersAdmin_(session, { set: id });
}
