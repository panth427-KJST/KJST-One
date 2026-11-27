// ============================================================
//  council.js — หน้า "จัดการสภานักเรียน" (#council)
//  เฉพาะผู้มีสิทธิ์ council (server ตรวจสิทธิ์ทุกคำขอ)
//  1) รูปทักทายประจำวัน ตั้งล่วงหน้าได้ 14 วัน  2) ประกาศจากสภานักเรียน
// ============================================================
import { call } from './api.js';
import { esc, $, setView, loading, alertBox, icon } from './ui.js';
import { annListHtml, annFormHtml, readAnnForm, confirmThen } from './annEditor.js';

const TH_DAY = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

let data = null;          // ผลจาก councilList
let editDate = null;      // วันที่กำลังแก้รูป
let editAnn = null;       // ประกาศที่กำลังแก้ ({} = ใหม่)
let pendingImage = null;  // รูปที่ย่อแล้ว (data URL)

function dayLabel(ymd, i) {
  const d = new Date(ymd + 'T00:00:00');
  const base = `${TH_DAY[d.getDay()]} ${d.getDate()} ${TH_MON[d.getMonth()]}`;
  return i === 0 ? `วันนี้ · ${base}` : i === 1 ? `พรุ่งนี้ · ${base}` : base;
}
/** ย่อรูปในเครื่องก่อนส่ง: กว้าง/สูงไม่เกิน 900 px, JPEG คุณภาพ 0.82 */
function shrinkImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 900 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => reject(new Error('เปิดไฟล์รูปนี้ไม่ได้'));
    img.src = URL.createObjectURL(file);
  });
}

export async function viewCouncil() {
  setView(loading());
  data = await call('councilList');
  editDate = null; editAnn = null; pendingImage = null;
  draw();
}

function draw(msg = '') {
  const L = data.limits;
  const cur = data.current;
  const days = data.days.map((d, i) => `
    <button class="day ${d.image ? 'has' : ''} ${editDate === d.date ? 'on' : ''}" data-day="${esc(d.date)}">
      ${d.image ? `<img src="${esc(d.image)}" alt="" loading="lazy">` : `<span class="ph">${icon('calendar')}</span>`}
      <span class="dl">${esc(dayLabel(d.date, i))}</span>
      <span class="ds">${d.image ? esc(d.message || 'มีรูปแล้ว') : 'ใช้รูปเดิม'}</span>
    </button>`).join('');

  const ed = editDate ? data.days.find(d => d.date === editDate) : null;
  const editor = ed ? `
    <section class="card form" id="gEditor">
      <h3>รูปของ ${esc(dayLabel(ed.date, data.days.indexOf(ed)))}</h3>
      <div class="preview">${pendingImage || ed.image ? `<img src="${esc(pendingImage || ed.image)}" alt="ตัวอย่างรูป">` : '<span class="muted small">ยังไม่ได้เลือกรูป</span>'}</div>
      <label class="btn btn-ghost file-btn">${icon('image')}เลือกรูปจากเครื่อง<input id="gFile" type="file" accept="image/*" hidden></label>
      <label for="gMsg">ข้อความทักทาย <span class="muted small" id="gCount"></span></label>
      <textarea id="gMsg" maxlength="${L.MSG_MAX}" rows="2" placeholder="เช่น อีก 19 วันสอบกลางภาค สู้ ๆ ทุกคน!">${esc(ed.message)}</textarea>
      <div id="gMsgBox"></div>
      <button class="btn btn-gold" id="gSave">บันทึกรูป</button>
      <div class="row2">
        ${ed.image ? `<button class="btn btn-ghost" id="gDel">ลบรูปของวันนี้</button>` : ''}
        <button class="btn btn-ghost" id="gCancel">ปิด</button>
      </div>
    </section>` : '';

  const anns = annListHtml(data.announcements);
  const af = editAnn ? annFormHtml(editAnn, L) : '';

  setView(`
    <h2 class="page-title">${icon('megaphone')}จัดการสภานักเรียน</h2>
    ${msg}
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
  `);
  bind();
}

function bind() {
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
    $('#gSave').addEventListener('click', () => save('greetingSave', { date: editDate, message: $('#gMsg').value, image: pendingImage }, '#gSave', '#gMsgBox', 'บันทึกรูปแล้ว'));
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
    $('#aSave').addEventListener('click', () => save('announceSave', readAnnForm(editAnn.id), '#aSave', '#aMsg', 'บันทึกประกาศแล้ว'));
    $('#aCancel').addEventListener('click', () => { editAnn = null; draw(); });
  }
}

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
