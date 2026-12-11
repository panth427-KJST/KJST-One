/**
 * ============================================================
 *  BuddyAdmin.js — พี่รหัส-น้องรหัส: อันดับ · แจ้งคำใบ้ไม่เหมาะสม · หน้าจัดการ
 * ============================================================
 *  อันดับ: ผลรวมหัวใจของแต่ละคู่ในรอบนั้น = หัวใจ 3 หมวด + หัวใจจากหลง POP! (นับใหม่ทุกรอบ) แสดงด้วยฉายา + ห้องของน้อง
 *  อันดับจอมรัว หลง POP!: BuddyPop.js (ยอดกดสะสมทั้งซีซั่น)
 *  ผู้จัดการ
 *    - ครูที่ปรึกษาสภานักเรียน (Staff role council) / admin: จับคู่ นำเข้า ตั้งรอบ เฉลย ซ่อนคำใบ้
 *    - นักเรียนสภา (Roles council): ซ่อน/แสดงคำใบ้ที่ถูกแจ้งเท่านั้น (ไม่เห็นว่าใครคู่กับใคร)
 * ============================================================
 */

const BUDDY_SETTING_KEYS = { enabled: 'buddy_enabled', start: 'buddy_start', firstEnd: 'buddy_first_end', end: 'buddy_end', reveal: 'buddy_reveal' };

/* ==================== อันดับ ==================== */

function buddyRankData_(round) {
  const cache = CacheService.getScriptCache(), key = 'buddy:rank:' + round;
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  const pairs = buddyPairs_(), dir = buddyDir_();
  const sum = {};
  // นับรายคู่ (พี่ 1 คนมีน้องหลายคน = หลายคู่ แต่ละคู่สูงสุด 15 ดวงต่อรอบ เท่ากันทุกคู่)
  buddyRows_('BuddyHearts').rows.filter(h => Number(h.round) === round).forEach(h => { const k = h.mentor_id + '>' + h.mentee_id; sum[k] = (sum[k] || 0) + (Number(h.total) || 0); });
  const pop = buddyPopHeartsOf_(round);   // หัวใจที่น้องแลกจากหลง POP! (ไม่มีเพดาน)
  const rows = pairs.filter(p => sum[p.mentor + '>' + p.mentee] || pop[p.mentor + '>' + p.mentee]).map(p => {
    const k = p.mentor + '>' + p.mentee, g = String((dir[p.mentor] || [''])[0]).split('/')[0];
    const hearts = sum[k] || 0, pops = pop[k] || 0;
    return { mentor: p.mentor, mentee: p.mentee, alias: aliasOf_(p), to: menteeLabel_(p, dir), hearts: hearts, pop: pops, total: hearts + pops, level: /^ม\.[123]$/.test(g) ? 'j' : 's' };
  }).sort((a, b) => b.total - a.total);
  try { cache.put(key, JSON.stringify(rows), 120); } catch (e) { /* ใหญ่เกินแคช */ }
  return rows;
}

/** ใส่อันดับ (คะแนนเท่ากัน = อันดับเท่ากัน) */
function rankList_(rows) {
  let rank = 0, prev = null;
  return rows.map((r, i) => { if (r.total !== prev) { rank = i + 1; prev = r.total; } return Object.assign({}, r, { rank: rank }); });
}

/** p = { round } (ว่าง = รอบปัจจุบัน) */
function buddyRank_(session, p) {
  const now = buddyNow_();
  if (now.state === 'off' || !now.last) return { state: now.state, round: 0, rounds: 0, lists: { all: [], j: [], s: [] }, mine: null, prizes: buddyPrizes_(), pop: { list: [], mine: null, players: 0 } };
  let round = Number(p && p.round) || now.last;
  if (round < 1 || round > now.last) round = now.last;
  const rows = buddyRankData_(round);
  const strip = r => ({ rank: r.rank, alias: r.alias, to: r.to, hearts: r.hearts, pop: r.pop, total: r.total });
  const lists = {};
  [['all', rows], ['j', rows.filter(r => r.level === 'j')], ['s', rows.filter(r => r.level === 's')]].forEach(x => { lists[x[0]] = rankList_(x[1]).slice(0, 30).map(strip); });
  const allRanked = rankList_(rows);
  const mine = session.staff ? null : allRanked.filter(r => r.mentor === session.sid || r.mentee === session.sid).map(r => Object.assign(strip(r), { asMentor: r.mentor === session.sid }));
  const c = buddyConf_();
  return {
    state: now.state, round: round, rounds: now.last, range: buddyRoundRange_(c, round),
    final: now.state === 'ended' || round < now.round, lists: lists, mine: mine || [], count: rows.length,
    prizes: buddyPrizes_(), pop: buddyPopRank_(session)
  };
}

/** หน้าแรกสาธารณะ (ไม่ล็อกอิน): สถานะกิจกรรม + 3 อันดับแรกด้วยฉายาเท่านั้น (ไม่มีข้อมูลน้อง ไม่มีรหัส) */
function buddyPublic_() {
  const now = buddyNow_();
  if (now.state === 'off') return null;
  const cache = CacheService.getScriptCache();
  const hit = cache.get('buddy:pub');
  if (hit) return JSON.parse(hit);
  const out = { state: now.state, round: now.round, range: now.range || null, pairs: buddyPairs_().length, hints: 0, top: [] };
  if (now.last) {
    out.hints = buddyHints_().filter(h => h.round === now.last && !h.hidden).length;
    out.top = rankList_(buddyRankData_(now.last)).slice(0, 3).map(r => ({ rank: r.rank, alias: r.alias, total: r.total }));
  }
  cache.put('buddy:pub', JSON.stringify(out), 120);
  return out;
}

/* ==================== แจ้งคำใบ้ไม่เหมาะสม ==================== */

function buddyReport_(session, p) {
  const id = String(p.id || '');
  const t = buddyRows_('BuddyHints');
  const row = t.rows.filter(r => r.id === id)[0];
  if (!row) throw new AppError('NOT_FOUND', 'ไม่พบคำใบ้');
  const by = String(row.reported_by || '').split(',').filter(String);
  if (by.indexOf(session.sid) < 0) {
    by.push(session.sid);
    const rec = { reports: by.length, reported_by: by.join(',') };
    if (by.length >= BUDDY.REPORT_HIDE && row.status !== 'hidden') Object.assign(rec, { status: 'hidden', hidden_by: 'auto', hidden_at: new Date() });
    writeByHeader_(t, row, rec);
    buddyClearCache_();
    audit_(session.sid, 'buddy_report', 'buddy', session.method, id);
  }
  return { ok: true, message: 'ส่งเรื่องให้สภานักเรียนตรวจแล้ว ขอบคุณที่ช่วยดูแล' };
}

/* ==================== หน้าจัดการ ==================== */

/** → { teacher: true } ครู/แอดมิน · { teacher: false } นักเรียนสภา */
function requireBuddyAdmin_(session) {
  if (session.staff) { requireRole_(session, COUNCIL.ROLE); return { teacher: true, name: session.name || session.sid }; }
  if (rolesOf_(session.sid).indexOf(COUNCIL.ROLE) < 0) throw new AppError('FORBIDDEN', 'เฉพาะสภานักเรียนเท่านั้น');
  return { teacher: false, name: roleInfo_(session.sid).name || session.sid };
}
function requireBuddyTeacher_(session) {
  const me = requireBuddyAdmin_(session);
  if (!me.teacher) throw new AppError('FORBIDDEN', 'เฉพาะครูที่ปรึกษาสภานักเรียน');
  return me;
}

function buddyAdmin_(session) {
  const me = requireBuddyAdmin_(session);
  const now = buddyNow_(), pairs = buddyPairs_(), dir = buddyDir_(), hints = buddyHints_();
  const byKey = {};
  pairs.forEach(x => { byKey[x.mentor + '>' + x.mentee] = x; });
  const flagged = hints.filter(h => h.reports > 0 || h.hidden).map(h => {
    const pair = byKey[h.mentor + '>' + h.mentee];
    return { id: h.id, round: h.round, text: h.text, to: pair ? menteeLabel_(pair, dir) : '', from: pair ? aliasOf_(pair) : '', reports: h.reports, hidden: h.hidden, at: h.at };
  }).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const rated = now.round ? buddyRows_('BuddyHearts').rows.filter(h => Number(h.round) === now.round).length : 0;
  const out = {
    me: me, state: now.state, round: now.round, range: now.range || null, conf: now.conf,
    stats: { pairs: pairs.length, hints: hints.filter(h => h.round === now.round).length, rated: rated },
    flagged: flagged
  };
  if (me.teacher) {
    const t = masterTable_(), names = {};
    const want = {};
    pairs.forEach(p => { want[p.mentor] = 1; want[p.mentee] = 1; });
    t.rows.forEach(r => { const s = rowToStudent_(t, r); if (want[s.id]) names[s.id] = s.prefix + s.first + ' ' + s.last; });
    out.pairs = pairs.map(p => ({
      mentor: p.mentor, mentee: p.mentee, alias: p.alias, nick: p.nick,
      mentorName: names[p.mentor] || '(ไม่พบ/ไม่ได้กำลังศึกษา)', menteeName: names[p.mentee] || '(ไม่พบ/ไม่ได้กำลังศึกษา)',
      mentorRoom: (dir[p.mentor] || [''])[0], menteeRoom: (dir[p.mentee] || [''])[0]
    }));
  }
  return out;
}

function buddyModerate_(session, p) {
  const me = requireBuddyAdmin_(session);
  const t = buddyRows_('BuddyHints');
  const row = t.rows.filter(r => r.id === String(p.id || ''))[0];
  if (!row) throw new AppError('NOT_FOUND', 'ไม่พบคำใบ้');
  if (p.action === 'hide') writeByHeader_(t, row, { status: 'hidden', hidden_by: me.name, hidden_at: new Date() });
  else if (p.action === 'show') writeByHeader_(t, row, { status: 'active', reports: 0, reported_by: '', hidden_by: '', hidden_at: '' });
  else throw new AppError('BAD', 'คำสั่งไม่ถูกต้อง');
  buddyClearCache_();
  audit_(session.sid, 'buddy_' + p.action, 'buddy', session.method, row.id);
  return buddyAdmin_(session);
}

/* ==================== จับคู่ (ครูเท่านั้น) ==================== */

const buddyId_ = v => { const d = digits_(v); return d ? ('00000' + d).slice(-5) : ''; };

/** ตรวจรายการคู่ [[พี่, น้อง], ...] → { ok: [...], errors: [...] } */
function buddyCheckPairs_(list) {
  const t = masterTable_(), act = {};
  t.rows.forEach(r => { const s = rowToStudent_(t, r); if (s.status === CONFIG.ACTIVE_STATUS) act[s.id] = s; });
  const cur = buddyPairs_(), usedMentee = {};
  cur.forEach(p => { usedMentee[p.mentee] = p.mentor; });
  const ok = [], errors = [], seenB = {};
  list.forEach((x, i) => {
    const a = buddyId_(x[0]), b = buddyId_(x[1]), line = i + 1;
    const err = m => errors.push({ line: line, mentor: a, mentee: b, error: m });
    if (!a || !b) return err('ต้องมีเลขพี่และเลขน้อง');
    if (a === b) return err('พี่กับน้องเป็นคนเดียวกัน');
    if (!act[a]) return err('ไม่พบพี่ ' + a + ' (หรือไม่ได้กำลังศึกษา)');
    if (!act[b]) return err('ไม่พบน้อง ' + b + ' (หรือไม่ได้กำลังศึกษา)');
    if (seenB[b]) return err('น้องซ้ำในรายการที่วาง');
    if (usedMentee[b] && usedMentee[b] !== a) return err('น้อง ' + b + ' มีพี่รหัสแล้ว (' + usedMentee[b] + ')');
    seenB[b] = 1;
    const sa = act[a], sb = act[b];
    ok.push({ mentor: a, mentee: b, same: usedMentee[b] === a,
      mentorName: sa.prefix + sa.first + ' ' + sa.last + ' ' + sa.classRoom, menteeName: sb.prefix + sb.first + ' ' + sb.last + ' ' + sb.classRoom });
  });
  return { ok: ok, errors: errors };
}

/** p = { text: 'เลขพี่ เลขน้อง' ทีละบรรทัด, commit: bool } */
function buddyImport_(session, p) {
  requireBuddyTeacher_(session);
  const list = String(p.text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean)
    .map(l => l.split(/[\s,;|]+/)).filter(x => digits_(x[0]));
  if (!list.length) throw new AppError('BAD', 'ไม่พบข้อมูล (บรรทัดละ: เลขพี่ เลขน้อง)');
  if (list.length > 800) throw new AppError('BAD', 'ครั้งละไม่เกิน 800 คู่');
  const chk = buddyCheckPairs_(list);
  if (!p.commit) return { preview: true, ok: chk.ok, errors: chk.errors };
  if (chk.errors.length) throw new AppError('BAD', 'ยังมีรายการผิด ' + chk.errors.length + ' รายการ แก้ก่อนนำเข้า');
  const t = buddyRows_('BuddyPairs'), cur = buddyPairs_();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const headers = t.sh.getRange(1, 1, 1, t.sh.getLastColumn()).getDisplayValues()[0];
    const now = new Date(), add = [];
    chk.ok.filter(x => !x.same).forEach(x => {
      // พี่ที่มีน้องอยู่แล้ว = เพิ่มน้องอีกคน (ใช้ฉายาเดิม) · เปลี่ยนน้องต้องลบคู่เดิมก่อน
      const alias = (cur.filter(c => c.mentor === x.mentor)[0] || {}).alias || '';
      add.push(headers.map(h => ({ mentor_id: "'" + x.mentor, mentee_id: "'" + x.mentee, mentor_alias: alias, status: 'active', created_by: session.sid, updated_at: now })[h] || ''));
    });
    if (add.length) t.sh.getRange(t.sh.getLastRow() + 1, 1, add.length, headers.length).setValues(add);
  } finally { lock.releaseLock(); }
  buddyClearCache_();
  audit_(session.sid, 'buddy_import', 'buddy', session.method, chk.ok.length + ' pairs');
  return buddyAdmin_(session);
}

function buddyPairRemove_(session, p) {
  requireBuddyTeacher_(session);
  const t = buddyRows_('BuddyPairs'), id = buddyId_(p.mentor), kid = buddyId_(p.mentee);
  const rows = t.rows.filter(r => r.mentor_id === id && r.status !== 'removed' && (!kid || r.mentee_id === kid));
  if (!rows.length) throw new AppError('NOT_FOUND', 'ไม่พบคู่นี้');
  if (rows.length > 1) throw new AppError('BAD', 'พี่คนนี้มีน้องหลายคน ระบุน้องที่จะลบ');
  const row = rows[0];
  writeByHeader_(t, row, { status: 'removed', updated_at: new Date(), created_by: session.sid });
  buddyClearCache_();
  audit_(session.sid, 'buddy_pair_remove', 'buddy', session.method, id + '>' + row.mentee_id);
  return buddyAdmin_(session);
}

/** p = { enabled, start, firstEnd, end, reveal } */
function buddySettingsSave_(session, p) {
  requireBuddyTeacher_(session);
  const ymd = (v, label, optional) => {
    v = String(v || '').trim();
    if (!v && optional) return '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new AppError('BAD', label + ' ไม่ถูกต้อง');
    return v;
  };
  const val = {
    enabled: p.enabled ? 'TRUE' : 'FALSE', start: ymd(p.start, 'วันเริ่ม'), firstEnd: ymd(p.firstEnd, 'วันสิ้นสุดรอบที่ 1'),
    end: ymd(p.end, 'วันสิ้นสุดกิจกรรม', true), reveal: p.reveal ? 'TRUE' : 'FALSE'
  };
  if (val.firstEnd < val.start) throw new AppError('BAD', 'วันสิ้นสุดรอบที่ 1 ต้องไม่ก่อนวันเริ่ม');
  if (val.end && val.end < val.firstEnd) throw new AppError('BAD', 'วันสิ้นสุดกิจกรรมต้องไม่ก่อนรอบที่ 1 จบ');
  const sh = portalDb_().getSheetByName('Settings');
  const rows = sh.getDataRange().getDisplayValues();
  Object.keys(BUDDY_SETTING_KEYS).forEach(k => {
    const key = BUDDY_SETTING_KEYS[k];
    const i = rows.findIndex(r => String(r[0]).trim() === key);
    if (i > 0) sh.getRange(i + 1, 2).setValue("'" + val[k]);
    else { sh.appendRow([key, "'" + val[k], 'พี่รหัส-น้องรหัส']); rows.push([key]); }
  });
  CacheService.getScriptCache().removeAll(['settings']);
  audit_(session.sid, 'buddy_settings', 'buddy', session.method, JSON.stringify(val));
  return buddyAdmin_(session);
}
