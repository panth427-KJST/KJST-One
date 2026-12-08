// ============================================================
//  exam.js — การสอบ (KJST Exam) บนหน้าแรกสาธารณะ + ตัวช่วยที่ใช้ร่วมกับ modules/exam.js
//  ข้อมูลจาก action getExamPublic (Pub_Schedule เท่านั้น ไม่มีข้อมูลรายบุคคล)
//  - การ์ดประกาศกำหนดการสอบ: แสดงตั้งแต่เผยแพร่จนถึงวันสอบวันสุดท้าย · ช่วงสอบมีป้าย "วันนี้สอบ ม.x–y"
//  - ตารางสอบตามระดับ: ต้องเลือกระดับก่อน (จำไว้ใน localStorage) · เลือกห้องได้ (ไม่บังคับ)
//  - ช่วงทดสอบระบบ (testMode): แถบเตือน + ลายน้ำ "ทดสอบระบบ"
// ============================================================
import { esc } from './ui.js';

// โหลด css/exam.css เอง — กันเครื่องที่ยังจำ index.html ฉบับเก่า (ไม่มีลิงก์ exam.css) ไว้ในแคช
(function ensureExamCss() {
  if (typeof document === 'undefined' || document.querySelector('link[href*="css/exam.css"]')) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = 'css/exam.css?v=2';
  document.head.appendChild(l);
})();

// สีและสัญลักษณ์ของระดับชั้น (ตรงกับผังที่นั่งของระบบจัดสอบ)
export const LEVELS = {
  'ม.1': { c: '#2563EB', s: '●' }, 'ม.2': { c: '#059669', s: '▲' }, 'ม.3': { c: '#D97706', s: '■' },
  'ม.4': { c: '#7C3AED', s: '◆' }, 'ม.5': { c: '#0891B2', s: '★' }, 'ม.6': { c: '#DC2626', s: '⬢' }
};
// ม.3 ใช้สีเข้มขึ้นสำหรับตัวอักษรบนพื้นขาว (อ่านง่าย) — สีพื้นปุ่มที่เลือกยังเป็นสีเดิม
const TEXT_COLOR = { 'ม.3': '#B45309' };
export function lvTag(level, text) {
  const L = LEVELS[level] || { c: '#64748B', s: '' };
  return `<span class="lv" style="--lv:${TEXT_COLOR[level] || L.c}">${esc(L.s)}${esc(text || level)}</span>`;
}

const DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const DOW_FULL = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const MON_FULL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const ymdParts = ymd => { const p = String(ymd || '').split('-').map(Number); return { y: p[0], m: p[1] - 1, d: p[2], w: new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay() }; };
/** 'จ. 28 ธ.ค.' */
export const dayShort = ymd => { const p = ymdParts(ymd); return `${DOW[p.w]} ${p.d} ${MON[p.m]}`; };
/** 'จันทร์ 28 ธ.ค. 2569' */
export const dayLong = ymd => { const p = ymdParts(ymd); return `${DOW_FULL[p.w]} ${p.d} ${MON[p.m]} ${p.y + 543}`; };
/** '24–30 ธันวาคม 2569' */
function rangeTh(a, b) {
  const x = ymdParts(a), y = ymdParts(b);
  if (a === b) return `${x.d} ${MON_FULL[x.m]} ${x.y + 543}`;
  if (x.y === y.y && x.m === y.m) return `${x.d}–${y.d} ${MON_FULL[x.m]} ${x.y + 543}`;
  return `${x.d} ${MON_FULL[x.m]}${x.y !== y.y ? ' ' + (x.y + 543) : ''} – ${y.d} ${MON_FULL[y.m]} ${y.y + 543}`;
}
/** ['ม.4','ม.5','ม.6'] → 'ม.4–6' (ไม่ต่อเนื่อง → 'ม.1, ม.3') */
export function levelRange(levels) {
  const n = levels.map(l => Number(String(l).replace(/\D/g, ''))).sort((a, b) => a - b);
  if (n.length > 1 && n.every((v, i) => !i || v === n[i - 1] + 1)) return `ม.${n[0]}–${n[n.length - 1]}`;
  return n.map(v => 'ม.' + v).join(', ');
}
/** วันที่วันนี้ตามเวลาเครื่อง yyyy-mm-dd */
export function todayYmd() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const WARN_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3 2 21h20L12 3z"/><path d="M12 10v5M12 18h.01"/></svg>';
/** แถบเตือนช่วงทดสอบระบบ */
export function testBar(text) {
  return `<div class="ex-test" role="note">${WARN_SVG}<div><b>อยู่ระหว่างทดสอบระบบ</b> ${esc(text)}</div></div>`;
}

/** 'สอบกลางภาค 2/2569' → 'ประกาศกำหนดการสอบกลางภาค ภาคเรียนที่ 2/2569' */
function annTitle(name) {
  const m = String(name || '').match(/^สอบ(.+?)\s*(\d\/\d{4})$/);
  return m ? `ประกาศกำหนดการสอบ${m[1]} ภาคเรียนที่ ${m[2]}` : `ประกาศกำหนดการ${name || 'สอบ'}`;
}

/* ==================== หน้าแรก ==================== */

const LS_LEVEL = 'kjst_exam_level', LS_ROOM = 'kjst_exam_room';
const lsGet = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const lsSet = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* ไม่เป็นไร */ } };

/** HTML ส่วนการสอบบนหน้าแรก (ว่าง = ไม่แสดง) */
export function examHomeHtml(p) {
  if (!p || !p.days || !p.days.length) return '';
  const today = todayYmd();
  if (today > p.end) return '';   // หลังวันสอบวันสุดท้าย = ไม่แสดง
  const wm = p.testMode ? ' wm' : '';

  const days = p.days.map(d => {
    const isToday = d.date === today;
    return `<div class="ex-day ${isToday ? 'today' : d.date < today ? 'past' : ''}">
      <b>${esc(dayShort(d.date))}</b><span class="lvs">${d.levels.map(l => lvTag(l)).join('')}</span>
      ${isToday ? `<span class="ex-today">วันนี้สอบ ${esc(levelRange(d.levels))}</span>` : ''}</div>`;
  }).join('');

  const ann = `
    <section class="card ex-ann${wm}" aria-label="ประกาศกำหนดการสอบ">
      <span class="ex-pill">ประกาศการสอบ</span>
      <h3>${esc(annTitle(p.round.name))}</h3>
      <div>สอบระหว่างวันที่ <b>${esc(rangeTh(p.start, p.end))}</b></div>
      <div class="ex-days">${days}</div>
    </section>`;

  const levels = Object.keys(LEVELS).filter(l => p.items.some(i => i.level === l));
  const sched = `
    <section class="card ex-sched${wm}" aria-label="ตารางสอบตามระดับชั้น">
      <h3>ตารางสอบตามระดับชั้น</h3>
      ${p.testMode ? testBar('ข้อมูลอาจยังไม่ใช่ฉบับจริง โปรดยึดประกาศของงานวัดผลเป็นหลัก') : ''}
      <div><span class="ex-lbl" id="ex-lv-l">ระดับชั้น</span>
        <div class="ex-levels" role="group" aria-labelledby="ex-lv-l">${levels.map(l =>
          `<button type="button" data-ex-level="${esc(l)}" aria-pressed="false" style="--lv:${LEVELS[l].c}">${esc(LEVELS[l].s + l)}</button>`).join('')}</div></div>
      <div data-ex-roomwrap hidden><label class="ex-lbl" for="ex-room">ห้องเรียน (ไม่บังคับ)</label><select id="ex-room" class="ex-room"></select></div>
      <div data-ex-list><p class="ex-pick">เลือกระดับชั้นเพื่อดูตารางสอบ</p></div>
    </section>`;
  return ann + sched;
}

/** ผูกปุ่มเลือกระดับ/ห้อง (root = กล่องที่ใส่ examHomeHtml) */
export function bindExamHome(root, p) {
  if (!root || !p || !root.querySelector('[data-ex-list]')) return;
  const list = root.querySelector('[data-ex-list]'), wrap = root.querySelector('[data-ex-roomwrap]'), sel = root.querySelector('#ex-room');
  const levels = [...root.querySelectorAll('[data-ex-level]')].map(b => b.dataset.exLevel);
  let level = levels.includes(lsGet(LS_LEVEL)) ? lsGet(LS_LEVEL) : '';

  const draw = () => {
    root.querySelectorAll('[data-ex-level]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.exLevel === level)));
    if (!level) { wrap.hidden = true; return; }
    const rooms = (p.classes && p.classes[level]) || [];
    const saved = lsGet(LS_ROOM);
    sel.innerHTML = `<option value="">ทุกห้อง</option>` + rooms.map(r => `<option ${r === saved ? 'selected' : ''}>${esc(r)}</option>`).join('');
    wrap.hidden = !rooms.length;
    list.innerHTML = levelScheduleHtml(p, level, rooms.includes(saved) ? saved : '');
  };
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-ex-level]');
    if (!b) return;
    level = b.dataset.exLevel; lsSet(LS_LEVEL, level); draw();
  });
  sel.addEventListener('change', () => { lsSet(LS_ROOM, sel.value); list.innerHTML = levelScheduleHtml(p, level, sel.value); });
  draw();
}

/** ป้ายประเภทผู้สอบ */
export function whoTag(i, room) {
  const rooms = (i.rooms || []).join(', ');
  if (i.who === 'all') return '<span class="ex-tag">ทั้งระดับ</span>';
  if (i.who === 'rooms') return `<span class="ex-tag rm">เฉพาะห้อง ${esc(rooms)}</span>`;
  if (i.who === 'rooms+elective') {
    if (room && i.rooms.includes(room)) return `<span class="ex-tag rm">ทั้งห้อง ${esc(room)}</span>`;
    if (!room) return `<span class="ex-tag rm">ห้อง ${esc(rooms)} + กลุ่มเลือก</span>`;
  }
  return '<span class="ex-tag el">กลุ่มเลือก · เฉพาะนักเรียนที่ลงทะเบียน</span>';
}

function levelScheduleHtml(p, level, room) {
  const today = todayYmd();
  const items = p.items.filter(i => i.level === level);
  const dates = [...new Set(items.map(i => i.date))].sort();
  if (!dates.length) return '<p class="ex-pick">ระดับชั้นนี้ไม่มีสอบในรอบนี้</p>';
  return dates.map(date => {
    let hidden = [];
    const rows = items.filter(i => i.date === date).map(i => {
      if (i.type === 'break') return `<div class="ex-row brk"><div class="tm">${esc(i.start)}–${esc(i.end)}</div><div>${esc(i.name || 'พัก')}</div></div>`;
      if (room && i.who === 'rooms' && !i.rooms.includes(room)) { hidden.push(i); return ''; }
      return `<div class="ex-row"><div class="tm">${esc(i.start)}–${esc(i.end)}<small>${esc(i.min)} นาที</small></div>
        <div><div><b>${esc(i.code)}</b> ${esc(i.name)}</div>${whoTag(i, room)}</div></div>`;
    }).join('');
    const note = hidden.length ? `<div class="ex-note">ซ่อน ${hidden.length} วิชาที่สอบเฉพาะห้องอื่น (${hidden.map(h => esc(h.code + ' ' + h.name)).join(', ')})</div>` : '';
    return `<details class="ex-dayblock" ${date >= today ? 'open' : ''}><summary>${esc(dayLong(date))}</summary>${rows}${note}</details>`;
  }).join('');
}
