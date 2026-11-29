// ============================================================
//  modules/score.js — หน้า "ผลการเรียน" (รายงานผลสิ้นภาคเรียนที่ประกาศแล้ว)
//  เลือกดูภาคเรียนก่อนหน้าได้ · ภาคเรียนปัจจุบันจะขึ้นเองเมื่อประกาศผล
// ============================================================
import { esc, alertBox } from '../ui.js';
import { call } from '../api.js';

const gradeCls = g => g === '' || g == null ? '' : Number(g) >= 3.5 ? 'g-a' : Number(g) >= 2.5 ? 'g-b' : Number(g) >= 1 ? 'g-c' : 'g-f';
const showGrade = s => s.status ? s.status + (s.fixed ? ` → ${s.fixed}` : '') : String(s.grade) + (s.fixed ? ` → ${s.fixed}` : '');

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

  const subjects = r.subjects.map(s => `
    <div class="grd-row">
      <div><b>${esc(s.name)}</b><div class="muted small">${esc(s.code)} · ${esc(s.type)} · ${esc(s.cr)} นก.${s.time !== '' && s.time != null ? ` · เวลาเรียน ${esc(s.time)}%` : ''}</div></div>
      <div class="grd-g ${s.status ? 'g-f' : gradeCls(s.fixed || s.grade)}"><b>${esc(showGrade(s))}</b><span>${esc(s.score)} คะแนน</span></div>
    </div>`).join('');

  const groups = r.groups.map(g => `
    <div class="grd-bar"><span>${esc(g.name)}</span><div><i style="width:${Math.max(0, Math.min(100, Number(g.avg) / 4 * 100))}%"></i></div><b>${esc(Number(g.avg).toFixed(2))}</b></div>`).join('');

  const acts = r.activities.map(a => `<span class="chip ${a.result === 'ผ' ? 'ch-away' : 'ch-sub'}">${esc(a.name)} · ${a.result === 'ผ' ? 'ผ่าน' : esc(a.result || '-')}</span>`).join(' ');

  return `${terms}
    <section class="card grd-head">
      <div class="grd-gpa"><span>GPA</span><b>${esc(r.gpa)}</b><small>ภาคเรียน ${esc(r.term)}</small></div>
      <div class="grd-facts">
        ${r.rankRoom ? `<div><b>${esc(r.rankRoom)}</b><span>/${esc(r.rankRoomN)} ในห้อง</span></div>` : ''}
        ${r.rankGrade ? `<div><b>${esc(r.rankGrade)}</b><span>/${esc(r.rankGradeN)} ในระดับชั้น</span></div>` : ''}
        <div><b>${esc(r.crGet)}</b><span>/${esc(r.crReg)} หน่วยกิต</span></div>
      </div>
    </section>
    ${fix ? alertBox(`มีวิชาที่ต้องดำเนินการ: 0 = ${r.n0} · ร = ${r.nR} · มส = ${r.nMs} — ติดต่อครูประจำวิชา`) : ''}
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
