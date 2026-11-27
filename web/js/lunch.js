// ============================================================
//  lunch.js — หน้า "เมนูอาหารกลางวัน" (#lunch) สำหรับงานโภชนาการ
//  ลงล่วงหน้าได้ 30 วัน (ทุกวัน รวมเสาร์–อาทิตย์) แก้ไขได้จนถึงวันนั้น · เซิร์ฟเวอร์ตรวจสิทธิ์ทุกคำขอ
// ============================================================
import { call } from './api.js';
import { esc, $, setView, loading, alertBox, icon } from './ui.js';
import { shrinkImage, dayLabel } from './picker.js';
import { confirmThen } from './annEditor.js';
import { staffNav, staffLogout } from './staffNav.js';

let data = null, editDate = null, pendingImage = null;

export async function viewLunch() {
  setView(loading());
  data = await call('lunchList');
  editDate = null; pendingImage = null;
  draw();
}

/** การ์ดเมนูวันนี้ (ใช้ทั้งหน้า Home, Dashboard และตัวอย่างในหน้าจัดการ) */
export function lunchCard(m, label = 'เมนูอาหารกลางวันวันนี้') {
  if (!m || !m.items || !m.items.length) return '';
  return `<section class="card lunch-card" aria-label="${esc(label)}">
    ${m.image ? `<div class="lunch-img"><img src="${esc(m.image)}" alt="${esc(m.items.join(', '))}" loading="lazy">${m.ai ? '<span class="ai-tag">ภาพประกอบ</span>' : ''}</div>` : ''}
    <div class="lunch-body">
      <h3>${icon('food')}${esc(label)}</h3>
      <ul class="dishes">${m.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      ${m.note ? `<div class="muted small">${esc(m.note)}</div>` : ''}
    </div>
  </section>`;
}

function draw(msg = '') {
  const L = data.limits;
  const days = data.days.map(d => `
    <button class="day ${d.items.length ? 'has' : ''} ${editDate === d.date ? 'on' : ''}" data-day="${esc(d.date)}">
      ${d.image ? `<img src="${esc(d.image)}" alt="" loading="lazy">` : `<span class="ph">${icon('food')}</span>`}
      <span class="dl">${esc(dayLabel(d.date, data.today))}</span>
      <span class="ds">${d.items.length ? esc(d.items[0]) : 'ยังไม่ลงเมนู'}</span>
    </button>`).join('');

  const ed = editDate ? data.days.find(d => d.date === editDate) : null;
  const editor = ed ? `
    <section class="card form" id="lEditor">
      <h3>เมนูของ ${esc(dayLabel(ed.date, data.today))}</h3>
      <div class="preview">${pendingImage || ed.image ? `<img src="${esc(pendingImage || ed.image)}" alt="ตัวอย่างรูป">` : '<span class="muted small">ยังไม่ได้เลือกรูป (ไม่ใส่รูปก็ได้)</span>'}</div>
      <label class="btn btn-ghost file-btn">${icon('image')}เลือกรูปจากเครื่อง<input id="lFile" type="file" accept="image/*" hidden></label>
      <label class="check"><input id="lAi" type="checkbox" ${ed.ai !== false ? 'checked' : ''}> เป็นภาพจาก AI / ภาพประกอบ (แสดงป้าย "ภาพประกอบ")</label>
      <label for="lItems">รายการอาหาร <span class="muted small">1 บรรทัด = 1 รายการ (ไม่เกิน ${L.ITEMS_MAX})</span></label>
      <textarea id="lItems" rows="4" placeholder="ข้าวกะเพราไก่ไข่ดาว&#10;ต้มจืดเต้าหู้หมูสับ&#10;ส้มเขียวหวาน">${esc(ed.items.join('\n'))}</textarea>
      <label for="lNote">หมายเหตุ</label>
      <input id="lNote" maxlength="${L.NOTE_MAX}" value="${esc(ed.note)}" placeholder="เช่น มีเมนูมังสวิรัติ / มีถั่วลิสง">
      <div id="lMsg"></div>
      <button class="btn btn-gold" id="lSave">บันทึกเมนู</button>
      <div class="row2">
        ${ed.items.length ? `<button class="btn btn-ghost" id="lDel">ลบเมนูนี้</button>` : ''}
        <button class="btn btn-ghost" id="lCancel">ปิด</button>
      </div>
    </section>` : '';

  const todayMenu = data.days.find(d => d.date === data.today);
  setView(`
    ${staffNav('lunch')}
    <h2 class="page-title">${icon('food')}เมนูอาหารกลางวัน</h2>
    ${msg}
    ${lunchCard(todayMenu, 'นักเรียนเห็นวันนี้') || `<p class="muted small center">วันนี้ยังไม่มีเมนู · นักเรียนจะไม่เห็นส่วนนี้</p>`}
    <div class="section-head"><span class="head">ลงล่วงหน้า ${L.DAYS_AHEAD} วัน</span><span class="muted small">แตะวันเพื่อเพิ่ม/แก้ไข</span></div>
    <div class="days">${days}</div>
    ${editor}
    ${staffLogout()}
  `);
  bind();
}

function bind() {
  document.querySelectorAll('[data-day]').forEach(b => b.addEventListener('click', () => {
    editDate = b.dataset.day; pendingImage = null; draw();
    $('#lEditor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  if (!$('#lEditor')) return;
  const keep = () => ({ items: $('#lItems').value, note: $('#lNote').value, ai: $('#lAi').checked });
  $('#lFile').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const k = keep(); pendingImage = await shrinkImage(f); draw();
      $('#lItems').value = k.items; $('#lNote').value = k.note; $('#lAi').checked = k.ai;
    } catch (err) { $('#lMsg').innerHTML = alertBox(err.message); }
  });
  $('#lSave').addEventListener('click', () => {
    const k = keep();
    save('lunchSave', { date: editDate, items: k.items.split('\n'), note: k.note, ai: k.ai, image: pendingImage }, '#lSave', 'บันทึกเมนูแล้ว');
  });
  $('#lDel')?.addEventListener('click', e => confirmThen(e.target, () => save('lunchDelete', { date: editDate }, '#lDel', 'ลบเมนูแล้ว')));
  $('#lCancel').addEventListener('click', () => { editDate = null; pendingImage = null; draw(); });
}

async function save(action, payload, btnSel, okText) {
  const btn = $(btnSel);
  if (btn) { btn.disabled = true; btn.textContent = 'กำลังบันทึก…'; }
  try {
    data = await call(action, payload);
    editDate = null; pendingImage = null;
    draw(alertBox(okText, 'ok'));
    window.scrollTo(0, 0);
  } catch (err) {
    $('#lMsg').innerHTML = alertBox(err.message);
    if (btn) { btn.disabled = false; btn.textContent = 'ลองอีกครั้ง'; }
  }
}
