// ============================================================
//  council.js — หน้า "จัดการสภานักเรียน" (#council)
//  เฉพาะผู้มีสิทธิ์ council (server ตรวจสิทธิ์ทุกคำขอ)
//  1) รูปทักทายประจำวัน ตั้งล่วงหน้าได้ 14 วัน  2) ประกาศจากสภานักเรียน
// ============================================================
import { call } from './api.js';
import { esc, $, setView, loading, alertBox, icon } from './ui.js';

const TH_DAY = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const STATE = { live: ['กำลังแสดง', 'st-live'], scheduled: ['ตั้งเวลาไว้', 'st-sched'], expired: ['หมดอายุ', 'st-exp'], hidden: ['ถูกซ่อน', 'st-hide'] };

let data = null;          // ผลจาก councilList
let editDate = null;      // วันที่กำลังแก้รูป
let editAnn = null;       // ประกาศที่กำลังแก้ ({} = ใหม่)
let pendingImage = null;  // รูปที่ย่อแล้ว (data URL)

function dayLabel(ymd, i) {
  const d = new Date(ymd + 'T00:00:00');
  const base = `${TH_DAY[d.getDay()]} ${d.getDate()} ${TH_MON[d.getMonth()]}`;
  return i === 0 ? `วันนี้ · ${base}` : i === 1 ? `พรุ่งนี้ · ${base}` : base;
}
function timeLabel(t) {
  const m = String(t).match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})/);
  return m ? `${Number(m[3])} ${TH_MON[Number(m[2]) - 1]} ${m[4]} น.` : t;
}
const toInput = t => String(t || '').replace(' ', 'T');
function localInput(addMinutes = 0) {
  const d = new Date(Date.now() + addMinutes * 60000 - new Date().getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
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

  const anns = data.announcements.map(a => {
    const [label, cls] = STATE[a.state] || ['', ''];
    return `<div class="ann-row">
      <div class="ann-top"><b>${esc(a.title)}</b><span class="st ${cls}">${label}</span></div>
      ${a.body ? `<div class="small">${esc(a.body)}</div>` : ''}
      <div class="muted small">${esc(timeLabel(a.publishAt))} → ${esc(timeLabel(a.expireAt))}</div>
      <div class="row2"><button class="mini" data-edit="${esc(a.id)}">แก้ไข</button><button class="mini danger" data-del="${esc(a.id)}">ลบ</button></div>
    </div>`;
  }).join('');

  const af = editAnn ? `
    <section class="card form" id="aEditor">
      <h3>${editAnn.id ? 'แก้ไขประกาศ' : 'ประกาศใหม่'}</h3>
      <label for="aTitle">หัวเรื่อง</label>
      <input id="aTitle" maxlength="${L.TITLE_MAX}" value="${esc(editAnn.title || '')}" placeholder="เช่น ประชุมสภานักเรียน">
      <label for="aBody">รายละเอียด</label>
      <textarea id="aBody" maxlength="${L.BODY_MAX}" rows="4">${esc(editAnn.body || '')}</textarea>
      <label for="aPub">เริ่มประกาศ</label>
      <input id="aPub" type="datetime-local" value="${esc(toInput(editAnn.publishAt) || localInput())}">
      <label for="aExp">ลบประกาศอัตโนมัติ</label>
      <input id="aExp" type="datetime-local" value="${esc(toInput(editAnn.expireAt) || localInput(24 * 60))}">
      <p class="muted small">แสดงได้นานสุด ${L.ANN_MAX_DAYS} วัน · หน้าแรกนักเรียนแสดงไม่เกิน ${L.ANN_SHOW} ประกาศ</p>
      <div id="aMsg"></div>
      <button class="btn btn-gold" id="aSave">บันทึกประกาศ</button>
      <button class="btn btn-ghost" id="aCancel">ปิด</button>
    </section>` : '';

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
    <section class="card">${anns || '<p class="muted small">ยังไม่มีประกาศ</p>'}</section>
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
    $('#aSave').addEventListener('click', () => save('announceSave', {
      id: editAnn.id || '', title: $('#aTitle').value, body: $('#aBody').value,
      publishAt: $('#aPub').value, expireAt: $('#aExp').value
    }, '#aSave', '#aMsg', 'บันทึกประกาศแล้ว'));
    $('#aCancel').addEventListener('click', () => { editAnn = null; draw(); });
  }
}

/** กดครั้งแรกเปลี่ยนเป็น "ยืนยันลบ?" กดซ้ำจึงลบ (ไม่ใช้ confirm() ของเบราว์เซอร์) */
function confirmThen(btn, fn) {
  if (btn.dataset.armed) return fn();
  btn.dataset.armed = '1'; btn.textContent = 'ยืนยันลบ?'; btn.classList.add('armed');
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = 'ลบ'; btn.classList.remove('armed'); } }, 4000);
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
