// ============================================================
//  modules/exam.js — หน้า "การสอบของฉัน" (ข้อมูลจาก KJST Exam ผ่าน getMyExam)
//  การ์ดละ 1 วัน: เวลา · วิชา · ห้องสอบ · เลขที่นั่ง (ตัวใหญ่) · ตำแหน่งโต๊ะ
//  ที่นั่งเปลี่ยนในวันเดียวกัน → ป้ายทอง "ย้ายที่นั่ง" / "กลับที่นั่งเดิม" · ช่วงที่ไม่มีสอบ → แถวเทา
//  ช่วงสอบ: การ์ด "วันนี้" อยู่บนสุด + เน้นวิชาถัดไป · แบนเนอร์แดงเมื่อมีการเปลี่ยนแปลงในฉบับล่าสุด (ปิดได้)
// ============================================================
import { esc } from '../ui.js';
import { lvTag, dayLong, dayShort, testBar } from '../exam.js';
import { openSeatMap } from '../examMap.js';

const ackKey = d => `kjst_exam_ack_${d.round.id}_${d.changes.ver}`;
const acked = d => { try { return localStorage.getItem(ackKey(d)) === '1'; } catch { return false; } };
const ARROW = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const BACK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></svg>';
const GRID = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="3" width="18" height="4" rx="1"/><path d="M5 11h3v3H5zM10.5 11h3v3h-3zM16 11h3v3h-3zM5 17h3v3H5zM10.5 17h3v3h-3zM16 17h3v3h-3z"/></svg>';
const BELL = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';

export default {
  id: 'exam',

  card(summary) {
    if (!summary) return '';
    return `<div class="big">${esc(summary.title)}</div>
      ${(summary.lines || []).map(l => `<div class="s">${esc(l)}</div>`).join('')}
      ${summary.alert ? `<div class="s warn">${esc(summary.alert)}</div>` : ''}`;
  },

  page(d) {
    if (!d || d.none) return `${d && d.testMode ? testBar('') : ''}<section class="card"><p class="muted">ยังไม่มีตารางสอบที่เผยแพร่</p></section>`;
    const sub = `<div class="ex-sub">${esc(d.round.name)} · ${lvTag(d.level, d.classRoom)}</div>`;
    const banner = d.changes && !acked(d) ? changesHtml(d) : '';
    const warn = d.testMode ? testBar('ตารางสอบและเลขที่นั่งอาจยังไม่ใช่ฉบับจริง โปรดตรวจกับประกาศของงานวัดผลอีกครั้ง') : '';
    const soon = d.seatsPublished ? '' : '<div class="alert alert-warn">ที่นั่งสอบจะประกาศเร็ว ๆ นี้ · ตอนนี้แสดงเฉพาะตารางสอบของระดับชั้น</div>';

    // ลำดับการ์ด: วันนี้ → วันถัดไป → วันที่ผ่านแล้ว (ย่อ)
    const up = d.days.filter(x => x.date >= d.today), past = d.days.filter(x => x.date < d.today);
    const cards = up.map(x => dayHtml(x, d)).join('') + past.map(x => dayHtml(x, d)).join('');
    const empty = d.days.length ? '' : '<section class="card"><p class="muted">ระดับชั้นของคุณไม่มีสอบในรอบนี้</p></section>';
    const pubAt = fmtAt(d.published && d.published.at);

    return `${sub}${banner}
      <div class="wm-page${d.testMode ? ' wm' : ''}">${warn}${soon}${cards}${empty}
        <div class="ex-foot">ข้อมูลฉบับที่ ${esc(d.published ? d.published.ver : '-')}${pubAt ? ` · เผยแพร่เมื่อ ${esc(pubAt)}` : ''}<br>
        หากข้อมูลไม่ถูกต้อง ติดต่องานวัดผล กลุ่มบริหารงานวิชาการ</div></div>`;
  },

  /** ปุ่มผังห้องสอบ + ปิดแบนเนอร์ (จำไว้ด้วย roundId + ฉบับที่ ฉบับใหม่จะขึ้นอีก) */
  mount(root, d) {
    // ผังที่นั่งในห้องสอบ (ผูกกับปุ่มโดยตรง — #view ใช้ซ้ำทุกหน้า ห้ามผูกที่ root)
    root.querySelectorAll('[data-exam-map]').forEach(b => b.addEventListener('click', () => {
      const [date, start] = b.dataset.examMap.split('|');
      openSeatMap(date, start);
    }));
    root.querySelectorAll('[data-exam-ack]').forEach(b => b.addEventListener('click', () => {
      try { localStorage.setItem(ackKey(d), '1'); } catch { /* ไม่เป็นไร */ }
      const el = root.querySelector('.ex-chg');
      if (el) el.remove();
    }));
  }
};

function changesHtml(d) {
  const items = d.changes.items.map(c => `
    <li><span class="chip ch-move">${esc(c.type)}</span> <span class="muted">${esc(c.date ? dayShort(c.date) : '')} ${esc(c.start)} · ${esc(c.code)} ${esc(c.name)}</span>
      <div class="ft">${c.from ? `<s>${esc(c.from)}</s> → ` : ''}<span class="to">${esc(c.to || '-')}</span></div></li>`).join('');
  return `<section class="ex-chg" role="alert">
      <div class="ex-chg-h">${BELL}<div>ที่นั่งสอบ/ตารางสอบของคุณมีการเปลี่ยนแปลง (ฉบับที่ ${esc(d.changes.ver)})</div>
        <button type="button" class="ex-x" data-exam-ack aria-label="ปิดแบนเนอร์">×</button></div>
      <ul>${items}</ul>
      <button type="button" class="btn-ack" data-exam-ack>รับทราบแล้ว</button>
    </section>`;
}

function dayHtml(x, d) {
  const isToday = x.date === d.today, isPast = x.date < d.today;
  const seats = x.seats.length > 1 ? `<div class="ex-seats"><b>${isToday ? 'วันนี้ใช้' : 'ใช้'} ${x.seats.length} ที่นั่ง</b><div>${x.seats.map(s => `<span>${esc(s)}</span>`).join('')}</div></div>` : '';
  const slots = x.slots.map(s => slotHtml(s, x, d)).join('');
  return `<section class="card ex-card ${isToday ? 'today' : isPast ? 'past' : ''}">
      <div class="ex-card-h"><h3>${esc(dayLong(x.date))}</h3>${isToday ? '<span class="ex-today">วันนี้</span>' : isPast ? '<span class="muted small" style="margin-left:auto">ผ่านแล้ว</span>' : ''}</div>
      ${seats}${slots}</section>`;
}

function slotHtml(s, x, d) {
  const time = `${esc(s.start)}–${esc(s.end)}`;
  if (s.kind === 'break') return `<div class="ex-row brk"><div class="tm">${time}</div><div>${esc(s.name || 'พัก')}</div></div>`;
  if (s.kind === 'none') return `<div class="ex-free"><b>${time}</b>ช่วงนี้ไม่มีสอบ — ไม่ต้องเข้าห้องสอบ</div>`;

  const done = x.date < d.today || (x.date === d.today && s.end <= d.now);
  const next = d.next && d.next.date === x.date && d.next.start === s.start && d.next.code === s.code;
  const st = next ? '<span class="ex-st">ถัดไป</span>' : done ? '<span class="ex-st">สอบแล้ว</span>' : '';
  const t = s.seat;
  const mv = t && s.move ? `<div class="ex-mv ${s.move}">${s.move === 'moved' ? ARROW + 'ย้ายที่นั่ง' : BACK + 'กลับที่นั่งเดิม'} → ห้องสอบที่ ${esc(t.roomNo)} เลขที่นั่ง <b style="white-space:nowrap">${esc(t.no)}</b></div>` : '';
  const elective = !t && s.who === 'elective' ? '<span class="ex-tag el">กลุ่มเลือก · เฉพาะนักเรียนที่ลงทะเบียน</span>' : '';
  const seat = t ? `
      <div class="ex-rm">ห้องสอบที่ ${esc(t.roomNo)}${t.roomName ? ' · ' + esc(t.roomName) : ''}${t.zone ? ' · ' + esc(t.zone) : ''}</div>
      <div class="ex-no">${esc(t.no)}</div>
      ${t.row ? `<div class="ex-pos">แถว ${esc(t.row)} โต๊ะที่ ${esc(t.col)} <span>(นับจากหน้าห้อง)</span></div>` : ''}
      ${t.row ? `<button type="button" class="ex-mapbtn" data-exam-map="${esc(x.date)}|${esc(s.start)}">${GRID}ดูผังที่นั่งในห้องสอบ</button>` : ''}` :
    (d.seatsPublished && !elective ? '<div class="ex-rm">ยังไม่มีเลขที่นั่ง — ติดต่องานวัดผล</div>' : '');
  return `<div class="ex-slot ${next ? 'next' : done ? 'done' : ''} ${s.move ? 'mv-' + s.move : ''}">
      ${mv}<div class="hd"><span>${time} <small>${esc(s.min ? s.min + ' นาที' : '')}</small></span>${st}</div>
      <div><b>${esc(s.code)}</b> ${esc(s.name)} ${elective}</div>${seat}</div>`;
}

/** '2026-12-07 12:00:07' → '7 ธ.ค. 2569 เวลา 12:00 น.' */
function fmtAt(v) {
  const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}:\d{2})/);
  if (!m) return String(v || '');
  const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  return `${Number(m[3])} ${MON[Number(m[2]) - 1]} ${Number(m[1]) + 543} เวลา ${m[4]} น.`;
}
