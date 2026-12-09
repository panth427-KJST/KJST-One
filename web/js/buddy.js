// ============================================================
//  buddy.js — หน้า "พี่รหัส-น้องรหัส" (#buddy) สำหรับนักเรียน
//  แท็บ: กระดานคำใบ้ · พี่ของฉัน (ถ้าเป็นน้อง) · น้องของฉัน (ถ้าเป็นพี่) · หลง POP! · อันดับ
//  ธีมพิกเซลตามแบบของสภานักเรียน (css/buddy.css โหลดเองจากไฟล์นี้)
//  ความลับ: เซิร์ฟเวอร์ไม่ส่งรหัส/ชื่อจริงของพี่มาเลย หน้าเว็บแสดงเฉพาะฉายา
// ============================================================
import { call } from './api.js';
import { esc, $, setView, loading, alertBox } from './ui.js';
import { menteeHtml, bindMentee, mentorHtml, bindMentor, popHtml, bindPop } from './buddyMine.js';

(function ensureBuddyCss() {
  if (typeof document === 'undefined') return;
  if (!document.querySelector('link[href*="css/buddy.css"]')) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/buddy.css?v=1'; document.head.appendChild(l);
  }
  if (!document.querySelector('link[href*="Press+Start+2P"]')) {
    const f = document.createElement('link'); f.rel = 'stylesheet';
    f.href = 'https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap'; document.head.appendChild(f);
  }
})();

const GRADES = [['ม.1', 'ม.1'], ['ม.2', 'ม.2'], ['ม.3', 'ม.3 · ไม่มีสายรหัส'], ['ม.4', 'ม.4'], ['ม.5', 'ม.5']];
const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
export const dShort = ymd => { const p = String(ymd || '').split('-').map(Number); return p[2] ? `${p[2]} ${MON[p[1] - 1]}` : ''; };
export const rangeTh = r => (r ? `${dShort(r.start)}–${dShort(r.end)}` : '');

/** '2026-12-11 14:05' → '2 ชม.ที่แล้ว' */
export function ago(at) {
  const m = String(at || '').match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/);
  if (!m) return '';
  const t = Date.UTC(+m[1], m[2] - 1, +m[3], m[4] - 7, +m[5]);
  const min = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (min < 60) return min <= 1 ? 'เมื่อสักครู่' : `${min} นาทีที่แล้ว`;
  if (min < 1440) return `${Math.floor(min / 60)} ชม.ที่แล้ว`;
  return `${Math.floor(min / 1440)} วันที่แล้ว`;
}

export const heart = (fill = '#E5392B') => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6C19 16.5 12 21 12 21z" fill="${fill}" stroke="#111" stroke-width="1.6"/></svg>`;

const st = { me: null, tab: 'board', board: null, f: { grade: '', room: '', round: 0, q: '' }, rank: null, rankRound: 0, rankTab: 'all', msg: '' };

export async function viewBuddy() {
  setView(loading('กำลังเข้าสู่ P\'RAHAD WORLD…'));
  st.me = await call('buddyMe');
  if (st.me.state === 'off') { setView(`<div class="bd"><div class="bd-empty" style="margin-top:12px">ตอนนี้ยังไม่เปิดกิจกรรมพี่รหัส-น้องรหัส</div></div>`); return; }
  if (st.tab === 'board' && !st.board) st.board = await call('buddyBoard', boardQuery());
  draw();
}

function boardQuery() { const f = st.f; return { grade: f.grade, room: f.room, round: f.round, q: f.q }; }

/** วาดทั้งหน้า (แท็บที่เลือก) */
export function draw(msg) {
  if (msg !== undefined) st.msg = msg;
  const me = st.me, r = me.range;
  const tabs = [['board', 'กระดาน']];
  if (me.mentor) tabs.push(['mentee', 'พี่ของฉัน']);
  if (me.mentee) tabs.push(['mentor', 'น้องของฉัน']);
  tabs.push(['pop', 'หลง POP!'], ['rank', 'อันดับ']);
  if (!tabs.some(t => t[0] === st.tab)) st.tab = 'board';
  const left = me.state === 'open' && r ? timeLeft(r.end) : '';
  const head = me.state === 'soon' ? `เริ่ม ${dShort(r.start)}` : me.state === 'ended' ? 'จบกิจกรรมแล้ว' : `รอบที่ ${me.round} · ${rangeTh(r)}`;
  const body = st.tab === 'board' ? boardHtml() : st.tab === 'mentee' ? menteeHtml(me) : st.tab === 'mentor' ? mentorHtml(me)
    : st.tab === 'pop' ? popHtml(me) : rankHtml();
  setView(`
    <div class="bd">
      <div class="bd-hud">
        <div><span class="c1">ROUND</span><b>${me.round ? String(me.round).padStart(2, '0') : '--'}</b></div>
        <div><span class="c1">HEARTS</span><b>x${esc(heartsLabel(me))}</b></div>
        <div><span class="c2">ROLE</span><b>${me.mentor && me.mentee ? 'P+N' : me.mentee ? 'P' : me.mentor ? 'N' : 'VIEW'}</b></div>
        <div><span class="c3">WORLD</span><b>1-${me.round || 0}</b></div>
      </div>
      <section class="bd-banner">
        <span class="tagp">1-UP YOUR SCHOOL LIFE</span>
        <h2>P'RAHAD<br>WORLD</h2>
        <div class="bd-q" aria-hidden="true">?</div>
        <div class="t">พี่รหัส-น้องรหัส</div>
        <div class="d">${me.state === 'soon' ? 'กิจกรรมเริ่มเร็ว ๆ นี้ พี่รหัสตั้งฉายารอได้เลย' : 'อ่านคำใบ้ ให้หัวใจพี่รอบละครั้ง สรุปผลเช้าวันจันทร์หลังจบรอบ'}</div>
        <div class="bd-stats"><div><small>${me.state === 'open' ? 'เหลือเวลารอบนี้' : 'สถานะ'}</small><b>${esc(left || head)}</b></div><div><small>รอบ</small><b>${esc(head)}</b></div></div>
      </section>
      <nav class="bd-tabs" style="--n:${tabs.length}">${tabs.map(t => `<button data-bt="${t[0]}" class="${st.tab === t[0] ? 'on' : ''}">${esc(t[1])}</button>`).join('')}</nav>
      ${st.msg ? `<div style="margin:0 12px">${st.msg}</div>` : ''}
      ${me.council ? `<div class="bd-note">สภานักเรียน: <a href="#buddyadmin">ดูคำใบ้ที่ถูกแจ้ง / ซ่อนคำใบ้</a></div>` : ''}
      ${body}
      <div class="bd-floor"></div>
    </div>`);
  bind();
}

function heartsLabel(me) {
  if (me.mentee && me.mentee.hearts.length && me.mentee.hearts[0].round === me.round) return me.mentee.hearts[0].total;
  if (me.mentor && me.mentor.rated) return me.mentor.rated.total;
  return 0;
}

function timeLeft(endYmd) {
  const end = Date.UTC(...endYmd.split('-').map((v, i) => (i === 1 ? v - 1 : +v))) + (24 - 7) * 3600e3;
  const ms = end - Date.now();
  if (ms <= 0) return 'หมดเวลา';
  const d = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5);
  return d ? `${d} วัน ${h} ชม.` : `${h} ชม.`;
}

/* ==================== กระดานคำใบ้ ==================== */

function boardHtml() {
  const b = st.board, f = st.f;
  if (!b) return `<div class="bd-empty">กำลังโหลด…</div>`;
  const rooms = (b.rooms || []).filter(x => !f.grade || x.startsWith(f.grade + '/'));
  const chips = [['', 'ทั้งหมด']].concat(GRADES).map(g => `<button class="bd-chip ${f.grade === g[0] ? 'on' : ''} ${g[0] === 'ม.3' ? 'off' : ''}" data-grade="${esc(g[0])}">${esc(g[1])}</button>`).join('');
  const rounds = [];
  for (let i = b.rounds; i >= 1; i--) rounds.push(i);
  const list = f.grade === 'ม.3'
    ? `<div class="bd-empty"><b class="px" style="font-size:10px">BONUS STAGE</b><br>ม.3 ไม่มีสายรหัส (ม.4 ไม่ได้เป็นพี่รหัส)</div>`
    : b.hints.length ? b.hints.map(hintCard).join('') : `<div class="bd-empty">${b.state === 'soon' ? 'กิจกรรมยังไม่เริ่ม' : 'ยังไม่มีคำใบ้ในด่านนี้'}</div>`;
  return `
    <section class="bd-box">
      <h3>เลือกด่านห้องเรียนของน้องรหัส</h3>
      <div class="bd-chips">${chips}</div>
      <div class="row">
        <label>ห้อง<select id="bdRoom"><option value="">ทุกห้อง</option>${rooms.map(x => `<option ${x === f.room ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
        <label>รอบ<select id="bdRound"><option value="0">ทุกรอบ</option>${rounds.map(i => `<option value="${i}" ${i === f.round ? 'selected' : ''}>รอบที่ ${i}</option>`).join('')}</select></label>
      </div>
      <form id="bdSearch" class="row" role="search"><label style="flex:3">ค้นหา<input id="bdQ" value="${esc(f.q)}" placeholder="ชื่อเล่นน้อง ห้อง หรือข้อความคำใบ้"></label><button class="bd-chip" style="flex:1;align-self:end">ค้นหา</button></form>
    </section>
    <div style="margin:0 12px"><span class="bd-chip on" style="display:inline-block;padding:4px 10px;min-height:0">คำใบ้ ${b.total} รายการ${b.total > b.hints.length ? ` (แสดง ${b.hints.length} ล่าสุด)` : ''}</span></div>
    ${list}`;
}

function hintCard(h) {
  return `<article class="bd-hint">
    <div class="top"><span class="room">${esc(h.classRoom)}</span><span class="wk">R${esc(h.round)}</span><span class="ago">${esc(ago(h.at))}</span></div>
    <div class="to"><small>ถึงน้องรหัส</small>${esc(h.to)}</div>
    <div class="txt">${esc(h.text)}</div>
    <div class="from">${heart()}<div>จาก<b>${esc(h.from)}</b></div><button class="rep" data-rep="${esc(h.id)}">แจ้งไม่เหมาะสม</button></div>
  </article>`;
}

async function reloadBoard() {
  st.board = null; draw();
  try { st.board = await call('buddyBoard', boardQuery()); draw(); } catch (e) { draw(alertBox(e.message)); }
}

/* ==================== อันดับ ==================== */

function rankHtml() {
  const k = st.rank;
  if (!k) return `<div class="bd-empty">กำลังโหลด…</div>`;
  if (!k.round) return `<div class="bd-empty">อันดับจะเริ่มเมื่อกิจกรรมเปิด</div>`;
  const list = k.lists[st.rankTab] || [];
  const p = list.slice(0, 3), H = [60, 36, 20], C = ['#F8C030', '#C9CED6', '#D9A07A'];
  const pod = [1, 0, 2].map(i => p[i] ? `<div><div class="no">${p[i].rank}</div><div class="nm">${esc(p[i].alias)}</div><div class="rm">${esc(p[i].to)}</div><div class="pt">${p[i].total} ดวง</div><div class="bar" style="height:${H[i]}px;background:${C[i]}"></div></div>` : '<div style="visibility:hidden"></div>').join('');
  const rounds = []; for (let i = k.rounds; i >= 1; i--) rounds.push(i);
  const mine = (k.mine || []).map(m => `<div class="bd-rk me"><div class="n">${m.rank}</div><div class="w">${m.asMentor ? 'สายของฉัน (ฉันเป็นพี่)' : 'สายของฉัน (พี่ของฉัน)'}<small>${esc(m.alias)} · ${esc(m.to)}</small></div><div class="p">${m.total} ดวง</div></div>`).join('');
  return `
    <section class="bd-box">
      <div class="row" style="margin-top:0">
        <label>รอบ<select id="bdRankRound">${rounds.map(i => `<option value="${i}" ${i === k.round ? 'selected' : ''}>รอบที่ ${i}</option>`).join('')}</select></label>
      </div>
      <div class="bd-chips" style="margin-top:8px">${[['all', 'รวม'], ['j', 'ม.ต้น'], ['s', 'ม.ปลาย']].map(t => `<button class="bd-chip ${st.rankTab === t[0] ? 'on' : ''}" data-rk="${t[0]}">${t[1]}</button>`).join('')}</div>
      <p class="small" style="margin:8px 0 0">${k.final ? 'ผลสรุปรอบที่ ' + k.round : 'อันดับชั่วคราว รอบที่ ' + k.round} · ${esc(rangeTh(k.range))}${k.final ? '' : ' · สรุปผลเช้าวันจันทร์หลังจบรอบ'}</p>
    </section>
    ${list.length ? `<div class="bd-pod">${pod}</div>` : `<div class="bd-empty">ยังไม่มีน้องให้หัวใจในรอบนี้</div>`}
    <section class="bd-box">
      ${mine}
      ${list.slice(3).map(x => `<div class="bd-rk"><div class="n">${x.rank}</div><div class="w">${esc(x.alias)}<small>${esc(x.to)}</small></div><div class="p">${x.total} ดวง</div></div>`).join('') || (mine ? '' : '<p class="small">อันดับ 4 เป็นต้นไปจะขึ้นที่นี่</p>')}
    </section>
    <div class="bd-note"><b>คิดคะแนนอย่างไร</b><br>ผลรวมหัวใจที่น้องให้ 3 หัวข้อ (การดูแล · การพูดคุย · ความสม่ำเสมอในการให้คำใบ้) หัวข้อละ 1–5 ดวง สูงสุด 15 ดวงต่อรอบ · เริ่มนับใหม่ทุกรอบ · คะแนนหลง POP! รอกำหนดเกณฑ์</div>`;
}

async function loadRank(round) {
  st.rank = null; draw();
  try { st.rank = await call('buddyRank', { round: round || 0 }); draw(); } catch (e) { draw(alertBox(e.message)); }
}

/* ==================== events ==================== */

function bind() {
  document.querySelectorAll('[data-bt]').forEach(b => b.addEventListener('click', () => {
    st.tab = b.dataset.bt; st.msg = '';
    if (st.tab === 'rank' && !st.rank) return loadRank(0);
    if (st.tab === 'board' && !st.board) return reloadBoard();
    draw();
  }));
  document.querySelectorAll('[data-grade]').forEach(b => b.addEventListener('click', () => {
    st.f.grade = b.dataset.grade; st.f.room = '';
    if (st.f.grade === 'ม.3') return draw();
    reloadBoard();
  }));
  $('#bdRoom')?.addEventListener('change', e => { st.f.room = e.target.value; reloadBoard(); });
  $('#bdRound')?.addEventListener('change', e => { st.f.round = Number(e.target.value); reloadBoard(); });
  $('#bdSearch')?.addEventListener('submit', e => { e.preventDefault(); st.f.q = $('#bdQ').value.trim(); reloadBoard(); });
  document.querySelectorAll('[data-rep]').forEach(b => b.addEventListener('click', async () => {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'แตะอีกครั้งเพื่อยืนยัน'; return; }
    b.disabled = true;
    try { const r = await call('buddyReport', { id: b.dataset.rep }); b.textContent = 'แจ้งแล้ว'; st.msg = alertBox(r.message, 'ok'); }
    catch (e) { b.textContent = e.message; }
  }));
  $('#bdRankRound')?.addEventListener('change', e => loadRank(Number(e.target.value)));
  document.querySelectorAll('[data-rk]').forEach(b => b.addEventListener('click', () => { st.rankTab = b.dataset.rk; draw(); }));
  const save = async (action, payload, okText) => {
    try { st.me = await call(action, payload); st.board = null; st.rank = null; draw(alertBox(okText, 'ok')); window.scrollTo(0, 0); }
    catch (e) { draw(alertBox(e.message)); window.scrollTo(0, 0); }
  };
  if (st.tab === 'mentee') bindMentee(st.me, save);
  if (st.tab === 'mentor') bindMentor(st.me, save);
  if (st.tab === 'pop') bindPop();
}
