// ============================================================
//  buddyPop.js — มินิเกม "หลง POP!" (แท็บใน #buddy) + อันดับจอมรัว
//  - นับในเครื่องแล้วส่งเป็นชุด (action buddyPop { n, redeem }) ทุก 15 วินาที / ครบ 300 ครั้ง / ออกจากหน้า / กดแลก
//  - ยอดสะสมไม่ถูกหักเมื่อแลก · ทุก 20 ครั้ง (ตามเซิร์ฟเวอร์ per) แลกหัวใจให้พี่รหัสได้ 1 ดวง ไม่จำกัด
//  - เสียงป๊อป 8-bit (Web Audio) + สั่นเครื่อง (navigator.vibrate: Android) + จอสั่น
//  - เซิร์ฟเวอร์เป็นผู้ตัดสินยอดจริง (เพดานความเร็ว/ต่อวัน) หน้าเว็บแสดงยอดประมาณระหว่างรอส่ง
//  - ยอดเดิมของเกมรุ่นแรก (localStorage kjst_buddy_pop) ส่งไปรวมครั้งเดียว (legacy) แล้วลบออกจากเครื่อง
// ============================================================
import { call } from './api.js';
import { esc, $ } from './ui.js';

const SYNC_MS = 15000, SYNC_AT = 300, MUTE_KEY = 'kjst_pop_mute', LEGACY_KEY = 'kjst_buddy_pop';
/** ยอดสะสมจากเกมรุ่นแรกที่เก็บในเครื่อง (0 = ไม่มี) */
const legacyCount = () => { try { return Math.max(0, Math.floor(Number(JSON.parse(localStorage.getItem(LEGACY_KEY) || '{}').all) || 0)); } catch { return 0; } };
const P = { srv: null, pending: 0, sending: null, timer: null, msg: '', err: '' };
let actx = null;

/* ==================== เสียง + สั่น ==================== */
const muted = () => { try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; } };
function popSound() {
  if (muted()) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(420 + Math.random() * 120, t);
    o.frequency.exponentialRampToValueAtTime(1300, t + 0.07);
    g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.1);
  } catch { /* เบราว์เซอร์ไม่รองรับเสียง */ }
}
function heartSound() {
  if (muted() || !actx) return;
  const t = actx.currentTime;
  [784, 988, 1319].forEach((f, i) => {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'square'; o.frequency.value = f;
    g.gain.setValueAtTime(0.06, t + i * 0.08); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 0.12);
    o.connect(g).connect(actx.destination); o.start(t + i * 0.08); o.stop(t + i * 0.08 + 0.13);
  });
}
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch { /* iPhone ไม่รองรับ */ } };

/* ==================== ส่งยอด ==================== */

/** ส่งยอดที่ค้าง (+ แลกหัวใจ) → อัปเดตสถานะจากเซิร์ฟเวอร์ */
export async function popSync(redeem = 0) {
  if (P.sending) { await P.sending.catch(() => {}); if (!P.pending && !redeem) return; }
  clearTimeout(P.timer); P.timer = null;
  const n = P.pending;
  P.pending = 0;
  const payload = { n, redeem }, old = legacyCount();
  if (old) payload.legacy = old;
  P.sending = call('buddyPop', payload);
  try {
    const r = await P.sending;
    P.srv = r; P.err = '';
    if (r.legacyDone) { try { localStorage.removeItem(LEGACY_KEY); } catch { /* ไม่เป็นไร */ } }
    if (r.legacyAdded) P.msg = `นำยอดเดิมในเครื่อง ${r.legacyAdded.toLocaleString('th-TH')} ครั้ง มารวมในยอดสะสมแล้ว`;
    if (r.gave) { P.msg = `ส่ง ${r.gave} หัวใจให้${r.mentor} แล้ว`; heartSound(); buzz([30, 40, 30]); }
    else if (r.note) P.msg = r.note;
    else if (redeem && !r.legacyAdded) P.msg = 'ยังแลกไม่ได้ กดเพิ่มให้ครบก่อน';
  } catch (e) {
    P.pending += n;            // ส่งไม่ได้ → เก็บไว้ส่งรอบหน้า
    P.err = e.message;
  } finally { P.sending = null; }
  paint();
}

function schedule() {
  if (P.pending >= SYNC_AT) return popSync();
  if (!P.timer) P.timer = setTimeout(() => popSync(), SYNC_MS);
}

// ออกจากแท็บ/แอป หรือออกจากหน้า #buddy → ส่งยอดที่ค้างทันที
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && P.pending) popSync(); });
  window.addEventListener('hashchange', () => { if (P.pending && location.hash !== '#buddy') popSync(); });
}

/* ==================== หน้าจอ ==================== */

/** ตัวเลขที่แสดง = ยอดจากเซิร์ฟเวอร์ + ที่กดค้างยังไม่ส่ง (ประมาณ) */
function view() {
  const s = P.srv;
  if (!s) return null;
  const total = s.total + P.pending, today = Math.min(s.daily, s.today + P.pending);
  return { s, total, today, avail: Math.max(0, Math.floor(total / s.per) - s.redeemed), prog: total % s.per };
}

const LONG_SVG = `
  <svg viewBox="0 0 200 200" aria-hidden="true">
    <ellipse cx="46" cy="78" rx="24" ry="40" fill="#fff" stroke="#111" stroke-width="5" transform="rotate(-18 46 78)"/>
    <ellipse cx="154" cy="78" rx="24" ry="40" fill="#fff" stroke="#111" stroke-width="5" transform="rotate(18 154 78)"/>
    <ellipse cx="100" cy="108" rx="66" ry="62" fill="#fff" stroke="#111" stroke-width="5"/>
    <circle cx="76" cy="98" r="7" fill="#111"/><circle cx="124" cy="98" r="7" fill="#111"/>
    <circle cx="62" cy="122" r="9" fill="#FFB3B3"/><circle cx="138" cy="122" r="9" fill="#FFB3B3"/>
    <ellipse cx="100" cy="116" rx="10" ry="7" fill="#111"/>
    <g class="open"><ellipse cx="100" cy="146" rx="22" ry="20" fill="#7A1E1E" stroke="#111" stroke-width="4"/><ellipse cx="100" cy="156" rx="12" ry="7" fill="#FF7A7A"/></g>
    <path class="shut" d="M86 132 q7 8 14 0 q7 8 14 0" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round"/>
    <path d="M44 166 q56 22 112 0" fill="none" stroke="#D93A2E" stroke-width="10" stroke-linecap="round"/>
    <circle cx="100" cy="178" r="7" fill="#F8C030" stroke="#111" stroke-width="3"/>
  </svg>`;

function panelHtml() {
  const v = view();
  if (!v) return `<div class="bd-empty">${P.err ? esc(P.err) : 'กำลังโหลดยอดสะสม…'}</div>`;
  const { s } = v, full = v.today >= s.daily;
  let give;
  if (!s.mentor) give = '<p class="small" style="margin:8px 0 0">คุณยังไม่มีพี่รหัส เล่นสะสมยอดกดเพื่อชิงอันดับจอมรัวได้ แต่แลกหัวใจไม่ได้</p>';
  else if (!s.canGive) give = '<p class="small" style="margin:8px 0 0">แลกหัวใจได้ระหว่างช่วงกิจกรรม</p>';
  else give = `
      <button class="bd-btn green" id="bdRedeem" ${v.avail ? '' : 'disabled'}>${v.avail ? `แลก 1 หัวใจให้${esc(s.mentor)}` : `กดอีก ${s.per - v.prog} ครั้ง เพื่อแลก 1 หัวใจ`}</button>
      ${v.avail > 1 ? `<button class="bd-btn ghost" id="bdRedeemAll">แลกทั้งหมด ${v.avail} หัวใจ</button>` : ''}
      <p class="small" style="margin:6px 0 0">รอบนี้ส่งหัวใจจากหลง POP! ให้พี่แล้ว <b>${s.givenThisRound}</b> ดวง</p>`;
  return `
      <div class="bd-stats">
        <div><small>ยอดกดสะสม</small><b id="bdPopAll">${v.total.toLocaleString('th-TH')}</b></div>
        <div><small>วันนี้</small><b id="bdPopN">${v.today.toLocaleString('th-TH')}</b></div>
        <div><small>หัวใจรอแลก</small><b id="bdPopAv">${v.avail}</b></div>
      </div>
      <div class="bd-prog" aria-label="ความคืบหน้าถึงหัวใจดวงถัดไป"><i id="bdPopBar" style="width:${(v.prog / s.per) * 100}%"></i><span id="bdPopProg">${v.prog}/${s.per}</span></div>
      ${full ? `<div class="alert alert-warn" style="margin-top:8px">วันนี้กดครบ ${s.daily.toLocaleString('th-TH')} ครั้งแล้ว ยอดที่กดเพิ่มจะนับพรุ่งนี้</div>` : ''}
      ${P.msg ? `<div class="alert alert-ok" style="margin-top:8px">${esc(P.msg)}</div>` : ''}
      ${P.err ? `<div class="alert alert-error" style="margin-top:8px">${esc(P.err)} · ยอดที่กดไว้จะส่งอีกครั้งอัตโนมัติ</div>` : ''}
      ${give}`;
}

export function popHtml() {
  return `
    <section class="bd-box" style="text-align:center">
      <span class="px" style="font-size:8px;background:#111;color:#FFD54A;padding:5px 8px;border-radius:4px">MINI-GAME</span>
      <h3 style="margin-top:10px;justify-content:center">หลง POP!</h3>
      <div class="small">แตะน้องหลง หรือกด Spacebar · ทุก 20 ครั้งแลกหัวใจให้พี่รหัสได้ 1 ดวง</div>
      <button class="bd-pop" id="bdPop" aria-label="แตะน้องหลง">${LONG_SVG}</button>
      <button class="bd-chip" id="bdMute" style="margin-top:8px">${muted() ? 'เปิดเสียง' : 'ปิดเสียง'}</button>
      <div id="bdPopPanel" style="text-align:left">${panelHtml()}</div>
    </section>
    <div class="bd-note"><b>กติกา</b><br>ยอดกดสะสมไม่ถูกหักเมื่อแลกหัวใจ ใช้จัดอันดับ "จอมรัว หลง POP!" ตลอดซีซั่น · หัวใจที่แลกนับรวมในอันดับพี่รหัสของรอบนั้น · ระบบนับไม่เกิน 15 ครั้งต่อวินาที</div>`;
}

/** อัปเดตเฉพาะตัวเลข (ไม่วาดทั้งหน้า กดรัวได้ลื่น) */
function paint(light) {
  const panel = $('#bdPopPanel');
  if (!panel) return;
  const v = view();
  if (light && v && $('#bdPopAll')) {
    $('#bdPopAll').textContent = v.total.toLocaleString('th-TH');
    $('#bdPopN').textContent = v.today.toLocaleString('th-TH');
    $('#bdPopAv').textContent = v.avail;
    $('#bdPopBar').style.width = (v.prog / v.s.per) * 100 + '%';
    $('#bdPopProg').textContent = `${v.prog}/${v.s.per}`;
    const r = $('#bdRedeem');
    if (r && v.s.canGive) { r.disabled = !v.avail; r.textContent = v.avail ? `แลก 1 หัวใจให้${v.s.mentor}` : `กดอีก ${v.s.per - v.prog} ครั้ง เพื่อแลก 1 หัวใจ`; if (v.avail > 1 && !$('#bdRedeemAll')) paint(); }
    return;
  }
  panel.innerHTML = panelHtml();
  bindPanel();
}

function bindPanel() {
  $('#bdRedeem')?.addEventListener('click', e => { e.currentTarget.disabled = true; P.msg = ''; popSync(1); });
  $('#bdRedeemAll')?.addEventListener('click', e => { e.currentTarget.disabled = true; P.msg = ''; popSync('all'); });
}

function tap() {
  const btn = $('#bdPop');
  if (!btn || !P.srv) return;
  if (P.srv.today + P.pending >= P.srv.daily) return;
  P.pending++; P.msg = '';
  popSound(); buzz(12);
  btn.classList.add('popped');
  clearTimeout(btn._t); btn._t = setTimeout(() => btn.classList.remove('popped'), 110);
  const root = document.querySelector('.bd');
  if (root) { root.classList.remove('bd-shake'); void root.offsetWidth; root.classList.add('bd-shake'); }
  paint(true);
  schedule();
}

// Spacebar ได้ตลอดเวลาที่อยู่แท็บหลง POP! (ยกเว้นกำลังพิมพ์ในช่องข้อความ)
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', e => {
    if (e.key !== ' ' || e.repeat || !$('#bdPop')) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    e.preventDefault(); tap();
  });
}

export function bindPop() {
  const btn = $('#bdPop');
  if (!btn) return;
  btn.addEventListener('pointerdown', e => { e.preventDefault(); tap(); });
  btn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); tap(); } });
  $('#bdMute')?.addEventListener('click', e => {
    try { localStorage.setItem(MUTE_KEY, muted() ? '0' : '1'); } catch { /* ไม่เป็นไร */ }
    e.currentTarget.textContent = muted() ? 'เปิดเสียง' : 'ปิดเสียง';
  });
  bindPanel();
  if (!P.srv) popSync(0);
}

/* ==================== อันดับจอมรัว ==================== */

export function popRankHtml(pop) {
  const list = (pop && pop.list) || [];
  const p = list.slice(0, 3), H = [60, 36, 20], C = ['#F8C030', '#C9CED6', '#D9A07A'];
  const pod = [1, 0, 2].map(i => p[i] ? `<div><div class="no">${p[i].rank}</div><div class="nm">${esc(p[i].label)}</div><div class="pt">${p[i].total.toLocaleString('th-TH')} ครั้ง</div><div class="bar" style="height:${H[i]}px;background:${C[i]}"></div></div>` : '<div style="visibility:hidden"></div>').join('');
  const mine = pop && pop.mine ? `<div class="bd-rk me"><div class="n">${pop.mine.rank}</div><div class="w">อันดับของฉัน</div><div class="p">${pop.mine.total.toLocaleString('th-TH')}</div></div>` : '';
  return `
    <section class="bd-box"><h3>ทำเนียบจอมรัว หลง POP!</h3><p class="small" style="margin:0">ยอดกดสะสมตลอดซีซั่น (ไม่ถูกหักเมื่อแลกหัวใจ) · ผู้เล่น ${(pop && pop.players) || 0} คน · อัปเดตทุก 1 นาที</p></section>
    ${list.length ? `<div class="bd-pod">${pod}</div>` : '<div class="bd-empty">ยังไม่มีใครเล่น ไปแท็บหลง POP! แล้วเริ่มกดเลย</div>'}
    <section class="bd-box">
      ${mine}
      ${list.slice(3).map(x => `<div class="bd-rk"><div class="n">${x.rank}</div><div class="w">${esc(x.label)}</div><div class="p">${x.total.toLocaleString('th-TH')}</div></div>`).join('') || (mine ? '' : '<p class="small">อันดับ 4 เป็นต้นไปจะขึ้นที่นี่</p>')}
    </section>`;
}
