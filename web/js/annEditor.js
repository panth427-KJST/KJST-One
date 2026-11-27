// ============================================================
//  annEditor.js — ส่วนจัดการประกาศ (ใช้ร่วม: สภานักเรียน + แอดมินโรงเรียน)
//  opts.full = true → มีช่อง กลุ่มผู้รับ + ประกาศด่วน (ประกาศจากโรงเรียน)
// ============================================================
import { esc, $ } from './ui.js';

const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const STATE = { live: ['กำลังแสดง', 'st-live'], scheduled: ['ตั้งเวลาไว้', 'st-sched'], expired: ['หมดอายุ', 'st-exp'], hidden: ['ถูกซ่อน', 'st-hide'] };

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
      <div class="ann-top"><b>${esc(a.title)}</b><span class="st ${cls}">${label}</span></div>
      ${a.body ? `<div class="small">${esc(a.body)}</div>` : ''}
      <div class="muted small">${esc(timeLabel(a.publishAt))} → ${esc(timeLabel(a.expireAt))} ${tags}</div>
      ${readOnly ? '' : `<div class="row2"><button class="mini" data-edit="${esc(a.id)}">แก้ไข</button><button class="mini danger" data-del="${esc(a.id)}">ลบ</button></div>`}
    </div>`;
  }).join('');
}

/** ฟอร์มประกาศ (a = {} คือประกาศใหม่) */
export function annFormHtml(a, limits, full = false) {
  return `
    <section class="card form" id="aEditor">
      <h3>${a.id ? 'แก้ไขประกาศ' : 'ประกาศใหม่'}</h3>
      <label for="aTitle">หัวเรื่อง</label>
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

/** อ่านค่าจากฟอร์ม */
export function readAnnForm(id) {
  return {
    id: id || '', title: $('#aTitle').value, body: $('#aBody').value,
    publishAt: $('#aPub').value, expireAt: $('#aExp').value,
    audience: $('#aAud')?.value || '', level: $('#aUrgent')?.checked ? 'urgent' : 'normal'
  };
}

/** กดครั้งแรกเปลี่ยนเป็น "ยืนยันลบ?" กดซ้ำจึงลบ */
export function confirmThen(btn, fn) {
  if (btn.dataset.armed) return fn();
  const text = btn.textContent;
  btn.dataset.armed = '1'; btn.textContent = 'ยืนยันลบ?'; btn.classList.add('armed');
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = text; btn.classList.remove('armed'); } }, 4000);
}
