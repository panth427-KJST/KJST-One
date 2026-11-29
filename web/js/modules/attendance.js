// ============================================================
//  modules/attendance.js — หน้า "เวลาเรียน"
//  สถานะวันนี้ · สถิติภาคเรียน · ปฏิทินรายเดือนย้อนหลัง (แตะวันเพื่อดูรายละเอียด)
// ============================================================
import { esc } from '../ui.js';

const TH_MON = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const DOW = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];
// สถานะ → [ข้อความ, class สี]
const ST = { 'มา': ['มาเรียน', 'a-ok'], 'สาย': ['มาสาย', 'a-late'], 'ลา': ['ลา', 'a-leave'], 'ราชการ': ['ราชการ/กิจกรรม', 'a-off'], 'ขาด': ['ขาดเรียน', 'a-abs'] };

let st = { data: null, ym: '', pick: '' };

export default {
  id: 'attendance',
  tab: { label: 'เวลาเรียน', icon: 'check' },

  card(summary) {
    if (!summary) return '';
    return `<div class="big">${esc(summary.title)}</div>
      ${(summary.lines || []).map(l => `<div class="s">${esc(l)}</div>`).join('')}
      ${summary.alert ? `<div class="s warn">${esc(summary.alert)}</div>` : ''}`;
  },

  page(data) {
    st = { data, ym: data.today.date.slice(0, 7), pick: '' };
    setTimeout(bind, 0);
    return `<div id="attWrap">${render()}</div>`;
  }
};

function render() {
  const d = st.data, t = d.today, s = d.stats;
  const [todayLabel, todayCls] = t.status ? ST[t.status] : [t.weekend ? 'วันหยุด' : 'ยังไม่ได้เช็กชื่อ', 'a-none'];

  const today = `<section class="card att-today ${todayCls}">
      <span class="muted small">วันนี้</span>
      <div class="att-big">${esc(todayLabel)}</div>
      ${t.dress ? `<div class="small">แต่งกายผิดระเบียบ: ${esc(t.dress)}</div>` : ''}
    </section>`;

  const stats = s ? `
    <div class="section-head"><span class="head">ภาคเรียน ${esc(d.term)}</span><span class="muted small">เช็กชื่อแล้ว ${s.days} วัน</span></div>
    <div class="att-stats">
      ${[['มา', s.present], ['สาย', s.late], ['ลา', s.leave], ['ราชการ', s.official], ['ขาด', s.absent]].map(([k, n]) =>
        `<div class="att-stat ${ST[k][1]}"><b>${n}</b><span>${esc(k === 'ราชการ' ? 'ราชการ' : ST[k][0])}</span></div>`).join('')}
    </div>
    ${s.dress ? `<p class="muted small">แต่งกายผิดระเบียบ ${s.dress} ครั้ง</p>` : ''}` : '<p class="muted small">ยังไม่มีสถิติภาคเรียนนี้</p>';

  return `${today}${stats}${calendar()}
    <p class="muted small center">ข้อมูลจากระบบเช็กชื่อ e-Attendance · ถ้าไม่ตรงแจ้งครูที่ปรึกษา</p>`;
}

function calendar() {
  const d = st.data;
  const [y, m] = st.ym.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const nDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7;            // เริ่มสัปดาห์วันจันทร์
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span></span>');
  for (let day = 1; day <= nDays; day++) {
    const ymd = `${st.ym}-${String(day).padStart(2, '0')}`;
    const rec = d.days[ymd];
    const cls = rec ? ST[rec.s][1] : '';
    cells.push(`<button class="att-day ${cls} ${ymd === d.today.date ? 'today' : ''} ${ymd === st.pick ? 'on' : ''}" data-day="${ymd}" ${rec ? '' : 'disabled'}>
      ${day}${rec && rec.d ? '<i class="dress"></i>' : ''}</button>`);
  }
  const minYm = (d.from || d.today.date).slice(0, 7), maxYm = d.today.date.slice(0, 7);
  const pick = st.pick && d.days[st.pick];
  return `
    <div class="section-head"><span class="head">ปฏิทินการมาเรียน</span></div>
    <section class="card att-cal">
      <div class="att-nav">
        <button class="mini" data-mon="-1" ${st.ym <= minYm ? 'disabled' : ''} aria-label="เดือนก่อน">‹</button>
        <b>${TH_MON[m - 1]} ${y + 543}</b>
        <button class="mini" data-mon="1" ${st.ym >= maxYm ? 'disabled' : ''} aria-label="เดือนถัดไป">›</button>
      </div>
      <div class="att-grid">${DOW.map(x => `<span class="dow">${x}</span>`).join('')}${cells.join('')}</div>
      ${pick ? `<div class="att-pick ${ST[pick.s][1]}">${esc(dateTh(st.pick))} · <b>${esc(ST[pick.s][0])}</b>${pick.d ? ` · แต่งกาย: ${esc(pick.d)}` : ''}</div>` : ''}
      <div class="att-legend">${Object.keys(ST).map(k => `<span><i class="${ST[k][1]}"></i>${esc(ST[k][0])}</span>`).join('')}<span><i class="dress-l"></i>แต่งกายผิดระเบียบ</span></div>
    </section>`;
}

function dateTh(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return `${d} ${TH_MON[m - 1]} ${y + 543}`;
}

function bind() {
  const wrap = document.getElementById('attWrap');
  if (!wrap) return;
  wrap.querySelectorAll('[data-mon]').forEach(b => b.addEventListener('click', () => {
    const [y, m] = st.ym.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + Number(b.dataset.mon), 1));
    st.ym = dt.toISOString().slice(0, 7); st.pick = '';
    redraw(wrap);
  }));
  wrap.querySelectorAll('[data-day]').forEach(b => b.addEventListener('click', () => { st.pick = b.dataset.day; redraw(wrap); }));
}

function redraw(wrap) { wrap.innerHTML = render(); bind(); }
