// ============================================================
//  modules/score.js — หน้า "ผลการเรียน" (รายงานผลสิ้นภาคเรียนที่ประกาศแล้ว)
//  เลือกดูภาคเรียนก่อนหน้าได้ · ภาคเรียนปัจจุบันจะขึ้นเองเมื่อประกาศผล
// ============================================================
import { esc, alertBox } from '../ui.js';
import { call } from '../api.js';

const gradeCls = g => g === '' || g == null ? '' : Number(g) >= 3.5 ? 'g-a' : Number(g) >= 2.5 ? 'g-b' : Number(g) >= 1 ? 'g-c' : 'g-f';
// ผลที่ยังต้องดำเนินการ: status = ร | มส หรือเกรด 0 · fixed = "แก้ 0" / "แก้ ร" เมื่อแก้แล้ว (เกรดใหม่อยู่ใน grade)
const PENDING = {
  '0': ['ไม่ผ่านเกณฑ์', 'ติดต่อครูประจำวิชาเพื่อสอบแก้ตัว'],
  'ร': ['รอการตัดสินผลการเรียน', 'ส่งงาน/สอบที่ค้างกับครูประจำวิชา'],
  'มส': ['ไม่มีสิทธิ์สอบ (เวลาเรียนไม่ถึง 80%)', 'ติดต่อครูประจำวิชาเพื่อเรียนเพิ่ม/ขอสิทธิ์สอบ']
};
const pendingOf = s => s.status || (String(s.grade) === '0' ? '0' : '');

const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const dateTh = ymd => { const p = String(ymd).split('-').map(Number); return p.length === 3 && p[0] ? `${p[2]} ${TH_MON[p[1] - 1]} ${p[0] + 543}` : ymd; };

let data = null;

export default {
  id: 'score',
  tab: { label: 'ผลเรียน', icon: 'chart' },

  card(summary) {
    if (!summary) return '';
    return `<div class="big">${esc(summary.title)}</div>
      ${(summary.lines || []).map(l => `<div class="s">${esc(l)}</div>`).join('')}
      ${summary.alert ? `<div class="s warn">${esc(summary.alert)}</div>` : ''}`;
  },

  page(d) {
    data = d;
    setTimeout(bind, 0);
    return `<div id="grdWrap">${render()}</div>`;
  }
};

function render() {
  const r = data.report;
  if (!r) return '<p class="muted center">ยังไม่มีผลการเรียนที่ประกาศ</p>';
  const terms = data.terms.length > 1 ? `<nav class="tt-days grd-terms">${data.terms.map(t =>
    `<button class="tt-day ${t === r.term ? 'on' : ''}" data-term="${esc(t)}">ภาค ${esc(t)}</button>`).join('')}</nav>` : '';
  const fix = r.n0 + r.nR + r.nMs;

  const fixedN = r.subjects.filter(s => s.fixed).length;
  const subjects = r.subjects.map(s => {
    const pend = pendingOf(s);
    const badge = pend
      ? `<div class="grd-g g-f pend-b"><b>${esc(pend)}</b><span>${s.score !== '' && s.score != null ? esc(s.score) + ' คะแนน' : ''}</span></div>`
      : `<div class="grd-g ${gradeCls(s.grade)}"><b>${esc(s.grade === '' ? '-' : s.grade)}</b><span>${esc(s.score)} คะแนน</span></div>`;
    return `
    <div class="grd-row ${pend ? 'pend' : ''}">
      <div><b>${esc(s.name)}</b>${s.fixed ? ` <span class="chip ch-away fx">${esc(s.fixed)} แล้ว</span>` : ''}
        <div class="muted small">${esc(s.code)} · ${esc(s.type)} · ${esc(s.cr)} นก.${s.time !== '' && s.time != null ? ` · เวลาเรียน ${esc(s.time)}%` : ''}</div>
        ${pend ? `<div class="pend-note"><b>${esc(PENDING[pend][0])}</b> — ${esc(PENDING[pend][1])}</div>` : ''}</div>
      ${badge}
    </div>`;
  }).join('');

  const groups = r.groups.map(g => `
    <div class="grd-bar"><span>${esc(g.name)}</span><div><i style="width:${g.avg == null ? 0 : Math.max(0, Math.min(100, Number(g.avg) / 4 * 100))}%"></i></div><b>${g.avg == null ? '—' : esc(Number(g.avg).toFixed(2))}</b></div>`).join('');

  const acts = r.activities.map(a => `<span class="chip ${a.result === 'ผ' ? 'ch-away' : 'g-f'}">${esc(a.name)} · ${a.result === 'ผ' ? 'ผ่าน' : a.result === 'มผ' ? 'ไม่ผ่าน' : esc(a.result || '-')}</span>`).join(' ');
  const actFail = r.activities.filter(a => a.result === 'มผ').length;

  return `${terms}
    <section class="card grd-head">
      <div class="grd-gpa"><span>GPA</span><b>${esc(r.gpa)}</b><small>ภาคเรียน ${esc(r.term)}</small></div>
      <div class="grd-facts">
        ${r.rankRoom ? `<div><b>${esc(r.rankRoom)}</b><span>/${esc(r.rankRoomN)} ในห้อง</span></div>` : ''}
        ${r.rankGrade ? `<div><b>${esc(r.rankGrade)}</b><span>/${esc(r.rankGradeN)} ในระดับชั้น</span></div>` : ''}
        <div><b>${esc(r.crGet)}</b><span>/${esc(r.crReg)} หน่วยกิต</span></div>
      </div>
    </section>
    ${fix || actFail ? alertBox(`ยังต้องดำเนินการ ${[r.n0 ? `0 จำนวน ${r.n0} วิชา` : '', r.nR ? `ร จำนวน ${r.nR} วิชา` : '', r.nMs ? `มส จำนวน ${r.nMs} วิชา` : '', actFail ? `กิจกรรมไม่ผ่าน ${actFail}` : ''].filter(Boolean).join(' · ')} — ดูรายละเอียดในรายวิชาด้านล่าง`) : ''}
    ${fixedN ? `<div class="alert alert-ok">แก้ผลการเรียนแล้ว ${fixedN} วิชา · เกรดที่แสดงเป็นผลหลังแก้</div>` : ''}
    <div class="section-head"><span class="head">รายวิชา</span><span class="muted small">${r.subjects.length} วิชา</span></div>
    <section class="card grd-list">${subjects}</section>
    ${groups ? `<div class="section-head"><span class="head">เฉลี่ยรายกลุ่มสาระ</span></div><section class="card">${groups}</section>` : ''}
    ${acts ? `<div class="section-head"><span class="head">กิจกรรมพัฒนาผู้เรียน</span></div><section class="card">${acts}</section>` : ''}
    <p class="muted small center">ประกาศผลเมื่อ ${esc(dateTh(r.publishedAt))} · ข้อมูลจากรายงานผลการเรียนของกลุ่มบริหารงานวิชาการ</p>`;
}

function bind() {
  const wrap = document.getElementById('grdWrap');
  if (!wrap) return;
  wrap.querySelectorAll('[data-term]').forEach(b => b.addEventListener('click', async () => {
    if (b.classList.contains('on')) return;
    b.textContent = 'กำลังโหลด…';
    try { data = await call('module', { module: 'score', params: { term: b.dataset.term } }); }
    catch (err) { wrap.insertAdjacentHTML('afterbegin', alertBox(err.message)); return; }
    wrap.innerHTML = render(); bind();
  }));
}
