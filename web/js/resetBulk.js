// ============================================================
//  resetBulk.js — เลือกคำขอรีเซ็ตรหัสผ่านหลายรายการ (หน้าแอดมินเท่านั้น)
//  เซิร์ฟเวอร์ตรวจ role admin อีกชั้น (resetDoMany / resetRejectMany) · ครั้งละไม่เกิน 50 คำขอ
// ============================================================
import { call } from './api.js';
import { esc, $, alertBox, icon } from './ui.js';

const MAX = 50;
let pending = [];
const picked = new Set();

/** อัปเดตรายการล่าสุด (ตัดรายการที่เลือกไว้แต่จัดการไปแล้วออก) */
export function setBulkList(list) {
  pending = (list && list.pending) || [];
  const ids = new Set(pending.map(r => r.id));
  [...picked].forEach(id => { if (!ids.has(id)) picked.delete(id); });
}

export function bulkCheckHtml(r) {
  return `<label class="rs-pick"><input type="checkbox" data-pick="${esc(r.id)}" ${picked.has(r.id) ? 'checked' : ''} aria-label="เลือก ${esc(r.name)}"></label>`;
}

export function bulkBarHtml() {
  return `
    <div class="rs-bulk">
      <label class="rs-all"><input type="checkbox" id="rsAll"> เลือกทั้งหมด</label>
      <span class="muted small" id="rsCount"></span>
      <span class="rs-bulk-act">
        <button class="mini ok" id="rsDoMany" disabled>รีเซ็ตที่เลือก</button>
        <button class="mini danger" id="rsRjMany" disabled>ไม่อนุมัติที่เลือก</button>
      </span>
    </div>`;
}

/** ผูกช่องเลือก/ปุ่มกลุ่ม · setList(list) เก็บรายการใหม่ในแผง · onChange(msg) ให้หน้าวาดใหม่ */
export function bindBulk(setList, onChange) {
  const boxes = [...document.querySelectorAll('[data-pick]')];
  const all = $('#rsAll');
  const sync = () => {
    const n = picked.size;
    if (all) { all.checked = n > 0 && n === boxes.length; all.indeterminate = n > 0 && n < boxes.length; }
    if ($('#rsCount')) $('#rsCount').textContent = n ? `เลือก ${n} คน` : '';
    if ($('#rsDoMany')) { $('#rsDoMany').disabled = !n; $('#rsDoMany').textContent = n ? `รีเซ็ตที่เลือก (${n})` : 'รีเซ็ตที่เลือก'; }
    const rj = $('#rsRjMany');
    if (rj) { rj.disabled = !n; delete rj.dataset.armed; rj.classList.remove('armed'); rj.textContent = n ? `ไม่อนุมัติที่เลือก (${n})` : 'ไม่อนุมัติที่เลือก'; }
  };
  boxes.forEach(b => b.addEventListener('change', () => {
    if (b.checked) picked.add(b.dataset.pick); else picked.delete(b.dataset.pick);
    sync();
  }));
  if (all) all.addEventListener('change', () => {
    boxes.forEach(b => { b.checked = all.checked; if (all.checked) picked.add(b.dataset.pick); else picked.delete(b.dataset.pick); });
    sync();
  });
  sync();

  const run = async (action, okText) => {
    const ids = [...picked];
    if (ids.length > MAX) return onChange(alertBox(`เลือกได้ครั้งละไม่เกิน ${MAX} คน`));
    try {
      const res = await call(action, { ids });
      picked.clear();
      setBulkList(res); setList(res);
      onChange(alertBox(okText(res.done) + (res.skipped ? ` · ข้าม ${res.skipped} รายการ (มีคนจัดการไปแล้ว หรือเป็นคำขอของตัวเอง)` : ''), res.done ? 'ok' : 'warn'));
    } catch (err) { onChange(alertBox(err.message)); }
  };

  $('#rsDoMany')?.addEventListener('click', () => openBulkConfirm(() =>
    run('resetDoMany', n => `รีเซ็ตรหัสผ่านแล้ว ${n} คน · ให้นักเรียนเข้าด้วยวันเกิด 8 หลัก`)));
  $('#rsRjMany')?.addEventListener('click', e => {
    const b = e.currentTarget;
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = `ยืนยันไม่อนุมัติ ${picked.size} คน?`; b.classList.add('armed'); return; }
    b.disabled = true;
    run('resetRejectMany', n => `ไม่อนุมัติคำขอแล้ว ${n} รายการ`);
  });
}

/** หน้าต่างยืนยัน: แสดงรายชื่อที่เลือกทั้งหมด + ติ๊กยืนยันตรวจบัตรต่อหน้า */
function openBulkConfirm(go) {
  const sel = pending.filter(r => picked.has(r.id));
  if (!sel.length) return;
  const wrap = document.createElement('div');
  wrap.className = 'modal-bg';
  wrap.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="rsmTitle">
      <h3 id="rsmTitle">${icon('key')} ยืนยันรีเซ็ตรหัสผ่าน ${sel.length} คน</h3>
      <div class="rs-who rs-many">${sel.map(r => `<div><b>${esc(r.name)}</b>
        <span>${esc([r.classRoom, r.number ? 'เลขที่ ' + r.number : '', 'รหัส ' + r.studentId].filter(Boolean).join(' · '))}</span></div>`).join('')}</div>
      <div class="alert alert-warn">
        <b>ต้องยืนยันตัวตนต่อหน้าทุกคน</b><br>
        ตรวจ<b>บัตรนักเรียน</b>ของนักเรียนทุกคนในรายชื่อด้านบน ชื่อ ห้อง และรูปต้องตรงกัน
        ห้ามรีเซ็ตแทนเพื่อน หรือรีเซ็ตตามคำขอทางแชท
      </div>
      <p class="small">หลังรีเซ็ต นักเรียนเข้าด้วย<b>เลขประจำตัวประชาชน + วันเกิด 8 หลัก (พ.ศ.)</b> แล้วระบบจะให้ตั้งรหัสใหม่ทันที · การรีเซ็ตถูกบันทึกในระบบทีละคน</p>
      <label class="check"><input type="checkbox" id="rsmOk"> ฉันตรวจบัตรนักเรียนต่อหน้าครบทั้ง ${sel.length} คนแล้ว</label>
      <div class="row2">
        <button class="btn btn-ghost" id="rsmCancel">ยกเลิก</button>
        <button class="btn btn-gold" id="rsmGo" disabled>ยืนยันรีเซ็ต ${sel.length} คน</button>
      </div>
    </div>`;
  document.body.appendChild(wrap);
  const close = () => wrap.remove();
  wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
  $('#rsmCancel').addEventListener('click', close);
  $('#rsmOk').addEventListener('change', e => { $('#rsmGo').disabled = !e.target.checked; });
  $('#rsmGo').addEventListener('click', async () => {
    $('#rsmGo').disabled = true; $('#rsmGo').textContent = 'กำลังรีเซ็ต…';
    await go();
    close();
  });
}
