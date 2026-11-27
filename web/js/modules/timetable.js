// ============================================================
//  modules/timetable.js — หน้า "ตารางเรียน" (ห้องของนักเรียน + การสอนแทน)
//  ข้อมูลมาจากระบบสอนแทน (อ่านอย่างเดียว) ผ่าน gas/modules/Timetable.js
// ============================================================
import { esc } from '../ui.js';

const DAY_S = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.'];
const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const CHANGE_CLASS = { sub: 'ch-sub', move: 'ch-move', swap: 'ch-swap', away: 'ch-away' };

const addDays = (ymd, n) => { const d = new Date(ymd + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dateLabel = ymd => { const d = new Date(ymd + 'T00:00:00Z'); return `${d.getUTCDate()} ${TH_MON[d.getUTCMonth()]}`; };
/** วันที่ของ "วันในสัปดาห์" d ที่ใกล้ที่สุดนับจากวันนี้ (วันนี้หรืออนาคต) */
const dateOf = (data, d) => addDays(data.today, (d - data.dow + 7) % 7);

let state = { data: null, day: 0 };

export default {
  id: 'timetable',
  tab: { label: 'ตาราง', icon: 'calendar' },

  card(summary) {
    if (!summary) return '';
    return `<div class="big">${esc(summary.title)}</div>
      ${(summary.lines || []).map(l => `<div class="s">${esc(l)}</div>`).join('')}
      ${summary.alert ? `<div class="s warn">${esc(summary.alert)}</div>` : ''}`;
  },

  page(data) {
    state = { data, day: data.dow <= 4 ? data.dow : 0 };
    setTimeout(bind, 0);
    return `<div id="ttWrap">${render()}</div>`;
  }
};

function render() {
  const { data, day } = state;
  const date = dateOf(data, day);
  const isToday = date === data.today;
  const holiday = data.holidays.includes(date);
  const changes = data.changes.filter(c => c.date === date);
  const away = changes.find(c => c.type === 'away');

  const tabs = DAY_S.map((n, i) => {
    const d = dateOf(data, i), has = data.changes.some(c => c.date === d);
    return `<button class="tt-day ${i === day ? 'on' : ''}" data-day="${i}">${n}<small>${dateLabel(d)}</small>${has ? '<i class="dot"></i>' : ''}</button>`;
  }).join('');

  const rows = holiday ? '<p class="muted center">วันหยุด</p>' : data.days[day].periods.map(p => {
    const ch = changes.find(c => c.period === p.period);
    const now = isToday && p.start <= data.hm && data.hm < p.end;
    if (p.kind === 'lunch') return `<div class="tt-row lunch"><span class="t">${esc(p.timeLabel)}</span><span class="subj">พักกลางวัน</span></div>`;
    return `<div class="tt-row ${p.kind} ${now ? 'now' : ''} ${ch ? 'changed' : ''}">
      <span class="t">${esc(p.timeLabel)}${now ? '<b class="now-tag">ตอนนี้</b>' : ''}</span>
      <div class="info">
        <div class="subj">${esc(p.kind === 'elective' ? 'วิชาเลือก' : p.subject)}${p.code && p.kind === 'class' ? ` <span class="muted small">${esc(p.code)}</span>` : ''}</div>
        <div class="muted small">${esc([p.kind === 'elective' ? p.subject : p.teacher, p.room].filter(Boolean).join(' · '))}</div>
        ${ch ? `<div class="chip ${CHANGE_CLASS[ch.type]}">${esc(ch.text)}</div>` : ''}
      </div>
    </div>`;
  }).join('');

  const upcoming = data.changes.filter(c => c.date >= data.today).map(c => `
    <div class="ch-row"><span class="chip ${CHANGE_CLASS[c.type]}">${esc(dateLabel(c.date))}${c.period >= 0 ? ' · คาบ ' + c.period : ''}</span>
      <span>${esc(c.subject ? c.subject + ' — ' : '')}${esc(c.text)}</span></div>`).join('');

  return `
    <p class="muted small">ห้อง ${esc(data.classRoom)} · ภาคเรียน ${esc(data.term)}</p>
    ${upcoming ? `<section class="card ann-card"><h3>การเปลี่ยนแปลง 7 วันข้างหน้า</h3>${upcoming}</section>` : ''}
    <nav class="tt-days">${tabs}</nav>
    ${away ? `<div class="alert">${esc(away.text)}</div>` : ''}
    <section class="card tt-list">${rows || '<p class="muted center">ไม่มีคาบเรียน</p>'}</section>
    <p class="muted small center">ตารางจากระบบสอนแทนของกลุ่มบริหารงานวิชาการ · ถ้าไม่ตรงแจ้งครูที่ปรึกษา</p>`;
}

function bind() {
  const wrap = document.getElementById('ttWrap');
  if (!wrap) return;
  wrap.querySelectorAll('[data-day]').forEach(b => b.addEventListener('click', () => {
    state.day = Number(b.dataset.day);
    wrap.innerHTML = render();
    bind();
  }));
}
