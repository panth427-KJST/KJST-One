/**
 * ============================================================
 *  BuddyPop.js — พี่รหัส-น้องรหัส: มินิเกม "หลง POP!"
 * ============================================================
 *  ชีตใน Portal_DB (สร้างเองถ้ายังไม่มี)
 *    BuddyPops      : student_id, total, day, today, redeemed, last_ms, updated_at, legacy   (1 แถวต่อ 1 คน ทั้งซีซั่น)
 *    BuddyPopHearts : round, mentee_id, mentor_id, hearts, updated_at                 (1 แถวต่อน้อง 1 คนต่อรอบ)
 *  กติกา (อาจารย์กำหนด 11 ธ.ค. 2569)
 *    - ทุกคนที่ล็อกอิน (นักเรียน) เล่นได้ · ยอดกดสะสมไม่ถูกหักเมื่อแลก (ใช้จัดอันดับ "จอมรัว หลง POP!" ตลอดซีซั่น)
 *    - ทุก 20 ครั้ง (Settings buddy_pop_per_heart) = แลกหัวใจให้พี่รหัสของตัวเองได้ 1 ดวง ไม่จำกัดจำนวน
 *      สิทธิ์ที่แลกได้ = floor(total / 20) − redeemed · คนที่ไม่มีพี่รหัส เล่นได้แต่แลกไม่ได้
 *    - หัวใจจาก POP นับรวมในอันดับพี่รหัสของรอบที่แลก (ไม่มีเพดาน)
 *    - กันโปรแกรมกด: นับไม่เกิน buddy_pop_rate ครั้ง/วินาที (เทียบเวลาที่ส่งครั้งก่อน) และ buddy_pop_daily ครั้ง/วัน
 *    - หน้าเว็บนับในเครื่องแล้วส่งเป็นชุด (action buddyPop) ไม่ส่งทุกครั้งที่กด
 *    - ยอดเดิมจากเกมรุ่นแรก (เก็บใน localStorage ก่อน 11 ธ.ค.) สภาขอให้นับ: ส่งมาครั้งเดียวต่อคน (p.legacy)
 *      ไม่เกิน buddy_pop_legacy_max (3000) ไม่นับเป็นยอดวันนี้ · คอลัมน์ legacy = ยอดที่รับไว้ (มีค่า = ใช้สิทธิ์แล้ว)
 *  ชื่อในอันดับจอมรัว: พี่รหัส = ฉายา · คนอื่น = "น้อง"+ชื่อเล่น หรือ "ม.x/y เลขที่ n" (ไม่มีชื่อจริง/รหัส)
 * ============================================================
 */

function buddyPopConf_() {
  const st = settings_();
  const num = (k, d) => { const n = Number(st[k]); return n > 0 ? n : d; };
  return { per: num('buddy_pop_per_heart', 20), rate: num('buddy_pop_rate', 15), daily: num('buddy_pop_daily', 3000), legacyMax: num('buddy_pop_legacy_max', 3000) };
}

/** เขียนแถวตามหัวตาราง (ไม่ล็อกซ้ำ — ผู้เรียกถือ lock อยู่แล้ว) */
function popWrite_(t, old, rec) {
  const headers = t.sh.getRange(1, 1, 1, t.sh.getLastColumn()).getDisplayValues()[0];
  const row = headers.map(h => keepText_(h in rec ? rec[h] : (old ? old[h] || '' : '')));   // keepText_: คงเลข 0 ของรหัส (Council.js)
  if (old) t.sh.getRange(old._row, 1, 1, row.length).setValues([row]);
  else t.sh.appendRow(row);
}

/** สถานะของฉัน (ไม่มีข้อมูลคนอื่น) */
function popState_(sid, row, conf, now) {
  const total = Number(row && row.total) || 0, redeemed = Number(row && row.redeemed) || 0;
  const today = row && row.day === todayTh_() ? Number(row.today) || 0 : 0;
  const up = buddyPairs_().filter(p => p.mentee === sid)[0];
  let given = 0;
  if (up && now.round) {
    const g = buddyRows_('BuddyPopHearts').rows.filter(r => r.mentee_id === sid && Number(r.round) === now.round)[0];
    given = g ? Number(g.hearts) || 0 : 0;
  }
  return {
    total: total, today: today, redeemed: redeemed, per: conf.per, daily: conf.daily,
    available: Math.max(0, Math.floor(total / conf.per) - redeemed),
    progress: total % conf.per,
    canGive: !!up && now.state === 'open', mentor: up ? aliasOf_(up) : '', givenThisRound: given
  };
}

/**
 * ส่งยอดกด (+ แลกหัวใจ) ในครั้งเดียว
 * p = { n: จำนวนครั้งที่กดตั้งแต่ส่งครั้งก่อน, redeem: 0 | 1 | 'all', legacy?: ยอดเดิมในเครื่อง (ครั้งเดียว) }
 */
function buddyPop_(session, p) {
  if (session.staff) throw new AppError('FORBIDDEN', 'เฉพาะนักเรียน');
  const now = buddyNow_();
  if (now.state === 'off') throw new AppError('BAD', 'ยังไม่เปิดกิจกรรม');
  const conf = buddyPopConf_(), sid = session.sid;
  const n = Math.max(0, Math.min(5000, Math.floor(Number(p && p.n) || 0)));
  const want = p && p.redeem === 'all' ? Infinity : Math.max(0, Math.floor(Number(p && p.redeem) || 0));
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  let accepted = 0, gave = 0, legacyAdded = 0, note = '', state;
  try {
    const t = buddyRows_('BuddyPops');
    const row = t.rows.filter(r => r.student_id === sid)[0];
    const ms = Date.now(), day = todayTh_();
    const last = Number(row && row.last_ms) || 0;
    // เพดานความเร็ว: เวลาที่ผ่านไปจากการส่งครั้งก่อน (ครั้งแรก/ห่างนาน = ไม่เกิน 10 นาที) × rate
    const secs = last ? Math.min(600, Math.max(1, (ms - last) / 1000)) : 600;
    let today = row && row.day === day ? Number(row.today) || 0 : 0;
    accepted = Math.min(n, Math.ceil(secs * conf.rate), Math.max(0, conf.daily - today));
    today += accepted;
    // ยอดเดิมในเครื่อง: รับครั้งเดียวต่อคน (แถวที่มีค่า legacy แล้ว = ใช้สิทธิ์แล้ว)
    let legacy = '';
    if (p && p.legacy !== undefined && !(row && row.legacy !== '' && row.legacy !== undefined)) {
      legacyAdded = Math.max(0, Math.min(conf.legacyMax, Math.floor(Number(p.legacy) || 0)));
      legacy = legacyAdded;
    }
    const total = (Number(row && row.total) || 0) + accepted + legacyAdded;
    let redeemed = Number(row && row.redeemed) || 0;

    // แลกไม่ได้ → ไม่ throw (ยอดกดชุดนี้ต้องบันทึกเสมอ) แค่ส่งข้อความกลับ
    if (want > 0) {
      const up = buddyPairs_().filter(x => x.mentee === sid)[0];
      if (now.state !== 'open') note = 'ยังไม่อยู่ในช่วงกิจกรรม แลกหัวใจไม่ได้';
      else if (!up) note = 'คุณยังไม่มีพี่รหัส เล่นสะสมยอดกดได้ แต่แลกหัวใจไม่ได้';
      else gave = Math.max(0, Math.min(want, Math.floor(total / conf.per) - redeemed));
      if (gave > 0) {
        redeemed += gave;
        const h = buddyRows_('BuddyPopHearts');
        const g = h.rows.filter(r => r.mentee_id === sid && r.mentor_id === up.mentor && Number(r.round) === now.round)[0];
        popWrite_(h, g || null, g
          ? { hearts: (Number(g.hearts) || 0) + gave, updated_at: "'" + nowTh_() }
          : { round: now.round, mentee_id: "'" + sid, mentor_id: "'" + up.mentor, hearts: gave, updated_at: "'" + nowTh_() });
      }
    }
    if (accepted || gave || legacy !== '') {   // เปิดแท็บเฉย ๆ (n = 0) ไม่เขียนชีต
      popWrite_(t, row || null, {
        student_id: "'" + sid, total: total, day: "'" + day, today: today, redeemed: redeemed,
        last_ms: accepted || !last ? ms : last, updated_at: "'" + nowTh_(), legacy: legacy !== '' ? legacy : (row ? row.legacy : '')
      });
    }
    state = popState_(sid, { total: total, redeemed: redeemed, day: day, today: today }, conf, now);
  } finally { lock.releaseLock(); }
  if (gave) {
    CacheService.getScriptCache().removeAll(['buddy:rank:' + now.round, 'buddy:poprank']);
    audit_(sid, 'buddy_pop_heart', 'buddy', session.method, 'round ' + now.round + ' x' + gave);
  }
  return Object.assign(state, { accepted: accepted, dropped: n - accepted, gave: gave, note: note, legacyAdded: legacyAdded, legacyDone: !!(p && p.legacy !== undefined) });
}

/** หัวใจจาก POP ของแต่ละคู่ในรอบ → { 'mentor>mentee': hearts } */
function buddyPopHeartsOf_(round) {
  const out = {};
  buddyRows_('BuddyPopHearts').rows.filter(r => Number(r.round) === round).forEach(r => {
    const k = r.mentor_id + '>' + r.mentee_id;
    out[k] = (out[k] || 0) + (Number(r.hearts) || 0);
  });
  return out;
}

/** อันดับจอมรัว หลง POP! ตลอดซีซั่น (แคช 60 วินาที) → [{ id, label, total }] */
function buddyPopRankData_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('buddy:poprank');
  if (hit) return JSON.parse(hit);
  const rows = buddyRows_('BuddyPops').rows.map(r => ({ id: r.student_id, total: Number(r.total) || 0 }))
    .filter(r => r.id && r.total > 0).sort((a, b) => b.total - a.total);
  const pairs = buddyPairs_(), dir = buddyDir_();
  const labelOf = id => {
    const asMentor = pairs.filter(x => x.mentor === id)[0];
    if (asMentor) return aliasOf_(asMentor);
    const asMentee = pairs.filter(x => x.mentee === id)[0];
    if (asMentee && asMentee.nick) return 'น้อง' + asMentee.nick;
    let d = dir[id];
    if (!d) { const f = findById_(id); d = f ? [f.student.classRoom, f.student.number] : ['', '']; }
    return d[0] ? d[0] + (d[1] ? ' เลขที่ ' + d[1] : '') : 'ผู้เล่น';
  };
  // ป้ายชื่อเฉพาะ 50 อันดับแรก (คนอื่นไม่แสดงในตาราง) — อันดับของฉันคำนวณจากยอดได้เลย
  const out = rows.map((r, i) => ({ id: r.id, total: r.total, label: i < 50 ? labelOf(r.id) : '' }));
  try { cache.put('buddy:poprank', JSON.stringify(out), 60); } catch (e) { /* ใหญ่เกินแคช */ }
  return out;
}

/** อันดับจอมรัวสำหรับหน้าเว็บ: 30 อันดับแรก (ไม่มีรหัส) + อันดับของฉัน */
function buddyPopRank_(session) {
  const ranked = rankList_(buddyPopRankData_());
  const me = session.staff ? null : ranked.filter(r => r.id === session.sid)[0];
  return {
    list: ranked.slice(0, 30).map(r => ({ rank: r.rank, label: r.label, total: r.total })),
    mine: me ? { rank: me.rank, total: me.total } : null, players: ranked.length
  };
}

/** ของรางวัลประจำตำแหน่ง (Settings buddy_prize_1..3 · ว่าง = ยังไม่ประกาศ) */
function buddyPrizes_() {
  const st = settings_();
  return [st.buddy_prize_1 || '', st.buddy_prize_2 || '', st.buddy_prize_3 || ''];
}
