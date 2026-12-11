// ============================================================
//  buddy.js — หน้า "พี่รหัส-น้องรหัส" (#buddy) สำหรับนักเรียน
//  แท็บ: กระดานคำใบ้ · พี่ของฉัน (ถ้าเป็นน้อง) · น้องของฉัน (ถ้าเป็นพี่) · หลง POP! · อันดับ
//  ธีมพิกเซลตามแบบของสภานักเรียน (css/buddy.css โหลดเองจากไฟล์นี้)
//  ความลับ: เซิร์ฟเวอร์ไม่ส่งรหัส/ชื่อจริงของพี่มาเลย หน้าเว็บแสดงเฉพาะฉายา
// ============================================================
import { call } from './api.js';
import { esc, $, setView, loading, alertBox } from './ui.js';
import { menteeHtml, bindMentee, mentorHtml, bindMentor } from './buddyMine.js';
import { popHtml, bindPop, popRankHtml } from './buddyPop.js';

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

const st = { me: null, tab: 'board', board: null, f: { grade: '', room: '', round: 0, q: '' }, rank: null, rankRound: 0, rankTab: 'all', rankKind: 'pair', msg: '' };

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
  if (me.mentee) return me.mentee.kids.reduce((t, k) => t + ((k.hearts[0] && k.hearts[0].round === me.round) ? k.hearts[0].total + (k.hearts[0].pop || 0) : 0), 0);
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


/* ==================== เพลง 8-bit (แต่งเอง เล่นด้วย Web Audio ไม่ใช้ไฟล์เสียง) ==================== */
const NOTE_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>';
// ทำนองหลัก (โน้ต, จังหวะเป็นหน่วยเขบ็ต 1 ชั้น) — 0 = พัก
const MEL = [['E5',1],['G5',1],['C6',2],['B5',1],['G5',1],['A5',2],['F5',1],['A5',1],['G5',2],['E5',1],['C5',1],['D5',2],
  ['E5',1],['G5',1],['C6',2],['D6',1],['C6',1],['A5',2],['G5',1],['E5',1],['F5',1],['D5',1],['C5',3],[0,1]];
const BASS = ['C3','C3','A2','A2','F2','F2','G2','G2','C3','C3','A2','A2','F2','G2','C3','C3'];
const FREQ = n => { const m = /^([A-G])(\d)$/.exec(n); const i = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[m[1]]; return 440 * Math.pow(2, (i + (m[2] - 4) * 12) / 12); };
const music = { ctx: null, timer: null, on: false };

function blip(ctx, f, t, dur, type, vol) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.95);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur);
}
function playLoop() {
  const ctx = music.ctx, step = 0.16;
  let t = ctx.currentTime + 0.05, beats = 0;
  MEL.forEach(([n, d]) => { if (n) blip(ctx, FREQ(n), t, d * step, 'square', 0.05); t += d * step; beats += d; });
  let tb = ctx.currentTime + 0.05;
  BASS.forEach(n => { blip(ctx, FREQ(n), tb, step * 2, 'triangle', 0.08); tb += step * 2; });
  music.timer = setTimeout(() => { if (music.on) playLoop(); }, beats * step * 1000);
}
export function stopBuddyMusic() {
  music.on = false; clearTimeout(music.timer);
  if (music.ctx) { try { music.ctx.close(); } catch { /* ปิดแล้ว */ } music.ctx = null; }
  document.querySelectorAll('[data-bdmusic]').forEach(b => { b.setAttribute('aria-pressed', 'false'); b.querySelector('span').textContent = 'เปิดเพลง'; });
}
function startBuddyMusic(btn) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  music.ctx = new AC(); music.on = true; playLoop();
  btn.setAttribute('aria-pressed', 'true'); btn.querySelector('span').textContent = 'ปิดเพลง';
}
if (typeof document !== 'undefined') {
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-bdmusic]');
    if (!b) return;
    if (music.on) stopBuddyMusic(); else startBuddyMusic(b);
  });
  window.addEventListener('hashchange', stopBuddyMusic);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopBuddyMusic(); });
}

/* ==================== แบนเนอร์บนหน้าแรก ==================== */

/** ภาพประกอบ: พี่รหัสยื่นของขวัญ น้องรหัสส่งหัวใจ (วาดเอง SVG ใส่ขนาดไว้เสมอ) */
export function buddyArt(w = 300) {
  const h = Math.round(w * 0.56);
  let k = 0;
  const H = (x, y, s, c = '#FF5A7A') => `<g class="fly" style="animation-delay:${(k++ * 0.45).toFixed(2)}s"><path transform="translate(${x} ${y}) scale(${s})" d="M0 6C-3-1-12 0-12 7c0 6 12 12 12 12s12-6 12-12C12 0 3-1 0 6z" fill="${c}" stroke="#111" stroke-width="${2 / s}"/></g>`;
  return `<svg class="bd-art" width="${w}" height="${h}" viewBox="0 0 300 168" role="img" aria-label="พี่รหัสยื่นของขวัญให้น้องรหัส น้องรหัสส่งหัวใจกลับ">
    <ellipse cx="150" cy="156" rx="132" ry="10" fill="#000" opacity=".18"/>
    <g class="giver">
      <path d="M66 156v-26h12v26M86 156v-26h12v26" fill="#1E3A8A" stroke="#111" stroke-width="3"/>
      <rect x="62" y="118" width="40" height="22" rx="4" fill="#1E3A8A" stroke="#111" stroke-width="3"/>
      <path d="M60 80q22-8 44 0l4 42H56z" fill="#fff" stroke="#111" stroke-width="3"/>
      <path d="M76 82l6 10 6-10" fill="#D93A2E" stroke="#111" stroke-width="2"/>
      <circle cx="82" cy="52" r="24" fill="#FFD9B8" stroke="#111" stroke-width="3"/>
      <path d="M58 50q2-28 26-26q22 2 22 24q-10-10-24-8q-10 1-24 10z" fill="#2B2B2B" stroke="#111" stroke-width="3"/>
      <circle cx="74" cy="56" r="3" fill="#111"/><circle cx="91" cy="56" r="3" fill="#111"/>
      <path d="M76 65q6 6 12 0" fill="none" stroke="#111" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="68" cy="63" r="4" fill="#FF9BAA"/><circle cx="97" cy="63" r="4" fill="#FF9BAA"/>
      <path d="M102 92q16 6 28 2" fill="none" stroke="#111" stroke-width="9" stroke-linecap="round"/>
      <path d="M102 92q16 6 28 2" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
      <rect x="122" y="78" width="30" height="26" rx="3" fill="#F8C030" stroke="#111" stroke-width="3"/>
      <rect x="133" y="78" width="8" height="26" fill="#D93A2E" stroke="#111" stroke-width="2"/>
      <path d="M137 78q-12-14-14-2q2 6 14 2q12 4 14-2q-2-12-14 2z" fill="#D93A2E" stroke="#111" stroke-width="2.5"/>
    </g>
    <g class="hopper">
      <path d="M204 156v-20h11v20M222 156v-20h11v20" fill="#FFD9B8" stroke="#111" stroke-width="3"/>
      <path d="M198 116h40l8 24h-56z" fill="#1E3A8A" stroke="#111" stroke-width="3"/>
      <path d="M200 92q18-6 36 0l3 26h-42z" fill="#fff" stroke="#111" stroke-width="3"/>
      <path d="M212 94l6 8 6-8" fill="#2563EB" stroke="#111" stroke-width="2"/>
      <circle cx="194" cy="58" r="9" fill="#5A3A22" stroke="#111" stroke-width="3"/>
      <circle cx="242" cy="58" r="9" fill="#5A3A22" stroke="#111" stroke-width="3"/>
      <circle cx="218" cy="66" r="22" fill="#FFD9B8" stroke="#111" stroke-width="3"/>
      <path d="M196 64q0-24 22-24q22 0 22 24q-8-12-22-12q-14 0-22 12z" fill="#5A3A22" stroke="#111" stroke-width="3"/>
      <path d="M206 68q3-4 6 0M224 68q3-4 6 0" fill="none" stroke="#111" stroke-width="2.5" stroke-linecap="round"/>
      <ellipse cx="218" cy="78" rx="5" ry="4" fill="#C2185B" stroke="#111" stroke-width="2"/>
      <circle cx="204" cy="75" r="4" fill="#FF9BAA"/><circle cx="232" cy="75" r="4" fill="#FF9BAA"/>
      <path d="M200 100q-14-10-18-24M236 100q12-10 14-26" fill="none" stroke="#111" stroke-width="9" stroke-linecap="round"/>
      <path d="M200 100q-14-10-18-24M236 100q12-10 14-26" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
    </g>
    ${H(176, 34, 1.1)}${H(150, 18, .8, '#FF8FA8')}${H(196, 10, .9)}${H(124, 40, .65, '#FF8FA8')}${H(262, 30, .7)}
    <path d="M40 30l3 8 8 3-8 3-3 8-3-8-8-3 8-3zM272 96l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#FFD54A" stroke="#111" stroke-width="1.5"/>
  </svg>`;
}


/** p = home.buddy · loggedIn: นักเรียนที่ล็อกอินแล้วไปกระดานได้ทันที */
export function buddyHomeHtml(p, loggedIn) {
  if (!p) return '';
  const r = p.range;
  const line = p.state === 'soon' ? `เริ่มวันศุกร์ที่ ${dShort(r && r.start)} · พี่รหัสเข้าสู่ระบบตั้งฉายารอได้เลย`
    : p.state === 'ended' ? 'จบกิจกรรมแล้ว ขอบคุณทุกสายรหัส'
    : `รอบที่ ${p.round} · ${rangeTh(r)} · คำใบ้รอบนี้ ${p.hints} รายการ`;
  const top = (p.top || []).length ? `<div class="bd-stats">${p.top.map(t => `<div><small>อันดับ ${t.rank}</small><b>${esc(t.alias)}</b><small>${t.total} ดวง</small></div>`).join('')}</div>` : '';
  return `<div class="bd" style="padding:0">
    <section class="bd-banner" style="margin:0">
      <span class="tagp">${p.state === 'open' ? 'NOW PLAYING' : 'COMING SOON'}</span>
      <h2>P'RAHAD<br>WORLD</h2>
      <div class="bd-q" aria-hidden="true">?</div>
      <div class="bd-artwrap">${buddyArt(300)}<button type="button" class="bd-music" data-bdmusic aria-pressed="false">${NOTE_ICON}<span>เปิดเพลง</span></button></div>
      <div class="t">พี่รหัส-น้องรหัส · ${esc(String(p.pairs))} สายรหัส</div>
      <div class="d">${esc(line)}</div>
      ${top}
      <button class="bd-btn ghost" data-go="${loggedIn ? 'buddy' : 'login'}" style="margin-top:12px">${loggedIn ? 'ไปที่กระดานคำใบ้' : 'เข้าสู่ระบบเพื่อดูคำใบ้และให้หัวใจ'}</button>
    </section>
  </div>`;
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
  const kinds = `<div class="bd-chips" style="margin:0 12px">${[['pair', 'อันดับพี่รหัส'], ['pop', 'จอมรัว หลง POP!']].map(t => `<button class="bd-chip ${st.rankKind === t[0] ? 'on' : ''}" data-rkind="${t[0]}">${t[1]}</button>`).join('')}</div>`;
  if (st.rankKind === 'pop') return kinds + popRankHtml(k.pop);
  if (!k.round) return kinds + `<div class="bd-empty">อันดับจะเริ่มเมื่อกิจกรรมเปิด</div>`;
  const prize = i => (k.prizes && k.prizes[i] ? `<div class="pz">${esc(k.prizes[i])}</div>` : '');
  const pts = x => `${x.total} ดวง${x.pop ? `<small>หัวใจ ${x.hearts} · POP ${x.pop}</small>` : ''}`;
  const list = k.lists[st.rankTab] || [];
  const p = list.slice(0, 3), H = [60, 36, 20], C = ['#F8C030', '#C9CED6', '#D9A07A'];
  const pod = [1, 0, 2].map(i => p[i] ? `<div><div class="no">${p[i].rank}</div><div class="nm">${esc(p[i].alias)}</div><div class="rm">${esc(p[i].to)}</div><div class="pt">${pts(p[i])}</div>${prize(p[i].rank - 1)}<div class="bar" style="height:${H[i]}px;background:${C[i]}"></div></div>` : '<div style="visibility:hidden"></div>').join('');
  const rounds = []; for (let i = k.rounds; i >= 1; i--) rounds.push(i);
  const mine = (k.mine || []).map(m => `<div class="bd-rk me"><div class="n">${m.rank}</div><div class="w">${m.asMentor ? 'สายของฉัน (ฉันเป็นพี่)' : 'สายของฉัน (พี่ของฉัน)'}<small>${esc(m.alias)} · ${esc(m.to)}</small></div><div class="p">${pts(m)}</div></div>`).join('');
  return kinds + `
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
      ${list.slice(3).map(x => `<div class="bd-rk"><div class="n">${x.rank}</div><div class="w">${esc(x.alias)}<small>${esc(x.to)}</small></div><div class="p">${pts(x)}</div></div>`).join('') || (mine ? '' : '<p class="small">อันดับ 4 เป็นต้นไปจะขึ้นที่นี่</p>')}
    </section>
    <div class="bd-note"><b>คิดคะแนนอย่างไร</b><br>ผลรวมหัวใจที่น้องให้ 3 หัวข้อ (การดูแล · การพูดคุย · ความสม่ำเสมอในการให้คำใบ้) หัวข้อละ 1–5 ดวง (สูงสุด 15 ดวง) + หัวใจที่น้องแลกจากหลง POP! (ทุก 20 ครั้ง = 1 ดวง ไม่จำกัด) · เริ่มนับใหม่ทุกรอบ${k.prizes && k.prizes.some(Boolean) ? '' : ' · ของรางวัลจะประกาศภายหลัง'}</div>`;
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
  document.querySelectorAll('[data-rkind]').forEach(b => b.addEventListener('click', () => { st.rankKind = b.dataset.rkind; draw(); }));
  const save = async (action, payload, okText) => {
    try { st.me = await call(action, payload); st.board = null; st.rank = null; draw(alertBox(okText, 'ok')); window.scrollTo(0, 0); }
    catch (e) { draw(alertBox(e.message)); window.scrollTo(0, 0); }
  };
  if (st.tab === 'mentee') bindMentee(st.me, save);
  if (st.tab === 'mentor') bindMentor(st.me, save);
  if (st.tab === 'pop') bindPop();
}
