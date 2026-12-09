// ============================================================
//  annEditor.js — ส่วนจัดการประกาศ (ใช้ร่วม: สภานักเรียน + แอดมินโรงเรียน)
//  opts.full = true → มีช่อง กลุ่มผู้รับ + ประกาศด่วน (ประกาศจากโรงเรียน)
// ============================================================
import { esc, $, icon, alertBox } from './ui.js';
import { shrinkImage } from './picker.js';

// รูปที่เลือกใหม่ (data URL) / สั่งลบรูปเดิม — รีเซ็ตทุกครั้งที่เปิดฟอร์ม
let pendingImage = null, removeImage = false;

const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const STATE = { live: ['กำลังแสดง', 'st-live'], scheduled: ['ตั้งเวลาไว้', 'st-sched'], expired: ['หมดอายุ', 'st-exp'], hidden: ['ถูกซ่อน', 'st-hide'], pending: ['รออนุมัติ', 'st-pend'], rejected: ['ไม่อนุมัติ', 'st-hide'] };

export function timeLabel(t) {
  const m = String(t).match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})/);
  return m ? `${Number(m[3])} ${TH_MON[Number(m[2]) - 1]} ${m[4]} น.` : t;
}
const toInput = t => String(t || '').replace(' ', 'T');
function localInput(addMinutes = 0) {
  const d = new Date(Date.now() + addMinutes * 60000 - new Date().getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
}

/** รายการประกาศ + ปุ่มแก้ไข/ลบ (readOnly = ดูอย่างเดียว) */
export function annListHtml(items, readOnly = false) {
  if (!items.length) return '<p class="muted small">ยังไม่มีประกาศ</p>';
  return items.map(a => {
    const [label, cls] = STATE[a.state] || ['', ''];
    const tags = [a.level === 'urgent' ? '<span class="st st-hide">ด่วน</span>' : '', a.audience ? `<span class="st st-exp">${esc(a.audience)}</span>` : ''].join(' ');
    return `<div class="ann-row">
      ${a.image ? `<img class="ann-thumb" src="${esc(a.image)}" alt="" loading="lazy">` : ''}
      <div class="ann-top"><b>${esc(a.title || '(ประกาศรูปภาพ)')}</b><span class="st ${cls}">${label}</span></div>
      ${a.body ? `<div class="small">${esc(a.body)}</div>` : ''}
      ${a.state === 'rejected' && a.note ? `<div class="rv-note">ครูที่ปรึกษา: ${esc(a.note)}</div>` : ''}
      <div class="muted small">${esc(timeLabel(a.publishAt))} → ${esc(timeLabel(a.expireAt))} ${tags}</div>
      ${readOnly ? '' : `<div class="row2"><button class="mini" data-edit="${esc(a.id)}">แก้ไข</button><button class="mini danger" data-del="${esc(a.id)}">ลบ</button></div>`}
    </div>`;
  }).join('');
}

/** ฟอร์มประกาศ (a = {} คือประกาศใหม่) */
export function annFormHtml(a, limits, full = false) {
  pendingImage = null; removeImage = false;
  return `
    <section class="card form" id="aEditor">
      <h3>${a.id ? 'แก้ไขประกาศ' : 'ประกาศใหม่'}</h3>
      <label>รูปประกาศ <span class="muted small">ไม่บังคับ · โปสเตอร์แนวนอนหรือแนวตั้งก็ได้</span></label>
      <div class="preview" id="aPrev" data-old="${esc(a.image || '')}">${previewHtml(a.image)}</div>
      <div class="row2">
        <label class="btn btn-ghost file-btn">${icon('image')}เลือกรูป<input id="aFile" type="file" accept="image/*" hidden></label>
        <button class="btn btn-ghost" id="aImgDel" type="button" ${a.image ? '' : 'hidden'}>เอารูปออก</button>
      </div>
      <label for="aTitle">หัวเรื่อง <span class="muted small">ไม่บังคับถ้ามีรูป</span></label>
      <input id="aTitle" maxlength="${limits.TITLE_MAX}" value="${esc(a.title || '')}" placeholder="หัวเรื่องสั้น ๆ">
      <label for="aBody">รายละเอียด</label>
      <textarea id="aBody" maxlength="${limits.BODY_MAX}" rows="4">${esc(a.body || '')}</textarea>
      ${full ? `
      <label for="aAud">ส่งถึง <span class="muted small">ว่าง = ทุกคน · เช่น ม.6 หรือ ม.4,ม.5/2</span></label>
      <input id="aAud" maxlength="60" value="${esc(a.audience || '')}" placeholder="ทุกคน">
      <label class="check"><input id="aUrgent" type="checkbox" ${a.level === 'urgent' ? 'checked' : ''}> ประกาศด่วน (ขึ้นบนสุด สีแดง)</label>` : ''}
      <label for="aPub">เริ่มประกาศ</label>
      <input id="aPub" type="datetime-local" value="${esc(toInput(a.publishAt) || localInput())}">
      <label for="aExp">ลบประกาศอัตโนมัติ</label>
      <input id="aExp" type="datetime-local" value="${esc(toInput(a.expireAt) || localInput(24 * 60))}">
      <p class="muted small">แสดงได้นานสุด ${limits.ANN_MAX_DAYS} วัน · หน้าแรกนักเรียนแสดงไม่เกิน ${limits.ANN_SHOW} ประกาศ</p>
      <div id="aMsg"></div>
      <button class="btn btn-gold" id="aSave">บันทึกประกาศ</button>
      <button class="btn btn-ghost" id="aCancel">ปิด</button>
    </section>`;
}

function previewHtml(src) {
  return src ? `<img src="${esc(src)}" alt="ตัวอย่างรูปประกาศ">` : '<span class="muted small">ไม่มีรูป</span>';
}

/** ผูกปุ่มเลือก/เอารูปออกในฟอร์ม (เรียกหลังวาดฟอร์ม) — ไม่วาดฟอร์มใหม่ ข้อความที่พิมพ์จึงไม่หาย */
export function bindAnnImage() {
  const file = $('#aFile'), del = $('#aImgDel'), prev = $('#aPrev');
  if (!file) return;
  file.addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    prev.innerHTML = '<span class="muted small">กำลังย่อรูป…</span>';
    try {
      pendingImage = await shrinkImage(f, 1600, 0.85); removeImage = false;
      prev.innerHTML = previewHtml(pendingImage); del.hidden = false;
    } catch (err) { prev.innerHTML = previewHtml(prev.dataset.old); $('#aMsg').innerHTML = alertBox(err.message); }
    file.value = '';
  });
  del.addEventListener('click', () => {
    pendingImage = null; removeImage = !!prev.dataset.old;
    prev.innerHTML = previewHtml(''); del.hidden = true;
  });
}

/** อ่านค่าจากฟอร์ม */
export function readAnnForm(id) {
  return {
    id: id || '', title: $('#aTitle').value, body: $('#aBody').value,
    publishAt: $('#aPub').value, expireAt: $('#aExp').value,
    audience: $('#aAud')?.value || '', level: $('#aUrgent')?.checked ? 'urgent' : 'normal',
    image: pendingImage, removeImage: removeImage
  };
}

/** กดครั้งแรกเปลี่ยนเป็น "ยืนยันลบ?" กดซ้ำจึงลบ */
export function confirmThen(btn, fn) {
  if (btn.dataset.armed) return fn();
  const text = btn.textContent;
  btn.dataset.armed = '1'; btn.textContent = 'ยืนยันลบ?'; btn.classList.add('armed');
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = text; btn.classList.remove('armed'); } }, 4000);
}
