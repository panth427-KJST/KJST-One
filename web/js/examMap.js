// ============================================================
//  examMap.js — หน้าต่าง "ผังที่นั่งในห้องสอบ" (เปิดจากการ์ดเลขที่นั่งใน การสอบของฉัน)
//  ข้อมูลจาก action getExamSeatMap {date, start} — ได้เฉพาะห้อง/ช่วงที่ตัวเองมีที่นั่ง
//  วางแบบเดียวกับผังของระบบจัดสอบ: หน้าห้องอยู่บน · แถว 1 อยู่ซ้าย · โต๊ะที่ 1 อยู่หน้าสุด
//  แต่ละโต๊ะแสดงแค่ระดับชั้น (สี + สัญลักษณ์) และลำดับที่นั่ง ไม่มีชื่อ/รหัสของคนอื่น
// ============================================================
import { esc } from './ui.js';
import { call } from './api.js';
import { LEVELS, lvTag, dayShort, testBar } from './exam.js';

const pad2 = v => String(v).padStart(2, '0');

/** เปิดหน้าต่างผัง */
export async function openSeatMap(date, start) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-bg';
  wrap.innerHTML = `<div class="modal ex-map" role="dialog" aria-modal="true" aria-labelledby="exMapT">
      <div class="ex-map-h"><h3 id="exMapT">ผังที่นั่งในห้องสอบ</h3>
        <button type="button" class="ex-x dark" data-close aria-label="ปิด">×</button></div>
      <div data-body><p class="muted">กำลังโหลดผังห้องสอบ…</p></div>
    </div>`;
  document.body.appendChild(wrap);
  const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
  const body = wrap.querySelector('[data-body]');
  try {
    const m = await call('getExamSeatMap', { date, start });
    body.innerHTML = mapHtml(m);
    const me = body.querySelector('.ex-desk.me');
    if (me) me.scrollIntoView({ block: 'nearest', inline: 'center' });
  } catch (err) {
    body.innerHTML = `<div class="alert alert-error">${esc(err.message || 'โหลดผังไม่สำเร็จ')}</div>`;
  }
}

function mapHtml(m) {
  const lvStyle = lv => (LEVELS[lv] || { c: '#64748B', s: '' });
  const head = `<div class="ex-map-info">
      <div><b>ห้องสอบที่ ${esc(m.room.no)}</b>${m.room.name ? ' · ' + esc(m.room.name) : ''}${m.room.zone ? ' · ' + esc(m.room.zone) : ''}</div>
      <div class="muted small">${esc(dayShort(m.date))} ${esc(m.start)}–${esc(m.end)} · ${esc(m.code)} ${esc(m.name)}</div>
      <div class="ex-map-me">ที่นั่งของคุณ <b>${esc(m.me.no)}</b> · แถว ${esc(m.me.row)} โต๊ะที่ ${esc(m.me.desk)}</div>
    </div>`;

  const cols = (m.cols || []).map(c => {
    const lv = c.levels && c.levels.length === 1 ? lvStyle(c.levels[0]) : null;
    const desks = (c.desks || []).map(d => {
      if (d.empty) return `<div class="ex-desk empty" aria-label="แถว ${c.n} โต๊ะที่ ${d.d} ว่าง">ว่าง</div>`;
      const st = lvStyle(d.lv), mine = c.n === m.me.row && d.d === m.me.desk;
      return `<div class="ex-desk${mine ? ' me' : ''}" style="--lv:${st.c}" aria-label="แถว ${c.n} โต๊ะที่ ${d.d}${mine ? ' ที่นั่งของคุณ' : ' ' + esc(d.lv)}">
          ${mine ? '<b>คุณ</b>' : `<span class="sy">${esc(st.s)}</span>`}<span class="sq">${esc(pad2(d.seq))}</span></div>`;
    }).join('');
    return `<div class="ex-col"><div class="ex-col-h${c.n === m.me.row ? ' mine' : ''}" ${lv ? `style="--lv:${lv.c}"` : ''}>แถว ${c.n}
        <small>${esc((c.classes || []).join(', '))}</small></div>${desks}</div>`;
  }).join('');

  const legend = (m.levels || []).map(l => lvTag(l)).join('') + '<span class="ex-lg-me">คุณ</span>';
  return `${m.testMode ? testBar('ผังนี้อาจยังไม่ใช่ฉบับจริง') : ''}${head}
    <div class="ex-front">หน้าห้อง · กระดาน / โต๊ะกรรมการกำกับห้องสอบ</div>
    <div class="ex-grid-wrap${m.testMode ? ' wm' : ''}"><div class="ex-grid">${cols}</div></div>
    <div class="ex-legend">${legend}</div>
    <p class="muted small">วางตามผังของงานวัดผล: หันหน้าเข้ากระดาน แถว 1 อยู่ซ้ายสุด · โต๊ะที่ 1 อยู่หน้าสุด · ตัวเลขบนโต๊ะ = ลำดับที่นั่ง (ท้ายเลขที่นั่ง) · ผังแสดงเฉพาะระดับชั้น ไม่แสดงชื่อผู้สอบ</p>
    <button type="button" class="btn btn-gold ex-map-close" data-close>ปิด</button>`;
}
