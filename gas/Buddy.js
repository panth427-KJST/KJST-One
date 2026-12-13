/**
 * ============================================================
 *  Buddy.js — กิจกรรม "พี่รหัส-น้องรหัส" (สภานักเรียน) : ส่วนของนักเรียน
 * ============================================================
 *  ชีตใน Portal_DB
 *    BuddyPairs  : mentor_id, mentee_id, mentor_alias, mentee_nick, status (active|removed), created_by, updated_at
 *    BuddyHints  : id, round, mentor_id, mentee_id, text, created_at, status (active|hidden), reports, reported_by, hidden_by, hidden_at
 *    BuddyHearts : round, mentee_id, mentor_id, care, talk, hint, total, created_at
 *  รอบ (Settings): buddy_start = วันเริ่ม, buddy_first_end = วันสิ้นสุดรอบที่ 1 (รอบแรกยาวพิเศษ)
 *    หลังจากนั้นรอบละ 1 สัปดาห์ จันทร์–อาทิตย์ · buddy_end = วันสิ้นสุดกิจกรรม (ว่าง = ไม่กำหนด)
 *    คะแนนนับใหม่ทุกรอบ ข้อมูลรอบเก่าเก็บไว้
 *  ความลับ (PDPA + กติกากิจกรรม)
 *    - ห้ามส่งรหัส/ชื่อจริงของพี่ไปเครื่องน้อง (ใช้ฉายา) จนกว่าจะตั้ง buddy_reveal = TRUE
 *    - กระดานคำใบ้แสดงน้องเป็นชื่อเล่นที่น้องตั้ง หรือ "น้อง ม.x/y เลขที่ n" ไม่ส่งรหัสนักเรียน
 *    - ใช้รหัสจาก Guard เท่านั้น
 * ============================================================
 */

const BUDDY = {
  HINT_MAX: 200, ALIAS_MAX: 30, NICK_MAX: 20,
  REPORT_HIDE: 3,          // ถูกแจ้งครบเท่านี้ → ซ่อนอัตโนมัติรอสภา/ครูตรวจ
  BOARD_LIMIT: 80,
  TOPICS: ['care', 'talk', 'hint'],
  BAD_WORDS: ['ควย', 'เหี้ย', 'เย็ด', 'ไอ้สัส', 'อีสัส', 'สันดาน', 'ระยำ', 'ชาติหมา', 'fuck', 'shit', 'bitch']
};

/* ==================== ตั้งค่า + รอบ ==================== */

function buddyConf_() {
  const st = settings_();
  return {
    enabled: st.buddy_enabled !== 'FALSE',
    start: st.buddy_start || '2026-12-11',
    firstEnd: st.buddy_first_end || '2026-12-20',
    end: st.buddy_end || '',
    reveal: st.buddy_reveal === 'TRUE'
  };
}

/** รอบที่ n → { no, start, end } */
function buddyRoundRange_(c, n) {
  if (n <= 1) return { no: 1, start: c.start, end: c.firstEnd };
  const s = addDays_(c.firstEnd, 1 + (n - 2) * 7);
  return { no: n, start: s, end: addDays_(s, 6) };
}

/** รอบของวันที่ (0 = ยังไม่เริ่ม) */
function buddyRoundOf_(c, ymd) {
  if (ymd < c.start) return 0;
  if (ymd <= c.firstEnd) return 1;
  const days = Math.round((new Date(ymd + 'T00:00:00Z') - new Date(addDays_(c.firstEnd, 1) + 'T00:00:00Z')) / 864e5);
  return 2 + Math.floor(days / 7);
}

/** สถานะกิจกรรมวันนี้ → { state: 'off'|'soon'|'open'|'ended', round, range, last } */
function buddyNow_() {
  const c = buddyConf_(), today = todayTh_();
  if (!c.enabled) return { state: 'off', round: 0, conf: c };
  if (c.end && today > c.end) {
    const last = buddyRoundOf_(c, c.end);
    return { state: 'ended', round: last, range: buddyRoundRange_(c, last), last: last, conf: c };
  }
  const n = buddyRoundOf_(c, today);
  if (!n) return { state: 'soon', round: 0, range: buddyRoundRange_(c, 1), last: 0, conf: c };
  return { state: 'open', round: n, range: buddyRoundRange_(c, n), last: n, conf: c, today: today };
}

/* ==================== ข้อมูล ==================== */

/** อ่านชีตของกิจกรรม — ถ้ายังไม่มี (ยังไม่ได้รัน setup) สร้างพร้อมหัวตารางให้เอง */
function buddyRows_(name) {
  const ss = portalDb_();
  if (!ss.getSheetByName(name)) {
    const sh = ss.insertSheet(name), h = PORTAL_TABS[name];
    (TEXT_COLUMNS[name] || []).forEach(a1 => sh.getRange(a1).setNumberFormat('@'));
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#1E3A8A').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
  }
  const t = sheetRows_(name);
  // รหัสนักเรียนที่เลข 0 หายไปแล้ว (6731) → เติมกลับเป็น 5 หลัก ให้หาแถวเจอ (ข้อมูลก่อนแก้บั๊ก 13 ธ.ค.)
  t.rows.forEach(r => BUDDY_ID_COLS.forEach(k => { if (r[k] && /^\d{1,4}$/.test(r[k])) r[k] = ('0000' + r[k]).slice(-5); }));
  return t;
}
const BUDDY_ID_COLS = ['mentor_id', 'mentee_id', 'student_id'];

function buddyPairs_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('buddy:pairs');
  if (hit) return JSON.parse(hit);
  const list = buddyRows_('BuddyPairs').rows.filter(r => r.mentor_id && r.mentee_id && r.status !== 'removed')
    .map(r => ({ mentor: r.mentor_id, mentee: r.mentee_id, alias: r.mentor_alias, nick: r.mentee_nick }));
  // พี่ 1 คนมีน้องได้หลายคน (หลายแถว) → ฉายาใช้ร่วมกัน: เอาค่าที่ไม่ว่างค่าแรกของพี่คนนั้น
  const al = {};
  list.forEach(p => { if (p.alias && !al[p.mentor]) al[p.mentor] = p.alias; });
  list.forEach(p => { p.alias = al[p.mentor] || ''; });
  cache.put('buddy:pairs', JSON.stringify(list), 120);
  return list;
}

/** ห้อง/เลขที่ของทุกคนในสายรหัส (ไม่มีชื่อ ไม่มีข้อมูลลับ) → { id: [ชั้น/ห้อง, เลขที่] } */
function buddyDir_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('buddy:dir');
  if (hit) return JSON.parse(hit);
  const want = {};
  buddyPairs_().forEach(p => { want[p.mentor] = 1; want[p.mentee] = 1; });
  const t = masterTable_(), dir = {};
  t.rows.forEach(r => {
    const s = rowToStudent_(t, r);
    if (want[s.id] && s.status === CONFIG.ACTIVE_STATUS) dir[s.id] = [s.classRoom, s.number];
  });
  cache.put('buddy:dir', JSON.stringify(dir), CONFIG.CACHE_SECONDS);
  return dir;
}

function buddyClearCache_() {
  CacheService.getScriptCache().removeAll(['buddy:pairs', 'buddy:dir', 'buddy:hints', 'buddy:pub']);
}

function buddyHints_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('buddy:hints');
  if (hit) return JSON.parse(hit);
  const list = buddyRows_('BuddyHints').rows.filter(r => r.id).map(r => ({
    id: r.id, round: Number(r.round) || 0, mentor: r.mentor_id, mentee: r.mentee_id, text: r.text,
    at: r.created_at, hidden: r.status === 'hidden', reports: Number(r.reports) || 0
  }));
  try { cache.put('buddy:hints', JSON.stringify(list), 60); } catch (e) { /* ใหญ่เกินแคช */ }
  return list;
}

/** ชื่อที่แสดงของน้องบนกระดาน (ไม่มีรหัส/ชื่อจริง) */
function menteeLabel_(pair, dir) {
  if (pair && pair.nick) return 'น้อง' + pair.nick;
  const d = dir[pair && pair.mentee] || ['', ''];
  return 'น้อง ' + d[0] + (d[1] ? ' เลขที่ ' + d[1] : '');
}
const aliasOf_ = p => (p && p.alias ? p.alias : 'พี่รหัสนิรนาม');

/** ข้อความต้องสะอาด: ไม่มีคำหยาบ เลขประจำตัว/เบอร์โทร ลิงก์ */
function buddyCleanText_(v, max, label) {
  const s = cleanText_(v, max, label);
  const low = s.toLowerCase();
  if (BUDDY.BAD_WORDS.some(w => low.indexOf(w) >= 0)) throw new AppError('BAD', label + 'มีคำไม่เหมาะสม');
  if (/\d{5,}/.test(s.replace(/(\d)[\s-]+(?=\d)/g, '$1'))) throw new AppError('BAD', 'ห้ามใส่เลขประจำตัวหรือเบอร์โทร');
  if (/https?:|www\.|line\.me|@/i.test(s)) throw new AppError('BAD', 'ห้ามใส่ลิงก์ อีเมล หรือไอดีติดต่อ');
  return s;
}

/** การ์ดบน Dashboard: แสดงให้นักเรียนทุกคนระหว่างเปิดกิจกรรม (ดูกระดานได้) */
function buddyTile_(sid) {
  const now = buddyNow_();
  if (now.state === 'off') return null;
  const pairs = buddyPairs_();
  return {
    state: now.state, round: now.round, range: now.range || null,
    mentor: pairs.some(p => p.mentor === sid), mentee: pairs.some(p => p.mentee === sid)
  };
}

/* ==================== หน้าของฉัน ==================== */

function buddyMe_(session) {
  const now = buddyNow_(), sid = session.sid, pairs = buddyPairs_();
  const out = {
    state: now.state, round: now.round, range: now.range || null, reveal: now.conf.reveal,
    topics: BUDDY.TOPICS, limits: { HINT_MAX: BUDDY.HINT_MAX, ALIAS_MAX: BUDDY.ALIAS_MAX, NICK_MAX: BUDDY.NICK_MAX },
    council: !session.staff && rolesOf_(sid).indexOf(COUNCIL.ROLE) >= 0,
    mentor: null, mentee: null
  };
  if (now.state === 'off') return out;
  const hints = buddyHints_(), dir = buddyDir_();
  let hearts = null;
  const heartRows = () => (hearts = hearts || buddyRows_('BuddyHearts').rows);
  let pops = null;
  const popRows = () => (pops = pops || buddyRows_('BuddyPopHearts').rows);

  // ฉันเป็นน้อง → พี่รหัสของฉัน (ฉายาเท่านั้น)
  const up = pairs.filter(p => p.mentee === sid)[0];
  if (up) {
    const mine = heartRows().filter(h => h.mentee_id === sid && Number(h.round) === now.round)[0];
    let realName = '';
    if (now.conf.reveal) { const f = findById_(up.mentor); realName = f ? f.student.prefix + f.student.first + ' ' + f.student.last + ' · ' + f.student.classRoom : ''; }
    out.mentor = {
      alias: aliasOf_(up), realName: realName, nick: up.nick || '', label: menteeLabel_(up, dir),
      hints: hints.filter(h => h.mentee === sid && h.mentor === up.mentor && !h.hidden)
        .map(h => ({ round: h.round, text: h.text, at: h.at })).sort((a, b) => b.round - a.round),
      rated: mine ? { care: Number(mine.care), talk: Number(mine.talk), hint: Number(mine.hint), total: Number(mine.total) } : null
    };
  }
  // ฉันเป็นพี่ → น้องรหัสของฉัน
  // ฉันเป็นพี่ → น้องรหัสของฉัน (มีได้หลายคน ลำดับตามแถวในชีต · หน้าเว็บอ้างน้องด้วยลำดับ i ไม่ใช้รหัส)
  const downs = pairs.filter(p => p.mentor === sid);
  if (downs.length) {
    const mine = hints.filter(h => h.mentor === sid);
    out.mentee = {
      alias: downs[0].alias || '', canAlias: !mine.length,
      kids: downs.map((down, i) => {
        const f = findById_(down.mentee);
        const rounds = {};
        heartRows().filter(h => h.mentor_id === sid && h.mentee_id === down.mentee).forEach(h => {
          rounds[h.round] = { round: Number(h.round), care: Number(h.care), talk: Number(h.talk), hint: Number(h.hint), total: Number(h.total), pop: 0 };
        });
        // หัวใจจากหลง POP! (น้องแลกได้หลายดวง ไม่ต้องให้คะแนน 3 หมวดก่อน)
        popRows().filter(h => h.mentor_id === sid && h.mentee_id === down.mentee).forEach(h => {
          const r = rounds[h.round] || (rounds[h.round] = { round: Number(h.round), care: 0, talk: 0, hint: 0, total: 0, pop: 0, noRate: true });
          r.pop += Number(h.hearts) || 0;
        });
        const sent = mine.filter(h => h.mentee === down.mentee);
        return {
          i: i, name: f ? f.student.prefix + f.student.first + ' ' + f.student.last : '',
          classRoom: f ? f.student.classRoom : '', number: f ? f.student.number : '', nick: down.nick || '',
          hints: sent.map(h => ({ id: h.id, round: h.round, text: h.text, at: h.at, hidden: h.hidden })).sort((a, b) => b.round - a.round),
          sentThisRound: sent.some(h => h.round === now.round),
          hearts: Object.keys(rounds).map(k => rounds[k]).sort((a, b) => b.round - a.round)
        };
      })
    };
  }
  return out;
}

/* ==================== กระดานคำใบ้ ==================== */

/** p = { grade: 'ม.1', room: 'ม.1/7', round, q } */
function buddyBoard_(session, p) {
  const now = buddyNow_();
  if (now.state === 'off') return { state: 'off', hints: [] };
  const pairs = buddyPairs_(), dir = buddyDir_();
  const byKey = {};
  pairs.forEach(x => { byKey[x.mentor + '>' + x.mentee] = x; });
  const grade = String(p.grade || ''), room = String(p.room || ''), q = String(p.q || '').trim().toLowerCase();
  const round = Number(p.round) || 0;
  let list = buddyHints_().filter(h => !h.hidden && byKey[h.mentor + '>' + h.mentee]).map(h => {
    const pair = byKey[h.mentor + '>' + h.mentee], d = dir[h.mentee] || ['', ''];
    return { id: h.id, round: h.round, at: h.at, text: h.text, to: menteeLabel_(pair, dir), from: aliasOf_(pair), classRoom: d[0], grade: d[0].split('/')[0] };
  });
  if (grade) list = list.filter(h => h.grade === grade);
  if (room) list = list.filter(h => h.classRoom === room);
  if (round) list = list.filter(h => h.round === round);
  if (q) list = list.filter(h => (h.to + ' ' + h.text + ' ' + h.from + ' ' + h.classRoom).toLowerCase().indexOf(q) >= 0);
  list.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const rooms = {};
  Object.keys(dir).forEach(id => { if (pairs.some(x => x.mentee === id)) rooms[dir[id][0]] = 1; });
  return {
    state: now.state, round: now.round, rounds: now.last, total: list.length,
    rooms: Object.keys(rooms).sort(), hints: list.slice(0, BUDDY.BOARD_LIMIT)
  };
}

/* ==================== พี่: ฉายา + ส่งคำใบ้ ==================== */

/** แถวทั้งหมดของพี่ (น้องหลายคน) เรียงตามชีต */
function buddyMentorRows_(sid) {
  const t = buddyRows_('BuddyPairs');
  const rows = t.rows.filter(r => r.mentor_id === sid && r.mentee_id && r.status !== 'removed');
  if (!rows.length) throw new AppError('FORBIDDEN', 'คุณไม่ได้เป็นพี่รหัสในกิจกรรมนี้');
  return { t: t, rows: rows };
}

function buddySetAlias_(session, p) {
  const m = buddyMentorRows_(session.sid);
  if (buddyHints_().some(h => h.mentor === session.sid)) throw new AppError('BAD', 'ส่งคำใบ้แล้ว เปลี่ยนฉายาไม่ได้');
  const alias = buddyCleanText_(p.alias, BUDDY.ALIAS_MAX, 'ฉายา');
  if (alias.length < 2) throw new AppError('BAD', 'ฉายาสั้นเกินไป');
  const name = /^พี่/.test(alias) ? alias : 'พี่' + alias;
  if (buddyPairs_().some(x => x.mentor !== session.sid && String(x.alias).toLowerCase() === name.toLowerCase())) {
    throw new AppError('BAD', 'ฉายานี้มีคนใช้แล้ว ลองชื่ออื่น');
  }
  m.rows.forEach(row => writeByHeader_(m.t, row, { mentor_alias: name, updated_at: new Date() }));
  buddyClearCache_();
  audit_(session.sid, 'buddy_alias', 'buddy', session.method, 'ok');
  return buddyMe_(session);
}

function buddySendHint_(session, p) {
  const now = buddyNow_();
  if (now.state !== 'open') throw new AppError('BAD', 'ยังไม่อยู่ในช่วงกิจกรรม');
  const m = buddyMentorRows_(session.sid);
  if (!m.rows.some(r => r.mentor_alias)) throw new AppError('BAD', 'ตั้งฉายาก่อนส่งคำใบ้');
  const i = Number(p.i) || 0;
  if (!m.rows[i]) throw new AppError('BAD', 'ไม่พบน้องรหัสคนนี้');
  m.row = m.rows[i];
  const text = buddyCleanText_(p.text, BUDDY.HINT_MAX, 'คำใบ้');
  if (text.length < 5) throw new AppError('BAD', 'คำใบ้สั้นเกินไป');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const dup = buddyRows_('BuddyHints').rows.some(r => r.mentor_id === session.sid && r.mentee_id === m.row.mentee_id && Number(r.round) === now.round);
    if (dup) throw new AppError('BAD', 'รอบนี้ส่งคำใบ้ไปแล้ว ส่งได้อีกครั้งรอบหน้า');
    const t = buddyRows_('BuddyHints');
    writeByHeader_(t, null, {
      id: 'H' + Utilities.getUuid().slice(0, 8), round: now.round, mentor_id: "'" + session.sid, mentee_id: "'" + m.row.mentee_id,
      text: text, created_at: "'" + nowTh_(), status: 'active', reports: 0, reported_by: ''
    });
  } finally { lock.releaseLock(); }
  buddyClearCache_();
  audit_(session.sid, 'buddy_hint', 'buddy', session.method, 'round ' + now.round);
  return buddyMe_(session);
}

/* ==================== น้อง: ชื่อเล่น + ให้หัวใจ ==================== */

function buddyMenteePair_(sid) {
  const t = buddyRows_('BuddyPairs');
  const row = t.rows.filter(r => r.mentee_id === sid && r.status !== 'removed')[0];
  if (!row) throw new AppError('FORBIDDEN', 'คุณยังไม่มีพี่รหัสในกิจกรรมนี้');
  return { t: t, row: row };
}

function buddySetNick_(session, p) {
  const m = buddyMenteePair_(session.sid);
  const nick = buddyCleanText_(p.nick, BUDDY.NICK_MAX, 'ชื่อเล่น').replace(/^น้อง\s*/, '');
  if (!nick) throw new AppError('BAD', 'กรุณาใส่ชื่อเล่น');
  writeByHeader_(m.t, m.row, { mentee_nick: nick, updated_at: new Date() });
  buddyClearCache_();
  return buddyMe_(session);
}

/** p = { care, talk, hint } คะแนนละ 1–5 · รอบละ 1 ครั้ง ส่งแล้วแก้ไม่ได้ */
function buddyRate_(session, p) {
  const now = buddyNow_();
  if (now.state !== 'open') throw new AppError('BAD', 'ยังไม่อยู่ในช่วงกิจกรรม');
  const m = buddyMenteePair_(session.sid);
  const v = BUDDY.TOPICS.map(k => Number(p[k]));
  if (v.some(x => !(x >= 1 && x <= 5 && Math.floor(x) === x))) throw new AppError('BAD', 'เลือกหัวใจหัวข้อละ 1–5 ดวงให้ครบ');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const t = buddyRows_('BuddyHearts');
    if (t.rows.some(r => r.mentee_id === session.sid && Number(r.round) === now.round)) throw new AppError('BAD', 'รอบนี้ให้หัวใจไปแล้ว');
    writeByHeader_(t, null, {
      round: now.round, mentee_id: "'" + session.sid, mentor_id: "'" + m.row.mentor_id,
      care: v[0], talk: v[1], hint: v[2], total: v[0] + v[1] + v[2], created_at: "'" + nowTh_()
    });
  } finally { lock.releaseLock(); }
  CacheService.getScriptCache().remove('buddy:rank:' + now.round);
  audit_(session.sid, 'buddy_rate', 'buddy', session.method, 'round ' + now.round);
  return buddyMe_(session);
}
