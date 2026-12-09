// ============================================================
//  council.js — หน้า "จัดการสภานักเรียน" (#council)
//  ผู้ใช้: นักเรียน role council (งานที่บันทึก "รออนุมัติ") และ ครูที่ปรึกษาสภานักเรียน
//  (บุคลากร role council / admin — บันทึกแล้วแสดงทันที + อนุมัติงานของนักเรียน)
//  server ตรวจสิทธิ์ทุกคำขอ
//  1) รูปทักทายประจำวัน ตั้งล่วงหน้าได้ 14 วัน  2) ประกาศจากสภานักเรียน  3) คำขอรีเซ็ตรหัสผ่าน
// ============================================================
import { call } from './api.js';
import { esc, $, setView, loading, alertBox, icon } from './ui.js';
import { shrinkImage, dayLabel } from './picker.js';
import { loadResets, resetSectionHtml, bindResets } from './resetPanel.js';
import { annListHtml, annFormHtml, readAnnForm, bindAnnImage, confirmThen } from './annEditor.js';
import { reviewHtml, bindReview } from './councilReview.js';
import { staffNav, staffLogout } from './staffNav.js';

const ST_CHIP = { pending: '<span class="st st-pend">รออนุมัติ</span>', rejected: '<span class="st st-hide">ไม่อนุมัติ</span>' };

let data = null;          // ผลจาก councilList
let editDate = null;      // วันที่กำลังแก้รูป
let editAnn = null;       // ประกาศที่กำลังแก้ ({} = ใหม่)
let pendingImage = null;  // รูปที่ย่อแล้ว (data URL)

export async function viewCouncil() {
  setView(loading());
  [data] = await Promise.all([call('councilList'), loadResets()]);
  editDate = null; editAnn = null; pendingImage = null;
  draw();
}

function draw(msg = '') {
  const L = data.limits, me = data.me || {};
  const cur = data.current;
  const days = data.days.map(d => `
    <button class="day ${d.image ? 'has' : ''} ${editDate === d.date ? 'on' : ''}" data-day="${esc(d.date)}">
      ${d.image ? `<img src="${esc(d.image)}" alt="" loading="lazy">` : `<span class="ph">${icon('calendar')}</span>`}
      <span class="dl">${esc(dayLabel(d.date, data.today))}</span>
      ${ST_CHIP[d.status] || `<span class="ds">${d.image ? esc(d.message || 'มีรูปแล้ว') : 'ใช้รูปเดิม'}</span>`}
    </button>`).join('');

  const ed = editDate ? data.days.find(d => d.date === editDate) : null;
  const editor = ed ? `
    <section class="card form" id="gEditor">
      <h3>รูปของ ${esc(dayLabel(ed.date, data.today))} ${ST_CHIP[ed.status] || ''}</h3>
      ${ed.status === 'rejected' && ed.note ? `<div class="rv-note">ครูที่ปรึกษา: ${esc(ed.note)}</div>` : ''}
      <div class="preview">${pendingImage || ed.image ? `<img src="${esc(pendingImage || ed.image)}" alt="ตัวอย่างรูป">` : '<span class="muted small">ยังไม่ได้เลือกรูป</span>'}</div>
      <label class="btn btn-ghost file-btn">${icon('image')}เลือกรูปจากเครื่อง<input id="gFile" type="file" accept="image/*" hidden></label>
      <label for="gMsg">ข้อความทักทาย <span class="muted small" id="gCount"></span></label>
      <textarea id="gMsg" maxlength="${L.MSG_MAX}" rows="2" placeholder="เช่น อีก 19 วันสอบกลางภาค สู้ ๆ ทุกคน!">${esc(ed.message)}</textarea>
      <div id="gMsgBox"></div>
      <button class="btn btn-gold" id="gSave">${me.canReview ? 'บันทึกรูป' : 'ส่งให้ครูอนุมัติ'}</button>
      <div class="row2">
        ${ed.image ? `<button class="btn btn-ghost" id="gDel">ลบรูปของวันนี้</button>` : ''}
        <button class="btn btn-ghost" id="gCancel">ปิด</button>
      </div>
    </section>` : '';

  const anns = annListHtml(data.announcements);
  const af = editAnn ? annFormHtml(editAnn, L) : '';

  setView(`
    ${me.teacher ? staffNav('council') : ''}
    <h2 class="page-title">${icon('megaphone')}จัดการสภานักเรียน</h2>
    ${msg}
    ${me.canReview ? reviewHtml(data) : `<p class="rv-info">${icon('key')}รูปทักทายและประกาศที่บันทึก จะแสดงต่อนักเรียนหลัง<b>ครูที่ปรึกษาสภานักเรียนอนุมัติ</b>แล้ว</p>`}
    <section class="hero ${cur && cur.image ? 'hero-img' : ''}">
      ${cur && cur.image ? `<img class="poster" src="${esc(cur.image)}" alt="">` : `<div class="photo" aria-hidden="true">${icon('user')}</div>`}
      <div><span class="pill">นักเรียนเห็นวันนี้</span><div class="msg">${esc(cur ? cur.text || '(ไม่มีข้อความ)' : 'ยังไม่มีรูปทักทาย')}</div>${cur && cur.date && cur.date !== data.today ? `<div class="by">ใช้รูปเดิมของวันที่ ${esc(cur.date)}</div>` : ''}</div>
    </section>
    <div class="section-head"><span class="head">รูปทักทาย ${L.GREET_DAYS_AHEAD} วันข้างหน้า</span><span class="muted small">แตะวันเพื่อเพิ่ม/เปลี่ยน</span></div>
    <div class="days">${days}</div>
    ${editor}
    <div class="section-head"><span class="head">ประกาศจากสภานักเรียน</span><button class="mini" id="aNew">+ ประกาศใหม่</button></div>
    ${af}
    <section class="card">${anns}</section>
    ${resetSectionHtml()}
    ${me.teacher ? staffLogout() : ''}
  `);
  bind();
}

function bind() {
  if (data.me && data.me.canReview) bindReview((d, m) => { data = d; draw(m); window.scrollTo(0, 0); });
  bindResets(m => { draw(); $('#rsMsg').innerHTML = m; $('#rsBox').scrollIntoView({ block: 'center' }); });
  document.querySelectorAll('[data-day]').forEach(b => b.addEventListener('click', () => {
    editDate = b.dataset.day; pendingImage = null; draw();
    $('#gEditor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  const msg = $('#gMsg');
  if (msg) {
    const upd = () => { $('#gCount').textContent = `${msg.value.length}/${data.limits.MSG_MAX}`; };
    msg.addEventListener('input', upd); upd();
    $('#gFile').addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      try { pendingImage = await shrinkImage(f); const keep = msg.value; draw(); $('#gMsg').value = keep; }
      catch (err) { $('#gMsgBox').innerHTML = alertBox(err.message); }
    });
    $('#gSave').addEventListener('click', () => save('greetingSave', { date: editDate, message: $('#gMsg').value, image: pendingImage }, '#gSave', '#gMsgBox', okText('บันทึกรูปแล้ว')));
    $('#gDel')?.addEventListener('click', e => confirmThen(e.target, () => save('greetingDelete', { date: editDate }, '#gDel', '#gMsgBox', 'ลบรูปแล้ว')));
    $('#gCancel').addEventListener('click', () => { editDate = null; pendingImage = null; draw(); });
  }
  $('#aNew').addEventListener('click', () => { editAnn = {}; draw(); $('#aTitle').focus(); });
  document.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => {
    editAnn = data.announcements.find(a => a.id === b.dataset.edit); draw(); $('#aTitle').focus();
  }));
  document.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', e =>
    confirmThen(e.target, () => save('announceDelete', { id: b.dataset.del }, null, null, 'ลบประกาศแล้ว'))));
  if ($('#aSave')) {
    bindAnnImage();
    if (!data.me.canReview) $('#aSave').textContent = 'ส่งให้ครูอนุมัติ';
    $('#aSave').addEventListener('click', () => save('announceSave', readAnnForm(editAnn.id), '#aSave', '#aMsg', okText('บันทึกประกาศแล้ว')));
    $('#aCancel').addEventListener('click', () => { editAnn = null; draw(); });
  }
}

/** นักเรียน: แจ้งว่าส่งให้ครูอนุมัติแล้ว */
const okText = t => (data.me && data.me.canReview ? t : 'ส่งให้ครูที่ปรึกษาอนุมัติแล้ว — จะแสดงต่อนักเรียนหลังครูอนุมัติ');

async function save(action, payload, btnSel, msgSel, okText) {
  const btn = btnSel ? $(btnSel) : null;
  if (btn) { btn.disabled = true; btn.textContent = 'กำลังบันทึก…'; }
  try {
    data = await call(action, payload);
    editDate = null; editAnn = null; pendingImage = null;
    draw(alertBox(okText, 'ok'));
    window.scrollTo(0, 0);
  } catch (err) {
    if (msgSel && $(msgSel)) $(msgSel).innerHTML = alertBox(err.message);
    else draw(alertBox(err.message));
    if (btn) { btn.disabled = false; btn.textContent = 'ลองอีกครั้ง'; }
  }
}
