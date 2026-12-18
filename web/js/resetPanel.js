// ============================================================
//  resetPanel.js — ส่วน "คำขอรีเซ็ตรหัสผ่าน" (ใช้ร่วม: หน้าสภานักเรียน + หน้าแอดมิน)
//  ผู้ดำเนินการต้องให้นักเรียนมาแสดงตัวพร้อมบัตรนักเรียนก่อนกดยืนยัน (เซิร์ฟเวอร์ตรวจสิทธิ์ทุกคำขอ)
//  { bulk: true } (หน้าแอดมิน) → ติ๊กเลือกหลายคำขอ แล้วรีเซ็ต/ไม่อนุมัติพร้อมกัน (ตัวช่วยอยู่ใน resetBulk.js)
// ============================================================
import { call } from './api.js';
import { esc, $, alertBox, icon } from './ui.js';
import { timeLabel } from './annEditor.js';
import { bulkBarHtml, bulkCheckHtml, bindBulk, setBulkList } from './resetBulk.js';

let list = { pending: [], recent: [] };

export async function loadResets() {
  try { list = await call('resetList'); } catch { list = { pending: [], recent: [], error: true }; }
  setBulkList(list);
  return list;
}

/** HTML ของส่วนคำขอ (วางในหน้า แล้วเรียก bindResets หลังวาด) */
export function resetSectionHtml(opt = {}) {
  const p = list.pending;
  const rows = p.map(r => `
    <div class="rs-row">
      ${opt.bulk ? bulkCheckHtml(r) : ''}
      <div class="rs-main"><b>${esc(r.name)}</b>
        <div class="muted small">${esc([r.classRoom, r.number ? 'เลขที่ ' + r.number : '', 'รหัส ' + r.studentId].filter(Boolean).join(' · '))}</div>
        <div class="muted small">ขอเมื่อ ${esc(timeLabel(r.requestedAt))}</div></div>
      <div class="rs-act"><button class="mini" data-rs="${esc(r.id)}">รีเซ็ต</button><button class="mini danger" data-rj="${esc(r.id)}">ไม่อนุมัติ</button></div>
    </div>`).join('');
  const recent = list.recent.slice(0, 5).map(r => `
    <div class="muted small">${esc(r.name)} · ${r.status === 'done' ? 'รีเซ็ตแล้ว' : 'ไม่อนุมัติ'} โดย${esc(r.handledBy)} · ${esc(timeLabel(r.handledAt))}</div>`).join('');
  return `
    <div class="section-head"><span class="head">คำขอรีเซ็ตรหัสผ่าน ${p.length ? `<span class="count">${p.length}</span>` : ''}</span></div>
    <section class="card" id="rsBox">
      <div id="rsMsg"></div>
      ${opt.bulk && !list.error && p.length > 1 ? bulkBarHtml() : ''}
      ${list.error ? alertBox('โหลดคำขอไม่สำเร็จ') : rows || '<p class="muted small">ไม่มีคำขอที่รออยู่</p>'}
      ${recent ? `<div class="rs-recent">${recent}</div>` : ''}
    </section>`;
}

/** ผูกปุ่ม · onChange() เรียกเมื่อรายการเปลี่ยน (ให้หน้าวาดใหม่) */
export function bindResets(onChange, opt = {}) {
  if (opt.bulk) bindBulk(next => { list = next; }, onChange);
  document.querySelectorAll('[data-rs]').forEach(b => b.addEventListener('click', () => openConfirm(list.pending.find(r => r.id === b.dataset.rs), onChange)));
  document.querySelectorAll('[data-rj]').forEach(b => b.addEventListener('click', async () => {
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'ยืนยันไม่อนุมัติ?'; b.classList.add('armed'); return; }
    await act('resetReject', b.dataset.rj, 'ไม่อนุมัติคำขอแล้ว', onChange);
  }));
}

async function act(action, id, okText, onChange) {
  try {
    list = await call(action, { id });
    setBulkList(list);
    onChange(alertBox(okText, 'ok'));
  } catch (err) {
    onChange(alertBox(err.message));
  }
}

/** หน้าต่างยืนยัน: คำเตือนให้ตรวจตัวตนต่อหน้า + ติ๊กยืนยันก่อนกด */
function openConfirm(r, onChange) {
  if (!r) return;
  const wrap = document.createElement('div');
  wrap.className = 'modal-bg';
  wrap.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="rsTitle">
      <h3 id="rsTitle">${icon('key')} ยืนยันรีเซ็ตรหัสผ่าน</h3>
      <div class="rs-who"><b>${esc(r.name)}</b><span>${esc([r.classRoom, r.number ? 'เลขที่ ' + r.number : '', 'รหัส ' + r.studentId].filter(Boolean).join(' · '))}</span></div>
      <div class="alert alert-warn">
        <b>ต้องยืนยันตัวตนต่อหน้าเท่านั้น</b><br>
        ให้นักเรียนมาแสดงตัวด้วยตนเองพร้อม<b>บัตรนักเรียน</b> ตรวจชื่อ ห้อง และรูปให้ตรงกับข้อมูลด้านบน
        ห้ามรีเซ็ตแทนเพื่อน หรือรีเซ็ตตามคำขอทางแชท
      </div>
      <p class="small">หลังรีเซ็ต นักเรียนเข้าด้วย<b>เลขประจำตัวประชาชน + วันเกิด 8 หลัก (พ.ศ.)</b> แล้วระบบจะให้ตั้งรหัสใหม่ทันที · การรีเซ็ตถูกบันทึกในระบบ</p>
      <label class="check"><input type="checkbox" id="rsOk"> ฉันตรวจบัตรนักเรียนต่อหน้าแล้ว ตรงกับข้อมูล</label>
      <div class="row2">
        <button class="btn btn-ghost" id="rsCancel">ยกเลิก</button>
        <button class="btn btn-gold" id="rsGo" disabled>ยืนยันรีเซ็ต</button>
      </div>
    </div>`;
  document.body.appendChild(wrap);
  const close = () => wrap.remove();
  wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
  $('#rsCancel').addEventListener('click', close);
  $('#rsOk').addEventListener('change', e => { $('#rsGo').disabled = !e.target.checked; });
  $('#rsGo').addEventListener('click', async () => {
    $('#rsGo').disabled = true; $('#rsGo').textContent = 'กำลังรีเซ็ต…';
    await act('resetDo', r.id, `รีเซ็ตรหัสผ่านของ ${r.name} แล้ว · ให้นักเรียนเข้าด้วยวันเกิด 8 หลัก`, onChange);
    close();
  });
}
