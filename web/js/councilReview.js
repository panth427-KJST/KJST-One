// ============================================================
//  councilReview.js — กล่อง "รออนุมัติ" ของครูที่ปรึกษาสภานักเรียน (ใช้ในหน้า #council)
//  งานที่นักเรียน (สภา) บันทึก = pending → ครูกด อนุมัติ (แสดงทันที) / ไม่อนุมัติ (ใส่เหตุผล)
//  สิทธิ์จริงตรวจที่เซิร์ฟเวอร์ (councilReview_)
// ============================================================
import { call } from './api.js';
import { esc, $, alertBox } from './ui.js';
import { dayLabel } from './picker.js';
import { timeLabel } from './annEditor.js';

/** รายการรออนุมัติทั้งหมด (รูปทักทาย + ประกาศ) */
function pendingItems(data) {
  const g = data.days.filter(d => d.status === 'pending').map(d => ({
    kind: 'greeting', key: d.date, image: d.image, head: 'รูปทักทาย · ' + dayLabel(d.date, data.today), text: d.message, by: d.by
  }));
  const a = data.announcements.filter(x => x.state === 'pending').map(x => ({
    kind: 'announce', key: x.id, image: x.image, head: 'ประกาศ · ' + (x.title || '(ประกาศรูปภาพ)'), text: x.body,
    by: timeLabel(x.publishAt) + ' → ' + timeLabel(x.expireAt)
  }));
  return g.concat(a);
}

export function reviewHtml(data) {
  const items = pendingItems(data);
  if (!items.length) return `<section class="card review-box ok"><b>ไม่มีงานรออนุมัติ</b><div class="muted small">งานที่สภานักเรียนส่งมาจะขึ้นที่นี่ — แสดงต่อนักเรียนหลังครูกดอนุมัติ</div></section>`;
  return `<section class="card review-box" id="rvBox">
    <div class="rv-head"><b>รออนุมัติ ${items.length} รายการ</b><span class="muted small">ตรวจก่อนแสดงต่อนักเรียนทั้งโรงเรียน</span></div>
    <div id="rvMsg"></div>
    ${items.map(it => `
      <div class="rv-item" data-kind="${esc(it.kind)}" data-key="${esc(it.key)}">
        ${it.image ? `<img class="rv-img" src="${esc(it.image)}" alt="" loading="lazy">` : ''}
        <div class="rv-body">
          <b>${esc(it.head)}</b>
          ${it.text ? `<div class="small">${esc(it.text)}</div>` : ''}
          ${it.by ? `<div class="muted small">${esc(it.by)}</div>` : ''}
          <div class="row2 rv-act">
            <button class="mini ok" data-rv="approve">อนุมัติ</button>
            <button class="mini danger" data-rv="reject">ไม่อนุมัติ</button>
          </div>
          <div class="rv-reject" hidden>
            <input maxlength="120" placeholder="เหตุผล / สิ่งที่ต้องแก้ (นักเรียนจะเห็น)">
            <div class="row2"><button class="mini danger" data-rv="reject-ok">ยืนยันไม่อนุมัติ</button><button class="mini" data-rv="reject-cancel">ยกเลิก</button></div>
          </div>
        </div>
      </div>`).join('')}
  </section>`;
}

/** onDone(newData, msgHtml) — ให้หน้า council วาดใหม่ */
export function bindReview(onDone) {
  document.querySelectorAll('.rv-item').forEach(row => {
    const kind = row.dataset.kind, key = row.dataset.key, rej = row.querySelector('.rv-reject');
    const send = async (decision, note, btn) => {
      row.querySelectorAll('button').forEach(b => { b.disabled = true; });
      btn.textContent = 'กำลังบันทึก…';
      try {
        const data = await call('councilReview', { kind, key, decision, note });
        onDone(data, alertBox(decision === 'approve' ? 'อนุมัติแล้ว — นักเรียนเห็นตามเวลาที่ตั้งไว้' : 'ไม่อนุมัติ — แจ้งเหตุผลให้สภานักเรียนแล้ว', 'ok'));
      } catch (err) {
        $('#rvMsg').innerHTML = alertBox(err.message);
        row.querySelectorAll('button').forEach(b => { b.disabled = false; });
      }
    };
    row.addEventListener('click', e => {
      const b = e.target.closest('[data-rv]');
      if (!b) return;
      const act = b.dataset.rv;
      if (act === 'approve') send('approve', '', b);
      else if (act === 'reject') { rej.hidden = false; rej.querySelector('input').focus(); }
      else if (act === 'reject-cancel') rej.hidden = true;
      else if (act === 'reject-ok') send('reject', rej.querySelector('input').value, b);
    });
  });
}
